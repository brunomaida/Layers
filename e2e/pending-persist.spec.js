import { test, expect } from '@playwright/test';
import { readNodes, treeRow } from './tree-helpers.js';
import { act, edit, item, open as openFolder, project } from './ctx-helpers.js';
import { readDisk, SCREENS } from './folder-helpers.js';

// S2.14: pending changes survive a reload. Same axai setup as undo-redo.spec.js.
const SHADOW = '0 0 0 3px rgb(1, 2, 3)';
const KEY = 'fx:fixtures/axai';

function shadows() {
  const host = [...document.querySelectorAll('*')].find((e) => e.shadowRoot && e.shadowRoot.childElementCount);
  return [...host.shadowRoot.querySelectorAll('*')].filter((e) => e.localName !== 'style').map((e) => e.style.boxShadow);
}
const count = (list, needle) => list.filter((v) => v.includes(needle)).length;

async function open(page, ui) {
  await page.goto('/?layers=fixtures/axai/' + (ui === 'mesa' ? '&ui=mesa' : ''));
  await readNodes(page);
  if (ui === 'mesa') { await act(page); return; }
  await (await treeRow(page, { title: '.sum-stat' })).click();
  await page.getByText('Só este', { exact: false }).first().click();
}

const field = (page) => page.locator('xpath=//*[normalize-space(text())="Sombra"]/ancestor::*[.//input[@type="text"]][1]//input[@type="text"]').first();

async function typeShadow(page, text) {
  await field(page).click({ clickCount: 3 });
  await page.keyboard.type(text);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
}

// the same edit on each screen: the Light Table has no property field yet
const editShadow = (page, ui) => (ui === 'mesa' ? edit(page, '.sum-stat', 'boxShadow', SHADOW, 'one') : typeShadow(page, SHADOW));

async function press(page, combo) {
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press(combo);
  await page.waitForTimeout(200);
}

async function reload(page) {
  await page.reload();
  await readNodes(page);
}

const entry = (page) => page.evaluate((k) => {
  const raw = localStorage.getItem('layers/v1/pending');
  return raw ? (JSON.parse(raw).byProject || {})[k] || null : null;
}, KEY);

// The editor's 400 ms trailing write is parked for ten minutes, so only the pagehide drain can persist.
const parkTrailingWrite = (page) => page.addInitScript(() => {
  const st = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...rest) => st(fn, ms === 400 ? 600000 : ms, ...rest);
});

for (const [ui, on] of SCREENS) {
  test('Reload_PendingEdit_RestoresInlineAndToasts' + on, async ({ page }) => {
    await parkTrailingWrite(page);
    await open(page, ui);
    await editShadow(page, ui);
    expect(await entry(page)).toBeNull(); // nothing written yet: the reload must go through pagehide
    await reload(page);
    expect(count(await page.evaluate(shadows), 'rgb(1, 2, 3)')).toBe(1);
    await expect(page.getByText('1 ajuste(s) restaurado(s)')).toBeVisible();
    expect((await entry(page)).changes).toHaveLength(1);
  });
}

for (const [ui, on] of SCREENS) {
  test('Reload_UndoneToEmpty_RestoresNothing' + on, async ({ page }) => {
    await open(page, ui);
    await editShadow(page, ui);
    await expect.poll(() => entry(page)).not.toBeNull(); // the edit was persisted before the undo
    await press(page, 'Control+z');
    await expect.poll(() => entry(page)).toBeNull(); // the trailing write removes the entry
    await reload(page);
    expect(count(await page.evaluate(shadows), 'rgb(1, 2, 3)')).toBe(0);
    await expect(page.getByText('restaurado(s)')).toHaveCount(0);
    expect(await entry(page)).toBeNull();
  });
}

for (const [ui, on] of SCREENS) {
  test('Reload_SourceChanged_DiscardsAndWarns' + on, async ({ page }) => {
    await open(page, ui);
    await editShadow(page, ui);
    await expect.poll(() => entry(page)).not.toBeNull();
    await page.route('**/fixtures/axai/wwwroot/index.html', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()) + '\n<!-- changed -->' });
    });
    await reload(page);
    expect(count(await page.evaluate(shadows), 'rgb(1, 2, 3)')).toBe(0);
    await expect(page.getByText('1 ajuste(s) salvo(s) descartado(s)')).toBeVisible();
    await expect.poll(() => entry(page)).toBeNull();
    await reload(page); // the entry is gone: no second warning
    await expect(page.getByText('descartado(s)')).toHaveCount(0);
  });
}

for (const [ui, on] of SCREENS) {
  test('Reload_LayersJsonChanged_DiscardsAndWarns' + on, async ({ page }) => {
    await open(page, ui);
    await editShadow(page, ui);
    await expect.poll(() => entry(page)).not.toBeNull();
    await page.route('**/fixtures/axai/layers.json', async (route) => {
      const res = await route.fetch();
      const man = JSON.parse(await res.text());
      man.viewport.width += 1; // mock and styles untouched: only the manifest differs
      await route.fulfill({ response: res, body: JSON.stringify(man) });
    });
    await reload(page);
    expect(count(await page.evaluate(shadows), 'rgb(1, 2, 3)')).toBe(0);
    await expect(page.getByText('1 ajuste(s) salvo(s) descartado(s)')).toBeVisible();
  });
}

// S3.5 Task 6: manual requests share the entry of the pending changes.
async function requestOnSelected(page, text) {
  await (await treeRow(page, { title: '.sum-stat' })).click({ button: 'right' });
  await item(page, /Requisição/).click();
  await page.locator('[data-req="R1"] textarea').fill(text);
}

// the Light Table has no request list yet: the text goes in and is read through the component
async function request(page, ui, text) {
  if (ui !== 'mesa') return requestOnSelected(page, text);
  await act(page, 'addRequest', await page.evaluate(() => window.__logic.state.selId));
  await act(page, 'setRequestText', 'R1', text);
}
async function expectRequest(page, ui, text) {
  if (ui === 'mesa') { await act(page); expect(await page.evaluate(() => window.__logic.state.requests.map((r) => [r.id, r.text]))).toEqual([['R1', text]]); return; }
  await page.locator('[data-req-row="R1"]').click();
  await expect(page.locator('[data-req="R1"] textarea')).toHaveValue(text);
}

for (const [ui, on] of SCREENS) {
  test('Reload_ChangeAndRequest_BothRestored' + on, async ({ page }) => {
    await parkTrailingWrite(page);
    await open(page, ui);
    await editShadow(page, ui);
    await request(page, ui, 'Pedido ao lado do ajuste.');
    await act(page);
    const rec = await page.evaluate(() => window.__logic.state.requests[0]);
    expect(rec.pendente).toMatch(/^box-shadow .* → .*rgb\(1, 2, 3\)/); // the node's pending De → Para travels with the request
    await reload(page);
    expect(count(await page.evaluate(shadows), 'rgb(1, 2, 3)')).toBe(1);
    await expect(page.getByText('1 ajuste(s) restaurado(s) · 1 requisição(ões) restaurada(s)')).toBeVisible();
    await expectRequest(page, ui, 'Pedido ao lado do ajuste.');
    const e = await entry(page);
    expect(e.changes).toHaveLength(1);
    expect(e.requests).toHaveLength(1);
  });
}

for (const [ui, on] of SCREENS) {
  test('Reload_SourceChanged_DropsChangesKeepsRequest' + on, async ({ page }) => {
    await open(page, ui);
    await editShadow(page, ui);
    await request(page, ui, 'Sobrevive a fonte mudada.');
    await expect.poll(async () => ((await entry(page)) || { requests: [] }).requests[0]?.text).toBe('Sobrevive a fonte mudada.');
    await page.route('**/fixtures/axai/wwwroot/index.html', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()) + '\n<!-- changed -->' });
    });
    await reload(page);
    expect(count(await page.evaluate(shadows), 'rgb(1, 2, 3)')).toBe(0);
    await expect(page.getByText('1 ajuste(s) salvo(s) descartado(s): arquivo mudou · 1 requisição(ões) restaurada(s) · alvo a confirmar')).toBeVisible();
    await expectRequest(page, ui, 'Sobrevive a fonte mudada.');
    if (ui === 'atual') await expect(page.locator('[data-req="R1"]')).toContainText('alvo a confirmar');
    else expect(await page.evaluate(() => window.__logic.state.requests[0].confirm)).toBe(true);
    await expect.poll(async () => ((await entry(page)) || { changes: [1] }).changes.length).toBe(0); // the dropped changes are rewritten away
    const e = await entry(page);
    expect(e.requests).toHaveLength(1);
    expect(e.requests[0].confirm).toBe(true); // and the request keeps its flag in the store
  });
}

// S12.1: an entry without `v` comes from a version that could name the wrong CSS rule.
const olderVersion = (page, key) => page.addInitScript((key) => {
  if (!sessionStorage.getItem('__older')) return;
  sessionStorage.removeItem('__older');
  const all = JSON.parse(localStorage.getItem('layers/v1/pending'));
  delete all.byProject[key].v;
  localStorage.setItem('layers/v1/pending', JSON.stringify(all));
}, key);
const age = (page) => page.evaluate(() => { window.__logic?.writeConfig(); sessionStorage.setItem('__older', '1'); });

test('Pending_FromOlderVersion_IsDroppedWithNotice', async ({ page }) => {
  await olderVersion(page, KEY);
  await open(page);
  await typeShadow(page, SHADOW);
  await requestOnSelected(page, 'Sobrevive à versão anterior.');
  await expect.poll(async () => (await entry(page))?.requests.length).toBe(1);
  await act(page);
  await age(page);
  await reload(page);
  expect(count(await page.evaluate(shadows), 'rgb(1, 2, 3)')).toBe(0);
  await expect(page.getByText('1 ajuste(s) salvo(s) por versão anterior descartado(s)')).toBeVisible();
  await expect(page.getByText('1 requisição(ões) restaurada(s)')).toBeVisible();
  await expect.poll(async () => (await entry(page)).v).toBe(2);
  expect((await entry(page)).changes).toEqual([]);
});

const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('layers/v1/pending') || '{"byProject":{}}').byProject);
const settledOn = (page, id) => expect.poll(async () => { await act(page); return page.evaluate((id) => { const l = window.__logic; return !!l.state.project && l.state.project.layoutId === id && l.loadedSeq === l.loadSeq; }, id); }).toBe(true);
const editTitle = (page, value) => page.evaluate(async (value) => {
  const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
  await commit({ scope: 'all', selId: l.state.nodes.find((n) => l.els[n.id].classList.contains('title')).id });
  l.applyEdit('color', value);
  await commit({});
}, value);

test('Pending_OlderVersionInOtherLayout_IsSkippedWithReason', async ({ page }) => {
  await openFolder(page, 'multi-layout');
  await act(page);
  await act(page, 'switchLayout', 'config');
  await settledOn(page, 'config');
  await editTitle(page, 'red');
  await act(page, 'switchLayout', 'main');
  await settledOn(page, 'main');
  await page.evaluate(() => { const all = JSON.parse(localStorage.getItem('layers/v1/pending')); delete all.byProject['folder:proj|config'].v; localStorage.setItem('layers/v1/pending', JSON.stringify(all)); });
  const before = await readDisk(page, 'layers/shared.css');
  await act(page, 'openSave');
  await expect(page.getByText('1 pendência de Config não aplicada (salva por versão anterior)')).toBeVisible();
  expect(await readDisk(page, 'layers/shared.css')).toBe(before);
});

test('Pending_FromOlderVersion_IncompleteLoad_StaysOutdated', async ({ page }) => {
  await project(page, { body: '<p id="a" class="k">a</p>', css: '.k { color: red }', man: { styles: ['style.css', 'more.css'] }, files: [['more.css', '.m { top: 0 }']] });
  const reload = async () => { const seq = await page.evaluate(() => { window.__logic.writeConfig(); return window.__logic.loadSeq; }); await page.evaluate(() => window.__logic.doReload()); await expect.poll(() => page.evaluate((seq) => window.__logic.loadedSeq > seq, seq)).toBe(true); await page.evaluate(() => new Promise((r) => window.__logic.setState({}, r))); };
  await page.evaluate(async () => { const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r)); await commit({ scope: 'all', selId: l.state.nodes.find((n) => l.els[n.id].id === 'a').id }); l.applyEdit('color', 'blue'); await commit({}); });
  await expect.poll(async () => Object.values(await stored(page))[0]?.changes.length).toBe(1);
  await page.evaluate(() => { const all = JSON.parse(localStorage.getItem('layers/v1/pending')); Object.values(all.byProject).forEach((e) => { delete e.v; }); localStorage.setItem('layers/v1/pending', JSON.stringify(all)); });
  // the pagehide drain is not involved: the reload is in place, and nothing is dirty
  await page.evaluate(async () => { await window.__proj.removeEntry('more.css'); });
  await reload();
  await expect(page.getByText(/1 ajuste\(s\) salvo\(s\) por versão anterior descartado\(s\)/)).toBeVisible();
  expect(await page.evaluate(() => window.__logic.state.changes)).toEqual([]);
  await page.evaluate(async () => { const w = await (await window.__proj.getFileHandle('more.css', { create: true })).createWritable(); await w.write('.m { top: 0 }'); await w.close(); });
  await reload();
  expect(await page.evaluate(() => window.__logic.state.changes)).toEqual([]);
});
