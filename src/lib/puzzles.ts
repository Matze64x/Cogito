/**
 * New puzzles, ready when the player asks: generating can take seconds, so each device keeps a
 * puzzle in stock (localStorage, not synced) for the level last played of each game, and refills it
 * in the background after one is taken. (Not for every level: making 16 puzzles ahead, each up to
 * seconds of work, would cost battery for levels rarely played.) Generating runs in a Web Worker,
 * one per puzzle.
 */
import { GAMES, type GameKind, type Level } from '../games/catalog';
import { Random } from '../games/random';
import type { GenerateRequest, GenerateResponse } from '../workers/generate.worker';

const KEY = 'cogito-puzzle-stock-v3';
/** The level last taken per game: the slot kept stocked */
const WANTED_KEY = 'cogito-puzzle-wanted-v2';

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

function loadWanted(): Partial<Record<GameKind, Level>> {
	try {
		const raw: unknown = JSON.parse(localStorage.getItem(WANTED_KEY) ?? '{}');
		return raw && typeof raw === 'object' ? (raw as Partial<Record<GameKind, Level>>) : {};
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
	/** Slots queued for a refill (each once) */
	#queued = new Set<string>();
	/** The refill being generated right now, if any */
	#running: { readonly key: string; readonly done: Promise<void> } | null = null;
	#queue: Promise<void> = Promise.resolve();

	/** A new puzzle: from stock if there is one (then refilled), else made now */
	async take(kind: GameKind, level: Level): Promise<NewPuzzle> {
		const key = slot(kind, level);
		// this slot's puzzle being made in the background: wait for it rather than make another
		if (this.#running?.key === key) await this.#running.done;
		const stock = loadStock();
		const stored = stock[key];
		if (stored) {
			delete stock[key];
			saveStock(stock);
		}
		const result = stored && GAMES.find((g) => g.kind === kind)!.isValidPuzzle(stored.puzzle) ? stored : await generate(kind, level);
		this.#want(kind, level);
		this.refill(kind, level);
		return result;
	}

	/** Keeps this level stocked for the game from now on (and no other: its old puzzle is dropped) */
	#want(kind: GameKind, level: Level): void {
		try {
			localStorage.setItem(WANTED_KEY, JSON.stringify({ ...loadWanted(), [kind]: level }));
		} catch {
			return;
		}
		const stock = loadStock();
		const others = Object.keys(stock).filter((k) => k.startsWith(`${kind}/`) && k !== slot(kind, level));
		if (!others.length) return;
		for (const k of others) delete stock[k];
		saveStock(stock);
	}

	/** Fills the slot in the background, one puzzle after another */
	refill(kind: GameKind, level: Level): void {
		const key = slot(kind, level);
		if (this.#queued.has(key) || loadStock()[key]) return;
		this.#queued.add(key);
		this.#queue = this.#queue.then(async () => {
			this.#queued.delete(key);
			// (taken and refilled meanwhile, or stocked by another tab)
			if (loadStock()[key]) return;
			const done = generate(kind, level)
				.then((puzzle) => saveStock({ ...loadStock(), [key]: puzzle }))
				.catch(() => undefined);
			this.#running = { key, done };
			await done;
			this.#running = null;
		});
	}

	/** Fills the wanted slots in the background (after the app started) */
	stockUp(): void {
		try {
			// (named levels until 2026-11-28, then ranks until 2026-11-29: their puzzles would come out at the wrong points)
			for (const old of ['cogito-puzzle-stock-v1', 'cogito-puzzle-stock-v2', 'cogito-puzzle-wanted-v1']) localStorage.removeItem(old);
		} catch {
			// (nothing to tidy then)
		}
		const wanted = loadWanted();
		for (const game of GAMES) {
			const level = wanted[game.kind];
			if (level !== undefined && game.levels.includes(level)) this.refill(game.kind, level);
		}
	}
}

export const puzzles = new PuzzleSupply();
