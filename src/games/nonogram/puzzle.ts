/**
 * A Nonogram: a grid whose cells are filled or empty; each row's and column's clue lists the lengths
 * of its runs of filled cells, in order. The puzzle is its solution; the clues follow from it.
 *
 * Text form: `<width>x<height>/<cells>`, the cells row by row, `#` filled and `.` empty. Sizes 5–15.
 */

export interface NonogramPuzzle {
	readonly width: number;
	readonly height: number;
	/** Row by row: whether each cell is filled */
	readonly solution: readonly boolean[];
}

export const MIN_SIZE = 5;
/** (15 at most: bigger grids' cells get too small to tap on a phone, user 2026-11-28) */
export const MAX_SIZE = 15;

/** The cells of a line: a row (`index` 0 = top) or a column (0 = left), as indexes into the grid */
export interface LineRef {
	readonly axis: 'row' | 'column';
	readonly index: number;
}

export function lineCells(p: Pick<NonogramPuzzle, 'width' | 'height'>, line: LineRef): number[] {
	if (line.axis === 'row') return Array.from({ length: p.width }, (_, x) => line.index * p.width + x);
	return Array.from({ length: p.height }, (_, y) => y * p.width + line.index);
}

/** Every line: the rows top to bottom, then the columns left to right */
export function allLines(p: Pick<NonogramPuzzle, 'width' | 'height'>): LineRef[] {
	return [
		...Array.from({ length: p.height }, (_, index) => ({ axis: 'row' as const, index })),
		...Array.from({ length: p.width }, (_, index) => ({ axis: 'column' as const, index })),
	];
}

/** The lengths of the runs of `true` (an empty line: no runs) */
export function runsOf(cells: readonly boolean[]): number[] {
	const runs: number[] = [];
	let run = 0;
	for (const filled of cells) {
		if (filled) run++;
		else if (run) runs.push(run), (run = 0);
	}
	if (run) runs.push(run);
	return runs;
}

export interface Clues {
	readonly rows: readonly (readonly number[])[];
	readonly columns: readonly (readonly number[])[];
}

const clueCache = new WeakMap<NonogramPuzzle, Clues>();

export function cluesOf(p: NonogramPuzzle): Clues {
	let clues = clueCache.get(p);
	if (!clues) {
		const of = (line: LineRef) => runsOf(lineCells(p, line).map((c) => p.solution[c]!));
		clues = {
			rows: Array.from({ length: p.height }, (_, index) => of({ axis: 'row', index })),
			columns: Array.from({ length: p.width }, (_, index) => of({ axis: 'column', index })),
		};
		clueCache.set(p, clues);
	}
	return clues;
}

export function clueOf(p: NonogramPuzzle, line: LineRef): readonly number[] {
	const clues = cluesOf(p);
	return line.axis === 'row' ? clues.rows[line.index]! : clues.columns[line.index]!;
}

/** "Row 3", "Column 7" (counted from 1, as people do) */
export function lineName(line: LineRef): string {
	return `${line.axis === 'row' ? 'Row' : 'Column'} ${line.index + 1}`;
}

/** "3 2 1", or "0" for an empty line */
export function clueText(clue: readonly number[]): string {
	return clue.length ? clue.join(' ') : '0';
}

export function serializePuzzle(p: NonogramPuzzle): string {
	return `${p.width}x${p.height}/${p.solution.map((f) => (f ? '#' : '.')).join('')}`;
}

const parsed = new Map<string, NonogramPuzzle | null>();

/** The puzzle, or null if the text isn't one (sizes 5–15, at least one filled cell) */
export function parsePuzzle(text: string): NonogramPuzzle | null {
	if (parsed.has(text)) return parsed.get(text)!;
	const result = parse(text);
	if (parsed.size > 200) parsed.clear();
	parsed.set(text, result);
	return result;
}

function parse(text: string): NonogramPuzzle | null {
	const match = /^(\d{1,2})x(\d{1,2})\/([#.]+)$/.exec(text);
	if (!match) return null;
	const width = Number(match[1]);
	const height = Number(match[2]);
	const cells = match[3]!;
	if (width < MIN_SIZE || width > MAX_SIZE || height < MIN_SIZE || height > MAX_SIZE || cells.length !== width * height) return null;
	const solution = [...cells].map((ch) => ch === '#');
	return solution.some(Boolean) ? { width, height, solution } : null;
}
