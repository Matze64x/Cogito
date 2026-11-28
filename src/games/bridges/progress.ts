/**
 * The player's bridges: per possible bridge (`puzzle.edges`), how many (0–2). Text form: one digit
 * per possible bridge.
 */
import { isSolution, type BridgesPuzzle } from './puzzle';

export type BridgesProgress = readonly number[];

export function emptyProgress(puzzle: BridgesPuzzle): BridgesProgress {
	return puzzle.edges.map(() => 0);
}

export function serializeProgress(p: BridgesProgress): string {
	return p.join('');
}

/** The progress, or null if the text doesn't fit the puzzle (or has crossing bridges) */
export function parseProgress(text: string, puzzle: BridgesPuzzle): BridgesProgress | null {
	if (text.length !== puzzle.edges.length || !/^[0-2]*$/.test(text)) return null;
	const counts = [...text].map(Number);
	return counts.some((n, k) => n > 0 && puzzle.crossing[k]!.some((j) => counts[j]! > 0)) ? null : counts;
}

export function isComplete(puzzle: BridgesPuzzle, p: BridgesProgress): boolean {
	return isSolution(puzzle, p);
}

/** Whether a bridge can be built on an edge (none crosses it) */
export function canBuild(puzzle: BridgesPuzzle, p: BridgesProgress, edge: number): boolean {
	return !puzzle.crossing[edge]!.some((j) => p[j]! > 0);
}

/** A tap on an edge: none → one → two → none (refused while a bridge crosses it) */
export function cycle(puzzle: BridgesPuzzle, p: BridgesProgress, edge: number): BridgesProgress {
	if (!canBuild(puzzle, p, edge)) return p;
	const next = [...p];
	next[edge] = (p[edge]! + 1) % 3;
	return next;
}

/** Sets an edge's bridges */
export function setBridges(p: BridgesProgress, edge: number, count: number): BridgesProgress {
	if (p[edge] === count) return p;
	const next = [...p];
	next[edge] = count;
	return next;
}
