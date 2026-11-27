/**
 * The time spent on a game: counts while running, keeps the milliseconds across pauses (so pausing
 * often loses nothing), and ticks once a second for display.
 */
export class PlayClock {
	/** Milliseconds counted before the current run */
	#before: number;
	#since = $state<number | null>(null);
	#now = $state(Date.now());
	#timer: ReturnType<typeof setInterval> | undefined;

	constructor(seconds: number) {
		this.#before = seconds * 1000;
	}

	get running(): boolean {
		return this.#since !== null;
	}

	/** Whole seconds counted so far (updates once a second while running) */
	get seconds(): number {
		return Math.floor((this.#before + (this.#since === null ? 0 : Math.max(0, this.#now - this.#since))) / 1000);
	}

	start(): void {
		if (this.#since !== null) return;
		this.#since = this.#now = Date.now();
		this.#timer = setInterval(() => (this.#now = Date.now()), 1000);
	}

	stop(): void {
		if (this.#since === null) return;
		clearInterval(this.#timer);
		this.#now = Date.now();
		this.#before += Math.max(0, this.#now - this.#since);
		this.#since = null;
	}
}
