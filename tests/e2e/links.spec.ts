/** Links and Trail: drawing a line by dragging (one undo per drag), hints to the end, and how to play. */
import { expect, test, type Page } from '@playwright/test';
import { board, card, openCard, startGame, waitForApp } from './app';

/** The dots: 0-based row and column, and color */
async function dots(page: Page) {
	const labels = await board(page).getByRole('gridcell').evaluateAll((cells) => cells.map((c) => c.getAttribute('aria-label') ?? ''));
	return labels.map((label) => {
		const [, row, column, color] = /^(\d+),(\d+): (\w+) dot$/.exec(label)!;
		return { row: Number(row) - 1, column: Number(column) - 1, color: color! };
	});
}

test('Links: drag a line from a dot, undo it, hints to the end', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Links', 1);
	await expect(page.locator('.page-bar')).toContainText('6×6');
	const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
	expect(await overflow()).toBeLessThanOrEqual(0);

	// a drag from a dot to a free neighboring cell draws a line: one move to undo
	const all = await dots(page);
	const taken = new Set(all.map((d) => `${d.row},${d.column}`));
	const size = 6;
	const start = all.find((d) => [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dr, dc]) => {
		const [r, c] = [d.row + dr!, d.column + dc!];
		return r >= 0 && r < size && c >= 0 && c < size && !taken.has(`${r},${c}`);
	}))!;
	const step = [[0, 1], [1, 0], [0, -1], [-1, 0]].find(([dr, dc]) => {
		const [r, c] = [start.row + dr!, start.column + dc!];
		return r >= 0 && r < size && c >= 0 && c < size && !taken.has(`${r},${c}`);
	})!;
	const box = (await board(page).boundingBox())!;
	const cellSize = box.width / size;
	const at = (row: number, column: number) => ({ x: box.x + (column + 0.5) * cellSize, y: box.y + (row + 0.5) * cellSize });
	const from = at(start.row, start.column);
	const to = at(start.row + step[0]!, start.column + step[1]!);
	const undo = page.getByRole('button', { name: 'Undo', exact: true });
	await expect(undo).toBeDisabled();
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y, { steps: 6 });
	await page.mouse.up();
	await expect(board(page).locator('polyline.path')).toHaveCount(1);
	await expect(undo).toBeEnabled();
	await undo.click();
	await expect(board(page).locator('polyline.path')).toHaveCount(0);
	await expect(undo).toBeDisabled();

	// hints: the dots, then part of the line, then all of it to apply
	const hintButton = page.getByRole('button', { name: 'Hint', exact: true });
	const solved = page.getByRole('heading', { name: 'Solved!' });
	for (let i = 0; i < 12 && !(await solved.isVisible()); i++) {
		await hintButton.click();
		const hint = page.getByRole('region', { name: 'Hint' });
		await hint.getByRole('button', { name: 'Show me' }).click();
		await expect(board(page).locator('polyline.hint-path')).toHaveCount(1);
		await hint.getByRole('button', { name: 'Show the result' }).click();
		await hint.getByRole('button', { name: 'Apply' }).click();
	}
	await expect(solved).toBeVisible();
	await expect(page.getByText('+1 point')).toBeVisible();
});

test('Links: how to play, from the menu card', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await openCard(page, 'Links');
	await card(page, 'Links').getByRole('button', { name: 'How to play' }).click();
	await expect(page.getByRole('heading', { name: 'Tips' })).toBeVisible();
	await page.getByRole('button', { name: 'Back to the menu' }).click();
	await expect(card(page, 'Links')).toBeVisible();
});

test('Trail: walls, one line, hints stretch by stretch to the end', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Trail', 1);
	await expect(page.locator('.page-bar')).toContainText('5×5');
	expect(await board(page).locator('line.wall').count()).toBeGreaterThan(0);
	await expect(board(page).getByRole('gridcell', { name: /: dot$/ })).toHaveCount(2);
	const hintButton = page.getByRole('button', { name: 'Hint', exact: true });
	const solved = page.getByRole('heading', { name: 'Solved!' });
	let hints = 0;
	for (; hints < 12 && !(await solved.isVisible()); hints++) {
		await hintButton.click();
		const hint = page.getByRole('region', { name: 'Hint' });
		await hint.getByRole('button', { name: 'Show me' }).click();
		await hint.getByRole('button', { name: 'Show the result' }).click();
		await hint.getByRole('button', { name: 'Apply' }).click();
	}
	await expect(solved).toBeVisible();
	expect(hints).toBeGreaterThan(1);
	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await openCard(page, 'Trail');
	await card(page, 'Trail').getByRole('button', { name: 'How to play' }).click();
	await expect(page.getByText(/passes through every cell exactly once/)).toBeVisible();
});
