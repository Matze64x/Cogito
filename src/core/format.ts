/**
 * Reading and writing the data as text: the format of exported and backup files, and of the data
 * devices send each other when they sync.
 *
 * {
 * 	"version": 1,
 * 	"preferences": {"mistakes": "conflicts", "notes": "assisted", "edited": null},
 * 	"games": [
 * 		{"id": "…", "kind": "sudoku", "level": "easy", "puzzle": "…", "progress": "…", "elapsed": 312, "hints": 1, "started": "2026-11-27T10:00:00Z", "finished": null, "edited": "2026-11-27T10:05:12Z"}
 * 	]
 * }
 *
 * One record per line, sorted, so the same data always gives the same text (also used to compare
 * data by hash when syncing) and files diff well. The parser accepts exactly what the edit
 * operations can produce, so loading never changes data by itself. A game's puzzle and progress are
 * checked by its kind (`games/catalog.ts`).
 */
import { gameInfo, isGameKind, type GameKind, type Level } from '../games/catalog';
import { formatTimestamp, MAX_YEAR, MIN_YEAR, parseTimestamp, type UtcSeconds } from './dates';
import { parseId, type Id } from './ids';
import { compareGames, DEFAULT_PREFERENCES, isCount, MAX_COUNT, MISTAKE_MODES, NOTES_MODES, type CogitoData, type Game, type MistakeMode, type NotesMode, type Preferences } from './model';

export const FORMAT_VERSION = 1;

export interface Issue {
	/** Location in the file, e.g. `games[3].elapsed` */
	readonly path: string;
	readonly message: string;
}

export type ParseResult =
	| { readonly ok: true; readonly data: CogitoData; readonly warnings: readonly Issue[] }
	| { readonly ok: false; readonly errors: readonly Issue[]; readonly warnings: readonly Issue[] };

const PREFERENCES_KEYS = ['mistakes', 'notes', 'edited'];
const GAME_KEYS = ['id', 'kind', 'level', 'puzzle', 'progress', 'elapsed', 'hints', 'started', 'finished', 'edited'];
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

	oneOf<T extends string>(object: JsonObject, key: string, path: string, options: readonly T[]): T | null {
		const text = this.string(object, key, path);
		if (text === null) return null;
		if ((options as readonly string[]).includes(text)) return text as T;
		return this.error(join(path, key), `Must be one of ${options.map((o) => `"${o}"`).join(', ')}`);
	}

	timestamp(object: JsonObject, key: string, path: string): UtcSeconds | null {
		const text = this.string(object, key, path);
		if (text === null) return null;
		return parseTimestamp(text) ?? this.error(join(path, key), `Invalid ${TIMESTAMP_FORMAT}: "${text}"`);
	}

	preferences(value: unknown, path: string): Preferences | null {
		const object = this.object(value, path, PREFERENCES_KEYS);
		if (!object) return null;
		const mistakes = this.oneOf<MistakeMode>(object, 'mistakes', path, MISTAKE_MODES);
		const notes = this.oneOf<NotesMode>(object, 'notes', path, NOTES_MODES);
		const edited = object['edited'] === null ? null : this.timestamp(object, 'edited', path);
		if (mistakes === null || notes === null || (edited === null && object['edited'] !== null)) return null;
		if (edited === null && (mistakes !== DEFAULT_PREFERENCES.mistakes || notes !== DEFAULT_PREFERENCES.notes)) {
			return this.error(join(path, 'edited'), 'Must be a timestamp: the values aren’t the defaults');
		}
		return { mistakes, notes, edited };
	}

	game(value: unknown, path: string, seen: Set<Id>): Game | null {
		const object = this.object(value, path, GAME_KEYS);
		if (!object) return null;
		const idText = this.string(object, 'id', path);
		const id = idText === null ? null : (parseId(idText) ?? this.error(join(path, 'id'), `Invalid id: "${idText}"`));
		const kindText = this.string(object, 'kind', path);
		const kind: GameKind | null = kindText === null ? null : isGameKind(kindText) ? kindText : this.error(join(path, 'kind'), `Unknown game "${kindText}" (written by a newer version of Cogito?)`);
		const levelText = this.string(object, 'level', path);
		const puzzle = this.string(object, 'puzzle', path);
		const progress = this.string(object, 'progress', path);
		const elapsed = this.count(object, 'elapsed', path);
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
		if (id === null || level === null || !validProgress || elapsed === null || hints === null || started === null || edited === null) return null;
		if (finished === null && object['finished'] !== null) return null;
		return { id, kind, level, puzzle, progress, elapsed, hints, started, finished, edited };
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
	if (version !== FORMAT_VERSION) {
		p.error(
			'version',
			typeof version === 'number' && Number.isInteger(version) && version > FORMAT_VERSION
				? `The file was written by a newer version of Cogito (format ${version}). Update the app (restart it) to open it.`
				: `Unsupported version ${JSON.stringify(version)}, expected ${FORMAT_VERSION}`,
		);
		return failed();
	}
	p.object(root, '', ['version', 'preferences', 'games']);
	const preferences = p.preferences(root['preferences'], 'preferences');
	const seen = new Set<Id>();
	const games = (p.array(root, 'games', '') ?? []).map((value, i) => p.game(value, `games[${i}]`, seen));
	if (p.errors.length > 0) return failed();
	return { ok: true, data: { preferences: preferences!, games: games.filter((g) => g !== null).sort(compareGames) }, warnings: p.warnings };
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
			elapsed: g.elapsed,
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
	const p = data.preferences;
	const preferences = line({ mistakes: p.mistakes, notes: p.notes, edited: p.edited === null ? null : formatTimestamp(p.edited) });
	const games = [...data.games].sort(compareGames).map(gameToJson);
	return `{\n\t"version": ${FORMAT_VERSION},\n\t"preferences": ${preferences},\n\t"games": ${list(games)}\n}\n`;
}
