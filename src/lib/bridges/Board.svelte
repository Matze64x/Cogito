<!--
	A Bridges puzzle as one SVG: the islands (numbers; ticked off once they have their bridges, red
	with too many) and the bridges. A tap on the water between two islands, or a drag from an island
	towards a neighbour, changes that bridge (none → one → two → none). A hint marks an island and the
	bridges it leads to.
-->
<script lang="ts">
	import { bridgesAt, type BridgesPuzzle } from '../../games/bridges/puzzle';
	import type { BridgesProgress } from '../../games/bridges/progress';
	import { stopTouchDefaults } from '../ui/touch';

	export interface BridgesHighlight {
		readonly island: number | null;
		/** Bridges to show (edge → count), once the hint shows its result */
		readonly set: ReadonlyMap<number, number>;
	}

	let {
		puzzle,
		counts,
		highlight = null,
		solved = false,
		onedge,
	}: {
		puzzle: BridgesPuzzle;
		counts: BridgesProgress;
		highlight?: BridgesHighlight | null;
		solved?: boolean;
		/** A tap or drag asked to change this edge's bridges */
		onedge: (edge: number) => void;
	} = $props();

	const S = 100;
	const w = $derived(puzzle.width);
	const cx = (c: number) => (c % w) * S + S / 2;
	const cy = (c: number) => Math.floor(c / w) * S + S / 2;
	const have = $derived(bridgesAt(puzzle, counts));
	/** Per water cell: the edges whose bridges would lie on it */
	const edgesOn = $derived.by(() => {
		const on = new Map<number, number[]>();
		puzzle.edges.forEach((e, k) => e.cells.forEach((c) => (on.get(c) ?? on.set(c, []).get(c)!).push(k)));
		return on;
	});

	/** The line(s) of an edge with `n` bridges: [x1, y1, x2, y2] each */
	function lines(edge: number, n: number): [number, number, number, number][] {
		const e = puzzle.edges[edge]!;
		const [a, b] = [puzzle.islands[e.a]!.cell, puzzle.islands[e.b]!.cell];
		const r = 38;
		const [x1, y1, x2, y2] = e.horizontal ? [cx(a) + r, cy(a), cx(b) - r, cy(b)] : [cx(a), cy(a) + r, cx(b), cy(b) - r];
		if (n === 1) return [[x1, y1, x2, y2]];
		const d = 10;
		return e.horizontal
			? [
					[x1, y1 - d, x2, y2 - d],
					[x1, y1 + d, x2, y2 + d],
				]
			: [
					[x1 - d, y1, x2 - d, y2],
					[x1 + d, y1, x2 + d, y2],
				];
	}

	// ---------------------------------------------------------------- pointer

	let svg: SVGSVGElement;
	/** A press under way: where it started (board units) and on which island, if any */
	let press: { pointer: number; x: number; y: number; island: number; done: boolean } | null = null;

	function pointOf(event: PointerEvent): DOMPoint | null {
		const matrix = svg.getScreenCTM();
		return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : null;
	}

	function cellAt(x: number, y: number): number | null {
		const col = Math.floor(x / S);
		const row = Math.floor(y / S);
		return col >= 0 && col < w && row >= 0 && row < puzzle.height ? row * w + col : null;
	}

	function down(event: PointerEvent) {
		if (solved || !event.isPrimary || event.button !== 0) return;
		const point = pointOf(event);
		const c = point && cellAt(point.x, point.y);
		if (c === null || c === undefined || !point) return;
		svg.setPointerCapture(event.pointerId);
		const island = puzzle.islandAt[c]!;
		press = { pointer: event.pointerId, x: point.x, y: point.y, island, done: false };
		if (island >= 0) return;
		// on the water: the edge lying there (where two could, the one with bridges, else the nearer line)
		const on = edgesOn.get(c) ?? [];
		if (!on.length) return;
		let edge = on.find((k) => counts[k]! > 0) ?? on[0]!;
		if (on.length > 1 && !on.some((k) => counts[k]! > 0)) {
			const [dx, dy] = [Math.abs(point.x - cx(c)), Math.abs(point.y - cy(c))];
			edge = on.find((k) => puzzle.edges[k]!.horizontal === dy < dx) ?? edge;
		}
		press.done = true;
		onedge(edge);
	}

	function move(event: PointerEvent) {
		if (!press || press.done || press.island < 0 || event.pointerId !== press.pointer) return;
		const point = pointOf(event);
		if (!point) return;
		const [dx, dy] = [point.x - press.x, point.y - press.y];
		if (Math.max(Math.abs(dx), Math.abs(dy)) < S * 0.4) return;
		const horizontal = Math.abs(dx) > Math.abs(dy);
		const forward = horizontal ? dx > 0 : dy > 0;
		const i = press.island;
		const edge = puzzle.edges.findIndex((e) => e.horizontal === horizontal && (forward ? e.a === i : e.b === i));
		// (no neighbour that way: the press may still turn towards one)
		if (edge < 0) return;
		press.done = true;
		onedge(edge);
	}

	function up(event: PointerEvent) {
		if (press?.pointer === event.pointerId) press = null;
	}
</script>

<!-- (a touch app: no keyboard input on the board, by the user's choice) -->
<svg
	class="board bridges"
	bind:this={svg}
	{@attach stopTouchDefaults}
	viewBox={`0 0 ${puzzle.width * S} ${puzzle.height * S}`}
	preserveAspectRatio="xMidYMin meet"
	style="width: 100cqw; height: 100cqh"
	role="img"
	aria-label="Bridges board"
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
>
	<rect class="water" width={puzzle.width * S} height={puzzle.height * S} rx="12" />
	{#each puzzle.islandAt as _, c (c)}
		{#if puzzle.islandAt[c]! < 0}<circle class="dot" cx={cx(c)} cy={cy(c)} r="3" />{/if}
	{/each}

	{#if highlight}
		{#each [...highlight.set] as [edge, n] (edge)}
			{#if n > 0}
				{#each lines(edge, n) as [x1, y1, x2, y2], i (i)}
					<line class="hint" {x1} {y1} {x2} {y2} />
				{/each}
			{/if}
		{/each}
	{/if}
	{#each counts as n, k (k)}
		{#if n > 0}
			<!-- (bridges a hint takes away are struck through in red) -->
			{@const fewer = highlight?.set.has(k) && highlight.set.get(k)! < n}
			{#each lines(k, n) as [x1, y1, x2, y2], i (i)}
				<line class="bridge" class:remove={fewer && i >= highlight!.set.get(k)!} {x1} {y1} {x2} {y2} data-edge={k} />
			{/each}
		{/if}
	{/each}

	{#each puzzle.islands as island, i (i)}
		{@const state = have[i]! === island.need ? 'done' : have[i]! > island.need ? 'over' : ''}
		<g class={`island ${state}`} class:hinted={highlight?.island === i} data-island={i}>
			<circle cx={cx(island.cell)} cy={cy(island.cell)} r="41" />
			<text x={cx(island.cell)} y={cy(island.cell)}>{island.need}</text>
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
	.water {
		fill: var(--cell);
	}
	.dot {
		fill: var(--grid-thin);
	}
	.bridge {
		stroke: var(--text);
		stroke-width: 7;
		stroke-linecap: round;
	}
	.bridge.remove {
		stroke: var(--negative);
		stroke-dasharray: 14 10;
	}
	.hint {
		stroke: var(--accent);
		stroke-width: 16;
		stroke-linecap: round;
		opacity: 0.55;
	}
	.island circle {
		fill: var(--surface);
		stroke: var(--text);
		stroke-width: 5;
	}
	.island text {
		font-size: 54px;
		font-weight: 700;
		text-anchor: middle;
		dominant-baseline: central;
		fill: var(--text);
	}
	.island.done circle {
		fill: var(--accent-soft);
		stroke: var(--accent);
	}
	.island.done text {
		fill: var(--accent);
	}
	.island.over circle {
		stroke: var(--negative);
		fill: var(--cell-wrong);
	}
	.island.hinted circle {
		stroke: var(--accent);
		stroke-width: 10;
	}
</style>
