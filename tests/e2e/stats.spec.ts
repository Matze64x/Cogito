/** Statistics: points from solved puzzles on the menu and the statistics page; the day settings. */
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { backToMenu, enterDigit, fileAction, openSettings, startGame, waitForApp } from './app';

const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));

async function importFixture(page: Page) {
	await waitForApp(page);
	const chooser = page.waitForEvent('filechooser');
	await fileAction(page, 'Import');
	await (await chooser).setFiles(FIXTURE);
	await page.getByRole('dialog', { name: /^Import/ }).getByRole('button', { name: 'Import' }).click();
}

test('points from solved puzzles show on the menu and in the statistics', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	const summary = page.getByRole('button', { name: /Statistics/ });
	await expect(summary).toContainText('0 points today');
	await importFixture(page);
	// the fixture's solved 4-point Sudoku is from an earlier day: 4 points in total, none today
	await summary.click();
	await expect(page).toHaveURL(/#\/stats$/);
	const tiles = page.getByRole('region', { name: 'Points', exact: true });
	await expect(tiles).toContainText('0 today');
	await expect(tiles).toContainText('4 in total');
	const table = page.getByRole('region', { name: 'Per game' });
	// its time (5:12) and minutes per point (5.2 / 4)
	await expect(table.getByRole('row', { name: /Sudoku 4 1 4 5:12 1\.3/ })).toBeVisible();
	// the chart: today is shown below it; tapping a day shows that one
	const chart = page.getByRole('region', { name: 'Points per day' });
	await expect(chart).toContainText('Today: 0 points, 0 puzzles');
	await chart.getByRole('button').first().click();
	await expect(chart).not.toContainText('Today:');
	// no bar is wider than its day's column (a two-digit day label widened its bar on a phone)
	await page.setViewportSize({ width: 375, height: 700 });
	const tooWide = await chart.locator('.col').evaluateAll((cols) => cols.filter((c) => c.querySelector('.barline')!.getBoundingClientRect().width > c.getBoundingClientRect().width + 0.5).length);
	expect(tooWide).toBe(0);
	await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Games' }).click();
	await expect(summary).toBeVisible();
});

test('the day and week start are set in Settings and come with the data', async ({ page }) => {
	await page.goto('/');
	await importFixture(page);
	const settings = await openSettings(page, 'Days');
	// the fixture's preferences: a day starts at 04:00, weeks on Monday
	await expect(settings.getByLabel('New day starts at')).toHaveValue('240');
	await settings.getByLabel('Week starts on').selectOption('7');
	await settings.getByRole('button', { name: 'Close', exact: true }).click();
	await page.reload();
	const again = await openSettings(page, 'Days');
	await expect(again.getByLabel('Week starts on')).toHaveValue('7');
});

test('the time between moves counts as played, up to two minutes each', async ({ page }) => {
	await page.clock.install();
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Sudoku');
	const seconds = () => page.evaluate(() => (window as unknown as { __cogitoTest: { workspace: { data: { games: { seconds: number | null }[] } } } }).__cogitoTest.workspace.data.games.at(-1)!.seconds);
	// (the clock also runs on by itself while the test taps: a few seconds more)
	await page.clock.runFor(20_000);
	await enterDigit(page);
	await expect.poll(seconds).toBeGreaterThanOrEqual(20);
	const first = (await seconds())!;
	expect(first).toBeLessThan(30);
	// a puzzle left open adds two minutes at most
	await page.clock.runFor(600_000);
	await enterDigit(page);
	await expect.poll(seconds).toBeGreaterThanOrEqual(first + 120);
	expect(await seconds()).toBeLessThan(first + 130);
	await backToMenu(page);
});
