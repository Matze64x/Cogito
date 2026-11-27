<!--
	A game's tutorial path: how to play, then one lesson per technique, easiest first, grouped by
	the level (shown by its points) whose puzzles need them. Completed lessons are ticked; the next one to do is highlighted.
-->
<script lang="ts">
	import { isLessonDone, type CogitoData } from '../../core';
	import { gameInfo, type GameKind } from '../../games/catalog';
	import { firstLevelOfTier } from '../../games/sudoku/generator';
	import type { Tier } from '../../games/sudoku/step';
	import { GUIDE, KILLER_RULES, SUDOKU_RULES } from '../../games/sudoku/guide';
	import type { TechniqueId } from '../../games/sudoku/step';
	import { techniqueById } from '../../games/sudoku/techniques';
	import PageBar from '../ui/PageBar.svelte';

	let { data, kind, onexit, onlesson }: { data: CogitoData; kind: GameKind; onexit: () => void; onlesson: (lesson: string) => void } = $props();
	const killer = $derived(kind === 'killer');
	const rules = $derived(killer ? KILLER_RULES : SUDOKU_RULES);
	const lessons = $derived(gameInfo(kind).lessons as readonly TechniqueId[]);
	const groups = $derived(([1, 2, 3, 4] as const satisfies readonly Tier[]).map((tier) => ({ level: firstLevelOfTier(tier, killer), list: lessons.filter((id) => techniqueById(id).tier === tier) })).filter((g) => g.list.length));
	const done = $derived(lessons.filter((id) => isLessonDone(data, kind, id)).length);
	const next = $derived(lessons.find((id) => !isLessonDone(data, kind, id)));
</script>

<div class="learn">
	<PageBar title={`${gameInfo(kind).name}: learn`} backLabel="Back to the menu" onback={onexit}>
		<span class="muted">{done} / {lessons.length}</span>
	</PageBar>
	<section class="rules">
		<h3>How to play</h3>
		{#each rules as p, i (i)}<p>{p}</p>{/each}
		<p class="muted">Each lesson below shows one technique on a real position: find the step yourself. Stuck in a game? A hint names the technique and where to look, and links back here.</p>
	</section>
	{#each groups as group (group.level)}
		<h3 class="level">From {group.level}-point puzzles on</h3>
		<ol class="lessons">
			{#each group.list as id (id)}
				{@const isDone = isLessonDone(data, kind, id)}
				<li>
					<button class="lesson" class:next={id === next} onclick={() => onlesson(id)}>
						<span class="mark" class:done={isDone} aria-hidden="true">{isDone ? '✓' : ''}</span>
						<span class="text">
							<strong>{techniqueById(id).name}</strong>
							<span class="muted">{GUIDE[id].summary}</span>
						</span>
						<span class="sr">{isDone ? 'completed' : 'not completed yet'}</span>
					</button>
				</li>
			{/each}
		</ol>
	{/each}
</div>

<style>
	.learn {
		max-width: 44rem;
		margin: 0 auto;
		padding: 0.5rem max(1rem, env(safe-area-inset-left)) 2rem;
	}
	.rules h3 {
		margin: 1rem 0 0.25rem;
	}
	.rules p {
		margin: 0.4rem 0 0;
	}
	.level {
		font-size: 1rem;
		color: var(--muted);
		margin: 1.5rem 0 0.5rem;
	}
	.lessons {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.5rem;
	}
	.lesson {
		position: relative;
		width: 100%;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		text-align: left;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		padding: 0.65rem 0.9rem;
	}
	.lesson.next {
		border-color: var(--accent);
	}
	.mark {
		flex: none;
		width: 1.6rem;
		height: 1.6rem;
		border-radius: 50%;
		border: 2px solid var(--control-border);
		display: grid;
		place-items: center;
		font-size: 0.9rem;
		font-weight: 700;
	}
	.mark.done {
		background: var(--positive);
		border-color: var(--positive);
		color: var(--surface);
	}
	.text {
		display: grid;
		gap: 0.15rem;
	}
	.text .muted {
		font-size: 0.85rem;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
