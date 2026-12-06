import { test, expect } from '@playwright/test';

const PUB = 've.review.pub', DRAFT = 've.review.draft', DBASE = 've.review.draftBase';
const RED = { color: 'rgb(255, 0, 0)' }, GREEN = { color: 'rgb(0, 128, 0)' };
const st = (k, props, extra = {}) => ({ v: 4, els: { b: { [k]: props } }, ...extra });
const title = (page) => page.locator('#edx-draft-s');

// base: what localStorage[DBASE] says the draft came from. 'pub' (default with a draft) | 'draft' | any literal | null = none
async function seed(page, { pub = null, draft = null, base = draft ? 'pub' : null, query = '?owner' } = {}) {
  await page.goto('/fixtures/review.html' + query);
  await page.evaluate(([a, b, c, p, d, h]) => {
    localStorage.clear();
    if (p) localStorage.setItem(a, JSON.stringify(p));
    if (d) localStorage.setItem(b, JSON.stringify(d));
    const of = { pub: p, draft: d };
    if (h) localStorage.setItem(c, h in of ? window.VE.hsh(window.VE.review.form(of[h])) : h);
  }, [PUB, DRAFT, DBASE, pub, draft, base]);
  await page.reload();
}
async function open(page, opts) {
  await seed(page, opts);
  await page.evaluate(() => window.veReview.toggle(true));
  await expect(page.locator('#edx')).toBeVisible();
}
const stored = (page, k) => page.evaluate((x) => JSON.parse(localStorage.getItem(x)), k);
const settle = (page) => page.waitForTimeout(450);
async function hide(page, css) {
  await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), css);
  await page.keyboard.press('Delete'); await page.click('#edx-cf-ok'); await settle(page);
}
const CARD1 = '#grid > div:nth-child(1)', LI3 = '#list > li:nth-child(3)';

test('boot_NoDraft_PublishedStatusClean', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
  expect(await stored(page, DRAFT)).toBeNull();
  await expect(page.locator('#edx-draft')).toHaveClass(/is-clean/);
});

test('edit_WithReview_SavesDraftNotPublished', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await expect(title(page)).toHaveText('Rascunho · 1 mudança sem publicar');
  expect((await stored(page, DRAFT)).del.b[CARD1]).toBe(1);
  expect((await stored(page, PUB)).del).toBeUndefined();
  expect(await page.evaluate(() => window.vePublishes)).toBe(0);
});

test('visitor_WithDraft_SeesPublishedOnly', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await page.goto('/fixtures/review.html');
  await expect(page.locator('.card').first()).toBeVisible();
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(255, 0, 0)');
});

test('boot_PublishedRejects_NotCompared', async ({ page }) => {
  await open(page, { query: '?owner&pubfail' });
  await expect(title(page)).toHaveText('Rascunho · não comparado');
});

test('boot_PublishedHangs_OpensThenNotCompared', async ({ page }) => {
  await page.clock.install();
  await open(page, { query: '?owner&pubhang' });
  await expect(title(page)).toHaveText('Comparando…');
  await page.clock.fastForward(10001);
  await expect(title(page)).toHaveText('Rascunho · não comparado');
});

test('boot_NeverPublished_SaysSo', async ({ page }) => {
  await open(page, { draft: st('#ttl', RED) });
  await expect(title(page)).toHaveText('Nada publicado ainda · 1 mudança no rascunho');
});

test('boot_DraftEqualsItsBase_AdoptsNewPublished', async ({ page }) => {
  await open(page, { draft: st('#ttl', RED), pub: st('#ttl', GREEN), base: 'draft' });
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(0, 128, 0)');
  expect((await stored(page, DRAFT)).els.b['#ttl']).toEqual(GREEN);
});

test('save_Rejects_MessageAndRetriedOnNextEdit', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await page.evaluate(() => { window.veCtl.saveFail = true; });
  await hide(page, CARD1);
  await expect(page.locator('#edx-st')).toHaveText('Não foi possível guardar o rascunho.');
  await expect(page.locator(CARD1)).toBeHidden();
  await page.evaluate(() => { window.veCtl.saveFail = false; });
  await hide(page, LI3);
  const del = (await stored(page, DRAFT)).del.b;
  expect(del[CARD1]).toBe(1);
  expect(del[LI3]).toBe(1);
});

test('save_HostErasesCleanDraft_NoOtherTab', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), query: '?owner&erase' });
  await hide(page, CARD1);
  await page.keyboard.press('Control+z'); await settle(page);
  await hide(page, LI3);
  expect((await stored(page, DRAFT)).del.b[LI3]).toBe(1);
  await expect(page.locator('#edx-draft-n')).toContainText('Rascunho salvo neste navegador.');
});

test('save_ChangedInOtherTab_NotOverwritten', async ({ page, context }) => {
  await open(page, { pub: st('#ttl', RED) });
  const b = await context.newPage();
  await b.goto('/fixtures/review.html?owner');
  await b.evaluate(() => window.veReview.toggle(true));
  await expect(b.locator('#edx')).toBeVisible();
  await hide(b, CARD1);
  await hide(page, LI3);
  const del = (await stored(page, DRAFT)).del.b;
  expect(Object.keys(del)).toEqual([CARD1]);
  await expect(page.locator('#edx-draft-n')).toHaveText('As edições desta aba não estão sendo guardadas.');
});

test('mount_WithoutPublish_NoStripAndSaveAsBefore', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), query: '?owner&norev' });
  await hide(page, CARD1);
  await expect(page.locator('#edx-draft')).toBeHidden();
  expect(await page.evaluate(() => window.veSaves)).toBeGreaterThanOrEqual(1);
});

test('boot_NoDraft_StoresHashOfPublishedAsDraftBase', async ({ page }) => {
  const pub = st('#ttl', RED);
  await open(page, { pub });
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
  const want = await page.evaluate((p) => window.VE.hsh(window.VE.review.form(p)), pub);
  expect(await page.evaluate((k) => localStorage.getItem(k), DBASE)).toBe(want);
});

test('save_PublishedNotLoaded_FirstSaveWritesQuestionMark', async ({ page }) => {
  await open(page, { query: '?owner&pubhang' });
  await hide(page, CARD1);
  expect(await page.evaluate((k) => localStorage.getItem(k), DBASE)).toBe('?');
  expect((await stored(page, DRAFT)).del.b[CARD1]).toBe(1);
});

const dbase = (page) => page.evaluate((k) => localStorage.getItem(k), DBASE);
const hashOf = (page, x) => page.evaluate((o) => window.VE.hsh(window.VE.review.form(o)), x);

test('boot_LoadRejects_DraftBaseUntouched', async ({ page }) => {
  await open(page, { draft: st('#ttl', RED), pub: st('#ttl', GREEN), base: 'old-base', query: '?owner&loadfail' });
  await expect(title(page)).toHaveText(/^Rascunho · /);
  await expect(title(page)).not.toHaveText('Publicado · sem rascunho');
  expect(await dbase(page)).toBe('old-base');
  expect((await stored(page, DRAFT)).els.b['#ttl']).toEqual(RED);
});

test('boot_DraftBaseDiffers_KeepsDraftAndBase', async ({ page }) => {
  await open(page, { draft: st('#ttl', RED), pub: st('#ttl', GREEN), base: 'outro', query: '?owner&pubhold' });
  await expect(title(page)).toHaveText('Comparando…');
  await page.evaluate(() => window.veRelease());
  await expect(title(page)).toHaveText('Rascunho · 1 mudança sem publicar');
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(255, 0, 0)');
  expect((await stored(page, DRAFT)).els.b['#ttl']).toEqual(RED);
  expect(await dbase(page)).toBe('outro');
});

test('edit_DuringComparingNoDraft_KeptAndBaseIsPublished', async ({ page }) => {
  const pub = st('#ttl', RED);
  await open(page, { pub, query: '?owner&pubhold' });
  await expect(title(page)).toHaveText('Comparando…');
  await hide(page, CARD1);
  await page.evaluate(() => window.veRelease());
  await expect(title(page)).toHaveText('Rascunho · 1 mudança sem publicar');
  await expect(page.locator(CARD1)).toBeHidden();
  expect((await stored(page, DRAFT)).del.b[CARD1]).toBe(1);
  expect(await dbase(page)).toBe(await hashOf(page, pub));
});

test('edit_DuringComparingDraftEqualsBase_KeptNotAdopted', async ({ page }) => {
  const draft = st('#ttl', RED);
  await open(page, { draft, pub: st('#ttl', GREEN), base: 'draft', query: '?owner&pubhold' });
  const base = await dbase(page);
  await hide(page, CARD1);
  await page.evaluate(() => window.veRelease());
  await expect(title(page)).toHaveText('Rascunho · 2 mudanças sem publicar');
  await expect(page.locator(CARD1)).toBeHidden();
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(255, 0, 0)');
  const d = await stored(page, DRAFT);
  expect(d.del.b[CARD1]).toBe(1);
  expect(d.els.b['#ttl']).toEqual(RED);
  expect(await dbase(page)).toBe(base);
});

const review = (page) => page.click('#edx-rv-t');
const rows = (page) => page.locator('#edx-rv-list li');
const EMPTY = 'Nada a publicar. O rascunho é igual ao que os visitantes veem.';
const list = (page) => page.locator('#edx-rv-list');
const OLD_FP = { fp: { '#lead': { s: 'p.velha', x: 'x', l: 'pt-BR' } } };

test('review_ThreeKinds_Grouped', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED, { del: { b: { [LI3]: 1 } } }), draft: st('#ttl', GREEN, { del: { b: { [CARD1]: 1 } } }) });
  await review(page);
  await expect(page.locator('#edx-rv-t')).toHaveText('Voltar a editar');
  await expect(page.locator('#edx-body')).toBeHidden();
  await expect(list(page)).toContainText('Novas · 1');
  await expect(list(page)).toContainText('Mudadas · 1');
  await expect(list(page)).toContainText('Saem do publicado · 1');
  await expect(list(page)).toContainText('deixa de estar removido; volta a aparecer');
  await review(page);
  await expect(page.locator('#edx-body')).toBeVisible();
  await expect(page.locator('#edx-rv-t')).toHaveText('Revisar');
});

test('back_ChangedRow_PagePublishedAndUndo', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN) });
  await review(page);
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(0, 128, 0)');
  await page.click('[data-x="rvback"]');
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(255, 0, 0)');
  await expect(rows(page)).toHaveCount(0);
  await expect(page.locator('#edx-review')).toContainText(EMPTY);
  await expect(page.locator('#edx-st')).toHaveText('De volta ao publicado. Ctrl+Z desfaz.');
  await page.click('#edx-undo');
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(0, 128, 0)');
});

test('back_TextRow_PublishedTextNotOriginal', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED, { txt: { '#lead': { t: 'Publicado.' } } }), draft: st('#ttl', RED, { txt: { '#lead': { t: 'Rascunho.' } } }) });
  await expect(page.locator('#lead')).toHaveText('Rascunho.');
  await review(page);
  await page.click('[data-x="rvback"]');
  await expect(page.locator('#lead')).toHaveText('Publicado.');
});

test('back_AddedCopySelected_GoneWithoutErrors', async ({ page }) => {
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await open(page, { pub: st('#ttl', RED) });
  await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), CARD1);
  await page.keyboard.press('Control+d');
  await expect(page.locator('.card')).toHaveCount(4);
  await page.fill('#edx-t0', 'Cópia nova');
  await settle(page);
  await expect(title(page)).toHaveText('Rascunho · 1 mudança sem publicar');
  await review(page);
  await expect(list(page)).toContainText('segue a cópia');
  await expect(page.locator('[data-x="rvback"]')).toHaveText(/\(\+1\)$/);
  await page.click('[data-x="rvback"]');
  await expect(page.locator('.card')).toHaveCount(3);
  await settle(page);
  expect(errs).toEqual([]);
});

test('row_Click_SelectsElement', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN) });
  await review(page);
  await rows(page).first().locator('[data-x="rvsel"]').click();
  await expect(page.locator('#edx-who')).toContainText('h1.title');
});

test('keep_ChangedDraftRow_ClearsWarning', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', RED, { ...OLD_FP, els: { b: { '#ttl': RED, '#lead': GREEN } } }) });
  await review(page);
  await expect(list(page)).toContainText('⚠ Mudou');
  await page.click('[data-x="rvkeep"]');
  await expect(list(page)).not.toContainText('⚠');
});

test('keep_PublishedStale_BecomesRefRow', async ({ page }) => {
  const s = st('#lead', GREEN, OLD_FP);
  await open(page, { pub: s, draft: s });
  await page.evaluate(() => { document.querySelector('#edx [data-sec="ch"]').open = true; });
  await page.click('#edx-ch [data-x="chkeep"]');
  await review(page);
  await expect(list(page)).toContainText('referência atualizada');
});

test('review_PublishedStale_ListedApart', async ({ page }) => {
  const s = st('#nada', RED);
  await open(page, { pub: s, draft: s });
  await review(page);
  await expect(list(page)).toContainText('Já publicadas, a confirmar · 1');
  await expect(list(page)).toContainText('não bloqueia');
  await expect(list(page)).toContainText('Resolva em Alterações.');
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
});

test('back_LegacyKeyRestored_StaysFlagged', async ({ page }) => {
  const pub = { v: 4, els: { b: { '#ttl': RED, '#lead': GREEN } }, lab: { '#lead': 'span.x · outro texto' } };
  await open(page, { pub, draft: st('#ttl', RED) });
  await expect(page.locator('#edx-stale')).toBeHidden();
  await review(page);
  await rows(page).filter({ hasText: 'SAI DO PUBLICADO' }).locator('[data-x="rvback"]').click();
  await expect(page.locator('#edx-stale')).toHaveText('⚠ 1 a confirmar');
});

test('changes_Labels_PublishedAndDraft', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: { v: 4, els: { b: { '#ttl': RED, '#lead': GREEN } } } });
  await page.evaluate(() => { document.querySelector('#edx [data-sec="ch"]').open = true; });
  const li = page.locator('#edx-ch li');
  await expect(li).toHaveCount(2);
  await expect(li.filter({ hasText: 'publicada' })).toHaveCount(1);
  await expect(li.filter({ hasText: 'rascunho' })).toHaveCount(1);
  await expect(li.first().locator('.ch-x')).toHaveAttribute('aria-label', 'Remover a edição');
});

test('duplicate_PublishedCopyRemoved_NewIdNotReused', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED, { dup: { b: { [CARD1]: [1] } } }), draft: st('#ttl', RED) });
  await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), CARD1);
  await page.keyboard.press('Control+d');
  await settle(page);
  expect((await stored(page, DRAFT)).dup.b[CARD1]).toEqual([2]);
});

test('back_PublishedNotCompared_ButtonDisabled', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN), query: '?owner&loadfail' });
  await review(page);
  await expect(page.locator('[data-x="rvback"]')).toBeDisabled();
});

test('review_DeleteWhileOpen_NoPendingRemovalAfterwards', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN) });
  await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), CARD1);
  await review(page);
  await page.keyboard.press('Delete');
  await rows(page).first().locator('[data-x="rvsel"]').click();
  await review(page);
  await expect(page.locator('#edx-cf')).toBeHidden();
  await expect(page.locator('#ttl')).toBeVisible();
  await expect(page.locator('#edx-rv-t')).toHaveAttribute('aria-expanded', 'false');
});

test('back_OneGroupAmongOthers_OthersKeptAndUndo', async ({ page }) => {
  await open(page, { pub: st('#lead', RED), draft: st('#lead', RED, { del: { b: { '#ttl': 1 } } }) });
  await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), CARD1);
  await page.keyboard.press('Control+d');
  await page.fill('#edx-t0', 'Cópia nova');
  await settle(page);
  await expect(page.locator('.card')).toHaveCount(4);
  await review(page);
  await page.locator('[data-x="rvback"]', { hasText: '(+1)' }).click();
  await expect(page.locator('.card')).toHaveCount(3);
  await expect(page.locator('#ttl')).toBeHidden();
  await expect(page.locator('#edx-rv-t')).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(page.locator('.card')).toHaveCount(4);
});

test('paste_PublishedCopyRemoved_NewIdNotReused', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED, { dup: { b: { [CARD1]: [1] } } }), draft: st('#ttl', RED) });
  await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), CARD1);
  await page.keyboard.press('Control+c');
  await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), '#grid > div:nth-child(2)');
  await page.keyboard.press('Control+v');
  await settle(page);
  expect((await stored(page, DRAFT)).dup.b[CARD1]).toEqual([2]);
});

test('back_NeverPublished_RowSaysTakeOut', async ({ page }) => {
  await open(page, { draft: st('#ttl', RED) });
  await review(page);
  await expect(page.locator('[data-x="rvback"]')).toHaveText('Tirar do rascunho');
});
