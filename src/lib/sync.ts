/**
 * Syncing with the user's other devices: Keel's (`keel/sync`) with Cogito's format and names (both
 * in `keel-module.ts`).
 */
import { createSync, type Sync, type SyncReport } from 'keel/sync';
import { notices } from 'keel/ui';
import type { ChangeSummary, CogitoData } from '../core';
import module, { describeChanges } from '../keel-module';
import { keelSettings } from './settings.svelte';
import { updates } from './updates.svelte';
import type { Workspace } from './workspace.svelte';

export { SYNC_NAMES } from '../keel-module';

export type CogitoSync = Sync<CogitoData, ChangeSummary>;

/** What a sync brought in, e.g. "Synced with Desktop. Games: 1 added, 2 changed." */
export function reportSync(report: SyncReport<ChangeSummary>): void {
	notices.info(`Synced with ${report.peer.name}. ${describeChanges(report.changes)}`);
}

/** The sync for where the app runs (the desktop app's, or a phone's or browser's) */
export function makeSync(workspace: Workspace): CogitoSync {
	// (Keel's change of a phone's Updates choice goes through `updates`, which tells the service worker)
	return createSync({ workspace, format: module.sync.format, names: module.sync.names, report: reportSync, settings: keelSettings.forSync(updates) });
}
