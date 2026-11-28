import { describe, expect, it } from 'vitest';
import { generateSlide, levelOfMoves, mirrored, SLIDE_LEVELS } from '../../src/games/slide/generator';
import { applyHint, findHint } from '../../src/games/slide/hints';
import { emptyProgress, isComplete, moveBlock, parseProgress, serializeProgress } from '../../src/games/slide/progress';
import { parsePuzzle, rangeOf, serializePuzzle } from '../../src/games/slide/puzzle';
import { bestMove, explore } from '../../src/games/slide/solver';
import { Random } from '../../src/games/random';

// a: the marked block (row 3); b: standing in its way; c: lying above b's way down
const SMALL = '6x6/' + '......' + '......' + 'aa.b..' + '...b..' + '...cc.' + '......';

describe('Slide puzzles', () => {
	it('round-trip the text form and refuse what breaks the rules', () => {
		const p = parsePuzzle(SMALL)!;
		expect(p.blocks).toEqual([
			{ horizontal: true, length: 2, line: 2 },
			{ horizontal: false, length: 2, line: 3 },
			{ horizontal: true, length: 2, line: 4 },
		]);
		expect(p.start).toEqual([0, 2, 3]);
		expect(serializePuzzle(p)).toBe(SMALL);
		expect(parsePuzzle(SMALL.replace('aa.b', 'a..b'))).toBeNull(); // a single cell
		expect(parsePuzzle(SMALL.replace('...cc.', '...c.c'))).toBeNull(); // broken
		expect(parsePuzzle(SMALL.replace('aa.b..', 'aa.bdd'))).toBeNull(); // lying in the marked row
		expect(parsePuzzle(SMALL.replace(/c/g, 'd'))).toBeNull(); // a letter skipped
		expect(parsePuzzle(SMALL.replace('aa.b..', 'bb.a..').replace('...b..', '...a..'))).toBeNull(); // a must be the lying one in its row
	});

	it('know how far a block can slide', () => {
		const p = parsePuzzle(SMALL)!;
		expect(rangeOf(p, p.start, 0)).toEqual([0, 1]);
		expect(rangeOf(p, p.start, 1)).toEqual([0, 2]);
		expect(rangeOf(p, p.start, 2)).toEqual([0, 4]);
	});

	it('find the fewest moves and agree with the full search', () => {
		const p = parsePuzzle(SMALL)!;
		// b up, then a out: 2 moves
		expect(bestMove(p, p.start)).toEqual({ moves: 2, move: { block: 1, to: 0 } });
		const { distance } = explore(p, p.start);
		expect(Math.max(...distance.values())).toBeGreaterThanOrEqual(2);
	});

	it('mirror top to bottom', () => {
		const p = parsePuzzle(SMALL)!;
		const m = mirrored(p);
		expect(serializePuzzle(m)).toBe('6x6/' + '......' + '...bb.' + '...c..' + 'aa.c..' + '......' + '......');
		expect(bestMove(m, m.start)!.moves).toBe(2);
		expect(mirrored(m)).toEqual(p);
		// (one way of writing a board: letters in reading order)
		expect(parsePuzzle('6x6/' + '......' + '...cc.' + '...b..' + 'aa.b..' + '......' + '......')).toBeNull();
	});

	it('come from the stored list at the level’s moves', () => {
		for (const level of SLIDE_LEVELS) {
			for (let seed = 0; seed < 5; seed++) {
				const p = generateSlide(level, new Random(seed));
				expect(levelOfMoves(bestMove(p, p.start)!.moves)).toBe(level);
			}
		}
	});
});

describe('Slide progress and hints', () => {
	it('stores positions and moves, and refuses overlaps', () => {
		const p = parsePuzzle(SMALL)!;
		let progress = emptyProgress(p);
		progress = moveBlock(progress, 1, 0);
		expect(serializeProgress(progress)).toBe('003/1');
		expect(parseProgress('003/1', p)).toEqual(progress);
		expect(parseProgress('223/0', p)).toBeNull(); // a over b
		expect(parseProgress('00/1', p)).toBeNull();
		expect(parseProgress('000/01', p)).toBeNull();
		progress = moveBlock(progress, 0, 4);
		expect(isComplete(p, progress)).toBe(true);
	});

	it('hints lead the shortest way out', () => {
		const p = generateSlide(3, new Random(1));
		let progress = emptyProgress(p);
		const fewest = bestMove(p, p.start)!.moves;
		for (let hint = findHint(p, progress); hint; hint = findHint(p, progress)) progress = applyHint(progress, hint);
		expect(isComplete(p, progress)).toBe(true);
		expect(progress.moves).toBe(fewest);
	});
});
