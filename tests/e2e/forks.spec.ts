/** Forks: a run against a paused clock: steer the worst way and lose, then the best way and win. */
import { expect, test, type Page } from '@playwright/test';
import { bestFrom, parsePuzzle, pass, type ForksPuzzle } from '../../src/games/forks/puzzle';
import { board, card, openCard, startGame, waitForApp } from './app';

/** The run being played (from the app's data) */
async function currentRun(page: Page): Promise<ForksPuzzle> {
	const text = await page.evaluate(
		() =>
			(window as never as { __cogitoTest: { workspace: { data: { games: { kind: string; puzzle: string }[] } } } }).__cogitoTest.workspace.data.games.find(
				(g) => g.kind === 'forks',
			)!.puzzle,
	);
	return parsePuzzle(text)!;
}

/** Taps a lane (by its x; the cells on it would catch a click on the lane's middle) */
async function steer(page: Page, lane: number) {
	const box = (await board(page).getByRole('button', { name: `Lane ${lane + 1}` }).boundingBox())!;
	await page.mouse.click(box.x + box.width / 2, box.y + 8);
}

/** Plays a whole run along `path`, the clock stepped row by row */
async function play(page: Page, p: ForksPuzzle, path: readonly number[]) {
	await page.getByRole('button', { name: /^(Start|Try again)$/ }).click();
	await page.clock.runFor(100);
	for (let i = 0; i < path.length; i++) {
		await steer(page, path[i]!);
		await page.clock.runFor(i === 0 ? 2 * p.pace : p.pace);
	}
	await page.clock.runFor(p.pace + 100);
}

test('Forks: lose a run, see the review, try again and win along the best way', async ({ page }) => {
	await page.clock.install({ time: new Date('2026-12-21T10:00:00') });
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Forks');
	await expect(page.locator('.page-bar')).toContainText('2 lanes');
	const p = await currentRun(page);
	await page.clock.pauseAt(new Date('2026-12-21T11:00:00'));

	// the worse lane every time
	let size = p.start;
	const worst = p.rows.map((row) => {
		const lane = pass(size, row[0]!) <= pass(size, row[1]!) ? 0 : 1;
		size = pass(size, row[lane]!);
		return lane;
	});
	await play(page, p, worst);
	await expect(page.getByRole('heading', { name: 'Goal missed' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Review' })).toContainText('Row ');

	await play(page, p, bestFrom(p, 0, p.start).path);
	await expect(page.getByRole('heading', { name: 'Solved!' })).toBeVisible();
	await expect(page.getByText(/the best play gets to/)).toBeVisible();

	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await openCard(page, 'Forks');
	await card(page, 'Forks').getByRole('button', { name: 'How to play' }).click();
	await expect(page.getByText(/Size decides/)).toBeVisible();
});

test('Forks: a run pauses and goes on', async ({ page }) => {
	await page.clock.install({ time: new Date('2026-12-21T10:00:00') });
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Forks');
	const p = await currentRun(page);
	await page.clock.pauseAt(new Date('2026-12-21T11:00:00'));
	await page.getByRole('button', { name: 'Start' }).click();
	await page.clock.runFor(2 * p.pace + 100);
	const swarm = board(page).getByRole('img', { name: /^Your blob: / });
	await page.getByRole('button', { name: 'Pause' }).click();
	const before = await swarm.getAttribute('aria-label');
	await page.clock.runFor(5 * p.pace);
	await expect(swarm).toHaveAttribute('aria-label', before!);
	await page.getByRole('button', { name: 'Continue' }).click();
	await page.clock.runFor(2 * p.pace);
	await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
});

test('Forks: from 4 points on, the ready screen warns that the colors lie', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await startGame(page, 'Forks', 4);
	await expect(page.getByText('Careful: the colors are swapped.')).toBeVisible();
	await page.getByRole('button', { name: 'Back to the menu' }).click();
	await startGame(page, 'Forks', 5);
	await expect(page.getByText('Careful: the colors mean nothing.')).toBeVisible();
});
