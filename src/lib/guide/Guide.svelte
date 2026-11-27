<!-- How to play a game, and every technique it uses, easiest first, grouped by level. -->
<script lang="ts">
	import { gameInfo, LEVEL_NAMES, type GameKind } from '../../games/catalog';
	import { KILLER_RULES, SUDOKU_RULES } from '../../games/sudoku/guide';
	import { LEVELS } from '../../games/sudoku/generator';
	import { techniquesFor } from '../../games/sudoku/techniques';
	import TechniqueCard from './TechniqueCard.svelte';

	let { kind, onexit }: { kind: GameKind; onexit: () => void } = $props();
	const killer = $derived(kind === 'killer');
	const techniques = $derived(techniquesFor(killer));
	const rules = $derived(killer ? KILLER_RULES : SUDOKU_RULES);
	const groups = $derived(LEVELS.map((level, i) => ({ level, list: techniques.filter((t) => t.tier === i + 1) })).filter((g) => g.list.length));
</script>

<div class="guide">
	<div class="bar">
		<button class="back" aria-label="Back to the menu" title="Back to the menu" onclick={onexit}>‹</button>
		<h2>{gameInfo(kind).name}: how to play</h2>
	</div>
	<section>
		{#each rules as p, i (i)}<p>{p}</p>{/each}
		<p class="muted">Stuck? Ask for a hint: it names the technique and where to look first, so you can find the step yourself. Each technique is explained below.</p>
	</section>
	{#each groups as group (group.level)}
		<h2 class="level">{LEVEL_NAMES[group.level]}</h2>
		{#each group.list as t (t.id)}
			<section class="card"><TechniqueCard id={t.id} /></section>
		{/each}
	{/each}
</div>

<style>
	.guide {
		max-width: 44rem;
		margin: 0 auto;
		padding: 0.5rem max(1rem, env(safe-area-inset-left)) 2rem;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.bar h2 {
		margin: 0;
		font-size: 1.2rem;
	}
	.back {
		border: none;
		background: none;
		font-size: 1.8rem;
		line-height: 1;
		padding: 0 0.4rem;
		min-width: var(--tap);
	}
	.level {
		font-size: 1rem;
		color: var(--muted);
		margin: 1.5rem 0 0.5rem;
	}
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		padding: 0.75rem 1rem;
		margin-bottom: 0.75rem;
	}
	.muted {
		color: var(--muted);
	}
</style>
