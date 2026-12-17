<script lang="ts">
	import { Random } from './games/random';
	import { untrack } from 'svelte';
	import { addGame, DAY_STARTS, deleteGame, setPreferences, syncFormat, type Id } from './core';
	import { gameInfo, type GameKind, type Level } from './games/catalog';
	import { AppHeader, errorMessage, NoticeMessage, Notices, notices, ShortcutHelp, shortcuts, UndoImportNotice } from 'keel/ui';
	import Stats from './lib/stats/Stats.svelte';
	import { hashOf, router } from './lib/router.svelte';
	import { VIEWS } from './lib/views';
	import { clock } from './lib/clock.svelte';
	import Home from './lib/Home.svelte';
	import ImportDialog from './lib/ImportDialog.svelte';
	import { puzzles } from './lib/puzzles';
	import { DaysSection, NoProfile, SettingsDialog } from 'keel/settings';
	import { Workspace, type ImportCandidate } from './lib/workspace.svelte';
	import { SyncManager, SyncSwitch } from 'keel/sync';
	import { makeSync, SYNC_NAMES } from './lib/sync';
	import { keelSettings, keelSettingsLoaded, settings } from './lib/settings.svelte';
	import { updates } from './lib/updates.svelte';

	// ---------------------------------------------------------------- pages (see router.svelte.ts)

	const route = $derived(router.route);
	$effect(() => router.start());
	const go = (hash: string) => router.go(hash);

	// The tabs (user 2026-12-02, the same in every app): each has a root page; switching opens the
	// other tab's root, tapping the open one goes back to its root, or at the root scrolls to the top.
	const TABS = [
		{ id: 'games', label: 'Games', root: '', keys: 'g g' },
		{ id: 'stats', label: 'Stats', root: '#/stats', keys: 'g s' },
	] as const;
	const currentTab = $derived(route.page === 'stats' ? TABS[1] : TABS[0]);
	function openTab(id: string) {
		const tab = TABS.find((t) => t.id === id)!;
		if (tab === currentTab && hashOf(route) === tab.root) window.scrollTo({ top: 0, behavior: 'smooth' });
		else router.go(tab.root);
	}

	const workspace = new Workspace();

	// "today" follows the data's day start (shared by all synced devices)
	$effect(() => {
		clock.dayStart = workspace.data.preferences.dayStart;
	});

	const sync = makeSync(workspace);

	// end-to-end tests reach the app and drive the sync through this (dev builds only; removed from
	// production builds)
	if (import.meta.env.DEV || import.meta.env.VITE_E2E) Object.assign(window, { __cogitoTest: { workspace, keelSettings, SyncManager, notices, sync, format: syncFormat, names: SYNC_NAMES } });
	let loadError = $state<string | null>(null);
	$effect(() => {
		// (Keel's settings first: the workspace reads the backup file's path when it starts)
		const stop = keelSettingsLoaded()
			.then(() => workspace.start())
			.then(async (stopWorkspace) => {
				// puzzles for the next games are made in the background, after the app is up
				setTimeout(() => puzzles.stockUp(), 3000);
				// syncing starts once the data is loaded
				const stopSync = await sync.start().catch((e: unknown) => {
					notices.error(`Syncing can’t start: ${errorMessage(e)}`);
					return () => {};
				});
				return () => {
					stopSync();
					stopWorkspace();
				};
			})
			.catch((e: unknown) => {
				loadError = errorMessage(e);
				return () => {};
			});
		return () => void stop.then((f) => f());
	});

	// the installed web app: its service worker, and new versions (see updates.svelte.ts)
	$effect(() => {
		// ("Update" restarts the desktop app without its close handler: the backup is written first)
		const stop = keelSettingsLoaded().then(() => updates.start(() => workspace.settled().then(() => workspace.flushBackup())));
		return () => void stop.then((f) => f());
	});
	/** "New version available" was closed (until the next start) */
	let updateDismissed = $state(false);

	// ---------------------------------------------------------------- games

	const playing = $derived(route.page === 'play' ? workspace.data.games.find((g) => g.id === (route as { id: Id }).id) : undefined);
	// a game that isn't there (deleted, e.g. undone, or an old link): back to the menu
	$effect(() => {
		if (workspace.ready && route.page === 'play' && !playing) router.replace('');
	});

	let headerHeight = $state(0);
	let starting = $state<{ kind: GameKind; level: Level } | null>(null);
	/**
	 * Starts a new game (with `again`'s puzzle: Play again, worth its points again); unfinished ones
	 * of the same kind are replaced (undo brings them back). Shown when it's ready if the player is
	 * still where they asked for it (the menu, or the solved game).
	 */
	function newGame(kind: GameKind, level: Level, again?: string) {
		if (starting) return;
		starting = { kind, level };
		const from = route;
		void run(async () => {
			try {
				const info = gameInfo(kind);
				const replay = again === undefined ? undefined : (info.again?.(again, Random.seed()) ?? again);
				const puzzle = replay === undefined ? await puzzles.take(kind, level) : { puzzle: replay, progress: info.startProgress(replay) };
				let id: Id | null = null;
				let replaced = false;
				await workspace.edit(`New ${gameInfo(kind).name}`, (d, now) => {
					// (all unfinished ones: a sync can bring an older one, which the menu wouldn't show)
					const unfinished = d.games.filter((g) => g.kind === kind && g.finished === null);
					replaced = unfinished.length > 0;
					const added = addGame(unfinished.reduce((acc, g) => deleteGame(acc, g.id), d), { kind, level, puzzle: puzzle.puzzle, progress: puzzle.progress }, now);
					id = added.id;
					return added.data;
				});
				if (route === from) {
					if (from.page === 'play') router.replace(`#/play/${id}`);
					else go(`#/play/${id}`);
				}
				if (replaced) notices.info('The unfinished game was discarded.', true);
				return null;
			} finally {
				starting = null;
			}
		});
	}

	// ---------------------------------------------------------------- import, export, settings

	// raw: a proxy would break the identity check of `candidate.from` in the workspace
	let candidate = $state.raw<ImportCandidate | null>(null);
	function closeDialog() {
		candidate = null;
	}
	// another tab changed the data: a planned import is based on old data, so drop it
	$effect(() => {
		void workspace.revision;
		candidate = null;
	});

	let settingsOpen = $state(false);

	function undo() {
		void run(async () => {
			const label = await workspace.undo();
			return label ? `Undone: ${label}` : 'Nothing to undo.';
		});
	}

	let runs = 0;
	/** The run whose message is shown (0: none of them) */
	let shownBy = 0;
	/** Runs an action and shows a failure instead of losing it in the console. */
	async function run(action: () => Promise<string | null>) {
		const id = ++runs;
		try {
			const text = await action();
			// an action that finishes late must not replace or clear the message of one started
			// after it; errors always show
			if (id < shownBy) return;
			if (text) notices.info(text);
			shownBy = text ? id : 0;
		} catch (e) {
			notices.error(`Something went wrong: ${errorMessage(e)}`);
		}
	}

	let fileInput: HTMLInputElement;

	function onFileChosen() {
		const file = fileInput.files?.[0];
		fileInput.value = ''; // so choosing the same file again triggers a change too
		if (file) {
			void run(async () => {
				candidate = await workspace.planImportFile(file.name, await file.text());
				return null;
			});
		}
	}

	/** The browser picks the file with the file input; the desktop app with its own dialog */
	function importFile() {
		if (!workspace.isDesktop) return fileInput.click();
		void run(async () => {
			candidate = await workspace.chooseImport();
			return null;
		});
	}

	/** `name`: the profile's name to keep when the file names it otherwise (Keel 5f3215f) */
	function applyImport(name: 'here' | 'file') {
		const chosen = candidate;
		closeDialog();
		if (chosen?.ok) {
			void run(async () => {
				// (its "Imported." banner with Undo import is UndoImportNotice)
				await workspace.applyImport(chosen, { name });
				return null;
			});
		}
	}

	function exportFile() {
		// no await before exportFile: browsers only allow sharing/downloading directly after a click
		void run(async () => ((await workspace.exportFile()) ? 'Exported.' : null));
	}

	// a notice offering undo goes away once that undo isn't possible any more (e.g. after a move)
	$effect(() => {
		if (workspace.undoLabel !== null) return;
		for (const n of untrack(() => notices.list)) if (n.undo) notices.dismiss(n.id);
	});

	const busy = $derived(!workspace.ready || loadError !== null);

	// ---------------------------------------------------------------- keyboard (on a PC)

	// App-wide only (user 2026-12-03, via Keel): no keys inside the games, they're played with the
	// mouse. Undo/redo only off the game screens: there Ctrl+Z would be taken for undoing a move, but
	// it undoes the workspace's last edit, e.g. the new game itself.
	const inGame = $derived(route.page === 'play' || route.page === 'lesson');
	/** Where Escape (and the screen's ‹) goes: none on a tab's root */
	const parent = $derived(route.page === 'play' || route.page === 'learn' ? '' : route.page === 'lesson' ? `#/learn/${route.kind}` : null);
	function redo() {
		void run(async () => {
			const label = await workspace.redo();
			return label ? `Redone: ${label}` : 'Nothing to redo.';
		});
	}
	$effect(() =>
		shortcuts.add([
			{ keys: ['?'], description: 'Keyboard shortcuts', group: 'General', run: () => (shortcuts.helpOpen = true) },
			{ keys: ['Mod+,'], description: 'Settings', group: 'General', run: () => (settingsOpen = true) },
			{ keys: ['g g'], description: 'Games', group: 'Go to', run: () => openTab('games') },
			{ keys: ['g s'], description: 'Stats', group: 'Go to', run: () => openTab('stats') },
			{ keys: ['Escape'], description: 'Back', group: 'Go to', when: () => parent !== null, run: () => router.back(parent!) },
			{ keys: ['Mod+o'], description: 'Import', group: 'Data', when: () => !busy, run: () => importFile() },
			{ keys: ['Mod+s'], description: 'Export', group: 'Data', when: () => !busy, run: () => exportFile() },
			{ keys: ['Mod+z'], description: 'Undo', group: 'Data', visible: () => true, when: () => !inGame && workspace.undoLabel !== null, run: undo },
			{ keys: ['Mod+Shift+z', 'Mod+y'], description: 'Redo', group: 'Data', visible: () => true, when: () => !inGame && workspace.redoLabel !== null, run: redo },
		]),
	);
</script>

<svelte:window onkeydown={shortcuts.handle} />

<!-- iOS grays out files for a strict filter on some versions, so text files are allowed too -->
<input type="file" accept=".json,application/json,text/plain" hidden bind:this={fileInput} onchange={onFileChosen} />

<!-- (a game or lesson fills the phone: `focus` drops the tabs' row there; its ‹ goes back, as Games would) -->
<AppHeader title="Cogito" tabs={TABS} current={currentTab.id} ontab={openTab} focus={inGame} onhelp={() => (shortcuts.helpOpen = true)} onsettings={() => (settingsOpen = true)} settingsKeys="Mod+," bind:height={headerHeight}>
	{#snippet tools()}<SyncSwitch {sync} />{/snippet}
</AppHeader>

<!-- (pages that fit the screen, like a game, size themselves by the header's height) -->
<main style:--header-height={`${headerHeight}px`}>
	{#if loadError}
		<p class="notice error" role="alert">Your data can't be loaded: {loadError}{workspace.unreadable ? ' To start over, clear it in Settings.' : ''}</p>
	{:else if workspace.ready && !workspace.hasProfile}
		<!-- (Keel 3141f9a: data is always in a profile; a new install, or one whose last profile was deleted, has none) -->
		<!-- (Keel 5f3215f: importing a backup or export brings its profile back) -->
		<NoProfile {workspace} onimport={importFile} />
	{:else if workspace.ready}
		{#if route.page === 'play' && playing}
			{@const Play = VIEWS[playing.kind].play}
			{#key playing.id}
				<Play {workspace} game={playing} starting={starting !== null} onexit={() => router.back('')} onnew={() => newGame(playing.kind, playing.level)} onagain={() => newGame(playing.kind, playing.level, playing.puzzle)} />
			{/key}
		{:else if route.page === 'stats'}
			<Stats data={workspace.data} />
		{:else if route.page === 'learn'}
			{@const kind = route.kind}
			{@const Learn = VIEWS[kind].learn}
			<Learn data={workspace.data} {kind} onexit={() => router.back('')} onlesson={(lesson) => go(`#/learn/${kind}/${lesson}`)} />
		{:else if route.page === 'lesson'}
			{@const { kind, lesson } = route}
			{@const lessons = gameInfo(kind).lessons}
			{@const next = lessons[lessons.indexOf(lesson) + 1]}
			{@const Lesson = VIEWS[kind].lesson}
			{#key lesson}
				{#if Lesson}<Lesson {workspace} {kind} {lesson} onexit={() => router.back(`#/learn/${kind}`)} onnext={next ? () => router.replace(`#/learn/${kind}/${next}`) : null} />{/if}
			{/key}
		{:else}
			<Home {workspace} {starting} onplay={(g) => go(`#/play/${g.id}`)} onnew={newGame} onlearn={(kind) => go(`#/learn/${kind}`)} onstats={() => go('#/stats')} />
		{/if}
	{/if}
</main>

<!-- (Keel's notices float, so a message coming or going never shifts the page) -->
<Notices undo={{ available: !!workspace.undoLabel, run: undo, keys: inGame ? undefined : 'Mod+z' }}>
	<!-- (not on game and lesson screens: they fill the phone, and the banner, which stays until
	     dismissed or the next change, covered the digit pad) -->
	{#if !inGame}<UndoImportNotice {workspace} />{/if}
	{#if workspace.backupError}
		<NoticeMessage error ondismiss={() => (workspace.backupError = null)}>The backup file couldn't be written: {workspace.backupError} It's tried again with the next change.</NoticeMessage>
	{/if}
	{#if updates.available && !updates.manual && keelSettings.updates === 'ask' && !updateDismissed}
		<NoticeMessage ondismiss={() => (updateDismissed = true)}>
			New version available.
			<!-- (Keel 14caa67: a hung download ends with a reason; without it Update just came back) -->
			{#if updates.failure}{updates.failure}{/if}
			{#snippet actions()}<button class="link" disabled={updates.busy} onclick={() => void updates.apply()}>{updates.updating ? 'Updating…' : 'Update'}</button>{/snippet}
		</NoticeMessage>
	{/if}
</Notices>


{#if settingsOpen}
	<SettingsDialog
		bind:theme={settings.theme}
		{workspace}
		{sync}
		{updates}
		{busy}
		loadFailed={workspace.unreadable}
		clears="all games, lessons and settings"
		onimport={() => {
			settingsOpen = false;
			importFile();
		}}
		onexport={() => {
			settingsOpen = false;
			exportFile();
		}}
		onclear={() => {
			settingsOpen = false;
			const failed = workspace.unreadable;
			void run(async () => {
				await workspace.clear();
				// (nothing was started on data that couldn't be loaded: start again, on the cleared data)
				if (failed) location.reload();
				return 'Cleared the data on this device.';
			});
		}}
		onclose={() => (settingsOpen = false)}
	>
		<DaysSection
			dayStart={workspace.data.preferences.dayStart}
			weekStart={workspace.data.preferences.weekStart}
			dayStarts={DAY_STARTS}
			disabled={busy}
			note="For the statistics: a puzzle solved before the new day starts counts for the day before."
			onchange={(changes) =>
				workspace.edit(changes.dayStart !== undefined ? 'Change the day start' : 'Change the week start', (d, now) => setPreferences(d, changes, now), { undoable: false })}
		/>
	</SettingsDialog>
{/if}


{#if shortcuts.helpOpen}
	<ShortcutHelp onclose={() => (shortcuts.helpOpen = false)} />
{/if}

{#if candidate}
	<ImportDialog {candidate} onapply={applyImport} onclose={closeDialog} />
{/if}

<style>
	main {
		margin: 0 auto;
		padding: 0 env(safe-area-inset-right) max(1rem, env(safe-area-inset-bottom)) env(safe-area-inset-left);
	}
	.notice {
		margin: 0.75rem 0.75rem 0;
		padding: 0.5rem 0.75rem;
		border-radius: 0.5rem;
		background: var(--accent-soft);
	}
	.notice.error {
		background: none;
		border: 1px solid var(--negative);
		color: var(--negative);
	}
</style>
