import { describe, expect, it } from 'vitest';
import { generateMines, MINES_LEVELS } from '../../src/games/mines/generator';
import { applyHint, findHint } from '../../src/games/mines/hints';
import { findStep, flood, solveLogically } from '../../src/games/mines/logic';
import { BLOWN, chord, emptyProgress, FLAG, HIDDEN, isComplete, minesLeft, OPEN, parseProgress, reveal, serializeProgress, toggleFlag } from '../../src/games/mines/progress';
import { around, makePuzzle, parsePuzzle, serializePuzzle, type MinesPuzzle } from '../../src/games/mines/puzzle';
import { Random } from '../../src/games/random';

/** Every way to place mines on the unknown cells that fits all open numbers (and the known mines) */
function layouts(p: MinesPuzzle, open: readonly boolean[], known: readonly boolean[]): boolean[][] {
	const unknown = p.mine.flatMap((_, c) => (!open[c] && !known[c] ? [c] : []));
	const result: boolean[][] = [];
	for (let bits = 0; bits < 1 << unknown.length; bits++) {
		const mine = [...known];
		unknown.forEach((c, i) => (mine[c] = (bits & (1 << i)) !== 0));
		if (open.every((o, c) => !o || (!mine[c] && around(p, c).filter((n) => mine[n]).length === p.count[c]))) result.push(mine);
	}
	return result;
}

describe('Mines', () => {
	it('round-trips puzzles and refuses mines at the start', () => {
		const p = generateMines(1, new Random(1));
		expect(parsePuzzle(serializePuzzle(p))).toEqual(p);
		const mine = [...p.mine];
		mine[around(p, p.start)[0]!] = true;
		expect(makePuzzle(p.width, p.height, p.start, mine)).toBeNull();
		expect(parsePuzzle('5x5/0/' + '.'.repeat(25))).toBeNull(); // no mine at all
	});

	it('steps are sound: they hold for every layout the open numbers allow', () => {
		const random = new Random(9);
		let steps = 0;
		for (let i = 0; i < 300 && steps < 150; i++) {
			// a small board, partly solved: some safe cells open, some mines known
			const size = 5;
			const mine = Array.from({ length: size * size }, () => random.next() < 0.22);
			const start = random.int(size * size);
			for (const c of [start, ...around({ width: size, height: size }, start)]) mine[c] = false;
			const p = makePuzzle(size, size, start, mine);
			if (!p) continue;
			const open = p.mine.map(() => false);
			flood(p, open, p.start);
			p.mine.forEach((m, c) => !m && random.next() < 0.3 && flood(p, open, c));
			const known = p.mine.map((m) => m && random.next() < 0.3);
			const unknownCount = p.mine.filter((_, c) => !open[c] && !known[c]).length;
			if (unknownCount > 16) continue;
			const step = findStep(p, open, known);
			if (!step) continue;
			const all = layouts(p, open, known);
			for (const l of all) {
				for (const c of step.safe) expect(l[c], `${serializePuzzle(p)} ${step.rule}`).toBe(false);
				for (const c of step.mines) expect(l[c], `${serializePuzzle(p)} ${step.rule}`).toBe(true);
			}
			steps++;
		}
		expect(steps).toBeGreaterThan(50);
	});

	it('makes puzzles the rules solve at every level', () => {
		for (const level of MINES_LEVELS) {
			const p = generateMines(level, new Random(level * 3));
			expect(solveLogically(p).solved).toBe(true);
		}
	});
});

describe('Mines progress and hints', () => {
	it('a 0 left beside a hidden cell (a flag stopped the opening) makes that cell safe', () => {
		const puzzle = generateMines(1, new Random(2));
		const s0 = puzzle.mine.map(() => HIDDEN as typeof HIDDEN | typeof FLAG | typeof OPEN);
		const zero = puzzle.count.findIndex((n, c) => n === 0 && !puzzle.mine[c] && around(puzzle, c).length === 8);
		const beside = around(puzzle, zero)[0]!;
		const flagged = toggleFlag(s0, beside);
		const opened = reveal(puzzle, flagged, zero);
		expect(opened[beside]).toBe(FLAG);
		const hidden = toggleFlag(opened, beside);
		const hint = findHint(puzzle, hidden)!;
		expect(hint.kind).toBe('step');
		expect(hint.safe).toContain(beside);
	});

	const p = generateMines(2, new Random(4));

	it('starts with the opening area open; flags stop an opening; a mine shows as a mistake', () => {
		const s = emptyProgress(p);
		expect(s[p.start]).toBe(OPEN);
		expect(parseProgress(serializeProgress(s), p)).toEqual(s);
		const aMine = p.mine.indexOf(true);
		const blown = reveal(p, s, aMine);
		expect(blown[aMine]).toBe(BLOWN);
		expect(minesLeft(p, blown)).toBe(p.mines - 1);
		expect(parseProgress(serializeProgress(blown).replace('x', 'o'), p)).toBeNull();
		const flagged = toggleFlag(s, aMine);
		expect(flagged[aMine]).toBe(FLAG);
		expect(reveal(p, flagged, aMine)).toBe(flagged);
	});

	it('a number with its mines flagged opens its other neighbours', () => {
		let s = emptyProgress(p);
		const number = s.findIndex((v, c) => v === OPEN && p.count[c]! > 0 && around(p, c).some((n) => s[n] === HIDDEN && !p.mine[n]));
		expect(number).toBeGreaterThanOrEqual(0);
		expect(chord(p, s, number)).toBe(s);
		for (const n of around(p, number)) if (p.mine[n]) s = toggleFlag(s, n);
		const opened = chord(p, s, number);
		expect(around(p, number).every((n) => p.mine[n] || opened[n] === OPEN)).toBe(true);
	});

	it('hints solve a whole puzzle, and take wrong flags away first', () => {
		for (const level of [1, 3, 5]) {
			const puzzle = generateMines(level, new Random(level + 10));
			let s = emptyProgress(puzzle);
			const safe = puzzle.mine.findIndex((m, c) => !m && s[c] === HIDDEN);
			s = toggleFlag(s, safe);
			const first = findHint(puzzle, s)!;
			expect(first.kind).toBe('mistake');
			for (let hint = findHint(puzzle, s), i = 0; hint && i < 500; hint = findHint(puzzle, s), i++) {
				expect(hint.kind).not.toBe('reveal');
				s = applyHint(puzzle, s, hint);
			}
			expect(isComplete(puzzle, s)).toBe(true);
		}
	});
});
