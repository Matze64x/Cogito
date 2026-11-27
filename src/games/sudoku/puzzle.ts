/**
 * A Sudoku-family puzzle: the given digits, the (unique) solution and, for Killer Sudoku, the cages.
 *
 * Text form (how games store it, see `core/format.ts`):
 * - Sudoku: `<givens>/<solution>`
 * - Killer: `<givens>/<solution>/<cage map>/<sums>`
 * `<givens>` is 81 characters, a digit or `.` per cell row by row; `<solution>` 81 digits; the cage
 * map gives each cell its cage's letter (`A`–`Z`, `a`–`z`, `0`–`9`, in order of first appearance),
 * and `<sums>` lists the cages' sums in that order, separated by commas. So a stored puzzle reads
 * like the grid it is.
 */
import { CELLS, columnOf, type Cell, type Digit } from './geometry';

export interface Cage {
	/** Ascending */
	readonly cells: readonly Cell[];
	readonly sum: number;
}

export interface SudokuPuzzle {
	/** Per cell: the given digit, or 0 */
	readonly givens: readonly (Digit | 0)[];
	readonly solution: readonly Digit[];
	/** Killer Sudoku: the cages, covering every cell once, ordered by their first cell; empty for a classic Sudoku */
	readonly cages: readonly Cage[];
}

const CAGE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** Each cell's cage index (into `cages`), -1 for cells in none */
export function cageMap(cages: readonly Cage[]): number[] {
	const map = new Array<number>(81).fill(-1);
	cages.forEach((cage, i) => cage.cells.forEach((c) => (map[c] = i)));
	return map;
}

/** Each cell's cage index (into `puzzle.cages`), or -1 without cages; computed once per puzzle */
const cageMaps = new WeakMap<SudokuPuzzle, readonly number[]>();
export function cageIndexOf(puzzle: SudokuPuzzle): readonly number[] {
	let map = cageMaps.get(puzzle);
	if (!map) cageMaps.set(puzzle, (map = cageMap(puzzle.cages)));
	return map;
}

export function isKiller(puzzle: SudokuPuzzle): boolean {
	return puzzle.cages.length > 0;
}

export function serializePuzzle(p: SudokuPuzzle): string {
	const givens = p.givens.map((d) => (d === 0 ? '.' : String(d))).join('');
	const solution = p.solution.join('');
	if (!isKiller(p)) return `${givens}/${solution}`;
	if (p.cages.length > CAGE_LETTERS.length) throw new Error(`A puzzle can have at most ${CAGE_LETTERS.length} cages`);
	const map = cageIndexOf(p)
		.map((i) => CAGE_LETTERS[i])
		.join('');
	return `${givens}/${solution}/${map}/${p.cages.map((c) => c.sum).join(',')}`;
}

function isDigit(n: number): n is Digit {
	return Number.isInteger(n) && n >= 1 && n <= 9;
}

/** Whether a set of cells is connected through shared edges */
function isConnected(cells: readonly Cell[]): boolean {
	const inside = new Set(cells);
	const seen = new Set<Cell>([cells[0]!]);
	const queue = [cells[0]!];
	while (queue.length) {
		const c = queue.pop()!;
		const neighbours = [c - 9, c + 9, columnOf(c) > 0 ? c - 1 : -1, columnOf(c) < 8 ? c + 1 : -1];
		for (const n of neighbours) if (inside.has(n) && !seen.has(n)) seen.add(n), queue.push(n);
	}
	return seen.size === cells.length;
}

/** Whether a solution is a valid Sudoku grid (each house has every digit once) */
export function isValidSolution(solution: readonly Digit[]): boolean {
	for (let i = 0; i < 9; i++) {
		const row = new Set<number>(), column = new Set<number>(), box = new Set<number>();
		for (let j = 0; j < 9; j++) {
			row.add(solution[i * 9 + j]!);
			column.add(solution[j * 9 + i]!);
			box.add(solution[(Math.floor(i / 3) * 3 + Math.floor(j / 3)) * 9 + (i % 3) * 3 + (j % 3)]!);
		}
		if (row.size !== 9 || column.size !== 9 || box.size !== 9) return false;
	}
	return true;
}

/**
 * Reads a puzzle's text form. Null if it isn't a valid puzzle: malformed, a solution that isn't a
 * Sudoku grid, givens that don't match it, cages that aren't connected, repeat a digit in the
 * solution, or whose sums don't match it. (Uniqueness isn't checked here: generated puzzles have it.)
 */
export function parsePuzzle(text: string): SudokuPuzzle | null {
	// (loading checks every game's puzzle, and its progress against it: each text is read once)
	if (parsed.has(text)) return parsed.get(text)!;
	const puzzle = readPuzzle(text);
	if (parsed.size >= 2000) parsed.clear();
	parsed.set(text, puzzle);
	return puzzle;
}

const parsed = new Map<string, SudokuPuzzle | null>();

function readPuzzle(text: string): SudokuPuzzle | null {
	const parts = text.split('/');
	if (parts.length !== 2 && parts.length !== 4) return null;
	const [givenText, solutionText] = parts as [string, string];
	if (!/^[1-9.]{81}$/.test(givenText) || !/^[1-9]{81}$/.test(solutionText)) return null;
	const solution = [...solutionText].map(Number).filter(isDigit);
	const givens = [...givenText].map((ch) => (ch === '.' ? 0 : (Number(ch) as Digit)));
	if (!isValidSolution(solution) || givens.some((d, i) => d !== 0 && d !== solution[i])) return null;
	if (parts.length === 2) return { givens, solution, cages: [] };

	const [, , map, sumText] = parts as [string, string, string, string];
	if (map.length !== 81) return null;
	const indices = [...map].map((ch) => CAGE_LETTERS.indexOf(ch));
	if (indices.some((i) => i < 0)) return null;
	// letters in order of first appearance, so the same cages always have the same text
	let next = 0;
	for (const i of indices) {
		if (i > next) return null;
		if (i === next) next++;
	}
	const sums = sumText.split(',').map((s) => (/^\d{1,2}$/.test(s) ? Number(s) : NaN));
	if (sums.length !== next || sums.some((s) => Number.isNaN(s))) return null;
	const cages: Cage[] = sums.map((sum, i) => ({ sum, cells: CELLS.filter((c) => indices[c] === i) }));
	for (const cage of cages) {
		const digits = cage.cells.map((c) => solution[c]!);
		if (new Set(digits).size !== digits.length) return null;
		if (digits.reduce((a, b) => a + b, 0) !== cage.sum || !isConnected(cage.cells)) return null;
	}
	return { givens, solution, cages };
}

/** The cell showing the cage's sum: its top left one (cells are numbered row by row) */
export function labelCell(cage: Cage): Cell {
	return cage.cells[0]!;
}
