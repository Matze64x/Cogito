/**
 * Statistics: points collected by solving puzzles (each game says how many a level is worth,
 * `GameInfo.points`), per day, week and in total, and the streak of days with points. Days follow
 * the data's preferences (when a day starts, which day a week starts on). And how long each level
 * takes (the median time played, `Game.seconds`), to tell what a game is worth in points.
 */
import { GAMES, type GameKind, type Level } from '../games/catalog';
import { addDays, daysBetween, dayOf, startOfWeek, type CivilDate } from './dates';
import { compareGames, type CogitoData, type Game } from './model';

/** The points a game brought: its level's points once solved, else none */
export function pointsOf(game: Game): number {
	return game.finished === null ? 0 : game.level;
}

export interface DayTotal {
	readonly day: CivilDate;
	readonly points: number;
	readonly puzzles: number;
}

export interface LevelTotal {
	readonly kind: GameKind;
	readonly level: Level;
	readonly puzzles: number;
	readonly points: number;
	/** The solved puzzles whose time counts: measured, and not a replay (a puzzle played again goes faster) */
	readonly timed: number;
	/** Their median time played in seconds; null without any */
	readonly medianSeconds: number | null;
}

/** The middle value (the mean of the two middle ones for an even count); null for none */
export function median(values: readonly number[]): number | null {
	if (values.length === 0) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = sorted.length >> 1;
	return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Games that replay an earlier game's puzzle (Play again), by id */
export function replays(games: readonly Game[]): Set<Game['id']> {
	const seen = new Set<string>();
	const result = new Set<Game['id']>();
	for (const g of [...games].sort(compareGames)) {
		const key = `${g.kind}/${g.puzzle}`;
		if (seen.has(key)) result.add(g.id);
		else seen.add(key);
	}
	return result;
}

export interface Statistics {
	readonly today: number;
	readonly week: number;
	readonly total: number;
	readonly puzzles: number;
	/** Days in a row with points, up to today (today may still be without: then up to yesterday) */
	readonly streak: number;
	readonly bestStreak: number;
	/** The last `days` days, oldest first (days without points included) */
	readonly recent: readonly DayTotal[];
	/** Per game and level, in the catalog's order; only those with puzzles solved */
	readonly levels: readonly LevelTotal[];
}

/** Points and puzzles per day, for the days that have any */
export function totalsByDay(data: CogitoData): Map<CivilDate, DayTotal> {
	const byDay = new Map<CivilDate, DayTotal>();
	for (const g of data.games) {
		if (g.finished === null) continue;
		const day = dayOf(g.finished, data.preferences.dayStart);
		const known = byDay.get(day) ?? { day, points: 0, puzzles: 0 };
		byDay.set(day, { day, points: known.points + pointsOf(g), puzzles: known.puzzles + 1 });
	}
	return byDay;
}

export function statistics(data: CogitoData, today: CivilDate, days = 28): Statistics {
	const byDay = totalsByDay(data);
	const pointsOn = (d: CivilDate) => byDay.get(d)?.points ?? 0;
	const weekStart = startOfWeek(today, data.preferences.weekStart);
	let week = 0;
	for (let d = weekStart; d <= today; d = addDays(d, 1)) week += pointsOn(d);

	let streak = 0;
	for (let d = pointsOn(today) ? today : addDays(today, -1); pointsOn(d) > 0; d = addDays(d, -1)) streak++;
	let bestStreak = 0;
	let run = 0;
	let previous: CivilDate | null = null;
	for (const d of [...byDay.keys()].filter((k) => byDay.get(k)!.points > 0).sort()) {
		run = previous !== null && daysBetween(previous, d) === 1 ? run + 1 : 1;
		bestStreak = Math.max(bestStreak, run);
		previous = d;
	}

	const recent = Array.from({ length: days }, (_, i) => {
		const day = addDays(today, i - days + 1);
		return byDay.get(day) ?? { day, points: 0, puzzles: 0 };
	});
	const replayed = replays(data.games);
	const levels = GAMES.flatMap((info) =>
		info.levels.map((level) => {
			const solved = data.games.filter((g) => g.kind === info.kind && g.level === level && g.finished !== null);
			const times = solved.flatMap((g) => (g.seconds === null || replayed.has(g.id) ? [] : [g.seconds]));
			return { kind: info.kind, level, puzzles: solved.length, points: solved.reduce((s, g) => s + pointsOf(g), 0), timed: times.length, medianSeconds: median(times) };
		}),
	).filter((l) => l.puzzles > 0);
	const solved = data.games.filter((g) => g.finished !== null);
	return {
		today: pointsOn(today),
		week,
		total: solved.reduce((s, g) => s + pointsOf(g), 0),
		puzzles: solved.length,
		streak,
		bestStreak,
		recent,
		levels,
	};
}
