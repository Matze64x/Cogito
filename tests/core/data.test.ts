/** The data: edits, the file format, merging and importing. */
import { describe, expect, it } from 'vitest';
import {
	addGame,
	deleteGame,
	EMPTY_DATA,
	merge,
	parseCogito,
	planImport,
	serializeCogito,
	completeLesson,
	setPreferences,
	setSetting,
	settingsOf,
	updateGame,
	type CogitoData,
	type UtcSeconds,
} from '../../src/core';
import { addNamed, findNamed, KILLER, nameOf, randomData, randomEdit, rename, START, SUDOKU } from './random-data';

const T = 1_800_000_000 as UtcSeconds;
const at = (s: number) => (T + s) as UtcSeconds;
const names = (d: CogitoData) => d.games.map(nameOf).sort();

describe('edits', () => {
	it('adds, updates and deletes games, stamping changes', () => {
		const { data, id } = addGame(EMPTY_DATA, { kind: 'killer', level: 12, puzzle: KILLER, progress: START }, T);
		expect(data.games).toHaveLength(1);
		expect(data.games[0]).toMatchObject({ id, kind: 'killer', level: 12, hints: 0, started: T, finished: null, edited: T });
		const played = updateGame(data, id, { hints: 1 }, at(5));
		expect(played.games[0]).toMatchObject({ hints: 1, edited: at(5) });
		expect(updateGame(played, id, { hints: 1 }, at(9))).toBe(played);
		// a clock that is behind still stamps a change as later
		expect(updateGame(played, id, { hints: 2 }, T).games[0]!.edited).toBe(at(6));
		expect(deleteGame(played, id).games).toEqual([]);
	});

	it('keeps only the record’s own fields, and refuses an invalid finishing time', () => {
		const extra = { kind: 'sudoku', level: 4, puzzle: SUDOKU, progress: START, junk: 1 } as Parameters<typeof addGame>[1];
		const { data, id } = addGame(EMPTY_DATA, extra, T);
		expect(Object.keys(data.games[0]!).sort()).toEqual(['edited', 'finished', 'hints', 'id', 'kind', 'level', 'progress', 'puzzle', 'seconds', 'started']);
		expect(() => updateGame(data, id, { finished: 1.5 as UtcSeconds }, T)).toThrow();
	});

	it('adds the time played to a measured game until it is solved', () => {
		const { data, id } = addGame(EMPTY_DATA, { kind: 'sudoku', level: 4, puzzle: SUDOKU, progress: START }, T);
		expect(data.games[0]!.seconds).toBe(0);
		const played = updateGame(updateGame(data, id, { hints: 1, played: 30 }, at(30)), id, { hints: 2, played: 120 }, at(200));
		expect(played.games[0]!.seconds).toBe(150);
		// (a change that changes nothing else adds no time)
		expect(updateGame(played, id, { hints: 2, played: 5 }, at(205))).toBe(played);
		expect(() => updateGame(played, id, { hints: 3, played: 121 }, at(300))).toThrow();
		expect(() => updateGame(played, id, { hints: 3, played: 1.5 }, at(300))).toThrow();
		// the finishing change counts, later ones (a hint count arriving late) don't
		const solved = updateGame(played, id, { finished: at(210), played: 10 }, at(210));
		expect(solved.games[0]!.seconds).toBe(160);
		expect(updateGame(solved, id, { hints: 3, played: 10 }, at(220)).games[0]!.seconds).toBe(160);
		// not measured (started before times were kept): stays so
		const old = { ...data, games: [{ ...data.games[0]!, seconds: null }] };
		expect(updateGame(old, id, { hints: 1, played: 30 }, at(30)).games[0]!.seconds).toBe(null);
	});

	it('refuses invalid games and progress', () => {
		expect(() => addGame(EMPTY_DATA, { kind: 'sudoku', level: 4, puzzle: KILLER, progress: START }, T)).toThrow();
		expect(() => addGame(EMPTY_DATA, { kind: 'sudoku', level: 4, puzzle: SUDOKU, progress: 'nonsense' }, T)).toThrow();
		const { data, id } = addGame(EMPTY_DATA, { kind: 'sudoku', level: 4, puzzle: SUDOKU, progress: START }, T);
		expect(() => updateGame(data, id, { hints: -1 }, T)).toThrow();
	});

	it('changes one game kind’s settings', () => {
		const changed = setSetting(EMPTY_DATA, 'killer', 'notes', 'automatic', T);
		expect(settingsOf(changed, 'killer')).toEqual({ mistakes: 'conflicts', notes: 'automatic' });
		expect(settingsOf(changed, 'sudoku')).toEqual({ mistakes: 'conflicts', notes: 'assisted' });
		expect(setSetting(changed, 'killer', 'notes', 'automatic', at(1))).toBe(changed);
		expect(() => setSetting(EMPTY_DATA, 'killer', 'notes', 'sometimes', T)).toThrow();
	});

	it('completes lessons once', () => {
		const done = completeLesson(EMPTY_DATA, 'sudoku', 'x-wing', T);
		expect(done.lessons).toEqual([{ kind: 'sudoku', lesson: 'x-wing', completed: T }]);
		expect(completeLesson(done, 'sudoku', 'x-wing', at(1))).toBe(done);
		expect(() => completeLesson(EMPTY_DATA, 'sudoku', 'rule-of-45', T)).toThrow();
	});
});

describe('file format', () => {
	it('round-trips random data exactly', () => {
		for (let seed = 1; seed <= 30; seed++) {
			let data = randomData(seed);
			for (let i = 0; i < 10; i++) data = randomEdit(data, seed * 50 + i);
			const text = serializeCogito(data);
			const parsed = parseCogito(text);
			expect(parsed.ok, `seed ${seed}`).toBe(true);
			if (parsed.ok) {
				expect(parsed.data).toEqual(data);
				expect(serializeCogito(parsed.data)).toBe(text);
			}
		}
	});



	it('still loads data written for another catalog: unknown lessons and settings are dropped, new settings get defaults', () => {
		const text = serializeCogito(completeLesson(setSetting(addNamed(EMPTY_DATA, 'x', T), 'killer', 'notes', 'manual', T), 'sudoku', 'x-wing', T))
			.replace('"lesson": "x-wing"', '"lesson": "gone-technique"')
			.replace('{"mistakes": "conflicts", "notes": "manual"}', '{"notes": "manual", "color": "red"}');
		const parsed = parseCogito(text);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		expect(parsed.data.lessons).toEqual([]);
		expect(settingsOf(parsed.data, 'killer')).toEqual({ mistakes: 'conflicts', notes: 'manual' });
		expect(parsed.warnings.map((w) => w.path).sort()).toEqual(['lessons[0].lesson', 'settings[0].values.color']);
	});

	it('reports problems with their location', () => {
		const data = addNamed(EMPTY_DATA, 'x', T);
		const text = serializeCogito(data);
		const broken = (from: string, to: string) => {
			const result = parseCogito(text.replace(from, to));
			return result.ok ? [] : result.errors.map((e) => e.path);
		};
		expect(broken('"kind": "sudoku"', '"kind": "chess"')).toEqual(['games[0].kind']);
		expect(broken('"level": 4', '"level": "insane"')).toEqual(['games[0].level']);
		expect(broken('"level": 4', '"level": 61')).toEqual(['games[0].level']);
		// (points the game doesn't offer (any more) are kept: the table may change between versions)
		expect(parseCogito(text.replace('"level": 4', '"level": 9')).ok).toBe(true);
		expect(broken('"level": 4', '"level": 4.5')).toEqual(['games[0].level']);
		// (format 4 had no seconds: not measured; format 3 had ranks, and before that names: read as
		// the points the rank gives now)
		const v4 = text.replace('"version": 5', '"version": 4').replace(/"seconds": \d+, /, '');
		const old = parseCogito(v4);
		expect(old.ok && old.data.games[0]!.seconds).toBe(null);
		expect(parseCogito(text.replace('"version": 5', '"version": 4')).ok).toBe(true);
		const v3 = v4.replace('"version": 4', '"version": 3');
		const ranked = parseCogito(v3.replace('"level": 4', '"level": 2'));
		expect(ranked.ok && ranked.data.games[0]!.level).toBe(6);
		const named = parseCogito(v3.replace('"level": 4', '"level": "hard"'));
		expect(named.ok && named.data.games[0]!.level).toBe(15);
		expect(parseCogito(v3.replace('"level": 4', '"level": 9')).ok).toBe(false);
		expect(broken(`"puzzle": "${SUDOKU}"`, `"puzzle": "${SUDOKU.replace(/\d/, '0')}"`)).toEqual(['games[0].puzzle']);
		expect(broken('"hints": 1', '"hints": 0.5')).toEqual(['games[0].hints']);
		expect(broken('"seconds": 0', '"seconds": -1')).toEqual(['games[0].seconds']);
		expect(broken('"seconds": 0, ', '')).toEqual(['games[0].seconds']);
		expect(parseCogito(text.replace('"seconds": 0', '"seconds": null')).ok).toBe(true);
		expect(broken('"version": 5', '"version": 6')).toEqual(['version']);
		expect(broken('"version": 5', '"version": 2')).toEqual(['version']);
		expect(broken('"dayStart": 0', '"dayStart": 45')).toEqual(['preferences.dayStart']);
		expect(parseCogito('not json').ok).toBe(false);
	});
});

describe('merge', () => {
	it('carries over changes and deletions from both sides', () => {
		let base = EMPTY_DATA;
		for (const n of ['a', 'b', 'c']) base = addNamed(base, n, T);
		const ours = rename(deleteGame(base, findNamed(base, 'a').id), findNamed(base, 'b').id, 'b ours', at(10));
		const theirs = addNamed(rename(base, findNamed(base, 'c').id, 'c theirs', at(10)), 'd', at(11));
		const result = merge(base, ours, theirs);
		expect(names(result.data)).toEqual(['b ours', 'c theirs', 'd']);
		expect(result.conflicts.games).toEqual([]);
	});

	it('takes the later version of a game changed on both sides, and keeps one deleted on one side but played on the other', () => {
		let base = EMPTY_DATA;
		for (const n of ['a', 'b']) base = addNamed(base, n, T);
		const [a, b] = [findNamed(base, 'a').id, findNamed(base, 'b').id];
		const ours = deleteGame(rename(base, a, 'a ours', at(20)), b);
		const theirs = rename(rename(base, a, 'a theirs', at(10)), b, 'b theirs', at(10));
		const result = merge(base, ours, theirs);
		expect(names(result.data)).toEqual(['a ours', 'b theirs']);
		expect(result.conflicts.games.map((c) => c.reason).sort()).toEqual(['changed-on-both-sides', 'deleted-and-changed']);
		// the same result whichever side merges
		expect(merge(base, theirs, ours).data).toEqual(result.data);
	});

	it('is stable: merging the result again with either side changes nothing', () => {
		for (let seed = 1; seed <= 40; seed++) {
			const base = randomData(seed);
			let [ours, theirs] = [base, base];
			for (let i = 0; i < 4; i++) {
				ours = randomEdit(ours, seed * 10 + i);
				theirs = randomEdit(theirs, seed * 10 + i + 5);
			}
			const result = merge(base, ours, theirs).data;
			expect(merge(base, theirs, ours).data, `seed ${seed}`).toEqual(result);
			expect(merge(ours, result, ours).data).toEqual(result);
			expect(merge(result, result, result).data).toEqual(result);
		}
	});

	it('merges the preferences field by field', () => {
		const ours = setPreferences(EMPTY_DATA, { dayStart: 240 }, at(1));
		const theirs = setPreferences(EMPTY_DATA, { weekStart: 7 }, at(2));
		expect(merge(EMPTY_DATA, ours, theirs).data.preferences).toEqual({ dayStart: 240, weekStart: 7, edited: at(2) });
		expect(() => setPreferences(EMPTY_DATA, { dayStart: 45 }, T)).toThrow();
	});

	it('is commutative and its result always reads back, with or without a base', () => {
		for (let seed = 1; seed <= 60; seed++) {
			const base = randomData(seed);
			let [ours, theirs] = [base, base];
			for (let i = 0; i < 5; i++) {
				ours = randomEdit(ours, seed * 20 + i);
				theirs = randomEdit(theirs, seed * 20 + i + 10);
			}
			for (const b of [base, null]) {
				const a = serializeCogito(merge(b, ours, theirs).data);
				expect(serializeCogito(merge(b, theirs, ours).data), `seed ${seed}`).toBe(a);
				expect(parseCogito(a).ok).toBe(true);
			}
		}
	});

	it('merges settings value by value, and combines completed lessons', () => {
		const base = setSetting(EMPTY_DATA, 'sudoku', 'notes', 'automatic', T);
		const ours = completeLesson(setSetting(base, 'sudoku', 'notes', 'manual', at(1)), 'sudoku', 'pointing', at(1));
		const theirs = completeLesson(setSetting(setSetting(base, 'sudoku', 'mistakes', 'off', at(2)), 'killer', 'mistakes', 'solution', at(2)), 'sudoku', 'pointing', at(3));
		const merged = merge(base, ours, theirs).data;
		expect(settingsOf(merged, 'sudoku')).toEqual({ mistakes: 'off', notes: 'manual' });
		expect(settingsOf(merged, 'killer')).toEqual({ mistakes: 'solution', notes: 'assisted' });
		expect(merged.lessons).toEqual([{ kind: 'sudoku', lesson: 'pointing', completed: at(1) }]);
		expect(merge(base, theirs, ours).data).toEqual(merged);
	});
});

describe('import', () => {
	it('doesn’t count settings changed back to the defaults as a change', () => {
		const back = setSetting(setSetting(EMPTY_DATA, 'sudoku', 'notes', 'manual', T), 'sudoku', 'notes', 'assisted', at(1));
		expect(planImport(EMPTY_DATA, back).changes.settings).toBe(0);
		expect(planImport(EMPTY_DATA, setSetting(EMPTY_DATA, 'sudoku', 'notes', 'manual', T)).changes.settings).toBe(1);
	});

	it('adds and updates games, never deletes', () => {
		const mine = addNamed(addNamed(EMPTY_DATA, 'mine', T), 'shared', T);
		const file = rename(deleteGame(mine, findNamed(mine, 'mine').id), findNamed(mine, 'shared').id, 'shared, played on', at(30));
		const plan = planImport(addNamed(mine, 'new here', at(1)), addNamed(file, 'from the file', at(2)));
		expect(names(plan.next)).toEqual(['from the file', 'mine', 'new here', 'shared, played on']);
		expect(plan.changes.games).toEqual({ added: 1, changed: 1, deleted: 0 });
	});
});
