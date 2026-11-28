/**
 * Breadth-first search over Slide positions: the fewest moves (a move slides one block any distance)
 * to get the marked block out, and the move that starts such a way. Positions are coded as one
 * number (each block's position a base-6 digit), so a move changes the code by arithmetic and the
 * search allocates little: a hint must stay quick on a phone (hard puzzles reach ~70,000 positions).
 */
import { isSolved, occupancy, rangeOf, SIZE, type Positions, type SlidePuzzle } from './puzzle';

export function encode(at: Positions): number {
	let code = 0;
	for (let i = at.length - 1; i >= 0; i--) code = code * SIZE + at[i]!;
	return code;
}

export function decode(code: number, blocks: number): number[] {
	const at = new Array<number>(blocks);
	for (let i = 0; i < blocks; i++) {
		at[i] = code % SIZE;
		code = Math.floor(code / SIZE);
	}
	return at;
}

export interface Move {
	readonly block: number;
	readonly to: number;
}

/** Every move from a position */
export function movesFrom(puzzle: Pick<SlidePuzzle, 'blocks'>, at: Positions): Move[] {
	const grid = occupancy(puzzle, at);
	const moves: Move[] = [];
	for (let b = 0; b < puzzle.blocks.length; b++) {
		const [low, high] = rangeOf(puzzle, at, b, grid);
		for (let to = low; to <= high; to++) if (to !== at[b]) moves.push({ block: b, to });
	}
	return moves;
}

export function applyMove(at: Positions, move: Move): number[] {
	const next = [...at];
	next[move.block] = move.to;
	return next;
}

/**
 * Visits the positions next to `code` (one move away): calls `visit(next, block, to)` for each.
 * `pos` and `grid` are scratch space.
 */
function neighbours(puzzle: Pick<SlidePuzzle, 'blocks'>, code: number, pos: Int8Array, grid: Int8Array, pow: readonly number[], visit: (next: number, block: number, to: number) => boolean | void): boolean {
	const blocks = puzzle.blocks;
	let rest = code;
	for (let i = 0; i < blocks.length; i++) {
		pos[i] = rest % SIZE;
		rest = Math.floor(rest / SIZE);
	}
	grid.fill(-1);
	for (let i = 0; i < blocks.length; i++) {
		const b = blocks[i]!;
		const step = b.horizontal ? 1 : SIZE;
		let c = b.horizontal ? b.line * SIZE + pos[i]! : pos[i]! * SIZE + b.line;
		for (let k = 0; k < b.length; k++, c += step) grid[c] = i;
	}
	for (let i = 0; i < blocks.length; i++) {
		const b = blocks[i]!;
		const p = pos[i]!;
		const cell = (q: number) => (b.horizontal ? b.line * SIZE + q : q * SIZE + b.line);
		for (let to = p - 1; to >= 0 && grid[cell(to)] === -1; to--) if (visit(code + (to - p) * pow[i]!, i, to)) return true;
		for (let to = p + 1; to + b.length <= SIZE && grid[cell(to + b.length - 1)] === -1; to++) if (visit(code + (to - p) * pow[i]!, i, to)) return true;
	}
	return false;
}

function scratch(puzzle: Pick<SlidePuzzle, 'blocks'>) {
	const n = puzzle.blocks.length;
	return { pos: new Int8Array(n), grid: new Int8Array(SIZE * SIZE), pow: Array.from({ length: n }, (_, i) => SIZE ** i) };
}

export interface Explored {
	/** Every position reachable from the start, by code: its distance (fewest moves) to a solved one, or -1 if none is reachable */
	readonly distance: ReadonlyMap<number, number>;
	/** Whether the search stopped at the size limit (then distances are missing) */
	readonly truncated: boolean;
}

/** All positions reachable from `start` and their distances to the way out (moves are reversible) */
export function explore(puzzle: Pick<SlidePuzzle, 'blocks'>, start: Positions, limit = 300_000): Explored {
	const { pos, grid, pow } = scratch(puzzle);
	const out = SIZE - puzzle.blocks[0]!.length;
	const distance = new Map<number, number>([[encode(start), -1]]);
	const queue = [encode(start)];
	const solved: number[] = [];
	for (let i = 0; i < queue.length; i++) {
		if (queue.length > limit) return { distance: new Map(), truncated: true };
		const code = queue[i]!;
		if (code % SIZE === out) solved.push(code);
		neighbours(puzzle, code, pos, grid, pow, (next) => {
			if (!distance.has(next)) {
				distance.set(next, -1);
				queue.push(next);
			}
		});
	}
	for (const code of solved) distance.set(code, 0);
	for (let i = 0; i < solved.length; i++) {
		const d = distance.get(solved[i]!)! + 1;
		neighbours(puzzle, solved[i]!, pos, grid, pow, (next) => {
			if (distance.get(next) === -1) {
				distance.set(next, d);
				solved.push(next);
			}
		});
	}
	return { distance, truncated: false };
}

/** The fewest moves from a position to the way out, and a first move of such a way (null: already out, or no way) */
export function bestMove(puzzle: Pick<SlidePuzzle, 'blocks'>, at: Positions): { moves: number; move: Move | null } | null {
	if (isSolved(puzzle, at)) return { moves: 0, move: null };
	const { pos, grid, pow } = scratch(puzzle);
	const out = SIZE - puzzle.blocks[0]!.length;
	const start = encode(at);
	/** Per position reached: the first move of the way there (block * 8 + to), -1 for the start */
	const first = new Map<number, number>([[start, -1]]);
	let layer = [start];
	let found = -1;
	for (let depth = 1; layer.length; depth++) {
		const next: number[] = [];
		for (const code of layer) {
			const via = first.get(code)!;
			const hit = neighbours(puzzle, code, pos, grid, pow, (to, block, position) => {
				if (first.has(to)) return false;
				const move = via < 0 ? block * 8 + position : via;
				first.set(to, move);
				if (block === 0 && position === out) {
					found = move;
					return true;
				}
				next.push(to);
				return false;
			});
			if (hit) return { moves: depth, move: { block: found >> 3, to: found & 7 } };
		}
		layer = next;
	}
	return null;
}

