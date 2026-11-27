/**
 * The 9×9 grid: cells, houses (rows, columns, boxes), peers and digit sets.
 *
 * Cells are numbered 0–80 row by row. Digits are 1–9; a set of digits is a bit mask with bit
 * `d - 1` for digit `d` (`ALL_DIGITS` = all nine). Everything here is fixed and shared: built once.
 */

export type Cell = number;
export type Digit = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** A set of digits: bit `d - 1` is set if digit `d` is in it */
export type DigitSet = number;

export const DIGITS: readonly Digit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const ALL_DIGITS: DigitSet = 0x1ff;
export const CELLS: readonly Cell[] = Array.from({ length: 81 }, (_, i) => i);

export type HouseKind = 'row' | 'column' | 'box';

/** A row, column or box: nine cells that hold each digit once */
export interface House {
	/** 0–26: rows 0–8, columns 9–17, boxes 18–26 */
	readonly index: number;
	readonly kind: HouseKind;
	/** 1–9, as people count them (box 1 is top left, box 9 bottom right) */
	readonly number: number;
	readonly cells: readonly Cell[];
}

export const rowOf = (cell: Cell): number => Math.floor(cell / 9);
export const columnOf = (cell: Cell): number => cell % 9;
export const boxOf = (cell: Cell): number => Math.floor(rowOf(cell) / 3) * 3 + Math.floor(columnOf(cell) / 3);
export const cellAt = (row: number, column: number): Cell => row * 9 + column;

function makeHouses(): House[] {
	const houses: House[] = [];
	for (let r = 0; r < 9; r++) houses.push({ index: r, kind: 'row', number: r + 1, cells: CELLS.filter((c) => rowOf(c) === r) });
	for (let c = 0; c < 9; c++) houses.push({ index: 9 + c, kind: 'column', number: c + 1, cells: CELLS.filter((x) => columnOf(x) === c) });
	for (let b = 0; b < 9; b++) houses.push({ index: 18 + b, kind: 'box', number: b + 1, cells: CELLS.filter((x) => boxOf(x) === b) });
	return houses;
}

export const HOUSES: readonly House[] = makeHouses();
export const ROWS: readonly House[] = HOUSES.slice(0, 9);
export const COLUMNS: readonly House[] = HOUSES.slice(9, 18);
export const BOXES: readonly House[] = HOUSES.slice(18, 27);

/** The three houses of each cell: [row, column, box] */
export const HOUSES_OF: readonly (readonly [House, House, House])[] = CELLS.map((c) => [ROWS[rowOf(c)]!, COLUMNS[columnOf(c)]!, BOXES[boxOf(c)]!]);

/** The 20 other cells that share a house with each cell */
export const PEERS: readonly (readonly Cell[])[] = CELLS.map((c) => {
	const set = new Set<Cell>();
	for (const h of HOUSES_OF[c]!) for (const x of h.cells) if (x !== c) set.add(x);
	return [...set].sort((a, b) => a - b);
});

const PEER_MATRIX: readonly boolean[] = (() => {
	const m = new Array<boolean>(81 * 81).fill(false);
	CELLS.forEach((c) => PEERS[c]!.forEach((p) => (m[c * 81 + p] = true)));
	return m;
})();

/** Whether two different cells share a house (so they can't hold the same digit) */
export function sees(a: Cell, b: Cell): boolean {
	return PEER_MATRIX[a * 81 + b]!;
}

// ------------------------------------------------------------------------------- digit sets

export const bit = (d: Digit): DigitSet => 1 << (d - 1);
export const has = (set: DigitSet, d: Digit): boolean => (set & (1 << (d - 1))) !== 0;

const POPCOUNT: readonly number[] = Array.from({ length: 512 }, (_, m) => {
	let n = 0;
	for (let x = m; x; x &= x - 1) n++;
	return n;
});

export function size(set: DigitSet): number {
	return POPCOUNT[set]!;
}

const DIGITS_OF: readonly (readonly Digit[])[] = Array.from({ length: 512 }, (_, m) => DIGITS.filter((d) => (m & (1 << (d - 1))) !== 0));

/** The digits of a set, ascending */
export function digitsOf(set: DigitSet): readonly Digit[] {
	return DIGITS_OF[set]!;
}

/** The only digit of a set of size 1 */
export function onlyDigit(set: DigitSet): Digit {
	return (31 - Math.clz32(set) + 1) as Digit;
}

export function setOf(digits: Iterable<Digit>): DigitSet {
	let m = 0;
	for (const d of digits) m |= bit(d);
	return m;
}

// ------------------------------------------------------------------------------- naming

/** "R3C5": how hints name a cell (row 3, column 5) */
export function cellName(cell: Cell): string {
	return `R${rowOf(cell) + 1}C${columnOf(cell) + 1}`;
}

/** "row 3", "column 5", "box 7" */
export function houseName(house: House): string {
	return `${house.kind} ${house.number}`;
}

/** Cells in words: "R1C1", "R1C1 and R1C2", "R1C1, R1C2 and R2C3" */
export function cellList(cells: readonly Cell[]): string {
	return wordList([...cells].sort((a, b) => a - b).map(cellName));
}

export function wordList(items: readonly string[], conjunction = 'and'): string {
	if (items.length <= 1) return items.join('');
	return `${items.slice(0, -1).join(', ')} ${conjunction} ${items.at(-1)}`;
}

/** The text with its first letter in upper case */
export function capital(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Digits in words: "5", "5 and 7", "1, 2 and 9" (or with "or") */
export function digitList(set: DigitSet, conjunction = 'and'): string {
	return wordList(digitsOf(set).map(String), conjunction);
}
