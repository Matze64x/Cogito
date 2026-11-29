/**
 * Making Nonograms of a chosen difficulty: a random, mirror-symmetric picture of smooth blobs,
 * changed cell by cell where the techniques get stuck until they solve it. A puzzle the techniques
 * solve has exactly one solution (every step is a sound deduction), so no search is needed.
 */
import type { Level } from '../levels';
import type { Random } from '../random';
import { UNKNOWN } from './line';
import { solveLogically, type SolveResult } from './logic';
import type { NonogramPuzzle } from './puzzle';
import { techniqueById, type TechniqueId, type Tier } from './techniques';

interface LevelSpec {
	/** Width and height (15 at most: cells must stay big enough to tap on a phone) */
	readonly size: number;
	/** The techniques the solver may use, and that it needs `tier` at least `steps` times */
	readonly maxTier: Tier;
	readonly tier: Tier;
	readonly steps: number;
}

/**
 * By difficulty rank (1–8; their points: the catalog): bigger grids, and more steps that need the second group of techniques.
 * Line logic (tier 3) is rarely needed by any picture (the second group covers almost everything),
 * so only the top level allows and asks for it (the tutorial places it there); its puzzles take up
 * to the time budget to find (attempts aren't the limit).
 */
const LEVELS: readonly LevelSpec[] = [
	{ size: 5, maxTier: 1, tier: 1, steps: 0 },
	{ size: 8, maxTier: 1, tier: 1, steps: 0 },
	{ size: 10, maxTier: 2, tier: 2, steps: 1 },
	{ size: 10, maxTier: 2, tier: 2, steps: 10 },
	{ size: 12, maxTier: 2, tier: 2, steps: 12 },
	{ size: 12, maxTier: 2, tier: 2, steps: 25 },
	{ size: 15, maxTier: 2, tier: 2, steps: 30 },
	{ size: 15, maxTier: 3, tier: 3, steps: 1 },
];

export const NONOGRAM_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

function specOf(level: Level): LevelSpec {
	const spec = LEVELS[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	return spec;
}

/** The first difficulty rank whose puzzles need techniques of `tier` (where the tutorial places them; its points: the catalog) */
export function firstLevelOfTier(tier: Tier): Level {
	return LEVELS.findIndex((l) => l.tier >= tier) + 1;
}

export interface GenerateOptions {
	readonly budgetMs?: number;
	readonly attempts?: number;
}

/** A random picture: noise, mirrored left to right, smoothed once (each cell takes its neighbourhood's majority) */
function picture(size: number, random: Random): boolean[] {
	const density = 0.5 + random.next() * 0.12;
	const noise = new Array<boolean>(size * size);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < Math.ceil(size / 2); x++) {
			const filled = random.next() < density;
			noise[y * size + x] = filled;
			noise[y * size + size - 1 - x] = filled;
		}
	}
	return noise.map((_, c) => {
		const x = c % size;
		const y = Math.floor(c / size);
		let filled = 0;
		let all = 0;
		for (let dy = -1; dy <= 1; dy++) {
			for (let dx = -1; dx <= 1; dx++) {
				const nx = x + dx;
				const ny = y + dy;
				if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
				all++;
				if (noise[ny * size + nx]) filled++;
			}
		}
		return filled * 2 > all || (filled * 2 === all && noise[c]!);
	});
}

function quality(result: SolveResult, target: LevelSpec): number {
	let steps = 0;
	for (const [technique, n] of result.uses) if (techniqueById(technique).tier >= target.tier) steps += n;
	return Math.min(result.tier, target.tier) * 100 + Math.min(steps, target.steps);
}

export interface Generated {
	readonly puzzle: NonogramPuzzle;
	/** The tier the solver needed (can be below the level's when no better puzzle was found in time) */
	readonly tier: Tier | 0;
}

export function generateNonogram(level: Level, random: Random, { budgetMs = 3000, attempts = 5000 }: GenerateOptions = {}, allowed?: ReadonlySet<TechniqueId>): Generated {
	const target = specOf(level);
	const { size } = target;
	const goal = target.tier * 100 + target.steps;
	let best: Generated | null = null;
	let bestQuality = -1;
	const deadline = Date.now() + budgetMs;
	for (let attempt = 0; attempt < attempts && (!best || Date.now() < deadline); attempt++) {
		const solution = picture(size, random);
		// where the solver gets stuck, change the picture (both mirrored cells) and try again
		for (let round = 0; round < 4 * size; round++) {
			if (!solution.some(Boolean)) solution[random.int(solution.length)] = true;
			const puzzle: NonogramPuzzle = { width: size, height: size, solution: [...solution] };
			const result = solveLogically(puzzle, target.maxTier, allowed);
			if (result.solved) {
				const q = quality(result, target);
				if (q > bestQuality) [best, bestQuality] = [{ puzzle, tier: result.tier }, q];
				break;
			}
			const stuck = [...result.cells.keys()].filter((c) => result.cells[c] === UNKNOWN);
			const c = random.pick(stuck);
			const mirror = Math.floor(c / size) * size + size - 1 - (c % size);
			solution[c] = !solution[c];
			solution[mirror] = solution[c]!;
		}
		if (bestQuality === goal) break;
	}
	if (!best) throw new Error('No Nonogram could be made');
	return best;
}
