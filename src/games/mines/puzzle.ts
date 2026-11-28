/**
 * Mines: a grid with hidden mines. Opening a cell shows how many of its eight neighbours are mines;
 * open every safe cell. Every puzzle can be solved by reasoning alone from its opening area (no
 * guessing).
 *
 * Text form: `<width>x<height>/<start>/<cells>`: the cell the game opens at, then row by row `.` safe
 * or `*` a mine. The start and its neighbours are always safe.
 */

export interface MinesPuzzle {
	readonly width: number;
	readonly height: number;
	readonly start: number;
	readonly mine: readonly boolean[];
	/** Per cell: how many neighbours are mines */
	readonly count: readonly number[];
	readonly mines: number;
}

export const MIN_SIZE = 5;
export const MAX_SIZE = 14;

/** The (up to eight) cells around `c` */
export function around(p: Pick<MinesPuzzle, 'width' | 'height'>, c: number): number[] {
	const x = c % p.width;
	const y = Math.floor(c / p.width);
	const result: number[] = [];
	for (let dy = -1; dy <= 1; dy++) {
		for (let dx = -1; dx <= 1; dx++) {
			if ((dx || dy) && x + dx >= 0 && x + dx < p.width && y + dy >= 0 && y + dy < p.height) result.push(c + dy * p.width + dx);
		}
	}
	return result;
}

export function makePuzzle(width: number, height: number, start: number, mine: readonly boolean[]): MinesPuzzle | null {
	if (width < MIN_SIZE || width > MAX_SIZE || height < MIN_SIZE || height > MAX_SIZE || mine.length !== width * height) return null;
	const grid = { width, height };
	if (start < 0 || start >= mine.length || mine[start] || around(grid, start).some((n) => mine[n])) return null;
	const mines = mine.filter(Boolean).length;
	if (!mines) return null;
	return { width, height, start, mine, mines, count: mine.map((_, c) => around(grid, c).filter((n) => mine[n]).length) };
}

export function serializePuzzle(p: MinesPuzzle): string {
	return `${p.width}x${p.height}/${p.start}/${p.mine.map((m) => (m ? '*' : '.')).join('')}`;
}

const parsed = new Map<string, MinesPuzzle | null>();

export function parsePuzzle(text: string): MinesPuzzle | null {
	if (parsed.has(text)) return parsed.get(text)!;
	const match = /^(\d{1,2})x(\d{1,2})\/(0|[1-9]\d{0,2})\/([.*]+)$/.exec(text);
	const result = match ? makePuzzle(Number(match[1]), Number(match[2]), Number(match[3]), [...match[4]!].map((ch) => ch === '*')) : null;
	if (parsed.size > 200) parsed.clear();
	parsed.set(text, result);
	return result;
}

/** "R3C4" (counted from 1) */
export function cellName(p: Pick<MinesPuzzle, 'width'>, c: number): string {
	return `R${Math.floor(c / p.width) + 1}C${(c % p.width) + 1}`;
}
