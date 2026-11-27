/** Formatting for display only (never for the file format). */
import type { UtcSeconds } from '../core';

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
	return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** The local calendar day of a timestamp, in the device's style */
export function formatDay(time: UtcSeconds): string {
	return new Date(time * 1000).toLocaleDateString();
}

/** A playing time: "4:07", "1:02:33" */
export function formatDuration(seconds: number): string {
	const s = Math.floor(seconds);
	const [h, m, r] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
	const pad = (n: number) => String(n).padStart(2, '0');
	return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}
