import { expect, test, type Page } from '@playwright/test';
import { backToMenu, card, continueButton, done, enterDigit, fileAction, filled, openGameSettings, openSettings, waitForApp, type GameName } from './app';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));
const FIXTURE_V1 = fileURLToPath(new URL('../fixtures/example-v1.json', import.meta.url));
const fixtureText = () => readFileSync(FIXTURE, 'utf8');

/** The menu as after importing the fixture: the Killer Sudoku to continue, a solved Sudoku (with a hint) */
async function expectImported(page: Page, lessons = 1) {
	await expect(continueButton(page, 'Killer Sudoku')).toHaveText('Continue · Medium');
	await expect(card(page, 'Sudoku')).toContainText('1 solved');
	await expect(card(page, 'Sudoku')).not.toContainText('without hints');
	await expect(card(page, 'Sudoku').getByRole('button', { name: new RegExp(`^Learn · ${lessons} / \\d+ lessons$`) })).toBeVisible();
}

/** Expects a game's "Show mistakes" setting */
async function expectMistakes(page: Page, game: GameName, label: 'Off' | 'Conflicts' | 'All') {
	const dialog = await openGameSettings(page, game);
	await expect(dialog.getByRole('radiogroup', { name: 'Show mistakes' }).getByLabel(label, { exact: true })).toBeChecked();
	await done(dialog);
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
	await expectEmpty(page);

	await importFile(page, FIXTURE);
	const dialog = page.getByRole('dialog', { name: 'Import “example.json”' });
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
	const global = await openSettings(page);
	await expect(global).toContainText('Last file: example.json');
	await done(global);

	// importing the same file again changes nothing
	await importFile(page, FIXTURE);
	await expect(dialog).toContainText('Nothing new');
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toBeHidden();

	// export gives back exactly the imported file
	if (!test.info().project.use.hasTouch) {
		const download = page.waitForEvent('download');
		await fileAction(page, 'Export');
		const file = await download;
		expect(file.suggestedFilename()).toBe('example.json');
		expect(readFileSync(await file.path(), 'utf8')).toBe(fixtureText());
	}

	// undo restores the empty state, also after a reload
	await fileAction(page, 'Undo import');
	await expectEmpty(page);
	await page.reload();
	await expectEmpty(page);
	const settings = await openSettings(page);
	await expect(settings).not.toContainText('example.json');
	await expect(settings.getByRole('button', { name: 'Undo import' })).toBeHidden();
});

test('a version 1 file still imports: its preferences become every game’s settings', async ({ page }) => {
	await page.goto('/');
	await importFile(page, FIXTURE_V1);
	const dialog = page.getByRole('dialog', { name: 'Import “example-v1.json”' });
	await expect(dialog).toContainText('Games: 2 added');
	await expect(dialog).toContainText('Settings: 2 games changed');
	await expect(dialog).not.toContainText('Lessons');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expectImported(page, 0);
	await expectMistakes(page, 'Sudoku', 'All');
	await expectMistakes(page, 'Killer Sudoku', 'All');
	// the game plays as it was left
	await continueButton(page, 'Killer Sudoku').click();
	await expect(filled(page, 1, 1, 3)).toBeVisible();
	await expect(filled(page, 1, 2, 5)).toBeVisible();
	// exports are written in the current version
	if (!test.info().project.use.hasTouch) {
		await backToMenu(page);
		const download = page.waitForEvent('download');
		await fileAction(page, 'Export');
		const text = readFileSync(await (await download).path(), 'utf8');
		expect(text).toContain('"version": 3');
		expect(text).not.toContain('elapsed');
		expect(text).toContain('{"kind": "killer", "values": {"mistakes": "solution", "notes": "assisted"}, "edited": "2026-11-19T12:00:00Z"}');
	}
});

test('a move made after importing is in the export, and another device gets it from that file', async ({ page, browser }, testInfo) => {
	test.skip(testInfo.project.use.hasTouch === true, 'touch screens share the file instead (below)');
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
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
	await expect(page.getByRole('status')).toContainText('Exported');
	const shared = await page.evaluate(() => (window as unknown as { shared: { name: string; text: string } }).shared);
	expect(shared).toEqual({ name: 'example.json', text: fixtureText() });
});

test('if saving fails, nothing changes and the error is shown', async ({ page }) => {
	await page.addInitScript(() => {
		IDBObjectStore.prototype.put = () => {
			throw new DOMException('The disk is full', 'QuotaExceededError');
		};
	});
	await page.goto('/');
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expect(page.getByRole('alert').filter({ hasText: 'Something went wrong' })).toContainText('The disk is full');
	await expectEmpty(page);
	await expect((await openSettings(page)).getByRole('button', { name: 'Undo import' })).toBeHidden();
});

test('a broken file is refused with the reason', async ({ page }, testInfo) => {
	await page.goto('/');
	const broken = testInfo.outputPath('broken.json');
	writeFileSync(broken, fixtureText().replace('"hints": 0', '"hints": -1'));
	await importFile(page, broken);
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText("can't be imported");
	await expect(dialog).toContainText('games[1].hints');
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expectEmpty(page);
});

test('another tab sees the import', async ({ page, context }) => {
	await page.goto('/');
	const other = await context.newPage();
	await other.goto('/');
	await expectEmpty(other);
	await importFile(page, FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await expectImported(other);
});
