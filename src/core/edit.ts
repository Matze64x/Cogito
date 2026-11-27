/**
 * Changes to the data, as pure functions (old data in, new data out). They keep the invariants the
 * file format and the merge rely on:
 * - new games get fresh random ids; games stay sorted (`compareGames`)
 * - `edited` is set on every change of a record, and only then; it never goes back (a device whose
 *   clock is behind still stamps its change as later than the version it changed)
 * - an operation that changes nothing returns the same `data` object
 * - invalid input throws `EditError` and changes nothing
 * `now` is passed in, so callers (and tests) control the timestamps.
 */
import { gameInfo, type GameKind, type Level } from '../games/catalog';
import type { UtcSeconds } from './dates';
import { newId, type Id } from './ids';
import { compareGames, isCount, type CogitoData, type Game, type Preferences } from './model';

export class EditError extends Error {}

/** A timestamp for a change of a record last edited at `previous`: now, but never earlier */
function stamp(now: UtcSeconds, previous: UtcSeconds | null): UtcSeconds {
	return previous !== null && previous >= now ? ((previous + 1) as UtcSeconds) : now;
}

export interface NewGame {
	readonly kind: GameKind;
	readonly level: Level;
	readonly puzzle: string;
	readonly progress: string;
}

/** Adds a game; returns the data and the new game's id */
export function addGame(data: CogitoData, game: NewGame, now: UtcSeconds): { data: CogitoData; id: Id } {
	const info = gameInfo(game.kind);
	if (!info.levels.includes(game.level)) throw new EditError(`Unknown level ${game.level}`);
	if (!info.isValidPuzzle(game.puzzle) || !info.isValidProgress(game.progress, game.puzzle)) throw new EditError('Invalid puzzle');
	const id = newId(new Set(data.games.map((g) => g.id)));
	const added: Game = { id, ...game, elapsed: 0, hints: 0, started: now, finished: null, edited: now };
	return { data: { ...data, games: [...data.games, added].sort(compareGames) }, id };
}

export type GameChanges = Partial<Pick<Game, 'progress' | 'elapsed' | 'hints' | 'finished'>>;

/** Changes a game's progress, time, hints or finish */
export function updateGame(data: CogitoData, id: Id, changes: GameChanges, now: UtcSeconds): CogitoData {
	const index = data.games.findIndex((g) => g.id === id);
	if (index === -1) throw new EditError('This game no longer exists.');
	const game = data.games[index]!;
	const next = { ...game, ...changes };
	if (next.progress === game.progress && next.elapsed === game.elapsed && next.hints === game.hints && next.finished === game.finished) return data;
	if (!isCount(next.elapsed) || !isCount(next.hints)) throw new EditError('Invalid count');
	if (!gameInfo(game.kind).isValidProgress(next.progress, game.puzzle)) throw new EditError('Invalid progress');
	const games = data.games.slice();
	games[index] = { ...next, edited: stamp(now, game.edited) };
	return { ...data, games };
}

export function deleteGame(data: CogitoData, id: Id): CogitoData {
	const games = data.games.filter((g) => g.id !== id);
	return games.length === data.games.length ? data : { ...data, games };
}

export function setPreferences(data: CogitoData, changes: Partial<Pick<Preferences, 'mistakes' | 'notes'>>, now: UtcSeconds): CogitoData {
	const p = data.preferences;
	const next = { ...p, ...changes };
	if (next.mistakes === p.mistakes && next.notes === p.notes) return data;
	return { ...data, preferences: { ...next, edited: stamp(now, p.edited) } };
}
