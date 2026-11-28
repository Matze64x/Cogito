<!--
	Playing Slide: the board, the tools (undo, redo, hint), the moves made, and hints. Progress is kept
	here and saved with every move, like the other games'.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { pointsOf, updateGame, type Game, type GameChanges } from '../../core';
	import { gameInfo } from '../../games/catalog';
	import { applyHint, findHint, type SlideHint } from '../../games/slide/hints';
	import { isComplete, moveBlock, parseProgress, serializeProgress, type SlideProgress } from '../../games/slide/progress';
	import { parsePuzzle, rangeOf } from '../../games/slide/puzzle';
	import { bestMove } from '../../games/slide/solver';
	import { attempt } from '../attempt';
	import { levelText, plural } from '../display';
	import { notices } from '../notices.svelte';
	import HintPanel from '../ui/HintPanel.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import PlayLayout from '../ui/PlayLayout.svelte';
	import ToolIcon from '../ui/ToolIcon.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Board, { type SlideHighlight } from './Board.svelte';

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

	let progress = $state.raw<SlideProgress>(parseProgress(initial.progress, puzzle)!);
	/** The progress text last saved or loaded: anything else in the data came from elsewhere */
	let saved = initial.progress;
	let undoStack = $state.raw<readonly SlideProgress[]>([]);
	let redoStack = $state.raw<readonly SlideProgress[]>([]);
	let hint = $state.raw<SlideHint | null>(null);
	let stage = $state<1 | 2 | 3>(1);
	let hints = $state(initial.hints);
	const finished = $derived(game.finished !== null);
	/** The fewest moves the puzzle takes: worked out only once it's solved (a search, not for every opening) */
	const fewest = $derived(finished ? (bestMove(puzzle, puzzle.start)?.moves ?? 0) : 0);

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

	/** (solved, perhaps with its finishing save still on the way: nothing changes any more) */
	const done = () => finished || isComplete(puzzle, progress);

	function play(next: SlideProgress) {
		if (done() || next === progress) return;
		undoStack = [...undoStack.slice(-199), progress];
		redoStack = [];
		show(next);
	}

	function show(next: SlideProgress) {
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

	function onmove(block: number, to: number) {
		// (checked against the blocks as they are now: an undo or sync during the drag may have moved one into the way)
		const [low, high] = rangeOf(puzzle, progress.at, block);
		if (to >= low && to <= high) play(moveBlock(progress, block, to));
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

	const highlight = $derived.by((): SlideHighlight | null => (hint && stage >= 2 ? { block: hint.block, to: stage >= 3 ? hint.to : null } : null));
</script>

<PlayLayout>
	{#snippet top()}
		<PageBar backLabel="Back to the menu" onback={onexit}>
			{#snippet title()}<strong>{info.name}</strong> <span class="muted">{levelText(game.level)}</span>{/snippet}
		</PageBar>
	{/snippet}
	{#snippet board()}
		<Board {puzzle} at={progress.at} {highlight} solved={finished} {onmove} />
	{/snippet}
	{#snippet controls()}
		{#if finished}
			<section class="solved" aria-live="polite">
				<h3>Solved!</h3>
				<p class="points">+{plural(pointsOf(game), 'point')}</p>
				<p class="muted">{plural(progress.moves, 'move')}{progress.moves === fewest ? ': the fewest possible!' : ` (the fewest possible: ${fewest})`}</p>
				<div class="buttons">
					<button onclick={onexit}>Menu</button>
					<button class="primary" disabled={starting} onclick={onnew}>{starting ? 'Making…' : 'New game'}</button>
				</div>
			</section>
		{:else}
			{#if hint}
				<HintPanel {hint} {stage} onmore={() => (stage = (stage + 1) as 2 | 3)} onapply={() => hint && play(applyHint(progress, hint))} onclose={() => (hint = null)} />
			{/if}
			<div class="tools">
				<button class="tool" aria-label="Undo" title="Undo" disabled={!undoStack.length} onclick={undo}><ToolIcon name="undo" /></button>
				<button class="tool" aria-label="Redo" title="Redo" disabled={!redoStack.length} onclick={redo}><ToolIcon name="redo" /></button>
				<button class="primary tool" aria-label="Hint" title="Hint" disabled={hint !== null} onclick={requestHint}><ToolIcon name="hint" /></button>
			</div>
			{#if !hint}
				<p class="tip muted" aria-live="polite">{progress.moves ? plural(progress.moves, 'move') : 'Drag the blocks: get the marked one out on the right.'}</p>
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
