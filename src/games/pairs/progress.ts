/**
 * The player's cards: never seen, seen (face down again), face up (turned this turn, not a pair yet)
 * or found; and the turns taken (two cards each). Text form: per card `.` `s` `u` `o`, `/`, the turns.
 *
 * Two different cards stay face up until the next tap (no timer turns them back): that tap turns
 * them down and the tapped card up.
 */
import { partnerOf, type PairsPuzzle } from './puzzle';

export const UNSEEN = 0;
export const SEEN = 1;
export const UP = 2;
export const FOUND = 3;
export type CardState = typeof UNSEEN | typeof SEEN | typeof UP | typeof FOUND;

export interface PairsProgress {
	readonly cards: readonly CardState[];
	readonly turns: number;
}

const CHARS = '.suo';

export function emptyProgress(p: PairsPuzzle): PairsProgress {
	return { cards: p.cards.map(() => UNSEEN), turns: 0 };
}

export function serializeProgress(s: PairsProgress): string {
	return `${s.cards.map((c) => CHARS[c]).join('')}/${s.turns}`;
}

/** The progress, or null if it doesn't fit (more than two up, a lone found card) */
export function parseProgress(text: string, p: PairsPuzzle): PairsProgress | null {
	const match = /^([.suo]+)\/(0|[1-9]\d{0,4})$/.exec(text);
	if (!match || match[1]!.length !== p.cards.length) return null;
	const cards = [...match[1]!].map((ch) => CHARS.indexOf(ch) as CardState);
	if (cards.filter((c) => c === UP).length > 2) return null;
	if (cards.some((c, i) => c === FOUND && cards[partnerOf(p, i)] !== FOUND)) return null;
	return { cards, turns: Number(match[2]) };
}

export function isComplete(s: PairsProgress): boolean {
	return s.cards.every((c) => c === FOUND);
}

/** Most turns counted (the stored text allows five digits) */
const MAX_TURNS = 99_999;

/**
 * Turns a card (found ones can't be). While two different cards are up, any tap turns them back
 * first; a tap on one of them only does that.
 */
export function turn(p: PairsPuzzle, s: PairsProgress, card: number): PairsProgress {
	if (s.cards[card] === FOUND) return s;
	let cards = [...s.cards];
	let up = cards.flatMap((c, i) => (c === UP ? [i] : []));
	if (up.length === 2 && up.includes(card)) return { cards: cards.map((c) => (c === UP ? SEEN : c)), turns: s.turns };
	if (up.length === 1 && up[0] === card) return s;
	if (up.length === 2) {
		// (two different ones from the last turn go face down first)
		for (const i of up) cards[i] = SEEN;
		up = [];
	}
	if (up.length === 1) {
		const first = up[0]!;
		if (p.cards[first] === p.cards[card]) {
			cards[first] = FOUND;
			cards[card] = FOUND;
		} else cards[card] = UP;
		return { cards, turns: Math.min(MAX_TURNS, s.turns + 1) };
	}
	cards[card] = UP;
	return { cards, turns: s.turns };
}

/** A fresh game: no card turned yet (it starts by showing every card for a while) */
export function isFresh(s: PairsProgress): boolean {
	return s.turns === 0 && s.cards.every((c) => c === UNSEEN);
}

/** After the cards were all shown: every card counts as seen (hints may then point to any pair) */
export function seeAll(s: PairsProgress): PairsProgress {
	return { cards: s.cards.map((c) => (c === UNSEEN ? SEEN : c)), turns: s.turns };
}

/** Finds a pair at once (a hint): both cards found, as one turn */
export function findPair(p: PairsPuzzle, s: PairsProgress, card: number): PairsProgress {
	const partner = partnerOf(p, card);
	const cards = s.cards.map((c) => (c === UP ? SEEN : c));
	cards[card] = FOUND;
	cards[partner] = FOUND;
	return { cards, turns: Math.min(MAX_TURNS, s.turns + 1) };
}
