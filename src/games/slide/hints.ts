/** Hints: the next move of a shortest way out, shown in stages (how far, which block, where to). */
import { bestMove } from './solver';
import { moveBlock, type SlideProgress } from './progress';
import type { SlidePuzzle } from './puzzle';

export interface SlideHint {
	readonly title: string;
	readonly technique: null;
	readonly nudge: string;
	readonly explanation: string;
	readonly result: string;
	readonly tip: string | null;
	readonly block: number;
	readonly to: number;
}

const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

export function findHint(puzzle: SlidePuzzle, p: SlideProgress): SlideHint | null {
	const best = bestMove(puzzle, p.at);
	if (!best?.move) return null;
	const { block, to } = best.move;
	const b = puzzle.blocks[block]!;
	const way = b.horizontal ? (to > p.at[block]! ? 'right' : 'left') : to > p.at[block]! ? 'down' : 'up';
	return {
		title: 'The next move',
		technique: null,
		nudge: `From here it takes ${plural(best.moves, 'move')} at the fewest. Work backwards: what blocks the marked block’s way, and what blocks that?`,
		explanation: block === 0 ? 'The marked block itself moves next.' : 'The highlighted block moves next.',
		result: `Slide it ${way} as shown.`,
		tip: null,
		block,
		to,
	};
}

export function applyHint(p: SlideProgress, hint: SlideHint): SlideProgress {
	return moveBlock(p, hint.block, hint.to);
}
