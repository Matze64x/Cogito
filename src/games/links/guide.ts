/** How to play Links, and a few tips (no lessons: it's the light game). */

export const LINKS_RULES: readonly string[] = [
	'Connect each pair of dots of the same colour with a line. Lines run through neighbouring cells (not diagonally) and never cross or share a cell.',
	'The puzzle is solved when every pair is connected and the lines fill every cell. There is always exactly one way.',
	'Draw a line by dragging from a dot. Drag back along a line to shorten it. Start on a line to go on from there (the rest of it goes), or on a dot to draw it anew. Drawing through another line cuts it (it comes back if you go back).',
];

export const LINKS_TIPS: readonly { readonly title: string; readonly text: string }[] = [
	{ title: 'Edges and corners first', text: 'A dot on the edge or in a corner has few ways to go: often only one. Lines along the edge are a good start.' },
	{ title: 'Hug, don’t cut across', text: 'Lines tend to run alongside each other and along the edges. A line straight through the middle usually leaves cells no other line can reach.' },
	{ title: 'Watch for stranded cells', text: 'A line has to come into every cell and go out again (except at a dot). An empty cell walled in on three sides can’t be filled: something has to change.' },
];
