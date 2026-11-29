/**
 * Making puzzles of a chosen difficulty. A puzzle is accepted only if the logical solver finishes it
 * with techniques up to the level's tier (which also proves it has exactly one solution: every step
 * is a sound deduction), and the search solver confirms that independently.
 */
import { CELLS, columnOf, type Cell, type Digit } from './geometry';
import { solveLogically, type SolveResult } from './logic';
import { type Cage, type SudokuPuzzle } from './puzzle';
import type { Level } from '../levels';
import type { Random } from '../random';
import { isUnique, randomSolution } from './solver';
import type { TechniqueId, Tier } from './step';
import { techniqueById } from './techniques';


/**
 * What a level asks of a puzzle: the techniques the solver may use (`maxTier`, and only `allowed`
 * ones if given), and that it needs `tier` at least `steps` times. Killers hardly ever need tier 4
 * (cage arithmetic resolves those patterns first), so the top Killer levels ask for tier 3 often
 * instead, with bigger cages.
 */
interface Target {
	readonly maxTier: Tier;
	readonly allowed?: ReadonlySet<TechniqueId>;
	readonly tier: Tier;
	readonly steps: number;
}

interface SudokuLevel extends Target {
	/** At least this many givens: the easy puzzles are quick (removing givens stops there) */
	readonly minGivens: number;
}

interface KillerLevel extends Target {
	/** How many givens to start with (the easier levels get some, as a foothold) */
	readonly givens: number;
	/** The cage sizes to aim for (picked at random) */
	readonly cages: readonly number[];
}

/**
 * Steps you see without notes: the last empty cell of a house, a digit with one place left in a
 * house (and in Killers: one-cell cages, a cage's last cell). Naked singles (the one digit a cell
 * can take) need candidates in mind: they come from 3 points on.
 */
const SEEN_SUDOKU: ReadonlySet<TechniqueId> = new Set(['full-house', 'hidden-single']);
const SEEN_KILLER: ReadonlySet<TechniqueId> = new Set(['full-house', 'cage-single', 'cage-last-cell', 'hidden-single']);

/**
 * By difficulty rank (1–8; their points: the catalog), a step harder each: 1–2 are quick (user 2026-11-28: solvable in 2–3
 * minutes at 1 point), the hardest stays as it was.
 */
const SUDOKU_LEVELS: readonly SudokuLevel[] = [
	{ maxTier: 1, allowed: SEEN_SUDOKU, tier: 1, steps: 0, minGivens: 46 },
	{ maxTier: 1, allowed: SEEN_SUDOKU, tier: 1, steps: 0, minGivens: 38 },
	{ maxTier: 1, tier: 1, steps: 0, minGivens: 30 },
	{ maxTier: 2, tier: 2, steps: 1, minGivens: 26 },
	{ maxTier: 2, tier: 2, steps: 4, minGivens: 0 },
	{ maxTier: 3, tier: 3, steps: 1, minGivens: 0 },
	{ maxTier: 4, tier: 4, steps: 1, minGivens: 0 },
	{ maxTier: 4, tier: 4, steps: 2, minGivens: 0 },
];
const KILLER_LEVELS: readonly KillerLevel[] = [
	{ maxTier: 1, allowed: SEEN_KILLER, tier: 1, steps: 0, givens: 32, cages: [1, 2, 2, 2, 3] },
	{ maxTier: 1, allowed: SEEN_KILLER, tier: 1, steps: 0, givens: 24, cages: [1, 2, 2, 3, 3] },
	{ maxTier: 1, tier: 1, steps: 0, givens: 12, cages: [2, 2, 2, 3, 3] },
	{ maxTier: 2, tier: 2, steps: 1, givens: 4, cages: [2, 2, 3, 3, 4] },
	{ maxTier: 2, tier: 2, steps: 3, givens: 0, cages: [2, 2, 3, 3, 4] },
	{ maxTier: 3, tier: 3, steps: 1, givens: 0, cages: [2, 3, 3, 4, 4, 5] },
	{ maxTier: 4, tier: 3, steps: 3, givens: 0, cages: [3, 3, 4, 4, 5, 5, 6] },
	{ maxTier: 4, tier: 3, steps: 4, givens: 0, cages: [3, 4, 4, 5, 5, 6, 6] },
];

function levelSpec<T>(levels: readonly T[], level: Level): T {
	const spec = levels[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	return spec;
}

/** The first difficulty rank whose puzzles may need techniques of `tier` (where the tutorial places them; its points: the catalog) */
export function firstLevelOfTier(tier: Tier, killer: boolean): Level {
	return (killer ? KILLER_LEVELS : SUDOKU_LEVELS).findIndex((l) => l.maxTier >= tier) + 1;
}

export interface GenerateOptions {
	/** Give up looking for a puzzle of exactly the level's tier after this long, and take the best so far */
	readonly budgetMs?: number;
	readonly attempts?: number;
}

export interface Generated {
	readonly puzzle: SudokuPuzzle;
	/** The tier the logical solver needed (can be below the level's when no better puzzle was found in time) */
	readonly tier: Tier | 0;
}

/** How close a solve comes to the target (higher is better); `MET` when it reaches it */
function quality(result: SolveResult, target: Target): number {
	let steps = 0;
	for (const [technique, n] of result.uses) if (techniqueById(technique).tier >= target.tier) steps += n;
	return Math.min(result.tier, target.tier) * 100 + Math.min(steps, target.steps);
}

/** Keeps the attempt that comes closest to the target */
class Best {
	readonly #target: Target;
	value: Generated | null = null;
	#quality = -1;

	constructor(target: Target) {
		this.#target = target;
	}

	/** Takes the puzzle if it comes closer than the best so far and is confirmed; returns whether the target is met */
	offer(puzzle: SudokuPuzzle, result: SolveResult): boolean {
		const q = quality(result, this.#target);
		if (q > this.#quality && confirmed(puzzle)) [this.value, this.#quality] = [{ puzzle, tier: result.tier }, q];
		return this.met;
	}

	get met(): boolean {
		return this.#quality === this.#target.tier * 100 + this.#target.steps;
	}
}

/** How many positions the search may visit to confirm a puzzle's one solution (well under a second) */
const VERIFY_NODES = 100_000;

/**
 * Whether the search confirms the puzzle's one solution (the logical solver proved it already;
 * another count is a bug in a technique). Some big-cage Killers would take the search minutes: such
 * a puzzle isn't confirmed, and the generator looks for another rather than serve it unconfirmed.
 */
function confirmed(puzzle: SudokuPuzzle): boolean {
	const unique = isUnique(puzzle, VERIFY_NODES);
	if (unique === false) throw new Error('A generated puzzle has more than one solution');
	return unique === true;
}

/** A classic Sudoku: remove givens (in symmetric pairs) as long as the logic still solves it. */
export function generateSudoku(level: Level, random: Random, { budgetMs = 4000, attempts = 200 }: GenerateOptions = {}): Generated {
	const target = levelSpec(SUDOKU_LEVELS, level);
	const tier = target.maxTier;
	const best = new Best(target);
	const deadline = Date.now() + budgetMs;
	for (let attempt = 0; attempt < attempts && (!best.value || Date.now() < deadline); attempt++) {
		const solution = randomSolution(random);
		const givens: (Digit | 0)[] = [...solution];
		let count = 81;
		const pairs = random.shuffle(CELLS.filter((c) => c <= 40));
		for (const c of pairs) {
			const partner = 80 - c;
			const removed = c === partner ? 1 : 2;
			if (count - removed < target.minGivens) continue;
			const keep = [givens[c]!, givens[partner]!] as const;
			givens[c] = 0;
			givens[partner] = 0;
			if (solveLogically({ givens, solution, cages: [] }, tier, target.allowed).solved) count -= removed;
			else [givens[c], givens[partner]] = keep;
		}
		const puzzle: SudokuPuzzle = { givens, solution, cages: [] };
		if (best.offer(puzzle, solveLogically(puzzle, tier, target.allowed))) break;
	}
	if (!best.value) throw new Error('No Sudoku could be made');
	return best.value;
}

function neighbours(cell: Cell): Cell[] {
	const result: Cell[] = [];
	if (cell >= 9) result.push(cell - 9);
	if (cell < 72) result.push(cell + 9);
	if (columnOf(cell) > 0) result.push(cell - 1);
	if (columnOf(cell) < 8) result.push(cell + 1);
	return result;
}

/** Cuts the grid into connected cages of the level's sizes; no cage repeats a digit of the solution. */
function partition(solution: readonly Digit[], sizes: readonly number[], random: Random): Cell[][] {
	const owner = new Array<number>(81).fill(-1);
	const cages: Cell[][] = [];
	const maxSize = Math.max(...sizes);
	const grow = (cage: Cell[], target: number) => {
		while (cage.length < target) {
			const digits = new Set(cage.map((c) => solution[c]));
			const frontier = [...new Set(cage.flatMap(neighbours))].filter((n) => owner[n] === -1 && !digits.has(solution[n]));
			if (!frontier.length) return;
			const next = random.pick(frontier);
			owner[next] = owner[cage[0]!]!;
			cage.push(next);
		}
	};
	for (const cell of random.shuffle([...CELLS])) {
		if (owner[cell] !== -1) continue;
		owner[cell] = cages.length;
		const cage = [cell];
		cages.push(cage);
		grow(cage, random.pick(sizes));
	}
	// single cells that weren't meant to be: join a neighbouring cage that has room and lacks the digit
	const wantSingles = sizes.includes(1);
	for (const cage of cages) {
		if (cage.length !== 1 || (wantSingles && random.next() < 0.5)) continue;
		const cell = cage[0]!;
		const hosts = neighbours(cell)
			.map((n) => cages[owner[n]!]!)
			.filter((h) => h !== cage && h.length > 0 && h.length < maxSize && !h.some((c) => solution[c] === solution[cell]));
		if (!hosts.length) continue;
		const host = random.pick(hosts);
		host.push(cell);
		owner[cell] = owner[host[0]!]!;
		cage.length = 0;
	}
	return cages.filter((c) => c.length > 0);
}

/** Splits a cage in two (or more, if the rest falls apart), each part connected. */
function split(cage: readonly Cell[], random: Random): Cell[][] {
	const inside = new Set(cage);
	const order: Cell[] = [random.pick(cage)];
	for (let i = 0; i < order.length; i++) for (const n of neighbours(order[i]!)) if (inside.has(n) && !order.includes(n)) order.push(n);
	const first = order.slice(0, Math.floor(cage.length / 2));
	const rest = new Set(cage.filter((c) => !first.includes(c)));
	const parts = [first];
	while (rest.size) {
		const start = rest.values().next().value!;
		const part = [start];
		rest.delete(start);
		for (let i = 0; i < part.length; i++) {
			for (const n of neighbours(part[i]!)) {
				if (rest.has(n)) {
					rest.delete(n);
					part.push(n);
				}
			}
		}
		parts.push(part);
	}
	return parts;
}

function toCages(cells: readonly (readonly Cell[])[], solution: readonly Digit[]): Cage[] {
	return cells
		.map((c) => [...c].sort((a, b) => a - b))
		.map((c) => ({ cells: c, sum: c.reduce((s, x) => s + solution[x]!, 0) }))
		.sort((a, b) => a.cells[0]! - b.cells[0]!);
}

/** Some of the solution's digits as givens, in symmetric pairs (none if `count` is 0) */
function someGivens(solution: readonly Digit[], count: number, random: Random): (Digit | 0)[] {
	const givens: (Digit | 0)[] = new Array<0>(81).fill(0);
	let placed = 0;
	for (const c of random.shuffle(CELLS.filter((x) => x <= 40))) {
		if (placed >= count) break;
		givens[c] = solution[c]!;
		givens[80 - c] = solution[80 - c]!;
		placed += c === 40 ? 1 : 2;
	}
	return givens;
}

/**
 * A Killer Sudoku: cut the solution into cages (easier levels also get a few givens); while the
 * logic gets stuck, split a cage where it got stuck (smaller cages tell more).
 */
export function generateKiller(level: Level, random: Random, { budgetMs = 4000, attempts = 200 }: GenerateOptions = {}): Generated {
	const target = levelSpec(KILLER_LEVELS, level);
	const tier = target.maxTier;
	const best = new Best(target);
	const deadline = Date.now() + budgetMs;
	for (let attempt = 0; attempt < attempts && (!best.value || Date.now() < deadline); attempt++) {
		const solution = randomSolution(random);
		const givens = someGivens(solution, target.givens, random);
		let cells = partition(solution, target.cages, random);
		for (let round = 0; round < 40; round++) {
			const puzzle: SudokuPuzzle = { givens, solution, cages: toCages(cells, solution) };
			const result = solveLogically(puzzle, tier, target.allowed);
			if (result.solved) {
				best.offer(puzzle, result);
				break;
			}
			// split one of the largest cages that still have empty cells
			const stuck = cells.filter((c) => c.length > 1 && c.some((x) => result.grid.values[x] === 0));
			if (!stuck.length) break;
			const largest = Math.max(...stuck.map((c) => c.length));
			const chosen = random.pick(stuck.filter((c) => c.length === largest));
			cells = [...cells.filter((c) => c !== chosen), ...split(chosen, random)];
		}
		if (best.met) break;
	}
	if (!best.value) throw new Error('No Killer Sudoku could be made');
	return best.value;
}
