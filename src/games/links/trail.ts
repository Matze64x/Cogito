/**
 * Making Trail puzzles: a random line through every cell (a random walk over such lines, by
 * "backbite" moves, from a snake), a wall on every edge the line doesn't use, then walls taken away
 * one by one, in random order, as long as the line stays the only way. Easy levels keep some walls
 * that could go; the top level keeps only those it needs.
 */
import type { Level } from '../levels';
import type { Random } from '../random';
import { makePuzzle, neighbours, WALL_DOWN, WALL_RIGHT, type LinksPuzzle } from './puzzle';
import { isUnique } from './solver';

interface LevelSpec {
	readonly size: number;
	/** Share of the walls that could go which stay anyway (more walls: fewer ways to try) */
	readonly keep: number;
}

const LEVELS: readonly LevelSpec[] = [
	{ size: 5, keep: 0.4 },
	{ size: 6, keep: 0.25 },
	{ size: 7, keep: 0.15 },
	{ size: 8, keep: 0.05 },
	{ size: 9, keep: 0 },
];

export const TRAIL_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

function specOf(level: Level): LevelSpec {
	const spec = LEVELS[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	return spec;
}

/** A random line through every cell of a size×size grid */
export function randomTrail(size: number, random: Random): number[] {
	const cells = size * size;
	const grid = { width: size, height: size };
	const path: number[] = [];
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) path.push(y * size + (y % 2 ? size - 1 - x : x));
	const at = new Int32Array(cells);
	const index = (from: number, to: number) => {
		for (let i = from; i <= to; i++) at[path[i]!] = i;
	};
	const reverse = (from: number, to: number) => {
		for (let i = from, j = to; i < j; i++, j--) [path[i], path[j]] = [path[j]!, path[i]!];
		index(from, to);
	};
	index(0, cells - 1);
	for (let move = 0; move < cells * 40; move++) {
		// (work on either end)
		if (random.next() < 0.5) reverse(0, cells - 1);
		const last = cells - 1;
		const end = path[last]!;
		const options = neighbours(grid, end).filter((n) => n !== path[last - 1]);
		if (!options.length) continue;
		// join the end to a neighbour on the line; the part after that neighbour turns round
		reverse(at[random.pick(options)]! + 1, last);
	}
	return path;
}

export interface GenerateOptions {
	readonly budgetMs?: number;
}

export function generateTrail(level: Level, random: Random, { budgetMs = 3000 }: GenerateOptions = {}): LinksPuzzle {
	const { size, keep } = specOf(level);
	const start = Date.now();
	const line = randomTrail(size, random);
	const walls = new Array<number>(size * size).fill(0);
	const used = new Set(line.slice(1).map((c, i) => `${Math.min(c, line[i]!)}-${Math.max(c, line[i]!)}`));
	const edges: { cell: number; side: number }[] = [];
	for (let c = 0; c < size * size; c++) {
		if (c % size < size - 1 && !used.has(`${c}-${c + 1}`)) edges.push({ cell: c, side: WALL_RIGHT });
		if (c + size < size * size && !used.has(`${c}-${c + size}`)) edges.push({ cell: c, side: WALL_DOWN });
	}
	for (const { cell, side } of edges) walls[cell]! |= side;
	for (const { cell, side } of random.shuffle(edges)) {
		if (Date.now() - start > budgetMs) break;
		if (random.next() < keep) continue;
		walls[cell]! &= ~side;
		if (!isUnique(makePuzzle(size, size, [line], walls)!, 50_000)) walls[cell]! |= side;
	}
	return makePuzzle(size, size, [line], walls)!;
}
