/**
 * Eliminations within and between houses: locked candidates (pointing, claiming), naked and hidden
 * subsets, fish (X-Wing, Swordfish) and the XY-Wing.
 */
import { bit, BOXES, cellList, cellName, columnOf, COLUMNS, DIGITS, digitList, HOUSES, HOUSES_OF, houseName, rowOf, ROWS, sees, size, wordList, type Cell, type DigitSet } from '../geometry';
import type { Grid, Group } from '../grid';
import { step, type Elimination, type Step, type TechniqueId } from '../step';

/** The eliminations of `digits` from those of `cells` that still have them */
export function eliminate(grid: Grid, cells: Iterable<Cell>, digits: DigitSet): Elimination[] {
	const result: Elimination[] = [];
	for (const cell of cells) {
		const hit = grid.candidates[cell]! & digits;
		if (hit) result.push({ cell, digits: hit });
	}
	return result;
}

/** "remove 4 from R1C2 and R1C3", "remove 4 and 7 from …" */
export function describeEliminations(eliminations: readonly Elimination[]): string {
	const byDigits = new Map<DigitSet, Cell[]>();
	for (const e of eliminations) byDigits.set(e.digits, [...(byDigits.get(e.digits) ?? []), e.cell]);
	return [...byDigits].map(([digits, cells]) => `${digitList(digits)} can be removed from ${cellList(cells)}`).join('; ');
}

/** A box where a digit fits only in one row or column: the rest of that line can't have it. */
export function pointing(grid: Grid): Step | null {
	for (const box of BOXES) {
		for (const digit of DIGITS) {
			const cells = grid.cellsFor(box.cells, digit);
			if (cells.length < 2) continue;
			for (const line of [ROWS[rowOf(cells[0]!)]!, COLUMNS[columnOf(cells[0]!)]!]) {
				if (!cells.every((c) => line.cells.includes(c))) continue;
				const eliminations = eliminate(grid, line.cells.filter((c) => !box.cells.includes(c)), bit(digit));
				if (!eliminations.length) continue;
				return step({
					technique: 'pointing',
					eliminations,
					nudge: `Look at where ${digit} can go in ${houseName(box)}.`,
					explanation: `In ${houseName(box)}, ${digit} can only go in ${cellList(cells)}, all in ${houseName(line)}. Whichever it is, ${houseName(line)} gets its ${digit} inside ${houseName(box)}, so ${describeEliminations(eliminations)}.`,
					cells,
					houses: [box.index, line.index],
					digits: bit(digit),
				});
			}
		}
	}
	return null;
}

/** A row or column where a digit fits only inside one box: the rest of that box can't have it. */
export function claiming(grid: Grid): Step | null {
	for (const line of [...ROWS, ...COLUMNS]) {
		for (const digit of DIGITS) {
			const cells = grid.cellsFor(line.cells, digit);
			if (cells.length < 2) continue;
			const box = HOUSES_OF[cells[0]!]![2];
			if (!cells.every((c) => box.cells.includes(c))) continue;
			const eliminations = eliminate(grid, box.cells.filter((c) => !line.cells.includes(c)), bit(digit));
			if (!eliminations.length) continue;
			return step({
				technique: 'claiming',
				eliminations,
				nudge: `Look at where ${digit} can go in ${houseName(line)}.`,
				explanation: `In ${houseName(line)}, ${digit} can only go in ${cellList(cells)}, all inside ${houseName(box)}. So ${houseName(box)}'s ${digit} is in ${houseName(line)}, and ${describeEliminations(eliminations)}.`,
				cells,
				houses: [line.index, box.index],
				digits: bit(digit),
			});
		}
	}
	return null;
}

/** All ways to choose `k` items of `items`, in order */
function* choose<T>(items: readonly T[], k: number, start = 0, prefix: T[] = []): Generator<T[]> {
	if (prefix.length === k) {
		yield [...prefix];
		return;
	}
	for (let i = start; i <= items.length - (k - prefix.length); i++) {
		prefix.push(items[i]!);
		yield* choose(items, k, i + 1, prefix);
		prefix.pop();
	}
}

const SUBSET_NAMES = { 2: 'pair', 3: 'triple', 4: 'quad' } as const;

function groupName(group: Group): string {
	return group.kind === 'house' ? houseName(group.house) : `the cage at ${cellName(group.cells[0]!)}`;
}

/**
 * n cells of a group (house or cage) that together have only n candidates: those digits go into
 * these cells, so the group's other cells can't have them.
 */
export function nakedSubset(n: 2 | 3 | 4) {
	const technique = `naked-${SUBSET_NAMES[n]}` as TechniqueId;
	return (grid: Grid): Step | null => {
		for (const group of grid.rules.groups) {
			const empty = grid.emptyCells(group.cells).filter((c) => size(grid.candidates[c]!) <= n);
			for (const cells of choose(empty, n)) {
				let union = 0;
				for (const c of cells) union |= grid.candidates[c]!;
				if (size(union) !== n) continue;
				// (also from every other house all the cells share, e.g. a pair in a row and a box)
				const shared = HOUSES.filter((h) => cells.every((c) => h.cells.includes(c)));
				const scope = new Set([...group.cells, ...shared.flatMap((h) => h.cells)]);
				const eliminations = eliminate(grid, [...scope].filter((c) => !cells.includes(c)), union);
				if (!eliminations.length) continue;
				const name = SUBSET_NAMES[n];
				return step({
					technique,
					eliminations,
					nudge: `Look at ${groupName(group)}: ${n} of its cells hold only ${n} candidates between them.`,
					explanation: `${cellList(cells)} can only hold ${digitList(union, 'or')}. That's ${n} cells for ${n} digits, a naked ${name}: these digits go into these cells, in some order. So ${describeEliminations(eliminations)}.`,
					cells,
					houses: [...(group.kind === 'house' ? [group.house.index] : []), ...shared.map((h) => h.index).filter((i) => group.kind !== 'house' || i !== group.house.index)],
					cages: group.kind === 'cage' ? [group.cage] : [],
					digits: union,
				});
			}
		}
		return null;
	};
}

/**
 * n digits that, in a house, fit only into the same n cells: those cells hold these digits, so
 * their other candidates go.
 */
export function hiddenSubset(n: 2 | 3 | 4) {
	const technique = `hidden-${SUBSET_NAMES[n]}` as TechniqueId;
	return (grid: Grid): Step | null => {
		for (const house of HOUSES) {
			const missing = DIGITS.filter((d) => !(grid.placed(house.cells) & bit(d)));
			// digits with 2..n places; each needs at least 2 (1 would be a hidden single)
			const placesOf = new Map(missing.map((d) => [d, grid.cellsFor(house.cells, d)] as const));
			const options = missing.filter((d) => placesOf.get(d)!.length >= 2 && placesOf.get(d)!.length <= n);
			for (const digits of choose(options, n)) {
				const cells = [...new Set(digits.flatMap((d) => placesOf.get(d)!))];
				if (cells.length !== n) continue;
				const mask = digits.reduce((m, d) => m | bit(d), 0);
				const eliminations = eliminate(grid, cells, ~mask & 0x1ff);
				if (!eliminations.length) continue;
				const name = SUBSET_NAMES[n];
				return step({
					technique,
					eliminations,
					nudge: `Look at ${houseName(house)}: ${n} digits fit only into the same ${n} cells.`,
					explanation: `In ${houseName(house)}, ${digitList(mask)} fit only into ${cellList(cells)}. ${n} digits for ${n} cells, a hidden ${name}: these cells must hold exactly these digits, so ${describeEliminations(eliminations)}.`,
					cells,
					houses: [house.index],
					digits: mask,
				});
			}
		}
		return null;
	};
}

/**
 * Fish: a digit that, in n rows, fits only into the same n columns: each of those columns gets its
 * digit in one of these rows, so the columns' other cells can't have it (and the same with rows and
 * columns swapped). n = 2: X-Wing, 3: Swordfish.
 */
export function fish(n: 2 | 3) {
	const technique: TechniqueId = n === 2 ? 'x-wing' : 'swordfish';
	const name = n === 2 ? 'an X-Wing' : 'a Swordfish';
	return (grid: Grid): Step | null => {
		for (const digit of DIGITS) {
			for (const [bases, covers] of [
				[ROWS, COLUMNS],
				[COLUMNS, ROWS],
			] as const) {
				const lines = bases
					.map((line) => ({ line, cells: grid.cellsFor(line.cells, digit) }))
					.filter((l) => l.cells.length >= 2 && l.cells.length <= n);
				for (const chosen of choose(lines, n)) {
					const cells = chosen.flatMap((l) => l.cells);
					const coverLines = [...new Set(cells.map((c) => covers.find((h) => h.cells.includes(c))!))];
					if (coverLines.length !== n) continue;
					const eliminations = eliminate(
						grid,
						coverLines.flatMap((h) => h.cells).filter((c) => !cells.includes(c)),
						bit(digit),
					);
					if (!eliminations.length) continue;
					const baseNames = chosen.map((l) => houseName(l.line));
					const coverNames = coverLines.map(houseName).sort();
					return step({
						technique,
						eliminations,
						nudge: `Look at where ${digit} can go in the ${chosen[0]!.line.kind}s.`,
						explanation: `In ${wordList(baseNames)}, ${digit} fits only into ${wordList(coverNames)} (${cellList(cells)}). Each of these ${n} ${chosen[0]!.line.kind}s needs a ${digit}, and they can only use these ${n} ${coverLines[0]!.kind}s, so that's ${name}: ${wordList(coverNames)} get their ${digit} in these ${chosen[0]!.line.kind}s. So ${describeEliminations(eliminations)}.`,
						cells,
						houses: [...chosen.map((l) => l.line.index), ...coverLines.map((h) => h.index)],
						digits: bit(digit),
					});
				}
			}
		}
		return null;
	};
}

/**
 * XY-Wing: a cell with candidates XY sees one with XZ and one with YZ. Whichever digit the first
 * cell takes, one of the other two becomes Z, so a cell seeing both of them can't be Z.
 */
export function xyWing(grid: Grid): Step | null {
	const pairs = [...Array(81).keys()].filter((c) => grid.values[c] === 0 && size(grid.candidates[c]!) === 2);
	for (const pivot of pairs) {
		const pm = grid.candidates[pivot]!;
		const wings = pairs.filter((c) => c !== pivot && sees(c, pivot) && size(grid.candidates[c]! & pm) === 1);
		for (const a of wings) {
			for (const b of wings) {
				if (b <= a) continue;
				const am = grid.candidates[a]!, bm = grid.candidates[b]!;
				const z = am & bm & ~pm;
				// a has X (of the pivot) + Z, b has Y + Z, X ≠ Y
				if (size(z) !== 1 || (am & pm) === (bm & pm)) continue;
				const targets = [...Array(81).keys()].filter((c) => c !== a && c !== b && c !== pivot && sees(c, a) && sees(c, b));
				const eliminations = eliminate(grid, targets, z);
				if (!eliminations.length) continue;
				const [x, y] = [am & pm, bm & pm];
				return step({
					technique: 'xy-wing',
					eliminations,
					nudge: `Look for three cells with two candidates each, one of them seeing the other two.`,
					explanation: `${cellName(pivot)} is ${digitList(pm, 'or')}. If it's ${digitList(x)}, ${cellName(a)} must be ${digitList(z)}; if it's ${digitList(y)}, ${cellName(b)} must be ${digitList(z)}. Either way one of ${cellName(a)} and ${cellName(b)} is ${digitList(z)}, so ${describeEliminations(eliminations)} (they see both).`,
					cells: [pivot, a, b],
					digits: pm | z,
				});
			}
		}
	}
	return null;
}
