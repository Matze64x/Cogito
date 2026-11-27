<!--
	Playing a Sudoku or Killer Sudoku: the board, the digit pad and tools, and hints.

	Moves change the progress here first (so input never waits for storage) and are then saved as
	the game's progress. Undo/redo are per game and last while the game is open. If the stored
	progress changes from elsewhere (a sync, another tab), it's taken over and the undo history ends.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { pointsOf, settingsOf, updateGame, type Game, type GameChanges } from '../../core';
	import { gameInfo } from '../../games/catalog';
	import { levelText } from '../display';
	import { has, type Cell, type Digit } from '../../games/sudoku/geometry';
	import { applyHint, findHint, type Hint } from '../../games/sudoku/hints';
	import {
		cellValues,
		conflicts,
		digitCounts,
		enterDigit,
		erase,
		fillNotes,
		isComplete,
		parseProgress,
		serializeProgress,
		setNote,
		shownNotes,
		sudokuSettings,
		toggleNote,
		wrongCells,
		type SudokuProgress,
	} from '../../games/sudoku/progress';
	import { parsePuzzle } from '../../games/sudoku/puzzle';
	import type { TechniqueId } from '../../games/sudoku/step';
	import { techniqueById } from '../../games/sudoku/techniques';
	import { attempt } from '../attempt';
	import { plural } from '../display';
	import GameSettingsDialog from '../GameSettingsDialog.svelte';
	import { notices } from '../notices.svelte';
	import GearIcon from '../ui/GearIcon.svelte';
	import Modal from '../ui/Modal.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import ToolIcon from '../ui/ToolIcon.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Board from './Board.svelte';
	import CageCombos from './CageCombos.svelte';
	import HintPanel from './HintPanel.svelte';
	import Pad from './Pad.svelte';
	import TechniqueCard from './TechniqueCard.svelte';
	import { cageAt, highlightFor } from './view';

	let {
		workspace,
		game,
		starting,
		onexit,
		onnew,
	}: {
		workspace: Workspace;
		game: Game;
		/** A new game is being made (its puzzle is generated): "New game" waits */
		starting: boolean;
		/** Back to the menu */
		onexit: () => void;
		/** Start a new game of this kind and level */
		onnew: () => void;
	} = $props();

	// a game's puzzle never changes; the view is recreated for another game (keyed in App)
	const initial = untrack(() => game);
	const puzzle = parsePuzzle(initial.puzzle)!;
	const killer = puzzle.cages.length > 0;
	const info = gameInfo(initial.kind);
	const settings = $derived(sudokuSettings(settingsOf(workspace.data, initial.kind)));

	let progress = $state.raw<SudokuProgress>(parseProgress(initial.progress, puzzle)!);
	/** The progress text last saved or loaded: anything else in the data came from elsewhere */
	let saved = initial.progress;
	let undoStack = $state.raw<readonly SudokuProgress[]>([]);
	let redoStack = $state.raw<readonly SudokuProgress[]>([]);
	let selected = $state<Cell | null>(puzzle.givens.findIndex((d) => d === 0));
	let pencil = $state(false);
	/** A digit held on the pad: tapped cells get it right away */
	let locked = $state<Digit | null>(null);
	/** Bumped when the selected cell gets a digit: it then only flashes (see `Board`) */
	let flash = $state(0);
	let hint = $state.raw<Hint | null>(null);
	let stage = $state<1 | 2 | 3>(1);
	let hints = $state(initial.hints);
	let settingsOpen = $state(false);
	/** The technique a hint's "How to find this yourself" shows */
	let learning = $state<TechniqueId | null>(null);
	const finished = $derived(game.finished !== null);

	/** Saves under way: while any is, the stored progress lags behind what's shown */
	let saving = $state(0);

	// progress stored from elsewhere (a sync, another tab) is taken over once this view's own saves
	// are done (before that, the stored text is just one of ours arriving)
	$effect(() => {
		const stored = game.progress;
		const storedHints = game.hints;
		untrack(() => (hints = Math.max(hints, storedHints)));
		if (saving > 0 || stored === saved) return;
		saved = stored;
		const loaded = parseProgress(stored, puzzle);
		if (!loaded) return;
		untrack(() => {
			progress = loaded;
			undoStack = [];
			redoStack = [];
			hint = null;
		});
	});

	// ---------------------------------------------------------------- saving and moves

	/** Saves `changes`; `finish`: the game is solved now */
	function save(changes: Omit<GameChanges, 'finished'>, finish = false) {
		const id = game.id;
		saving++;
		void attempt(
			(text) => notices.error(text),
			() => workspace.edit('Play', (d, t) => (d.games.some((g) => g.id === id) ? updateGame(d, id, finish ? { ...changes, finished: t } : changes, t) : d), { undoable: false }),
		).finally(() => saving--);
	}

	/** Makes a move: the new progress is shown at once, saved, and can be undone */
	/** A drag's notes are one undo step: set when its first change was recorded */
	let dragRecorded = false;

	/** Makes a move: the new progress is shown at once, saved, and can be undone (`dragging`: with the drag's other changes) */
	function play(next: SudokuProgress, dragging = false) {
		if (next === progress || finished) return;
		if (!(dragging && dragRecorded)) {
			undoStack = [...undoStack.slice(-199), progress];
			redoStack = [];
		}
		if (dragging) dragRecorded = true;
		show(next);
	}

	/** The note a drag sets (true) or clears in every cell it crosses: the opposite of the first cell's */
	let dragOn = true;

	function dragNote(cell: Cell, start: boolean) {
		if (locked === null) return;
		if (start) {
			dragRecorded = false;
			dragOn = !has(notes[cell]!, locked);
		}
		selected = cell;
		play(setNote(puzzle, progress, cell, locked, dragOn, settings.notes), true);
		flash++;
	}

	function show(next: SudokuProgress) {
		progress = next;
		hint = null;
		saved = serializeProgress(next);
		const solved = isComplete(puzzle, next);
		save({ progress: saved }, solved);
		if (solved) locked = null;
	}

	function undo() {
		const last = undoStack.at(-1);
		if (!last || finished) return;
		undoStack = undoStack.slice(0, -1);
		redoStack = [...redoStack, progress];
		show(last);
	}

	function redo() {
		const next = redoStack.at(-1);
		if (!next || finished) return;
		redoStack = redoStack.slice(0, -1);
		undoStack = [...undoStack, progress];
		show(next);
	}

	function digit(d: Digit, cell = selected) {
		if (cell === null) return;
		if (pencil) play(toggleNote(puzzle, progress, cell, d, settings.notes));
		else play(enterDigit(puzzle, progress, cell, d, settings.notes));
		if (!pencil || locked !== null) flash++;
	}

	function tap(cell: Cell) {
		selected = cell;
		flash = 0;
		if (locked !== null) digit(locked, cell);
	}

	function requestHint() {
		if (finished) return;
		const found = findHint(puzzle, progress, settings.notes);
		if (!found) return;
		hint = found;
		stage = 1;
		hints++;
		save({ hints });
	}

	// ---------------------------------------------------------------- what's shown

	const values = $derived(cellValues(puzzle, progress));
	const notes = $derived(shownNotes(puzzle, progress, settings.notes));
	const counts = $derived(digitCounts(puzzle, progress));
	const wrong = $derived(
		hint?.kind === 'mistake' && stage >= 2
			? new Set(hint.step.cells)
			: settings.mistakes === 'solution'
				? wrongCells(puzzle, progress)
				: settings.mistakes === 'conflicts'
					? conflicts(puzzle, progress)
					: new Set<Cell>(),
	);
	const highlight = $derived(hint ? highlightFor(hint.step, stage) : null);
	const cage = $derived(cageAt(puzzle, progress, settings.notes, selected));
</script>

<div class="game">
	<div class="top">
		<PageBar backLabel="Back to the menu" onback={onexit}>
			{#snippet title()}<strong>{info.name}</strong> <span class="muted">{levelText(game.kind, game.level)}</span>{/snippet}
			<button class="icon" aria-label={`${info.name} settings`} title={`${info.name} settings`} onclick={() => (settingsOpen = true)}><GearIcon /></button>
		</PageBar>
	</div>

	<div class="play">
		<div class="board">
			<Board {puzzle} {values} {notes} {selected} {flash} focus={locked} {wrong} {highlight} onselect={tap} ondrag={locked !== null && pencil ? dragNote : undefined} />
			{#if killer && cage}<CageCombos {cage} />{/if}
		</div>

		<div class="controls">
			{#if finished}
				<section class="solved" aria-live="polite">
					<h3>Solved!</h3>
					<p class="points">+{plural(pointsOf(game), 'point')}</p>
					<div class="buttons">
						<button onclick={onexit}>Menu</button>
						<button class="primary" disabled={starting} onclick={onnew}>{starting ? 'Making…' : 'New game'}</button>
					</div>
				</section>
			{:else}
			{#if hint}
				<HintPanel
					{hint}
					{stage}
					onmore={() => (stage = (stage + 1) as 2 | 3)}
					onapply={() => hint && play(applyHint(puzzle, progress, hint, settings.notes))}
					onlearn={() => (learning = hint?.technique ?? null)}
					onclose={() => (hint = null)}
				/>
			{/if}
			<div class="tools">
				<button class="tool" aria-label="Undo" title="Undo" disabled={!undoStack.length} onclick={undo}><ToolIcon name="undo" /></button>
				<button class="tool" aria-label="Redo" title="Redo" disabled={!redoStack.length} onclick={redo}><ToolIcon name="redo" /></button>
				<button class="tool" aria-label="Erase" title="Erase" onclick={() => selected !== null && play(erase(puzzle, progress, selected))}><ToolIcon name="erase" /></button>
				<button class="tool" class:on={pencil} aria-label="Notes" title="Notes" aria-pressed={pencil} onclick={() => (pencil = !pencil)}><ToolIcon name="notes" /></button>
				{#if settings.notes !== 'automatic'}
					<button class="tool" aria-label="Fill notes" title="Fill notes" onclick={() => play(fillNotes(puzzle, progress))}><ToolIcon name="fill" /></button>
				{/if}
				<button class="primary tool" aria-label="Hint" title="Hint" disabled={hint !== null} onclick={requestHint}><ToolIcon name="hint" /></button>
			</div>
			<Pad {counts} {pencil} {locked} ondigit={(d) => digit(d)} onlock={(d) => (locked = d)} />
			{/if}
		</div>
	</div>
</div>

{#if learning}
	<Modal title={techniqueById(learning).name} closeButton onclose={() => (learning = null)}>
		<TechniqueCard id={learning} heading={false} />
	</Modal>
{/if}

{#if settingsOpen}
	<GameSettingsDialog {workspace} kind={initial.kind} onclose={() => (settingsOpen = false)} />
{/if}

<style>
	.game {
		padding: 0.5rem max(0.75rem, env(safe-area-inset-left)) 1rem;
	}
	.top {
		max-width: 60rem;
		margin: 0 auto 0.5rem;
	}
	.icon {
		border: none;
		background: none;
		padding: 0 0.4rem;
		min-width: var(--tap);
		min-height: var(--tap);
		display: grid;
		place-items: center;
		color: var(--text);
	}
	.icon :global(svg) {
		width: 1.3rem;
		height: 1.3rem;
	}
	.play {
		display: grid;
		gap: 1rem;
		justify-content: center;
		grid-template-columns: minmax(0, min(36rem, 100%, calc(100dvh - 18rem)));
	}
	/* side by side when there's room */
	@media (min-width: 56rem) {
		.play {
			grid-template-columns: minmax(0, min(38rem, calc(100dvh - 7rem))) 18rem;
			align-items: start;
		}
	}
	.controls {
		display: grid;
		gap: 0.75rem;
		align-content: start;
	}
	/* one row of icons, also on a narrow phone */
	.tools {
		display: flex;
		gap: 0.4rem;
	}
	.tools button {
		flex: 1.6 1 0;
		padding: 0.45rem 0.6rem;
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
		margin-top: 1rem;
	}
	.solved {
		border: 1px solid var(--positive);
		border-radius: 0.75rem;
		padding: 0.75rem 1rem;
	}
	.solved h3 {
		margin: 0;
		color: var(--positive);
	}
	.solved p {
		margin: 0.25rem 0 0;
	}
	.points {
		font-size: 1.6rem;
		font-weight: 700;
		color: var(--accent);
	}
</style>
