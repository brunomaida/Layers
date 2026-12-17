import { test, expect } from '@playwright/test';

// The same narrowing with scrollbars that take room, as on the owner's desktop (headless Chromium hides them).
test.use({ launchOptions: { ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), ignoreDefaultArgs: ['--hide-scrollbars'] } });

const sideways = (page) => page.locator('#edx-tree').evaluate((t) => t.scrollWidth - t.clientWidth);
const errors = (page) => page.evaluate(() => window.errs);
async function drawnThrough(page) {
  await page.addInitScript(() => { window.errs = []; addEventListener('error', (e) => window.errs.push(e.message)); });
  await page.goto('/fixtures/sync.html');
  await page.evaluate(() => window.ve.toggle(true));
  await page.evaluate(() => { document.getElementById('p2').insertAdjacentHTML('afterend', '<p>mais um</p>'.repeat(150)); window.ve.select(document.querySelector('#p1')); });
  await expect(page.locator('#edx-tree .lt-r.is-sel')).toContainText('p#p1');
  await page.locator('#edx-tree').evaluate(async (t) => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    for (let y = 0; y < t.scrollHeight; y += t.clientHeight / 2) { t.scrollTop = y; await frame(); await frame(); }
    t.scrollTop = 0; await frame(); await frame();
  });
  expect(await page.locator('#edx-tree').evaluate((t) => t.offsetWidth - t.clientWidth)).toBeGreaterThan(2);   // the bar is there, past the border
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  expect(await errors(page)).toEqual([]);
}
async function settledAndQuiet(page) {
  await expect.poll(() => sideways(page)).toBeLessThanOrEqual(0);
  await page.waitForTimeout(200);   // a ResizeObserver loop is reported a frame after it
  expect(await errors(page)).toEqual([]);
}

test('BarraDeRolagem_PainelEstreitadoPelaAlca_SemLacoDeObservador', async ({ page }) => {
  await drawnThrough(page);
  const g = await page.locator('#edx .edx-grip').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 4 });
  await page.mouse.up();
  await settledAndQuiet(page);
});

test('BarraDeRolagem_JanelaEstreitada_SemLacoDeObservador', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await drawnThrough(page);
  await page.setViewportSize({ width: 600, height: 900 });
  await settledAndQuiet(page);
});
