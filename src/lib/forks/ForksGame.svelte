<!--
	Playing Forks: a run against the clock (a frame loop only while a run is on; it pauses when the app
	is hidden), then its outcome and a review of the costliest decisions. A run isn't resumed: leaving
	the screen ends it unsaved. Each finished run is saved (the runs tried, and the lanes taken).
-->
<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { pointsOf, type Game, type GameChanges } from '../../core';
	import { gameInfo } from '../../games/catalog';
	import { finishRun, isComplete, parseProgress, serializeProgress, type ForksProgress } from '../../games/forks/progress';
	import { canMove, parsePuzzle, pass, startLane } from '../../games/forks/puzzle';
	import { review } from '../../games/forks/review';
	import { attempt, notices, PageBar } from 'keel/ui';
	import { levelText, plural } from '../display';
	import { savePlay } from '../play';
	import PlayLayout from '../ui/PlayLayout.svelte';
	import SolvedPanel from '../ui/SolvedPanel.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Board from './Board.svelte';

	let {
		workspace,
		game,
		starting,
		onexit,
		onnew,
		onagain,
	}: {
		workspace: Workspace;
		game: Game;
		starting: boolean;
		onexit: () => void;
		onnew: () => void;
		/** The same puzzle again, as a new game */
		onagain: () => void;
	} = $props();

	// a game's puzzle never changes; the view is recreated for another game (keyed in App)
	const initial = untrack(() => game);
	const puzzle = parsePuzzle(initial.puzzle)!;
	const info = gameInfo(initial.kind);
	/** The time before the first row arrives */
	const lead = 2 * puzzle.pace;
	/** How long a lane change takes when the swarm changes lanes slowly */
	const moveTime = 0.8 * puzzle.pace;

	let progress = $state.raw<ForksProgress>(parseProgress(initial.progress, puzzle) ?? { runs: 0, path: [] });
	const finished = $derived(game.finished !== null || isComplete(puzzle, progress));

	// stored progress from elsewhere (a sync, another tab) is taken over between runs
	$effect(() => {
		const loaded = parseProgress(game.progress, puzzle);
		if (loaded && untrack(() => phase !== 'running' && phase !== 'paused')) untrack(() => (progress = loaded));
	});

	type Phase = 'ready' | 'running' | 'paused' | 'over';
	let phase = $state<Phase>('ready');
	let elapsed = $state(0);
	let path = $state.raw<number[]>([]);
	let size = $state(puzzle.start);
	/** The lane the swarm is in (counts at a row), where it heads, and a change under way */
	let lane = $state(startLane(puzzle));
	let target = startLane(puzzle);
	let move = $state<{ readonly to: number; readonly at: number } | null>(null);

	const x = $derived(move ? lane + (move.to - lane) * Math.min(1, (elapsed - move.at) / moveTime) : lane);

	let frame = 0;
	let last = 0;

	function start() {
		elapsed = 0;
		path = [];
		size = puzzle.start;
		lane = target = startLane(puzzle);
		move = null;
		phase = 'running';
		resume();
	}

	function resume() {
		phase = 'running';
		last = performance.now();
		frame = requestAnimationFrame(tick);
	}

	function pause() {
		if (phase !== 'running') return;
		cancelAnimationFrame(frame);
		phase = 'paused';
	}

	function tick(now: number) {
		if (phase !== 'running') return;
		// (a long gap, e.g. a frame after the tab was in the background, counts as one frame)
		elapsed += Math.min(100, Math.max(0, now - last));
		last = now;
		steer();
		while (path.length < puzzle.rows.length && elapsed >= lead + path.length * puzzle.pace) {
			const row = puzzle.rows[path.length]!;
			size = pass(size, row[lane]!);
			path = [...path, lane];
			if (size <= 0) return end();
		}
		if (path.length === puzzle.rows.length && elapsed >= lead + puzzle.rows.length * puzzle.pace) return end();
		frame = requestAnimationFrame(tick);
	}

	/** Moves the swarm toward the lane tapped: at once, or a lane at a time on slow levels (never more than one lane per row) */
	function steer() {
		if (move && elapsed - move.at >= moveTime) {
			lane = move.to;
			move = null;
		}
		if (move || target === lane) return;
		if (puzzle.step === 0) {
			lane = target;
			return;
		}
		const next = lane + Math.sign(target - lane);
		const atRow = path.length ? path[path.length - 1]! : startLane(puzzle);
		if (canMove(puzzle, atRow, next)) move = { to: next, at: elapsed };
	}

	function end() {
		cancelAnimationFrame(frame);
		phase = 'over';
		const next = finishRun(progress, path);
		progress = next;
		const won = isComplete(puzzle, next);
		const id = game.id;
		void attempt(
			(text) => notices.error(text),
			() => savePlay(workspace, id, { progress: serializeProgress(next) } satisfies Omit<GameChanges, 'finished'>, won),
		);
	}

	function onsteer(l: number) {
		if (phase === 'running') target = l;
	}

	// (hidden: the run pauses; nothing runs while it is paused or over)
	function visibility() {
		if (document.visibilityState === 'hidden') pause();
	}
	document.addEventListener('visibilitychange', visibility);
	onDestroy(() => {
		cancelAnimationFrame(frame);
		document.removeEventListener('visibilitychange', visibility);
	});

	const result = $derived(phase === 'over' || (phase === 'ready' && progress.path.length) ? review(puzzle, progress.path) : null);
</script>

<PlayLayout>
	{#snippet top()}
		<PageBar backLabel="Back to the menu" onback={onexit}>
			{#snippet title()}<strong>{info.name}</strong> <span class="muted">{plural(puzzle.lanes, 'lane')} · {levelText(game.level)}</span>{/snippet}
		</PageBar>
	{/snippet}
	{#snippet board()}
		<Board {puzzle} {elapsed} {lead} {x} {size} passed={path.length} active={phase === 'running'} {onsteer} />
	{/snippet}
	{#snippet controls()}
		{#if phase === 'running'}
			<div class="status">
				<span>Final group: <strong>{puzzle.final}</strong></span>
				<button onclick={pause}>Pause</button>
			</div>
		{:else if phase === 'paused'}
			<div class="status">
				<span>Paused</span>
				<button class="primary" onclick={resume}>Continue</button>
			</div>
		{:else if finished && phase !== 'over' && !result}
			<SolvedPanel points={pointsOf(game)} {starting} {onagain} {onexit} {onnew} />
		{:else if result && finished}
			<SolvedPanel points={pointsOf(game)} detail={`Your swarm: ${result.end}, the final group ${result.final}; the best play gets to ${result.best}.`} {starting} {onagain} {onexit} {onnew} />
			{@render decisions()}
		{:else if result && phase === 'over'}
			<section class="lost" aria-live="polite">
				<h3>{result.end > 0 ? 'Not enough' : 'Swarm lost'}</h3>
				<p class="muted">
					{result.end > 0 ? `Your swarm: ${result.end}, the final group ${result.final}.` : 'Nothing was left of your swarm.'}
					The best play gets to {result.best}.
				</p>
				<div class="buttons">
					<button onclick={onexit}>Menu</button>
					<button class="primary" onclick={start}>Try again</button>
				</div>
			</section>
			{@render decisions()}
		{:else}
			<div class="ready">
				<p class="muted">Tap a lane to steer. Arrive with more than the final group ({puzzle.final}).{puzzle.step ? ' The swarm changes lanes slowly: one lane per row.' : ''}</p>
				<button class="primary" onclick={start}>{progress.runs ? 'Try again' : 'Start'}</button>
			</div>
		{/if}
	{/snippet}
</PlayLayout>

{#snippet decisions()}
	{#if result?.decisions.length}
		<section class="review scroll" aria-label="Review">
			<h4>Costliest decisions</h4>
			<ul>
				{#each result.decisions as d (d.row)}
					<li>Row {d.row + 1}: with {d.before} you took {d.took} ({d.after}); {d.better} gave {d.betterAfter}.</li>
				{/each}
			</ul>
		</section>
	{:else if result}
		<p class="muted review">Every decision was the best one.</p>
	{/if}
{/snippet}

<style>
	.status,
	.ready {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		flex-wrap: wrap;
		text-align: center;
	}
	.ready p {
		margin: 0;
		width: 100%;
	}
	.lost {
		border: 1px solid var(--negative);
		border-radius: 12px;
		padding: 0.75rem 1rem;
	}
	.lost h3 {
		margin: 0;
	}
	.lost p {
		margin: 0.3rem 0 0.6rem;
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
		justify-content: flex-end;
	}
	.review {
		font-size: 0.9rem;
	}
	.review h4 {
		margin: 0.5rem 0 0.25rem;
	}
	.review ul {
		margin: 0;
		padding-left: 1.2rem;
	}
</style>
