/**
 * Slide puzzles come from a stored list (`puzzles.ts`), made ahead of time by `climb` below: finding
 * hard ones takes minutes of search, far too long (and too much battery) for a phone. A game takes a
 * random puzzle of its level, mirrored top to bottom half the time.
 *
 * `climb`: hill climbing over layouts. A layout's worth is its farthest position (the most moves
 * out); random changes (a block added, removed or moved) are kept when they don't make it worse.
 * Every layout explored offers puzzles for every level its positions fit.
 */
import type { Level } from '../levels';
import type { Random } from '../random';
import { cellsOf, makePuzzle, MAX_BLOCKS, occupancy, parsePuzzle, serializePuzzle, SIZE, type Block, type SlidePuzzle } from './puzzle';
import { STORED } from './puzzles';
import { decode, explore } from './solver';

/** By level: the fewest moves out */
export const SLIDE_RANGES: readonly (readonly [min: number, max: number])[] = [
	[4, 7],
	[8, 12],
	[13, 18],
	[19, 25],
	[26, 99],
];

export const SLIDE_LEVELS: readonly Level[] = SLIDE_RANGES.map((_, i) => i + 1);

/** The level whose range holds a number of moves (0 if none) */
export function levelOfMoves(moves: number): Level | 0 {
	return SLIDE_RANGES.findIndex(([min, max]) => moves >= min && moves <= max) + 1;
}

/** The same puzzle upside down (the marked block's row mirrored too) */
export function mirrored(p: SlidePuzzle): SlidePuzzle {
	const blocks = p.blocks.map((b) => (b.horizontal ? { ...b, line: SIZE - 1 - b.line } : b));
	const start = p.start.map((s, i) => (p.blocks[i]!.horizontal ? s : SIZE - p.blocks[i]!.length - s));
	return makePuzzle(blocks, start)!;
}

/** A stored puzzle of the level, at random, mirrored half the time */
export function generateSlide(level: Level, random: Random): SlidePuzzle {
	const list = STORED[level - 1];
	if (!list?.length) throw new Error(`No such level: ${level}`);
	const puzzle = parsePuzzle(random.pick(list))!;
	return random.next() < 0.5 ? mirrored(puzzle) : puzzle;
}

// ------------------------------------------------------------------ making the stored list

interface Layout {
	readonly blocks: readonly Block[];
	readonly start: readonly number[];
}

function addBlock(layout: Layout, random: Random): Layout | null {
	const marked = layout.blocks[0]!;
	for (let tries = 0; tries < 50; tries++) {
		const horizontal = random.next() < 0.5;
		const line = random.int(SIZE);
		if (horizontal && line === marked.line) continue;
		const block = { horizontal, length: random.next() < 0.7 ? 2 : 3, line };
		const position = random.int(SIZE - block.length + 1);
		const grid = occupancy(layout, layout.start);
		if (cellsOf(block, position).some((c) => grid[c] !== -1)) continue;
		return { blocks: [...layout.blocks, block], start: [...layout.start, position] };
	}
	return null;
}

function removeBlock(layout: Layout, random: Random): Layout | null {
	if (layout.blocks.length < 3) return null;
	const i = 1 + random.int(layout.blocks.length - 1);
	return { blocks: layout.blocks.filter((_, j) => j !== i), start: layout.start.filter((_, j) => j !== i) };
}

function mutate(layout: Layout, random: Random): Layout | null {
	const r = random.next();
	if (r < 0.35 && layout.blocks.length < MAX_BLOCKS) return addBlock(layout, random);
	if (r < 0.55) return removeBlock(layout, random);
	const removed = removeBlock(layout, random);
	return removed && addBlock(removed, random);
}

/**
 * Hill-climbs from random layouts for `ms`, calling `found` with puzzles (text) and their fewest
 * moves: for each explored layout, one random position per level it reaches and its farthest one.
 */
export function climb(random: Random, ms: number, found: (puzzle: string, moves: number) => void): void {
	const end = Date.now() + ms;
	while (Date.now() < end) {
		let layout: Layout = { blocks: [{ horizontal: true, length: 2, line: 2 }], start: [random.int(4)] };
		for (let i = 0; i < 6; i++) layout = addBlock(layout, random) ?? layout;
		let worth = -1;
		// (short climbs from many starts: more different block sets than long ones)
		for (let step = 0; step < 150 && Date.now() < end; step++) {
			const next = step === 0 ? layout : mutate(layout, random);
			if (!next) continue;
			const { distance, truncated } = explore(next, next.start, 100_000);
			if (truncated) continue;
			const byLevel = new Map<number, number[]>();
			let farthest = -1;
			let farthestCode = 0;
			for (const [code, d] of distance) {
				if (d > farthest) [farthest, farthestCode] = [d, code];
				const level = levelOfMoves(d);
				if (level) (byLevel.get(level) ?? byLevel.set(level, []).get(level)!).push(code);
			}
			for (const codes of byLevel.values()) {
				const code = random.pick(codes);
				found(serializePuzzle(makePuzzle(next.blocks, decode(code, next.blocks.length))!), distance.get(code)!);
			}
			if (farthest > 0) found(serializePuzzle(makePuzzle(next.blocks, decode(farthestCode, next.blocks.length))!), farthest);
			if (farthest >= worth) {
				layout = next;
				worth = farthest;
			}
		}
	}
}
