<script lang="ts">
	import { addGame, currentGame, deleteGame, type Game, type Id, type SyncReport } from './core';
	import { gameInfo, isGameKind, type GameKind, type Level } from './games/catalog';
	import type { TechniqueId } from './games/sudoku/step';
	import { techniqueById } from './games/sudoku/techniques';
	import { errorMessage } from './lib/errors';
	import Learn from './lib/guide/Learn.svelte';
	import Lesson from './lib/guide/Lesson.svelte';
	import Stats from './lib/stats/Stats.svelte';
	import { clock } from './lib/clock.svelte';
	import TechniqueCard from './lib/guide/TechniqueCard.svelte';
	import Home from './lib/Home.svelte';
	import ImportDialog from './lib/ImportDialog.svelte';
	import { notices } from './lib/notices.svelte';
	import { puzzles } from './lib/puzzles';
	import SettingsDialog from './lib/SettingsDialog.svelte';
	import SudokuGame from './lib/sudoku/SudokuGame.svelte';
	import GearIcon from './lib/ui/GearIcon.svelte';
	import Modal from './lib/ui/Modal.svelte';
	import { Workspace, type ImportCandidate } from './lib/workspace.svelte';
	import { DesktopSync } from './lib/sync/desktop-sync.svelte';
	import SyncSwitch from './lib/sync/SyncSwitch.svelte';
	import { SyncManager } from './lib/sync/manager.svelte';
	import { PhoneSync } from './lib/sync/phone-sync.svelte';
	import { settings } from './lib/settings.svelte';
	import { updates } from './lib/updates.svelte';

	// ---------------------------------------------------------------- pages (in the URL's hash, so
	// the back button and reloading work: #/play/<game id>, #/learn/<kind>[/<lesson>], #/stats, else
	// the menu)

	type Route = { page: 'home' } | { page: 'stats' } | { page: 'play'; id: Id } | { page: 'learn'; kind: GameKind } | { page: 'lesson'; kind: GameKind; lesson: TechniqueId };

	function parseRoute(hash: string): Route {
		const [, page, arg, lesson] = hash.split('/');
		if (page === 'stats') return { page: 'stats' };
		if (page === 'play' && arg) return { page: 'play', id: arg as Id };
		if (page === 'learn' && arg && isGameKind(arg)) {
			if (lesson && gameInfo(arg).lessons.includes(lesson)) return { page: 'lesson', kind: arg, lesson: lesson as TechniqueId };
			return { page: 'learn', kind: arg };
		}
		return { page: 'home' };
	}
	let route = $state<Route>(parseRoute(location.hash));
	$effect(() => {
		const onHash = () => {
			route = parseRoute(location.hash);
			window.scrollTo(0, 0);
		};
		window.addEventListener('hashchange', onHash);
		return () => window.removeEventListener('hashchange', onHash);
	});
	/** Goes to a page; `replace`: instead of the current one in the history */
	function go(hash: string, replace = false) {
		if (replace) history.replaceState(null, '', hash || location.pathname + location.search);
		else history.pushState(null, '', hash || location.pathname + location.search);
		route = parseRoute(hash);
		window.scrollTo(0, 0);
	}
	const home = () => go('');

	const workspace = new Workspace();

	// "today" follows the data's day start (shared by all synced devices)
	$effect(() => {
		clock.dayStart = workspace.data.preferences.dayStart;
	});

	/** What a sync brought in, e.g. "Synced with Desktop. Games: 1 added, 2 changed." */
	function reportSync(report: SyncReport) {
		const c = report.changes.games;
		const counts = [c.added && `${c.added} added`, c.changed && `${c.changed} changed`, c.deleted && `${c.deleted} removed`].filter(Boolean);
		const lines = counts.length ? [`Games: ${counts.join(', ')}.`] : [];
		if (report.changes.settings) lines.push('Settings changed.');
		if (report.changes.preferences) lines.push('Day and week start changed.');
		if (report.changes.lessons) lines.push(`Lessons completed: ${report.changes.lessons}.`);
		notices.info(`Synced with ${report.peer.name}. ${lines.join(' ')}`);
	}
	const sync = workspace.isDesktop ? new DesktopSync(workspace, reportSync) : new PhoneSync(workspace, reportSync);

	// end-to-end tests reach the app and drive the sync through this (dev builds only; removed from
	// production builds)
	if (import.meta.env.DEV) Object.assign(window, { __cogitoTest: { workspace, SyncManager, notices, sync } });
	let loadError = $state<string | null>(null);
	$effect(() => {
		const stop = workspace
			.start()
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
		const stop = updates.start(() => workspace.settled());
		return () => void stop.then((f) => f());
	});
	/** "New version available" was closed (until the next start) */
	let updateDismissed = $state(false);

	// ---------------------------------------------------------------- games

	const playing = $derived(route.page === 'play' ? workspace.data.games.find((g) => g.id === (route as { id: Id }).id) : undefined);
	// a game that isn't there (deleted, e.g. undone, or an old link): back to the menu
	$effect(() => {
		if (workspace.ready && route.page === 'play' && !playing) go('', true);
	});

	let starting = $state<{ kind: GameKind; level: Level } | null>(null);
	/** Starts a new game; an unfinished one of the same kind is replaced (undo brings it back) */
	function newGame(kind: GameKind, level: Level) {
		if (starting) return;
		starting = { kind, level };
		void run(async () => {
			try {
				const puzzle = await puzzles.take(kind, level);
				let id: Id | null = null;
				let replaced: Game | undefined;
				await workspace.edit(`New ${gameInfo(kind).name}`, (d, now) => {
					replaced = currentGame(d, kind);
					const added = addGame(replaced ? deleteGame(d, replaced.id) : d, { kind, level, ...puzzle }, now);
					id = added.id;
					return added.data;
				});
				go(`#/play/${id}`, route.page === 'play');
				if (replaced) notices.info('The unfinished game was discarded.', true);
				return null;
			} finally {
				starting = null;
			}
		});
	}

	/** The technique shown from a hint ("How to find this yourself") */
	let learning = $state<TechniqueId | null>(null);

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
				candidate = workspace.planImport(file.name, await file.text());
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

	function applyImport() {
		const chosen = candidate;
		closeDialog();
		if (chosen?.ok) {
			void run(async () => {
				await workspace.applyImport(chosen);
				return 'Imported.';
			});
		}
	}

	function undoImport() {
		void run(async () => {
			await workspace.undoImport();
			return 'Import undone.';
		});
	}

	function exportFile() {
		// no await before exportFile: browsers only allow sharing/downloading directly after a click
		void run(async () => ((await workspace.exportFile()) ? 'Exported.' : null));
	}

	const busy = $derived(!workspace.ready || loadError !== null);
</script>

<!-- iOS greys out files for a strict filter on some versions, so text files are allowed too -->
<input type="file" accept=".json,application/json,text/plain" hidden bind:this={fileInput} onchange={onFileChosen} />

<header>
	<div class="title">
		<h1><a href="#/" onclick={(e) => (e.preventDefault(), home())}>Cogito</a></h1>
	</div>
	<div class="tools">
		<SyncSwitch {sync} />
		<button class="tab icon" aria-label="Settings" title="Settings" onclick={() => (settingsOpen = true)}>
			<GearIcon />
		</button>
	</div>
</header>

<main>
	{#if loadError}
		<p class="notice error" role="alert">Your data can't be loaded: {loadError}</p>
	{:else if workspace.ready}
		{#if route.page === 'play' && playing}
			{#key playing.id}
				<SudokuGame {workspace} game={playing} onexit={home} onnew={() => newGame(playing.kind, playing.level)} onlearn={(t) => (learning = t)} />
			{/key}
		{:else if route.page === 'stats'}
			<Stats data={workspace.data} onexit={home} />
		{:else if route.page === 'learn'}
			{@const kind = route.kind}
			<Learn data={workspace.data} {kind} onexit={home} onlesson={(lesson) => go(`#/learn/${kind}/${lesson}`)} />
		{:else if route.page === 'lesson'}
			{@const { kind, lesson } = route}
			{@const lessons = gameInfo(kind).lessons}
			{@const next = lessons[lessons.indexOf(lesson) + 1]}
			{#key lesson}
				<Lesson {workspace} {kind} technique={lesson} onexit={() => go(`#/learn/${kind}`, true)} onnext={next ? () => go(`#/learn/${kind}/${next}`, true) : null} />
			{/key}
		{:else}
			<Home {workspace} {starting} onplay={(g) => go(`#/play/${g.id}`)} onnew={newGame} onlearn={(kind) => go(`#/learn/${kind}`)} onstats={() => go('#/stats')} />
		{/if}
	{/if}
</main>

<!-- floating, so a message coming or going never shifts the page -->
<div class="notices">
	{#if workspace.backupError}
		<p class="notice error" role="alert">
			<span>The backup file couldn't be written: {workspace.backupError} It's tried again with the next change.</span>
			<button class="dismiss" aria-label="Dismiss" title="Dismiss" onclick={() => (workspace.backupError = null)}>×</button>
		</p>
	{/if}
	{#if updates.available && settings.updates === 'ask' && !updateDismissed}
		<p class="notice" role="status">
			<span>New version available.</span>
			<button class="link" disabled={updates.busy} onclick={() => void updates.apply()}>Update</button>
			<button class="dismiss" aria-label="Dismiss" title="Dismiss" onclick={() => (updateDismissed = true)}>×</button>
		</p>
	{/if}
	{#each notices.list as n (n.id)}
		<p class="notice" class:error={n.error} role={n.error ? 'alert' : 'status'}>
			<span>{n.text}</span>
			{#if n.undo && workspace.undoLabel}<button class="link" onclick={undo}>Undo</button>{/if}
			<button class="dismiss" aria-label="Dismiss" title="Dismiss" onclick={() => notices.dismiss(n.id)}>×</button>
		</p>
	{/each}
</div>


{#if settingsOpen}
	<SettingsDialog
		{workspace}
		{sync}
		{busy}
		onimport={() => {
			settingsOpen = false;
			importFile();
		}}
		onexport={() => {
			settingsOpen = false;
			exportFile();
		}}
		onundoimport={() => {
			settingsOpen = false;
			undoImport();
		}}
		onclose={() => (settingsOpen = false)}
	/>
{/if}

{#if learning}
	<Modal title={techniqueById(learning).name} closeButton onclose={() => (learning = null)}>
		<TechniqueCard id={learning} heading={false} />
	</Modal>
{/if}

{#if candidate}
	<ImportDialog {candidate} onapply={applyImport} onclose={closeDialog} />
{/if}

<style>
	header {
		position: sticky;
		top: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas: 'title tools';
		column-gap: 1.25rem;
		gap: 0.5rem;
		align-items: center;
		padding: max(0.75rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) 0.75rem max(1rem, env(safe-area-inset-left));
		background: var(--surface);
		border-bottom: 1px solid var(--border);
		z-index: 1;
	}
	.title {
		grid-area: title;
		display: flex;
		align-items: baseline;
		gap: 0.75rem;
		min-width: 0;
	}
	h1 {
		margin: 0;
		font-size: 1.25rem;
	}
	h1 a {
		color: inherit;
		text-decoration: none;
	}
	.tools {
		grid-area: tools;
		justify-self: end;
		display: flex;
		gap: 0.4rem;
		align-items: center;
	}
	main {
		margin: 0 auto;
		padding: 0 env(safe-area-inset-right) max(1rem, env(safe-area-inset-bottom)) env(safe-area-inset-left);
	}
	.tab {
		border: none;
		border-radius: 0.5rem;
		background: none;
		color: var(--muted);
		min-height: var(--tap);
	}
	.tab.icon {
		min-width: var(--tap);
		display: grid;
		place-items: center;
	}
	/* (framed, so it's clear they can be clicked or tapped) */
	.tools .tab.icon {
		border: 1px solid var(--control-border);
		padding: 0;
	}
	@media (hover: hover) {
		.tools .tab.icon:hover {
			border-color: var(--accent);
			color: var(--text);
		}
	}
	.tab :global(svg) {
		width: 1.15rem;
		height: 1.15rem;
	}
	.link {
		border: none;
		background: none;
		color: var(--accent);
		font-weight: 600;
		min-height: 0;
		padding: 0 0.4rem;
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
	.notices {
		position: fixed;
		z-index: 10;
		left: 50%;
		bottom: max(1rem, env(safe-area-inset-bottom));
		transform: translateX(-50%);
		width: min(36rem, calc(100vw - 1.5rem));
		display: grid;
		gap: 0.5rem;
		/* only the messages take clicks, not the space between them */
		pointer-events: none;
	}
	.notices .notice {
		pointer-events: auto;
		margin: 0;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 0.5rem 0.5rem 0.9rem;
		background: var(--surface);
		border: 1px solid var(--border);
		box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.18);
	}
	.notices .notice > span {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.notices .notice.error {
		border-color: var(--negative);
		background: var(--surface);
	}
	.dismiss {
		flex: none;
		min-height: 0;
		min-width: var(--tap);
		align-self: stretch;
		padding: 0 0.5rem;
		border: none;
		background: none;
		color: var(--muted);
		font-size: 1.2rem;
		line-height: 1.5;
	}
</style>
