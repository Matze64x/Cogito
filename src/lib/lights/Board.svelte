<!--
	A Lights puzzle as one SVG: lights on (bright) and off; the goal is all on. A tap switches a light and its neighbours
	(acted on at the touch itself). A hint rings the lights still to tap, and the one to tap now.
-->
<script lang="ts">
	import type { LightsPuzzle } from '../../games/lights/puzzle';
	import { stopTouchDefaults } from '../ui/touch';

	export interface LightsHighlight {
		readonly needed: readonly number[];
		readonly cell: number | null;
	}

	let {
		puzzle,
		lights,
		highlight = null,
		solved = false,
		ontap,
	}: {
		puzzle: LightsPuzzle;
		lights: readonly boolean[];
		highlight?: LightsHighlight | null;
		solved?: boolean;
		ontap: (cell: number) => void;
	} = $props();

	const S = 100;
	const n = $derived(puzzle.size);
	const all = $derived(Array.from({ length: n * n }, (_, c) => c));
	const needed = $derived(new Set(highlight?.needed ?? []));

	let svg: SVGSVGElement;

	function down(event: PointerEvent) {
		if (solved || !event.isPrimary || event.button !== 0) return;
		const matrix = svg.getScreenCTM();
		if (!matrix) return;
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		const col = Math.floor(point.x / S);
		const row = Math.floor(point.y / S);
		if (col >= 0 && col < n && row >= 0 && row < n) ontap(row * n + col);
	}
</script>

<!-- (a touch app: no keyboard input on the board, by the user's choice) -->
<svg
	class="board lights"
	bind:this={svg}
	{@attach stopTouchDefaults}
	viewBox={`0 0 ${n * S} ${n * S}`}
	preserveAspectRatio="xMidYMin meet"
	style="width: 100cqw; height: 100cqh"
	role="grid"
	tabindex="-1"
	aria-label="Lights board"
	onpointerdown={down}
>
	{#each all as c (c)}
		<rect
			class="light"
			class:on={lights[c]}
			class:needed={needed.has(c)}
			class:now={highlight?.cell === c}
			x={(c % n) * S + 6}
			y={Math.floor(c / n) * S + 6}
			width={S - 12}
			height={S - 12}
			rx="18"
			role="gridcell"
			aria-label={`${Math.floor(c / n) + 1},${(c % n) + 1}: ${lights[c] ? 'on' : 'off'}`}
		/>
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
	.light {
		fill: var(--block);
		stroke: var(--block-edge);
		stroke-width: 3;
	}
	.light.on {
		fill: var(--lit);
		stroke: var(--lit-edge);
	}
	.light.needed {
		stroke: var(--text);
		stroke-width: 6;
		stroke-dasharray: 12 10;
	}
	.light.now {
		stroke: var(--accent);
		stroke-width: 12;
		stroke-dasharray: none;
	}
</style>
