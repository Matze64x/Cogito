/** How to play Pairs, and a few tips. */

export const PAIRS_RULES: readonly string[] = [
	'Each symbol is on exactly two cards. At the start every card is shown for a few seconds: remember what you can (or tap to start at once). Then they lie face down; tap two cards to turn them over.',
	'The same symbol twice: the pair stays face up. Two different ones stay face up until your next tap, then turn back.',
	'Find every pair. The turns you took are shown at the end.',
];

export const PAIRS_TIPS: readonly { readonly title: string; readonly text: string }[] = [
	{ title: 'New first', text: 'Turn a card you haven’t seen first: if its partner is one you remember, go for it; otherwise you learn another card.' },
	{ title: 'Say it', text: 'Naming what you see (“red star, top left”) helps you remember it.' },
	{ title: 'Rows and corners', text: 'Work through the grid in order: places are easier to remember than a scattered search.' },
];
