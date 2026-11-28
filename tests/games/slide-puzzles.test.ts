/**
 * Makes the stored Slide puzzles (`src/games/slide/puzzles.ts`) when run with GENERATE_SLIDE=1
 * (minutes); otherwise checks them: each parses, takes exactly its level's moves, and none repeats.
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { climb, levelOfMoves, SLIDE_LEVELS } from '../../src/games/slide/generator';
import { parsePuzzle } from '../../src/games/slide/puzzle';
import { STORED } from '../../src/games/slide/puzzles';
import { bestMove } from '../../src/games/slide/solver';
import { Random } from '../../src/games/random';

const PER_LEVEL = 150;

describe('stored Slide puzzles', () => {
	it.runIf(process.env['GENERATE_SLIDE'])('are made', () => {
		const byLevel: Map<string, number>[] = SLIDE_LEVELS.map(() => new Map());
		const random = new Random(20261128);
		const minutes = Number(process.env['GENERATE_MINUTES'] ?? 8);
		climb(random, minutes * 60_000, (puzzle, moves) => {
			const level = levelOfMoves(moves);
			if (level) byLevel[level - 1]!.set(puzzle, moves);
		});
		const lists = byLevel.map((found, i) => {
			// the top level: the hardest found; the others: a random selection
			const all = [...found.entries()];
			const chosen = i === SLIDE_LEVELS.length - 1 ? all.sort((a, b) => b[1] - a[1]) : random.shuffle(all);
			return chosen.slice(0, PER_LEVEL).map(([p]) => p).sort();
		});
		const counts = byLevel.map((m) => m.size).join(', ');
		writeFileSync(
			'src/games/slide/puzzles.ts',
			`/** Stored Slide puzzles by level (generated: see tests/games/slide-puzzles.test.ts; found ${counts}) */\nexport const STORED: readonly (readonly string[])[] = ${JSON.stringify(lists, null, '\t')};\n`,
		);
	}, 3_600_000);

	it('take exactly their level’s moves, and none repeats', () => {
		const all = STORED.flat();
		expect(new Set(all).size).toBe(all.length);
		STORED.forEach((list, i) => {
			expect(list.length, `level ${i + 1}`).toBeGreaterThanOrEqual(50);
			for (const text of list) {
				const p = parsePuzzle(text)!;
				expect(p, text).not.toBeNull();
				expect(levelOfMoves(bestMove(p, p.start)!.moves), text).toBe(i + 1);
			}
		});
	}, 120_000);
});
