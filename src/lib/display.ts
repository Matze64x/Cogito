/** Formatting for display only (never for the file format). */
import type { UtcSeconds } from '../core';
import type { Level } from '../games/catalog';

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
	return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** A time in minutes and seconds, "4:05" (with hours from an hour on, "1:02:05") */
export function duration(seconds: number): string {
	const s = Math.round(seconds);
	const [h, m, rest] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
	const two = (n: number) => String(n).padStart(2, '0');
	return h > 0 ? `${h}:${two(m)}:${two(rest)}` : `${m}:${two(rest)}`;
}

/** A level, shown by what it's worth: "4 points" */
export function levelText(level: Level): string {
	return plural(level, 'point');
}

/** The local calendar day of a timestamp, in the device's style */
export function formatDay(time: UtcSeconds): string {
	return new Date(time * 1000).toLocaleDateString();
}
