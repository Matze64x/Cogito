import { gameInfo } from '../../src/games/catalog';
/**
 * Test data: fixed puzzles, games that carry a readable name (for sync and merge scenarios), and
 * seeded random data and edits (for property tests).
 */
import { addGame, completeLesson, deleteGame, EMPTY_DATA, setPreferences, setSetting, updateGame, type CogitoData, type Game, type Id, type UtcSeconds } from '../../src/core';
import { generateKiller, generateSudoku } from '../../src/games/sudoku/generator';
import { emptyProgress, enterDigit, parseProgress, serializeProgress, sudokuSettingDefs } from '../../src/games/sudoku/progress';
import { parsePuzzle, serializePuzzle } from '../../src/games/sudoku/puzzle';
import { Random } from '../../src/games/random';
import type { Digit } from '../../src/games/sudoku/geometry';

export const SUDOKU = serializePuzzle(generateSudoku(1, new Random(1)).puzzle);
export const KILLER = serializePuzzle(generateKiller(1, new Random(2)).puzzle);
export const START = serializeProgress(emptyProgress());

// A game's "name" (for readable scenarios) is kept in its hint count: each name gets a number
const names: string[] = [];
function code(name: string): number {
	let i = names.indexOf(name);
	if (i === -1) i = names.push(name) - 1;
	return i + 1;
}

export function nameOf(game: Game): string {
	return names[game.hints - 1] ?? `#${game.hints}`;
}

export function addNamed(data: CogitoData, name: string, now: UtcSeconds): CogitoData {
	const added = addGame(data, { kind: 'sudoku', level: 4, puzzle: SUDOKU, progress: START }, now);
	return updateGame(added.data, added.id, { hints: code(name) }, now);
}

export function rename(data: CogitoData, id: Id, name: string, now: UtcSeconds): CogitoData {
	return updateGame(data, id, { hints: code(name) }, now);
}

export function findNamed(data: CogitoData, name: string): Game {
	return data.games.find((g) => nameOf(g) === name)!;
}

/** A move in a game: a random digit into a random cell */
function randomMove(game: Game, random: Random): string {
	const puzzle = parsePuzzle(game.puzzle)!;
	const progress = parseProgress(game.progress, puzzle)!;
	const cell = random.int(81);
	return serializeProgress(enterDigit(puzzle, progress, cell, (random.int(9) + 1) as Digit, 'assisted'));
}

/** Seeded random data: a few games in various states */
export function randomData(seed: number): CogitoData {
	const random = new Random(seed);
	let data = EMPTY_DATA;
	const count = random.int(5);
	for (let i = 0; i < count; i++) data = randomEdit(data, seed * 100 + i);
	return data;
}

/** A seeded random change: add, play, finish or delete a game, change a setting, complete a lesson */
export function randomEdit(data: CogitoData, seed: number): CogitoData {
	const random = new Random(seed);
	const now = (1_800_000_000 + random.int(1000)) as UtcSeconds;
	const r = random.next();
	const game = data.games.length ? random.pick(data.games) : null;
	if (!game || r < 0.25) return addGame(data, randomNew(random), now).data;
	if (r < 0.6) return updateGame(data, game.id, { progress: randomMove(game, random), played: random.int(121) }, now);
	if (r < 0.7) return updateGame(data, game.id, { finished: now, hints: game.hints + random.int(2) }, now);
	if (r < 0.82) return deleteGame(data, game.id);
	const kind = random.pick(['sudoku', 'killer'] as const);
	if (r < 0.92) {
		const def = random.pick(sudokuSettingDefs(kind === 'killer'));
		return setSetting(data, kind, def.key, random.pick(def.options).value, now);
	}
	if (r < 0.96) return completeLesson(data, kind, random.pick(['hidden-single', 'naked-single', 'pointing', 'x-wing']), now);
	return setPreferences(data, { dayStart: random.pick([0, 120, 240]), weekStart: random.pick([1, 7] as const) }, now);
}

function randomNew(random: Random) {
	const killer = random.next() < 0.5;
	return { kind: killer ? ('killer' as const) : ('sudoku' as const), level: random.pick(gameInfo(killer ? 'killer' : 'sudoku').levels), puzzle: killer ? KILLER : SUDOKU, progress: START };
}
