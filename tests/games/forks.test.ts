import { describe, expect, it } from 'vitest';
import { FORKS_LEVELS, generateForks } from '../../src/games/forks/generator';
import { emptyProgress, finishRun, isComplete, parseProgress, serializeProgress } from '../../src/games/forks/progress';
import { bestFrom, canMove, parsePuzzle, pass, serializePuzzle, sizesAlong, startLane, wins, type ForksPuzzle } from '../../src/games/forks/puzzle';
import { review } from '../../src/games/forks/review';
import { Random } from '../../src/games/random';

/** The best end by trying every allowed path (small runs only) */
function bestByTrying(p: ForksPuzzle): number {
	let best = 0;
	const walk = (i: number, lane: number, size: number) => {
		if (size <= 0) return;
		if (i === p.rows.length) return void (best = Math.max(best, size));
		for (let l = 0; l < p.lanes; l++) if (canMove(p, lane, l)) walk(i + 1, l, pass(size, p.rows[i]![l]!));
	};
	walk(0, startLane(p), p.start);
	return best;
}

describe('Forks', () => {
	it('gates and groups change the swarm; it never goes below 0 or above the cap', () => {
		expect(pass(5, { kind: 'add', n: 3 })).toBe(8);
		expect(pass(5, { kind: 'mul', n: 3 })).toBe(15);
		expect(pass(5, { kind: 'sub', n: 9 })).toBe(0);
		expect(pass(5, { kind: 'div', n: 2 })).toBe(2);
		expect(pass(5, { kind: 'enemy', n: 4 })).toBe(1);
		expect(pass(9000, { kind: 'mul', n: 3 })).toBe(9999);
	});

	it('reads and writes runs', () => {
		const p = parsePuzzle('3/1/5/2000/+3,x2,e4;.,-2,d2/10')!;
		expect(p.rows[0]).toEqual([{ kind: 'add', n: 3 }, { kind: 'mul', n: 2 }, { kind: 'enemy', n: 4 }]);
		expect(serializePuzzle(p)).toBe('3/1/5/2000/+3,x2,e4;.,-2,d2/10');
		expect(parsePuzzle('3/1/5/2000/+3,x2;.,-2,/2/10')).toBeNull();
		expect(parsePuzzle('3/2/5/2000/+3,x2,e4/10')).toBeNull();
		expect(parsePuzzle('2/0/5/2000/x12,+1/10')).toBeNull();
	});

	it('finds the best play, as trying every path does, with slow lane changes too', () => {
		for (const level of FORKS_LEVELS)
			for (let seed = 1; seed <= 4; seed++) {
				const full = generateForks(level, new Random(seed));
				const p = { ...full, rows: full.rows.slice(0, 9) };
				const best = bestFrom(p, 0, p.start, startLane(p));
				expect(best.size).toBe(bestByTrying(p));
				expect(sizesAlong(p, best.path).at(-1)).toBe(best.size);
			}
	});

	it('makes runs per level that the best play wins, and not by far', () => {
		for (const level of FORKS_LEVELS) {
			const p = generateForks(level, new Random(level));
			expect(parsePuzzle(serializePuzzle(p))).toEqual(p);
			const best = bestFrom(p, 0, p.start, startLane(p));
			expect(wins(p, best.path)).toBe(true);
			expect(p.final).toBeGreaterThan(best.size / 3);
			// (keeping to one lane never wins)
			for (let l = 0; l < p.lanes; l++) expect(wins(p, p.rows.map(() => l))).toBe(false);
		}
	});

	it('keeps the runs tried and the last path; solved once a run wins', () => {
		const p = generateForks(1, new Random(3));
		let s = finishRun(emptyProgress(), [0, 1]);
		expect(parseProgress(serializeProgress(s), p)).toEqual(s);
		expect(isComplete(p, s)).toBe(false);
		s = finishRun(s, bestFrom(p, 0, p.start, startLane(p)).path);
		expect(s.runs).toBe(2);
		expect(isComplete(p, s)).toBe(true);
		expect(parseProgress('1/9', p)).toBeNull();
	});

	it('reviews a run: the costliest decisions, with the better choice', () => {
		const p = parsePuzzle('2/0/5/2000/+1,+4;x2,+1/10')!;
		const r = review(p, [0, 1]);
		expect(r).toMatchObject({ end: 7, best: 18, final: 10 });
		expect(r.decisions[0]).toMatchObject({ row: 0, took: '+1', better: '+4', before: 5, after: 6, betterAfter: 9 });
		expect(review(p, [1, 0]).decisions).toEqual([]);
	});
});
