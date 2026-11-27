/**
 * The data: the games played (in progress and finished) and the preferences shared by all synced
 * devices. Plain immutable objects; changes go through `edit.ts`, which keeps the invariants.
 */
import type { GameKind, Level } from '../games/catalog';
import type { NotesMode } from '../games/sudoku/progress';
import type { UtcSeconds } from './dates';
import { compareIds, type Id } from './ids';

export interface Game {
	readonly id: Id;
	readonly kind: GameKind;
	readonly level: Level;
	/** The puzzle in its game's text form (e.g. `games/sudoku/puzzle.ts`); never changes */
	readonly puzzle: string;
	/** The player's progress in its game's text form */
	readonly progress: string;
	/** Seconds played (paused while the game isn't shown) */
	readonly elapsed: number;
	/** Hints asked for */
	readonly hints: number;
	readonly started: UtcSeconds;
	/** When it was solved; null while in progress */
	readonly finished: UtcSeconds | null;
	readonly edited: UtcSeconds;
}

/**
 * Which mistakes are shown while playing:
 * - `off`: none (a hint still points them out)
 * - `conflicts`: digits that break a rule (twice in a house or cage, a cage over its sum)
 * - `solution`: every digit that isn't the solution's
 */
export type MistakeMode = 'off' | 'conflicts' | 'solution';
export const MISTAKE_MODES: readonly MistakeMode[] = ['off', 'conflicts', 'solution'];
export const NOTES_MODES: readonly NotesMode[] = ['manual', 'assisted', 'automatic'];

/** How the games behave; part of the data, so every synced device plays alike */
export interface Preferences {
	readonly mistakes: MistakeMode;
	readonly notes: NotesMode;
	/** The last change; null while never changed (the defaults) */
	readonly edited: UtcSeconds | null;
}

export const DEFAULT_PREFERENCES: Preferences = Object.freeze({ mistakes: 'conflicts', notes: 'assisted', edited: null });

export interface CogitoData {
	readonly preferences: Preferences;
	/** Sorted by `compareGames` */
	readonly games: readonly Game[];
}

export const EMPTY_DATA: CogitoData = Object.freeze({ preferences: DEFAULT_PREFERENCES, games: Object.freeze([]) });

/** Seconds and hints are counted up to this */
export const MAX_COUNT = 1_000_000_000;

export function isCount(value: number): boolean {
	return Number.isInteger(value) && value >= 0 && value <= MAX_COUNT;
}

/** Oldest first, then by id */
export function compareGames(a: Game, b: Game): number {
	return a.started !== b.started ? a.started - b.started : compareIds(a.id, b.id);
}

/** The game of a kind being played (the latest unfinished one), if any */
export function currentGame(data: CogitoData, kind: GameKind): Game | undefined {
	return data.games.findLast((g) => g.kind === kind && g.finished === null);
}

export type { NotesMode };
