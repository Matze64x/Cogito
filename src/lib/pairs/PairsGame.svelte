<!--
	Playing Pairs: the board, the turns taken, and hints (no undo: turning a card can't be unseen).
	A fresh game first shows every card for a few seconds (user 2026-11-29: else the fewest turns
	would be luck); a tap starts at once. Progress is kept here and saved with every card turned.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { pointsOf, updateGame, type Game, type GameChanges } from '../../core';
	import { gameInfo } from '../../games/catalog';
	import { applyHint, findHint, type PairsHint } from '../../games/pairs/hints';
	import { isComplete, isFresh, parseProgress, seeAll, serializeProgress, turn, type PairsProgress } from '../../games/pairs/progress';
	import { parsePuzzle } from '../../games/pairs/puzzle';
	import { attempt } from '../attempt';
	import { levelText, plural } from '../display';
	import { notices } from '../notices.svelte';
	import HintPanel from '../ui/HintPanel.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import PlayLayout from '../ui/PlayLayout.svelte';
	import SolvedPanel from '../ui/SolvedPanel.svelte';
	import ToolIcon from '../ui/ToolIcon.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Board from './Board.svelte';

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

	let progress = $state.raw<PairsProgress>(parseProgress(initial.progress, puzzle)!);
	/** The progress text last saved or loaded: anything else in the data came from elsewhere */
	let saved = initial.progress;
	let hint = $state.raw<PairsHint | null>(null);
	let stage = $state<1 | 2 | 3>(1);
	let hints = $state(initial.hints);
	// (solved here at once: the finishing save may still be on its way, and nothing waits for it)
	const finished = $derived(game.finished !== null || isComplete(progress));

	/** How long a fresh game shows every card: longer for more cards */
	const PREVIEW_MS = 2000 + puzzle.cards.length * 250;
	/** Showing every card (a fresh game's start) */
	let preview = $state(untrack(() => isFresh(progress)) && initial.finished === null);

	// (a timer only while the cards are shown; they count as seen from the start, so leaving or
	// reloading during the look doesn't give another one)
	$effect(() => {
		if (!preview) return;
		untrack(() => show(seeAll(progress)));
		const timer = setTimeout(endPreview, PREVIEW_MS);
		return () => clearTimeout(timer);
	});

	function endPreview() {
		preview = false;
	}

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
	const done = () => finished || isComplete(progress);

	function play(next: PairsProgress) {
		if (done() || next === progress) return;
		show(next);
	}

	function show(next: PairsProgress) {
		progress = next;
		hint = null;
		saved = serializeProgress(next);
		save({ progress: saved }, isComplete(next));
	}



	function requestHint() {
		if (done() || preview) return;
		const found = findHint(puzzle, progress);
		if (!found) return;
		hint = found;
		stage = 1;
		hints++;
		save({ hints });
	}

	const highlight = $derived(hint && stage >= 2 ? (stage >= 3 ? [hint.first, hint.second] : [hint.first]) : []);
</script>

<PlayLayout>
	{#snippet top()}
		<PageBar backLabel="Back to the menu" onback={onexit}>
			{#snippet title()}<strong>{info.name}</strong> <span class="muted">{puzzle.cards.length / 2} pairs · {levelText(game.level)}</span>{/snippet}
		</PageBar>
	{/snippet}
	{#snippet board()}
		<Board {puzzle} cards={progress.cards} reveal={preview} {highlight} solved={finished} ontap={(card) => (preview ? endPreview() : play(turn(puzzle, progress, card)))} />
	{/snippet}
	{#snippet controls()}
		{#if finished}
			<SolvedPanel points={pointsOf(game)} detail={`In ${plural(progress.turns, 'turn')} (${puzzle.cards.length / 2} at the very least)`} {starting} {onagain} {onexit} {onnew} />
		{:else}
			{#if hint}
				<HintPanel {hint} {stage} onmore={() => (stage = (stage + 1) as 2 | 3)} onapply={() => hint && play(applyHint(puzzle, progress, hint))} onclose={() => (hint = null)} />
			{/if}
			<div class="tools" style="justify-content: center">
				<!-- (the hint alone: a button of the usual size, not the whole row) -->
				<button class="primary tool" style="flex: 0 0 5rem" aria-label="Hint" title="Hint" disabled={hint !== null || preview} onclick={requestHint}><ToolIcon name="hint" /></button>
			</div>
			{#if preview}
				<!-- (the bar empties once, in the time the cards are shown: an animation that ends) -->
				<div class="time" style:--preview={`${PREVIEW_MS}ms`} aria-hidden="true"><span></span></div>
				<p class="tip muted" aria-live="polite">Remember where everything is… (tap to start now)</p>
			{:else if !hint}
				<p class="tip muted" aria-live="polite">{progress.turns ? plural(progress.turns, 'turn') : 'Tap two cards to turn them: find the pairs.'}</p>
			{/if}
		{/if}
	{/snippet}
</PlayLayout>

<style>
	.time {
		height: 0.3rem;
		border-radius: 999px;
		background: var(--accent-soft);
		overflow: hidden;
	}
	.time span {
		display: block;
		height: 100%;
		background: var(--accent);
		transform-origin: left;
		animation: empty var(--preview) linear forwards;
	}
	@keyframes empty {
		from {
			transform: scaleX(1);
		}
		to {
			transform: scaleX(0);
		}
	}
	.tip {
		margin: 0;
		font-size: 0.85rem;
		text-align: center;
	}
</style>
