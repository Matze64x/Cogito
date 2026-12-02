/** The header's tabs: switching opens a tab's start page; tapping the open tab goes back to its start, or there scrolls to the top. */
import { expect, test, type Page } from '@playwright/test';
import { board, card, startGame, waitForApp } from './app';

const tab = (page: Page, name: 'Games' | 'Stats') => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name });

test('the tabs open Games and Stats at their start; the open tab goes back to its start', async ({ page }, testInfo) => {
	await page.goto('/');
	await waitForApp(page);
	await expect(tab(page, 'Games')).toHaveAttribute('aria-current', 'page');
	await tab(page, 'Stats').click();
	await expect(page).toHaveURL(/#\/stats$/);
	await expect(tab(page, 'Stats')).toHaveAttribute('aria-current', 'page');
	await expect(page.getByRole('heading', { name: 'Statistics' })).toBeVisible();
	// a game belongs to Games: tapping Games there goes back to the menu
	await tab(page, 'Games').click();
	await startGame(page, 'Sudoku');
	// (on a phone a game fills the screen: no tabs row there; its ‹ goes back to the menu)
	if (testInfo.project.name === 'iphone') {
		await expect(tab(page, 'Games')).toBeHidden();
		return;
	}
	await expect(tab(page, 'Games')).toHaveAttribute('aria-current', 'page');
	await tab(page, 'Games').click();
	await expect(board(page)).toBeHidden();
	await expect(card(page, 'Sudoku')).toBeVisible();
	await expect(page).not.toHaveURL(/#/);
	// Stats from a game, then back: the menu, not the game
	await startGame(page, 'Sudoku');
	await tab(page, 'Stats').click();
	await tab(page, 'Games').click();
	await expect(board(page)).toBeHidden();
});

test('tapping the open tab at its start scrolls to the top', async ({ page }) => {
	// (low, so the page scrolls)
	await page.setViewportSize({ width: 375, height: 320 });
	await page.goto('/#/stats');
	await waitForApp(page);
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	const scrolled = await page.evaluate(() => window.scrollY);
	expect(scrolled).toBeGreaterThan(0);
	await tab(page, 'Stats').click();
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
	await expect(page).toHaveURL(/#\/stats$/);
});
