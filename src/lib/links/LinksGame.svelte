<!--
	Playing Links or Trail (one line through a maze: the same game with one pair and walls): the
	board, the tools (undo, redo, hint) and hints. Lines are drawn by dragging (each drag one move);
	progress is kept here and saved with every change, like the other games'.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { pointsOf, settingsOf, updateGame, type Game, type GameChanges } from '../../core';
	import { gameInfo } from '../../games/catalog';
	import { applyHint, findHint, type LinksHint } from '../../games/links/hints';
	import {
		allConnected,
		extendStroke,
		isComplete,
		linksSettings,
		parseProgress,
		serializeProgress,
		startStroke,
		withStroke,
		wrongCells,
		type LinksProgress,
		type Stroke,
	} from '../../games/links/progress';
	import { parsePuzzle, parseTrail } from '../../games/links/puzzle';
	import { attempt } from '../attempt';
	import { levelText, plural } from '../display';
	import GameSettingsDialog from '../GameSettingsDialog.svelte';
	import { notices } from '../notices.svelte';
	import GearIcon from '../ui/GearIcon.svelte';
	import HintPanel from '../ui/HintPanel.svelte';
	import PageBar from '../ui/PageBar.svelte';
	import PlayLayout from '../ui/PlayLayout.svelte';
	import ToolIcon from '../ui/ToolIcon.svelte';
	import type { Workspace } from '../workspace.svelte';
	import Board, { type LinksHighlight } from './Board.svelte';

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
	const trail = initial.kind === 'trail';
	const puzzle = (trail ? parseTrail(initial.puzzle) : parsePuzzle(initial.puzzle))!;
	const info = gameInfo(initial.kind);
	const settings = $derived(linksSettings(settingsOf(workspace.data, initial.kind)));

	let progress = $state.raw<LinksProgress>(parseProgress(initial.progress, puzzle)!);
	/** The progress text last saved or loaded: anything else in the data came from elsewhere */
	let saved = initial.progress;
	let undoStack = $state.raw<readonly LinksProgress[]>([]);
	let redoStack = $state.raw<readonly LinksProgress[]>([]);
	let hint = $state.raw<LinksHint | null>(null);
	let stage = $state<1 | 2 | 3>(1);
	let hints = $state(initial.hints);
	let settingsOpen = $state(false);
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
			stroke = null;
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
	function play(next: LinksProgress, continuing = false) {
		// (solved already: the rest of a drag must not change the lines while the finishing save is on its way)
		if (done() || serializeProgress(next) === saved) return;
		if (!continuing) {
			undoStack = [...undoStack.slice(-199), progress];
			redoStack = [];
		}
		show(next);
	}

	function show(next: LinksProgress) {
		progress = next;
		hint = null;
		saved = serializeProgress(next);
		save({ progress: saved }, isComplete(puzzle, next));
	}

	/** (solved, perhaps with its finishing save still on the way: nothing changes any more) */
	const done = () => finished || isComplete(puzzle, progress);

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

	/** The line being drawn, and whether it has been recorded for undo yet */
	let stroke: { line: Stroke; recorded: boolean } | null = null;

	function draw() {
		if (!stroke) return;
		const before = saved;
		play(withStroke(stroke.line), stroke.recorded);
		if (saved !== before) stroke.recorded = true;
	}

	function onstart(cell: number) {
		if (finished) return;
		const line = startStroke(puzzle, progress, cell);
		stroke = line ? { line, recorded: false } : null;
		// (on a dot, the old line goes only once the drag moves: a stray touch on a dot of a long line costs nothing)
		if (puzzle.dot[cell] === -1) draw();
	}

	function onend() {
		// a drag that ended where it began (forward and back again) leaves no undo step
		if (stroke?.recorded && saved === serializeProgress(stroke.line.base)) undoStack = undoStack.slice(0, -1);
		stroke = null;
	}

	function onreach(cell: number) {
		if (!stroke) return;
		const line = extendStroke(puzzle, stroke.line, cell);
		if (line === stroke.line) return;
		stroke.line = line;
		draw();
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

	const wrong = $derived.by(() => {
		if (hint?.kind === 'mistake' && stage >= 2) return new Set(progress[hint.color]!.slice(Math.max(1, hint.keep.length)));
		return settings.mistakes === 'solution' ? wrongCells(puzzle, progress) : new Set<number>();
	});
	const highlight = $derived.by((): LinksHighlight | null => {
		if (!hint) return null;
		if (hint.kind === 'mistake') return { color: hint.color, path: [], dots: true };
		// (a Trail's next stretch goes on from the player's line: its dots aren't where to look)
		const dots = !trail || progress[0]!.length < 2;
		return { color: hint.color, path: stage === 1 ? [] : stage === 2 ? hint.path.slice(0, hint.partial + 1) : hint.path, dots };
	});
	const unfilled = $derived(!finished && allConnected(puzzle, progress) && !isComplete(puzzle, progress));
</script>

<PlayLayout>
	{#snippet top()}
		<PageBar backLabel="Back to the menu" onback={onexit}>
			{#snippet title()}<strong>{info.name}</strong> <span class="muted">{puzzle.width}×{puzzle.height} · {levelText(game.level)}</span>{/snippet}
			<button class="icon" aria-label={`${info.name} settings`} title={`${info.name} settings`} onclick={() => (settingsOpen = true)}><GearIcon /></button>
		</PageBar>
	{/snippet}
	{#snippet board()}
		<Board {puzzle} name={info.name} single={trail} lines={progress} {wrong} {highlight} {onstart} {onreach} {onend} />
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
				<HintPanel {hint} {stage} onmore={() => (stage = (stage + 1) as 2 | 3)} onapply={() => hint && play(applyHint(progress, hint))} onclose={() => (hint = null)} />
			{/if}
			<div class="tools">
				<button class="tool" aria-label="Undo" title="Undo" disabled={!undoStack.length} onclick={undo}><ToolIcon name="undo" /></button>
				<button class="tool" aria-label="Redo" title="Redo" disabled={!redoStack.length} onclick={redo}><ToolIcon name="redo" /></button>
				<button class="primary tool" aria-label="Hint" title="Hint" disabled={hint !== null} onclick={requestHint}><ToolIcon name="hint" /></button>
			</div>
			{#if !hint}
				<p class="tip muted" aria-live="polite">{#if trail}{unfilled ? 'The line reaches the other dot, but some cells are still empty: it must pass through every cell.' : 'Drag from a dot: one line through every cell.'}{:else}{unfilled ? 'Every pair is joined, but some cells are still empty: the lines must fill every cell.' : 'Drag from a dot to draw its line.'}{/if}</p>
			{/if}
		{/if}
	{/snippet}
</PlayLayout>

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
