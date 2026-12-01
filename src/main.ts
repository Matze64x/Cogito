import { mount } from 'svelte';
import 'keel/ui/base.css';
import 'keel/ui/mobile-first.css';
import './app.css';
import { preventPinchZoom } from 'keel/ui';
import App from './App.svelte';
import { log } from 'keel/log';
import { APP_VERSION } from 'keel/updates';

// the diagnostics log first (events only, never data; Settings copies it; lines from before are kept)
void log.start({ storageKey: 'cogito-log-v1', appName: 'Cogito', version: APP_VERSION });

// no zooming, like an app (user 2026-11-25; with mobile-first.css and the viewport in index.html)
preventPinchZoom();

// (the installed web app's service worker is registered by `updates.svelte.ts`, started in App)
mount(App, { target: document.getElementById('app')! });
