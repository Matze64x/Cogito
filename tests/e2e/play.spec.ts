/** Playing: starting a game from the menu, entering digits and notes, undo, hints, and the guide. */
import { expect, test } from '@playwright/test';
import { backToMenu, board, card, continueButton, emptyCells, filled, selectCell, startGame, waitForApp } from './app';

test('a Sudoku: digits by pad and keyboard, undo, notes, a hint step by step, and continuing later', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await expect(continueButton(page, 'Sudoku')).toHaveCount(0);
	await startGame(page, 'Sudoku');
	await expect(page).toHaveURL(/#\/play\/\d+$/);
	// an easy Sudoku has plenty of givens
	expect(await board(page).getByRole('gridcell').count()).toBeGreaterThan(30);

	const [[r1, c1], [r2, c2], [r3, c3]] = (await emptyCells(page)) as [[number, number], [number, number], [number, number]];
	// a digit from the pad
	await selectCell(page, r1, c1);
	await page.getByRole('button', { name: 'Digit 4', exact: true }).click();
	await expect(filled(page, r1, c1, 4)).toBeVisible();
	// one from the keyboard
	await selectCell(page, r2, c2);
	await page.keyboard.press('7');
	await expect(filled(page, r2, c2, 7)).toBeVisible();

	// undo takes them back, the latest first
	const undo = page.getByRole('button', { name: 'Undo', exact: true });
	await undo.click();
	await expect(filled(page, r2, c2, 7)).toHaveCount(0);
	await expect(filled(page, r1, c1, 4)).toBeVisible();
	await page.keyboard.press('ControlOrMeta+z');
	await expect(filled(page, r1, c1, 4)).toHaveCount(0);
	await expect(undo).toBeDisabled();

	// note mode: the pad writes notes, not digits
	const notes = page.getByRole('button', { name: /^Notes (on|off)$/ });
	await expect(notes).toHaveText('Notes off');
	await notes.click();
	await expect(notes).toHaveText('Notes on');
	await expect(notes).toHaveAttribute('aria-pressed', 'true');
	await selectCell(page, r3, c3);
	await page.getByRole('button', { name: 'Note 2', exact: true }).click();
	await page.getByRole('button', { name: 'Note 5', exact: true }).click();
	await expect(board(page).locator('text.note')).toHaveText(['2', '5']);
	await expect(filled(page, r3, c3, 2)).toHaveCount(0);
	await page.keyboard.press('n');
	await expect(notes).toHaveText('Notes off');
	await expect(page.getByRole('button', { name: 'Digit 1', exact: true })).toBeVisible();
	// erase clears the cell's notes (else a hint might be about notes that miss the solution)
	await page.getByRole('button', { name: 'Erase', exact: true }).click();
	await expect(board(page).locator('text.note')).toHaveCount(0);

	// a hint: the nudge, then the reasoning, then the result, which can be applied
	const before = await board(page).textContent();
	const givenAndEntered = await board(page).getByRole('gridcell').count();
	await page.getByRole('button', { name: 'Hint', exact: true }).click();
	const hint = page.getByRole('region', { name: 'Hint' });
	await expect(hint).toBeVisible();
	await expect(page.locator('.stat[title="Hints"]')).toHaveText('💡 1');
	await hint.getByRole('button', { name: 'Show me' }).click();
	await hint.getByRole('button', { name: 'Show the result' }).click();
	await hint.getByRole('button', { name: 'Apply' }).click();
	await expect(hint).toBeHidden();
	expect(await board(page).textContent()).not.toBe(before);
	// (an easy Sudoku's first step places a digit)
	await expect(board(page).getByRole('gridcell')).toHaveCount(givenAndEntered + 1);

	// back in the menu, the game can be continued; it opens as it was left
	await backToMenu(page);
	await expect(continueButton(page, 'Sudoku')).toHaveText(/^Continue · Easy · \d+:\d\d$/);
	await expect(continueButton(page, 'Killer Sudoku')).toHaveCount(0);
	await continueButton(page, 'Sudoku').click();
	await expect(board(page).getByRole('gridcell')).toHaveCount(givenAndEntered + 1);
	// and after a restart too
	await page.reload();
	await expect(board(page).getByRole('gridcell')).toHaveCount(givenAndEntered + 1);
});

test('a Killer Sudoku shows its cages with their sums', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Killer Sudoku');
	await expect(page.locator('.what')).toContainText('Killer Sudoku');
	const sums = board(page).locator('text.sum');
	expect(await sums.count()).toBeGreaterThan(9);
	// the cages add up to the digits 1 to 9 nine times
	const total = (await sums.allTextContents()).reduce((s, t) => s + Number(t), 0);
	expect(total).toBe(9 * 45);
	await expect(board(page).locator('path.cage')).toHaveCount(await sums.count());
	// the selected cell's cage and its combinations
	await expect(page.getByLabel('Cage combinations')).toContainText(/\d+ in \d:/);
	await backToMenu(page);
	await expect(continueButton(page, 'Killer Sudoku')).toHaveText(/^Continue · Easy · /);
});

test('the guide explains the game and its techniques', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await card(page, 'Sudoku').getByRole('button', { name: 'How to play & techniques' }).click();
	await expect(page).toHaveURL(/#\/guide\/sudoku$/);
	await expect(page.getByRole('heading', { name: 'Sudoku: how to play' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Easy', exact: true })).toBeVisible();
	await backToMenu(page);
	await card(page, 'Killer Sudoku').getByRole('button', { name: 'How to play & techniques' }).click();
	await expect(page.getByRole('heading', { name: 'Killer Sudoku: how to play' })).toBeVisible();
	// the browser's back button returns to the menu
	await page.goBack();
	await expect(card(page, 'Sudoku')).toBeVisible();
});
