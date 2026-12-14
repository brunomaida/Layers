import { test, expect } from '@playwright/test';

// The panel's scrollbars (fixtures/texts.html). Its own file: headless hides the bars, and launchOptions is per file.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) } });

const H1 = '#hero h1';

async function open(page) {
  await page.goto('/fixtures/texts.html?owner');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.evaluate(() => window.veOpen());
  await expect(page.locator('#edx')).toBeVisible();
}
const select = (page, css) => page.evaluate((s) => { const el = window.VE.rt.find(s); if (!el) throw new Error('no element for ' + s); window.veTexts.select(el); }, css);

test('scrollbars_PanelBodyIsEightPx', async ({ page }) => {
  await open(page);
  await select(page, H1);
  const w = await page.locator('#edx-body').evaluate((n) => (n.scrollHeight > n.clientHeight ? n.offsetWidth - n.clientWidth : -1));
  expect(w).toBe(8);
});

test('scrollbars_HostSetsStandardProperties_PanelKeepsItsOwn', async ({ page }) => {
  await open(page);
  await select(page, H1);
  await page.addStyleTag({ content: 'html { scrollbar-color: red transparent } * { scrollbar-width: thin }' });
  const body = page.locator('#edx-body');
  expect(await body.evaluate((n) => n.offsetWidth - n.clientWidth)).toBe(8);
  await expect(body).toHaveCSS('scrollbar-color', 'auto');
});
