/**
 * Making Stacks puzzles: the blocks dealt at random into full stacks, plus empty ones, kept if well
 * mixed and the solver finds the fewest moves (dealt like this nearly all can be done; 12 colors take
 * the search up to ~0.7 s on a desktop). With doubled colors the exact search takes seconds: the run
 * stores the shortest way a few budgeted searches find (~10 ms, within a few moves of the fewest).
 */
import type { Level } from '../levels';
import type { Random } from '../random';
import { CAPACITY, isDone, type StacksPuzzle } from './puzzle';
import { goodWay, solve } from './solver';

interface LevelSpec {
	readonly colors: number;
	/** How many of the colors fill two stacks (user 2026-12-20: the top levels) */
	readonly doubled: number;
	readonly empty: number;
}

const LEVELS: readonly LevelSpec[] = [
	{ colors: 4, doubled: 0, empty: 2 },
	{ colors: 6, doubled: 0, empty: 2 },
	{ colors: 8, doubled: 0, empty: 2 },
	{ colors: 10, doubled: 0, empty: 2 },
	{ colors: 12, doubled: 0, empty: 2 },
	{ colors: 10, doubled: 3, empty: 2 },
	{ colors: 8, doubled: 8, empty: 2 },
];

/** Positions the search may look at for the fewest moves (the hardest deals need ~60,000) */
const EXACT_LIMIT = 300_000;

export const STACKS_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

/** The blocks dealt into full stacks, then the empty ones */
function deal(spec: LevelSpec, random: Random): string[] {
	const full = spec.colors + spec.doubled;
	// (the doubled colors: the first ones)
	const blocks = random.shuffle(Array.from({ length: full * CAPACITY }, (_, i) => String.fromCharCode(97 + (Math.floor(i / CAPACITY) % spec.colors))));
	const stacks: string[] = [];
	for (let i = 0; i < full; i++) stacks.push(blocks.slice(i * CAPACITY, (i + 1) * CAPACITY).join(''));
	for (let i = 0; i < spec.empty; i++) stacks.push('');
	return stacks;
}

/** Neighbors of one color within the stacks (the fewer, the more mixed) */
function together(stacks: readonly string[]): number {
	let n = 0;
	for (const s of stacks) for (let i = 1; i < s.length; i++) if (s[i] === s[i - 1]) n++;
	return n;
}

export function generateStacks(level: Level, random: Random): StacksPuzzle {
	const spec = LEVELS[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	// (well mixed: at most one block in six lying on its own color)
	const allowed = Math.floor(((spec.colors + spec.doubled) * CAPACITY) / 6);
	for (;;) {
		const stacks = deal(spec, random);
		if (together(stacks) > allowed || stacks.some((s) => isDone(s, CAPACITY))) continue;
		const solution = spec.doubled ? goodWay(stacks, CAPACITY) : solve(stacks, CAPACITY, EXACT_LIMIT);
		if (solution && (solution.fewest || spec.doubled)) return { capacity: CAPACITY, stacks, fewest: solution.moves.length, exact: solution.fewest };
	}
}
