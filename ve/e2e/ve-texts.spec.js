import { test, expect } from '@playwright/test';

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
  await ly.click();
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

// a draft comes with the hash of the published state it started from, or the editor reads it as "published moved"
async function seed(page, { pub = null, draft = null, copy = null, query = '?owner' } = {}) {
  await page.goto('/fixtures/texts.html' + query);
  await page.evaluate(([p, d, c]) => {
    localStorage.clear();
    if (p) localStorage.setItem('ve.texts.pub', JSON.stringify(p));
    if (d) { localStorage.setItem('ve.texts.draft', JSON.stringify(d)); localStorage.setItem('ve.texts.draftBase', window.VE.hsh(window.VE.review.form(p))); }
    if (c) localStorage.setItem('ve.texts.copy', JSON.stringify(c));
  }, [pub, draft, copy]);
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
