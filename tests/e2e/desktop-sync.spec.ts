/**
 * The desktop app's syncing screens and wiring, in a normal browser against a fake Tauri backend
 * (like `desktop.spec.ts`): the endpoint's commands and events are faked, and a phone's side of
 * the sync runs here in the test (keel/sync's `PeerSession`), connected through the fake's `sync_send`
 * command and `sync-message` events.
 */
import { expect, test, type Page } from '@playwright/test';
import { continueButton, enterDigit, fileAction, openCard, openSettings, waitForApp } from './app';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import type { Dataset, DeviceInfo, PeerSession as Session, StoredBase, SyncMessage } from 'keel/sync/core';
import { addGame, completeLesson, EMPTY_DATA, parseCogito, setSetting, syncFormat, type ChangeSummary, type CogitoData, type UtcSeconds } from '../../src/core';
import { START, SUDOKU } from '../core/random-data';

// (keel/sync is TypeScript in node_modules: Node loads it only through Vite)
const { hashText, PeerSession } = (await runnerImport<typeof import('keel/sync/core')>('keel/sync/core')).module;

/** A Sudoku started on another device (core edit, as that device would) */
const started = (now: number) => addGame(EMPTY_DATA, { kind: 'sudoku', level: 4, puzzle: SUDOKU, progress: START }, now as UtcSeconds).data;

/** How many digits the fixture's Killer Sudoku (2 at first) has in another device's data */
const killerDigits = (data: CogitoData) => data.games.find((g) => g.id === '1002')!.progress.split('/')[0]!.replace(/\./g, '').length;

const FIXTURE_PATH = fileURLToPath(new URL('../fixtures/example.json', import.meta.url));
const FIXTURE = readFileSync(FIXTURE_PATH, 'utf8');
const PC_ID = '00000000000000aa';
const PHONE_ID = '0123456789abcdef';
/** Another PC, with a lower id than this one: it merges, this PC is its client */
const LAPTOP_ID = '0000000000000011';

interface Fake {
	phones: { id: string; name: string; pairedAt: number }[];
	pcs: { id: string; name: string; pairedAt: number }[];
	found: { id: string; name: string }[];
	calls: string[];
	name: string;
	enabled: boolean;
	emit(event: string, payload: unknown): void;
}

async function installFakeTauri(page: Page) {
	await page.addInitScript(
		({ pcId, file, content }) => {
			const callbacks: Record<number, (payload: unknown) => void> = {};
			const listeners = new Map<number, string>();
			let nextId = 1;
			const fake = {
				phones: [] as { id: string; name: string; pairedAt: number }[],
				pcs: [] as { id: string; name: string; pairedAt: number }[],
				found: [] as { id: string; name: string }[],
				calls: [] as string[],
				name: 'Desk',
				enabled: false,
				emit: (event: string, payload: unknown) => listeners.forEach((name, id) => name === event && callbacks[id]?.({ event, id, payload })),
			};
			const info = () => ({ deviceId: pcId, name: fake.name, enabled: fake.enabled, address: fake.enabled ? '10.0.0.2:47720' : null });
			const commands: Record<string, (args: Record<string, unknown>) => unknown> = {
				'plugin:dialog|open': () => file,
				read_file: () => content,
				data_location: () => ['/home/me/.local/share/matze64x.cogito', false],
				sync_start: () => (fake.calls.push('start'), info()),
				// (the real bridge hands over a fresh copy each time)
				sync_phones: () => JSON.parse(JSON.stringify(fake.phones)),
				sync_pairing_start: () => ({ payload: `CO1|10.0.0.2|47720|u|p|${'ab'.repeat(32)}|secret|${pcId}`, svg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>', seconds: 300 }),
				sync_pairing_stop: () => void fake.calls.push('pairing_stop'),
				sync_forget: ({ phoneId }) => {
					fake.calls.push(`forget ${phoneId}`);
					fake.phones = fake.phones.filter((p) => p.id !== phoneId);
				},
				sync_rename: ({ name }) => ((fake.name = name as string), info()),
				sync_set_enabled: ({ enabled }) => (fake.calls.push(`enabled ${enabled}`), (fake.enabled = enabled as boolean), info()),
				sync_pcs: () => JSON.parse(JSON.stringify({ paired: fake.pcs, found: fake.found })),
				sync_pc_pair: ({ peerId }) => void fake.calls.push(`pair ${peerId}`),
				sync_pc_pair_confirm: ({ code }) => void fake.calls.push(`confirm ${code}`),
				sync_pc_pairing_allowed: ({ allowed }) => void fake.calls.push(`allowed ${allowed}`),
				sync_pc_pair_cancel: () => void fake.calls.push('cancel'),
				sync_forget_pc: ({ peerId }) => {
					fake.calls.push(`forget pc ${peerId}`);
					fake.pcs = fake.pcs.filter((p) => p.id !== peerId);
				},
				// the phone's side runs in the test
				sync_send: ({ conn, text }) => (window as never as { __toPhone: (conn: number, text: string) => Promise<void> }).__toPhone(conn as number, text as string),
				sync_close: ({ conn }) => void fake.calls.push(`close ${conn}`),
				'plugin:event|listen': ({ event, handler }) => (listeners.set(handler as number, event as string), handler),
				'plugin:event|unlisten': ({ eventId }) => void listeners.delete(eventId as number),
			};
			Object.assign(window, {
				fake,
				__TAURI_INTERNALS__: {
					metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
					invoke: async (cmd: string, args: Record<string, unknown>) => {
						const command = commands[cmd];
						if (!command) throw `unknown command ${cmd}`;
						return command(args);
					},
					transformCallback: (callback: (payload: unknown) => void) => {
						const id = nextId++;
						callbacks[id] = callback;
						return id;
					},
				},
				__TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => undefined },
			});
		},
		{ pcId: PC_ID, file: '/home/me/cogito.json', content: FIXTURE },
	);
}

const emit = (page: Page, event: string, payload: unknown) => page.evaluate(([event, payload]) => (window as never as { fake: Fake }).fake.emit(event as string, payload), [event, payload] as const);
/** The header's sync switch, and its text (the sync state) */
const syncSwitch = (page: Page) => page.getByRole('switch', { name: 'Sync' });
const syncState = (page: Page) => page.locator('header .sync');

/** Turns networking on (it's off at every start) */
async function turnOn(page: Page) {
	await syncSwitch(page).check();
	await expect.poll(async () => (await fake(page)).calls).toContain('enabled true');
}

/** Opens Settings' Sync pane (the devices) */
async function openDevices(page: Page) {
	await page.getByRole('button', { name: 'Settings', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Settings' });
	await dialog.getByRole('button', { name: 'Sync', exact: true }).click();
	return dialog;
}

const fake = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as never as { fake: Fake }).fake)) as Fake);

/** Another device (a phone, or a PC that merges): its side of the sync with an in-memory store */
class Phone {
	working: CogitoData = EMPTY_DATA;
	bases = new Map<string, StoredBase<CogitoData>>();
	session: Session<CogitoData, ChangeSummary>;
	errors: string[] = [];
	/** Its data set, if it's on a version with data sets (`withDataset`) */
	dataset: Dataset | null = null;
	/** Messages to the PC go one after the other (separate page calls could overtake each other) */
	#chain: Promise<unknown> = Promise.resolve();

	/** `withDataset`: a version with data sets (without, it syncs as versions before them did) */
	constructor(page: Page, conn: number, self: DeviceInfo = { id: PHONE_ID, name: 'My iPhone', kind: 'phone' }, { withDataset = false } = {}) {
		this.session = new PeerSession({
			format: syncFormat,
			appName: 'Cogito',
			self,
			merger: self.kind === 'pc',
			peerId: PC_ID,
			store: {
				current: () => this.working,
				transact: async (peer, change) => {
					const r = change(this.working, this.bases.get(peer) ?? null);
					this.working = r.working;
					if (r.base) this.bases.set(peer, r.base);
					if (r.dataset) this.dataset = r.dataset;
					return r.value;
				},
				...(withDataset
					? {
							ensureDataset: async (name: string) => (this.dataset ??= { id: 'phone-set', name, renamedAt: 0 }),
							isEmpty: (d: CogitoData) => d.games.length + d.settings.length + d.lessons.length === 0 && d.preferences.edited === null,
						}
					: {}),
			},
			// (a message still on its way when the test ends goes nowhere)
			send: (message) => void (this.#chain = this.#chain.then(() => emit(page, 'sync-message', { conn, text: JSON.stringify(message) })).catch(() => undefined)),
			onFailed: (e) => this.errors.push(e.message),
		});
	}
}

test.beforeEach(async ({ page }) => {
	await installFakeTauri(page);
	await page.goto('/');
	await waitForApp(page);
});

async function importFixture(page: Page) {
	await fileAction(page, 'Import');
	await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toBeVisible();
	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toHaveCount(0);
}

test('pairing a phone: the code shows until the phone paired, then it is listed', async ({ page }) => {
	await turnOn(page);
	const dialog = await openDevices(page);
	await expect(dialog).toContainText('No phones paired.');
	await dialog.getByRole('button', { name: 'Pair a phone' }).click();
	await expect(dialog.getByLabel('Pairing code')).toBeVisible();
	await expect(dialog).toContainText('Valid for');

	await page.evaluate(() => (window as never as { fake: Fake }).fake.phones.push({ id: '0123456789abcdef', name: 'My iPhone', pairedAt: 0 }));
	await emit(page, 'sync-paired', { phoneId: PHONE_ID, phoneName: 'My iPhone' });
	await expect(dialog.getByRole('status')).toContainText('Paired with My iPhone.');
	await expect(dialog.getByLabel('Pairing code')).toBeHidden();
	await expect(dialog.getByText('My iPhone', { exact: true })).toBeVisible();
	await expect(dialog.getByText('not connected')).toBeVisible();

	// removing needs a second click
	await dialog.getByRole('button', { name: 'Remove' }).click();
	await dialog.getByRole('button', { name: 'Remove for good' }).click();
	await expect(dialog).toContainText('No phones paired.');
	expect((await fake(page)).calls).toContain(`forget ${PHONE_ID}`);
});

test('renaming this PC', async ({ page }) => {
	const dialog = await openDevices(page);
	await expect(dialog.getByLabel('Name')).toHaveValue('Desk');
	await dialog.getByLabel('Name').fill('Office PC');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog.getByRole('status')).toContainText('Name saved');
	expect((await fake(page)).name).toBe('Office PC');
});

test('a connected phone syncs with the PC both ways, in order, and the header says so', async ({ page }) => {
	await importFixture(page);
	await turnOn(page);
	const phone = new Phone(page, 7);
	// with its own Killer Sudoku settings and a lesson completed there
	const t = 1_900_000_000 as UtcSeconds;
	phone.working = completeLesson(setSetting(started(t), 'killer', 'mistakes', 'off', t), 'sudoku', 'hidden-single', t);
	// messages from the PC go to the phone in the order they were sent
	const received: SyncMessage[] = [];
	await page.exposeBinding('__toPhone', async (_source, conn: number, text: string) => {
		expect(conn).toBe(7);
		const message = JSON.parse(text) as SyncMessage;
		received.push(message);
		phone.session.receive(message);
	});
	await emit(page, 'sync-connected', { conn: 7, peerId: PHONE_ID, peerName: 'My iPhone', kind: 'phone' });
	phone.session.start();

	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toBeVisible();
	await expect.poll(() => phone.working.games.length).toBe(3);
	await expect(syncState(page)).toHaveText('1 connected');
	await expect(page.getByRole('status')).toContainText('Synced with My iPhone. Games: 1 added. Settings changed. Lessons completed: 1.');
	expect(received[0]!.type).toBe('hello');

	// a move on the PC reaches the phone
	await openCard(page, 'Killer Sudoku');
	await continueButton(page, 'Killer Sudoku').click();
	await enterDigit(page);
	await expect.poll(() => killerDigits(phone.working)).toBe(3);

	// the phone goes away
	await emit(page, 'sync-closed', 7);
	await expect(syncState(page)).toHaveText('Sync on');
	expect(phone.errors).toEqual([]);
});

test('pairing with another PC: both compare the code, then it is listed', async ({ page }) => {
	await page.evaluate((id) => ((window as never as { fake: Fake }).fake.found = [{ id, name: 'Laptop' }]), LAPTOP_ID);
	await turnOn(page);
	const dialog = await openDevices(page);
	const onNetwork = dialog.getByRole('list', { name: 'PCs on this network' });
	await expect(onNetwork).toContainText('Laptop');
	await onNetwork.getByRole('button', { name: 'Pair' }).click();
	await expect.poll(async () => (await fake(page)).calls).toContain(`pair ${LAPTOP_ID}`);

	await emit(page, 'sync-pc-pairing', { state: 'code', code: '123 456', peerId: LAPTOP_ID, peerName: 'Laptop', incoming: false });
	const pairing = dialog.getByRole('group', { name: 'Pairing with Laptop' });
	await expect(pairing.getByLabel('Code')).toHaveText('123 456');
	await pairing.getByRole('button', { name: 'Same code' }).click();
	await expect(pairing.getByRole('button', { name: 'Waiting for Laptop…' })).toBeDisabled();
	// (with the code seen: it never confirms another pairing's code)
	expect((await fake(page)).calls).toContain('confirm 123 456');

	await page.evaluate((id) => (window as never as { fake: Fake }).fake.pcs.push({ id, name: 'Laptop', pairedAt: 0 }), LAPTOP_ID);
	await emit(page, 'sync-pc-pairing', { state: 'done', peerId: LAPTOP_ID, peerName: 'Laptop' });
	await expect(dialog.getByRole('status')).toContainText('Paired with Laptop.');
	await expect(pairing).toBeHidden();
	// listed as paired, no longer as one to pair with
	await expect(dialog.getByText('not connected')).toBeVisible();
	await expect(onNetwork).toBeHidden();

	// a PC that removed this one says so
	await emit(page, 'sync-pc-refused', { peerId: LAPTOP_ID, reason: 'Laptop removed this PC. Remove it here and pair again.' });
	await expect(dialog).toContainText('Laptop removed this PC.');
	await dialog.getByRole('button', { name: 'Remove' }).click();
	await dialog.getByRole('button', { name: 'Remove for good' }).click();
	await expect.poll(async () => (await fake(page)).calls).toContain(`forget pc ${LAPTOP_ID}`);
	// on the network still, so it can be paired again
	await expect(onNetwork).toContainText('Laptop');
});

test('other PCs can pair only while Settings is open; their code shows there, and canceling tells them', async ({ page }) => {
	await turnOn(page);
	const dialog = await openDevices(page);
	await expect.poll(async () => (await fake(page)).calls.filter((c) => c.startsWith('allowed')).at(-1)).toBe('allowed true');
	await emit(page, 'sync-pc-pairing', { state: 'code', code: '654 321', peerId: LAPTOP_ID, peerName: 'Laptop', incoming: true });
	const pairing = dialog.getByRole('group', { name: 'Pairing with Laptop' });
	await expect(pairing.getByLabel('Code')).toHaveText('654 321');
	await pairing.getByRole('button', { name: 'Cancel' }).click();
	await expect(pairing).toBeHidden();
	await expect.poll(async () => (await fake(page)).calls).toContain('cancel');

	// the other side canceling shows why
	await emit(page, 'sync-pc-pairing', { state: 'code', code: '111 222', peerId: LAPTOP_ID, peerName: 'Laptop', incoming: true });
	await expect(pairing).toBeVisible();
	await emit(page, 'sync-pc-pairing', { state: 'failed', reason: 'Canceled on Laptop.' });
	await expect(dialog.getByRole('alert')).toHaveText('Canceled on Laptop.');
});

test('another PC syncs with this one both ways (here as the client: the lower id merges)', async ({ page }) => {
	await importFixture(page);
	await turnOn(page);
	const laptop = new Phone(page, 9, { id: LAPTOP_ID, name: 'Laptop', kind: 'pc' });
	laptop.working = started(1_900_000_100);
	await page.exposeBinding('__toPhone', async (_source, conn: number, text: string) => {
		expect(conn).toBe(9);
		laptop.session.receive(JSON.parse(text) as SyncMessage);
	});
	await emit(page, 'sync-connected', { conn: 9, peerId: LAPTOP_ID, peerName: 'Laptop', kind: 'pc' });
	laptop.session.start();

	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toBeVisible();
	await expect.poll(() => laptop.working.games.length).toBe(3);
	await expect(page.getByRole('status')).toContainText('Synced with Laptop. Games: 1 added.');

	// a move here reaches the laptop
	await openCard(page, 'Killer Sudoku');
	await continueButton(page, 'Killer Sudoku').click();
	await enterDigit(page);
	await expect.poll(() => killerDigits(laptop.working)).toBe(3);
	expect(laptop.errors).toEqual([]);
});

/** Pairs the phone (the fake's list, and the event the app reloads it on) */
async function pairPhone(page: Page) {
	await page.evaluate((id) => (window as never as { fake: Fake }).fake.phones.push({ id, name: 'My iPhone', pairedAt: 0 }), PHONE_ID);
	await emit(page, 'sync-paired', { phoneId: PHONE_ID, phoneName: 'My iPhone' });
}

/** Connects the phone's side (run in the test) as connection 7 and starts its sync */
async function connectPhone(page: Page, phone: Phone) {
	await page.exposeBinding('__toPhone', async (_source, _conn: number, text: string) => phone.session.receive(JSON.parse(text) as SyncMessage));
	await emit(page, 'sync-connected', { conn: 7, peerId: PHONE_ID, peerName: 'My iPhone', kind: 'phone' });
	phone.session.start();
}

/** How many games this PC has */
const pcGames = (page: Page) => page.evaluate(() => (window as never as { __cogitoTest: { workspace: { data: CogitoData } } }).__cogitoTest.workspace.data.games.length);

/** The stored workspace head (IndexedDB, literal key) */
const storedHead = (page: Page) =>
	page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve) => (indexedDB.open('keyval-store').onsuccess = (e) => resolve((e.target as IDBOpenDBRequest).result)));
		const request = db.transaction('keyval').objectStore('keyval').get('cogito-workspace-v2');
		return new Promise<{ dataset?: Dataset } | undefined>((resolve) => (request.onsuccess = () => resolve(request.result as { dataset?: Dataset } | undefined)));
	});

test('a phone with another data set: nothing merged, Settings says so with both names; Combine merges them', async ({ page }) => {
	await importFixture(page);
	// this PC's data set gets the user's name (in Settings → Data, "Profile" since Keel 2bdd3e9)
	const settings = await openSettings(page, 'Data');
	const data = settings.getByRole('region', { name: 'Data', exact: true });
	await expect(data.getByLabel('Profile')).toHaveValue('Mine'); // (as waitForApp made it)
	await data.getByLabel('Profile').fill('Personal');
	await data.getByRole('button', { name: 'Rename' }).click();
	await expect(data.getByRole('button', { name: 'Rename' })).toBeDisabled();
	await expect(data.getByLabel('Profile')).toHaveValue('Personal');
	await settings.getByRole('button', { name: 'Close', exact: true }).click();

	await pairPhone(page);
	await turnOn(page);
	const phone = new Phone(page, 7, undefined, { withDataset: true });
	phone.working = started(1_900_000_000);
	await connectPhone(page, phone);

	const devices = await openDevices(page);
	await expect(devices).toContainText('My iPhone has another Cogito data set (“My iPhone”; this one is “Personal”). Syncing would combine them.');
	expect(phone.working.games).toHaveLength(1);
	expect(await pcGames(page)).toBe(2);

	// asked twice: it can't be undone
	await devices.getByRole('button', { name: 'Combine data sets' }).click();
	expect(phone.working.games).toHaveLength(1);
	await devices.getByRole('button', { name: 'Combine for good' }).click();
	await expect.poll(() => phone.working.games.length).toBe(3);
	await expect(devices.getByRole('button', { name: 'Combine data sets' })).toHaveCount(0);
	await expect(devices).not.toContainText('another Cogito data set');
	await devices.getByRole('button', { name: 'Close', exact: true }).click();
	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toBeVisible();
	// one data set now, with the newer name (this PC's, chosen by the user)
	expect(phone.dataset?.name).toBe('Personal');
	await expect.poll(async () => (await storedHead(page))?.dataset).toEqual(phone.dataset);
	expect(phone.errors).toEqual([]);
});

// Upgrade path: data stored before data sets (no `dataset` in the head), with a base from an earlier
// sync with the phone; the phone, updated too, has a data set of its own.
test('a PC and a phone that synced before data sets keep syncing without asking, and share one data set after', async ({ page }) => {
	const text = FIXTURE;
	const lines = text.split('\n').filter((l) => l.startsWith('\t\t{"id"')).map((l) => l.replace(/,$/, ''));
	const withoutGames = text.replace(/\n\t"games": \[\n[\s\S]*?\n\t\],\n/, '\n\t"games": [],\n');
	const values: Record<string, unknown> = {
		'cogito-workspace-v2': { withoutGames, fileName: null, revision: 5 },
		...Object.fromEntries(lines.map((l) => [`cogito-game-v2:${JSON.parse(l).id}`, l])),
		[`cogito-base-v1:${PHONE_ID}`]: { text, hash: hashText(text), previous: null },
	};
	await page.evaluate(async (values) => {
		const db = await new Promise<IDBDatabase>((resolve) => (indexedDB.open('keyval-store').onsuccess = (e) => resolve((e.target as IDBOpenDBRequest).result)));
		const transaction = db.transaction('keyval', 'readwrite');
		for (const [key, value] of Object.entries(values)) transaction.objectStore('keyval').put(value, key);
		await new Promise((resolve) => (transaction.oncomplete = resolve));
	}, values);
	await page.reload();
	await waitForApp(page);
	await openCard(page, 'Killer Sudoku');
	await expect(continueButton(page, 'Killer Sudoku')).toBeVisible();
	expect((await storedHead(page))?.dataset).toBeUndefined();

	const parsed = parseCogito(text);
	if (!parsed.ok) throw new Error('fixture');
	const phone = new Phone(page, 7, undefined, { withDataset: true });
	phone.bases.set(PC_ID, { data: parsed.data, hash: hashText(text) });
	phone.working = addGame(parsed.data, { kind: 'sudoku', level: 4, puzzle: SUDOKU, progress: START }, 1_900_000_000 as UtcSeconds).data;
	await pairPhone(page);
	await turnOn(page);
	await connectPhone(page, phone);

	await openCard(page, 'Sudoku');
	await expect(continueButton(page, 'Sudoku')).toBeVisible();
	await expect(page.getByRole('status')).toContainText('Synced with My iPhone. Games: 1 added.');
	expect(phone.working.games).toHaveLength(3);
	await expect(await openDevices(page)).not.toContainText('another Cogito data set');
	// both keep the same data set now, the PC in its stored head
	expect(phone.dataset).not.toBe(null);
	await expect.poll(async () => (await storedHead(page))?.dataset).toEqual(phone.dataset);
	expect(phone.errors).toEqual([]);
});

test('closing Settings stops other PCs from pairing and cancels a pairing under way', async ({ page }) => {
	await page.evaluate((id) => ((window as never as { fake: Fake }).fake.found = [{ id, name: 'Laptop' }]), LAPTOP_ID);
	await turnOn(page);
	const dialog = await openDevices(page);
	await dialog.getByRole('list', { name: 'PCs on this network' }).getByRole('button', { name: 'Pair' }).click();
	await expect(dialog.getByRole('button', { name: 'Pairing…' })).toBeDisabled();
	await dialog.getByRole('button', { name: 'Close', exact: true }).click();
	await expect.poll(async () => (await fake(page)).calls).toEqual(expect.arrayContaining(['allowed false', 'cancel']));
	// an attempt nobody saw here isn't reported
	await emit(page, 'sync-pc-pairing', { state: 'failed', reason: 'The connection to Stranger ended.' });
	await openDevices(page);
	await expect(dialog.getByRole('alert')).toHaveCount(0);
	await expect(dialog.getByRole('list', { name: 'PCs on this network' }).getByRole('button', { name: 'Pair' })).toBeEnabled();
});

test('networking is off at every start; the header switch turns it on and off', async ({ page }) => {
	await expect(syncSwitch(page)).not.toBeChecked();
	await expect(syncState(page)).toHaveText('Sync off');
	let dialog = await openDevices(page);
	await expect(dialog).toContainText('Turn on sync at the top to pair.');
	await expect(dialog.getByRole('button', { name: 'Pair a phone' })).toBeDisabled();
	await dialog.getByRole('button', { name: 'Close', exact: true }).click();

	await syncSwitch(page).check();
	await expect(syncState(page)).toHaveText('Sync on');
	dialog = await openDevices(page);
	await expect(dialog.getByRole('button', { name: 'Pair a phone' })).toBeEnabled();
	await dialog.getByRole('button', { name: 'Close', exact: true }).click();

	await syncSwitch(page).uncheck();
	await expect.poll(async () => (await fake(page)).calls).toEqual(expect.arrayContaining(['enabled true', 'enabled false']));
	await expect(syncState(page)).toHaveText('Sync off');
});

test('a failing device shows as a problem in the header, with the reason in Settings', async ({ page }) => {
	await turnOn(page);
	// (paired now: the app reloads its list on this event)
	await page.evaluate((id) => (window as never as { fake: Fake }).fake.pcs.push({ id, name: 'Laptop', pairedAt: 0 }), LAPTOP_ID);
	await emit(page, 'sync-pc-pairing', { state: 'done', peerId: LAPTOP_ID, peerName: 'Laptop' });
	await expect(syncState(page)).toHaveText('Sync on');
	await emit(page, 'sync-pc-refused', { peerId: LAPTOP_ID, reason: 'Laptop removed this PC. Remove it here and pair again.' });
	await expect(syncState(page)).toHaveText('Sync problem');
	await expect(syncState(page)).toHaveAttribute('title', 'Laptop removed this PC. Remove it here and pair again.');
	await expect(await openDevices(page)).toContainText('Laptop removed this PC.');
});

test('a device that synced before shows when', async ({ page }) => {
	await page.evaluate((id) => localStorage.setItem('cogito-last-synced-v1', JSON.stringify({ [id]: Date.now() - 5 * 60_000 })), PHONE_ID);
	await page.reload();
	// (paired after the app loaded its list: it reloads it on this event)
	await expect.poll(async () => (await fake(page)).calls).toContain('start');
	await page.evaluate((id) => (window as never as { fake: Fake }).fake.phones.push({ id, name: 'My iPhone', pairedAt: 0 }), PHONE_ID);
	await emit(page, 'sync-paired', { phoneId: PHONE_ID, phoneName: 'My iPhone' });
	await turnOn(page);
	await expect(await openDevices(page)).toContainText('synced 5 min ago');
});
