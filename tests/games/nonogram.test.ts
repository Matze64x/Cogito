import { describe, expect, it } from 'vitest';
import { Random } from '../../src/games/random';
import { generateNonogram, NONOGRAM_LEVELS } from '../../src/games/nonogram/generator';
import { applyHint, findHint } from '../../src/games/nonogram/hints';
import { EMPTY, FILLED, forced, lineOptions, UNKNOWN, type CellState } from '../../src/games/nonogram/line';
import { applyStep, findStep, isSound, solveLogically } from '../../src/games/nonogram/logic';
import { emptyProgress, isComplete, parseProgress, serializeProgress, setCells, wrongCells } from '../../src/games/nonogram/progress';
import { cluesOf, parsePuzzle, runsOf, serializePuzzle } from '../../src/games/nonogram/puzzle';
import { TECHNIQUES } from '../../src/games/nonogram/techniques';

/** Every filling of a line that matches the clue and the known cells */
function fillings(clue: readonly number[], cells: readonly CellState[]): boolean[][] {
	const n = cells.length;
	const all: boolean[][] = [];
	for (let bits = 0; bits < 1 << n; bits++) {
		const line = Array.from({ length: n }, (_, i) => (bits & (1 << i)) !== 0);
		if (line.some((f, i) => (cells[i] === FILLED && !f) || (cells[i] === EMPTY && f))) continue;
		const runs = runsOf(line);
		if (runs.length === clue.length && runs.every((r, i) => r === clue[i])) all.push(line);
	}
	return all;
}

/** A random line with a random clue taken from a random filling, and some of its cells known */
function randomLine(random: Random): { clue: number[]; cells: CellState[] } {
	const n = 3 + random.int(8);
	const solution = Array.from({ length: n }, () => random.next() < 0.55);
	const cells = solution.map((f) => (random.next() < 0.3 ? (f ? FILLED : EMPTY) : UNKNOWN)) as CellState[];
	return { clue: runsOf(solution), cells };
}

describe('a line', () => {
	it('finds exactly what every filling agrees on (against brute force)', () => {
		const random = new Random(5);
		for (let i = 0; i < 2000; i++) {
			const { clue, cells } = randomLine(random);
			const all = fillings(clue, cells);
			const options = lineOptions(clue, cells)!;
			expect(options).not.toBeNull();
			for (let c = 0; c < cells.length; c++) {
				expect(options.canFill[c], `${clue} ${cells} @${c}`).toBe(all.some((f) => f[c]));
				expect(options.canEmpty[c], `${clue} ${cells} @${c}`).toBe(all.some((f) => !f[c]));
			}
		}
	});

	it('reports a contradiction, and simple cases', () => {
		expect(lineOptions([3], [EMPTY, UNKNOWN, EMPTY, UNKNOWN, UNKNOWN])).toBeNull();
		expect(forced([3], [UNKNOWN, UNKNOWN, UNKNOWN, UNKNOWN, UNKNOWN])).toEqual([[2, FILLED]]);
		expect(forced([], [UNKNOWN, UNKNOWN])).toEqual([[0, EMPTY], [1, EMPTY]]);
	});

	it('each technique decides only cells every filling agrees on', () => {
		const random = new Random(9);
		const used = new Set<string>();
		for (let i = 0; i < 3000; i++) {
			const { clue, cells } = randomLine(random);
			const all = fillings(clue, cells);
			for (const t of TECHNIQUES) {
				const found = t.find(clue, cells, i % 2 ? 'row' : 'column');
				if (!found) continue;
				used.add(t.id);
				for (const c of found.fill) expect(all.every((f) => f[c]), `${t.id} ${clue} ${cells}`).toBe(true);
				for (const c of found.empty) expect(all.every((f) => !f[c]), `${t.id} ${clue} ${cells}`).toBe(true);
				for (const c of [...found.fill, ...found.empty]) expect(cells[c]).toBe(UNKNOWN);
			}
		}
		expect(used.size).toBe(TECHNIQUES.length);
	});
});

describe('help texts', () => {
	it('name the ends of the line it is about: left and right in a row, top and bottom in a column', () => {
		const overlap = TECHNIQUES.find((t) => t.id === 'overlap')!;
		const cells = new Array<CellState>(10).fill(UNKNOWN);
		expect(overlap.find([7], cells, 'row')!.why).toMatch(/left and all the way right/);
		const column = overlap.find([7], cells, 'column')!.why;
		expect(column).toMatch(/up and all the way down/);
		expect(column).not.toMatch(/left|right/);
		// several blocks are all named
		expect(overlap.find([4, 4], new Array<CellState>(10).fill(UNKNOWN), 'row')!.why).toMatch(/blocks of 4 and 4 cover/);
		const pushed = TECHNIQUES.find((t) => t.id === 'pushed-overlap')!;
		const known: CellState[] = [EMPTY, EMPTY, UNKNOWN, UNKNOWN, UNKNOWN, UNKNOWN, UNKNOWN, UNKNOWN];
		expect(pushed.find([5], known, 'column')!.why).toMatch(/counting from the top/);
	});
});

describe('puzzles', () => {
	it('read and write their text form, with clues from the solution', () => {
		const p = parsePuzzle('5x5/.###.#...#####.#...#.###.')!;
		expect(p.width).toBe(5);
		expect(serializePuzzle(p)).toBe('5x5/.###.#...#####.#...#.###.');
		expect(cluesOf(p).rows).toEqual([[3], [1, 1], [4], [1, 1], [3]]);
		expect(cluesOf(p).columns[0]).toEqual([3]);
		expect(parsePuzzle('5x5/' + '.'.repeat(25))).toBeNull();
		expect(parsePuzzle('4x4/' + '#'.repeat(16))).toBeNull();
		expect(parsePuzzle('5x5/###')).toBeNull();
	});

	it('are made at every level, solved soundly by the techniques alone', () => {
		for (const level of NONOGRAM_LEVELS) {
			const { puzzle } = generateNonogram(level, new Random(level * 31), { budgetMs: 1500 });
			const cells: CellState[] = new Array<CellState>(puzzle.width * puzzle.height).fill(UNKNOWN);
			for (let step = findStep(puzzle, cells); step; step = findStep(puzzle, cells)) {
				expect(isSound(step, puzzle), `level ${level}`).toBe(true);
				expect(step.nudge && step.explanation).toBeTruthy();
				applyStep(cells, step);
			}
			expect(cells.every((s, c) => (s === FILLED) === puzzle.solution[c]), `level ${level}`).toBe(true);
			expect(parsePuzzle(serializePuzzle(puzzle))).toEqual(puzzle);
		}
	}, 60_000);

	it('gets harder with the level: bigger, and the low levels need only the simple techniques', () => {
		const easy = generateNonogram(1, new Random(1)).puzzle;
		const hard = generateNonogram(8, new Random(1)).puzzle;
		expect(easy.width).toBe(5);
		expect(hard.width).toBe(15);
		expect(solveLogically(easy, 1).solved).toBe(true);
	}, 30_000);

	it("aren't dull at the easy levels: few full or empty lines, and some Overlap steps", () => {
		for (const [level, overlaps] of [
			[1, 1],
			[2, 4],
		] as const) {
			for (let seed = 1; seed <= 10; seed++) {
				const { puzzle } = generateNonogram(level, new Random(seed));
				const { rows, columns } = cluesOf(puzzle);
				const dull = [...rows, ...columns].filter((c) => c.length === 0 || (c.length === 1 && c[0] === puzzle.width));
				expect(dull.length).toBeLessThanOrEqual(Math.floor(puzzle.width / 4));
				expect(solveLogically(puzzle, 1).uses.get('overlap') ?? 0).toBeGreaterThanOrEqual(overlaps);
			}
		}
	}, 30_000);

	it('makes the same puzzle from the same seed', () => {
		const options = { budgetMs: Infinity, attempts: 2 };
		expect(generateNonogram(4, new Random(3), options).puzzle).toEqual(generateNonogram(4, new Random(3), options).puzzle);
	});
});

describe('progress and hints', () => {
	const puzzle = parsePuzzle('5x5/.###.#...#####.#...#.###.')!;

	it('round-trips, sets cells, and knows when it is solved', () => {
		let p = emptyProgress(puzzle);
		p = setCells(p, [1, 2, 3], FILLED);
		p = setCells(p, [0], EMPTY);
		expect(parseProgress(serializeProgress(p), puzzle)).toEqual(p);
		expect(serializeProgress(p).slice(0, 5)).toBe('x###.');
		expect(parseProgress('abc', puzzle)).toBeNull();
		expect(isComplete(puzzle, p)).toBe(false);
		const solved = puzzle.solution.map((f) => (f ? FILLED : UNKNOWN)) as CellState[];
		expect(isComplete(puzzle, solved)).toBe(true);
		expect([...wrongCells(puzzle, setCells(p, [4], FILLED))]).toEqual([4]);
	});

	it('solves a whole puzzle by applying hints, and points out mistakes first', () => {
		const big = generateNonogram(6, new Random(2)).puzzle;
		let p = setCells(emptyProgress(big), [big.solution.indexOf(false)], FILLED);
		expect(findHint(big, p)!.kind).toBe('mistake');
		for (let i = 0; i < 500 && !isComplete(big, p); i++) {
			const hint = findHint(big, p)!;
			expect(hint.kind).not.toBe('reveal');
			p = applyHint(p, hint);
		}
		expect(isComplete(big, p)).toBe(true);
	}, 30_000);
});
