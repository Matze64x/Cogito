/**
 * Pairs: cards face down in a grid, each symbol on exactly two of them. Turn two at a time; a pair
 * stays face up, two different ones turn back. Find every pair.
 *
 * A symbol is a shape (0–9) in a colour (0–7). Text form: `<rows>x<cols>/<cards>`, row by row, two
 * digits per card: its shape, then its colour.
 */

export const SHAPES = 10;
export const COLORS = 8;
export const SHAPE_NAMES: readonly string[] = ['circle', 'square', 'triangle', 'diamond', 'star', 'heart', 'hexagon', 'cross', 'moon', 'drop'];

export interface PairsPuzzle {
	readonly rows: number;
	readonly cols: number;
	/** Per card: its symbol (shape + colour × SHAPES) */
	readonly cards: readonly number[];
}

export const shapeOf = (symbol: number) => symbol % SHAPES;
export const colorOf = (symbol: number) => Math.floor(symbol / SHAPES);

/** The card with the same symbol */
export function partnerOf(p: PairsPuzzle, card: number): number {
	return p.cards.findIndex((s, c) => c !== card && s === p.cards[card]);
}

export function serializePuzzle(p: PairsPuzzle): string {
	return `${p.rows}x${p.cols}/${p.cards.map((s) => `${shapeOf(s)}${colorOf(s)}`).join('')}`;
}

/** The puzzle, or null if the text isn't one (every symbol exactly twice, 4 to 40 cards) */
export function parsePuzzle(text: string): PairsPuzzle | null {
	const match = /^(\d{1,2})x(\d{1,2})\/([0-9]+)$/.exec(text);
	if (!match) return null;
	const rows = Number(match[1]);
	const cols = Number(match[2]);
	const digits = match[3]!;
	if (rows < 2 || cols < 2 || rows * cols > 40 || digits.length !== rows * cols * 2) return null;
	const cards: number[] = [];
	for (let i = 0; i < digits.length; i += 2) {
		const shape = Number(digits[i]);
		const color = Number(digits[i + 1]);
		if (color >= COLORS) return null;
		cards.push(shape + color * SHAPES);
	}
	const counts = new Map<number, number>();
	for (const s of cards) counts.set(s, (counts.get(s) ?? 0) + 1);
	return [...counts.values()].every((n) => n === 2) ? { rows, cols, cards } : null;
}
