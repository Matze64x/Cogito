/** Points in time, as the data stores them: whole seconds since the Unix epoch, UTC. */
import type { Brand } from './brand';

/** A point in time as whole seconds since the Unix epoch, UTC */
export type UtcSeconds = Brand<number, 'UtcSeconds'>;

/** Years a timestamp may have */
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2200;

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isValidDate(year: number, month: number, day: number): boolean {
	if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12 || day < 1) return false;
	const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
	return day <= (month === 2 && leap ? 29 : DAYS_IN_MONTH[month - 1]!);
}

function pad(value: number, width = 2): string {
	return value.toString().padStart(width, '0');
}

const MIN_TIME = Date.UTC(MIN_YEAR, 0, 1) / 1000;
const MAX_TIME = Date.UTC(MAX_YEAR, 11, 31, 23, 59, 59) / 1000;

const TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/;

/** Parses a timestamp as written in the file: "YYYY-MM-DDTHH:MM:SSZ" (UTC, whole seconds). */
export function parseTimestamp(text: string): UtcSeconds | null {
	const m = TIMESTAMP.exec(text);
	if (!m) return null;
	const [year, month, day, hour, minute, second] = m.slice(1).map(Number) as [number, number, number, number, number, number];
	if (!isValidDate(year, month, day) || hour > 23 || minute > 59 || second > 59) return null;
	return (Date.UTC(year, month - 1, day, hour, minute, second) / 1000) as UtcSeconds;
}

/** Throws for a time the data can't hold (see `isUtcSeconds`) */
export function formatTimestamp(time: UtcSeconds): string {
	if (!isUtcSeconds(time)) throw new RangeError(`Invalid timestamp ${time}`);
	const d = new Date(time * 1000);
	return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}Z`;
}

/** Whether a number is a timestamp the file can hold (whole seconds within the supported years) */
export function isUtcSeconds(value: number): value is UtcSeconds {
	return Number.isInteger(value) && value >= MIN_TIME && value <= MAX_TIME;
}

export function nowUtcSeconds(): UtcSeconds {
	return Math.floor(Date.now() / 1000) as UtcSeconds;
}
