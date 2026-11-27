<!--
	Playing a Sudoku or Killer Sudoku: the board, the digit pad and tools, and hints.

	Moves change the progress here first (so input never waits for storage) and are then saved as
	the game's progress. Undo/redo are per game and last while the game is open. If the stored
	progress changes from elsewhere (a sync, another tab), it's taken over and the undo history ends.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { settingsOf, updateGame, type Game, type GameChanges } from '../../core';
	import { gameInfo, LEVEL_NAMES } from '../../games/catalog';
	import { summarizeCage } from '../../games/sudoku/combinations';
	import type { Cell, Digit } from '../../games/sudoku/geometry';
	import { applyHint, findHint, workingGrid, type Hint } from '../../games/sudoku/hints';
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
		shownNotes,
		sudokuSettings,
		toggleNote,
		wrongCells,
		type SudokuProgress,
	} from '../../games/sudoku/progress';
	import { parsePuzzle } from '../../games/sudoku/puzzle';
	import type { TechniqueId } from '../../games/sudoku/step';
	import { attempt } from '../attempt';
	import { plural } from '../display';
	import GameSettingsDialog from '../GameSettingsDialog.svelte';
	import { notices } from '../notices.svelte';
	import GearIcon from '../ui/GearIcon.svelte';
	import Modal from '../ui/Modal.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Board from './Board.svelte';
	import CageCombos from './CageCombos.svelte';
	import HintPanel from './HintPanel.svelte';
	import Pad from './Pad.svelte';

	let {
		workspace,
		game,
		onexit,
		onnew,
		onlearn,
	}: {
		workspace: Workspace;
		game: Game;
		/** Back to the menu */
		onexit: () => void;
		/** Start a new game of this kind and level */
		onnew: () => void;
		/** Open a technique in the guide */
		onlearn: (technique: TechniqueId) => void;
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
	let hint = $state.raw<Hint | null>(null);
	let stage = $state<1 | 2 | 3>(1);
	let hints = $state(initial.hints);
	let won = $state(false);
	let settingsOpen = $state(false);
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
	function play(next: SudokuProgress) {
		if (next === progress || finished) return;
		undoStack = [...undoStack.slice(-199), progress];
		redoStack = [];
		show(next);
	}

	function show(next: SudokuProgress) {
		progress = next;
		hint = null;
		saved = serializeProgress(next);
		const solved = isComplete(puzzle, next);
		save({ progress: saved }, solved);
		if (solved) {
			won = true;
			locked = null;
		}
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
	}

	function tap(cell: Cell) {
		selected = cell;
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
	const highlight = $derived.by(() => {
		if (!hint) return null;
		const s = hint.step;
		return {
			houses: s.houses,
			cages: s.cages,
			cells: stage >= 2 ? s.cells : [],
			reasons: stage >= 2 ? s.reasons : [],
			eliminations: stage >= 3 ? s.eliminations : [],
			placements: stage >= 3 ? s.placements : [],
		};
	});
	const cage = $derived.by(() => {
		if (!killer || selected === null) return null;
		const c = puzzle.cages.find((k) => k.cells.includes(selected!))!;
		const grid = workingGrid(puzzle, progress, settings.notes);
		return summarizeCage(c.cells, c.sum, grid.values, grid.candidates);
	});
</script>

<div class="game">
	<div class="bar">
		<button class="icon" aria-label="Back to the menu" title="Back to the menu" onclick={onexit}>‹</button>
		<div class="what">
			<strong>{info.name}</strong>
			<span class="muted">{LEVEL_NAMES[game.level]}</span>
		</div>
		<span class="muted">{plural(hints, 'hint')}</span>
		<button class="icon" aria-label={`${info.name} settings`} title={`${info.name} settings`} onclick={() => (settingsOpen = true)}><GearIcon /></button>
	</div>

	<div class="play">
		<div class="board">
			<Board {puzzle} {values} {notes} {selected} focus={locked} {wrong} {highlight} onselect={tap} />
			{#if cage}<CageCombos {cage} />{/if}
		</div>

		<div class="controls">
			{#if hint}
				<HintPanel
					{hint}
					{stage}
					onmore={() => (stage = (stage + 1) as 2 | 3)}
					onapply={() => hint && play(applyHint(puzzle, progress, hint, settings.notes))}
					onlearn={() => hint?.technique && onlearn(hint.technique)}
					onclose={() => (hint = null)}
				/>
			{/if}
			<div class="tools">
				<button disabled={!undoStack.length || finished} onclick={undo}>Undo</button>
				<button disabled={!redoStack.length || finished} onclick={redo}>Redo</button>
				<button disabled={finished} onclick={() => selected !== null && play(erase(puzzle, progress, selected))}>Erase</button>
				<button class:on={pencil} aria-pressed={pencil} disabled={finished} onclick={() => (pencil = !pencil)}>Notes {pencil ? 'on' : 'off'}</button>
				{#if settings.notes !== 'automatic'}
					<button disabled={finished} onclick={() => play(fillNotes(puzzle, progress))}>Fill notes</button>
				{/if}
				<button class="primary" disabled={finished || hint !== null} onclick={requestHint}>Hint</button>
			</div>
			<Pad {counts} {pencil} {locked} disabled={finished} ondigit={(d) => digit(d)} onlock={(d) => (locked = d)} />
		</div>
	</div>
</div>

{#if won}
	<Modal title="Solved!" onclose={() => (won = false)}>
		<p class="points">+{plural(info.points[game.level], 'point')}</p>
		<p>{info.name}, {LEVEL_NAMES[game.level]}: solved {hints ? `with ${plural(hints, 'hint')}` : 'without hints'}.</p>
		<div class="buttons">
			<button onclick={onexit}>Menu</button>
			<!-- svelte-ignore a11y_autofocus -->
			<button class="primary" autofocus onclick={onnew}>New game</button>
		</div>
	</Modal>
{/if}

{#if settingsOpen}
	<GameSettingsDialog {workspace} kind={initial.kind} onclose={() => (settingsOpen = false)} />
{/if}

<style>
	.game {
		padding: 0.5rem max(0.75rem, env(safe-area-inset-left)) 1rem;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		max-width: 60rem;
		margin: 0 auto 0.5rem;
	}
	.icon {
		border: none;
		background: none;
		font-size: 1.8rem;
		line-height: 1;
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
	.what {
		flex: 1;
		display: flex;
		gap: 0.5rem;
		align-items: baseline;
		min-width: 0;
	}
	.muted {
		color: var(--muted);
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
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.tools button {
		flex: 1 1 auto;
		padding: 0.45rem 0.6rem;
	}
	.tools .on {
		background: var(--accent-soft);
		border-color: var(--accent);
	}
	.buttons {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 1rem;
	}
	.points {
		margin: 0;
		font-size: 1.6rem;
		font-weight: 700;
		color: var(--accent);
	}
</style>
