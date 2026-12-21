/**
 * Making Forks runs: row after row of gates and enemy groups. Gates' numbers come from a small range
 * per level that widens along the run (low levels stay at a glance: +3 or +7?); enemy groups are a
 * share of the swarm the best play has by then, so they stay a threat. The final group is a share of
 * the best possible swarm at the end: the higher the level, the closer to the best play it takes.
 */
import type { Level } from '../levels';
import type { Random } from '../random';
import { bestFrom, pass, sizesAlong, startLane, type Cell, type ForksPuzzle } from './puzzle';

interface LevelSpec {
	readonly lanes: number;
	readonly step: 0 | 1;
	readonly rows: number;
	/** Milliseconds from row to row */
	readonly pace: number;
	/** Which cells may appear, with weights */
	readonly cells: Readonly<Partial<Record<Cell['kind'], number>>>;
	/** The largest multiplier */
	readonly mul: number;
	/** The largest number on a + gate at the start, and at the end of the run (− gates: half) */
	readonly add: readonly [start: number, end: number];
	/** The final group as a share of the best swarm possible at the end */
	readonly final: number;
}

const LEVELS: readonly LevelSpec[] = [
	{ lanes: 2, step: 0, rows: 14, pace: 2600, cells: { add: 3, sub: 2 }, mul: 1, add: [6, 12], final: 0.6 },
	{ lanes: 2, step: 0, rows: 16, pace: 2300, cells: { add: 3, sub: 2, mul: 1 }, mul: 2, add: [8, 16], final: 0.65 },
	{ lanes: 3, step: 0, rows: 18, pace: 2100, cells: { add: 3, sub: 2, mul: 1, enemy: 2 }, mul: 2, add: [10, 24], final: 0.7 },
	{ lanes: 3, step: 1, rows: 20, pace: 1900, cells: { add: 3, sub: 2, mul: 1, div: 1, enemy: 2 }, mul: 2, add: [12, 30], final: 0.75 },
	{ lanes: 4, step: 1, rows: 24, pace: 1600, cells: { add: 3, sub: 2, mul: 1, div: 1, enemy: 3, none: 1 }, mul: 3, add: [15, 40], final: 0.8 },
];

export const FORKS_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

const START = 5;

/** A random cell of the level's kinds for row `row`, enemy groups fitting a swarm of about `size` */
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
			return { kind, n: upTo(add / 2) };
		case 'mul':
			return { kind, n: 2 + random.int(spec.mul - 1) };
		case 'div':
			return { kind, n: 2 };
		case 'enemy':
			return { kind, n: Math.max(1, Math.round(size * (0.2 + random.next() * 0.5))) };
		case 'none':
			return { kind };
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

/** A run, or null if even the best play ends with too small a swarm to have a final group worth beating */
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
	const puzzle = { lanes: spec.lanes, step: spec.step, start: START, pace: spec.pace, rows, final: 1 };
	const best = bestFrom(puzzle, 0, START, startLane(puzzle)).size;
	// (never won without steering: the final group outnumbers every run that keeps to one lane)
	const straight = Math.max(...Array.from({ length: spec.lanes }, (_, l) => sizesAlong(puzzle, rows.map(() => l)).at(-1)!));
	const final = Math.max(straight, Math.round(best * spec.final));
	if (best < 2 * START || final >= best) return null;
	return { ...puzzle, final };
}
