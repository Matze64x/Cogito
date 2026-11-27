import { describe, expect, it } from 'vitest';
import { ALL_LEVELS, CHOICES, randomChoice } from '../../src/games/catalog';

describe('random games', () => {
	it('offers every level some game has, ascending', () => {
		expect(ALL_LEVELS).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
	});

	it('picks only games at the level asked for, each of them sometimes', () => {
		const seen = new Set<string>();
		for (let i = 0; i < 100; i++) {
			const choice = randomChoice(4, () => i / 100)!;
			expect(choice.level).toBe(4);
			seen.add(choice.kind);
		}
		expect(seen.size).toBe(CHOICES.filter((c) => c.level === 4).length);
	});

	it('picks nothing at a level no game offers', () => {
		expect(randomChoice(9)).toBeNull();
	});
});
