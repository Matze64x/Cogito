import { describe, expect, it } from 'vitest';
import { generateStacks, STACKS_LEVELS } from '../../src/games/stacks/generator';
import { applyHint, findHint } from '../../src/games/stacks/hints';
import { emptyProgress, isComplete, move, parseProgress, serializeProgress, type StacksProgress } from '../../src/games/stacks/progress';
import { applyMove, isSolved, moveCount, parsePuzzle, serializePuzzle, type Stacks } from '../../src/games/stacks/puzzle';
import { goodWay, movesFrom, solve } from '../../src/games/stacks/solver';
import { Random } from '../../src/games/random';

/** The fewest moves by plain breadth-first search over every move (for small positions) */
function fewestByBreadth(start: Stacks, capacity: number): number | null {
	let layer: Stacks[] = [start];
	const seen = new Set([start.join(',')]);
	for (let depth = 0; layer.length; depth++) {
		const next: Stacks[] = [];
		for (const stacks of layer) {
			if (isSolved(stacks, capacity)) return depth;
			for (let from = 0; from < stacks.length; from++)
				for (let to = 0; to < stacks.length; to++) {
					if (!moveCount(stacks, capacity, from, to)) continue;
					const after = applyMove(stacks, capacity, { from, to });
					const key = after.join(',');
					if (!seen.has(key)) {
						seen.add(key);
						next.push(after);
					}
				}
		}
		layer = next;
	}
	return null;
}

describe('Stacks', () => {
	it('moves the whole run of one color on top, as many as fit, only onto its color or an empty stack', () => {
		const stacks = ['abb', 'ab', '', 'aab'];
		expect(moveCount(stacks, 4, 0, 1)).toBe(2);
		expect(applyMove(stacks, 4, { from: 0, to: 1 })).toEqual(['a', 'abbb', '', 'aab']);
		expect(moveCount(stacks, 4, 0, 3)).toBe(1);
		expect(moveCount(stacks, 4, 0, 2)).toBe(2);
		expect(moveCount(stacks, 4, 3, 0)).toBe(1);
		expect(moveCount(['abb', 'aaa', 'b', ''], 4, 2, 1)).toBe(0);
		expect(moveCount(stacks, 4, 2, 0)).toBe(0);
		expect(moveCount(stacks, 4, 1, 1)).toBe(0);
	});

	it('reads and writes puzzles; refuses wrong counts, solved ones and strange letters', () => {
		const p = parsePuzzle('4/abab,baba,,/5')!;
		expect(p).toEqual({ capacity: 4, stacks: ['abab', 'baba', '', ''], fewest: 5, exact: true });
		expect(serializePuzzle(p)).toBe('4/abab,baba,,/5');
		expect(parsePuzzle('4/abab,bab,,/5')).toBeNull();
		expect(parsePuzzle('4/aaaa,bbbb,,/1')).toBeNull();
		expect(parsePuzzle('4/abab,baba,,')).toBeNull();
		expect(parsePuzzle('4/abzb,bzba,,/5')).toBeNull();
		expect(parsePuzzle('4/ababa,bab,,/5')).toBeNull();
	});

	it('finds the fewest moves, as a plain search over every move does', () => {
		const random = new Random(5);
		for (let i = 0; i < 25; i++) {
			const p = generateStacks(1, random);
			const way = solve(p.stacks, p.capacity, 100_000)!;
			expect(way.fewest).toBe(true);
			expect(way.moves.length).toBe(fewestByBreadth(p.stacks, p.capacity));
			expect(p.fewest).toBe(way.moves.length);
			let stacks = p.stacks;
			for (const m of way.moves) stacks = applyMove(stacks, p.capacity, m);
			expect(isSolved(stacks, p.capacity)).toBe(true);
		}
	});

	it('knows a dead end', () => {
		// (every stack full, two of them mixed: no move at all)
		expect(solve(['abab', 'baba', 'cccc'], 4)).toBeNull();
		// (moves left, but none ever frees a stack)
		expect(solve(['abca', 'bcab', 'cabc', 'a'], 4)).toBeNull();
		expect(fewestByBreadth(['abca', 'bcab', 'cabc', 'a'], 4)).toBeNull();
	});

	it('makes mixed puzzles per level that can be sorted', () => {
		for (const level of STACKS_LEVELS) {
			const p = generateStacks(level, new Random(level));
			expect(parsePuzzle(serializePuzzle(p))).toEqual(p);
			expect(p.stacks.filter((s) => s === '').length).toBe(2);
			expect(p.fewest).toBeGreaterThan(level * 4);
		}
	});

	it('stores stacks and moves; refuses progress of other colors or another number of stacks', () => {
		const p = parsePuzzle('4/abab,baba,,/5')!;
		const s = move(p, emptyProgress(p), 0, 2);
		expect(s).toEqual({ stacks: ['aba', 'baba', 'b', ''], moves: 1 });
		expect(move(p, s, 3, 0)).toBe(s);
		expect(parseProgress(serializeProgress(s), p)).toEqual(s);
		expect(parseProgress('aba,baba,b/1', p)).toBeNull();
		expect(parseProgress('aca,caca,c,/1', p)).toBeNull();
		expect(parseProgress('aba,baba,bb,/1', p)).toBeNull();
	});

	it('hints lead to the end; from a dead end they go back to where it can still be done', () => {
		const p = generateStacks(2, new Random(4));
		let s = emptyProgress(p);
		for (let hint = findHint(p, s, []); hint; hint = findHint(p, s, [])) s = applyHint(p, s, hint);
		expect(isComplete(p, s)).toBe(true);

		// play at random into a dead end, then ask
		let history: StacksProgress[] = [];
		for (let seed = 1; ; seed++) {
			const random = new Random(seed);
			history = [];
			s = emptyProgress(p);
			for (let i = 0; i < 200 && solve(s.stacks, p.capacity); i++) {
				const moves = movesFrom(s.stacks, p.capacity);
				if (!moves.length) break;
				history.push(s);
				const m = random.pick(moves);
				s = move(p, s, m.from, m.to);
			}
			if (solve(s.stacks, p.capacity) === null) break;
		}
		const back = findHint(p, s, history)!;
		expect(back.back).not.toBeNull();
		expect(back.back!.to).toBe(history.at(-back.back!.moves));
		expect(solve(applyHint(p, s, back).stacks, p.capacity)).toBeTruthy();
		// (without history: from the start)
		expect(findHint(p, s, [])!.back!.to.stacks).toEqual(p.stacks);
	});
});

describe('Stacks with doubled colors', () => {
	it('reads colors that fill two stacks, and the shortest way found (~)', () => {
		const p = parsePuzzle('4/aaab,abbb,abab,bbaa,,/~9')!;
		expect(p).toMatchObject({ fewest: 9, exact: false });
		expect(serializePuzzle(p)).toBe('4/aaab,abbb,abab,bbaa,,/~9');
		expect(isSolved(['aaaa', 'bbbb', 'aaaa', 'bbbb', '', ''], 4)).toBe(true);
		// (a color neither once nor twice a stack's worth)
		expect(parsePuzzle('4/aaab,abbb,abab,bba,,/~9')).toBeNull();
	});

	it('the top levels double colors; the way stored sorts the stacks', () => {
		for (const level of [6, 7]) {
			const p = generateStacks(level, new Random(level));
			expect(p.exact).toBe(false);
			const counts = new Map<string, number>();
			for (const ch of p.stacks.join('')) counts.set(ch, (counts.get(ch) ?? 0) + 1);
			expect([...counts.values()].some((n) => n === 8)).toBe(true);
			const way = goodWay(p.stacks, p.capacity)!;
			let stacks = p.stacks;
			for (const m of way.moves) stacks = applyMove(stacks, p.capacity, m);
			expect(isSolved(stacks, p.capacity)).toBe(true);
			expect(way.moves.length).toBe(p.fewest);
		}
	});

	it('progress keeps the same blocks', () => {
		const p = parsePuzzle('4/aaab,abbb,abab,bbaa,,/~9')!;
		expect(parseProgress('aaab,abbb,abab,bbaa,,/0', p)).not.toBeNull();
		expect(parseProgress('aaab,abbb,abab,bbbb,,/0', p)).toBeNull();
	});
});
