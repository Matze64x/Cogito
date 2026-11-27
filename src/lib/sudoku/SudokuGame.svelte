<!--
	Playing a Sudoku or Killer Sudoku: the board, the digit pad and tools, the timer, and hints.

	Moves change the progress here first (so input never waits for storage) and are then saved as
	the game's progress. Undo/redo are per game and last while the game is open. If the stored
	progress changes from elsewhere (a sync, another tab), it's taken over and the undo history ends.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { updateGame, type Game, type GameChanges } from '../../core';
	import { combinations, fillOptions, formatCombination } from '../../games/sudoku/combinations';
	import { cellName, columnOf, DIGITS, rowOf, type Cell, type Digit } from '../../games/sudoku/geometry';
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
		toggleNote,
		wrongCells,
		type SudokuProgress,
	} from '../../games/sudoku/progress';
	import { parsePuzzle } from '../../games/sudoku/puzzle';
	import { gameInfo, LEVEL_NAMES } from '../../games/catalog';
	import type { TechniqueId } from '../../games/sudoku/step';
	import { attempt } from '../attempt';
	import { PlayClock } from '../play-clock.svelte';
	import { formatDuration, plural } from '../display';
	import { notices } from '../notices.svelte';
	import { touchFirst } from '../pointer';
	import { displayKeys, shortcuts } from '../shortcuts.svelte';
	import Modal from '../ui/Modal.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Board from './Board.svelte';
	import HintPanel from './HintPanel.svelte';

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
	const preferences = $derived(workspace.data.preferences);

	let progress = $state.raw<SudokuProgress>(parseProgress(initial.progress, puzzle)!);
	/** The progress text last saved or loaded: anything else in the data came from elsewhere */
	let saved = initial.progress;
	let undoStack = $state.raw<readonly SudokuProgress[]>([]);
	let redoStack = $state.raw<readonly SudokuProgress[]>([]);
	let selected = $state<Cell | null>(puzzle.givens.findIndex((d) => d === 0));
	let pencil = $state(false);
	let hint = $state.raw<Hint | null>(null);
	let stage = $state<1 | 2 | 3>(1);
	let hints = $state(initial.hints);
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

	// ---------------------------------------------------------------- the clock

	const clock = new PlayClock(initial.elapsed);
	const elapsed = $derived(clock.seconds);

	/** Runs while the game is shown, the app is visible and the game isn't solved (here or elsewhere) */
	$effect(() => {
		if (finished) clock.stop();
	});
	$effect(() => {
		const resume = () => {
			if (!finished && document.visibilityState === 'visible') clock.start();
		};
		untrack(resume);
		const onVisibility = () => {
			if (document.visibilityState === 'visible') return untrack(resume);
			clock.stop();
			save({});
		};
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			document.removeEventListener('visibilitychange', onVisibility);
			clock.stop();
			save({});
		};
	});

	// ---------------------------------------------------------------- saving

	/** Saves the time played and `changes`; `finish`: the game is solved now */
	function save(changes: Omit<GameChanges, 'finished'>, finish = false) {
		const id = game.id;
		const all = { elapsed: clock.seconds, ...changes };
		saving++;
		void attempt(
			(text) => notices.error(text),
			() => workspace.edit('Play', (d, t) => (d.games.some((g) => g.id === id) ? updateGame(d, id, finish ? { ...all, finished: t } : all, t) : d), { undoable: false }),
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
		if (isComplete(puzzle, next)) {
			clock.stop();
			save({ progress: saved }, true);
			won = true;
		} else save({ progress: saved });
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

	// ---------------------------------------------------------------- input

	function digit(d: Digit) {
		if (selected === null) return;
		if (pencil) play(toggleNote(puzzle, progress, selected, d, preferences.notes));
		else play(enterDigit(puzzle, progress, selected, d, preferences.notes));
	}

	function eraseCell() {
		if (selected !== null) play(erase(puzzle, progress, selected));
	}

	function move(dr: number, dc: number) {
		const cell = selected ?? 40;
		selected = ((rowOf(cell) + dr + 9) % 9) * 9 + ((columnOf(cell) + dc + 9) % 9);
	}

	function requestHint() {
		if (finished) return;
		if (hint) {
			if (stage < 3) stage = (stage + 1) as 2 | 3;
			else play(applyHint(puzzle, progress, hint, preferences.notes));
			return;
		}
		const found = findHint(puzzle, progress, preferences.notes);
		if (!found) return;
		hint = found;
		stage = 1;
		hints++;
		save({ hints });
	}

	// ---------------------------------------------------------------- what's shown

	const values = $derived(cellValues(puzzle, progress));
	const notes = $derived(shownNotes(puzzle, progress, preferences.notes));
	const counts = $derived(digitCounts(puzzle, progress));
	const wrong = $derived(
		hint?.kind === 'mistake' && stage >= 2
			? new Set(hint.step.cells)
			: preferences.mistakes === 'solution'
				? wrongCells(puzzle, progress)
				: preferences.mistakes === 'conflicts'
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

	/** Killer: the selected cell's cage and its combinations (those the candidates still allow, and the rest) */
	const cage = $derived.by(() => {
		if (!killer || selected === null) return null;
		const c = puzzle.cages.find((k) => k.cells.includes(selected!))!;
		const grid = workingGrid(puzzle, progress, preferences.notes);
		const empty = c.cells.filter((x) => !grid.values[x]);
		const placed = c.cells.filter((x) => grid.values[x]).map((x) => grid.values[x]!);
		const rest = c.sum - placed.reduce((s, d) => s + d, 0);
		const used = placed.reduce((m, d) => m | (1 << (d - 1)), 0);
		const possible = new Set(fillOptions(empty, empty.map((x) => grid.candidates[x]!), rest, true).sets);
		const all = combinations(c.cells.length, c.sum).filter((set) => (set & used) === used);
		return { sum: c.sum, size: c.cells.length, combos: all.map((set) => ({ text: formatCombination(set), possible: possible.has(set & ~used) })) };
	});

	let won = $state(false);

	$effect(() =>
		shortcuts.add([
			...DIGITS.map((d) => ({ keys: [String(d)], keysLabel: '1–9', description: 'Enter the digit (a note in note mode)', group: 'Playing', visible: () => d === 1, run: () => digit(d) })),
			{ keys: ['Backspace', 'Delete', '0'], description: 'Erase the cell', group: 'Playing', run: eraseCell },
			{ keys: ['n'], description: 'Note mode on/off', group: 'Playing', run: () => (pencil = !pencil) },
			{ keys: ['h'], description: 'Hint (again: more of it, then apply it)', group: 'Playing', run: requestHint },
			{ keys: ['Escape'], description: 'Close the hint', group: 'Playing', when: () => hint !== null, run: () => (hint = null) },
			{ keys: ['Mod+z'], description: 'Undo', group: 'Playing', run: undo },
			{ keys: ['Mod+Shift+z', 'Mod+y'], description: 'Redo', group: 'Playing', run: redo },
			{ keys: ['ArrowUp'], keysLabel: '←↑→↓', description: 'Move', group: 'Playing', repeat: true, run: () => move(-1, 0) },
			{ keys: ['ArrowDown'], description: 'Move', group: 'Playing', visible: () => false, repeat: true, run: () => move(1, 0) },
			{ keys: ['ArrowLeft'], description: 'Move', group: 'Playing', visible: () => false, repeat: true, run: () => move(0, -1) },
			{ keys: ['ArrowRight'], description: 'Move', group: 'Playing', visible: () => false, repeat: true, run: () => move(0, 1) },
		]),
	);

	const info = gameInfo(initial.kind);
	const key = (k: string) => (touchFirst ? '' : ` (${displayKeys(k)})`);
</script>

<div class="game">
	<div class="bar">
		<button class="back" aria-label="Back to the menu" title="Back to the menu" onclick={onexit}>‹</button>
		<div class="what">
			<strong>{info.name}</strong>
			<span class="muted">{LEVEL_NAMES[game.level]}</span>
		</div>
		<span class="muted stat" title="Hints">💡 {hints}</span>
		<span class="time" aria-label="Time played">{formatDuration(elapsed)}</span>
	</div>

	<div class="play">
		<div class="board">
			<Board {puzzle} {values} {notes} {selected} {wrong} {highlight} onselect={(c) => (selected = c)} />
			{#if cage}
				<p class="cage" aria-label="Cage combinations">
					<span class="muted">{cage.sum} in {cage.size}:</span>
					{#each cage.combos as combo (combo.text)}
						<span class="combo" class:out={!combo.possible}>{combo.text}</span>
					{/each}
				</p>
			{/if}
		</div>

		<div class="controls">
			{#if hint}
				<HintPanel
					{hint}
					{stage}
					onmore={() => (stage = (stage + 1) as 2 | 3)}
					onapply={() => hint && play(applyHint(puzzle, progress, hint, preferences.notes))}
					onlearn={() => hint?.technique && onlearn(hint.technique)}
					onclose={() => (hint = null)}
				/>
			{/if}
			<div class="tools">
				<button disabled={!undoStack.length || finished} title={`Undo${key('Mod+z')}`} onclick={undo}>Undo</button>
				<button disabled={finished} title={`Erase${key('Delete')}`} onclick={eraseCell}>Erase</button>
				<button class:on={pencil} aria-pressed={pencil} disabled={finished} title={`Note mode${key('n')}`} onclick={() => (pencil = !pencil)}>Notes {pencil ? 'on' : 'off'}</button>
				{#if preferences.notes !== 'automatic'}
					<button disabled={finished} title="Fill in every candidate as notes" onclick={() => play(fillNotes(puzzle, progress))}>Fill notes</button>
				{/if}
				<button class="primary" disabled={finished} title={`Hint${key('h')}`} onclick={requestHint}>Hint</button>
			</div>
			<div class="pad" class:pencil>
				{#each DIGITS as d (d)}
					<button class="digit" disabled={finished} class:done={counts[d] === 9} aria-label={pencil ? `Note ${d}` : `Digit ${d}`} onclick={() => digit(d)}>
						{d}
						{#if !pencil}<small>{9 - counts[d]!}</small>{/if}
					</button>
				{/each}
			</div>
			{#if selected !== null}<p class="muted where">{cellName(selected)}</p>{/if}
		</div>
	</div>
</div>

{#if won}
	<Modal title="Solved!" onclose={() => (won = false)}>
		<p>
			{info.name}, {LEVEL_NAMES[game.level]}: {formatDuration(elapsed)}{hints ? `, ${plural(hints, 'hint')}` : ', without hints'}.
		</p>
		<div class="buttons">
			<button onclick={onexit}>Menu</button>
			<!-- svelte-ignore a11y_autofocus -->
			<button class="primary" autofocus onclick={onnew}>New game</button>
		</div>
	</Modal>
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
	.back {
		border: none;
		background: none;
		font-size: 1.8rem;
		line-height: 1;
		padding: 0 0.4rem;
		min-width: var(--tap);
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
	.time {
		font-variant-numeric: tabular-nums;
		font-weight: 600;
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
	.cage {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.6rem;
		margin: 0.4rem 0 0;
		font-size: 0.9rem;
	}
	.combo.out {
		color: var(--muted);
		text-decoration: line-through;
		opacity: 0.6;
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
	.pad {
		display: grid;
		grid-template-columns: repeat(9, 1fr);
		gap: 0.3rem;
	}
	@media (min-width: 56rem) {
		.pad {
			grid-template-columns: repeat(3, 1fr);
		}
		.digit {
			aspect-ratio: 1.3;
		}
	}
	.digit {
		position: relative;
		font-size: 1.4rem;
		padding: 0.3rem 0;
		min-height: 3rem;
		color: var(--entered);
	}
	.pencil .digit {
		font-size: 1rem;
		color: var(--muted);
	}
	.digit small {
		position: absolute;
		right: 0.25rem;
		bottom: 0.1rem;
		font-size: 0.65rem;
		color: var(--muted);
	}
	.digit.done {
		opacity: 0.35;
	}
	.where {
		margin: 0;
		font-size: 0.85rem;
	}
	.buttons {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 1rem;
	}
</style>
