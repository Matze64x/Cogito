/** Slide: dragging a block (where a hint shows), undo, hints to the end, how to play. */
import { expect, test } from '@playwright/test';
import { board, card, openCard, startGame, waitForApp } from './app';

test('Slide: drag the hinted block where the hint shows, undo, then hints to the end', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await openCard(page, 'Slide');
	// (no settings: no gear)
	await expect(card(page, 'Slide').getByRole('button', { name: 'Slide settings' })).toHaveCount(0);
	await startGame(page, 'Slide', 1);
	const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
	expect(await overflow()).toBeLessThanOrEqual(0);

	const hintButton = page.getByRole('button', { name: 'Hint', exact: true });
	const hint = page.getByRole('region', { name: 'Hint' });
	await hintButton.click();
	await hint.getByRole('button', { name: 'Show me' }).click();
	await hint.getByRole('button', { name: 'Show the result' }).click();
	const from = (await board(page).locator('rect.block.hinted').boundingBox())!;
	const to = (await board(page).locator('rect.ghost').boundingBox())!;
	await hint.getByRole('button', { name: 'Close the hint' }).click();
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
	await page.mouse.up();
	await expect(page.getByText('1 move', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(page.getByText(/^Drag the blocks/)).toBeVisible();

	const solved = page.getByRole('heading', { name: 'Solved!' });
	for (let i = 0; i < 12 && !(await solved.isVisible()); i++) {
		await hintButton.click();
		await hint.getByRole('button', { name: 'Show me' }).click();
		await hint.getByRole('button', { name: 'Show the result' }).click();
		await hint.getByRole('button', { name: 'Apply' }).click();
	}
	await expect(solved).toBeVisible();
	await expect(page.getByText(/: the fewest possible!$/)).toBeVisible();

	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await openCard(page, 'Slide');
	await card(page, 'Slide').getByRole('button', { name: 'How to play' }).click();
	await expect(page.getByText(/Get the marked block out/)).toBeVisible();
});
