/**
 * Solving by search (no human logic): counts solutions, and fills an empty grid at random. Checks
 * that a generated puzzle has exactly one solution, independently of the logical solver.
 */
import { bit, boxOf, CELLS, columnOf, digitsOf, rowOf, size, type Digit, type DigitSet } from './geometry';
import { cageMap, type SudokuPuzzle } from './puzzle';
import type { Random } from '../random';

/** The smallest / largest sum of `count` different digits from a set */
function sumBounds(available: DigitSet, count: number): [number, number] {
	const digits = digitsOf(available);
	if (digits.length < count) return [Infinity, -Infinity];
	let min = 0, max = 0;
	for (let i = 0; i < count; i++) {
		min += digits[i]!;
		max += digits[digits.length - 1 - i]!;
	}
	return [min, max];
}

interface SearchOptions {
	/** Stop after this many solutions */
	readonly limit: number;
	/** Try digits in a random order (to make a random grid) */
	readonly random?: Random;
}

/** Depth-first search with the most constrained cell first; `onSolution` gets each solution found. */
function search(givens: readonly number[], cages: SudokuPuzzle['cages'], options: SearchOptions, onSolution: (grid: Digit[]) => void): number {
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
	/** The digits a cell can take: not in its houses, and (in a cage) leaving a reachable rest of the sum */
	const optionsOf = (c: number): DigitSet => {
		const mask = 0x1ff & ~(rows[rowOf(c)]! | columns[columnOf(c)]! | boxes[boxOf(c)]!);
		const k = cageOf[c]!;
		if (k < 0) return mask;
		let ok = 0;
		for (const d of digitsOf(mask & ~cageUsed[k]!)) {
			const rest = cageRest[k]! - d;
			const left = cageLeft[k]! - 1;
			const [lo, hi] = left === 0 ? [0, 0] : sumBounds(0x1ff & ~cageUsed[k]! & ~bit(d), left);
			if (rest >= lo && rest <= hi) ok |= bit(d);
		}
		return ok;
	};
	let found = 0;
	const recurse = (): boolean => {
		let best = -1, bestMask = 0, bestSize = 10;
		for (const c of CELLS) {
			if (values[c]) continue;
			const m = optionsOf(c);
			const s = size(m);
			if (s < bestSize) {
				best = c;
				bestMask = m;
				bestSize = s;
				if (s <= 1) break;
			}
		}
		if (best < 0) {
			found++;
			onSolution(values.slice() as Digit[]);
			return found >= options.limit;
		}
		if (bestSize === 0) return false;
		const digits = [...digitsOf(bestMask)];
		if (options.random) options.random.shuffle(digits);
		for (const d of digits) {
			values[best] = d;
			set(best, d, true);
			const stop = recurse();
			set(best, d, false);
			values[best] = 0;
			if (stop) return true;
		}
		return false;
	};
	recurse();
	return found;
}

/** How many solutions a puzzle's givens and cages allow, counting up to `limit` */
export function countSolutions(puzzle: Pick<SudokuPuzzle, 'givens' | 'cages'>, limit = 2): number {
	return search(puzzle.givens, puzzle.cages, { limit }, () => {});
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
