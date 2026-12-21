/**
 * Forks (user 2026-12-21: a game of quick decisions under pressure): a blob runs up a road of a few
 * lanes; rows of gates come toward it, and the gate in its lane when a row arrives applies to its
 * size (+n, −n, ×n, /n). At the end its size must reach the goal. The player only switches lanes,
 * against the clock. (The first prototype also had enemy groups, `en`, and a final group to
 * outnumber: user 2026-12-21, removed; such runs are still read, a group counting as a − gate.)
 *
 * The swarm starts in lane `startLane` and jumps to any lane tapped. (`step` 1 made it change lanes
 * slowly, one lane per row, on the first prototype's harder levels: user 2026-12-21, that felt
 * annoying; still read, no longer applied, so those runs can be won any way.)
 *
 * Text form: `<lanes>/<step>/<start>/<pace>/<rows>/<goal>`: the blob's size at the start, the
 * milliseconds from one row to the next, the rows (`;`-separated, first one first) of one cell per
 * lane (`,`-separated): `+n`, `-n`, `xn`, `dn` (divide), `en` (a group: as `-n`) or `.` (nothing).
 * Optionally a last part `/s<seed>` or `/r<seed>`: the gates' colors lie (see `ColorLies`; without
 * it, as in runs made before 2026-12-21, they're honest).
 */

export type Cell =
	| { readonly kind: 'add' | 'sub' | 'mul' | 'div' | 'enemy'; readonly n: number }
	| { readonly kind: 'none' };

export interface ForksPuzzle {
	readonly lanes: number;
	/** (always 0 now; 1 in runs of the first prototype, ignored) */
	readonly step: 0 | 1;
	readonly start: number;
	/** Milliseconds between rows */
	readonly pace: number;
	readonly rows: readonly (readonly Cell[])[];
	/** How the gates' colors mislead (null: honest colors) */
	readonly colors: ColorLies | null;
	/** The size to reach at the end (it was a final group to outnumber, by one more: a size that beat it still reaches it) */
	readonly goal: number;
}

/**
 * Gates' colors that mislead (user 2026-12-21: mind games on hard levels): `swap` gives each kind of
 * gate another kind's color for the whole run, `random` gives each gate any of the colors.
 */
export interface ColorLies {
	readonly mode: 'swap' | 'random';
	readonly seed: number;
}

/** The kinds of gates whose colors are dealt (a group of old runs looks like a − gate) */
const COLOR_KINDS = ['add', 'sub', 'mul', 'div'] as const;
type ColorKind = (typeof COLOR_KINDS)[number];

/** The honest color of each kind of gate, as a palette index: + green, − red, × blue, / purple */
export const GATE_COLORS: Readonly<Record<ColorKind, number>> = { add: 2, sub: 0, mul: 1, div: 7 };

/** A number from the seed and two more (the same every time) */
function mix(seed: number, a: number, b: number): number {
	let h = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca77)) >>> 0;
	h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
	h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
	return (h ^ (h >>> 16)) >>> 0;
}

/** For `swap`: the kinds' colors moved around so that none keeps its own */
function swapped(seed: number): Record<ColorKind, number> {
	const derangements = [
		[1, 0, 3, 2], [1, 2, 3, 0], [1, 3, 0, 2], [2, 0, 3, 1], [2, 3, 0, 1], [2, 3, 1, 0], [3, 0, 1, 2], [3, 2, 0, 1], [3, 2, 1, 0],
	];
	const order = derangements[mix(seed, 0, 0) % derangements.length]!;
	return Object.fromEntries(COLOR_KINDS.map((k, i) => [k, GATE_COLORS[COLOR_KINDS[order[i]!]!]])) as Record<ColorKind, number>;
}

/** The palette color of the gate in `lane` of `row` (null: an empty cell) */
export function gateColor(p: Pick<ForksPuzzle, 'colors' | 'rows'>, row: number, lane: number): number | null {
	const cell = p.rows[row]![lane]!;
	if (cell.kind === 'none') return null;
	const kind: ColorKind = cell.kind === 'enemy' ? 'sub' : cell.kind;
	if (!p.colors) return GATE_COLORS[kind];
	if (p.colors.mode === 'swap') return swapped(p.colors.seed)[kind];
	return GATE_COLORS[COLOR_KINDS[mix(p.colors.seed, row, lane) % COLOR_KINDS.length]!];
}

/** The largest swarm (beyond it, gates add nothing) */
export const MAX_SIZE = 9999;

/** The swarm's size after passing a cell (0: it's gone) */
export function pass(size: number, cell: Cell): number {
	switch (cell.kind) {
		case 'add':
			return Math.min(MAX_SIZE, size + cell.n);
		case 'mul':
			return Math.min(MAX_SIZE, size * cell.n);
		case 'sub':
		case 'enemy':
			return Math.max(0, size - cell.n);
		case 'div':
			return Math.floor(size / cell.n);
		case 'none':
			return size;
	}
}

/** "+5", "×2", "−3", "/2", "" (a group shows as what it does: "−5") */
export function cellLabel(cell: Cell): string {
	switch (cell.kind) {
		case 'add':
			return `+${cell.n}`;
		case 'mul':
			return `×${cell.n}`;
		case 'sub':
		case 'enemy':
			return `−${cell.n}`;
		case 'div':
			return `/${cell.n}`;
		case 'none':
			return '';
	}
}

const CODES = { add: '+', sub: '-', mul: 'x', div: 'd', enemy: 'e' } as const;

function serializeCell(cell: Cell): string {
	return cell.kind === 'none' ? '.' : `${CODES[cell.kind]}${cell.n}`;
}

function parseCell(text: string): Cell | null {
	if (text === '.') return { kind: 'none' };
	const match = /^([-+xde])([1-9]\d{0,3})$/.exec(text);
	if (!match) return null;
	const kind = (Object.keys(CODES) as (keyof typeof CODES)[]).find((k) => CODES[k] === match[1])!;
	const n = Number(match[2]);
	if ((kind === 'mul' || kind === 'div') && n > 9) return null;
	return { kind, n };
}

export function serializePuzzle(p: ForksPuzzle): string {
	return `${p.lanes}/${p.step}/${p.start}/${p.pace}/${p.rows.map((r) => r.map(serializeCell).join(',')).join(';')}/${p.goal}${p.colors ? `/${p.colors.mode[0]}${p.colors.seed}` : ''}`;
}

export function parsePuzzle(text: string): ForksPuzzle | null {
	const match = /^([2-5])\/([01])\/([1-9]\d{0,3})\/([1-9]\d{2,4})\/([^/]+)\/([1-9]\d{0,3})(?:\/([sr])(0|[1-9]\d{0,9}))?$/.exec(text);
	if (!match) return null;
	const lanes = Number(match[1]);
	const rows: Cell[][] = [];
	for (const rowText of match[5]!.split(';')) {
		const cells = rowText.split(',').map(parseCell);
		if (cells.length !== lanes || cells.some((c) => c === null)) return null;
		rows.push(cells as Cell[]);
	}
	if (rows.length > 99) return null;
	return { lanes, step: Number(match[2]) as 0 | 1, start: Number(match[3]), pace: Number(match[4]), rows, goal: Number(match[6]), colors: match[7] ? { mode: match[7] === 's' ? 'swap' : 'random', seed: Number(match[8]) >>> 0 } : null };
}

/** The blob's size after each row along a path (a lane per row; shorter: so far) */
export function sizesAlong(p: ForksPuzzle, path: readonly number[]): number[] {
	const sizes: number[] = [];
	let size = p.start;
	path.forEach((lane, i) => {
		size = pass(size, p.rows[i]![lane]!);
		sizes.push(size);
	});
	return sizes;
}

/** The lane the swarm starts in (the middle, or left of it) */
export const startLane = (p: Pick<ForksPuzzle, 'lanes'>) => Math.floor((p.lanes - 1) / 2);

/** A whole path wins: the blob reaches the goal */
export function wins(p: ForksPuzzle, path: readonly number[]): boolean {
	if (path.length !== p.rows.length || path.some((lane) => lane < 0 || lane >= p.lanes)) return false;
	const end = sizesAlong(p, path).at(-1) ?? p.start;
	return end >= p.goal;
}

/**
 * The largest swarm reachable at the end from `size` before row `from`, and a path there. Any lane
 * can be reached by each row and every cell's effect grows with the size, so the largest swarm after
 * each row is all that matters: the best cell row by row.
 */
export function bestFrom(p: ForksPuzzle, from: number, size: number): { size: number; path: number[] } {
	let s = size;
	const path: number[] = [];
	for (let i = from; i < p.rows.length; i++) {
		let lane = 0;
		p.rows[i]!.forEach((cell, l) => {
			if (pass(s, cell) > pass(s, p.rows[i]![lane]!)) lane = l;
		});
		s = pass(s, p.rows[i]![lane]!);
		path.push(lane);
	}
	return { size: s, path };
}
