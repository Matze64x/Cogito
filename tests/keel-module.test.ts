import { describe, expect, it } from 'vitest';
import { checkKeelModule } from 'keel/module';
import module, { describeChanges, SYNC_NAMES } from '../src/keel-module';
import { EMPTY_DATA, serializeCogito, type ChangeSummary } from '../src/core';

describe('keel-module (Cogito’s merge logic for Keel’s desktop app)', () => {
	it('is a valid Keel module', () => {
		expect(checkKeelModule(module)).toBe(module);
	});

	// literal: on the users' devices and on the wire
	it('keeps the stored keys and sync names', () => {
		const { storage, basePrefix, channel, defaultFileName } = module.workspace;
		expect(storage.layout === 'records' && [storage.headKey, storage.headTextField, storage.recordPrefix, storage.beforeImportKey, storage.legacyKey]).toEqual([
			'cogito-workspace-v2',
			'withoutGames',
			'cogito-game-v2:',
			'cogito-before-import-v2',
			'cogito-workspace-v1',
		]);
		expect([basePrefix, channel, defaultFileName]).toEqual(['cogito-base-v1:', 'cogito-workspace', 'cogito.json']);
		expect(module.files).toEqual({ fileTypeName: 'Cogito file', backupFileName: 'cogito-backup.json' });
		expect(SYNC_NAMES).toEqual({
			appName: 'Cogito',
			codePrefix: 'CO1',
			channelLabel: 'cogito',
			storageKey: 'cogito-sync-v1',
			lockName: 'cogito-sync',
			lastSyncedKey: 'cogito-last-synced-v1',
		});
		expect(module.sync.names).toBe(SYNC_NAMES);
	});

	it('reads what it writes, and says what a round brought in', () => {
		const parsed = module.workspace.format.parse(serializeCogito(EMPTY_DATA));
		expect(parsed.ok && module.workspace.format.isEmpty(parsed.data)).toBe(true);
		const changes: ChangeSummary = { games: { added: 1, changed: 2, deleted: 0 }, settings: 1, preferences: false, lessons: 3 };
		expect(describeChanges(changes)).toBe('Games: 1 added, 2 changed. Settings changed. Lessons completed: 3.');
		expect(module.describe!(module.sync.format.summarize(EMPTY_DATA, EMPTY_DATA))).toBe('Nothing changed.');
	});
});
