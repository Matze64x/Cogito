<!-- How to play Links or Trail: the rules and a few tips (no lessons: they're the light games). -->
<script lang="ts">
	import type { CogitoData } from '../../core';
	import { gameInfo, type GameKind } from '../../games/catalog';
	import { LINKS_RULES, LINKS_TIPS, TRAIL_RULES, TRAIL_TIPS } from '../../games/links/guide';
	import PageBar from '../ui/PageBar.svelte';

	let { kind, onexit }: { data: CogitoData; kind: GameKind; onexit: () => void; onlesson: (lesson: string) => void } = $props();
	const rules = $derived(kind === 'trail' ? TRAIL_RULES : LINKS_RULES);
	const tips = $derived(kind === 'trail' ? TRAIL_TIPS : LINKS_TIPS);
</script>

<div class="learn">
	<PageBar title={`${gameInfo(kind).name}: how to play`} backLabel="Back to the menu" onback={onexit} />
	<section>
		<h3>How to play</h3>
		{#each rules as p, i (i)}<p>{p}</p>{/each}
	</section>
	<section>
		<h3>Tips</h3>
		{#each tips as tip (tip.title)}
			<p><strong>{tip.title}.</strong> {tip.text}</p>
		{/each}
		<p class="muted">Stuck in a game? A hint shows the way, a bit at a time.</p>
	</section>
</div>

<style>
	.learn {
		max-width: 44rem;
		margin: 0 auto;
		padding: 0.5rem max(1rem, env(safe-area-inset-left)) 2rem;
	}
	h3 {
		margin: 1rem 0 0.25rem;
	}
	p {
		margin: 0.4rem 0 0;
	}
</style>
