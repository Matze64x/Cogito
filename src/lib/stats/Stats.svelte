<!--
	Statistics: how much one has trained. Points (by difficulty, `GameInfo.points`) today, this week
	and in total, the streak of days with points, points per day for the last four weeks, and the
	puzzles solved per game and level.
-->
<script lang="ts">
	import { dateParts, statistics, weekday, type CogitoData } from '../../core';
	import { gameInfo, LEVEL_NAMES } from '../../games/catalog';
	import { clock } from '../clock.svelte';
	import { plural } from '../display';

	let { data, onexit }: { data: CogitoData; onexit: () => void } = $props();

	const stats = $derived(statistics(data, clock.today));
	const max = $derived(Math.max(1, ...stats.recent.map((d) => d.points)));
	const dayLabel = (day: (typeof stats.recent)[number]['day']) => {
		const { day: d, month } = dateParts(day);
		return `${d}.${month}.`;
	};
</script>

<div class="stats">
	<div class="bar">
		<button class="back" aria-label="Back to the menu" title="Back to the menu" onclick={onexit}>‹</button>
		<h2>Statistics</h2>
	</div>

	<section class="tiles" aria-label="Points">
		<div class="tile">
			<span class="value">{stats.today}</span>
			<span class="label">today</span>
		</div>
		<div class="tile">
			<span class="value">{stats.week}</span>
			<span class="label">this week</span>
		</div>
		<div class="tile">
			<span class="value">{stats.total}</span>
			<span class="label">in total</span>
		</div>
		<div class="tile">
			<span class="value">{stats.streak}</span>
			<span class="label">{stats.streak === 1 ? 'day' : 'days'} in a row</span>
		</div>
	</section>
	<p class="muted">
		Points for each puzzle solved: the harder, the more. {plural(stats.puzzles, 'puzzle')} solved so far{stats.bestStreak > 1 ? `; longest streak ${stats.bestStreak} days` : ''}.
	</p>

	<section class="card" aria-label="Points per day">
		<h3>Last four weeks</h3>
		<div class="chart" role="img" aria-label={`Points per day, the last ${stats.recent.length} days`}>
			{#each stats.recent as d (d.day)}
				<div class="col" title={`${dayLabel(d.day)}: ${plural(d.points, 'point')}`}>
					<span class="amount">{d.points || ''}</span>
					<span class="barline" class:today={d.day === clock.today} style={`height: ${(d.points / max) * 100}%`}></span>
					<!-- (only each week's first day is labelled, with its day of the month: more wouldn't fit on a phone) -->
					<span class="day">{weekday(d.day) === data.preferences.weekStart ? dateParts(d.day).day : ''}</span>
				</div>
			{/each}
		</div>
	</section>

	<section class="card" aria-label="Per game">
		<h3>Per game</h3>
		{#if stats.levels.length}
			<table>
				<thead><tr><th>Game</th><th>Level</th><th class="num">Solved</th><th class="num">Points</th></tr></thead>
				<tbody>
					{#each stats.levels as l (`${l.kind}/${l.level}`)}
						<tr><td>{gameInfo(l.kind).name}</td><td>{LEVEL_NAMES[l.level]}</td><td class="num">{l.puzzles}</td><td class="num">{l.points}</td></tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<p class="muted">Nothing solved yet.</p>
		{/if}
	</section>
</div>

<style>
	.stats {
		max-width: 44rem;
		margin: 0 auto;
		padding: 0.5rem max(1rem, env(safe-area-inset-left)) 2rem;
		display: grid;
		gap: 1rem;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.bar h2 {
		margin: 0;
		font-size: 1.2rem;
	}
	.back {
		border: none;
		background: none;
		font-size: 1.8rem;
		line-height: 1;
		padding: 0 0.4rem;
		min-width: var(--tap);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.5rem;
	}
	@media (max-width: 30rem) {
		.tiles {
			grid-template-columns: repeat(2, 1fr);
		}
	}
	.tile,
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
	}
	.tile {
		padding: 0.75rem;
		display: grid;
		justify-items: center;
	}
	.value {
		font-size: 1.8rem;
		font-weight: 700;
		color: var(--accent);
		font-variant-numeric: tabular-nums;
	}
	.label,
	.muted {
		color: var(--muted);
		font-size: 0.85rem;
	}
	.muted {
		margin: -0.5rem 0 0;
	}
	.card {
		padding: 0.75rem 1rem 1rem;
	}
	h3 {
		margin: 0 0 0.75rem;
		font-size: 1rem;
	}
	.chart {
		display: grid;
		grid-template-columns: repeat(28, 1fr);
		gap: 2px;
		height: 9rem;
		align-items: end;
	}
	.col {
		display: grid;
		grid-template-rows: auto 1fr auto;
		height: 100%;
		min-width: 0;
		justify-items: center;
	}
	.amount {
		font-size: 0.6rem;
		color: var(--muted);
		min-height: 0.8rem;
	}
	.barline {
		align-self: end;
		width: 100%;
		max-width: 0.9rem;
		min-height: 2px;
		border-radius: 3px 3px 0 0;
		background: color-mix(in srgb, var(--accent) 55%, transparent);
	}
	.barline.today {
		background: var(--accent);
	}
	.day {
		font-size: 0.7rem;
		min-height: 1rem;
		color: var(--muted);
		white-space: nowrap;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.95rem;
	}
	th {
		text-align: left;
		font-weight: 600;
		color: var(--muted);
		font-size: 0.85rem;
	}
	th,
	td {
		padding: 0.35rem 0.25rem;
		border-bottom: 1px solid var(--border);
	}
	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
</style>
