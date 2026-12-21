/** How to play Forks, and a few tips. */

export const FORKS_RULES: readonly string[] = [
	'Your swarm runs up the road. Rows of gates and groups come toward it: whatever is in its lane when a row arrives applies. Gates add (+), take away (−), multiply (×) or divide (÷); a group (in red) costs as many as it has.',
	'Tap a lane to move there. At the end waits a final group: arrive with more than it has. If the swarm is gone or too small, try the same run again.',
	'From 4 points on, the swarm changes lanes slowly: one lane per row. Look ahead.',
];

export const FORKS_TIPS: readonly { readonly title: string; readonly text: string }[] = [
	{ title: 'Size decides', text: '×2 doubles what you have: with 4 it’s worth +4, with 40 it’s worth +40. Compare with your swarm, not with the other number.' },
	{ title: 'Order matters', text: 'Adding before multiplying is worth more than after. A small loss now can open the way to a big gate.' },
	{ title: 'Learn from the review', text: 'After each run, the decisions that cost most are shown with the better choice.' },
];
