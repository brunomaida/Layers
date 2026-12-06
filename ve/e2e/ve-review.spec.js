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
  await expect(page.locator('#edx-cf')).toBeHidden();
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
  await expect(page.locator('#edx-rv-list [data-x="rvback"]')).toBeFocused();   // the one left: focus goes by position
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

const approve = async (page) => { if (await page.locator('#edx-review').isHidden()) await review(page); await page.click('#edx-rv-pub'); };
const msg = (page) => page.locator('#edx-rv-msg');
const hold = (page) => page.evaluate(() => { window.veCtl.publishHold = new Promise((r) => { window.veHoldGo = r; }); });
const go = (page) => page.evaluate(() => window.veHoldGo());
const pubs = (page) => page.evaluate(() => window.vePublishes);
const ctl = (page, k, v) => page.evaluate(([a, b]) => { window.veCtl[a] = b; }, [k, v]);
const STALE_DRAFT = st('#ttl', RED, { ...OLD_FP, els: { b: { '#ttl': RED, '#lead': GREEN } } });

test('back_FocusFollowsPosition_NotIndex', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED, { del: { b: { [LI3]: 1 } } }), draft: st('#ttl', GREEN, { del: { b: { [CARD1]: 1 } } }) });
  await review(page);
  const backs = page.locator('#edx-rv-list [data-x="rvback"]');
  await expect(backs).toHaveCount(3);
  await expect(backs.first()).not.toHaveAttribute('data-i', '0');
  await backs.first().click();
  await expect(backs).toHaveCount(2);
  await expect(backs.first()).toBeFocused();
});

test('approve_Draft_PublishesAndClean', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await approve(page);
  await expect(msg(page)).toContainText('Os visitantes já veem esta versão.');
  expect((await stored(page, PUB)).del.b[CARD1]).toBe(1);
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
});

test('approve_DoubleClick_PublishesOnce', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await review(page);
  await hold(page);
  await page.evaluate(() => { const b = document.querySelector('#edx-rv-pub'); b.click(); b.click(); });
  await expect(page.locator('#edx-rv-pub')).toHaveText('Publicando…');
  await expect(page.locator('#edx-rv-pub')).toBeDisabled();
  await go(page);
  await expect(msg(page)).toContainText('Publicado às');
  expect(await pubs(page)).toBe(1);
});

test('approve_EditWhilePublishing_StaysDraft', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await hold(page);
  await approve(page);
  await expect(page.locator('#edx-rv-pub')).toHaveText('Publicando…');
  await review(page);
  await hide(page, LI3);
  await go(page);
  await review(page);
  await expect(msg(page)).toContainText('A mudança abaixo é nova');
  await expect(title(page)).toHaveText('Rascunho · 1 mudança sem publicar');
  const p = await stored(page, PUB);
  expect(p.del.b[CARD1]).toBe(1);
  expect(p.del.b[LI3]).toBeUndefined();
});

test('approve_Fails_DraftStays', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await ctl(page, 'publishFail', true);
  await approve(page);
  await expect(msg(page)).toContainText('O rascunho continua neste navegador.');
  expect((await stored(page, PUB)).del).toBeUndefined();
  await expect(title(page)).toHaveText('Rascunho · 1 mudança sem publicar');
  await ctl(page, 'publishFail', false);
  await msg(page).getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(msg(page)).toContainText('Publicado às');
  expect((await stored(page, PUB)).del.b[CARD1]).toBe(1);
});

test('approve_RejectsButArrived_CountsAsPublished', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await ctl(page, 'publishLate', true);
  await approve(page);
  await expect(msg(page)).toContainText('Publicado às');
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
});

test('approve_WithStale_AsksFirst', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: STALE_DRAFT });
  await review(page);
  await expect(page.locator('#edx-rv-pub')).toHaveText('Publicar com 1 a confirmar');
  await page.click('#edx-rv-pub');
  await expect(page.locator('#edx-rv-cf')).toBeVisible();
  await expect(page.locator('#edx-rv-cf')).toContainText('Publicar com 1 a confirmar?');
  expect(await pubs(page)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#edx-rv-cf')).toBeHidden();
  expect(await pubs(page)).toBe(0);
  await approve(page);
  await page.click('#edx-rv-cf-ok');
  await expect(msg(page)).toContainText('Publicado às');
  expect(await pubs(page)).toBe(1);
});

const MOVED = st('#ttl', RED, { del: { b: { [LI3]: 1 } } });
const moveOutside = (page) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [PUB, MOVED]);

test('approve_PublishedChangedOutside_AsksThenOver', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN) });
  await review(page);
  await moveOutside(page);
  await approve(page);
  await expect(msg(page)).toContainText('O publicado mudou');
  await expect(page.locator('#edx-rv-pub')).toBeDisabled();
  expect(await pubs(page)).toBe(0);
  await msg(page).getByRole('button', { name: 'Publicar por cima' }).click();
  await expect(msg(page)).toContainText('Publicado às');
  expect((await stored(page, PUB)).els.b['#ttl']).toEqual(GREEN);
});

test('see_CurrentDifference_NewBaseAndBackEnabled', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN) });
  await review(page);
  await moveOutside(page);
  await approve(page);
  await expect(msg(page)).toContainText('O publicado mudou');
  await expect(page.locator('[data-x="rvback"]').first()).toBeDisabled();
  await msg(page).getByRole('button', { name: 'Ver a diferença atual' }).click();
  await expect(msg(page)).not.toContainText('O publicado mudou');
  await expect(page.locator('[data-x="rvback"]').first()).toBeEnabled();
  await expect(page.locator('#edx-rv-pub')).toBeEnabled();
});

test('boot_PublishedMovedUnderDraft_Warns', async ({ page }) => {
  await open(page, { pub: st('#ttl', GREEN), draft: st('#ttl', RED), base: 'outro' });
  await review(page);
  await expect(msg(page)).toContainText('O publicado mudou');
});

test('boot_NoDraftBaseMarker_Warns', async ({ page }) => {
  await open(page, { pub: st('#ttl', GREEN), draft: st('#ttl', RED), base: '?' });
  await review(page);
  await expect(msg(page)).toContainText('O publicado mudou');
});

test('approve_OtherTab_ReloadTakesItsDraft', async ({ page, context }) => {
  await open(page, { draft: st('#ttl', RED) });
  const b = await context.newPage();
  await b.goto('/fixtures/review.html?owner');
  await b.evaluate(() => window.veReview.toggle(true));
  await expect(b.locator('#edx')).toBeVisible();
  await hide(b, CARD1);
  await approve(page);
  await expect(msg(page)).toContainText('mudou em outra aba');
  await expect(page.locator('#edx-rv-pub')).toBeDisabled();
  await expect(page.locator('#edx-rv-drop')).toBeDisabled();
  await msg(page).getByRole('button', { name: 'Recarregar rascunho' }).click();
  await expect(page.locator(CARD1)).toBeHidden();
  await expect(msg(page)).not.toContainText('mudou em outra aba');
  expect(await pubs(page)).toBe(0);
});

test('discard_Confirmed_BackToPublishedAndUndo', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await review(page);
  await page.click('#edx-rv-drop');
  await expect(page.locator('#edx-rv-cf')).toContainText('Descartar 1 mudança sem publicar?');
  await page.click('#edx-rv-cf-ok');
  await expect(page.locator(CARD1)).toBeVisible();
  await expect.poll(async () => ((await stored(page, DRAFT)).del || { b: {} }).b[CARD1]).toBeUndefined();
  await page.click('#edx-undo');
  await expect(page.locator(CARD1)).toBeHidden();
  await expect.poll(async () => (await stored(page, DRAFT)).del.b[CARD1]).toBe(1);
});

test('discard_Cancelled_KeepsDraft', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await review(page);
  await page.click('#edx-rv-drop');
  await page.click('#edx-rv-cf-no');
  await expect(page.locator('#edx-rv-cf')).toBeHidden();
  await expect(page.locator('#edx-rv-drop')).toBeFocused();
  await expect(page.locator(CARD1)).toBeHidden();
});

test('found_DraftAtBoot_MessageShown', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN) });
  await review(page);
  await expect(msg(page)).toContainText('Há edições neste navegador que ainda não foram publicadas.');
});

test('first_NeverPublished_MessageAndLabel', async ({ page }) => {
  await open(page, { draft: st('#ttl', RED) });
  await review(page);
  await expect(msg(page)).toContainText('Primeira publicação');
  await expect(page.locator('[data-x="rvback"]')).toHaveText('Tirar do rascunho');
});

test('readFailed_Review_ButtonsOffNoList', async ({ page }) => {
  await open(page, { query: '?owner&pubfail', draft: st('#ttl', RED) });
  await review(page);
  await expect(msg(page)).toContainText('Não foi possível ler a versão publicada');
  await expect(page.locator('#edx-rv-pub')).toBeDisabled();
  await expect(page.locator('#edx-rv-drop')).toBeDisabled();
  await expect(rows(page)).toHaveCount(0);
});

test('readFailed_Draft_ReloadUnblocks', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN), query: '?owner&loadfail' });
  await review(page);
  await expect(msg(page)).toContainText('Recarregar rascunho');
  await expect(page.locator('#edx-rv-pub')).toBeDisabled();
  await expect(page.locator('#edx-rv-drop')).toBeDisabled();
  await msg(page).getByRole('button', { name: 'Recarregar rascunho' }).click();
  await expect(page.locator('#edx-rv-pub')).toBeEnabled();
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(0, 128, 0)');
});

const note = (page) => page.locator('#edx-draft-n');
const other = (page, s) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [DRAFT, s]);   // another tab writes the draft

test('approve_OtherTabDuringPublish_KeepsTabsWarning', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  const base = await dbase(page);
  await review(page);
  await hold(page);
  await page.click('#edx-rv-pub');
  await expect(page.locator('#edx-rv-pub')).toHaveText('Publicando…');
  await other(page, st('#ttl', GREEN));
  await review(page);
  await hide(page, LI3);
  await expect(note(page)).toHaveText('As edições desta aba não estão sendo guardadas.');
  await go(page);
  await review(page);
  await expect(msg(page)).toContainText('mudou em outra aba');
  await expect(note(page)).toHaveText('As edições desta aba não estão sendo guardadas.');
  expect(await dbase(page)).toBe(base);
  expect((await stored(page, DRAFT)).els.b['#ttl']).toEqual(GREEN);
});

test('reload_AfterOtherTab_InCtrlZ', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await other(page, st('#ttl', GREEN));
  await hide(page, LI3);
  await review(page);
  await expect(msg(page)).toContainText('outra aba');
  await msg(page).getByRole('button', { name: 'Recarregar rascunho' }).click();
  await expect(page.locator(CARD1)).toBeVisible();
  await expect(page.locator('#edx-undo')).toBeEnabled();
  await expect(msg(page)).not.toContainText('outra aba');
  await page.click('#edx-undo');
  await expect(page.locator(CARD1)).toBeHidden();
});

test('discard_BoxOpenThenOtherTab_ClosesAndKeepsBase', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  const base = await dbase(page);
  await review(page);
  await page.click('#edx-rv-drop');
  await expect(page.locator('#edx-rv-cf')).toBeVisible();
  await other(page, st('#ttl', GREEN));
  await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), LI3);
  await page.keyboard.press('ArrowRight');
  await expect(msg(page)).toContainText('outra aba');
  await expect(page.locator('#edx-rv-cf')).toBeHidden();
  await expect(page.locator('#edx-rv-drop')).toBeDisabled();
  await page.evaluate(() => document.querySelector('#edx-rv-cf-ok').click());
  await settle(page);
  expect(await dbase(page)).toBe(base);
  expect((await stored(page, DRAFT)).els.b['#ttl']).toEqual(GREEN);
  await expect(page.locator(CARD1)).toBeHidden();
});

async function moved(page) {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN) });
  await review(page);
  await moveOutside(page);
  await approve(page);
  await expect(msg(page)).toContainText('O publicado mudou');
}

test('approve_OverDoubleClick_PublishesOnce', async ({ page }) => {
  await moved(page);
  await hold(page);
  await page.evaluate(() => { const b = document.querySelector('[data-x="rvover"]'); b.click(); b.click(); });
  await go(page);
  await expect(msg(page)).toContainText('Publicado às');
  expect(await pubs(page)).toBe(1);
});

test('approve_OverFails_MessageAndRetryOverwrites', async ({ page }) => {
  await moved(page);
  await ctl(page, 'publishFail', true);
  await msg(page).getByRole('button', { name: 'Publicar por cima' }).click();
  await expect(msg(page)).toContainText('Não foi possível publicar.');
  await expect(msg(page)).not.toContainText('O publicado mudou');
  await expect(msg(page).getByRole('button', { name: 'Ver a diferença atual' })).toBeVisible();
  await ctl(page, 'publishFail', false);
  await msg(page).getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(msg(page)).toContainText('Publicado às');
  expect((await stored(page, PUB)).els.b['#ttl']).toEqual(GREEN);
});

test('approve_FailedThenBackToPublished_NoDeadRetry', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await ctl(page, 'publishFail', true);
  await approve(page);
  await expect(msg(page)).toContainText('Não foi possível publicar.');
  await page.click('[data-x="rvback"]');
  await expect(rows(page)).toHaveCount(0);
  await expect(msg(page)).not.toContainText('Não foi possível publicar.');
  await expect(msg(page).getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
});

test('retry_ReadFailedOnce_ComparesWithoutRereadingDraft', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN), query: '?owner&pubonce' });
  await review(page);
  await expect(msg(page)).toContainText('Não foi possível ler a versão publicada');
  const loads = await page.evaluate(() => window.veLoads);
  await msg(page).getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(title(page)).toHaveText('Rascunho · 1 mudança sem publicar');
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('#edx-rv-pub')).toBeEnabled();
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(0, 128, 0)');
  expect(await page.evaluate(() => window.veLoads)).toBe(loads);
});

test('retry_AfterReloadFromOtherTab_AsksAboutMovedAgain', async ({ page }) => {
  const BLUE = { color: 'rgb(0, 0, 255)' };
  await moved(page);
  await ctl(page, 'publishFail', true);
  await msg(page).getByRole('button', { name: 'Publicar por cima' }).click();
  await expect(msg(page)).toContainText('Não foi possível publicar.');
  await ctl(page, 'publishFail', false);
  await other(page, st('#ttl', BLUE));
  await page.evaluate((s) => window.veReview.select(window.VE.rt.find(s)), CARD1);
  await page.keyboard.press('ArrowRight');
  await expect(msg(page)).toContainText('outra aba');
  await msg(page).getByRole('button', { name: 'Recarregar rascunho' }).click();
  await expect(msg(page)).not.toContainText('outra aba');
  await expect(msg(page).getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
  await page.click('#edx-rv-pub');
  await expect(msg(page)).toContainText('O publicado mudou');
  expect(await pubs(page)).toBe(1);
  expect((await stored(page, PUB)).del.b[LI3]).toBe(1);
});

test('reload_LoadFailedWhileComparing_KeepsPageNoEmptyDraft', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), query: '?owner&loadfail&pubhold' });
  await review(page);
  await expect(msg(page)).toContainText('outra aba');
  await msg(page).getByRole('button', { name: 'Recarregar rascunho' }).click();
  await expect(msg(page)).not.toContainText('outra aba');
  await settle(page);
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(255, 0, 0)');
  expect(await stored(page, DRAFT)).toBeNull();
  await page.evaluate(() => window.veRelease());
  await expect(title(page)).toHaveText('Publicado · sem rascunho');
  await expect(page.locator('#ttl')).toHaveCSS('color', 'rgb(255, 0, 0)');
  expect(await stored(page, DRAFT)).toBeNull();
});

test('reload_LoadFailedStaleBase_WarnsPublishedMoved', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), draft: st('#ttl', GREEN), base: 'outro', query: '?owner&loadfail' });
  await review(page);
  await msg(page).getByRole('button', { name: 'Recarregar rascunho' }).click();
  await expect(page.locator('#edx-rv-pub')).toBeDisabled();
  await expect(msg(page)).toContainText('O publicado mudou');
  expect(await pubs(page)).toBe(0);
  expect(await dbase(page)).toBe('outro');
});

test('reload_DuringPublish_NoButtonUntilDone', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED) });
  await hide(page, CARD1);
  await review(page);
  await hold(page);
  await page.click('#edx-rv-pub');
  await expect(page.locator('#edx-rv-pub')).toHaveText('Publicando…');
  await other(page, st('#ttl', GREEN));
  await review(page);
  await hide(page, LI3);
  await review(page);
  await expect(msg(page)).toContainText('mudou em outra aba');
  await expect(msg(page).getByRole('button', { name: 'Recarregar rascunho' })).toHaveCount(0);
  await go(page);
  await expect(msg(page).getByRole('button', { name: 'Recarregar rascunho' })).toHaveCount(1);
});

test('reload_LoadFailedSaveFailedNoDraft_KeepsEditsAndUndo', async ({ page }) => {
  await open(page, { pub: st('#ttl', RED), query: '?owner&loadfail' });
  await ctl(page, 'saveFail', true);
  await hide(page, CARD1);
  await ctl(page, 'saveFail', false);
  await review(page);
  await msg(page).getByRole('button', { name: 'Recarregar rascunho' }).click();
  await expect(msg(page)).not.toContainText('outra aba');
  await expect(title(page)).toHaveText('Rascunho · 1 mudança sem publicar');
  await expect(page.locator(CARD1)).toBeHidden();
  await expect(page.locator('#edx-undo')).toBeEnabled();
});
