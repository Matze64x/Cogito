<!-- The menu: each game with its current game to continue, new games by level, its lessons, settings and stats. -->
<script lang="ts">
	import { currentGame, isLessonDone, statistics, type Game } from '../core';
	import { clock } from './clock.svelte';
	import { GAMES, LEVEL_NAMES, type GameKind, type Level } from '../games/catalog';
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
				<button class="primary continue" onclick={() => onplay(current)}>Continue · {LEVEL_NAMES[current.level]}</button>
			{/if}
			<div class="levels" role="group" aria-label={`New ${info.name}`}>
				<span class="muted label">New game</span>
				{#each info.levels as level (level)}
					<button disabled={starting !== null} aria-label={`New ${info.name}, ${LEVEL_NAMES[level]}`} onclick={() => onnew(info.kind, level)}>
						{starting?.kind === info.kind && starting.level === level ? 'Making…' : LEVEL_NAMES[level]}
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
	.muted {
		color: var(--muted);
	}
	.continue {
		justify-self: start;
	}
	.levels {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}
	.label {
		margin-right: 0.25rem;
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
