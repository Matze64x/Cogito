<!--
	A Pairs game as one SVG: cards face down, face up (their symbol) or found (faded); `reveal` shows
	every card (a fresh game's start). A tap turns a card (acted on at the touch itself). A hint rings
	the cards it points to.
-->
<script lang="ts">
	import { FOUND, UP, type CardState } from '../../games/pairs/progress';
	import { colorOf, shapeOf, SHAPE_NAMES, type PairsPuzzle } from '../../games/pairs/puzzle';
	import { stopTouchDefaults } from '../ui/touch';

	let {
		puzzle,
		cards,
		highlight = [],
		reveal = false,
		solved = false,
		ontap,
	}: {
		puzzle: PairsPuzzle;
		cards: readonly CardState[];
		highlight?: readonly number[];
		/** Show every card face up */
		reveal?: boolean;
		solved?: boolean;
		ontap: (card: number) => void;
	} = $props();

	const S = 100;
	const all = $derived(puzzle.cards.map((_, c) => c));
	const x = (c: number) => (c % puzzle.cols) * S;
	const y = (c: number) => Math.floor(c / puzzle.cols) * S;
	const COLOR_NAMES = ['red', 'blue', 'green', 'yellow', 'orange', 'cyan', 'pink', 'purple'];

	/** A shape's outline in a 100-unit card, centred */
	const SHAPE_PATHS: readonly string[] = [
		'M50 22a28 28 0 1 1 0 56a28 28 0 1 1 0-56Z',
		'M26 26H74V74H26Z',
		'M50 22L78 74H22Z',
		'M50 20L78 50L50 80L22 50Z',
		'M50 20L58 41L80 42L63 56L69 78L50 65L31 78L37 56L20 42L42 41Z',
		'M50 78C26 62 20 50 22 39C24 27 40 22 50 34C60 22 76 27 78 39C80 50 74 62 50 78Z',
		'M37 24H63L77 50L63 76H37L23 50Z',
		'M41 22H59V41H78V59H59V78H41V59H22V41H41Z',
		'M60 22A29 29 0 1 0 60 78A23 23 0 1 1 60 22Z',
		'M50 20C58 34 72 46 72 60A22 22 0 0 1 28 60C28 46 42 34 50 20Z',
	];

	let svg: SVGSVGElement;

	function down(event: PointerEvent) {
		if (solved || !event.isPrimary || event.button !== 0) return;
		const matrix = svg.getScreenCTM();
		if (!matrix) return;
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		const col = Math.floor(point.x / S);
		const row = Math.floor(point.y / S);
		if (col >= 0 && col < puzzle.cols && row >= 0 && row < puzzle.rows) ontap(row * puzzle.cols + col);
	}

	function label(c: number): string {
		const where = `${Math.floor(c / puzzle.cols) + 1},${(c % puzzle.cols) + 1}`;
		const s = puzzle.cards[c]!;
		const what = `${COLOR_NAMES[colorOf(s)]} ${SHAPE_NAMES[shapeOf(s)]}`;
		return cards[c] === FOUND ? `${where}: ${what}, found` : reveal || cards[c] === UP ? `${where}: ${what}` : `${where}: face down`;
	}
</script>

<!-- (a touch app: no keyboard input on the board, by the user's choice) -->
<svg
	class="board pairs"
	bind:this={svg}
	{@attach stopTouchDefaults}
	viewBox={`0 0 ${puzzle.cols * S} ${puzzle.rows * S}`}
	preserveAspectRatio="xMidYMin meet"
	style="width: 100cqw; height: 100cqh"
	role="grid"
	tabindex="-1"
	aria-label="Pairs board"
	onpointerdown={down}
>
	{#each all as c (c)}
		{@const open = reveal || cards[c] === UP || cards[c] === FOUND}
		<g class="card" class:open class:found={cards[c] === FOUND} class:hinted={highlight.includes(c)}>
			<rect x={x(c) + 6} y={y(c) + 6} width={S - 12} height={S - 12} rx="14" role="gridcell" aria-label={label(c)} />
			{#if open}
				<path d={SHAPE_PATHS[shapeOf(puzzle.cards[c]!)]} transform={`translate(${x(c)} ${y(c)})`} fill={`var(--link-${colorOf(puzzle.cards[c]!)})`} />
			{:else}
				<circle cx={x(c) + S / 2} cy={y(c) + S / 2} r="9" class="back" />
			{/if}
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
	.card rect {
		fill: var(--block);
		stroke: var(--block-edge);
		stroke-width: 3;
	}
	.card.open rect {
		fill: var(--cell);
		stroke: var(--grid-thin);
	}
	/* (found: the card fades, its symbol stays clear) */
	.card.found rect {
		opacity: 0.4;
	}
	.card.found path {
		opacity: 0.75;
	}
	.card.hinted rect {
		stroke: var(--accent);
		stroke-width: 10;
	}
	.back {
		fill: var(--block-edge);
	}
	path,
	circle {
		pointer-events: none;
	}
</style>
