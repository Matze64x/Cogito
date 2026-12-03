/** Nonograms: filling and crossing out by taps and drags, undo, hints to the end, and a lesson. */
import { expect, test, type Page } from '@playwright/test';
import { board, card, openCard, startGame, waitForApp } from './app';

const cell = (page: Page, row: number, column: number) => board(page).getByRole('gridcell', { name: new RegExp(`^${row},${column}: `) });

async function center(page: Page, row: number, column: number) {
	const box = (await cell(page, row, column).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('a Nonogram: tap to fill and clear, cross out, drag along a row as one move, hints to the end', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await expect(card(page, 'Nonogram')).toBeVisible();
	await startGame(page, 'Nonogram', 1);
	await expect(page.locator('.page-bar')).toContainText('5×5');
	expect(await board(page).getByRole('gridcell').count()).toBe(25);

	// a tap fills, another clears
	await cell(page, 1, 1).click();
	await expect(cell(page, 1, 1)).toHaveAccessibleName('1,1: filled');
	await cell(page, 1, 1).click();
	await expect(cell(page, 1, 1)).toHaveAccessibleName('1,1: empty');
	// in cross mode, a tap crosses out
	await page.getByRole('button', { name: 'Cross out', exact: true }).click();
	await cell(page, 1, 1).click();
	await expect(cell(page, 1, 1)).toHaveAccessibleName('1,1: crossed out');
	await cell(page, 1, 1).click();
	await page.getByRole('button', { name: 'Fill', exact: true }).click();

	// a drag along row 2 fills it; one undo takes the whole drag back
	const from = await center(page, 2, 1);
	const to = await center(page, 2, 5);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y + 30, { steps: 8 }); // (a little off the row: the drag stays on it)
	await page.mouse.up();
	for (let c = 1; c <= 5; c++) await expect(cell(page, 2, c)).toHaveAccessibleName(`2,${c}: filled`);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	for (let c = 1; c <= 5; c++) await expect(cell(page, 2, c)).toHaveAccessibleName(`2,${c}: empty`);

	// hints all the way: each shows the line, then the reasoning, then the result to apply
	const hintButton = page.getByRole('button', { name: 'Hint', exact: true });
	const solved = page.getByRole('heading', { name: 'Solved!' });
	for (let i = 0; i < 40 && !(await solved.isVisible()); i++) {
		await hintButton.click();
		const hint = page.getByRole('region', { name: 'Hint' });
		await hint.getByRole('button', { name: 'Show me' }).click();
		await hint.getByRole('button', { name: 'Show the result' }).click();
		await hint.getByRole('button', { name: 'Apply' }).click();
	}
	await expect(solved).toBeVisible();
	await expect(page.getByText('+1 point')).toBeVisible();
});

test('the Nonogram tutorial: its lessons, and a lesson shown by the hint (not ticked)', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await openCard(page, 'Nonogram');
	await card(page, 'Nonogram').getByRole('button', { name: /^Learn/ }).click();
	await expect(page.getByRole('button', { name: /Full Line/ })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'From 1-point puzzles on' })).toBeVisible();
	await page.getByRole('button', { name: /Overlap/ }).first().click();
	await expect(page.getByText(/^Fill the cells this technique decides/)).toBeVisible();
	const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
	expect(await overflow()).toBeLessThanOrEqual(0);
	await page.getByRole('button', { name: 'Hint', exact: true }).click();
	await page.getByRole('button', { name: 'Show me' }).click();
	await page.getByRole('button', { name: 'Show the result' }).click();
	await page.getByRole('button', { name: 'Apply' }).click();
	await expect(page.getByRole('heading', { name: 'That’s the step' })).toBeVisible();
});
