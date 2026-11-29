/** The phone: playing by taps, on a narrow screen that never zooms (iPhone project only). */
import { expect, test } from '@playwright/test';
import { board, card, cellPosition, continueButton, emptyCells, expectSelected, filled, openCard, startGame, waitForApp } from './app';

test.skip(({ hasTouch }) => !hasTouch, 'touch only');

test('a game by taps: a cell, then a digit or a note from the pad, a hint, and back to the menu', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Sudoku', 4, true);

	// the board and the pad fit the screen: nothing to scroll sideways
	const width = await page.evaluate(() => window.innerWidth);
	expect((await board(page).boundingBox())!.width).toBeLessThanOrEqual(width);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

	const [[r1, c1], [r2, c2]] = (await emptyCells(page)) as [[number, number], [number, number]];
	await board(page).tap({ position: await cellPosition(board(page), r1, c1) });
	await expectSelected(page, r1, c1);
	await page.getByRole('button', { name: 'Digit 6', exact: true }).tap();
	await expect(filled(page, r1, c1, 6)).toBeVisible();
	await page.getByRole('button', { name: 'Undo', exact: true }).tap();
	await expect(filled(page, r1, c1, 6)).toHaveCount(0);

	// notes
	await board(page).tap({ position: await cellPosition(board(page), r2, c2) });
	await expectSelected(page, r2, c2);
	await page.getByRole('button', { name: 'Notes', exact: true }).tap();
	await page.getByRole('button', { name: 'Note 3', exact: true }).tap();
	await expect(board(page).locator('text.note')).toHaveText(['3']);
	await page.getByRole('button', { name: 'Erase', exact: true }).tap();
	await expect(board(page).locator('text.note')).toHaveCount(0);
	await page.getByRole('button', { name: 'Notes', exact: true }).tap();

	// a hint, all the way to applying it
	const cells = await board(page).getByRole('gridcell').count();
	await page.getByRole('button', { name: 'Hint', exact: true }).tap();
	const hint = page.getByRole('region', { name: 'Hint' });
	await hint.getByRole('button', { name: 'Show me' }).tap();
	await hint.getByRole('button', { name: 'Show the result' }).tap();
	await hint.getByRole('button', { name: 'Apply' }).tap();
	await expect(board(page).getByRole('gridcell')).toHaveCount(cells + 1);

	await page.getByRole('button', { name: 'Back to the menu' }).tap();
	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toBeVisible();
	await openCard(page, 'Sudoku');
	await continueButton(page, 'Sudoku').tap();
	await expect(board(page).getByRole('gridcell')).toHaveCount(cells + 1);
});

test('the app never zooms, like an app', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /user-scalable=no/);
	// no double-tap zoom: on the page, and on the board (tapped quickly, cell after cell)
	expect(await page.evaluate(() => getComputedStyle(document.body).touchAction)).toBe('pan-x pan-y');
	await expect(card(page, 'Sudoku')).toBeVisible();
	await startGame(page, 'Sudoku', 4, true);
	expect(await board(page).evaluate((b) => getComputedStyle(b).touchAction)).toBe('manipulation');
	// a pinch (iOS: a gesture event) is refused
	const prevented = await page.evaluate(() => {
		const event = new Event('gesturestart', { cancelable: true, bubbles: true });
		document.body.dispatchEvent(event);
		return event.defaultPrevented;
	});
	expect(prevented).toBe(true);
	expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
});

test('a locked digit goes into the first cell tapped (not only from the second tap on)', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Sudoku', 4, true);
	const five = page.getByRole('button', { name: /^Digit 5(, locked)?$/ });
	await five.hover();
	await page.mouse.down();
	await page.waitForTimeout(600);
	await page.mouse.up();
	await expect(five).toHaveAttribute('aria-pressed', 'true');
	const [[r1, c1], [r2, c2]] = (await emptyCells(page)) as [[number, number], [number, number]];
	await board(page).tap({ position: await cellPosition(board(page), r1, c1) });
	await expect(filled(page, r1, c1, 5)).toBeVisible();
	await board(page).tap({ position: await cellPosition(board(page), r2, c2) });
	await expect(filled(page, r2, c2, 5)).toBeVisible();
	// and the first tap on another button works too
	const notes = page.getByRole('button', { name: 'Notes', exact: true });
	await notes.tap();
	await expect(notes).toHaveAttribute('aria-pressed', 'true');
	// a tap on the pad (not a hold) still acts once: it releases the locked digit
	await page.getByRole('button', { name: /^Note 5/ }).tap();
	await expect(page.getByRole('button', { name: 'Note 5', exact: true })).toHaveAttribute('aria-pressed', 'false');
});
