<!-- One technique of a game's guide: what it is, why it works, how to spot it. -->
<script lang="ts">
	import type { TechniqueGuide } from '../../games/guide';

	let { id, name, guide, heading = true }: { id: string; name: string; guide: TechniqueGuide; heading?: boolean } = $props();
</script>

<article id={`technique-${id}`}>
	{#if heading}<h3>{name}</h3>{/if}
	<p class="summary">{guide.summary}</p>
	<h4>Why it works</h4>
	{#each guide.why as p, i (i)}<p>{p}</p>{/each}
	<h4>How to find it</h4>
	{#each guide.spot as p, i (i)}<p>{p}</p>{/each}
</article>

<style>
	h3 {
		margin: 0 0 0.25rem;
		font-size: 1.05rem;
	}
	h4 {
		margin: 0.6rem 0 0;
		font-size: 0.85rem;
		color: var(--muted);
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}
	p {
		margin: 0.25rem 0 0;
	}
	.summary {
		font-weight: 600;
	}
</style>
