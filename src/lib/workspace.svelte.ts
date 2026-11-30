/**
 * The app's data: the working copy plus its sync state, persisted in the browser storage (also in
 * the desktop app). The logic is Keel's (`keel/workspace`); this gives it Cogito's data format,
 * storage keys and names. Each game is stored under its own key, everything else under one, so a
 * move writes only its game.
 *
 * The keys are literal and must never change: they're on the users' devices (a typo reads as lost
 * data; `tests/e2e/import-export.spec.ts` seeds them).
 */
import { Workspace as KeelWorkspace, type ImportCandidate as KeelImportCandidate } from 'keel/workspace';
import {
	EMPTY_DATA,
	FORMAT_VERSION,
	gameToJson,
	nowUtcSeconds,
	parseCogito,
	planImport,
	serializeCogito,
	serializeWithoutGames,
	withGames,
	type CogitoData,
	type ImportPlan,
	type UtcSeconds,
} from '../core';
import { hashText } from 'keel/sync';
import { files } from './desktop';
import { settings } from './settings.svelte';

export class Workspace extends KeelWorkspace<CogitoData, ImportPlan, UtcSeconds> {
	constructor() {
		super({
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
			now: nowUtcSeconds,
			defaultFileName: 'cogito.json',
			files,
			backupPath: { get: () => settings.backupPath, set: (path) => (settings.backupPath = path) },
		});
	}
}

export type ImportCandidate = KeelImportCandidate<CogitoData, ImportPlan>;
