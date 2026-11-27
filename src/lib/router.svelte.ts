/**
 * The page shown, kept in the URL's hash (#/play/<id>, #/learn/<kind>[/<lesson>], #/stats, else the
 * menu), so reloading keeps it and the phone's back gesture works.
 *
 * In-app "back" buttons go back in the history (they don't add entries), so the system back gesture
 * and the ‹ button agree. Each history entry remembers its depth (entries since the app was opened);
 * at depth 0 (opened on a deep link) "back" replaces the entry with its parent page instead. Hashes
 * that don't name a page (an unknown lesson, a typo) are replaced with what's shown.
 */
import { gameInfo, isGameKind, type GameKind } from '../games/catalog';
import type { Id } from '../core';

export type Route = { page: 'home' } | { page: 'stats' } | { page: 'play'; id: Id } | { page: 'learn'; kind: GameKind } | { page: 'lesson'; kind: GameKind; lesson: string };

export function parseRoute(hash: string): Route {
	const [, page, arg, lesson] = hash.split('/');
	if (page === 'stats') return { page: 'stats' };
	if (page === 'play' && arg) return { page: 'play', id: arg as Id };
	if (page === 'learn' && arg && isGameKind(arg)) {
		if (lesson && gameInfo(arg).lessons.includes(lesson)) return { page: 'lesson', kind: arg, lesson };
		return { page: 'learn', kind: arg };
	}
	return { page: 'home' };
}

/** The hash that names a route ('' for the menu) */
export function hashOf(route: Route): string {
	switch (route.page) {
		case 'home':
			return '';
		case 'stats':
			return '#/stats';
		case 'play':
			return `#/play/${route.id}`;
		case 'learn':
			return `#/learn/${route.kind}`;
		case 'lesson':
			return `#/learn/${route.kind}/${route.lesson}`;
	}
}

interface EntryState {
	readonly cogitoDepth: number;
}

function stateDepth(): number | null {
	const state = history.state as Partial<EntryState> | null;
	return typeof state?.cogitoDepth === 'number' ? state.cogitoDepth : null;
}

const url = (hash: string) => hash || location.pathname + location.search;

class Router {
	route = $state<Route>({ page: 'home' });
	#depth = 0;
	/** Where a pending `history.back()`/`go(-n)` must end up (else that entry is replaced with it) */
	#target: string | null = null;

	/** Reads the URL and follows the history from now on. Returns a function to stop. */
	start(): () => void {
		this.#settle(true);
		const onChange = () => this.#settle(false);
		window.addEventListener('popstate', onChange);
		window.addEventListener('hashchange', onChange);
		return () => {
			window.removeEventListener('popstate', onChange);
			window.removeEventListener('hashchange', onChange);
		};
	}

	/** Opens a page as a new history entry */
	go(hash: string): void {
		this.#depth++;
		history.pushState({ cogitoDepth: this.#depth } satisfies EntryState, '', url(hash));
		this.#show(parseRoute(hash));
	}

	/** Shows a page in place of the current one (e.g. the next lesson, a new game after one solved) */
	replace(hash: string): void {
		history.replaceState({ cogitoDepth: this.#depth } satisfies EntryState, '', url(hash));
		this.#show(parseRoute(hash));
	}

	/** Goes back to the parent page `to` (the ‹ button) */
	back(to: string): void {
		if (this.#depth === 0) return this.replace(to);
		this.#target = to;
		history.back();
	}

	/** Back to the menu, past every page opened since */
	home(): void {
		if (this.#depth === 0) return this.replace('');
		this.#target = '';
		history.go(-this.#depth);
	}

	#settle(initial: boolean): void {
		const depth = stateDepth();
		if (depth === null) {
			// a new entry the app didn't make: the start, or a hash typed or followed
			this.#depth = initial ? 0 : this.#depth + 1;
			history.replaceState({ cogitoDepth: this.#depth } satisfies EntryState, '', location.href);
		} else this.#depth = depth;
		const target = this.#target;
		this.#target = null;
		const route = parseRoute(location.hash);
		if (target !== null && hashOf(route) !== target) return this.replace(target);
		if (hashOf(route) !== (location.hash === '#/' ? '' : location.hash)) history.replaceState(history.state, '', url(hashOf(route)));
		this.#show(route);
	}

	#show(route: Route): void {
		this.route = route;
		window.scrollTo(0, 0);
	}
}

export const router = new Router();
