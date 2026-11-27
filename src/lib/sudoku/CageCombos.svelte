<!-- Killer: the selected cell's cage and its combinations; those the candidates rule out are struck. -->
<script lang="ts">
	import { formatCombination, type CageSummary } from '../../games/sudoku/combinations';

	let { cage }: { cage: CageSummary } = $props();
</script>

<p class="cage" aria-label="Cage combinations">
	<span class="muted">{cage.sum} in {cage.size}:</span>
	{#each cage.combinations as combo (combo.digits)}
		<span class="combo" class:out={!combo.possible}>{formatCombination(combo.digits)}</span>
	{/each}
</p>

<style>
	.cage {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.6rem;
		margin: 0.4rem 0 0;
		font-size: 0.9rem;
	}
	.muted {
		color: var(--muted);
	}
	.combo.out {
		color: var(--muted);
		text-decoration: line-through;
		opacity: 0.6;
	}
</style>
