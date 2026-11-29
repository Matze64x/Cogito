<!-- The Nonogram tutorial path: its lessons grouped by the points of the puzzles that need them. -->
<script lang="ts">
	import { isLessonDone, type CogitoData } from '../../core';
	import { gameInfo, type GameKind } from '../../games/catalog';
	import { firstLevelOfTier } from '../../games/nonogram/generator';
	import { NONOGRAM_GUIDE, NONOGRAM_RULES } from '../../games/nonogram/guide';
	import { TECHNIQUES, type Tier } from '../../games/nonogram/techniques';
	import LearnPath from '../ui/LearnPath.svelte';

	let { data, kind, onexit, onlesson }: { data: CogitoData; kind: GameKind; onexit: () => void; onlesson: (lesson: string) => void } = $props();
	const groups = ([1, 2, 3] as const satisfies readonly Tier[])
		.map((tier) => ({
			heading: `From ${gameInfo(kind).levels[firstLevelOfTier(tier) - 1]}-point puzzles on`,
			lessons: TECHNIQUES.filter((t) => t.tier === tier).map((t) => ({ id: t.id, name: t.name, summary: NONOGRAM_GUIDE[t.id].summary })),
		}))
		.filter((g) => g.lessons.length);
</script>

<LearnPath title={`${gameInfo(kind).name}: learn`} rules={NONOGRAM_RULES} {groups} isDone={(id) => isLessonDone(data, kind, id)} {onexit} {onlesson} />
