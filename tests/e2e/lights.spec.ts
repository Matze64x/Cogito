/** Lights: a tap switches a light and its neighbors, undo, hints to the end. */
import { expect, test } from '@playwright/test';
import { board, card, openCard, startGame, waitForApp } from './app';

test('Lights: a tap switches the plus around it, undo, hints to the end', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Lights', 2);
	await expect(page.locator('.page-bar')).toContainText('6×6');
	const middle = board(page).getByRole('gridcell', { name: /^3,3: / });
	const right = board(page).getByRole('gridcell', { name: /^3,4: / });
	const before = [await middle.getAttribute('aria-label'), await right.getAttribute('aria-label')];
	await middle.click();
	await expect(middle).not.toHaveAccessibleName(before[0]!);
	await expect(right).not.toHaveAccessibleName(before[1]!);
	await expect(page.getByText('1 tap', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(middle).toHaveAccessibleName(before[0]!);

	const hintButton = page.getByRole('button', { name: 'Hint', exact: true });
	const hint = page.getByRole('region', { name: 'Hint' });
	const solved = page.getByRole('heading', { name: 'Solved!' });
	for (let i = 0; i < 40 && !(await solved.isVisible()); i++) {
		await hintButton.click();
		await hint.getByRole('button', { name: 'Show me' }).click();
		await hint.getByRole('button', { name: 'Show the result' }).click();
		await hint.getByRole('button', { name: 'Apply' }).click();
	}
	await expect(solved).toBeVisible();
	await expect(page.getByText(/: the fewest possible!$/)).toBeVisible();
	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await openCard(page, 'Lights');
	await card(page, 'Lights').getByRole('button', { name: 'How to play' }).click();
	await expect(page.getByText(/Chase the dark down/)).toBeVisible();
});
