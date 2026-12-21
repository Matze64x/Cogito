/**
 * What's kept of a Forks game: the runs tried, and the lanes the last finished run took (one digit
 * per row passed). A run isn't resumed half-way (it's against the clock): leaving starts it over.
 * Text form: `<runs>/<lanes>`.
 */
import { wins, type ForksPuzzle } from './puzzle';

export interface ForksProgress {
	/** Runs finished (won or lost) */
	readonly runs: number;
	/** The last finished run's lane per row passed (ends early if the swarm was lost) */
	readonly path: readonly number[];
}

export function emptyProgress(): ForksProgress {
	return { runs: 0, path: [] };
}

export function serializeProgress(s: ForksProgress): string {
	return `${s.runs}/${s.path.join('')}`;
}

export function parseProgress(text: string, p: ForksPuzzle): ForksProgress | null {
	const match = /^(0|[1-9]\d{0,4})\/(\d*)$/.exec(text);
	if (!match) return null;
	const path = [...match[2]!].map(Number);
	if (path.length > p.rows.length || path.some((l) => l >= p.lanes)) return null;
	return { runs: Number(match[1]), path };
}

/** Solved: the last run won */
export function isComplete(p: ForksPuzzle, s: ForksProgress): boolean {
	return wins(p, s.path);
}

/** After a finished run along `path` */
export function finishRun(s: ForksProgress, path: readonly number[]): ForksProgress {
	return { runs: Math.min(99_999, s.runs + 1), path: [...path] };
}
