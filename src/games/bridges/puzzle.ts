/**
 * Bridges (Hashi): islands on a grid, each with a number. Connect them with straight bridges, along a
 * row or column to the next island: at most two between the same pair, never crossing another
 * bridge, so that each island has as many bridges as its number and all islands are connected.
 *
 * Text form: `<width>x<height>/<cells>/<solution>`: the cells row by row (`.` water, `1`–`8` an
 * island and its number), then per possible bridge (see `edgesOf`) how many it has in the solution.
 */

export interface Island {
	readonly cell: number;
	readonly need: number;
}

/** A place a bridge can go: between an island and the next one to its right or below */
export interface Edge {
	/** The islands it joins (`a` left of or above `b`) */
	readonly a: number;
	readonly b: number;
	readonly horizontal: boolean;
	/** The water cells it crosses */
	readonly cells: readonly number[];
}

export interface BridgesPuzzle {
	readonly width: number;
	readonly height: number;
	readonly islands: readonly Island[];
	/** Every possible bridge, island by island (reading order), the one to the right before the one below */
	readonly edges: readonly Edge[];
	/** Per edge: the edges that cross it */
	readonly crossing: readonly (readonly number[])[];
	/** Per edge: its bridges in the solution (0–2) */
	readonly solution: readonly number[];
	/** Per cell: the island on it, or -1 */
	readonly islandAt: readonly number[];
}

export const MIN_SIZE = 5;
export const MAX_SIZE = 12;

/** Every possible bridge of a layout, and which cross */
export function edgesOf(width: number, height: number, islandAt: readonly number[]): { edges: Edge[]; crossing: number[][] } {
	const edges: Edge[] = [];
	for (let c = 0; c < width * height; c++) {
		const a = islandAt[c]!;
		if (a < 0) continue;
		for (const horizontal of [true, false]) {
			const cells: number[] = [];
			for (let n = horizontal ? c + 1 : c + width; horizontal ? n % width !== 0 : n < width * height; n += horizontal ? 1 : width) {
				if (islandAt[n]! >= 0) {
					if (cells.length) edges.push({ a, b: islandAt[n]!, horizontal, cells });
					break;
				}
				cells.push(n);
			}
		}
	}
	const crossing = edges.map(() => [] as number[]);
	edges.forEach((e, i) => {
		if (!e.horizontal) return;
		const cells = new Set(e.cells);
		edges.forEach((f, j) => {
			if (!f.horizontal && f.cells.some((c) => cells.has(c))) {
				crossing[i]!.push(j);
				crossing[j]!.push(i);
			}
		});
	});
	return { edges, crossing };
}

/** Whether every island can reach every other over the bridges (`counts` per edge) */
export function isConnected(p: Pick<BridgesPuzzle, 'islands' | 'edges'>, counts: readonly number[]): boolean {
	if (!p.islands.length) return true;
	const seen = new Set([0]);
	const stack = [0];
	while (stack.length) {
		const i = stack.pop()!;
		p.edges.forEach((e, k) => {
			if (!counts[k]) return;
			const other = e.a === i ? e.b : e.b === i ? e.a : -1;
			if (other >= 0 && !seen.has(other)) {
				seen.add(other);
				stack.push(other);
			}
		});
	}
	return seen.size === p.islands.length;
}

/** Per island: its bridges (`counts` per edge) */
export function bridgesAt(p: Pick<BridgesPuzzle, 'islands' | 'edges'>, counts: readonly number[]): number[] {
	const at = p.islands.map(() => 0);
	p.edges.forEach((e, k) => {
		at[e.a]! += counts[k]!;
		at[e.b]! += counts[k]!;
	});
	return at;
}

/** Whether bridges (`counts`) solve the puzzle: numbers met, nothing crossing, all connected */
export function isSolution(p: BridgesPuzzle, counts: readonly number[]): boolean {
	if (counts.some((n, k) => n > 0 && p.crossing[k]!.some((j) => counts[j]! > 0))) return false;
	if (bridgesAt(p, counts).some((n, i) => n !== p.islands[i]!.need)) return false;
	return isConnected(p, counts);
}

export function serializePuzzle(p: BridgesPuzzle): string {
	const cells = p.islandAt.map((i) => (i < 0 ? '.' : String(p.islands[i]!.need))).join('');
	return `${p.width}x${p.height}/${cells}/${p.solution.join('')}`;
}

/** Builds a puzzle from its islands' cells and the solution's bridges (keyed `<cell a>-<cell b>`, a left of or above b); null if not valid */
export function makePuzzle(width: number, height: number, islandCells: readonly number[], bridges: ReadonlyMap<string, number>): BridgesPuzzle | null {
	const islandAt = new Array<number>(width * height).fill(-1);
	[...islandCells].sort((x, y) => x - y).forEach((c, i) => (islandAt[c] = i));
	const { edges } = edgesOf(width, height, islandAt);
	const cellOf = (i: number) => islandAt.indexOf(i);
	const solution = edges.map((e) => bridges.get(`${cellOf(e.a)}-${cellOf(e.b)}`) ?? 0);
	const used = [...bridges.values()].filter((n) => n > 0).length;
	if (solution.filter((n) => n > 0).length !== used) return null;
	const needs = bridgesAt({ islands: islandCells.map(() => ({ cell: 0, need: 0 })), edges }, solution);
	const cells = islandAt.map((i) => (i < 0 ? '.' : String(needs[i]))).join('');
	return parsePuzzle(`${width}x${height}/${cells}/${solution.join('')}`);
}

const parsed = new Map<string, BridgesPuzzle | null>();

/** The puzzle, or null if the text isn't one (its solution must solve it) */
export function parsePuzzle(text: string): BridgesPuzzle | null {
	if (parsed.has(text)) return parsed.get(text)!;
	const result = parse(text);
	if (parsed.size > 200) parsed.clear();
	parsed.set(text, result);
	return result;
}

function parse(text: string): BridgesPuzzle | null {
	const match = /^(\d{1,2})x(\d{1,2})\/([.1-8]+)\/([0-2]*)$/.exec(text);
	if (!match) return null;
	const width = Number(match[1]);
	const height = Number(match[2]);
	const cells = [...match[3]!];
	if (width < MIN_SIZE || width > MAX_SIZE || height < MIN_SIZE || height > MAX_SIZE || cells.length !== width * height) return null;
	const islands: Island[] = [];
	const islandAt = cells.map((ch, c) => (ch === '.' ? -1 : islands.push({ cell: c, need: Number(ch) }) - 1));
	if (islands.length < 2) return null;
	const { edges, crossing } = edgesOf(width, height, islandAt);
	const solution = [...match[4]!].map(Number);
	if (solution.length !== edges.length) return null;
	const p: BridgesPuzzle = { width, height, islands, edges, crossing, solution, islandAt };
	return isSolution(p, solution) ? p : null;
}
