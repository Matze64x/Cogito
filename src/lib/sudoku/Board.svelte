<!--
	The 9×9 board as one SVG: cells (selection, same digits, hint highlights), digits, notes, and for
	Killer Sudoku the dashed cages with their sums. Taps and clicks select a cell. Kept plain for the
	battery: no outlines or row/column/box shading, and the only animation is the short flash of a
	cell that just got a digit (one rect's opacity, then nothing runs).
-->
<script lang="ts">
	import { CELLS, columnOf, digitsOf, has, HOUSES, rowOf, type Cell, type Digit, type DigitSet } from '../../games/sudoku/geometry';
	import { labelCell, type SudokuPuzzle } from '../../games/sudoku/puzzle';
	import { cageOutline } from './outline';
	import type { BoardHighlight } from './view';


	let {
		puzzle,
		values,
		notes,
		selected,
		flash = 0,
		focus = null,
		wrong,
		highlight = null,
		onselect,
		ondrag,
	}: {
		puzzle: SudokuPuzzle;
		/** Per cell: its digit (given or entered), or 0 */
		values: readonly (Digit | 0)[];
		/** Per cell: the notes shown */
		notes: readonly DigitSet[];
		selected: Cell | null;
		/**
		 * 0: the selected cell is shown as selected (waiting for a digit). Else it was just filled:
		 * it only flashes briefly, again whenever this number changes.
		 */
		flash?: number;
		/** A digit to highlight everywhere (e.g. locked on the pad); else the selected cell's */
		focus?: Digit | null;
		/** Cells to mark as mistakes */
		wrong: ReadonlySet<Cell>;
		highlight?: BoardHighlight | null;
		onselect: (cell: Cell) => void;
		/**
		 * Set while a digit is locked: the board then acts on the touch itself (pointer down), not on
		 * the click after it (after a long press on the pad, phones may drop the first click), and
		 * reports each cell a drag enters (`start`: the first). The page doesn't scroll on it then.
		 */
		ondrag?: (cell: Cell, start: boolean) => void;
	} = $props();

	const SIZE = 100;
	const MARGIN = 4;
	const VIEW = 9 * SIZE + 2 * MARGIN;
	const killer = $derived(puzzle.cages.length > 0);
	const x = (c: Cell) => columnOf(c) * SIZE;
	const y = (c: Cell) => rowOf(c) * SIZE;

	const selectedDigit = $derived(focus ?? (selected !== null ? values[selected] : 0));
	const houseCells = $derived(new Set((highlight?.houses ?? []).flatMap((h) => HOUSES[h]!.cells)));
	const patternCells = $derived(new Set(highlight?.cells ?? []));
	const reasonCells = $derived(new Set(highlight?.reasons ?? []));
	const struck = $derived(new Map((highlight?.eliminations ?? []).map((e) => [e.cell, e.digits])));
	const placed = $derived(new Map((highlight?.placements ?? []).map((p) => [p.cell, p.digit])));
	const outlines = $derived(puzzle.cages.map((cage, i) => ({ path: cageOutline(cage.cells), hinted: highlight?.cages.includes(i) ?? false, label: labelCell(cage), sum: cage.sum })));

	function fill(c: Cell): string {
		if (c === selected && !flash) return 'var(--cell-selected)';
		if (patternCells.has(c)) return 'var(--cell-hint)';
		if (reasonCells.has(c)) return 'var(--cell-reason)';
		if (houseCells.has(c)) return 'var(--cell-house)';
		if (highlight) return 'var(--cell)';
		if (selectedDigit && values[c] === selectedDigit) return 'var(--cell-same)';
		return 'var(--cell)';
	}

	// (on click, not on pointer down: a touch that turns into scrolling the page must not select, and
	// with a locked digit fill, a cell)
	function cellAt(event: MouseEvent): Cell | null {
		const svg = event.currentTarget as SVGSVGElement;
		const box = svg.getBoundingClientRect();
		// (the view box has a 4-unit margin for the outer line: -4 … 904)
		const col = Math.floor((((event.clientX - box.left) / box.width) * VIEW - MARGIN) / SIZE);
		const row = Math.floor((((event.clientY - box.top) / box.height) * VIEW - MARGIN) / SIZE);
		return row >= 0 && row < 9 && col >= 0 && col < 9 ? row * 9 + col : null;
	}

	/** The cell a drag is in (-1: no drag) */
	let dragCell = -1;
	/** The press was handled as a drag: its click must not act again */
	let dragged = false;

	function select(event: MouseEvent) {
		if (dragged) {
			dragged = false;
			return;
		}
		const cell = cellAt(event);
		if (cell !== null) onselect(cell);
	}

	function down(event: PointerEvent) {
		dragged = false;
		if (!ondrag || !event.isPrimary) return;
		const cell = cellAt(event);
		if (cell === null) return;
		dragged = true;
		dragCell = cell;
		(event.currentTarget as Element).setPointerCapture(event.pointerId);
		ondrag(cell, true);
	}

	function move(event: PointerEvent) {
		if (dragCell < 0 || !ondrag) return;
		const cell = cellAt(event);
		if (cell === null || cell === dragCell) return;
		dragCell = cell;
		ondrag(cell, false);
	}

	const up = () => (dragCell = -1);

	/** Note position inside a cell: 3×3 (with cages a little smaller, clear of the sum) */
	const noteX = (d: number) => ((d - 1) % 3) * (killer ? 23 : 30) + (killer ? 27 : 20);
	const noteY = (d: number) => Math.floor((d - 1) / 3) * (killer ? 22 : 30) + (killer ? 32 : 23);
</script>

<!-- (a touch app: no keyboard input on the board, by the user's choice) -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<svg class="board" viewBox={`${-MARGIN} ${-MARGIN} ${VIEW} ${VIEW}`} role="grid" tabindex="-1" aria-label="Sudoku board" class:painting={ondrag !== undefined} data-selected={selected ?? undefined} onclick={select} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
	{#each CELLS as c (c)}
		<rect x={x(c)} y={y(c)} width={SIZE} height={SIZE} fill={fill(c)} />
	{/each}
	{#if selected !== null && flash}
		{#key flash}
			<rect class="flash" x={x(selected)} y={y(selected)} width={SIZE} height={SIZE} />
		{/key}
	{/if}
	<!-- thin lines between cells, thick ones between boxes -->
	{#each [1, 2, 4, 5, 7, 8] as i (i)}
		<line class="thin" x1={i * SIZE} y1="0" x2={i * SIZE} y2="900" />
		<line class="thin" x1="0" y1={i * SIZE} x2="900" y2={i * SIZE} />
	{/each}
	{#if killer}
		{#each outlines as o, i (i)}
			<path class="cage" class:hinted={o.hinted} d={o.path} />
		{/each}
		{#each outlines as o, i (i)}
			<rect class="sum-bg" x={x(o.label) + 4} y={y(o.label) + 4} width={o.sum > 9 ? 30 : 18} height="22" fill={fill(o.label)} />
			<text class="sum" x={x(o.label) + 6} y={y(o.label) + 22}>{o.sum}</text>
		{/each}
	{/if}
	{#each [0, 3, 6, 9] as i (i)}
		<line class="thick" x1={i * SIZE} y1="0" x2={i * SIZE} y2="900" />
		<line class="thick" x1="0" y1={i * SIZE} x2="900" y2={i * SIZE} />
	{/each}
	{#each CELLS as c (c)}
		{#if values[c]}
			<text
				class="digit"
				class:given={puzzle.givens[c] !== 0}
				class:wrong={wrong.has(c)}
				x={x(c) + SIZE / 2}
				y={y(c) + SIZE / 2 + (killer ? 6 : 2)}
				role="gridcell"
				aria-label={`${rowOf(c) + 1},${columnOf(c) + 1}: ${values[c]}`}>{values[c]}</text
			>
		{:else if placed.has(c)}
			<text class="digit placed" x={x(c) + SIZE / 2} y={y(c) + SIZE / 2 + (killer ? 6 : 2)}>{placed.get(c)}</text>
		{:else}
			{#each digitsOf(notes[c]! | (struck.get(c) ?? 0)) as d (d)}
				<text
					class="note"
					class:same={selectedDigit === d && !highlight}
					class:struck={has(struck.get(c) ?? 0, d)}
					class:focus={highlight !== null && patternCells.has(c) && !has(struck.get(c) ?? 0, d)}
					class:small={killer}
					x={x(c) + noteX(d)}
					y={y(c) + noteY(d)}>{d}</text
				>
			{/each}
		{/if}
	{/each}
</svg>

<style>
	.board {
		display: block;
		width: 100%;
		height: auto;
		touch-action: manipulation;
		user-select: none;
		-webkit-user-select: none;
		-webkit-tap-highlight-color: transparent;
		-webkit-touch-callout: none;
		cursor: pointer;
		outline: none;
	}
	.board.painting {
		touch-action: none;
	}
	.thin {
		stroke: var(--grid-thin);
		stroke-width: 2;
	}
	.thick {
		stroke: var(--grid-thick);
		stroke-width: 6;
		stroke-linecap: square;
	}
	.cage {
		fill: none;
		stroke: var(--cage);
		stroke-width: 2.5;
		stroke-dasharray: 7 5;
	}
	.cage.hinted {
		stroke: var(--accent);
		stroke-width: 5;
		stroke-dasharray: none;
	}
	.sum {
		font-size: 20px;
		font-weight: 600;
		fill: var(--text);
	}
	.digit {
		font-size: 58px;
		text-anchor: middle;
		dominant-baseline: central;
		fill: var(--entered);
	}
	.digit.given {
		fill: var(--text);
		font-weight: 600;
	}
	.digit.wrong {
		fill: var(--negative);
	}
	.digit.placed {
		fill: var(--positive);
		font-weight: 600;
	}
	.note {
		font-size: 24px;
		text-anchor: middle;
		dominant-baseline: central;
		fill: var(--muted);
	}
	.note.small {
		font-size: 20px;
	}
	.note.same,
	.note.focus {
		fill: var(--accent);
		font-weight: 700;
	}
	.note.struck {
		fill: var(--negative);
		text-decoration: line-through;
		font-weight: 700;
	}
	/* (ends at opacity 0 and stays: nothing keeps running) */
	.flash {
		fill: var(--cell-selected);
		animation: flash 0.4s ease-out forwards;
	}
	@keyframes flash {
		to {
			opacity: 0;
		}
	}
</style>
