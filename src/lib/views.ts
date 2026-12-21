/**
 * Which screens show each game kind: playing, its tutorial path, a lesson. The catalog
 * (`games/catalog.ts`) says what a game is; this says how it looks. Adding a game: its views here.
 */
import type { Component } from 'svelte';
import type { CogitoData, Game } from '../core';
import type { GameKind } from '../games/catalog';
import Learn from './sudoku/Learn.svelte';
import Lesson from './sudoku/Lesson.svelte';
import SudokuGame from './sudoku/SudokuGame.svelte';
import NonogramGame from './nonogram/NonogramGame.svelte';
import NonogramLearn from './nonogram/NonogramLearn.svelte';
import NonogramLesson from './nonogram/NonogramLesson.svelte';
import LinksGame from './links/LinksGame.svelte';
import HowToPlay from './HowToPlay.svelte';
import SlideGame from './slide/SlideGame.svelte';
import BridgesGame from './bridges/BridgesGame.svelte';
import MinesGame from './mines/MinesGame.svelte';
import LightsGame from './lights/LightsGame.svelte';
import PairsGame from './pairs/PairsGame.svelte';
import StacksGame from './stacks/StacksGame.svelte';
import ForksGame from './forks/ForksGame.svelte';
import type { Workspace } from './workspace.svelte';

export interface PlayProps {
	workspace: Workspace;
	game: Game;
	/** A new game is being made: "New game" waits */
	starting: boolean;
	onexit: () => void;
	onnew: () => void;
	/** The same puzzle again, as a new game (offered once solved) */
	onagain: () => void;
}

export interface LearnProps {
	data: CogitoData;
	kind: GameKind;
	onexit: () => void;
	onlesson: (lesson: string) => void;
}

export interface LessonProps {
	workspace: Workspace;
	kind: GameKind;
	lesson: string;
	onexit: () => void;
	onnext: (() => void) | null;
}

export interface GameViews {
	readonly play: Component<PlayProps>;
	readonly learn: Component<LearnProps>;
	/** (none for a game without lessons: its Learn page is only how to play) */
	readonly lesson?: Component<LessonProps>;
}

const SUDOKU_FAMILY: GameViews = { play: SudokuGame, learn: Learn, lesson: Lesson };

const NONOGRAM: GameViews = { play: NonogramGame, learn: NonogramLearn, lesson: NonogramLesson };

const LINKS: GameViews = { play: LinksGame, learn: HowToPlay };

const SLIDE: GameViews = { play: SlideGame, learn: HowToPlay };

const BRIDGES: GameViews = { play: BridgesGame, learn: HowToPlay };

const MINES: GameViews = { play: MinesGame, learn: HowToPlay };

const LIGHTS: GameViews = { play: LightsGame, learn: HowToPlay };

const PAIRS: GameViews = { play: PairsGame, learn: HowToPlay };

const STACKS: GameViews = { play: StacksGame, learn: HowToPlay };

const FORKS: GameViews = { play: ForksGame, learn: HowToPlay };

export const VIEWS: Readonly<Record<GameKind, GameViews>> = { sudoku: SUDOKU_FAMILY, killer: SUDOKU_FAMILY, nonogram: NONOGRAM, links: LINKS, trail: LINKS, slide: SLIDE, bridges: BRIDGES, mines: MINES, lights: LIGHTS, pairs: PAIRS, stacks: STACKS, forks: FORKS };
