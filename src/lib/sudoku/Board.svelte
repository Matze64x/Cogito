<!--
	The 9×9 board as one SVG: cells (selection, peers, same digits, hint highlights), digits, notes,
	and for Killer Sudoku the dashed cages with their sums. Taps and clicks select a cell.
-->
<script lang="ts">
	import { boxOf, CELLS, columnOf, digitsOf, has, HOUSES, rowOf, type Cell, type Digit, type DigitSet } from '../../games/sudoku/geometry';
	import { labelCell, type SudokuPuzzle } from '../../games/sudoku/puzzle';
	import { cageOutline } from './outline';

	export interface BoardHighlight {
		readonly cells: readonly Cell[];
		readonly reasons: readonly Cell[];
		readonly houses: readonly number[];
		readonly cages: readonly number[];
		/** Candidates to show struck out (the hint's result) */
		readonly eliminations: readonly { cell: Cell; digits: DigitSet }[];
		/** Digits to show as the hint's result */
		readonly placements: readonly { cell: Cell; digit: Digit }[];
	}

	let {
		puzzle,
		values,
		notes,
		selected,
		focus = null,
		wrong,
		highlight = null,
		onselect,
	}: {
		puzzle: SudokuPuzzle;
		/** Per cell: its digit (given or entered), or 0 */
		values: readonly (Digit | 0)[];
		/** Per cell: the notes shown */
		notes: readonly DigitSet[];
		selected: Cell | null;
		/** A digit to highlight everywhere (e.g. locked on the pad); else the selected cell's */
		focus?: Digit | null;
		/** Cells to mark as mistakes */
		wrong: ReadonlySet<Cell>;
		highlight?: BoardHighlight | null;
		onselect: (cell: Cell) => void;
	} = $props();

	const SIZE = 100;
	const MARGIN = 4;
	const VIEW = 9 * SIZE + 2 * MARGIN;
	const killer = $derived(puzzle.cages.length > 0);
	const x = (c: Cell) => columnOf(c) * SIZE;
	const y = (c: Cell) => rowOf(c) * SIZE;

	const selectedDigit = $derived(focus ?? (selected !== null ? values[selected] : 0));
	const peers = $derived(
		new Set(selected === null ? [] : CELLS.filter((c) => c !== selected && (rowOf(c) === rowOf(selected) || columnOf(c) === columnOf(selected) || boxOf(c) === boxOf(selected)))),
	);
	const houseCells = $derived(new Set((highlight?.houses ?? []).flatMap((h) => HOUSES[h]!.cells)));
	const patternCells = $derived(new Set(highlight?.cells ?? []));
	const reasonCells = $derived(new Set(highlight?.reasons ?? []));
	const struck = $derived(new Map((highlight?.eliminations ?? []).map((e) => [e.cell, e.digits])));
	const placed = $derived(new Map((highlight?.placements ?? []).map((p) => [p.cell, p.digit])));
	const outlines = $derived(puzzle.cages.map((cage, i) => ({ path: cageOutline(cage.cells), hinted: highlight?.cages.includes(i) ?? false, label: labelCell(cage), sum: cage.sum })));

	function fill(c: Cell): string {
		if (c === selected) return 'var(--cell-selected)';
		if (patternCells.has(c)) return 'var(--cell-hint)';
		if (reasonCells.has(c)) return 'var(--cell-reason)';
		if (houseCells.has(c)) return 'var(--cell-house)';
		if (highlight) return 'var(--cell)';
		if (selectedDigit && values[c] === selectedDigit) return 'var(--cell-same)';
		if (peers.has(c)) return 'var(--cell-peer)';
		return 'var(--cell)';
	}

	function select(event: PointerEvent) {
		const svg = event.currentTarget as SVGSVGElement;
		const box = svg.getBoundingClientRect();
		// (the view box has a 4-unit margin for the outer line: -4 … 904)
		const col = Math.floor((((event.clientX - box.left) / box.width) * VIEW - MARGIN) / SIZE);
		const row = Math.floor((((event.clientY - box.top) / box.height) * VIEW - MARGIN) / SIZE);
		if (row >= 0 && row < 9 && col >= 0 && col < 9) onselect(row * 9 + col);
	}

	/** Note position inside a cell: 3×3 (with cages a little smaller, clear of the sum) */
	const noteX = (d: number) => ((d - 1) % 3) * (killer ? 23 : 30) + (killer ? 27 : 20);
	const noteY = (d: number) => Math.floor((d - 1) / 3) * (killer ? 22 : 30) + (killer ? 32 : 23);
</script>

<svg class="board" viewBox={`${-MARGIN} ${-MARGIN} ${VIEW} ${VIEW}`} role="grid" tabindex="-1" aria-label="Sudoku board" onpointerdown={select}>
	{#each CELLS as c (c)}
		<rect x={x(c)} y={y(c)} width={SIZE} height={SIZE} fill={fill(c)} />
	{/each}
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
	{#if selected !== null}
		<rect class="cursor" x={x(selected) + 3} y={y(selected) + 3} width={SIZE - 6} height={SIZE - 6} />
	{/if}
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
		cursor: pointer;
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
	.cursor {
		fill: none;
		stroke: var(--accent);
		stroke-width: 5;
		rx: 6;
	}
</style>
