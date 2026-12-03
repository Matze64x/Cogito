<!--
	Statistics: how much one has trained. Points (by difficulty, `GameInfo.points`) today, this week
	and in total, the streak of days with points, points per day for the last four weeks, and the
	puzzles solved per game and level with their median time and minutes per point (to tell what a
	level is worth: points ≈ minutes).
-->
<script lang="ts">
	import { dateParts, statistics, weekday, type CivilDate, type CogitoData } from '../../core';
	import { gameInfo } from '../../games/catalog';
	import { clock } from '../clock.svelte';
	import { duration, plural } from '../display';

	let { data }: { data: CogitoData } = $props();

	const stats = $derived(statistics(data, clock.today));
	const max = $derived(Math.max(1, ...stats.recent.map((d) => d.points)));
	/** "Mon 23 Nov" */
	const dayLabel = (day: CivilDate) => {
		const { year, month, day: d } = dateParts(day);
		return new Date(year, month - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
	};
	/** The day tapped in the chart (today until one is) */
	let chosen = $state<CivilDate | null>(null);
	const shown = $derived(stats.recent.find((d) => d.day === chosen) ?? stats.recent.at(-1)!);
</script>

<div class="stats">
	<!-- (a tab of its own: no ‹ back) -->
	<h2>Statistics</h2>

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
	<p class="muted intro">
		Points for each puzzle solved: the harder, the more. {plural(stats.puzzles, 'puzzle')} solved so far{stats.bestStreak > 1 ? `; longest streak ${stats.bestStreak} days` : ''}.
	</p>

	<section class="card" aria-label="Points per day">
		<h3>Last four weeks</h3>
		<!-- each bar is a button: tapping it shows that day below (a phone has no hover) -->
		<div class="chart">
			{#each stats.recent as d (d.day)}
				<button class="col" class:chosen={d.day === shown.day} aria-label={`${dayLabel(d.day)}: ${plural(d.points, 'point')}`} aria-pressed={d.day === shown.day} onclick={() => (chosen = d.day)}>
					<span class="barline" class:today={d.day === clock.today} style={`height: ${(d.points / max) * 100}%`}></span>
					<!-- (only each week's first day is labeled, with its day of the month: more wouldn't fit on a phone) -->
					<span class="day">{weekday(d.day) === data.preferences.weekStart ? dateParts(d.day).day : ''}</span>
				</button>
			{/each}
		</div>
		<p class="caption" aria-live="polite">
			<b>{shown.day === clock.today ? 'Today' : dayLabel(shown.day)}</b>: {plural(shown.points, 'point')}, {plural(shown.puzzles, 'puzzle')}
		</p>
	</section>

	<section class="card" aria-label="Per game">
		<h3>Per game</h3>
		{#if stats.levels.length}
			<table>
				<thead><tr><th>Game</th><th class="num">Worth</th><th class="num">Solved</th><th class="num">Points</th><th class="num">Time</th><th class="num">Min/pt</th></tr></thead>
				<tbody>
					{#each stats.levels as l (`${l.kind}/${l.level}`)}
						<tr>
							<td>{gameInfo(l.kind).name}</td><td class="num">{l.level}</td><td class="num">{l.puzzles}</td><td class="num">{l.points}</td>
							{#if l.medianSeconds === null}
								<td class="num muted">–</td><td class="num muted">–</td>
							{:else}
								<td class="num">{duration(l.medianSeconds)}</td><td class="num">{(l.medianSeconds / 60 / l.level).toFixed(1)}</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
			<p class="muted note">Time: the median time played per puzzle (puzzles played again not counted). Min/pt: its minutes per point.</p>
		{:else}
			<p class="muted">Nothing solved yet.</p>
		{/if}
	</section>
</div>

<style>
	h2 {
		margin: 0;
		font-size: 1.2rem;
		min-height: var(--tap);
		display: flex;
		align-items: center;
	}
	.stats {
		max-width: 44rem;
		margin: 0 auto;
		padding: 0.5rem max(1rem, env(safe-area-inset-left)) 5rem; /* (room for a floating notice) */
		display: grid;
		gap: 1rem;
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
	.intro {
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
		grid-template-rows: 1fr auto;
		/* (not as wide as a two-digit day label: the bar would be wider than its column) */
		grid-template-columns: minmax(0, 1fr);
		height: 100%;
		min-width: 0;
		min-height: 0;
		justify-items: center;
		padding: 0;
		border: none;
		border-radius: 0.25rem;
		background: none;
	}
	.col.chosen {
		background: var(--accent-soft);
	}
	.caption {
		margin: 0.5rem 0 0;
		font-size: 0.9rem;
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
		white-space: nowrap;
	}
	.note {
		margin: 0.5rem 0 0;
	}
</style>
