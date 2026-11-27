<!--
	A hint in three stages, so the player can stop as soon as they see it themselves:
	1. the nudge (technique and where to look), 2. the reasoning with the cells highlighted,
	3. the result, which can be applied. "How to find this" opens the technique in the guide.
-->
<script lang="ts">
	import type { Hint } from '../../games/sudoku/hints';
	import { touchFirst } from '../pointer';

	let {
		hint,
		stage,
		onmore,
		onapply,
		onlearn,
		onclose,
	}: {
		hint: Hint;
		stage: 1 | 2 | 3;
		onmore: () => void;
		onapply: () => void;
		onlearn: () => void;
		onclose: () => void;
	} = $props();
</script>

<section class="hint" aria-label="Hint" aria-live="polite">
	<header>
		<h2>{hint.title}</h2>
		<button class="close" aria-label="Close the hint" title="Close (Esc)" onclick={onclose}>×</button>
	</header>
	<p>{hint.nudge}</p>
	{#if stage >= 2}<p>{hint.explanation}</p>{/if}
	{#if stage >= 2 && hint.tip}<p class="tip">{hint.tip}</p>{/if}
	{#if stage >= 3}<p class="result">{hint.result}</p>{/if}
	<div class="buttons">
		{#if hint.technique}<button class="link" onclick={onlearn}>How to find this yourself</button>{/if}
		<span class="spacer"></span>
		{#if stage < 3}
			<button onclick={onmore}>{stage === 1 ? 'Show me' : 'Show the result'}{#if !touchFirst}<kbd>H</kbd>{/if}</button>
		{:else}
			<button class="primary" onclick={onapply}>Apply{#if !touchFirst}<kbd>H</kbd>{/if}</button>
		{/if}
	</div>
</section>

<style>
	.hint {
		border: 1px solid var(--accent);
		border-radius: 0.75rem;
		background: var(--surface);
		padding: 0.6rem 0.9rem 0.75rem;
	}
	header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	h2 {
		flex: 1;
		margin: 0;
		font-size: 1rem;
		color: var(--accent);
	}
	p {
		margin: 0.4rem 0 0;
	}
	.tip {
		color: var(--muted);
		font-size: 0.9rem;
	}
	.result {
		font-weight: 600;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.6rem;
	}
	.spacer {
		flex: 1;
	}
	.close {
		border: none;
		background: none;
		color: var(--muted);
		font-size: 1.3rem;
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0;
	}
	.link {
		border: none;
		background: none;
		color: var(--accent);
		padding: 0;
		min-height: var(--tap);
		text-align: left;
	}
	kbd {
		margin-left: 0.4rem;
	}
</style>
