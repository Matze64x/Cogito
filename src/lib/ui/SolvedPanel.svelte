<!--
	The panel a solved game shows in place of its tools: the points (or, after a replay, that they
	counted already), an optional line (e.g. moves against the fewest possible), and Play again
	(the same puzzle from the start, user 2026-11-29: to find a better way), Menu and New game.
-->
<script lang="ts">
	import { plural } from '../display';

	let {
		points,
		replay = false,
		detail = null,
		starting,
		onagain,
		onexit,
		onnew,
	}: {
		points: number;
		/** Solved again after Play again: nothing new counts */
		replay?: boolean;
		detail?: string | null;
		starting: boolean;
		onagain: () => void;
		onexit: () => void;
		onnew: () => void;
	} = $props();
</script>

<section class="solved" aria-live="polite">
	<h3>{replay ? 'Solved again!' : 'Solved!'}</h3>
	{#if replay}
		<p class="muted">Its {plural(points, 'point')} counted the first time.</p>
	{:else}
		<p class="points">+{plural(points, 'point')}</p>
	{/if}
	{#if detail}<p class="muted">{detail}</p>{/if}
	<div class="buttons">
		<button onclick={onagain}>Play again</button>
		<span class="spacer"></span>
		<button onclick={onexit}>Menu</button>
		<button class="primary" disabled={starting} onclick={onnew}>{starting ? 'Making…' : 'New game'}</button>
	</div>
</section>

<style>
	.solved {
		border: 1px solid var(--positive);
		border-radius: 0.75rem;
		padding: 0.75rem 1rem;
	}
	h3 {
		margin: 0;
		color: var(--positive);
	}
	p {
		margin: 0.25rem 0 0;
	}
	.points {
		font-size: 1.6rem;
		font-weight: 700;
		color: var(--accent);
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
		margin-top: 1rem;
	}
	.spacer {
		flex: 1;
	}
</style>
