/** Makes puzzles off the main thread (generating can take seconds). */
import { gameInfo, type GameKind, type Level } from '../games/catalog';

export interface GenerateRequest {
	readonly kind: GameKind;
	readonly level: Level;
	readonly seed: number;
}

export type GenerateResponse = { readonly ok: true; readonly puzzle: string; readonly progress: string } | { readonly ok: false; readonly error: string };

self.onmessage = (event: MessageEvent<GenerateRequest>) => {
	const { kind, level, seed } = event.data;
	let response: GenerateResponse;
	try {
		response = { ok: true, ...gameInfo(kind).generate(level, seed) };
	} catch (e) {
		response = { ok: false, error: e instanceof Error ? e.message : String(e) };
	}
	self.postMessage(response);
};
