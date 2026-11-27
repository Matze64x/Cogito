/**
 * Importing a file (manual restore, e.g. from a backup), platform-independent.
 *
 * An import only adds: games the app doesn't have are added, games with the same id are merged
 * (the later edit wins, as in `merge`), and deletions never carry over, since there is no common
 * base to tell a deletion from a game that was never there. Syncing between devices (which does
 * carry deletions) keeps a merge base per device instead.
 */
import { deepEqual } from './equal';
import { byId, merge, type MergeResult } from './merge';
import { EMPTY_DATA, type CogitoData } from './model';

export interface ChangeCounts {
	readonly added: number;
	readonly changed: number;
	readonly deleted: number;
}

export interface ChangeSummary {
	readonly games: ChangeCounts;
	/** Whether the preferences changed */
	readonly preferences: boolean;
}

/** What changed from `before` to `after` */
export function summarizeChanges(before: CogitoData | null, after: CogitoData): ChangeSummary {
	const [b, a] = [byId((before ?? EMPTY_DATA).games), byId(after.games)];
	const [bp, ap] = [(before ?? EMPTY_DATA).preferences, after.preferences];
	return {
		games: {
			added: [...a.keys()].filter((k) => !b.has(k)).length,
			changed: [...a].filter(([k, g]) => b.has(k) && !deepEqual(b.get(k), g)).length,
			deleted: [...b.keys()].filter((k) => !a.has(k)).length,
		},
		preferences: bp.mistakes !== ap.mistakes || bp.notes !== ap.notes,
	};
}

export function totalChanges(summary: ChangeSummary): number {
	const g = summary.games;
	return g.added + g.changed + g.deleted + (summary.preferences ? 1 : 0);
}

export interface ImportPlan {
	readonly merge: MergeResult;
	/** What the import changes in the working copy (nothing is ever deleted) */
	readonly changes: ChangeSummary;
	/** The working copy after applying the import */
	readonly next: CogitoData;
}

/** Plans importing a file's content (`theirs`) into the working copy; nothing is applied yet. */
export function planImport(working: CogitoData, theirs: CogitoData): ImportPlan {
	const result = merge(null, working, theirs);
	return { merge: result, changes: summarizeChanges(working, result.data), next: result.data };
}
