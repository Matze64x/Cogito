/**
 * The state the logic works on: each cell's digit (or none) and, for empty cells, the digits it can
 * still hold (its candidates). Shared by the logical solver (generating and grading puzzles) and the
 * hints (which start from the player's grid and notes).
 */
import { ALL_DIGITS, bit, CELLS, HOUSES, PEERS, type Cell, type Digit, type DigitSet, type House } from './geometry';
import { cageIndexOf, type Cage, type SudokuPuzzle } from './puzzle';

/** What a puzzle's rules are, prepared once per puzzle */
export interface Rules {
	readonly puzzle: SudokuPuzzle;
	readonly cages: readonly Cage[];
	/** Each cell's cage index, -1 without cages */
	readonly cageOf: readonly number[];
	/** The cells that can't hold the same digit as each cell: its peers plus (Killer) its cage mates */
	readonly peers: readonly (readonly Cell[])[];
	/** Groups of cells whose digits all differ: the houses, plus (Killer) the cages */
	readonly groups: readonly Group[];
}

/** Cells whose digits must all differ; a house holds every digit once, a cage only some */
export type Group = { readonly kind: 'house'; readonly house: House; readonly cells: readonly Cell[] } | { readonly kind: 'cage'; readonly cage: number; readonly cells: readonly Cell[] };

const rulesCache = new WeakMap<SudokuPuzzle, Rules>();

export function rulesOf(puzzle: SudokuPuzzle): Rules {
	let rules = rulesCache.get(puzzle);
	if (rules) return rules;
	const cageOf = cageIndexOf(puzzle);
	const peers = CELLS.map((c) => {
		const cage = cageOf[c]! >= 0 ? puzzle.cages[cageOf[c]!]!.cells : [];
		const set = new Set([...PEERS[c]!, ...cage]);
		set.delete(c);
		return [...set].sort((a, b) => a - b);
	});
	const groups: Group[] = [...HOUSES.map((house) => ({ kind: 'house' as const, house, cells: house.cells })), ...puzzle.cages.map((cage, i) => ({ kind: 'cage' as const, cage: i, cells: cage.cells }))];
	rules = { puzzle, cages: puzzle.cages, cageOf, peers, groups };
	rulesCache.set(puzzle, rules);
	return rules;
}

export class Grid {
	readonly rules: Rules;
	/** Per cell: its digit, or 0 */
	readonly values: Uint8Array;
	/** Per empty cell: the digits it can still hold (0 for filled cells) */
	readonly candidates: Uint16Array;

	constructor(rules: Rules, values: Uint8Array, candidates: Uint16Array) {
		this.rules = rules;
		this.values = values;
		this.candidates = candidates;
	}

	/** The grid with the given digits; every empty cell has the candidates its peers allow */
	static start(rules: Rules, values: readonly number[] = rules.puzzle.givens): Grid {
		const grid = new Grid(rules, Uint8Array.from(values), new Uint16Array(81));
		for (const c of CELLS) grid.candidates[c] = grid.values[c] ? 0 : grid.allowed(c);
		return grid;
	}

	clone(): Grid {
		return new Grid(this.rules, this.values.slice(), this.candidates.slice());
	}

	/** The digits no peer holds (for an empty cell) */
	allowed(cell: Cell): DigitSet {
		let mask = ALL_DIGITS;
		for (const p of this.rules.peers[cell]!) if (this.values[p]) mask &= ~bit(this.values[p] as Digit);
		return mask;
	}

	place(cell: Cell, digit: Digit): void {
		this.values[cell] = digit;
		this.candidates[cell] = 0;
		for (const p of this.rules.peers[cell]!) this.candidates[p]! &= ~bit(digit);
	}

	eliminate(cell: Cell, digits: DigitSet): void {
		this.candidates[cell]! &= ~digits;
	}

	isSolved(): boolean {
		return this.values.every((v) => v !== 0);
	}

	/** An empty cell without candidates: the grid can't be finished */
	isBroken(): boolean {
		return CELLS.some((c) => this.values[c] === 0 && this.candidates[c] === 0);
	}

	emptyCells(cells: readonly Cell[]): Cell[] {
		return cells.filter((c) => this.values[c] === 0);
	}

	/** The digits already placed among some cells */
	placed(cells: readonly Cell[]): DigitSet {
		let mask = 0;
		for (const c of cells) if (this.values[c]) mask |= bit(this.values[c] as Digit);
		return mask;
	}

	/** The cells among `cells` that are empty and can hold `digit` */
	cellsFor(cells: readonly Cell[], digit: Digit): Cell[] {
		const b = bit(digit);
		return cells.filter((c) => (this.candidates[c]! & b) !== 0);
	}
}
