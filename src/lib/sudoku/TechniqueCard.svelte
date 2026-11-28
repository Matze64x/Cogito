<!-- A Sudoku technique's page of the guide -->
<script lang="ts">
	import { GUIDE } from '../../games/sudoku/guide';
	import type { TechniqueId } from '../../games/sudoku/step';
	import { techniqueById } from '../../games/sudoku/techniques';
	import TechniqueCard from '../ui/TechniqueCard.svelte';

	let { id, heading = true }: { id: TechniqueId; heading?: boolean } = $props();
</script>

<TechniqueCard {id} name={techniqueById(id).name} guide={GUIDE[id]} {heading} />
