/**
 * Hints from where the player is: their digits and notes. In order:
 * 1. a wrong digit (whatever the mistake setting: a hint must not build on it)
 * 2. notes that lack the right digit (logic built on them would go wrong)
 * 3. the easiest logical step (see `logic.ts`), on the candidates the player's notes allow
 * 4. if no technique finds anything: a digit to get going again
 */
import { bit, capital, cellName, CELLS, has, size } from './geometry';
import { Grid, rulesOf } from './grid';
import { findStep } from './logic';
import { cellValues, enterDigit, erase, legalCandidates, removeCandidates, restoreCandidate, wrongCells, type NotesMode, type SudokuProgress } from './progress';
import type { SudokuPuzzle } from './puzzle';
import type { Step, TechniqueId } from './step';
import { techniqueById } from './techniques';
import { describeEliminations } from './techniques/basic';

export interface Hint {
	readonly kind: 'mistake' | 'missing-note' | 'step' | 'reveal';
	/** "Hidden Single", "A mistake", … */
	readonly title: string;
	/** The technique, to learn more about it in the guide */
	readonly technique: TechniqueId | null;
	readonly nudge: string;
	readonly explanation: string;
	/** What the result of applying it is, in words */
	readonly result: string;
	/** Highlights: the step's cells, its reasons, houses and cages */
	readonly step: Pick<Step, 'cells' | 'reasons' | 'houses' | 'cages' | 'digits' | 'placements' | 'eliminations'>;
	/** Advice on how to keep track (e.g. write notes) */
	readonly tip: string | null;
}

const NO_STEP = { cells: [], reasons: [], houses: [], cages: [], digits: 0, placements: [], eliminations: [] } as const;

/** The candidates the player works with: their notes where they have some, else what the placed digits allow */
export function workingGrid(puzzle: SudokuPuzzle, p: SudokuProgress, mode: NotesMode): Grid {
	const grid = Grid.start(rulesOf(puzzle), cellValues(puzzle, p));
	for (const c of CELLS) {
		if (grid.values[c]) continue;
		if (mode === 'automatic') grid.candidates[c]! &= ~p.struck[c]!;
		else if (p.notes[c]) grid.candidates[c]! &= p.notes[c]!;
	}
	return grid;
}

export function findHint(puzzle: SudokuPuzzle, p: SudokuProgress, mode: NotesMode): Hint | null {
	const wrong = [...wrongCells(puzzle, p)];
	if (wrong.length) {
		const cell = wrong[0]!;
		return {
			kind: 'mistake',
			title: wrong.length > 1 ? 'Mistakes' : 'A mistake',
			technique: null,
			nudge: wrong.length > 1 ? `${wrong.length} digits on the board are wrong.` : 'One of the digits on the board is wrong.',
			explanation: `${cellName(cell)} can't be ${p.values[cell]}: it doesn't fit the solution. Look again at how you got there: which digits in its row, column${puzzle.cages.length ? ', box and cage' : ' and box'} did you rely on?`,
			result: `Remove the ${p.values[cell]} from ${cellName(cell)}.`,
			step: { ...NO_STEP, cells: [cell] },
			tip: null,
		};
	}
	const values = cellValues(puzzle, p);
	const legal = legalCandidates(puzzle, p);
	for (const c of CELLS) {
		if (values[c]) continue;
		const d = puzzle.solution[c]!;
		const missing = mode === 'automatic' ? has(p.struck[c]!, d) : p.notes[c] !== 0 && !has(p.notes[c]!, d) && has(legal[c]!, d);
		if (!missing) continue;
		return {
			kind: 'missing-note',
			title: 'A missing note',
			technique: null,
			nudge: `The notes of ${cellName(c)} are missing a digit it can still take.`,
			explanation: `${cellName(c)} can still be ${d}, but ${mode === 'automatic' ? 'it was struck out' : "it's not in the notes"}. Steps built on these notes would go wrong.`,
			result: `Put ${d} back into the notes of ${cellName(c)}.`,
			step: { ...NO_STEP, cells: [c], digits: bit(d) },
			tip: null,
		};
	}
	if (values.every((v) => v)) return null;

	const grid = workingGrid(puzzle, p, mode);
	const step = findStep(grid);
	if (step) {
		const unnoted = mode !== 'automatic' && step.eliminations.some((e) => p.notes[e.cell] === 0);
		return stepHint(step, unnoted ? 'Tip: write the candidates as notes (the wand button fills them in) to keep track of eliminations like this one.' : null);
	}
	// nothing found (only with techniques beyond the guide): give the cell with the fewest candidates
	const open = CELLS.filter((c) => !values[c]).sort((a, b) => size(grid.candidates[a]!) - size(grid.candidates[b]!));
	const cell = open[0]!;
	const digit = puzzle.solution[cell]!;
	return {
		kind: 'reveal',
		title: 'A digit to go on',
		technique: null,
		nudge: 'None of the techniques in the guide finds the next step from here.',
		explanation: `Here is a digit to get going again: ${cellName(cell)} is ${digit}.`,
		result: `${cellName(cell)} is ${digit}.`,
		step: { ...NO_STEP, cells: [cell], placements: [{ cell, digit }], digits: bit(digit) },
		tip: null,
	};
}

/** A technique's step as a hint */
export function stepHint(step: Step, tip: string | null = null): Hint {
	return {
		kind: 'step',
		title: techniqueById(step.technique).name,
		technique: step.technique,
		nudge: step.nudge,
		explanation: step.explanation,
		result: step.placements.length ? step.placements.map((x) => `${cellName(x.cell)} is ${x.digit}.`).join(' ') : capital(`${describeEliminations(step.eliminations)}.`),
		step,
		tip,
	};
}

/** The progress after doing what the hint says */
export function applyHint(puzzle: SudokuPuzzle, p: SudokuProgress, hint: Hint, mode: NotesMode): SudokuProgress {
	switch (hint.kind) {
		case 'mistake':
			return hint.step.cells.reduce((acc, c) => erase(puzzle, acc, c), p);
		case 'missing-note': {
			const cell = hint.step.cells[0]!;
			return restoreCandidate(p, cell, puzzle.solution[cell]!, mode);
		}
		default: {
			let next = p;
			for (const e of hint.step.eliminations) next = removeCandidates(puzzle, next, e.cell, e.digits, mode);
			for (const x of hint.step.placements) next = enterDigit(puzzle, next, x.cell, x.digit, mode);
			return next;
		}
	}
}
