/** Hints: a pair whose two cards have both been seen; else, which card to try next. */
import { findPair, FOUND, SEEN, UNSEEN, UP, type PairsProgress } from './progress';
import { partnerOf, type PairsPuzzle } from './puzzle';

export interface PairsHint {
	readonly title: string;
	readonly technique: null;
	readonly nudge: string;
	readonly explanation: string;
	readonly result: string;
	readonly tip: string | null;
	/** Stage 2 shows `first`, stage 3 both */
	readonly first: number;
	readonly second: number;
}

export function findHint(p: PairsPuzzle, s: PairsProgress): PairsHint | null {
	const known = (c: number) => s.cards[c] === SEEN || s.cards[c] === UP;
	// mid-turn (one card up), that card first: its partner is the one to tap
	const up = s.cards.flatMap((c, i) => (c === UP ? [i] : []));
	const order = up.length === 1 ? [up[0]!, ...s.cards.keys()] : [...s.cards.keys()];
	for (const c of order) {
		if (known(c) && known(partnerOf(p, c))) {
			return {
				title: 'A pair you’ve seen',
				technique: null,
				nudge: 'You’ve already seen both cards of a pair. Where was the other one?',
				explanation: 'This is one of them.',
				result: 'And this is its partner.',
				tip: null,
				first: c,
				second: partnerOf(p, c),
			};
		}
	}
	const open = s.cards.findIndex((c) => c !== FOUND);
	if (open < 0) return null;
	const fresh = s.cards.findIndex((c) => c === UNSEEN);
	return {
		title: 'Something new',
		technique: null,
		nudge: 'No pair has been seen twice yet: turn cards you haven’t seen, and remember where things are.',
		explanation: fresh >= 0 ? 'This card hasn’t been turned yet.' : 'Here’s a card to start with.',
		result: 'Its partner is here.',
		tip: null,
		first: fresh >= 0 ? fresh : open,
		second: partnerOf(p, fresh >= 0 ? fresh : open),
	};
}

export function applyHint(p: PairsPuzzle, s: PairsProgress, hint: PairsHint): PairsProgress {
	return findPair(p, s, hint.first);
}
