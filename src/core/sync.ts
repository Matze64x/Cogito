/**
 * Importing a file (manual restore, e.g. from a backup), platform-independent.
 *
 * An import only adds: games the app doesn't have are added, games with the same id are merged
 * (the later edit wins, as in `merge`), and deletions never carry over, since there is no common
 * base to tell a deletion from a game that was never there. Syncing between devices (which does
 * carry deletions) keeps a merge base per device instead.
 */
import type { SyncFormat } from 'keel/sync/types';
import { deepEqual } from './equal';
import { byId, merge, type MergeResult } from './merge';
import { GAMES } from '../games/catalog';
import { FORMAT_VERSION, parseCogito, serializeCogito } from './format';
import { EMPTY_DATA, lessonKey, settingsOf, type CogitoData } from './model';

export interface ChangeCounts {
	readonly added: number;
	readonly changed: number;
	readonly deleted: number;
}

export interface ChangeSummary {
	readonly games: ChangeCounts;
	/** The game kinds whose settings changed */
	readonly settings: number;
	/** Lessons newly completed */
	readonly lessons: number;
	/** Whether the day or week start changed */
	readonly preferences: boolean;
}

/** What changed from `before` to `after` */
export function summarizeChanges(before: CogitoData | null, after: CogitoData): ChangeSummary {
	const b0 = before ?? EMPTY_DATA;
	const [b, a] = [byId(b0.games), byId(after.games)];
	const lessonKeys = new Set(b0.lessons.map(lessonKey));
	return {
		games: {
			added: [...a.keys()].filter((k) => !b.has(k)).length,
			changed: [...a].filter(([k, g]) => b.has(k) && !deepEqual(b.get(k), g)).length,
			deleted: [...b.keys()].filter((k) => !a.has(k)).length,
		},
		settings: GAMES.filter((g) => !deepEqual(settingsOf(b0, g.kind), settingsOf(after, g.kind))).length,
		lessons: after.lessons.filter((l) => !lessonKeys.has(lessonKey(l))).length,
		preferences: b0.preferences.dayStart !== after.preferences.dayStart || b0.preferences.weekStart !== after.preferences.weekStart,
	};
}

export function totalChanges(summary: ChangeSummary): number {
	const g = summary.games;
	return g.added + g.changed + g.deleted + summary.settings + summary.lessons + (summary.preferences ? 1 : 0);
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

/**
 * The data format as sync between devices needs it (keel/sync's `SyncFormat`; kept here, not in
 * `lib/sync.ts`, so Node-side tests can build a `PeerSession` with it). The version is sent in
 * `hello`: synced devices must have the same.
 */
export const syncFormat = {
	version: FORMAT_VERSION,
	parse: parseCogito,
	serialize: serializeCogito,
	merge: (base: CogitoData | null, ours: CogitoData, theirs: CogitoData) => {
		const r = merge(base, ours, theirs);
		return { data: r.data, conflicts: r.conflicts.games.length };
	},
	summarize: summarizeChanges,
	total: totalChanges,
} satisfies SyncFormat<CogitoData, ChangeSummary>;
