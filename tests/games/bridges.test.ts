import { describe, expect, it } from 'vitest';
import { BRIDGES_LEVELS, generateBridges } from '../../src/games/bridges/generator';
import { applyHint, findHint } from '../../src/games/bridges/hints';
import { cycle, emptyProgress, isComplete, parseProgress, serializeProgress } from '../../src/games/bridges/progress';
import { isSolution, makePuzzle, parsePuzzle, serializePuzzle, type BridgesPuzzle } from '../../src/games/bridges/puzzle';
import { countSolutions } from '../../src/games/bridges/solver';
import { Random } from '../../src/games/random';

/** Solutions by trying every count on every possible bridge */
function bruteForce(p: BridgesPuzzle, limit: number): number {
	let count = 0;
	const counts = p.edges.map(() => 0);
	function go(k: number): void {
		if (count >= limit) return;
		if (k === p.edges.length) {
			if (isSolution(p, counts)) count++;
			return;
		}
		for (let n = 0; n <= 2; n++) {
			counts[k] = n;
			go(k + 1);
		}
		counts[k] = 0;
	}
	go(0);
	return count;
}

//  A . . . B      A–B single, A–C double, B–E double, D–E single
//  . . . . .
//  C . D . E
//  . . . . .
//  . . . . .
const SMALL = makePuzzle(5, 5, [0, 4, 10, 12, 14], new Map([['0-4', 1], ['0-10', 2], ['4-14', 2], ['12-14', 1]]))!;

// a ring round the edge with a possible cross in the middle (2–22 down, 10–14 across, both unused)
//  A . B . C
//  . . . . .
//  D . . . E
//  . . . . .
//  F . G . .
const RING = makePuzzle(
	5,
	5,
	[0, 2, 4, 10, 14, 20, 22],
	new Map([['0-2', 1], ['2-4', 1], ['4-14', 1], ['0-10', 1], ['10-20', 1], ['20-22', 1]]),
)!;

describe('Bridges puzzles', () => {
	it('round-trip the text form; the solution must solve it', () => {
		const text = serializePuzzle(SMALL);
		expect(text.split('/').slice(0, 2).join('/')).toBe('5x5/3...3.....2.1.3..........');
		expect(parsePuzzle(text)).toEqual(SMALL);
		expect(SMALL.islands.map((i) => i.need)).toEqual([3, 3, 2, 1, 3]);
		// a solution that doesn't solve it, or doesn't fit
		expect(parsePuzzle(text.replace(/\/[0-2]*$/, (s) => '/' + '0'.repeat(s.length - 1)))).toBeNull();
		expect(parsePuzzle('5x5/3...3.....2.1.3........../1')).toBeNull();
		expect(parsePuzzle('5x5/3...3.....2.1.3..........9/1')).toBeNull();
	});

	it('know which possible bridges cross', () => {
		const down = RING.edges.findIndex((e) => !e.horizontal && RING.islands[e.a]!.cell === 2);
		const across = RING.edges.findIndex((e) => e.horizontal && RING.islands[e.a]!.cell === 10);
		expect(RING.crossing[down]).toEqual([across]);
		expect(RING.crossing[across]).toEqual([down]);
		expect(RING.crossing.flat().length).toBe(2);
	});

	it('counts solutions like trying everything does', () => {
		const random = new Random(5);
		let checked = 0;
		for (let i = 0; i < 300 && checked < 40; i++) {
			// small random puzzles: islands where a random generated 7×7 puts them, cut down
			const p = generateBridges(1, random);
			if (p.edges.length > 13) continue;
			const n = countSolutions(p, 3).count;
			expect(n).toBe(bruteForce(p, 3));
			checked++;
		}
		expect(checked).toBeGreaterThan(10);
	}, 60_000);

	it('finds several solutions where there are', () => {
		// four corners: a ring of single bridges, or other rings… whatever there is, the count must agree
		const square = makePuzzle(5, 5, [0, 4, 20, 24], new Map([['0-4', 1], ['0-20', 1], ['4-24', 1], ['20-24', 1]]))!;
		expect(countSolutions(square, 3).count).toBe(bruteForce(square, 3));
		expect(countSolutions(RING, 3).count).toBe(bruteForce(RING, 3));
		const line = makePuzzle(5, 5, [0, 2, 4], new Map([['0-2', 1], ['2-4', 1]]))!;
		expect(countSolutions(line, 3).count).toBe(1);
	});

	it('makes unique puzzles at every level, quickly', () => {
		for (const level of BRIDGES_LEVELS) {
			const t = Date.now();
			const p = generateBridges(level, new Random(level * 7));
			expect(Date.now() - t).toBeLessThan(3000);
			expect(parsePuzzle(serializePuzzle(p))).toEqual(p);
			expect(countSolutions(p, 2, 2_000_000)).toEqual({ count: 1, exhausted: false });
		}
	});
});

describe('Bridges progress and hints', () => {
	it('cycles none → one → two → none, never across a bridge', () => {
		let progress = emptyProgress(SMALL);
		progress = cycle(SMALL, progress, 0);
		progress = cycle(SMALL, progress, 0);
		expect(progress[0]).toBe(2);
		expect(cycle(SMALL, progress, 0)[0]).toBe(0);
		expect(parseProgress(serializeProgress(progress), SMALL)).toEqual(progress);
		expect(parseProgress('3' + serializeProgress(progress).slice(1), SMALL)).toBeNull();
		const down = RING.edges.findIndex((e) => !e.horizontal && RING.islands[e.a]!.cell === 2);
		const across = RING.edges.findIndex((e) => e.horizontal && RING.islands[e.a]!.cell === 10);
		const built = cycle(RING, emptyProgress(RING), across);
		expect(cycle(RING, built, down)).toBe(built);
		const both = [...built];
		both[down] = 1;
		expect(parseProgress(both.join(''), RING)).toBeNull();
	});

	it('hints solve a whole puzzle, and fix too many bridges', () => {
		for (const level of [1, 3, 5]) {
			const puzzle = generateBridges(level, new Random(level));
			let p = emptyProgress(puzzle);
			for (let hint = findHint(puzzle, p), i = 0; hint && i < 200; hint = findHint(puzzle, p), i++) {
				expect(hint.kind).not.toBe('mistake');
				p = applyHint(p, hint);
			}
			expect(isComplete(puzzle, p)).toBe(true);
			const wrong = puzzle.solution.findIndex((n) => n < 2);
			const over = [...p];
			over[wrong] = puzzle.solution[wrong]! + 1;
			// (only if nothing crosses it)
			if (puzzle.crossing[wrong]!.some((j) => over[j]! > 0)) continue;
			const hint = findHint(puzzle, over)!;
			expect(hint.kind).toBe('mistake');
			expect(applyHint(over, hint)).toEqual(p);
		}
	});
});
