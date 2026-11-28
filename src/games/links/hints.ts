/**
 * Hints for the player's lines: a line that leaves the solution first (cut it back), else one line
 * to draw, shown in three stages: its dots, the start of its way, all of it.
 */
import { cellName, COLOR_NAMES, pathOf, type LinksPuzzle } from './puzzle';
import { isConnected, setLine, type Line, type LinksProgress } from './progress';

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

const name = (color: number) => COLOR_NAMES[color] ?? `colour ${color + 1}`;

/** The solution's line for a colour, from the dot the player's line starts at (if any) */
function solutionLine(puzzle: LinksPuzzle, p: LinksProgress, color: number): number[] {
	return pathOf(puzzle, color, p[color]![0])!;
}

export function findHint(puzzle: LinksPuzzle, p: LinksProgress): LinksHint | null {
	for (let color = 0; color < p.length; color++) {
		const line = p[color]!;
		const wrong = line.findIndex((c) => puzzle.solution[c] !== color);
		if (wrong < 0) continue;
		const keep = wrong > 1 ? line.slice(0, wrong) : [];
		return {
			kind: 'mistake',
			title: 'A line goes astray',
			technique: null,
			nudge: `The ${name(color)} line doesn’t go the way the puzzle works out.`,
			explanation: `It goes wrong at ${cellName(puzzle, line[wrong]!)}: from there, some other line can’t get through, or a cell is left over.`,
			result: keep.length ? `Cut the ${name(color)} line back to ${cellName(puzzle, keep[keep.length - 1]!)}.` : `Clear the ${name(color)} line.`,
			tip: null,
			color,
			path: [],
			partial: 0,
			keep,
		};
	}
	// every line drawn so far is right: show one still open, the shortest (a quick win frees the board up)
	let best = -1;
	let bestPath: number[] = [];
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

/** The progress after doing what the hint says */
export function applyHint(p: LinksProgress, hint: LinksHint): LinksProgress {
	if (hint.kind === 'mistake') return p.map((line, color) => (color === hint.color ? hint.keep : line));
	return setLine(p, hint.color, hint.path);
}
