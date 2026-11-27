/** Placing a digit: the last empty cell of a house, the only place for a digit, the only digit for a cell. */
import { ALL_DIGITS, BOXES, capital, cellList, cellName, COLUMNS, DIGITS, digitList, houseName, onlyDigit, ROWS, size, bit, type Cell, type Digit, type House } from '../geometry';
import type { Grid } from '../grid';
import { step, type Step } from '../step';

/** A house with one empty cell: it takes the missing digit. */
export function fullHouse(grid: Grid): Step | null {
	for (const house of [...BOXES, ...ROWS, ...COLUMNS]) {
		const empty = grid.emptyCells(house.cells);
		if (empty.length !== 1) continue;
		const cell = empty[0]!;
		const missing = ALL_DIGITS & ~grid.placed(house.cells);
		if (size(missing) !== 1) continue;
		const digit = onlyDigit(missing);
		return step({
			technique: 'full-house',
			placements: [{ cell, digit }],
			nudge: `${capital(houseName(house))} has only one empty cell left.`,
			explanation: `${capital(houseName(house))} has only one empty cell, ${cellName(cell)}. The only digit missing from ${houseName(house)} is ${digit}, so it goes there.`,
			cells: [cell],
			houses: [house.index],
			digits: bit(digit),
		});
	}
	return null;
}

/** A digit that has only one possible cell in a house. Boxes first: that's where people find them most easily. */
export function hiddenSingle(grid: Grid): Step | null {
	for (const house of [...BOXES, ...ROWS, ...COLUMNS]) {
		const placed = grid.placed(house.cells);
		for (const digit of DIGITS) {
			if (placed & bit(digit)) continue;
			const cells = grid.cellsFor(house.cells, digit);
			if (cells.length !== 1) continue;
			const cell = cells[0]!;
			const blockers = blockingDigits(grid, house, cell, digit);
			return step({
				technique: 'hidden-single',
				placements: [{ cell, digit }],
				nudge: `Look at ${houseName(house)}: there is a digit that fits in only one of its cells.`,
				explanation: `In ${houseName(house)}, ${digit} can only go in ${cellName(cell)}. ${blockers.text}`,
				cells: [cell],
				reasons: blockers.cells,
				houses: [house.index],
				digits: bit(digit),
			});
		}
	}
	return null;
}

/** A cell with one candidate left. */
export function nakedSingle(grid: Grid): Step | null {
	for (let cell = 0; cell < 81; cell++) {
		const candidates = grid.candidates[cell]!;
		if (grid.values[cell] || size(candidates) !== 1) continue;
		const digit = onlyDigit(candidates);
		const seen = grid.placed(grid.rules.peers[cell]!);
		const killer = grid.rules.cageOf[cell]! >= 0;
		const where = killer ? 'its row, column, box and cage' : 'its row, column and box';
		const others = ALL_DIGITS & ~bit(digit);
		const explanation =
			(seen & others) === others
				? `${cellName(cell)} already sees ${digitList(seen)} in ${where}. Only ${digit} is left for it.`
				: `${cellName(cell)} has only one candidate left: ${digit}. ${digitList(seen & others) ? `${capital(where)} already hold ${digitList(seen & others)}; the other digits were ruled out by earlier steps.` : 'The other digits were ruled out by earlier steps.'}`;
		return step({
			technique: 'naked-single',
			placements: [{ cell, digit }],
			nudge: 'There is a cell that can only take one digit.',
			explanation,
			cells: [cell],
			reasons: grid.rules.peers[cell]!.filter((p) => grid.values[p] !== 0),
			digits: bit(digit),
		});
	}
	return null;
}

/** Why the other cells of a house can't hold a digit: the placed copies that block them, in words. */
function blockingDigits(grid: Grid, house: House, target: Cell, digit: Digit): { text: string; cells: Cell[] } {
	const blockers = new Set<Cell>();
	let unexplained = 0;
	for (const cell of grid.emptyCells(house.cells)) {
		if (cell === target) continue;
		const blocker = grid.rules.peers[cell]!.find((p) => grid.values[p] === digit);
		if (blocker === undefined) unexplained++;
		else blockers.add(blocker);
	}
	const cells = [...blockers].sort((a, b) => a - b);
	const others = cells.length ? `The ${digit}${cells.length > 1 ? 's' : ''} in ${cellList(cells)} rule${cells.length > 1 ? '' : 's'} out the other empty cells` : '';
	if (!unexplained) return { text: `${others}.`, cells };
	const rest = 'earlier steps ruled out the rest';
	return { text: others ? `${others}, and ${rest}.` : `The other empty cells can't hold ${digit}: ${rest}.`, cells };
}
