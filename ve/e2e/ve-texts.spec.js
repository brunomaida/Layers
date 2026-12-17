import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inject } from '../tools/ve-inject.mjs';

const head = (page, id) => page.locator(`#edx [data-sec="${id}"] > summary`);

async function openOnTitle(page) {
  await page.goto('/fixtures/host.html?owner');
  await page.click('#ve-open');
  await page.click('.title');
  await page.evaluate(() => { document.querySelector('#edx [data-sec="pr"]').open = true; });   // open by default: a click would close it
}

async function height(page, id) {
  await expect(head(page, id)).toBeVisible();
  return (await head(page, id).boundingBox()).height;
}

test('headers_Section_36pxFont14Weight600', async ({ page }) => {
  await openOnTitle(page);
  const ly = head(page, 'ly');
  expect(await height(page, 'ly')).toBe(36);
  await expect(ly).toHaveCSS('font-size', '14px');
  await expect(ly).toHaveCSS('font-weight', '600');
  await expect(ly).toHaveCSS('box-shadow', /inset/);
  await ly.click({ position: { x: 20, y: 18 } });   // the middle holds the "Só textos" button, the left edge the panel's grip
  await expect(ly).toHaveCSS('box-shadow', 'none');
});

test('headers_Subsection_30px', async ({ page }) => {
  await openOnTitle(page);
  expect(await height(page, 'tx')).toBe(30);
});

test('headers_ThirdLevel_26px', async ({ page }) => {
  await openOnTitle(page);
  expect(await height(page, 'pg0')).toBe(26);
  await expect(head(page, 'pg0')).toHaveCSS('font-size', '11.5px');
});

test('headers_CounterPill_UsesInk2', async ({ page }) => {
  await openOnTitle(page);
  await expect(page.locator('#edx-ly-n')).toHaveCSS('color', 'rgb(196, 200, 210)');
});

test('headers_StyleCard_30px', async ({ page }) => {
  await openOnTitle(page);
  await page.click('#edx [data-sec="el"] [data-x="synew"]');
  const card = page.locator('#edx-sy .sy > summary');
  await expect(card).toBeVisible();
  expect((await card.boundingBox()).height).toBe(30);   // the approved proposal draws the style cards at the new subsection size
});

// An input with a placeholder, added by the test: the host page has none.
async function addInput(page, parent) {
  await page.evaluate((sel) => {
    const i = Object.assign(document.createElement('input'), { id: 'ph' });
    i.setAttribute('placeholder', 'velho');
    document.querySelector(sel).appendChild(i);
  }, parent);
}

// Both run in one evaluate: no animation frame (the runtime's observer) can re-apply between the steps.
const applyThenRestore = (page) => page.evaluate(() => {
  const i = document.getElementById('ph');
  VE.apply({ v: 4, txt: { '#ph': { placeholder: 'novo' } } });
  const applied = i.getAttribute('placeholder');
  VE.rt.restoreTxt('#ph');
  return { applied, restored: i.getAttribute('placeholder') };
});

test('Apply_TxtPlaceholder_SetsAttribute', async ({ page }) => {
  await page.goto('/fixtures/host.html');
  await addInput(page, 'body');
  expect((await applyThenRestore(page)).applied).toBe('novo');
});

test('RestoreTxt_Placeholder_BackToOriginal', async ({ page }) => {
  await page.goto('/fixtures/host.html');
  await addInput(page, 'body');
  expect(await applyThenRestore(page)).toEqual({ applied: 'novo', restored: 'velho' });
});

test('Inspector_Placeholder_ShowsAndEditsAttribute', async ({ page }) => {
  await page.goto('/fixtures/host.html?owner');
  await addInput(page, '#intro');
  await page.click('#ve-open');
  await page.click('#ph');
  const field = page.locator('#edx-ta-placeholder');
  await expect(field).toHaveValue('velho');
  await field.fill('novo');
  await expect(page.locator('#ph')).toHaveAttribute('placeholder', 'novo');
});

// ---------- site texts: the draft and the page preview (fixtures/texts.html) ----------
const PUB = 've.texts.pub', DRAFT = 've.texts.draft';
const BTN = '#hero .ctas a.btn', NAV = '#hero nav > a', CTAS = '#hero div.ctas', FOOT = '#foot > a';
const OLD = 'Vamos falar?', NEW = 'Vamos conversar?';
const entry = (s, pt) => ({ s, v: { pt } });
const txDraft = (tx, extra = {}) => ({ v: 4, els: { b: {} }, tx, ...extra });   // "Importar do texto" wants els
const DRAFT_TALK = () => txDraft({ 'cta.talk': entry(BTN, NEW) }, { orig: { 'tx|cta.talk|pt': OLD } });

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
const calls = (page) => page.evaluate(() => window.veCalls);
const stored = (page, k) => page.evaluate((x) => JSON.parse(localStorage.getItem(x)), k);
const count = (page) => page.evaluate(() => window.veTexts.count());
const get = (page, css, lang = 'pt') => page.evaluate(([s, l]) => window.veText.get(document.querySelector(s), l), [css, lang]);
const settle = (page) => page.waitForTimeout(450);   // commit() merges edits closer than 400 ms
const select = (page, css) => page.evaluate((s) => { const el = window.VE.rt.find(s); if (!el) throw new Error('no element for ' + s); window.veTexts.select(el); }, css);
const blur = (page) => page.evaluate(() => document.activeElement.blur());   // in a field the keys are the browser's
async function typeText(page, css, v) { await select(page, css); await page.locator('#edx-t0').fill(v); await blur(page); await settle(page); }
const shows = async (page, v) => { for (const s of [NAV, BTN, FOOT]) await expect(page.locator(s)).toHaveText(v); };
const importState = async (page, state) => {
  await page.evaluate(() => { document.querySelector('#edx [data-sec="io"]').open = true; });
  await page.fill('#edx-io', JSON.stringify(state));
  await page.click('#edx [data-x="imp"]');
  await settle(page);
};

test('site_EditInInspector_DraftOnlyNoSet', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, NEW);
  expect((await calls(page)).set).toEqual([]);
  expect(await get(page, BTN)).toBe(OLD);
  await shows(page, NEW);
  const d = await stored(page, DRAFT);
  expect(d.tx['cta.talk'].v).toEqual({ pt: NEW });
  expect(d.orig['tx|cta.talk|pt']).toBe(OLD);
  await expect(page.locator('#edx-t0')).toHaveValue(NEW);
  await expect(page.locator('#edx-tx-n')).toHaveText('Texto do site: muda em todo lugar onde aparece. Vai ao rascunho; publica em Revisar.');
  await expect(page.locator('#edx-draft-n')).toContainText('Textos do site entram no rascunho.');
});

test('site_EditBackToPublished_EntryLeaves', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, NEW);
  await typeText(page, NAV, OLD);
  const d = await stored(page, DRAFT);
  expect(d.tx).toBeUndefined();
  expect(d.orig['tx|cta.talk|pt']).toBeUndefined();
  await shows(page, OLD);
});

test('setSite_OnlySpacesDiffer_NoEntry', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, 'Vamos  falar? ');
  expect((await calls(page)).set).toEqual([]);
  expect((await calls(page)).preview).toEqual([]);
  expect(await count(page)).toBe(0);
  expect((await stored(page, DRAFT))?.tx).toBeUndefined();
});

test('free_TextAndPlaceholder_TwoChangesUndoable', async ({ page }) => {
  await open(page);
  await typeText(page, '#list > p', 'Outro texto com ');
  await select(page, '#em');
  await page.locator('#edx-ta-placeholder').fill('nome@empresa.com');
  await blur(page);
  await settle(page);
  expect(await count(page)).toBe(2);
  await page.keyboard.press('Control+z');
  expect(await count(page)).toBe(1);
  await expect(page.locator('#em')).toHaveAttribute('placeholder', 'voce@empresa.com');
});

test('preview_FollowsEveryStateSwap', async ({ page }) => {
  await open(page);
  await importState(page, DRAFT_TALK());
  await shows(page, NEW);
  await page.evaluate(() => { document.querySelector('#edx [data-sec="io"]').open = true; });
  await page.click('#edx-rst'); await page.click('#edx-rst');   // "Apagar todas" asks twice
  await shows(page, OLD);
  await settle(page);
  await blur(page);
  await page.keyboard.press('Control+z');
  await shows(page, NEW);
  await page.click('#edx-rv-t');
  await page.click('#edx-rv-list [data-x="rvback"]');   // back to the published value
  await shows(page, OLD);
  await page.click('#edx-rv-t');
  await settle(page);
  await typeText(page, BTN, NEW);
  await shows(page, NEW);
  await page.click('#edx-rv-t');
  await page.click('#edx-rv-drop');
  await page.click('#edx-rv-cf-ok');
  await shows(page, OLD);
  expect((await calls(page)).set).toEqual([]);
});

test('preview_CloseKeeps_ReloadShowsOnOpen', async ({ page }) => {
  await open(page, { draft: txDraft({ 'cta.talk': entry(BTN, NEW) }, { els: { b: { '#hero': { color: 'rgb(255, 0, 0)' } } } }) });
  await shows(page, NEW);
  await page.evaluate(() => window.veTexts.toggle(false));
  await shows(page, NEW);
  await page.reload();
  await expect(page.locator('#hero')).toHaveCSS('color', 'rgb(255, 0, 0)');   // the adapter applies the draft's styles
  await shows(page, OLD);
  expect((await calls(page)).preview).toEqual([]);
  await openEditor(page);
  await shows(page, NEW);
});

test('site_TargetRemoved_GoesToConfirm', async ({ page }) => {
  await open(page, { draft: txDraft({ 'gone.key': entry('#hero > p:nth-child(9)', 'Sumiu') }) });
  await expect(page.locator('#edx-stale')).toHaveText('⚠ 1 a confirmar');
  await select(page, '#list > p');
  await page.keyboard.press('ArrowRight');   // an unrelated edit saves the draft
  await settle(page);
  expect((await stored(page, DRAFT)).tx['gone.key'].v.pt).toBe('Sumiu');
  expect((await calls(page)).preview).toEqual([]);
  await page.click('#edx-stale');
  await expect(page.locator('#edx-ch li.is-stale')).toContainText('Texto do site não encontrado na página.');
  await page.click('#edx-ch li.is-stale [data-x="chdrop"]');
  await expect(page.locator('#edx-stale')).toBeHidden();
  expect((await stored(page, DRAFT)).tx).toBeUndefined();
});

test('site_SelectorGone_FoundByKey', async ({ page }) => {
  await open(page, { draft: txDraft({ 'cta.talk': entry('#hero > p:nth-child(9)', NEW) }) });
  await shows(page, NEW);
  await expect(page.locator('#edx-stale')).toBeHidden();
});

test('site_SelectorNowAnotherKey_PreviewsItsOwnKey', async ({ page }) => {
  await open(page, { draft: txDraft({ 'cta.talk': entry('#hero h1', NEW) }) });
  await shows(page, NEW);
  await expect(page.locator('#hero h1')).toHaveText('Bem-vindo');
});

test('site_NoPreview_MissingTargetStillFlagged', async ({ page }) => {
  await open(page, { query: '?owner&noprev', draft: txDraft({ 'gone.key': entry('#hero > p:nth-child(9)', 'Sumiu'), 'cta.talk': entry(BTN, NEW) }) });
  await expect(page.locator('#edx-stale')).toHaveText('⚠ 1 a confirmar');
  await shows(page, OLD);
});

test('site_NoKey_OneEntryPerElement', async ({ page }) => {
  await open(page, { query: '?owner&nokey' });
  await typeText(page, BTN, NEW);
  const tx = (await stored(page, DRAFT)).tx, ids = Object.keys(tx);
  expect(ids).toHaveLength(1);
  expect(ids[0]).toBe('@' + tx[ids[0]].s);
  await expect(page.locator('#edx-t0')).toHaveValue(NEW);
});

test('boot_PublishedWithTx_IgnoredAndWarned', async ({ page }) => {
  await open(page, { pub: { ...DRAFT_TALK(), els: { b: { '#hero': { color: 'rgb(255, 0, 0)' } } } } });
  await expect(page.locator('#edx-st')).toHaveText('O publicado trouxe textos em rascunho (tx): ignorados.');
  await expect(page.locator('#edx-draft-s')).toHaveText('Publicado · sem rascunho');
  await shows(page, OLD);
  expect(await count(page)).toBe(1);
  expect((await calls(page)).preview).toEqual([]);
});

test('boot_PublishedWithTx_LoadFails_NeverPreviewed', async ({ page }) => {
  await open(page, { query: '?owner&loadfail', pub: DRAFT_TALK() });
  await expect(page.locator('#edx-rv-t')).toBeVisible();
  await shows(page, OLD);
  expect((await calls(page)).preview).toEqual([]);
});

test('noReview_SiteEdit_CallsSetAtOnce', async ({ page }) => {
  await open(page, { query: '?owner&norev' });
  await typeText(page, BTN, NEW);
  const { set } = await calls(page);
  expect(set.length).toBeGreaterThan(0);
  for (const c of set) expect(c).toEqual(['cta.talk', 'pt', NEW]);   // the field reports on input and again on change
  expect((await calls(page)).preview).toEqual([]);
  expect((await stored(page, DRAFT))?.tx).toBeUndefined();
  await expect(page.locator('#edx-tx-n')).toHaveText('Texto do site: muda em todo lugar onde aparece.');
});

const noTxSaved = async (page) => {
  const d = await stored(page, DRAFT);
  expect(d.tx).toBeUndefined();
  expect(Object.keys(d.orig).filter((k) => k.startsWith('tx|'))).toEqual([]);
  return d;
};

test('noReview_ImportedTx_NeverSaved', async ({ page }) => {
  await open(page, { query: '?owner&norev' });
  await importState(page, { ...DRAFT_TALK(), els: { b: { '#hero': { color: 'rgb(255, 0, 0)' } } } });
  expect((await noTxSaved(page)).els.b['#hero']).toEqual({ color: 'rgb(255, 0, 0)' });
  await shows(page, OLD);
  await select(page, '#list > p');
  await page.keyboard.press('ArrowRight');
  await settle(page);
  await page.keyboard.press('Control+z');
  await noTxSaved(page);
});

test('noReview_LoadedTx_NeverSaved', async ({ page }) => {
  await open(page, { query: '?owner&norev', draft: DRAFT_TALK() });
  await select(page, '#list > p');
  await page.keyboard.press('ArrowRight');
  await settle(page);
  await noTxSaved(page);
});

test('stamp_PreviewedSiteText_NoDraftSnippetInFpOrLab', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, 'Rascunho secreto');
  for (const s of [BTN, CTAS, '#hero nav', '#list > p']) {   // the element, two parents (one holds another instance), a control
    await select(page, s);
    await page.keyboard.press('ArrowRight');
    await settle(page);
  }
  const d = await stored(page, DRAFT);
  expect(Object.keys(d.fp)).toHaveLength(4);
  expect(JSON.stringify([d.fp, d.lab])).not.toContain('Rascunho secreto');
  expect(JSON.stringify([d.fp, d.lab])).toContain('Um texto com');
});

test('preview_EditedClasslessElement_NotFlagged', async ({ page }) => {
  await open(page);
  await select(page, '#hero h1');
  await page.keyboard.press('ArrowRight');   // fingerprinted with the published words
  await settle(page);
  await typeText(page, '#hero h1', 'Outro título');
  await expect(page.locator('#hero h1')).toHaveText('Outro título');
  await expect(page.locator('#edx-stale')).toBeHidden();
});

const SECRET = 'Rascunho secreto';
const nudge = async (page, css) => { await select(page, css); await page.keyboard.press('ArrowRight'); await settle(page); };

test('stamp_NoKey_PreviewShownElsewhere_NoDraftSnippet', async ({ page }) => {
  await open(page, { query: '?owner&nokey' });
  await typeText(page, BTN, SECRET);
  await expect(page.locator(NAV)).toHaveText(SECRET);   // the host's preview goes by table key: other instances show it too
  for (const s of ['#hero nav', '#list > p', '#hero h1']) await nudge(page, s);
  const d = await stored(page, DRAFT), stamps = JSON.stringify([d.fp, d.lab]);
  expect(Object.keys(d.fp)).toHaveLength(3);
  expect(stamps).not.toContain(SECRET);
  expect(stamps).toContain('Um texto com');
  expect(stamps).toContain('Bem-vindo');   // bound, but its words are public
});

// A copy of the previewed button. bm binds by data-e, which a copy loses: the fixture's data-k is taken off the copy to match.
const COPY = '#hero [data-ccm-d]';
async function copyPreviewed(page) {
  await open(page);
  await typeText(page, BTN, SECRET);
  await select(page, BTN);
  await page.keyboard.press('Control+d');
  await expect(page.locator(COPY)).toHaveText(SECRET);
  await page.evaluate((s) => document.querySelector(s).removeAttribute('data-k'), COPY);
  await settle(page);
}
async function editCopy(page) {
  await nudge(page, COPY);
  await typeText(page, COPY, 'Texto da cópia');
  const d = await stored(page, DRAFT);
  expect(Object.values(d.txt)).toEqual([{ t: 'Texto da cópia' }]);
  return d;
}

test('copy_OfPreviewedElement_NoDraftWordsInStampsOrOrig', async ({ page }) => {
  await copyPreviewed(page);
  const d = await editCopy(page);
  await nudge(page, CTAS);   // the block that holds the copy
  const after = await stored(page, DRAFT);
  expect(JSON.stringify([after.orig, after.lab, after.fp])).not.toContain(SECRET);
  expect(Object.keys(d.fp).length).toBeGreaterThan(0);
});

test('copy_DraftRevertedAfterwards_NoDraftWordsAnywhere', async ({ page }) => {
  await copyPreviewed(page);
  await typeText(page, BTN, OLD);   // the preview goes; the copy still holds the draft words
  await expect(page.locator(FOOT)).toHaveText(OLD);
  await editCopy(page);
  await nudge(page, CTAS);
  expect(JSON.stringify(await stored(page, DRAFT))).not.toContain(SECRET);
});

// ---------- site texts: review, publish and export ----------
const TABLE = 've.texts.copy';   // the host's translation table: what text.get reads
const table = (over = {}) => ({ pt: { 'hero.title': 'Bem-vindo', 'cta.talk': OLD, 'cta.go': 'Começar', ...over }, en: { 'hero.title': 'Welcome', 'cta.talk': 'Let’s talk?', 'cta.go': '' } });
const EN = 'Shall we talk?';
const RED = 'rgb(255, 0, 0)';
const rid = (...a) => JSON.stringify(a);
const TALK = rid('site-text', 'b', 'cta.talk', 'pt', '');
const UNSENT = '1 textos do site não confirmados.';
const rows = (page) => page.locator('#edx-rv-list .edx-rvl');
const msg = (page) => page.locator('#edx-rv-msg');
const review = (page) => page.click('#edx-rv-t');
const approve = async (page) => { await review(page); await page.click('#edx-rv-pub'); };
const noTx = (st) => {
  expect(st.tx).toBeUndefined();
  expect(Object.keys(st.orig || {}).filter((k) => k.startsWith('tx|'))).toEqual([]);
};
const draftTx = async (page) => (await stored(page, DRAFT))?.tx;
const failPublish = (page) => page.evaluate((k) => {   // the fixture's publish writes the published state: that write throws
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, v) { if (key === k) throw new Error('net'); return set.call(this, key, v); };
}, PUB);

test('review_SiteText_ListedWithFromTo', async ({ page }) => {
  await open(page, { draft: DRAFT_TALK(), copy: table({ 'cta.talk': 'Falar agora?' }) });
  await review(page);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('Texto do site · cta.talk · PT');
  await expect(rows(page)).toContainText('Falar agora? → ' + NEW);   // from what the host holds now, not from orig
  await expect(rows(page)).toContainText('usado em 3');
  await expect(page.getByRole('checkbox', { name: 'Publicar: Texto do site · cta.talk · PT', exact: true })).toBeChecked();
});

test('review_SiteTextRowClick_SelectsAnElementWithTheKey', async ({ page }) => {
  await open(page, { draft: txDraft({ 'cta.talk': entry('#hero h1', NEW) }) });
  await review(page);
  await page.click('#edx-rv-list [data-x="rvsel"]');
  await expect(page.locator('#edx-t0')).toHaveValue(NEW);
});

test('approve_SiteText_SetThenPublishNoTx', async ({ page }) => {
  await open(page);
  await select(page, BTN);
  await page.locator('#edx-t0').fill(NEW);
  await page.locator('#edx-t1').fill(EN);
  await blur(page);
  await settle(page);
  await page.evaluate(() => { const set = window.veText.set; window.atSet = []; window.veText.set = (el, v, l) => { window.atSet.push(window.veCalls.publish); set(el, v, l); }; });
  await approve(page);
  await expect(msg(page)).toContainText('Os visitantes já veem esta versão.');
  expect((await calls(page)).set).toEqual([['cta.talk', 'pt', NEW], ['cta.talk', 'en', EN]]);
  expect(await page.evaluate(() => window.atSet)).toEqual([0, 0]);   // both before publish
  noTx(await stored(page, PUB));
  expect((await stored(page, TABLE)).pt['cta.talk']).toBe(NEW);
  expect((await stored(page, TABLE)).en['cta.talk']).toBe(EN);
  await expect.poll(() => draftTx(page)).toBeUndefined();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.locator('#edx-draft-s')).toHaveText('Publicado · sem rascunho');
  await expect(page.locator('#edx-draft')).toHaveClass(/is-clean/);
  await expect(msg(page)).not.toContainText('não confirmados');
  await shows(page, NEW);
});

test('approve_AllMarkedWithCss_PublishedHasNoTx', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, NEW);
  await nudge(page, '#list > p');
  await approve(page);
  await expect(msg(page)).toContainText('Publicado às');
  const pub = await stored(page, PUB);
  expect(Object.keys(pub.els.b)).toHaveLength(1);
  noTx(pub);
  expect((await calls(page)).set).toEqual([['cta.talk', 'pt', NEW]]);
});

test('approve_OnlySiteTexts_PublishCalledOnce', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, NEW);
  await approve(page);
  await expect(msg(page)).toContainText('Publicado às');
  expect((await calls(page)).publish).toBe(1);
  expect((await calls(page)).set).toHaveLength(1);
  noTx(await stored(page, PUB));
});

test('approve_CssUnmarked_SetsTextPublishesNoCss', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, NEW);
  await nudge(page, '#list > p');
  await review(page);
  await rows(page).filter({ hasNotText: 'Texto do site' }).locator('input[type="checkbox"]').uncheck();
  await page.click('#edx-rv-pub');
  await expect(msg(page)).toContainText('1 segue no rascunho.');
  await expect(msg(page)).not.toContainText('não confirmados');
  expect((await calls(page)).set).toEqual([['cta.talk', 'pt', NEW]]);
  const pub = await stored(page, PUB);
  expect(pub.els.b).toEqual({});
  noTx(pub);
  await expect.poll(() => draftTx(page)).toBeUndefined();
});

test('approve_SiteTextUnmarked_NoSetStaysInDraft', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, NEW);
  await nudge(page, '#list > p');
  await review(page);
  await rows(page).filter({ hasText: 'Texto do site' }).locator('input[type="checkbox"]').uncheck();
  await page.click('#edx-rv-pub');
  await expect(msg(page)).toContainText('1 segue no rascunho.');
  await expect(msg(page)).not.toContainText('não confirmados');   // unmarked, not unconfirmed
  expect((await calls(page)).set).toEqual([]);
  noTx(await stored(page, PUB));
  expect((await draftTx(page))['cta.talk'].v).toEqual({ pt: NEW });
});

test('approve_SetNotStored_StaysWithMessage', async ({ page }) => {
  await open(page, { query: '?owner&setdrop' });
  await typeText(page, BTN, NEW);
  await approve(page);
  await expect(msg(page)).toContainText('Nada foi publicado: ' + UNSENT);
  await expect(msg(page).locator('.edx-msg')).toHaveClass(/is-warn/);
  await expect(msg(page)).not.toContainText('Publicado às');
  await expect(rows(page)).toHaveCount(1);
  expect((await draftTx(page))['cta.talk'].v).toEqual({ pt: NEW });
  noTx(await stored(page, PUB));
  await shows(page, NEW);
});

test('approve_SetNotStoredWithCss_CountsOnlyWhatWentLive', async ({ page }) => {
  await open(page, { query: '?owner&setdrop' });
  await typeText(page, BTN, NEW);
  await nudge(page, '#list > p');
  await nudge(page, '#hero h1');
  await review(page);
  await rows(page).filter({ hasNotText: 'Texto do site' }).first().locator('input[type="checkbox"]').uncheck();
  await page.click('#edx-rv-pub');
  await expect(msg(page)).toContainText(': 1 mudança. 2 seguem no rascunho. ' + UNSENT);
});

test('approve_OneTextHeldOneDropped_StillPublished', async ({ page }) => {
  await open(page);
  await select(page, BTN);
  await page.locator('#edx-t0').fill(NEW);
  await page.locator('#edx-t1').fill(EN);
  await blur(page);
  await settle(page);
  await page.evaluate(() => { const set = window.veText.set; window.veText.set = (el, v, l) => { if (l !== 'en') set(el, v, l); }; });
  await approve(page);
  await expect(msg(page)).toContainText('Publicado às');
  await expect(msg(page)).toContainText(UNSENT);
  await expect(msg(page)).not.toContainText('Nada foi publicado');
});

test('approve_TxTargetMissing_NoSetEntryStays', async ({ page }) => {
  await open(page, { draft: txDraft({ 'gone.key': entry('#hero > p:nth-child(9)', 'Sumiu') }) });
  await review(page);
  await expect(page.locator('#edx-rv-pub')).toHaveText('Publicar com 1 a confirmar');
  await page.click('#edx-rv-pub');
  await expect(page.locator('#edx-rv-cf-t')).toHaveText('Publicar com 1 a confirmar?');
  expect((await calls(page)).publish).toBe(0);   // nothing goes before the answer
  await page.click('#edx-rv-cf-ok');
  await expect(msg(page)).toContainText('Nada foi publicado: ' + UNSENT);
  expect((await calls(page)).set).toEqual([]);
  expect((await calls(page)).publish).toBe(1);
  expect((await draftTx(page))['gone.key'].v).toEqual({ pt: 'Sumiu' });
  noTx(await stored(page, PUB));
});

test('approve_PublishRejectsTextsUnconfirmed_Fails', async ({ page }) => {
  await open(page, { query: '?owner&setdrop' });
  await typeText(page, BTN, NEW);
  await failPublish(page);
  await approve(page);
  await expect(msg(page)).toContainText('Não foi possível publicar.');
  await expect(msg(page)).toContainText(UNSENT);
  await expect(msg(page)).not.toContainText('já estão no ar');
  await expect(page.locator('#edx-rv-msg [data-x="rvretry"]')).toBeVisible();
  expect((await draftTx(page))['cta.talk'].v).toEqual({ pt: NEW });
});

test('approve_PublishRejects_HeldTextsLeaveCssStays', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, NEW);
  await nudge(page, '#list > p');
  await failPublish(page);
  await approve(page);
  await expect(msg(page)).toContainText('Não foi possível publicar.');
  await expect(msg(page)).toContainText('1 textos do site já estão no ar.');
  await expect(msg(page)).not.toContainText('não confirmados');
  await expect.poll(() => draftTx(page)).toBeUndefined();   // set stored it: the host holds the text
  await expect(rows(page)).toHaveCount(1);
});

test('approve_HostWithoutLangs_SetWithNullLang', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => { const T = window.veText, set = T.set; delete T.langs; window.atSet = []; T.set = (el, v, l) => { window.atSet.push(l); set(el, v, l ?? window.veLang); }; });
  await openEditor(page);
  await typeText(page, BTN, NEW);
  await review(page);
  await expect(page.getByRole('checkbox', { name: 'Publicar: Texto do site · cta.talk', exact: true })).toBeChecked();
  await page.click('#edx-rv-pub');
  await expect(msg(page)).toContainText('Os visitantes já veem esta versão.');
  expect(await page.evaluate(() => window.atSet)).toEqual([null]);
  await expect.poll(() => draftTx(page)).toBeUndefined();
});

test('review_SourceAlreadyEqual_EntryPrunedNoUndoStep', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, NEW);
  await page.evaluate(([k, t]) => { localStorage.setItem(k, JSON.stringify(t)); window.veRender(); }, [TABLE, table({ 'cta.talk': NEW })]);
  await review(page);
  await expect(page.locator('#edx-rv-empty')).toBeVisible();
  await expect.poll(() => draftTx(page)).toBeUndefined();
  noTx(await stored(page, DRAFT));
  await review(page);
  await blur(page);
  await page.keyboard.press('Control+z');
  await expect(page.locator('#edx-undo')).toBeDisabled();   // the prune was no step of its own
  await review(page);
  await expect(rows(page)).toHaveCount(0);
});

test('boot_SourceAlreadyEqual_EntryPruned', async ({ page }) => {
  await open(page, { draft: DRAFT_TALK(), copy: table({ 'cta.talk': NEW }) });
  await expect.poll(() => draftTx(page)).toBeUndefined();
  noTx(await stored(page, DRAFT));
  await expect(page.locator('#edx-draft-s')).toHaveText('Publicado · sem rascunho');
});

test('exportOnly_SiteText_InListNoSet', async ({ page }) => {
  await open(page, { query: '?owner&xo' });
  await typeText(page, BTN, NEW);
  await review(page);
  await expect(page.locator('#edx-rv-exp')).toBeEnabled();
  await page.click('#edx-rv-exp');
  await expect(page.locator('#edx-rv-io')).toBeVisible();
  const list = JSON.parse(await page.locator('#edx-rv-io').inputValue());
  expect(list.changes.map((c) => [c.kind, c.key, c.lang, c.val])).toEqual([['site-text', 'cta.talk', 'pt', NEW]]);
  noTx(list.state);
  const sent = await stored(page, 've.texts.sent');
  expect(sent).toHaveLength(1);
  noTx(sent[0].state);
  noTx(await stored(page, 've.texts.base'));
  expect((await calls(page)).set).toEqual([]);
});

// a draft whose base is not the published state: "O publicado mudou", with the overwrite button when it is allowed
async function openMoved(page, off) {
  const pub = { v: 4, els: { b: { '#hero': { color: RED } } } };
  await seed(page, { pub, draft: txDraft({ 'cta.talk': entry(BTN, NEW) }, { els: { b: { '#hero': { color: RED }, '#list > p': { color: RED } } } }) });
  await page.evaluate((x) => { localStorage.setItem('ve.texts.draftBase', 'other'); localStorage.setItem('ve.texts.off', JSON.stringify([x])); }, off);
  await openEditor(page);
  await review(page);
  await expect(msg(page)).toContainText('O publicado mudou');
}

test('overwrite_OnlySiteTextUnmarked_Allowed', async ({ page }) => {
  await openMoved(page, TALK);
  await expect(msg(page)).not.toContainText('marque tudo');
  await page.click('#edx-rv-msg [data-x="rvover"]');
  await expect(msg(page)).toContainText('Publicado às');
  const pub = await stored(page, PUB);
  expect(pub.els.b['#list > p']).toEqual({ color: RED });
  noTx(pub);
  expect((await calls(page)).set).toEqual([]);
  expect((await draftTx(page))['cta.talk'].v).toEqual({ pt: NEW });
});

test('overwrite_CssUnmarked_StillBlocked', async ({ page }) => {
  await openMoved(page, rid('css', 'b', '#list > p', 'color', ''));
  await expect(msg(page)).toContainText('Para publicar por cima, marque tudo.');
  await expect(page.locator('#edx-rv-msg [data-x="rvover"]')).toHaveCount(0);
});

// publish rejects and the reread after it fails too; the store is taken at mount, the fixture keeps it private
const grabStore = (page) => page.evaluate(() => { const mount = window.VE.mount; window.VE.mount = (a) => { window.veStore = a.store; return mount(a); }; });
const failPublishAndReread = (page) => page.evaluate(() => {
  window.veStore.publish = () => { window.veStore.published = () => Promise.reject(new Error('net')); return Promise.reject(new Error('net')); };
});
const LIVE = 'Não foi possível publicar. 1 textos do site já estão no ar.';
const retry = (page) => page.locator('#edx-rv-msg [data-x="rvretry"]');

test('approve_OnlyTextsHeldRereadFails_SaysTheyAreLive', async ({ page }) => {
  await seed(page);
  await grabStore(page);
  await openEditor(page);
  await typeText(page, BTN, NEW);
  await failPublishAndReread(page);
  await approve(page);
  await expect(msg(page)).toContainText(LIVE);
  await expect(retry(page)).toHaveCount(0);   // nothing left in the draft to send
  await expect.poll(() => draftTx(page)).toBeUndefined();
});

test('overwrite_OnlyTextsHeldRereadFails_SaysTheyAreLive', async ({ page }) => {
  const css = { els: { b: { '#hero': { color: RED } } } };
  await seed(page, { pub: { v: 4, ...css }, draft: txDraft({ 'cta.talk': entry(BTN, NEW) }, { els: { b: { ...css.els.b, '#list > p': { color: RED } } } }) });
  await page.evaluate(() => localStorage.setItem('ve.texts.draftBase', 'other'));
  await grabStore(page);
  await openEditor(page);
  await review(page);
  await expect(msg(page)).toContainText('O publicado mudou');
  await review(page);   // the draft's own style edit is removed: only the text is left
  await page.evaluate(() => { document.querySelector('#edx [data-sec="ch"]').open = true; });
  await page.locator('#edx-ch li').filter({ has: page.locator('[title="#list > p"]') }).locator('[data-x="chdel"]').click();
  await review(page);
  await failPublishAndReread(page);
  await page.click('#edx-rv-msg [data-x="rvover"]');
  await expect(msg(page)).toContainText(LIVE);
  await expect(retry(page)).toHaveCount(0);
  await expect(page.locator('#edx-rv-msg [data-x="rvsee"]')).toBeVisible();
});

// ---------- "Só textos": extraction, pruned tree, filters and language ----------
// the list is the layer tree: LEAF = a row with a text, LIT = one in colour (the filters and the search leave the others dim)
const LIST = '#edx-tree', LEAF = LIST + ' .lt-r[data-tn]', LIT = LIST + ' .lt-r.is-tx[data-tn]', STAGE = LIST + ' .lt-st';
const DEF_ON = ['btn', 'link', 'chip', 'label', 'head'], DEF_OFF = ['text', 'sym', 'attr'];
const txKey = (page) => page.locator('#edx [data-x="tx"]');
const pressOn = async (b, attr) => { if ((await b.getAttribute(attr)) !== 'true') await b.click(); };
const openTypes = (page) => pressOn(page.locator('#edx [data-x="txtypes"]'), 'aria-expanded');
const filter = (page, k) => page.locator(`#edx [data-x="txf"][data-v="${k}"]`);
// the mode opens the current part only: the other branches are opened by hand, so a test reaches every text
const openAll = (page) => page.evaluate(() => {
  const box = document.getElementById('edx-tree');
  const next = () => box.querySelector('.lt-r[aria-expanded="false"] [data-lt="tog"]') || [...box.querySelectorAll('.lt-ox > .lt-c')].find((c) => c.textContent === '▸');
  for (let c = next(), i = 0; c && i < 200; c = next(), i++) c.click();
});
const openMode = async (page) => { await pressOn(txKey(page), 'aria-pressed'); await expect(page.locator('#edx-texts')).toBeVisible(); await openTypes(page); };
const openTab = async (page) => { await openMode(page); await openAll(page); };
const rowOf = (page, text) => page.locator(LEAF).filter({ hasText: text });
const litOf = (page, text) => page.locator(LIT).filter({ hasText: text });
const chevron = (row) => row.locator('[data-lt="tog"]').click();
const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))));

test('toggle_OnOff_KeepsSectionOpenAndSelection', async ({ page }) => {
  await open(page);
  const sec = page.locator('#edx [data-sec="ly"]');
  await select(page, FOOT);
  await txKey(page).click();
  await expect(sec).toHaveAttribute('open', '');
  await expect(txKey(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#edx-body')).toBeVisible();
  await expect(page.locator(LEAF + '.is-sel')).toBeInViewport();
  await txKey(page).click();
  await expect(sec).toHaveAttribute('open', '');
  await expect(page.locator('#edx-tree .lt-r.is-sel')).toBeInViewport();
});

test('toggle_SavedTabTx_OpensWithToggleOn', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ve.texts.ui', JSON.stringify({ tab: 'tx', sec: { ly: false } })));
  await openEditor(page);
  await expect(page.locator('#edx-texts')).toBeVisible();
  const ui = await stored(page, 've.texts.ui');
  expect(ui.tx).toBe(true);
  expect(ui.tab).toBeUndefined();
});

test('toggle_Off_CountIsReadWithoutDrawing', async ({ page }) => {
  await open(page);
  await expect(page.locator('#edx-txt-c')).toHaveText('10');
  await expect(page.locator(LEAF)).toHaveCount(0);
  await page.evaluate(() => performance.clearMeasures());
  await select(page, H1);
  await page.evaluate(() => { for (let i = 0; i < 3; i++) window.veRender(); });
  expect(await page.evaluate(() => performance.getEntriesByName('ve:tx-extract').length)).toBe(0);
  await expect.poll(() => page.evaluate(() => performance.getEntriesByName('ve:tx-extract').length)).toBe(1);
});

test('toggle_SectionSavedClosed_ReadsOnlyWhenOpened', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ve.texts.ui', JSON.stringify({ tx: true, sec: { ly: false } })));
  await openEditor(page);
  expect(await page.evaluate(() => performance.getEntriesByName('ve:tx-extract').length)).toBe(0);
  await page.locator('#edx [data-sec="ly"] > summary').click({ position: { x: 20, y: 18 } });
  await expect(page.locator(LEAF)).toHaveCount(4);   // the current part, down to its texts
  await expect(page.locator('#edx-txt-c')).toHaveText('10');
});

test('toggle_OnWithSectionClosed_OpensItAndReadsOnce', async ({ page }) => {
  await open(page);
  await select(page, FOOT);
  await page.evaluate(() => { document.querySelector('#edx [data-sec="ly"]').open = false; });
  await expect.poll(async () => (await stored(page, 've.texts.ui'))?.sec.ly).toBe(false);
  await page.evaluate(() => performance.clearMeasures());
  await txKey(page).click();
  await expect(page.locator('#edx [data-sec="ly"]')).toHaveAttribute('open', '');
  await expect(page.locator(LEAF + '.is-sel')).toBeInViewport();
  expect(await page.evaluate(() => performance.getEntriesByName('ve:tx-extract').length)).toBe(1);
});

test('toggle_ReviewAndBack_ListAndTypedTextStay', async ({ page }) => {
  await open(page);
  await openTab(page);
  await rowOf(page, 'Rápido').dblclick();
  await field(page).fill('Veloz');
  await page.click('#edx-rv-t');
  await expect(page.locator('#edx-texts')).toBeHidden();
  await page.click('#edx-rv-t');
  await expect(rowOf(page, 'Veloz')).toHaveCount(1);   // opening the review writes the open field
  await expect(page.locator(LIT)).toHaveCount(10);
});

test('toggle_StaleSealDuringReview_ShowsTheChanges', async ({ page }) => {
  await open(page, { draft: txDraft({ 'gone.key': entry('#hero > p:nth-child(9)', 'Sumiu') }) });
  await openTab(page);
  await review(page);
  await page.click('#edx-stale');
  await expect(page.locator('#edx-review')).toBeHidden();
  await expect(page.locator('#edx-ch li.is-stale')).toHaveCount(1);
  await expect(page.locator('#edx-texts')).toBeVisible();
});

test('toggle_Types_OpenOnDemand', async ({ page }) => {
  await open(page);
  await txKey(page).click();
  const types = page.locator('#edx [data-x="txtypes"]');
  await expect(types).toHaveText('Tipos 5/8 ▾');
  await expect(filter(page, 'btn')).toBeHidden();
  await types.click();
  await expect(filter(page, 'btn')).toBeVisible();
  await filter(page, 'text').click();
  await expect(types).toContainText('Tipos 6/8');
  await expect(page.locator('#edx-texts .edx-txleg')).toHaveAttribute('title', /tabela do host/);
});

test('tab_Open_DefaultFiltersAndOnlyTextsInColour', async ({ page }) => {
  await open(page);
  await expect(page.locator('#edx-texts')).toBeHidden();
  await openTab(page);
  await expect(page.locator(LIST)).toBeVisible();   // the layer tree is the list
  await expect(page.locator('#edx-one')).toBeVisible();   // the header stays whole
  await expect(txKey(page)).toHaveAttribute('aria-pressed', 'true');
  for (const k of DEF_ON) await expect(filter(page, k)).toHaveAttribute('aria-pressed', 'true');
  for (const k of DEF_OFF) await expect(filter(page, k)).toHaveAttribute('aria-pressed', 'false');
  await expect(filter(page, 'attr')).toHaveText('Ocultos 4');
  await expect(filter(page, 'link')).toHaveText('Links 2');
  await expect(filter(page, 'btn')).toHaveText('Botões 3');
  for (const name of ['header.hero', 'nav', 'div.ctas', 'ul.chips', 'form#f', 'footer#foot']) await expect(page.locator(`${LIST} .lt-r:has(> b:text-is("${name}"))`)).toHaveClass(/is-dim/);
  await expect(page.locator(STAGE + ' b')).toHaveText(['section#hero', 'section#list', 'section#form', 'Fora das etapas']);
  await expect(page.locator(LIT + ' .edx-txv')).toHaveText(['Bem-vindo', 'Vamos falar?', 'Vamos falar?', 'Começar', 'Rápido', 'Seguro', 'Simples', 'E-mail', '✉', 'Vamos falar?']);
  await expect(rowOf(page, 'Rápido').locator('.edx-txk')).toHaveCount(0);   // a text row has no type chip
  await expect(rowOf(page, 'Vamos falar?').first().locator('.edx-txm em')).toHaveText('×3');
  await expect(rowOf(page, 'Vamos falar?').first().locator('.edx-txs')).toHaveText('site');
  await expect(rowOf(page, 'Rápido').locator('.edx-txs')).toHaveText('livre');
  await expect(page.locator('#edx-txt-c')).toHaveText('10');
});

test('tab_Choice_SurvivesReload', async ({ page }) => {
  await open(page);
  await openTab(page);
  await filter(page, 'text').click();
  await filter(page, 'chip').click();
  expect(await stored(page, 've.texts.tx')).toEqual(['btn', 'link', 'label', 'head', 'text']);
  expect((await stored(page, 've.texts.ui')).tx).toBe(true);
  await page.reload();
  await openEditor(page);
  await expect(page.locator('#edx-texts')).toBeVisible();
  await expect(filter(page, 'text')).toHaveAttribute('aria-pressed', 'true');
  await expect(filter(page, 'chip')).toHaveAttribute('aria-pressed', 'false');
  await openAll(page);
  await expect(litOf(page, 'destaque')).toHaveCount(1);
  await expect(rowOf(page, 'Rápido')).toHaveClass(/is-dim/);
  await txKey(page).click();
  await page.reload();
  await openEditor(page);
  await expect(page.locator('#edx-tree')).toBeVisible();
  await expect(page.locator('#edx-texts')).toBeHidden();
});

test('tab_SearchFilterAndEn_ShowsNoEn', async ({ page }) => {
  await open(page);
  await openTab(page);
  await page.locator('#edx-txq').fill('falar');
  await expect(page.locator(LEAF)).toHaveCount(3);
  await expect(page.locator(LEAF + ' small').first()).toHaveText('section#hero · header.hero › nav › a');
  await page.locator('#edx-txq').fill('cta.go');   // by key
  await expect(page.locator(LEAF + ' .edx-txv')).toHaveText(['Começar']);
  await page.locator('#edx-txq').fill('ul.chips');   // the path is not searched: tag, value and key are
  await expect(page.locator(LEAF)).toHaveCount(0);
  await page.locator('#edx-txq').fill('');
  await expect(page.locator(LIT + ' .edx-txk.is-attr')).toHaveCount(0);
  for (const v of ['voce@empresa.com', 'Enviar', 'sem nome acessível']) await expect(rowOf(page, v)).toHaveClass(/is-dim/);
  await filter(page, 'attr').click();
  await expect(page.locator(LIT + ' .edx-txk.is-attr')).toHaveText(['PH', 'ARIA', 'ARIA', 'ALT']);
  await expect(litOf(page, 'voce@empresa.com')).toHaveCount(1);
  await expect(litOf(page, 'Enviar')).toHaveCount(1);
  await expect(litOf(page, 'sem nome acessível')).toHaveCount(1);
  await expect(page.locator('#edx-txt-c')).toHaveText('14');
  await page.locator('#edx [data-x="txl"][data-v="en"]').click();
  await expect(rowOf(page, 'sem EN')).toHaveCount(1);
  await expect(rowOf(page, 'sem EN')).toHaveAttribute('title', /cta\.go/);
  await expect(page.locator('#edx-txm')).toHaveText('Sem tradução 1');
  await expect(rowOf(page, 'Rápido')).toContainText('1 valor');
  await page.locator('#edx-txm').click();
  await expect(page.locator(LIT)).toHaveCount(1);
  await expect(page.locator('#edx-txm')).toHaveAttribute('aria-pressed', 'true');
});

test('tab_ClickRow_SelectsAndScrolls', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { document.getElementById('list').style.height = '1600px'; });
  await openTab(page);
  const link = page.locator(FOOT), row = rowOf(page, 'Vamos falar?').nth(2);
  await expect(link).not.toBeInViewport();
  await row.click();
  await expect(link).toBeInViewport();
  await expect(row).toHaveClass(/is-sel/);
  await expect(page.locator('#edx-st')).toHaveText('Selecionado: a · Fora das etapas › footer#foot');
  await txKey(page).click();
  await expect(page.locator('#edx-who')).toContainText('Selecionado: a · Vamos falar?');
});

test('tab_NoKeyNoPreview_NoUsesAndNotice', async ({ page }) => {
  await open(page, { query: '?owner&nokey&noprev' });
  await openTab(page);
  await expect(page.locator(LIT)).toHaveCount(10);
  await expect(page.locator(LEAF + ' .edx-txm em')).toHaveCount(0);
  const note = page.locator('#edx-txpv');
  await expect(note).toBeHidden();
  await txKey(page).click();
  await typeText(page, BTN, NEW);
  await openTab(page);
  await expect(note).toHaveText('Prévia na página indisponível neste host.');
  await expect(rowOf(page, NEW)).toHaveCount(1);
  await expect(rowOf(page, NEW).locator('.lt-e')).toHaveCount(1);
  await txKey(page).click();
  await openTab(page);
  await expect(note).toBeHidden();   // once per session
});

test('tab_ReviewOpen_HidesTab', async ({ page }) => {
  await open(page);
  await openTab(page);
  await page.click('#edx-rv-t');
  await expect(page.locator('#edx-review')).toBeVisible();
  await expect(page.locator('#edx-texts')).toBeHidden();
  await expect(txKey(page)).toBeHidden();
  await page.click('#edx-rv-t');
  await expect(page.locator('#edx-texts')).toBeVisible();
});

test('tab_UndoAndRender_RowsFollow', async ({ page }) => {
  await open(page);
  await typeText(page, BTN, NEW);
  await openTab(page);
  await expect(rowOf(page, NEW)).toHaveCount(3);
  await blur(page);
  await page.keyboard.press('Control+z');
  await expect(rowOf(page, NEW)).toHaveCount(0);
  await page.evaluate(() => { document.querySelector('.chips').appendChild(document.createElement('li')).textContent = 'Novo'; window.veRender(); });
  await expect(rowOf(page, 'Novo')).toHaveCount(1);
});

test('tab_StageCollapseAndRecolher_HideRows', async ({ page }) => {
  await open(page);
  await openTab(page);
  const list = page.locator(STAGE).nth(1);
  await chevron(list);
  await expect(list).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator(LIT)).toHaveCount(7);
  await chevron(list);
  await expect(page.locator(LIT)).toHaveCount(10);
  await page.click('#edx [data-x="txcol"]');
  await expect(page.locator(LEAF)).toHaveCount(0);
  await expect(page.locator(STAGE)).toHaveCount(4);
});

test('tab_RowKeys_DoNotReachThePage', async ({ page }) => {
  await open(page);
  await openTab(page);
  await rowOf(page, 'Rápido').click();
  await expect(rowOf(page, 'Rápido')).toBeFocused();
  await page.keyboard.press('ArrowDown');   // the next row, not a nudge of the selection
  await expect(rowOf(page, 'Seguro')).toBeFocused();
  expect(await count(page)).toBe(0);
  await page.keyboard.press('Enter');   // selects and opens the field
  await page.keyboard.press('Escape');   // the focus is back on the row
  await expect(rowOf(page, 'Seguro')).toHaveClass(/is-sel/);
  await expect(rowOf(page, 'Seguro')).toBeFocused();
  expect(await count(page)).toBe(0);
  await page.keyboard.press('/');
  await expect(page.locator('#edx-txq')).toBeFocused();
  await blur(page);
  await page.keyboard.press('Delete');   // the confirmation lives in the editing body
  await expect(page.locator('#edx-cf')).toBeVisible();
});

test('tab_NoTexts_SaysWhatWasSweptAndOffersHidden', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.getElementById('page').innerHTML = '<section id="a"><button type="button" class="ic"></button><button type="button" class="ic"></button></section>';
    document.getElementById('foot').remove();
  });
  await openTab(page);
  const list = page.locator(LIST);
  await expect(list).toContainText('Nenhum texto nesta página.');
  await expect(list).toContainText('A varredura passou por 1 etapa e 3 elementos.');
  await expect(list).toContainText('2 botões ou links sem texto nem aria-label.');
  await expect(page.locator(LEAF)).toHaveCount(2);
  await expect(page.locator(LIT)).toHaveCount(0);
  await page.click('#edx [data-x="txhid"]');
  await expect(page.locator(LIT)).toHaveCount(2);
  await expect(filter(page, 'attr')).toHaveAttribute('aria-pressed', 'true');
});

test('tab_AllFiltersOff_OffersEveryKind', async ({ page }) => {
  await open(page);
  await openTab(page);
  for (const k of DEF_ON) await filter(page, k).click();
  await expect(page.locator(LIST)).toContainText('Nada com a busca e os filtros atuais.');
  await expect(page.locator(LIST)).toContainText('17 textos apagados pelos filtros de tipo.');   // dim, not hidden
  await page.click('#edx [data-x="txall"]');
  await expect(page.locator(LIT)).toHaveCount(17);
});

// VE.texts.extract on its own, with a context of the test's: the capture reuses it without the tab
test('extract_InnerSiteAndFields_OneNodePerText', async ({ page }) => {
  await page.goto('/fixtures/texts.html');
  const out = await page.evaluate(() => {
    const form = document.getElementById('form');
    form.insertAdjacentHTML('beforeend', '<a href="#" data-k="cta.talk"><span data-k="cta.talk">Vamos falar?</span></a>' +
      '<textarea placeholder="Mensagem">digitado</textarea><select><option>Um</option></select><svg aria-label="Marca" width="8" height="8"><text>x</text></svg>' +
      '<div data-ve-id="caixa"><p>Dentro</p></div><div class="skip"><p>fora</p></div>');
    const ctx = { parts: [...document.querySelectorAll('#page > section')], outer: [document.getElementById('foot')], label: (i) => 'P' + i,
      skip: (el) => el.matches('.skip'), keyOf: window.VE.rt.keyOf, text: window.veText, langs: ['pt', 'en'], lang: 'pt', notree: /^(script|style|br)$/ };
    const x = window.VE.texts.extract(ctx);
    const leaves = (t, path, acc) => { for (const k of t.kids) if (k.leaf) acc.push([k.n, path]); else leaves(k, path ? path + ' › ' + k.name : k.name, acc); return acc; };
    return {
      parts: x.parts, badSel: x.nodes.filter((n) => n.sel !== window.VE.rt.keyOf(n.el)).map((n) => n.sel),
      badPath: x.tree.flatMap((t) => (t ? leaves(t, '', []) : [])).filter(([n, path]) => x.nodes[n].path !== path),
      leafCount: x.tree.flatMap((t) => (t ? leaves(t, '', []) : [])).length, total: x.nodes.length,
      span: x.nodes.filter((n) => n.el.matches('a > span[data-k]')).length,
      link: x.nodes.filter((n) => n.el.matches('#form > a')).map((n) => [n.attr, n.kind, n.src, n.key, n.uses]),
      fields: x.nodes.filter((n) => n.el.matches('textarea, select, option')).map((n) => n.attr),
      svg: x.nodes.filter((n) => n.el.closest('svg')).map((n) => n.attr),
      boxed: x.nodes.filter((n) => n.el.textContent === 'Dentro').map((n) => [n.sel, n.id, n.part, n.path]),
      skipped: x.nodes.some((n) => n.el.textContent === 'fora'),
    };
  });
  expect(out.parts).toEqual([{ i: 0, label: 'P0', sel: '#hero' }, { i: 1, label: 'P1', sel: '#list' }, { i: 2, label: 'P2', sel: '#form' }]);
  expect(out.badSel).toEqual([]);
  expect(out.badPath).toEqual([]);
  expect(out.leafCount).toBe(out.total);
  expect(out.span).toBe(0);
  expect(out.link).toEqual([['t', 'link', 'site', 'cta.talk', 4]]);
  expect(out.fields).toEqual(['placeholder', 't']);   // a textarea's own text is its value; an option's text is a label
  expect(out.svg).toEqual(['aria-label']);
  expect(out.boxed).toEqual([['[data-ve-id="caixa"] > p:nth-child(1)', '[data-ve-id="caixa"] > p:nth-child(1)', 2, 'div']]);
  expect(out.skipped).toBe(false);
});

test('extract_ButtonClassedElement_IsBtnForItAndItsChildren', async ({ page }) => {
  await open(page);
  const out = await page.evaluate(() => {
    document.getElementById('list').insertAdjacentHTML('beforeend',
      '<div id="cls"><a class="btn" href="#x">Direto</a><a class="btn" href="#x"><span>Filho</span></a><a class="button" href="#x">Outro</a><a class="btnx" href="#x">Link</a></div>');
    const x = window.VE.texts.extract({ parts: [document.getElementById('list')], outer: [document.querySelector('#cls a span')], label: String,
      skip: () => false, keyOf: window.VE.rt.keyOf, text: null, langs: [null], lang: null, notree: /^(script|style)$/ });
    const byText = (t) => x.nodes.filter((n) => n.el.textContent === t && n.el.closest('#cls')).map((n) => n.kind);
    return ['Direto', 'Filho', 'Outro', 'Link'].map(byText);
  });
  expect(out).toEqual([['btn'], ['btn', 'btn'], ['btn'], ['link']]);   // the second 'Filho' is the outer root, which inherits from above
});

// ---------- performance budgets (spec): medians over 20 renders ----------
const grow = (page, n) => page.evaluate((count) => {
  const box = document.getElementById('list'), make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  for (let i = 0; i < count; i++) {
    const li = document.createElement('li'), a = make('a', 'Link ' + i); a.href = '#hero'; li.appendChild(a);
    box.append(li, make('button', 'Botão ' + i), make('span', 'Marca ' + i), make('p', 'Parágrafo ' + i));
  }
}, n);
async function medians(page) {
  const runs = await page.evaluate(async () => {
    performance.clearMeasures();
    for (let i = 0; i < 20; i++) { window.veRender(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); }
    return ['ve:tx-extract', 've:tx-draw'].map((n) => performance.getEntriesByName(n).map((e) => e.duration));
  });
  for (const r of runs) expect(r).toHaveLength(20);
  return runs.map((r) => r.sort((a, b) => a - b)).map((r) => (r[9] + r[10]) / 2);
}
const rowsInDom = (page) => page.locator(LIST + ' .lt-r').count();
// a part engine on the second section: what grows there is in the current part, which the mode opens down to its texts (under the tree's 400 children)
const openGrown = async (page, n) => {
  await open(page, { query: '?owner&parts' });
  await openTab(page);
  await page.evaluate(() => window.veGo(1));
  await grow(page, n);
  await rerender(page);
};
const shownCount = async (page) => Number(await page.locator('#edx-txt-c').textContent());

test('perf_SyntheticPage_WithinBudget', async ({ page }) => {
  await open(page);
  await openMode(page);
  await filter(page, 'attr').click();
  await grow(page, 300);
  const [extract, draw] = await medians(page);
  expect(await shownCount(page)).toBeGreaterThan(600);
  expect(extract).toBeLessThanOrEqual(8);
  expect(draw).toBeLessThanOrEqual(16);
});

test('perf_LargestPart_DrawWithinBudget', async ({ page }) => {   // the spec's largest part: about 250 rows
  await openGrown(page, 45);
  const [, draw] = await medians(page);
  const rows = await rowsInDom(page);
  expect(rows).toBeGreaterThanOrEqual(240);
  expect(rows).toBeLessThanOrEqual(270);
  expect(draw).toBeLessThanOrEqual(16);
});

test('toggle_On_InspectorTypingReadsOnceAfterIt', async ({ page }) => {
  await openTexts(page);
  await select(page, '#list .chips li:nth-child(1)');
  await page.evaluate(() => { document.querySelector('#edx [data-sec="el"]').open = true; });
  await frame(page);
  const during = await page.evaluate(async () => {
    const t = document.getElementById('edx-t0');
    performance.clearMeasures();
    for (let i = 1; i <= 10; i++) { t.value = 'Veloz'.padEnd(5 + i, '!'); t.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); }
    return performance.getEntriesByName('ve:tx-extract').length;
  });
  expect(during).toBe(0);
  await expect(rowOf(page, 'Veloz!!!!!!!!!!')).toHaveCount(1);   // drawn by the one read after the typing, never before it
  expect(await page.evaluate(() => performance.getEntriesByName('ve:tx-extract').length)).toBe(1);
});

test('tree_LongPart_EveryRowDrawnAndItsPartRowSticks', async ({ page }) => {
  await openGrown(page, 90);
  await expect(rowOf(page, 'Botão 89')).toHaveCount(1);
  await page.evaluate(() => { const l = document.getElementById('edx-tree'); l.scrollTop = l.scrollHeight; });
  await expect(page.locator(LEAF).last()).toBeInViewport();   // the footer's link, the tree's last row
  await expect(page.locator(STAGE + ' b').last()).toHaveText('Fora das etapas');
  await page.evaluate(() => { document.getElementById('edx-tree').scrollTop = 4000; });
  const top = () => page.evaluate(() => { const b = document.getElementById('edx-tree').getBoundingClientRect(); return document.elementFromPoint(b.left + 60, b.top + 8).closest('.lt-r')?.querySelector('b')?.textContent; });
  expect(await top()).toBe('section#list');
});

test('grip_ArrowKeys_TreeGrowsToTheCap', async ({ page }) => {
  await openGrown(page, 90);
  await page.locator('#edx .edx-vgrip').focus();
  for (let i = 0; i < 38; i++) await page.keyboard.press('ArrowDown');
  expect((await page.locator(LIST).boundingBox()).height).toBe(720);
});

test('grip_DragPinnedAtTheCap_TreeNotRedrawn', async ({ page }) => {
  await openGrown(page, 90);
  const b = await page.locator('#edx .edx-vgrip').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 420);
  expect((await page.locator(LIST).boundingBox()).height).toBe(720);
  await page.evaluate(() => { window.veDraws = 0; new MutationObserver(() => { window.veDraws++; }).observe(document.getElementById('edx-tree'), { childList: true }); });
  await page.mouse.move(x, y + 480);
  await page.mouse.up();
  await frame(page);
  expect(await page.evaluate(() => window.veDraws)).toBe(0);
});

test('tree_FocusedRowScrolledOut_ArrowsStayInTheTree', async ({ page }) => {
  await openGrown(page, 90);
  await rowOf(page, 'Rápido').click();
  await page.evaluate(() => { const l = document.getElementById('edx-tree'); l.scrollTop = l.scrollHeight; });
  await expect(rowOf(page, 'Rápido')).not.toBeInViewport();
  await page.keyboard.press('ArrowUp');   // never a nudge of the selected element
  expect(await count(page)).toBe(0);
  expect(await page.evaluate(() => !!document.activeElement.closest('#edx-tree'))).toBe(true);
});

test('extract_Sel_EqualsTheRuntimeKey', async ({ page }) => {
  await open(page);
  const out = await page.evaluate(() => {
    const R = window.VE.rt;
    document.getElementById('list').insertAdjacentHTML('afterbegin',
      '<div data-ccm-x="">editor</div><div><p>um</p><p id="twice">dois</p><p id="twice">três</p><span data-ve-id="v1">quatro <b>cinco</b></span></div>');
    const x = window.VE.texts.extract({ parts: ['hero', 'list', 'form'].map((id) => document.getElementById(id)), outer: [document.getElementById('foot')],
      label: String, skip: (el) => el.hasAttribute('data-ccm-x'), keyOf: R.keyOf, text: null, langs: [null], lang: null, notree: /^(script|style)$/ });
    return { total: x.nodes.length, wrong: x.nodes.filter((n) => n.sel !== R.keyOf(n.el)).map((n) => n.sel + ' <> ' + R.keyOf(n.el)) };
  });
  expect(out.total).toBeGreaterThan(10);
  expect(out.wrong).toEqual([]);
});

// ---------- editing in the row, and "A confirmar" ----------
const ED = '#edx-tree .edx-txed', FIELD = ED + ' :is(input, textarea)', GROUP = '#edx-txg';
const field = (page) => page.locator(FIELD);
const openTexts = async (page, opts) => { await open(page, opts); await openTab(page); };
const rerender = async (page) => { await page.evaluate(() => window.veRender()); await frame(page); };
const focusRow = async (page, text) => { await rowOf(page, text).focus(); };
const edit = async (row) => { await row.dblclick(); };

test('inline_Keyboard_EnterTabShiftTabEscF2', async ({ page }) => {
  await openTexts(page);
  await focusRow(page, 'Rápido');
  await page.keyboard.press('F2');
  await expect(field(page)).toHaveValue('Rápido');
  await expect(field(page)).toBeFocused();
  await field(page).fill('Veloz');
  await page.keyboard.press('Tab');   // writes and opens the next row
  await expect(field(page)).toHaveValue('Seguro');
  await expect(field(page)).toBeFocused();
  await expect(page.locator('.chips li').first()).toHaveText('Veloz');
  expect(await count(page)).toBe(1);
  await page.keyboard.press('Shift+Tab');
  await expect(field(page)).toHaveValue('Veloz');
  await field(page).fill('Nada');
  await page.keyboard.press('Escape');   // nothing written, the focus back on the row
  await expect(page.locator(ED)).toHaveCount(0);
  await expect(rowOf(page, 'Veloz')).toBeFocused();
  await expect(page.locator('.chips li').first()).toHaveText('Veloz');
  await page.keyboard.press('Enter');
  await field(page).fill('Ligeiro');
  await page.keyboard.press('Enter');
  await expect(page.locator(ED)).toHaveCount(0);
  await expect(rowOf(page, 'Ligeiro')).toBeFocused();
  await expect(page.locator('.chips li').first()).toHaveText('Ligeiro');
  expect(await count(page)).toBe(1);
  await page.keyboard.press('Control+z');   // each saved row is its own step, however fast
  await expect(page.locator('.chips li').first()).toHaveText('Veloz');
});

test('inline_FreeAndPlaceholder_RowsAndUndo', async ({ page }) => {
  await openTexts(page);
  await filter(page, 'attr').click();
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.keyboard.press('Enter');
  await edit(rowOf(page, 'voce@empresa.com'));
  await expect(field(page)).toHaveAttribute('title', 'Texto livre: vale só para este elemento, nos dois idiomas. Vai ao rascunho; Ctrl+Z desfaz.');
  await field(page).fill('seu@email');
  await page.keyboard.press('Enter');
  await expect(page.locator('#em')).toHaveAttribute('placeholder', 'seu@email');
  expect(await count(page)).toBe(2);
  await expect(page.locator('#edx-draft-s')).toContainText('2 mudanças');
  await page.keyboard.press('Control+z');
  await expect(page.locator('#em')).toHaveAttribute('placeholder', 'voce@empresa.com');
  expect(await count(page)).toBe(1);
  await page.keyboard.press('Control+y');
  expect(await count(page)).toBe(2);
  await review(page);
  await expect(rows(page)).toHaveCount(2);
  const d = await stored(page, DRAFT);
  expect(Object.values(d.txt)).toEqual(expect.arrayContaining([{ t: 'Veloz' }, { placeholder: 'seu@email' }]));
});

test('inline_SiteText_DraftWithAffNote', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, OLD).nth(1));   // the button; the same key is in the nav and in the footer
  const note = 'Texto do site · cta.talk · usado em 3 lugares. Vai ao rascunho; publica em Revisar.';
  await expect(field(page).first()).toHaveAttribute('title', note);
  await expect(page.locator(ED + ' [data-x="txok"]')).toHaveAttribute('title', new RegExp('^Gravar \\(Enter .*' + note.replace(/\./g, '\\.') + '$'));
  await expect(page.locator(ED + ' .is-ed')).toHaveAttribute('title', /div\.ctas › a\.btn · chave cta\.talk$/);
  await expect(page.locator(ED + ' [data-x="txsee"]')).toHaveText('×3');
  await expect(field(page)).toHaveCount(2);
  await expect(page.locator(ED + ' .edx-lang')).toHaveText(['PT', 'EN']);
  await expect(field(page).first()).toBeFocused();
  await expect(field(page).nth(1)).toHaveValue('Let’s talk?');
  await page.click(ED + ' [data-x="txsee"]');
  await expect(page.locator('#ccm-ov .ccm-f')).toHaveCount(3);
  await field(page).first().fill(NEW);
  await field(page).first().press('Enter');
  await shows(page, NEW);
  expect((await calls(page)).set).toEqual([]);
  expect(await draftTx(page)).toEqual({ 'cta.talk': { s: expect.any(String), v: { pt: NEW } } });   // only the changed language
  await review(page);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('Texto do site · cta.talk');
});

test('inline_SecondLanguageList_FocusOnItsField', async ({ page }) => {
  await openTexts(page);
  await page.click('#edx [data-x="txl"][data-v="en"]');
  await focusRow(page, 'Welcome');
  await page.keyboard.press('Enter');
  await expect(page.locator(ED + ' .edx-lang').first()).toHaveText('PT');   // the page's language stays first
  await expect(field(page).nth(1)).toBeFocused();
  await field(page).nth(1).fill('Hello');
  await page.keyboard.press('Enter');
  expect((await draftTx(page))['hero.title'].v).toEqual({ en: 'Hello' });
});

// a host whose preview builds the nodes anew: the second language must not be written on the detached element
test('inline_PreviewReplacesNodes_BothLanguagesOneEntry', async ({ page }) => {
  await openTexts(page, { query: '?owner&nokey' });
  await page.evaluate(() => {
    const show = window.veText.preview;
    window.veText.preview = (el, v, l) => { show(el, v, l); document.querySelectorAll('[data-k]').forEach((x) => x.replaceWith(x.cloneNode(true))); };
  });
  await edit(rowOf(page, 'Bem-vindo'));
  await field(page).first().fill('Olá');
  await field(page).nth(1).fill('Hi');
  await field(page).nth(1).press('Enter');
  await expect(page.locator(ED)).toHaveCount(0);
  const tx = await draftTx(page);
  expect(Object.keys(tx)).toEqual(['@#hero > header:nth-child(1) > h1:nth-child(1)']);
  expect(Object.values(tx)[0]).toEqual({ s: '#hero > header:nth-child(1) > h1:nth-child(1)', v: { pt: 'Olá', en: 'Hi' } });
});

test('inline_HostRendersWhileOpen_FieldKeepsValue', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Seguro'));
  await field(page).fill('Digitado');
  await field(page).evaluate((i) => { i.dataset.probe = '1'; i.setSelectionRange(2, 2); });
  await rerender(page);
  await expect(field(page)).toHaveValue('Digitado');
  await expect(field(page)).toHaveAttribute('data-probe', '1');   // the same node: focus, caret and native undo stay
  await expect(field(page)).toBeFocused();
  expect(await field(page).evaluate((i) => i.selectionStart)).toBe(2);
  await page.evaluate(() => document.querySelector('.chips').prepend(Object.assign(document.createElement('li'), { textContent: 'Antes' })));
  await rerender(page);
  await expect(rowOf(page, 'Antes')).toHaveCount(1);
  await expect(field(page)).toHaveValue('Digitado');
  await page.keyboard.press('Enter');
  await expect(page.locator('.chips li')).toHaveText(['Antes', 'Rápido', 'Digitado', 'Simples']);
});

test('inline_TargetGoneWhileOpen_NothingWritten', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Seguro'));
  await field(page).fill('Digitado');
  await page.evaluate(() => document.querySelector('.chips li:nth-child(2)').remove());   // the neighbour takes its positional id
  await rerender(page);
  await expect(field(page)).toHaveValue('Digitado');
  await field(page).press('Enter');
  await expect(page.locator('#edx-st')).toContainText('nada foi gravado');
  await expect(field(page)).toHaveValue('Digitado');
  expect(await count(page)).toBe(0);
  await expect(page.locator('.chips li')).toHaveText(['Rápido', 'Simples']);
  await field(page).press('Escape');
  await expect(page.locator(ED)).toHaveCount(0);
});

test('inline_LinesText_CtrlEnterWrites', async ({ page }) => {
  await openTexts(page);
  await page.evaluate(() => document.getElementById('list').insertAdjacentHTML('beforeend', '<p id="ln">um<br>dois</p>'));
  await rerender(page);
  await filter(page, 'text').click();
  await edit(rowOf(page, 'um dois'));
  await expect(page.locator(ED + ' textarea')).toHaveValue('um\ndois');
  await expect(page.locator(ED + ' [data-x="txok"]')).toHaveAttribute('title', /^Gravar \(Ctrl\+Enter /);
  await field(page).press('End');
  await field(page).press('Enter');   // a new line, not a save
  await field(page).pressSequentially('três');
  await expect(page.locator(ED)).toHaveCount(1);
  expect(await count(page)).toBe(0);
  await field(page).press('Control+Enter');
  await expect(page.locator(ED)).toHaveCount(0);
  expect(Object.values((await stored(page, DRAFT)).txt)[0].t.split('\n')).toHaveLength(3);
});

test('inline_Buttons_SaveAndCancel', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Nada');
  await page.click(ED + ' [data-x="txno"]');
  await expect(page.locator(ED)).toHaveCount(0);
  expect(await count(page)).toBe(0);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.click(ED + ' [data-x="txok"]');
  await expect(rowOf(page, 'Veloz')).toBeFocused();
  expect(await count(page)).toBe(1);
});

test('inline_AnotherRowOpened_FirstIsSaved', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await edit(rowOf(page, 'Simples'));
  await expect(field(page)).toHaveValue('Simples');
  await expect(page.locator('.chips li').first()).toHaveText('Veloz');
});

test('inline_NoReview_OnlyChangedLanguageSet', async ({ page }) => {
  await openTexts(page, { query: '?owner&norev' });
  await edit(rowOf(page, OLD).nth(1));
  await expect(field(page).first()).toHaveAttribute('title', 'Texto do site · cta.talk · usado em 3 lugares.');
  await field(page).first().press('Enter');   // unchanged: without review a set would publish
  expect((await calls(page)).set).toEqual([]);
  await edit(rowOf(page, OLD).nth(1));
  await field(page).first().fill(NEW);
  await field(page).first().press('Enter');
  expect((await calls(page)).set).toEqual([['cta.talk', 'pt', NEW]]);
  await expect(rowOf(page, NEW)).toHaveCount(3);
});

test('inline_NoKey_NoteWithoutKeyOrCount', async ({ page }) => {
  await openTexts(page, { query: '?owner&nokey' });
  await edit(rowOf(page, 'Bem-vindo'));
  await expect(field(page).first()).toHaveAttribute('title', 'Texto do site. Vai ao rascunho; publica em Revisar.');
  await expect(page.locator(ED + ' [data-x="txsee"]')).toHaveCount(0);
});

test('inline_Marks_WrapsTheSelection', async ({ page }) => {
  await openTexts(page);
  await page.evaluate(() => { window.veText.marks = () => true; });
  await edit(rowOf(page, 'Bem-vindo'));
  const bt = page.locator(ED + ' [data-x="txmk"]').first();
  await field(page).first().evaluate((i) => i.setSelectionRange(0, 0));   // the field opens with its text selected
  await expect(bt).toBeDisabled();
  await field(page).first().evaluate((i) => i.setSelectionRange(0, 3));
  await expect(bt).toBeEnabled();
  await bt.click();
  await expect(field(page).first()).toHaveValue('==Bem==-vindo');
  await expect(bt).toHaveAttribute('aria-label', 'Tirar destaque');
  await page.keyboard.press('Enter');
  expect((await draftTx(page))['hero.title'].v.pt).toBe('==Bem==-vindo');
});

test('inline_ScrolledAway_FieldStaysAndTabOpensTheNext', async ({ page }) => {
  await openGrown(page, 90);
  await edit(rowOf(page, 'Botão 0'));
  await field(page).fill('Primeiro');
  await field(page).evaluate((i) => { i.dataset.probe = '1'; });
  await page.evaluate(() => { const l = document.getElementById('edx-tree'); l.scrollTop = l.scrollHeight; });
  await expect(page.locator(LEAF).last()).toBeInViewport();
  await expect(field(page)).not.toBeInViewport();   // scrolled away, still there
  await expect(field(page)).toHaveValue('Primeiro');
  await expect(field(page)).toHaveAttribute('data-probe', '1');
  await expect(field(page)).toBeFocused();
  await field(page).press('Tab');
  await expect(field(page)).toHaveValue('Link 1');
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toBeInViewport();
  for (let i = 0; i < 40; i++) await page.keyboard.press('Tab');   // well down the tree
  await expect(field(page)).toHaveValue('Link 21');
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toBeInViewport();
});

test('confirm_RemovedTarget_ListedAndKept', async ({ page }) => {
  await openTexts(page);
  await filter(page, 'text').click();
  await edit(rowOf(page, 'Um texto com'));
  await field(page).fill('Outro texto');
  await page.keyboard.press('Enter');
  await expect(page.locator(GROUP)).toBeHidden();
  await page.evaluate(() => document.querySelector('#list > p').remove());
  await rerender(page);
  await expect(page.locator(GROUP)).toContainText('A confirmar · 1');
  await expect(page.locator(GROUP)).toContainText('Outro texto');
  await expect(page.locator(GROUP)).toContainText('Não encontrado na página.');
  await expect(page.locator(GROUP + ' [data-x="txkeep"]')).toHaveCount(0);
  expect(Object.values((await stored(page, DRAFT)).txt)).toEqual([{ t: 'Outro texto' }]);
  await page.click(GROUP + ' [data-x="stale"]');
  await expect(page.locator('#edx-ch li.is-stale')).toHaveCount(1);
  await expect(page.locator('#edx-texts')).toBeVisible();   // the seal opens its section only
});

test('confirm_ChangedTarget_KeepUpdates', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.keyboard.press('Enter');
  await page.evaluate(() => { document.querySelector('.chips li').className = 'novo'; });
  await rerender(page);
  await expect(page.locator(GROUP)).toContainText('A confirmar · 1');
  await expect(page.locator(GROUP)).toContainText('Mudou: era li');
  await page.click(GROUP + ' [data-x="txkeep"]');
  await expect(page.locator(GROUP)).toBeHidden();
  expect(await count(page)).toBe(1);
});

test('confirm_SiteTextWithoutElement_Listed', async ({ page }) => {
  await openTexts(page, { draft: txDraft({ 'gone.key': entry('#hero > p:nth-child(9)', 'Sumiu') }) });
  await expect(page.locator(GROUP)).toContainText('A confirmar · 1');
  await expect(page.locator(GROUP)).toContainText('Sumiu');
  await expect(page.locator(GROUP)).toContainText('Texto do site não encontrado na página.');
  await expect(page.locator(GROUP + ' .edx-txs')).toHaveText('site');
  await page.click(GROUP + ' [data-x="stale"]');
  await expect(page.locator('#edx-ch li.is-stale')).toContainText('Texto do site não encontrado na página.');
});

// ---------- the slim editor: saved text in the row, fields below, the inspector locked ----------
test('inline_Open_RowKeepsSavedTextUntilOk', async ({ page }) => {
  await openTexts(page);
  await rowOf(page, 'Rápido').hover();
  await rowOf(page, 'Rápido').locator('[data-lt="edit"]').click();
  await expect(page.locator(ED + ' .is-ed .edx-txv')).toHaveText('Rápido');
  await field(page).fill('Veloz');
  await expect(page.locator(ED + ' .is-ed .edx-txv')).toHaveText('Rápido');
  await page.click(ED + ' [data-x="txok"]');
  await expect(rowOf(page, 'Veloz')).toHaveCount(1);
});

test('inline_Pencil_ShownOnHoverAndSelectedOnly', async ({ page }) => {
  await openTexts(page);
  const pen = (t) => rowOf(page, t).locator('[data-lt="edit"]');
  await expect(pen('Rápido')).toHaveCSS('opacity', '0');
  await expect(pen('Rápido')).toHaveAttribute('title', 'Editar (duplo clique, Enter ou F2)');
  await rowOf(page, 'Rápido').hover();
  await expect(pen('Rápido')).toHaveCSS('opacity', '1');
  await rowOf(page, 'Rápido').click();
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.activeElement.blur());
  await expect(pen('Rápido')).toHaveCSS('opacity', '1');
  await expect(pen('Rápido')).toHaveCSS('color', 'rgb(46, 230, 214)');
  await expect(pen('Seguro')).toHaveCSS('opacity', '0');
  const glyph = (t) => pen(t).evaluate((b) => getComputedStyle(b, '::before').content);
  expect(await glyph('Rápido')).toBe('""');
  expect(await glyph('Seguro')).toBe('none');   // rows that do not show it pay no glyph
});

test('inline_Field_BottomBorderOnlyNoRing', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveCSS('border-top-width', '0px');
  await expect(field(page)).toHaveCSS('border-bottom-width', '1px');
  await expect(field(page)).toHaveCSS('outline-style', 'none');
  await expect(field(page)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(page.locator(ED + ' [data-x="txok"]')).toHaveCSS('color', 'rgb(139, 144, 156)');
  await expect(page.locator(ED + ' [data-x="txmk"]')).toBeHidden();   // the host marks nothing here
});

test('inline_ThreeLanguages_WritesTheThird', async ({ page }) => {
  await openTexts(page, { query: '?owner&es' });
  await edit(rowOf(page, 'Começar'));
  await expect(page.locator(ED + ' .edx-lang')).toHaveText(['PT', 'EN', 'ES']);
  await page.locator('#edx-tv2').fill('Ya');
  await page.locator('#edx-tv2').press('Enter');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ve.texts.draft'))?.tx?.['cta.go']?.v?.es)).toBe('Ya');
});

test('inline_Open_LocksTheInspectorFields', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await expect(page.locator('#edx-t0')).toBeDisabled();
  await expect(page.locator('#edx-t0')).toHaveAttribute('title', 'Em edição na árvore');
  await page.click(ED + ' [data-x="txno"]');
  await expect(page.locator('#edx-t0')).toBeEnabled();
  expect(await page.locator('#edx [data-x="mark"]').first().getAttribute('title')).toBeNull();
  await filter(page, 'attr').click();
  await edit(rowOf(page, 'voce@empresa.com'));
  await expect(page.locator('#edx-ta-placeholder')).toBeDisabled();
  await page.click(ED + ' [data-x="txno"]');
  await expect(page.locator('#edx-ta-placeholder')).toBeEnabled();
});

test('inline_SameSiteKeyElsewhere_StaysLocked', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Vamos falar?').first());
  await select(page, FOOT);
  await expect(page.locator('#edx-t0')).toBeDisabled();
});

test('inline_FreeTextOpen_OtherFreeElementStaysEnabled', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await select(page, '#list .chips li:nth-child(2)');
  await expect(page.locator('#edx-t0')).toBeEnabled();
  await select(page, '#list .chips');
  await expect(page.locator('#edx-t0')).toBeDisabled();   // no own text: txFill owns it
});

test('inline_HostReplacesNodes_InspectorStaysLocked', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await page.evaluate(() => { const li = document.querySelector('.chips li'); li.replaceWith(li.cloneNode(true)); });
  await rerender(page);
  await expect(page.locator('#edx-t0')).toBeDisabled();
});

// a closed section draws no list, so nothing refreshes the open field's element
test('inline_HostReplacesNodesUnderClosedSection_InspectorStaysLocked', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.locator('#edx [data-sec="ly"] > summary').click({ position: { x: 20, y: 18 } });
  await expect(field(page)).toBeHidden();
  await page.evaluate(() => { const li = document.querySelector('.chips li'); li.replaceWith(li.cloneNode(true)); });
  await rerender(page);
  await page.locator('.chips li').first().click();
  await expect(page.locator('#edx-t0')).toHaveValue('Rápido');
  await expect(page.locator('#edx-t0')).toBeDisabled();
});

test('inline_PageInThirdLanguage_ItsFieldFirstAndFocused', async ({ page }) => {
  await open(page, { query: '?owner&es' });
  await page.evaluate(() => { window.veLang = 'es'; window.veRender(); });
  await openTab(page);
  await edit(rowOf(page, 'Começar'));   // the list itself stays on the first two languages
  const chips = page.locator(ED + ' .edx-lang');
  await expect(chips).toHaveText(['ES', 'PT', 'EN']);
  await expect(chips.first()).toHaveAttribute('title', 'ES: o idioma da página, na tela');
  await expect(chips.nth(1)).toHaveAttribute('title', 'PT: outro idioma');
  await expect(field(page).first()).toHaveValue('Empezar');
  await expect(field(page).first()).toBeFocused();
});

test('inline_OpenedRowGone_InspectorUnlocked', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await page.click(ED + ' [data-x="txok"]');
  await expect(page.locator('#edx-t0')).toBeEnabled();
  await edit(rowOf(page, 'Seguro'));
  await page.locator('#edx [data-x="tx"]').click();   // leaving the list writes and unlocks
  await expect(page.locator('#edx-t0')).toBeEnabled();
});

test('inline_OkAndCancel_ByKeyboard', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.locator(ED + ' [data-x="txok"]').press('Enter');
  await expect(page.locator('.chips li').first()).toHaveText('Veloz');
  await edit(rowOf(page, 'Seguro'));
  await page.locator(ED + ' [data-x="txno"]').press('Space');
  await expect(page.locator(ED)).toHaveCount(0);
});

test('inline_CollapseSection_KeepsFieldAndLock', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.locator('#edx [data-sec="ly"] > summary').click({ position: { x: 20, y: 18 } });
  await expect(field(page)).toBeHidden();
  await expect(page.locator('#edx-t0')).toBeDisabled();
  await page.locator('#edx [data-sec="ly"] > summary').click({ position: { x: 20, y: 18 } });
  await expect(field(page)).toHaveValue('Veloz');
});

test('inline_ElementRemoved_FieldStaysAndNoErrors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.evaluate(() => document.querySelector('.chips li').remove());
  await rerender(page);
  await expect(field(page)).toHaveValue('Veloz');
  expect(errors).toEqual([]);
});

test('inline_ElementRemoved_NeighbourNotLocked', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.evaluate(() => document.querySelector('.chips li').remove());   // the neighbour takes its positional key
  await rerender(page);
  await select(page, '#list .chips li:nth-child(1)');
  await expect(page.locator('#edx-t0')).toHaveValue('Seguro');
  await expect(page.locator('#edx-t0')).toBeEnabled();
});

test('inline_OpenRow_DraftDotAndOneValueFollowTheList', async ({ page }) => {
  await openTexts(page);
  const dot = page.locator(ED + ' .is-ed .lt-e'), one = page.locator(ED + ' .is-ed .edx-txm i').filter({ hasText: '1 valor' });
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.keyboard.press('Enter');
  await edit(rowOf(page, 'Veloz'));
  await expect(dot).toBeVisible();
  await page.click('#edx-undo');
  await expect(page.locator(ED + ' .is-ed .edx-txv')).toHaveText('Rápido');
  await expect(dot).toBeHidden();
  await page.click(ED + ' [data-x="txno"]');
  await page.click('#edx [data-x="txl"][data-v="en"]');
  await edit(rowOf(page, 'Seguro'));
  await expect(one).toBeVisible();
  await page.click('#edx [data-x="txl"][data-v="pt"]');
  await expect(one).toBeHidden();
});

test('inline_OpenRow_NoIndentInSearchAndWhenGone', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  const row = page.locator(ED + ' .is-ed');
  await expect(row).toHaveCSS('padding-left', '28px');
  await page.locator('#edx-txq').fill('falar');
  await expect(row).toHaveCSS('padding-left', '4px');
  await page.locator('#edx-txq').fill('');
  await expect(row).toHaveCSS('padding-left', '28px');
  await page.evaluate(() => document.querySelector('.chips li').remove());
  await rerender(page);
  await expect(row).toHaveCSS('padding-left', '4px');
});

test('toolbar_TextControls_UseTheMockColours', async ({ page }) => {
  await openTexts(page);
  const INK = 'rgb(241, 242, 246)', INK2 = 'rgb(196, 200, 210)', ON = 'rgb(6, 32, 29)';
  const txm = page.locator('#edx-txm'), lang = (l) => page.locator(`#edx [data-x="txl"][data-v="${l}"]`);
  for (const x of ['txm', 'txtypes', 'txcol', 'lycol']) await expect(page.locator(`#edx [data-x="${x}"]`)).toHaveCSS('color', INK);
  await expect(lang('pt')).toHaveCSS('color', ON);
  await expect(lang('en')).toHaveCSS('color', INK2);
  await lang('en').hover();
  await expect(lang('en')).toHaveCSS('color', INK);
  await lang('en').click();   // the pointer stays on it: pressed wins over hover
  await expect(lang('en')).toHaveCSS('color', ON);
  await txm.click();
  await expect(txm).toHaveCSS('color', ON);
});

// an own text with a source wrap: the input cannot hold the break, so it takes a space in its place
test('inline_WrappedOwnText_WordsStayApart', async ({ page }) => {
  await openTexts(page);
  await page.evaluate(() => document.getElementById('list').insertAdjacentHTML('beforeend', '<p id="wr">Long txet\ncontinues <b>aqui</b></p>'));
  await rerender(page);
  await filter(page, 'text').click();
  await edit(rowOf(page, 'Long txet'));
  await expect(field(page)).toHaveValue('Long txet continues');
  await field(page).press('Enter');   // untouched: nothing written
  expect(await count(page)).toBe(0);
  await edit(rowOf(page, 'Long txet'));
  await field(page).fill((await field(page).inputValue()).replace('txet', 'text'));
  await field(page).press('Enter');
  expect(Object.values((await stored(page, DRAFT)).txt)).toEqual([{ t: 'Long text continues' }]);
});

test('inline_SiteBlock_TabReachesBothLanguagesThenLeaves', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Bem-vindo'));
  await field(page).first().fill('Olá');
  await page.keyboard.press('Tab');
  await expect(field(page).nth(1)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(field(page).first()).toBeFocused();
  expect(await draftTx(page)).toBeUndefined();   // moving between the fields writes nothing
  await page.keyboard.press('Tab');
  await field(page).nth(1).fill('Hi');
  await page.keyboard.press('Tab');   // from the last field: the next row
  await expect(field(page).first()).toHaveValue(OLD);
  await expect(field(page).first()).toBeFocused();
  expect((await draftTx(page))['hero.title'].v).toEqual({ pt: 'Olá', en: 'Hi' });
  await page.keyboard.press('Shift+Tab');   // from the first field: the previous row
  await expect(field(page).first()).toHaveValue('Olá');
});

test('confirm_FocusInGroup_SurvivesRedrawAndArrowsStay', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.keyboard.press('Enter');   // the li stays selected: an arrow outside the panel's lists would nudge it
  const li = page.locator('.chips li').first();
  const unmoved = async () => {
    await page.keyboard.press('ArrowRight');
    await expect(li).toHaveCSS('translate', 'none');
    expect(await count(page)).toBe(1);
  };
  await li.evaluate((el) => { el.className = 'novo'; });
  await rerender(page);
  const keep = page.locator(GROUP + ' [data-x="txkeep"]'), see = page.locator(GROUP + ' [data-x="stale"]');
  await see.focus();
  await unmoved();
  await see.evaluate((b) => { b.dataset.probe = '1'; });
  await rerender(page);   // nothing changed: the same button
  await expect(see).toBeFocused();
  await expect(see).toHaveAttribute('data-probe', '1');
  await li.evaluate((el) => { el.className = 'outro'; });
  await rerender(page);   // the reason changed: the group is written again, the focus back on the same button
  await expect(page.locator(GROUP)).toContainText('agora li.outro');
  await expect(see).toBeFocused();
  await unmoved();
  await keep.click();
  await expect(page.locator(GROUP)).toBeHidden();
  await expect(page.locator(LIST)).toBeFocused();
  await unmoved();
});

// two chips edited, then their class changes under them: two entries to confirm
async function twoStale(page) {
  await openTexts(page);
  for (const [from, to] of [['Rápido', 'Veloz'], ['Seguro', 'Firme']]) {
    await edit(rowOf(page, from));
    await field(page).fill(to);
    await page.keyboard.press('Enter');
  }
  await page.evaluate(() => [...document.querySelectorAll('.chips li')].slice(0, 2).forEach((li) => { li.className = 'novo'; }));
  await rerender(page);
  await expect(page.locator(GROUP)).toContainText('A confirmar · 2');
}
const entryOf = (page, text) => page.locator(GROUP + ' .edx-txg-i').filter({ has: page.locator('.edx-txv', { hasText: text }) });

test('confirm_KeepOneOfTwo_FocusNotOnTheOther', async ({ page }) => {
  await twoStale(page);
  await entryOf(page, 'Veloz').locator('[data-x="txkeep"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(GROUP)).toContainText('A confirmar · 1');
  await expect(entryOf(page, 'Firme').locator('[data-x="txkeep"]')).not.toBeFocused();
  await expect(page.locator(LIST)).toBeFocused();
  await page.keyboard.press('Enter');   // a second Enter confirms nothing
  await frame(page);
  await expect(page.locator(GROUP)).toContainText('A confirmar · 1');
});

test('confirm_EntryMovesUp_FocusFollowsIt', async ({ page }) => {
  await twoStale(page);
  const see = entryOf(page, 'Firme').locator('[data-x="stale"]');
  await see.focus();
  await page.evaluate(() => { document.querySelector('.chips li').className = ''; });   // the first one is no longer stale
  await rerender(page);
  await expect(page.locator(GROUP)).toContainText('A confirmar · 1');
  await expect(see).toBeFocused();
});

// ---------- ve-texts/1: ed.capture, "Exportar textos" and tools/ve-texts.mjs ----------
const P = '#list > p:nth-child(2)', SEND = '#f > button:nth-child(3)', IMG = '#f > img:nth-child(5)';
const FREE_PUB = 'Publicado aqui', FREE_DRAFT = 'Rascunho livre', PH_DRAFT = 'novo@empresa.com';
const published = () => ({ v: 4, txt: { [P]: { t: FREE_PUB }, [SEND]: { 'aria-label': 'Mandar' }, [IMG]: { alt: 'Marca' } },
  orig: { [`txt|${P}|t`]: 'Um texto com', [`txt|${SEND}|aria-label`]: 'Enviar', [`txt|${IMG}|alt`]: 'Logo' } });
// over published(): a site text, a changed free text, a new placeholder without its orig, and the alt taken back
const drafted = () => ({ v: 4, els: { b: {} }, tx: { 'cta.talk': entry(BTN, NEW) }, txt: { [P]: { t: FREE_DRAFT }, [SEND]: { 'aria-label': 'Mandar' }, '#em': { placeholder: PH_DRAFT } },
  orig: { 'tx|cta.talk|pt': OLD, [`txt|${P}|t`]: 'Um texto com', [`txt|${SEND}|aria-label`]: 'Enviar', [`txt|${IMG}|alt`]: 'Logo' } });
const capture = (page, opts) => page.evaluate((o) => window.VE.ed.capture(o), opts);
const nodeAt = (file, sel, attr = 't') => file.nodes.find((n) => n.sel === sel && n.attr === attr);
const byKey = (file, key) => file.nodes.filter((n) => n.key === key);
const byKind = (nodes) => nodes.reduce((m, n) => ({ ...m, [n.kind]: (m[n.kind] || 0) + 1 }), {});
const hashOf = (page, state) => page.evaluate((s) => window.VE.hsh(window.VE.review.form(s)), state);

test('capture_InPage_SameCountsAsTab', async ({ page }) => {
  await openTexts(page);
  for (const k of DEF_OFF) await filter(page, k).click();
  const tab = {};
  for (const k of [...DEF_ON, ...DEF_OFF]) { const n = Number(await filter(page, k).locator('> :first-child').textContent()); if (n) tab[k] = n; }
  const { file, report } = await capture(page);
  expect(byKind(file.nodes)).toEqual(tab);
  expect(file).toMatchObject({ format: 've-texts/1', page: page.url(), langs: ['pt', 'en'], pageLang: 'pt', source: { table: null, stateBase: await hashOf(page, null) } });
  expect(new Date(file.capturedAt).toISOString()).toBe(file.capturedAt);
  expect(file.parts.map((p) => [p.i, p.sel])).toEqual([[0, '#hero'], [1, '#list'], [2, '#form']]);
  expect(file.nodes.filter((n) => 'el' in n || 'empty' in n)).toEqual([]);
  expect(file.nodes.filter((n) => ('stable' in n) !== !n.key)).toEqual([]);
  expect(byKey(file, 'cta.talk').map((n) => [n.id, n.uses])).toEqual([['t:cta.talk#1', 3], ['t:cta.talk#2', 3], ['t:cta.talk#3', 3]]);
  expect(byKey(file, 'cta.talk')[1]).toMatchObject({ src: 'site', now: { pt: OLD, en: 'Let’s talk?' }, base: { pt: OLD }, fp: { s: 'a.btn', l: 'pt', x: OLD }, st: '' });
  expect(nodeAt(file, '#em', 'placeholder')).toMatchObject({ src: 'livre', stable: false, now: { '*': 'voce@empresa.com' }, base: { '*': 'voce@empresa.com' } });
  const stable = file.nodes.filter((n) => n.stable !== false).length;
  expect(report).toContain(`Ids estáveis: ${stable} de ${file.nodes.length}`);
  expect(report).toContain('Botões ou links sem nome acessível: 1');
});

test('capture_WithPrev_EditedAndStale', async ({ page }) => {
  await open(page);
  const prev = (await capture(page)).file;
  byKey(prev, 'cta.go')[0].base = { pt: 'Antes', en: '' };
  prev.nodes.push({ id: '#gone', sel: '#gone', attr: 't', kind: 'text', base: { '*': 'Sumiu' }, now: { '*': 'Sumiu' }, fp: { s: 'h6', l: 'pt', x: 'Sumiu' }, st: '' });
  const { file, report } = await capture(page, { prev });
  expect(file.nodes.filter((n) => n.st === 'stale').map((n) => n.id)).toEqual(['#gone']);
  expect(file.nodes.filter((n) => n.st === 'edited').map((n) => [n.id, n.base.pt, n.now.pt])).toEqual([['t:cta.go#1', 'Antes', 'Começar']]);
  expect(report).toMatch(/Mudaram desde a captura anterior: 1\n- `t:cta\.go#1`/);
  expect(report).toMatch(/Sumiram \(stale\): 1\n- `#gone`/);
});

test('capture_WithDrafts_NowPublishedNoDraftWords', async ({ page }) => {
  await open(page, { pub: published(), draft: drafted() });
  await shows(page, NEW);
  await expect(page.locator(P)).toContainText(FREE_DRAFT);
  const { file, report } = await capture(page);
  expect(byKey(file, 'cta.talk').map((n) => [n.now.pt, n.base.pt])).toEqual([[OLD, OLD], [OLD, OLD], [OLD, OLD]]);
  expect(nodeAt(file, P).now).toEqual({ '*': FREE_PUB });
  expect(nodeAt(file, '#em', 'placeholder').now).toEqual({ '*': 'voce@empresa.com' });
  expect(nodeAt(file, SEND, 'aria-label').now).toEqual({ '*': 'Mandar' });
  expect(nodeAt(file, IMG, 'alt').now).toEqual({ '*': 'Marca' });
  for (const word of [NEW, FREE_DRAFT, PH_DRAFT]) expect(JSON.stringify(file) + report).not.toContain(word);
  expect(file.nodes.filter((n) => 'draft' in n)).toEqual([]);
  expect(file.source.stateBase).toBe(await hashOf(page, published()));
});

test('exportTexts_HasDraft', async ({ page }) => {
  await open(page, { pub: published(), draft: drafted() });
  await review(page);
  await page.click('#edx-rv-tx');
  await expect(page.locator('#edx-rv-io')).toBeVisible();
  const file = JSON.parse(await page.locator('#edx-rv-io').inputValue());
  expect(file.format).toBe('ve-texts/1');
  expect(byKey(file, 'cta.talk').map((n) => [n.now.pt, n.draft])).toEqual([[OLD, { pt: NEW }], [OLD, { pt: NEW }], [OLD, { pt: NEW }]]);
  expect(nodeAt(file, P).draft).toEqual({ '*': FREE_DRAFT });
  expect(nodeAt(file, '#em', 'placeholder').draft).toEqual({ '*': PH_DRAFT });
  expect(nodeAt(file, IMG, 'alt').draft).toEqual({ '*': 'Logo' });   // back to the page's own: published still says Marca
  expect(file.nodes.filter((n) => 'draft' in n)).toHaveLength(6);   // the published aria-label the draft keeps is not one
  const rest = JSON.stringify(file.nodes.map(({ draft, ...n }) => n));
  for (const word of [NEW, FREE_DRAFT, PH_DRAFT]) expect(rest).not.toContain(word);
});

test('capture_PanelClosed_SameNodes', async ({ page }) => {
  await open(page);
  const opened = (await capture(page)).file.nodes;
  await page.evaluate(() => window.veTexts.toggle(false));
  await expect(page.locator('#edx')).toBeHidden();
  expect((await capture(page)).file.nodes).toEqual(opened);
});

test('capture_NoReview_NowIsSavedState', async ({ page }) => {
  await seed(page, { query: '?owner&norev' });
  await page.evaluate(([k, sel]) => localStorage.setItem(k, JSON.stringify({ v: 4, txt: { [sel]: { t: 'Salvo' } } })), [DRAFT, P]);
  await page.reload();
  await openEditor(page);
  const { file } = await capture(page);
  expect(nodeAt(file, P).now).toEqual({ '*': 'Salvo' });
  expect(file.source.stateBase).toBe(await page.evaluate(() => window.VE.hsh(window.VE.review.form(JSON.parse(window.veTexts.json())))));
});

test('capture_PublishedUnreadable_Rejects', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => { const mount = window.VE.mount; window.VE.mount = (a) => { a.store.published = () => Promise.reject(new Error('x')); return mount(a); }; });
  await openEditor(page);
  await expect(capture(page)).rejects.toThrow('não foi possível ler a versão publicada');
});

const TOOL = fileURLToPath(new URL('../tools/ve-texts.mjs', import.meta.url));
const FIXTURE = 'http://127.0.0.1:5181/fixtures/texts.html?owner';
const tool = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', timeout: 50_000 });
function inTmp(run) {   // in/ takes what the test writes, out/ only what the tool writes
  const dir = mkdtempSync(join(tmpdir(), 've-texts-')), out = mkdtempSync(join(tmpdir(), 've-texts-out-'));
  try { run(dir, out, join(out, 've-texts.json')); } finally { for (const d of [dir, out]) rmSync(d, { recursive: true, force: true }); }
}
const refused = (r, out, reason) => { expect(r.stderr).toContain(reason); expect(r.status).toBe(2); expect(readdirSync(out)).toEqual([]); };

test('tool_FixtureUrl_WritesBothFiles', () => inTmp((dir, out, json) => {
  const first = tool(FIXTURE, '-o', json);
  expect([first.status, first.stderr]).toEqual([0, '']);
  expect(readdirSync(out).sort()).toEqual(['text-report.md', 've-texts.json']);
  const file = JSON.parse(readFileSync(json, 'utf8'));
  expect(file.format).toBe('ve-texts/1');
  expect(byKey(file, 'cta.talk')).toHaveLength(3);
  expect(readFileSync(join(out, 'text-report.md'), 'utf8')).toContain('Ids estáveis:');
  const again = tool(FIXTURE, '--prev', json, '-o', json);
  expect([again.status, again.stderr]).toEqual([0, '']);
  expect(JSON.parse(readFileSync(json, 'utf8')).nodes.filter((n) => n.st)).toEqual([]);
}));

test('tool_PrevWrongFormat_Exit2NothingWritten', () => inTmp((dir, out, json) => {
  const prev = join(dir, 'prev.json');
  for (const bad of [{ format: 've-changes/1', changes: [] }, { format: 've-texts/1', nodes: [{ id: '#a' }] }, null]) {
    writeFileSync(prev, JSON.stringify(bad));
    refused(tool(FIXTURE, '--prev', prev, '-o', json), out, 'prev não é ve-texts/1');
  }
  refused(tool('-o', json), out, 'uso: ve-texts.mjs');
  refused(tool(FIXTURE), out, 'uso: ve-texts.mjs');
}));

test('tool_NoParts_Exit2NothingWritten', () => inTmp((dir, out, json) => {
  const src = (p) => `<script src="${new URL(p, import.meta.url).href}"></script>`, page = join(dir, 'empty.html');
  writeFileSync(page, `<!DOCTYPE html><meta charset="utf-8"><main id="page"></main><button type="button" id="ve-open">Editar</button>${src('../ve-runtime.js')}${src('../ve-editor.js')}
<script>document.getElementById('ve-open').onclick = () => VE.mount({ root: '#page', pages: '#page > section' }).toggle(true);</script>`);
  refused(tool(pathToFileURL(page).href, '-o', json), out, 'a página não tem etapas');
}));

test('tool_EditorBlocked_Exit2NothingWritten', () => inTmp((dir, out, json) => {
  const html = inject(readFileSync(new URL('../fixtures/plain.html', import.meta.url), 'utf8'), { name: 'plain', state: { v: 4 } }).html;
  const hashes = [...html.slice(html.indexOf('<!-- ve:begin -->')).matchAll(/^<script>([\s\S]*?)<\/script>$/gm)]
    .map((m) => `'sha256-${createHash('sha256').update(m[1].replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`);
  const page = join(dir, 'csp.html');
  writeFileSync(page, html.replace('<meta charset="utf-8">', () => `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="script-src ${hashes.join(' ')}">`));
  refused(tool(pathToFileURL(page).href + '#ve-edit', '-o', json), out, 'Editor bloqueado pela página');
}));

test('tool_ReportUnwritable_Exit2OutputAsBefore', () => inTmp((dir, out, json) => {
  mkdirSync(join(out, 'text-report.md'));   // the second write fails
  const first = tool(FIXTURE, '-o', json);
  expect(first.status).toBe(2);
  expect(readdirSync(out)).toEqual(['text-report.md']);
  writeFileSync(json, 'anterior');
  expect(tool(FIXTURE, '-o', json).status).toBe(2);
  expect(readFileSync(json, 'utf8')).toBe('anterior');
}));

// ---------- a draft holding only site texts is no style change of its own ----------
const H1 = '#hero h1';
const layer = (color) => ({ v: 4, els: { b: color ? { [H1]: { color } } : {} } });
const textsOver = (state) => ({ ...state, tx: { 'cta.talk': entry(BTN, NEW) }, orig: { 'tx|cta.talk|pt': OLD } });
const BLUE = 'rgb(0, 0, 255)';
const hashStored = (page, k) => page.evaluate((x) => window.VE.hsh(window.VE.review.form(JSON.parse(localStorage.getItem(x)))), k);
const adopted = async (page, color) => {
  await expect.poll(async () => (await stored(page, DRAFT)).els.b[H1]?.color ?? '').toBe(color);
  const d = await stored(page, DRAFT);
  expect(d.tx['cta.talk'].v).toEqual({ pt: NEW });
  expect(d.orig['tx|cta.talk|pt']).toBe(OLD);
  await review(page);
  await expect(msg(page)).not.toContainText('O publicado mudou');
  await expect(msg(page)).not.toContainText('do publicado');
  await expect(rows(page)).toHaveCount(1);
  await shows(page, NEW);
  expect(await page.evaluate(() => localStorage.getItem('ve.texts.draftBase'))).toBe(await hashStored(page, PUB));
  expect((await calls(page)).publish).toBe(0);
};

for (const [name, now] of [['Changed', BLUE], ['Removed', '']]) {
  test(`boot_TextOnlyDraftPublished${name}_AdoptsAndKeepsTexts`, async ({ page }) => {
    await open(page, { pub: layer(now), base: layer(RED), draft: textsOver(layer(RED)) });
    await adopted(page, now);
  });
}

test('boot_TextTypedWhilePublishedLoads_AdoptsAndKeepsTexts', async ({ page }) => {
  await seed(page, { pub: layer(RED) });
  await page.evaluate(([k, next]) => {
    localStorage.setItem(k, JSON.stringify(next));   // published anew after the page was laid with the old state
    const mount = window.VE.mount;
    window.VE.mount = (a) => {
      const read = a.store.published;
      a.store.published = () => new Promise((res) => { window.veRelease = () => res(read()); });
      return mount(a);
    };
  }, [PUB, layer(BLUE)]);
  await openEditor(page);
  await typeText(page, BTN, NEW);
  await page.evaluate(() => window.veRelease());
  await adopted(page, BLUE);
});

test('exportOnly_TextOnlyDraftUnknownBuild_NotFlagged', async ({ page }) => {
  await seed(page, { query: '?owner&xo', pub: layer(RED), draft: textsOver(layer(RED)) });
  await page.evaluate(() => localStorage.setItem('ve.texts.consumed', '2026-12-01T00:00:00.000Z'));   // a build this browser did not export
  await page.reload();
  await openEditor(page);
  await review(page);
  await expect(rows(page)).toHaveCount(1);
  await expect(msg(page)).not.toContainText('não reconhece');
  await expect(page.locator('#edx-rv-exp')).toBeEnabled();
});

// ---------- the bm adapter: the part that lays the page before the editor loads, run with stub host globals ----------
const BM = fileURLToPath(new URL('../adapters/bm-site.js', import.meta.url));
async function bmBoot(page, { published, local, base = null }) {
  await page.route('**/fixtures/style.json', (route) => route.fulfill({ json: published }));
  await page.goto('/fixtures/plain.html');
  await page.addScriptTag({ url: '/ve-runtime.js' });
  await page.evaluate(([l, b]) => {
    localStorage.clear();
    localStorage.setItem('site.style', JSON.stringify(l));
    if (b) localStorage.setItem('site.style.draftBase', window.VE.hsh(JSON.stringify(window.VE.norm(b))));
    Object.assign(window, { VE_STATE: null, VE_SC: { b: null }, VE_EDITOR: '', render: () => {}, store: (k, v) => localStorage.setItem(k, v) });
  }, [local, base]);
  await page.addScriptTag({ path: BM });
  return page.evaluate(async () => { await veLoaded; return { state: window.VE.state(), local: JSON.parse(localStorage.getItem('site.style') || 'null') }; });
}
const talk = (color) => ({ ...layer(color), tx: { 'cta.talk': entry(BTN, NEW) }, orig: { 'tx|cta.talk|pt': OLD } });

test('bm_TextOnlyDraftEqualToPublished_LaysPublishedKeepsDraft', async ({ page }) => {
  const r = await bmBoot(page, { published: layer(RED), local: talk(RED) });
  expect(r.state.tx).toBeUndefined();
  expect(r.state.els.b[H1].color).toBe(RED);
  expect(r.local.tx['cta.talk'].v.pt).toBe(NEW);
});

test('bm_TextOnlyDraftOlderBase_LaysNewPublishedKeepsDraft', async ({ page }) => {
  const r = await bmBoot(page, { published: layer(BLUE), local: talk(RED), base: layer(RED) });
  expect(r.state.els.b[H1].color).toBe(BLUE);
  expect(r.local.tx['cta.talk'].v.pt).toBe(NEW);
  expect(r.local.els.b[H1].color).toBe(RED);   // the draft is the editor's to adopt
});

test('bm_OwnStyleDraftOlderBase_KeepsOwnStyles', async ({ page }) => {
  const r = await bmBoot(page, { published: layer(BLUE), local: talk('rgb(0, 128, 0)'), base: layer(RED) });
  expect(r.state.els.b[H1].color).toBe('rgb(0, 128, 0)');
});

// ---------- leaving an open field: Revisar, turning "Só textos" off and closing write it as Enter does ----------
const EXITS = {
  Review: { leave: (page) => review(page), back: async (page) => { await review(page); } },
  Toggle: { leave: (page) => txKey(page).click(), back: (page) => txKey(page).click() },
  Close: { leave: (page) => page.click('#edx [data-x="close"]'), back: (page) => openEditor(page) },
};
const gone = async (page, name) => {
  if (name === 'Review') await expect(page.locator('#edx-review')).toBeVisible();
  else if (name === 'Toggle') await expect(page.locator('#edx-texts')).toBeHidden();
  else await expect(page.locator('#edx')).toBeHidden();
};

for (const [name, x] of Object.entries(EXITS)) {
  test(`exit_${name}_OpenFieldSaved`, async ({ page }) => {
    await openTexts(page);
    await edit(rowOf(page, OLD).first());
    await field(page).first().fill(NEW);
    await x.leave(page);
    await gone(page, name);
    await expect.poll(async () => (await draftTx(page))?.['cta.talk']?.v).toEqual({ pt: NEW });
    await shows(page, NEW);
    await x.back(page);
    await expect(page.locator(ED)).toHaveCount(0);
  });

  test(`exit_${name}_UnchangedField_WritesNothing`, async ({ page }) => {
    await openTexts(page);
    await edit(rowOf(page, OLD).first());
    await x.leave(page);
    await gone(page, name);
    await x.back(page);
    await expect(page.locator(ED)).toHaveCount(0);
    expect((await calls(page)).preview).toEqual([]);
    expect(await count(page)).toBe(0);
    expect(await stored(page, DRAFT)).toBeNull();
  });

  test(`exit_${name}_TargetGone_FieldAndMessageStay`, async ({ page }) => {
    await openTexts(page);
    await edit(rowOf(page, 'Seguro'));
    await field(page).fill('Digitado');
    await page.evaluate(() => document.querySelector('.chips li:nth-child(2)').remove());
    await rerender(page);
    await x.leave(page);
    await expect(field(page)).toBeVisible();
    await expect(field(page)).toHaveValue('Digitado');
    await expect(field(page)).toBeFocused();
    await expect(page.locator('#edx-st')).toContainText('nada foi gravado');
    expect(await count(page)).toBe(0);
    await field(page).press('Escape');   // cancelled: the way out is open again
    await x.leave(page);
    await gone(page, name);
  });
}

// ---------- late renders, hosts without langs, "Limpar edições" ----------
test('render_LateElement_PreviewedAndNotFlagged', async ({ page }) => {
  await open(page, { copy: table({ 'late.key': 'Antes' }), draft: txDraft({ 'late.key': entry('#list > p:nth-child(4)', 'Depois') }, { orig: { 'tx|late.key|pt': 'Antes' } }) });
  await expect(page.locator('#edx-stale')).toHaveText('⚠ 1 a confirmar');
  await page.evaluate(() => { document.querySelector('#list').insertAdjacentHTML('beforeend', '<p data-k="late.key"></p>'); window.veRender(); });
  await expect(page.locator('#list [data-k="late.key"]')).toHaveText('Depois');
  await expect(page.locator('#edx-stale')).toBeHidden();
  await review(page);
  await expect(page.locator('#edx-rv-pub')).toHaveText('Aprovar e publicar');
});

test('summary_HostWithoutLangs_LabelHasNoLanguage', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => { delete window.veText.langs; });
  await openEditor(page);
  await typeText(page, BTN, NEW);
  await page.evaluate(() => { for (const s of ['ch', 'io']) document.querySelector(`#edx [data-sec="${s}"]`).open = true; });
  await expect(page.locator('#edx-ch li b')).toHaveText('Texto do site · cta.talk');
  await page.click('#edx [data-x="exp"]');
  expect(JSON.parse(await page.locator('#edx-io').inputValue()).changes.map((c) => c.label)).toEqual(['Texto do site · cta.talk']);
});

test('clear_Selection_DropsItsSiteTextsUndoable', async ({ page }) => {
  await open(page);
  await typeText(page, '#hero h1', 'Olá');
  await typeText(page, BTN, NEW);
  await page.evaluate(() => { document.querySelector('#edx [data-sec="el"]').open = true; });
  await page.click('#edx [data-x="clr"]');
  await shows(page, OLD);
  await expect(page.locator('#hero h1')).toHaveText('Olá');   // not selected: its text stays
  let d = await stored(page, DRAFT);
  expect(Object.keys(d.tx)).toEqual(['hero.title']);
  expect(Object.keys(d.orig)).toEqual(['tx|hero.title|pt']);
  await blur(page);
  await page.keyboard.press('Control+z');
  await shows(page, NEW);
  d = await stored(page, DRAFT);
  expect(d.tx['cta.talk'].v).toEqual({ pt: NEW });
  expect(d.orig['tx|cta.talk|pt']).toBe(OLD);
});

// ---------- published anew while the editor is open: a text-only draft has no style of its own to lay over it ----------
test('approve_TextOnlyDraftPublishedMidSession_AdoptsAndPublishes', async ({ page }) => {
  await open(page, { pub: layer(RED), draft: textsOver(layer(RED)) });
  await page.evaluate(([k, st]) => localStorage.setItem(k, JSON.stringify(st)), [PUB, layer(BLUE)]);
  await approve(page);
  await expect(msg(page)).toContainText('Publicado às');
  await expect(msg(page)).not.toContainText('O publicado mudou');
  const pub = await stored(page, PUB);
  expect(pub.els.b[H1]).toEqual({ color: BLUE });
  noTx(pub);
  const c = await calls(page);
  expect([c.publish, c.set]).toEqual([1, [['cta.talk', 'pt', NEW]]]);
  await expect.poll(() => draftTx(page)).toBeUndefined();
  expect((await stored(page, DRAFT)).els.b[H1]).toEqual({ color: BLUE });
});

test('clear_HostWithoutText_ClearsWithoutError', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await seed(page);
  await page.evaluate(() => { const mount = window.VE.mount; window.VE.mount = (a) => { delete a.text; return mount(a); }; });
  await openEditor(page);
  const key = await page.evaluate((s) => window.VE.rt.keyOf(document.querySelector(s)), H1);   // "Limpar" drops edits by element key
  await importState(page, textsOver({ v: 4, els: { b: { [key]: { color: RED } } } }));
  await select(page, H1);
  await page.evaluate(() => { document.querySelector('#edx [data-sec="el"]').open = true; });
  await page.click('#edx [data-x="clr"]');
  await settle(page);
  expect(errors).toEqual([]);
  expect((await stored(page, DRAFT)).els.b[key]).toBeUndefined();
});

// ---------- a selection made on the page reaches its row in "Só textos", as it does in the full tree ----------
const addButtons = async (page, n) => {
  await page.evaluate((count) => {
    const s = document.getElementById('list');
    for (let i = 0; i < count; i++) s.appendChild(Object.assign(document.createElement('button'), { type: 'button', id: 'b' + i, textContent: 'Extra ' + i, style: 'display:block' }));   // one per line: none under the panel
    window.veRender();
  }, n);
  await frame(page);
};
const inView = (page) => page.evaluate(() => {
  const box = document.querySelector('#edx-tree'), row = box.querySelector('.lt-r[data-tn].is-sel');
  if (!row) return false;
  const r = row.getBoundingClientRect(), b = box.getBoundingClientRect();
  return r.top >= b.top && r.bottom <= b.bottom;
});
const listTop = (page) => page.evaluate(() => document.querySelector('#edx-tree').scrollTop);
const toTop = (page) => page.evaluate(() => { document.querySelector('#edx-tree').scrollTop = 0; });

test('pageSelect_RowOutOfView_ScrollsListToItWithoutTakingFocus', async ({ page }) => {
  await openTexts(page);
  await addButtons(page, 40);
  await toTop(page);
  await page.click('#b39');
  expect(await inView(page)).toBe(true);
  expect(await page.evaluate(() => !!document.activeElement.closest('#edx'))).toBe(false);
});

test('pageSelect_CollapsedStage_OpensItAndShowsRow', async ({ page }) => {
  await openTexts(page);
  const stage = page.locator(STAGE).filter({ hasText: '#list' });
  await chevron(stage);
  await expect(stage).toHaveAttribute('aria-expanded', 'false');
  await page.click('.chips li:nth-child(2)');
  await expect(stage).toHaveAttribute('aria-expanded', 'true');
  expect(await inView(page)).toBe(true);
});

test('pageSelect_FilteredKind_LightsOnlyThatRowUntilAnotherSelection', async ({ page }) => {
  await openTexts(page);
  const para = rowOf(page, 'Um texto com'), sym = rowOf(page, '1/3');
  await expect(para).toHaveClass(/is-dim/);
  await page.click('#list p', { position: { x: 2, y: 4 } });
  await expect(para).toHaveClass(/is-sel/);
  await expect(para).toHaveClass(/is-tx/);
  await expect(sym).toHaveClass(/is-dim/);
  await expect(filter(page, 'text')).toHaveAttribute('aria-pressed', 'false');
  await page.click('.chips li:nth-child(2)');
  await expect(para).toHaveClass(/is-dim/);
});

test('pageSelect_ChildPastTheLimit_DrawsAndShowsIt', async ({ page }) => {
  await openTexts(page);
  await addButtons(page, 700);
  await toTop(page);
  await expect(page.locator(LIST + ' .lt-r[data-tn]').filter({ hasText: 'Extra 690' })).toHaveCount(0);
  await select(page, '#b690');
  expect(await inView(page)).toBe(true);
});

test('pageRender_SameSelection_KeepsTheListScroll', async ({ page }) => {
  await openTexts(page);
  await addButtons(page, 40);
  await page.click('#b39');
  await toTop(page);
  await rerender(page);
  await frame(page);
  expect(await listTop(page)).toBe(0);
});

const draws = (page, act) => page.evaluate(() => performance.clearMeasures('ve:tx-draw')).then(act).then(() => page.evaluate(() => performance.getEntriesByName('ve:tx-draw').length));
const stageOf = (page, sel) => page.locator(STAGE).filter({ hasText: sel });

test('txStep_TabFromARow_DrawsTheListOnce', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  // a draw with a field open writes around it: one 'afterend' per draw
  await page.evaluate(() => {
    const put = Element.prototype.insertAdjacentHTML;
    Element.prototype.insertAdjacentHTML = function (where, html) { if (where === 'afterend' && this.classList.contains('edx-txed')) window.treeWrites++; return put.call(this, where, html); };
  });
  for (const value of [null, 'Firme']) {   // Tab on an untouched field, then on a changed one (a read is due)
    if (value) await field(page).fill(value);
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.treeWrites = 0; });
    expect(await draws(page, () => page.keyboard.press('Tab'))).toBe(1);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.treeWrites)).toBe(1);
  }
});

test('toggle_On_DrawsTheListOnce', async ({ page }) => {
  await openTexts(page);
  await page.click('.chips li:nth-child(2)');
  await txKey(page).click();
  expect(await draws(page, () => txKey(page).click())).toBe(1);
});

test('pageSelect_TextNotReadYet_SeeksAfterTheNextRead', async ({ page }) => {
  await openTexts(page);
  const stage = stageOf(page, '#list');
  await chevron(stage);
  await page.evaluate(() => {
    const b = document.getElementById('list').appendChild(Object.assign(document.createElement('button'), { type: 'button', id: 'late', textContent: 'Tarde' }));
    window.veTexts.select(b);
    window.veRender();
  });
  await expect(rowOf(page, 'Tarde')).toHaveClass(/is-sel/);
  await expect(stage).toHaveAttribute('aria-expanded', 'true');
});

test('pageSelect_Multi_FollowsTheLastClicked', async ({ page }) => {   // spec S11.3 § 2: many selected, the list follows the last one
  await openTexts(page);
  const stage = stageOf(page, '#list');
  await chevron(stage);
  await page.click('.hero h1');
  await expect(stage).toHaveAttribute('aria-expanded', 'false');
  await page.click('.chips li:nth-child(2)', { modifiers: ['Shift'] });
  await expect(stage).toHaveAttribute('aria-expanded', 'true');
});

test('pageSelect_SearchHitsOnlyTheFilteredRow_ShowsIt', async ({ page }) => {
  await openTexts(page);
  await page.fill('#edx-txq', 'Enviar');
  await page.click('#form button[aria-label="Enviar"]');
  await expect(rowOf(page, 'Enviar')).toHaveClass(/is-sel/);
});

test('rowClick_BelowTheForcedRow_DoesNotSlideUnderTheCursor', async ({ page }) => {
  await openTexts(page);
  await addButtons(page, 40);
  await page.click('#list p', { position: { x: 2, y: 4 } });
  const row = page.locator(LEAF).filter({ hasText: /Extra 5(?!\d)/ });
  await row.evaluate((r) => { const box = r.closest('#edx-tree'); box.scrollTop += r.getBoundingClientRect().top - box.getBoundingClientRect().top - 100; });
  const y = (await row.boundingBox()).y;
  await row.click();
  await expect(rowOf(page, 'Um texto com')).toHaveClass(/is-dim/);
  expect(Math.abs((await row.boundingBox()).y - y)).toBeLessThanOrEqual(1);
});

test('pageSelect_WithAFieldOpen_KeepsTheFieldAndItsValue', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).first().fill('Veloz');
  await page.click('.chips li:nth-child(2)');
  await expect(field(page).first()).toHaveValue('Veloz');
  await expect(rowOf(page, 'Seguro')).toHaveClass(/is-sel/);
  expect(await page.evaluate(() => !!document.activeElement.closest('#edx'))).toBe(false);
});

test('pageRender_SelectedRowHiddenByFilter_KeepsItsStageCollapsed', async ({ page }) => {
  await openTexts(page);
  await page.click('#edx-txm');   // "Sem tradução": the translated title has no row
  await page.click('.hero h1');
  const stage = stageOf(page, '#hero');
  await chevron(stage);
  await rerender(page);
  await frame(page);
  await expect(stage).toHaveAttribute('aria-expanded', 'false');
});
