<!--
	A small picture of each game (and of the random game: a die), so the menu can be scanned without
	reading. Lines in the text colour, the telling detail in the accent; sized by the surrounding CSS.
-->
<script lang="ts">
	import type { GameKind } from '../../games/catalog';

	let { kind }: { kind: GameKind | 'random' } = $props();
</script>

<svg class="game-icon" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
	{#if kind === 'sudoku'}
		<!-- a 3×3 box: one cell holds a digit (within its cell) -->
		<rect x="3" y="3" width="26" height="26" rx="3" stroke-width="2.2" />
		<path d="M11.67 3v26M20.33 3v26M3 11.67h26M3 20.33h26" opacity="0.4" />
		<rect x="12.67" y="12.67" width="6.67" height="6.67" rx="1" class="accent-fill" stroke="none" />
		<text x="16" y="16.3" class="digit">7</text>
	{:else if kind === 'killer'}
		<!-- a 3×3 box with a dashed cage over three cells, inside their borders -->
		<rect x="3" y="3" width="26" height="26" rx="3" stroke-width="2.2" />
		<path d="M11.67 3v26M20.33 3v26M3 11.67h26M3 20.33h26" opacity="0.4" />
		<path d="M5.4 5.4H18.4V9.9H9.9V18.4H5.4Z" class="accent" stroke-dasharray="2.2 1.6" stroke-width="1.8" />
	{:else if kind === 'nonogram'}
		<!-- clues and a picture of filled cells -->
		<path d="M14.5 2.5v4M20.5 2.5v4M26.5 2.5v4M2.5 14.5h4M2.5 20.5h4M2.5 26.5h4" stroke-width="2" opacity="0.6" />
		<rect x="11.5" y="11.5" width="18" height="18" rx="1.5" stroke-width="2" />
		<rect x="17.5" y="13" width="6" height="4.5" class="accent-fill" stroke="none" />
		<rect x="13" y="18.25" width="15" height="4.5" class="accent-fill" stroke="none" />
		<rect x="17.5" y="23.5" width="6" height="4.5" class="accent-fill" stroke="none" />
	{:else}
		<!-- a die -->
		<rect x="4" y="4" width="24" height="24" rx="5" stroke-width="2.2" />
		<circle cx="11" cy="11" r="2.1" class="accent-fill" stroke="none" />
		<circle cx="16" cy="16" r="2.1" class="accent-fill" stroke="none" />
		<circle cx="21" cy="21" r="2.1" class="accent-fill" stroke="none" />
	{/if}
</svg>

<style>
	.game-icon {
		display: block;
		flex: none;
		color: var(--text);
	}
	.accent {
		stroke: var(--accent);
	}
	.accent-fill {
		fill: var(--accent);
	}
	text {
		stroke: none;
		fill: var(--accent);
		font-weight: 700;
		dominant-baseline: central;
	}
	.digit {
		font-size: 6.4px;
		text-anchor: middle;
		fill: var(--accent-text);
	}
</style>
