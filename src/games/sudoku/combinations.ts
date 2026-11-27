/**
 * Killer Sudoku arithmetic: which sets of different digits add up to a sum, and which digits each
 * cell of a cage (or any group of cells with a known total) can still take.
 */
import { DIGITS, digitsOf, sees, size, type Cell, type Digit, type DigitSet } from './geometry';

/** COMBINATIONS[n][sum]: the sets of n different digits that add up to `sum`, ascending */
const COMBINATIONS: readonly (readonly (readonly DigitSet[])[])[] = (() => {
	const table = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => [] as DigitSet[]));
	for (let mask = 1; mask < 512; mask++) {
		const sum = digitsOf(mask).reduce<number>((a, d) => a + d, 0);
		table[size(mask)]![sum]!.push(mask);
	}
	return table;
})();

/** The sets of `count` different digits that add up to `sum` */
export function combinations(count: number, sum: number): readonly DigitSet[] {
	return COMBINATIONS[count]?.[sum] ?? [];
}

/** "1+2+6" */
export function formatCombination(set: DigitSet): string {
	return digitsOf(set).join('+');
}

export interface Options {
	/** Per cell (in the given order): the digits it takes in at least one way to fill the cells */
	readonly perCell: readonly DigitSet[];
	/** The sets of digits used by the ways to fill the cells (for a group whose digits all differ: its combinations) */
	readonly sets: readonly DigitSet[];
	/** The digits every way uses */
	readonly required: DigitSet;
}

/** Results by input: cages mostly keep their candidates from one step to the next */
const cache = new Map<string, Options>();
const CACHE_LIMIT = 20_000;

/**
 * All ways to fill `cells` with their `candidates` so they add up to `sum`, summarized. Cells that
 * see each other (`distinct`: all of them, as in a cage) take different digits; others may repeat.
 * Ways are found by search, so keep groups small (a cage has at most 9 cells, typically up to 6).
 */
export function fillOptions(cells: readonly Cell[], candidates: readonly DigitSet[], sum: number, distinct: boolean): Options {
	// (cells matter only for who sees whom, which `distinct` makes irrelevant)
	const key = `${sum}|${candidates.join(',')}|${distinct ? '' : cells.join(',')}`;
	const known = cache.get(key);
	if (known) return known;
	if (cache.size >= CACHE_LIMIT) cache.clear();
	// (frozen: callers share the cached object)
	const result = Object.freeze(searchOptions(cells, candidates, sum, distinct));
	cache.set(key, result);
	return result;
}

function searchOptions(cells: readonly Cell[], candidates: readonly DigitSet[], sum: number, distinct: boolean): Options {
	const n = cells.length;
	const perCell = new Array<DigitSet>(n).fill(0);
	const sets = new Set<DigitSet>();
	let required = 0x1ff;
	// cells with fewer candidates first: the search narrows faster
	const order = [...cells.keys()].sort((a, b) => size(candidates[a]!) - size(candidates[b]!));
	const minOf = candidates.map((m) => digitsOf(m)[0] ?? 10);
	const maxOf = candidates.map((m) => digitsOf(m).at(-1) ?? 0);
	// the smallest and largest total the cells from position i on can reach (ignoring repeats)
	const minRest = new Array<number>(n + 1).fill(0);
	const maxRest = new Array<number>(n + 1).fill(0);
	for (let i = n - 1; i >= 0; i--) {
		minRest[i] = minRest[i + 1]! + minOf[order[i]!]!;
		maxRest[i] = maxRest[i + 1]! + maxOf[order[i]!]!;
	}
	const chosen = new Array<Digit>(n);
	const separate = (a: number, b: number) => distinct || sees(cells[a]!, cells[b]!);

	const search = (i: number, rest: number): void => {
		if (rest < minRest[i]! || rest > maxRest[i]!) return;
		if (i === n) {
			let used = 0;
			for (let k = 0; k < n; k++) {
				perCell[k]! |= 1 << (chosen[k]! - 1);
				used |= 1 << (chosen[k]! - 1);
			}
			sets.add(used);
			required &= used;
			return;
		}
		const cell = order[i]!;
		for (const d of digitsOf(candidates[cell]!)) {
			if (d > rest) break;
			let clash = false;
			for (let k = 0; k < i && !clash; k++) clash = chosen[order[k]!] === d && separate(cell, order[k]!);
			if (clash) continue;
			chosen[cell] = d;
			search(i + 1, rest - d);
		}
	};
	search(0, sum);
	return { perCell: Object.freeze(perCell), sets: Object.freeze([...sets].sort((a, b) => a - b)), required: sets.size ? required : 0 };
}

/** Digits 1–9 added up */
export const FULL_HOUSE_SUM = DIGITS.reduce<number>((a, d) => a + d, 0);

export interface CageSummary {
	readonly sum: number;
	readonly size: number;
	/** The combinations of the cage's sum (with the digits already in it), and whether the candidates still allow each */
	readonly combinations: readonly { readonly digits: DigitSet; readonly possible: boolean }[];
}

/** A cage's combinations, for the player to see what's still possible */
export function summarizeCage(cells: readonly Cell[], sum: number, values: ArrayLike<number>, candidates: ArrayLike<DigitSet>): CageSummary {
	const empty = cells.filter((c) => !values[c]);
	const placed = cells.filter((c) => values[c]).map((c) => values[c]!);
	const used = placed.reduce((m, d) => m | (1 << (d - 1)), 0);
	const rest = sum - placed.reduce((s, d) => s + d, 0);
	const possible = new Set(fillOptions(empty, empty.map((c) => candidates[c]!), rest, true).sets);
	return {
		sum,
		size: cells.length,
		combinations: combinations(cells.length, sum)
			.filter((set) => (set & used) === used)
			.map((digits) => ({ digits, possible: possible.has(digits & ~used) })),
	};
}
