import { test, expect } from '@playwright/test';

// S12.14: a project page is outside data; no address in it may run a script in the editor's origin.
const PAGE = `<!DOCTYPE html><html><body><main class="wrap">
  <a class="hit" href="java&#10;script:void((window.__ran||=[]).push('newline'))">a</a>
  <a class="hit" href="java&#9;script:void((window.__ran||=[]).push('tab'))">b</a>
  <a class="hit" href="&#1; javascript:void((window.__ran||=[]).push('control'))">c</a>
  <svg viewBox="0 0 90 20" width="90" height="20">
    <a class="hit"><animate attributeName="href" values="javascript:void((window.__ran||=[]).push('animate'))" dur="1s" fill="freeze" repeatCount="indefinite"/><text y="15">d</text></a>
    <a class="hit"><set attributeName="xlink:href" to="javascript:void((window.__ran||=[]).push('set'))"/><text x="30" y="15">e</text></a>
    <circle class="spin" cx="70" cy="10" r="5"><animate attributeName="r" values="3;6;3" dur="1s" repeatCount="indefinite"/></circle>
  </svg>
  <a class="keep" href="#top">f</a>
</main></body></html>`;

test('Import_ScriptAddresses_NeverReachTheStage', async ({ page }) => {
  await page.route('**/multi-layout/layers/main.html*', (route) => route.fulfill({ contentType: 'text/html', body: PAGE }));
  await page.goto('/?layers=fixtures/multi-layout/');
  const stage = () => page.evaluate(() => {
    const roots = [...document.querySelectorAll('*')].map((e) => e.shadowRoot).filter(Boolean).concat(document);
    return roots.map((r) => r.querySelector('.wrap')).find(Boolean) ? roots.flatMap((r) => [...r.querySelectorAll('.wrap')]).length : 0;
  });
  await expect.poll(stage, { timeout: 20_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(1200); // an animated address needs one frame to apply
  const seen = await page.evaluate(async () => {
    const roots = [...document.querySelectorAll('*')].map((e) => e.shadowRoot).filter(Boolean).concat(document);
    const all = (q) => roots.flatMap((r) => [...r.querySelectorAll(q)]);
    const hits = all('.hit');
    for (const a of hits) { a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true })); await new Promise((r) => setTimeout(r, 50)); }
    return { hits: hits.length, ran: [...new Set(window.__ran || [])].sort(), anim: all('.hit animate, .hit set').length, spin: all('.spin animate').length, keep: [...new Set(all('a.keep').map((a) => a.getAttribute('href')))] };
  });
  expect(seen.hits).toBeGreaterThan(0);
  expect(seen.ran).toEqual([]);
  expect(seen.anim, 'an animation of the address is removed').toBe(0);
  expect(seen.spin, 'an animation of another attribute stays').toBeGreaterThan(0);
  expect(seen.keep).toEqual(['#top']);
});
