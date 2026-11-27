/**
 * Difficulty levels, shared by all games (a game offers some or all of them, `GameInfo.levels`).
 * They are ids only: the app shows a level by the points it's worth (`levelPoints`).
 */
export type Level = 'easy' | 'medium' | 'hard' | 'expert';
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard', 'expert'];
