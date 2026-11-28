/**
 * Solving Mines like a person, from the open cells' numbers: a number whose mines are all found
 * clears the rest of its neighbours; a number with just enough hidden neighbours makes them all
 * mines; two numbers sharing neighbours tell about the cells only one of them sees. Grades and
 * generates puzzles, and gives hints.
 */
import { around, cellName, type MinesPuzzle } from './puzzle';

export type Rule = 'all-found' | 'all-mines' | 'pair';

export interface Step {
	readonly rule: Rule;
	/** The numbers it reasons from */
	readonly from: readonly number[];
	readonly safe: readonly number[];
	readonly mines: readonly number[];
	readonly explanation: string;
}

const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

/**
 * The first step that decides something new, from what's open (`open`) and the mines known
 * (`known`); `rules` limits which are used. Null if none.
 */
export function findStep(p: MinesPuzzle, open: readonly boolean[], known: readonly boolean[], rules: ReadonlySet<Rule> = ALL_RULES): Step | null {
	const unknown = (c: number) => !open[c] && !known[c];
	const facts: { cell: number; cells: number[]; mines: number }[] = [];
	for (let c = 0; c < open.length; c++) {
		// (a 0 counts too: a flag in an opening can leave cells beside it hidden)
		if (!open[c]) continue;
		const cells = around(p, c).filter(unknown);
		if (!cells.length) continue;
		const mines = p.count[c]! - around(p, c).filter((n) => known[n]).length;
		facts.push({ cell: c, cells, mines });
	}
	for (const f of facts) {
		const n = cellName(p, f.cell);
		if (f.mines === 0 && rules.has('all-found')) {
			const why = p.count[f.cell] === 0 ? `The 0 at ${n} has no mine around it` : `The ${p.count[f.cell]} at ${n} already has all its mines flagged (or found)`;
			return { rule: 'all-found', from: [f.cell], safe: f.cells, mines: [], explanation: `${why}: its other hidden neighbours are safe.` };
		}
		if (f.mines === f.cells.length && rules.has('all-mines')) {
			return {
				rule: 'all-mines',
				from: [f.cell],
				safe: [],
				mines: f.cells,
				explanation: `The ${p.count[f.cell]} at ${n} needs ${plural(f.mines, 'more mine')} and has exactly ${plural(f.cells.length, 'hidden neighbour')}: ${f.cells.length === 1 ? 'it is a mine' : 'all are mines'}.`,
			};
		}
	}
	if (!rules.has('pair')) return null;
	for (const a of facts) {
		for (const b of facts) {
			if (a === b || Math.abs((a.cell % p.width) - (b.cell % p.width)) > 2 || Math.abs(Math.floor(a.cell / p.width) - Math.floor(b.cell / p.width)) > 2) continue;
			const shared = a.cells.filter((c) => b.cells.includes(c));
			if (!shared.length) continue;
			const onlyA = a.cells.filter((c) => !shared.includes(c));
			const onlyB = b.cells.filter((c) => !shared.includes(c));
			// b's mines outside the shared cells: at least b.mines minus what the shared cells can hold (no more than a's)
			const sharedMax = Math.min(shared.length, a.mines);
			if (onlyB.length && b.mines - sharedMax === onlyB.length) {
				const inShared = b.mines - onlyB.length;
				const safe = a.mines - inShared === 0 ? onlyA : [];
				return {
					rule: 'pair',
					from: [a.cell, b.cell],
					safe,
					mines: onlyB,
					explanation: `The ${p.count[a.cell]} at ${cellName(p, a.cell)} has at most ${plural(sharedMax, 'mine')} among the cells it shares with the ${p.count[b.cell]} at ${cellName(p, b.cell)}, so the ${p.count[b.cell]}'s other ${plural(onlyB.length, 'hidden cell')} ${onlyB.length === 1 ? 'is a mine' : 'are all mines'}${safe.length ? `, and the ${p.count[a.cell]}'s own others are safe` : ''}.`,
				};
			}
			// all of a's remaining mines must lie in the shared cells: b's other cells are safe
			if (onlyB.length && !onlyA.length && a.mines === b.mines) {
				return {
					rule: 'pair',
					from: [a.cell, b.cell],
					safe: onlyB,
					mines: [],
					explanation: `All hidden neighbours of the ${p.count[a.cell]} at ${cellName(p, a.cell)} are also next to the ${p.count[b.cell]} at ${cellName(p, b.cell)}, and both need ${plural(a.mines, 'more mine')}: those mines are the ${p.count[b.cell]}'s too, so its other hidden cells are safe.`,
				};
			}
		}
	}
	return null;
}

export const ALL_RULES: ReadonlySet<Rule> = new Set(['all-found', 'all-mines', 'pair']);

/** Opens a cell (and, from a 0, its neighbours, on and on), never those `skip` says (flags) */
export function flood(p: MinesPuzzle, open: boolean[], cell: number, skip?: (c: number) => boolean): void {
	const stack = [cell];
	while (stack.length) {
		const c = stack.pop()!;
		if (open[c] || p.mine[c] || skip?.(c)) continue;
		open[c] = true;
		if (p.count[c] === 0) for (const n of around(p, c)) if (!open[n]) stack.push(n);
	}
}

export interface SolveResult {
	readonly solved: boolean;
	readonly steps: number;
	readonly pairs: number;
}

/** Solves from the opening as far as the rules go */
export function solveLogically(p: MinesPuzzle, rules: ReadonlySet<Rule> = ALL_RULES): SolveResult {
	const open = p.mine.map(() => false);
	const known = p.mine.map(() => false);
	flood(p, open, p.start);
	let steps = 0;
	let pairs = 0;
	for (let step = findStep(p, open, known, rules); step; step = findStep(p, open, known, rules)) {
		for (const c of step.safe) flood(p, open, c);
		for (const c of step.mines) known[c] = true;
		steps++;
		if (step.rule === 'pair') pairs++;
	}
	return { solved: p.mine.every((m, c) => m || open[c]), steps, pairs };
}
