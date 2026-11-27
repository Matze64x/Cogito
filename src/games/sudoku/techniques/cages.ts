/** Killer Sudoku techniques: what the cages' sums allow. */
import { combinations, fillOptions, formatCombination, FULL_HOUSE_SUM } from '../combinations';
import { bit, capital, cellList, cellName, COLUMNS, digitsOf, HOUSES, houseName, ROWS, sees, wordList, type Cell, type Digit, type DigitSet, type House } from '../geometry';
import type { Grid } from '../grid';
import type { Cage } from '../puzzle';
import { step, type Elimination, type Step } from '../step';
import { describeEliminations, eliminate } from './basic';

export function cageName(cage: Cage): string {
	return `the ${cage.sum} cage at ${cellName(cage.cells[0]!)}`;
}

/** A cage of one cell: the cell holds the sum. */
export function cageSingle(grid: Grid): Step | null {
	for (const [index, cage] of grid.rules.cages.entries()) {
		const cell = cage.cells[0]!;
		if (cage.cells.length !== 1 || grid.values[cell] || cage.sum > 9) continue;
		const digit = cage.sum as Digit;
		return step({
			technique: 'cage-single',
			placements: [{ cell, digit }],
			nudge: 'Look for a cage with a single cell.',
			explanation: `The cage at ${cellName(cell)} has only one cell, so that cell holds the cage's sum: ${digit}.`,
			cells: [cell],
			cages: [index],
			digits: bit(digit),
		});
	}
	return null;
}

/** A cage with one empty cell: it takes what's left of the sum. */
export function cageLastCell(grid: Grid): Step | null {
	for (const [index, cage] of grid.rules.cages.entries()) {
		const empty = grid.emptyCells(cage.cells);
		if (empty.length !== 1 || cage.cells.length === 1) continue;
		const placedSum = cage.cells.reduce((sum, c) => sum + grid.values[c]!, 0);
		const rest = cage.sum - placedSum;
		if (rest < 1 || rest > 9) continue;
		const cell = empty[0]!;
		const digit = rest as Digit;
		const filled = cage.cells.filter((c) => c !== cell);
		return step({
			technique: 'cage-last-cell',
			placements: [{ cell, digit }],
			nudge: 'There is a cage with only one empty cell left.',
			explanation: `${capital(cageName(cage))} has one empty cell left, ${cellName(cell)}. Its other cells already add up to ${filled.map((c) => grid.values[c]).join(' + ')} = ${placedSum}, so ${cellName(cell)} is ${cage.sum} − ${placedSum} = ${digit}.`,
			cells: [cell],
			reasons: filled,
			cages: [index],
			digits: bit(digit),
		});
	}
	return null;
}

/** The combinations a cage's empty cells can still use, and what that rules out. */
function cageOptions(grid: Grid, cage: Cage) {
	const empty = grid.emptyCells(cage.cells);
	const placed = cage.cells.filter((c) => grid.values[c]);
	const rest = cage.sum - placed.reduce((s, c) => s + grid.values[c]!, 0);
	const candidates = empty.map((c) => grid.candidates[c]!);
	return { empty, placed, rest, options: fillOptions(empty, candidates, rest, true) };
}

/** Candidates of a cage's cells that no combination of the cage allows. */
export function cageCombinations(grid: Grid): Step | null {
	for (const [index, cage] of grid.rules.cages.entries()) {
		if (cage.cells.length < 2) continue;
		const { empty, placed, rest, options } = cageOptions(grid, cage);
		if (empty.length < 2 || !options.sets.length) continue;
		const eliminations: Elimination[] = [];
		empty.forEach((c, i) => {
			const out = grid.candidates[c]! & ~options.perCell[i]!;
			if (out) eliminations.push({ cell: c, digits: out });
		});
		if (!eliminations.length) continue;
		const used = placed.reduce((m, c) => m | bit(grid.values[c] as Digit), 0);
		const all = combinations(empty.length, rest).filter((set) => !(set & used));
		const what = placed.length
			? `${capital(cageName(cage))} has ${empty.length} empty cells left, which add up to ${cage.sum} − ${placed.reduce((s, c) => s + grid.values[c]!, 0)} = ${rest}`
			: `${capital(cageName(cage))} has ${empty.length} cells that add up to ${cage.sum}`;
		const listed = (sets: readonly DigitSet[]) => wordList(sets.map(formatCombination), 'or');
		const combos =
			all.length === 1
				? `The only way to make ${rest} from ${empty.length} different digits is ${listed(all)}.`
				: `${rest} from ${empty.length} different digits${placed.length ? ' (without the digits already in the cage)' : ''} can be ${listed(all)}.`;
		const narrowed =
			all.length > options.sets.length ? ` Only ${listed(options.sets)} ${options.sets.length === 1 ? 'fits' : 'fit'} the candidates the cells still have.` : '';
		return step({
			technique: 'cage-combinations',
			eliminations,
			nudge: `Look at ${cageName(cage)}: which digits can make its sum?`,
			explanation: `${what}. ${combos}${narrowed} So ${describeEliminations(eliminations)}.`,
			cells: empty,
			cages: [index],
			digits: options.sets.reduce((m, s) => m | s, 0),
		});
	}
	return null;
}

/**
 * A cage that must contain a digit, which can only go into cells of the cage within one house: the
 * rest of that house can't have it. And the reverse: a house whose only places for a digit are all
 * in one cage: the cage's other cells can't have it (a cage never repeats a digit).
 */
export function cageLock(grid: Grid): Step | null {
	for (const [index, cage] of grid.rules.cages.entries()) {
		const { empty, options } = cageOptions(grid, cage);
		if (empty.length < 2) continue;
		for (const digit of digitsOf(options.required)) {
			const cells = grid.cellsFor(empty, digit);
			for (const house of HOUSES.filter((h) => cells.every((c) => h.cells.includes(c)))) {
				const eliminations = eliminate(grid, house.cells.filter((c) => !cage.cells.includes(c)), bit(digit));
				if (!eliminations.length) continue;
				const whose = empty.length < cage.cells.length ? 'its empty cells' : 'it';
				const why = options.sets.length === 1 ? `the only combination that fits ${whose} is ${formatCombination(options.sets[0]!)}` : `every combination that fits ${whose} contains ${digit} (${wordList(options.sets.map(formatCombination))})`;
				return step({
					technique: 'cage-lock',
					eliminations,
					nudge: `Look at ${cageName(cage)}: is there a digit it must contain?`,
					explanation: `${capital(cageName(cage))} must contain ${digit}: ${why}. Inside the cage, ${digit} can only go in ${cellList(cells)}, all in ${houseName(house)}. So ${houseName(house)}'s ${digit} is in the cage, and ${describeEliminations(eliminations)}.`,
					cells,
					houses: [house.index],
					cages: [index],
					digits: bit(digit),
				});
			}
		}
	}
	for (const house of HOUSES) {
		for (const digit of digitsOf(0x1ff & ~grid.placed(house.cells))) {
			const cells = grid.cellsFor(house.cells, digit);
			const cage = grid.rules.cageOf[cells[0] ?? 0]!;
			if (cells.length < 2 || cage < 0 || !cells.every((c) => grid.rules.cageOf[c] === cage)) continue;
			const cageCells = grid.rules.cages[cage]!.cells;
			const eliminations = eliminate(grid, cageCells.filter((c) => !cells.includes(c)), bit(digit));
			if (!eliminations.length) continue;
			return step({
				technique: 'cage-lock',
				eliminations,
				nudge: `Look at where ${digit} can go in ${houseName(house)}.`,
				explanation: `In ${houseName(house)}, ${digit} can only go in ${cellList(cells)}, all inside ${cageName(grid.rules.cages[cage]!)}. So that cage contains ${digit} there, and since a cage never repeats a digit, ${describeEliminations(eliminations)}.`,
				cells,
				houses: [house.index],
				cages: [cage],
				digits: bit(digit),
			});
		}
	}
	return null;
}

interface Region {
	readonly houses: readonly House[];
	readonly cells: ReadonlySet<Cell>;
	readonly name: string;
}

function region(houses: readonly House[]): Region {
	const name = houses.length === 1 ? houseName(houses[0]!) : `${houses[0]!.kind}s ${houses[0]!.number}–${houses.at(-1)!.number}`;
	return { houses, cells: new Set(houses.flatMap((h) => h.cells)), name };
}

const SINGLE_REGIONS: readonly Region[] = HOUSES.map((h) => region([h]));
const MULTI_REGIONS: readonly Region[] = [ROWS, COLUMNS].flatMap((lines) =>
	[2, 3].flatMap((n) => Array.from({ length: 10 - n }, (_, start) => region(lines.slice(start, start + n)))),
);

/**
 * The rule of 45: a house's digits add up to 45. Take away the cages entirely inside it, and the
 * cells left over ("innies") add up to the rest; or add the cages sticking out of it, and the cells
 * outside ("outies") add up to the excess. One such cell is then known; a few narrow down like a cage.
 */
function ruleOf45(regions: readonly Region[], technique: 'rule-of-45' | 'rule-of-45-multi') {
	return (grid: Grid): Step | null => {
		const { cages } = grid.rules;
		for (const r of regions) {
			const inside: number[] = [];
			const partial: number[] = [];
			cages.forEach((cage, i) => {
				const n = cage.cells.filter((c) => r.cells.has(c)).length;
				if (n === cage.cells.length) inside.push(i);
				else if (n > 0) partial.push(i);
			});
			const insideSum = inside.reduce((s, i) => s + cages[i]!.sum, 0);
			const total = FULL_HOUSE_SUM * r.houses.length;
			const covered = new Set(inside.flatMap((i) => cages[i]!.cells));
			const innies = [...r.cells].filter((c) => !covered.has(c));
			const outies = partial.flatMap((i) => cages[i]!.cells.filter((c) => !r.cells.has(c)));
			const partialSum = partial.reduce((s, i) => s + cages[i]!.sum, 0);
			const sides = [
				{ kind: 'innie' as const, cells: innies, sum: total - insideSum },
				{ kind: 'outie' as const, cells: outies, sum: partialSum - (total - insideSum) },
			];
			for (const side of sides) {
				if (!side.cells.length || side.cells.length > 6) continue;
				const empty = grid.emptyCells(side.cells);
				const placedSum = side.cells.reduce((s, c) => s + grid.values[c]!, 0);
				const rest = side.sum - placedSum;
				if (!empty.length || empty.length > 4) continue;
				const found = settle(grid, empty, rest);
				if (!found) continue;
				const sum =
					side.kind === 'innie'
						? `${capital(r.name)} ${r.houses.length > 1 ? 'add' : 'adds'} up to ${total}${inside.length ? `. The cages entirely inside ${r.houses.length > 1 ? 'them' : 'it'} add up to ${insideSum}` : ''}, so the ${side.cells.length === 1 ? 'cell' : 'cells'} left over (${cellList(side.cells)}) ${side.cells.length === 1 ? 'is' : 'add up to'} ${total} − ${insideSum} = ${side.sum}`
						: `${capital(r.name)} ${r.houses.length > 1 ? 'add' : 'adds'} up to ${total}. The cages entirely inside add up to ${insideSum} and the cages sticking out of ${r.houses.length > 1 ? 'them' : 'it'} add up to ${partialSum}, so the ${side.cells.length === 1 ? 'cell' : 'cells'} sticking out (${cellList(side.cells)}) ${side.cells.length === 1 ? 'is' : 'add up to'} ${insideSum} + ${partialSum} − ${total} = ${side.sum}`;
				const placed = placedSum && empty.length < side.cells.length ? `. Without the digits already placed there, ${cellList(empty)} ${empty.length === 1 ? 'is' : 'add up to'} ${rest}` : '';
				return step({
					technique,
					placements: found.placements,
					eliminations: found.eliminations,
					nudge: `Use the rule of 45 on ${r.name}.`,
					explanation: `${sum}${placed}. ${found.text}`,
					cells: empty,
					houses: r.houses.map((h) => h.index),
					cages: [...inside, ...(side.kind === 'outie' ? partial : [])],
					digits: 0,
				});
			}
		}
		return null;
	};
}

/** What cells with a known total allow: one cell is that digit; a few rule out what no way to add up uses. */
function settle(grid: Grid, cells: readonly Cell[], sum: number): { placements: { cell: Cell; digit: Digit }[]; eliminations: Elimination[]; text: string } | null {
	if (cells.length === 1) {
		const cell = cells[0]!;
		if (sum < 1 || sum > 9 || !(grid.candidates[cell]! & bit(sum as Digit))) return null;
		return { placements: [{ cell, digit: sum as Digit }], eliminations: [], text: `So ${cellName(cell)} is ${sum}.` };
	}
	const options = fillOptions(cells, cells.map((c) => grid.candidates[c]!), sum, false);
	if (!options.sets.length) return null;
	const eliminations: Elimination[] = [];
	cells.forEach((c, i) => {
		const out = grid.candidates[c]! & ~options.perCell[i]!;
		if (out) eliminations.push({ cell: c, digits: out });
	});
	if (!eliminations.length) return null;
	// (only cells sharing a house must differ: that's all `fillOptions` assumes here)
	const distinct = cells.every((a, i) => cells.every((b, j) => i === j || sees(a, b)));
	const text = distinct
		? `Like a little cage, they need different digits adding up to ${sum}: only ${wordList(options.sets.map(formatCombination), 'or')}, given their candidates.`
		: `Not every candidate can be part of a way to make ${sum} (digits may repeat only between cells that share no house).`;
	return { placements: [], eliminations, text: `${text} So ${describeEliminations(eliminations)}.` };
}

export const ruleOf45Single = ruleOf45(SINGLE_REGIONS, 'rule-of-45');
export const ruleOf45Multi = ruleOf45(MULTI_REGIONS, 'rule-of-45-multi');
