<!--
	A small picture of each game (and of the random game: a die), so the menu can be scanned without
	reading. Lines in the text color, the telling detail in the accent; sized by the surrounding CSS.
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
		<!-- (a drawn 7: text would sit wherever the font puts its baseline) -->
		<path d="M14.25 14.3h3.5l-2.2 3.5" class="on-accent" stroke-width="1.3" />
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
	{:else if kind === 'links'}
		<!-- two pairs of dots, joined by lines that bend around each other -->
		<rect x="3" y="3" width="26" height="26" rx="3" stroke-width="2.2" />
		<path d="M9 9.5H22.5V16" class="accent" stroke-width="3" />
		<circle cx="9" cy="9.5" r="3" class="accent-fill" stroke="none" />
		<circle cx="22.5" cy="16" r="3" class="accent-fill" stroke="none" />
		<path d="M9 16V22.5H22.5" stroke-width="3" opacity="0.75" />
		<circle cx="9" cy="16" r="3" fill="currentColor" stroke="none" opacity="0.75" />
		<circle cx="22.5" cy="22.5" r="3" fill="currentColor" stroke="none" opacity="0.75" />
	{:else if kind === 'trail'}
		<!-- a wall between two dots: the one line winds round it -->
		<rect x="3" y="3" width="26" height="26" rx="3" stroke-width="2.2" />
		<path d="M16 3v14" stroke-width="2.4" />
		<path d="M9.5 9.5V22.5H22.5V9.5" class="accent" stroke-width="3" />
		<circle cx="9.5" cy="9.5" r="3" class="accent-fill" stroke="none" />
		<circle cx="22.5" cy="9.5" r="3" class="accent-fill" stroke="none" />
	{:else if kind === 'slide'}
		<!-- blocks in a frame, the marked one heading for the gap on the right -->
		<path d="M29 12.5V3H3v26h26v-7.5" stroke-width="2.2" />
		<rect x="7" y="14" width="12" height="6" rx="1.5" class="accent-fill" stroke="none" />
		<rect x="21" y="6" width="5" height="11" rx="1.5" fill="currentColor" stroke="none" opacity="0.55" />
		<rect x="6" y="23" width="13" height="3.5" rx="1.2" fill="currentColor" stroke="none" opacity="0.55" />
		<path d="M27 15l3 2-3 2" class="accent" stroke-width="1.8" />
	{:else if kind === 'bridges'}
		<!-- three islands, a double and a single bridge -->
		<path d="M12.5 7.5H20.5M12.5 11.5H20.5" stroke-width="2" />
		<path d="M24.5 13.5V19.5" class="accent" stroke-width="2.4" />
		<circle cx="8" cy="9.5" r="5" stroke-width="2" />
		<circle cx="24.5" cy="9.5" r="4.5" class="accent" stroke-width="2.4" />
		<circle cx="24.5" cy="24" r="4.5" class="accent" stroke-width="2.4" />
		<circle cx="8" cy="24" r="4.5" stroke-width="2" opacity="0.55" />
	{:else if kind === 'mines'}
		<!-- a few cells: a number, a flag, hidden ones -->
		<rect x="3" y="3" width="12" height="12" rx="2.5" stroke-width="2" />
		<path d="M8 6.5h2.2V12" stroke-width="2" class="accent" />
		<rect x="17" y="3" width="12" height="12" rx="2.5" fill="currentColor" stroke="none" opacity="0.35" />
		<rect x="3" y="17" width="12" height="12" rx="2.5" fill="currentColor" stroke="none" opacity="0.35" />
		<rect x="17" y="17" width="12" height="12" rx="2.5" fill="currentColor" stroke="none" opacity="0.35" />
		<path d="M21 27V19.5" stroke-width="1.8" />
		<path d="M21 19.5l5.5 2.2L21 24z" class="accent-fill accent" stroke-width="1.2" />
	{:else if kind === 'lights'}
		<!-- a 3×3 of lights: a plus of them on -->
		{#each [0, 1, 2] as row (row)}
			{#each [0, 1, 2] as col (col)}
				<rect x={3.5 + col * 8.5} y={3.5 + row * 8.5} width="7.5" height="7.5" rx="2" class:accent-fill={row === 1 || col === 1} stroke-width="1.6" class:lit-off={row !== 1 && col !== 1} />
			{/each}
		{/each}
	{:else if kind === 'pairs'}
		<!-- two cards turned: the same symbol; two face down -->
		<rect x="3" y="3" width="12" height="12" rx="2.5" stroke-width="2" />
		<rect x="17" y="17" width="12" height="12" rx="2.5" stroke-width="2" />
		<path d="M9 5.8L11.8 11.2H6.2Z" class="accent-fill" stroke="none" />
		<path d="M23 19.8L25.8 25.2H20.2Z" class="accent-fill" stroke="none" />
		<rect x="17" y="3" width="12" height="12" rx="2.5" fill="currentColor" stroke="none" opacity="0.35" />
		<rect x="3" y="17" width="12" height="12" rx="2.5" fill="currentColor" stroke="none" opacity="0.35" />
	{:else if kind === 'stacks'}
		<!-- three stacks of blocks: the middle one nearly sorted (accent), its last block on top of the left one -->
		<path d="M2 29.5h28" stroke-width="2" />
		<rect x="2.5" y="21" width="8" height="6" rx="1.5" fill="currentColor" stroke="none" opacity="0.55" />
		<rect x="2.5" y="14" width="8" height="6" rx="1.5" class="accent-fill" stroke="none" />
		<rect x="12" y="21" width="8" height="6" rx="1.5" class="accent-fill" stroke="none" />
		<rect x="12" y="14" width="8" height="6" rx="1.5" class="accent-fill" stroke="none" />
		<rect x="12" y="7" width="8" height="6" rx="1.5" class="accent-fill" stroke="none" />
		<rect x="21.5" y="21" width="8" height="6" rx="1.5" fill="currentColor" stroke="none" opacity="0.55" />
		<rect x="21.5" y="14" width="8" height="6" rx="1.5" fill="currentColor" stroke="none" opacity="0.55" />
	{:else if kind === 'forks'}
		<!-- the road forks before two gates; the swarm (accent) heads for the better one -->
		<path d="M16 28V19L8.5 10.5M16 19l7.5-8.5" stroke-width="2.2" />
		<rect x="3" y="3" width="11" height="6.5" rx="1.8" fill="currentColor" stroke="none" opacity="0.45" />
		<rect x="18" y="3" width="11" height="6.5" rx="1.8" class="accent-fill" stroke="none" />
		<circle cx="16" cy="27" r="3" class="accent-fill" stroke="none" />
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
	.lit-off {
		opacity: 0.45;
	}
	.on-accent {
		stroke: var(--accent-text);
	}
</style>
