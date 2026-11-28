/**
 * Tutorial lessons: one per technique, on a stored position where it decides the next cells (as the
 * easiest technique, so nothing simpler distracts); the player has to find the step themselves.
 */
import { EMPTY, FILLED, UNKNOWN, type CellState } from './line';
import { applyStep, findStep, type Step } from './logic';
import { Random } from '../random';
import { generateNonogram, firstLevelOfTier } from './generator';
import { LESSON_POSITIONS } from './lesson-positions';
import { allLines, clueOf, lineCells, lineName, parsePuzzle, serializePuzzle, type NonogramPuzzle } from './puzzle';
import { parseProgress, serializeProgress, wrongCells, type NonogramProgress } from './progress';
import { techniqueById, TECHNIQUES, type TechniqueId } from './techniques';

export interface Lesson {
	readonly technique: TechniqueId;
	readonly puzzle: NonogramPuzzle;
	readonly start: NonogramProgress;
	/** The step the hint shows */
	readonly step: Step;
	/** Every instance of the technique in the position (finding any completes the lesson) */
	readonly instances: readonly Step[];
}

/** All lines where the technique decides something in the position */
function instancesOf(technique: TechniqueId, puzzle: NonogramPuzzle, cells: readonly CellState[]): Step[] {
	const t = techniqueById(technique);
	const found: Step[] = [];
	for (const line of allLines(puzzle)) {
		const indexes = lineCells(puzzle, line);
		const states = indexes.map((c) => cells[c]!);
		const f = states.includes(UNKNOWN) ? t.find(clueOf(puzzle, line), states, line.axis) : null;
		if (f) {
			found.push({ technique, line, fill: f.fill.map((i) => indexes[i]!), empty: f.empty.map((i) => indexes[i]!), nudge: '', explanation: `${lineName(line)}: ${f.why}` });
		}
	}
	return found;
}

export interface LessonPosition {
	readonly puzzle: string;
	/** The player's grid at that point (what the easier steps decided) */
	readonly progress: string;
}

/**
 * Searches seeded puzzles for a position where the technique is the easiest next step (run by
 * `tests/games/nonogram-lessons.test.ts` with `GENERATE_LESSONS=1`; kept in `lesson-positions.ts`)
 */
export function findLessonPosition(technique: TechniqueId): LessonPosition | null {
	const tier = techniqueById(technique).tier;
	// (the simplest on an 8×8; the others on bigger grids, where they come up as the easiest step;
	// line logic only on the top level, the only one needing it)
	const level = technique === 'line-logic' ? 8 : Math.max(firstLevelOfTier(tier), technique === 'full-line' || technique === 'overlap' ? 2 : 3);
	for (let seed = 1; seed <= 40; seed++) {
		const { puzzle } = generateNonogram(level, new Random(seed * 7919), { budgetMs: Infinity, attempts: 3 });
		const cells: CellState[] = new Array<CellState>(puzzle.width * puzzle.height).fill(UNKNOWN);
		for (let step = findStep(puzzle, cells); step; step = findStep(puzzle, cells)) {
			if (step.technique === technique) return { puzzle: serializePuzzle(puzzle), progress: serializeProgress(cells) };
			applyStep(cells, step);
		}
	}
	return null;
}

const cache = new Map<TechniqueId, Lesson | null>();

/** The lesson for a technique, from its stored position */
export function lessonFor(technique: TechniqueId): Lesson | null {
	if (cache.has(technique)) return cache.get(technique)!;
	const position = LESSON_POSITIONS[technique];
	const puzzle = position && parsePuzzle(position.puzzle);
	const start = puzzle && parseProgress(position.progress, puzzle);
	const step = puzzle && start ? findStep(puzzle, start, 3, new Set([technique])) : null;
	const lesson = puzzle && start && step ? { technique, puzzle, start, step, instances: instancesOf(technique, puzzle, start) } : null;
	cache.set(technique, lesson);
	return lesson;
}

export type LessonCheck =
	| { readonly kind: 'done' }
	| { readonly kind: 'working' }
	/** A cell that contradicts the solution: undo it */
	| { readonly kind: 'wrong'; readonly cell: number; readonly text: string };

/** How the player's progress on a lesson stands */
export function checkLesson(lesson: Lesson, p: NonogramProgress): LessonCheck {
	const [wrong] = wrongCells(lesson.puzzle, p);
	if (wrong !== undefined) {
		const text = p[wrong] === FILLED ? 'That cell can’t be filled: check its row and column again.' : 'That cell has to be filled: it can’t be crossed out.';
		return { kind: 'wrong', cell: wrong, text };
	}
	const found = lesson.instances.some((s) => s.fill.every((c) => p[c] === FILLED) && s.empty.every((c) => p[c] === EMPTY));
	return found ? { kind: 'done' } : { kind: 'working' };
}

export const LESSON_IDS: readonly TechniqueId[] = TECHNIQUES.map((t) => t.id);
