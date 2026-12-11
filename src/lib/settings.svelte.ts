/**
 * Per-device settings (not part of the data file; the game preferences are, see `Preferences` in the
 * core). Kept in localStorage, which can be unavailable (private windows, blocked storage): then the
 * defaults apply and changes last until the page is closed. Other tabs pick up changes through the
 * `storage` event.
 */
import { KeelSettings } from 'keel/settings';
import { isThemeChoice, type ThemeChoice } from 'keel/ui';

const KEY = 'cogito-settings-v1';

interface Values {
	/** Light or dark: the system's (Automatic), or always one of them */
	theme: ThemeChoice;
	/** Installed web app: new versions automatically, or only when the user taps "Update" */
	updates: 'auto' | 'ask';
	/** Desktop app: the file the data is backed up to, or null for none */
	backupPath: string | null;
}

const DEFAULTS: Values = { theme: 'auto', updates: 'auto', backupPath: null };

function load(): Values {
	try {
		const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Values>;
		return {
			// (new in 2026-12: absent before, so Automatic)
			theme: isThemeChoice(raw.theme) ? raw.theme : 'auto',
			updates: raw.updates === 'ask' ? 'ask' : 'auto',
			backupPath: typeof raw.backupPath === 'string' && raw.backupPath !== '' ? raw.backupPath : null,
		};
	} catch {
		return { ...DEFAULTS };
	}
}

class Settings {
	#values = $state.raw<Values>(load());

	constructor() {
		if (typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === KEY && (this.#values = load()));
	}

	get theme(): ThemeChoice {
		return this.#values.theme;
	}
	set theme(theme: ThemeChoice) {
		this.#set({ theme });
	}

	get updates(): 'auto' | 'ask' {
		return this.#values.updates;
	}
	set updates(updates: 'auto' | 'ask') {
		this.#set({ updates });
	}

	get backupPath(): string | null {
		return this.#values.backupPath;
	}
	set backupPath(backupPath: string | null) {
		this.#set({ backupPath });
	}

	#set(changes: Partial<Values>) {
		this.#values = { ...this.#values, ...changes };
		try {
			localStorage.setItem(KEY, JSON.stringify(this.#values));
		} catch {
			// not stored; still applies until the page is closed
		}
	}
}

export const settings = new Settings();

/**
 * The Updates choice and the backup file are Keel's settings (Keel 94ed49f): Keel's desktop app
 * changes them (desktop: `keel-settings.json` in the data folder, while the app is closed; a phone:
 * over sync). `settings.updates` / `settings.backupPath` stay their mirror and the upgrade path: the
 * first desktop start with this version writes the file from them. Read these, not those; `load()`
 * before `workspace.start()` and `updates.start()` (`keelSettingsLoaded`).
 */
export const keelSettings = new KeelSettings({
	own: {
		get: () => ({ updates: settings.updates, backupPath: settings.backupPath }),
		set: (v) => {
			settings.updates = v.updates;
			settings.backupPath = v.backupPath;
		},
	},
});

let loaded: Promise<void> | null = null;
/** `keelSettings.load()`, once (never throws) */
export const keelSettingsLoaded = (): Promise<void> => (loaded ??= keelSettings.load());
