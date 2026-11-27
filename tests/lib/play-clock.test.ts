import { afterEach, expect, it, vi } from 'vitest';
import { PlayClock } from '../../src/lib/play-clock.svelte';

afterEach(() => vi.useRealTimers());

it('counts while running and keeps milliseconds across pauses', () => {
	vi.useFakeTimers();
	const clock = new PlayClock(10);
	expect(clock.seconds).toBe(10);
	for (let i = 0; i < 4; i++) {
		clock.start();
		vi.advanceTimersByTime(600);
		clock.stop();
	}
	// 4 × 0.6 s = 2.4 s: nothing lost to rounding per pause
	expect(clock.seconds).toBe(12);
	vi.advanceTimersByTime(5000);
	expect(clock.seconds).toBe(12);
	clock.start();
	vi.advanceTimersByTime(3000);
	expect(clock.seconds).toBe(15);
	expect(clock.running).toBe(true);
});
