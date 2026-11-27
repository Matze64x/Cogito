<!-- The menu: each game with its current game to continue, new games by level, the guide, and stats. -->
<script lang="ts">
	import { currentGame, type Game } from '../core';
	import { GAMES, LEVEL_NAMES, type GameKind, type Level } from '../games/catalog';
	import { formatDuration } from './display';
	import type { Workspace } from './workspace.svelte';

	let {
		workspace,
		starting,
		onplay,
		onnew,
		onguide,
	}: {
		workspace: Workspace;
		/** The game being prepared (its puzzle is being made), if any */
		starting: { kind: GameKind; level: Level } | null;
		onplay: (game: Game) => void;
		onnew: (kind: GameKind, level: Level) => void;
		onguide: (kind: GameKind) => void;
	} = $props();

	/** "3 solved (1 without hints) · Easy best 5:12 · Hard best 21:40" */
	function summary(levels: readonly Level[], s: ReturnType<typeof stats>): string {
		const best = levels.filter((l) => s.best.has(l)).map((l) => `${LEVEL_NAMES[l]} best ${formatDuration(s.best.get(l)!)}`);
		return [`${s.solved} solved${s.clean ? ` (${s.clean} without hints)` : ''}`, ...best].join(' · ');
	}

	function stats(kind: GameKind) {
		const solved = workspace.data.games.filter((g) => g.kind === kind && g.finished !== null);
		const best = new Map<Level, number>();
		for (const g of solved) best.set(g.level, Math.min(best.get(g.level) ?? Infinity, g.elapsed));
		return { solved: solved.length, clean: solved.filter((g) => g.hints === 0).length, best };
	}
</script>

<div class="home">
	{#each GAMES as info (info.kind)}
		{@const current = currentGame(workspace.data, info.kind)}
		{@const s = stats(info.kind)}
		<section class="card" aria-label={info.name}>
			<h2>{info.name}</h2>
			<p class="muted">{info.tagline}</p>
			{#if current}
				<button class="primary continue" onclick={() => onplay(current)}>
					Continue · {LEVEL_NAMES[current.level]} · {formatDuration(current.elapsed)}
				</button>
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
				<button class="link" onclick={() => onguide(info.kind)}>How to play & techniques</button>
				{#if s.solved}
					<span class="muted stats">{summary(info.levels, s)}</span>
				{/if}
			</div>
		</section>
	{/each}
</div>

<style>
	.home {
		display: grid;
		gap: 1rem;
		max-width: 44rem;
		margin: 0 auto;
		padding: 1rem max(1rem, env(safe-area-inset-left)) 2rem;
	}
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		padding: 1rem;
		display: grid;
		gap: 0.6rem;
	}
	h2 {
		margin: 0;
		font-size: 1.3rem;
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
