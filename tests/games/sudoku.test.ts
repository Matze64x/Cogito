/** The Sudoku engine: puzzles, the solvers, techniques, generating, progress and hints. */
import { describe, expect, it } from 'vitest';
import { combinations, fillOptions } from '../../src/games/sudoku/combinations';
import { generateKiller, generateSudoku } from '../../src/games/sudoku/generator';
import { LEVELS } from '../../src/games/levels';
import { bit, cellAt, setOf, type Digit } from '../../src/games/sudoku/geometry';
import { Grid, rulesOf } from '../../src/games/sudoku/grid';
import { applyHint, findHint } from '../../src/games/sudoku/hints';
import { applyStep, findStep, isSound, matchesSolution, solveLogically } from '../../src/games/sudoku/logic';
import {
	cellValues,
	conflicts,
	emptyProgress,
	enterDigit,
	erase,
	fillNotes,
	isComplete,
	parseProgress,
	serializeProgress,
	shownNotes,
	setNote,
	toggleNote,
	type SudokuProgress,
} from '../../src/games/sudoku/progress';
import { parsePuzzle, serializePuzzle, type SudokuPuzzle } from '../../src/games/sudoku/puzzle';
import { Random } from '../../src/games/random';
import { countSolutions } from '../../src/games/sudoku/solver';
import { TECHNIQUES } from '../../src/games/sudoku/techniques';
import { GUIDE } from '../../src/games/sudoku/guide';

/** A well-known puzzle (one solution) and its solution */
const CLASSIC = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const CLASSIC_SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';

describe('puzzles', () => {
	it('reads and writes the text form', () => {
		const p = parsePuzzle(`${CLASSIC}/${CLASSIC_SOLUTION}`)!;
		expect(p.givens.filter((d) => d).length).toBe(30);
		expect(serializePuzzle(p)).toBe(`${CLASSIC}/${CLASSIC_SOLUTION}`);
		const killer = generateKiller('easy', new Random(3)).puzzle;
		expect(parsePuzzle(serializePuzzle(killer))).toEqual(killer);
	});

	it('refuses puzzles that contradict their solution', () => {
		expect(parsePuzzle(`${CLASSIC.replace('53', '35')}/${CLASSIC_SOLUTION}`)).toBeNull();
		expect(parsePuzzle(`${CLASSIC}/${CLASSIC_SOLUTION.replace('534', '543')}`)).toBeNull();
		const killer = serializePuzzle(generateKiller('easy', new Random(3)).puzzle);
		const parts = killer.split('/');
		parts[3] = parts[3]!.replace(/^\d+/, (n) => String(Number(n) + 1));
		expect(parsePuzzle(parts.join('/'))).toBeNull();
	});
});

describe('solvers', () => {
	it('counts solutions by search', () => {
		const p = parsePuzzle(`${CLASSIC}/${CLASSIC_SOLUTION}`)!;
		expect(countSolutions(p)).toBe(1);
		expect(countSolutions({ givens: p.givens.map((d, i) => (i < 5 ? d : 0)), cages: [] })).toBe(2);
	});

	it('solves logically, like a person', () => {
		const p = parsePuzzle(`${CLASSIC}/${CLASSIC_SOLUTION}`)!;
		const result = solveLogically(p);
		expect(result.solved).toBe(true);
		expect(matchesSolution(result.grid, p.solution)).toBe(true);
		expect(result.tier).toBe(1);
	});

	it('knows which digits make a cage', () => {
		expect(combinations(2, 3)).toEqual([setOf([1, 2])]);
		expect(combinations(2, 10)).toHaveLength(4);
		expect(combinations(3, 24)).toEqual([setOf([7, 8, 9])]);
		// two cells of 10 in different houses may repeat a digit (5+5); in a cage they can't
		const cells = [cellAt(0, 0), cellAt(4, 4)];
		expect(fillOptions(cells, [0x1ff, 0x1ff], 10, false).perCell[0]! & bit(5)).toBeTruthy();
		expect(fillOptions(cells, [0x1ff, 0x1ff], 10, true).perCell[0]! & bit(5)).toBe(0);
	});
});

/** Steps of the logical solver on a puzzle, each checked against the solution */
function checkSteps(puzzle: SudokuPuzzle, used: Set<string>) {
	const grid = Grid.start(rulesOf(puzzle));
	for (let step; (step = findStep(grid)); ) {
		expect(isSound(step, puzzle.solution), `${step.technique}: ${step.explanation}`).toBe(true);
		expect(step.placements.length + step.eliminations.length).toBeGreaterThan(0);
		expect(step.nudge && step.explanation).toBeTruthy();
		used.add(step.technique);
		applyStep(grid, step);
	}
	expect(matchesSolution(grid, puzzle.solution)).toBe(true);
}

describe('generating', () => {
	it('makes puzzles with one solution that the techniques solve soundly, at every level', () => {
		const used = new Set<string>();
		for (const level of LEVELS) {
			const sudoku = generateSudoku(level, new Random(1), { budgetMs: 800 }).puzzle;
			expect(countSolutions(sudoku)).toBe(1);
			checkSteps(sudoku, used);
			const killer = generateKiller(level, new Random(1), { budgetMs: 800 }).puzzle;
			// (the easier Killers start with a few givens, the harder ones with none)
			expect(killer.givens.filter((d) => d).length > 0).toBe(level === 'easy' || level === 'medium');
			expect(countSolutions(killer)).toBe(1);
			checkSteps(killer, used);
		}
		// most techniques come up (the rare ones are covered by their own tests)
		expect(used.size).toBeGreaterThanOrEqual(10);
	}, 120_000);

	it('makes the same puzzle from the same seed', () => {
		// (no time budget: wall-clock limits would make it depend on the machine's speed)
		const options = { budgetMs: Infinity, attempts: 3 };
		expect(generateSudoku('medium', new Random(7), options).puzzle).toEqual(generateSudoku('medium', new Random(7), options).puzzle);
	});

	it('has a guide entry for every technique', () => {
		for (const t of TECHNIQUES) expect(GUIDE[t.id].summary, t.id).toBeTruthy();
	});
});

describe('techniques on known positions', () => {
	/** A grid with the given candidates per cell (all cells empty) */
	function gridWith(candidates: Record<number, Digit[]>): Grid {
		const p = parsePuzzle(`${'.'.repeat(81)}/${CLASSIC_SOLUTION}`)!;
		const grid = Grid.start(rulesOf(p));
		for (const [cell, digits] of Object.entries(candidates)) grid.candidates[Number(cell)] = setOf(digits);
		return grid;
	}

	it('finds an X-Wing', () => {
		// 7 only in columns 2 and 6 of rows 1 and 5
		const all: Digit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
		const no7: Digit[] = [1, 2, 3, 4, 5, 6, 8, 9];
		const cand: Record<number, Digit[]> = {};
		for (let c = 0; c < 81; c++) cand[c] = all;
		for (const r of [0, 4]) for (let col = 0; col < 9; col++) cand[cellAt(r, col)] = col === 1 || col === 5 ? all : no7;
		const step = TECHNIQUES.find((t) => t.id === 'x-wing')!.find(gridWith(cand))!;
		expect(step.technique).toBe('x-wing');
		expect(step.eliminations.every((e) => e.digits === bit(7))).toBe(true);
		expect(step.eliminations.map((e) => e.cell)).toContain(cellAt(2, 1));
	});

	it('finds an XY-Wing', () => {
		const all: Digit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
		const cand: Record<number, Digit[]> = {};
		for (let c = 0; c < 81; c++) cand[c] = all;
		cand[cellAt(0, 0)] = [1, 2]; // pivot
		cand[cellAt(0, 5)] = [1, 3]; // sees the pivot in row 1
		cand[cellAt(5, 0)] = [2, 3]; // sees the pivot in column 1
		const step = TECHNIQUES.find((t) => t.id === 'xy-wing')!.find(gridWith(cand))!;
		expect(step.cells).toEqual([cellAt(0, 0), cellAt(0, 5), cellAt(5, 0)]);
		expect(step.eliminations).toEqual([{ cell: cellAt(5, 5), digits: bit(3) }]);
	});
});

describe('progress', () => {
	const puzzle = parsePuzzle(`${CLASSIC}/${CLASSIC_SOLUTION}`)!;
	const empty = cellAt(0, 2);

	it('round-trips its text form', () => {
		let p: SudokuProgress = emptyProgress();
		p = enterDigit(puzzle, p, empty, 4, 'manual');
		p = toggleNote(puzzle, p, cellAt(0, 3), 6, 'manual');
		p = toggleNote(puzzle, p, cellAt(0, 5), 8, 'automatic');
		expect(parseProgress(serializeProgress(p), puzzle)).toEqual(p);
		expect(parseProgress(serializeProgress(enterDigit(puzzle, p, 0, 1, 'manual')), puzzle)).toEqual(p); // givens stay
	});

	it('sets a note on or off whatever it was (dragging), and leaves filled cells and ruled-out digits alone', () => {
		const p = emptyProgress();
		const on = setNote(puzzle, p, empty, 4, true, 'manual');
		expect(on.notes[empty]).toBe(bit(4));
		expect(setNote(puzzle, on, empty, 4, true, 'manual')).toBe(on);
		expect(setNote(puzzle, on, empty, 4, false, 'manual').notes[empty]).toBe(0);
		expect(setNote(puzzle, p, 0, 4, true, 'manual')).toBe(p); // a given
		// automatic: hiding strikes the candidate out, showing takes the strike back; a digit the
		// cell sees can't be shown
		const struck = setNote(puzzle, p, empty, 4, false, 'automatic');
		expect(struck.struck[empty]).toBe(bit(4));
		expect(setNote(puzzle, struck, empty, 4, true, 'automatic').struck[empty]).toBe(0);
		const seen = puzzle.givens[1]! as Digit;
		expect(setNote(puzzle, p, empty, seen, true, 'automatic')).toBe(p);
		expect(setNote(puzzle, p, empty, seen, false, 'automatic')).toBe(p);
	});

	it('removes a placed digit from the notes it sees with assisted notes only', () => {
		const filled = fillNotes(puzzle, emptyProgress());
		const assisted = enterDigit(puzzle, filled, empty, 4, 'assisted');
		expect(assisted.notes[cellAt(0, 3)]! & bit(4)).toBe(0);
		expect(enterDigit(puzzle, filled, empty, 4, 'manual').notes[cellAt(0, 3)]).toBe(filled.notes[cellAt(0, 3)]);
	});

	it('shows automatic notes as the candidates not struck out', () => {
		const p = toggleNote(puzzle, emptyProgress(), empty, 1, 'automatic');
		const shown = shownNotes(puzzle, p, 'automatic');
		expect(shown[empty]).toBe(setOf([2, 4]));
	});

	it('finds conflicts and completion', () => {
		const p = enterDigit(puzzle, emptyProgress(), empty, 5, 'manual');
		expect([...conflicts(puzzle, p)]).toEqual([empty]);
		expect(erase(puzzle, p, empty).values[empty]).toBe(0);
		const solved = { ...emptyProgress(), values: puzzle.solution.map((d, i) => (puzzle.givens[i] ? 0 : d)) };
		expect(isComplete(puzzle, solved)).toBe(true);
	});
});

describe('hints', () => {
	const puzzle = parsePuzzle(`${CLASSIC}/${CLASSIC_SOLUTION}`)!;

	it('points out a wrong digit first', () => {
		const p = enterDigit(puzzle, emptyProgress(), cellAt(0, 2), 2, 'manual');
		const hint = findHint(puzzle, p, 'manual')!;
		expect(hint.kind).toBe('mistake');
		expect(applyHint(puzzle, p, hint, 'manual').values[cellAt(0, 2)]).toBe(0);
	});

	it('points out notes that lack the right digit', () => {
		const p = toggleNote(puzzle, emptyProgress(), cellAt(0, 2), 1, 'manual');
		const hint = findHint(puzzle, p, 'manual')!;
		expect(hint.kind).toBe('missing-note');
		expect(applyHint(puzzle, p, hint, 'manual').notes[cellAt(0, 2)]).toBe(setOf([1, 4]));
	});

	it('solves a whole puzzle by applying hints, in every notes mode', () => {
		for (const mode of ['manual', 'assisted', 'automatic'] as const) {
			let p = emptyProgress();
			for (let i = 0; i < 400 && !isComplete(puzzle, p); i++) {
				const hint = findHint(puzzle, p, mode)!;
				expect(hint.kind).toBe('step');
				p = applyHint(puzzle, p, hint, mode);
			}
			expect(isComplete(puzzle, p), mode).toBe(true);
		}
		const killer = generateKiller('medium', new Random(11)).puzzle;
		let p = emptyProgress();
		for (let i = 0; i < 1000 && !isComplete(killer, p); i++) p = applyHint(killer, p, findHint(killer, p, 'assisted')!, 'assisted');
		expect(cellValues(killer, p)).toEqual(killer.solution);
	});
});
