/** Helpers shared by the end-to-end tests. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeProfile } from 'keel/test/playwright';

/**
 * Waits until the data is loaded: only then do the file actions work. The pages (menu, game,
 * lessons) are only shown once it is; each has a button.
 */
export async function waitForApp(page: Page, { profile = true }: { profile?: boolean | string } = {}) {
	await expect(page.locator('main').getByRole('button').first()).toBeVisible();
	// (Keel 3141f9a: a new install has no profile and asks for one, keel/settings' NoProfile, before
	// anything can be entered; as a user would, tests make it first. `profile: false` leaves the
	// device without one, e.g. a new phone that gets its profiles from a sync; a string names it)
	if (profile !== false && (await noProfile(page).isVisible())) await makeProfile(page, typeof profile === 'string' ? profile : undefined);
}

/** Keel's prompt for the first profile (shown in place of the app while there's none) */
export const noProfile = (page: Page) => page.getByRole('region', { name: 'New profile' });

/**
 * Picks `path` in the file chooser that `open` brings up (the app's hidden file input). Automated
 * Firefox now and then never finishes a file picker (its `cancel` event doesn't arrive, though the
 * files are set) and then ignores the page's next `input.click()`: there, once the app did click
 * the input, the file is set on it directly. Anywhere else a missing chooser fails. (CashGuard's
 * helper; CI 2026-12-16 hung on a second import in one page.)
 */
export async function chooseFile(page: Page, open: () => Promise<void>, path: string) {
	const input = page.locator('input[type=file]');
	await input.evaluate((el) => {
		el.dataset['clicked'] = '';
		el.addEventListener('click', () => (el.dataset['clicked'] = 'yes'), { once: true });
	});
	const firefox = test.info().project.name === 'firefox';
	const chooser = page.waitForEvent('filechooser', firefox ? { timeout: 10_000 } : {}).catch(() => null);
	await open();
	const opened = await chooser;
	if (opened) return opened.setFiles(path);
	expect(firefox, 'no file chooser opened').toBe(true);
	await expect(input, 'the app opened no file chooser').toHaveAttribute('data-clicked', 'yes');
	await input.setInputFiles(path);
}

/** Opens the settings */
export type SettingsSection = 'Appearance' | 'Days' | 'Sync' | 'Data' | 'App';

/** Opens Settings (a menu of sections since Keel 97ccfd7), and the given section's pane */
export async function openSettings(page: Page, section?: SettingsSection) {
	await page.getByRole('button', { name: 'Settings', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await expect(dialog).toBeVisible();
	if (section) await dialog.getByRole('button', { name: section, exact: true }).click();
	return dialog;
}

/** Closes the settings with × (Keel f3b3bc2: no Done button) */
export async function closeSettings(page: Page) {
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await dialog.getByRole('button', { name: 'Close', exact: true }).click();
	await expect(dialog).toBeHidden();
}

/** Clicks one of the file actions, which are in the settings (the dialog closes) */
export async function fileAction(page: Page, name: 'Import' | 'Export') {
	const dialog = await openSettings(page, 'Data');
	await dialog.getByRole('button', { name, exact: true }).click();
}

/** The banner after an import ("Imported." with Undo import; keel's UndoImportNotice) */
export const importBanner = (page: Page) => page.getByRole('status').filter({ has: page.getByRole('button', { name: 'Undo import' }) });

// ------------------------------------------------------------------------------------ the games

export type GameName = 'Sudoku' | 'Killer Sudoku' | 'Nonogram' | 'Links' | 'Trail' | 'Slide' | 'Bridges' | 'Mines' | 'Lights' | 'Pairs';

/** A game's card in the menu (folded to its name until opened: see `openCard`) */
export const card = (page: Page, game: GameName | 'Random game') => page.getByRole('region', { name: game, exact: true });

/** Opens a menu card (it stays open, also across reloads, until another is opened) */
export async function openCard(page: Page, game: GameName | 'Random game') {
	const fold = card(page, game).locator('button.fold');
	if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
	await expect(fold).toHaveAttribute('aria-expanded', 'true');
}

/** The card's "Continue · <n> points" button (there while a game is unfinished) */
export const continueButton = (page: Page, game: GameName) => card(page, game).getByRole('button', { name: /^Continue · / });

/** A level wheel (in a menu card: a game's, or the random game's) */
export const wheel = (region: Locator) => region.getByRole('group', { name: /difficulty|Points for a random game/ });

/** Turns a level wheel to `points` by tapping that value */
export async function chooseLevel(region: Locator, points: number) {
	await wheel(region)
		.getByRole('button', { name: `${points} ${points === 1 ? 'point' : 'points'}`, exact: true })
		.click();
}

/** Each game's lowest points (its easiest puzzles) */
export const LOWEST: Readonly<Record<GameName, number>> = { Sudoku: 4, 'Killer Sudoku': 5, Nonogram: 1, Links: 1, Trail: 1, Slide: 1, Bridges: 2, Mines: 1, Lights: 1, Pairs: 1 };

/** Starts a new game from the menu (its wheel at `points`, by default its easiest) and waits for its board */
export async function startGame(page: Page, game: GameName, points = LOWEST[game], tap = false) {
	await openCard(page, game);
	await chooseLevel(card(page, game), points);
	const button = page.getByRole('button', { name: `New ${game}, ${points} ${points === 1 ? 'point' : 'points'}` });
	await (tap ? button.tap() : button.click());
	// (made in a worker, unless one is in stock)
	await expect(board(page)).toBeVisible({ timeout: 30_000 });
}

export const board = (page: Page) => page.locator('svg.board');

/**
 * Where something on the board is, in the board's own units (its viewBox): it stays right when the
 * board grows (a hint closing). (Not as a part of the svg's box: that box is only square when the
 * room is, the drawing sits centered in it.)
 */
export async function boardPoint(page: Page, selector: string): Promise<{ x: number; y: number }> {
	const r = (await board(page).locator(selector).first().boundingBox())!;
	return board(page).evaluate((svg, [x, y]) => {
		const p = new DOMPoint(x, y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!.inverse());
		return { x: p.x, y: p.y };
	}, [r.x + r.width / 2, r.y + r.height / 2] as const);
}

/** A board point (`boardPoint`) on the screen now */
export function screenPoint(page: Page, point: { x: number; y: number }): Promise<{ x: number; y: number }> {
	return board(page).evaluate((svg, { x, y }) => {
		const p = new DOMPoint(x, y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
		return { x: p.x, y: p.y };
	}, point);
}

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

/** Expects the cell at the 1-based row and column to be selected */
export async function expectSelected(page: Page, row: number, column: number) {
	await expect(board(page)).toHaveAttribute('data-selected', String((row - 1) * 9 + column - 1));
}

/** Selects a cell with a click (the board selects on pointerdown) */
export async function selectCell(page: Page, row: number, column: number) {
	// (the page at its top, where the board is: scrolled down, e.g. to a hint, the sticky header covers
	// the board's top rows)
	await page.evaluate(() => window.scrollTo(0, 0));
	await board(page).click({ position: await cellPosition(board(page), row, column) });
	await expectSelected(page, row, column);
}

/** A move: the first empty cell gets `digit` from the pad. Returns the cell. */
export async function enterDigit(page: Page, digit = 1): Promise<[number, number]> {
	const [row, column] = (await emptyCells(page))[0]!;
	await selectCell(page, row, column);
	await page.getByRole('button', { name: `Digit ${digit}`, exact: true }).click();
	await expect(filled(page, row, column, digit)).toBeVisible();
	return [row, column];
}

/** Opens a game's own settings with its gear button (on its menu card, or in the game) */
export async function openGameSettings(page: Page, game: GameName) {
	// (on the menu, the gear is inside the game's card; in a game, in its bar)
	if (await card(page, game).isVisible()) await openCard(page, game);
	await page.getByRole('button', { name: `${game} settings`, exact: true }).click();
	const dialog = page.getByRole('dialog', { name: `${game} settings` });
	await expect(dialog).toBeVisible();
	return dialog;
}

/** Closes a dialog with its × (no dialog has a Done button: changes apply at once) */
export async function closeDialog(dialog: Locator) {
	await dialog.getByRole('button', { name: 'Close', exact: true }).click();
	await expect(dialog).toBeHidden();
}

/** Back from a game (or the lessons) to the menu */
export async function backToMenu(page: Page) {
	await page.getByRole('button', { name: 'Back to the menu' }).click();
	await expect(card(page, 'Sudoku')).toBeVisible();
}
