/**
 * The data: the games played (in progress and finished), each game kind's settings, and the
 * tutorial lessons completed. Plain immutable objects; changes go through `edit.ts`, which keeps the
 * invariants.
 */
import { gameInfo, type GameKind, type Level } from '../games/catalog';
import { defaultValues, type SettingValues } from '../games/settings';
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
	/** Hints asked for */
	readonly hints: number;
	readonly started: UtcSeconds;
	/** When it was solved; null while in progress */
	readonly finished: UtcSeconds | null;
	readonly edited: UtcSeconds;
}

/** A game kind's settings, once changed from the defaults (the same on every synced device) */
export interface GameSettings {
	readonly kind: GameKind;
	/** Every setting the game declares (`GameInfo.settings`), each an allowed option */
	readonly values: SettingValues;
	readonly edited: UtcSeconds;
}

/** A tutorial lesson the player completed */
export interface Lesson {
	readonly kind: GameKind;
	/** One of the game's `GameInfo.lessons` */
	readonly lesson: string;
	readonly completed: UtcSeconds;
}

export interface CogitoData {
	/** At most one per kind, sorted by kind; a kind without one has the defaults */
	readonly settings: readonly GameSettings[];
	/** Sorted by `compareGames` */
	readonly games: readonly Game[];
	/** At most one per kind and lesson, sorted by `compareLessons` */
	readonly lessons: readonly Lesson[];
}

export const EMPTY_DATA: CogitoData = Object.freeze({ settings: Object.freeze([]), games: Object.freeze([]), lessons: Object.freeze([]) });

/** Hints are counted up to this */
export const MAX_COUNT = 1_000_000_000;

export function isCount(value: number): boolean {
	return Number.isInteger(value) && value >= 0 && value <= MAX_COUNT;
}

/** Oldest first, then by id */
export function compareGames(a: Game, b: Game): number {
	return a.started !== b.started ? a.started - b.started : compareIds(a.id, b.id);
}

export function compareSettings(a: GameSettings, b: GameSettings): number {
	return a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0;
}

export function lessonKey(l: Pick<Lesson, 'kind' | 'lesson'>): string {
	return `${l.kind}/${l.lesson}`;
}

export function compareLessons(a: Lesson, b: Lesson): number {
	const [x, y] = [lessonKey(a), lessonKey(b)];
	return x < y ? -1 : x > y ? 1 : 0;
}

/** The game being played of a kind (the latest unfinished one), if any */
export function currentGame(data: CogitoData, kind: GameKind): Game | undefined {
	return data.games.findLast((g) => g.kind === kind && g.finished === null);
}

/** A game kind's settings: the stored ones, else the defaults */
export function settingsOf(data: CogitoData, kind: GameKind): SettingValues {
	return data.settings.find((s) => s.kind === kind)?.values ?? defaultValues(gameInfo(kind).settings);
}

export function isLessonDone(data: CogitoData, kind: GameKind, lesson: string): boolean {
	return data.lessons.some((l) => l.kind === kind && l.lesson === lesson);
}
