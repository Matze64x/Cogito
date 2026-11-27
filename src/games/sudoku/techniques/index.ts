/**
 * The techniques, easiest first: the solver and the hints always use the easiest one that finds
 * something, so a hint teaches the simplest way forward. A puzzle's difficulty is the highest tier
 * it needs (see `logic.ts`).
 */
import type { Grid } from '../grid';
import type { Step, TechniqueId, Tier } from '../step';
import { claiming, fish, hiddenSubset, nakedSubset, pointing, xyWing } from './basic';
import { cageCombinations, cageLastCell, cageLock, cageSingle, ruleOf45Multi, ruleOf45Single } from './cages';
import { fullHouse, hiddenSingle, nakedSingle } from './singles';

export interface Technique {
	readonly id: TechniqueId;
	readonly name: string;
	readonly tier: Tier;
	/** Only for Killer Sudoku (it needs cages) */
	readonly killerOnly: boolean;
	readonly find: (grid: Grid) => Step | null;
}

function technique(id: TechniqueId, name: string, tier: Tier, find: (grid: Grid) => Step | null, killerOnly = false): Technique {
	return { id, name, tier, killerOnly, find };
}

export const TECHNIQUES: readonly Technique[] = [
	technique('full-house', 'Full House', 1, fullHouse),
	technique('cage-single', 'One-Cell Cage', 1, cageSingle, true),
	technique('cage-last-cell', 'Last Cell of a Cage', 1, cageLastCell, true),
	technique('hidden-single', 'Hidden Single', 1, hiddenSingle),
	technique('naked-single', 'Naked Single', 1, nakedSingle),
	technique('cage-combinations', 'Cage Combinations', 1, cageCombinations, true),
	technique('pointing', 'Pointing', 2, pointing),
	technique('claiming', 'Claiming', 2, claiming),
	technique('cage-lock', 'Cage Lock', 2, cageLock, true),
	technique('rule-of-45', 'Rule of 45', 2, ruleOf45Single, true),
	technique('naked-pair', 'Naked Pair', 2, nakedSubset(2)),
	technique('hidden-pair', 'Hidden Pair', 3, hiddenSubset(2)),
	technique('naked-triple', 'Naked Triple', 3, nakedSubset(3)),
	technique('hidden-triple', 'Hidden Triple', 3, hiddenSubset(3)),
	technique('rule-of-45-multi', 'Rule of 45 over Several Houses', 3, ruleOf45Multi, true),
	technique('x-wing', 'X-Wing', 3, fish(2)),
	technique('naked-quad', 'Naked Quad', 4, nakedSubset(4)),
	technique('hidden-quad', 'Hidden Quad', 4, hiddenSubset(4)),
	technique('swordfish', 'Swordfish', 4, fish(3)),
	technique('xy-wing', 'XY-Wing', 4, xyWing),
];

const BY_ID = new Map(TECHNIQUES.map((t) => [t.id, t]));

export function techniqueById(id: TechniqueId): Technique {
	return BY_ID.get(id)!;
}

/** The techniques for a kind of puzzle, easiest first */
export function techniquesFor(killer: boolean): readonly Technique[] {
	return TECHNIQUES.filter((t) => killer || !t.killerOnly);
}
