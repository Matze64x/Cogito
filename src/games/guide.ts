/** A technique's page in a game's guide (shown by its lessons and hints) */
export interface TechniqueGuide {
	/** One line: what it is */
	readonly summary: string;
	/** Why it works */
	readonly why: readonly string[];
	/** How to look for it on the board */
	readonly spot: readonly string[];
}
