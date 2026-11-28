/**
 * Links and Trail share this engine: pairs of dots on a grid, each pair joined by a line through
 * neighbouring cells; the lines never cross and together fill every cell. Links has several
 * coloured pairs; Trail has one pair and walls between some cells that lines can't cross.
 *
 * The puzzle is its solution (each colour's line). Text forms:
 * - Links: `<width>x<height>/<cells>`, row by row, one letter per cell: `a`… is the colour, upper
 *   case for a dot. A line never runs alongside itself, so the colours alone say where it goes.
 * - Trail: `<width>x<height>/<walls>/<start>/<moves>`: per cell a digit (1: a wall on its right,
 *   2: below it, 3: both), the first dot's cell number, then the line as moves `r` `d` `l` `u`.
 */

export interface LinksPuzzle {
	readonly width: number;
	readonly height: number;
	/** Per cell: walls on its right (1) and below it (2) */
	readonly walls: readonly number[];
	/** Per colour: its line in the solution, from its first dot (`ends[color][0]`) to the other */
	readonly paths: readonly (readonly number[])[];
	/** Per cell: the colour of the line through it in the solution */
	readonly solution: readonly number[];
	/** Per colour: its two dots (the lower cell number first) */
	readonly ends: readonly (readonly [number, number])[];
	/** Per cell: the colour of its dot, or -1 */
	readonly dot: readonly number[];
}

type Grid = Pick<LinksPuzzle, 'width' | 'height'> & { readonly walls?: readonly number[] };

export const MIN_SIZE = 4;
/** (cells must stay big enough to draw through on a phone) */
export const MAX_SIZE = 12;
export const MAX_COLORS = 12;
export const WALL_RIGHT = 1;
export const WALL_DOWN = 2;

/** For hints ("the blue line"); the board's colours are `--link-<n>` in app.css, in this order */
export const COLOR_NAMES: readonly string[] = ['red', 'blue', 'green', 'yellow', 'orange', 'cyan', 'pink', 'purple', 'brown', 'grey', 'lime', 'teal'];

/** The cells next to `c` that a line can step to (not across a wall) */
export function neighbours(p: Grid, c: number): number[] {
	const x = c % p.width;
	const y = Math.floor(c / p.width);
	const wall = (cell: number, side: number) => ((p.walls?.[cell] ?? 0) & side) !== 0;
	const result: number[] = [];
	if (y > 0 && !wall(c - p.width, WALL_DOWN)) result.push(c - p.width);
	if (x < p.width - 1 && !wall(c, WALL_RIGHT)) result.push(c + 1);
	if (y < p.height - 1 && !wall(c, WALL_DOWN)) result.push(c + p.width);
	if (x > 0 && !wall(c - 1, WALL_RIGHT)) result.push(c - 1);
	return result;
}

/** Whether a line can step from `a` to `b` (neighbours, no wall between) */
export function isAdjacent(p: Grid, a: number, b: number): boolean {
	const d = Math.abs(a - b);
	if (d !== p.width && !(d === 1 && Math.floor(a / p.width) === Math.floor(b / p.width))) return false;
	const low = Math.min(a, b);
	return ((p.walls?.[low] ?? 0) & (d === 1 ? WALL_RIGHT : WALL_DOWN)) === 0;
}

/** "R3C4" (counted from 1) */
export function cellName(p: Pick<LinksPuzzle, 'width'>, c: number): string {
	return `R${Math.floor(c / p.width) + 1}C${(c % p.width) + 1}`;
}

/** The solution's line for a colour, from the dot `from` (default its first) */
export function pathOf(p: LinksPuzzle, color: number, from?: number): readonly number[] {
	const path = p.paths[color]!;
	return from === undefined || from === path[0] ? path : [...path].reverse();
}

/**
 * Builds the puzzle from its lines (and walls), or null if they don't make one: every cell on
 * exactly one line, each line through neighbouring cells, not across a wall
 */
export function makePuzzle(width: number, height: number, lines: readonly (readonly number[])[], walls?: readonly number[]): LinksPuzzle | null {
	const cells = width * height;
	if (width < MIN_SIZE || width > MAX_SIZE || height < MIN_SIZE || height > MAX_SIZE || lines.length < 1 || lines.length > MAX_COLORS) return null;
	const wallsOf = walls ?? new Array<number>(cells).fill(0);
	if (wallsOf.length !== cells || wallsOf.some((w) => !Number.isInteger(w) || w < 0 || w > 3)) return null;
	const grid = { width, height, walls: wallsOf };
	const solution = new Array<number>(cells).fill(-1);
	const dot = new Array<number>(cells).fill(-1);
	const ends: [number, number][] = [];
	const paths: number[][] = [];
	for (let color = 0; color < lines.length; color++) {
		const line = lines[color]!;
		if (line.length < 2) return null;
		for (let i = 0; i < line.length; i++) {
			const c = line[i]!;
			if (!Number.isInteger(c) || c < 0 || c >= cells || solution[c] !== -1) return null;
			if (i > 0 && !isAdjacent(grid, line[i - 1]!, c)) return null;
			solution[c] = color;
		}
		const [a, b] = [line[0]!, line[line.length - 1]!];
		const path = a < b ? [...line] : [...line].reverse();
		ends.push([path[0]!, path[path.length - 1]!]);
		paths.push(path);
		dot[a] = color;
		dot[b] = color;
	}
	if (solution.includes(-1)) return null;
	return { width, height, walls: wallsOf, paths, solution, ends, dot };
}

// ------------------------------------------------------------------ Links text form

/** (needs lines that never run alongside themselves: Links puzzles are made so) */
export function serializePuzzle(p: LinksPuzzle): string {
	const letter = (c: number) => {
		const ch = String.fromCharCode(97 + p.solution[c]!);
		return p.dot[c]! >= 0 ? ch.toUpperCase() : ch;
	};
	return `${p.width}x${p.height}/${p.solution.map((_, c) => letter(c)).join('')}`;
}

const parsed = new Map<string, LinksPuzzle | null>();

function cached(text: string, parse: (text: string) => LinksPuzzle | null): LinksPuzzle | null {
	if (parsed.has(text)) return parsed.get(text)!;
	const result = parse(text);
	if (parsed.size > 200) parsed.clear();
	parsed.set(text, result);
	return result;
}

/** A Links puzzle, or null if the text isn't one */
export function parsePuzzle(text: string): LinksPuzzle | null {
	return cached(text, parseLinks);
}

function parseLinks(text: string): LinksPuzzle | null {
	const match = /^(\d{1,2})x(\d{1,2})\/([a-lA-L]+)$/.exec(text);
	if (!match) return null;
	const width = Number(match[1]);
	const height = Number(match[2]);
	const cells = [...match[3]!];
	if (cells.length !== width * height) return null;
	const solution = cells.map((ch) => ch.toLowerCase().charCodeAt(0) - 97);
	const grid = { width, height };
	const colors = Math.max(...solution) + 1;
	const lines: number[][] = [];
	for (let color = 0; color < colors; color++) {
		const dots = cells.flatMap((ch, c) => (solution[c] === color && ch !== ch.toLowerCase() ? [c] : []));
		if (dots.length !== 2) return null;
		// follow the colour from its first dot: each cell must have exactly one way on
		const [start, goal] = dots as [number, number];
		const line = [start];
		let previous = -1;
		for (let current = start; current !== goal; ) {
			const next = neighbours(grid, current).filter((n) => n !== previous && solution[n] === color);
			if (next.length !== 1) return null;
			previous = current;
			current = next[0]!;
			line.push(current);
		}
		// (every cell of the colour is on it, and no two cells of it touch unless they follow each other)
		if (line.length !== solution.filter((s) => s === color).length) return null;
		for (let i = 0; i < line.length; i++) {
			const touching = neighbours(grid, line[i]!).filter((n) => solution[n] === color).length;
			if (touching > (i === 0 || i === line.length - 1 ? 1 : 2)) return null;
		}
		lines.push(line);
	}
	return lines.length >= 2 ? makePuzzle(width, height, lines) : null;
}

// ------------------------------------------------------------------ Trail text form

const MOVES = 'rdlu';

export function serializeTrail(p: LinksPuzzle): string {
	const path = p.paths[0]!;
	const moves = path.slice(1).map((c, i) => {
		const d = c - path[i]!;
		return MOVES[d === 1 ? 0 : d === p.width ? 1 : d === -1 ? 2 : 3];
	});
	return `${p.width}x${p.height}/${p.walls.join('')}/${path[0]}/${moves.join('')}`;
}

/** A Trail puzzle (one line, walls), or null if the text isn't one */
export function parseTrail(text: string): LinksPuzzle | null {
	return cached(text, (t) => {
		const match = /^(\d{1,2})x(\d{1,2})\/([0-3]+)\/(\d{1,3})\/([rdlu]+)$/.exec(t);
		if (!match) return null;
		const width = Number(match[1]);
		const height = Number(match[2]);
		const walls = [...match[3]!].map(Number);
		const line = [Number(match[4])];
		const step = [1, width, -1, -width];
		for (const m of match[5]!) line.push(line[line.length - 1]! + step[MOVES.indexOf(m)]!);
		// (a move off the side of the grid shows up as a step between cells that aren't neighbours)
		return makePuzzle(width, height, [line], walls);
	});
}
