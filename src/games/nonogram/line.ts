/**
 * One line (a row or column) and what its clue allows: the exact answer to "which cells can still
 * be filled, which empty", by dynamic programming over every way to place the clue's blocks. The
 * techniques (`techniques.ts`) explain parts of this answer in simpler ways.
 */

/** What is known about a cell */
export const UNKNOWN = 0;
export const FILLED = 1;
export const EMPTY = 2;
export type CellState = typeof UNKNOWN | typeof FILLED | typeof EMPTY;

export interface LineOptions {
	/** Per cell: some placement of the blocks fills it */
	readonly canFill: readonly boolean[];
	/** Per cell: some placement leaves it empty */
	readonly canEmpty: readonly boolean[];
	/** Per block: its first and last possible start */
	readonly earliest: readonly number[];
	readonly latest: readonly number[];
}

/** Every placement of the clue's blocks that agrees with the known cells, summarized; null if there is none */
export function lineOptions(clue: readonly number[], cells: readonly CellState[]): LineOptions | null {
	const n = cells.length;
	const k = clue.length;
	// filledBefore[i]: filled cells in [0, i); emptyBefore likewise (to test ranges in O(1))
	const filledBefore = new Array<number>(n + 1).fill(0);
	const emptyBefore = new Array<number>(n + 1).fill(0);
	for (let i = 0; i < n; i++) {
		filledBefore[i + 1] = filledBefore[i]! + (cells[i] === FILLED ? 1 : 0);
		emptyBefore[i + 1] = emptyBefore[i]! + (cells[i] === EMPTY ? 1 : 0);
	}
	const noFilled = (from: number, to: number) => filledBefore[to]! - filledBefore[from]! === 0;
	const noEmpty = (from: number, to: number) => emptyBefore[to]! - emptyBefore[from]! === 0;
	/** Block j fits starting at i (its cells not empty, the cell after it not filled) */
	const fits = (j: number, i: number) => i + clue[j]! <= n && noEmpty(i, i + clue[j]!) && (i + clue[j]! === n || cells[i + clue[j]!] !== FILLED);
	/** Where the next block may start after block j placed at i */
	const after = (j: number, i: number) => Math.min(n, i + clue[j]! + 1);

	// rest[j][i]: blocks j.. can be placed in [i, n)
	const rest: boolean[][] = Array.from({ length: k + 1 }, () => new Array<boolean>(n + 1).fill(false));
	for (let i = n; i >= 0; i--) rest[k]![i] = noFilled(i, n);
	for (let j = k - 1; j >= 0; j--) {
		for (let i = n; i >= 0; i--) {
			const skip = i < n && cells[i] !== FILLED && rest[j]![i + 1]!;
			const place = fits(j, i) && rest[j + 1]![after(j, i)]!;
			rest[j]![i] = skip || place;
		}
	}
	if (!rest[0]![0]) return null;

	// walk forward through the reachable states, noting what each allowed choice does to the cells
	const fillMarks = new Array<number>(n + 1).fill(0);
	const canEmpty = new Array<boolean>(n).fill(false);
	const earliest = new Array<number>(k).fill(n);
	const latest = new Array<number>(k).fill(-1);
	const reach: boolean[][] = Array.from({ length: k + 1 }, () => new Array<boolean>(n + 1).fill(false));
	reach[0]![0] = true;
	for (let i = 0; i <= n; i++) {
		for (let j = 0; j <= k; j++) {
			if (!reach[j]![i] || !rest[j]![i]) continue;
			if (j === k) {
				for (let c = i; c < n; c++) canEmpty[c] = true;
				continue;
			}
			if (i < n && cells[i] !== FILLED && rest[j]![i + 1]) {
				canEmpty[i] = true;
				reach[j]![i + 1] = true;
			}
			if (fits(j, i) && rest[j + 1]![after(j, i)]) {
				fillMarks[i]!++;
				fillMarks[i + clue[j]!]!--;
				if (i + clue[j]! < n) canEmpty[i + clue[j]!] = true;
				earliest[j] = Math.min(earliest[j]!, i);
				latest[j] = Math.max(latest[j]!, i);
				reach[j + 1]![after(j, i)] = true;
			}
		}
	}
	const canFill = new Array<boolean>(n).fill(false);
	for (let i = 0, open = 0; i < n; i++) {
		open += fillMarks[i]!;
		canFill[i] = open > 0;
	}
	return { canFill, canEmpty, earliest, latest };
}

/** The cells the clue forces, given the known ones: `[cell, state]` for each newly known cell; null if the line contradicts its clue */
export function forced(clue: readonly number[], cells: readonly CellState[]): [number, CellState][] | null {
	const options = lineOptions(clue, cells);
	if (!options) return null;
	const found: [number, CellState][] = [];
	for (let i = 0; i < cells.length; i++) {
		if (cells[i] !== UNKNOWN) continue;
		if (!options.canEmpty[i]) found.push([i, FILLED]);
		else if (!options.canFill[i]) found.push([i, EMPTY]);
	}
	return found;
}

/** Block starts with every block pushed as far left as it goes, ignoring what's known (null: they don't fit) */
export function packedLeft(clue: readonly number[], n: number): number[] | null {
	const starts: number[] = [];
	let at = 0;
	for (const len of clue) {
		starts.push(at);
		at += len + 1;
	}
	return at - 1 <= n ? starts : null;
}

/** Likewise pushed right */
export function packedRight(clue: readonly number[], n: number): number[] | null {
	const left = packedLeft(clue, n);
	if (!left) return null;
	const total = clue.reduce((s, len) => s + len, 0) + Math.max(0, clue.length - 1);
	return left.map((s) => s + n - total);
}

/** The runs of filled cells in a line: their starts and lengths */
export function filledRuns(cells: readonly CellState[]): { start: number; length: number }[] {
	const runs: { start: number; length: number }[] = [];
	for (let i = 0; i < cells.length; i++) {
		if (cells[i] !== FILLED) continue;
		const start = i;
		while (i < cells.length && cells[i] === FILLED) i++;
		runs.push({ start, length: i - start });
	}
	return runs;
}
