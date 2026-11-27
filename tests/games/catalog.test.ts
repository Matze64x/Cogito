import { describe, expect, it } from 'vitest';
import { CHOICES, levelPoints, POINT_VALUES, randomChoice } from '../../src/games/catalog';

describe('random games', () => {
	it('offers each point value once, smallest first', () => {
		expect(POINT_VALUES).toEqual([1, 2, 4, 8]);
	});

	it('picks only games and levels worth the points asked for, each of them sometimes', () => {
		const seen = new Set<string>();
		for (let i = 0; i < 200; i++) {
			const choice = randomChoice([2, 4], () => i / 200)!;
			expect([2, 4]).toContain(levelPoints(choice.kind, choice.level));
			seen.add(`${choice.kind}/${choice.level}`);
		}
		expect(seen.size).toBe(CHOICES.filter((c) => [2, 4].includes(levelPoints(c.kind, c.level))).length);
	});

	it('picks nothing when no level is worth the points', () => {
		expect(randomChoice([])).toBeNull();
		expect(randomChoice([3])).toBeNull();
	});
});
