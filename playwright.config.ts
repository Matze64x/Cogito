import { defineConfig } from '@playwright/test';
import { e2eConfig } from 'keel/test/playwright';

// End-to-end tests (Keel's shared setup): the dev server on 5430, the published build (below
// /Cogito/, in dist-pages, which the publish workflow uploads) on 5431, update servers on 5438/5439.
// Run with: npm run test:e2e (in Docker, as in CI: keel-test-e2e)
export default defineConfig(e2eConfig({ name: 'Cogito', envPrefix: 'COGITO', port: 5430 }));
