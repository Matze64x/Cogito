/**
 * Making Bridges puzzles: islands grow out from one, each new one at the end of a fresh bridge (one
 * or two) from an island already placed, never on or across a bridge, never next to another island;
 * then a few extra bridges between islands that see each other close loops. The numbers follow from
 * the bridges; the search makes sure they allow no other way.
 */
import type { Level } from '../levels';
import type { Random } from '../random';
import { makePuzzle, type BridgesPuzzle } from './puzzle';
import { isUnique } from './solver';

interface LevelSpec {
	readonly size: number;
	readonly islands: readonly [min: number, max: number];
}

const LEVELS: readonly LevelSpec[] = [
	{ size: 7, islands: [8, 10] },
	{ size: 8, islands: [12, 14] },
	{ size: 9, islands: [16, 19] },
	{ size: 10, islands: [21, 25] },
	{ size: 11, islands: [27, 32] },
];

export const BRIDGES_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

function specOf(level: Level): LevelSpec {
	const spec = LEVELS[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	return spec;
}

const STEPS = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
] as const;

/** A random layout: island cells and bridges (keyed `<cell a>-<cell b>`, a < b), or null if it got stuck short */
function randomLayout(size: number, target: number, random: Random): { islands: number[]; bridges: Map<string, number> } | null {
	const island = new Set<number>();
	/** Cells under a bridge */
	const water = new Set<number>();
	const bridges = new Map<string, number>();
	const at = (x: number, y: number) => y * size + x;
	const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size;
	const nextToIsland = (x: number, y: number) => STEPS.some(([dx, dy]) => inside(x + dx, y + dy) && island.has(at(x + dx, y + dy)));
	const join = (a: number, b: number, n: number, path: number[]) => {
		bridges.set(`${Math.min(a, b)}-${Math.max(a, b)}`, n);
		for (const c of path) water.add(c);
	};
	const count = () => (random.next() < 0.6 ? 1 : 2);

	island.add(at(random.int(size), random.int(size)));
	for (let tries = 0; island.size < target && tries < 2000; tries++) {
		const from = random.pick([...island]);
		const [dx, dy] = random.pick(STEPS);
		const length = 2 + random.int(Math.max(1, Math.floor(size / 2)));
		let [x, y] = [from % size, Math.floor(from / size)];
		const path: number[] = [];
		let ok = true;
		for (let i = 1; i <= length; i++) {
			x += dx;
			y += dy;
			const c = at(x, y);
			if (!inside(x, y) || island.has(c) || water.has(c)) {
				ok = false;
				break;
			}
			if (i < length) path.push(c);
		}
		if (!ok) continue;
		const c = at(x, y);
		// (no island right next to another: a bridge needs water to lie on)
		if (nextToIsland(x, y)) continue;
		island.add(c);
		join(from, c, count(), path);
	}
	if (island.size < target) return null;

	// extra bridges between islands that see each other over open water: loops
	for (const a of island) {
		for (const [dx, dy] of [STEPS[0], STEPS[2]]) {
			if (random.next() > 0.3) continue;
			let [x, y] = [a % size, Math.floor(a / size)];
			const path: number[] = [];
			for (;;) {
				x += dx;
				y += dy;
				if (!inside(x, y) || water.has(at(x, y))) break;
				const c = at(x, y);
				if (island.has(c)) {
					if (path.length && !bridges.has(`${a}-${c}`)) join(a, c, count(), path);
					break;
				}
				path.push(c);
			}
		}
	}
	return { islands: [...island], bridges };
}

export interface GenerateOptions {
	readonly budgetMs?: number;
}

export function generateBridges(level: Level, random: Random, { budgetMs = 3000 }: GenerateOptions = {}): BridgesPuzzle {
	const { size, islands } = specOf(level);
	const start = Date.now();
	for (let attempt = 0; ; attempt++) {
		// (past the budget, fewer islands: easier to make unique)
		const late = Date.now() - start > budgetMs;
		const target = late ? islands[0] - 2 : islands[0] + random.int(islands[1] - islands[0] + 1);
		if (attempt > 100_000) throw new Error(`No ${size}×${size} Bridges puzzle found`);
		const layout = randomLayout(size, target, random);
		if (!layout) continue;
		const puzzle = makePuzzle(size, size, layout.islands, layout.bridges);
		if (puzzle && isUnique(puzzle, 50_000)) return puzzle;
	}
}
