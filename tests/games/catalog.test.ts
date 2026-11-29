import { describe, expect, it } from 'vitest';
import { ALL_LEVELS, gameInfo, GAMES, randomChoice } from '../../src/games/catalog';

describe('points', () => {
	it('every game offers ascending points, one per difficulty rank its generator knows', () => {
		for (const g of GAMES) {
			expect(g.levels.length, g.kind).toBeGreaterThan(0);
			expect([...g.levels].sort((a, b) => a - b), g.kind).toEqual(g.levels);
			expect(new Set(g.levels).size, g.kind).toBe(g.levels.length);
		}
		expect(gameInfo('sudoku').levels[0]).toBeGreaterThan(gameInfo('slide').levels[0]!);
	});

	it('a puzzle played again starts as a new one did', () => {
		for (const g of GAMES) {
			const { puzzle, progress } = g.generate(g.levels[0]!, 1);
			expect(g.startProgress(puzzle), g.kind).toBe(progress);
		}
	});
});

describe('random games', () => {
	it('offers every level some game has, ascending', () => {
		expect(ALL_LEVELS).toEqual([...new Set(GAMES.flatMap((g) => g.levels))].sort((a, b) => a - b));
	});

	it('picks a game at its level nearest to the points asked for, within the spread', () => {
		const seen = new Set<string>();
		for (let i = 0; i < 100; i++) {
			const choice = randomChoice(7, () => i / 100)!;
			expect(Math.max(choice.level / 7, 7 / choice.level)).toBeLessThanOrEqual(1.3);
			expect(gameInfo(choice.kind).levels).toContain(choice.level);
			seen.add(choice.kind);
		}
		expect(seen.size).toBeGreaterThan(3);
		expect(randomChoice(45)!.level).toBeGreaterThanOrEqual(35);
	});

	it('picks nothing far from every game', () => {
		expect(randomChoice(100)).toBeNull();
	});
});
