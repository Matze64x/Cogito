<!--
	The menu: a random game worth the points picked, then each game with its current game to continue,
	a new game at the points picked on its wheel, its lessons, settings and stats.
-->
<script lang="ts">
	import { currentGame, isLessonDone, statistics, type Game } from '../core';
	import { clock } from './clock.svelte';
	import { ALL_LEVELS, GAMES, randomChoice, type GameKind, type Level } from '../games/catalog';
	import { levelText } from './display';
	import GameSettingsDialog from './GameSettingsDialog.svelte';
	import GameIcon from './ui/GameIcon.svelte';
	import GearIcon from './ui/GearIcon.svelte';
	import LevelWheel from './ui/LevelWheel.svelte';
	import ToolIcon from './ui/ToolIcon.svelte';
	import type { Workspace } from './workspace.svelte';

	let {
		workspace,
		starting,
		onplay,
		onnew,
		onlearn,
		onstats,
	}: {
		workspace: Workspace;
		/** The game being prepared (its puzzle is being made), if any */
		starting: { kind: GameKind; level: Level } | null;
		onplay: (game: Game) => void;
		onnew: (kind: GameKind, level: Level) => void;
		onlearn: (kind: GameKind) => void;
		onstats: () => void;
	} = $props();

	const stats = $derived(statistics(workspace.data, clock.today, 1));

	let settingsFor = $state<GameKind | null>(null);

	/**
	 * The level each wheel is at (per game, and 'random'), remembered on this device only: a
	 * convenience. Turning a wheel never starts a game: only its button does.
	 */
	const LEVELS_KEY = 'cogito-menu-levels';
	type WheelKey = GameKind | 'random';
	let chosen = $state.raw<Partial<Record<WheelKey, Level>>>(storedLevels());
	/** Whether the game being made was the random one (its button then says so) */
	let rolled = $state(false);

	function storedLevels(): Partial<Record<WheelKey, Level>> {
		try {
			const stored: unknown = JSON.parse(localStorage.getItem(LEVELS_KEY) ?? '{}');
			if (stored && typeof stored === 'object') return stored as Partial<Record<WheelKey, Level>>;
		} catch {
			// (no storage, or something else in it: the wheels start at the lowest level)
		}
		return {};
	}

	/** A wheel's level: the remembered one if still offered, else the lowest */
	function levelOf(key: WheelKey, offered: readonly Level[]): Level {
		const level = chosen[key];
		return level !== undefined && offered.includes(level) ? level : offered[0]!;
	}

	function choose(key: WheelKey, level: Level) {
		chosen = { ...chosen, [key]: level };
		try {
			localStorage.setItem(LEVELS_KEY, JSON.stringify(chosen));
		} catch {
			// (not remembered then)
		}
	}

	function playRandom() {
		const choice = randomChoice(levelOf('random', ALL_LEVELS));
		if (!choice) return;
		rolled = true;
		onnew(choice.kind, choice.level);
	}

	function playLevel(kind: GameKind, level: Level) {
		rolled = false;
		onnew(kind, level);
	}

	/** "12 solved" (hints aren't counted against anyone: using them is the player's choice) */
	function solvedText(kind: GameKind): string | null {
		const solved = workspace.data.games.filter((g) => g.kind === kind && g.finished !== null).length;
		return solved ? `${solved} solved` : null;
	}
</script>

<div class="home">
	<button class="summary" onclick={onstats}>
		<span><b>{stats.today}</b> {stats.today === 1 ? 'point' : 'points'} today</span>
		<span class="muted">{stats.streak > 1 ? `${stats.streak} days in a row · ` : ''}{stats.week} this week</span>
		<span class="go">Statistics ›</span>
	</button>
	<section class="card" aria-label="Random game">
		<h2><GameIcon kind="random" />Random game</h2>
		<p class="muted">Any game, at the points you pick: the more points, the longer it takes.</p>
		<div class="new">
			<LevelWheel levels={ALL_LEVELS} value={levelOf('random', ALL_LEVELS)} label="Points for a random game" onchange={(l) => choose('random', l)} />
			<button class="primary play" aria-label="Play" title="Play a random game" disabled={starting !== null} onclick={playRandom}>{#if starting && rolled}…{:else}<ToolIcon name="play" />{/if}</button>
		</div>
	</section>
	{#each GAMES as info (info.kind)}
		{@const current = currentGame(workspace.data, info.kind)}
		{@const learned = info.lessons.filter((l) => isLessonDone(workspace.data, info.kind, l)).length}
		{@const solved = solvedText(info.kind)}
		{@const level = levelOf(info.kind, info.levels)}
		<section class="card" aria-label={info.name}>
			<div class="head">
				<h2><GameIcon kind={info.kind} />{info.name}</h2>
				<button class="icon" aria-label={`${info.name} settings`} title={`${info.name} settings`} onclick={() => (settingsFor = info.kind)}><GearIcon /></button>
			</div>
			<p class="muted">{info.tagline}</p>
			{#if current}
				<button class="primary continue" disabled={starting !== null} onclick={() => onplay(current)}>Continue · {levelText(current.level)}</button>
			{/if}
			<div class="new">
				<LevelWheel levels={info.levels} value={level} label={`${info.name} difficulty`} onchange={(l) => choose(info.kind, l)} />
				<button disabled={starting !== null} aria-label={`New ${info.name}, ${levelText(level)}`} onclick={() => playLevel(info.kind, level)}>
					{starting?.kind === info.kind && !rolled ? '…' : 'New'}
				</button>
			</div>
			<div class="foot">
				<button class="link" onclick={() => onlearn(info.kind)}>{info.lessons.length ? `Learn · ${learned} / ${info.lessons.length} lessons` : 'How to play'}</button>
				{#if solved}<span class="muted stats">{solved}</span>{/if}
			</div>
		</section>
	{/each}
</div>

{#if settingsFor}
	<GameSettingsDialog {workspace} kind={settingsFor} onclose={() => (settingsFor = null)} />
{/if}

<style>
	.home {
		display: grid;
		gap: 1rem;
		max-width: 44rem;
		margin: 0 auto;
		padding: 1rem max(1rem, env(safe-area-inset-left)) 2rem;
	}
	.summary {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 0.75rem;
		text-align: left;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		padding: 0.75rem 1rem;
	}
	.summary b {
		color: var(--accent);
		font-size: 1.3rem;
	}
	.summary .go {
		margin-left: auto;
		color: var(--accent);
	}
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		padding: 1rem;
		display: grid;
		gap: 0.6rem;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		margin: 0;
		font-size: 1.3rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	h2 :global(.game-icon) {
		width: 2.5rem;
		height: 2.5rem;
	}
	.icon {
		border: none;
		background: none;
		color: var(--muted);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0;
		display: grid;
		place-items: center;
	}
	.icon :global(svg) {
		width: 1.2rem;
		height: 1.2rem;
	}
	p {
		margin: 0;
	}
	.continue {
		justify-self: start;
	}
	/* the wheel takes the room the button leaves: always one line */
	.new {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.75rem;
	}
	/* (one width for every card's button: the wheels line up) */
	.new button {
		min-width: 4.5rem;
	}
	.play {
		display: grid;
		place-items: center;
	}
	.play :global(svg) {
		width: 1.3rem;
		height: 1.3rem;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem;
		align-items: center;
	}
	.link {
		border: none;
		background: none;
		color: var(--accent);
		padding: 0;
		min-height: var(--tap);
	}
	.stats {
		font-size: 0.85rem;
	}
</style>
