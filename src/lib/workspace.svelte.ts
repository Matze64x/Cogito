/**
 * The app's data: the working copy plus its sync state, persisted in the browser storage (also in
 * the desktop app). The logic is Keel's (`keel/workspace`); Cogito's data format, storage keys and
 * names are in `keel-module.ts`. Each game is stored under its own key, everything else under one, so a
 * move writes only its game.
 *
 * The keys are literal and must never change: they're on the users' devices (a typo reads as lost
 * data; `tests/e2e/import-export.spec.ts` seeds them).
 */
import { Workspace as KeelWorkspace, type ImportCandidate as KeelImportCandidate } from 'keel/workspace';
import { nowUtcSeconds, type CogitoData, type ImportPlan, type UtcSeconds } from '../core';
import module from '../keel-module';
import { files } from './desktop';
import { keelSettings } from './settings.svelte';

export class Workspace extends KeelWorkspace<CogitoData, ImportPlan, UtcSeconds> {
	constructor() {
		// (format, keys and names are the module's: Keel's desktop app uses the same, see keel-module.ts)
		super({ ...module.workspace, now: nowUtcSeconds, files, backupPath: keelSettings.backupPathSetting });
	}
}

export type ImportCandidate = KeelImportCandidate<CogitoData, ImportPlan>;
