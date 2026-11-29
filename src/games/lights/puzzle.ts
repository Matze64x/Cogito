/**
 * Lights: a square of lights, some on. Tapping a light switches it and its four neighbours (up,
 * down, left, right); turn every light on (user 2026-11-29: all lit is the nicer goal). Only sizes where every pattern has exactly one set of
 * lights to tap are used (3, 6, 7, 8 and 10: on 4×4, 5×5 or 9×9 several sets do the same), so the
 * puzzle has one solution, and the order of the taps doesn't matter.
 *
 * Text form: `<n>x<n>/<lights>`, row by row, `1` on and `0` off.
 */

/** The sizes with exactly one solution for every pattern */
export const SIZES: readonly number[] = [3, 6, 7, 8, 10];

export interface LightsPuzzle {
	readonly size: number;
	readonly lights: readonly boolean[];
}

/** The cells a tap on `c` switches: itself and its neighbours */
export function reach(size: number, c: number): number[] {
	const x = c % size;
	const y = Math.floor(c / size);
	const cells = [c];
	if (y > 0) cells.push(c - size);
	if (x < size - 1) cells.push(c + 1);
	if (y < size - 1) cells.push(c + size);
	if (x > 0) cells.push(c - 1);
	return cells;
}

/** The lights after tapping `c` */
export function tap(size: number, lights: readonly boolean[], c: number): boolean[] {
	const next = [...lights];
	for (const n of reach(size, c)) next[n] = !next[n];
	return next;
}

/**
 * The taps that turn every light on (each cell tapped or not: tapping twice undoes itself), by
 * elimination over the two values on/off. Null if none (never for the sizes used).
 */
export function solve(size: number, lights: readonly boolean[]): boolean[] | null {
	return switchOff(size, lights.map((l) => !l));
}

/** The taps that switch exactly the given lights (`on`): the same as turning them all off */
function switchOff(size: number, lights: readonly boolean[]): boolean[] | null {
	const n = size * size;
	// rows: for each light, which taps switch it, and whether it's on
	const rows = Array.from({ length: n }, (_, c) => {
		const row = new Uint8Array(n + 1);
		for (const t of reach(size, c)) row[t] = 1;
		row[n] = lights[c] ? 1 : 0;
		return row;
	});
	let rank = 0;
	const pivots: number[] = [];
	for (let col = 0; col < n && rank < n; col++) {
		const p = rows.findIndex((r, i) => i >= rank && r[col] === 1);
		if (p < 0) continue;
		[rows[rank], rows[p]] = [rows[p]!, rows[rank]!];
		const pivot = rows[rank]!;
		for (let i = 0; i < n; i++) {
			const r = rows[i]!;
			if (i !== rank && r[col] === 1) for (let k = col; k <= n; k++) r[k]! ^= pivot[k]!;
		}
		pivots.push(col);
		rank++;
	}
	// (a row with no taps but a light on: no solution)
	if (rows.some((r, i) => i >= rank && r[n] === 1)) return null;
	const taps = new Array<boolean>(n).fill(false);
	pivots.forEach((col, i) => (taps[col] = rows[i]![n] === 1));
	return taps;
}

export function serializePuzzle(p: LightsPuzzle): string {
	return `${p.size}x${p.size}/${p.lights.map((l) => (l ? '1' : '0')).join('')}`;
}

/** The puzzle, or null if the text isn't one (a size with one solution, some light off) */
export function parsePuzzle(text: string): LightsPuzzle | null {
	const match = /^([1-9]\d?)x\1\/([01]+)$/.exec(text);
	if (!match) return null;
	const size = Number(match[1]);
	const lights = [...match[2]!].map((ch) => ch === '1');
	if (!SIZES.includes(size) || lights.length !== size * size || lights.every(Boolean)) return null;
	return { size, lights };
}

/** "R3C4" (counted from 1) */
export function cellName(size: number, c: number): string {
	return `R${Math.floor(c / size) + 1}C${(c % size) + 1}`;
}
