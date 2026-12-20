<!--
	A Links or Trail puzzle as one SVG: the cells (tinted by the line through them), walls, the
	lines, the dots, mistakes and a hint's line. It acts on the touch itself (pointer down) and reports
	every cell the finger passes, in order, one neighbor at a time.
-->
<script lang="ts">
	import { stopTouchDefaults } from 'keel/ui';
	import type { Line, LinksProgress } from '../../games/links/progress';
	import { WALL_DOWN, WALL_RIGHT, type LinksPuzzle } from '../../games/links/puzzle';
	import { COLOR_NAMES, paletteColor } from '../../games/palette';

	export interface LinksHighlight {
		readonly color: number;
		/** The hint's line so far (none: only its dots are pointed out) */
		readonly path: Line;
		/** Ring its dots (where to look) */
		readonly dots: boolean;
	}

	let {
		puzzle,
		name,
		single = false,
		lines,
		wrong,
		highlight = null,
		onstart,
		onreach,
		onend,
	}: {
		puzzle: LinksPuzzle;
		/** The game's name (for the board's label) */
		name: string;
		/** One line only (Trail): drawn in the accent color, its dots named start-or-end free */
		single?: boolean;
		lines: LinksProgress;
		/** Cells to mark as mistakes */
		wrong: ReadonlySet<number>;
		highlight?: LinksHighlight | null;
		/** A press on a cell */
		onstart: (cell: number) => void;
		/** The drag reached a neighbor of the last cell reported */
		onreach: (cell: number) => void;
		onend: () => void;
	} = $props();

	const S = 100;
	const width = $derived(puzzle.width * S);
	const height = $derived(puzzle.height * S);
	const cx = (c: number) => (c % puzzle.width) * S + S / 2;
	const cy = (c: number) => Math.floor(c / puzzle.width) * S + S / 2;
	const points = (line: Line) => line.map((c) => `${cx(c)},${cy(c)}`).join(' ');
	const color = (n: number) => (single ? 'var(--accent)' : paletteColor(n));
	/** Wall segments: [x1, y1, x2, y2] */
	const walls = $derived(
		puzzle.walls.flatMap((w, c) => {
			const [x, y] = [(c % puzzle.width) * S, Math.floor(c / puzzle.width) * S];
			const segments: [number, number, number, number][] = [];
			if (w & WALL_RIGHT) segments.push([x + S, y, x + S, y + S]);
			if (w & WALL_DOWN) segments.push([x, y + S, x + S, y + S]);
			return segments;
		}),
	);
	const dots = $derived(puzzle.ends.flatMap(([a, b], n) => [{ c: a, n }, { c: b, n }]));

	// ---------------------------------------------------------------- pointer

	let svg: SVGSVGElement;
	/** The drag under way: the finger's last point (board units) and the cell it was in */
	let stroke: { pointer: number; x: number; y: number; last: number } | null = null;

	function pointOf(event: PointerEvent): DOMPoint | null {
		const matrix = svg.getScreenCTM();
		return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : null;
	}

	function cellAt(x: number, y: number): number | null {
		const col = Math.floor(x / S);
		const row = Math.floor(y / S);
		return col >= 0 && col < puzzle.width && row >= 0 && row < puzzle.height ? row * puzzle.width + col : null;
	}

	function down(event: PointerEvent) {
		// (one finger at a time; no right click)
		if (!event.isPrimary || event.button !== 0) return;
		const point = pointOf(event);
		const c = point && cellAt(point.x, point.y);
		if (c === null || c === undefined) return;
		svg.setPointerCapture(event.pointerId);
		stroke = { pointer: event.pointerId, x: point!.x, y: point!.y, last: c };
		onstart(c);
	}

	function move(event: PointerEvent) {
		if (!stroke || event.pointerId !== stroke.pointer) return;
		const point = pointOf(event);
		if (!point) return;
		// the cells the finger went through since the last event, in order (sampled along the way, so a
		// quick drag reports the cells it really crossed, not some made-up corner)
		const { x, y } = stroke;
		const steps = Math.max(1, Math.ceil(Math.hypot(point.x - x, point.y - y) / (S / 5)));
		for (let i = 1; i <= steps; i++) {
			const c = cellAt(x + ((point.x - x) * i) / steps, y + ((point.y - y) * i) / steps);
			if (c === null || c === stroke.last) continue;
			const w = puzzle.width;
			const diagonal = Math.abs((c % w) - (stroke.last % w)) + Math.abs(Math.floor(c / w) - Math.floor(stroke.last / w)) > 1;
			// (straight through a corner: by way of one of the two cells beside it)
			if (diagonal) onreach(Math.floor(c / w) * w + (stroke.last % w));
			stroke.last = c;
			onreach(c);
		}
		stroke.x = point.x;
		stroke.y = point.y;
	}

	function up(event: PointerEvent) {
		if (stroke?.pointer !== event.pointerId) return;
		stroke = null;
		onend();
	}
</script>

<!-- (a touch app: no keyboard input on the board, by the user's choice) -->
<svg
	class="board links"
	bind:this={svg}
	{@attach stopTouchDefaults}
	viewBox={`0 0 ${width} ${height}`}
	preserveAspectRatio="xMidYMin meet"
	style="width: 100cqw; height: 100cqh"
	role="grid"
	tabindex="-1"
	aria-label={`${name} board`}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
>
	<rect class="cells" {width} {height} />
	<!-- cells tinted by their line -->
	{#each lines as line, n (n)}
		{#each line as c (c)}
			<rect class="tint" x={cx(c) - S / 2} y={cy(c) - S / 2} width={S} height={S} fill={color(n)} />
		{/each}
	{/each}
	{#each [...wrong] as c (c)}
		<rect class="wrong" x={cx(c) - S / 2 + 6} y={cy(c) - S / 2 + 6} width={S - 12} height={S - 12} />
	{/each}

	<!-- grid -->
	{#each Array.from({ length: puzzle.width - 1 }, (_, i) => i + 1) as i (i)}
		<line x1={i * S} y1="0" x2={i * S} y2={height} />
	{/each}
	{#each Array.from({ length: puzzle.height - 1 }, (_, i) => i + 1) as i (i)}
		<line x1="0" y1={i * S} x2={width} y2={i * S} />
	{/each}
	{#each walls as [x1, y1, x2, y2], i (i)}
		<line class="wall" {x1} {y1} {x2} {y2} />
	{/each}
	<rect class="frame" {width} {height} />

	<!-- a hint: its line, under the player's -->
	{#if highlight && highlight.path.length > 1}
		<polyline class="hint-path" points={points(highlight.path)} stroke={color(highlight.color)} />
	{/if}

	<!-- the lines and dots -->
	{#each lines as line, n (n)}
		{#if line.length > 1}<polyline class="path" points={points(line)} stroke={color(n)} />{/if}
	{/each}
	{#each dots as { c, n } (c)}
		{#if highlight?.dots && highlight.color === n}<circle class="ring" cx={cx(c)} cy={cy(c)} r="44" />{/if}
		<circle cx={cx(c)} cy={cy(c)} r="32" fill={color(n)} role="gridcell" aria-label={`${Math.floor(c / puzzle.width) + 1},${(c % puzzle.width) + 1}: ${single ? '' : `${COLOR_NAMES[n]} `}dot`} />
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
	.cells {
		fill: var(--cell);
	}
	.tint {
		opacity: 0.22;
	}
	.wrong {
		fill: none;
		stroke: var(--negative);
		stroke-width: 8;
	}
	line {
		stroke: var(--grid-thin);
		stroke-width: 2;
	}
	line.wall {
		stroke: var(--grid-thick);
		stroke-width: 12;
		stroke-linecap: round;
	}
	.frame {
		fill: none;
		stroke: var(--grid-thick);
		stroke-width: 6;
	}
	.path,
	.hint-path {
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
		pointer-events: none;
	}
	.path {
		stroke-width: 30;
	}
	.hint-path {
		stroke-width: 18;
		stroke-dasharray: 2 34;
		opacity: 0.9;
	}
	circle {
		pointer-events: none;
	}
	.ring {
		fill: none;
		stroke: var(--text);
		stroke-width: 6;
	}
</style>
