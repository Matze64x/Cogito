/**
 * Solving Stacks: A* over positions, with the number of runs (stretches of one color within a
 * stack) above the number of full stacks at the end as the estimate. A move lowers the run count by at most one
 * (a run laid onto its color joins it), and a solved position has one run per color, so the estimate
 * never says too much and the first way found is one of the fewest moves. Positions are compared with
 * their stacks sorted (which stack holds what doesn't matter). On 12 colors that takes up to ~0.7 s
 * on a desktop, too long for a hint on a phone: hints look only briefly for the fewest, then a greedier
 * search (the estimate weighted) finds a way in milliseconds, a few moves longer. The fewest for the
 * whole puzzle is worked out when it's made (in the worker) and stored with it.
 */
import { isDone, isPlain, isSolved, moveCount, applyMove, type Move, type Stacks } from './puzzle';

export interface Solution {
	readonly moves: readonly Move[];
	/** No way is shorter (else: a way, found by the greedier search) */
	readonly fewest: boolean;
}

/** Positions the greedy search looks at before it gives up (it finds ways within a few thousand) */
const GREEDY_LIMIT = 100_000;
const GREEDY_WEIGHT = 4;
/** Positions each search of `goodWay` may look at */
const GOOD_LIMIT = 40_000;

/** Runs of one color, over all stacks */
function runs(stacks: Stacks): number {
	let n = 0;
	for (const s of stacks) for (let i = 0; i < s.length; i++) if (i === 0 || s[i] !== s[i - 1]) n++;
	return n;
}

const keyOf = (stacks: Stacks) => [...stacks].sort().join(',');

/** The moves worth trying from a position (a full stack of one color stays; one empty target is as good as another) */
export function movesFrom(stacks: Stacks, capacity: number): Move[] {
	const moves: Move[] = [];
	const firstEmpty = stacks.indexOf('');
	for (let from = 0; from < stacks.length; from++) {
		const s = stacks[from]!;
		if (!s || isDone(s, capacity)) continue;
		const plain = isPlain(s);
		for (let to = 0; to < stacks.length; to++) {
			if (stacks[to] === '' && (plain || to !== firstEmpty)) continue;
			if (moveCount(stacks, capacity, from, to)) moves.push({ from, to });
		}
	}
	return moves;
}

/** A min-heap of node numbers by priority */
class Heap {
	readonly #items: number[] = [];
	readonly #priority: number[];
	constructor(priority: number[]) {
		this.#priority = priority;
	}
	get size(): number {
		return this.#items.length;
	}
	push(item: number) {
		const items = this.#items;
		const p = this.#priority;
		let i = items.push(item) - 1;
		while (i > 0) {
			const up = (i - 1) >> 1;
			if (p[items[up]!]! <= p[item]!) break;
			items[i] = items[up]!;
			i = up;
		}
		items[i] = item;
	}
	pop(): number {
		const items = this.#items;
		const p = this.#priority;
		const top = items[0]!;
		const last = items.pop()!;
		if (items.length) {
			let i = 0;
			for (;;) {
				let child = 2 * i + 1;
				if (child >= items.length) break;
				if (child + 1 < items.length && p[items[child + 1]!]! < p[items[child]!]!) child++;
				if (p[items[child]!]! >= p[last]!) break;
				items[i] = items[child]!;
				i = child;
			}
			items[i] = last;
		}
		return top;
	}
}

/** One search: a solution, null if there is none (every position reached was looked at), undefined if it gave up */
function search(start: Stacks, capacity: number, sorted: number, weight: number, limit: number): readonly Move[] | null | undefined {
	const positions: Stacks[] = [start];
	const cost: number[] = [0];
	const parent: number[] = [-1];
	const via: (Move | null)[] = [null];
	const priority: number[] = [];
	const best = new Map<string, number>([[keyOf(start), 0]]);
	// (ties: the deeper position first, it's nearer an end)
	const rate = (stacks: Stacks, g: number) => (g + weight * (runs(stacks) - sorted)) * 1024 - g;
	priority.push(rate(start, 0));
	const open = new Heap(priority);
	open.push(0);
	let looked = 0;
	while (open.size) {
		const node = open.pop();
		const stacks = positions[node]!;
		const g = cost[node]!;
		if (best.get(keyOf(stacks))! < g) continue;
		if (isSolved(stacks, capacity)) {
			const moves: Move[] = [];
			for (let n = node; parent[n]! >= 0; n = parent[n]!) moves.push(via[n]!);
			return moves.reverse();
		}
		if (++looked > limit) return undefined;
		for (const move of movesFrom(stacks, capacity)) {
			const next = applyMove(stacks, capacity, move);
			const key = keyOf(next);
			const known = best.get(key);
			if (known !== undefined && known <= g + 1) continue;
			best.set(key, g + 1);
			const id = positions.push(next) - 1;
			cost.push(g + 1);
			parent.push(node);
			via.push(move);
			priority.push(rate(next, g + 1));
			open.push(id);
		}
	}
	return null;
}

/**
 * A way to sort the stacks from here: the fewest moves if found within `exactLimit` positions looked
 * at, else some way. Null if there is none (a dead end), undefined if the searches gave up.
 */
export function solve(stacks: Stacks, capacity: number, exactLimit = 5_000): Solution | null | undefined {
	// (solved: one run per full stack; a color may fill two)
	const sorted = stacks.join('').length / capacity;
	const exact = search(stacks, capacity, sorted, 1, exactLimit);
	if (exact !== undefined) return exact && { moves: exact, fewest: true };
	const greedy = search(stacks, capacity, sorted, GREEDY_WEIGHT, GREEDY_LIMIT);
	return greedy && { moves: greedy, fewest: false };
}

/**
 * A short way when the fewest moves are out of reach (doubled colors: the exact search took up to
 * ~20 s): the shortest of a few searches weighted less and less greedily, each with a budget.
 */
export function goodWay(stacks: Stacks, capacity: number): Solution | null {
	const sorted = stacks.join('').length / capacity;
	let best: readonly Move[] | null = null;
	for (const weight of [GREEDY_WEIGHT, 2, 1.5]) {
		const way = search(stacks, capacity, sorted, weight, GOOD_LIMIT);
		if (way && (!best || way.length < best.length)) best = way;
	}
	return best && { moves: best, fewest: false };
}
