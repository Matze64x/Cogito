/**
 * Making Links puzzles: every cell starts as its own little line; neighbouring line ends are joined
 * at random (never so that a line runs alongside itself) until the level's number of colours is
 * left. The search then makes sure the dots allow no other way to fill the grid.
 */
import type { Level } from '../levels';
import type { Random } from '../random';
import { makePuzzle, neighbours, type LinksPuzzle } from './puzzle';
import { isUnique } from './solver';

interface LevelSpec {
	readonly size: number;
	/** How many colours (fewer: longer lines, harder) */
	readonly colors: readonly [min: number, max: number];
}

/**
 * By level: bigger grids. A round takes minutes at most, so the points stop at 5 (a 10×10 is
 * worth what a medium Sudoku is); cells must stay big enough to draw through on a phone.
 */
const LEVELS: readonly LevelSpec[] = [
	{ size: 6, colors: [5, 6] },
	{ size: 7, colors: [6, 7] },
	{ size: 8, colors: [7, 8] },
	{ size: 9, colors: [8, 9] },
	{ size: 10, colors: [9, 10] },
];

export const LINKS_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

function specOf(level: Level): LevelSpec {
	const spec = LEVELS[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	return spec;
}

/** Shortest line allowed (two neighbouring dots would be no puzzle at all) */
const MIN_LENGTH = 3;

/**
 * A random cover of the grid by `colors` lines (one more is fine) that never run alongside
 * themselves, or null if this try got stuck. Lines are first walked out from the cells with the
 * fewest free neighbours (so no cell is left stranded), then neighbouring line ends are joined
 * until few enough lines are left. (Exported for tests.)
 */
export function randomLines(size: number, colors: number, random: Random): number[][] | null {
	const cells = size * size;
	const grid = { width: size, height: size };
	const near = Array.from({ length: cells }, (_, c) => neighbours(grid, c));
	/** Lines by id (null once joined into another); each cell's line id (-1: free) */
	const lines: (number[] | null)[] = [];
	const lineOf = new Array<number>(cells).fill(-1);
	const free = (c: number) => lineOf[c] === -1;
	const freeAround = (c: number) => near[c]!.filter(free).length;
	/** Whether line `id` can take cell `c` at its end `end`: no other cell of the line touches it */
	const canTake = (id: number, c: number, end: number) => near[c]!.every((n) => n === end || lineOf[n] !== id);

	// walk lines out, a little shorter than the target, starting where the fewest neighbours are free
	const length = Math.max(MIN_LENGTH, Math.round((cells / colors) * (0.5 + random.next() * 0.4)));
	for (;;) {
		const open = Array.from({ length: cells }, (_, c) => c).filter(free);
		if (!open.length) break;
		const fewest = Math.min(...open.map(freeAround));
		const id = lines.length;
		let end = random.pick(open.filter((c) => freeAround(c) === fewest));
		const line = [end];
		lineOf[end] = id;
		lines.push(line);
		while (line.length < length) {
			const next = near[end]!.filter((n) => free(n) && canTake(id, n, end));
			if (!next.length) break;
			const least = Math.min(...next.map(freeAround));
			end = random.pick(next.filter((n) => freeAround(n) === least || random.next() < 0.25));
			line.push(end);
			lineOf[end] = id;
		}
	}

	/** Whether lines `a` (ending at cell `x`) and `b` (ending at `y`) can be joined there: no other cells of theirs touch */
	function canJoin(a: readonly number[], bId: number, x: number, y: number): boolean {
		for (const c of a) for (const n of near[c]!) if (lineOf[n] === bId && !(c === x && n === y)) return false;
		return true;
	}
	const endsOf = (l: readonly number[]) => (l.length === 1 ? [l[0]!] : [l[0]!, l[l.length - 1]!]);

	/** Moves one end cell of some line to a neighbouring line's end (false if none can) */
	function steal(): boolean {
		const moves: { aId: number; bId: number; y: number }[] = [];
		lines.forEach((a, aId) => {
			if (!a) return;
			for (const x of endsOf(a)) {
				for (const y of near[x]!) {
					const bId = lineOf[y]!;
					if (bId === aId) continue;
					const b = lines[bId]!;
					if (b.length <= Math.max(MIN_LENGTH, a.length) || (y !== b[0] && y !== b[b.length - 1])) continue;
					if (canTake(aId, y, x)) moves.push({ aId, bId, y });
				}
			}
		});
		if (!moves.length) return false;
		const { aId, bId, y } = random.pick(moves);
		const a = lines[aId]!;
		const b = lines[bId]!;
		const x = a.find((c) => near[y]!.includes(c) && (c === a[0] || c === a[a.length - 1]))!;
		lines[aId] = a[a.length - 1] === x ? [...a, y] : [y, ...a];
		lines[bId] = b[0] === y ? b.slice(1) : b.slice(0, -1);
		lineOf[y] = aId;
		return true;
	}

	// join lines until few enough are left: short ones first, so lengths even out
	let count = lines.length;
	let steals = 0;
	/** (no line much longer than the others: a few long snakes along the edges are dull) */
	const longest = Math.round((cells / colors) * 2.2);
	while (count > colors || lines.some((l) => l && l.length < MIN_LENGTH)) {
		const joins: { aId: number; bId: number; x: number; y: number; weight: number }[] = [];
		lines.forEach((a, aId) => {
			if (!a) return;
			for (const x of endsOf(a)) {
				for (const y of near[x]!) {
					const bId = lineOf[y]!;
					if (bId <= aId) continue;
					const b = lines[bId]!;
					if (y !== b[0] && y !== b[b.length - 1]) continue;
					if (!(a.length <= b.length ? canJoin(a, bId, x, y) : canJoin(b, aId, y, x))) continue;
					const shorter = Math.min(a.length, b.length);
					if (shorter >= MIN_LENGTH && a.length + b.length > longest) continue;
					joins.push({ aId, bId, x, y, weight: shorter < MIN_LENGTH ? 1000 : 1 / (a.length + b.length) ** 2 });
				}
			}
		});
		if (!joins.length) {
			// stuck: a line end takes the neighbouring end cell of a longer line, to shuffle the ends around
			if (++steals > 200 || !steal()) break;
			continue;
		}
		let pick = random.next() * joins.reduce((sum, j) => sum + j.weight, 0);
		const join = joins.find((j) => (pick -= j.weight) <= 0) ?? joins[joins.length - 1]!;
		const a = lines[join.aId]!;
		const b = lines[join.bId]!;
		lines[join.aId] = [...(a[a.length - 1] === join.x ? a : [...a].reverse()), ...(b[0] === join.y ? b : [...b].reverse())];
		lines[join.bId] = null;
		for (const c of b) lineOf[c] = join.aId;
		count--;
	}
	const result = lines.filter((l): l is number[] => l !== null);
	if (result.length > colors + 1 || result.some((l) => l.length < MIN_LENGTH)) return null;
	return result;
}

export interface GenerateOptions {
	readonly budgetMs?: number;
	readonly attempts?: number;
}

/** A puzzle of the level: the first unique one found (or, at the end of the budget, an error: never seen) */
export function generateLinks(level: Level, random: Random, { budgetMs = 3000, attempts = 100_000 }: GenerateOptions = {}): LinksPuzzle {
	const spec = specOf(level);
	const start = Date.now();
	for (let attempt = 0; attempt < attempts && (attempt === 0 || Date.now() - start < budgetMs); attempt++) {
		const [min, max] = spec.colors;
		const lines = randomLines(spec.size, min + random.int(max - min + 1), random);
		if (!lines) continue;
		const solution = new Array<number>(spec.size * spec.size);
		// (shuffled colours, so the first colour isn't always the top left line)
		random.shuffle(lines);
		lines.forEach((line, color) => line.forEach((c) => (solution[c] = color)));
		const puzzle = makePuzzle(
			spec.size,
			spec.size,
			solution,
			// (each pair in reading order, as parsing finds them)
			lines.map((l) => [Math.min(l[0]!, l[l.length - 1]!), Math.max(l[0]!, l[l.length - 1]!)] as const),
		);
		if (puzzle && isUnique(puzzle)) return puzzle;
	}
	throw new Error(`No ${spec.size}×${spec.size} Links puzzle found in time`);
}
