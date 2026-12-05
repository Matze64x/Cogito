<!-- Line icons for the game's tools (our own drawings), sized by the surrounding button's CSS -->
<script lang="ts">
	let { name }: { name: 'undo' | 'redo' | 'erase' | 'notes' | 'fill' | 'hint' | 'play' | 'square' | 'cross' | 'flag' | 'dig' } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
	{#if name === 'undo'}
		<path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
	{:else if name === 'redo'}
		<path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
	{:else if name === 'erase'}
		<path d="M8 20 3.5 15.5a1.5 1.5 0 0 1 0-2.1l9.9-9.9a1.5 1.5 0 0 1 2.1 0l5 5a1.5 1.5 0 0 1 0 2.1L11 20z" /><path d="m8.5 8.5 7 7" /><path d="M11 20h9" />
	{:else if name === 'square'}
		<rect x="5" y="5" width="14" height="14" rx="1.5" fill="currentColor" />
	{:else if name === 'cross'}
		<path d="M6 6l12 12" /><path d="M18 6L6 18" />
	{:else if name === 'flag'}
		<path d="M5 21V3" /><path d="M5 4h13l-3.5 4.5L18 13H5" />
	{:else if name === 'dig'}
		<path d="M20.5 3.5 11 13" /><path d="m18.5 1.5 4 4" /><path d="M7.5 9.5 14.5 16.5 9 22H2v-7z" />
	{:else if name === 'play'}
		<path d="M7 4v16l13-8z" fill="currentColor" />
	{:else if name === 'hint'}
		<path d="M9 16.5c0-2.5-3-3.5-3-7.5a6 6 0 0 1 12 0c0 4-3 5-3 7.5z" /><path d="M9.5 19.5h5" /><path d="M10.5 22h3" />
	{:else if name === 'fill'}
		<path d="M3 21 14 10" /><path d="m12.5 8.5 3 3" /><path d="M19 2v4" /><path d="M17 4h4" /><path d="M20 10v3" /><path d="M18.5 11.5h3" /><path d="M10 3v2" /><path d="M9 4h2" />
	{:else}
		<path d="M4 20l1-4L16 5l3 3L8 19z" /><path d="m14 7 3 3" />
	{/if}
</svg>
