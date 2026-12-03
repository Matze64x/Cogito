/** The app-wide keyboard shortcuts on a PC (none inside the games): help, Settings, tabs, back, import, undo. */
import { expect, test } from '@playwright/test';
import { backToMenu, card, startGame, waitForApp } from './app';

test.skip(({ hasTouch }) => hasTouch, 'a PC with a keyboard');

test('? lists the shortcuts; Ctrl+, opens Settings; g s / g g switch tabs', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await page.keyboard.press('?');
	const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
	await expect(help).toContainText('Settings');
	await expect(help).toContainText('Export');
	await page.keyboard.press('Escape');
	await expect(help).toBeHidden();
	// (also the header's ? button)
	await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
	await expect(help).toBeVisible();
	await page.keyboard.press('Escape');

	await page.keyboard.press('Control+,');
	const settings = page.getByRole('dialog', { name: 'Settings' });
	await expect(settings).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(settings).toBeHidden();

	await page.keyboard.press('g');
	await page.keyboard.press('s');
	await expect(page).toHaveURL(/#\/stats$/);
	await page.keyboard.press('g');
	await page.keyboard.press('g');
	await expect(card(page, 'Sudoku')).toBeVisible();
	await expect(page).not.toHaveURL(/#\/stats$/);
});

test('Escape goes back from a game; Ctrl+Z on the menu undoes the new game that replaced one; Ctrl+O imports', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Sudoku');
	await backToMenu(page);
	await startGame(page, 'Sudoku');
	const replaced = page.url();
	// (no keys inside the game: Ctrl+Z there doesn't undo the new game)
	await page.keyboard.press('Control+z');
	await expect(page).toHaveURL(replaced);
	await page.keyboard.press('Escape');
	await expect(card(page, 'Sudoku')).toBeVisible();
	await page.keyboard.press('Control+z');
	await expect(page.getByRole('status').filter({ hasText: 'Undone: New Sudoku' })).toBeVisible();
	await page.keyboard.press('Control+Shift+Z');
	await expect(page.getByRole('status').filter({ hasText: 'Redone: New Sudoku' })).toBeVisible();

	const chooser = page.waitForEvent('filechooser');
	await page.keyboard.press('Control+o');
	await chooser;
});
