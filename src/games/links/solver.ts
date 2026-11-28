/**
 * Search for Links solutions (to check that a puzzle has exactly one): every colour's line grows
 * from both its dots, always at the end with the fewest ways on, until both halves meet and every
 * cell is used. Pruned by what no solution can have: an empty cell with fewer than two ways to
 * be passed through, a line that can't reach its dot any more, an empty area no line can pass.
 */
import { neighbours, type LinksPuzzle } from './puzzle';

export interface CountResult {
	/** Solutions found, up to the limit asked for */
	readonly count: number;
	/** The search ran out of nodes before it was sure (the count is then a lower bound) */
	readonly exhausted: boolean;
}

/** Counts solutions up to `limit`, searching at most `maxNodes` positions */
export function countSolutions(puzzle: LinksPuzzle, limit = 2, maxNodes = 200_000): CountResult {
	const size = puzzle.width * puzzle.height;
	const colors = puzzle.ends.length;
	const near = Array.from({ length: size }, (_, c) => neighbours(puzzle, c));
	/** Per cell: the colour of the line through it so far, or -1 */
	const owner = new Array<number>(size).fill(-1);
	const head = puzzle.ends.map(([a]) => a);
	const target = puzzle.ends.map(([, b]) => b);
	const done = new Array<boolean>(colors).fill(false);
	for (let color = 0; color < colors; color++) {
		owner[head[color]!] = color;
		owner[target[color]!] = color;
	}
	let empty = size - 2 * colors;
	let count = 0;
	let nodes = 0;
	// scratch for the area check
	const area = new Int32Array(size);
	const queue = new Int32Array(size);

	/** The cells a colour's line can go on to from one of its ends: empty ones, or its other end */
	function moves(color: number, side: number): number[] {
		const [from, to] = side === 0 ? [head[color]!, target[color]!] : [target[color]!, head[color]!];
		return near[from]!.filter((n) => owner[n] === -1 || n === to);
	}

	/** Whether the position can still be completed, as far as the cheap checks tell */
	function viable(): boolean {
		// an empty cell needs two neighbours a line can come from or go to
		for (let c = 0; c < size; c++) {
			if (owner[c] !== -1) continue;
			let ways = 0;
			for (const n of near[c]!) {
				const o = owner[n]!;
				if (o === -1 || (!done[o] && (head[o] === n || target[o] === n))) ways++;
			}
			if (ways < 2) return false;
		}
		// empty areas: each must be passable by a line whose head and dot both touch it, and each
		// unfinished line's head and dot must touch a common area (or each other)
		area.fill(-1);
		let areas = 0;
		for (let c = 0; c < size; c++) {
			if (owner[c] !== -1 || area[c] !== -1) continue;
			let length = 0;
			queue[length++] = c;
			area[c] = areas;
			for (let i = 0; i < length; i++) {
				for (const n of near[queue[i]!]!) {
					if (owner[n] === -1 && area[n] === -1) {
						area[n] = areas;
						queue[length++] = n;
					}
				}
			}
			areas++;
		}
		const passable = new Uint8Array(areas);
		for (let color = 0; color < colors; color++) {
			if (done[color]) continue;
			const h = head[color]!;
			const t = target[color]!;
			if (near[h]!.includes(t)) {
				// (it may finish at once, or still wander through an area both touch)
				for (const n of near[h]!) if (owner[n] === -1 && near[t]!.some((m) => owner[m] === -1 && area[m] === area[n])) passable[area[n]!] = 1;
				continue;
			}
			let reaches = false;
			for (const n of near[h]!) {
				if (owner[n] !== -1) continue;
				if (near[t]!.some((m) => owner[m] === -1 && area[m] === area[n])) {
					passable[area[n]!] = 1;
					reaches = true;
				}
			}
			if (!reaches) return false;
		}
		for (let a = 0; a < areas; a++) if (!passable[a]) return false;
		return true;
	}

	function search(): boolean {
		if (++nodes > maxNodes) return true;
		// the line end (either end of any unfinished colour) with the fewest ways on
		let best = -1;
		let bestSide = 0;
		let bestMoves: number[] = [];
		for (let color = 0; color < colors && bestMoves.length !== 1; color++) {
			if (done[color]) continue;
			for (let side = 0; side < 2; side++) {
				const m = moves(color, side);
				if (m.length === 0) return false;
				if (best < 0 || m.length < bestMoves.length) {
					best = color;
					bestSide = side;
					bestMoves = m;
					if (m.length === 1) break;
				}
			}
		}
		if (best < 0) {
			if (empty === 0) count++;
			return count >= limit;
		}
		if (!viable()) return false;
		const color = best;
		const ends = bestSide === 0 ? head : target;
		const other = bestSide === 0 ? target : head;
		const from = ends[color]!;
		for (const cell of bestMoves) {
			if (cell === other[color]) {
				done[color] = true;
				if (search()) return true;
				done[color] = false;
			} else {
				owner[cell] = color;
				ends[color] = cell;
				empty--;
				if (search()) return true;
				empty++;
				ends[color] = from;
				owner[cell] = -1;
			}
		}
		return false;
	}

	search();
	return { count, exhausted: nodes > maxNodes };
}

/** Exactly one solution (false if the search couldn't make sure) */
export function isUnique(puzzle: LinksPuzzle, maxNodes = 200_000): boolean {
	const { count, exhausted } = countSolutions(puzzle, 2, maxNodes);
	return count === 1 && !exhausted;
}
