/** How to play Lights, and a few tips. */

export const LIGHTS_RULES: readonly string[] = [
	'Turn every light off. Tapping a light switches it and its neighbours above, below, left and right: on ones go off, off ones go on.',
	'The order of the taps doesn’t matter, and tapping a light twice undoes it. There is exactly one set of lights to tap; the fewest taps possible are shown at the end.',
];

export const LIGHTS_TIPS: readonly { readonly title: string; readonly text: string }[] = [
	{ title: 'Chase the lights down', text: 'Tap the cell below every light that is on in the top row: the row goes dark. Do the same row by row, down to the bottom.' },
	{ title: 'Then fix the top', text: 'What’s left in the bottom row tells which lights in the top row to tap before chasing down again. A hint shows them when you’re stuck.' },
	{ title: 'Small first', text: 'On the 3×3, try every corner and middle: a few taps and you’ll see how the pattern spreads.' },
];
