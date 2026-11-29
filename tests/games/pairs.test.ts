import { describe, expect, it } from 'vitest';
import { generatePairs, PAIRS_LEVELS } from '../../src/games/pairs/generator';
import { applyHint, findHint } from '../../src/games/pairs/hints';
import { emptyProgress, FOUND, isComplete, isFresh, parseProgress, seeAll, SEEN, serializeProgress, turn, UP } from '../../src/games/pairs/progress';
import { parsePuzzle, partnerOf, serializePuzzle } from '../../src/games/pairs/puzzle';
import { Random } from '../../src/games/random';

describe('Pairs', () => {
	it('makes every symbol twice, at every level', () => {
		for (const level of PAIRS_LEVELS) {
			const p = generatePairs(level, new Random(level));
			expect(parsePuzzle(serializePuzzle(p))).toEqual(p);
			expect(new Set(p.cards).size).toBe(p.cards.length / 2);
		}
		expect(parsePuzzle('2x2/00000001')).toBeNull(); // a symbol three times, another once
		expect(parsePuzzle('2x2/00001010')).not.toBeNull();
	});

	it('turns: a pair stays up, two different ones go down at the next tap', () => {
		const p = parsePuzzle('2x2/00100010')!; // cards 0 and 2 alike, 1 and 3 alike
		let s = emptyProgress(p);
		s = turn(p, s, 0);
		s = turn(p, s, 1);
		expect(s.cards).toEqual([UP, UP, 0, 0]);
		expect(s.turns).toBe(1);
		expect(turn(p, s, 0)).toBe(s); // (a face-up card can't be turned)
		s = turn(p, s, 2);
		expect(s.cards).toEqual([SEEN, SEEN, UP, 0]);
		s = turn(p, s, 0);
		expect(s.cards).toEqual([FOUND, SEEN, FOUND, 0]);
		expect(parseProgress(serializeProgress(s), p)).toEqual(s);
		expect(parseProgress('o.../0', p)).toBeNull(); // a found card without its partner
		expect(parseProgress('uuu./0', p)).toBeNull();
	});

	it('a fresh game: after the first look, every card counts as seen', () => {
		const p = generatePairs(1, new Random(2));
		const s = emptyProgress(p);
		expect(isFresh(s)).toBe(true);
		const seen = seeAll(s);
		expect(isFresh(seen)).toBe(false);
		expect(seen.cards.every((c) => c === SEEN)).toBe(true);
		expect(findHint(p, seen)!.title).toBe('A pair you’ve seen');
	});

	it('hints point to a pair seen twice first, and find every pair', () => {
		const p = generatePairs(3, new Random(5));
		let s = emptyProgress(p);
		const a = 0;
		const b = partnerOf(p, a);
		const other = [...p.cards.keys()].find((c) => c !== a && c !== b)!;
		s = turn(p, turn(p, s, a), other);
		const otherPartner = partnerOf(p, other);
		s = turn(p, turn(p, s, b), otherPartner === a ? other : [...p.cards.keys()].find((c) => c !== a && c !== b && c !== other)!);
		const hint = findHint(p, s)!;
		expect(hint.title).toBe('A pair you’ve seen');
		expect(p.cards[hint.first]).toBe(p.cards[hint.second]);
		for (let h = findHint(p, s); h; h = findHint(p, s)) s = applyHint(p, s, h);
		expect(isComplete(s)).toBe(true);
	});
});
