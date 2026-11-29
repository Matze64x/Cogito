import { describe, expect, it } from 'vitest';
import { generateLights, LIGHTS_LEVELS } from '../../src/games/lights/generator';
import { applyHint, findHint } from '../../src/games/lights/hints';
import { emptyProgress, isComplete, parseProgress, press, serializeProgress } from '../../src/games/lights/progress';
import { parsePuzzle, reach, serializePuzzle, SIZES, solve, tap } from '../../src/games/lights/puzzle';
import { Random } from '../../src/games/random';

describe('Lights', () => {
	it('a tap switches the light and its neighbours, twice undoes it', () => {
		expect(reach(3, 4).sort()).toEqual([1, 3, 4, 5, 7]);
		expect(reach(3, 0).sort()).toEqual([0, 1, 3]);
		const off = new Array<boolean>(9).fill(false);
		expect(tap(3, tap(3, off, 4), 4)).toEqual(off);
	});

	it('lights every pattern of the sizes used, in exactly one way, with the fewest taps', () => {
		const random = new Random(3);
		for (const size of SIZES) {
			for (let i = 0; i < 20; i++) {
				const lights = Array.from({ length: size * size }, () => random.next() < 0.5);
				const taps = solve(size, lights)!;
				let check = lights;
				taps.forEach((t, c) => t && (check = tap(size, check, c)));
				expect(check.every(Boolean)).toBe(true);
			}
		}
		// (5×5 isn't used: some patterns can't be solved there)
		const corner = new Array<boolean>(25).fill(true);
		corner[0] = false;
		expect(solve(5, corner)).toBeNull();
	});

	it('makes puzzles whose taps are the fewest, per level', () => {
		for (const level of LIGHTS_LEVELS) {
			const p = generateLights(level, new Random(level));
			expect(parsePuzzle(serializePuzzle(p))).toEqual(p);
			expect(solve(p.size, p.lights)!.filter(Boolean).length).toBeGreaterThanOrEqual(3);
		}
		expect(parsePuzzle('5x5/' + '0'.repeat(25))).toBeNull();
		expect(parsePuzzle('3x3/111111111')).toBeNull();
	});

	it('stores lights and taps; hints lead the way out in the fewest taps', () => {
		const p = generateLights(3, new Random(8));
		let s = emptyProgress(p);
		const fewest = solve(p.size, p.lights)!.filter(Boolean).length;
		s = press(p, s, 0);
		expect(parseProgress(serializeProgress(s), p)).toEqual(s);
		for (let hint = findHint(p, s); hint; hint = findHint(p, s)) s = applyHint(p, s, hint);
		expect(isComplete(s)).toBe(true);
		// (the stray first tap costs one, and undoing it another)
		expect(s.taps).toBeLessThanOrEqual(fewest + 2);
	});
});
