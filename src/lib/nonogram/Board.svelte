<!--
	A Nonogram as one SVG: the clues above the columns and left of the rows (greyed out once a line
	matches), the cells (filled, crossed out), lines every five cells, mistakes and hint highlights.
	It acts on the touch itself (pointer down), and a drag stays on the row or column it started in,
	reporting each cell it reaches. Once solved, only the picture is shown (no crosses).
-->
<script lang="ts">
	import { stopTouchDefaults } from '../ui/touch';
	import { EMPTY, FILLED, type CellState } from '../../games/nonogram/line';
	import { lineDone } from '../../games/nonogram/progress';
	import { cluesOf, lineCells, type LineRef, type NonogramPuzzle } from '../../games/nonogram/puzzle';

	export interface NonogramHighlight {
		readonly line: LineRef | null;
		/** Cells the hint fills / crosses out (shown in the accent colour) */
		readonly fill: readonly number[];
		readonly empty: readonly number[];
	}

	let {
		puzzle,
		cells,
		wrong,
		highlight = null,
		solved = false,
		onstroke,
	}: {
		puzzle: NonogramPuzzle;
		cells: readonly CellState[];
		/** Cells to mark as mistakes */
		wrong: ReadonlySet<number>;
		highlight?: NonogramHighlight | null;
		solved?: boolean;
		/** A press on a cell (`start`), then the cells a drag reaches, in order */
		onstroke: (cells: readonly number[], start: boolean) => void;
	} = $props();

	const S = 100;
	/** One clue number's width (row clues) and height (column clues) */
	const CW = 50;
	const CH = 54;
	const clues = $derived(cluesOf(puzzle));
	const left = $derived(Math.max(1, ...clues.rows.map((c) => c.length)) * CW + 24);
	const top = $derived(Math.max(1, ...clues.columns.map((c) => c.length)) * CH + 24);
	const width = $derived(left + puzzle.width * S);
	const height = $derived(top + puzzle.height * S);
	const x = (c: number) => left + (c % puzzle.width) * S;
	const y = (c: number) => top + Math.floor(c / puzzle.width) * S;
	const all = $derived(Array.from({ length: puzzle.width * puzzle.height }, (_, c) => c));
	const lineSet = $derived(new Set(highlight?.line ? lineCells(puzzle, highlight.line) : []));
	const hintFill = $derived(new Set(highlight?.fill ?? []));
	const hintEmpty = $derived(new Set(highlight?.empty ?? []));
	const isHinted = (axis: 'row' | 'column', index: number) => highlight?.line?.axis === axis && highlight.line.index === index;

	function fill(c: number): string {
		if (cells[c] === FILLED) return wrong.has(c) ? 'var(--negative)' : 'var(--filled)';
		if (hintFill.has(c)) return 'var(--accent)';
		if (wrong.has(c)) return 'var(--cell-wrong)';
		if (lineSet.has(c)) return 'var(--cell-house)';
		return 'var(--cell)';
	}

	// ---------------------------------------------------------------- pointer

	let svg: SVGSVGElement;
	/** The stroke under way: its first cell, its axis once it has moved, the cells reported so far */
	let stroke: { pointer: number; first: number; axis: 'row' | 'column' | null; last: number } | null = null;

	function cellAt(event: PointerEvent): number | null {
		const matrix = svg.getScreenCTM();
		if (!matrix) return null;
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		const col = Math.floor((point.x - left) / S);
		const row = Math.floor((point.y - top) / S);
		return col >= 0 && col < puzzle.width && row >= 0 && row < puzzle.height ? row * puzzle.width + col : null;
	}

	function down(event: PointerEvent) {
		// (one finger at a time; no right click)
		if (!event.isPrimary || event.button !== 0) return;
		const c = cellAt(event);
		if (c === null) return;
		svg.setPointerCapture(event.pointerId);
		stroke = { pointer: event.pointerId, first: c, axis: null, last: c };
		onstroke([c], true);
	}

	function move(event: PointerEvent) {
		if (!stroke || event.pointerId !== stroke.pointer) return;
		const c = cellAt(event);
		if (c === null || c === stroke.last) return;
		const w = puzzle.width;
		const [fr, fc] = [Math.floor(stroke.first / w), stroke.first % w];
		const [r, col] = [Math.floor(c / w), c % w];
		// the first move decides the line the stroke stays on
		stroke.axis ??= Math.abs(col - fc) >= Math.abs(r - fr) ? 'row' : 'column';
		const target = stroke.axis === 'row' ? fr * w + col : r * w + fc;
		if (target === stroke.last) return;
		// every cell from the last one to the target (a quick drag skips some)
		const stepBy = stroke.axis === 'row' ? 1 : w;
		const dir = target > stroke.last ? stepBy : -stepBy;
		const reached: number[] = [];
		for (let i = stroke.last + dir; dir > 0 ? i <= target : i >= target; i += dir) reached.push(i);
		stroke.last = target;
		onstroke(reached, false);
	}

	function up(event: PointerEvent) {
		if (stroke?.pointer === event.pointerId) stroke = null;
	}
</script>

<!-- (a touch app: no keyboard input on the board, by the user's choice) -->
<svg
	class="board nonogram"
	bind:this={svg}
	{@attach stopTouchDefaults}
	viewBox={`0 0 ${width} ${height}`}
	preserveAspectRatio="xMidYMin meet"
	style="width: 100cqw; height: 100cqh"
	role="grid"
	tabindex="-1"
	aria-label="Nonogram board"
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
>
	<!-- clues -->
	{#each clues.rows as clue, r (r)}
		<rect class="clue-bg" class:hinted={isHinted('row', r)} x="0" y={top + r * S} width={left - 8} height={S} />
		{#each clue.length ? clue : [0] as n, i (i)}
			<text class="clue" class:done={lineDone(puzzle, cells, { axis: 'row', index: r })} x={left - 30 - ((clue.length || 1) - 1 - i) * CW} y={top + r * S + S / 2}>{n}</text>
		{/each}
	{/each}
	{#each clues.columns as clue, c (c)}
		<rect class="clue-bg" class:hinted={isHinted('column', c)} x={left + c * S} y="0" width={S} height={top - 8} />
		{#each clue.length ? clue : [0] as n, i (i)}
			<text class="clue col" class:done={lineDone(puzzle, cells, { axis: 'column', index: c })} x={left + c * S + S / 2} y={top - 32 - ((clue.length || 1) - 1 - i) * CH}>{n}</text>
		{/each}
	{/each}

	<!-- cells -->
	{#each all as c (c)}
		<rect x={x(c)} y={y(c)} width={S} height={S} fill={solved && cells[c] !== FILLED ? 'var(--cell)' : fill(c)} role="gridcell" aria-label={`${Math.floor(c / puzzle.width) + 1},${(c % puzzle.width) + 1}: ${cells[c] === FILLED ? 'filled' : cells[c] === EMPTY ? 'crossed out' : 'empty'}`} />
		{#if !solved && (cells[c] === EMPTY || hintEmpty.has(c))}
			<path class="cross" class:hint={cells[c] !== EMPTY} class:wrong={wrong.has(c)} d={`M${x(c) + 30} ${y(c) + 30}l40 40m0 -40l-40 40`} />
		{/if}
	{/each}

	<!-- grid: thin lines, thicker every five cells -->
	{#each Array.from({ length: puzzle.width + 1 }, (_, i) => i) as i (i)}
		<line class:major={i % 5 === 0 || i === puzzle.width} x1={left + i * S} y1={top} x2={left + i * S} y2={height} />
	{/each}
	{#each Array.from({ length: puzzle.height + 1 }, (_, i) => i) as i (i)}
		<line class:major={i % 5 === 0 || i === puzzle.height} x1={left} y1={top + i * S} x2={width} y2={top + i * S} />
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
	line {
		stroke: var(--grid-thin);
		stroke-width: 2;
	}
	line.major {
		stroke: var(--grid-thick);
		stroke-width: 5;
		stroke-linecap: square;
	}
	.clue-bg {
		fill: transparent;
	}
	.clue-bg.hinted {
		fill: var(--accent-soft);
	}
	.clue {
		font-size: 52px;
		font-weight: 600;
		text-anchor: middle;
		dominant-baseline: central;
		fill: var(--text);
	}
	.clue.done {
		fill: var(--muted);
		opacity: 0.45;
		font-weight: 400;
	}
	.cross {
		pointer-events: none;
		stroke: var(--muted);
		stroke-width: 7;
		stroke-linecap: round;
		fill: none;
	}
	.cross.hint {
		stroke: var(--accent);
	}
	.cross.wrong {
		stroke: var(--negative);
	}
</style>
