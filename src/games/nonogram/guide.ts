/** How to play Nonograms, and each technique explained so a player can find it on their own. */
import type { TechniqueGuide } from '../guide';
import type { TechniqueId } from './techniques';

export const NONOGRAM_RULES: readonly string[] = [
	'Fill cells so that each row and column matches its clue. A clue lists the blocks of filled cells in that line, in order (left to right in a row, top to bottom in a column): "3 1" means a block of 3, then at least one empty cell, then a block of 1.',
	'Tap a cell to fill it; switch to the cross to mark cells you know are empty. Drag along a row or column to do several at once.',
	'Every puzzle has exactly one solution and can be solved line by line, without guessing. When it’s solved, a picture appears.',
];

export const NONOGRAM_GUIDE: Readonly<Record<TechniqueId, TechniqueGuide>> = {
	'full-line': {
		summary: 'A clue of 0 empties its line; a clue that needs every cell fills it in exactly one way.',
		why: [
			'The blocks of a clue need their lengths added up, plus one empty cell between each two blocks. If that is exactly the line’s length, the blocks have no room to move: there is only one way.',
			'A clue of 0 means no filled cell at all.',
		],
		spot: ['Add up a clue’s numbers and the gaps (one fewer than the numbers). Equal to the line’s length? Fill it in from one end. Start a new puzzle with these lines.'],
	},
	'finished-line': {
		summary: 'Once a line’s filled cells match its clue, every other cell in it is empty.',
		why: ['Each block of the clue is already there, so no further cell can be filled without making a block too long or adding one too many.'],
		spot: ['Clues whose line is done are grayed out. Cross out their remaining cells: those crosses help the lines across.'],
	},
	overlap: {
		summary: 'Push a line’s blocks all the way to one end, then to the other: where a block covers the same cells both times, they’re filled.',
		why: [
			'Each block can only slide a little: by the line’s length minus what the clue needs. A block longer than that slack always covers its middle, wherever it is.',
			'For a single block: a 7 in a line of 10 can slide by 3, so it always covers the middle 4 cells.',
		],
		spot: [
			'Look for clues with big numbers compared to the line. Work out the slack (length minus blocks minus gaps); every block longer than the slack fills (block − slack) cells.',
		],
	},
	'out-of-reach': {
		summary: 'Cells that no block can reach are empty.',
		why: [
			'Known cells fix where blocks can go: a filled cell must belong to some block, and a crossed-out cell splits the line. Each block then has a stretch it must stay in; outside every stretch, nothing can be filled.',
		],
		spot: [
			'After filling cells near one end of a line, look at the cells beyond the first block’s reach (the block can’t stretch past its length from a filled cell), and at short gaps between crosses that are too small for any block.',
		],
	},
	'pushed-overlap': {
		summary: 'Like the overlap, but known cells keep a block from sliding all the way: a smaller slack makes it cover more.',
		why: ['A crossed-out cell or a filled cell that must belong to a certain block limits where that block can start. With its earliest and latest start, the block always covers the cells between its latest start and its earliest end.'],
		spot: ['Look at a line with a few cells known near its ends. Work out where its first (or last) block can start at the earliest and at the latest, then overlap the two positions.'],
	},
	'line-logic': {
		summary: 'Try every way the clue fits with what’s known: cells that come out the same in all of them are decided.',
		why: ['If a cell is filled in every possible arrangement of the line, it must be filled; if it’s empty in every one, it must be empty. This includes every other technique, but needs more thought.'],
		spot: [
			'For a line with several known cells, try the blocks pushed as far as possible to one end, then to the other, and think about which block each filled cell can belong to. Cells far from any block, or squeezed between a filled cell and a cross, are often decided.',
		],
	},
};
