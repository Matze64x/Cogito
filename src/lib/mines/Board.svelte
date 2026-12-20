<!--
	A Mines grid as one SVG: hidden cells raised, open ones with their numbers, flags, mines opened by
	mistake (red), and once solved every mine. A tap acts by the mode (open or flag); holding a cell
	flags it; a tap on a number whose mines are flagged opens its other neighbors. A hint marks the
	numbers it reasons from and, at the end, the cells it decides.
-->
<script lang="ts">
	import { BLOWN, FLAG, HIDDEN, OPEN, type MinesProgress } from '../../games/mines/progress';
	import type { MinesPuzzle } from '../../games/mines/puzzle';
	import { paletteColor } from '../../games/palette';
	import { stopTouchDefaults } from 'keel/ui';

	export interface MinesHighlight {
		readonly from: readonly number[];
		readonly safe: readonly number[];
		readonly mines: readonly number[];
		readonly wrong: readonly number[];
	}

	let {
		puzzle,
		cells,
		highlight = null,
		solved = false,
		ontap,
		onhold,
	}: {
		puzzle: MinesPuzzle;
		cells: MinesProgress;
		highlight?: MinesHighlight | null;
		solved?: boolean;
		ontap: (cell: number) => void;
		/** A press held on a cell (flags it) */
		onhold: (cell: number) => void;
	} = $props();

	const S = 100;
	const HOLD_MS = 350;
	const w = $derived(puzzle.width);
	const x = (c: number) => (c % w) * S;
	const y = (c: number) => Math.floor(c / w) * S;
	const all = $derived(Array.from({ length: puzzle.width * puzzle.height }, (_, c) => c));
	const from = $derived(new Set(highlight?.from ?? []));
	const safe = $derived(new Set(highlight?.safe ?? []));
	const mines = $derived(new Set(highlight?.mines ?? []));
	const wrong = $derived(new Set(highlight?.wrong ?? []));
	/** Number colors: the usual 1 blue, 2 green, 3 red… */
	const NUMBER = ['', paletteColor(1), paletteColor(2), paletteColor(0), paletteColor(7), paletteColor(8), paletteColor(11), 'var(--text)', 'var(--muted)'];

	function label(c: number): string {
		const where = `${Math.floor(c / w) + 1},${(c % w) + 1}`;
		const s = cells[c];
		if (s === OPEN) return `${where}: ${puzzle.count[c] || 'empty'}`;
		if (s === FLAG) return `${where}: flagged`;
		if (s === BLOWN) return `${where}: mine`;
		return `${where}: hidden`;
	}

	// ---------------------------------------------------------------- pointer

	let svg: SVGSVGElement;
	let press: { pointer: number; cell: number; timer: ReturnType<typeof setTimeout> | null } | null = null;

	function cellAt(event: PointerEvent): number | null {
		const matrix = svg.getScreenCTM();
		if (!matrix) return null;
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		const col = Math.floor(point.x / S);
		const row = Math.floor(point.y / S);
		return col >= 0 && col < w && row >= 0 && row < puzzle.height ? row * w + col : null;
	}

	function cancel() {
		if (press?.timer) clearTimeout(press.timer);
		press = null;
	}

	// (a press held while the board goes away must not flag a cell of a game already left)
	$effect(() => () => cancel());

	function down(event: PointerEvent) {
		if (solved || !event.isPrimary || event.button !== 0) return;
		const cell = cellAt(event);
		if (cell === null) return;
		svg.setPointerCapture(event.pointerId);
		cancel();
		const held = { pointer: event.pointerId, cell, timer: null as ReturnType<typeof setTimeout> | null };
		// (holding flags; the timer runs only while a finger is down)
		if (cells[cell] === HIDDEN || cells[cell] === FLAG) {
			held.timer = setTimeout(() => {
				held.timer = null;
				if (press === held) {
					press = null;
					onhold(cell);
				}
			}, HOLD_MS);
		}
		press = held;
	}

	function move(event: PointerEvent) {
		if (press && event.pointerId === press.pointer && cellAt(event) !== press.cell) cancel();
	}

	function up(event: PointerEvent) {
		if (!press || event.pointerId !== press.pointer) return;
		const { cell } = press;
		cancel();
		ontap(cell);
	}
</script>

<!-- (a touch app: no keyboard input on the board, by the user's choice) -->
<svg
	class="board mines"
	bind:this={svg}
	{@attach stopTouchDefaults}
	viewBox={`0 0 ${puzzle.width * S} ${puzzle.height * S}`}
	preserveAspectRatio="xMidYMin meet"
	style="width: 100cqw; height: 100cqh"
	role="grid"
	tabindex="-1"
	aria-label="Mines board"
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={cancel}
>
	{#each all as c (c)}
		{@const s = cells[c]}
		<rect
			class="cell"
			class:hidden={s === HIDDEN || s === FLAG}
			class:blown={s === BLOWN}
			class:from={from.has(c)}
			class:safe={safe.has(c)}
			x={x(c) + 3}
			y={y(c) + 3}
			width={S - 6}
			height={S - 6}
			rx="10"
			role="gridcell"
			aria-label={label(c)}
		/>
		{#if s === OPEN && puzzle.count[c]}
			<text x={x(c) + S / 2} y={y(c) + S / 2} fill={NUMBER[puzzle.count[c]!]}>{puzzle.count[c]}</text>
		{:else if s === FLAG || (mines.has(c) && s === HIDDEN)}
			<g class="flag" class:hint={s !== FLAG} class:wrong={wrong.has(c)}>
				<path d={`M${x(c) + 38} ${y(c) + 78}V${y(c) + 22}`} />
				<path class="cloth" d={`M${x(c) + 38} ${y(c) + 22}L${x(c) + 74} ${y(c) + 36}L${x(c) + 38} ${y(c) + 50}Z`} />
			</g>
		{:else if s === BLOWN || (solved && puzzle.mine[c])}
			<circle class="mine" class:blown={s === BLOWN} cx={x(c) + S / 2} cy={y(c) + S / 2} r="20" />
		{/if}
	{/each}
</svg>

<style>
	.board {
		display: block;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-tap-highlight-color: transparent;
		-webkit-touch-callout: none;
		cursor: pointer;
		outline: none;
	}
	.cell {
		fill: var(--cell);
		stroke: var(--grid-thin);
		stroke-width: 2;
	}
	.cell.hidden {
		fill: var(--block);
		stroke: var(--block-edge);
		stroke-width: 3;
	}
	.cell.blown {
		fill: var(--cell-wrong);
	}
	.cell.from {
		stroke: var(--accent);
		stroke-width: 8;
	}
	.cell.safe {
		fill: var(--accent-soft);
		stroke: var(--accent);
		stroke-width: 5;
	}
	text {
		font-size: 56px;
		font-weight: 700;
		text-anchor: middle;
		dominant-baseline: central;
		pointer-events: none;
	}
	.flag {
		pointer-events: none;
		stroke: var(--text);
		stroke-width: 6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.flag .cloth {
		fill: var(--accent);
		stroke: var(--accent);
	}
	.flag.hint {
		opacity: 0.6;
	}
	.flag.wrong .cloth {
		fill: var(--negative);
		stroke: var(--negative);
	}
	.mine {
		pointer-events: none;
		fill: var(--text);
	}
	.mine.blown {
		fill: var(--negative);
	}
</style>
