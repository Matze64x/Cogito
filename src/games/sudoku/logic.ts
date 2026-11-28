/**
 * Solving like a person: repeatedly the easiest technique that finds something. Used to grade and
 * generate puzzles, and (from the player's grid) to give hints.
 */
import { CELLS, has, type Digit } from './geometry';
import { Grid, rulesOf } from './grid';
import { isKiller, type SudokuPuzzle } from './puzzle';
import type { Step, TechniqueId, Tier } from './step';
import { techniquesFor } from './techniques';

/**
 * The easiest step the grid allows, using techniques up to `maxTier` (and only those in `allowed`,
 * if given: the easiest levels leave out naked singles); null if none applies
 */
export function findStep(grid: Grid, maxTier: Tier = 4, allowed?: ReadonlySet<TechniqueId>): Step | null {
	for (const t of techniquesFor(isKiller(grid.rules.puzzle))) {
		if (t.tier > maxTier) break;
		if (allowed && !allowed.has(t.id)) continue;
		const found = t.find(grid);
		if (found) return found;
	}
	return null;
}

export function applyStep(grid: Grid, step: Step): void {
	for (const p of step.placements) grid.place(p.cell, p.digit);
	for (const e of step.eliminations) grid.eliminate(e.cell, e.digits);
}

export interface SolveResult {
	readonly solved: boolean;
	readonly grid: Grid;
	/** The highest tier used (0 if nothing was needed) */
	readonly tier: Tier | 0;
	/** How often each technique was used */
	readonly uses: ReadonlyMap<TechniqueId, number>;
	readonly steps: number;
}

const TIER_OF = new Map(techniquesFor(true).map((t) => [t.id, t.tier]));

/** Solves as far as the techniques up to `maxTier` (and in `allowed`, if given) go. */
export function solveLogically(puzzle: SudokuPuzzle, maxTier: Tier = 4, allowed?: ReadonlySet<TechniqueId>): SolveResult {
	const grid = Grid.start(rulesOf(puzzle));
	const uses = new Map<TechniqueId, number>();
	let tier: Tier | 0 = 0;
	let steps = 0;
	while (!grid.isSolved()) {
		const step = findStep(grid, maxTier, allowed);
		if (!step) break;
		applyStep(grid, step);
		uses.set(step.technique, (uses.get(step.technique) ?? 0) + 1);
		tier = Math.max(tier, TIER_OF.get(step.technique)!) as Tier;
		steps++;
		if (grid.isBroken()) break;
	}
	return { solved: grid.isSolved(), grid, tier, uses, steps };
}

/** Whether a step agrees with the solution: it places only right digits and never removes one (for tests and checks) */
export function isSound(step: Step, solution: readonly Digit[]): boolean {
	return step.placements.every((p) => solution[p.cell] === p.digit) && step.eliminations.every((e) => !has(e.digits, solution[e.cell]!));
}

/** Whether a solved grid matches the solution */
export function matchesSolution(grid: Grid, solution: readonly Digit[]): boolean {
	return CELLS.every((c) => grid.values[c] === solution[c]);
}
