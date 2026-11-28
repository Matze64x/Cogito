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
	import { applyHint, stepHint } from '../../games/sudoku/hints';
	import { checkLesson, lessonFor } from '../../games/sudoku/lessons';
	import { cellValues, digitCounts, enterDigit, erase, setNote, toggleNote, type SudokuProgress } from '../../games/sudoku/progress';
	import type { TechniqueId } from '../../games/sudoku/step';
	import { techniqueById } from '../../games/sudoku/techniques';
	import { attempt } from '../attempt';
	import { notices } from '../notices.svelte';
	import Board from './Board.svelte';
	import CageCombos from './CageCombos.svelte';
	import HintPanel from '../ui/HintPanel.svelte';
	import Pad from './Pad.svelte';
	import type { Workspace } from '../workspace.svelte';
	import TechniqueCard from './TechniqueCard.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import PlayLayout from '../ui/PlayLayout.svelte';
	import Modal from '../ui/Modal.svelte';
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
	/** "How it works" is open (in a dialog: the lesson's screen fits without scrolling) */
	let explaining = $state(false);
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

	/** A touch on the board with a digit locked (see `SudokuGame.useLocked`) */
	function useLocked(cell: Cell, start: boolean) {
		if (locked === null || !lesson || !progress) return;
		if (!pencil) {
			if (start) tap(cell);
			return;
		}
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
				{eliminating ? 'Strike out the candidates this technique rules out.' : 'Enter the digit this technique places.'}
				<button class="link" onclick={() => (explaining = true)}>How it works</button>
			</p>
			{#if classicBoard}<p class="muted">Shown on a classic Sudoku: it works the same in Killer Sudoku.</p>{/if}
		{/snippet}
		{#snippet board()}
			<Board
				puzzle={lesson.puzzle}
				values={cellValues(lesson.puzzle, progress!)}
				notes={progress!.notes}
				{selected}
				{flash}
				focus={locked}
				wrong={new Set()}
				{highlight}
				onselect={tap}
				ondrag={locked !== null ? useLocked : undefined}
			/>
		{/snippet}
		{#snippet controls()}
			<!-- (always there in a Killer, one line: the board doesn't change size with the selection) -->
			{#if lesson.puzzle.cages.length}<CageCombos {cage} />{/if}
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
				<!-- (while the hint is open, it takes the pad's place: the board keeps its size) -->
				{#if stage === 0}<Pad counts={digitCounts(lesson.puzzle, progress!)} {pencil} {locked} ondigit={(d) => digit(d)} onlock={(d) => (locked = d)} />{/if}
			{/if}
		{/snippet}
	</PlayLayout>
{/if}

{#if explaining}
	<Modal title={name} closeButton onclose={() => (explaining = false)}>
		<TechniqueCard {id} heading={false} />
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
