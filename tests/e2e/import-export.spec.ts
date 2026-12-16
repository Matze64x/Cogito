import { expect, test, type Page } from '@playwright/test';
import { makeProfile } from 'keel/test/playwright';
import { backToMenu, closeSettings, card, continueButton, enterDigit, fileAction, filled, importBanner, noProfile, openCard, openGameSettings, openSettings, startGame, type GameName, waitForApp, closeDialog } from './app';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { EMPTY_DATA, serializeCogito, serializeWithoutGames } from '../../src/core';

// (keel/sync is TypeScript in node_modules: Node loads it only through Vite)
const { hashText } = (await runnerImport<typeof import('keel/sync/core')>('keel/sync/core')).module;

const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));
const fixtureText = () => readFileSync(FIXTURE, 'utf8');

/**
 * An export's text without the profile block Keel puts first (Keel 5f3215f: data set id, name,
 * renamedAt; taken off again before an import is parsed), after checking it names `name`
 */
function withoutProfile(text: string, name = 'Mine'): string {
	const block = /^\t"profile": \{"id":"[0-9a-f]{32}","name":(".*?"),"renamedAt":\d+\},\n/m;
	expect(JSON.parse(text.match(block)?.[1] ?? 'null')).toBe(name);
	return text.replace(block, '');
}

/** The menu as after importing the fixture: the Killer Sudoku to continue, a solved Sudoku (with a hint) */
async function expectImported(page: Page, lessons = 1) {
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toHaveText('Continue · 8 points');
	await openCard(page, 'Sudoku');
	await expect(card(page, 'Sudoku')).toContainText('1 solved');
	await openCard(page, 'Sudoku');
	await expect(card(page, 'Sudoku')).not.toContainText('without hints');
	await openCard(page, 'Sudoku');
	await expect(card(page, 'Sudoku').getByRole('button', { name: new RegExp(`^Learn · ${lessons} / \\d+ lessons$`) })).toBeVisible();
}

/** Expects a game's "Show mistakes" setting */
async function expectMistakes(page: Page, game: GameName, label: 'Off' | 'Conflicts' | 'All') {
	const dialog = await openGameSettings(page, game);
	await expect(dialog.getByRole('radiogroup', { name: 'Show mistakes' }).getByLabel(label, { exact: true })).toBeChecked();
	await closeDialog(dialog);
}

/** The menu without any games */
async function expectEmpty(page: Page) {
	for (const game of ['Sudoku', 'Killer Sudoku'] as GameName[]) {
		await expect(card(page, game)).toBeVisible();
		await expect(continueButton(page, game)).toHaveCount(0);
		await expect(card(page, game)).not.toContainText('solved');
	}
}

async function importFile(page: Page, path: string) {
	// shortcuts and buttons work only once the data is loaded
	await waitForApp(page);
	const chooser = page.waitForEvent('filechooser');
	await fileAction(page, 'Import');
	await (await chooser).setFiles(path);
}

test('import, persist, export and undo', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await expectEmpty(page);

	await importFile(page, FIXTURE);
	const dialog = page.getByRole('dialog', { name: 'Import “example.json”' });
	// (a file without a profile block, as all were before Keel 5f3215f: into the profile shown)
	await expect(dialog).not.toContainText('Into');
	await expect(dialog).not.toContainText('Merge');
	await expect(dialog).toContainText('Games: 2 added');
	await expect(dialog).toContainText('Settings: 1 game changed');
	await expect(dialog).toContainText('Lessons: 1 completed');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expectImported(page);

	// the working copy survives a reload, with the file's settings (Sudoku's; Killer's are the defaults)
	await page.reload();
	await expectImported(page);
	await expectMistakes(page, 'Sudoku', 'All');
	await expectMistakes(page, 'Killer Sudoku', 'Conflicts');

	// importing the same file again changes nothing
	await importFile(page, FIXTURE);
	await expect(dialog).toContainText('Nothing new');
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toBeHidden();

	// export gives back exactly the imported file, suggested under its name (kept across the reload)
	if (!test.info().project.use.hasTouch) {
		const download = page.waitForEvent('download');
		await fileAction(page, 'Export');
		const file = await download;
		expect(file.suggestedFilename()).toBe('example.json');
		expect(withoutProfile(readFileSync(await file.path(), 'utf8'))).toBe(fixtureText());
	}

	// undo (the banner after the import, still there: nothing changed since) restores the empty
	// state, also after a reload
	await expect(importBanner(page)).toContainText('Imported.');
	await importBanner(page).getByRole('button', { name: 'Undo import' }).click();
	await expectEmpty(page);
	await page.reload();
	await expectEmpty(page);
	const settings = await openSettings(page, 'Data');
	await expect(settings).not.toContainText('example.json');
	await closeSettings(page);
	await expect(importBanner(page)).toBeHidden();
});

test('dismissing the import banner keeps the import, and it stays gone after a reload', async ({ page }) => {
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expect(importBanner(page)).toContainText('Imported.');
	// not over a game, which fills the phone (it covered the digit pad); back on the menu again
	await openCard(page, 'Killer Sudoku');
	await continueButton(page, 'Killer Sudoku').click();
	await expect(page.getByRole('button', { name: 'Digit 9' })).toBeVisible();
	await expect(importBanner(page)).toBeHidden();
	await backToMenu(page);
	await expect(importBanner(page)).toBeVisible();
	await importBanner(page).getByRole('button', { name: 'Dismiss' }).click();
	await expect(importBanner(page)).toBeHidden();
	await expectImported(page);
	await page.reload();
	await expectImported(page);
	await expect(importBanner(page)).toBeHidden();
});

test('a move made after importing is in the export, and another device gets it from that file', async ({ page, browser }, testInfo) => {
	test.skip(testInfo.project.use.hasTouch === true, 'touch screens share the file instead (below)');
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await openCard(page, 'Killer Sudoku');
	await continueButton(page, 'Killer Sudoku').click();
	// (the fixture's game has two digits already)
	await expect(filled(page, 1, 1, 3)).toBeVisible();
	const [row, column] = await enterDigit(page, 9);
	await backToMenu(page);

	const download = page.waitForEvent('download');
	await fileAction(page, 'Export');
	const exported = testInfo.outputPath('exported.json');
	await (await download).saveAs(exported);
	expect(readFileSync(exported, 'utf8')).not.toBe(fixtureText());

	const other = await (await browser.newContext()).newPage();
	await other.goto('/');
	await importFile(other, exported);
	await expect(other.getByRole('dialog')).toContainText('Games: 2 added');
	await other.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await openCard(other, 'Killer Sudoku');
	await continueButton(other, 'Killer Sudoku').click();
	await expect(filled(other, row, column, 9)).toBeVisible();
	await expect(filled(other, 1, 2, 5)).toBeVisible();
	await other.context().close();
});

test('on touch screens, export hands the file to the share sheet', async ({ page }) => {
	await page.addInitScript(() => {
		const original = window.matchMedia.bind(window);
		window.matchMedia = (query: string) => (query === '(pointer: coarse)' ? ({ matches: true } as MediaQueryList) : original(query));
		Object.assign(navigator, {
			canShare: () => true,
			share: async ({ files }: { files: File[] }) => {
				const file = files[0]!;
				(window as unknown as { shared: unknown }).shared = { name: file.name, text: await file.text() };
			},
		});
	});
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await fileAction(page, 'Export');
	await expect(page.getByRole('status').filter({ hasText: 'Exported' })).toBeVisible();
	const shared = await page.evaluate(() => (window as unknown as { shared: { name: string; text: string } }).shared);
	expect(shared.name).toBe('example.json');
	expect(withoutProfile(shared.text)).toBe(fixtureText());
});

test('if saving fails, nothing changes and the error is shown', async ({ page }) => {
	// (the disk fills up once the first profile is made: without one nothing can be entered)
	await page.addInitScript(() => {
		const put = IDBObjectStore.prototype.put;
		IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
			if ((window as never as { diskFull?: boolean }).diskFull) throw new DOMException('The disk is full', 'QuotaExceededError');
			return put.apply(this, args);
		};
	});
	await page.goto('/');
	await waitForApp(page);
	await page.evaluate(() => ((window as never as { diskFull: boolean }).diskFull = true));
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expect(page.getByRole('alert').filter({ hasText: 'Something went wrong' })).toContainText('The disk is full');
	await expectEmpty(page);
	await expect(importBanner(page)).toBeHidden();
});

test('a broken file is refused with the reason', async ({ page }, testInfo) => {
	await page.goto('/');
	const broken = testInfo.outputPath('broken.json');
	writeFileSync(broken, fixtureText().replace('"hints": 0', '"hints": -1'));
	await importFile(page, broken);
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText("can't be imported");
	await expect(dialog).toContainText('games[1].hints');
	await dialog.getByRole('button', { name: 'OK' }).click();
	await expectEmpty(page);
});

test('another tab sees the import', async ({ page, context }) => {
	await page.goto('/');
	await waitForApp(page);
	const other = await context.newPage();
	await other.goto('/');
	await waitForApp(other);
	await expectEmpty(other);
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(other);
});

/** Writes values straight into the app's storage (IndexedDB), by key */
async function store(page: Page, values: Record<string, unknown>) {
	await page.evaluate(async (values) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('keyval-store');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const transaction = db.transaction('keyval', 'readwrite');
		for (const [key, value] of Object.entries(values)) transaction.objectStore('keyval').put(value, key);
		await new Promise((resolve) => (transaction.oncomplete = resolve));
	}, values);
}

/**
 * Stores a working copy directly, as if an earlier (or later) version of the app had saved it
 * (whole, with a stray game under its own key, which clearing must remove too)
 */
async function storeWorking(page: Page, working: string) {
	await store(page, { 'cogito-workspace-v2': { withoutGames: working, fileName: null, revision: 5 }, 'cogito-game-v2:999': '{"id": "999"}' });
}

test('deleting the only profile: asks first, deletes everything, with no undo; then the app asks for a new one', async ({ page }) => {
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(page);

	// canceled: nothing happens
	// (Keel 3141f9a: Clear data… is only offered for data that can't be read; the data is a profile,
	// "Mine" as waitForApp made it)
	const settings = await openSettings(page, 'Data');
	await expect(settings.getByRole('button', { name: 'Clear data…' })).toHaveCount(0);
	await settings.getByRole('button', { name: 'Delete…' }).click();
	const confirm = page.getByRole('dialog', { name: 'Delete “Mine”?' });
	await expect(confirm).toContainText('Deletes it on this device and on every device it syncs with.');
	await confirm.getByRole('button', { name: 'Cancel' }).click();
	await expect(confirm).toBeHidden();
	await expect(settings).toBeVisible();

	await settings.getByRole('button', { name: 'Delete…' }).click();
	await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(confirm).toBeHidden();
	await closeSettings(page);
	await expect(noProfile(page)).toBeVisible();
	// it stays deleted after a restart
	await page.reload();
	await waitForApp(page, { profile: false });
	await expect(noProfile(page)).toBeVisible();
	// a new profile starts empty
	await makeProfile(page, 'Fresh');
	await expectEmpty(page);
});

test("data from a newer version: update the app, clearing isn't offered", async ({ page }) => {
	await page.goto('/');
	await waitForApp(page, { profile: false }); // (seeds stored data: no profile made first)
	await storeWorking(page, fixtureText().replace('"version": 5', '"version": 99'));
	await page.reload();
	await expect(page.getByRole('alert')).toContainText('newer version of Cogito');
	await expect(page.getByRole('alert')).not.toContainText('clear it');
	const settings = await openSettings(page, 'Data');
	await expect(settings.getByRole('button', { name: 'Clear data…' })).toHaveCount(0);
	await expect(settings.getByRole('button', { name: 'Delete…' })).toBeDisabled();
});

test('stored data the app can no longer read (an old format) can be cleared to start over', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page, { profile: false }); // (seeds stored data: no profile made first)
	await storeWorking(page, fixtureText().replace('"version": 5', '"version": 2'));
	await page.reload();
	await expect(page.getByRole('alert')).toContainText("Your data can't be loaded");
	await expect(page.getByRole('alert')).toContainText('To start over, clear it in Settings.');

	const settings = await openSettings(page, 'Data');
	await expect(settings.getByRole('button', { name: 'Import' })).toBeDisabled();
	await settings.getByRole('button', { name: 'Clear data…' }).click();
	// (the app reloads itself after clearing data it couldn't load: wait for that page, or the checks
	// below also have to cover its loading, which took a busy iPhone run over 5 s)
	const reloaded = page.waitForEvent('load');
	await page.getByRole('dialog', { name: 'Clear data?' }).getByRole('button', { name: 'Clear data' }).click();
	await reloaded;
	// (cleared, there's no profile: the app asks for one; Keel 3141f9a)
	await expect(noProfile(page)).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);
	await makeProfile(page);
	await expectEmpty(page);
	await page.reload();
	await waitForApp(page);
	await expectEmpty(page);
	await expect(page.getByRole('alert')).toHaveCount(0);
	// and it works again
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(page);
});

/** The workspace's keys in IndexedDB (not the puzzle stock's, phone sync's or the diagnostics log's: keel/log saves 2 s after a line, so whether its key is there yet is timing), with their values */
async function stored(page: Page): Promise<Record<string, unknown>> {
	return page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve) => (indexedDB.open('keyval-store').onsuccess = (e) => resolve((e.target as IDBOpenDBRequest).result)));
		const s = db.transaction('keyval').objectStore('keyval');
		const read = <T,>(r: IDBRequest<T>) => new Promise<T>((resolve) => (r.onsuccess = () => resolve(r.result)));
		const [keys, values] = await Promise.all([read(s.getAllKeys()), read(s.getAll())]);
		return Object.fromEntries(keys.map((k, i) => [String(k), values[i] as unknown] as const).filter(([k]) => k.startsWith('cogito-') && !k.includes('stock') && !k.startsWith('cogito-sync') && k !== 'cogito-log-v1'));
	});
}

// The keys are on the users' devices: a typo in the workspace's options would read as lost data.
test('data stored under the literal keys (head, games, before import, a base) loads, and saves go back to them', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page, { profile: false }); // (seeds stored data: no profile made first)
	const text = fixtureText();
	const lines = text.split('\n').filter((l) => l.startsWith('\t\t{"id"')).map((l) => l.replace(/,$/, ''));
	const withoutGames = text.replace(/\n\t"games": \[\n[\s\S]*?\n\t\],\n/, '\n\t"games": [],\n');
	const games = Object.fromEntries(lines.map((l) => [`cogito-game-v2:${JSON.parse(l).id}`, l]));
	expect(Object.keys(games).length).toBe(2);
	await store(page, {
		'cogito-workspace-v2': { withoutGames, fileName: 'seeded.json', revision: 5 },
		...games,
		'cogito-before-import-v2': { working: serializeCogito(EMPTY_DATA), fileName: null },
		'cogito-base-v1:peer-1': { text, hash: hashText(text), previous: null },
	});
	await page.reload();
	await expectImported(page);
	await expect(importBanner(page)).toBeVisible();
	// the stored file name is the one suggested for the next export
	if (!test.info().project.use.hasTouch) {
		const download = page.waitForEvent('download');
		await fileAction(page, 'Export');
		expect((await download).suggestedFilename()).toBe('seeded.json');
	}
	// the base is read (it's found, parses and its hash matches)
	const baseHash = await page.evaluate(() =>
		(window as never as { __cogitoTest: { workspace: { transact(peer: string, change: (w: unknown, b: { hash: string } | null) => unknown): Promise<string | null> } } }).__cogitoTest.workspace.transact('peer-1', (working, base) => ({ working, base, value: base?.hash ?? null })),
	);
	expect(baseHash).toBe(hashText(text));

	// undoing the import brings back the snapshot before it: everything goes, under the same keys
	await importBanner(page).getByRole('button', { name: 'Undo import' }).click();
	await expectEmpty(page);
	const after = await stored(page);
	expect(Object.keys(after).sort()).toEqual(['cogito-base-v1:peer-1', 'cogito-workspace-v2']);
	expect(after['cogito-workspace-v2']).toEqual({ withoutGames: serializeWithoutGames(EMPTY_DATA), fileName: null, revision: 6 });
	await page.reload();
	await expectEmpty(page);
});

test('data stored by the app before games had their own keys is taken over, and stored the new way', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page, { profile: false }); // (seeds stored data: no profile made first)
	await store(page, { 'cogito-workspace-v1': { current: { working: fixtureText(), fileName: 'old.json' }, beforeImport: null, revision: 7 } });
	await page.reload();
	await expectImported(page);
	// the first change stores everything the new way (and drops the old value)
	await startGame(page, 'Sudoku');
	await backToMenu(page);
	await page.reload();
	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toBeVisible();
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toBeVisible();
	const keys = await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve) => (indexedDB.open('keyval-store').onsuccess = (e) => resolve((e.target as IDBOpenDBRequest).result)));
		const request = db.transaction('keyval').objectStore('keyval').getAllKeys();
		return new Promise<string[]>((resolve) => (request.onsuccess = () => resolve((request.result as string[]).filter((k) => k.startsWith('cogito-') && !k.includes('stock')))));
	});
	expect(keys.filter((k) => k.startsWith('cogito-game-v2:')).length).toBe(3);
	expect(keys).toContain('cogito-workspace-v2');
	expect(keys).not.toContain('cogito-workspace-v1');
});

/** The fixture as an older format stored it: the games under their own keys */
async function storeOld(page: Page, text: string) {
	const lines = text.split('\n').filter((l) => l.startsWith('\t\t{"id"'));
	const withoutGames = text.replace(/\n\t"games": \[\n[\s\S]*?\n\t\],\n/, '\n\t"games": [],\n');
	const games = Object.fromEntries(lines.map((l) => [`cogito-game-v2:${JSON.parse(l.replace(/,$/, '')).id}`, l.replace(/,$/, '')]));
	await store(page, { 'cogito-workspace-v2': { withoutGames, fileName: null, revision: 5 }, ...games });
}

/** The fixture in format 4: games without seconds */
const fixtureV4 = () => fixtureText().replace('"version": 5', '"version": 4').replace(/"seconds": \d+, /g, '');

test('stored data of format 4 (no times) loads with its games not measured, and is stored anew in full', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page, { profile: false }); // (seeds stored data: no profile made first)
	await storeOld(page, fixtureV4());
	await page.reload();
	await waitForApp(page);
	await openCard(page, 'Killer Sudoku');
	await continueButton(page, 'Killer Sudoku').click();
	await enterDigit(page);
	await backToMenu(page);
	const games = Object.entries(await stored(page)).filter(([k]) => k.startsWith('cogito-game-v2:'));
	expect(games).toHaveLength(2);
	// (a game started before times were kept stays without one: its time would be too short)
	for (const [, line] of games) expect(JSON.parse(line as string).seconds).toBe(null);
	expect(((await stored(page))['cogito-workspace-v2'] as { withoutGames: string }).withoutGames).toContain('"version": 5');
});

test('stored data of format 3 (levels as ranks) loads with the points they give now, and is stored anew in full', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	// the fixture as format 3 stored it: the games under their own keys, levels as ranks (Sudoku 1, Killer 2)
	const v3 = fixtureV4().replace('"version": 4', '"version": 3').replace('"kind": "sudoku", "level": 4', '"kind": "sudoku", "level": 1').replace('"kind": "killer", "level": 8', '"kind": "killer", "level": 2');
	await storeOld(page, v3);
	await page.reload();
	await waitForApp(page);
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toHaveText('Continue · 8 points');
	// a change saves everything in the current format: after a reload, still 8 points (not rank 8 read as points)
	await continueButton(page, 'Killer Sudoku').click();
	await enterDigit(page);
	await backToMenu(page);
	await page.reload();
	await waitForApp(page);
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toHaveText('Continue · 8 points');
	await openCard(page, 'Sudoku');
	await expect(card(page, 'Sudoku')).toContainText('1 solved');
});

// The same for sync (keel/sync, with Cogito's names): the phone's id and pairings, and when each
// device last synced; a typo in the names would lose the pairings
test('the phone’s pairings and last syncs load from their literal keys', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	const pcId = '00000000000000aa';
	const pairing = { pcId, name: 'Seeded PC', token: 'b'.repeat(64), pairedAt: Date.now() - 86_400_000, ip: '192.168.1.20', port: 47720, ufrag: 'ufrag', pass: 'pass', fingerprint: 'c'.repeat(64) };
	await store(page, { 'cogito-sync-v1': { device: { id: '0123456789abcdef', name: 'Seeded phone' }, pairings: [pairing] } });
	await page.evaluate((pcId) => localStorage.setItem('cogito-last-synced-v1', JSON.stringify({ [pcId]: Date.now() - 3 * 3_600_000 })), pcId);
	await page.reload();
	await waitForApp(page);
	const settings = await openSettings(page, 'Sync');
	await expect(settings.getByText('Seeded PC')).toBeVisible();
	await expect(settings).toContainText('synced 3 h ago');
	await expect(settings.getByLabel('Name', { exact: true })).toHaveValue('Seeded phone');
	// Stored before Keel e1e70b7 with only ip and port: that's its one known address
	await settings.getByRole('button', { name: 'Details' }).click();
	await expect(settings.getByRole('group', { name: 'Details of Seeded PC' }).getByLabel('Address 1')).toHaveValue('192.168.1.20');
});

// Keel 5f3215f: exports and backups carry their profile (a block Keel adds and takes off again)

/** Imports through the "import a backup" link of the prompt shown while there's no profile */
async function importWithoutProfile(page: Page, path: string) {
	const chooser = page.waitForEvent('filechooser');
	await noProfile(page).getByRole('button', { name: 'import a backup' }).click();
	await (await chooser).setFiles(path);
}

const shownProfile = async (page: Page) => {
	const settings = await openSettings(page, 'Data');
	const name = await settings.getByLabel('Profile', { exact: true }).inputValue();
	await closeSettings(page);
	return name;
};

test('a file without a profile block (the old form) on a fresh install makes a new profile “Imported”', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page, { profile: false });
	await expect(noProfile(page)).toBeVisible();
	await importWithoutProfile(page, FIXTURE);
	const dialog = page.getByRole('dialog', { name: 'Import “example.json”' });
	await expect(dialog).toContainText('Into a new profile “Imported”');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	await expectImported(page);
	expect(await shownProfile(page)).toBe('Imported');
});

test('an export renamed since asks which name to keep; deleted, it brings its profile back', async ({ page }) => {
	// (the export is downloaded: touch screens share it instead)
	test.skip(!!test.info().project.use.hasTouch, 'downloads only without touch');
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(page);
	const download = page.waitForEvent('download');
	await fileAction(page, 'Export');
	const exported = test.info().outputPath('mine.json');
	await (await download).saveAs(exported);

	// renamed: merged into it, and the file's name can be taken back
	let settings = await openSettings(page, 'Data');
	await settings.getByLabel('Profile', { exact: true }).fill('Renamed');
	await settings.getByRole('button', { name: 'Rename' }).click();
	await expect(settings.getByRole('button', { name: 'Rename' })).toBeDisabled();
	await closeSettings(page);
	await importFile(page, exported);
	let dialog = page.getByRole('dialog', { name: 'Import “mine.json”' });
	await expect(dialog).toContainText('Merge into “Renamed”');
	await expect(dialog).toContainText('Nothing new');
	const name = dialog.getByRole('radiogroup', { name: 'Name' });
	await expect(name.getByLabel('Renamed', { exact: true })).toBeChecked();
	await name.getByText('Mine', { exact: true }).click();
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	await expect.poll(() => shownProfile(page)).toBe('Mine');

	// deleted, then imported on the prompt: it comes back under its name
	settings = await openSettings(page, 'Data');
	await settings.getByRole('button', { name: 'Delete…' }).click();
	await page.getByRole('dialog', { name: 'Delete “Mine”?' }).getByRole('button', { name: 'Delete', exact: true }).click();
	await closeSettings(page);
	await expect(noProfile(page)).toBeVisible();
	await importWithoutProfile(page, exported);
	dialog = page.getByRole('dialog', { name: 'Import “mine.json”' });
	await expect(dialog).toContainText('Into a new profile “Mine”');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	await expectImported(page);
	expect(await shownProfile(page)).toBe('Mine');
});
