/** Bridges: building a bridge by tapping the water and by dragging from an island, undo, hints to the end. */
import { expect, test } from '@playwright/test';
import { board, card, openCard, startGame, waitForApp } from './app';

test('Bridges: tap the water to build, drag from an island, undo, hints to the end', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Bridges', 2);
	await expect(page.locator('.bar')).toContainText('7×7');
	const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
	expect(await overflow()).toBeLessThanOrEqual(0);

	// the first hint's bridges: tap halfway between their islands
	const hintButton = page.getByRole('button', { name: 'Hint', exact: true });
	const hint = page.getByRole('region', { name: 'Hint' });
	await hintButton.click();
	await hint.getByRole('button', { name: 'Show me' }).click();
	await hint.getByRole('button', { name: 'Show the result' }).click();
	// (as a part of the board: closing the hint gives the board more room, so it grows)
	const [b0, line] = [(await board(page).boundingBox())!, (await board(page).locator('line.hint').first().boundingBox())!];
	const at = { x: (line.x + line.width / 2 - b0.x) / b0.width, y: (line.y + line.height / 2 - b0.y) / b0.height };
	await hint.getByRole('button', { name: 'Close the hint' }).click();
	await expect(hint).toBeHidden();
	const b = (await board(page).boundingBox())!;
	await page.mouse.click(b.x + at.x * b.width, b.y + at.y * b.height);
	await expect(board(page).locator('line.bridge')).not.toHaveCount(0);
	const undo = page.getByRole('button', { name: 'Undo', exact: true });
	await undo.click();
	await expect(board(page).locator('line.bridge')).toHaveCount(0);

	// a drag from an island towards a neighbour builds there too
	const islands = board(page).locator('g.island circle');
	const first = (await islands.first().boundingBox())!;
	const size = (await board(page).boundingBox())!.width / 7;
	for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
		await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
		await page.mouse.down();
		await page.mouse.move(first.x + first.width / 2 + dx * size, first.y + first.height / 2 + dy * size, { steps: 5 });
		await page.mouse.up();
		if ((await board(page).locator('line.bridge').count()) > 0) break;
	}
	await expect(board(page).locator('line.bridge')).not.toHaveCount(0);
	await undo.click();

	const solved = page.getByRole('heading', { name: 'Solved!' });
	for (let i = 0; i < 30 && !(await solved.isVisible()); i++) {
		await hintButton.click();
		await hint.getByRole('button', { name: 'Show me' }).click();
		await hint.getByRole('button', { name: 'Show the result' }).click();
		await hint.getByRole('button', { name: 'Apply' }).click();
	}
	await expect(solved).toBeVisible();
	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await openCard(page, 'Bridges');
	await card(page, 'Bridges').getByRole('button', { name: 'How to play' }).click();
	await expect(page.getByText(/as many bridges as its number/)).toBeVisible();
});
