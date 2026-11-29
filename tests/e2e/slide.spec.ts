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
	// (as parts of the board: closing the hint gives the board more room, so it grows)
	const relative = async (selector: string) => {
		const [b, r] = [(await board(page).boundingBox())!, (await board(page).locator(selector).boundingBox())!];
		return { x: (r.x + r.width / 2 - b.x) / b.width, y: (r.y + r.height / 2 - b.y) / b.height };
	};
	const from = await relative('rect.block.hinted');
	const to = await relative('rect.ghost');
	await hint.getByRole('button', { name: 'Close the hint' }).click();
	await expect(hint).toBeHidden();
	const b = (await board(page).boundingBox())!;
	await page.mouse.move(b.x + from.x * b.width, b.y + from.y * b.height);
	await page.mouse.down();
	await page.mouse.move(b.x + to.x * b.width, b.y + to.y * b.height, { steps: 8 });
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

	// play again: the same puzzle from the start; solving it again counts nothing new, and the stored game stays solved
	await page.getByRole('button', { name: 'Play again' }).click();
	await expect(page.getByText(/^Drag the blocks/)).toBeVisible();
	for (let i = 0; i < 12 && !(await page.getByRole('heading', { name: 'Solved again!' }).isVisible()); i++) {
		await hintButton.click();
		await hint.getByRole('button', { name: 'Show me' }).click();
		await hint.getByRole('button', { name: 'Show the result' }).click();
		await hint.getByRole('button', { name: 'Apply' }).click();
	}
	await expect(page.getByText(/counted the first time/)).toBeVisible();
	await page.getByRole('button', { name: 'Play again' }).click();
	await page.reload();
	await expect(solved).toBeVisible();

	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await openCard(page, 'Slide');
	await card(page, 'Slide').getByRole('button', { name: 'How to play' }).click();
	await expect(page.getByText(/Get the marked block out/)).toBeVisible();
});
