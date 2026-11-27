/** What the game and the lesson views show alike: a hint's highlights by stage, the selected cell's cage. */
import { summarizeCage, type CageSummary } from '../../games/sudoku/combinations';
import { workingGrid } from '../../games/sudoku/hints';
import type { NotesMode, SudokuProgress } from '../../games/sudoku/progress';
import type { SudokuPuzzle } from '../../games/sudoku/puzzle';
import type { Step } from '../../games/sudoku/step';
import type { Cell, Digit, DigitSet } from '../../games/sudoku/geometry';

/** What the board highlights for a hint */
export interface BoardHighlight {
	readonly cells: readonly Cell[];
	readonly reasons: readonly Cell[];
	readonly houses: readonly number[];
	readonly cages: readonly number[];
	/** Candidates to show struck out (the hint's result) */
	readonly eliminations: readonly { cell: Cell; digits: DigitSet }[];
	/** Digits to show as the hint's result */
	readonly placements: readonly { cell: Cell; digit: Digit }[];
}

export type Stage = 1 | 2 | 3;

/**
 * A hint's highlights at a stage: 1 where to look (houses, cages), 2 also the cells and their
 * reasons, 3 also the result (`result` false: never the result, e.g. once it's been done)
 */
export function highlightFor(step: Pick<Step, 'cells' | 'reasons' | 'houses' | 'cages' | 'placements' | 'eliminations'>, stage: Stage, result = true): BoardHighlight {
	return {
		houses: step.houses,
		cages: step.cages,
		cells: stage >= 2 ? step.cells : [],
		reasons: stage >= 2 ? step.reasons : [],
		eliminations: stage >= 3 && result ? step.eliminations : [],
		placements: stage >= 3 && result ? step.placements : [],
	};
}

/** Killer: the combinations of the selected cell's cage, with what the player's candidates still allow */
export function cageAt(puzzle: SudokuPuzzle, progress: SudokuProgress, mode: NotesMode, cell: Cell | null): CageSummary | null {
	if (cell === null || !puzzle.cages.length) return null;
	const cage = puzzle.cages.find((k) => k.cells.includes(cell));
	if (!cage) return null;
	const grid = workingGrid(puzzle, progress, mode);
	return summarizeCage(cage.cells, cage.sum, grid.values, grid.candidates);
}
