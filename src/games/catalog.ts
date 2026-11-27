/**
 * The games the app offers. Each kind says how its puzzles and progress are stored (as text; the
 * data file checks them through `isValidPuzzle` / `isValidProgress`), so the data model stays the
 * same for every game. Adding a game: a kind here, its engine under `src/games/<name>/`, its view
 * under `src/lib/<name>/`, a case in `App.svelte`.
 */
import { generateKiller, generateSudoku, LEVELS, type Level } from './sudoku/generator';
import { emptyProgress, parseProgress, serializeProgress, sudokuSettingDefs } from './sudoku/progress';
import { isKiller, parsePuzzle, serializePuzzle } from './sudoku/puzzle';
import { Random } from './sudoku/random';
import { techniquesFor } from './sudoku/techniques';
import type { SettingDef } from './settings';

export type GameKind = 'sudoku' | 'killer';

export interface GameInfo {
	readonly kind: GameKind;
	readonly name: string;
	/** One line for the menu */
	readonly tagline: string;
	readonly levels: readonly Level[];
	/** Points for solving a puzzle of each level: how much training it counts as (hints don't change it) */
	readonly points: Readonly<Record<Level, number>>;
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
	sudokuFamily('killer', 'Killer Sudoku', 'Sudoku without givens: cages must add up to their sums.', true),
];

export const GAME_KINDS: readonly GameKind[] = GAMES.map((g) => g.kind);

export function gameInfo(kind: GameKind): GameInfo {
	return GAMES.find((g) => g.kind === kind)!;
}

export function isGameKind(value: string): value is GameKind {
	return (GAME_KINDS as readonly string[]).includes(value);
}

export const LEVEL_NAMES: Readonly<Record<Level, string>> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };

export type { Level };
