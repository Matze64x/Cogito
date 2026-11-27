/**
 * Tutorial lessons: one per technique, on a prepared position where that technique finds the next
 * step (ideally as the easiest one, so nothing simpler distracts). The player has to find the step:
 * place its digit, or strike out the candidates it rules out.
 *
 * Positions are searched once (`findLessonPosition`, run by `tests/games/lessons.test.ts` with
 * `GENERATE_LESSONS=1`) and kept in `lesson-positions.ts`; tests check each one still works.
 */
import { CELLS, has, type Cell, type Digit } from './geometry';
import { Grid, rulesOf } from './grid';
import { generateKiller, generateSudoku } from './generator';
import type { Level } from '../levels';
import { workingGrid } from './hints';
import { applyStep, findStep } from './logic';
import { LESSON_POSITIONS } from './lesson-positions';
import { cellValues, parseProgress, serializeProgress, type SudokuProgress } from './progress';
import { parsePuzzle, serializePuzzle, type SudokuPuzzle } from './puzzle';
import { Random } from '../random';
import type { Step, TechniqueId } from './step';
import { techniqueById } from './techniques';

export interface LessonPosition {
	readonly puzzle: string;
	/** The player's progress at that point, with every candidate written as notes */
	readonly progress: string;
}

export interface Lesson {
	readonly technique: TechniqueId;
	readonly puzzle: SudokuPuzzle;
	readonly start: SudokuProgress;
	/** The step shown (by the hint) */
	readonly step: Step;
	/**
	 * Every instance of the technique in the position (the shown one first): finding any of them
	 * completes the lesson (a position often has several hidden singles, say)
	 */
	readonly instances: readonly Step[];
}

/** The position as progress: digits placed beyond the givens, every candidate as notes */
function positionOf(puzzle: SudokuPuzzle, grid: Grid): LessonPosition {
	const progress: SudokuProgress = {
		values: CELLS.map((c) => (puzzle.givens[c] ? 0 : (grid.values[c] as Digit | 0))),
		notes: CELLS.map((c) => grid.candidates[c]!),
		struck: CELLS.map(() => 0),
	};
	return { puzzle: serializePuzzle(puzzle), progress: serializeProgress(progress) };
}

const LEVEL_FOR_TIER: Readonly<Record<number, Level>> = { 1: 'easy', 2: 'medium', 3: 'hard', 4: 'expert' };

/**
 * Searches generated puzzles for a position where `technique` applies: the first where it's the
 * easiest step, else the first where it applies at all. Null if none turns up within `seeds`.
 */
export function findLessonPosition(technique: TechniqueId, killer: boolean, seeds: number): LessonPosition | null {
	const t = techniqueById(technique);
	let fallback: LessonPosition | null = null;
	for (let seed = 1; seed <= seeds; seed++) {
		const random = new Random(seed * 7907);
		const level = LEVEL_FOR_TIER[t.tier]!;
		// (no time budget: the search must give the same positions on any machine)
		const options = { budgetMs: Infinity, attempts: 8 };
		const { puzzle } = killer ? generateKiller(level, random, options) : generateSudoku(level, random, options);
		const grid = Grid.start(rulesOf(puzzle));
		for (let step = findStep(grid); step; step = findStep(grid)) {
			if (step.technique === technique) return positionOf(puzzle, grid);
			if (!fallback && t.find(grid)) fallback = positionOf(puzzle, grid);
			applyStep(grid, step);
		}
	}
	return fallback;
}

/**
 * All instances of a technique in a grid. Each found one is set aside (its placements filled in
 * without touching the peers' candidates; its eliminations made) and the search runs again.
 */
export function instancesOf(technique: TechniqueId, grid: Grid, limit = 30): Step[] {
	const find = techniqueById(technique).find;
	const g = grid.clone();
	const found: Step[] = [];
	for (let step = find(g); step && found.length < limit; step = find(g)) {
		found.push(step);
		for (const x of step.placements) {
			g.values[x.cell] = x.digit;
			g.candidates[x.cell] = 0;
		}
		for (const e of step.eliminations) g.eliminate(e.cell, e.digits);
	}
	return found;
}

/** The lesson for a technique, from its stored position (the Killer one, else the classic one) */
export function lessonFor(technique: TechniqueId, killer: boolean): Lesson | null {
	const position = (killer ? LESSON_POSITIONS.killer[technique] : undefined) ?? LESSON_POSITIONS.sudoku[technique];
	if (!position) return null;
	const puzzle = parsePuzzle(position.puzzle);
	const start = puzzle && parseProgress(position.progress, puzzle);
	if (!puzzle || !start) return null;
	const instances = instancesOf(technique, workingGrid(puzzle, start, 'manual'));
	return instances.length ? { technique, puzzle, start, step: instances[0]!, instances } : null;
}

export type LessonCheck =
	| { readonly kind: 'done' }
	| { readonly kind: 'working' }
	/** A digit that isn't the solution's, or a struck-out candidate the solution needs: undo it */
	| { readonly kind: 'wrong'; readonly cell: Cell; readonly text: string }
	/** A right digit, but not the one the lesson is about: undo it */
	| { readonly kind: 'off-topic'; readonly cell: Cell; readonly text: string };

/**
 * How the player's progress on a lesson stands. Candidates are read as the hints read them: a cell
 * without notes has all those the placed digits allow (so erasing a cell's notes rules nothing out).
 */
export function checkLesson(lesson: Lesson, p: SudokuProgress): LessonCheck {
	const { puzzle, start, instances } = lesson;
	const values = cellValues(puzzle, p);
	const placements = instances.flatMap((s) => s.placements);
	for (const c of CELLS) {
		if (!p.values[c] || p.values[c] === start.values[c]) continue;
		if (p.values[c] !== puzzle.solution[c]) return { kind: 'wrong', cell: c, text: `${p.values[c]} doesn't fit there. Look again at what the cell sees.` };
		if (!placements.some((x) => x.cell === c)) return { kind: 'off-topic', cell: c, text: 'That digit is right, but it isn’t the step this lesson is about. Look for the technique.' };
	}
	const candidates = workingGrid(puzzle, p, 'manual').candidates;
	for (const c of CELLS) {
		if (!values[c] && !has(candidates[c]!, puzzle.solution[c]!)) {
			return { kind: 'wrong', cell: c, text: `That cell still needs ${puzzle.solution[c]} as a candidate: it can't be struck out.` };
		}
	}
	const found = instances.some((s) =>
		s.placements.length ? s.placements.every((x) => values[x.cell] === x.digit) : s.eliminations.every((e) => (candidates[e.cell]! & e.digits) === 0),
	);
	return found ? { kind: 'done' } : { kind: 'working' };
}
