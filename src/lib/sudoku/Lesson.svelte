<!--
	A tutorial lesson: one technique on a prepared position. The player finds the step themselves
	(places its digit, or strikes out the candidates it rules out); a wrong move is taken back with
	a word why. Hints reveal the step in the usual three stages. Finding it marks the lesson done;
	applying the hint's result shows the step but doesn't count (try again to complete it).
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { completeLesson } from '../../core';
	import type { GameKind } from '../../games/catalog';
	import { has, type Cell, type Digit } from '../../games/sudoku/geometry';
	import { GUIDE } from '../../games/sudoku/guide';
	import { applyHint, stepHint } from '../../games/sudoku/hints';
	import { checkLesson, lessonFor } from '../../games/sudoku/lessons';
	import { cellValues, digitCounts, enterDigit, erase, setNote, toggleNote, type SudokuProgress } from '../../games/sudoku/progress';
	import type { TechniqueId } from '../../games/sudoku/step';
	import { techniqueById } from '../../games/sudoku/techniques';
	import { attempt } from '../attempt';
	import { notices } from '../notices.svelte';
	import Board from './Board.svelte';
	import CageCombos from './CageCombos.svelte';
	import HintPanel from './HintPanel.svelte';
	import Pad from './Pad.svelte';
	import type { Workspace } from '../workspace.svelte';
	import TechniqueCard from './TechniqueCard.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import ToolIcon from '../ui/ToolIcon.svelte';
	import { cageAt, highlightFor, type Stage } from './view';

	let {
		workspace,
		kind,
		lesson: technique,
		onexit,
		onnext,
	}: {
		workspace: Workspace;
		kind: GameKind;
		/** The lesson's id: a technique */
		lesson: string;
		/** Back to the tutorial path */
		onexit: () => void;
		/** The next lesson, if there is one */
		onnext: (() => void) | null;
	} = $props();

	// the view is recreated for another lesson (keyed in App)
	const id = untrack(() => technique) as TechniqueId;
	const lesson = lessonFor(id, untrack(() => kind) === 'killer');
	const name = techniqueById(id).name;
	const eliminating = lesson !== null && lesson.step.placements.length === 0;

	let progress = $state.raw<SudokuProgress | null>(lesson?.start ?? null);
	let history = $state.raw<readonly SudokuProgress[]>([]);
	// (nothing selected at first: selecting a cell of the step would give it away)
	let selected = $state<Cell | null>(null);
	let pencil = $state(eliminating);
	let locked = $state<Digit | null>(null);
	/** Bumped when the selected cell gets a digit: it then only flashes (see `Board`) */
	let flash = $state(0);
	let stage = $state<0 | Stage>(0);
	let feedback = $state<string | null>(null);
	/** Solved: by the player (`found`), or by applying the hint (`shown`, not counted) */
	let done = $state<'found' | 'shown' | null>(null);

	function play(next: SudokuProgress, byHint = false) {
		if (!lesson || !progress || done || next === progress) return;
		const check = checkLesson(lesson, next);
		if (check.kind === 'wrong' || check.kind === 'off-topic') {
			feedback = check.text;
			return;
		}
		feedback = null;
		history = [...history, progress];
		progress = next;
		if (check.kind === 'done') finish(byHint);
	}

	function finish(byHint: boolean) {
		done = byHint ? 'shown' : 'found';
		locked = null;
		stage = 3;
		if (byHint) return;
		void attempt(
			(text) => notices.error(text),
			() => workspace.edit('Lesson', (d, now) => completeLesson(d, kind, id, now), { undoable: false }),
		);
	}

	function digit(d: Digit, cell = selected) {
		if (cell === null || !lesson || !progress) return;
		play(pencil ? toggleNote(lesson.puzzle, progress, cell, d, 'manual') : enterDigit(lesson.puzzle, progress, cell, d, 'assisted'));
		if (!pencil || locked !== null) flash++;
	}

	/** The note a drag sets (true) or clears in every cell it crosses: the opposite of the first cell's */
	let dragOn = true;

	function dragNote(cell: Cell, start: boolean) {
		if (locked === null || !lesson || !progress) return;
		if (start) dragOn = !has(progress.notes[cell]!, locked);
		selected = cell;
		play(setNote(lesson.puzzle, progress, cell, locked, dragOn, 'manual'));
		flash++;
	}

	function tap(cell: Cell) {
		selected = cell;
		flash = 0;
		if (locked !== null) digit(locked, cell);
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
		selected = null;
	}

	const hint = $derived(lesson ? stepHint(lesson.step) : null);
	const highlight = $derived(lesson && stage > 0 ? highlightFor(lesson.step, stage as Stage, !done) : null);
	const cage = $derived(lesson && progress ? cageAt(lesson.puzzle, progress, 'manual', selected) : null);
	const classicBoard = $derived(kind === 'killer' && lesson !== null && lesson.puzzle.cages.length === 0);
</script>

<div class="lesson">
	<PageBar title={name} backLabel="Back to the lessons" onback={onexit} />

	{#if !lesson || !progress}
		<p>This lesson isn’t available yet.</p>
	{:else}
		<p class="summary">{GUIDE[id].summary}</p>
		<details>
			<summary>How it works</summary>
			<TechniqueCard {id} heading={false} />
		</details>
		{#if classicBoard}<p class="muted">Shown on a classic Sudoku: it works the same in Killer Sudoku.</p>{/if}

		<div class="play">
			<div>
				<Board
					puzzle={lesson.puzzle}
					values={cellValues(lesson.puzzle, progress)}
					notes={progress.notes}
					{selected}
					{flash}
					focus={locked}
					wrong={new Set()}
					{highlight}
					onselect={tap}
					ondrag={locked !== null && pencil ? dragNote : undefined}
				/>
				{#if cage}<CageCombos {cage} />{/if}
			</div>
			<div class="controls">
				{#if done}
					<section class="success" class:shown={done === 'shown'} aria-live="polite">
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
					<p class="task">
						{eliminating
							? `Find what the ${name} rules out, and strike those candidates out: select a cell and tap the digit (with Notes on: the pencil).`
							: `Find the digit the ${name} places, and enter it.`}
					</p>
					{#if feedback}<p class="feedback" role="alert">{feedback}</p>{/if}
					{#if stage > 0 && hint}
						<HintPanel
							{hint}
							stage={stage as Stage}
							onmore={() => (stage = Math.min(3, stage + 1) as Stage)}
							onapply={() => play(applyHint(lesson.puzzle, progress!, hint, 'manual'), true)}
							onclose={() => (stage = 0)}
						/>
					{/if}
					<div class="tools">
						<button class="tool" aria-label="Undo" title="Undo" disabled={!history.length} onclick={undo}><ToolIcon name="undo" /></button>
						<button class="tool" aria-label="Erase" title="Erase" disabled={selected === null} onclick={() => selected !== null && play(erase(lesson.puzzle, progress!, selected))}><ToolIcon name="erase" /></button>
						<button class="tool" class:on={pencil} aria-label="Notes" title="Notes" aria-pressed={pencil} onclick={() => (pencil = !pencil)}><ToolIcon name="notes" /></button>
						<button class="primary tool" aria-label="Hint" title="Hint" disabled={stage > 0} onclick={() => (stage = 1)}><ToolIcon name="hint" /></button>
					</div>
					<Pad counts={digitCounts(lesson.puzzle, progress)} {pencil} {locked} ondigit={(d) => digit(d)} onlock={(d) => (locked = d)} />
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.lesson {
		max-width: 60rem;
		margin: 0 auto;
		padding: 0.5rem max(0.75rem, env(safe-area-inset-left)) 1.5rem;
	}
	.summary {
		margin: 0.25rem 0 0.5rem;
		font-weight: 600;
	}
	details {
		margin-bottom: 0.75rem;
	}
	summary {
		color: var(--accent);
		cursor: pointer;
		min-height: var(--tap);
		display: flex;
		align-items: center;
	}
	.muted {
		color: var(--muted);
		font-size: 0.9rem;
	}
	.play {
		display: grid;
		gap: 1rem;
		justify-content: center;
		grid-template-columns: minmax(0, min(36rem, 100%));
	}
	@media (min-width: 56rem) {
		.play {
			grid-template-columns: minmax(0, min(36rem, calc(100dvh - 9rem))) 18rem;
			align-items: start;
		}
	}
	.controls {
		display: grid;
		gap: 0.75rem;
		align-content: start;
	}
	.task {
		margin: 0;
		font-weight: 600;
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
	/* one row of icons, also on a narrow phone */
	.tools {
		display: flex;
		gap: 0.4rem;
	}
	.tools button {
		flex: 1.6 1 0;
	}
	.tools .tool {
		flex: 1 1 0;
		min-width: 0;
		padding-inline: 0;
		display: grid;
		place-items: center;
	}
	.tools .tool :global(svg) {
		width: 1.3rem;
		height: 1.3rem;
	}
	.tools .on {
		background: var(--accent-soft);
		border-color: var(--accent);
		color: var(--accent);
	}
	.buttons {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
</style>
