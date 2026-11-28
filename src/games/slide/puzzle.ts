/**
 * Slide: blocks on a 6×6 grid, each sliding only along its length (a horizontal one left and right,
 * a vertical one up and down). Slide them out of the way until the marked block reaches the exit on
 * the right of its row. A move slides one block any distance.
 *
 * Text form: `6x6/<cells>`, row by row: `.` empty, a letter per block (`a` is the marked one; every
 * block is 2 or 3 cells in a straight line).
 */

export const SIZE = 6;
export const MIN_LENGTH = 2;
export const MAX_LENGTH = 3;
/** At most this many blocks (a–o): the state code must fit a double exactly (6^15 < 2^53) */
export const MAX_BLOCKS = 15;

export interface Block {
	readonly horizontal: boolean;
	readonly length: number;
	/** The row of a horizontal block, the column of a vertical one */
	readonly line: number;
}

export interface SlidePuzzle {
	/** Block 0 is the marked one: horizontal, in the exit row */
	readonly blocks: readonly Block[];
	/** Where each block starts: the column of a horizontal block's left end, the row of a vertical one's top */
	readonly start: Positions;
}

export type Positions = readonly number[];

/** The marked block is out when its right end reaches the right side */
export function isSolved(puzzle: Pick<SlidePuzzle, 'blocks'>, at: Positions): boolean {
	return at[0] === SIZE - puzzle.blocks[0]!.length;
}

/** The cells a block covers at a position */
export function cellsOf(block: Block, position: number): number[] {
	return Array.from({ length: block.length }, (_, i) => (block.horizontal ? block.line * SIZE + position + i : (position + i) * SIZE + block.line));
}

/** Per cell: the block covering it, or -1 */
export function occupancy(puzzle: Pick<SlidePuzzle, 'blocks'>, at: Positions): Int8Array {
	const grid = new Int8Array(SIZE * SIZE).fill(-1);
	puzzle.blocks.forEach((b, i) => {
		for (const c of cellsOf(b, at[i]!)) grid[c] = i;
	});
	return grid;
}

/** How far a block can go: its lowest and highest position with the others where they are */
export function rangeOf(puzzle: Pick<SlidePuzzle, 'blocks'>, at: Positions, index: number, grid = occupancy(puzzle, at)): [number, number] {
	const b = puzzle.blocks[index]!;
	const cell = (p: number) => (b.horizontal ? b.line * SIZE + p : p * SIZE + b.line);
	let low = at[index]!;
	while (low > 0 && grid[cell(low - 1)] === -1) low--;
	let high = at[index]!;
	while (high + b.length < SIZE && grid[cell(high + b.length)] === -1) high++;
	return [low, high];
}

export function serializePuzzle(p: SlidePuzzle): string {
	const grid = occupancy(p, p.start);
	return `${SIZE}x${SIZE}/${[...grid].map((b) => (b < 0 ? '.' : String.fromCharCode(97 + b))).join('')}`;
}

/**
 * Builds a puzzle from blocks at positions, or null if they overlap, leave the grid or break the
 * rules. The blocks are put in reading order of where they start (the marked one first), so the same
 * board always comes out the same, with the same letters.
 */
export function makePuzzle(blocks: readonly Block[], start: Positions): SlidePuzzle | null {
	if (!isValidLayout(blocks, start)) return null;
	const firstCell = (i: number) => cellsOf(blocks[i]!, start[i]!)[0]!;
	const order = blocks.map((_, i) => i).sort((x, y) => (x === 0 ? -1 : y === 0 ? 1 : firstCell(x) - firstCell(y)));
	return { blocks: order.map((i) => blocks[i]!), start: order.map((i) => start[i]!) };
}

/** Whether blocks at positions follow the rules: on the grid, not overlapping, the marked one lying alone in its row */
export function isValidLayout(blocks: readonly Block[], start: Positions): boolean {
	if (blocks.length < 1 || blocks.length > MAX_BLOCKS || start.length !== blocks.length) return false;
	const marked = blocks[0]!;
	if (!marked.horizontal) return false;
	const seen = new Set<number>();
	for (let i = 0; i < blocks.length; i++) {
		const b = blocks[i]!;
		const p = start[i]!;
		if (b.length < MIN_LENGTH || b.length > MAX_LENGTH || !Number.isInteger(p) || p < 0 || p + b.length > SIZE || b.line < 0 || b.line >= SIZE) return false;
		// (a horizontal block to the right of the marked one in its row could never let it out)
		if (i > 0 && b.horizontal && b.line === marked.line) return false;
		for (const c of cellsOf(b, p)) {
			if (seen.has(c)) return false;
			seen.add(c);
		}
	}
	return true;
}

const parsed = new Map<string, SlidePuzzle | null>();

/** The puzzle, or null if the text isn't one */
export function parsePuzzle(text: string): SlidePuzzle | null {
	if (parsed.has(text)) return parsed.get(text)!;
	const result = parse(text);
	if (parsed.size > 200) parsed.clear();
	parsed.set(text, result);
	return result;
}

function parse(text: string): SlidePuzzle | null {
	const match = /^6x6\/([.a-o]{36})$/.exec(text);
	if (!match) return null;
	const cells = [...match[1]!];
	const letters = [...new Set(cells.filter((ch) => ch !== '.'))].sort();
	// (letters a, b, c… without gaps)
	if (letters.some((ch, i) => ch.charCodeAt(0) !== 97 + i)) return null;
	const blocks: Block[] = [];
	const start: number[] = [];
	for (const letter of letters) {
		const at = cells.flatMap((ch, c) => (ch === letter ? [c] : []));
		const rows = new Set(at.map((c) => Math.floor(c / SIZE)));
		const horizontal = rows.size === 1;
		const step = horizontal ? 1 : SIZE;
		// (a straight, unbroken line)
		if (at.some((c, i) => i > 0 && c - at[i - 1]! !== step)) return null;
		const first = at[0]!;
		blocks.push({ horizontal, length: at.length, line: horizontal ? Math.floor(first / SIZE) : first % SIZE });
		start.push(horizontal ? first % SIZE : Math.floor(first / SIZE));
	}
	// (only the one way of writing it: letters in reading order, as serializePuzzle writes them; the
	// progress lists the blocks in that order)
	const puzzle = makePuzzle(blocks, start);
	return puzzle && serializePuzzle(puzzle) === text ? puzzle : null;
}
