/**
 * Links: pairs of coloured dots on a grid; the player connects each pair with a line through
 * neighbouring cells, the lines never cross, and together they fill every cell. The puzzle is its
 * solution: every cell's colour, the dots marked.
 *
 * Text form: `<width>x<height>/<cells>`, row by row, one letter per cell: `a`… is the colour (the
 * first colour `a`), upper case for a dot. Each colour has exactly two dots and its cells form one
 * line between them that never runs alongside itself (so the colours alone say where it goes).
 */

export interface LinksPuzzle {
	readonly width: number;
	readonly height: number;
	/** Per cell: the colour of the line through it in the solution */
	readonly solution: readonly number[];
	/** Per colour: its two dots */
	readonly ends: readonly (readonly [number, number])[];
	/** Per cell: the colour of its dot, or -1 */
	readonly dot: readonly number[];
}

export const MIN_SIZE = 4;
/** (cells must stay big enough to draw through on a phone) */
export const MAX_SIZE = 12;
export const MAX_COLORS = 12;

/** For hints ("the blue line"); the board's colours are `--link-<n>` in app.css, in this order */
export const COLOR_NAMES: readonly string[] = ['red', 'blue', 'green', 'yellow', 'orange', 'cyan', 'pink', 'purple', 'brown', 'grey', 'lime', 'teal'];

export function neighbours(p: Pick<LinksPuzzle, 'width' | 'height'>, c: number): number[] {
	const x = c % p.width;
	const y = Math.floor(c / p.width);
	const result: number[] = [];
	if (y > 0) result.push(c - p.width);
	if (x < p.width - 1) result.push(c + 1);
	if (y < p.height - 1) result.push(c + p.width);
	if (x > 0) result.push(c - 1);
	return result;
}

export function isAdjacent(p: Pick<LinksPuzzle, 'width'>, a: number, b: number): boolean {
	const d = Math.abs(a - b);
	return d === p.width || (d === 1 && Math.floor(a / p.width) === Math.floor(b / p.width));
}

/** "R3C4" (counted from 1) */
export function cellName(p: Pick<LinksPuzzle, 'width'>, c: number): string {
	return `R${Math.floor(c / p.width) + 1}C${(c % p.width) + 1}`;
}

/**
 * The cells of a colour's line in order, from one dot (`from`, default its first) to the other;
 * null if the cells aren't such a line (a branch, a gap, a loop).
 */
export function pathOf(p: Pick<LinksPuzzle, 'width' | 'height' | 'solution' | 'ends'>, color: number, from?: number): number[] | null {
	const [a, b] = p.ends[color]!;
	const start = from ?? a;
	const goal = start === a ? b : a;
	const path = [start];
	let previous = -1;
	let current = start;
	while (current !== goal) {
		const next = neighbours(p, current).filter((n) => n !== previous && p.solution[n] === color);
		if (next.length !== 1) return null;
		previous = current;
		current = next[0]!;
		path.push(current);
		if (path.length > p.solution.length) return null;
	}
	return path;
}

export function serializePuzzle(p: LinksPuzzle): string {
	const letter = (c: number) => {
		const ch = String.fromCharCode(97 + p.solution[c]!);
		return p.dot[c]! >= 0 ? ch.toUpperCase() : ch;
	};
	return `${p.width}x${p.height}/${p.solution.map((_, c) => letter(c)).join('')}`;
}

/** Builds the puzzle from a solution and its dots (checked like a parsed one); null if it isn't valid */
export function makePuzzle(width: number, height: number, solution: readonly number[], ends: readonly (readonly [number, number])[]): LinksPuzzle | null {
	const dot = new Array<number>(width * height).fill(-1);
	ends.forEach(([a, b], color) => ((dot[a] = color), (dot[b] = color)));
	const p: LinksPuzzle = { width, height, solution, ends, dot };
	if (width < MIN_SIZE || width > MAX_SIZE || height < MIN_SIZE || height > MAX_SIZE || ends.length < 2 || ends.length > MAX_COLORS) return null;
	if (solution.length !== width * height || solution.some((color) => color < 0 || color >= ends.length)) return null;
	let covered = 0;
	for (let color = 0; color < ends.length; color++) {
		const [a, b] = ends[color]!;
		if (a === b || solution[a] !== color || solution[b] !== color) return null;
		const path = pathOf(p, color);
		if (!path) return null;
		// (the line never runs alongside itself: every cell of the colour is on the path, and only path neighbours touch)
		const count = solution.filter((s) => s === color).length;
		if (count !== path.length) return null;
		for (const c of path) if (neighbours(p, c).filter((n) => solution[n] === color).length > (c === a || c === b ? 1 : 2)) return null;
		covered += count;
	}
	return covered === width * height ? p : null;
}

const parsed = new Map<string, LinksPuzzle | null>();

/** The puzzle, or null if the text isn't one */
export function parsePuzzle(text: string): LinksPuzzle | null {
	if (parsed.has(text)) return parsed.get(text)!;
	const result = parse(text);
	if (parsed.size > 200) parsed.clear();
	parsed.set(text, result);
	return result;
}

function parse(text: string): LinksPuzzle | null {
	const match = /^(\d{1,2})x(\d{1,2})\/([a-lA-L]+)$/.exec(text);
	if (!match) return null;
	const width = Number(match[1]);
	const height = Number(match[2]);
	const cells = [...match[3]!];
	if (cells.length !== width * height) return null;
	const solution = cells.map((ch) => ch.toLowerCase().charCodeAt(0) - 97);
	const colors = Math.max(...solution) + 1;
	const ends: [number, number][] = [];
	for (let color = 0; color < colors; color++) {
		const dots = cells.flatMap((ch, c) => (solution[c] === color && ch !== ch.toLowerCase() ? [c] : []));
		if (dots.length !== 2) return null;
		ends.push([dots[0]!, dots[1]!]);
	}
	return makePuzzle(width, height, solution, ends);
}
