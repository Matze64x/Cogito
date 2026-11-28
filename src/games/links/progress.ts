/**
 * The player's lines: per colour, the cells of its line in order, starting at one of its dots
 * (empty: not drawn). Text form: the colours' lines separated by `/`, each a comma-separated list of
 * cell numbers (a line of a single dot is stored as not drawn).
 */
import type { SettingDef, SettingValues } from '../settings';
import { isAdjacent, pathOf, type LinksPuzzle } from './puzzle';

export type Line = readonly number[];
export type LinksProgress = readonly Line[];

export const LINKS_SETTINGS: readonly SettingDef[] = [
	{
		key: 'mistakes',
		label: 'Mistakes',
		options: [
			{ value: 'off', label: 'Off', note: 'Nothing is marked: find your own mistakes (a hint points them out).' },
			{ value: 'solution', label: 'Show', note: 'Cells where a line leaves the only way the puzzle works out are marked at once.' },
		],
		default: 'off',
	},
];

export interface LinksSettings {
	readonly mistakes: 'off' | 'solution';
}

export function linksSettings(values: SettingValues): LinksSettings {
	return { mistakes: values['mistakes'] === 'solution' ? 'solution' : 'off' };
}

export function emptyProgress(puzzle: Pick<LinksPuzzle, 'ends'>): LinksProgress {
	return puzzle.ends.map(() => []);
}

export function serializeProgress(p: LinksProgress): string {
	return p.map((line) => (line.length > 1 ? line.join(',') : '')).join('/');
}

/** Whether a line could be drawn for `color`: from one of its dots, through neighbouring cells, never twice through one, no other dot, ending at its other dot at most */
function isValidLine(puzzle: LinksPuzzle, color: number, line: Line): boolean {
	if (!line.length) return true;
	const [a, b] = puzzle.ends[color]!;
	if (line[0] !== a && line[0] !== b) return false;
	const other = line[0] === a ? b : a;
	const seen = new Set<number>();
	for (let i = 0; i < line.length; i++) {
		const c = line[i]!;
		if (!Number.isInteger(c) || c < 0 || c >= puzzle.solution.length || seen.has(c)) return false;
		if (i > 0 && !isAdjacent(puzzle, line[i - 1]!, c)) return false;
		if (i > 0 && puzzle.dot[c] !== -1 && (c !== other || i !== line.length - 1)) return false;
		seen.add(c);
	}
	return true;
}

/** The progress, or null if the text doesn't fit the puzzle (lines crossing, broken, from no dot) */
export function parseProgress(text: string, puzzle: LinksPuzzle): LinksProgress | null {
	const parts = text.split('/');
	if (parts.length !== puzzle.ends.length || !/^[\d,/]*$/.test(text)) return null;
	// (cell numbers as written by serializeProgress: no leading zeros, no empty items)
	if (parts.some((part) => part && !/^(0|[1-9]\d*)(,(0|[1-9]\d*))*$/.test(part))) return null;
	const lines = parts.map((part) => (part ? part.split(',').map(Number) : []));
	const used = new Set<number>();
	for (let color = 0; color < lines.length; color++) {
		const line = lines[color]!;
		if (line.length === 1 || !isValidLine(puzzle, color, line)) return null;
		for (const c of line) {
			if (used.has(c)) return null;
			used.add(c);
		}
	}
	return lines;
}

/** Per cell: the colour of the line through it (or of its dot), else -1 */
export function ownersOf(puzzle: LinksPuzzle, p: LinksProgress): number[] {
	const owner = [...puzzle.dot];
	p.forEach((line, color) => line.forEach((c) => (owner[c] = color)));
	return owner;
}

/** Whether a colour's line joins its two dots */
export function isConnected(puzzle: LinksPuzzle, line: Line, color: number): boolean {
	if (line.length < 2) return false;
	const [a, b] = puzzle.ends[color]!;
	const last = line[line.length - 1]!;
	return (line[0] === a && last === b) || (line[0] === b && last === a);
}

/** Solved: every pair joined, every cell used (any such way counts; a generated puzzle has only one) */
export function isComplete(puzzle: LinksPuzzle, p: LinksProgress): boolean {
	return allConnected(puzzle, p) && p.reduce((n, line) => n + line.length, 0) === puzzle.solution.length;
}

export function allConnected(puzzle: LinksPuzzle, p: LinksProgress): boolean {
	return p.every((line, color) => isConnected(puzzle, line, color));
}

/** Where a colour's line leaves the solution's way (from the dot it starts at): an index into it, or -1 */
export function strayIndex(puzzle: LinksPuzzle, line: Line, color: number): number {
	if (!line.length) return -1;
	const path = pathOf(puzzle, color, line[0]);
	return line.findIndex((c, i) => path[i] !== c);
}

/** Cells of lines that have left the solution's way (from where they leave it) */
export function wrongCells(puzzle: LinksPuzzle, p: LinksProgress): Set<number> {
	const wrong = new Set<number>();
	p.forEach((line, color) => {
		const stray = strayIndex(puzzle, line, color);
		if (stray >= 0) for (const c of line.slice(stray)) wrong.add(c);
	});
	return wrong;
}

// ------------------------------------------------------------------ drawing

/** A line being drawn: its colour and cells so far, over the lines as they were when the stroke began */
export interface Stroke {
	readonly color: number;
	readonly line: Line;
	readonly base: LinksProgress;
}

/**
 * Starts a stroke on a cell: on a dot, a new line from it (the old one goes); on a line, that line
 * cut back to the cell, to go on from there; elsewhere nothing (null).
 */
export function startStroke(puzzle: LinksPuzzle, p: LinksProgress, cell: number): Stroke | null {
	const dot = puzzle.dot[cell]!;
	if (dot !== -1) return { color: dot, line: [cell], base: p };
	const color = p.findIndex((line) => line.includes(cell));
	if (color < 0) return null;
	const line = p[color]!;
	return { color, line: line.slice(0, line.indexOf(cell) + 1), base: p };
}

/**
 * The stroke after reaching `cell` (a neighbour of its end; anything else leaves it as it is): back
 * onto its previous cell shortens it; onto its other dot joins the pair; through another colour's line
 * cuts that one (it comes back if the stroke goes back again: other lines are taken from `base`).
 */
export function extendStroke(puzzle: LinksPuzzle, stroke: Stroke, cell: number): Stroke {
	const { color, line } = stroke;
	// back onto the previous cell shortens it by one (not onto any earlier cell next to the end: in
	// a Trail the line runs alongside itself everywhere, and a wobble of the finger cut it back far)
	if (line.length > 1 && cell === line[line.length - 2]) return { ...stroke, line: line.slice(0, -1) };
	if (line.includes(cell)) return stroke;
	if (isConnected(puzzle, line, color) || !isAdjacent(puzzle, line[line.length - 1]!, cell)) return stroke;
	const dot = puzzle.dot[cell]!;
	if (dot !== -1 && dot !== color) return stroke;
	return { ...stroke, line: [...line, cell] };
}

/** The lines with the stroke drawn: its own line replaced, others cut where it crosses them */
export function withStroke(stroke: Stroke): LinksProgress {
	const taken = new Set(stroke.line);
	return stroke.base.map((line, color) => {
		if (color === stroke.color) return stroke.line.length > 1 ? stroke.line : [];
		const cut = line.findIndex((c) => taken.has(c));
		if (cut < 0) return line;
		return cut > 1 ? line.slice(0, cut) : [];
	});
}

/** Sets a colour's line (a hint's), cutting others where it crosses them */
export function setLine(p: LinksProgress, color: number, line: Line): LinksProgress {
	return withStroke({ color, line, base: p });
}
