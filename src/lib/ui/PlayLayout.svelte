<!--
	The screen of a game or lesson, fitting the viewport without scrolling: a bar on top, the board
	(the largest square left, top-aligned, at least 60% of the height) and the controls under it, or
	side by side when there's room. A swipe on the board can't scroll the page and nothing jumps.
	Below a minimum height (a phone held sideways) the page scrolls after all.

	In the controls, a panel with class `scroll` (and the hint panel, `.hint`) scrolls inside itself
	when there's too little room; everything else keeps its size. `.tools` is the row of tool icons.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { top, board, controls }: { top: Snippet; board: Snippet; controls: Snippet } = $props();
</script>

<div class="screen">
	<div class="top">{@render top()}</div>
	<div class="play">
		<div class="board-area">{@render board()}</div>
		<div class="controls">{@render controls()}</div>
	</div>
</div>

<style>
	/*
	 * (nothing to select: on iOS a long press, e.g. holding a digit to lock it, would select text or
	 * open Look Up, and the next tap only cleared that instead of filling a cell)
	 */
	.screen {
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		display: flex;
		flex-direction: column;
		height: calc(100dvh - var(--header-height, 4rem) - max(1rem, env(safe-area-inset-bottom)));
		min-height: 30rem;
		padding: 0.5rem max(0.75rem, env(safe-area-inset-left)) 0;
	}
	.top {
		flex: none;
		width: 100%;
		max-width: 60rem;
		margin: 0 auto 0.5rem;
	}
	.play {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		width: 100%;
		max-width: 36rem;
		margin: 0 auto;
	}
	/* the largest square that fits, at the top (it stays put when a panel opens below) */
	.board-area {
		flex: 1;
		/* (a long panel scrolls in the controls rather than shrinking the board further) */
		min-height: 60%;
		container-type: size;
		display: grid;
		place-items: start center;
	}
	.board-area > :global(svg) {
		width: min(100cqw, 100cqh);
	}
	.controls {
		flex: 0 1 auto;
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.controls > :global(*) {
		flex: none;
	}
	.controls > :global(.hint),
	.controls > :global(.scroll) {
		flex: 0 1 auto;
		min-height: 0;
		overflow-y: auto;
	}
	/* side by side when there's room */
	@media (min-width: 56rem) {
		.play {
			flex-direction: row;
			max-width: 60rem;
			gap: 1.25rem;
		}
		.board-area {
			min-height: 0;
		}
		.controls {
			width: 18rem;
			justify-content: center;
		}
	}
	/* one row of icons, also on a narrow phone */
	.controls :global(.tools) {
		display: flex;
		gap: 0.4rem;
	}
	.controls :global(.tools .tool) {
		flex: 1 1 0;
		min-width: 0;
		padding-inline: 0;
		display: grid;
		place-items: center;
	}
	.controls :global(.tools .tool svg) {
		width: 1.3rem;
		height: 1.3rem;
	}
	.controls :global(.tools .on) {
		background: var(--accent-soft);
		border-color: var(--accent);
		color: var(--accent);
	}
</style>
