/**
 * The player's grid: per cell unknown, filled, or marked empty. Text form: one character per cell,
 * row by row: `.` unknown, `#` filled, `x` marked empty.
 */
import type { SettingDef, SettingValues } from '../settings';
import { EMPTY, FILLED, UNKNOWN, type CellState } from './line';
import { clueOf, lineCells, runsOf, type LineRef, type NonogramPuzzle } from './puzzle';

export type NonogramProgress = readonly CellState[];

export const NONOGRAM_SETTINGS: readonly SettingDef[] = [
	{
		key: 'mistakes',
		label: 'Mistakes',
		options: [
			{ value: 'off', label: 'Off', note: 'Nothing is marked: find your own mistakes (a hint points them out).' },
			{ value: 'solution', label: 'Show', note: 'A filled or crossed-out cell that contradicts the solution is marked at once.' },
		],
		default: 'off',
	},
];

export interface NonogramSettings {
	readonly mistakes: 'off' | 'solution';
}

export function nonogramSettings(values: SettingValues): NonogramSettings {
	return { mistakes: values['mistakes'] === 'solution' ? 'solution' : 'off' };
}

export function emptyProgress(puzzle: Pick<NonogramPuzzle, 'width' | 'height'>): NonogramProgress {
	return new Array<CellState>(puzzle.width * puzzle.height).fill(UNKNOWN);
}

const CHAR: Readonly<Record<CellState, string>> = { [UNKNOWN]: '.', [FILLED]: '#', [EMPTY]: 'x' };

export function serializeProgress(p: NonogramProgress): string {
	return p.map((s) => CHAR[s]).join('');
}

/** The progress, or null if the text doesn't fit the puzzle */
export function parseProgress(text: string, puzzle: Pick<NonogramPuzzle, 'width' | 'height'>): NonogramProgress | null {
	if (text.length !== puzzle.width * puzzle.height || !/^[.#x]*$/.test(text)) return null;
	return [...text].map((ch) => (ch === '#' ? FILLED : ch === 'x' ? EMPTY : UNKNOWN));
}

/** Sets cells to a state (one move: a tap, or a drag across a line) */
export function setCells(p: NonogramProgress, cells: readonly number[], state: CellState): NonogramProgress {
	if (cells.every((c) => p[c] === state)) return p;
	const next = [...p];
	for (const c of cells) next[c] = state;
	return next;
}

/** Solved: exactly the solution's cells are filled (crosses are only the player's notes) */
export function isComplete(puzzle: NonogramPuzzle, p: NonogramProgress): boolean {
	return puzzle.solution.every((filled, c) => filled === (p[c] === FILLED));
}

/** Cells that contradict the solution: filled where it's empty, crossed out where it's filled */
export function wrongCells(puzzle: NonogramPuzzle, p: NonogramProgress): Set<number> {
	const wrong = new Set<number>();
	p.forEach((s, c) => {
		if ((s === FILLED && !puzzle.solution[c]) || (s === EMPTY && puzzle.solution[c])) wrong.add(c);
	});
	return wrong;
}

/** Whether a line's filled cells already match its clue (its clue is shown done) */
export function lineDone(puzzle: NonogramPuzzle, p: NonogramProgress, line: LineRef): boolean {
	const runs = runsOf(lineCells(puzzle, line).map((c) => p[c] === FILLED));
	const clue = clueOf(puzzle, line);
	return runs.length === clue.length && runs.every((r, i) => r === clue[i]);
}
