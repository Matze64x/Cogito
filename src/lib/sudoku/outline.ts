/**
 * A cage's dashed outline: drawn a little inside its cells, so neighbouring cages and the grid lines
 * stay apart. Board coordinates: cells are 100 units wide.
 */
import { columnOf, rowOf, type Cell } from '../../games/sudoku/geometry';

const SIZE = 100;
const INSET = 9;

/** SVG path data: one segment per cell edge on the cage's border */
export function cageOutline(cells: readonly Cell[]): string {
	const inside = new Set(cells);
	const at = (r: number, c: number) => r >= 0 && r < 9 && c >= 0 && c < 9 && inside.has(r * 9 + c);
	const parts: string[] = [];
	for (const cell of cells) {
		const [r, c] = [rowOf(cell), columnOf(cell)];
		const [x0, y0] = [c * SIZE, r * SIZE];
		// Where an edge ends: at the inset corner (the border turns here), at the cell's edge (it goes
		// on straight into the neighbour) or beyond it (an inner corner: it meets the neighbour's edge)
		const end = (along: boolean, diagonal: boolean) => (!along ? INSET : diagonal ? -INSET : 0);
		// top edge: runs left to right; its neighbours along it are left and right
		if (!at(r - 1, c)) {
			const a = end(at(r, c - 1), at(r - 1, c - 1));
			const b = end(at(r, c + 1), at(r - 1, c + 1));
			parts.push(`M${x0 + a} ${y0 + INSET}H${x0 + SIZE - b}`);
		}
		if (!at(r + 1, c)) {
			const a = end(at(r, c - 1), at(r + 1, c - 1));
			const b = end(at(r, c + 1), at(r + 1, c + 1));
			parts.push(`M${x0 + a} ${y0 + SIZE - INSET}H${x0 + SIZE - b}`);
		}
		if (!at(r, c - 1)) {
			const a = end(at(r - 1, c), at(r - 1, c - 1));
			const b = end(at(r + 1, c), at(r + 1, c - 1));
			parts.push(`M${x0 + INSET} ${y0 + a}V${y0 + SIZE - b}`);
		}
		if (!at(r, c + 1)) {
			const a = end(at(r - 1, c), at(r - 1, c + 1));
			const b = end(at(r + 1, c), at(r + 1, c + 1));
			parts.push(`M${x0 + SIZE - INSET} ${y0 + a}V${y0 + SIZE - b}`);
		}
	}
	return parts.join('');
}
