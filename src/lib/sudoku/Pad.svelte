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

	const HOLD_MS = 300;
	let timer: ReturnType<typeof setTimeout> | undefined;
	/** The press became a hold: its click must not also enter the digit */
	let held = false;

	function press(d: Digit) {
		held = false;
		clearTimeout(timer);
		timer = setTimeout(() => {
			held = true;
			// (in case the long press started a selection anyway: the next tap must reach the board)
			window.getSelection()?.removeAllRanges();
			navigator.vibrate?.(15);
			onlock(d);
		}, HOLD_MS);
	}

	function release() {
		clearTimeout(timer);
	}

	function click(d: Digit) {
		if (held) {
			held = false;
			return;
		}
		if (locked !== null) onlock(locked === d ? null : d);
		else ondigit(d);
	}
</script>

<div class="pad" class:pencil>
	{#each DIGITS as d (d)}
		<button
			class="digit"
			class:done={counts[d]! >= 9}
			class:locked={locked === d}
			aria-pressed={locked === d}
			aria-label={`${pencil ? 'Note' : 'Digit'} ${d}${locked === d ? ', locked' : ''}`}
			{disabled}
			onpointerdown={() => press(d)}
			onpointerup={release}
			onpointerleave={release}
			onpointercancel={release}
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
