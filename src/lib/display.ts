/** Formatting for display only (never for the file format). */
import type { UtcSeconds } from '../core';

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
	return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** The local calendar day of a timestamp, in the device's style */
export function formatDay(time: UtcSeconds): string {
	return new Date(time * 1000).toLocaleDateString();
}
