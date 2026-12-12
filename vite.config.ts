import { svelte } from '@sveltejs/vite-plugin-svelte';
import { keelModule } from 'keel/module/vite';
import { appVersion, pwaOptions } from 'keel/updates/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// GitHub Pages serves the app below the repository name; everything else (dev server, desktop
// app) serves it at the root. COGITO_BASE is set where the published build is made
// (playwright.config.ts: CI publishes the build its e2e tests ran against).
const base = process.env['COGITO_BASE'] ?? '/';

// https://vite.dev/config/
export default defineConfig({
	base,
	plugins: [
		svelte(),
		// the version (__APP_VERSION__, version.json) from git, or COGITO_VERSION (+ _SUFFIX: a
		// second build for the update tests); also keeps Keel out of the dev server's pre-bundling
		appVersion('COGITO'),
		// keel-module.js: Cogito's merge logic for Keel's desktop app (src/keel-module.ts; written into
		// the data folder by the desktop app at every start, not precached for phones)
		keelModule('src/keel-module.ts'),
		// installable web app that works offline (not in the desktop app): our own service worker
		// (src/sw/sw.ts) installs a new version only as the update setting allows; Keel's `Updates`
		// (updates.svelte.ts) registers it. The settings come from Keel; version.json is never cached
		VitePWA(
			pwaOptions({
				// icons made from icons/*.svg (see icons/README.md)
				manifest: {
					id: '.',
					name: 'Cogito',
					short_name: 'Cogito',
					description: 'Puzzle and logic games',
					start_url: '.',
					scope: '.',
					display: 'standalone',
					background_color: '#f5f4f9',
					theme_color: '#ffffff',
					icons: [
						{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
						{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
						// (on a full square: Android cuts its own shape out of it)
						{ src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
					],
				},
			}),
		),
	],
	test: {
		include: ['tests/**/*.test.ts'],
	},
});
