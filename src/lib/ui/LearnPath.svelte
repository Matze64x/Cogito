<!--
	A game's tutorial path: how to play, then one lesson per technique, easiest first, in groups
	(by the points of the puzzles that need them). Completed lessons are ticked; the next one to do
	is highlighted. Each game's Learn page fills it in.
-->
<script lang="ts">
	import PageBar from './PageBar.svelte';

	export interface LessonItem {
		readonly id: string;
		readonly name: string;
		readonly summary: string;
	}

	let {
		title,
		rules,
		groups,
		isDone,
		onexit,
		onlesson,
	}: {
		title: string;
		rules: readonly string[];
		groups: readonly { heading: string; lessons: readonly LessonItem[] }[];
		isDone: (id: string) => boolean;
		onexit: () => void;
		onlesson: (lesson: string) => void;
	} = $props();

	const all = $derived(groups.flatMap((g) => g.lessons));
	const done = $derived(all.filter((l) => isDone(l.id)).length);
	const next = $derived(all.find((l) => !isDone(l.id))?.id);
</script>

<div class="learn">
	<PageBar {title} backLabel="Back to the menu" onback={onexit}>
		<span class="muted">{done} / {all.length}</span>
	</PageBar>
	<section class="rules">
		<h3>How to play</h3>
		{#each rules as p, i (i)}<p>{p}</p>{/each}
		<p class="muted">Each lesson below shows one technique on a real position: find the step yourself. Stuck in a game? A hint names the technique and where to look, and links back here.</p>
	</section>
	{#each groups as group (group.heading)}
		<h3 class="level">{group.heading}</h3>
		<ol class="lessons">
			{#each group.lessons as lesson (lesson.id)}
				{@const finished = isDone(lesson.id)}
				<li>
					<button class="lesson" class:next={lesson.id === next} onclick={() => onlesson(lesson.id)}>
						<span class="mark" class:done={finished} aria-hidden="true">{finished ? '✓' : ''}</span>
						<span class="text">
							<strong>{lesson.name}</strong>
							<span class="muted">{lesson.summary}</span>
						</span>
						<span class="sr">{finished ? 'completed' : 'not completed yet'}</span>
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
