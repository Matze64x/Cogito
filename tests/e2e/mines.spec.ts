/** Mines: open and flag by tapping (and holding), undo, hints to the end, how to play. */
import { expect, test, type Page } from '@playwright/test';
import { board, card, openCard, startGame, waitForApp } from './app';

const cells = (page: Page, state: string) => board(page).getByRole('gridcell', { name: new RegExp(`: ${state}$`) });

test('Mines: flag by mode and by holding, open, undo, hints to the end', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Mines', 1);
	const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
	expect(await overflow()).toBeLessThanOrEqual(0);
	await expect(page.getByText(/^9 mines left/)).toBeVisible();

	// flag mode: a tap flags a hidden cell; again takes it away
	const hidden = cells(page, 'hidden').first();
	const name = (await hidden.getAttribute('aria-label'))!.split(':')[0]!;
	await page.getByRole('button', { name: 'Flag', exact: true }).click();
	await hidden.click();
	await expect(board(page).getByRole('gridcell', { name: `${name}: flagged` })).toBeVisible();
	await expect(page.getByText(/^8 mines left/)).toBeVisible();
	await board(page).getByRole('gridcell', { name: `${name}: flagged` }).click();
	await page.getByRole('button', { name: 'Open', exact: true }).click();
	// holding a cell flags it too
	const box = (await board(page).getByRole('gridcell', { name: `${name}: hidden` }).boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.waitForTimeout(600);
	await page.mouse.up();
	await expect(board(page).getByRole('gridcell', { name: `${name}: flagged` })).toBeVisible();
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(board(page).getByRole('gridcell', { name: `${name}: hidden` })).toBeVisible();

	const hintButton = page.getByRole('button', { name: 'Hint', exact: true });
	const hint = page.getByRole('region', { name: 'Hint' });
	const solved = page.getByRole('heading', { name: 'Solved!' });
	for (let i = 0; i < 80 && !(await solved.isVisible()); i++) {
		await hintButton.click();
		await hint.getByRole('button', { name: 'Show me' }).click();
		await hint.getByRole('button', { name: 'Show the result' }).click();
		await hint.getByRole('button', { name: 'Apply' }).click();
	}
	await expect(solved).toBeVisible();
	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await openCard(page, 'Mines');
	await card(page, 'Mines').getByRole('button', { name: 'How to play' }).click();
	await expect(page.getByText(/never a need to guess/)).toBeVisible();
});
