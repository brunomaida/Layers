import { test, expect } from '@playwright/test';

const PUB = 've.review.pub', DRAFT = 've.review.draft', DBASE = 've.review.draftBase', OFF = 've.review.off';
const RED = { color: 'rgb(255, 0, 0)' }, GREEN = { color: 'rgb(0, 128, 0)' };
const st = (k, props, extra = {}) => ({ v: 4, els: { b: { [k]: props } }, ...extra });
const title = (page) => page.locator('#edx-draft-s');
const D = { v: 4, els: { b: { '#ttl': GREEN, '#lead': GREEN } } };
const CARD1 = '#grid > div:nth-child(1)', LI3 = '#list > li:nth-child(3)';

// base: what localStorage[DBASE] says the draft came from. 'pub' (default with a draft) | 'draft' | any literal | null = none
async function seed(page, { pub = null, draft = null, base = draft ? 'pub' : null, query = '?owner', off = null } = {}) {
  await page.goto('/fixtures/review.html' + query);
  await page.evaluate(([a, b, c, p, d, h, k, o]) => {
    localStorage.clear();
    if (p) localStorage.setItem(a, JSON.stringify(p));
    if (d) localStorage.setItem(b, JSON.stringify(d));
    const of = { pub: p, draft: d };
    if (h) localStorage.setItem(c, h in of ? window.VE.hsh(window.VE.review.form(of[h])) : h);
    if (o !== null) localStorage.setItem(k, o);
  }, [PUB, DRAFT, DBASE, pub, draft, base, OFF, off]);
  await page.reload();
}
async function show(page) {   // opens the editor on the review view, keeping localStorage
  await page.evaluate(() => window.veReview.toggle(true));
  await expect(page.locator('#edx')).toBeVisible();
  await page.click('#edx-rv-t');
}
async function open(page, opts = {}) {
  await seed(page, { pub: st('#ttl', RED), draft: D, ...opts });
  await show(page);
}
const stored = (page, k) => page.evaluate((x) => JSON.parse(localStorage.getItem(x)), k);
const box = (page, n) => page.locator('#edx-rv-list [data-x="rvmark"]').nth(n);
const mark = (page, label) => page.getByRole('checkbox', { name: `Publicar: ${label}`, exact: true });
const all = (page) => page.locator('#edx-rv-all');
const count = (page) => page.locator('#edx-rv-k');
const pubBtn = (page) => page.locator('#edx-rv-pub');
const msg = (page) => page.locator('#edx-rv-msg');
const pubs = (page) => page.evaluate(() => window.vePublishes);
const ctl = (page, k, v) => page.evaluate(([a, b]) => { window.veCtl[a] = b; }, [k, v]);
const moveOutside = (page) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [PUB, st('#ttl', RED, { del: { b: { [LI3]: 1 } } })]);
const NONE = 'Marque ao menos uma mudança.';
const ALL_FIRST = 'Para publicar por cima, marque tudo.';

test('select_Default_AllMarkedLabelUnchanged', async ({ page }) => {
  await open(page);
  await expect(box(page, 0)).toBeChecked();
  await expect(box(page, 1)).toBeChecked();
  await expect(page.locator('#edx-rv-list [data-x="rvmark"]')).toHaveCount(2);
  await expect(pubBtn(page)).toHaveText('Aprovar e publicar');
  await expect(count(page)).toHaveText('2 de 2 marcadas');
  await expect(all(page)).toBeChecked();
});

test('select_Unmark_PublishesOnlyMarked', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  await expect(pubBtn(page)).toHaveText('Publicar 1 de 2');
  await expect(count(page)).toHaveText('1 de 2 marcadas');
  await expect(all(page)).toBeChecked({ indeterminate: true });
  await pubBtn(page).click();
  await expect(msg(page)).toHaveText(/Publicado às \d\d:\d\d: 1 mudança\. 1 segue no rascunho\./);
  const p = await stored(page, PUB);
  expect(p.els.b['#ttl']).toEqual(GREEN);
  expect(p.els.b['#lead']).toBeUndefined();
  expect(Object.keys((await stored(page, DRAFT)).els.b)).toEqual(['#ttl', '#lead']);
  await expect(title(page)).toHaveText('Rascunho · 1 mudança sem publicar');
  await expect(mark(page, '#lead')).not.toBeChecked();
});

test('select_Reload_KeepsMark', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  await page.reload();
  await show(page);
  await expect(mark(page, '#lead')).not.toBeChecked();
  await expect(mark(page, '#ttl')).toBeChecked();
});

test('select_NoneMarked_Disabled', async ({ page }) => {
  await open(page);
  await all(page).click();
  await expect(box(page, 0)).not.toBeChecked();
  await expect(box(page, 1)).not.toBeChecked();
  await expect(pubBtn(page)).toHaveText('Publicar 0 de 2');
  await expect(pubBtn(page)).toBeDisabled();
  await expect(page.getByText(NONE)).toBeVisible();
  expect(await pubs(page)).toBe(0);
  await all(page).click();
  await expect(pubBtn(page)).toHaveText('Aprovar e publicar');
  await expect(page.getByText(NONE)).toBeHidden();
});

test('select_MovedPartial_NoOverButton', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  await moveOutside(page);
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('O publicado mudou');
  await expect(msg(page)).toContainText(ALL_FIRST);
  await expect(page.locator('[data-x="rvover"]')).toHaveCount(0);
  await expect(mark(page, '#lead')).toBeEnabled();
  await all(page).click();
  await expect(page.locator('[data-x="rvover"]')).toHaveCount(1);
  await expect(msg(page)).not.toContainText(ALL_FIRST);
  expect(await pubs(page)).toBe(0);
});

test('select_PublishFails_MarksKept', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  await ctl(page, 'publishFail', true);
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('Não foi possível publicar');
  await expect(mark(page, '#lead')).not.toBeChecked();
  expect(await stored(page, OFF)).toHaveLength(1);
});

test('select_StaleUnmarked_NoConfirm', async ({ page }) => {
  await open(page, { draft: { v: 4, els: { b: { '#ttl': GREEN, '#nope': GREEN } } } });
  await expect(pubBtn(page)).toHaveText('Publicar com 1 a confirmar');
  await mark(page, '#nope').click();
  await expect(pubBtn(page)).toHaveText('Publicar 1 de 2');
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('Publicado às');
  await expect(page.locator('#edx-rv-cf')).toBeHidden();
  expect((await stored(page, PUB)).els.b['#nope']).toBeUndefined();
});

test('select_StaleMarkedPartial_AsksFirst', async ({ page }) => {
  await open(page, { draft: { v: 4, els: { b: { '#ttl': GREEN, '#nope': GREEN } } } });
  await mark(page, '#ttl').click();
  await expect(pubBtn(page)).toHaveText('Publicar 1 de 2 (1 a confirmar)');
  await pubBtn(page).click();
  await expect(page.locator('#edx-rv-cf')).toContainText('Publicar com 1 a confirmar?');
  await mark(page, '#ttl').click();   // another selection: the box does not cover it
  await expect(page.locator('#edx-rv-cf')).toBeHidden();
  expect(await pubs(page)).toBe(0);
});

test('select_Space_TogglesWithoutShortcut', async ({ page }) => {
  await open(page);
  const before = await title(page).textContent();
  await mark(page, '#lead').focus();
  await page.keyboard.press('Space');
  await expect(mark(page, '#lead')).not.toBeChecked();
  await expect(mark(page, '#lead')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(mark(page, '#lead')).toBeChecked();
  await expect(title(page)).toHaveText(before);
});

test('select_CorruptOff_AllMarked', async ({ page }) => {
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await open(page, { off: '{x' });
  await expect(count(page)).toHaveText('2 de 2 marcadas');
  await expect(box(page, 0)).toBeChecked();
  await expect(box(page, 1)).toBeChecked();
  expect(errs).toEqual([]);
});

test('select_NoReview_NoControls', async ({ page }) => {
  await seed(page, { pub: st('#ttl', RED), draft: D, query: '?owner&norev' });
  await page.evaluate(() => window.veReview.toggle(true));
  await expect(page.locator('#edx')).toBeVisible();
  await expect(page.locator('[data-x="rvmark"]:visible')).toHaveCount(0);
  await expect(page.locator('#edx-rv-exp:visible')).toHaveCount(0);
  await expect(all(page)).toBeHidden();
});

test('select_PublishedRetry_KeepsMarks', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  await page.goto('/fixtures/review.html?owner&pubonce');
  await show(page);
  await msg(page).getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(mark(page, '#lead')).not.toBeChecked();
  await expect(pubBtn(page)).toHaveText('Publicar 1 de 2');
});

test('select_FirstPublishPartial_OnlyMarked', async ({ page }) => {
  await open(page, { pub: null });
  await mark(page, '#lead').click();
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('1 segue no rascunho.');
  expect(Object.keys((await stored(page, PUB)).els.b)).toEqual(['#ttl']);
});

test('select_CopyNeedsUnmarkedStyle_Disabled', async ({ page }) => {
  await page.goto('/fixtures/review.html?owner');
  const ck = await page.evaluate((k) => window.VE.cpKey(k, 1), CARD1);
  await open(page, { draft: st('#ttl', RED, { dup: { b: { [CARD1]: [1] } }, use: { [ck]: ['s1'] }, sty: { s1: { n: 'Destaque', b: GREEN } } }) });
  await mark(page, 'estilo Destaque').click();
  await expect(pubBtn(page)).toBeDisabled();
  await expect(page.locator('#edx-rv-why')).toHaveText(`“${CARD1}” depende de uma mudança desmarcada. Marque o que ele usa ou desmarque-o.`);
  await mark(page, CARD1).click();
  await expect(page.locator('#edx-rv-why')).toHaveText(NONE);
  expect(await pubs(page)).toBe(0);
});

test('select_OverRetryPartial_NotPublished', async ({ page }) => {
  await open(page);
  await moveOutside(page);
  await pubBtn(page).click();
  await ctl(page, 'publishFail', true);
  await msg(page).getByRole('button', { name: 'Publicar por cima' }).click();
  await expect(msg(page).getByRole('button', { name: 'Tentar de novo' })).toHaveCount(1);
  await mark(page, '#lead').click();
  await expect(msg(page)).toContainText(ALL_FIRST);
  await expect(msg(page).getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
  expect(await pubs(page)).toBe(1);
});

test('select_OverPublishing_BoxesDisabled', async ({ page }) => {
  await open(page);
  await moveOutside(page);
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('O publicado mudou');
  await page.evaluate(() => { window.veCtl.publishHold = new Promise((r) => { window.veHoldGo = r; }); });
  await msg(page).getByRole('button', { name: 'Publicar por cima' }).click();
  await expect(pubBtn(page)).toHaveText('Publicando…');
  await expect(box(page, 0)).toBeDisabled();
  await expect(all(page)).toBeDisabled();
  await page.evaluate(() => window.veHoldGo());
  await expect(msg(page)).toContainText('Os visitantes já veem esta versão.');
});

test('select_BackToPublished_ForgetsMark', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  await page.locator('#edx-rv-list li', { hasText: '#lead' }).locator('[data-x="rvback"]').click();
  expect(await stored(page, OFF)).toEqual([]);
  await page.click('#edx-undo');
  await expect(mark(page, '#lead')).toBeChecked();
});

test('select_Discard_ForgetsMarks', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  await page.click('#edx-rv-drop');
  await page.click('#edx-rv-cf-ok');
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
  expect(await stored(page, OFF)).toEqual([]);
  await expect(page.locator('#edx-rv-bar')).toBeHidden();
});

test('select_RuleOrder_NoBoxAndNote', async ({ page }) => {
  await open(page, { pub: { v: 4, els: { b: { '#ttl': RED, '#lead': GREEN } } }, draft: { v: 4, els: { b: { '#lead': GREEN, '#ttl': RED } } } });
  await expect(page.locator('#edx-rv-list li')).toContainText('vai junto quando tudo está marcado');
  await expect(page.locator('#edx-rv-list [data-x="rvmark"]')).toHaveCount(0);
  await expect(page.locator('#edx-rv-bar')).toBeHidden();
  await expect(pubBtn(page)).toHaveText('Aprovar e publicar');
  await expect(pubBtn(page)).toBeEnabled();
});

const expBtn = (page) => page.locator('#edx-rv-exp');
const out = (page) => page.locator('#edx-rv-io');
const expSent = (page) => msg(page).getByRole('button', { name: 'Exportar o que foi publicado' });
const exported = async (page) => JSON.parse(await out(page).inputValue());
const sels = async (page) => (await exported(page)).changes.map((c) => c.sel);

test('export_Marked_ListsOnlyMarked', async ({ page }) => {
  await open(page);
  await expect(expBtn(page)).toHaveText('Exportar 2 marcadas');
  await mark(page, '#lead').click();
  await expect(expBtn(page)).toHaveText('Exportar 1 marcada');
  await expBtn(page).click();
  await expect(out(page)).toBeFocused();
  await expect(out(page)).toHaveAttribute('readonly', '');
  await expect(out(page)).toHaveAttribute('aria-label', 'Lista das mudanças');
  expect(await out(page).evaluate((t) => [t.selectionStart, t.selectionEnd === t.value.length])).toEqual([0, true]);
  await expect(page.locator('#edx-st')).toHaveText('Exportado: copie o texto.');
  expect((await exported(page)).format).toBe('ve-changes/1');
  expect(await sels(page)).toEqual(['#ttl']);
  expect(await pubs(page)).toBe(0);
});

test('export_AfterPublish_ListsPublished', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  await pubBtn(page).click();
  await expSent(page).click();
  await expect(out(page)).toBeVisible();
  expect(await sels(page)).toEqual(['#ttl']);
});

test('export_AfterOverwrite_ListsDiffFromPrev', async ({ page }) => {
  await open(page);
  await moveOutside(page);
  await pubBtn(page).click();
  await msg(page).getByRole('button', { name: 'Publicar por cima' }).click();
  await expSent(page).click();
  const c = (await exported(page)).changes.map(({ kind, op, sel }) => ({ kind, op, sel }));
  expect(c).toContainEqual({ kind: 'hide', op: 'remove', sel: LI3 });   // only in what was live, not in the older published state
});

test('export_ThenImport_Refused', async ({ page }) => {
  await open(page);
  await expBtn(page).click();
  const text = await out(page).inputValue();
  await page.click('#edx-rv-t');
  await page.locator('#edx [data-sec="io"] summary').click();
  await page.fill('#edx-io', text);
  await page.getByRole('button', { name: 'Importar do texto' }).click();
  await expect(page.locator('#edx-st')).toHaveText('Nada para importar.');
});

test('export_LabelWithAngleAndQuote_ValidJson', async ({ page }) => {
  const label = 'A <b> "x"';
  await open(page, { draft: { ...D, lab: { '#ttl': label } } });
  await expect(mark(page, label)).toHaveCount(1);
  await expBtn(page).click();
  expect((await exported(page)).changes.find((c) => c.sel === '#ttl').label).toBe(label);
  await expect(page.locator('#edx-rv-list b b, #edx-rv-io b')).toHaveCount(0);
});

test('export_DraftMarksOrView_OutputGoes', async ({ page }) => {
  await open(page);
  await expBtn(page).click();
  await mark(page, '#lead').click();
  await expect(out(page)).toBeHidden();
  await expBtn(page).click();
  await page.click('#edx-rv-t');
  await page.click('#edx-rv-t');
  await expect(out(page)).toBeHidden();
  await expBtn(page).click();
  await page.locator('#edx-rv-list li', { hasText: '#lead' }).locator('[data-x="rvback"]').click();
  await expect(out(page)).toBeHidden();
  await expBtn(page).click();
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('Publicado às');
  await expect(out(page)).toBeHidden();
});

test('export_NothingToList_Disabled', async ({ page }) => {
  await open(page);
  await all(page).click();
  await expect(expBtn(page)).toHaveText('Exportar 0 marcadas');
  await expect(expBtn(page)).toBeDisabled();
  await all(page).click();
  await expect(expBtn(page)).toBeEnabled();
  await moveOutside(page);
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('O publicado mudou');
  await expect(expBtn(page)).toBeDisabled();
  await open(page, { draft: st('#ttl', RED, { fp: { '#ttl': { s: 'h1.title', x: 'Outro', l: null } } }), pub: st('#ttl', RED, { fp: { '#ttl': { s: 'h1.title', x: 'Título da página', l: null } } }) });
  await expect(count(page)).toHaveText('1 de 1 marcadas');   // a reference only: nothing to apply in a source
  await expect(expBtn(page)).toBeDisabled();
});

const retry = (page) => msg(page).getByRole('button', { name: 'Tentar de novo' });

test('select_FailedThenNoneMarked_NoRetry', async ({ page }) => {
  await open(page);
  await ctl(page, 'publishFail', true);
  await pubBtn(page).click();
  await expect(retry(page)).toHaveCount(1);
  await all(page).click();
  await expect(msg(page)).toContainText('Não foi possível publicar');
  await expect(retry(page)).toHaveCount(0);
  await all(page).click();
  await expect(retry(page)).toHaveCount(1);
});

test('select_MarkedRemovalDropsStyle_NamesMarked', async ({ page }) => {
  const sty = { s1: { n: 'Destaque' } };
  await open(page, { pub: { v: 4, sty, use: { '#lead': ['s1'] } }, draft: { v: 4, sty, use: { '#ttl': ['s1'] } } });
  await mark(page, '#ttl').click();
  await expect(pubBtn(page)).toBeDisabled();
  await expect(page.locator('#edx-rv-why')).toHaveText('“#lead” depende de uma mudança desmarcada. Marque o que ele usa ou desmarque-o.');
});

test('select_BackWhileAsking_ClosesConfirm', async ({ page }) => {
  await open(page, { draft: { v: 4, els: { b: { '#ttl': GREEN, '#lead': GREEN, '#nope': GREEN } } } });
  await pubBtn(page).click();
  await expect(page.locator('#edx-rv-cf')).toBeVisible();
  await page.locator('#edx-rv-list li', { hasText: '#lead' }).locator('[data-x="rvback"]').click();
  await expect(page.locator('#edx-rv-cf')).toBeHidden();
  expect(await pubs(page)).toBe(0);
});

test('select_PartialThenReload_RestStaysDraft', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('1 segue no rascunho.');
  const draft = await stored(page, DRAFT);
  await page.reload();
  await show(page);
  await expect(page.locator('#edx-rv-list li')).toHaveCount(1);
  await expect(mark(page, '#lead')).not.toBeChecked();
  await expect(title(page)).toHaveText('Rascunho · 1 mudança sem publicar');
  await expect(msg(page)).not.toContainText('O publicado mudou');
  expect(await stored(page, DRAFT)).toEqual(draft);
});

test('export_PublishedMovedAfterExport_OutputGoes', async ({ page }) => {
  await open(page);
  await expBtn(page).click();
  await expect(out(page)).toBeVisible();
  await moveOutside(page);
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('O publicado mudou');
  await expect(out(page)).toBeHidden();
});

// ---------- the draft after the published layer was trimmed ----------
const BASE = 've.review.base';
const GONE1 = '1 item saiu do publicado (foi para o fonte?).';
const NOTE = 'saiu do publicado; publicar pode duplicar o que já está no fonte';
const EMPTY = { v: 4 };
const write = (page, k, v) => page.evaluate(([a, b]) => localStorage.setItem(a, JSON.stringify(b)), [k, v]);
const goneDrop = (page) => page.locator('#edx-rv-msg [data-x="rvgonedrop"]');
const goneKeep = (page) => page.locator('#edx-rv-msg [data-x="rvgonekeep"]');
const reopen = async (page) => { await page.reload(); await show(page); };   // never seed again: it clears localStorage
async function partial(page, opts) {   // a real publish with #lead unmarked, so the editor writes its own base
  await open(page, opts);
  await mark(page, '#lead').click();
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('no rascunho.');
}
async function trimmed(page, pub = EMPTY) {
  await partial(page);
  await write(page, PUB, pub);
  await reopen(page);
}
const draftEls = async (page) => Object.keys((await stored(page, DRAFT)).els.b);
const nudge = async (page, css) => { await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), css); await page.keyboard.press('ArrowRight'); };
const copyDraft = { v: 4, els: { b: { '#lead': GREEN, '#ttl': RED } }, dup: { b: { [CARD1]: [1] } } };

test('gone_AfterTrim_PromptBlocksPublish', async ({ page }) => {
  await trimmed(page);
  await expect(msg(page)).toContainText(GONE1);
  await expect(msg(page)).not.toContainText('O publicado mudou');
  await expect(goneDrop(page)).toHaveText('Tirar do rascunho');
  await expect(goneKeep(page)).toHaveText('Manter');
  await mark(page, '#lead').click();
  await expect(pubBtn(page)).toBeDisabled();
  await expect(expBtn(page)).toBeDisabled();
  await expect(title(page)).toHaveText('Rascunho · 2 mudanças sem publicar');
  await expect(page.locator('#edx-rv-list [data-x="rvmark"]')).toHaveCount(2);
  expect(await draftEls(page)).toEqual(['#ttl', '#lead']);
});

test('gone_Drop_NotRepublished', async ({ page }) => {
  await trimmed(page);
  await goneDrop(page).click();
  await expect(goneDrop(page)).toHaveCount(0);
  await mark(page, '#lead').click();
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('Publicado às');
  expect(Object.keys((await stored(page, PUB)).els.b)).toEqual(['#lead']);
  await reopen(page);
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
  await expect(goneDrop(page)).toHaveCount(0);
});

test('gone_Drop_UndoBringsBack', async ({ page }) => {
  await trimmed(page);
  await goneDrop(page).click();
  await expect.poll(() => draftEls(page)).toEqual(['#lead']);
  await page.click('#edx-undo');
  await expect.poll(() => draftEls(page)).toEqual(['#ttl', '#lead']);
  await expect(mark(page, '#ttl')).toBeChecked();
});

test('gone_Keep_UnmarkedNoRepeat', async ({ page }) => {
  await trimmed(page);
  await goneKeep(page).click();
  await expect(mark(page, '#ttl')).not.toBeChecked();
  await expect(goneKeep(page)).toHaveCount(0);
  await expect(msg(page)).not.toContainText('O publicado mudou');
  await reopen(page);
  await expect(mark(page, '#ttl')).not.toBeChecked();
  await expect(goneKeep(page)).toHaveCount(0);
  await expect(msg(page)).not.toContainText('O publicado mudou');
  expect(await draftEls(page)).toEqual(['#ttl', '#lead']);
});

test('gone_FullPublishThenTrim_AdoptsAsToday', async ({ page }) => {
  await open(page);
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('Publicado às');
  await write(page, PUB, st('#lead', GREEN));
  await reopen(page);
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
  await expect(goneDrop(page)).toHaveCount(0);
});

test('gone_ChangedAfter_UnmarkedWithNote', async ({ page }) => {
  await partial(page);
  await write(page, DRAFT, { v: 4, els: { b: { '#ttl': RED, '#lead': GREEN } } });
  await write(page, PUB, EMPTY);
  await reopen(page);
  await expect(msg(page)).toContainText('O publicado mudou');
  await expect(goneDrop(page)).toHaveCount(0);
  await expect(mark(page, '#ttl')).not.toBeChecked();
  await expect(page.locator('#edx-rv-list li', { hasText: '#ttl' })).toContainText(NOTE);
  await expect(page.locator('#edx-rv-list li', { hasText: '#lead' })).not.toContainText(NOTE);
});

test('gone_StaleBaseHash_AsToday', async ({ page }) => {
  await partial(page);
  await write(page, BASE, st('#ttl', RED));
  await write(page, PUB, EMPTY);
  await reopen(page);
  await expect(msg(page)).toContainText('O publicado mudou');
  await expect(goneDrop(page)).toHaveCount(0);
});

test('gone_ReloadDraft_PromptStays', async ({ page }) => {
  await trimmed(page);
  await expect(msg(page)).toContainText(GONE1);
  await write(page, DRAFT, { v: 4, els: { b: { '#ttl': GREEN, '#lead': RED } } });
  await nudge(page, LI3);
  await expect(msg(page)).toContainText('outra aba');
  await msg(page).getByRole('button', { name: 'Recarregar rascunho' }).click();
  await expect(msg(page)).toContainText(GONE1);
  await expect(pubBtn(page)).toBeDisabled();
});

test('gone_KeepWithOtherChange_NoLoop', async ({ page }) => {
  await trimmed(page, { v: 4, del: { b: { [LI3]: 1 } } });
  await goneKeep(page).click();
  await expect(msg(page)).toContainText('O publicado mudou');
  await msg(page).getByRole('button', { name: 'Ver a diferença atual' }).click();
  await expect(msg(page)).not.toContainText('O publicado mudou');
  await expect(goneKeep(page)).toHaveCount(0);
  await expect(mark(page, '#ttl')).not.toBeChecked();
  await reopen(page);
  await expect(goneKeep(page)).toHaveCount(0);
});

test('gone_SeeThenReload_PromptStays', async ({ page }) => {
  await partial(page);
  await write(page, PUB, EMPTY);
  await mark(page, '#lead').click();
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('O publicado mudou');
  await msg(page).getByRole('button', { name: 'Ver a diferença atual' }).click();
  await expect(msg(page)).toContainText(GONE1);
  await reopen(page);
  await expect(msg(page)).toContainText(GONE1);
  await expect(pubBtn(page)).toBeDisabled();
  expect(await pubs(page)).toBe(0);
});

test('gone_CopyClash_Unmarked', async ({ page }) => {
  await partial(page, { draft: copyDraft });
  const ck = await page.evaluate((k) => window.VE.cpKey(k, 1), CARD1);
  await write(page, DRAFT, { ...copyDraft, els: { b: { ...copyDraft.els.b, [ck]: GREEN } } });
  await write(page, PUB, st('#ttl', RED));
  await reopen(page);
  await expect(mark(page, CARD1)).not.toBeChecked();
  await expect(page.locator('#edx-rv-list li', { hasText: NOTE })).toHaveCount(1);
});

test('gone_EditedWhilePrompt_DropKeepsIt', async ({ page }) => {
  await partial(page, { draft: copyDraft });
  await write(page, PUB, st('#ttl', RED));
  await reopen(page);
  await expect(msg(page)).toContainText(GONE1);
  const ck = await page.evaluate((k) => window.VE.cpKey(k, 1), CARD1);
  await nudge(page, ck);   // the owner edits inside the copy while the question is up
  await expect.poll(async () => ck in (await stored(page, DRAFT)).els.b).toBe(true);
  await goneDrop(page).click();
  await expect(goneDrop(page)).toHaveCount(0);
  expect((await stored(page, DRAFT)).dup.b[CARD1]).toEqual([1]);
  await expect(mark(page, CARD1)).not.toBeChecked();
  await expect(page.locator('#edx-rv-list li', { hasText: NOTE })).toHaveCount(1);
});

test('gone_DropSaveFails_AsksAgain', async ({ page }) => {
  await trimmed(page);
  const base = await stored(page, BASE);
  await ctl(page, 'saveFail', true);
  await goneDrop(page).click();
  await expect(page.locator('#edx-st')).toHaveText('Não foi possível guardar o rascunho.');
  await expect(goneDrop(page)).toHaveCount(1);
  expect(await stored(page, BASE)).toEqual(base);
  await ctl(page, 'saveFail', false);
  await goneDrop(page).click();
  await expect(goneDrop(page)).toHaveCount(0);
  expect(await draftEls(page)).toEqual(['#lead']);
});

test('gone_DropAfterOtherTab_BaseKept', async ({ page }) => {
  await trimmed(page);
  const base = await stored(page, BASE);
  await write(page, DRAFT, { v: 4, els: { b: { '#ttl': GREEN, '#lead': RED } } });
  await goneDrop(page).click();
  await expect(msg(page)).toContainText('outra aba');
  expect(await stored(page, BASE)).toEqual(base);
  await msg(page).getByRole('button', { name: 'Recarregar rascunho' }).click();
  await expect(msg(page)).toContainText(GONE1);
});

test('gone_ReloadWithOlderPublished_NoPrompt', async ({ page }) => {
  await open(page);
  const newer = { v: 4, els: { b: { '#ttl': RED, '#lead': GREEN } } };
  await write(page, PUB, newer);   // another tab published after this one read, and left its base and draft
  await page.evaluate(([b, h, v]) => { localStorage.setItem(b, window.VE.review.form(v)); localStorage.setItem(h, window.VE.hsh(window.VE.review.form(v))); }, [BASE, DBASE, newer]);
  await write(page, DRAFT, { v: 4, els: { b: { '#ttl': { color: 'rgb(0, 0, 255)' }, '#lead': GREEN } } });
  await nudge(page, LI3);
  await msg(page).getByRole('button', { name: 'Recarregar rascunho' }).click();
  await expect(msg(page)).not.toContainText('outra aba');
  await expect(goneDrop(page)).toHaveCount(0);
});

test('gone_UnchangedWithoutBase_WritesIt', async ({ page }) => {
  await open(page);   // the draft base of an older editor: a hash and no state
  await expect.poll(() => stored(page, BASE)).not.toBeNull();
});

const over = (page) => msg(page).locator('[data-x="rvover"]');
const see = (page) => msg(page).getByRole('button', { name: 'Ver a diferença atual' }).click();
const GAINED = { v: 4, els: { b: { '#ttl': GREEN } }, del: { b: { [LI3]: 1 } } };   // changed outside, nothing left

test('gone_TrimUnderOpenTab_NoOverwrite', async ({ page }) => {
  await partial(page);
  await write(page, PUB, GAINED);
  await mark(page, '#lead').click();
  await pubBtn(page).click();
  await expect(over(page)).toHaveCount(1);
  await write(page, PUB, EMPTY);   // trimmed while the button is on screen
  await over(page).click();
  await expect(over(page)).toHaveCount(0);
  await expect(msg(page)).toContainText('O publicado mudou');
  await expect(msg(page)).not.toContainText(ALL_FIRST);
  expect(await pubs(page)).toBe(1);
  expect(await stored(page, PUB)).toEqual(EMPTY);
  await see(page);
  await expect(msg(page)).toContainText(GONE1);
});

test('gone_LayerRemovedUnderOpenTab_NoOverwrite', async ({ page }) => {
  await partial(page);
  await page.evaluate((k) => localStorage.removeItem(k), PUB);
  await mark(page, '#lead').click();
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('O publicado mudou');
  await expect(over(page)).toHaveCount(0);
  await see(page);
  await expect(msg(page)).toContainText(GONE1);
});

test('gone_KeptInOtherTab_StaleViewNoOverwrite', async ({ page, context }) => {
  await partial(page);
  await write(page, PUB, EMPTY);
  const tab = await context.newPage();
  await tab.goto('/fixtures/review.html?owner');
  await show(tab);
  await goneKeep(tab).click();
  await expect(goneKeep(tab)).toHaveCount(0);
  await mark(page, '#lead').click();   // this tab never saw the trim
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('O publicado mudou');
  await expect(over(page)).toHaveCount(0);
  await see(page);
  await expect(mark(page, '#ttl')).not.toBeChecked();
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('Publicado às');
  const p = await stored(page, PUB);
  expect(p.els.b['#ttl']).toBeUndefined();
  expect(p.els.b['#lead']).toEqual(GREEN);
});

const discard = async (page) => { await page.click('#edx-rv-drop'); await page.click('#edx-rv-cf-ok'); };

test('gone_DiscardSaveFails_BaseKept', async ({ page }) => {
  await trimmed(page);
  const base = await stored(page, BASE);
  await ctl(page, 'saveFail', true);
  await discard(page);
  await expect(page.locator('#edx-st')).toHaveText('Não foi possível guardar o rascunho.');
  await expect(goneKeep(page)).toHaveCount(1);
  expect(await stored(page, BASE)).toEqual(base);
  await goneKeep(page).click();   // the stored draft still has the entry
  await expect(goneKeep(page)).toHaveCount(1);
  expect(await stored(page, BASE)).toEqual(base);
  await reopen(page);
  await expect(msg(page)).toContainText(GONE1);
});

test('gone_Drop_NewEditBornMarked', async ({ page }) => {
  await partial(page, { pub: EMPTY, draft: { v: 4, txt: { '#ttl': { t: 'Enviado' } }, els: { b: { '#lead': GREEN } } } });
  await write(page, PUB, EMPTY);
  await reopen(page);
  await goneDrop(page).click();
  await expect(goneDrop(page)).toHaveCount(0);
  await page.click('#edx-rv-t');
  await page.evaluate(() => window.veReview.select(window.VE.rt.find('#ttl')));
  await page.fill('#edx-t0', 'Texto novo');
  await expect.poll(async () => (await stored(page, DRAFT)).txt['#ttl']?.t).toBe('Texto novo');
  await page.click('#edx-rv-t');
  await expect(page.locator('#edx-rv-list li:has([title="#ttl"]) [data-x="rvmark"]')).toBeChecked();
});

test('select_UnmarkedTextEdit_NotInPublishedFile', async ({ page }) => {
  const NEW = 'Segredo ainda sem publicar';
  const nudgeOn = async (sel) => { await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), sel); await page.keyboard.press('ArrowRight'); };
  await seed(page, { pub: { v: 4 } });
  await page.evaluate(() => window.veReview.toggle(true));
  await page.evaluate(() => window.veReview.select(window.VE.rt.find('#ttl')));
  await page.fill('#edx-t0', NEW);
  await page.locator('#edx-t0').blur();
  await nudgeOn('#ttl');
  await nudgeOn('#intro');   // an ancestor: its snippet quotes the new text
  await expect.poll(async () => Object.keys((await stored(page, DRAFT))?.els?.b || {}).length).toBe(2);
  const draft = await stored(page, DRAFT);
  expect([draft.fp['#ttl'].x, draft.fp['#intro'].x].every((x) => x.includes('Segredo'))).toBe(true);
  await page.click('#edx-rv-t');
  await page.locator('#edx-rv-list li', { hasText: 'text: Título da página' }).locator('[data-x="rvmark"]').click();
  await expect(pubBtn(page)).toHaveText('Publicar 2 de 3');
  await pubBtn(page).click();
  await expect(msg(page)).toContainText('1 segue no rascunho.');
  const sent = await stored(page, PUB);
  expect(Object.keys(sent.els.b)).toEqual(['#ttl', '#intro']);
  expect(JSON.stringify(sent)).not.toContain('Segredo');
  await expect(page.locator('#edx-rv-list [data-x="rvmark"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Exportar o que foi publicado' }).click();
  expect(await page.inputValue('#edx-rv-io')).not.toContain('Segredo');
});
