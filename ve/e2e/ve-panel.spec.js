import { test, expect } from '@playwright/test';

// The panel's header (fixtures/texts.html).
const BTN = '#hero .ctas a.btn', H1 = '#hero h1';

// a draft comes with the hash of the published state it started from, or the editor reads it as "published moved";
// base = an older published state the draft came from, stored as the editor keeps it
async function seed(page, { pub = null, draft = null, copy = null, base = null, query = '?owner' } = {}) {
  await page.goto('/fixtures/texts.html' + query);
  await page.evaluate(([p, d, c, b]) => {
    localStorage.clear();
    if (p) localStorage.setItem('ve.texts.pub', JSON.stringify(p));
    if (d) { localStorage.setItem('ve.texts.draft', JSON.stringify(d)); localStorage.setItem('ve.texts.draftBase', window.VE.hsh(window.VE.review.form(b || p))); }
    if (b) localStorage.setItem('ve.texts.base', window.VE.review.form(b));
    if (c) localStorage.setItem('ve.texts.copy', JSON.stringify(c));
  }, [pub, draft, copy, base]);
  await page.reload();
}
async function openEditor(page) {
  await page.evaluate(() => window.veOpen());
  await expect(page.locator('#edx')).toBeVisible();
}
async function open(page, opts) { await seed(page, opts); await openEditor(page); }
const select = (page, css) => page.evaluate((s) => { const el = window.VE.rt.find(s); if (!el) throw new Error('no element for ' + s); window.veTexts.select(el); }, css);

const INK = 'rgb(241, 242, 246)', CYAN = 'rgb(46, 230, 214)';
async function selectDeep(page) {   // six nested wrappers: a path too long for one line
  await page.evaluate(() => { let p = document.querySelector('#list .chips li'); for (let i = 0; i < 6; i++) { const d = document.createElement('div'); d.className = 'deep-wrapper-level'; p.appendChild(d); p = d; } p.textContent = 'fundo'; });
  await select(page, '#list .deep-wrapper-level .deep-wrapper-level .deep-wrapper-level .deep-wrapper-level .deep-wrapper-level .deep-wrapper-level');
}
const top = (page) => page.locator('#edx .edx-top').evaluate((n) => n.getBoundingClientRect().height);
const lines = (page) => page.evaluate(() => {
  const ys = [...document.querySelectorAll('#edx .edx-top :is(h2, button, p)')]
    .filter((n) => n.getClientRects().length && !n.classList.contains('edx-sr'))
    .map((n) => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; }).sort((a, b) => a - b);
  return ys.filter((y, i) => !i || y - ys[i - 1] > 10).length;
});

test('header_Base_ThreeLines', async ({ page }) => {
  await open(page);
  await select(page, BTN);
  expect(await top(page)).toBeLessThanOrEqual(110);
  expect(await lines(page)).toBe(3);
  await expect(page.locator('#edx-one')).toHaveAttribute('aria-label', 'Selecionados (1)');
  await expect(page.locator('#edx [data-x="sc"][data-v="d"]')).toHaveAttribute('title', 'Só desktop · (min-width: 981px)');
  await expect(page.locator('#edx-crumb')).toHaveAttribute('title', /Selecionado: a/);
  await expect(page.locator('#edx-who')).toHaveClass(/edx-sr/);
});

test('header_Worst_FourLinesAtDefaultFiveAtMin', async ({ page }) => {
  await open(page);
  await selectDeep(page);
  await page.click('#edx-all');
  expect(await top(page)).toBeLessThanOrEqual(150);
  expect(await lines(page)).toBeLessThanOrEqual(4);
  await expect(page.locator('#edx-crumb')).toContainText('…');
  await page.locator('#edx .edx-grip').focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  expect(await lines(page)).toBeLessThanOrEqual(5);
});

test('header_SelectionIcons_UseInk', async ({ page }) => {
  await open(page);
  await select(page, BTN);
  for (const x of ['add', 'same', 'none']) await expect(page.locator(`#edx [data-x="${x}"]`)).toHaveCSS('color', INK);
  await page.click('#edx [data-x="add"]');
  await expect(page.locator('#edx [data-x="add"]')).toHaveCSS('color', 'rgb(6, 32, 29)');
});

test('header_Crumb_MonoCyanBehindMutedEllipsis', async ({ page }) => {
  await open(page);
  await selectDeep(page);
  const last = page.locator('#edx-crumb button').last(), cut = page.locator('#edx-crumb .edx-cut');
  await expect(last).toHaveCSS('color', CYAN);
  await expect(last).toHaveCSS('font-size', '11px');
  await expect(last).toHaveCSS('font-family', /monospace/);
  await expect(cut).toHaveCSS('font-size', '11px');
  await expect(cut).toHaveAttribute('title', 'O caminho continua para cima');
});

test('header_TitleIcons_ShareOneCentre', async ({ page }) => {
  await open(page);
  const ys = await page.evaluate(() => [...document.querySelectorAll('#edx .edx-hd svg path')].map((p) => { const b = p.getBBox(), m = p.getScreenCTM(); return m.f + m.d * (b.y + b.height / 2); }));
  expect(ys).toHaveLength(5);
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(0.5);
});

test('header_NoSelection_ShowsHintInPathSlot', async ({ page }) => {
  await open(page);
  await expect(page.locator('#edx-who')).toBeVisible();
  await expect(page.locator('#edx-who')).toContainText('Clique num elemento');
  await select(page, H1);
  await expect(page.locator('#edx-who')).toHaveClass(/edx-sr/);
  await page.click('#edx [data-x="none"]');
  await expect(page.locator('#edx-who')).not.toHaveClass(/edx-sr/);
  await select(page, H1);
  await expect(page.locator('#edx-crumb button')).not.toHaveCount(0);
});

// the lists' height grip
const height = (page) => page.locator('#edx-tree').evaluate((n) => n.getBoundingClientRect().height);
const vgrip = (page) => page.locator('#edx .edx-vgrip');

test('height_DragKeysDoubleClickReload', async ({ page }) => {
  await open(page);
  expect(await height(page)).toBe(340);
  const b = await vgrip(page).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await expect(vgrip(page)).toHaveClass(/is-dr/);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 74); await page.mouse.up();
  await expect(vgrip(page)).not.toHaveClass(/is-dr/);
  expect(await height(page)).toBe(414);
  await expect(vgrip(page)).toHaveAttribute('aria-valuenow', '414');
  await vgrip(page).press('ArrowUp');
  expect(await height(page)).toBe(404);
  await page.reload(); await openEditor(page);
  expect(await height(page)).toBe(404);
  await vgrip(page).dblclick();
  expect(await height(page)).toBe(340);
  await page.reload(); await openEditor(page);
  expect(await height(page)).toBe(340);
});

test('height_SavedTooTall_IsClamped', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ve.texts.ui', JSON.stringify({ lh: 5000 })));
  await openEditor(page);
  expect(await height(page)).toBe(720);
  await vgrip(page).press('ArrowUp');   // from the height on screen, not from the saved number
  expect(await height(page)).toBe(710);
});

test('height_SavedTooTallInShortWindow_SavedValueKept', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ve.texts.ui', JSON.stringify({ lh: 5000 })));
  await page.setViewportSize({ width: 1440, height: 600 });
  await openEditor(page);
  expect(await height(page)).toBe(480);
  await expect(vgrip(page)).toHaveAttribute('aria-valuenow', '480');
  const ui = () => page.evaluate(() => JSON.parse(localStorage.getItem('ve.texts.ui')));
  await page.evaluate(() => { document.querySelector('#edx [data-sec="md"]').open = true; });   // any toggle saves the panel's state
  await expect.poll(async () => (await ui()).sec?.md).toBe(true);
  expect((await ui()).lh).toBe(5000);
});

test('height_ArrowsOnGrip_DoNotNudgeTheSelection', async ({ page }) => {
  await open(page);
  await select(page, H1);
  await vgrip(page).press('ArrowDown');
  expect(await height(page)).toBe(350);
  expect(await page.evaluate(() => window.veTexts.count())).toBe(0);
});
