/**
 * The one palette of game colors (user 2026-12-20: the same colors in every game; a game uses as
 * many as it needs, from the first on). The board colors are `--palette-<n>` in `app.css`, in this
 * order; the names are for hints and screen readers ("the blue line").
 */
export const COLOR_NAMES: readonly string[] = ['red', 'blue', 'green', 'yellow', 'orange', 'cyan', 'pink', 'purple', 'brown', 'gray', 'lime', 'teal'];

/** The CSS color of palette color `n` */
export const paletteColor = (n: number): string => `var(--palette-${n})`;
