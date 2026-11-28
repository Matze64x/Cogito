/** How to play Mines, and a few tips. */

export const MINES_RULES: readonly string[] = [
	'Open every cell that isn’t a mine. An open cell’s number tells how many of its eight neighbours (diagonals too) are mines.',
	'There’s never a need to guess: from the opening area, every cell can be worked out.',
	'Tap a cell to open it; switch to the flag (or hold a cell) to mark a mine. Tap a number whose mines are all flagged to open its other neighbours at once.',
	'Opening a mine isn’t the end: it’s shown in red and counts as found. Undo takes it back.',
];

export const MINES_TIPS: readonly { readonly title: string; readonly text: string }[] = [
	{ title: 'All mines found', text: 'A 1 with a flag next to it has its mine: every other hidden neighbour is safe.' },
	{ title: 'Just enough room', text: 'A 2 with only two hidden neighbours: both are mines.' },
	{ title: 'Two numbers together', text: 'When all of a 1’s hidden neighbours are next to a 2 as well, the 1’s mine is one of the 2’s: the 2’s other mine is among the cells only the 2 touches.' },
];
