/** How to play Bridges, and a few tips. */

export const BRIDGES_RULES: readonly string[] = [
	'Connect the islands with bridges so that each island has as many bridges as its number.',
	'Bridges run straight along a row or column to the next island. Two islands can share at most two bridges, and bridges never cross each other.',
	'All islands must end up connected into one group.',
	'Tap the water between two islands to build a bridge; tap again for a second one, once more to take them away. Or drag from an island towards its neighbour.',
];

export const BRIDGES_TIPS: readonly { readonly title: string; readonly text: string }[] = [
	{ title: 'Count the neighbours', text: 'An island can get at most two bridges from each neighbour. A 4 with two neighbours, or an 8, needs every bridge it can get.' },
	{ title: 'More than the others can give', text: 'A 3 with two neighbours needs at least one bridge to each: the other alone can give only two.' },
	{ title: 'Keep it connected', text: 'Two 1s can’t be joined to each other (and two 2s not with a double bridge): they would be cut off from the rest.' },
];
