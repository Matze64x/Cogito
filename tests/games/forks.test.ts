import { describe, expect, it } from 'vitest';
import { FORKS_LEVELS, generateForks } from '../../src/games/forks/generator';
import { emptyProgress, finishRun, isComplete, parseProgress, serializeProgress } from '../../src/games/forks/progress';
import { bestFrom, GATE_COLORS, gateColor, parsePuzzle, pass, serializePuzzle, sizesAlong, wins, type ForksPuzzle } from '../../src/games/forks/puzzle';
import { review } from '../../src/games/forks/review';
import { Random } from '../../src/games/random';

/** The best end by trying every allowed path (small runs only) */
function bestByTrying(p: ForksPuzzle): number {
	let best = 0;
	const walk = (i: number, _lane: number, size: number) => {
		if (size <= 0) return;
		if (i === p.rows.length) return void (best = Math.max(best, size));
		for (let l = 0; l < p.lanes; l++) walk(i + 1, l, pass(size, p.rows[i]![l]!));
	};
	walk(0, 0, p.start);
	return best;
}

describe('Forks', () => {
	it('gates change the blob; it never goes below 0 or above the cap (a group of old runs takes away)', () => {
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

	it('finds the best play, as trying every path does', () => {
		for (const level of FORKS_LEVELS)
			for (let seed = 1; seed <= 4; seed++) {
				const full = generateForks(level, new Random(seed));
				const p = { ...full, rows: full.rows.slice(0, 9) };
				const best = bestFrom(p, 0, p.start);
				expect(best.size).toBe(bestByTrying(p));
				expect(sizesAlong(p, best.path).at(-1)).toBe(best.size);
			}
	});

	it('makes runs per level that the best play wins, and not by far', () => {
		for (const level of FORKS_LEVELS) {
			const p = generateForks(level, new Random(level));
			expect(parsePuzzle(serializePuzzle(p))).toEqual(p);
			const best = bestFrom(p, 0, p.start);
			expect(wins(p, best.path)).toBe(true);
			expect(p.goal).toBeGreaterThan(best.size / 3);
			// (keeping to one lane never wins)
			for (let l = 0; l < p.lanes; l++) expect(wins(p, p.rows.map(() => l))).toBe(false);
		}
	});

	it('keeps the runs tried and the last path; solved once a run wins', () => {
		const p = generateForks(1, new Random(3));
		let s = finishRun(emptyProgress(), [0, 1]);
		expect(parseProgress(serializeProgress(s), p)).toEqual(s);
		expect(isComplete(p, s)).toBe(false);
		s = finishRun(s, bestFrom(p, 0, p.start).path);
		expect(s.runs).toBe(2);
		expect(isComplete(p, s)).toBe(true);
		expect(parseProgress('1/9', p)).toBeNull();
	});

	it('reviews a run: the costliest decisions, with the better choice', () => {
		const p = parsePuzzle('2/0/5/2000/+1,+4;x2,+1/10')!;
		const r = review(p, [0, 1]);
		expect(r).toMatchObject({ end: 7, best: 18, goal: 10 });
		expect(r.decisions[0]).toMatchObject({ row: 0, took: '+1', better: '+4', before: 5, after: 6, betterAfter: 9 });
		expect(review(p, [1, 0]).decisions).toEqual([]);
	});
});

describe('Forks runs of the first prototype', () => {
	it('still read; their slow lane changes are no longer applied', () => {
		// (step 1: lanes 0 → 2 from one row to the next was not allowed then)
		const p = parsePuzzle('3/1/5/1900/+9,.,-1;-1,.,x2/20')!;
		expect(p.step).toBe(1);
		expect(wins(p, [0, 2])).toBe(true);
		expect(bestFrom(p, 0, p.start)).toEqual({ size: 28, path: [0, 2] });
	});
});

describe('Forks runs with enemy groups and a final group (first prototype)', () => {
	it('still read: a group takes away, and a size that beat the final group reaches the goal', () => {
		const p = parsePuzzle('2/0/5/1700/+4,e3;x2,-1/17')!;
		expect(p.rows[0]![1]).toEqual({ kind: 'enemy', n: 3 });
		expect(sizesAlong(p, [1, 0])).toEqual([2, 4]);
		// (beat 17 with 18 then; reaches it now)
		expect(wins(p, [0, 0])).toBe(true);
		expect(serializePuzzle(p)).toBe('2/0/5/1700/+4,e3;x2,-1/17');
	});
});

describe('Forks gate colors', () => {
	const row = '+3,-2,x2,d2';
	it('are honest without lies, and in runs made before them', () => {
		const p = parsePuzzle(`4/0/5/1200/${row}/9`)!;
		expect(p.colors).toBeNull();
		expect([0, 1, 2, 3].map((l) => gateColor(p, 0, l))).toEqual([GATE_COLORS.add, GATE_COLORS.sub, GATE_COLORS.mul, GATE_COLORS.div]);
	});

	it('swapped: every kind gets another kind’s color, the same all run', () => {
		for (let seed = 0; seed < 30; seed++) {
			const p = parsePuzzle(`4/0/5/1200/${row};${row}/9/s${seed}`)!;
			expect(serializePuzzle(p)).toBe(`4/0/5/1200/${row};${row}/9/s${seed}`);
			const colors = [0, 1, 2, 3].map((l) => gateColor(p, 0, l));
			expect(new Set(colors).size).toBe(4);
			[GATE_COLORS.add, GATE_COLORS.sub, GATE_COLORS.mul, GATE_COLORS.div].forEach((honest, l) => expect(colors[l]).not.toBe(honest));
			expect([0, 1, 2, 3].map((l) => gateColor(p, 1, l))).toEqual(colors);
		}
	});

	it('random: any color on any gate, fixed by the run', () => {
		const p = parsePuzzle(`4/0/5/1200/${Array(20).fill(row).join(';')}/9/r42`)!;
		const seen = new Set(p.rows.map((_, i) => gateColor(p, i, 0)));
		expect(seen.size).toBeGreaterThan(1);
		expect(gateColor(parsePuzzle(serializePuzzle(p))!, 3, 2)).toBe(gateColor(p, 3, 2));
	});

	it('lie from 4 points on', () => {
		expect(generateForks(3, new Random(1)).colors).toBeNull();
		expect(generateForks(4, new Random(1)).colors?.mode).toBe('swap');
		expect(generateForks(5, new Random(1)).colors?.mode).toBe('random');
	});
});
