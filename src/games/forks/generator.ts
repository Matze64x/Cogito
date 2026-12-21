/**
 * Making Forks runs: row after row of gates. Their numbers come from a small range per level that
 * widens along the run (low levels stay at a glance: +3 or +7?); from 3 points on − gates grow with
 * the blob the best play has by then, so they stay a threat. The goal is a share of the best possible
 * size at the end: the higher the level, the closer to the best play it takes.
 */
import type { Level } from '../levels';
import type { Random } from '../random';
import { bestFrom, pass, sizesAlong, type Cell, type ColorLies, type ForksPuzzle } from './puzzle';

interface LevelSpec {
	readonly lanes: number;
	readonly rows: number;
	/** Milliseconds from row to row */
	readonly pace: number;
	/** Which cells may appear, with weights */
	readonly cells: Readonly<Partial<Record<Cell['kind'], number>>>;
	/** The largest multiplier */
	readonly mul: number;
	/** The largest number on a + gate at the start, and at the end of the run (− gates: half) */
	readonly add: readonly [start: number, end: number];
	/** The goal as a share of the best size possible at the end */
	readonly goal: number;
	/** − gates grow with the blob */
	readonly scaled: boolean;
	/** How the gates' colors lie (null: honest) */
	readonly colors: ColorLies['mode'] | null;
}

const LEVELS: readonly LevelSpec[] = [
	{ lanes: 2, rows: 20, pace: 1700, cells: { add: 3, sub: 2 }, mul: 1, add: [6, 12], goal: 0.6, scaled: false, colors: null },
	{ lanes: 2, rows: 22, pace: 1550, cells: { add: 3, sub: 2, mul: 1 }, mul: 2, add: [8, 16], goal: 0.65, scaled: false, colors: null },
	{ lanes: 3, rows: 24, pace: 1450, cells: { add: 3, sub: 3, mul: 1 }, mul: 2, add: [10, 24], goal: 0.7, scaled: true, colors: null },
	{ lanes: 3, rows: 26, pace: 1300, cells: { add: 3, sub: 3, mul: 1, div: 1 }, mul: 2, add: [12, 30], goal: 0.75, scaled: true, colors: 'swap' },
	{ lanes: 4, rows: 30, pace: 1150, cells: { add: 3, sub: 3, mul: 1, div: 1, none: 1 }, mul: 3, add: [15, 40], goal: 0.8, scaled: true, colors: 'random' },
];

export const FORKS_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

const START = 5;

/** A random cell of the level's kinds for row `row`, for a blob of about `size` */
function randomCell(spec: LevelSpec, row: number, size: number, random: Random): Cell {
	// (no more multiplying once big: the numbers would get out of hand)
	const kinds = (Object.entries(spec.cells) as [Cell['kind'], number][]).filter(([kind]) => kind !== 'mul' || size < 150);
	const add = spec.add[0] + ((spec.add[1] - spec.add[0]) * row) / Math.max(1, spec.rows - 1);
	let pick = random.next() * kinds.reduce((sum, [, w]) => sum + w, 0);
	const [kind] = kinds.find(([, w]) => (pick -= w) < 0) ?? kinds[0]!;
	const upTo = (n: number) => 1 + random.int(Math.max(1, Math.round(n)));
	switch (kind) {
		case 'add':
			return { kind, n: upTo(add) };
		case 'sub':
			return { kind, n: upTo(spec.scaled ? Math.max(add / 2, size * 0.35) : add / 2) };
		case 'mul':
			return { kind, n: 2 + random.int(spec.mul - 1) };
		case 'div':
			return { kind, n: 2 };
		default:
			return { kind: 'none' };
	}
}

const sameCell = (a: Cell, b: Cell) => a.kind === b.kind && (a.kind === 'none' || a.n === (b as { n: number }).n);

export function generateForks(level: Level, random: Random): ForksPuzzle {
	const spec = LEVELS[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	for (;;) {
		const run = makeRun(spec, random);
		if (run) return run;
	}
}

/** A run, or null if even the best play ends too small for a goal worth reaching */
function makeRun(spec: LevelSpec, random: Random): ForksPuzzle | null {
	const rows: Cell[][] = [];
	// (about the swarm good play has by each row: the best of the row from the one before)
	let size = START;
	for (let i = 0; i < spec.rows; i++) {
		let row: Cell[];
		do row = Array.from({ length: spec.lanes }, () => randomCell(spec, i, size, random));
		// (a real choice: not all lanes alike, and not all of them costly)
		while (row.every((c) => sameCell(c, row[0]!)) || row.every((c) => pass(size, c) < size));
		rows.push(row);
		size = Math.max(...row.map((c) => pass(size, c)));
	}
	const puzzle = { lanes: spec.lanes, step: 0 as const, start: START, pace: spec.pace, rows, goal: 1, colors: spec.colors && { mode: spec.colors, seed: random.int(2 ** 31) } };
	const best = bestFrom(puzzle, 0, START).size;
	// (never won without steering: the goal is beyond every run that keeps to one lane)
	const straight = Math.max(...Array.from({ length: spec.lanes }, (_, l) => sizesAlong(puzzle, rows.map(() => l)).at(-1)!));
	const goal = Math.max(straight + 1, Math.round(best * spec.goal));
	// (and not much harder than the level means: a run where one lane nearly does it is made again)
	if (best < 2 * START || goal > best * (spec.goal + 0.08)) return null;
	return { ...puzzle, goal };
}
