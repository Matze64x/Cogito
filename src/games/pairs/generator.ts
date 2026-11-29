/** Making Pairs games: as many different symbols as the level has pairs, each on two cards, shuffled. */
import type { Level } from '../levels';
import type { Random } from '../random';
import { COLORS, SHAPES, type PairsPuzzle } from './puzzle';

const LEVELS: readonly { readonly rows: number; readonly cols: number }[] = [
	{ rows: 4, cols: 3 },
	{ rows: 4, cols: 4 },
	{ rows: 5, cols: 4 },
	{ rows: 6, cols: 5 },
	{ rows: 6, cols: 6 },
];

export const PAIRS_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

export function generatePairs(level: Level, random: Random): PairsPuzzle {
	const spec = LEVELS[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	const pairs = (spec.rows * spec.cols) / 2;
	// (every shape before any repeats, each in a colour of its own: symbols easy to tell apart)
	const shapes = random.shuffle(Array.from({ length: SHAPES }, (_, s) => s));
	const symbols: number[] = [];
	const used = new Set<number>();
	for (let i = 0; symbols.length < pairs; i++) {
		const symbol = shapes[i % SHAPES]! + random.int(COLORS) * SHAPES;
		if (used.has(symbol)) continue;
		used.add(symbol);
		symbols.push(symbol);
	}
	return { rows: spec.rows, cols: spec.cols, cards: random.shuffle([...symbols, ...symbols]) };
}
