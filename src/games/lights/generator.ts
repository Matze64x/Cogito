/**
 * Making Lights puzzles: taps at random cells, played backwards from all lights off. The taps are
 * the one solution (the sizes used have only one), so their number is the fewest taps it takes.
 */
import type { Level } from '../levels';
import type { Random } from '../random';
import type { LightsPuzzle } from './puzzle';
import { tap } from './puzzle';

interface LevelSpec {
	readonly size: number;
	readonly taps: readonly [min: number, max: number];
}

const LEVELS: readonly LevelSpec[] = [
	{ size: 3, taps: [3, 4] },
	{ size: 6, taps: [6, 9] },
	{ size: 7, taps: [10, 14] },
	{ size: 8, taps: [14, 20] },
	{ size: 10, taps: [22, 30] },
];

export const LIGHTS_LEVELS: readonly Level[] = LEVELS.map((_, i) => i + 1);

export function generateLights(level: Level, random: Random): LightsPuzzle {
	const spec = LEVELS[level - 1];
	if (!spec) throw new Error(`No such level: ${level}`);
	const { size, taps } = spec;
	const count = taps[0] + random.int(taps[1] - taps[0] + 1);
	const cells = random.shuffle(Array.from({ length: size * size }, (_, c) => c)).slice(0, count);
	let lights = new Array<boolean>(size * size).fill(false);
	for (const c of cells) lights = tap(size, lights, c);
	return { size, lights };
}
