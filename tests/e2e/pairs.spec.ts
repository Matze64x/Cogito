/** Pairs: turning cards (two different ones go down at the next tap), hints to the end, play again. */
import { expect, test } from '@playwright/test';
import { board, card, openCard, startGame, waitForApp } from './app';

test('Pairs: turn cards, two different ones go face down at the next tap, hints to the end', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Pairs', 1);
	await expect(page.locator('.bar')).toContainText('6 pairs');
	const cells = board(page).getByRole('gridcell');
	await expect(cells).toHaveCount(12);
	const down = board(page).getByRole('gridcell', { name: /: face down$/ });
	// two cards: face up (a pair by luck, or two different ones that stay up until the next tap)
	await cells.nth(0).click();
	await cells.nth(1).click();
	await expect(page.getByText('1 turn', { exact: true })).toBeVisible();
	await expect(down).toHaveCount(10);
	await cells.nth(2).click();
	expect(await down.count()).toBeGreaterThanOrEqual(9);

	const hintButton = page.getByRole('button', { name: 'Hint', exact: true });
	const hint = page.getByRole('region', { name: 'Hint' });
	const solved = page.getByRole('heading', { name: 'Solved!' });
	for (let i = 0; i < 12 && !(await solved.isVisible()); i++) {
		await hintButton.click();
		await hint.getByRole('button', { name: 'Show me' }).click();
		await hint.getByRole('button', { name: 'Show the result' }).click();
		await hint.getByRole('button', { name: 'Apply' }).click();
	}
	await expect(solved).toBeVisible();
	await expect(page.getByText(/at the very least/)).toBeVisible();
	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await openCard(page, 'Pairs');
	await card(page, 'Pairs').getByRole('button', { name: 'How to play' }).click();
	await expect(page.getByText(/each symbol is on exactly two/)).toBeVisible();
});
