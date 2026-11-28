<!--
	A Slide puzzle as one SVG: the frame with the exit on the right of the marked row, and the blocks.
	A block is dragged along its line (it follows the finger within the room it has, then settles on
	the nearest cell); each drag that ends elsewhere is one move. A hint can mark a block and show
	where it goes.
-->
<script lang="ts">
	import { occupancy, rangeOf, SIZE, type Positions, type SlidePuzzle } from '../../games/slide/puzzle';
	import { stopTouchDefaults } from '../ui/touch';

	export interface SlideHighlight {
		readonly block: number;
		/** Where it goes (shown as an outline), if shown yet */
		readonly to: number | null;
	}

	let {
		puzzle,
		at,
		highlight = null,
		solved = false,
		onmove,
	}: {
		puzzle: SlidePuzzle;
		at: Positions;
		highlight?: SlideHighlight | null;
		solved?: boolean;
		/** A block was slid to a new position */
		onmove: (block: number, to: number) => void;
	} = $props();

	const S = 100;
	const PAD = 14;
	const exitRow = $derived(puzzle.blocks[0]!.line);

	/** A block's rectangle at a (possibly fractional) position */
	function rect(index: number, position: number) {
		const b = puzzle.blocks[index]!;
		const [col, row] = b.horizontal ? [position, b.line] : [b.line, position];
		const [w, h] = b.horizontal ? [b.length, 1] : [1, b.length];
		return { x: PAD + col * S + 6, y: PAD + row * S + 6, width: w * S - 12, height: h * S - 12 };
	}

	// ---------------------------------------------------------------- pointer

	let svg: SVGSVGElement;
	/** The drag under way: the block, where the finger started (board units), the room it has, where it is now */
	let drag = $state<{ pointer: number; block: number; from: number; origin: number; low: number; high: number; position: number } | null>(null);

	function pointOf(event: PointerEvent): DOMPoint | null {
		const matrix = svg.getScreenCTM();
		return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : null;
	}

	function down(event: PointerEvent) {
		if (solved || !event.isPrimary || event.button !== 0) return;
		const point = pointOf(event);
		if (!point) return;
		const col = Math.floor((point.x - PAD) / S);
		const row = Math.floor((point.y - PAD) / S);
		if (col < 0 || col >= SIZE || row < 0 || row >= SIZE) return;
		const block = occupancy(puzzle, at)[row * SIZE + col]!;
		if (block < 0) return;
		svg.setPointerCapture(event.pointerId);
		const [low, high] = rangeOf(puzzle, at, block);
		const horizontal = puzzle.blocks[block]!.horizontal;
		drag = { pointer: event.pointerId, block, from: at[block]!, origin: horizontal ? point.x : point.y, low, high, position: at[block]! };
	}

	function move(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointer) return;
		const point = pointOf(event);
		if (!point) return;
		const along = puzzle.blocks[drag.block]!.horizontal ? point.x : point.y;
		drag.position = Math.min(drag.high, Math.max(drag.low, drag.from + (along - drag.origin) / S));
	}

	function up(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointer) return;
		const { block, from, position } = drag;
		drag = null;
		const to = Math.round(position);
		if (to !== from) onmove(block, to);
	}
</script>

<!-- (a touch app: no keyboard input on the board, by the user's choice) -->
<svg
	class="board slide"
	bind:this={svg}
	{@attach stopTouchDefaults}
	viewBox={`0 0 ${SIZE * S + 2 * PAD} ${SIZE * S + 2 * PAD}`}
	preserveAspectRatio="xMidYMin meet"
	style="width: 100cqw; height: 100cqh"
	role="application"
	aria-label="Slide board"
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
>
	<rect class="floor" x={PAD} y={PAD} width={SIZE * S} height={SIZE * S} rx="10" />
	{#each Array.from({ length: SIZE - 1 }, (_, i) => i + 1) as i (i)}
		<line x1={PAD + i * S} y1={PAD} x2={PAD + i * S} y2={PAD + SIZE * S} />
		<line x1={PAD} y1={PAD + i * S} x2={PAD + SIZE * S} y2={PAD + i * S} />
	{/each}
	<!-- the frame, open on the right of the marked row -->
	<path
		class="frame"
		d={`M${PAD + SIZE * S} ${PAD + exitRow * S}V${PAD}H${PAD}V${PAD + SIZE * S}H${PAD + SIZE * S}V${PAD + (exitRow + 1) * S}`}
	/>
	<path class="exit" d={`M${PAD + SIZE * S - 4} ${PAD + exitRow * S + 30}l12 20l-12 20`} />

	{#each puzzle.blocks as _, i (i)}
		{@const r = rect(i, drag?.block === i ? drag.position : at[i]!)}
		<rect
			class="block"
			class:marked={i === 0}
			class:hinted={highlight?.block === i}
			class:moving={drag?.block === i}
			x={r.x}
			y={r.y}
			width={r.width}
			height={r.height}
			rx="16"
			data-block={i}
		/>
	{/each}
	<!-- (over the blocks: where the hinted one goes may overlap where it is) -->
	{#if highlight && highlight.to !== null}
		{@const r = rect(highlight.block, highlight.to)}
		<rect class="ghost" x={r.x} y={r.y} width={r.width} height={r.height} rx="16" />
	{/if}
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
	.floor {
		fill: var(--cell);
	}
	line {
		stroke: var(--grid-thin);
		stroke-width: 2;
	}
	.frame {
		fill: none;
		stroke: var(--grid-thick);
		stroke-width: 10;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.exit {
		fill: none;
		stroke: var(--accent);
		stroke-width: 8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.block {
		fill: var(--block);
		stroke: var(--block-edge);
		stroke-width: 4;
	}
	.block.marked {
		fill: var(--accent);
		stroke: var(--accent);
	}
	.block.hinted {
		stroke: var(--text);
		stroke-width: 8;
	}
	.ghost {
		pointer-events: none;
		fill: none;
		stroke: var(--text);
		stroke-width: 6;
		stroke-dasharray: 14 12;
	}
</style>
