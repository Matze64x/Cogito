/** Light or dark: Settings → Appearance (per device), Automatic follows the system. */
import { expect, test, type Page } from '@playwright/test';
import { closeSettings, openSettings, waitForApp } from './app';

const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const DARK_BG = 'rgb(10, 10, 15)';
const LIGHT_BG = 'rgb(245, 244, 249)';

test.use({ colorScheme: 'dark' });

test('Automatic follows the system: the dark colors, also for the board', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	expect(await bg(page)).toBe(DARK_BG);
	// a game's own token too
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cell').trim())).toBe('#11121a');
	await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute('content', '#0a0a0f');
	const settings = await openSettings(page, 'Appearance');
	await expect(settings.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Automatic' })).toBeChecked();
});

test('the theme setting overrides the system and is kept across a reload', async ({ page }) => {
	await page.goto('/');
	await waitForApp(page);
	let settings = await openSettings(page, 'Appearance');
	await settings.getByRole('radiogroup', { name: 'Theme' }).getByText('Light', { exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	await closeSettings(page);
	expect(await bg(page)).toBe(LIGHT_BG);
	await page.reload();
	await waitForApp(page);
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	expect(await bg(page)).toBe(LIGHT_BG);
	// back to the system's
	settings = await openSettings(page, 'Appearance');
	await settings.getByRole('radiogroup', { name: 'Theme' }).getByText('Automatic', { exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await closeSettings(page);
	expect(await bg(page)).toBe(DARK_BG);
});
