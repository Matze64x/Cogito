/**
 * Hints, in order: too many bridges somewhere (compared with the solution); else an island that
 * needs certain bridges whatever happens (all it can still get, or more than its other neighbours
 * can give); else one bridge of the solution.
 */
import { bridgesAt, type BridgesPuzzle } from './puzzle';
import { setBridges, type BridgesProgress } from './progress';

export interface BridgesHint {
	readonly kind: 'mistake' | 'step' | 'reveal';
	readonly title: string;
	readonly technique: null;
	readonly nudge: string;
	readonly explanation: string;
	readonly result: string;
	readonly tip: string | null;
	/** The island to look at (stage 1 on), if any */
	readonly island: number | null;
	/** The bridges it leads to: per edge, the count it should have */
	readonly set: ReadonlyMap<number, number>;
}

const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

export function islandName(p: BridgesPuzzle, i: number): string {
	const c = p.islands[i]!.cell;
	return `the ${p.islands[i]!.need} at R${Math.floor(c / p.width) + 1}C${(c % p.width) + 1}`;
}

export function findHint(p: BridgesPuzzle, counts: BridgesProgress): BridgesHint | null {
	const over = counts.findIndex((n, k) => n > p.solution[k]!);
	if (over >= 0) {
		const e = p.edges[over]!;
		const right = p.solution[over]!;
		return {
			kind: 'mistake',
			title: 'Too many bridges',
			technique: null,
			nudge: 'Somewhere there are more bridges than the puzzle allows.',
			explanation: `Between ${islandName(p, e.a)} and ${islandName(p, e.b)}.`,
			result: right ? `Keep ${plural(right, 'bridge')} there.` : 'Take the bridge away.',
			tip: null,
			island: e.a,
			set: new Map([[over, right]]),
		};
	}
	const have = bridgesAt(p, counts);
	const room = (k: number) => {
		if (p.crossing[k]!.some((j) => counts[j]! > 0)) return 0;
		const e = p.edges[k]!;
		return Math.min(2 - counts[k]!, p.islands[e.a]!.need - have[e.a]!, p.islands[e.b]!.need - have[e.b]!);
	};
	for (let i = 0; i < p.islands.length; i++) {
		const need = p.islands[i]!.need - have[i]!;
		if (need <= 0) continue;
		const mine = p.edges.flatMap((e, k) => (e.a === i || e.b === i ? [k] : []));
		const rooms = new Map(mine.map((k) => [k, room(k)]));
		const capacity = [...rooms.values()].reduce((a, b) => a + b, 0);
		const set = new Map<number, number>();
		for (const [k, r] of rooms) {
			const atLeast = need - (capacity - r);
			if (atLeast > 0) set.set(k, counts[k]! + atLeast);
		}
		if (!set.size) continue;
		const all = need === capacity;
		const neighbours = [...rooms.values()].filter((r) => r > 0).length;
		return {
			kind: 'step',
			title: all ? 'Every bridge it can get' : 'More than the others can give',
			technique: null,
			nudge: `Look at ${islandName(p, i)}: it still needs ${plural(need, 'bridge')}.`,
			explanation: all
				? `${neighbours === 1 ? 'Its one neighbour' : `Its ${neighbours} neighbours`} can give it at most ${capacity} more: exactly what it needs, so it gets every one.`
				: `Its neighbours can give it at most ${capacity} more (2 each at most, fewer where a neighbour is nearly done or a bridge is in the way): whichever way it goes, some are certain.`,
			result: [...set.values()].reduce((sum, n, j) => sum + n - counts[[...set.keys()][j]!]!, 0) === 1 ? 'Build the highlighted bridge.' : 'Build the highlighted bridges.',
			tip: null,
			island: i,
			set,
		};
	}
	const missing = counts.findIndex((n, k) => n < p.solution[k]!);
	if (missing < 0) return null;
	const e = p.edges[missing]!;
	return {
		kind: 'reveal',
		title: 'A bridge',
		technique: null,
		nudge: 'No island’s bridges are certain from its number alone: think about keeping all islands connected.',
		explanation: `There’s a bridge between ${islandName(p, e.a)} and ${islandName(p, e.b)}.`,
		result: 'Build the highlighted bridge.',
		tip: null,
		island: null,
		set: new Map([[missing, counts[missing]! + 1]]),
	};
}

export function applyHint(counts: BridgesProgress, hint: BridgesHint): BridgesProgress {
	let next = counts;
	for (const [k, n] of hint.set) next = setBridges(next, k, n);
	return next;
}
