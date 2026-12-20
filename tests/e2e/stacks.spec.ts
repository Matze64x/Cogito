/** Stacks: pick up a stack, put it down on an empty one, undo, hints to the end. */
import { expect, test } from '@playwright/test';
import { board, card, openCard, startGame, waitForApp } from './app';

test('Stacks: a tap picks up, the next puts down; undo, hints to the end', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Stacks');
	await expect(page.locator('.page-bar')).toContainText('4 colors');
	const stack = (n: number) => board(page).getByRole('button', { name: new RegExp(`^Stack ${n}: `) });
	await expect(stack(6)).toHaveAccessibleName('Stack 6: empty');

	// picking up and putting back
	await stack(1).click();
	await expect(stack(1)).toHaveAttribute('aria-pressed', 'true');
	await stack(1).click();
	await expect(stack(1)).toHaveAttribute('aria-pressed', 'false');

	// the top color of stack 1 onto the empty stack 5
	const before = (await stack(1).getAttribute('aria-label'))!;
	const top = before.split(', ').at(-1)!;
	await stack(1).click();
	await stack(5).click();
	await expect(stack(5)).toHaveAccessibleName(new RegExp(`^Stack 5: ${top}`));
	await expect(stack(1)).not.toHaveAccessibleName(before);
	await expect(page.getByText('1 move', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(stack(1)).toHaveAccessibleName(before);
	await expect(stack(5)).toHaveAccessibleName('Stack 5: empty');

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
	await expect(page.getByText(/the fewest possible/)).toBeVisible();
	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await openCard(page, 'Stacks');
	await card(page, 'Stacks').getByRole('button', { name: 'How to play' }).click();
	await expect(page.getByText(/Keep a stack empty/)).toBeVisible();
});
