<!--
	Playing a Nonogram: the board, the tools (undo, redo, fill or cross out, hint) and hints. A tap
	fills a cell (or crosses it out, in cross mode) or clears it again; a drag does the same along a
	row or column, as one move. Progress is kept here and saved with every move, like the Sudoku's.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { pointsOf, settingsOf, updateGame, type Game, type GameChanges } from '../../core';
	import { gameInfo } from '../../games/catalog';
	import { NONOGRAM_GUIDE } from '../../games/nonogram/guide';
	import { applyHint, findHint, type NonogramHint } from '../../games/nonogram/hints';
	import { EMPTY, FILLED, UNKNOWN, type CellState } from '../../games/nonogram/line';
	import { isComplete, nonogramSettings, parseProgress, serializeProgress, setCells, wrongCells, type NonogramProgress } from '../../games/nonogram/progress';
	import { parsePuzzle } from '../../games/nonogram/puzzle';
	import { techniqueById, type TechniqueId } from '../../games/nonogram/techniques';
	import { attempt } from '../attempt';
	import { levelText, plural } from '../display';
	import GameSettingsDialog from '../GameSettingsDialog.svelte';
	import { notices } from '../notices.svelte';
	import GearIcon from '../ui/GearIcon.svelte';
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
		game,
		starting,
		onexit,
		onnew,
	}: {
		workspace: Workspace;
		game: Game;
		starting: boolean;
		onexit: () => void;
		onnew: () => void;
	} = $props();

	// a game's puzzle never changes; the view is recreated for another game (keyed in App)
	const initial = untrack(() => game);
	const puzzle = parsePuzzle(initial.puzzle)!;
	const info = gameInfo(initial.kind);
	const settings = $derived(nonogramSettings(settingsOf(workspace.data, initial.kind)));

	let progress = $state.raw<NonogramProgress>(parseProgress(initial.progress, puzzle)!);
	/** The progress text last saved or loaded: anything else in the data came from elsewhere */
	let saved = initial.progress;
	let undoStack = $state.raw<readonly NonogramProgress[]>([]);
	let redoStack = $state.raw<readonly NonogramProgress[]>([]);
	/** What a tap does: fill, or cross out */
	let mode = $state<'fill' | 'cross'>('fill');
	let hint = $state.raw<NonogramHint | null>(null);
	let stage = $state<1 | 2 | 3>(1);
	let hints = $state(initial.hints);
	let settingsOpen = $state(false);
	let learning = $state<TechniqueId | null>(null);
	const finished = $derived(game.finished !== null);

	/** Saves under way: while any is, the stored progress lags behind what's shown */
	let saving = $state(0);

	// progress stored from elsewhere (a sync, another tab) is taken over once this view's own saves are done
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

	function save(changes: Omit<GameChanges, 'finished'>, finish = false) {
		const id = game.id;
		saving++;
		void attempt(
			(text) => notices.error(text),
			() => workspace.edit('Play', (d, t) => (d.games.some((g) => g.id === id) ? updateGame(d, id, finish ? { ...changes, finished: t } : changes, t) : d), { undoable: false }),
		).finally(() => saving--);
	}

	/** Makes a move (`continuing`: part of the stroke already recorded for undo) */
	function play(next: NonogramProgress, continuing = false) {
		// (solved here already: the rest of a drag must not change the picture while the finishing save is on its way)
		if (next === progress || finished || isComplete(puzzle, progress)) return;
		if (!continuing) {
			undoStack = [...undoStack.slice(-199), progress];
			redoStack = [];
		}
		show(next);
	}

	function show(next: NonogramProgress) {
		progress = next;
		hint = null;
		saved = serializeProgress(next);
		save({ progress: saved }, isComplete(puzzle, next));
	}

	function undo() {
		const last = undoStack.at(-1);
		if (!last || finished || isComplete(puzzle, progress)) return;
		undoStack = undoStack.slice(0, -1);
		redoStack = [...redoStack, progress];
		show(last);
	}

	function redo() {
		const next = redoStack.at(-1);
		if (!next || finished || isComplete(puzzle, progress)) return;
		redoStack = redoStack.slice(0, -1);
		undoStack = [...undoStack, progress];
		show(next);
	}

	/**
	 * The stroke under way: what its first cell was and what the stroke makes cells; it changes only
	 * cells that were like the first one (filling over blanks leaves crosses alone), as one move.
	 */
	let stroke: { from: CellState; to: CellState; recorded: boolean } | null = null;

	function onstroke(cells: readonly number[], start: boolean) {
		if (finished) return;
		if (start) {
			const from = progress[cells[0]!]!;
			const to = mode === 'fill' ? (from === FILLED ? UNKNOWN : FILLED) : from === EMPTY ? UNKNOWN : EMPTY;
			stroke = { from, to, recorded: false };
		}
		if (!stroke) return;
		const changing = cells.filter((c) => progress[c] === stroke!.from);
		if (!changing.length) return;
		const next = setCells(progress, changing, stroke.to);
		play(next, stroke.recorded);
		stroke.recorded = true;
	}

	function requestHint() {
		if (finished) return;
		const found = findHint(puzzle, progress);
		if (!found) return;
		hint = found;
		stage = 1;
		hints++;
		save({ hints });
	}

	const wrong = $derived(
		hint?.kind === 'mistake' && stage >= 2 ? new Set(hint.wrong) : settings.mistakes === 'solution' ? wrongCells(puzzle, progress) : new Set<number>(),
	);
	const highlight = $derived(hint ? highlightOf(hint, stage) : null);
</script>

<PlayLayout>
	{#snippet top()}
		<PageBar backLabel="Back to the menu" onback={onexit}>
			{#snippet title()}<strong>{info.name}</strong> <span class="muted">{puzzle.width}×{puzzle.height} · {levelText(game.level)}</span>{/snippet}
			<button class="icon" aria-label={`${info.name} settings`} title={`${info.name} settings`} onclick={() => (settingsOpen = true)}><GearIcon /></button>
		</PageBar>
	{/snippet}
	{#snippet board()}
		<Board {puzzle} cells={progress} {wrong} {highlight} solved={finished} {onstroke} />
	{/snippet}
	{#snippet controls()}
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
					onapply={() => hint && play(applyHint(progress, hint))}
					onlearn={() => (learning = (hint?.technique as TechniqueId | null) ?? null)}
					onclose={() => (hint = null)}
				/>
			{/if}
			<div class="tools">
				<button class="tool" aria-label="Undo" title="Undo" disabled={!undoStack.length} onclick={undo}><ToolIcon name="undo" /></button>
				<button class="tool" aria-label="Redo" title="Redo" disabled={!redoStack.length} onclick={redo}><ToolIcon name="redo" /></button>
				<button class="tool" class:on={mode === 'fill'} aria-label="Fill" title="Fill" aria-pressed={mode === 'fill'} onclick={() => (mode = 'fill')}><ToolIcon name="square" /></button>
				<button class="tool" class:on={mode === 'cross'} aria-label="Cross out" title="Cross out" aria-pressed={mode === 'cross'} onclick={() => (mode = 'cross')}><ToolIcon name="cross" /></button>
				<button class="primary tool" aria-label="Hint" title="Hint" disabled={hint !== null} onclick={requestHint}><ToolIcon name="hint" /></button>
			</div>
			{#if !hint}<p class="tip muted">Tap or drag along a row or column; tap again to clear.</p>{/if}
		{/if}
	{/snippet}
</PlayLayout>

{#if learning}
	<Modal title={techniqueById(learning).name} closeButton onclose={() => (learning = null)}>
		<TechniqueCard id={learning} name={techniqueById(learning).name} guide={NONOGRAM_GUIDE[learning]} heading={false} />
	</Modal>
{/if}

{#if settingsOpen}
	<GameSettingsDialog {workspace} kind={initial.kind} onclose={() => (settingsOpen = false)} />
{/if}

<style>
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
	.tip {
		margin: 0;
		font-size: 0.85rem;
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
