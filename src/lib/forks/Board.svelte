<!--
	The Forks road as one SVG: the lanes, the rows coming down toward the swarm (each `pace` apart in
	time, drawn `GAP` apart), the final group behind the last row, and the swarm at the bottom with its
	size. Drawn from `elapsed` (the run's time in ms); a tap or click on a lane steers there (acted on at
	the touch).
-->
<script lang="ts">
	import { stopTouchDefaults } from 'keel/ui';
	import { paletteColor } from '../../games/palette';
	import { cellLabel, type Cell, type ForksPuzzle } from '../../games/forks/puzzle';

	let {
		puzzle,
		elapsed,
		lead,
		x,
		size,
		passed,
		active,
		onsteer,
	}: {
		puzzle: ForksPuzzle;
		/** The run's time (ms) */
		elapsed: number;
		/** The time until the first row arrives (ms) */
		lead: number;
		/** The swarm's position in lanes (fractional while moving) */
		x: number;
		size: number;
		/** Rows passed */
		passed: number;
		/** Taps steer (a run is on) */
		active: boolean;
		onsteer: (lane: number) => void;
	} = $props();

	const WIDTH = 480;
	const HEIGHT = 560;
	const GAP = 130;
	const SWARM_Y = 480;
	const laneWidth = $derived(WIDTH / puzzle.lanes);

	/** Where row `i` is drawn (the final group is row `rows.length`) */
	const rowY = (i: number) => SWARM_Y - ((lead + i * puzzle.pace - elapsed) / puzzle.pace) * GAP;

	const COLOR: Record<Cell['kind'], string> = {
		add: paletteColor(2),
		mul: paletteColor(1),
		sub: paletteColor(4),
		div: paletteColor(7),
		enemy: paletteColor(0),
		none: 'transparent',
	};

	/** The rows in view, not yet passed */
	const visible = $derived(
		puzzle.rows.flatMap((row, i) => {
			const y = rowY(i);
			return i >= passed && y > -60 && y < HEIGHT + 60 ? [{ row, i, y }] : [];
		}),
	);
	const finalY = $derived(rowY(puzzle.rows.length));

	/** Dots of the swarm: more for a bigger one, up to a cluster */
	const dots = $derived(Math.max(1, Math.min(24, Math.round(Math.sqrt(size) * 2))));
	const DOT_SPOTS = Array.from({ length: 24 }, (_, k) => {
		const r = 9 * Math.sqrt(k + 0.5);
		const a = k * 2.39996;
		return { dx: Math.cos(a) * r, dy: Math.sin(a) * r * 0.7 };
	});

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
<svg
	class="board forks"
	bind:this={svg}
	{@attach stopTouchDefaults}
	viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
	preserveAspectRatio="xMidYMin meet"
	style="width: 100cqw; height: 100cqh"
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
				{#if cell.kind !== 'none'}
					<rect class="cell" class:enemy={cell.kind === 'enemy'} x={l * laneWidth + 10} {y} width={laneWidth - 20} height="56" rx="12" style={`fill: ${COLOR[cell.kind]}`} transform="translate(0 -28)" />
					<text class="label" x={l * laneWidth + laneWidth / 2} {y}>{cellLabel(cell)}</text>
				{/if}
			{/each}
		</g>
	{/each}
	{#if finalY > -80 && passed >= puzzle.rows.length - 3}
		<g class="final" role="listitem" aria-label={`Final group: ${puzzle.final}`}>
			<rect x="10" y={finalY - 34} width={WIDTH - 20} height="68" rx="14" />
			<text class="label" x={WIDTH / 2} y={finalY}>{puzzle.final}</text>
		</g>
	{/if}
	<g class="swarm" transform={`translate(${(x + 0.5) * laneWidth} ${SWARM_Y})`} aria-label={`Your swarm: ${size}`} role="img">
		{#each DOT_SPOTS.slice(0, dots) as d, k (k)}
			<circle cx={d.dx} cy={d.dy} r="7" />
		{/each}
		<text class="size" y="52">{size}</text>
	</g>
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
	.final rect {
		fill: var(--palette-0);
	}
	.swarm circle {
		fill: var(--accent);
	}
	.size {
		fill: var(--text);
		font-size: 30px;
		font-weight: 700;
		text-anchor: middle;
		dominant-baseline: central;
	}
</style>
