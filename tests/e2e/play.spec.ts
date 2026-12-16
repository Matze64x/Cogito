/**
 * Playing: starting a game from the menu, entering digits and notes by tapping, undo/redo, a
 * locked digit, hints, each game's own settings, and the tutorial lessons.
 */
import { expect, test, type Page } from '@playwright/test';
import { backToMenu, closeSettings, board, card, cellPosition, chooseLevel, continueButton, emptyCells, expectSelected, filled, openCard, openGameSettings, openSettings, selectCell, startGame, waitForApp, wheel, closeDialog } from './app';

const digitButton = (page: Page, d: number) => page.getByRole('button', { name: `Digit ${d}`, exact: true });

test('the menu: folded cards, a difficulty wheel per game on one line with its button, and a random game at the points picked', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	// folded: only the names; opening one folds the others
	await expect(page.getByRole('button', { name: /^New / })).toHaveCount(0);
	await openCard(page, 'Sudoku');
	await expect(page.getByRole('button', { name: /^New / })).toHaveCount(1);
	await openCard(page, 'Killer Sudoku');
	await expect(card(page, 'Sudoku').locator('button.fold')).toHaveAttribute('aria-expanded', 'false');
	// wheel and button on one line, also on the phone
	for (const name of ['Sudoku', 'Killer Sudoku', 'Random game'] as const) {
		await openCard(page, name);
		const region = page.getByRole('region', { name, exact: true });
		const centers = await Promise.all([wheel(region), region.locator('.new > button')].map(async (l) => {
			const box = (await l.boundingBox())!;
			return box.y + box.height / 2;
		}));
		expect(Math.abs(centers[0]! - centers[1]!), name).toBeLessThan(4);
	}
	// tapping a value turns the wheel to it; the button says what it starts
	const sudoku = card(page, 'Sudoku');
	await openCard(page, 'Sudoku');
	await chooseLevel(sudoku, 6);
	await expect(wheel(sudoku).getByRole('button', { pressed: true })).toHaveAccessibleName('6 points');
	await expect(page.getByRole('button', { name: 'New Sudoku, 6 points' })).toBeVisible();
	// swiping it: the value that ends up in the middle is chosen; it stops at the ends
	const strip = wheel(sudoku).locator('.strip');
	await strip.evaluate((el) => el.scrollTo({ left: 0 }));
	await expect(page.getByRole('button', { name: 'New Sudoku, 4 points' })).toBeVisible();
	await strip.evaluate((el) => el.scrollTo({ left: 10_000 }));
	await expect(page.getByRole('button', { name: 'New Sudoku, 45 points' })).toBeVisible();

	// a random game at 1 point: one of the quick games, at 1 point
	const random = page.getByRole('region', { name: 'Random game', exact: true });
	await openCard(page, 'Random game');
	await chooseLevel(random, 1);
	await random.getByRole('button', { name: 'Play' }).click();
	await expect(board(page)).toBeVisible({ timeout: 30_000 });
	await expect(page.locator('.page-bar')).toContainText('1 point');

	// the wheels are remembered (on this device)
	await backToMenu(page);
	await chooseLevel(random, 4);
	await page.reload();
	await waitForApp(page);
	// (the open card is remembered too)
	await expect(wheel(random).getByRole('button', { pressed: true })).toHaveAccessibleName('4 points');
	await openCard(page, 'Sudoku');
	await expect(wheel(sudoku).getByRole('button', { pressed: true })).toHaveAccessibleName('45 points');
});

test('a Sudoku: digits from the pad, undo and redo, notes, a hint step by step, and continuing later', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toHaveCount(0);
	await startGame(page, 'Sudoku');
	await expect(page).toHaveURL(/#\/play\/\d+$/);
	// an easy Sudoku has plenty of givens
	expect(await board(page).getByRole('gridcell').count()).toBeGreaterThan(30);
	// the first empty cell is selected at the start
	const [[r1, c1], [r2, c2], [r3, c3]] = (await emptyCells(page)) as [[number, number], [number, number], [number, number]];
	await expectSelected(page, r1, c1);

	// digits from the pad
	await selectCell(page, r1, c1);
	await digitButton(page, 4).click();
	await expect(filled(page, r1, c1, 4)).toBeVisible();
	// the filled cell only flashes: no lasting highlight, no outline
	await expect(board(page).locator('rect.flash')).toHaveCount(1);
	await expect(board(page).locator('rect[fill="var(--cell-selected)"]')).toHaveCount(0);
	await selectCell(page, r2, c2);
	await digitButton(page, 7).click();
	await expect(filled(page, r2, c2, 7)).toBeVisible();

	// undo takes them back, the latest first; redo brings one back
	const undo = page.getByRole('button', { name: 'Undo', exact: true });
	const redo = page.getByRole('button', { name: 'Redo', exact: true });
	await expect(redo).toBeDisabled();
	await undo.click();
	await expect(filled(page, r2, c2, 7)).toHaveCount(0);
	await expect(filled(page, r1, c1, 4)).toBeVisible();
	await undo.click();
	await expect(filled(page, r1, c1, 4)).toHaveCount(0);
	await expect(undo).toBeDisabled();
	await redo.click();
	await expect(filled(page, r1, c1, 4)).toBeVisible();
	await undo.click();
	await expect(filled(page, r1, c1, 4)).toHaveCount(0);

	// note mode: the pad writes notes, not digits
	const notes = page.getByRole('button', { name: 'Notes', exact: true });
	await expect(notes).toHaveAttribute('aria-pressed', 'false');
	await notes.click();
	await expect(notes).toHaveAttribute('aria-pressed', 'true');
	await selectCell(page, r3, c3);
	await page.getByRole('button', { name: 'Note 2', exact: true }).click();
	await page.getByRole('button', { name: 'Note 5', exact: true }).click();
	await expect(board(page).locator('text.note')).toHaveText(['2', '5']);
	await expect(filled(page, r3, c3, 2)).toHaveCount(0);
	await notes.click();
	await expect(notes).toHaveAttribute('aria-pressed', 'false');
	await expect(digitButton(page, 1)).toBeVisible();
	// erase clears the cell's notes (else a hint might be about notes that miss the solution)
	await page.getByRole('button', { name: 'Erase', exact: true }).click();
	await expect(board(page).locator('text.note')).toHaveCount(0);
	// "Fill notes" writes the candidates of every empty cell
	await page.getByRole('button', { name: 'Fill notes', exact: true }).click();
	expect(await board(page).locator('text.note').count()).toBeGreaterThan(9);
	await undo.click();
	await expect(board(page).locator('text.note')).toHaveCount(0);

	// a hint: the nudge, then the reasoning, then the result, which can be applied
	// (the number of hints isn't shown: using them is the player's choice)
	await expect(page.locator('.page-bar')).not.toContainText('hint');
	const before = await board(page).textContent();
	const givenAndEntered = await board(page).getByRole('gridcell').count();
	const hintButton = page.getByRole('button', { name: 'Hint', exact: true });
	await hintButton.click();
	const hint = page.getByRole('region', { name: 'Hint' });
	await expect(hint).toBeVisible();
	// no second hint while one is open
	await expect(hintButton).toBeDisabled();
	await hint.getByRole('button', { name: 'Show me' }).click();
	await hint.getByRole('button', { name: 'Show the result' }).click();
	await hint.getByRole('button', { name: 'Apply' }).click();
	await expect(hint).toBeHidden();
	await expect(hintButton).toBeEnabled();
	expect(await board(page).textContent()).not.toBe(before);
	// (an easy Sudoku's first step places a digit)
	await expect(board(page).getByRole('gridcell')).toHaveCount(givenAndEntered + 1);

	// back in the menu, the game can be continued; it opens as it was left
	await backToMenu(page);
	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toHaveText('Continue · 4 points');
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toHaveCount(0);
	await openCard(page, 'Sudoku');
	await continueButton(page, 'Sudoku').click();
	await expect(board(page).getByRole('gridcell')).toHaveCount(givenAndEntered + 1);
	// and after a restart too
	await page.reload();
	await expect(board(page).getByRole('gridcell')).toHaveCount(givenAndEntered + 1);
});

test('holding a digit locks it: every tapped cell gets it until it is released', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Sudoku');
	const [first, second, third, fourth] = (await emptyCells(page)) as [number, number][];
	const five = page.getByRole('button', { name: /^Digit 5(, locked)?$/ });

	// press and hold (≥ 200 ms)
	await five.hover();
	await page.mouse.down();
	await page.waitForTimeout(700);
	await page.mouse.up();
	await expect(five).toHaveAttribute('aria-pressed', 'true');
	await expect(five).toHaveAccessibleName('Digit 5, locked');
	// the hold itself doesn't enter the digit into the selected cell
	await expect(filled(page, first![0], first![1], 5)).toHaveCount(0);

	for (const [row, column] of [first, second, third] as [number, number][]) {
		await selectCell(page, row, column);
		await expect(filled(page, row, column, 5)).toBeVisible();
	}

	// tapping the locked digit releases it: a tapped cell is only selected again
	await five.click();
	await expect(five).toHaveAttribute('aria-pressed', 'false');
	await expect(five).toHaveAccessibleName('Digit 5');
	await selectCell(page, fourth![0], fourth![1]);
	await expect(filled(page, fourth![0], fourth![1], 5)).toHaveCount(0);
	// a tap on a digit enters it again
	await five.click();
	await expect(filled(page, fourth![0], fourth![1], 5)).toBeVisible();
});

test('with Notes on and a digit locked, dragging across cells notes it in each, or clears it', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Sudoku');
	// a row with at least two empty cells: drag from its first to its last empty cell
	const empty = await emptyCells(page);
	const row = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((r) => empty.filter(([er]) => er === r).length >= 2)!;
	const inRow = empty.filter(([er]) => er === row).map(([, c]) => c);
	const [from, to] = [inRow[0]!, inRow.at(-1)!];

	await page.getByRole('button', { name: 'Notes', exact: true }).click();
	const seven = page.getByRole('button', { name: /^Note 7(, locked)?$/ });
	await seven.hover();
	await page.mouse.down();
	await page.waitForTimeout(500);
	await page.mouse.up();
	await expect(seven).toHaveAttribute('aria-pressed', 'true');

	await page.evaluate(() => window.scrollTo(0, 0));
	const box = (await board(page).boundingBox())!;
	const start = await cellPosition(board(page), row, from);
	const end = await cellPosition(board(page), row, to);
	await page.mouse.move(box.x + start.x, box.y + start.y);
	await page.mouse.down();
	await page.mouse.move(box.x + end.x, box.y + end.y, { steps: 12 });
	await page.mouse.up();
	// every empty cell on the way got the note
	await expect(board(page).locator('text.note')).toHaveCount(inRow.length);
	await expect(board(page).locator('text.note')).toHaveText(inRow.map(() => '7'));

	// dragging again from a noted cell clears the note on the way
	await page.mouse.move(box.x + start.x, box.y + start.y);
	await page.mouse.down();
	await page.mouse.move(box.x + end.x, box.y + end.y, { steps: 12 });
	await page.mouse.up();
	await expect(board(page).locator('text.note')).toHaveCount(0);
	// undo takes it back cell by cell
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(board(page).locator('text.note')).toHaveCount(1);
});

test('a game fits the screen: the page never scrolls, also with a hint open', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Killer Sudoku');
	const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
	expect(await overflow()).toBeLessThanOrEqual(0);
	await page.getByRole('button', { name: 'Hint', exact: true }).click();
	await page.getByRole('region', { name: 'Hint' }).getByRole('button', { name: 'Show me' }).click();
	expect(await overflow()).toBeLessThanOrEqual(0);
	// the tools stay in view (the pad gives way to the hint)
	await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeInViewport();
});

test('a lesson fits the screen too, also with its hint open', async ({ page }) => {
	await page.goto('/#/learn/sudoku/pointing');
	await waitForApp(page);
	await expect(board(page)).toBeVisible();
	const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
	expect(await overflow()).toBeLessThanOrEqual(0);
	await page.getByRole('button', { name: 'Hint', exact: true }).click();
	await page.getByRole('region', { name: 'Hint' }).getByRole('button', { name: 'Show me' }).click();
	expect(await overflow()).toBeLessThanOrEqual(0);
	await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeInViewport();
	// what the technique is: in a dialog
	await page.getByRole('button', { name: 'How it works' }).click();
	await expect(page.getByRole('dialog', { name: 'Pointing' })).toBeVisible();
});

test('a Killer Sudoku shows its cages with their sums', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Killer Sudoku');
	await expect(page.locator('.page-bar')).toContainText('Killer Sudoku');
	const sums = board(page).locator('text.sum');
	expect(await sums.count()).toBeGreaterThan(9);
	// the cages add up to the digits 1 to 9 nine times
	const total = (await sums.allTextContents()).reduce((s, t) => s + Number(t), 0);
	expect(total).toBe(9 * 45);
	await expect(board(page).locator('path.cage')).toHaveCount(await sums.count());
	// the selected cell's cage and its combinations
	await expect(page.getByLabel('Cage combinations')).toContainText(/\d+ in \d:/);
	await backToMenu(page);
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toHaveText('Continue · 5 points');
});

test('each game has its own settings, from its card and from the game', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	// the global settings don't have them any more
	const global = await openSettings(page);
	await expect(global.getByRole('radiogroup', { name: 'Show mistakes' })).toHaveCount(0);
	await expect(global.getByRole('radiogroup', { name: 'Notes' })).toHaveCount(0);
	await closeSettings(page);

	// Sudoku: automatic notes
	let dialog = await openGameSettings(page, 'Sudoku');
	await expect(dialog.getByRole('radiogroup', { name: 'Notes' }).getByLabel('Assisted', { exact: true })).toBeChecked();
	await dialog.getByRole('radiogroup', { name: 'Notes' }).getByText('Automatic', { exact: true }).click();
	await expect(dialog.getByRole('radiogroup', { name: 'Notes' }).getByLabel('Automatic', { exact: true })).toBeChecked();
	await dialog.getByRole('radiogroup', { name: 'Show mistakes' }).getByText('Off', { exact: true }).click();
	await closeDialog(dialog);
	// Killer Sudoku keeps the defaults
	dialog = await openGameSettings(page, 'Killer Sudoku');
	await expect(dialog.getByRole('radiogroup', { name: 'Notes' }).getByLabel('Assisted', { exact: true })).toBeChecked();
	await expect(dialog.getByRole('radiogroup', { name: 'Show mistakes' }).getByLabel('Conflicts', { exact: true })).toBeChecked();
	await closeDialog(dialog);

	// a Sudoku shows every candidate and has no "Fill notes"
	await startGame(page, 'Sudoku');
	expect(await board(page).locator('text.note').count()).toBeGreaterThan(9);
	const fill = page.getByRole('button', { name: 'Fill notes', exact: true });
	await expect(fill).toHaveCount(0);
	// the game's gear opens the same settings
	dialog = await openGameSettings(page, 'Sudoku');
	await expect(dialog.getByRole('radiogroup', { name: 'Notes' }).getByLabel('Automatic', { exact: true })).toBeChecked();
	await expect(dialog.getByRole('radiogroup', { name: 'Show mistakes' }).getByLabel('Off', { exact: true })).toBeChecked();
	await dialog.getByRole('radiogroup', { name: 'Notes' }).getByText('Manual', { exact: true }).click();
	await closeDialog(dialog);
	await expect(fill).toBeVisible();
	await expect(board(page).locator('text.note')).toHaveCount(0);
	// kept across a restart
	await page.reload();
	await expect(fill).toBeVisible();
});

/** Opens a lesson from the game's Learn page */
async function openLesson(page: Page, name: string) {
	await page.getByRole('button', { name: new RegExp(`^${name} `) }).click();
	await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
	await expect(page.getByText('This lesson isn’t available yet.')).toHaveCount(0);
}

/** Shows the open lesson's hint up to its result, and returns the result's text */
async function hintResult(page: Page): Promise<string> {
	await page.getByRole('button', { name: 'Hint', exact: true }).click();
	const hint = page.getByRole('region', { name: 'Hint' });
	await hint.getByRole('button', { name: 'Show me' }).click();
	await hint.getByRole('button', { name: 'Show the result' }).click();
	return (await hint.locator('.result').textContent())!;
}

/** Applies the open lesson's hint: that shows the step, but doesn't complete the lesson */
async function solveWithHint(page: Page) {
	await hintResult(page);
	await page.getByRole('region', { name: 'Hint' }).getByRole('button', { name: 'Apply' }).click();
	await expect(page.getByRole('heading', { name: 'That’s the step' })).toBeVisible();
}

/** Does the step of the open lesson by hand (read from the hint's result): completes the lesson */
async function solveYourself(page: Page) {
	const result = await hintResult(page);
	await page.getByRole('button', { name: 'Close the hint' }).click();
	const cells = (text: string) => [...text.matchAll(/R(\d)C(\d)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
	const placed = /R(\d)C(\d) is (\d)/.exec(result);
	if (placed) {
		await selectCell(page, Number(placed[1]), Number(placed[2]));
		await page.getByRole('button', { name: `Digit ${placed[3]}`, exact: true }).click();
	} else {
		// "8 can be removed from R7C9, R8C9 and R9C9; …" (note mode is on in elimination lessons)
		for (const part of result.replace(/\.$/, '').split('; ')) {
			const [digits, where] = part.split(' can be removed from ') as [string, string];
			for (const [row, column] of cells(where)) {
				await selectCell(page, row, column);
				for (const d of digits.match(/\d/g)!) await page.getByRole('button', { name: `Note ${d}`, exact: true }).click();
			}
		}
	}
	await expect(page.getByRole('heading', { name: 'Well done!' })).toBeVisible();
}

test('the tutorial: a lesson refuses a wrong digit, is solved by the player, and is ticked', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await openCard(page, 'Sudoku');
	const learn = card(page, 'Sudoku').getByRole('button', { name: /^Learn · 0 \/ \d+ lessons$/ });
	const total = Number((await learn.textContent())!.match(/\/ (\d+)/)![1]);
	expect(total).toBeGreaterThan(5);
	await learn.click();
	await expect(page).toHaveURL(/#\/learn\/sudoku$/);
	await expect(page.getByRole('heading', { name: 'Sudoku: learn' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'How to play' })).toBeVisible();
	const lessonButton = page.getByRole('button', { name: /^Hidden Single / });
	await expect(lessonButton).toHaveAccessibleName(/not completed yet$/);

	await openLesson(page, 'Hidden Single');
	await expect(page).toHaveURL(/#\/learn\/sudoku\/hidden-single$/);
	await expect(page.getByText(/^Enter the digit this technique places/)).toBeVisible();
	// a digit that is already in a cell's row is refused, with a word why
	const [row, column] = (await emptyCells(page))[0]!;
	await selectCell(page, row, column);
	const inRow = await board(page).getByRole('gridcell', { name: new RegExp(`^${row},\\d: `) }).first().getAttribute('aria-label');
	const wrong = Number(inRow!.split(': ')[1]);
	await page.getByRole('button', { name: `Digit ${wrong}`, exact: true }).click();
	await expect(page.getByRole('alert')).toBeVisible();
	await expect(filled(page, row, column, wrong)).toHaveCount(0);

	await solveYourself(page);
	await expect(page.getByRole('button', { name: 'Next lesson' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Again' })).toBeVisible();

	// back on the path the lesson is ticked; the menu counts it
	await page.getByRole('button', { name: 'Back to the lessons' }).click();
	await expect(page).toHaveURL(/#\/learn\/sudoku$/);
	await expect(lessonButton).toHaveAccessibleName(/ completed$/);
	await expect(page.locator('.page-bar')).toContainText(`1 / ${total}`);
	await backToMenu(page);
	await openCard(page, 'Sudoku');
	await expect(card(page, 'Sudoku').getByRole('button', { name: `Learn · 1 / ${total} lessons` })).toBeVisible();
	await openCard(page, 'Killer Sudoku');
	await expect(card(page, 'Killer Sudoku').getByRole('button', { name: /^Learn · 0 \/ \d+ lessons$/ })).toBeVisible();
	// and after a restart
	await page.reload();
	await openCard(page, 'Sudoku');
	await expect(card(page, 'Sudoku').getByRole('button', { name: `Learn · 1 / ${total} lessons` })).toBeVisible();
});

test('an elimination lesson: the hint’s result doesn’t count; Again starts over; doing it oneself does', async ({ page }) => {
	await page.goto('/#/learn/sudoku/pointing');
	await waitForApp(page);
	await expect(page.getByRole('heading', { name: 'Pointing', exact: true })).toBeVisible();
	await expect(page.getByText('This lesson isn’t available yet.')).toHaveCount(0);
	await expect(page.getByText(/^Strike out the candidates this technique rules out/)).toBeVisible();
	// note mode is on from the start
	await expect(page.getByRole('button', { name: 'Notes', exact: true })).toHaveAttribute('aria-pressed', 'true');
	const notesBefore = await board(page).locator('text.note').count();
	await solveWithHint(page);
	expect(await board(page).locator('text.note').count()).toBeLessThan(notesBefore);
	await expect(page.getByRole('button', { name: 'Next lesson' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Again' }).click();
	await expect(page.getByRole('heading', { name: 'That’s the step' })).toBeHidden();
	await expect(board(page).locator('text.note')).toHaveCount(notesBefore);
	await solveYourself(page);
	await page.getByRole('button', { name: 'Back to the lessons' }).click();
	await expect(page).toHaveURL(/#\/learn\/sudoku$/);
	await expect(page.getByRole('button', { name: /^Pointing / })).toHaveAccessibleName(/ completed$/);
});

test('the Killer Sudoku learn page and the back button', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await openCard(page, 'Killer Sudoku');
	await card(page, 'Killer Sudoku').getByRole('button', { name: /^Learn · / }).click();
	await expect(page).toHaveURL(/#\/learn\/killer$/);
	await expect(page.getByRole('heading', { name: 'Killer Sudoku: learn' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'From 5-point puzzles on', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Back to the menu' }).click();
	await expect(card(page, 'Sudoku')).toBeVisible();
});

test('pages add no history entries (no swipe back), and ‹ leads to the parent page', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	const entries = await page.evaluate(() => history.length);
	await startGame(page, 'Sudoku');
	await expect(page).toHaveURL(/#\/play\//);
	expect(await page.evaluate(() => history.length)).toBe(entries);
	// a reload stays in the game
	await page.reload();
	await expect(board(page)).toBeVisible();
	await page.getByRole('button', { name: 'Back to the menu' }).click();
	await expect(card(page, 'Sudoku')).toBeVisible();
	expect(await page.evaluate(() => history.length)).toBe(entries);
	// opened on a lesson's link: ‹ leads to its tutorial path in place of the lesson
	await page.goto('/#/learn/sudoku/x-wing');
	await page.getByRole('button', { name: 'Back to the lessons' }).click();
	await expect(page).toHaveURL(/#\/learn\/sudoku$/);
	// a link to a lesson that doesn't exist shows the tutorial path, and the address says so
	await page.goto('/#/learn/sudoku/no-such-lesson');
	await expect(page).toHaveURL(/#\/learn\/sudoku$/);
});
