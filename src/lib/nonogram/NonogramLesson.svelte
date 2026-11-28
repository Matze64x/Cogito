<!--
	A Nonogram lesson: a position where one technique decides the next cells; the player finds them.
	A cell that contradicts the solution is refused; applying the hint's result shows the step but
	doesn't count (try again to complete it).
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { completeLesson } from '../../core';
	import type { GameKind } from '../../games/catalog';
	import { NONOGRAM_GUIDE } from '../../games/nonogram/guide';
	import { EMPTY, FILLED, UNKNOWN, type CellState } from '../../games/nonogram/line';
	import { checkLesson, lessonFor } from '../../games/nonogram/lessons';
	import { setCells, type NonogramProgress } from '../../games/nonogram/progress';
	import { techniqueById, type TechniqueId } from '../../games/nonogram/techniques';
	import { attempt } from '../attempt';
	import { notices } from '../notices.svelte';
	import HintPanel from '../ui/HintPanel.svelte';
	import Modal from '../ui/Modal.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import PlayLayout from '../ui/PlayLayout.svelte';
	import TechniqueCard from '../ui/TechniqueCard.svelte';
	import ToolIcon from '../ui/ToolIcon.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Board from './Board.svelte';
	import { highlightOf } from './view';

	let {
		workspace,
		kind,
		lesson: technique,
		onexit,
		onnext,
	}: {
		workspace: Workspace;
		kind: GameKind;
		lesson: string;
		onexit: () => void;
		onnext: (() => void) | null;
	} = $props();

	// the view is recreated for another lesson (keyed in App)
	const id = untrack(() => technique) as TechniqueId;
	const lesson = lessonFor(id);
	const name = techniqueById(id).name;
	const crossing = lesson !== null && lesson.step.fill.length === 0;
	const filling = lesson !== null && lesson.step.empty.length === 0;

	let progress = $state.raw<NonogramProgress | null>(lesson?.start ?? null);
	let history = $state.raw<readonly NonogramProgress[]>([]);
	let mode = $state<'fill' | 'cross'>(crossing ? 'cross' : 'fill');
	let explaining = $state(false);
	let stage = $state<0 | 1 | 2 | 3>(0);
	let feedback = $state<string | null>(null);
	/** Solved: by the player (`found`), or by applying the hint (`shown`, not counted) */
	let done = $state<'found' | 'shown' | null>(null);

	/** Returns whether the move was taken (a wrong cell is refused) */
	function play(next: NonogramProgress, byHint = false, continuing = false): boolean {
		if (!lesson || !progress || done || next === progress) return false;
		const check = checkLesson(lesson, next);
		if (check.kind === 'wrong') {
			feedback = check.text;
			return false;
		}
		feedback = null;
		if (!continuing) history = [...history, progress];
		progress = next;
		if (check.kind === 'done') finish(byHint);
		return true;
	}

	function finish(byHint: boolean) {
		done = byHint ? 'shown' : 'found';
		stage = 3;
		if (byHint) return;
		void attempt(
			(text) => notices.error(text),
			() => workspace.edit('Lesson', (d, now) => completeLesson(d, kind, id, now), { undoable: false }),
		);
	}

	let stroke: { from: CellState; to: CellState; recorded: boolean } | null = null;

	function onstroke(cells: readonly number[], start: boolean) {
		if (!progress || done) return;
		if (start) {
			const from = progress[cells[0]!]!;
			const to = mode === 'fill' ? (from === FILLED ? UNKNOWN : FILLED) : from === EMPTY ? UNKNOWN : EMPTY;
			stroke = { from, to, recorded: false };
		}
		if (!stroke) return;
		// cell by cell: a wrong cell ends the stroke (the right ones before it stay)
		for (const c of cells) {
			if (!progress || progress[c] !== stroke.from) continue;
			if (!play(setCells(progress, [c], stroke.to), false, stroke.recorded)) {
				stroke = null;
				return;
			}
			stroke.recorded = true;
		}
	}

	function undo() {
		const last = history.at(-1);
		if (!last || done) return;
		history = history.slice(0, -1);
		progress = last;
		feedback = null;
	}

	function restart() {
		if (!lesson) return;
		progress = lesson.start;
		history = [];
		stage = 0;
		feedback = null;
		done = null;
	}

	const hint = $derived(
		lesson
			? { title: name, technique: id, nudge: lesson.step.nudge, explanation: lesson.step.explanation, tip: null, result: 'Do what’s highlighted.' }
			: null,
	);
	const highlight = $derived(lesson && stage > 0 ? highlightOf(lesson.step, stage) : null);
	function applyStep() {
		if (!lesson || !progress) return;
		play(setCells(setCells(progress, lesson.step.fill, FILLED), lesson.step.empty, EMPTY), true);
	}
</script>

{#if !lesson || !progress}
	<div class="lesson">
		<PageBar title={name} backLabel="Back to the lessons" onback={onexit} />
		<p>This lesson isn’t available yet.</p>
	</div>
{:else}
	<PlayLayout>
		{#snippet top()}
			<PageBar title={name} backLabel="Back to the lessons" onback={onexit} />
			<!-- (short, so the board gets the room; what the technique is: "How it works") -->
			<p class="task">
				{crossing ? 'Cross out the cells this technique rules out.' : filling ? 'Fill the cells this technique decides.' : 'Fill and cross out the cells this technique decides.'}
				<button class="link" onclick={() => (explaining = true)}>How it works</button>
			</p>
		{/snippet}
		{#snippet board()}
			<Board puzzle={lesson.puzzle} cells={progress!} wrong={new Set()} {highlight} {onstroke} />
		{/snippet}
		{#snippet controls()}
			{#if done}
				<section class="success scroll" class:shown={done === 'shown'} aria-live="polite">
					<h3>{done === 'found' ? 'Well done!' : 'That’s the step'}</h3>
					<p>{lesson.step.explanation}</p>
					{#if done === 'shown'}<p class="muted">Found with the hint’s help, so the lesson isn’t ticked yet: try it again yourself.</p>{/if}
					<div class="buttons">
						<button class:primary={done === 'shown'} onclick={restart}>Again</button>
						{#if done === 'found'}
							{#if onnext}<button class="primary" onclick={onnext}>Next lesson</button>{:else}<button class="primary" onclick={onexit}>Back to the lessons</button>{/if}
						{/if}
					</div>
				</section>
			{:else}
				{#if feedback}<p class="feedback" role="alert">{feedback}</p>{/if}
				{#if stage > 0 && hint}
					<HintPanel {hint} stage={stage as 1 | 2 | 3} onmore={() => (stage = Math.min(3, stage + 1) as 1 | 2 | 3)} onapply={applyStep} onclose={() => (stage = 0)} />
				{/if}
				<div class="tools">
					<button class="tool" aria-label="Undo" title="Undo" disabled={!history.length} onclick={undo}><ToolIcon name="undo" /></button>
					<button class="tool" class:on={mode === 'fill'} aria-label="Fill" title="Fill" aria-pressed={mode === 'fill'} onclick={() => (mode = 'fill')}><ToolIcon name="square" /></button>
					<button class="tool" class:on={mode === 'cross'} aria-label="Cross out" title="Cross out" aria-pressed={mode === 'cross'} onclick={() => (mode = 'cross')}><ToolIcon name="cross" /></button>
					<button class="primary tool" aria-label="Hint" title="Hint" disabled={stage > 0} onclick={() => (stage = 1)}><ToolIcon name="hint" /></button>
				</div>
			{/if}
		{/snippet}
	</PlayLayout>
{/if}

{#if explaining}
	<Modal title={name} closeButton onclose={() => (explaining = false)}>
		<TechniqueCard {id} {name} guide={NONOGRAM_GUIDE[id]} heading={false} />
	</Modal>
{/if}

<style>
	.lesson {
		max-width: 60rem;
		margin: 0 auto;
		padding: 0.5rem max(0.75rem, env(safe-area-inset-left)) 1.5rem;
	}
	.task {
		margin: 0.25rem 0 0;
		font-weight: 600;
	}
	.task .link {
		font-weight: 400;
		margin-left: 0.25rem;
	}
	.link {
		border: none;
		background: none;
		padding: 0;
		min-height: 0;
		color: var(--accent);
		font: inherit;
	}
	.muted {
		margin: 0.25rem 0 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.feedback {
		margin: 0;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--negative);
		border-radius: 0.5rem;
		color: var(--negative);
	}
	.success {
		border: 1px solid var(--positive);
		border-radius: 0.75rem;
		padding: 0.6rem 0.9rem;
	}
	.success.shown {
		border-color: var(--accent);
	}
	.success.shown h3 {
		color: var(--accent);
	}
	.success h3 {
		margin: 0;
		color: var(--positive);
	}
	.success p {
		margin: 0.4rem 0 0;
	}
	.buttons {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
</style>
