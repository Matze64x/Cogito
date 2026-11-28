/**
 * The games the app offers. Each kind says how its puzzles and progress are stored (as text; the
 * data file checks them through `isValidPuzzle` / `isValidProgress`), so the data model stays the
 * same for every game. Adding a game: a kind here, its engine under `src/games/<name>/`, its view
 * under `src/lib/<name>/`, a case in `App.svelte`.
 */
import type { Level } from './levels';
import { generateKiller, generateSudoku } from './sudoku/generator';
import { emptyProgress, parseProgress, serializeProgress, sudokuSettingDefs } from './sudoku/progress';
import { isKiller, parsePuzzle, serializePuzzle } from './sudoku/puzzle';
import { Random } from './random';
import { techniquesFor } from './sudoku/techniques';
import type { SettingDef } from './settings';
import { generateNonogram, NONOGRAM_LEVELS } from './nonogram/generator';
import { LESSON_IDS as NONOGRAM_LESSONS } from './nonogram/lessons';
import {
	emptyProgress as emptyNonogramProgress,
	NONOGRAM_SETTINGS,
	parseProgress as parseNonogramProgress,
	serializeProgress as serializeNonogramProgress,
} from './nonogram/progress';
import { parsePuzzle as parseNonogram, serializePuzzle as serializeNonogram } from './nonogram/puzzle';
import { generateLinks, LINKS_LEVELS } from './links/generator';
import { emptyProgress as emptyLinksProgress, LINKS_SETTINGS, parseProgress as parseLinksProgress, serializeProgress as serializeLinksProgress } from './links/progress';
import { parsePuzzle as parseLinks, parseTrail, serializePuzzle as serializeLinks, serializeTrail } from './links/puzzle';
import { generateTrail, TRAIL_LEVELS } from './links/trail';
import { generateSlide, SLIDE_LEVELS } from './slide/generator';
import { emptyProgress as emptySlideProgress, parseProgress as parseSlideProgress, serializeProgress as serializeSlideProgress } from './slide/progress';
import { isSolved as isSolvedSlide, parsePuzzle as parseSlide, serializePuzzle as serializeSlide } from './slide/puzzle';
import { BRIDGES_LEVELS, generateBridges } from './bridges/generator';
import { emptyProgress as emptyBridgesProgress, parseProgress as parseBridgesProgress, serializeProgress as serializeBridgesProgress } from './bridges/progress';
import { parsePuzzle as parseBridges, serializePuzzle as serializeBridges } from './bridges/puzzle';
import { generateMines, MINES_LEVELS } from './mines/generator';
import { emptyProgress as emptyMinesProgress, parseProgress as parseMinesProgress, serializeProgress as serializeMinesProgress } from './mines/progress';
import { parsePuzzle as parseMines, serializePuzzle as serializeMines } from './mines/puzzle';

export type GameKind = 'sudoku' | 'killer' | 'nonogram' | 'links' | 'trail' | 'slide' | 'bridges' | 'mines';

export interface GameInfo {
	readonly kind: GameKind;
	readonly name: string;
	/** One line for the menu */
	readonly tagline: string;
	/** The levels it offers, ascending: each is the points solving such a puzzle is worth (hints don't change it) */
	readonly levels: readonly Level[];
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
		levels: [1, 2, 3, 4, 5, 6, 7, 8],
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

const NONOGRAM: GameInfo = {
	kind: 'nonogram',
	name: 'Nonogram',
	tagline: 'Fill the cells the numbers describe, line by line: a picture appears.',
	levels: NONOGRAM_LEVELS,
	settings: NONOGRAM_SETTINGS,
	lessons: NONOGRAM_LESSONS,
	isValidPuzzle: (text) => parseNonogram(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseNonogram(puzzle);
		return p !== null && parseNonogramProgress(text, p) !== null;
	},
	generate: (level, seed) => {
		const { puzzle } = generateNonogram(level, new Random(seed));
		return { puzzle: serializeNonogram(puzzle), progress: serializeNonogramProgress(emptyNonogramProgress(puzzle)) };
	},
};

const LINKS: GameInfo = {
	kind: 'links',
	name: 'Links',
	tagline: 'Connect the pairs of dots so the lines fill every cell.',
	levels: LINKS_LEVELS,
	settings: LINKS_SETTINGS,
	lessons: [],
	isValidPuzzle: (text) => parseLinks(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseLinks(puzzle);
		return p !== null && parseLinksProgress(text, p) !== null;
	},
	generate: (level, seed) => {
		const puzzle = generateLinks(level, new Random(seed));
		return { puzzle: serializeLinks(puzzle), progress: serializeLinksProgress(emptyLinksProgress(puzzle)) };
	},
};

const TRAIL: GameInfo = {
	kind: 'trail',
	name: 'Trail',
	tagline: 'One line through the maze, from dot to dot, through every cell.',
	levels: TRAIL_LEVELS,
	settings: LINKS_SETTINGS,
	lessons: [],
	isValidPuzzle: (text) => parseTrail(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseTrail(puzzle);
		return p !== null && parseLinksProgress(text, p) !== null;
	},
	generate: (level, seed) => {
		const puzzle = generateTrail(level, new Random(seed));
		return { puzzle: serializeTrail(puzzle), progress: serializeLinksProgress(emptyLinksProgress(puzzle)) };
	},
};

const SLIDE: GameInfo = {
	kind: 'slide',
	name: 'Slide',
	tagline: 'Slide the blocks out of the way until the marked one gets out.',
	levels: SLIDE_LEVELS,
	settings: [],
	lessons: [],
	isValidPuzzle: (text) => {
		// (not one that starts solved: no move would be allowed, and it would never count as solved)
		const p = parseSlide(text);
		return p !== null && !isSolvedSlide(p, p.start);
	},
	isValidProgress: (text, puzzle) => {
		const p = parseSlide(puzzle);
		return p !== null && parseSlideProgress(text, p) !== null;
	},
	generate: (level, seed) => {
		const puzzle = generateSlide(level, new Random(seed));
		return { puzzle: serializeSlide(puzzle), progress: serializeSlideProgress(emptySlideProgress(puzzle)) };
	},
};

const BRIDGES: GameInfo = {
	kind: 'bridges',
	name: 'Bridges',
	tagline: 'Join the islands with bridges: as many at each as its number, all in one group.',
	levels: BRIDGES_LEVELS,
	settings: [],
	lessons: [],
	isValidPuzzle: (text) => parseBridges(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseBridges(puzzle);
		return p !== null && parseBridgesProgress(text, p) !== null;
	},
	generate: (level, seed) => {
		const puzzle = generateBridges(level, new Random(seed));
		return { puzzle: serializeBridges(puzzle), progress: serializeBridgesProgress(emptyBridgesProgress(puzzle)) };
	},
};

const MINES: GameInfo = {
	kind: 'mines',
	name: 'Mines',
	tagline: 'Open every cell that isn’t a mine: the numbers tell, no guessing needed.',
	levels: MINES_LEVELS,
	settings: [],
	lessons: [],
	isValidPuzzle: (text) => parseMines(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseMines(puzzle);
		return p !== null && parseMinesProgress(text, p) !== null;
	},
	generate: (level, seed) => {
		const puzzle = generateMines(level, new Random(seed));
		return { puzzle: serializeMines(puzzle), progress: serializeMinesProgress(emptyMinesProgress(puzzle)) };
	},
};

export const GAMES: readonly GameInfo[] = [
	sudokuFamily('sudoku', 'Sudoku', 'Every row, column and box holds 1 to 9 once.', false),
	sudokuFamily('killer', 'Killer Sudoku', 'Sudoku with cages: the digits in each must add up to its sum.', true),
	NONOGRAM,
	LINKS,
	TRAIL,
	SLIDE,
	BRIDGES,
	MINES,
];

export const GAME_KINDS: readonly GameKind[] = GAMES.map((g) => g.kind);

export function gameInfo(kind: GameKind): GameInfo {
	return GAMES.find((g) => g.kind === kind)!;
}

export interface Choice {
	readonly kind: GameKind;
	readonly level: Level;
}

/** Every game and level on offer */
export const CHOICES: readonly Choice[] = GAMES.flatMap((g) => g.levels.map((level) => ({ kind: g.kind, level })));

/** The levels some game offers, ascending (what a random game can be asked to be worth) */
export const ALL_LEVELS: readonly Level[] = [...new Set(CHOICES.map((c) => c.level))].sort((a, b) => a - b);

/** A game at `level`, picked at random among those that offer it (null if none does) */
export function randomChoice(level: Level, random: () => number = Math.random): Choice | null {
	const fitting = CHOICES.filter((c) => c.level === level);
	return fitting.length ? fitting[Math.floor(random() * fitting.length)]! : null;
}

export function isGameKind(value: string): value is GameKind {
	return (GAME_KINDS as readonly string[]).includes(value);
}

export { type Level } from './levels';
