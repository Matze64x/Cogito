/**
 * Search for Bridges solutions (to check that a puzzle has exactly one): bridges are decided one
 * possible bridge at a time, at the island with the fewest undecided ones, pruned by what the
 * numbers still allow; complete assignments count if all islands are connected.
 */
import { isConnected, type BridgesPuzzle } from './puzzle';

export interface CountResult {
	readonly count: number;
	/** The search ran out of nodes before it was sure */
	readonly exhausted: boolean;
}

/** Counts solutions up to `limit`, searching at most `maxNodes` positions; `start` fixes some bridges (-1: undecided) */
export function countSolutions(p: BridgesPuzzle, limit = 2, maxNodes = 200_000, start?: readonly number[]): CountResult {
	const value = start ? [...start] : p.edges.map(() => -1);
	const byIsland = p.islands.map((_, i) => p.edges.flatMap((e, k) => (e.a === i || e.b === i ? [k] : [])));
	let count = 0;
	let nodes = 0;

	/** The most an undecided edge can still take (0 if a crossing edge has bridges) */
	function room(k: number, have: readonly number[]): number {
		if (p.crossing[k]!.some((j) => value[j]! > 0)) return 0;
		const e = p.edges[k]!;
		return Math.min(2, p.islands[e.a]!.need - have[e.a]!, p.islands[e.b]!.need - have[e.b]!);
	}

	function search(): boolean {
		if (++nodes > maxNodes) return true;
		const have = p.islands.map(() => 0);
		p.edges.forEach((e, k) => {
			if (value[k]! > 0) {
				have[e.a]! += value[k]!;
				have[e.b]! += value[k]!;
			}
		});
		// each island: not over its number, and enough room left to reach it
		let pick = -1;
		let pickOpen = Infinity;
		for (let i = 0; i < p.islands.length; i++) {
			const need = p.islands[i]!.need - have[i]!;
			if (need < 0) return false;
			let open = 0;
			let capacity = 0;
			for (const k of byIsland[i]!) {
				if (value[k] !== -1) continue;
				const r = room(k, have);
				capacity += r;
				if (r > 0) open++;
			}
			if (capacity < need) return false;
			if (open > 0 && open < pickOpen) {
				pickOpen = open;
				pick = i;
			}
		}
		if (pick < 0) {
			// nothing left that could change anything: the rest are 0
			const counts = value.map((v) => Math.max(0, v));
			if (p.islands.every((isl, i) => have[i] === isl.need) && isConnected(p, counts)) count++;
			return count >= limit;
		}
		const k = byIsland[pick]!.find((j) => value[j] === -1 && room(j, have) > 0)!;
		const max = room(k, have);
		for (let v = max; v >= 0; v--) {
			value[k] = v;
			if (search()) return true;
		}
		value[k] = -1;
		return false;
	}

	search();
	return { count, exhausted: nodes > maxNodes };
}

export function isUnique(p: BridgesPuzzle, maxNodes = 200_000): boolean {
	const { count, exhausted } = countSolutions(p, 2, maxNodes);
	return count === 1 && !exhausted;
}
