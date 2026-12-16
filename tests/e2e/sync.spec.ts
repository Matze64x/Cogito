/**
 * Syncing two devices with the app's real storage: two browser contexts (each its own IndexedDB,
 * like two devices) whose sync managers are connected through the test runner instead of the
 * network. Uses the dev-only `__cogitoTest` hook (see `App.svelte`).
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { backToMenu, closeSettings, board, continueButton, enterDigit, fileAction, filled, noProfile, openCard, openGameSettings, openSettings, startGame, waitForApp, closeDialog } from './app';
import { fileURLToPath } from 'node:url';

const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));

interface Device {
	page: Page;
	id: string;
	kind: 'pc' | 'phone';
}

/** A fresh install; with its own first profile named after it, or (`receives`) none until a sync brings the other's */
async function openDevice(context: BrowserContext, id: string, kind: 'pc' | 'phone', { receives = false } = {}): Promise<Device> {
	const page = await context.newPage();
	await page.goto('/');
	await waitForApp(page, { profile: receives ? false : id });
	if (receives) await expect(noProfile(page)).toBeVisible();
	else {
		await openCard(page, 'Sudoku');
		await expect(continueButton(page, 'Sudoku')).toHaveCount(0);
	}
	return { page, id, kind };
}

/** Bridges already set up (they survive reloads) */
const bridged = new WeakSet<Page>();

/** Connects two devices' sync managers; messages go through the test runner (in order). */
async function connect(a: Device, b: Device) {
	const links: [Device, Device][] = [
		[a, b],
		[b, a],
	];
	for (const [from, to] of links) {
		if (bridged.has(from.page)) continue;
		bridged.add(from.page);
		await from.page.exposeBinding(`__sendTo_${to.id}`, async (_source, text: string) => {
			await to.page.evaluate(([peer, text]) => (window as never as { __receive: Record<string, (t: string) => void> }).__receive[peer]!(text), [from.id, text] as const);
		});
	}
	// a mailbox per connection first: messages arriving before the session is attached wait there
	for (const [self, peer] of links) {
		await self.page.evaluate((peer) => {
			const w = window as never as { __receive?: Record<string, (t: string) => void>; __inbox?: Record<string, string[]> };
			const inbox: string[] = ((w.__inbox ??= {})[peer] = []);
			(w.__receive ??= {})[peer] = (text) => void inbox.push(text);
		}, peer.id);
	}
	for (const [self, peer] of links) {
		await self.page.evaluate(
			({ self, peer }) => {
				const w = window as never as {
					__cogitoTest: { workspace: unknown; format: unknown; names: unknown; SyncManager: new (...args: unknown[]) => { attach(c: unknown, phone: boolean): { receive(t: string): void; closed(): void } }; notices: { info(t: string): void } };
					__receive?: Record<string, (t: string) => void>;
					__inbox?: Record<string, string[]>;
					__managers?: unknown[];
				} & Record<string, (t: string) => Promise<void>>;
				const { workspace, format, names, SyncManager, notices } = w.__cogitoTest;
				const report = (r: { peer: { name: string } }) => notices.info(`Synced with ${r.peer.name}.`);
				const manager = new SyncManager({ workspace, format, names, report }, () => ({ id: self.id, name: self.id, kind: self.kind }));
				// messages are passed on one after the other, in order
				let chain = Promise.resolve();
				const connection = {
					peerId: peer.id,
					send: (text: string) => void (chain = chain.then(() => w[`__sendTo_${peer.id}`]!(text))),
					close: () => undefined,
				};
				(w.__managers ??= []).push(manager);
				const handlers = manager.attach(connection, peer.kind === 'phone');
				(w.__receive ??= {})[peer.id] = handlers.receive;
				for (const text of w.__inbox![peer.id]!.splice(0)) handlers.receive(text);
			},
			{ self: { id: self.id, kind: self.kind }, peer: { id: peer.id, kind: peer.kind } },
		);
	}
}

async function importFixture(page: Page) {
	const chooser = page.waitForEvent('filechooser');
	await fileAction(page, 'Import');
	await (await chooser).setFiles(FIXTURE);
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toBeVisible();
}

/**
 * The device's games, as "kind/level/open|done", sorted (the data's order is by start second, then
 * by random id: two games started within the same second come in either order)
 */
const games = async (page: Page) =>
	(
		await page.evaluate(() =>
			(window as never as { __cogitoTest: { workspace: { data: { games: { kind: string; level: string; finished: number | null }[] } } } }).__cogitoTest.workspace.data.games.map(
				(g) => `${g.kind}/${g.level}/${g.finished === null ? 'open' : 'done'}`,
			),
		)
	).sort();

/** The device's profiles (Keel 2bdd3e9): name, and whether it's the one shown */
const profiles = (page: Page) =>
	page.evaluate(() =>
		(window as never as { __cogitoTest: { workspace: { profiles: readonly { dataset: { name: string } | null; current: boolean }[] } } }).__cogitoTest.workspace.profiles
			.map((p) => `${p.dataset?.name ?? '?'}${p.current ? ' (shown)' : ''}`)
			.sort(),
	);

/** The device's data set (null: none yet) */
const dataset = (page: Page) => page.evaluate(() => (window as never as { __cogitoTest: { workspace: { dataset: unknown } } }).__cogitoTest.workspace.dataset ?? null);

test('two devices with their own data get each other’s as a profile of its own; merged, they sync new games, moves, game settings and replaced games both ways, and keep their base across restarts', async ({ browser }) => {
	// (a long story on two devices: 8–16 s alone, ~28 s on a busy machine, 2026-12-14)
	test.slow();
	const pcContext = await browser.newContext();
	const phoneContext = await browser.newContext();
	const pc = await openDevice(pcContext, 'pc-1', 'pc');
	const phone = await openDevice(phoneContext, 'phone-1', 'phone');

	await importFixture(pc.page);
	await startGame(phone.page, 'Sudoku');
	await connect(pc, phone);

	// both have data and never synced: their data sets aren't related, so each gets the other's as a
	// profile of its own and keeps showing its own; nothing is merged
	await expect.poll(() => profiles(pc.page)).toEqual(['pc-1 (shown)', 'phone-1']);
	await expect.poll(() => profiles(phone.page)).toEqual(['pc-1', 'phone-1 (shown)']);
	expect(await games(pc.page)).toEqual(['sudoku/4/done', 'killer/8/open'].sort());
	expect(await games(phone.page)).toEqual(['sudoku/4/open']);

	// the user merges the phone's profile into the PC's (Settings → Data, here on the PC): one
	// profile with everything on both
	const settings = await openSettings(pc.page, 'Data');
	await settings.getByRole('button', { name: 'Merge phone-1 into…' }).click();
	await pc.page.getByRole('dialog', { name: 'Merge “phone-1” into…' }).getByRole('button', { name: 'pc-1' }).click();
	await expect.poll(() => profiles(pc.page)).toEqual(['pc-1 (shown)']);
	await closeSettings(pc.page);
	const combined = ['sudoku/4/done', 'killer/8/open', 'sudoku/4/open'].sort();
	await expect.poll(() => games(pc.page)).toEqual(combined);
	await expect.poll(() => profiles(phone.page)).toEqual(['pc-1 (shown)']);
	await expect.poll(() => games(phone.page)).toEqual(combined);
	const pcSet = await dataset(pc.page);
	expect(pcSet).not.toBe(null);
	await expect.poll(() => dataset(phone.page)).toEqual(pcSet);

	// a move on the phone reaches the PC; then the PC watches while the phone plays
	// (the phone's own profile is gone and it shows the remaining one: still on the game, which is in
	// it too, or on the menu if its view saw the game missing during the switch; that depends on
	// timing (CI 2026-12-14: still on the game), so the test opens the game either way)
	const phoneGame = await phone.page.evaluate(
		() => (window as never as { __cogitoTest: { workspace: { data: { games: { id: string; kind: string; finished: number | null }[] } } } }).__cogitoTest.workspace.data.games.find((g) => g.kind === 'sudoku' && g.finished === null)!.id,
	);
	await phone.page.evaluate((id) => (location.hash = `#/play/${id}`), phoneGame);
	await expect(board(phone.page)).toBeVisible();
	const [r1, c1] = await enterDigit(phone.page, 3);
	await openCard(pc.page, 'Sudoku');
	await continueButton(pc.page, 'Sudoku').click();
	await expect(filled(pc.page, r1, c1, 3)).toBeVisible();
	const [r2, c2] = await enterDigit(phone.page, 4);
	await expect(filled(pc.page, r2, c2, 4)).toBeVisible();
	await backToMenu(pc.page);
	await backToMenu(phone.page);

	// a game's settings are shared: changed on the phone, the PC plays alike
	const phoneSettings = await openGameSettings(phone.page, 'Killer Sudoku');
	await phoneSettings.getByRole('radiogroup', { name: 'Show mistakes' }).getByText('Off', { exact: true }).click();
	await closeDialog(phoneSettings);
	const pcSettings = await openGameSettings(pc.page, 'Killer Sudoku');
	await expect(pcSettings.getByRole('radiogroup', { name: 'Show mistakes' }).getByLabel('Off', { exact: true })).toBeChecked();
	await closeDialog(pcSettings);
	// (the other game's stay as they were)
	const sudokuSettings = await openGameSettings(pc.page, 'Sudoku');
	await expect(sudokuSettings.getByRole('radiogroup', { name: 'Show mistakes' }).getByLabel('All', { exact: true })).toBeChecked();
	await closeDialog(sudokuSettings);

	// a new game on the PC replaces its unfinished one of that kind, on the phone too
	await startGame(pc.page, 'Killer Sudoku');
	await backToMenu(pc.page);
	await openCard(phone.page, 'Killer Sudoku');
	await expect(continueButton(phone.page, 'Killer Sudoku')).toHaveText('Continue · 5 points');
	await expect.poll(() => games(phone.page)).toEqual(['sudoku/4/done', 'sudoku/4/open', 'killer/5/open'].sort());

	// after a restart (offline meanwhile), a replaced game on the phone still carries over: the base
	// was stored; and a move on the PC meanwhile arrives
	// (not waiting for "load": on a busy machine the dev server held it up past the timeout; the app's own ready state counts)
	await phone.page.reload({ waitUntil: 'domcontentloaded' });
	await pc.page.reload({ waitUntil: 'domcontentloaded' });
	await waitForApp(phone.page);
	await waitForApp(pc.page);
	await startGame(phone.page, 'Sudoku', 6);
	await backToMenu(phone.page);
	await openCard(pc.page, 'Killer Sudoku');
	await continueButton(pc.page, 'Killer Sudoku').click();
	const [r3, c3] = await enterDigit(pc.page, 7);
	await backToMenu(pc.page);
	await connect(pc, phone);
	const after = ['sudoku/4/done', 'killer/5/open', 'sudoku/6/open'].sort();
	await expect.poll(() => games(pc.page)).toEqual(after);
	await expect.poll(() => games(phone.page)).toEqual(after);
	await openCard(pc.page, 'Sudoku');
	await expect(continueButton(pc.page, 'Sudoku')).toHaveText('Continue · 6 points');
	await openCard(phone.page, 'Killer Sudoku');
	await continueButton(phone.page, 'Killer Sudoku').click();
	await expect(filled(phone.page, r3, c3, 7)).toBeVisible();

	await pcContext.close();
	await phoneContext.close();
});

test('a profile deleted on one device is deleted on the other at the next sync; with none left, both ask for one', async ({ browser }) => {
	const pcContext = await browser.newContext();
	const phoneContext = await browser.newContext();
	const pc = await openDevice(pcContext, 'pc-1', 'pc');
	const phone = await openDevice(phoneContext, 'phone-1', 'phone', { receives: true });
	await importFixture(pc.page);
	await connect(pc, phone);
	await openCard(phone.page, 'Killer Sudoku');
	await expect(continueButton(phone.page, 'Killer Sudoku')).toBeVisible();
	const all = await games(pc.page);
	// (the phone had no profile: it got the PC's)
	const pcSet = await dataset(pc.page);
	expect(pcSet).not.toBe(null);
	await expect.poll(() => dataset(phone.page)).toEqual(pcSet);

	// apart (restarted), the phone deletes its only profile (Keel 3141f9a: deleted everywhere; with
	// none left, the app asks for a new one)
	await phone.page.reload({ waitUntil: 'domcontentloaded' });
	await pc.page.reload({ waitUntil: 'domcontentloaded' });
	await waitForApp(phone.page);
	await waitForApp(pc.page);
	await openCard(phone.page, 'Killer Sudoku');
	await expect(continueButton(phone.page, 'Killer Sudoku')).toBeVisible();
	const settings = await openSettings(phone.page, 'Data');
	await settings.getByRole('button', { name: 'Delete…' }).click();
	const confirm = phone.page.getByRole('dialog', { name: 'Delete “pc-1”?' });
	await expect(confirm).toContainText('Deletes it on this device and on every device it syncs with.');
	await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
	await closeSettings(phone.page);
	await expect(noProfile(phone.page)).toBeVisible();
	expect(await games(pc.page)).toEqual(all);

	// together again: the PC deletes it too, and neither brings the old data back
	await connect(pc, phone);
	await expect(noProfile(pc.page)).toBeVisible();
	await expect(noProfile(phone.page)).toBeVisible();

	await pcContext.close();
	await phoneContext.close();
});
