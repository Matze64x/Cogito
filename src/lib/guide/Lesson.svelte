<!--
	A tutorial lesson: one technique on a prepared position. The player finds the step themselves
	(places its digit, or strikes out the candidates it rules out); a wrong move is taken back with
	a word why. Hints reveal the step in the usual three stages. Finishing marks the lesson done.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { completeLesson } from '../../core';
	import type { GameKind } from '../../games/catalog';
	import { summarizeCage } from '../../games/sudoku/combinations';
	import type { Cell, Digit } from '../../games/sudoku/geometry';
	import { GUIDE } from '../../games/sudoku/guide';
	import { applyHint, stepHint, workingGrid } from '../../games/sudoku/hints';
	import { checkLesson, lessonFor } from '../../games/sudoku/lessons';
	import { cellValues, digitCounts, enterDigit, erase, toggleNote, type SudokuProgress } from '../../games/sudoku/progress';
	import type { TechniqueId } from '../../games/sudoku/step';
	import { techniqueById } from '../../games/sudoku/techniques';
	import { attempt } from '../attempt';
	import { notices } from '../notices.svelte';
	import Board from '../sudoku/Board.svelte';
	import CageCombos from '../sudoku/CageCombos.svelte';
	import HintPanel from '../sudoku/HintPanel.svelte';
	import Pad from '../sudoku/Pad.svelte';
	import type { Workspace } from '../workspace.svelte';
	import TechniqueCard from './TechniqueCard.svelte';

	let {
		workspace,
		kind,
		technique,
		onexit,
		onnext,
	}: {
		workspace: Workspace;
		kind: GameKind;
		technique: TechniqueId;
		/** Back to the tutorial path */
		onexit: () => void;
		/** The next lesson, if there is one */
		onnext: ((technique: TechniqueId) => void) | null;
	} = $props();

	// the view is recreated for another lesson (keyed in App)
	const lesson = lessonFor(
		untrack(() => technique),
		untrack(() => kind) === 'killer',
	);
	const name = techniqueById(untrack(() => technique)).name;
	const eliminating = lesson !== null && lesson.step.placements.length === 0;

	let progress = $state.raw<SudokuProgress | null>(lesson?.start ?? null);
	let history = $state.raw<readonly SudokuProgress[]>([]);
	let selected = $state<Cell | null>(lesson?.step.cells[0] ?? null);
	let pencil = $state(eliminating);
	let locked = $state<Digit | null>(null);
	let stage = $state<0 | 1 | 2 | 3>(0);
	let feedback = $state<string | null>(null);
	let done = $state(false);

	function play(next: SudokuProgress) {
		if (!lesson || !progress || done || next === progress) return;
		const check = checkLesson(lesson, next);
		if (check.kind === 'wrong' || check.kind === 'off-topic') {
			feedback = check.text;
			return;
		}
		feedback = null;
		history = [...history, progress];
		progress = next;
		if (check.kind === 'done') finish();
	}

	function finish() {
		done = true;
		locked = null;
		stage = 3;
		void attempt(
			(text) => notices.error(text),
			() => workspace.edit('Lesson', (d, now) => completeLesson(d, kind, technique, now), { undoable: false }),
		);
	}

	function digit(d: Digit, cell = selected) {
		if (cell === null || !lesson || !progress) return;
		play(pencil ? toggleNote(lesson.puzzle, progress, cell, d, 'manual') : enterDigit(lesson.puzzle, progress, cell, d, 'assisted'));
	}

	function tap(cell: Cell) {
		selected = cell;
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
		done = false;
	}

	const hint = $derived(lesson ? stepHint(lesson.step) : null);
	const highlight = $derived.by(() => {
		if (!lesson || stage === 0) return null;
		const s = lesson.step;
		return {
			houses: s.houses,
			cages: s.cages,
			cells: stage >= 2 ? s.cells : [],
			reasons: stage >= 2 ? s.reasons : [],
			eliminations: stage >= 3 && !done ? s.eliminations : [],
			placements: stage >= 3 && !done ? s.placements : [],
		};
	});
	const cage = $derived.by(() => {
		if (!lesson || !progress || !lesson.puzzle.cages.length || selected === null) return null;
		const c = lesson.puzzle.cages.find((k) => k.cells.includes(selected!))!;
		const grid = workingGrid(lesson.puzzle, progress, 'manual');
		return summarizeCage(c.cells, c.sum, grid.values, grid.candidates);
	});
	const classicBoard = $derived(kind === 'killer' && lesson !== null && lesson.puzzle.cages.length === 0);
</script>

<div class="lesson">
	<div class="bar">
		<button class="back" aria-label="Back to the lessons" title="Back to the lessons" onclick={onexit}>‹</button>
		<h2>{name}</h2>
	</div>

	{#if !lesson || !progress}
		<p>This lesson isn’t available yet.</p>
	{:else}
		<p class="summary">{GUIDE[technique].summary}</p>
		<details>
			<summary>How it works</summary>
			<TechniqueCard id={technique} heading={false} />
		</details>
		{#if classicBoard}<p class="muted">Shown on a classic Sudoku: it works the same in Killer Sudoku.</p>{/if}

		<div class="play">
			<div>
				<Board
					puzzle={lesson.puzzle}
					values={cellValues(lesson.puzzle, progress)}
					notes={progress.notes}
					{selected}
					focus={locked}
					wrong={new Set()}
					{highlight}
					onselect={tap}
				/>
				{#if cage}<CageCombos {cage} />{/if}
			</div>
			<div class="controls">
				{#if done}
					<section class="success" aria-live="polite">
						<h3>Well done!</h3>
						<p>{lesson.step.explanation}</p>
						<div class="buttons">
							<button onclick={restart}>Again</button>
							{#if onnext}<button class="primary" onclick={() => onnext?.(technique)}>Next lesson</button>{:else}<button class="primary" onclick={onexit}>Back to the lessons</button>{/if}
						</div>
					</section>
				{:else}
					<p class="task">
						{eliminating
							? `Find what the ${name} rules out, and strike those candidates out: select a cell and tap the digit (Notes on).`
							: `Find the digit the ${name} places, and enter it.`}
					</p>
					{#if feedback}<p class="feedback" role="alert">{feedback}</p>{/if}
					{#if stage > 0 && hint}
						<HintPanel
							{hint}
							stage={stage as 1 | 2 | 3}
							onmore={() => (stage = Math.min(3, stage + 1) as 1 | 2 | 3)}
							onapply={() => play(applyHint(lesson.puzzle, progress!, hint, 'manual'))}
							onclose={() => (stage = 0)}
						/>
					{/if}
					<div class="tools">
						<button disabled={!history.length} onclick={undo}>Undo</button>
						<button disabled={selected === null} onclick={() => selected !== null && play(erase(lesson.puzzle, progress!, selected))}>Erase</button>
						<button class:on={pencil} aria-pressed={pencil} onclick={() => (pencil = !pencil)}>Notes {pencil ? 'on' : 'off'}</button>
						<button class="primary" disabled={stage > 0} onclick={() => (stage = 1)}>Hint</button>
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
	.success h3 {
		margin: 0;
		color: var(--positive);
	}
	.success p {
		margin: 0.4rem 0 0;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.tools button {
		flex: 1 1 auto;
	}
	.tools .on {
		background: var(--accent-soft);
		border-color: var(--accent);
	}
	.buttons {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
</style>
