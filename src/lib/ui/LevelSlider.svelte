<!--
	Picks a level (the points a puzzle is worth) with a slider that stops only at the levels offered
	(a game may start higher or skip some), and shows the points next to it.
-->
<script lang="ts">
	import type { Level } from '../../games/catalog';

	let { levels, value, label, onchange }: { levels: readonly Level[]; value: Level; label: string; onchange: (level: Level) => void } = $props();

	const index = $derived(Math.max(0, levels.indexOf(value)));
	const text = (level: Level) => `${level} ${level === 1 ? 'point' : 'points'}`;
</script>

<label class="slider">
	<input
		type="range"
		min="0"
		max={levels.length - 1}
		step="1"
		value={index}
		aria-label={label}
		aria-valuetext={text(value)}
		oninput={(e) => onchange(levels[Number(e.currentTarget.value)]!)}
	/>
	<span class="value" aria-hidden="true">{text(value)}</span>
</label>

<style>
	.slider {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-width: 0;
	}
	input {
		flex: 1;
		min-width: 0;
		min-height: var(--tap);
		margin: 0;
		accent-color: var(--accent);
		/* (a drag on it moves the thumb, not the page) */
		touch-action: none;
	}
	.value {
		flex: none;
		width: 4.6em;
		font-variant-numeric: tabular-nums;
		font-weight: 600;
	}
</style>
