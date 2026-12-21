<!-- How to play a game without lessons (the light games): its rules and a few tips. -->
<script lang="ts">
	import { PageBar } from 'keel/ui';
	import type { CogitoData } from '../core';
	import { gameInfo, type GameKind } from '../games/catalog';
	import { LINKS_RULES, LINKS_TIPS, TRAIL_RULES, TRAIL_TIPS } from '../games/links/guide';
	import { SLIDE_RULES, SLIDE_TIPS } from '../games/slide/guide';
	import { BRIDGES_RULES, BRIDGES_TIPS } from '../games/bridges/guide';
	import { MINES_RULES, MINES_TIPS } from '../games/mines/guide';
	import { LIGHTS_RULES, LIGHTS_TIPS } from '../games/lights/guide';
	import { PAIRS_RULES, PAIRS_TIPS } from '../games/pairs/guide';
	import { STACKS_RULES, STACKS_TIPS } from '../games/stacks/guide';
	import { FORKS_RULES, FORKS_TIPS } from '../games/forks/guide';

	let { kind, onexit }: { data: CogitoData; kind: GameKind; onexit: () => void; onlesson: (lesson: string) => void } = $props();

	type Tip = { readonly title: string; readonly text: string };
	const GUIDES: Partial<Record<GameKind, { rules: readonly string[]; tips: readonly Tip[] }>> = {
		links: { rules: LINKS_RULES, tips: LINKS_TIPS },
		trail: { rules: TRAIL_RULES, tips: TRAIL_TIPS },
		slide: { rules: SLIDE_RULES, tips: SLIDE_TIPS },
		bridges: { rules: BRIDGES_RULES, tips: BRIDGES_TIPS },
		mines: { rules: MINES_RULES, tips: MINES_TIPS },
		lights: { rules: LIGHTS_RULES, tips: LIGHTS_TIPS },
		pairs: { rules: PAIRS_RULES, tips: PAIRS_TIPS },
		stacks: { rules: STACKS_RULES, tips: STACKS_TIPS },
		forks: { rules: FORKS_RULES, tips: FORKS_TIPS },
	};
	const guide = $derived(GUIDES[kind] ?? { rules: [], tips: [] });
</script>

<div class="learn">
	<PageBar title={`${gameInfo(kind).name}: how to play`} backLabel="Back to the menu" onback={onexit} />
	<section>
		<h3>How to play</h3>
		{#each guide.rules as p, i (i)}<p>{p}</p>{/each}
	</section>
	<section>
		<h3>Tips</h3>
		{#each guide.tips as tip (tip.title)}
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
