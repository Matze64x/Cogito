/**
 * Saving the game being played: each change with the time played since the one before, which
 * `updateGame` adds to the game's `seconds` (the statistics show how long levels take).
 *
 * No timer runs: only the moments of changes are compared. The clock starts when a game screen
 * appears (`PlayLayout`), the time while the app is hidden doesn't count, and a gap counts up to
 * `MAX_GAP` (a puzzle left open adds little). Parts of a second carry over to the next change.
 */
import { MAX_GAP, updateGame, type GameChanges, type Id } from '../core';
import type { Workspace } from './workspace.svelte';

/** When the time not yet given to a change started (null while the app is hidden) */
let since: number | null = performance.now();
/** Time before the app was hidden, not yet given to a change (ms) */
let banked = 0;
/** Milliseconds below a whole second, of `carryGame` */
let carry = 0;
let carryGame: Id | null = null;

if (typeof document !== 'undefined') {
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'hidden') {
			if (since !== null) banked += performance.now() - since;
			since = null;
		} else {
			since = performance.now();
		}
	});
}

/** A game screen appeared: the time from now until its first change counts */
export function startClock(): void {
	since = performance.now();
	banked = 0;
}

/** The whole seconds played on `id` since the last change (up to `MAX_GAP`), and restarts the clock */
function takeSeconds(id: Id): number {
	const now = performance.now();
	if (id !== carryGame) [carry, carryGame] = [0, id];
	const ms = Math.min(banked + (since === null ? 0 : now - since), MAX_GAP * 1000) + carry;
	since = since === null ? null : now;
	banked = 0;
	const seconds = Math.min(Math.floor(ms / 1000), MAX_GAP);
	carry = ms - seconds * 1000;
	return seconds;
}

/** Saves a change of the game being played (`finish`: it's solved now) with the time played since the last one */
export function savePlay(workspace: Workspace, id: Id, changes: Omit<GameChanges, 'finished' | 'played'>, finish: boolean): Promise<void> {
	const played = takeSeconds(id);
	return workspace.edit('Play', (d, t) => (d.games.some((g) => g.id === id) ? updateGame(d, id, { ...changes, played, ...(finish ? { finished: t } : {}) }, t) : d), { undoable: false });
}
