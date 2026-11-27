/**
 * The games the app offers. Each kind says how its puzzles and progress are stored (as text; the
 * data file checks them through `isValidPuzzle` / `isValidProgress`), so the data model stays the
 * same for every game. Adding a game: a kind here, its engine under `src/games/<name>/`, its view
 * under `src/lib/<name>/`, a case in `App.svelte`.
 */
import { LEVELS, type Level } from './levels';
import { generateKiller, generateSudoku } from './sudoku/generator';
import { emptyProgress, parseProgress, serializeProgress, sudokuSettingDefs } from './sudoku/progress';
import { isKiller, parsePuzzle, serializePuzzle } from './sudoku/puzzle';
import { Random } from './random';
import { techniquesFor } from './sudoku/techniques';
import type { SettingDef } from './settings';

export type GameKind = 'sudoku' | 'killer';

export interface GameInfo {
	readonly kind: GameKind;
	readonly name: string;
	/** One line for the menu */
	readonly tagline: string;
	readonly levels: readonly Level[];
	/** Points for solving a puzzle of each of its levels: how much training it counts as (hints don't change it) */
	readonly points: Readonly<Partial<Record<Level, number>>>;
	/** What the player can set for this game (on its screen) */
	readonly settings: readonly SettingDef[];
	/** The tutorial's lessons, in order (ids, e.g. a technique's) */
	readonly lessons: readonly string[];
	isValidPuzzle(text: string): boolean;
	isValidProgress(text: string, puzzle: string): boolean;
	/** A new puzzle (text form) and its starting progress; slow (up to seconds): run it in a worker */
	generate(level: Level, seed: number): { puzzle: string; progress: string };
}

function sudokuFamily(kind: GameKind, name: string, tagline: string, killer: boolean): GameInfo {
	return {
		kind,
		name,
		tagline,
		levels: LEVELS,
		points: { easy: 1, medium: 2, hard: 4, expert: 8 },
		settings: sudokuSettingDefs(killer),
		lessons: techniquesFor(killer).map((t) => t.id),
		isValidPuzzle: (text) => {
			const p = parsePuzzle(text);
			return p !== null && isKiller(p) === killer;
		},
		isValidProgress: (text, puzzle) => {
			const p = parsePuzzle(puzzle);
			return p !== null && parseProgress(text, p) !== null;
		},
		generate: (level, seed) => {
			const random = new Random(seed);
			const { puzzle } = killer ? generateKiller(level, random) : generateSudoku(level, random);
			return { puzzle: serializePuzzle(puzzle), progress: serializeProgress(emptyProgress()) };
		},
	};
}

export const GAMES: readonly GameInfo[] = [
	sudokuFamily('sudoku', 'Sudoku', 'Every row, column and box holds 1 to 9 once.', false),
	sudokuFamily('killer', 'Killer Sudoku', 'Sudoku with cages: the digits in each must add up to its sum.', true),
];

export const GAME_KINDS: readonly GameKind[] = GAMES.map((g) => g.kind);

export function gameInfo(kind: GameKind): GameInfo {
	return GAMES.find((g) => g.kind === kind)!;
}

/** What solving a puzzle of this game and level is worth (also how levels are shown: by their points) */
export function levelPoints(kind: GameKind, level: Level): number {
	return gameInfo(kind).points[level] ?? 0;
}

export interface Choice {
	readonly kind: GameKind;
	readonly level: Level;
}

/** Every game and level on offer */
export const CHOICES: readonly Choice[] = GAMES.flatMap((g) => g.levels.map((level) => ({ kind: g.kind, level })));

/** The different point values on offer, smallest first (what a random game can be asked to be worth) */
export const POINT_VALUES: readonly number[] = [...new Set(CHOICES.map((c) => levelPoints(c.kind, c.level)))].sort((a, b) => a - b);

/** A game and level, picked at random among those worth one of `points` (null if none is) */
export function randomChoice(points: readonly number[], random: () => number = Math.random): Choice | null {
	const fitting = CHOICES.filter((c) => points.includes(levelPoints(c.kind, c.level)));
	return fitting.length ? fitting[Math.floor(random() * fitting.length)]! : null;
}

export function isGameKind(value: string): value is GameKind {
	return (GAME_KINDS as readonly string[]).includes(value);
}

export { LEVELS, type Level } from './levels';
