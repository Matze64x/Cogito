<!--
	Playing Mines: the board, the tools (undo, redo, open or flag, hint), the mines left, and hints.
	Progress is kept here and saved with every change, like the other games'.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { pointsOf, updateGame, type Game, type GameChanges } from '../../core';
	import { gameInfo } from '../../games/catalog';
	import { applyHint, findHint, type MinesHint } from '../../games/mines/hints';
	import { chord, emptyProgress, HIDDEN, isComplete, minesLeft, type MinesProgress, OPEN, parseProgress, reveal, serializeProgress, toggleFlag } from '../../games/mines/progress';
	import { parsePuzzle } from '../../games/mines/puzzle';
	import { attempt } from '../attempt';
	import { levelText } from '../display';
	import { notices } from '../notices.svelte';
	import HintPanel from '../ui/HintPanel.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import PlayLayout from '../ui/PlayLayout.svelte';
	import SolvedPanel from '../ui/SolvedPanel.svelte';
	import ToolIcon from '../ui/ToolIcon.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Board, { type MinesHighlight } from './Board.svelte';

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

	let progress = $state.raw<MinesProgress>(parseProgress(initial.progress, puzzle)!);
	/** The progress text last saved or loaded: anything else in the data came from elsewhere */
	let saved = initial.progress;
	let undoStack = $state.raw<readonly MinesProgress[]>([]);
	let redoStack = $state.raw<readonly MinesProgress[]>([]);
	let hint = $state.raw<MinesHint | null>(null);
	/** What a tap on a hidden cell does */
	let mode = $state<'open' | 'flag'>('open');
	let stage = $state<1 | 2 | 3>(1);
	let hints = $state(initial.hints);
	/** Playing it again from the start (after solving it): nothing is saved, nothing new counts */
	let replaying = $state(false);
	/** Solved: the stored game, or (replaying) this round */
	const finished = $derived(replaying ? isComplete(puzzle, progress) : game.finished !== null);

	/** Saves under way: while any is, the stored progress lags behind what's shown */
	let saving = $state(0);

	// progress stored from elsewhere (a sync, another tab) is taken over once this view's own saves are done
	$effect(() => {
		const stored = game.progress;
		const storedHints = game.hints;
		untrack(() => (hints = Math.max(hints, storedHints)));
		if (replaying || saving > 0 || stored === saved) return;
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
		if (replaying) return;
		const id = game.id;
		saving++;
		void attempt(
			(text) => notices.error(text),
			() => workspace.edit('Play', (d, t) => (d.games.some((g) => g.id === id) ? updateGame(d, id, finish ? { ...changes, finished: t } : changes, t) : d), { undoable: false }),
		).finally(() => saving--);
	}

	/** (solved, perhaps with its finishing save still on the way: nothing changes any more) */
	const done = () => finished || isComplete(puzzle, progress);

	function play(next: MinesProgress) {
		if (done() || next === progress) return;
		undoStack = [...undoStack.slice(-199), progress];
		redoStack = [];
		show(next);
	}

	function show(next: MinesProgress) {
		progress = next;
		hint = null;
		saved = serializeProgress(next);
		save({ progress: saved }, isComplete(puzzle, next));
	}

	function undo() {
		const last = undoStack.at(-1);
		if (!last || done()) return;
		undoStack = undoStack.slice(0, -1);
		redoStack = [...redoStack, progress];
		show(last);
	}

	function redo() {
		const next = redoStack.at(-1);
		if (!next || done()) return;
		redoStack = redoStack.slice(0, -1);
		undoStack = [...undoStack, progress];
		show(next);
	}

	/** The same puzzle again from the start (only once solved): to find a better way */
	function restart() {
		progress = emptyProgress(puzzle);
		undoStack = [];
		redoStack = [];
		hint = null;
		replaying = true;
	}

	function requestHint() {
		if (done()) return;
		const found = findHint(puzzle, progress);
		if (!found) return;
		hint = found;
		stage = 1;
		hints++;
		save({ hints });
	}

	const highlight = $derived.by((): MinesHighlight | null =>
		hint ? { from: hint.from, safe: stage >= 3 ? hint.safe : [], mines: stage >= 3 ? hint.mines : [], wrong: stage >= 2 ? hint.wrong : [] } : null,
	);

	const left = $derived(minesLeft(puzzle, progress));

	function ontap(cell: number) {
		const s = progress[cell];
		if (s === OPEN) play(chord(puzzle, progress, cell));
		else if (mode === 'flag') play(toggleFlag(progress, cell));
		// (in open mode a flag protects its cell: take it away first)
		else if (s === HIDDEN) play(reveal(puzzle, progress, cell));
	}
</script>

<PlayLayout>
	{#snippet top()}
		<PageBar backLabel="Back to the menu" onback={onexit}>
			{#snippet title()}<strong>{info.name}</strong> <span class="muted">{puzzle.width}×{puzzle.height} · {levelText(game.level)}</span>{/snippet}
		</PageBar>
	{/snippet}
	{#snippet board()}
		<Board {puzzle} cells={progress} {highlight} solved={finished} {ontap} onhold={(cell) => play(toggleFlag(progress, cell))} />
	{/snippet}
	{#snippet controls()}
		{#if finished}
			<SolvedPanel points={pointsOf(game)} replay={replaying} detail={null} {starting} onagain={restart} {onexit} {onnew} />
		{:else}
			{#if hint}
				<HintPanel {hint} {stage} onmore={() => (stage = (stage + 1) as 2 | 3)} onapply={() => hint && play(applyHint(puzzle, progress, hint))} onclose={() => (hint = null)} />
			{/if}
			<div class="tools">
				<button class="tool" aria-label="Undo" title="Undo" disabled={!undoStack.length} onclick={undo}><ToolIcon name="undo" /></button>
				<button class="tool" aria-label="Redo" title="Redo" disabled={!redoStack.length} onclick={redo}><ToolIcon name="redo" /></button>
				<button class="tool" class:on={mode === 'open'} aria-label="Open" title="Open" aria-pressed={mode === 'open'} onclick={() => (mode = 'open')}><ToolIcon name="dig" /></button>
				<button class="tool" class:on={mode === 'flag'} aria-label="Flag" title="Flag" aria-pressed={mode === 'flag'} onclick={() => (mode = 'flag')}><ToolIcon name="flag" /></button>
				<button class="primary tool" aria-label="Hint" title="Hint" disabled={hint !== null} onclick={requestHint}><ToolIcon name="hint" /></button>
			</div>
			{#if !hint}
				<p class="tip muted" aria-live="polite">{left < 0 ? 'More flags than mines' : left === 1 ? '1 mine left' : `${left} mines left`} · hold a cell to flag it</p>
			{/if}
		{/if}
	{/snippet}
</PlayLayout>

<style>
	.tip {
		margin: 0;
		font-size: 0.85rem;
		text-align: center;
	}
</style>
