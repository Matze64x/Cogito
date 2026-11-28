/**
 * Hints, in order: a flag on a safe cell; else the first step the rules find from the open numbers
 * and the flags; else (never for a generated puzzle) a safe cell next to the open area.
 */
import { findStep, type Rule } from './logic';
import { BLOWN, FLAG, OPEN, reveal, toggleFlag, type MinesProgress } from './progress';
import { around, cellName, type MinesPuzzle } from './puzzle';

export interface MinesHint {
	readonly kind: 'mistake' | 'step' | 'reveal';
	readonly title: string;
	readonly technique: null;
	readonly nudge: string;
	readonly explanation: string;
	readonly result: string;
	readonly tip: string | null;
	/** The numbers to look at */
	readonly from: readonly number[];
	readonly safe: readonly number[];
	readonly mines: readonly number[];
	/** Flags to take away */
	readonly wrong: readonly number[];
}

const TITLES: Readonly<Record<Rule, string>> = { 'all-found': 'All mines found', 'all-mines': 'Just enough room', pair: 'Two numbers together' };
const NUDGES: Readonly<Record<Rule, string>> = {
	'all-found': 'Some number already has all its mines next to it.',
	'all-mines': 'Some number has exactly as many hidden neighbours as mines still missing.',
	pair: 'Compare two numbers that share hidden neighbours.',
};

function resultText(safe: number, mines: number): string {
	const parts: string[] = [];
	if (safe) parts.push(`open ${safe === 1 ? 'the safe cell' : `the ${safe} safe cells`}`);
	if (mines) parts.push(`flag ${mines === 1 ? 'the mine' : `the ${mines} mines`}`);
	const text = parts.join(' and ');
	return `${text.charAt(0).toUpperCase()}${text.slice(1)}, as highlighted.`;
}

export function findHint(p: MinesPuzzle, s: MinesProgress): MinesHint | null {
	const wrong = s.flatMap((v, c) => (v === FLAG && !p.mine[c] ? [c] : []));
	if (wrong.length) {
		return {
			kind: 'mistake',
			title: 'A wrong flag',
			technique: null,
			nudge: wrong.length === 1 ? 'One flag is on a safe cell.' : `${wrong.length} flags are on safe cells.`,
			explanation: `Check ${wrong.slice(0, 3).map((c) => cellName(p, c)).join(', ')}${wrong.length > 3 ? ' and others' : ''} against the numbers around.`,
			result: wrong.length === 1 ? 'Take the flag away.' : 'Take those flags away.',
			tip: null,
			from: [],
			safe: [],
			mines: [],
			wrong,
		};
	}
	const open = s.map((v) => v === OPEN);
	const known = s.map((v) => v === FLAG || v === BLOWN);
	const step = findStep(p, open, known);
	if (step) {
		return {
			kind: 'step',
			title: TITLES[step.rule],
			technique: null,
			nudge: `${NUDGES[step.rule]} Look around ${step.from.map((c) => cellName(p, c)).join(' and ')}.`,
			explanation: step.explanation,
			result: resultText(step.safe.length, step.mines.length),
			tip: null,
			from: step.from,
			safe: step.safe,
			mines: step.mines,
			wrong: [],
		};
	}
	const cell = p.mine.findIndex((m, c) => !m && s[c] !== OPEN && around(p, c).some((n) => s[n] === OPEN));
	if (cell < 0) return null;
	return {
		kind: 'reveal',
		title: 'A safe cell',
		technique: null,
		nudge: 'No simple step is left from what’s open: here’s a safe cell.',
		explanation: `${cellName(p, cell)} is safe.`,
		result: 'Open the highlighted cell.',
		tip: null,
		from: [],
		safe: [cell],
		mines: [],
		wrong: [],
	};
}

export function applyHint(p: MinesPuzzle, s: MinesProgress, hint: MinesHint): MinesProgress {
	let next = s;
	for (const c of hint.wrong) next = toggleFlag(next, c);
	for (const c of hint.safe) next = reveal(p, next, c);
	for (const c of hint.mines) if (next[c] !== FLAG) next = toggleFlag(next, c);
	return next;
}
