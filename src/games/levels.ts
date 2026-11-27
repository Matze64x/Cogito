/**
 * A puzzle's difficulty is the points solving it is worth: 1 to 8, roughly how long it takes. Each
 * game offers the values it can make (`GameInfo.levels`: Sudoku all of them; a game could start
 * higher or skip some).
 */
export type Level = number;

export const MAX_LEVEL = 8;

export function isLevel(value: unknown): value is Level {
	return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_LEVEL;
}

/** (until 2026-11-28 levels were named; data from then is read as these points: drop this later) */
export const OLD_LEVEL_NAMES: Readonly<Record<string, Level>> = { easy: 1, medium: 2, hard: 4, expert: 8 };
