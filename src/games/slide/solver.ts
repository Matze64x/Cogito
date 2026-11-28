/**
 * Breadth-first search over Slide positions: the fewest moves (a move slides one block any distance)
 * to get the marked block out, and the move that starts such a way. Positions are coded as one
 * number (each block's position a base-6 digit).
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

export interface Explored {
	/** Every position reachable from the start, by code: its distance (fewest moves) to a solved one, or -1 if none is reachable */
	readonly distance: ReadonlyMap<number, number>;
	/** Whether the search stopped at the size limit (then distances are missing) */
	readonly truncated: boolean;
}

/** All positions reachable from `start` and their distances to the way out (moves are reversible) */
export function explore(puzzle: Pick<SlidePuzzle, 'blocks'>, start: Positions, limit = 300_000): Explored {
	const n = puzzle.blocks.length;
	const seen = new Set<number>([encode(start)]);
	const queue: number[] = [encode(start)];
	const solved: number[] = [];
	for (let i = 0; i < queue.length; i++) {
		if (queue.length > limit) return { distance: new Map(), truncated: true };
		const at = decode(queue[i]!, n);
		if (isSolved(puzzle, at)) solved.push(queue[i]!);
		for (const move of movesFrom(puzzle, at)) {
			const code = encode(applyMove(at, move));
			if (!seen.has(code)) {
				seen.add(code);
				queue.push(code);
			}
		}
	}
	const distance = new Map<number, number>();
	for (const code of seen) distance.set(code, -1);
	const front = [...solved];
	for (const code of front) distance.set(code, 0);
	for (let i = 0; i < front.length; i++) {
		const d = distance.get(front[i]!)!;
		const at = decode(front[i]!, n);
		for (const move of movesFrom(puzzle, at)) {
			const code = encode(applyMove(at, move));
			if (distance.get(code) === -1) {
				distance.set(code, d + 1);
				front.push(code);
			}
		}
	}
	return { distance, truncated: false };
}

/** The fewest moves from a position to the way out, and a first move of such a way (null: already out, or no way) */
export function bestMove(puzzle: Pick<SlidePuzzle, 'blocks'>, at: Positions): { moves: number; move: Move | null } | null {
	if (isSolved(puzzle, at)) return { moves: 0, move: null };
	// breadth-first from here, remembering each position's first move
	const first = new Map<number, Move | null>([[encode(at), null]]);
	let layer: number[][] = [[...at]];
	for (let depth = 1; layer.length; depth++) {
		const next: number[][] = [];
		for (const from of layer) {
			const via = first.get(encode(from));
			for (const move of movesFrom(puzzle, from)) {
				const to = applyMove(from, move);
				const code = encode(to);
				if (first.has(code)) continue;
				const start = via ?? move;
				first.set(code, start);
				if (isSolved(puzzle, to)) return { moves: depth, move: start };
				next.push(to);
			}
		}
		layer = next;
	}
	return null;
}
