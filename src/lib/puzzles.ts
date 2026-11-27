/**
 * New puzzles, ready when the player asks: generating can take seconds, so each device keeps one
 * puzzle per game and level in stock (localStorage, not synced) and refills it in the background
 * after one is taken. Generating runs in a Web Worker, one per puzzle.
 */
import { GAMES, type GameKind, type Level } from '../games/catalog';
import { Random } from '../games/sudoku/random';
import type { GenerateRequest, GenerateResponse } from '../workers/generate.worker';

const KEY = 'cogito-puzzle-stock-v1';

export interface NewPuzzle {
	readonly puzzle: string;
	readonly progress: string;
}

type Stock = Record<string, NewPuzzle>;

const slot = (kind: GameKind, level: Level) => `${kind}/${level}`;

function loadStock(): Stock {
	try {
		const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		return raw && typeof raw === 'object' ? (raw as Stock) : {};
	} catch {
		return {};
	}
}

function saveStock(stock: Stock): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(stock));
	} catch {
		// no stock then: puzzles are made when asked for
	}
}

/** Generates a puzzle in a worker */
export function generate(kind: GameKind, level: Level): Promise<NewPuzzle> {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL('../workers/generate.worker.ts', import.meta.url), { type: 'module' });
		worker.onmessage = (event: MessageEvent<GenerateResponse>) => {
			worker.terminate();
			if (event.data.ok) resolve({ puzzle: event.data.puzzle, progress: event.data.progress });
			else reject(new Error(event.data.error));
		};
		worker.onerror = (event) => {
			worker.terminate();
			reject(new Error(event.message || 'The puzzle generator failed'));
		};
		worker.postMessage({ kind, level, seed: Random.seed() } satisfies GenerateRequest);
	});
}

class PuzzleSupply {
	/** Slots being refilled, so each is generated once at a time */
	#filling = new Set<string>();
	#queue: Promise<void> = Promise.resolve();

	/** A new puzzle: from stock if there is one (then refilled), else made now */
	async take(kind: GameKind, level: Level): Promise<NewPuzzle> {
		const stock = loadStock();
		const stored = stock[slot(kind, level)];
		if (stored) {
			delete stock[slot(kind, level)];
			saveStock(stock);
		}
		const result = stored && GAMES.find((g) => g.kind === kind)!.isValidPuzzle(stored.puzzle) ? stored : await generate(kind, level);
		this.refill(kind, level);
		return result;
	}

	/** Fills the slot in the background, one puzzle after another */
	refill(kind: GameKind, level: Level): void {
		const key = slot(kind, level);
		if (this.#filling.has(key) || loadStock()[key]) return;
		this.#filling.add(key);
		this.#queue = this.#queue
			.then(async () => {
				const puzzle = await generate(kind, level);
				saveStock({ ...loadStock(), [key]: puzzle });
			})
			.catch(() => undefined)
			.finally(() => this.#filling.delete(key));
	}

	/** Fills every empty slot in the background (after the app started) */
	stockUp(): void {
		for (const game of GAMES) for (const level of game.levels) this.refill(game.kind, level);
	}
}

export const puzzles = new PuzzleSupply();
