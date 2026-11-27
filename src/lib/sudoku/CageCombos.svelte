<!--
	Killer: the selected cell's cage and its combinations; those the candidates rule out are struck.
	Always one line (scrolls sideways if long), so the game's layout doesn't change with the selection.
-->
<script lang="ts">
	import { formatCombination, type CageSummary } from '../../games/sudoku/combinations';

	let { cage }: { cage: CageSummary | null } = $props();
</script>

<p class="cage" aria-label="Cage combinations">
	{#if cage}
		<span class="muted">{cage.sum} in {cage.size}:</span>
		{#each cage.combinations as combo (combo.digits)}
			<span class="combo" class:out={!combo.possible}>{formatCombination(combo.digits)}</span>
		{/each}
	{:else}
		<span class="muted">Select a cell to see its cage’s combinations.</span>
	{/if}
</p>

<style>
	.cage {
		display: flex;
		gap: 0.6rem;
		margin: 0;
		font-size: 0.9rem;
		white-space: nowrap;
		overflow-x: auto;
		line-height: 1.6;
	}
	.combo.out {
		color: var(--muted);
		text-decoration: line-through;
		opacity: 0.6;
	}
</style>
