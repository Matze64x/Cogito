/**
 * Making Mines puzzles: mines at random (never at the start or around it), kept only if the rules
 * of the level solve them from the opening, so no guess is ever needed.
 */
import type { Level } from '../levels';
import type { Random } from '../random';
import { around, makePuzzle, type MinesPuzzle } from './puzzle';
import { solveLogically, type Rule } from './logic';

interface LevelSpec {
	readonly size: number;
	readonly mines: number;
	readonly rules: ReadonlySet<Rule>;
	/** How often the pair rule must be needed at least */
	readonly pairs: number;
}

const SIMPLE: ReadonlySet<Rule> = new Set(['all-found', 'all-mines']);
const ALL: ReadonlySet<Rule> = new Set(['all-found', 'all-mines', 'pair']);

const LEVELS: readonly LevelSpec[] = [
	{ size: 8, mines: 9, rules: SIMPLE, pairs: 0 },
	{ size: 9, mines: 13, rules: SIMPLE, pairs: 0 },
	{ size: 10, mines: 17, rules: ALL, pairs: 1 },
	{ size: 11, mines: 22, rules: ALL, pairs: 3 },
	{ size: 12, mines: 28, rules: ALL, pairs: 5 },
];

export const MINES_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

function specOf(level: Level): LevelSpec {
	const spec = LEVELS[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	return spec;
}

export interface GenerateOptions {
	readonly budgetMs?: number;
}

/** A puzzle of the level (past the budget, the first the rules solve, however few pairs it needs) */
export function generateMines(level: Level, random: Random, { budgetMs = 3000 }: GenerateOptions = {}): MinesPuzzle {
	const { size, mines, rules, pairs } = specOf(level);
	const began = Date.now();
	const grid = { width: size, height: size };
	for (let attempt = 0; attempt < 1_000_000; attempt++) {
		const start = random.int(size * size);
		const keepClear = new Set([start, ...around(grid, start)]);
		const free = Array.from({ length: size * size }, (_, c) => c).filter((c) => !keepClear.has(c));
		const mine = new Array<boolean>(size * size).fill(false);
		for (const c of random.shuffle(free).slice(0, mines)) mine[c] = true;
		const puzzle = makePuzzle(size, size, start, mine);
		if (!puzzle) continue;
		const result = solveLogically(puzzle, rules);
		if (result.solved && (result.pairs >= pairs || Date.now() - began > budgetMs)) return puzzle;
	}
	throw new Error(`No ${size}×${size} Mines puzzle found`);
}
