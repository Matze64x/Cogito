/**
 * A player's progress on a Sudoku-family puzzle: the digits they entered, their notes, and (with
 * automatic notes) the candidates they struck out. Pure functions: old progress in, new out.
 *
 * Text form: `<values>/<notes>/<struck>`. `<values>` is 81 characters (a digit, or `.` for an empty
 * or given cell); `<notes>` and `<struck>` list 81 digit groups separated by commas (`,,129,,…`).
 */
import { bit, CELLS, digitsOf, has, HOUSES, setOf, type Cell, type Digit, type DigitSet } from './geometry';
import type { SettingDef, SettingValues } from '../settings';
import { Grid, rulesOf } from './grid';
import type { SudokuPuzzle } from './puzzle';

export interface SudokuProgress {
	/** Per cell: the player's digit, or 0 (always 0 for givens) */
	readonly values: readonly (Digit | 0)[];
	/** Per cell: the player's notes (candidates they wrote) */
	readonly notes: readonly DigitSet[];
	/** Per cell: candidates struck out while notes are automatic */
	readonly struck: readonly DigitSet[];
}

/**
 * How notes work (a preference):
 * - `manual`: entirely the player's; a button fills in all candidates
 * - `assisted`: the player's, but placing a digit removes it from the notes of the cells it sees
 * - `automatic`: the app shows every candidate the placed digits allow; the player strikes some out
 */
export type NotesMode = 'manual' | 'assisted' | 'automatic';

/**
 * Which mistakes are shown while playing:
 * - `off`: none (a hint still points them out)
 * - `conflicts`: digits that break a rule (twice in a house or cage, a cage over its sum)
 * - `solution`: every digit that isn't the solution's
 */
export type MistakeMode = 'off' | 'conflicts' | 'solution';

export interface SudokuSettings {
	readonly mistakes: MistakeMode;
	readonly notes: NotesMode;
}

/** The settings a Sudoku-family game declares (see `games/settings.ts`) */
export function sudokuSettingDefs(killer: boolean): readonly SettingDef[] {
	return [
		{
			key: 'mistakes',
			label: 'Show mistakes',
			default: 'conflicts',
			options: [
				{ value: 'off', label: 'Off', note: 'No marks while playing. A hint still finds mistakes.' },
				{ value: 'conflicts', label: 'Conflicts', note: killer ? 'Marks digits that break a rule: twice in a row, column, box or cage, or a cage over its sum.' : 'Marks digits that break a rule: twice in a row, column or box.' },
				{ value: 'solution', label: 'All', note: 'Marks every digit that isn’t right, as soon as it’s entered.' },
			],
		},
		{
			key: 'notes',
			label: 'Notes',
			default: 'assisted',
			options: [
				{ value: 'manual', label: 'Manual', note: 'Notes are entirely yours. “Fill notes” writes all candidates.' },
				{ value: 'assisted', label: 'Assisted', note: 'Your notes, but placing a digit removes it from the notes of the cells it sees. “Fill notes” writes all candidates.' },
				{ value: 'automatic', label: 'Automatic', note: 'Every candidate is always shown; you strike out the ones you rule out.' },
			],
		},
	];
}

/** Typed settings from stored values (checked against `sudokuSettingDefs` when the data was read) */
export function sudokuSettings(values: SettingValues): SudokuSettings {
	return { mistakes: values['mistakes'] as MistakeMode, notes: values['notes'] as NotesMode };
}

const EMPTY: readonly number[] = Object.freeze(new Array<number>(81).fill(0));

export function emptyProgress(): SudokuProgress {
	return { values: EMPTY as readonly 0[], notes: EMPTY, struck: EMPTY };
}

export function serializeProgress(p: SudokuProgress): string {
	const sets = (list: readonly DigitSet[]) => list.map((m) => digitsOf(m).join('')).join(',');
	return `${p.values.map((d) => (d ? String(d) : '.')).join('')}/${sets(p.notes)}/${sets(p.struck)}`;
}

/** Reads progress for a puzzle; null if malformed or if it puts a digit on a given */
export function parseProgress(text: string, puzzle: SudokuPuzzle): SudokuProgress | null {
	const parts = text.split('/');
	if (parts.length !== 3) return null;
	const [valueText, noteText, struckText] = parts as [string, string, string];
	if (!/^[1-9.]{81}$/.test(valueText)) return null;
	const values = [...valueText].map((ch) => (ch === '.' ? 0 : (Number(ch) as Digit)));
	if (values.some((d, i) => d !== 0 && puzzle.givens[i] !== 0)) return null;
	const sets = (t: string): DigitSet[] | null => {
		const groups = t.split(',');
		if (groups.length !== 81 || !groups.every((g) => /^1?2?3?4?5?6?7?8?9?$/.test(g))) return null;
		return groups.map((g) => setOf([...g].map((ch) => Number(ch) as Digit)));
	};
	const notes = sets(noteText);
	const struck = sets(struckText);
	return notes && struck ? { values, notes, struck } : null;
}

// ------------------------------------------------------------------------------------- reading

/** Per cell: its digit, given or entered (0: empty) */
export function cellValues(puzzle: SudokuPuzzle, p: SudokuProgress): (Digit | 0)[] {
	return CELLS.map((c) => puzzle.givens[c] || p.values[c]!);
}

/** The candidates the placed digits allow, per cell (0 for filled cells) */
export function legalCandidates(puzzle: SudokuPuzzle, p: SudokuProgress): DigitSet[] {
	const grid = Grid.start(rulesOf(puzzle), cellValues(puzzle, p));
	return CELLS.map((c) => grid.candidates[c]!);
}

/** The notes shown per cell: the player's, or with automatic notes the legal candidates not struck out */
export function shownNotes(puzzle: SudokuPuzzle, p: SudokuProgress, mode: NotesMode): DigitSet[] {
	if (mode !== 'automatic') return CELLS.map((c) => (cellValues(puzzle, p)[c] ? 0 : p.notes[c]!));
	return legalCandidates(puzzle, p).map((m, c) => m & ~p.struck[c]!);
}

export function isComplete(puzzle: SudokuPuzzle, p: SudokuProgress): boolean {
	return cellValues(puzzle, p).every((d, c) => d === puzzle.solution[c]);
}

/** Cells whose digit breaks a rule: the same digit twice in a house or cage, or a full cage with the wrong sum */
export function conflicts(puzzle: SudokuPuzzle, p: SudokuProgress): Set<Cell> {
	const values = cellValues(puzzle, p);
	const bad = new Set<Cell>();
	const groups = [...HOUSES.map((h) => h.cells), ...puzzle.cages.map((c) => c.cells)];
	for (const cells of groups) {
		for (const a of cells) for (const b of cells) if (a < b && values[a] && values[a] === values[b]) bad.add(a).add(b);
	}
	for (const cage of puzzle.cages) {
		const digits = cage.cells.map((c) => values[c]!);
		const sum = digits.reduce<number>((s, d) => s + d, 0);
		const full = digits.every((d) => d !== 0);
		if ((full && sum !== cage.sum) || sum > cage.sum) for (const c of cage.cells) if (values[c] && !puzzle.givens[c]) bad.add(c);
	}
	// givens are never wrong: only the player's digits are marked
	for (const c of bad) if (puzzle.givens[c]) bad.delete(c);
	return bad;
}

/** Cells whose entered digit isn't the solution's */
export function wrongCells(puzzle: SudokuPuzzle, p: SudokuProgress): Set<Cell> {
	return new Set(CELLS.filter((c) => p.values[c] && p.values[c] !== puzzle.solution[c]));
}

/** How many of each digit are on the board (index 1–9) */
export function digitCounts(puzzle: SudokuPuzzle, p: SudokuProgress): number[] {
	const counts = new Array<number>(10).fill(0);
	for (const d of cellValues(puzzle, p)) if (d) counts[d]!++;
	return counts;
}

// ------------------------------------------------------------------------------------- changing

function replace<T>(list: readonly T[], index: number, value: T): readonly T[] {
	if (list[index] === value) return list;
	const copy = list.slice();
	copy[index] = value;
	return copy;
}

/** Places a digit (or, with the same digit already there, takes it out). With assisted notes, removes it from the notes of the cells it sees. */
export function enterDigit(puzzle: SudokuPuzzle, p: SudokuProgress, cell: Cell, digit: Digit, mode: NotesMode): SudokuProgress {
	if (puzzle.givens[cell]) return p;
	if (p.values[cell] === digit) return erase(puzzle, p, cell);
	let notes = p.notes;
	if (mode === 'assisted') {
		notes = notes.slice();
		for (const peer of rulesOf(puzzle).peers[cell]!) (notes as DigitSet[])[peer] = notes[peer]! & ~bit(digit);
	}
	return { ...p, values: replace(p.values, cell, digit), notes };
}

/** Empties a cell: its digit, else its notes (with automatic notes, its strikes) */
export function erase(puzzle: SudokuPuzzle, p: SudokuProgress, cell: Cell): SudokuProgress {
	if (puzzle.givens[cell]) return p;
	if (p.values[cell]) return { ...p, values: replace(p.values, cell, 0) };
	return { ...p, notes: replace(p.notes, cell, 0), struck: replace(p.struck, cell, 0) };
}

/** Writes or removes a note (with automatic notes: strikes a candidate out or back in) */
export function toggleNote(puzzle: SudokuPuzzle, p: SudokuProgress, cell: Cell, digit: Digit, mode: NotesMode): SudokuProgress {
	if (puzzle.givens[cell] || p.values[cell]) return p;
	if (mode === 'automatic') return { ...p, struck: replace(p.struck, cell, p.struck[cell]! ^ bit(digit)) };
	return { ...p, notes: replace(p.notes, cell, p.notes[cell]! ^ bit(digit)) };
}

/**
 * Shows (`on`) or hides a note, whatever it was before (dragging a note across cells). A digit the
 * placed ones rule out can't be shown in automatic mode: the cell stays as it is.
 */
export function setNote(puzzle: SudokuPuzzle, p: SudokuProgress, cell: Cell, digit: Digit, on: boolean, mode: NotesMode): SudokuProgress {
	if (puzzle.givens[cell] || p.values[cell]) return p;
	if (mode === 'automatic') {
		if (!has(legalCandidates(puzzle, p)[cell]!, digit) || has(p.struck[cell]!, digit) !== on) return p;
	} else if (has(p.notes[cell]!, digit) === on) return p;
	return toggleNote(puzzle, p, cell, digit, mode);
}

/** Fills every empty cell's notes with the candidates the placed digits allow */
export function fillNotes(puzzle: SudokuPuzzle, p: SudokuProgress): SudokuProgress {
	return { ...p, notes: legalCandidates(puzzle, p) };
}

/** Takes candidates out of a cell's notes (applying a hint's elimination) */
export function removeCandidates(puzzle: SudokuPuzzle, p: SudokuProgress, cell: Cell, digits: DigitSet, mode: NotesMode): SudokuProgress {
	if (mode === 'automatic') return { ...p, struck: replace(p.struck, cell, p.struck[cell]! | digits) };
	// a cell without notes gets all its candidates first, so the elimination shows
	const notes = p.notes[cell] || legalCandidates(puzzle, p)[cell]!;
	return { ...p, notes: replace(p.notes, cell, notes & ~digits) };
}

/** Puts a candidate back (a hint found it missing from the notes) */
export function restoreCandidate(p: SudokuProgress, cell: Cell, digit: Digit, mode: NotesMode): SudokuProgress {
	if (mode === 'automatic') return { ...p, struck: replace(p.struck, cell, p.struck[cell]! & ~bit(digit)) };
	return { ...p, notes: replace(p.notes, cell, p.notes[cell]! | bit(digit)) };
}
