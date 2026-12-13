/** The diagnostics log (Keel's keel/log, key `cogito-log-v1`): "Copy log" in Settings puts it on the clipboard. */
import { expect, test } from '@playwright/test';
import { openSettings, waitForApp } from './app';

test('"Copy log" in Settings copies the log: a header and what happened', async ({ page }, testInfo) => {
	await page.goto('/');
	await waitForApp(page);
	// (keel/sync logs turning it on)
	await page.getByRole('switch', { name: 'Sync' }).check();
	const settings = await openSettings(page, 'App');
	await settings.getByRole('button', { name: 'Copy log' }).click();
	const notice = page.getByText('Log copied. Paste it into a message.');
	// shown over the open Settings, not behind it (toBeVisible alone ignores what covers it)
	await expect(notice).toBeInViewport();
	const box = (await notice.boundingBox())!;
	const onTop = await notice.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x!, y!)), [box.x + box.width / 2, box.y + box.height / 2]);
	expect(onTop).toBe(true);
	// (WebKit doesn't let a page read the clipboard)
	if (testInfo.project.name === 'iphone') return;
	const clipboard = await page.evaluate(() => navigator.clipboard.readText());
	expect(clipboard).toMatch(/^Cogito log, copied \d{4}-\d\d-\d\d /);
	expect(clipboard).toMatch(/\nVersion: \S+/);
	expect(clipboard).toMatch(/ info  sync  Sync turned on \(0 PCs paired\)\n/);
});
