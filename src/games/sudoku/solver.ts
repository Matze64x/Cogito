/**
 * Solving by search (no human logic): counts solutions, and fills an empty grid at random. Checks
 * that a generated puzzle has exactly one solution, independently of the logical solver.
 */
import { bit, boxOf, CELLS, columnOf, digitsOf, HOUSES, rowOf, size, type Digit, type DigitSet } from './geometry';
import { fillOptions } from './combinations';
import { cageMap, type SudokuPuzzle } from './puzzle';
import type { Random } from '../random';

/**
 * Which sums `count` different digits from a set can make: bit `sum` of `SUMS[set * 10 + count]`
 * (sums up to 45, so two 32-bit halves: low for 0–31, high for 32–45). Built once from every subset.
 */
const SUMS_LOW = new Uint32Array(512 * 10);
const SUMS_HIGH = new Uint32Array(512 * 10);
for (let subset = 0; subset < 512; subset++) {
	let count = 0, sum = 0;
	for (let d = 1; d <= 9; d++) if (subset & (1 << (d - 1))) (count++, (sum += d));
	// every set containing the subset can make its sum
	for (let set = subset; set < 512; set = (set + 1) | subset) {
		const i = set * 10 + count;
		if (sum < 32) SUMS_LOW[i]! |= 1 << sum;
		else SUMS_HIGH[i]! |= 1 << (sum - 32);
	}
}

function canMake(set: DigitSet, count: number, sum: number): boolean {
	if (sum < 0 || sum > 45) return false;
	const i = set * 10 + count;
	return sum < 32 ? (SUMS_LOW[i]! & (1 << sum)) !== 0 : (SUMS_HIGH[i]! & (1 << (sum - 32))) !== 0;
}

interface SearchOptions {
	/** Stop after this many solutions */
	readonly limit: number;
	/** Try digits in a random order (to make a random grid) */
	readonly random?: Random;
	/** Give up after visiting this many positions (the result is then null) */
	readonly maxNodes?: number;
}

/**
 * Depth-first search, at each step on the most constrained choice: the cell with the fewest options,
 * or a digit with fewer places left in a house, or in a cage that needs it (without those, Killers
 * with big cages and no givens took minutes). `onSolution` gets each solution found.
 */
function search(givens: readonly number[], cages: SudokuPuzzle['cages'], options: SearchOptions, onSolution: (grid: Digit[]) => void): number | null {
	const values = givens.slice();
	const rows = new Array<number>(9).fill(0), columns = new Array<number>(9).fill(0), boxes = new Array<number>(9).fill(0);
	const cageOf = cageMap(cages);
	const cageUsed = cages.map(() => 0);
	const cageRest = cages.map((c) => c.sum);
	const cageLeft = cages.map((c) => c.cells.length);
	const set = (c: number, d: Digit, on: boolean) => {
		const b = bit(d);
		const toggle = (arr: number[], i: number) => (arr[i] = on ? arr[i]! | b : arr[i]! & ~b);
		toggle(rows, rowOf(c));
		toggle(columns, columnOf(c));
		toggle(boxes, boxOf(c));
		const k = cageOf[c]!;
		if (k >= 0) {
			toggle(cageUsed, k);
			cageRest[k] = cageRest[k]! + (on ? -d : d);
			cageLeft[k] = cageLeft[k]! + (on ? -1 : 1);
		}
	};
	for (const c of CELLS) {
		const d = values[c]!;
		if (!d) continue;
		if ((rows[rowOf(c)]! | columns[columnOf(c)]! | boxes[boxOf(c)]!) & bit(d as Digit)) return 0;
		set(c, d as Digit, true);
	}
	/** The digits a cell can take: not in its houses, and (in a cage) leaving a rest of the sum the cage's other cells can make */
	const optionsOf = (c: number): DigitSet => {
		const mask = 0x1ff & ~(rows[rowOf(c)]! | columns[columnOf(c)]! | boxes[boxOf(c)]!);
		const k = cageOf[c]!;
		if (k < 0) return mask;
		let ok = 0;
		for (const d of digitsOf(mask & ~cageUsed[k]!)) {
			if (canMake(0x1ff & ~cageUsed[k]! & ~bit(d), cageLeft[k]! - 1, cageRest[k]! - d)) ok |= bit(d);
		}
		return ok;
	};
	let found = 0;
	let nodes = 0;
	let gaveUp = false;
	const opts = new Array<number>(81).fill(0);
	const recurse = (): boolean => {
		if (options.maxNodes !== undefined && ++nodes > options.maxNodes) return (gaveUp = true);
		for (const c of CELLS) if (!values[c] && !(opts[c] = optionsOf(c))) return false;
		// a cage's cells keep only digits some complete filling of the cage uses (with the other
		// cells' options, not just the digits left: this is what makes big Killer cages searchable)
		for (const cage of cages) {
			const open = cage.cells.filter((c) => !values[c]);
			if (open.length < 2) continue;
			const rest = cage.sum - cage.cells.reduce((sum, c) => sum + values[c]!, 0);
			const { perCell } = fillOptions(open, open.map((c) => opts[c]!), rest, true);
			for (let i = 0; i < open.length; i++) if (!(opts[open[i]!] = perCell[i]!)) return false;
		}
		let best = -1, bestMask = 0, bestSize = 10;
		for (const c of CELLS) {
			if (values[c]) continue;
			const s = size(opts[c]!);
			if (s < bestSize) [best, bestMask, bestSize] = [c, opts[c]!, s];
		}
		if (best < 0) {
			found++;
			onSolution(values.slice() as Digit[]);
			return found >= options.limit;
		}
		// a digit with fewer places left in a house than the best cell has options: try those places
		let placesDigit = 0;
		let places: number[] = [];
		if (bestSize > 1) {
			for (const house of HOUSES) {
				for (let d = 1; d <= 9; d++) {
					const b = bit(d as Digit);
					let placed = false;
					const where: number[] = [];
					for (const c of house.cells) {
						if (values[c] === d) placed = true;
						else if (!values[c] && opts[c]! & b) where.push(c);
					}
					if (placed) continue;
					if (where.length === 0) return false;
					if (where.length < bestSize && (!placesDigit || where.length < places.length)) [placesDigit, places] = [d, where];
				}
				if (places.length === 1) break;
			}
			// the same in a cage, for a digit all its remaining combinations need
			for (let k = 0; k < cages.length && places.length !== 1; k++) {
				const left = cageLeft[k]!;
				if (left === 0) continue;
				const available = 0x1ff & ~cageUsed[k]!;
				for (const d of digitsOf(available)) {
					if (canMake(available & ~bit(d), left, cageRest[k]!)) continue;
					const where = cages[k]!.cells.filter((c) => !values[c] && opts[c]! & bit(d));
					if (where.length === 0) return false;
					if (where.length < bestSize && (!placesDigit || where.length < places.length)) [placesDigit, places] = [d, where];
				}
			}
		}
		const tries: [number, Digit][] = placesDigit ? places.map((c) => [c, placesDigit as Digit]) : digitsOf(bestMask).map((d) => [best, d]);
		if (options.random) options.random.shuffle(tries);
		for (const [c, d] of tries) {
			values[c] = d;
			set(c, d, true);
			const stop = recurse();
			set(c, d, false);
			values[c] = 0;
			if (stop) return true;
		}
		return false;
	};
	recurse();
	return gaveUp ? null : found;
}

/** How many solutions a puzzle's givens and cages allow, counting up to `limit` */
export function countSolutions(puzzle: Pick<SudokuPuzzle, 'givens' | 'cages'>, limit = 2): number {
	return search(puzzle.givens, puzzle.cages, { limit }, () => {})!;
}

/**
 * Whether the puzzle has exactly one solution, searching at most `maxNodes` positions: null if that
 * wasn't enough to tell (some big-cage Killers take brute force minutes)
 */
export function isUnique(puzzle: Pick<SudokuPuzzle, 'givens' | 'cages'>, maxNodes: number): boolean | null {
	const count = search(puzzle.givens, puzzle.cages, { limit: 2, maxNodes }, () => {});
	return count === null ? null : count === 1;
}

/** The solutions (up to `limit`) */
export function solutions(puzzle: Pick<SudokuPuzzle, 'givens' | 'cages'>, limit = 2): Digit[][] {
	const found: Digit[][] = [];
	search(puzzle.givens, puzzle.cages, { limit }, (g) => found.push(g));
	return found;
}

/** A random complete Sudoku grid */
export function randomSolution(random: Random): Digit[] {
	let result: Digit[] = [];
	search(new Array<number>(81).fill(0), [], { limit: 1, random }, (g) => (result = g));
	return result;
}
