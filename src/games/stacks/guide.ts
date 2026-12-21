/** How to play Stacks, and a few tips. */

export const STACKS_RULES: readonly string[] = [
	'Sort the blocks so that each stack holds only one color, or nothing. Every color has just enough blocks to fill one stack.',
	'Tap a stack to pick up the blocks of one color on its top, then tap where they go: an empty stack, or one with the same color on top and room left. As many as fit go along.',
	'Each move counts, however many blocks go along. Any number of moves solves it; the fewest possible is shown at the end.',
	'From 8 points on, some colors have enough blocks for two stacks (at 10 points every color does): build both.',
];

export const STACKS_TIPS: readonly { readonly title: string; readonly text: string }[] = [
	{ title: 'Keep a stack empty', text: 'An empty stack is the most useful place there is: fill it only when it brings a color together.' },
	{ title: 'Look under the top', text: 'Before you move, see what each move uncovers. A move that frees a color you can gather right away is usually a good one.' },
	{ title: 'Stuck?', text: 'Undo goes back a move at a time. A hint in a dead end shows how far back the stacks can still be sorted.' },
];
