<!--
	Playing Stacks: the board, the tools (undo, redo, hint), the moves made, and hints. A tap picks a
	stack up, the next puts its top run down (or picks another). Progress is kept here and saved with
	every move, like the other games'.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { pointsOf, type Game, type GameChanges } from '../../core';
	import { gameInfo } from '../../games/catalog';
	import { applyHint, findHint, type StacksHint } from '../../games/stacks/hints';
	import { isComplete, move, type StacksProgress, parseProgress, serializeProgress } from '../../games/stacks/progress';
	import { colorsOf, isDone, moveCount, parsePuzzle } from '../../games/stacks/puzzle';
	import { attempt, notices, PageBar } from 'keel/ui';
	import { levelText, plural } from '../display';
	import { savePlay } from '../play';
	import HintPanel from '../ui/HintPanel.svelte';
	import PlayLayout from '../ui/PlayLayout.svelte';
	import SolvedPanel from '../ui/SolvedPanel.svelte';
	import ToolIcon from '../ui/ToolIcon.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Board, { type StacksHighlight } from './Board.svelte';

	let {
		workspace,
		game,
		starting,
		onexit,
		onnew,
		onagain,
	}: {
		workspace: Workspace;
		game: Game;
		starting: boolean;
		onexit: () => void;
		onnew: () => void;
		/** The same puzzle again, as a new game */
		onagain: () => void;
	} = $props();

	// a game's puzzle never changes; the view is recreated for another game (keyed in App)
	const initial = untrack(() => game);
	const puzzle = parsePuzzle(initial.puzzle)!;
	const info = gameInfo(initial.kind);
	/** Colors with blocks for two stacks */
	const twice = [...new Set(puzzle.stacks.join(''))].filter((ch) => puzzle.stacks.join('').split(ch).length - 1 > puzzle.capacity).length;

	let progress = $state.raw<StacksProgress>(parseProgress(initial.progress, puzzle)!);
	/** The progress text last saved or loaded: anything else in the data came from elsewhere */
	let saved = initial.progress;
	let undoStack = $state.raw<readonly StacksProgress[]>([]);
	let redoStack = $state.raw<readonly StacksProgress[]>([]);
	let hint = $state.raw<StacksHint | null>(null);
	let stage = $state<1 | 2 | 3>(1);
	let hints = $state(initial.hints);
	// (solved here at once: the finishing save may still be on its way, and nothing waits for it)
	const finished = $derived(game.finished !== null || isComplete(puzzle, progress));
	/** The stack picked up, whose top run goes where the next tap says */
	let selected = $state<number | null>(null);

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
			selected = null;
		});
	});

	function save(changes: Omit<GameChanges, 'finished'>, finish = false) {
		const id = game.id;
		saving++;
		void attempt(
			(text) => notices.error(text),
			() => savePlay(workspace, id, changes, finish),
		).finally(() => saving--);
	}

	/** (solved, perhaps with its finishing save still on the way: nothing changes any more) */
	const done = () => finished || isComplete(puzzle, progress);

	function play(next: StacksProgress) {
		if (done() || next === progress) return;
		undoStack = [...undoStack.slice(-199), progress];
		redoStack = [];
		show(next);
	}

	function show(next: StacksProgress) {
		progress = next;
		hint = null;
		selected = null;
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

	function requestHint() {
		if (done()) return;
		const found = findHint(puzzle, progress, undoStack);
		if (!found) return;
		hint = found;
		stage = 1;
		hints++;
		save({ hints });
	}

	const highlight = $derived.by((): StacksHighlight | null => (hint?.move && stage >= 2 ? { from: hint.move.from, to: stage >= 3 ? hint.move.to : null } : null));

	/** A tap on a stack: pick it up, put down onto it, or pick another up instead */
	function tap(i: number) {
		if (done()) return;
		const stacks = progress.stacks;
		if (selected === null || selected === i) {
			selected = selected === null && stacks[i] && !isDone(stacks[i], puzzle.capacity) ? i : null;
			return;
		}
		if (moveCount(stacks, puzzle.capacity, selected, i)) return play(move(puzzle, progress, selected, i));
		selected = stacks[i] && !isDone(stacks[i], puzzle.capacity) ? i : null;
	}
</script>

<PlayLayout>
	{#snippet top()}
		<PageBar backLabel="Back to the menu" onback={onexit}>
			{#snippet title()}<strong>{info.name}</strong> <span class="muted">{plural(colorsOf(puzzle.stacks).length, 'color')}{twice ? `, ${twice === colorsOf(puzzle.stacks).length ? 'all' : twice} twice` : ''} · {levelText(game.level)}</span>{/snippet}
		</PageBar>
	{/snippet}
	{#snippet board()}
		<Board stacks={progress.stacks} capacity={puzzle.capacity} {selected} {highlight} solved={finished} ontap={tap} />
	{/snippet}
	{#snippet controls()}
		{#if finished}
			<SolvedPanel points={pointsOf(game)} detail={`${plural(progress.moves, 'move')}${
					puzzle.exact
						? progress.moves <= puzzle.fewest
							? ': the fewest possible!'
							: ` (the fewest possible: ${puzzle.fewest})`
						: progress.moves < puzzle.fewest
							? `: shorter than the best way found (${puzzle.fewest})!`
							: progress.moves === puzzle.fewest
								? ': as short as the best way found!'
								: ` (the best way found: ${puzzle.fewest})`
				}`} {starting} {onagain} {onexit} {onnew} />
		{:else}
			{#if hint}
				<HintPanel {hint} {stage} onmore={() => (stage = (stage + 1) as 2 | 3)} onapply={() => hint && play(applyHint(puzzle, progress, hint))} onclose={() => (hint = null)} />
			{/if}
			<div class="tools">
				<button class="tool" aria-label="Undo" title="Undo" disabled={!undoStack.length} onclick={undo}><ToolIcon name="undo" /></button>
				<button class="tool" aria-label="Redo" title="Redo" disabled={!redoStack.length} onclick={redo}><ToolIcon name="redo" /></button>
				<button class="primary tool" aria-label="Hint" title="Hint" disabled={hint !== null} onclick={requestHint}><ToolIcon name="hint" /></button>
			</div>
			{#if !hint}
				<p class="tip muted" aria-live="polite">{progress.moves ? plural(progress.moves, 'move') : 'Tap a stack to pick up its top color, then tap where it goes.'}</p>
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
