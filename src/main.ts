import { mount } from 'svelte';
import 'keel/ui/base.css';
import 'keel/ui/adaptive.css';
import './app.css';
import { followTheme, preventPinchZoom } from 'keel/ui';
import App from './App.svelte';
import { log } from 'keel/log';
import { APP_VERSION } from 'keel/updates';
import { settings } from './lib/settings.svelte';

// the diagnostics log first (events only, never data; Settings copies it; lines from before are kept)
void log.start({ storageKey: 'cogito-log-v1', appName: 'Cogito', version: APP_VERSION });

// no zooming on a phone, like an app (user 2026-11-25; with adaptive.css and the viewport in index.html; a PC keeps its zoom)
preventPinchZoom();

// light or dark (Settings → Appearance, per device), set before anything shows
followTheme(() => settings.theme);

// (the installed web app's service worker is registered by `updates.svelte.ts`, started in App)
mount(App, { target: document.getElementById('app')! });
