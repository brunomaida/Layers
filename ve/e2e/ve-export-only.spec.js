import { test, expect } from '@playwright/test';

// export-only mode (store.publish === false): the review panel exports, never publishes
const PUB = 've.review.pub', DRAFT = 've.review.draft', DBASE = 've.review.draftBase';
const SENT = 've.review.sent', SEEN = 've.review.seen', CONSUMED = 've.review.consumed';
const RED = { color: 'rgb(255, 0, 0)' }, GREEN = { color: 'rgb(0, 128, 0)' };
const CARD1 = '#grid > div:nth-child(1)', LI3 = '#list > li:nth-child(3)';
const st = (k, props, extra = {}) => ({ v: 4, els: { b: { [k]: props } }, ...extra });
const P = st(CARD1, RED);
const D = { v: 4, els: { b: { [CARD1]: RED, '#ttl': GREEN, '#lead': GREEN } } };
const UNKNOWN = 'Esta página foi refeita a partir de uma exportação que este navegador não reconhece. Confira se estas mudanças já estão na página antes de exportar.';
const XO = '?owner&xo';

// base: what localStorage[DBASE] says the draft came from. 'pub' (default with a draft) | any literal | null = none
async function seed(page, { pub = null, draft = null, base = draft ? 'pub' : null, query = XO, consumed = null } = {}) {
  await page.goto('/fixtures/review.html' + query);
  await page.evaluate(([a, b, c, p, d, h, k, n]) => {
    localStorage.clear();
    if (p) localStorage.setItem(a, JSON.stringify(p));
    if (d) localStorage.setItem(b, JSON.stringify(d));
    if (h) localStorage.setItem(c, h === 'pub' ? window.VE.hsh(window.VE.review.form(p)) : h);
    if (n) localStorage.setItem(k, n);
  }, [PUB, DRAFT, DBASE, pub, draft, base, CONSUMED, consumed]);
  await page.reload();
}
async function show(page) {   // opens the editor on the review view, keeping localStorage
  await page.evaluate(() => window.veReview.toggle(true));
  await expect(page.locator('#edx')).toBeVisible();
  await page.click('#edx-rv-t');
}
async function open(page, opts = {}) {
  await seed(page, { pub: P, draft: D, ...opts });
  await show(page);
}
const stored = (page, k) => page.evaluate((x) => JSON.parse(localStorage.getItem(x)), k);
const raw = (page, k) => page.evaluate((x) => localStorage.getItem(x), k);
const settle = (page) => page.waitForTimeout(450);
async function hide(page, css) {   // an edit through the UI, then back to the review view
  await page.click('#edx-rv-t');
  await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), css);
  await page.keyboard.press('Delete'); await page.click('#edx-cf-ok'); await settle(page);
  await page.click('#edx-rv-t');
}
const title = (page) => page.locator('#edx-draft-s');
const msg = (page) => page.locator('#edx-rv-msg');
const expBtn = (page) => page.locator('#edx-rv-exp');
const mark = (page, label) => page.getByRole('checkbox', { name: `Publicar: ${label}`, exact: true });
async function exportList(page) {
  await expBtn(page).click();
  await expect(page.locator('#edx-rv-io')).toBeVisible();
  return JSON.parse(await page.locator('#edx-rv-io').inputValue());
}
async function rebuild(page, pub, consumed) {   // the page injected again from an export
  await page.evaluate(([a, p, k, c]) => { localStorage.setItem(a, JSON.stringify(p)); localStorage.setItem(k, c); }, [PUB, pub, CONSUMED, consumed]);
  await page.reload();
  await show(page);
}

test('exportOnly_Review_ExportInPlaceOfPublish', async ({ page }) => {
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await open(page);
  await expect(page.locator('#edx-rv-pub')).toBeHidden();
  await expect(expBtn(page)).toBeVisible();
  await expect(expBtn(page)).toBeEnabled();
  await expect(expBtn(page)).toHaveClass(/edx-b--go/);
  await expect(expBtn(page)).toHaveText('Exportar 2 marcadas');
  expect(errs).toEqual([]);
});

test('exportOnly_ExportMarked_ListHasStateBaseAndOnlyMarkedChanges', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  const o = await exportList(page);
  expect(o.format).toBe('ve-changes/1');
  expect(o.state.els.b['#ttl']).toEqual(GREEN);
  expect(o.state.els.b['#lead']).toBeUndefined();
  expect(o.state.els.b[CARD1]).toEqual(RED);
  expect(o.base).toBe(await page.evaluate((p) => window.VE.hsh(window.VE.review.form(p)), P));
  expect(o.changes.map((c) => c.sel)).toEqual(['#ttl']);
  const sent = await stored(page, SENT);
  expect(sent).toEqual([{ at: o.exportedAt, state: o.state }]);
  expect((await stored(page, DRAFT)).els.b['#lead']).toEqual(GREEN);
  expect(await page.evaluate(() => window.vePublishes)).toBe(0);
});

test('exportOnly_OnlyRefRow_ExportEnabled', async ({ page }) => {
  const fp = (x) => ({ fp: { '#ttl': { s: 'h1.title', x, l: null } } });
  await open(page, { draft: st('#ttl', RED, fp('Outro')), pub: st('#ttl', RED, fp('Título da página')) });
  await expect(expBtn(page)).toBeEnabled();
  const o = await exportList(page);
  expect(o.changes).toEqual([]);
  expect(o.state.fp['#ttl'].x).toBe('Outro');
});

test('exportOnly_DraftChangedInAnotherTab_ExportBlocked', async ({ page }) => {
  await open(page);
  await page.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [DRAFT, st('#ttl', RED)]);
  await expBtn(page).click();
  await expect(msg(page)).toContainText('O rascunho mudou em outra aba. Recarregue antes de exportar.');
  await expect(page.locator('#edx-rv-out')).toBeHidden();
  await expect(expBtn(page)).toBeDisabled();
  expect(await raw(page, SENT)).toBeNull();
});

test('exportOnly_ImportList_Refused', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  const o = await exportList(page);
  await page.click('#edx-rv-t');
  await page.click('#edx [data-sec="io"] > summary');
  await page.fill('#edx-io', JSON.stringify(o));
  await page.click('#edx [data-x="imp"]');
  await expect(page.locator('#edx-st')).toHaveText('Nada para importar.');
  await settle(page);
  expect((await stored(page, DRAFT)).els.b).toEqual(D.els.b);
});

test('exportOnly_Strip_TextsOfTheMode', async ({ page }) => {
  await open(page);
  await expect(title(page)).toHaveText('Rascunho · 2 mudanças só neste navegador');
  await expect(msg(page)).toHaveText('Há edições só neste navegador. Exporte e entregue ao Claude Code para os visitantes verem.');

  await open(page, { pub: null, draft: st('#ttl', GREEN) });
  await expect(title(page)).toHaveText('Nada embutido ainda · 1 mudança no rascunho');
  await expect(msg(page)).toHaveText('Nada embutido ainda: tudo é novo. Exporte e entregue ao Claude Code.');

  await open(page, { draft: null });
  await expect(title(page)).toHaveText('Em dia com a página · sem rascunho');
  await expect(msg(page)).toHaveText('');

  await open(page, { base: 'outra' });
  await expect(msg(page)).toContainText('O publicado mudou desde o seu rascunho (outra versão da página). Veja a diferença antes de exportar.');
  await expect(msg(page).locator('button')).toHaveText(['Ver a diferença atual']);
  await expect(expBtn(page)).toBeDisabled();

  await open(page, { draft: null });   // flagged rows of a draft started in this session
  await page.click('#edx-rv-t');
  await page.click('#edx [data-sec="io"] > summary');
  await page.fill('#edx-io', JSON.stringify({ v: 4, els: { b: { [CARD1]: RED, '#nope': GREEN } } }));
  await page.click('#edx [data-x="imp"]');
  await settle(page);
  await page.click('#edx-rv-t');
  await expect(msg(page)).toHaveText('⚠ 1 a confirmar entre as marcadas. Resolva antes de exportar.');
  await expect(expBtn(page)).toBeEnabled();
});

test('exportOnly_StoredDraftWithFlaggedRow_WarnsAndStillExports', async ({ page }) => {
  await open(page, { draft: { v: 4, els: { b: { [CARD1]: RED, '#ttl': GREEN, '#nope': GREEN } } } });
  await expect(msg(page)).toHaveText('⚠ 1 a confirmar entre as marcadas. Resolva antes de exportar.');
  await expect(expBtn(page)).toBeEnabled();
  await mark(page, '#nope').click();   // only the marked rows count
  await expect(msg(page)).toContainText('Há edições só neste navegador.');
});

test('exportOnly_RebuiltWithFullState_NoConflictAndRestStaysDraft', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  const o = await exportList(page);
  await rebuild(page, o.state, o.exportedAt);
  await expect(title(page)).toHaveText('Rascunho · 1 mudança só neste navegador');
  await expect(msg(page)).not.toContainText('O publicado mudou');
  await expect(msg(page)).not.toContainText(UNKNOWN);
  await expect(mark(page, '#lead')).not.toBeChecked();   // the mark stays as the owner left it
  await mark(page, '#lead').click();
  await expect(expBtn(page)).toBeEnabled();
  expect(await raw(page, SENT)).toBeNull();
  expect(await raw(page, SEEN)).toBe(o.exportedAt);
});

test('exportOnly_RebuiltWithAppliedTrimmed_AdoptsPublishedWhenDraftUntouched', async ({ page }) => {
  await open(page);
  const o = await exportList(page);
  await rebuild(page, P, o.exportedAt);
  await expect(title(page)).toHaveText('Em dia com a página · sem rascunho');
  await settle(page);
  expect((await stored(page, DRAFT)).els.b).toEqual(P.els.b);
});

test('exportOnly_RebuiltWithAppliedTrimmed_AsksWhenDraftHasOwnEdit', async ({ page }) => {
  await open(page);
  const o = await exportList(page);
  await hide(page, LI3);
  await rebuild(page, P, o.exportedAt);
  await expect(msg(page)).toContainText('2 itens saíram do publicado (foram para o fonte?).');
  await expect(msg(page).locator('button')).toHaveText(['Tirar do rascunho', 'Manter']);
  await expect(msg(page)).not.toContainText(UNKNOWN);
});

test('exportOnly_ReloadBeforeRebuild_SentSurvives', async ({ page }) => {
  await open(page);
  const o = await exportList(page);
  await page.evaluate(([a, b]) => { localStorage.setItem(a, 't0'); localStorage.setItem(b, 't0'); }, [CONSUMED, SEEN]);   // the page still built from an older export
  await page.reload();
  await show(page);
  await expect(msg(page)).toContainText('Há edições só neste navegador.');
  expect((await stored(page, SENT)).map((x) => x.at)).toEqual([o.exportedAt]);
});

test('exportOnly_TwoExportsFirstInjected_MatchesTheOlderOne', async ({ page }) => {
  await open(page);
  await mark(page, '#lead').click();
  const one = await exportList(page);
  await mark(page, '#lead').click();
  const two = await exportList(page);
  expect(two.exportedAt).not.toBe(one.exportedAt);
  await rebuild(page, one.state, one.exportedAt);
  await expect(title(page)).toHaveText('Rascunho · 1 mudança só neste navegador');
  await expect(msg(page)).not.toContainText('O publicado mudou');
  await expect(msg(page)).not.toContainText(UNKNOWN);
  expect((await stored(page, SENT)).map((x) => x.at)).toEqual([two.exportedAt]);
});

test('exportOnly_UnknownConsumedSameState_WarnsUntilSeen', async ({ page }) => {
  await open(page, { consumed: 'elsewhere' });
  await expect(msg(page)).toContainText(UNKNOWN);
  await expect(msg(page).locator('button')).toHaveText(['Ver a diferença atual']);
  await expect(expBtn(page)).toBeDisabled();
  await expect(page.locator('#edx-rv-drop')).toBeVisible();
  await expect(page.locator('#edx-rv-drop')).toBeEnabled();
  await page.reload();
  await show(page);
  await expect(msg(page)).toContainText(UNKNOWN);
  expect(await raw(page, SEEN)).toBeNull();

  await page.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [DRAFT, st('#ttl', RED)]);
  await hide(page, LI3);
  await expect(msg(page)).toContainText('O rascunho mudou em outra aba.');
  await page.click('#edx-rv-msg [data-x="rvreload"]');
  await expect(msg(page)).toContainText(UNKNOWN);
  expect(await raw(page, SEEN)).toBeNull();

  await page.click('#edx-rv-msg [data-x="rvsee"]');
  await expect(msg(page)).not.toContainText(UNKNOWN);
  await expect(expBtn(page)).toBeEnabled();
  expect(await raw(page, SEEN)).toBe('elsewhere');
});

test('exportOnly_UnknownConsumed_SeenOnDiscardOrNoDraftNeverOnFailedRead', async ({ page }) => {
  await open(page, { consumed: 'elsewhere' });
  await page.click('#edx-rv-drop');
  await page.click('#edx-rv-cf-ok');
  await expect(title(page)).toHaveText('Em dia com a página · sem rascunho');
  expect(await raw(page, SEEN)).toBe('elsewhere');

  await open(page, { draft: null, consumed: 'other' });
  await expect(title(page)).toHaveText('Em dia com a página · sem rascunho');
  expect(await raw(page, SEEN)).toBe('other');

  await open(page, { consumed: 'elsewhere', query: XO + '&pubfail' });
  await expect(title(page)).toHaveText('Rascunho · não comparado');
  expect(await raw(page, SEEN)).toBeNull();

  await open(page, { consumed: 'elsewhere', query: XO + '&pubonce' });
  await page.click('#edx-rv-msg [data-x="rvretry"]');   // the comparison again: the rule runs then
  await expect(msg(page)).toContainText(UNKNOWN);
});

test('exportOnly_UnknownConsumedAndStateChanged_ShowsUnknownExport', async ({ page }) => {
  await open(page, { base: 'outra', consumed: 'elsewhere' });
  await expect(msg(page)).toContainText(UNKNOWN);
  await expect(msg(page).locator('button')).toHaveText(['Ver a diferença atual']);
  await expect(expBtn(page)).toBeDisabled();
});

test('exportOnly_DiscardWithFailedSave_WarnsAgainOnReload', async ({ page }) => {
  await open(page, { consumed: 'elsewhere' });
  await page.evaluate(() => { window.veCtl.saveFail = true; });
  await page.click('#edx-rv-drop');
  await page.click('#edx-rv-cf-ok');
  await expect(msg(page)).not.toContainText(UNKNOWN);
  await expect(page.locator('#edx-st')).toHaveText('Não foi possível guardar o rascunho.');
  expect(await raw(page, SEEN)).toBeNull();
  await page.reload();
  await show(page);
  await expect(title(page)).toHaveText('Rascunho · 2 mudanças só neste navegador');
  await expect(msg(page)).toContainText(UNKNOWN);
});

test('exportOnly_SixExports_KeepsTheLastFive', async ({ page }) => {
  await open(page);
  const at = [];
  for (let i = 0; i < 6; i++) {
    at.push((await exportList(page)).exportedAt);
    await mark(page, '#lead').click();
  }
  expect((await stored(page, SENT)).map((x) => x.at)).toEqual(at.slice(1));
  await page.evaluate(() => { const b = document.querySelector('#edx-rv-exp'); b.click(); b.click(); });   // a double click exports once
  await expect(page.locator('#edx-rv-io')).toBeVisible();
  const now = (await stored(page, SENT)).map((x) => x.at);
  expect(now.slice(0, 4)).toEqual(at.slice(2));
});

test('exportOnly_WithoutXo_NoSeenKey', async ({ page }) => {
  await open(page, { query: '?owner', consumed: 'elsewhere' });
  await page.click('#edx-rv-drop');
  await page.click('#edx-rv-cf-ok');
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
  expect(await raw(page, SEEN)).toBeNull();
});

test('exportOnly_WithoutXo_ReviewUnchanged', async ({ page }) => {
  await open(page, { query: '?owner', consumed: 'elsewhere' });
  await expect(page.locator('#edx-rv-pub')).toBeVisible();
  await expect(page.locator('#edx-rv-pub')).toHaveText('Aprovar e publicar');
  await expect(expBtn(page)).not.toHaveClass(/edx-b--go/);
  await expect(title(page)).toHaveText('Rascunho · 2 mudanças sem publicar');
  await expBtn(page).click();
  const o = JSON.parse(await page.locator('#edx-rv-io').inputValue());
  expect(o.state).toBeUndefined();
  expect(o.base).toBeUndefined();
  expect(await raw(page, SENT)).toBeNull();
});

test('exportOnly_WithoutXoFailedSave_StripDoesNotSaySaved', async ({ page }) => {
  await open(page, { query: '?owner' });
  await expect(page.locator('#edx-draft-n')).toContainText('salvo');
  await page.evaluate(() => { window.veCtl.saveFail = true; });
  await hide(page, LI3);
  await expect(page.locator('#edx-st')).toHaveText('Não foi possível guardar o rascunho.');
  await expect(title(page)).toHaveText('Rascunho · 3 mudanças sem publicar');
  await expect(page.locator('#edx-draft-n')).not.toContainText('salvo');
});
