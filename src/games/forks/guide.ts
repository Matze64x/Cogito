/** How to play Forks, and a few tips. */

export const FORKS_RULES: readonly string[] = [
	'Your blob runs up the road. Rows of gates come toward it: the gate in its lane when a row arrives applies. Gates add (+), take away (−), multiply (×) or divide (÷).',
	'Tap a lane to move there. At the end, your blob’s size must reach the goal. If it doesn’t, try the same run again.',
	'Colors help at first: + green, − red, × blue, ÷ purple. From 4 points on they lie: swapped around for a whole run, and at 5 points any color on any gate. Read the sign.',
];

export const FORKS_TIPS: readonly { readonly title: string; readonly text: string }[] = [
	{ title: 'Size decides', text: '×2 doubles what you have: with 4 it’s worth +4, with 40 it’s worth +40. Compare with your blob, not with the other number.' },
	{ title: 'Order matters', text: 'Adding before multiplying is worth more than after, and taking away hurts less before it.' },
	{ title: 'Learn from the review', text: 'After each run, the decisions that cost most are shown with the better choice.' },
];
