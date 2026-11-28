/**
 * Hints for the player's grid, in order: a mistake (a cell that contradicts the solution) first, else
 * the easiest step the techniques find from what the player has marked, else (never with a puzzle
 * the techniques solve) one cell revealed.
 */
import { EMPTY, FILLED, UNKNOWN } from './line';
import { findStep } from './logic';
import type { LineRef, NonogramPuzzle } from './puzzle';
import { setCells, wrongCells, type NonogramProgress } from './progress';
import { techniqueById, type TechniqueId } from './techniques';

export interface NonogramHint {
	readonly kind: 'mistake' | 'step' | 'reveal';
	readonly title: string;
	readonly technique: TechniqueId | null;
	readonly nudge: string;
	readonly explanation: string;
	readonly result: string;
	readonly tip: string | null;
	/** Highlights: the line looked at, and the cells concerned */
	readonly line: LineRef | null;
	readonly fill: readonly number[];
	readonly empty: readonly number[];
	/** Cells to clear (mistakes) */
	readonly wrong: readonly number[];
}

const cellName = (puzzle: NonogramPuzzle, c: number) => `R${Math.floor(c / puzzle.width) + 1}C${(c % puzzle.width) + 1}`;
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

function resultText(fill: readonly number[], empty: readonly number[]): string {
	const parts: string[] = [];
	if (fill.length) parts.push(`fill ${count(fill.length, 'cell')}`);
	if (empty.length) parts.push(`cross out ${count(empty.length, 'cell')}`);
	const text = parts.join(' and ');
	return `${text.charAt(0).toUpperCase()}${text.slice(1)}, as highlighted.`;
}

export function findHint(puzzle: NonogramPuzzle, p: NonogramProgress): NonogramHint | null {
	const wrong = [...wrongCells(puzzle, p)];
	if (wrong.length) {
		return {
			kind: 'mistake',
			title: 'A mistake',
			technique: null,
			nudge: wrong.length === 1 ? 'One cell doesn’t fit the solution.' : `${count(wrong.length, 'cell')} don’t fit the solution.`,
			explanation: `Check ${wrong.slice(0, 3).map((c) => cellName(puzzle, c)).join(', ')}${wrong.length > 3 ? ' and others' : ''}: compare them with their row's and column's clues.`,
			result: 'Clear the marked cells.',
			tip: null,
			line: null,
			fill: [],
			empty: [],
			wrong,
		};
	}
	const step = findStep(puzzle, p);
	if (step) {
		return {
			kind: 'step',
			title: techniqueById(step.technique).name,
			technique: step.technique,
			nudge: step.nudge,
			explanation: step.explanation,
			result: resultText(step.fill, step.empty),
			tip: null,
			line: step.line,
			fill: step.fill,
			empty: step.empty,
			wrong: [],
		};
	}
	const cell = puzzle.solution.findIndex((filled, c) => p[c] === UNKNOWN && filled);
	if (cell < 0) return null;
	return {
		kind: 'reveal',
		title: 'A cell',
		technique: null,
		nudge: 'No simple step is left from what’s marked: here’s a cell.',
		explanation: `${cellName(puzzle, cell)} is filled.`,
		result: `Fill ${cellName(puzzle, cell)}.`,
		tip: null,
		line: null,
		fill: [cell],
		empty: [],
		wrong: [],
	};
}

/** The progress after doing what the hint says */
export function applyHint(p: NonogramProgress, hint: NonogramHint): NonogramProgress {
	if (hint.kind === 'mistake') return setCells(p, hint.wrong, UNKNOWN);
	return setCells(setCells(p, hint.fill, FILLED), hint.empty, EMPTY);
}

