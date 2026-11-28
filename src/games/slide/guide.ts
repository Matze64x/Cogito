/** How to play Slide, and a few tips. */

export const SLIDE_RULES: readonly string[] = [
	'Get the marked block out through the gap on the right of its row.',
	'Blocks slide only along their length: a lying block left and right, a standing one up and down. They can’t jump over each other or turn.',
	'Drag a block to slide it. Each slide counts as one move, however far it goes. Any number of moves solves it; the fewest possible is shown at the end.',
];

export const SLIDE_TIPS: readonly { readonly title: string; readonly text: string }[] = [
	{ title: 'Work backwards', text: 'Look at what stands in the marked block’s way, then at what stops that block from moving aside, and so on.' },
	{ title: 'Long blocks first', text: 'A standing block of three across the marked row can usually clear it only one way: see which side has room for all three cells.' },
	{ title: 'Make room early', text: 'Sometimes a block has to go the “wrong” way first, to let another one past.' },
];
