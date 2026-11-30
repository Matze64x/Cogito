/** The build exactly as published on GitHub Pages (below /Cogito/), see playwright.config.ts. */
import { expect, test } from '@playwright/test';
import { e2eUrls } from 'keel/test/playwright';
import { backToMenu, continueButton, enterDigit, fileAction, filled, openCard, startGame, waitForApp } from './app';
import { fileURLToPath } from 'node:url';

let PUBLISHED = '';
test.beforeEach(({}, testInfo) => {
	PUBLISHED = e2eUrls(testInfo).published;
});
const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));

test('the installed app works offline, with its data', async ({ page, context }) => {
	await page.goto(PUBLISHED);
	// the service worker takes over once it has cached the app
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));

	await waitForApp(page);
	const chooser = page.waitForEvent('filechooser');
	await fileAction(page, 'Import');
	await (await chooser).setFiles(FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toHaveText('Continue · 8 points');

	await context.setOffline(true);
	// served by the service worker (Firefox's offline mode would also serve the HTTP cache)
	const response = await page.reload();
	expect(response?.fromServiceWorker()).toBe(true);
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toHaveText('Continue · 8 points');

	// playing offline: a move is kept
	await openCard(page, 'Killer Sudoku');
	await continueButton(page, 'Killer Sudoku').click();
	const [row, column] = await enterDigit(page, 8);
	await page.reload();
	await expect(filled(page, row, column, 8)).toBeVisible();
	// and a new game can be started (its puzzle made by the worker, or taken from stock)
	await backToMenu(page);
	await startGame(page, 'Sudoku');
	await backToMenu(page);
	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toBeVisible();
});

test('everything is served below the base path and the app can be installed', async ({ page, request }) => {
	await page.goto(PUBLISHED);
	const touchIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
	expect(touchIcon).toBe('/Cogito/apple-touch-icon.png');
	expect((await request.get(new URL(touchIcon!, PUBLISHED).href)).ok()).toBe(true);

	const manifestUrl = new URL((await page.locator('link[rel="manifest"]').getAttribute('href'))!, PUBLISHED).href;
	const manifest = await (await request.get(manifestUrl)).json();
	expect(manifest).toMatchObject({ name: 'Cogito', display: 'standalone' });
	// start_url and scope resolve to the app's folder on Pages
	expect(new URL(manifest.start_url, manifestUrl).href).toBe(PUBLISHED);
	expect(new URL(manifest.scope, manifestUrl).href).toBe(PUBLISHED);
	for (const icon of manifest.icons) expect((await request.get(new URL(icon.src, manifestUrl).href)).ok()).toBe(true);

	const registration = await page.evaluate(() => navigator.serviceWorker.ready.then((r) => r.scope));
	expect(registration).toBe(PUBLISHED);
});
