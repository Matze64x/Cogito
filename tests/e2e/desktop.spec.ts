/**
 * The desktop app's files (import, export, the backup file), run in a normal browser against a
 * fake Tauri backend: an in-memory "disk" (kept in sessionStorage, so it survives reloads like a
 * real disk), file dialogs that return a configured path, and a window whose closing the test
 * requests like the user would. Matches @tauri-apps/api 2.x's IPC (invoke, transformCallback,
 * plugin:event|listen, plugin:dialog|open/save/message, plugin:window|destroy).
 */
import { expect, test, type Page } from '@playwright/test';
import { makeProfile } from 'keel/test/playwright';
import { board, closeSettings, continueButton, emptyCells, enterDigit, fileAction, filled, importBanner, noProfile, openCard, openSettings, selectCell, startGame, waitForApp } from './app';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FIXTURE = readFileSync(fileURLToPath(new URL('../fixtures/example.json', import.meta.url)), 'utf8');
const FILE = '/home/user/Sync/cogito.json';
/** The backup setting; a profile with a data set writes "<it> (<first 12 hex of the id>).json" (Keel 51ff5f3) */
const BACKUP = '/home/user/Backups/cogito-backup.json';
const BACKUP_FILE = /^\/home\/user\/Backups\/cogito-backup \([0-9a-f]{12}\)\.json$/;
const SHOWN_BACKUP = /\/home\/user\/Backups\/cogito-backup \([0-9a-f]{12}\)\.json/;

interface Fake {
	disk: Record<string, string>;
	writes: string[];
	dialogPath: string | null;
	/** How many file dialogs were shown */
	dialogs: number;
	failWrites: boolean;
	destroyed: boolean;
	/** The answer to the next "replace?" question */
	replace: boolean;
	asked: string[];
	/** `keel-settings.json` (null: no such file; undefined: a crate without the command, so it's refused) */
	keelSettings?: string | null;
	/** What was written to it */
	keelWrites: string[];
	fire(event: string): void;
	save(): void;
}

async function installFakeTauri(page: Page) {
	await page.addInitScript(
		({ file, content }) => {
			const stored = sessionStorage.getItem('fake');
			const callbacks: Record<number, (payload: unknown) => void> = {};
			const listeners = new Map<number, string>();
			let nextId = 1;
			const fake = {
				disk: { [file]: content } as Record<string, string>,
				writes: [] as string[],
				dialogPath: file as string | null,
				dialogs: 0,
				failWrites: false,
				destroyed: false,
				replace: true,
				asked: [] as string[],
				keelSettings: undefined as string | null | undefined,
				keelWrites: [] as string[],
				...(stored ? JSON.parse(stored) : {}),
				fire: (event: string) => listeners.forEach((name, id) => name === event && callbacks[id]?.({ event, id, payload: null })),
				save: () => sessionStorage.setItem('fake', JSON.stringify(fake)),
			};
			const commands: Record<string, (args: Record<string, unknown>) => unknown> = {
				'plugin:dialog|open': () => (fake.dialogs++, fake.save(), fake.dialogPath),
				'plugin:dialog|save': () => (fake.dialogs++, fake.save(), fake.dialogPath),
				// `ask` (Yes/No buttons)
				'plugin:dialog|message': ({ message }) => {
					fake.asked.push(message as string);
					fake.save();
					return fake.replace ? 'Yes' : 'No';
				},
				file_exists: ({ path }) => fake.disk[path as string] !== undefined,
				read_file: ({ path }) => {
					const text = fake.disk[path as string];
					if (text === undefined) throw `Can't read ${path}: No such file or directory`;
					return text;
				},
				write_file: ({ path, contents }) => {
					if (fake.failWrites) throw `Can't write ${path}: No space left on device`;
					fake.disk[path as string] = contents as string;
					fake.writes.push(path as string);
					fake.save();
				},
				data_location: () => ['/home/me/Cogito-data', true],
				keel_settings_read: () => {
					if (fake.keelSettings === undefined) throw 'unknown command keel_settings_read';
					return fake.keelSettings;
				},
				keel_settings_write: ({ text }) => {
					if (fake.keelSettings === undefined) throw 'unknown command keel_settings_write';
					fake.keelSettings = text as string;
					fake.keelWrites.push(text as string);
					fake.save();
				},
				'plugin:event|listen': ({ event, handler }) => (listeners.set(handler as number, event as string), handler),
				'plugin:event|unlisten': ({ eventId }) => void listeners.delete(eventId as number),
				'plugin:window|destroy': () => {
					fake.destroyed = true;
					fake.save();
				},
			};
			Object.assign(window, {
				fake,
				__TAURI_INTERNALS__: {
					metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
					invoke: async (cmd: string, args: Record<string, unknown>) => {
						const command = commands[cmd];
						if (!command) throw `unknown command ${cmd}`;
						return command(args);
					},
					transformCallback: (callback: (payload: unknown) => void) => {
						const id = nextId++;
						callbacks[id] = callback;
						return id;
					},
				},
				__TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => undefined },
			});
		},
		{ file: FILE, content: FIXTURE },
	);
}

/** Runs `change` on the fake (in the page) and saves it */
async function onFake(page: Page, change: string, arg: unknown = null) {
	await page.evaluate(
		({ change, arg }) => {
			const fake = (window as unknown as { fake: Fake }).fake;
			new Function('fake', 'arg', change)(fake, arg);
			fake.save();
		},
		{ change, arg },
	);
}
const fakeState = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as unknown as { fake: Fake }).fake)) as Fake);
/**
 * How many digits the fixture's unfinished Killer Sudoku has in a file on the fake disk (null: no
 * such file). The fixture's has 2; every move here adds one.
 */
const digitsIn = async (page: Page, path: string) => {
	const text = (await fakeState(page)).disk[path];
	if (text === undefined) return null;
	const game = (JSON.parse(text) as { games: { id: string; progress: string }[] }).games.find((g) => g.id === '1002')!;
	return game.progress.split('/')[0]!.replace(/\./g, '').length;
};

async function importFile(page: Page) {
	await fileAction(page, 'Import');
	const dialog = page.getByRole('dialog', { name: 'Import “cogito.json”' });
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toBeVisible();
}

async function chooseBackup(page: Page) {
	await onFake(page, 'fake.dialogPath = arg', BACKUP);
	await openSettings(page, 'Data');
	await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Choose…' }).click();
	await expect(page.getByRole('dialog', { name: 'Settings' })).toContainText(SHOWN_BACKUP);
	await closeSettings(page);
}

/** The shown profile's backup file */
async function backupFile(page: Page): Promise<string> {
	const path = await page.evaluate(() => (window as never as { __cogitoTest: { workspace: { backupPath: string | null } } }).__cogitoTest.workspace.backupPath);
	expect(path).toMatch(BACKUP_FILE);
	return path!;
}

/** A change: a move in the fixture's Killer Sudoku (opened from the menu if need be) */
async function move(page: Page) {
	if (!(await board(page).isVisible())) {
		await openCard(page, 'Killer Sudoku');
		await continueButton(page, 'Killer Sudoku').click();
	}
	await enterDigit(page);
}

test.skip(({ hasTouch }) => hasTouch === true, 'the desktop app');

test.beforeEach(async ({ page }) => {
	await installFakeTauri(page);
	await page.goto('/');
	await waitForApp(page);
});

test('import with a preview, and export where the user chooses', async ({ page }) => {
	await importFile(page);
	await expect(importBanner(page)).toBeVisible();

	await move(page);
	await onFake(page, 'fake.dialogPath = arg', '/home/user/export');
	await fileAction(page, 'Export');
	await expect(page.getByRole('status')).toContainText('Exported.');
	// the extension is added
	expect(await digitsIn(page, '/home/user/export.json')).toBe(3);
});

test('a canceled dialog changes nothing', async ({ page }) => {
	await onFake(page, 'fake.dialogPath = null');
	await fileAction(page, 'Import');
	await fileAction(page, 'Export');
	// (both dialogs were shown and answered, and nothing followed)
	await expect.poll(async () => (await fakeState(page)).dialogs).toBe(2);
	await expect(page.getByRole('dialog')).toBeHidden();
	expect((await fakeState(page)).writes).toEqual([]);
});

test('the backup file: written when chosen, after changes, and when the window closes', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	// written right away
	expect(await digitsIn(page, await backupFile(page))).toBe(2);

	// a few seconds after a change
	await move(page);
	expect(await digitsIn(page, await backupFile(page))).toBe(2);
	await expect.poll(async () => digitsIn(page, await backupFile(page)), { timeout: 8000 }).toBe(3);

	// closing writes a pending backup at once, then closes the window
	await move(page);
	await page.evaluate(() => (window as unknown as { fake: Fake }).fake.fire('tauri://close-requested'));
	await expect.poll(async () => (await fakeState(page)).destroyed).toBe(true);
	expect(await digitsIn(page, await backupFile(page))).toBe(4);
	// the original file was only read
	expect((await fakeState(page)).writes.filter((p) => p === FILE)).toEqual([]);
});

test('a failing backup shows, and the next change tries again', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	await onFake(page, 'fake.failWrites = true');
	await move(page);
	await expect(page.getByRole('alert')).toContainText("The backup file couldn't be written: Can't write", { timeout: 8000 });

	// it stays until dismissed or fixed
	await page.waitForTimeout(6500);
	await expect(page.getByRole('alert')).toBeVisible();
	await page.getByRole('alert').getByRole('button', { name: 'Dismiss' }).click();
	await expect(page.getByRole('alert')).toBeHidden();
	await move(page);
	await expect(page.getByRole('alert')).toBeVisible({ timeout: 8000 });

	await onFake(page, 'fake.failWrites = false');
	await move(page);
	await expect(page.getByRole('alert')).toBeHidden({ timeout: 8000 });
	expect(await digitsIn(page, await backupFile(page))).toBe(5);
});

test('changes made before restarting are backed up after the restart', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	await onFake(page, 'fake.failWrites = true');
	await move(page);
	await onFake(page, 'fake.failWrites = false');
	await page.reload();
	await expect.poll(async () => digitsIn(page, await backupFile(page)), { timeout: 8000 }).toBe(3);
});

test('the backup can be turned off', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	await openSettings(page, 'Data');
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings.getByRole('button', { name: 'Turn off' }).click();
	await expect(settings.getByRole('button', { name: 'Choose…' })).toBeVisible();
	await closeSettings(page);
	const writes = (await fakeState(page)).writes.length;
	await move(page);
	// (the backup would be written 3 s after the change)
	await page.waitForTimeout(4500);
	expect((await fakeState(page)).writes.length).toBe(writes);
});

test('the settings say where the app keeps its data', async ({ page }) => {
	await openSettings(page, 'Data');
	await expect(page.getByRole('dialog')).toContainText('Data folder (portable)');
	await expect(page.getByRole('dialog')).toContainText('/home/me/Cogito-data');
});

test('a backup is no export: importing the exported file later keeps the changes made since', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	await move(page);
	await onFake(page, 'fake.dialogPath = arg', '/home/user/Sync/phone.json');
	await fileAction(page, 'Export');
	await expect(page.getByRole('status')).toContainText('Exported.');

	await enterDigit(page, 2);
	const [row, column] = await enterDigit(page, 2);
	await expect.poll(async () => digitsIn(page, await backupFile(page)), { timeout: 8000 }).toBe(5);
	// the phone's file comes back unchanged: the moves made since stay
	await fileAction(page, 'Import');
	const dialog = page.getByRole('dialog', { name: 'Import “phone.json”' });
	await expect(dialog).toContainText('Nothing new');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	await expect(filled(page, row, column, 2)).toBeVisible();
	await page.reload();
	await expect(filled(page, row, column, 2)).toBeVisible();
});

test('closing while a change is still being saved backs it up', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	await openCard(page, 'Killer Sudoku');
	await continueButton(page, 'Killer Sudoku').click();
	const [row, column] = (await emptyCells(page))[0]!;
	await selectCell(page, row, column);
	await page.evaluate(() => {
		(document.querySelector('button[aria-label="Digit 1"]') as HTMLButtonElement).click();
		(window as unknown as { fake: Fake }).fake.fire('tauri://close-requested');
	});
	await expect.poll(async () => (await fakeState(page)).destroyed).toBe(true);
	expect(await digitsIn(page, await backupFile(page))).toBe(3);
});

test('a name typed without .json still asks before replacing that file', async ({ page }) => {
	await importFile(page);
	await onFake(page, 'fake.disk["/home/user/Sync/phone.json"] = "keep me"; fake.dialogPath = "/home/user/Sync/phone"; fake.replace = false');
	await fileAction(page, 'Export');
	await expect.poll(async () => (await fakeState(page)).asked).toEqual(['phone.json already exists. Replace it?']);
	expect((await fakeState(page)).disk['/home/user/Sync/phone.json']).toBe('keep me');

	await onFake(page, 'fake.replace = true');
	await fileAction(page, 'Export');
	await expect.poll(() => digitsIn(page, '/home/user/Sync/phone.json')).toBe(2);
});

/** Restarts the app with these settings stored by it (localStorage) and this `keel-settings.json` */
async function restartWith(page: Page, stored: { updates: 'auto' | 'ask'; backupPath: string | null }, file: string | null) {
	await page.evaluate((stored) => localStorage.setItem('cogito-settings-v1', JSON.stringify({ theme: 'auto', ...stored })), stored);
	await onFake(page, 'fake.keelSettings = arg', file);
	await page.reload();
	await waitForApp(page);
}
const storedSettings = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cogito-settings-v1')!) as { updates: string; backupPath: string | null });
const keelSettings = (page: Page) =>
	page.evaluate(() => {
		const k = (window as never as { __cogitoTest: { keelSettings: { updates: string; backupPath: string | null } } }).__cogitoTest.keelSettings;
		return { updates: k.updates, backupPath: k.backupPath };
	});

// Upgrade path (Keel 94ed49f): the Updates choice and the backup file moved to keel-settings.json,
// which Keel's desktop app changes while this app is closed.
test('the first start with Keel’s settings file writes it from the app’s stored settings', async ({ page }) => {
	await restartWith(page, { updates: 'ask', backupPath: BACKUP }, null);
	await expect.poll(async () => (await fakeState(page)).keelWrites).toEqual([JSON.stringify({ updates: 'ask', backupPath: BACKUP })]);
	expect(await keelSettings(page)).toEqual({ updates: 'ask', backupPath: BACKUP });
	// the backup goes on to the same file
	await openSettings(page, 'Data');
	await expect(page.getByRole('dialog', { name: 'Settings' })).toContainText(SHOWN_BACKUP);
	await closeSettings(page);
	await importFile(page);
	await expect.poll(async () => digitsIn(page, await backupFile(page)), { timeout: 8000 }).toBe(2);
	// a restart reads the file and writes nothing
	await page.reload();
	await waitForApp(page);
	expect(await keelSettings(page)).toEqual({ updates: 'ask', backupPath: BACKUP });
	expect((await fakeState(page)).keelWrites).toHaveLength(1);
});

test('settings Keel changed while the app was closed win over its own', async ({ page }) => {
	await restartWith(page, { updates: 'auto', backupPath: BACKUP }, JSON.stringify({ updates: 'ask', backupPath: null }));
	await expect.poll(() => keelSettings(page)).toEqual({ updates: 'ask', backupPath: null });
	// (and the app's own settings follow: they're what the next start reads first)
	expect(await storedSettings(page)).toMatchObject({ updates: 'ask', backupPath: null });
	await openSettings(page, 'Data');
	await expect(page.getByRole('dialog', { name: 'Settings' })).not.toContainText(SHOWN_BACKUP);
	await closeSettings(page);
	await importFile(page);
	await page.waitForTimeout(4000);
	expect((await fakeState(page)).writes.filter((p) => p.startsWith('/home/user/Backups/'))).toEqual([]);
});

test('a crate without Keel’s settings commands: the app keeps its own settings', async ({ page }) => {
	await page.evaluate((path) => localStorage.setItem('cogito-settings-v1', JSON.stringify({ theme: 'auto', updates: 'ask', backupPath: path })), BACKUP);
	await page.reload();
	await waitForApp(page);
	expect(await keelSettings(page)).toEqual({ updates: 'ask', backupPath: BACKUP });
	await importFile(page);
	await expect.poll(async () => digitsIn(page, await backupFile(page)), { timeout: 8000 }).toBe(2);
});

test('deleting the data leaves the backup file as it was', async ({ page }) => {
	// (waits on purpose: the backup is written seconds after a change)
	test.slow();
	await importFile(page);
	await chooseBackup(page);
	const deleted = await backupFile(page);
	expect(await digitsIn(page, deleted)).toBe(2);
	await openSettings(page, 'Data');
	await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Delete…' }).click();
	const confirm = page.getByRole('dialog', { name: 'Delete “Mine”?' });
	await expect(confirm).toContainText('Its backup file stays');
	await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(confirm).toBeHidden();
	await closeSettings(page);
	await expect(noProfile(page)).toBeVisible();
	// not even after a while, or after a restart
	await page.waitForTimeout(3500);
	await page.reload();
	await waitForApp(page, { profile: false });
	await expect(noProfile(page)).toBeVisible();
	await page.waitForTimeout(3500);
	expect(await digitsIn(page, deleted)).toBe(2);
	// the next change (in a new profile, with a file of its own) is backed up as usual: a new game, the only one there
	await makeProfile(page);
	await startGame(page, 'Sudoku');
	expect(await backupFile(page)).not.toBe(deleted);
	const games = async () => (JSON.parse((await fakeState(page)).disk[await backupFile(page)] ?? '{"games":[]}') as { games: unknown[] }).games.length;
	await expect.poll(games, { timeout: 8000 }).toBe(1);
});

/** Makes another profile through Settings → Data (it's shown then) */
async function newProfile(page: Page, name: string) {
	await openSettings(page, 'Data');
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await settings.getByRole('button', { name: 'New profile…' }).click();
	await settings.getByRole('textbox', { name: 'New profile' }).fill(name);
	await settings.getByRole('button', { name: 'Make' }).click();
	await expect(settings.getByLabel('Profile', { exact: true })).toHaveValue(name);
	await closeSettings(page);
}

const shownProfile = async (page: Page) => {
	await openSettings(page, 'Data');
	const name = await page.getByRole('dialog', { name: 'Settings' }).getByLabel('Profile', { exact: true }).inputValue();
	await closeSettings(page);
	return name;
};

// Keel 51ff5f3: a profile's backup file carries its data set id, and importing it goes into that profile
test('importing a profile’s backup file goes into that profile; one whose profile is gone, into a new one', async ({ page }) => {
	await importFile(page);
	await chooseBackup(page);
	const mine = await backupFile(page);
	expect(await digitsIn(page, mine)).toBe(2);
	await newProfile(page, 'Other');
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toBeHidden();

	await onFake(page, 'fake.dialogPath = arg', mine);
	await fileAction(page, 'Import');
	let dialog = page.getByRole('dialog', { name: `Import “${mine.split('/').pop()}”` });
	await expect(dialog).toContainText('Merge into “Mine”');
	await expect(dialog).toContainText('Nothing new');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	expect(await shownProfile(page)).toBe('Mine');
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toBeVisible();

	// (an id no profile here has, deleted, say, in an older backup's name: one without the profile
	// block Keel 5f3215f puts first, which would win over the name)
	const gone = '/home/user/Backups/cogito-backup (0123456789ab).json';
	await onFake(page, 'fake.disk[arg] = fake.disk[fake.dialogPath].replace(/^\\t"profile": .*\\n/m, ""); fake.dialogPath = arg', gone);
	expect((await fakeState(page)).disk[gone]).not.toContain('"profile"');
	await fileAction(page, 'Import');
	dialog = page.getByRole('dialog', { name: 'Import “cogito-backup (0123456789ab).json”' });
	await expect(dialog).toContainText('Into a new profile “Imported”');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	expect(await shownProfile(page)).toBe('Imported');
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toBeVisible();
	// (and Undo import works there)
	await importBanner(page).getByRole('button', { name: 'Undo import' }).click();
	await expect(continueButton(page, 'Killer Sudoku')).toBeHidden();
});
