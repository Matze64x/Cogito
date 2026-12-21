/**
 * Forks (user 2026-12-21: a game of quick decisions under pressure): a swarm runs up a road of a few
 * lanes; rows of gates and enemy groups come toward it, and whatever lies in its lane when a row
 * arrives applies (+n, −n, ×n, ÷n, or an enemy group that costs as many as it has). At the end waits
 * a final group the swarm must outnumber. The player only switches lanes, against the clock.
 *
 * The swarm starts in lane `startLane`. On harder levels it changes lanes slowly (`step` 1: one lane
 * per row at most, so a choice now limits the next ones); else any lane is reached in time (`step` 0).
 *
 * Text form: `<lanes>/<step>/<start>/<pace>/<rows>/<final>`: the swarm's size at the start, the
 * milliseconds from one row to the next, the rows (`;`-separated, first one first) of one cell per
 * lane (`,`-separated): `+n`, `-n`, `xn`, `dn` (÷), `en` (an enemy group) or `.` (nothing).
 */

export type Cell =
	| { readonly kind: 'add' | 'sub' | 'mul' | 'div' | 'enemy'; readonly n: number }
	| { readonly kind: 'none' };

export interface ForksPuzzle {
	readonly lanes: number;
	/** How many lanes the swarm can move from one row to the next (0: any) */
	readonly step: 0 | 1;
	readonly start: number;
	/** Milliseconds between rows */
	readonly pace: number;
	readonly rows: readonly (readonly Cell[])[];
	/** The final group, to be outnumbered */
	readonly final: number;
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

/** "+5", "×2", "−3", "÷2", "5" (an enemy group), "" */
export function cellLabel(cell: Cell): string {
	switch (cell.kind) {
		case 'add':
			return `+${cell.n}`;
		case 'mul':
			return `×${cell.n}`;
		case 'sub':
			return `−${cell.n}`;
		case 'div':
			return `÷${cell.n}`;
		case 'enemy':
			return String(cell.n);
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
	return `${p.lanes}/${p.step}/${p.start}/${p.pace}/${p.rows.map((r) => r.map(serializeCell).join(',')).join(';')}/${p.final}`;
}

export function parsePuzzle(text: string): ForksPuzzle | null {
	const match = /^([2-5])\/([01])\/([1-9]\d{0,3})\/([1-9]\d{2,4})\/([^/]+)\/([1-9]\d{0,3})$/.exec(text);
	if (!match) return null;
	const lanes = Number(match[1]);
	const rows: Cell[][] = [];
	for (const rowText of match[5]!.split(';')) {
		const cells = rowText.split(',').map(parseCell);
		if (cells.length !== lanes || cells.some((c) => c === null)) return null;
		rows.push(cells as Cell[]);
	}
	if (rows.length > 99) return null;
	return { lanes, step: Number(match[2]) as 0 | 1, start: Number(match[3]), pace: Number(match[4]), rows, final: Number(match[6]) };
}

/** The swarm's size after each row along a path (a lane per row; shorter: so far), 0 once gone */
export function sizesAlong(p: ForksPuzzle, path: readonly number[]): number[] {
	const sizes: number[] = [];
	let size = p.start;
	path.forEach((lane, i) => {
		size = size > 0 ? pass(size, p.rows[i]![lane]!) : 0;
		sizes.push(size);
	});
	return sizes;
}

/** The lane the swarm starts in (the middle, or left of it) */
export const startLane = (p: Pick<ForksPuzzle, 'lanes'>) => Math.floor((p.lanes - 1) / 2);

/** A lane change the puzzle allows from one row to the next */
export const canMove = (p: Pick<ForksPuzzle, 'step'>, from: number, to: number) => p.step === 0 || Math.abs(from - to) <= p.step;

/** A whole path wins: lane changes allowed, the swarm survives every row and outnumbers the final group */
export function wins(p: ForksPuzzle, path: readonly number[]): boolean {
	if (path.length !== p.rows.length) return false;
	if (path.some((lane, i) => lane < 0 || lane >= p.lanes || !canMove(p, i ? path[i - 1]! : startLane(p), lane))) return false;
	const end = sizesAlong(p, path).at(-1) ?? p.start;
	return end > p.final;
}

/**
 * The largest swarm reachable at the end from `size` in `lane` before row `from`, and a path there.
 * Every cell's effect grows with the size, so for each lane only the largest swarm that can be there
 * after a row matters: one pass row by row over the lanes.
 */
export function bestFrom(p: ForksPuzzle, from: number, size: number, lane: number): { size: number; path: number[] } {
	// best[l]: the largest swarm in lane l after the row so far (-1: can't be there); came[i][l]: the lane before
	let best = Array.from({ length: p.lanes }, (_, l) => (l === lane ? size : -1));
	const came: number[][] = [];
	for (let i = from; i < p.rows.length; i++) {
		const next: number[] = [];
		const prev: number[] = [];
		for (let l = 0; l < p.lanes; l++) {
			let bestBefore = -1;
			let at = -1;
			for (let k = 0; k < p.lanes; k++) if (best[k]! > bestBefore && canMove(p, k, l)) [bestBefore, at] = [best[k]!, k];
			next.push(bestBefore < 0 ? -1 : bestBefore > 0 ? pass(bestBefore, p.rows[i]![l]!) : 0);
			prev.push(at);
		}
		best = next;
		came.push(prev);
	}
	let end = 0;
	best.forEach((s, l) => s > best[end]! && (end = l));
	const path: number[] = [];
	for (let i = came.length - 1, l = end; i >= 0; i--) {
		path.unshift(l);
		l = came[i]![l]!;
	}
	return { size: Math.max(0, best[end]!), path };
}
