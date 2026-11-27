/**
 * Reading and writing the data as text: the format of exported and backup files, and of the data
 * devices send each other when they sync.
 *
 * {
 * 	"version": 3,
 * 	"preferences": {"dayStart": 240, "weekStart": 1, "edited": "2026-11-27T09:00:00Z"},
 * 	"settings": [
 * 		{"kind": "killer", "values": {"mistakes": "off", "notes": "manual"}, "edited": "2026-11-27T10:00:00Z"}
 * 	],
 * 	"games": [
 * 		{"id": "…", "kind": "sudoku", "level": "easy", "puzzle": "…", "progress": "…", "hints": 1, "started": "2026-11-27T10:00:00Z", "finished": null, "edited": "2026-11-27T10:05:12Z"}
 * 	],
 * 	"lessons": [
 * 		{"kind": "sudoku", "lesson": "hidden-single", "completed": "2026-11-27T11:00:00Z"}
 * 	]
 * }
 *
 * One record per line, sorted, so the same data always gives the same text (also used to compare
 * data by hash when syncing) and files diff well. The parser accepts exactly what the edit
 * operations can produce, so loading never changes data by itself. A game's puzzle, progress,
 * settings and lessons are checked by its kind (`games/catalog.ts`).
 * Older versions are still read: 2 (no app preferences: the defaults) and 1 (also shared game
 * preferences, which become every Sudoku-family game's settings, and time played, dropped).
 */
import { GAMES, gameInfo, isGameKind, type GameKind, type Level } from '../games/catalog';
import { isValidValues } from '../games/settings';
import { formatTimestamp, MAX_YEAR, MIN_YEAR, parseTimestamp, type UtcSeconds } from './dates';
import { parseId, type Id } from './ids';
import {
	compareGames,
	compareLessons,
	compareSettings,
	DAY_STARTS,
	DEFAULT_PREFERENCES,
	isCount,
	isDayStart,
	isWeekStart,
	lessonKey,
	MAX_COUNT,
	type CogitoData,
	type Game,
	type GameSettings,
	type Lesson,
	type Preferences,
} from './model';

export const FORMAT_VERSION = 3;

export interface Issue {
	/** Location in the file, e.g. `games[3].elapsed` */
	readonly path: string;
	readonly message: string;
}

export type ParseResult =
	| { readonly ok: true; readonly data: CogitoData; readonly warnings: readonly Issue[] }
	| { readonly ok: false; readonly errors: readonly Issue[]; readonly warnings: readonly Issue[] };

const PREFERENCES_KEYS = ['dayStart', 'weekStart', 'edited'];
const SETTINGS_KEYS = ['kind', 'values', 'edited'];
const GAME_KEYS = ['id', 'kind', 'level', 'puzzle', 'progress', 'hints', 'started', 'finished', 'edited'];
const LESSON_KEYS = ['kind', 'lesson', 'completed'];
const V1_PREFERENCES_KEYS = ['mistakes', 'notes', 'edited'];
const TIMESTAMP_FORMAT = `timestamp (expected YYYY-MM-DDTHH:MM:SSZ, years ${MIN_YEAR}–${MAX_YEAR})`;

type JsonObject = { readonly [key: string]: unknown };

function isObject(value: unknown): value is JsonObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function join(path: string, key: string): string {
	return path ? `${path}.${key}` : key;
}

class Parser {
	readonly errors: Issue[] = [];
	readonly warnings: Issue[] = [];

	error(path: string, message: string): null {
		this.errors.push({ path, message });
		return null;
	}

	object(value: unknown, path: string, knownKeys: readonly string[]): JsonObject | null {
		if (!isObject(value)) return this.error(path, 'Must be an object');
		for (const key of Object.keys(value)) {
			if (!knownKeys.includes(key)) this.warnings.push({ path: join(path, key), message: 'Unknown key, it will be dropped on save' });
		}
		return value;
	}

	string(object: JsonObject, key: string, path: string): string | null {
		const value = object[key];
		if (typeof value === 'string') return value;
		return this.error(join(path, key), value === undefined ? 'Missing' : 'Must be a string');
	}

	count(object: JsonObject, key: string, path: string): number | null {
		const value = object[key];
		if (typeof value === 'number' && isCount(value)) return value;
		return this.error(join(path, key), value === undefined ? 'Missing' : `Must be a whole number from 0 to ${MAX_COUNT}`);
	}

	array(object: JsonObject, key: string, path: string): readonly unknown[] | null {
		const value = object[key];
		if (Array.isArray(value)) return value;
		return this.error(join(path, key), value === undefined ? 'Missing' : 'Must be an array');
	}

	timestamp(object: JsonObject, key: string, path: string): UtcSeconds | null {
		const text = this.string(object, key, path);
		if (text === null) return null;
		return parseTimestamp(text) ?? this.error(join(path, key), `Invalid ${TIMESTAMP_FORMAT}: "${text}"`);
	}

	preferences(value: unknown, path: string): Preferences | null {
		const object = this.object(value, path, PREFERENCES_KEYS);
		if (!object) return null;
		const { dayStart, weekStart } = object;
		const edited = object['edited'] === null ? null : this.timestamp(object, 'edited', path);
		if (!isDayStart(dayStart)) this.error(join(path, 'dayStart'), `Must be one of ${DAY_STARTS.join(', ')} (minutes after midnight)`);
		if (!isWeekStart(weekStart)) this.error(join(path, 'weekStart'), 'Must be 1 (Monday) or 7 (Sunday)');
		if (!isDayStart(dayStart) || !isWeekStart(weekStart) || (edited === null && object['edited'] !== null)) return null;
		if (edited === null && (dayStart !== DEFAULT_PREFERENCES.dayStart || weekStart !== DEFAULT_PREFERENCES.weekStart)) {
			return this.error(join(path, 'edited'), 'Must be a timestamp: the values aren’t the defaults');
		}
		return { dayStart, weekStart, edited };
	}

	kind(object: JsonObject, path: string): GameKind | null {
		const text = this.string(object, 'kind', path);
		if (text === null) return null;
		return isGameKind(text) ? text : this.error(join(path, 'kind'), `Unknown game "${text}" (written by a newer version of Cogito?)`);
	}

	settings(value: unknown, path: string, seen: Set<GameKind>): GameSettings | null {
		const object = this.object(value, path, SETTINGS_KEYS);
		if (!object) return null;
		const kind = this.kind(object, path);
		const values = object['values'];
		const edited = this.timestamp(object, 'edited', path);
		if (kind === null || edited === null) return null;
		if (seen.has(kind)) return this.error(join(path, 'kind'), `Second settings for ${kind}`);
		seen.add(kind);
		const defs = gameInfo(kind).settings;
		const valid = isObject(values) && Object.values(values).every((v) => typeof v === 'string') && isValidValues(defs, values as Record<string, string>);
		if (!valid) return this.error(join(path, 'values'), `Must set ${defs.map((d) => `${d.key} (${d.options.map((o) => o.value).join(', ')})`).join(' and ')}`);
		return { kind, values: values as Record<string, string>, edited };
	}

	lesson(value: unknown, path: string, seen: Set<string>): Lesson | null {
		const object = this.object(value, path, LESSON_KEYS);
		if (!object) return null;
		const kind = this.kind(object, path);
		const lesson = this.string(object, 'lesson', path);
		const completed = this.timestamp(object, 'completed', path);
		if (kind === null || lesson === null || completed === null) return null;
		if (!gameInfo(kind).lessons.includes(lesson)) return this.error(join(path, 'lesson'), `Unknown lesson "${lesson}"`);
		const key = lessonKey({ kind, lesson });
		if (seen.has(key)) return this.error(path, `Second entry for lesson ${key}`);
		seen.add(key);
		return { kind, lesson, completed };
	}

	/** Version 1's shared preferences, as settings for every game that has them */
	v1Preferences(value: unknown, path: string): GameSettings[] {
		const object = this.object(value, path, V1_PREFERENCES_KEYS);
		if (!object || object['edited'] === null) return [];
		const edited = this.timestamp(object, 'edited', path);
		if (edited === null) return [];
		const values = { mistakes: object['mistakes'], notes: object['notes'] };
		const result: GameSettings[] = [];
		for (const g of GAMES) {
			if (!isValidValues(g.settings, values as Record<string, string>)) continue;
			result.push({ kind: g.kind, values: values as Record<string, string>, edited });
		}
		if (!result.length) this.error(path, 'Invalid preferences');
		return result;
	}

	/** `version` 1 games also had `elapsed` (dropped) */
	game(value: unknown, path: string, seen: Set<Id>, version: number): Game | null {
		const object = this.object(value, path, version === 1 ? [...GAME_KEYS, 'elapsed'] : GAME_KEYS);
		if (!object) return null;
		const idText = this.string(object, 'id', path);
		const id = idText === null ? null : (parseId(idText) ?? this.error(join(path, 'id'), `Invalid id: "${idText}"`));
		const kind = this.kind(object, path);
		const levelText = this.string(object, 'level', path);
		const puzzle = this.string(object, 'puzzle', path);
		const progress = this.string(object, 'progress', path);
		const hints = this.count(object, 'hints', path);
		const started = this.timestamp(object, 'started', path);
		const finished = object['finished'] === null ? null : this.timestamp(object, 'finished', path);
		const edited = this.timestamp(object, 'edited', path);
		if (id !== null) {
			if (seen.has(id)) return this.error(join(path, 'id'), `Duplicate game id ${id}`);
			seen.add(id);
		}
		if (kind === null) return null;
		const info = gameInfo(kind);
		let level: Level | null = null;
		if (levelText !== null) level = (info.levels as readonly string[]).includes(levelText) ? (levelText as Level) : this.error(join(path, 'level'), `Must be one of ${info.levels.join(', ')}`);
		const validPuzzle = puzzle !== null && info.isValidPuzzle(puzzle);
		if (puzzle !== null && !validPuzzle) this.error(join(path, 'puzzle'), `Not a valid ${info.name} puzzle`);
		const validProgress = validPuzzle && progress !== null && info.isValidProgress(progress, puzzle);
		if (validPuzzle && progress !== null && !validProgress) this.error(join(path, 'progress'), 'Not valid progress for this puzzle');
		if (id === null || level === null || !validProgress || hints === null || started === null || edited === null) return null;
		if (finished === null && object['finished'] !== null) return null;
		return { id, kind, level, puzzle: puzzle!, progress: progress!, hints, started, finished, edited };
	}
}

/** Parses file content. Never throws for bad input: all problems are reported with their location. */
export function parseCogito(content: string): ParseResult {
	let root: unknown;
	try {
		// (a byte order mark, as some Windows editors write)
		root = JSON.parse(content.replace(/^﻿/, ''));
	} catch (e) {
		return { ok: false, errors: [{ path: '', message: `Not valid JSON: ${(e as Error).message}` }], warnings: [] };
	}
	const p = new Parser();
	const failed = (): ParseResult => ({ ok: false, errors: p.errors, warnings: p.warnings });
	if (!isObject(root)) {
		p.error('', 'The file must contain a JSON object');
		return failed();
	}
	const version = root['version'];
	if (version !== 1 && version !== 2 && version !== FORMAT_VERSION) {
		p.error(
			'version',
			typeof version === 'number' && Number.isInteger(version) && version > FORMAT_VERSION
				? `The file was written by a newer version of Cogito (format ${version}). Update the app (restart it) to open it.`
				: `Unsupported version ${JSON.stringify(version)}, expected ${FORMAT_VERSION}`,
		);
		return failed();
	}
	p.object(root, '', version === 1 ? ['version', 'preferences', 'games'] : version === 2 ? ['version', 'settings', 'games', 'lessons'] : ['version', 'preferences', 'settings', 'games', 'lessons']);
	const preferences = version === FORMAT_VERSION ? p.preferences(root['preferences'], 'preferences') : DEFAULT_PREFERENCES;
	let settings: (GameSettings | null)[];
	let lessons: (Lesson | null)[] = [];
	if (version === 1) settings = p.v1Preferences(root['preferences'], 'preferences');
	else {
		const kinds = new Set<GameKind>();
		settings = (p.array(root, 'settings', '') ?? []).map((value, i) => p.settings(value, `settings[${i}]`, kinds));
		const keys = new Set<string>();
		lessons = (p.array(root, 'lessons', '') ?? []).map((value, i) => p.lesson(value, `lessons[${i}]`, keys));
	}
	const seen = new Set<Id>();
	const games = (p.array(root, 'games', '') ?? []).map((value, i) => p.game(value, `games[${i}]`, seen, version));
	if (p.errors.length > 0) return failed();
	const valid = <T>(items: (T | null)[]): T[] => items.filter((item) => item !== null);
	return {
		ok: true,
		data: { preferences: preferences!, settings: valid(settings).sort(compareSettings), games: valid(games).sort(compareGames), lessons: valid(lessons).sort(compareLessons) },
		warnings: p.warnings,
	};
}

// ------------------------------------------------------------------------------------- writing

/** A record on one line, with a space after colons and commas for readability */
function line(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(line).join(', ')}]`;
	if (isObject(value)) return `{${Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${line(v)}`).join(', ')}}`;
	return JSON.stringify(value);
}

// A record's line, computed once per record object (records are never changed): after a move,
// writing the data again only formats the game that changed
const gameLines = new WeakMap<Game, string>();

function gameToJson(g: Game): string {
	let text = gameLines.get(g);
	if (text === undefined) {
		text = line({
			id: g.id,
			kind: g.kind,
			level: g.level,
			puzzle: g.puzzle,
			progress: g.progress,
			hints: g.hints,
			started: formatTimestamp(g.started),
			finished: g.finished === null ? null : formatTimestamp(g.finished),
			edited: formatTimestamp(g.edited),
		});
		gameLines.set(g, text);
	}
	return text;
}

function list(lines: readonly string[]): string {
	return lines.length === 0 ? '[]' : `[\n${lines.map((l) => `\t\t${l}`).join(',\n')}\n\t]`;
}

/** Serializes the data (sorted, so equal data gives equal text), with a final newline. */
export function serializeCogito(data: CogitoData): string {
	const pr = data.preferences;
	const preferences = line({ dayStart: pr.dayStart, weekStart: pr.weekStart, edited: pr.edited === null ? null : formatTimestamp(pr.edited) });
	const settings = [...data.settings].sort(compareSettings).map((x) => line({ kind: x.kind, values: Object.fromEntries(Object.entries(x.values).sort()), edited: formatTimestamp(x.edited) }));
	const games = [...data.games].sort(compareGames).map(gameToJson);
	const lessons = [...data.lessons].sort(compareLessons).map((l) => line({ kind: l.kind, lesson: l.lesson, completed: formatTimestamp(l.completed) }));
	return `{\n\t"version": ${FORMAT_VERSION},\n\t"preferences": ${preferences},\n\t"settings": ${list(settings)},\n\t"games": ${list(games)},\n\t"lessons": ${list(lessons)}\n}\n`;
}
