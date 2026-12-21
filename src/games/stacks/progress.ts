/**
 * The player's stacks and how many moves they made (compared with the fewest when solved). Text
 * form: the stacks as in the puzzle (comma-separated, bottom to top), `/`, the moves.
 */
import { applyMove, blocksOf, isSolved, moveCount, parseStacks, serializeStacks, type Stacks, type StacksPuzzle } from './puzzle';

export interface StacksProgress {
	readonly stacks: Stacks;
	readonly moves: number;
}

export function emptyProgress(p: StacksPuzzle): StacksProgress {
	return { stacks: p.stacks, moves: 0 };
}

export function serializeProgress(s: StacksProgress): string {
	return `${serializeStacks(s.stacks)}/${s.moves}`;
}

/** The progress, or null if it isn't one of this puzzle (other stacks, other blocks) */
export function parseProgress(text: string, p: StacksPuzzle): StacksProgress | null {
	const match = /^([a-l,]*)\/(0|[1-9]\d{0,4})$/.exec(text);
	if (!match) return null;
	const stacks = parseStacks(match[1]!, p.capacity);
	if (!stacks || stacks.length !== p.stacks.length || blocksOf(stacks) !== blocksOf(p.stacks)) return null;
	return { stacks, moves: Number(match[2]) };
}

export function isComplete(p: StacksPuzzle, s: StacksProgress): boolean {
	return isSolved(s.stacks, p.capacity);
}

/** After moving the top run of `from` onto `to` (the same progress if that isn't allowed) */
export function move(p: StacksPuzzle, s: StacksProgress, from: number, to: number): StacksProgress {
	if (!moveCount(s.stacks, p.capacity, from, to)) return s;
	// (the stored text allows five digits)
	return { stacks: applyMove(s.stacks, p.capacity, { from, to }), moves: Math.min(99_999, s.moves + 1) };
}
