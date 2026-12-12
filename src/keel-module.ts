/**
 * Cogito's merge logic for Keel's desktop app (`keel/module`): the data format, stored keys, file
 * names and sync names, built into `keel-module.js` (vite.config.ts), which Keel's desktop app loads
 * to sync Cogito's data while Cogito is closed. The app's own Workspace (`lib/workspace.svelte.ts`),
 * desktop files (`lib/desktop.ts`) and sync (`lib/sync.ts`) take the same values from here, so the
 * two can't drift.
 *
 * Plain TypeScript: the core and `hashText` only (the build refuses Svelte and Tauri).
 *
 * Every key and name here is LITERAL: they're on the users' devices (stored data, pairings, last
 * synced) and on the wire (the QR code's prefix, the data channel): never change them
 * (`import-export.spec` seeds the stored ones).
 */
import { defineKeelModule } from 'keel/module';
import { hashText, type SyncNames } from 'keel/sync/core';
import {
	EMPTY_DATA,
	FORMAT_VERSION,
	gameToJson,
	parseCogito,
	planImport,
	serializeCogito,
	serializeWithoutGames,
	syncFormat,
	withGames,
	type ChangeSummary,
	type CogitoData,
	type ImportPlan,
} from './core';

export const SYNC_NAMES: SyncNames = {
	appName: 'Cogito',
	codePrefix: 'CO1',
	channelLabel: 'cogito',
	storageKey: 'cogito-sync-v1',
	lockName: 'cogito-sync',
	lastSyncedKey: 'cogito-last-synced-v1',
};

/** What a sync brought in, e.g. "Games: 1 added, 2 changed. Settings changed." ('' for nothing) */
export function describeChanges(changes: ChangeSummary): string {
	const c = changes.games;
	const counts = [c.added && `${c.added} added`, c.changed && `${c.changed} changed`, c.deleted && `${c.deleted} removed`].filter(Boolean);
	const lines = counts.length ? [`Games: ${counts.join(', ')}.`] : [];
	if (changes.settings) lines.push('Settings changed.');
	if (changes.preferences) lines.push('Day and week start changed.');
	if (changes.lessons) lines.push(`Lessons completed: ${changes.lessons}.`);
	return lines.join(' ');
}

export default defineKeelModule<CogitoData, ImportPlan, ChangeSummary>({
	keelModule: 1,
	workspace: {
		format: {
			empty: EMPTY_DATA,
			parse: parseCogito,
			serialize: serializeCogito,
			planImport, // core/sync.ts
			// the stored data was written by a newer version: an update helps, clearing would lose it
			isNewer: (errors) => errors[0]?.path === 'version' && errors[0].message.includes('newer version'),
			// nothing worth backing up (e.g. just cleared: the backup keeps the last data instead)
			isEmpty: (d) => d.games.length + d.settings.length + d.lessons.length === 0 && d.preferences.edited === null,
		},
		// each game under its own key, everything else under one, so a move writes only its game
		storage: {
			layout: 'records',
			headKey: 'cogito-workspace-v2',
			headTextField: 'withoutGames',
			recordPrefix: 'cogito-game-v2:',
			beforeImportKey: 'cogito-before-import-v2',
			// (until 2026-11-28 everything was one value; read once, then replaced)
			legacyKey: 'cogito-workspace-v1',
			records: (d) => d.games,
			recordText: gameToJson,
			textWithoutRecords: serializeWithoutGames,
			textWithRecords: withGames,
			// (data of an older format is written anew in full: its game lines alone would read differently now)
			isCurrentFormat: (text) => text.startsWith(`{\n\t"version": ${FORMAT_VERSION},`),
		},
		basePrefix: 'cogito-base-v1:',
		channel: 'cogito-workspace',
		hash: hashText,
		defaultFileName: 'cogito.json',
	},
	files: { fileTypeName: 'Cogito file', backupFileName: 'cogito-backup.json' },
	sync: { format: syncFormat, names: SYNC_NAMES },
	describe: (changes) => describeChanges(changes) || 'Nothing changed.',
});
