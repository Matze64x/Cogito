/**
 * The techniques a person uses on one line at a time, easiest first. Each looks at a line's clue
 * and its known cells and returns the cells it decides (only newly decided ones), or null. All are
 * sound; the last one (line logic) finds everything the line allows, so a puzzle these solve has
 * exactly one solution.
 */
import { filledRuns, lineOptions, packedLeft, packedRight, UNKNOWN, type CellState } from './line';

export type TechniqueId = 'full-line' | 'finished-line' | 'overlap' | 'pushed-overlap' | 'out-of-reach' | 'line-logic';
export type Tier = 1 | 2 | 3;

export interface LineFinding {
	/** Positions in the line that are filled / empty */
	readonly fill: readonly number[];
	readonly empty: readonly number[];
	/** Why, in a sentence (the line is named by the caller) */
	readonly why: string;
}

export interface Technique {
	readonly id: TechniqueId;
	readonly name: string;
	readonly tier: Tier;
	/** `along`: whether the line is a row or a column (its texts say left/right or top/bottom) */
	readonly find: (clue: readonly number[], cells: readonly CellState[], along: Along) => LineFinding | null;
}

export type Along = 'row' | 'column';

/** The words for a line's two ends and for counting its cells */
function ends(along: Along) {
	return along === 'row'
		? { pushed: 'Pushed all the way left and all the way right', from: 'from the left' }
		: { pushed: 'Pushed all the way up and all the way down', from: 'from the top' };
}

/** "the block of 4", "the blocks of 5 and 3" */
function blocksText(lengths: readonly number[]): string {
	if (lengths.length === 1) return `the block of ${lengths[0]}`;
	return `the blocks of ${lengths.slice(0, -1).join(', ')} and ${lengths.at(-1)}`;
}

const unknown = (cells: readonly CellState[], positions: Iterable<number>) => [...positions].filter((i) => cells[i] === UNKNOWN);
const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
const clueText = (clue: readonly number[]) => (clue.length ? clue.join(' ') : '0');
const total = (clue: readonly number[]) => clue.reduce((s, len) => s + len, 0) + Math.max(0, clue.length - 1);

function finding(fill: number[], empty: number[], why: string): LineFinding | null {
	return fill.length || empty.length ? { fill, empty, why } : null;
}

/** A clue of 0, or one that needs every cell (blocks plus one gap between each) */
function fullLine(clue: readonly number[], cells: readonly CellState[], _along: Along): LineFinding | null {
	if (!clue.length) return finding([], unknown(cells, cells.keys()), 'Its clue is 0: no cell is filled.');
	if (total(clue) !== cells.length) return null;
	const fill: number[] = [];
	const empty: number[] = [];
	let at = 0;
	for (const len of clue) {
		fill.push(...range(at, at + len));
		if (at + len < cells.length) empty.push(at + len);
		at += len + 1;
	}
	return finding(unknown(cells, fill), unknown(cells, empty), `Its blocks (${clueText(clue)}) with one empty cell between each take exactly all ${cells.length} cells: there's only one way.`);
}

/** The filled cells already are the clue's blocks: the rest is empty */
function finishedLine(clue: readonly number[], cells: readonly CellState[], _along: Along): LineFinding | null {
	const runs = filledRuns(cells);
	if (runs.length !== clue.length || runs.some((r, j) => r.length !== clue[j])) return null;
	return finding([], unknown(cells, cells.keys()), `Its blocks (${clueText(clue)}) are all filled in already: every other cell is empty.`);
}

/** Pushed as far as they go to one end and to the other (ignoring what's known), a block covers the cells where both positions overlap */
function overlap(clue: readonly number[], cells: readonly CellState[], along: Along): LineFinding | null {
	const first = packedLeft(clue, cells.length);
	const last = packedRight(clue, cells.length);
	if (!first || !last) return null;
	const covered = clue.map((len, j) => range(last[j]!, first[j]! + len));
	const found = unknown(cells, covered.flat());
	if (!found.length) return null;
	const blocks = clue.filter((_, j) => covered[j]!.some((i) => found.includes(i)));
	const slack = cells.length - total(clue);
	return finding(
		found,
		[],
		`The blocks need ${total(clue)} of its ${cells.length} cells (with one gap between each), so each can move by at most ${slack} cell${slack === 1 ? '' : 's'}. ${ends(along).pushed}, ${blocksText(blocks)} cover${blocks.length === 1 ? 's' : ''} these cells both times: they're filled.`,
	);
}

/** Like overlap, but the known cells limit where each block can be: its earliest and latest start */
function pushedOverlap(clue: readonly number[], cells: readonly CellState[], along: Along): LineFinding | null {
	const options = lineOptions(clue, cells);
	if (!options) return null;
	const covered = clue.map((len, j) => range(options.latest[j]!, options.earliest[j]! + len));
	const found = unknown(cells, covered.flat());
	if (!found.length) return null;
	const limits = clue
		.map((len, j) => ({ len, j }))
		.filter(({ j }) => covered[j]!.some((i) => found.includes(i)))
		.map(({ len, j }) => `the block of ${len} starts between cell ${options.earliest[j]! + 1} and cell ${options.latest[j]! + 1}`);
	return finding(
		found,
		[],
		`The cells known so far limit where the blocks can go: ${limits.join('; ')} (counting ${ends(along).from}). Wherever ${limits.length === 1 ? 'it is, it covers' : 'they are, they cover'} these cells: they're filled.`,
	);
}

/** Cells no block can reach, given where each block can be */
function outOfReach(clue: readonly number[], cells: readonly CellState[], _along: Along): LineFinding | null {
	const options = lineOptions(clue, cells);
	if (!options) return null;
	const reachable = new Set(clue.flatMap((len, j) => range(options.earliest[j]!, options.latest[j]! + len)));
	const found = unknown(cells, [...cells.keys()].filter((i) => !reachable.has(i)));
	return finding([], found, 'Each block can only be in a limited stretch of the line (between its earliest and latest position). These cells lie outside every block’s stretch: they’re empty.');
}

/** Everything the line allows: cells that come out the same in every way the clue fits */
function lineLogic(clue: readonly number[], cells: readonly CellState[], _along: Along): LineFinding | null {
	const options = lineOptions(clue, cells);
	if (!options) return null;
	const fill = unknown(cells, [...cells.keys()].filter((i) => !options.canEmpty[i]));
	const empty = unknown(cells, [...cells.keys()].filter((i) => !options.canFill[i]));
	return finding(fill, empty, `Try every way the blocks ${clueText(clue)} fit with the cells known so far: these cells come out the same in all of them.`);
}

export const TECHNIQUES: readonly Technique[] = [
	{ id: 'full-line', name: 'Full Line', tier: 1, find: fullLine },
	{ id: 'finished-line', name: 'Finished Line', tier: 1, find: finishedLine },
	{ id: 'overlap', name: 'Overlap', tier: 1, find: overlap },
	{ id: 'out-of-reach', name: 'Out of Reach', tier: 2, find: outOfReach },
	{ id: 'pushed-overlap', name: 'Pushed Overlap', tier: 2, find: pushedOverlap },
	{ id: 'line-logic', name: 'Line Logic', tier: 3, find: lineLogic },
];

export function techniqueById(id: TechniqueId): Technique {
	return TECHNIQUES.find((t) => t.id === id)!;
}

export function isTechniqueId(value: string): value is TechniqueId {
	return TECHNIQUES.some((t) => t.id === value);
}

