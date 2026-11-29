/**
 * The player's lights and how many taps they made (compared with the fewest when solved). Text
 * form: the lights row by row (`1` on, `0` off), `/`, the taps.
 */
import { tap, type LightsPuzzle } from './puzzle';

export interface LightsProgress {
	readonly lights: readonly boolean[];
	readonly taps: number;
}

export function emptyProgress(p: LightsPuzzle): LightsProgress {
	return { lights: p.lights, taps: 0 };
}

export function serializeProgress(s: LightsProgress): string {
	return `${s.lights.map((l) => (l ? '1' : '0')).join('')}/${s.taps}`;
}

export function parseProgress(text: string, p: LightsPuzzle): LightsProgress | null {
	const match = /^([01]+)\/(0|[1-9]\d{0,4})$/.exec(text);
	if (!match || match[1]!.length !== p.size * p.size) return null;
	return { lights: [...match[1]!].map((ch) => ch === '1'), taps: Number(match[2]) };
}

/** Solved: every light on */
export function isComplete(s: LightsProgress): boolean {
	return s.lights.every(Boolean);
}

export function press(p: LightsPuzzle, s: LightsProgress, cell: number): LightsProgress {
	// (the stored text allows five digits)
	return { lights: tap(p.size, s.lights, cell), taps: Math.min(99_999, s.taps + 1) };
}
