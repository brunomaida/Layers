import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inject, extractState } from '../tools/ve-inject.mjs';   // also loads globalThis.VE

// the full cycle on a page built by tools/ve-inject.mjs: visitor, owner, export, inject again
const PLAIN = readFileSync(new URL('../fixtures/plain.html', import.meta.url), 'utf8');
const H1 = '#intro > h1:nth-child(1)', LEAD = '#intro > p:nth-child(2)', H2 = '#details > h2:nth-child(1)';
const FOOT = 'body > footer:nth-child(2) > p:nth-child(1)';
const RED = 'rgb(255, 0, 0)', GREEN = 'rgb(0, 128, 0)';
const STATE = { v: 4, els: { b: { [H1]: { color: RED }, [FOOT]: { color: GREEN } } } };
const DRAFT = 've.plain.draft', URL_ = '/inj/plain.html', OWNER = URL_ + '#ve-edit';
const UNSAVED = 'Não foi possível guardar o rascunho.';
const build = (html = PLAIN, o = { state: STATE }) => inject(html, { name: 'plain', ...o }).html;

let errors;
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); });
test.afterEach(() => { expect(errors).toEqual([]); });

async function serve(page, html = build()) {   // site.html is what the next full load gets
  const site = { html, hits: 0 };
  await page.route('**/inj/*.html', (r) => { site.hits++; return r.fulfill({ contentType: 'text/html; charset=utf-8', body: site.html }); });
  return site;
}
async function load(page, url) {   // always a new document: a change of # alone would keep the old one
  await page.goto('about:blank');
  await page.goto(url);
}
async function embeddedShows(page) {
  await expect(page.locator(H1)).toHaveCSS('color', RED);
  await expect(page.locator(FOOT)).toHaveCSS('color', GREEN);
}
async function openEditor(page) {
  await page.click('#ve-open');
  await expect(page.locator('#edx')).toBeVisible();
}
async function hide(page, key) {   // the owner's gesture: click the element, Delete, confirm
  const box = await page.locator(key).boundingBox();
  await page.mouse.click(box.x + 5, box.y + box.height / 2);
  await page.keyboard.press('Delete');
  await page.click('#edx-cf-ok');
  await expect(page.locator(key)).toBeHidden();
}
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), DRAFT);
const savedHidden = (page, ...keys) => expect.poll(async () => Object.keys((await stored(page))?.del?.b ?? {}).sort()).toEqual([...keys].sort());
const msg = (page) => page.locator('#edx-rv-msg');
const title = (page) => page.locator('#edx-draft-s');
const mark = (page, key) => page.locator('#edx-rv-list li', { has: page.locator(`button[title="${key}"]`) }).locator('input[data-x="rvmark"]');
const review = (page) => page.click('#edx-rv-t');
async function exportList(page) {
  await page.click('#edx-rv-exp');
  await expect(page.locator('#edx-rv-io')).toBeVisible();
  const list = JSON.parse(await page.locator('#edx-rv-io').inputValue());
  expect(list.format).toBe('ve-changes/1');
  return list;
}

test('inject_Visitor_SeesEmbeddedStateAndNeverRunsEditor', async ({ page }) => {
  await serve(page);
  await page.addInitScript(([k, d]) => localStorage.setItem(k, d), [DRAFT, JSON.stringify({ v: 4, del: { b: { [LEAD]: 1 } } })]);
  await page.goto(URL_);
  await embeddedShows(page);
  await expect(page.locator(LEAD)).toBeVisible();   // a stored draft is the owner's, not the visitor's
  expect(await page.evaluate(() => [typeof window.VE.apply, typeof window.VE.mount, typeof window.VE.review, typeof window.VE.keys])).toEqual(['function', 'undefined', 'undefined', 'undefined']);
  await expect(page.locator('#edx')).toHaveCount(0);
  await expect(page.locator('#ve-open')).toHaveCount(0);
});

test('inject_OwnerHash_ShowsButtonAndOpensEditor', async ({ page }) => {
  await serve(page);
  await page.goto(OWNER);
  await embeddedShows(page);
  await expect(page.locator('#ve-open')).toHaveText('Editar');
  expect(await page.evaluate(() => typeof window.VE.mount)).toBe('undefined');   // not before the click
  await openEditor(page);
  await expect(page.locator('#ve-open')).toBeHidden();
  await expect(title(page)).toHaveText('Em dia com a página · sem rascunho');
  await page.click('#edx [data-x="close"]');
  await expect(page.locator('#ve-open')).toBeVisible();
  await openEditor(page);
  await expect(page.locator('#edx')).toHaveCount(1);

  await load(page, URL_);
  await expect(page.locator('#ve-open')).toHaveCount(0);
  await page.evaluate(() => { location.hash = 've-edit'; });   // typed into the address bar of an open page
  await openEditor(page);
});

test('inject_HashChangedByPageAnchor_KeepsEditorOpen', async ({ page }) => {
  await serve(page);
  await page.goto(OWNER);
  await page.click('a[href="#details"]');
  await expect(page).toHaveURL(/#details$/);
  await expect(page.locator('#ve-open')).toBeVisible();
  await openEditor(page);
  await page.evaluate(() => new Promise((res) => { addEventListener('hashchange', () => res(), { once: true }); location.hash = 'intro'; }));
  await expect(page).toHaveURL(/#intro$/);
  await expect(page.locator('#edx')).toBeVisible();
  await page.click('#edx [data-x="close"]');
  await openEditor(page);
});

test('inject_Keys_SameAsCleanPage', async ({ page }) => {
  await serve(page);
  await page.goto(OWNER);
  await embeddedShows(page);
  await openEditor(page);
  const keys = () => page.evaluate(() => ['footer p', '#intro h1'].map((s) => window.VE.rt.keyOf(document.querySelector(s))));
  expect(await keys()).toEqual([FOOT, H1]);

  await page.goto('/fixtures/plain.html');   // the page as written, no VE
  expect(await page.evaluate(() => typeof window.VE)).toBe('undefined');
  await expect(page.locator(FOOT)).toHaveText('Rodapé da página.');
  await expect(page.locator(H1)).toHaveText('Título da página');
});

test('inject_ExportPartThenReinjectAndReload_VisitorSeesItAndNoFalseConflict', async ({ page }) => {
  const site = await serve(page);
  await page.goto(OWNER);
  await openEditor(page);
  await hide(page, LEAD);
  await hide(page, FOOT);
  await review(page);
  await mark(page, FOOT).uncheck();
  const list = await exportList(page);
  expect(list.state.del.b).toEqual({ [LEAD]: 1 });

  site.html = build(site.html, { state: list, from: list });
  expect(extractState(site.html)).toEqual(list.state);
  const before = site.hits;
  await page.goto(URL_);
  expect(site.hits).toBe(before + 1);
  await embeddedShows(page);
  await expect(page.locator(LEAD)).toBeHidden();
  await expect(page.locator(FOOT)).toBeVisible();

  await load(page, OWNER);
  await expect(page.locator(FOOT)).toBeHidden();   // the draft, before the editor opens
  await openEditor(page);
  await review(page);
  await expect(title(page)).toHaveText('Rascunho · 1 mudança só neste navegador');
  await expect(msg(page)).toHaveText('Há edições só neste navegador. Exporte e entregue ao Claude Code para os visitantes verem.');
  await expect(mark(page, FOOT)).not.toBeChecked();
  await expect(mark(page, LEAD)).toHaveCount(0);
});

test('inject_ApplyToSourcePath_AdoptsOrAsks', async ({ page }) => {
  const site = await serve(page);
  for (const ownEdit of [false, true]) {
    site.html = build();
    await load(page, URL_);
    await page.evaluate(() => localStorage.clear());
    await load(page, OWNER);
    await openEditor(page);
    await hide(page, LEAD);
    await hide(page, FOOT);
    await review(page);
    const list = await exportList(page);
    if (ownEdit) {
      await review(page);
      await hide(page, H2);
      await savedHidden(page, LEAD, FOOT, H2);
    }

    const { state: pruned, kept } = globalThis.VE.review.trim(list.state, list);
    expect(kept).toEqual([]);
    expect(pruned.del.b ?? {}).toEqual({});
    const source = site.html.replace('<p>Texto de abertura.</p>', '<p hidden>Texto de abertura.</p>').replace('<p>Rodapé da página.</p>', '<p hidden>Rodapé da página.</p>');
    expect(source.split('<p hidden>')).toHaveLength(3);   // applied in the source, every node where it was
    site.html = build(source, { state: pruned, from: list });

    await load(page, OWNER);
    await openEditor(page);
    await review(page);
    if (ownEdit) {
      await expect(msg(page)).toContainText('2 itens saíram do publicado (foram para o fonte?).');
      await expect(msg(page).locator('button')).toHaveText(['Tirar do rascunho', 'Manter']);
      await savedHidden(page, LEAD, FOOT, H2);   // nothing leaves before the answer
    } else {
      await expect(title(page)).toHaveText('Em dia com a página · sem rascunho');
      await savedHidden(page);
      await embeddedShows(page);
    }
  }
});

test('inject_FileUrl_Works', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 've-e2e-'));
  try {
    const file = join(dir, 'plain.html');
    writeFileSync(file, build());
    const url = pathToFileURL(file).href, requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(url + '#ve-edit');
    await embeddedShows(page);
    await openEditor(page);
    await hide(page, LEAD);
    await savedHidden(page, LEAD);
    await review(page);
    expect((await exportList(page)).state.del.b).toEqual({ [LEAD]: 1 });
    await page.reload();
    await expect(page.locator(LEAD)).toBeHidden();   // the draft survived
    expect(requests.filter((u) => !u.startsWith(url) && !u.startsWith('data:'))).toEqual([]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('inject_NoLocalStorage_StillExports', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
  await serve(page);
  await page.goto(OWNER);
  await embeddedShows(page);
  await openEditor(page);
  await hide(page, LEAD);
  await expect(page.locator('#edx-st')).toHaveText(UNSAVED);
  await expect(page.locator('#edx-draft-n')).toHaveText('');   // never "saved" over a draft that was not
  await review(page);
  const list = await exportList(page);
  expect(list.state.del.b).toEqual({ [LEAD]: 1 });
  expect(list.changes).toHaveLength(1);
});

test('inject_EditorBlockedByCsp_ButtonSaysSo', async ({ page }) => {
  const out = build();
  const scripts = [...out.slice(out.indexOf('<!-- ve:begin -->')).matchAll(/^<script>([\s\S]*?)<\/script>$/gm)].map((m) => m[1]);
  expect(scripts).toHaveLength(2);   // the runtime and the adapter: the editor's text is not among them
  const hashes = scripts.map((s) => `'sha256-${createHash('sha256').update(s.replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`);
  await serve(page, out.replace('<meta charset="utf-8">', () => `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="script-src ${hashes.join(' ')}">`));
  await page.goto(OWNER);
  await embeddedShows(page);   // both hashed scripts ran
  await expect(page.locator('#ve-open')).toHaveText('Editar');
  await page.click('#ve-open');
  await expect(page.locator('#ve-open')).toHaveText('Editor bloqueado pela página');
  await expect(page.locator('#ve-open')).toBeDisabled();
  await expect(page.locator('#edx')).toHaveCount(0);
  expect(await page.evaluate(() => typeof window.VE.mount)).toBe('undefined');
});
