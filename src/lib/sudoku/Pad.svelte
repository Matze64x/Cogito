<!--
	The digit pad. A tap enters the digit into the selected cell (a note in note mode). Pressing and
	holding a digit locks it: then every tapped cell gets it right away, until the locked digit is
	tapped again (tapping another digit locks that one instead).
-->
<script lang="ts">
	import { DIGITS, type Digit } from '../../games/sudoku/geometry';

	let {
		counts,
		pencil,
		locked,
		disabled = false,
		ondigit,
		onlock,
	}: {
		/** How often each digit (index 1–9) is on the board */
		counts: readonly number[];
		pencil: boolean;
		locked: Digit | null;
		disabled?: boolean;
		ondigit: (d: Digit) => void;
		onlock: (d: Digit | null) => void;
	} = $props();

	const HOLD_MS = 200;
	let timer: ReturnType<typeof setTimeout> | undefined;
	/** The digit pressed (null: none, or the press became a hold or left the button) */
	let pressed: Digit | null = null;
	/** A pointer press was handled: the click the browser may send after it must not act again */
	let handled = false;

	/*
	 * Presses are handled with pointer events, and the pad stops the touch's default behaviour: iOS
	 * otherwise starts its own long-press gesture (selection, Look Up) while a digit is held, and
	 * then swallows the next tap anywhere, e.g. on the Notes button (user report 2026-11-28).
	 */
	function stopTouchDefaults(pad: HTMLElement) {
		const stop = (e: TouchEvent) => e.cancelable && e.preventDefault();
		pad.addEventListener('touchstart', stop, { passive: false });
		return () => pad.removeEventListener('touchstart', stop);
	}

	function press(d: Digit) {
		pressed = d;
		handled = false;
		clearTimeout(timer);
		timer = setTimeout(() => {
			pressed = null;
			navigator.vibrate?.(15);
			onlock(d);
		}, HOLD_MS);
	}

	function release(d: Digit) {
		clearTimeout(timer);
		if (pressed === d) act(d);
		pressed = null;
		handled = true;
	}

	function cancel() {
		clearTimeout(timer);
		pressed = null;
	}

	/** A click without a pointer press before it (a screen reader, say) */
	function click(d: Digit) {
		if (handled) handled = false;
		else act(d);
	}

	function act(d: Digit) {
		if (locked !== null) onlock(locked === d ? null : d);
		else ondigit(d);
	}
</script>

<div class="pad" class:pencil {@attach stopTouchDefaults}>
	{#each DIGITS as d (d)}
		<button
			class="digit"
			class:done={counts[d]! >= 9}
			class:locked={locked === d}
			aria-pressed={locked === d}
			aria-label={`${pencil ? 'Note' : 'Digit'} ${d}${locked === d ? ', locked' : ''}`}
			{disabled}
			onpointerdown={() => press(d)}
			onpointerup={() => release(d)}
			onpointerleave={cancel}
			onpointercancel={cancel}
			oncontextmenu={(e) => e.preventDefault()}
			onclick={() => click(d)}
		>
			{d}
			{#if !pencil}<small>{Math.max(0, 9 - counts[d]!)}</small>{/if}
		</button>
	{/each}
</div>
<p class="help">{locked === null ? 'Hold a digit to lock it for filling cells quickly.' : `${locked} is locked: every cell you tap gets it. Tap ${locked} again to release.`}</p>

<style>
	.pad {
		display: grid;
		grid-template-columns: repeat(9, 1fr);
		gap: 0.3rem;
	}
	@media (min-width: 56rem) {
		.pad {
			grid-template-columns: repeat(3, 1fr);
		}
		.digit {
			aspect-ratio: 1.3;
		}
	}
	.digit {
		position: relative;
		font-size: 1.4rem;
		padding: 0.3rem 0;
		min-height: 3rem;
		color: var(--entered);
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		touch-action: manipulation;
	}
	.pencil .digit {
		font-size: 1rem;
		color: var(--muted);
	}
	.digit small {
		position: absolute;
		right: 0.25rem;
		bottom: 0.1rem;
		font-size: 0.65rem;
		color: var(--muted);
	}
	.digit.done {
		opacity: 0.35;
	}
	.digit.locked {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--accent-text);
		opacity: 1;
	}
	.digit.locked small {
		color: var(--accent-text);
	}
	.help {
		margin: 0;
		font-size: 0.8rem;
		color: var(--muted);
	}
</style>
