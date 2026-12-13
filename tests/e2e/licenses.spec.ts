/** Settings → App → Open-source licenses: the third-party notices (public/third-party-notices.txt, from keel-licenses). */
import { expect, test } from '@playwright/test';
import { openSettings, waitForApp } from './app';

test('Settings shows the third-party notices', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	const settings = await openSettings(page, 'App');
	await settings.getByRole('button', { name: 'Open-source licenses' }).click();
	const notices = page.getByRole('dialog', { name: /licenses/i });
	await expect(notices).toContainText('Third-party software in Cogito');
	await expect(notices).toContainText('svelte');
});
