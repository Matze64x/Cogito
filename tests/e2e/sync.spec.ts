/**
 * Syncing two devices with the app's real storage: two browser contexts (each its own IndexedDB,
 * like two devices) whose sync managers are connected through the test runner instead of the
 * network. Uses the dev-only `__cogitoTest` hook (see `App.svelte`).
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { backToMenu, continueButton, done, enterDigit, fileAction, filled, openCard, openGameSettings, openSettings, startGame, waitForApp } from './app';
import { fileURLToPath } from 'node:url';

const FIXTURE = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));

interface Device {
	page: Page;
	id: string;
	kind: 'pc' | 'phone';
}

async function openDevice(context: BrowserContext, id: string, kind: 'pc' | 'phone'): Promise<Device> {
	const page = await context.newPage();
	await page.goto('/');
	await waitForApp(page);
	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toHaveCount(0);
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

/** What the device's newest sync manager says about a peer's data set, if it's an unrelated one */
const unrelated = (page: Page, peer: string) =>
	page.evaluate((peer) => (window as never as { __managers: { unrelated: Record<string, { theirs: unknown; mine: unknown }> }[] }).__managers.at(-1)!.unrelated[peer] ?? null, peer);

/** The device's data set (null: none yet) */
const dataset = (page: Page) => page.evaluate(() => (window as never as { __cogitoTest: { workspace: { dataset: unknown } } }).__cogitoTest.workspace.dataset ?? null);

test('two devices with their own data combine only when asked; then they sync new games, moves, game settings and replaced games both ways, and keep their base across restarts', async ({ browser }) => {
	const pcContext = await browser.newContext();
	const phoneContext = await browser.newContext();
	const pc = await openDevice(pcContext, 'pc-1', 'pc');
	const phone = await openDevice(phoneContext, 'phone-1', 'phone');

	await importFixture(pc.page);
	await startGame(phone.page, 'Sudoku');
	await connect(pc, phone);

	// both have data and never synced: their data sets aren't related, nothing is merged until the
	// user chooses to combine them (on either device; here the phone)
	await expect.poll(() => unrelated(pc.page, 'phone-1')).toEqual({ theirs: { id: expect.stringMatching(/^[0-9a-f]{32}$/), name: 'phone-1', renamedAt: 0 }, mine: { id: expect.stringMatching(/^[0-9a-f]{32}$/), name: 'pc-1', renamedAt: 0 } });
	await expect.poll(() => unrelated(phone.page, 'pc-1')).not.toBe(null);
	expect(await games(pc.page)).toEqual(['sudoku/4/done', 'killer/8/open'].sort());
	expect(await games(phone.page)).toEqual(['sudoku/4/open']);
	await phone.page.evaluate(() => (window as never as { __managers: { combine(id: string): void }[] }).__managers.at(-1)!.combine('pc-1'));

	// combined: both sides have everything, in one data set
	const combined = ['sudoku/4/done', 'killer/8/open', 'sudoku/4/open'].sort();
	await expect.poll(() => games(pc.page)).toEqual(combined);
	await expect.poll(() => games(phone.page)).toEqual(combined);
	await expect(phone.page.getByRole('status')).toContainText('Synced with pc-1');
	await expect.poll(() => unrelated(pc.page, 'phone-1')).toBe(null);
	const pcSet = await dataset(pc.page);
	expect(pcSet).not.toBe(null);
	await expect.poll(() => dataset(phone.page)).toEqual(pcSet);

	// a move on the phone reaches the PC; then the PC watches while the phone plays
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
	await done(phoneSettings);
	const pcSettings = await openGameSettings(pc.page, 'Killer Sudoku');
	await expect(pcSettings.getByRole('radiogroup', { name: 'Show mistakes' }).getByLabel('Off', { exact: true })).toBeChecked();
	await done(pcSettings);
	// (the other game's stay as they were)
	const sudokuSettings = await openGameSettings(pc.page, 'Sudoku');
	await expect(sudokuSettings.getByRole('radiogroup', { name: 'Show mistakes' }).getByLabel('All', { exact: true })).toBeChecked();
	await done(sudokuSettings);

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

test('clearing the data on one device deletes nothing elsewhere: the next sync brings it back', async ({ browser }) => {
	const pcContext = await browser.newContext();
	const phoneContext = await browser.newContext();
	const pc = await openDevice(pcContext, 'pc-1', 'pc');
	const phone = await openDevice(phoneContext, 'phone-1', 'phone');
	await importFixture(pc.page);
	await connect(pc, phone);
	await openCard(phone.page, 'Killer Sudoku');
	await expect(continueButton(phone.page, 'Killer Sudoku')).toBeVisible();
	const all = await games(pc.page);
	// (the phone had no data: it joined the PC's data set without asking)
	const pcSet = await dataset(pc.page);
	expect(pcSet).not.toBe(null);
	await expect.poll(() => dataset(phone.page)).toEqual(pcSet);

	// apart (restarted), the phone clears its data; its base for the PC goes with it
	await phone.page.reload({ waitUntil: 'domcontentloaded' });
	await pc.page.reload({ waitUntil: 'domcontentloaded' });
	await waitForApp(phone.page);
	await waitForApp(pc.page);
	await openCard(phone.page, 'Killer Sudoku');
	await expect(continueButton(phone.page, 'Killer Sudoku')).toBeVisible();
	const settings = await openSettings(phone.page, 'Data');
	await settings.getByRole('button', { name: 'Clear data…' }).click();
	await phone.page.getByRole('dialog', { name: 'Clear data?' }).getByRole('button', { name: 'Clear data' }).click();
	await openCard(phone.page, 'Killer Sudoku');
	await expect(continueButton(phone.page, 'Killer Sudoku')).toHaveCount(0);
	expect(await games(phone.page)).toEqual([]);
	// (its data set went with its data)
	expect(await dataset(phone.page)).toBe(null);

	await connect(pc, phone);
	await expect.poll(() => games(phone.page)).toEqual(all);
	expect(await games(pc.page)).toEqual(all);
	await expect.poll(() => dataset(phone.page)).toEqual(pcSet);

	await pcContext.close();
	await phoneContext.close();
});
