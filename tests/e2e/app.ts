/** Helpers shared by the end-to-end tests. */
import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Waits until the data is loaded: only then do shortcuts and the file actions work. The pages
 * (menu, game, guide) are only shown once it is; each has a button.
 */
export async function waitForApp(page: Page) {
	await expect(page.locator('main').getByRole('button').first()).toBeVisible();
}

/** Opens the settings */
export async function openSettings(page: Page) {
	await page.getByRole('button', { name: 'Settings' }).click();
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await expect(dialog).toBeVisible();
	return dialog;
}

/** Clicks one of the file actions, which are in the settings (the dialog closes) */
export async function fileAction(page: Page, name: 'Import' | 'Export' | 'Undo import') {
	const dialog = await openSettings(page);
	await dialog.getByRole('button', { name, exact: true }).click();
}

// ------------------------------------------------------------------------------------ the games

export type GameName = 'Sudoku' | 'Killer Sudoku';

/** A game's card in the menu */
export const card = (page: Page, game: GameName) => page.getByRole('region', { name: game, exact: true });

/** The card's "Continue · <level> · <time>" button (there while a game is unfinished) */
export const continueButton = (page: Page, game: GameName) => card(page, game).getByRole('button', { name: /^Continue · / });

/** Starts a new game from the menu and waits for its board */
export async function startGame(page: Page, game: GameName, level: 'Easy' | 'Medium' | 'Hard' | 'Expert' = 'Easy', tap = false) {
	const button = page.getByRole('button', { name: `New ${game}, ${level}` });
	await (tap ? button.tap() : button.click());
	// (made in a worker, unless one is in stock)
	await expect(board(page)).toBeVisible({ timeout: 30_000 });
}

export const board = (page: Page) => page.locator('svg.board');

/** A filled cell (given or entered), by its 1-based row and column */
export const filled = (page: Page, row: number, column: number, digit: number) => board(page).getByRole('gridcell', { name: `${row},${column}: ${digit}`, exact: true });

/** The 1-based [row, column] of every cell without a digit */
export async function emptyCells(page: Page): Promise<[number, number][]> {
	const labels = await board(page).getByRole('gridcell').evaluateAll((cells) => cells.map((c) => c.getAttribute('aria-label') ?? ''));
	const taken = new Set(labels.map((l) => l.split(':')[0]));
	const empty: [number, number][] = [];
	for (let r = 1; r <= 9; r++) for (let c = 1; c <= 9; c++) if (!taken.has(`${r},${c}`)) empty.push([r, c]);
	return empty;
}

/** Where a cell is on the board, relative to it (the SVG's view box is -4…908, a cell 100) */
export async function cellPosition(boardLocator: Locator, row: number, column: number) {
	const box = (await boardLocator.boundingBox())!;
	const at = (i: number) => ((i - 1) * 100 + 50 + 4) / 908;
	return { x: at(column) * box.width, y: at(row) * box.height };
}

/** Selects a cell with a click (the board selects on pointerdown) */
export async function selectCell(page: Page, row: number, column: number) {
	await board(page).click({ position: await cellPosition(board(page), row, column) });
	await expect(page.locator('.where')).toHaveText(`R${row}C${column}`);
}

/** A move: the first empty cell gets `digit` from the pad. Returns the cell. */
export async function enterDigit(page: Page, digit = 1): Promise<[number, number]> {
	const [row, column] = (await emptyCells(page))[0]!;
	await selectCell(page, row, column);
	await page.getByRole('button', { name: `Digit ${digit}`, exact: true }).click();
	await expect(filled(page, row, column, digit)).toBeVisible();
	return [row, column];
}

/** Back from a game (or the guide) to the menu */
export async function backToMenu(page: Page) {
	await page.getByRole('button', { name: 'Back to the menu' }).click();
	await expect(card(page, 'Sudoku')).toBeVisible();
}
