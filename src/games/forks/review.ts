/**
 * After a run: how it went against the best play, and the decisions that cost the most (how much
 * smaller the best swarm still reachable became with each choice).
 */
import { bestFrom, cellLabel, pass, sizesAlong, startLane, type ForksPuzzle } from './puzzle';

export interface Decision {
	/** The row (counted from 0) */
	readonly row: number;
	readonly took: string;
	readonly better: string;
	/** The swarm before the row, after it, and after the better choice */
	readonly before: number;
	readonly after: number;
	readonly betterAfter: number;
	/** How much smaller the best reachable end became */
	readonly cost: number;
}

export interface Review {
	/** The swarm at the end (0 if lost on the way) */
	readonly end: number;
	/** The largest swarm the best play reaches */
	readonly best: number;
	readonly final: number;
	/** The costliest decisions, the worst first (at most `count`) */
	readonly decisions: readonly Decision[];
}

export function review(p: ForksPuzzle, path: readonly number[], count = 3): Review {
	const sizes = sizesAlong(p, path);
	const decisions: Decision[] = [];
	path.forEach((lane, i) => {
		const before = i ? sizes[i - 1]! : p.start;
		const from = i ? path[i - 1]! : startLane(p);
		if (before <= 0) return;
		const ideal = bestFrom(p, i, before, from);
		const now = bestFrom(p, i + 1, sizes[i]!, lane).size;
		const cost = ideal.size - now;
		if (cost <= 0) return;
		const better = p.rows[i]![ideal.path[0]!]!;
		decisions.push({ row: i, took: cellLabel(p.rows[i]![lane]!) || 'nothing', better: cellLabel(better) || 'nothing', before, after: sizes[i]!, betterAfter: pass(before, better), cost });
	});
	decisions.sort((a, b) => b.cost - a.cost || a.row - b.row);
	return { end: path.length === p.rows.length ? (sizes.at(-1) ?? p.start) : 0, best: bestFrom(p, 0, p.start, startLane(p)).size, final: p.final, decisions: decisions.slice(0, count) };
}
