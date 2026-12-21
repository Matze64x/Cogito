<!--
	A Stacks puzzle as one SVG: the stacks side by side (up to seven in a row, then two or three rows), each a tray with its
	blocks bottom to top. A tap on a stack (anywhere in its column, acted on at the touch) picks it up
	or puts down there; the picked-up run of one color is lifted. A full stack of one color gets an
	accent tray; a hint marks where to take from and where to put.
-->
<script lang="ts">
	import { stopTouchDefaults } from 'keel/ui';
	import { COLOR_NAMES, paletteColor } from '../../games/palette';
	import { colorOf, isDone, topRun, type Stacks } from '../../games/stacks/puzzle';

	export interface StacksHighlight {
		readonly from: number;
		readonly to: number | null;
	}

	let {
		stacks,
		capacity,
		selected = null,
		highlight = null,
		solved = false,
		ontap,
	}: {
		stacks: Stacks;
		capacity: number;
		/** The stack picked up (its top run is lifted) */
		selected?: number | null;
		highlight?: StacksHighlight | null;
		solved?: boolean;
		ontap: (stack: number) => void;
	} = $props();

	/** Units: a stack's column, a block's height, the room above for a lifted run */
	const W = 100;
	const H = 46;
	const LIFT = 34;
	const GAP = 22;

	// (up to 7 stacks in a row; then two rows, three from 15)
	const rows = $derived(Math.ceil(stacks.length / 7));
	const cols = $derived(Math.ceil(stacks.length / rows));
	const rowHeight = $derived(LIFT + capacity * H + 12 + GAP);

	/** Where stack `i`'s column starts */
	function origin(i: number): { x: number; y: number } {
		const row = Math.floor(i / cols);
		// (a shorter last row is centered)
		const inRow = row < rows - 1 ? cols : stacks.length - cols * (rows - 1);
		return { x: (i - row * cols) * W + ((cols - inRow) * W) / 2, y: row * rowHeight };
	}

	const describe = (stack: string) => (stack ? [...stack].map((ch) => COLOR_NAMES[colorOf(ch)]).join(', ') : 'empty');

	let svg: SVGSVGElement;

	function down(event: PointerEvent) {
		if (solved || !event.isPrimary || event.button !== 0) return;
		const matrix = svg.getScreenCTM();
		if (!matrix) return;
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		for (let i = 0; i < stacks.length; i++) {
			const { x, y } = origin(i);
			if (point.x >= x && point.x < x + W && point.y >= y && point.y < y + rowHeight) return ontap(i);
		}
	}
</script>

<!-- (a touch app: no keyboard input on the board, by the user's choice) -->
<svg
	class="board stacks"
	bind:this={svg}
	{@attach stopTouchDefaults}
	viewBox={`0 0 ${cols * W} ${rows * rowHeight - GAP}`}
	preserveAspectRatio="xMidYMin meet"
	style="width: 100cqw; height: 100cqh"
	role="group"
	tabindex="-1"
	aria-label="Stacks board"
	onpointerdown={down}
>
	{#each stacks as stack, i (i)}
		{@const { x, y } = origin(i)}
		{@const bottom = y + LIFT + capacity * H + 6}
		{@const lifted = selected === i ? topRun(stack) : 0}
		<g class="stack" role="button" aria-pressed={selected === i} aria-label={`Stack ${i + 1}: ${describe(stack)}`}>
			<rect class="hit" {x} {y} width={W} height={rowHeight - GAP} />
			<rect
				class="tray"
				class:done={isDone(stack, capacity)}
				class:from={highlight?.from === i}
				class:to={highlight?.to === i}
				x={x + 7}
				y={y + LIFT - 4}
				width={W - 14}
				height={capacity * H + 14}
				rx="14"
			/>
			{#each stack as ch, b (b)}
				<rect
					class="block"
					class:lifted={b >= stack.length - lifted}
					x={x + 13}
					y={bottom - (b + 1) * H + 3}
					width={W - 26}
					height={H - 6}
					rx="9"
					style={`fill: ${paletteColor(colorOf(ch))}`}
				/>
			{/each}
		</g>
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
	.hit {
		fill: transparent;
	}
	.tray {
		fill: var(--block);
		fill-opacity: 0.35;
		stroke: var(--block-edge);
		stroke-width: 3;
	}
	.tray.done {
		stroke: var(--accent);
		stroke-width: 5;
	}
	.tray.from,
	.tray.to {
		stroke: var(--text);
		stroke-width: 6;
		stroke-dasharray: 12 10;
	}
	.tray.to {
		stroke: var(--accent);
	}
	.block {
		stroke: rgb(0 0 0 / 0.22);
		stroke-width: 2;
		transition: transform 0.12s ease-out;
	}
	.block.lifted {
		transform: translateY(-34px);
	}
	@media (prefers-reduced-motion: reduce) {
		.block {
			transition: none;
		}
	}
</style>
