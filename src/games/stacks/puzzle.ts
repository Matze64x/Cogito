/**
 * Stacks (user 2026-12-20: a color sort game with colored blocks): stacks of colored blocks, each
 * holding up to `capacity`, and every color has exactly `capacity` blocks. A move takes the run of
 * same-colored blocks on top of a stack onto an empty stack or onto a block of the same color, as
 * many as fit. Solved: every stack empty or full of one color.
 *
 * Text form: `<capacity>/<stacks>/<fewest>`, the stacks comma-separated, each bottom to top as one
 * letter per block (`a` … `l`, the palette's colors in order: `games/palette.ts`; an empty stack is empty
 * text), and the fewest moves that solve it (worked out when it's made: too slow on a phone at the end);
 * `~<n>`: the shortest way found, not known to be the fewest (the levels with doubled colors: the exact
 * search took up to ~20 s).
 */

export const CAPACITY = 4;
export const MAX_COLORS = 12;
const MAX_STACKS = 20;

/** Each stack bottom to top, a letter per block */
export type Stacks = readonly string[];

export interface StacksPuzzle {
	readonly capacity: number;
	readonly stacks: Stacks;
	/** The fewest moves that sort it (or, not `exact`, the shortest way found) */
	readonly fewest: number;
	readonly exact: boolean;
}

export interface Move {
	readonly from: number;
	readonly to: number;
}

/** The color index of a block's letter */
export const colorOf = (letter: string): number => letter.charCodeAt(0) - 97;

/** How many blocks of the top color lie on top of a stack (0 if empty) */
export function topRun(stack: string): number {
	const top = stack.at(-1);
	let n = 0;
	for (let i = stack.length - 1; i >= 0 && stack[i] === top; i--) n++;
	return n;
}

/** All blocks one color (or none) */
export function isPlain(stack: string): boolean {
	return topRun(stack) === stack.length;
}

/** Full of one color */
export function isDone(stack: string, capacity: number): boolean {
	return stack.length === capacity && isPlain(stack);
}

export function isSolved(stacks: Stacks, capacity: number): boolean {
	return stacks.every((s) => s === '' || isDone(s, capacity));
}

/** How many blocks a move from `from` to `to` takes along (0: not allowed) */
export function moveCount(stacks: Stacks, capacity: number, from: number, to: number): number {
	const source = stacks[from];
	const target = stacks[to];
	if (from === to || !source || target === undefined || target.length >= capacity) return 0;
	if (target && target.at(-1) !== source.at(-1)) return 0;
	return Math.min(topRun(source), capacity - target.length);
}

/** The stacks after a move (unchanged if it isn't allowed) */
export function applyMove(stacks: Stacks, capacity: number, move: Move): Stacks {
	const n = moveCount(stacks, capacity, move.from, move.to);
	if (!n) return stacks;
	const next = [...stacks];
	const source = stacks[move.from]!;
	next[move.from] = source.slice(0, source.length - n);
	next[move.to] = stacks[move.to]! + source.slice(source.length - n);
	return next;
}

export function serializeStacks(stacks: Stacks): string {
	return stacks.join(',');
}

/**
 * Stacks from their text, or null: letters within the colors, none over capacity, every color a
 * whole number of stacks' worth (`capacity` times, or twice as often: user 2026-12-20, the top levels
 * build two stacks of some colors)
 */
export function parseStacks(text: string, capacity: number): Stacks | null {
	if (!/^[a-l,]*$/.test(text)) return null;
	const stacks = text.split(',');
	if (stacks.length < 3 || stacks.length > MAX_STACKS || stacks.some((s) => s.length > capacity)) return null;
	const counts = new Map<string, number>();
	for (const s of stacks) for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);
	if (counts.size < 2 || [...counts.values()].some((n) => n % capacity !== 0)) return null;
	return stacks;
}

export function serializePuzzle(p: StacksPuzzle): string {
	return `${p.capacity}/${serializeStacks(p.stacks)}/${p.exact ? '' : '~'}${p.fewest}`;
}

/** The puzzle, or null if the text isn't one (or one already solved: it would never count as solved) */
export function parsePuzzle(text: string): StacksPuzzle | null {
	const match = /^([2-9])\/([a-l,]*)\/(~?)([1-9]\d{0,2})$/.exec(text);
	if (!match) return null;
	const capacity = Number(match[1]);
	const stacks = parseStacks(match[2]!, capacity);
	if (!stacks || isSolved(stacks, capacity)) return null;
	return { capacity, stacks, fewest: Number(match[4]), exact: !match[3] };
}

/** The colors a position holds, as letters in order ("abc…") */
export function colorsOf(stacks: Stacks): string {
	return [...new Set(stacks.join(''))].sort().join('');
}

/** All blocks of a position, as letters in order ("aaaabbbb…"): the same in every position of a puzzle */
export function blocksOf(stacks: Stacks): string {
	return [...stacks.join('')].sort().join('');
}
