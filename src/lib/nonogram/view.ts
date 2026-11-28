/** What the Nonogram game and lesson share: what a hint highlights at each stage. */
import type { NonogramHint } from '../../games/nonogram/hints';
import type { NonogramHighlight } from './Board.svelte';

/** Stage 1: the line to look at; 2: the same (the reasoning is in words); 3: also the cells it decides */
export function highlightOf(hint: Pick<NonogramHint, 'line' | 'fill' | 'empty'>, stage: number): NonogramHighlight {
	return { line: hint.line, fill: stage >= 3 ? hint.fill : [], empty: stage >= 3 ? hint.empty : [] };
}
