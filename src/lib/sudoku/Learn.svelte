<!-- The Sudoku family's tutorial path: its lessons grouped by the points of the puzzles that need them. -->
<script lang="ts">
	import { isLessonDone, type CogitoData } from '../../core';
	import { gameInfo, type GameKind } from '../../games/catalog';
	import { firstLevelOfTier } from '../../games/sudoku/generator';
	import { GUIDE, KILLER_RULES, SUDOKU_RULES } from '../../games/sudoku/guide';
	import type { TechniqueId, Tier } from '../../games/sudoku/step';
	import { techniqueById } from '../../games/sudoku/techniques';
	import LearnPath from '../ui/LearnPath.svelte';

	let { data, kind, onexit, onlesson }: { data: CogitoData; kind: GameKind; onexit: () => void; onlesson: (lesson: string) => void } = $props();
	const killer = $derived(kind === 'killer');
	const lessons = $derived(gameInfo(kind).lessons as readonly TechniqueId[]);
	const groups = $derived(
		([1, 2, 3, 4] as const satisfies readonly Tier[])
			.map((tier) => ({
				heading: `From ${gameInfo(kind).levels[firstLevelOfTier(tier, killer) - 1]}-point puzzles on`,
				lessons: lessons.filter((id) => techniqueById(id).tier === tier).map((id) => ({ id, name: techniqueById(id).name, summary: GUIDE[id].summary })),
			}))
			.filter((g) => g.lessons.length),
	);
</script>

<LearnPath title={`${gameInfo(kind).name}: learn`} rules={killer ? KILLER_RULES : SUDOKU_RULES} {groups} isDone={(id) => isLessonDone(data, kind, id)} {onexit} {onlesson} />
