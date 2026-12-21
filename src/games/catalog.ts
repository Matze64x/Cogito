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
import { generateLights, LIGHTS_LEVELS } from './lights/generator';
import { emptyProgress as emptyLightsProgress, parseProgress as parseLightsProgress, serializeProgress as serializeLightsProgress } from './lights/progress';
import { parsePuzzle as parseLights, serializePuzzle as serializeLights } from './lights/puzzle';
import { generatePairs, PAIRS_LEVELS } from './pairs/generator';
import { emptyProgress as emptyPairsProgress, parseProgress as parsePairsProgress, serializeProgress as serializePairsProgress } from './pairs/progress';
import { parsePuzzle as parsePairs, serializePuzzle as serializePairs } from './pairs/puzzle';
import { generateStacks, STACKS_LEVELS } from './stacks/generator';
import { emptyProgress as emptyStacksProgress, parseProgress as parseStacksProgress, serializeProgress as serializeStacksProgress } from './stacks/progress';
import { parsePuzzle as parseStacks, serializePuzzle as serializeStacks } from './stacks/puzzle';
import { FORKS_LEVELS, generateForks } from './forks/generator';
import { emptyProgress as emptyForksProgress, parseProgress as parseForksProgress, serializeProgress as serializeForksProgress } from './forks/progress';
import { parsePuzzle as parseForks, serializePuzzle as serializeForks } from './forks/puzzle';

export type GameKind = 'sudoku' | 'killer' | 'nonogram' | 'links' | 'trail' | 'slide' | 'bridges' | 'mines' | 'lights' | 'pairs' | 'stacks' | 'forks';

export interface GameInfo {
	readonly kind: GameKind;
	readonly name: string;
	/** One line for the menu */
	readonly tagline: string;
	/**
	 * The levels it offers, ascending: each is the points solving such a puzzle is worth, about its
	 * minutes (hints don't change it); the n-th is its generator's difficulty rank n
	 */
	readonly levels: readonly Level[];
	/** What the player can set for this game (on its screen) */
	readonly settings: readonly SettingDef[];
	/** The tutorial's lessons, in order (ids, e.g. a technique's) */
	readonly lessons: readonly string[];
	isValidPuzzle(text: string): boolean;
	isValidProgress(text: string, puzzle: string): boolean;
	/** A new puzzle (text form) and its starting progress; slow (up to seconds): run it in a worker */
	generate(level: Level, seed: number): { puzzle: string; progress: string };
	/** The starting progress of a (valid) puzzle: to play it again */
	startProgress(puzzle: string): string;
	/** The puzzle Play again gives (default: the same; Pairs shuffles its cards anew, or it'd be a test of short-term memory only) */
	again?(puzzle: string, seed: number): string;
}

/**
 * The points per difficulty rank, game by game: estimated minutes for a fair player on a phone
 * (user 2026-11-29: 1 point ≈ 1 minute; a 1-point Sudoku was far more work than a 1-point Slide).
 * Tune here; stored games keep the points they were made with (the data accepts any points value).
 */
const POINTS: Readonly<Record<GameKind, readonly Level[]>> = {
	sudoku: [4, 6, 10, 15, 20, 25, 35, 45],
	killer: [5, 8, 12, 18, 25, 30, 40, 50],
	nonogram: [1, 3, 5, 6, 8, 10, 15, 20],
	links: [1, 2, 3, 4, 5],
	trail: [1, 2, 3, 5, 8],
	slide: [1, 2, 4, 6, 10],
	bridges: [2, 3, 5, 7, 10],
	mines: [1, 2, 3, 4, 6],
	lights: [1, 2, 3, 5, 8],
	pairs: [1, 2, 3, 4, 6],
	stacks: [1, 2, 3, 4, 6, 8, 10],
	forks: [1, 2, 3, 4, 5],
};

/** A game's points by rank, checked against its generator's ranks */
function pointsFor(kind: GameKind, ranks: readonly number[]): readonly Level[] {
	const points = POINTS[kind];
	if (points.length !== ranks.length) throw new Error(`${kind}: ${points.length} point values for ${ranks.length} difficulty ranks`);
	return points;
}

/** The difficulty rank (1, 2, …) of one of a game's levels */
export function rankOf(levels: readonly Level[], level: Level): number {
	const rank = levels.indexOf(level) + 1;
	if (!rank) throw new Error(`No such level: ${level}`);
	return rank;
}

function sudokuFamily(kind: GameKind, name: string, tagline: string, killer: boolean): GameInfo {
	return {
		kind,
		name,
		tagline,
		levels: POINTS[kind],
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
		startProgress: () => serializeProgress(emptyProgress()),
		generate: (level, seed) => {
			const random = new Random(seed);
			const rank = rankOf(POINTS[kind], level);
			const { puzzle } = killer ? generateKiller(rank, random) : generateSudoku(rank, random);
			return { puzzle: serializePuzzle(puzzle), progress: serializeProgress(emptyProgress()) };
		},
	};
}

const NONOGRAM: GameInfo = {
	kind: 'nonogram',
	name: 'Nonogram',
	tagline: 'Fill the cells the numbers describe, line by line: a picture appears.',
	levels: pointsFor('nonogram', NONOGRAM_LEVELS),
	settings: NONOGRAM_SETTINGS,
	lessons: NONOGRAM_LESSONS,
	isValidPuzzle: (text) => parseNonogram(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseNonogram(puzzle);
		return p !== null && parseNonogramProgress(text, p) !== null;
	},
	startProgress: (puzzle) => serializeNonogramProgress(emptyNonogramProgress(parseNonogram(puzzle)!)),
	generate: (level, seed) => {
		const { puzzle } = generateNonogram(rankOf(POINTS.nonogram, level), new Random(seed));
		return { puzzle: serializeNonogram(puzzle), progress: serializeNonogramProgress(emptyNonogramProgress(puzzle)) };
	},
};

const LINKS: GameInfo = {
	kind: 'links',
	name: 'Links',
	tagline: 'Connect the pairs of dots so the lines fill every cell.',
	levels: pointsFor('links', LINKS_LEVELS),
	settings: LINKS_SETTINGS,
	lessons: [],
	isValidPuzzle: (text) => parseLinks(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseLinks(puzzle);
		return p !== null && parseLinksProgress(text, p) !== null;
	},
	startProgress: (puzzle) => serializeLinksProgress(emptyLinksProgress(parseLinks(puzzle)!)),
	generate: (level, seed) => {
		const puzzle = generateLinks(rankOf(POINTS.links, level), new Random(seed));
		return { puzzle: serializeLinks(puzzle), progress: serializeLinksProgress(emptyLinksProgress(puzzle)) };
	},
};

const TRAIL: GameInfo = {
	kind: 'trail',
	name: 'Trail',
	tagline: 'One line through the maze, from dot to dot, through every cell.',
	levels: pointsFor('trail', TRAIL_LEVELS),
	settings: LINKS_SETTINGS,
	lessons: [],
	isValidPuzzle: (text) => parseTrail(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseTrail(puzzle);
		return p !== null && parseLinksProgress(text, p) !== null;
	},
	startProgress: (puzzle) => serializeLinksProgress(emptyLinksProgress(parseTrail(puzzle)!)),
	generate: (level, seed) => {
		const puzzle = generateTrail(rankOf(POINTS.trail, level), new Random(seed));
		return { puzzle: serializeTrail(puzzle), progress: serializeLinksProgress(emptyLinksProgress(puzzle)) };
	},
};

const SLIDE: GameInfo = {
	kind: 'slide',
	name: 'Slide',
	tagline: 'Slide the blocks out of the way until the marked one gets out.',
	levels: pointsFor('slide', SLIDE_LEVELS),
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
	startProgress: (puzzle) => serializeSlideProgress(emptySlideProgress(parseSlide(puzzle)!)),
	generate: (level, seed) => {
		const puzzle = generateSlide(rankOf(POINTS.slide, level), new Random(seed));
		return { puzzle: serializeSlide(puzzle), progress: serializeSlideProgress(emptySlideProgress(puzzle)) };
	},
};

const BRIDGES: GameInfo = {
	kind: 'bridges',
	name: 'Bridges',
	tagline: 'Join the islands with bridges: as many at each as its number, all in one group.',
	levels: pointsFor('bridges', BRIDGES_LEVELS),
	settings: [],
	lessons: [],
	isValidPuzzle: (text) => parseBridges(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseBridges(puzzle);
		return p !== null && parseBridgesProgress(text, p) !== null;
	},
	startProgress: (puzzle) => serializeBridgesProgress(emptyBridgesProgress(parseBridges(puzzle)!)),
	generate: (level, seed) => {
		const puzzle = generateBridges(rankOf(POINTS.bridges, level), new Random(seed));
		return { puzzle: serializeBridges(puzzle), progress: serializeBridgesProgress(emptyBridgesProgress(puzzle)) };
	},
};

const MINES: GameInfo = {
	kind: 'mines',
	name: 'Mines',
	tagline: 'Open every cell that isn’t a mine: the numbers tell, no guessing needed.',
	levels: pointsFor('mines', MINES_LEVELS),
	settings: [],
	lessons: [],
	isValidPuzzle: (text) => parseMines(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseMines(puzzle);
		return p !== null && parseMinesProgress(text, p) !== null;
	},
	startProgress: (puzzle) => serializeMinesProgress(emptyMinesProgress(parseMines(puzzle)!)),
	generate: (level, seed) => {
		const puzzle = generateMines(rankOf(POINTS.mines, level), new Random(seed));
		return { puzzle: serializeMines(puzzle), progress: serializeMinesProgress(emptyMinesProgress(puzzle)) };
	},
};

const LIGHTS: GameInfo = {
	kind: 'lights',
	name: 'Lights',
	tagline: 'Each tap switches a light and its neighbors: turn them all on.',
	levels: pointsFor('lights', LIGHTS_LEVELS),
	settings: [],
	lessons: [],
	isValidPuzzle: (text) => parseLights(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseLights(puzzle);
		return p !== null && parseLightsProgress(text, p) !== null;
	},
	startProgress: (puzzle) => serializeLightsProgress(emptyLightsProgress(parseLights(puzzle)!)),
	generate: (level, seed) => {
		const puzzle = generateLights(rankOf(POINTS.lights, level), new Random(seed));
		return { puzzle: serializeLights(puzzle), progress: serializeLightsProgress(emptyLightsProgress(puzzle)) };
	},
};

const PAIRS: GameInfo = {
	kind: 'pairs',
	name: 'Pairs',
	tagline: 'Turn two cards at a time and remember where things are: find every pair.',
	levels: pointsFor('pairs', PAIRS_LEVELS),
	settings: [],
	lessons: [],
	isValidPuzzle: (text) => parsePairs(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parsePairs(puzzle);
		return p !== null && parsePairsProgress(text, p) !== null;
	},
	startProgress: (puzzle) => serializePairsProgress(emptyPairsProgress(parsePairs(puzzle)!)),
	again: (puzzle, seed) => {
		const p = parsePairs(puzzle)!;
		return serializePairs({ ...p, cards: new Random(seed).shuffle([...p.cards]) });
	},
	generate: (level, seed) => {
		const puzzle = generatePairs(rankOf(POINTS.pairs, level), new Random(seed));
		return { puzzle: serializePairs(puzzle), progress: serializePairsProgress(emptyPairsProgress(puzzle)) };
	},
};

const STACKS: GameInfo = {
	kind: 'stacks',
	name: 'Stacks',
	tagline: 'Move the blocks from stack to stack until each holds one color.',
	levels: pointsFor('stacks', STACKS_LEVELS),
	settings: [],
	lessons: [],
	isValidPuzzle: (text) => parseStacks(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseStacks(puzzle);
		return p !== null && parseStacksProgress(text, p) !== null;
	},
	startProgress: (puzzle) => serializeStacksProgress(emptyStacksProgress(parseStacks(puzzle)!)),
	generate: (level, seed) => {
		const puzzle = generateStacks(rankOf(POINTS.stacks, level), new Random(seed));
		return { puzzle: serializeStacks(puzzle), progress: serializeStacksProgress(emptyStacksProgress(puzzle)) };
	},
};

const FORKS: GameInfo = {
	kind: 'forks',
	name: 'Forks',
	tagline: 'Quick decisions: steer your swarm through the best gates and past the groups, against the clock.',
	levels: pointsFor('forks', FORKS_LEVELS),
	settings: [],
	lessons: [],
	isValidPuzzle: (text) => parseForks(text) !== null,
	isValidProgress: (text, puzzle) => {
		const p = parseForks(puzzle);
		return p !== null && parseForksProgress(text, p) !== null;
	},
	startProgress: () => serializeForksProgress(emptyForksProgress()),
	generate: (level, seed) => {
		const puzzle = generateForks(rankOf(POINTS.forks, level), new Random(seed));
		return { puzzle: serializeForks(puzzle), progress: serializeForksProgress(emptyForksProgress()) };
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
	LIGHTS,
	PAIRS,
	STACKS,
	FORKS,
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

/** How far off a random game's points may be from those asked for (a factor either way) */
const RANDOM_SPREAD = 1.3;

/**
 * A game worth about `level` points, picked at random: each game at its level nearest to that, if
 * within `RANDOM_SPREAD` (so 7 points can be a 7-point Bridges, a 6-point Sudoku or an 8-point
 * Trail); null if none is that close
 */
export function randomChoice(level: Level, random: () => number = Math.random): Choice | null {
	const fitting = GAMES.flatMap((g) => {
		const nearest = g.levels.reduce((a, b) => (Math.abs(Math.log(b / level)) < Math.abs(Math.log(a / level)) ? b : a));
		return Math.max(nearest / level, level / nearest) <= RANDOM_SPREAD ? [{ kind: g.kind, level: nearest }] : [];
	});
	return fitting.length ? fitting[Math.floor(random() * fitting.length)]! : null;
}

export function isGameKind(value: string): value is GameKind {
	return (GAME_KINDS as readonly string[]).includes(value);
}

export { type Level } from './levels';
