<!--
	The Forks road as one SVG: the lanes, the rows coming down toward the swarm (each `pace` apart in
	time, drawn `GAP` apart), the goal line behind the last row, and the blob at the bottom with its
	size (user 2026-12-21: one blob of one size, narrower than its lane's gates: it only ever touches the
	gate it takes). The road fills the box it's given; taller, the rows are drawn further apart, so
	about as many are in view ahead. Drawn from `elapsed` (the run's time in ms); a tap or click on a lane steers there (acted on at
	the touch). The blob slides to a new lane in a blink (the lane counts at once); the cell it hits
	pops where it met the swarm, the others in its row move on past the bottom.
-->
<script lang="ts">
	import { stopTouchDefaults } from 'keel/ui';
	import { paletteColor } from '../../games/palette';
	import { cellLabel, gateColor, type ForksPuzzle } from '../../games/forks/puzzle';

	let {
		puzzle,
		elapsed,
		lead,
		lane,
		size,
		path,
		active,
		onsteer,
	}: {
		puzzle: ForksPuzzle;
		/** The run's time (ms) */
		elapsed: number;
		/** The time until the first row arrives (ms) */
		lead: number;
		/** The blob's lane */
		lane: number;
		size: number;
		/** The lane taken at each row passed */
		path: readonly number[];
		/** Taps steer (a run is on) */
		active: boolean;
		onsteer: (lane: number) => void;
	} = $props();

	const WIDTH = 480;
	/** The box the road fills (as tall as there's room for, within limits) */
	let boxWidth = $state(0);
	let boxHeight = $state(0);
	const HEIGHT = $derived(boxWidth > 0 ? Math.round(Math.min(1100, Math.max(560, (WIDTH * boxHeight) / boxWidth))) : 560);
	const SWARM_Y = $derived(HEIGHT - 80);
	/** Rows are drawn this far apart: always about as many rows in view ahead, whatever the height */
	const GAP = $derived(SWARM_Y / 3.7);
	/** The blob: one size (user 2026-12-21: growing made it too big and added nothing) */
	const RADIUS = 34;
	const laneWidth = $derived(WIDTH / puzzle.lanes);

	/** Where row `i` is drawn (the goal line is row `rows.length`) */
	const rowY = (i: number) => SWARM_Y - ((lead + i * puzzle.pace - elapsed) / puzzle.pace) * GAP;

	const color = (row: number, lane: number) => paletteColor(gateColor(puzzle, row, lane) ?? 0);

	const passed = $derived(path.length);
	/** The rows in view (passed ones too, on their way out at the bottom) */
	const visible = $derived(
		puzzle.rows.flatMap((row, i) => {
			const y = rowY(i);
			return y > -60 && y < HEIGHT + 60 ? [{ row, i, y }] : [];
		}),
	);
	/** The cells hit lately: each pops once where it met the swarm */
	const hits = $derived(path.flatMap((l, i) => (i >= passed - 2 ? [{ i, l, cell: puzzle.rows[i]![l]! }] : [])));
	const finalY = $derived(rowY(puzzle.rows.length));


	let svg: SVGSVGElement;

	function down(event: PointerEvent) {
		if (!active || !event.isPrimary || event.button !== 0) return;
		const matrix = svg.getScreenCTM();
		if (!matrix) return;
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		const lane = Math.floor(point.x / laneWidth);
		if (lane >= 0 && lane < puzzle.lanes) onsteer(lane);
	}
</script>

<!-- (a touch app: no keyboard input on the board, by the user's choice) -->
<div class="box" bind:clientWidth={boxWidth} bind:clientHeight={boxHeight}>
<svg
	class="board forks"
	bind:this={svg}
	{@attach stopTouchDefaults}
	viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
	preserveAspectRatio="xMidYMin meet"
	style="width: 100%; height: 100%"
	role="group"
	tabindex="-1"
	aria-label="Forks road"
	onpointerdown={down}
>
	<rect class="road" x="0" y="0" width={WIDTH} height={HEIGHT} rx="16" />
	{#each { length: puzzle.lanes - 1 } as _, l (l)}
		<line class="divider" x1={(l + 1) * laneWidth} y1="0" x2={(l + 1) * laneWidth} y2={HEIGHT} />
	{/each}
	{#each { length: puzzle.lanes } as _, l (l)}
		<rect class="lane-hit" role="button" aria-label={`Lane ${l + 1}`} x={l * laneWidth} y="0" width={laneWidth} height={HEIGHT} />
	{/each}
	{#each visible as { row, i, y } (i)}
		<g class="row" role="listitem" aria-label={`Row ${i + 1}: ${row.map((c) => cellLabel(c) || 'nothing').join(', ')}`}>
			{#each row as cell, l (l)}
				{#if cell.kind !== 'none' && !(i < passed && path[i] === l)}
					<rect class="cell" x={l * laneWidth + 10} {y} width={laneWidth - 20} height="56" rx="12" style={`fill: ${color(i, l)}`} transform="translate(0 -28)" />
					<text class="label" x={l * laneWidth + laneWidth / 2} {y}>{cellLabel(cell)}</text>
				{/if}
			{/each}
		</g>
	{/each}
	{#if finalY > -40 && finalY < HEIGHT + 40}
		<g class="goal" role="listitem" aria-label={`Goal: ${puzzle.goal}`}>
			<line x1="0" y1={finalY} x2={WIDTH} y2={finalY} />
			<text x={WIDTH / 2} y={finalY - 18}>Goal {puzzle.goal}</text>
		</g>
	{/if}
	{#each hits as { i, l, cell } (i)}
		{#if cell.kind !== 'none'}
			<g class="pop" style={`transform-origin: ${(l + 0.5) * laneWidth}px ${SWARM_Y}px`}>
				<rect class="cell" x={l * laneWidth + 10} y={SWARM_Y - 28} width={laneWidth - 20} height="56" rx="12" style={`fill: ${color(i, l)}`} />
				<text class="label" x={(l + 0.5) * laneWidth} y={SWARM_Y}>{cellLabel(cell)}</text>
			</g>
		{/if}
	{/each}
	<g class="blob" style={`transform: translate(${(lane + 0.5) * laneWidth}px, ${SWARM_Y}px)`} aria-label={`Your blob: ${size}`} role="img">
		<circle r={RADIUS} />
		<text class="size" style={`font-size: ${size >= 1000 ? 20 : size >= 100 ? 25 : 30}px`}>{size}</text>
	</g>
</svg>
</div>

<style>
	.box {
		width: 100%;
		height: 100%;
	}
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
	.road {
		fill: var(--block);
		fill-opacity: 0.25;
	}
	.divider {
		stroke: var(--block-edge);
		stroke-width: 3;
		stroke-dasharray: 18 16;
	}
	.lane-hit {
		fill: transparent;
	}
	.cell {
		stroke: rgb(0 0 0 / 0.2);
		stroke-width: 2;
	}
	.label {
		fill: #fff;
		font-size: 30px;
		font-weight: 700;
		text-anchor: middle;
		dominant-baseline: central;
		paint-order: stroke;
		stroke: rgb(0 0 0 / 0.35);
		stroke-width: 3px;
		pointer-events: none;
	}
	.goal line {
		stroke: var(--accent);
		stroke-width: 5;
		stroke-dasharray: 16 10;
	}
	.goal text {
		fill: var(--accent);
		font-size: 26px;
		font-weight: 700;
		text-anchor: middle;
	}
	.blob {
		transition: transform 70ms ease-out;
	}
	.blob circle {
		fill: var(--accent);
		transition: r 120ms ease-out;
	}
	/* (once, then gone: nothing keeps running) */
	.pop {
		animation: pop 220ms ease-out forwards;
		pointer-events: none;
	}
	@keyframes pop {
		from {
			transform: scale(1);
			opacity: 1;
		}
		to {
			transform: scale(1.4);
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.blob,
		.blob circle {
			transition: none;
		}
		.pop {
			animation-duration: 1ms;
		}
	}
	.size {
		fill: var(--accent-text);
		font-size: 30px;
		font-weight: 700;
		text-anchor: middle;
		dominant-baseline: central;
	}
</style>
