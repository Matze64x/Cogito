<!-- How to play Links: the rules and a few tips (no lessons: it's the light game). -->
<script lang="ts">
	import type { CogitoData } from '../../core';
	import { gameInfo, type GameKind } from '../../games/catalog';
	import { LINKS_RULES, LINKS_TIPS } from '../../games/links/guide';
	import PageBar from '../ui/PageBar.svelte';

	let { kind, onexit }: { data: CogitoData; kind: GameKind; onexit: () => void; onlesson: (lesson: string) => void } = $props();
</script>

<div class="learn">
	<PageBar title={`${gameInfo(kind).name}: how to play`} backLabel="Back to the menu" onback={onexit} />
	<section>
		<h3>How to play</h3>
		{#each LINKS_RULES as p, i (i)}<p>{p}</p>{/each}
	</section>
	<section>
		<h3>Tips</h3>
		{#each LINKS_TIPS as tip (tip.title)}
			<p><strong>{tip.title}.</strong> {tip.text}</p>
		{/each}
		<p class="muted">Stuck in a game? A hint shows one line, a bit at a time.</p>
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
