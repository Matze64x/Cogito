/**
 * The guide: how to play, and each technique explained so a player can find it on their own. Hints
 * link here ("How to find this yourself"). Paragraphs are plain text; the UI renders one per entry.
 */
import type { TechniqueId } from './step';

export interface TechniqueGuide {
	/** One line: what it is */
	readonly summary: string;
	/** Why it works */
	readonly why: readonly string[];
	/** How to look for it on the board */
	readonly spot: readonly string[];
}

export const SUDOKU_RULES: readonly string[] = [
	'Fill the grid so that every row, every column and every 3×3 box holds each digit from 1 to 9 exactly once.',
	'Every puzzle has exactly one solution, and it can always be found by logic alone: you never need to guess.',
	'Notes help: write the digits a cell can still take (its candidates) small into the cell. Many techniques work by striking candidates out until one is left.',
];

export const KILLER_RULES: readonly string[] = [
	'The Sudoku rules apply: every row, column and 3×3 box holds 1 to 9 once.',
	'Dashed cages cover the grid (easier puzzles also start with a few digits). The digits in a cage add up to the small number in its corner, and a cage never repeats a digit.',
	'The key is arithmetic: a small cage with an extreme sum allows few digits (3 in two cells can only be 1+2), and every house adds up to 45 (the rule of 45).',
];

export const GUIDE: Readonly<Record<TechniqueId, TechniqueGuide>> = {
	'full-house': {
		summary: 'The last empty cell of a row, column or box takes the one digit missing there.',
		why: ['Each house holds every digit once. With eight digits placed, the ninth has only one cell left.'],
		spot: ['Look for houses that are almost full. Count which digit is missing: that one goes into the gap.'],
	},
	'hidden-single': {
		summary: 'A digit that has only one possible cell in a row, column or box goes there.',
		why: ['Every house needs each digit once. If all other cells of a house are blocked for a digit (they already see it in their row, column or box, or it was ruled out), the remaining cell must hold it.'],
		spot: [
			'Pick a digit that appears often on the board, then go box by box: for each box missing that digit, follow the rows and columns of its copies elsewhere. They cross out cells of the box. If only one cell is left, place the digit.',
			'This "cross-hatching" is the most useful habit in Sudoku. Do the same for rows and columns once boxes give nothing.',
		],
	},
	'naked-single': {
		summary: 'A cell that can only take one digit gets it.',
		why: ['A cell sees 20 others (its row, column and box). If those already hold eight different digits, only the ninth fits.'],
		spot: [
			'Look at cells in crowded rows, columns and boxes, where many digits are already placed. List what the cell sees; if exactly one digit is missing, that is the answer.',
			'With notes, it is simply a cell with one note left.',
		],
	},
	'cage-single': {
		summary: 'A cage of one cell holds its sum.',
		why: ['One cell adding up to a sum can only be that sum.'],
		spot: ['Look for the smallest cages first. A one-cell cage is a free digit, and a good start.'],
	},
	'cage-last-cell': {
		summary: 'When all but one cell of a cage are filled, the last cell is what is left of the sum.',
		why: ['The cage adds up to its sum, so the missing digit is the sum minus the digits already there.'],
		spot: ['After placing a digit, check the cage it is in: is only one cell left? Subtract.'],
	},
	'cage-combinations': {
		summary: 'Only certain sets of different digits make a cage’s sum; digits that are in none of them can be crossed out.',
		why: [
			'A cage’s digits differ and add up to its sum. For extreme sums there are few options: 3 in two cells is only 1+2, 17 in two cells only 8+9, 6 in three cells only 1+2+3, 24 in three cells only 7+8+9.',
			'Even with several combinations, some digits may be in none: 10 in two cells can be 1+9, 2+8, 3+7 or 4+6, but never 5 (5+5 repeats).',
		],
		spot: [
			'Start with small cages whose sums are very low or very high: they have the fewest combinations.',
			'Learn the unique ones by heart: two cells 3 (1+2), 4 (1+3), 16 (7+9), 17 (8+9); three cells 6 (1+2+3), 7 (1+2+4), 23 (6+8+9), 24 (7+8+9); four cells 10 (1+2+3+4), 11 (1+2+3+5), 29 (5+7+8+9), 30 (6+7+8+9).',
			'When a cell already lost candidates, combinations that need them drop out too.',
		],
	},
	pointing: {
		summary: 'If, inside a box, a digit can only go in one row (or column), it can’t go anywhere else in that row (or column).',
		why: ['The box must get the digit somewhere in that line. Then the line has its copy inside the box, so the line’s cells outside the box can’t have it.'],
		spot: ['Go through the boxes digit by digit. When a digit’s possible cells in a box line up in one row or column, cross that digit out along the rest of the line.'],
	},
	claiming: {
		summary: 'If, in a row (or column), a digit can only go inside one box, the rest of that box can’t have it.',
		why: ['The line must get the digit within that box. The box then has its copy in that line, so its other cells can’t hold it.'],
		spot: ['Go through rows and columns digit by digit. When a digit’s possible cells all lie in one box, cross it out of the box’s other cells. It is the mirror image of pointing.'],
	},
	'cage-lock': {
		summary: 'A cage that must contain a digit, with all its places for that digit in one house, takes that digit for the house. And: if a house can only place a digit inside one cage, the cage’s other cells can’t have it.',
		why: [
			'If every combination of a cage contains a digit, the digit is in the cage. When its possible cells in the cage share a row, column or box, that house gets its copy there.',
			'The reverse: a house must place each digit. If all its places for a digit are in one cage, the cage has that digit there, and a cage never repeats a digit.',
		],
		spot: [
			'For each small cage, ask: which digits are in every combination? (7 in three cells is always 1+2+4: it needs 1, 2 and 4.)',
			'Then look where in the cage they can go. A cage inside one row, column or box locks its required digits for that house right away.',
		],
	},
	'rule-of-45': {
		summary: 'Every row, column and box adds up to 45. Subtract the cages inside it to find the cells left over.',
		why: [
			'1 + 2 + … + 9 = 45. If the cages entirely inside a house add up to, say, 38, the cells of the house not in those cages ("innies") add up to 45 − 38 = 7.',
			'The other way round: the cages that cover a house and stick out of it add up to more than 45; the excess is the total of the cells sticking out ("outies").',
		],
		spot: [
			'Look for houses that are almost exactly covered by whole cages, with one or two cells sticking in or out. One cell is then known directly; two cells become a little cage of their own.',
		],
	},
	'naked-pair': {
		summary: 'Two cells of a house that can only hold the same two digits take those digits: the rest of the house can’t have them.',
		why: ['If R1C1 and R1C2 are both 4 or 7, one is 4 and the other 7. No other cell of the row can be 4 or 7.'],
		spot: ['With notes, look for two cells in the same house with the same two notes. Cross those digits out of the house’s other cells (and of the box too, if both cells share one).'],
	},
	'hidden-pair': {
		summary: 'Two digits that fit only into the same two cells of a house take those cells: the cells’ other candidates go.',
		why: ['The house needs both digits, and they only fit into these two cells. So the two cells hold exactly these two digits, and nothing else.'],
		spot: ['For each house, check where each missing digit can go. If two digits share exactly the same two cells, strike all other notes from those cells.'],
	},
	'naked-triple': {
		summary: 'Three cells of a house whose candidates together are just three digits take those digits.',
		why: ['Three cells need three different digits; if only three are possible among them, they use all three. Not every cell needs all three candidates (e.g. 12, 23, 13).'],
		spot: ['Look for cells with two or three notes in a house, drawn from the same three digits. Strike those digits from the rest of the house.'],
	},
	'hidden-triple': {
		summary: 'Three digits that fit only into the same three cells of a house take those cells.',
		why: ['The house needs all three digits, and they fit only into these three cells, so those cells can’t hold anything else.'],
		spot: ['Harder to see than naked subsets. Check, per house, the cells each missing digit can use, and look for three digits confined to the same three cells.'],
	},
	'rule-of-45-multi': {
		summary: 'Two or three neighbouring rows (or columns) add up to 90 or 135; the rule of 45 works on them too.',
		why: ['The same arithmetic as for one house: subtract the cages entirely inside the rows from 90 (or 135) to get the cells left over, or take the excess of the cages sticking out.'],
		spot: ['When single houses give nothing, look at a band of two or three rows or columns: cages often fit a band better than a single row.'],
	},
	'x-wing': {
		summary: 'If a digit fits only into the same two columns in two rows, those columns get their copies in these rows: the rest of both columns can’t have it.',
		why: [
			'Each of the two rows needs the digit, in one of the two columns. Whichever way, both columns get their copy in these two rows (the four cells form a rectangle). So other cells of these columns can’t hold it.',
			'The same works with rows and columns swapped.',
		],
		spot: ['Pick a digit and look for rows where it has exactly two possible cells. If two such rows use the same two columns, you have an X-Wing.'],
	},
	'naked-quad': {
		summary: 'Four cells of a house whose candidates together are just four digits take those digits.',
		why: ['Like a naked triple, with four: four cells, four possible digits, so the rest of the house can’t have them.'],
		spot: ['Rare and easy to miss. Look in houses with many empty cells for four cells using only four digits between them.'],
	},
	'hidden-quad': {
		summary: 'Four digits that fit only into the same four cells of a house take those cells.',
		why: ['The house needs all four digits, and only these four cells can take them.'],
		spot: ['Very rare. Often it is easier to find the naked subset in the other cells of the same house.'],
	},
	swordfish: {
		summary: 'An X-Wing with three rows and three columns.',
		why: ['If in three rows a digit fits only into the same three columns, those three columns get their copies in these rows. The rest of these columns can’t have it.'],
		spot: ['Look for a digit with two or three possible cells in several rows; find three rows that together use only three columns.'],
	},
	'xy-wing': {
		summary: 'A cell with candidates XY sees one with XZ and one with YZ: any cell seeing both of these can’t be Z.',
		why: ['If the first cell is X, the XZ cell must be Z; if it is Y, the YZ cell must be Z. Either way one of them is Z, so a cell that sees both can’t be.'],
		spot: ['Look at cells with exactly two notes. Find one ("pivot") that sees two others which share one digit with it each and have a common third digit.'],
	},
};
