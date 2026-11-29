/** Hints: the taps still needed from here (the one way out) and one of them to make. */
import { press, type LightsProgress } from './progress';
import { cellName, solve, type LightsPuzzle } from './puzzle';

export interface LightsHint {
	readonly title: string;
	readonly technique: null;
	readonly nudge: string;
	readonly explanation: string;
	readonly result: string;
	readonly tip: string | null;
	/** Every cell still to tap (shown at stage 2), and the one to tap now */
	readonly needed: readonly number[];
	readonly cell: number;
}

export function findHint(p: LightsPuzzle, s: LightsProgress): LightsHint | null {
	const taps = solve(p.size, s.lights);
	if (!taps) return null;
	const needed = taps.flatMap((t, c) => (t ? [c] : []));
	if (!needed.length) return null;
	const cell = needed[0]!;
	return {
		title: 'Where to tap',
		technique: null,
		nudge: `From here it takes ${needed.length} ${needed.length === 1 ? 'tap' : 'taps'}. Turn off one row after another: tap below each light still on, then look at what’s left in the bottom row.`,
		explanation: 'Tap the marked lights, each once, in any order: together they switch every light that’s on an odd number of times and every other one an even number, so all go off.',
		result: `Tap ${cellName(p.size, cell)}.`,
		tip: null,
		needed,
		cell,
	};
}

export function applyHint(p: LightsPuzzle, s: LightsProgress, hint: LightsHint): LightsProgress {
	return press(p, s, hint.cell);
}
