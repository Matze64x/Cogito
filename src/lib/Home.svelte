<!--
	The menu: a random game worth the points picked, then each game with its current game to continue,
	new games by level (shown by their points), its lessons, settings and stats.
-->
<script lang="ts">
	import { currentGame, isLessonDone, statistics, type Game } from '../core';
	import { clock } from './clock.svelte';
	import { GAMES, levelPoints, POINT_VALUES, randomChoice, type GameKind, type Level } from '../games/catalog';
	import { levelText } from './display';
	import GameSettingsDialog from './GameSettingsDialog.svelte';
	import GearIcon from './ui/GearIcon.svelte';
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

	/** The points a random game may be worth (remembered on this device only: a convenience) */
	const PICKED_KEY = 'cogito-random-points';
	let picked = $state.raw<readonly number[]>(storedPicks());
	/** Whether the game being made was the random one (its button then says so) */
	let rolled = $state(false);

	function storedPicks(): readonly number[] {
		try {
			const stored: unknown = JSON.parse(localStorage.getItem(PICKED_KEY) ?? 'null');
			if (Array.isArray(stored)) {
				const known = POINT_VALUES.filter((v) => stored.includes(v));
				if (known.length) return known;
			}
		} catch {
			// (no storage, or something else in it: start with every value)
		}
		return POINT_VALUES;
	}

	function togglePick(value: number) {
		picked = picked.includes(value) ? picked.filter((v) => v !== value) : POINT_VALUES.filter((v) => v === value || picked.includes(v));
		try {
			localStorage.setItem(PICKED_KEY, JSON.stringify(picked));
		} catch {
			// (not remembered then)
		}
	}

	function playRandom() {
		const choice = randomChoice(picked);
		if (!choice) return;
		rolled = true;
		onnew(choice.kind, choice.level);
	}

	function playLevel(kind: GameKind, level: Level) {
		rolled = false;
		onnew(kind, level);
	}

	/** "1 pt", "4 pts": short enough for every level to fit on one line on a phone */
	const short = (points: number) => `${points} ${points === 1 ? 'pt' : 'pts'}`;

	/** "12 solved, 5 without hints" */
	function solvedText(kind: GameKind): string | null {
		const solved = workspace.data.games.filter((g) => g.kind === kind && g.finished !== null);
		if (!solved.length) return null;
		const clean = solved.filter((g) => g.hints === 0).length;
		return `${solved.length} solved${clean ? `, ${clean} without hints` : ''}`;
	}
</script>

<div class="home">
	<button class="summary" onclick={onstats}>
		<span><b>{stats.today}</b> {stats.today === 1 ? 'point' : 'points'} today</span>
		<span class="muted">{stats.streak > 1 ? `${stats.streak} days in a row · ` : ''}{stats.week} this week</span>
		<span class="go">Statistics ›</span>
	</button>
	<section class="card" aria-label="Random game">
		<h2>Random game</h2>
		<p class="muted">Any game, at a level worth the points you pick: the more points, the longer it takes.</p>
		<div class="levels" role="group" aria-label="Points for a random game" style:--count={POINT_VALUES.length}>
			<span class="muted label">Worth</span>
			{#each POINT_VALUES as value (value)}
				<button class="pick" aria-pressed={picked.includes(value)} aria-label={`${value} ${value === 1 ? 'point' : 'points'}`} onclick={() => togglePick(value)}>{short(value)}</button>
			{/each}
		</div>
		<button class="primary start" disabled={starting !== null || !picked.length} onclick={playRandom}>{starting && rolled ? 'Making…' : 'Play a random game'}</button>
	</section>
	{#each GAMES as info (info.kind)}
		{@const current = currentGame(workspace.data, info.kind)}
		{@const learned = info.lessons.filter((l) => isLessonDone(workspace.data, info.kind, l)).length}
		{@const solved = solvedText(info.kind)}
		<section class="card" aria-label={info.name}>
			<div class="head">
				<h2>{info.name}</h2>
				<button class="icon" aria-label={`${info.name} settings`} title={`${info.name} settings`} onclick={() => (settingsFor = info.kind)}><GearIcon /></button>
			</div>
			<p class="muted">{info.tagline}</p>
			{#if current}
				<button class="primary continue" disabled={starting !== null} onclick={() => onplay(current)}>Continue · {levelText(current.kind, current.level)}</button>
			{/if}
			<div class="levels" role="group" aria-label={`New ${info.name}`} style:--count={info.levels.length}>
				<span class="muted label">New</span>
				{#each info.levels as level (level)}
					{@const making = starting?.kind === info.kind && starting.level === level}
					<button disabled={starting !== null} aria-busy={making} aria-label={`New ${info.name}, ${levelText(info.kind, level)}`} onclick={() => playLevel(info.kind, level)}>
						{making ? '…' : short(levelPoints(info.kind, level))}
					</button>
				{/each}
			</div>
			<div class="foot">
				<button class="link" onclick={() => onlearn(info.kind)}>Learn · {learned} / {info.lessons.length} lessons</button>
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
	.continue,
	.start {
		justify-self: start;
	}
	/* every level on one line, however narrow the phone: equal columns after the label */
	.levels {
		display: grid;
		grid-template-columns: auto repeat(var(--count), minmax(0, 1fr));
		align-items: center;
		gap: 0.4rem;
	}
	.levels button {
		padding-inline: 0.25rem;
		white-space: nowrap;
	}
	.label {
		margin-right: 0.25rem;
	}
	.pick {
		color: var(--muted);
	}
	.pick[aria-pressed='true'] {
		background: var(--accent-soft);
		border-color: var(--accent);
		color: var(--text);
		font-weight: 600;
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
