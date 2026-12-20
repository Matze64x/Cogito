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

/** The colors (the palette's first 8: red, blue, green, yellow, orange, cyan, pink, purple) by family: warm, cool, green */
const FAMILY: readonly number[] = [0, 1, 2, 0, 0, 1, 0, 1];

export const PAIRS_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

export function generatePairs(level: Level, random: Random): PairsPuzzle {
	const spec = LEVELS[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	const pairs = (spec.rows * spec.cols) / 2;
	// every shape once before any comes again (at most twice: 18 pairs, 10 shapes); a shape's second
	// color is from another family than its first, so the two can't be mistaken for each other
	const shapes = random.shuffle(Array.from({ length: SHAPES }, (_, s) => s));
	const first = new Map<number, number>();
	const symbols: number[] = [];
	for (let i = 0; i < pairs; i++) {
		const shape = shapes[i % SHAPES]!;
		const before = first.get(shape);
		const colors = before === undefined ? [...Array(COLORS).keys()] : [...Array(COLORS).keys()].filter((c) => FAMILY[c] !== FAMILY[before]);
		const color = random.pick(colors);
		first.set(shape, color);
		symbols.push(shape + color * SHAPES);
	}
	return { rows: spec.rows, cols: spec.cols, cards: random.shuffle([...symbols, ...symbols]) };
}
