/**
 * The player's position: where each block is, and how many moves were made (shown, and compared with
 * the fewest when solved). Text form: each block's position as a digit, `/`, the moves.
 */
import { isSolved, isValidLayout, type Positions, type SlidePuzzle } from './puzzle';

export interface SlideProgress {
	readonly at: Positions;
	readonly moves: number;
}

export function emptyProgress(puzzle: SlidePuzzle): SlideProgress {
	return { at: puzzle.start, moves: 0 };
}

export function serializeProgress(p: SlideProgress): string {
	return `${p.at.join('')}/${p.moves}`;
}

/** The progress, or null if the text doesn't fit the puzzle (blocks overlapping, off their lines) */
export function parseProgress(text: string, puzzle: SlidePuzzle): SlideProgress | null {
	const match = /^([0-5]+)\/(0|[1-9]\d{0,4})$/.exec(text);
	if (!match || match[1]!.length !== puzzle.blocks.length) return null;
	const at = [...match[1]!].map(Number);
	return isValidLayout(puzzle.blocks, at) ? { at, moves: Number(match[2]) } : null;
}

export function isComplete(puzzle: SlidePuzzle, p: SlideProgress): boolean {
	return isSolved(puzzle, p.at);
}

/** A move: a block slid to a position (the caller checks it can get there) */
export function moveBlock(p: SlideProgress, block: number, to: number): SlideProgress {
	if (p.at[block] === to) return p;
	const at = [...p.at];
	at[block] = to;
	// (the stored text allows five digits)
	return { at, moves: Math.min(99_999, p.moves + 1) };
}
