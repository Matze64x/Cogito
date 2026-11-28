/**
 * Makes the stored Slide puzzles (`src/games/slide/puzzles.ts`) when run with GENERATE_SLIDE=1
 * (minutes); otherwise checks them: each parses, takes exactly its level's moves, and none repeats.
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { climb, levelOfMoves, mirrored, SLIDE_LEVELS } from '../../src/games/slide/generator';
import { parsePuzzle, serializePuzzle } from '../../src/games/slide/puzzle';
import { STORED } from '../../src/games/slide/puzzles';
import { bestMove } from '../../src/games/slide/solver';
import { Random } from '../../src/games/random';

const PER_LEVEL = 150;

/** A puzzle's blocks without where they are (the same set makes the same family of puzzles) */
function blockSet(text: string): string {
	return parsePuzzle(text)!
		.blocks.map((b) => `${b.horizontal ? 'h' : 'v'}${b.length}${b.line}`)
		.sort()
		.join(' ');
}

describe('stored Slide puzzles', () => {
	it.runIf(process.env['GENERATE_SLIDE'])('are made', () => {
		const byLevel: Map<string, number>[] = SLIDE_LEVELS.map(() => new Map());
		const random = new Random(20261128);
		const minutes = Number(process.env['GENERATE_MINUTES'] ?? 8);
		climb(random, minutes * 60_000, (puzzle, moves) => {
			const level = levelOfMoves(moves);
			// (a board and its mirror are the same puzzle: keep one)
			if (level && !byLevel[level - 1]!.has(serializePuzzle(mirrored(parsePuzzle(puzzle)!)))) byLevel[level - 1]!.set(puzzle, moves);
		});
		const lists = byLevel.map((found, i) => {
			// the top level: the hardest found first; the others: a random selection. At most two per
			// set of blocks (the same blocks elsewhere are often the same puzzle a few moves in)
			const all = [...found.entries()];
			const ordered = i === SLIDE_LEVELS.length - 1 ? all.sort((a, b) => b[1] - a[1]) : random.shuffle(all);
			const perSet = new Map<string, number>();
			const chosen: string[] = [];
			for (const [text] of ordered) {
				const key = blockSet(text);
				if ((perSet.get(key) ?? 0) >= 2) continue;
				perSet.set(key, (perSet.get(key) ?? 0) + 1);
				chosen.push(text);
				if (chosen.length === PER_LEVEL) break;
			}
			return chosen.sort();
		});
		const counts = byLevel.map((m) => m.size).join(', ');
		writeFileSync(
			'src/games/slide/puzzles.ts',
			`/** Stored Slide puzzles by level (generated: see tests/games/slide-puzzles.test.ts; found ${counts}) */\nexport const STORED: readonly (readonly string[])[] = ${JSON.stringify(lists, null, '\t')};\n`,
		);
	}, 3_600_000);

	it('take exactly their level’s moves, none repeats (nor another’s mirror), at most two per set of blocks', () => {
		const all = STORED.flat();
		expect(new Set(all).size).toBe(all.length);
		expect(all.filter((t) => all.includes(serializePuzzle(mirrored(parsePuzzle(t)!))))).toEqual([]);
		for (const list of STORED) {
			const sets = new Map<string, number>();
			for (const t of list) sets.set(blockSet(t), (sets.get(blockSet(t)) ?? 0) + 1);
			expect(Math.max(...sets.values())).toBeLessThanOrEqual(2);
		}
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
