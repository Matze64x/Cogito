import { describe, expect, it } from 'vitest';
import { generateLinks, LINKS_LEVELS, randomLines } from '../../src/games/links/generator';
import { applyHint, findHint } from '../../src/games/links/hints';
import {
	emptyProgress,
	extendStroke,
	isComplete,
	parseProgress,
	serializeProgress,
	startStroke,
	withStroke,
	wrongCells,
	type LinksProgress,
	type Stroke,
} from '../../src/games/links/progress';
import { makePuzzle, neighbours, parsePuzzle, pathOf, serializePuzzle, type LinksPuzzle } from '../../src/games/links/puzzle';
import { countSolutions } from '../../src/games/links/solver';
import { Random } from '../../src/games/random';

/** Solutions by plain search (no pruning beyond the rules), up to `limit` */
function bruteForce(p: LinksPuzzle, limit: number): number {
	const owner = [...p.dot];
	let count = 0;
	function grow(color: number, at: number): void {
		if (count >= limit) return;
		if (color === p.ends.length) {
			if (owner.every((o) => o >= 0)) count++;
			return;
		}
		const target = p.ends[color]![1];
		for (const n of neighbours(p, at)) {
			if (n === target) grow(color + 1, color + 1 < p.ends.length ? p.ends[color + 1]![0] : -1);
			else if (owner[n] === -1) {
				owner[n] = color;
				grow(color, n);
				owner[n] = -1;
			}
		}
	}
	grow(0, p.ends[0]![0]);
	return count;
}

function puzzleFrom(size: number, lines: number[][]): LinksPuzzle {
	const solution = new Array<number>(size * size);
	lines.forEach((line, color) => line.forEach((c) => (solution[c] = color)));
	return makePuzzle(size, size, solution, lines.map((l) => [l[0]!, l[l.length - 1]!] as const))!;
}

/** Draws a stroke through cells, as a drag would */
function drag(p: LinksPuzzle, progress: LinksProgress, cells: readonly number[]): LinksProgress {
	let stroke: Stroke | null = startStroke(p, progress, cells[0]!);
	if (!stroke) return progress;
	for (const c of cells.slice(1)) stroke = extendStroke(p, stroke, c);
	return withStroke(stroke);
}

// a 4×4 (upper case: dots)
//  A a a a
//  B b b a
//  c C b a
//  C B b A
const SMALL = puzzleFrom(4, [
	[0, 1, 2, 3, 7, 11, 15],
	[4, 5, 6, 10, 14, 13],
	[9, 8, 12],
]);

describe('Links puzzles', () => {
	it('round-trips the text form and finds each line from the colours alone', () => {
		expect(SMALL).not.toBeNull();
		const text = serializePuzzle(SMALL);
		expect(text).toBe('4x4/AaaaBbbacCbaCBbA');
		expect(parsePuzzle(text)).toEqual(SMALL);
		expect(pathOf(SMALL, 0)).toEqual([0, 1, 2, 3, 7, 11, 15]);
		expect(pathOf(SMALL, 2, 12)).toEqual([12, 8, 9]);
	});

	it('refuses lines that branch, run alongside themselves or miss a dot', () => {
		expect(parsePuzzle('4x4/AaaaBbbacCbaCBba')).toBeNull(); // a dot of red missing
		expect(parsePuzzle('4x4/AaaABbbbcCbbCBbb')).toBeNull(); // blue branches and runs alongside itself
		expect(parsePuzzle('4x4/AaaaBbbacCbaCBbAA')).toBeNull(); // one cell too many
		expect(parsePuzzle('3x3/AaABbBCcC')).toBeNull(); // too small
	});
});

describe('Links solver', () => {
	it('counts solutions like a plain search does', () => {
		const random = new Random(7);
		let checked = 0;
		let several = 0;
		for (let i = 0; i < 400 && checked < 60; i++) {
			const size = 4 + random.int(2);
			const lines = randomLines(size, size - 1 + random.int(2), random);
			if (!lines) continue;
			const p = puzzleFrom(size, lines);
			const solver = countSolutions(p, 3);
			expect(solver.exhausted).toBe(false);
			expect(solver.count).toBe(bruteForce(p, 3));
			if (solver.count > 1) several++;
			checked++;
		}
		expect(checked).toBe(60);
		expect(several).toBeGreaterThan(0);
	});

	it('makes unique puzzles at every level', () => {
		for (const level of LINKS_LEVELS) {
			const p = generateLinks(level, new Random(level * 31), { budgetMs: 10_000 });
			expect(parsePuzzle(serializePuzzle(p))).toEqual(p);
			expect(countSolutions(p, 2, 2_000_000).count).toBe(1);
		}
	}, 60_000);
});

describe('Links lines', () => {
	it('draws from a dot, goes back, and joins the pair', () => {
		let p = emptyProgress(SMALL);
		p = drag(SMALL, p, [0, 1, 2, 1]);
		expect(p[0]).toEqual([0, 1]);
		p = drag(SMALL, p, [1, 2, 3, 7, 11, 15, 14]);
		// (joined at its other dot: going on does nothing)
		expect(p[0]).toEqual([0, 1, 2, 3, 7, 11, 15]);
		expect(serializeProgress(p)).toBe('0,1,2,3,7,11,15//');
		expect(parseProgress(serializeProgress(p), SMALL)).toEqual(p);
	});

	it('cuts a line it crosses, and restores it when the drag goes back', () => {
		const p = drag(SMALL, emptyProgress(SMALL), [4, 5, 6]);
		const stroke = extendStroke(SMALL, startStroke(SMALL, p, 0)!, 1);
		const through = extendStroke(SMALL, stroke, 5);
		expect(withStroke(through)[1]).toEqual([]);
		expect(withStroke(through)[0]).toEqual([0, 1, 5]);
		expect(withStroke(extendStroke(SMALL, through, 1))).toEqual([[0, 1], [4, 5, 6], []]);
		// (cut behind its second cell, a line keeps what's left)
		const later = drag(SMALL, drag(SMALL, emptyProgress(SMALL), [4, 5, 6, 10]), [0, 1, 2, 6]);
		expect(later[1]).toEqual([4, 5]);
	});

	it('never runs through another colour’s dot, and only steps to neighbours', () => {
		const p = drag(SMALL, emptyProgress(SMALL), [4, 8, 9]);
		expect(p[1]).toEqual([4, 8]);
		expect(drag(SMALL, emptyProgress(SMALL), [4, 6])[1]).toEqual([]);
	});

	it('refuses stored lines that are broken or cross', () => {
		expect(parseProgress('0,2//', SMALL)).toBeNull();
		expect(parseProgress('0,1/4,5,1/', SMALL)).toBeNull();
		expect(parseProgress('0//', SMALL)).toBeNull();
		expect(parseProgress('1,0//', SMALL)).toBeNull();
	});

	it('is complete only when every pair is joined and every cell used', () => {
		const lines = SMALL.ends.map((_, color) => pathOf(SMALL, color)!);
		expect(isComplete(SMALL, lines)).toBe(true);
		expect(isComplete(SMALL, [lines[0]!, lines[1]!, []])).toBe(false);
	});
});

describe('Links hints', () => {
	it('solve a whole puzzle, line by line', () => {
		const puzzle = generateLinks(3, new Random(5));
		let p = emptyProgress(puzzle);
		for (let i = 0; i < puzzle.ends.length; i++) {
			const hint = findHint(puzzle, p)!;
			expect(hint.kind).toBe('line');
			expect(hint.partial).toBeLessThan(hint.path.length);
			p = applyHint(p, hint);
		}
		expect(isComplete(puzzle, p)).toBe(true);
		expect(findHint(puzzle, p)).toBeNull();
	});

	it('point out a line that goes astray and cut it back', () => {
		const puzzle = generateLinks(1, new Random(3));
		const [a] = puzzle.ends[0]!;
		const path = pathOf(puzzle, 0)!;
		// a step off the solution's way, if there is a free neighbour to step to
		const off = neighbours(puzzle, path[1]!).find((n) => n !== path[0] && n !== path[2] && puzzle.dot[n] === -1);
		if (off === undefined) return;
		const p = drag(puzzle, emptyProgress(puzzle), [a, path[1]!, off]);
		expect(wrongCells(puzzle, p)).toEqual(new Set([off]));
		const hint = findHint(puzzle, p)!;
		expect(hint.kind).toBe('mistake');
		expect(applyHint(p, hint)[0]).toEqual([a, path[1]]);
	});
});
