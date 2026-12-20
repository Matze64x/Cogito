/**
 * Hints for the player's lines: a line that leaves the solution first (cut it back), else one line
 * to draw, shown in three stages: its dots, the start of its way, all of it.
 */
import { COLOR_NAMES } from '../palette';
import { cellName, pathOf, type LinksPuzzle } from './puzzle';
import { isConnected, setLine, strayIndex, type Line, type LinksProgress } from './progress';

export interface LinksHint {
	readonly kind: 'mistake' | 'line';
	readonly title: string;
	readonly technique: null;
	readonly nudge: string;
	readonly explanation: string;
	readonly result: string;
	readonly tip: string | null;
	readonly color: number;
	/** The line's cells to show: at stage 2 the first part (`partial`), at stage 3 all */
	readonly path: Line;
	readonly partial: number;
	/** Mistakes: the line as it should be kept (cut back) */
	readonly keep: Line;
}

const name = (color: number) => COLOR_NAMES[color] ?? `color ${color + 1}`;
/** "the blue line", or with a single line (Trail) just "the line" */
const theLine = (puzzle: LinksPuzzle, color: number) => (puzzle.ends.length === 1 ? 'the line' : `the ${name(color)} line`);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The solution's line for a color, from the dot the player's line starts at (if any) */
function solutionLine(puzzle: LinksPuzzle, p: LinksProgress, color: number): readonly number[] {
	return pathOf(puzzle, color, p[color]![0]);
}

export function findHint(puzzle: LinksPuzzle, p: LinksProgress): LinksHint | null {
	for (let color = 0; color < p.length; color++) {
		const line = p[color]!;
		const wrong = strayIndex(puzzle, line, color);
		if (wrong < 0) continue;
		const keep = wrong > 1 ? line.slice(0, wrong) : [];
		return {
			kind: 'mistake',
			title: puzzle.ends.length === 1 ? 'The line goes astray' : 'A line goes astray',
			technique: null,
			nudge: `${capital(theLine(puzzle, color))} doesn’t go the way the puzzle works out.`,
			explanation: `It goes wrong at ${cellName(puzzle, line[wrong]!)}: from there, ${puzzle.ends.length === 1 ? 'some cells can’t all be reached any more' : 'some other line can’t get through, or a cell is left over'}.`,
			result: keep.length ? `Cut ${theLine(puzzle, color)} back to ${cellName(puzzle, keep[keep.length - 1]!)}.` : `Clear ${theLine(puzzle, color)}.`,
			tip: null,
			color,
			path: [],
			partial: 0,
			keep,
		};
	}
	if (puzzle.ends.length === 1) return nextStretch(puzzle, p);
	// every line drawn so far is right: show one still open, the shortest (a quick win frees the board up)
	let best = -1;
	let bestPath: readonly number[] = [];
	for (let color = 0; color < p.length; color++) {
		if (isConnected(puzzle, p[color]!, color)) continue;
		const path = solutionLine(puzzle, p, color);
		const left = path.length - p[color]!.length;
		if (best < 0 || left < bestPath.length - p[best]!.length) {
			best = color;
			bestPath = path;
		}
	}
	if (best < 0) return null;
	const drawn = Math.max(1, p[best]!.length);
	return {
		kind: 'line',
		title: `The ${name(best)} line`,
		technique: null,
		nudge: `Look at the ${name(best)} dots: there’s only one way between them that leaves room for everything else.`,
		explanation: 'It starts like this. Lines often hug the edges and each other: a line that cuts across the middle tends to leave cells no other line can reach.',
		result: `Draw the ${name(best)} line as shown.`,
		tip: null,
		color: best,
		path: bestPath,
		partial: Math.min(bestPath.length - 1, drawn + Math.max(2, Math.ceil((bestPath.length - drawn) / 2))),
		keep: [],
	};
}

/** Trail: the next stretch of the one line (from where the player's line ends, or from a dot) */
function nextStretch(puzzle: LinksPuzzle, p: LinksProgress): LinksHint | null {
	const line = p[0]!;
	if (isConnected(puzzle, line, 0)) return null;
	const full = solutionLine(puzzle, p, 0);
	const drawn = Math.max(1, line.length);
	const step = Math.max(4, Math.ceil(full.length / 6));
	const path = full.slice(0, drawn + step);
	return {
		kind: 'line',
		title: 'The next stretch',
		technique: null,
		nudge:
			drawn > 1
				? 'Go on from the end of your line. Look for cells with only two ways in (corners, dead ends between walls): the line must pass through them that way.'
				: 'Start at a dot. Look for cells with only two ways in (corners, dead ends between walls): the line must pass through them that way.',
		explanation: 'It goes on like this.',
		result: path.length === full.length ? 'Draw the line to the end as shown.' : 'Draw the line on as shown.',
		tip: null,
		color: 0,
		path,
		partial: Math.min(path.length - 1, drawn + Math.ceil(step / 2)),
		keep: [],
	};
}

/** The progress after doing what the hint says */
export function applyHint(p: LinksProgress, hint: LinksHint): LinksProgress {
	if (hint.kind === 'mistake') return p.map((line, color) => (color === hint.color ? hint.keep : line));
	return setLine(p, hint.color, hint.path);
}
