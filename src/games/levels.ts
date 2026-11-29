/**
 * A puzzle's level is the points solving it is worth: roughly the minutes it takes (user
 * 2026-11-29: 1 point ≈ 1 minute, the same across games). Each game offers its own values
 * (`GameInfo.levels`), one per step of difficulty its generator knows (its *rank*, 1, 2, …): a
 * quick game starts at 1 point, a Sudoku at 4.
 */
export type Level = number;

export const MAX_LEVEL = 60;

export function isLevel(value: unknown): value is Level {
	return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_LEVEL;
}

/** (until 2026-11-28 levels were named; format 3 data from then is read as these ranks: drop with format 3) */
export const OLD_LEVEL_NAMES: Readonly<Record<string, number>> = { easy: 1, medium: 2, hard: 4, expert: 8 };
