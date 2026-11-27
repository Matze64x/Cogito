/**
 * A logical step: what a technique found, what it changes, and how to explain it. Hints show a step
 * in stages: first the `nudge` (which technique, where to look), then the highlighted `cells` with
 * the `explanation`, and finally its result (placements and eliminations), which can be applied.
 */
import type { Cell, Digit, DigitSet } from './geometry';

export type TechniqueId =
	| 'full-house'
	| 'hidden-single'
	| 'naked-single'
	| 'cage-single'
	| 'cage-last-cell'
	| 'cage-combinations'
	| 'pointing'
	| 'claiming'
	| 'cage-lock'
	| 'rule-of-45'
	| 'naked-pair'
	| 'hidden-pair'
	| 'naked-triple'
	| 'hidden-triple'
	| 'rule-of-45-multi'
	| 'x-wing'
	| 'naked-quad'
	| 'hidden-quad'
	| 'swordfish'
	| 'xy-wing';

/** 1 easy … 4 expert: a puzzle's difficulty is the highest tier it needs */
export type Tier = 1 | 2 | 3 | 4;

export interface Placement {
	readonly cell: Cell;
	readonly digit: Digit;
}

export interface Elimination {
	readonly cell: Cell;
	readonly digits: DigitSet;
}

export interface Step {
	readonly technique: TechniqueId;
	readonly placements: readonly Placement[];
	readonly eliminations: readonly Elimination[];
	/** Stage 1: where to look and for what, without giving the answer away ("Look at box 5: where can 7 go?") */
	readonly nudge: string;
	/** Stage 2: the reasoning, naming the cells ("In box 5, 7 can only go in R5C4: …") */
	readonly explanation: string;
	/** The cells that make the pattern (highlighted from stage 2) */
	readonly cells: readonly Cell[];
	/** Cells whose digits the reasoning uses, e.g. the 7s that block a row (highlighted from stage 2) */
	readonly reasons: readonly Cell[];
	/** The houses (indices into `HOUSES`) the step is about */
	readonly houses: readonly number[];
	/** The cages (indices) the step is about */
	readonly cages: readonly number[];
	/** The digits the step is about */
	readonly digits: DigitSet;
}

/** A step without the parts a technique often leaves empty */
export function step(s: Partial<Step> & Pick<Step, 'technique' | 'nudge' | 'explanation'>): Step {
	return { placements: [], eliminations: [], cells: [], reasons: [], houses: [], cages: [], digits: 0, ...s };
}
