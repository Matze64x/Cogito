/**
 * Hints: the next move of a way to sort the stacks from here. From a dead end (no way left, which
 * happens easily here), the way back: the latest earlier position that can still be sorted.
 */
import { COLOR_NAMES } from '../palette';
import { colorOf, moveCount } from './puzzle';
import { move, type StacksProgress } from './progress';
import { solve } from './solver';
import type { StacksPuzzle } from './puzzle';

export interface StacksHint {
	readonly title: string;
	readonly technique: null;
	readonly nudge: string;
	readonly explanation: string;
	readonly result: string;
	readonly tip: string | null;
	/** The move to make (null: go back instead) */
	readonly move: { readonly from: number; readonly to: number } | null;
	/** Going back: the earlier position to return to, and how many moves back it is */
	readonly back: { readonly to: StacksProgress; readonly moves: number } | null;
}

const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

/** "Stack 3" (counted from 1, left to right then the next row) */
export const stackName = (i: number) => `stack ${i + 1}`;

/**
 * The hint from `s`; `history` are the earlier positions, oldest first (the undo history), to go back
 * to from a dead end (if none of them can be sorted either: the start). Null once solved.
 */
export function findHint(p: StacksPuzzle, s: StacksProgress, history: readonly StacksProgress[]): StacksHint | null {
	const way = solve(s.stacks, p.capacity);
	if (way) {
		const next = way.moves[0];
		if (!next) return null;
		const top = s.stacks[next.from]!;
		const color = COLOR_NAMES[colorOf(top.at(-1)!)]!;
		const count = moveCount(s.stacks, p.capacity, next.from, next.to);
		const target = s.stacks[next.to]!;
		return {
			title: 'The next move',
			technique: null,
			nudge: way.fewest
				? `From here it takes ${plural(way.moves.length, 'move')} at the fewest. Which color can be gathered, and where is there room for it?`
				: `There is a way from here in about ${plural(way.moves.length, 'move')}. Which color can be gathered, and where is there room for it?`,
			explanation: target
				? `The ${color} ${count === 1 ? 'block' : 'blocks'} on top of ${stackName(next.from)} can go onto the ${color} on ${stackName(next.to)}.`
				: `The ${color} ${count === 1 ? 'block' : 'blocks'} on top of ${stackName(next.from)} can go to the empty ${stackName(next.to)}, to free what lies below.`,
			result: `Move the ${color} from ${stackName(next.from)} to ${stackName(next.to)}.`,
			tip: null,
			move: next,
			back: null,
		};
	}
	for (let i = history.length - 1; i >= 0; i--) {
		const earlier = history[i]!;
		if (!solve(earlier.stacks, p.capacity)) continue;
		const moves = history.length - i;
		return {
			title: 'A dead end',
			technique: null,
			nudge: 'From here the stacks can’t all be sorted any more, whatever you move.',
			explanation: `${plural(moves, 'move')} back, they still can: go back there and try another way.`,
			result: `Go back ${plural(moves, 'move')}.`,
			tip: null,
			move: null,
			back: { to: earlier, moves },
		};
	}
	if (s.stacks.join() === p.stacks.join()) return null;
	return {
		title: 'A dead end',
		technique: null,
		nudge: 'From here the stacks can’t all be sorted any more, whatever you move.',
		explanation: 'From the start they can: begin again and try another way.',
		result: 'Start over.',
		tip: null,
		move: null,
		back: { to: { stacks: p.stacks, moves: s.moves }, moves: 0 },
	};
}

export function applyHint(p: StacksPuzzle, s: StacksProgress, hint: StacksHint): StacksProgress {
	if (hint.back) return hint.back.to;
	return hint.move ? move(p, s, hint.move.from, hint.move.to) : s;
}
