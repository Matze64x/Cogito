/**
 * The player's grid: per cell hidden, open, flagged, or a mine opened by mistake (it stays shown,
 * the game goes on). Text form: one character per cell: `.` hidden, `o` open, `f` flagged, `x` a mine
 * opened. A game starts with its opening area open.
 */
import { flood } from './logic';
import { around, type MinesPuzzle } from './puzzle';

export const HIDDEN = 0;
export const OPEN = 1;
export const FLAG = 2;
export const BLOWN = 3;
export type CellState = typeof HIDDEN | typeof OPEN | typeof FLAG | typeof BLOWN;
export type MinesProgress = readonly CellState[];

const CHARS = '.ofx';

export function emptyProgress(p: MinesPuzzle): MinesProgress {
	const open = p.mine.map(() => false);
	flood(p, open, p.start);
	return open.map((o) => (o ? OPEN : HIDDEN));
}

export function serializeProgress(s: MinesProgress): string {
	return s.map((c) => CHARS[c]).join('');
}

/** The progress, or null if it doesn't fit (an open mine, a blown safe cell) */
export function parseProgress(text: string, p: MinesPuzzle): MinesProgress | null {
	if (text.length !== p.mine.length || !/^[.ofx]*$/.test(text)) return null;
	const states = [...text].map((ch) => CHARS.indexOf(ch) as CellState);
	return states.every((s, c) => (s === OPEN ? !p.mine[c] : s === BLOWN ? p.mine[c] : true)) ? states : null;
}

/** Solved: every safe cell open */
export function isComplete(p: MinesPuzzle, s: MinesProgress): boolean {
	return p.mine.every((m, c) => m || s[c] === OPEN);
}

/** Opens a hidden cell (from a 0, its neighbours too); a mine is shown as a mistake */
export function reveal(p: MinesPuzzle, s: MinesProgress, cell: number): MinesProgress {
	if (s[cell] !== HIDDEN) return s;
	if (p.mine[cell]) return s.map((v, c) => (c === cell ? BLOWN : v));
	const open = s.map((v) => v === OPEN);
	// (an opening spreading from a 0 stops at flags, even wrong ones)
	flood(p, open, cell, (c) => s[c] === FLAG);
	return s.map((v, c) => (v === HIDDEN && open[c] ? OPEN : v));
}

export function toggleFlag(s: MinesProgress, cell: number): MinesProgress {
	if (s[cell] !== HIDDEN && s[cell] !== FLAG) return s;
	return s.map((v, c) => (c === cell ? (v === FLAG ? HIDDEN : FLAG) : v));
}

/** On an open number with as many flags (or opened mines) around: opens its other hidden neighbours */
export function chord(p: MinesPuzzle, s: MinesProgress, cell: number): MinesProgress {
	if (s[cell] !== OPEN || p.count[cell] === 0) return s;
	const near = around(p, cell);
	if (near.filter((n) => s[n] === FLAG || s[n] === BLOWN).length !== p.count[cell]) return s;
	let next = s;
	for (const n of near) next = reveal(p, next, n);
	return next;
}

/** Mines still to find: all of them, less the flags and opened ones */
export function minesLeft(p: MinesPuzzle, s: MinesProgress): number {
	return p.mines - s.filter((v) => v === FLAG || v === BLOWN).length;
}
