/**
 * Solving like a person: repeatedly the easiest technique that decides something on some line.
 * Grades and generates puzzles, and (from the player's grid) gives hints.
 */
import { EMPTY, FILLED, UNKNOWN, type CellState } from './line';
import { allLines, clueOf, clueText, lineCells, lineName, type LineRef, type NonogramPuzzle } from './puzzle';
import { TECHNIQUES, type TechniqueId, type Tier } from './techniques';

/** A step: what a technique decides on one line */
export interface Step {
	readonly technique: TechniqueId;
	readonly line: LineRef;
	/** Grid cells it fills / marks empty */
	readonly fill: readonly number[];
	readonly empty: readonly number[];
	/** Where to look, without giving it away */
	readonly nudge: string;
	/** The reasoning */
	readonly explanation: string;
}

const NUDGES: Readonly<Record<TechniqueId, string>> = {
	'full-line': 'Its clue decides the whole line at once.',
	'finished-line': 'Compare what’s filled with its clue.',
	overlap: 'Some block can’t move far: which cells does it always cover?',
	'pushed-overlap': 'The cells known so far keep a block from moving freely.',
	'out-of-reach': 'Some cells are too far from where any block can be.',
	'line-logic': 'Try the ways its clue can fit with what’s known.',
};

/** The easiest step the grid allows with techniques up to `maxTier` (and only `allowed` ones, if given); null if none */
export function findStep(puzzle: NonogramPuzzle, cells: readonly CellState[], maxTier: Tier = 3, allowed?: ReadonlySet<TechniqueId>): Step | null {
	const lines = allLines(puzzle).map((line) => ({ line, indexes: lineCells(puzzle, line), clue: clueOf(puzzle, line) }));
	for (const t of TECHNIQUES) {
		if (t.tier > maxTier) break;
		if (allowed && !allowed.has(t.id)) continue;
		for (const { line, indexes, clue } of lines) {
			const states = indexes.map((c) => cells[c]!);
			if (!states.includes(UNKNOWN)) continue;
			const found = t.find(clue, states, line.axis);
			if (!found) continue;
			const name = lineName(line);
			return {
				technique: t.id,
				line,
				fill: found.fill.map((i) => indexes[i]!),
				empty: found.empty.map((i) => indexes[i]!),
				nudge: `Look at ${name.toLowerCase()} (clue ${clueText(clue)}). ${NUDGES[t.id]}`,
				explanation: `${name}: ${found.why}`,
			};
		}
	}
	return null;
}

export function applyStep(cells: CellState[], step: Step): void {
	for (const c of step.fill) cells[c] = FILLED;
	for (const c of step.empty) cells[c] = EMPTY;
}

export interface SolveResult {
	readonly solved: boolean;
	readonly cells: readonly CellState[];
	/** The highest tier used (0 if nothing was needed) */
	readonly tier: Tier | 0;
	readonly uses: ReadonlyMap<TechniqueId, number>;
	readonly steps: number;
}

const TIER_OF = new Map(TECHNIQUES.map((t) => [t.id, t.tier]));

/** Solves from nothing known (or from `start`) as far as the techniques go */
export function solveLogically(puzzle: NonogramPuzzle, maxTier: Tier = 3, allowed?: ReadonlySet<TechniqueId>, start?: readonly CellState[]): SolveResult {
	const cells: CellState[] = start ? [...start] : new Array<CellState>(puzzle.width * puzzle.height).fill(UNKNOWN);
	const uses = new Map<TechniqueId, number>();
	let tier: Tier | 0 = 0;
	let steps = 0;
	for (let step = findStep(puzzle, cells, maxTier, allowed); step; step = findStep(puzzle, cells, maxTier, allowed)) {
		applyStep(cells, step);
		uses.set(step.technique, (uses.get(step.technique) ?? 0) + 1);
		tier = Math.max(tier, TIER_OF.get(step.technique)!) as Tier;
		steps++;
	}
	return { solved: !cells.includes(UNKNOWN), cells, tier, uses, steps };
}

/** Whether a step agrees with the solution (for tests and checks) */
export function isSound(step: Step, puzzle: NonogramPuzzle): boolean {
	return step.fill.every((c) => puzzle.solution[c]) && step.empty.every((c) => !puzzle.solution[c]);
}
