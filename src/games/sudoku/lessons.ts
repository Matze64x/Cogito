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
import { generateKiller, generateSudoku, type Level } from './generator';
import { workingGrid } from './hints';
import { applyStep, findStep } from './logic';
import { LESSON_POSITIONS } from './lesson-positions';
import { cellValues, parseProgress, serializeProgress, type SudokuProgress } from './progress';
import { parsePuzzle, serializePuzzle, type SudokuPuzzle } from './puzzle';
import { Random } from './random';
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
	/** The step to find */
	readonly step: Step;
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
		const { puzzle } = killer ? generateKiller(level, random, { budgetMs: 500 }) : generateSudoku(level, random, { budgetMs: 500 });
		const grid = Grid.start(rulesOf(puzzle));
		for (let step = findStep(grid); step; step = findStep(grid)) {
			if (step.technique === technique) return positionOf(puzzle, grid);
			if (!fallback && t.find(grid)) fallback = positionOf(puzzle, grid);
			applyStep(grid, step);
		}
	}
	return fallback;
}

/** The lesson for a technique, from its stored position (the Killer one, else the classic one) */
export function lessonFor(technique: TechniqueId, killer: boolean): Lesson | null {
	const position = (killer ? LESSON_POSITIONS.killer[technique] : undefined) ?? LESSON_POSITIONS.sudoku[technique];
	if (!position) return null;
	const puzzle = parsePuzzle(position.puzzle);
	const start = puzzle && parseProgress(position.progress, puzzle);
	if (!puzzle || !start) return null;
	const step = techniqueById(technique).find(workingGrid(puzzle, start, 'manual'));
	return step ? { technique, puzzle, start, step } : null;
}

export type LessonCheck =
	| { readonly kind: 'done' }
	| { readonly kind: 'working' }
	/** A digit that isn't the solution's, or a struck-out candidate the solution needs: undo it */
	| { readonly kind: 'wrong'; readonly cell: Cell; readonly text: string }
	/** A right digit, but not the one the lesson is about: undo it */
	| { readonly kind: 'off-topic'; readonly cell: Cell; readonly text: string };

/** How the player's progress on a lesson stands */
export function checkLesson(lesson: Lesson, p: SudokuProgress): LessonCheck {
	const { puzzle, start, step } = lesson;
	const values = cellValues(puzzle, p);
	for (const c of CELLS) {
		if (!p.values[c] || p.values[c] === start.values[c]) continue;
		if (p.values[c] !== puzzle.solution[c]) return { kind: 'wrong', cell: c, text: `${p.values[c]} doesn't fit there. Look again at what the cell sees.` };
		if (!step.placements.some((x) => x.cell === c)) return { kind: 'off-topic', cell: c, text: 'That digit is right, but it isn’t the step this lesson is about. Look for the technique.' };
	}
	for (const c of CELLS) {
		if (!values[c] && p.notes[c] && !has(p.notes[c]!, puzzle.solution[c]!)) {
			return { kind: 'wrong', cell: c, text: `That cell still needs ${puzzle.solution[c]} as a candidate: it can't be struck out.` };
		}
	}
	const placed = step.placements.length > 0 && step.placements.every((x) => values[x.cell] === x.digit);
	const eliminated = step.eliminations.length > 0 && step.eliminations.every((e) => (p.notes[e.cell]! & e.digits) === 0);
	return placed || eliminated ? { kind: 'done' } : { kind: 'working' };
}
