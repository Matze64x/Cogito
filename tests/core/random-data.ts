/**
 * Test data: fixed puzzles, games that carry a readable name (for sync and merge scenarios), and
 * seeded random data and edits (for property tests).
 */
import { addGame, deleteGame, EMPTY_DATA, setPreferences, updateGame, type CogitoData, type Game, type Id, type UtcSeconds } from '../../src/core';
import { generateKiller, generateSudoku } from '../../src/games/sudoku/generator';
import { emptyProgress, enterDigit, parseProgress, serializeProgress } from '../../src/games/sudoku/progress';
import { parsePuzzle, serializePuzzle } from '../../src/games/sudoku/puzzle';
import { Random } from '../../src/games/sudoku/random';
import type { Digit } from '../../src/games/sudoku/geometry';

export const SUDOKU = serializePuzzle(generateSudoku('easy', new Random(1)).puzzle);
export const KILLER = serializePuzzle(generateKiller('easy', new Random(2)).puzzle);
export const START = serializeProgress(emptyProgress());

// A game's "name" (for readable scenarios) is kept in its `elapsed` seconds: each name gets a number
const names: string[] = [];
function code(name: string): number {
	let i = names.indexOf(name);
	if (i === -1) i = names.push(name) - 1;
	return i + 1;
}

export function nameOf(game: Game): string {
	return names[game.elapsed - 1] ?? `#${game.elapsed}`;
}

export function addNamed(data: CogitoData, name: string, now: UtcSeconds): CogitoData {
	const added = addGame(data, { kind: 'sudoku', level: 'easy', puzzle: SUDOKU, progress: START }, now);
	return updateGame(added.data, added.id, { elapsed: code(name) }, now);
}

export function rename(data: CogitoData, id: Id, name: string, now: UtcSeconds): CogitoData {
	return updateGame(data, id, { elapsed: code(name) }, now);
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

/** A seeded random change: add, play, finish or delete a game, or change a preference */
export function randomEdit(data: CogitoData, seed: number): CogitoData {
	const random = new Random(seed);
	const now = (1_800_000_000 + random.int(1000)) as UtcSeconds;
	const r = random.next();
	const game = data.games.length ? random.pick(data.games) : null;
	if (!game || r < 0.25) return addGame(data, randomNew(random), now).data;
	if (r < 0.65) return updateGame(data, game.id, { progress: randomMove(game, random), elapsed: game.elapsed + random.int(60) }, now);
	if (r < 0.75) return updateGame(data, game.id, { finished: now, hints: game.hints + random.int(2) }, now);
	if (r < 0.9) return deleteGame(data, game.id);
	return setPreferences(data, { mistakes: random.pick(['off', 'conflicts', 'solution'] as const), notes: random.pick(['manual', 'assisted', 'automatic'] as const) }, now);
}

function randomNew(random: Random) {
	const killer = random.next() < 0.5;
	return { kind: killer ? ('killer' as const) : ('sudoku' as const), level: random.pick(['easy', 'medium', 'hard', 'expert'] as const), puzzle: killer ? KILLER : SUDOKU, progress: START };
}
