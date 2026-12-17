import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const KEY = 've.stale';
const P1 = '#lab > p:nth-child(1)';       // p.old
const P2 = '#lab > p:nth-child(2)';       // no class
const GRID = '#lab > div:nth-child(3)';   // div.grid, 3 items
const DEST = '#lab > div:nth-child(4)';   // div.dest, empty
const P5 = '#lab > p:nth-child(5)';       // p.on: a state class only
const CELL1 = GRID + ' > span:nth-child(1)';
const CELL2 = GRID + ' > span:nth-child(2)';
const RED = { color: 'rgb(255, 0, 0)' };
const GONE = 'p.gone · texto antigo';     // a legacy label that no longer matches P1

// one css edit on one key, no fingerprint unless given in extra
const edit = (k, lab, extra = {}) => ({ v: 4, els: { b: { [k]: { ...RED } } }, lab: { [k]: lab }, ...extra });
const FLAGGED = edit(P1, GONE);
// a fingerprint on the key, no label
const fp = (k, s, x) => edit(k, '', { fp: { [k]: { s, x, l: 'pt-BR' } } });
// FLAGGED plus more keys or props: merge into els.b and lab
const flaggedPlus = (elsB, lab = {}, extra = {}) => ({ v: 4, els: { b: { [P1]: { ...RED }, ...elsB } }, lab: { [P1]: GONE, ...lab }, ...extra });
// an order of 3 items, as made when the block had n of them
const ORD = (n, rotulo) => ({ n, order: [2, 1, 3], orig: [1, 2, 3], disp: '', rotulo });

// the published site's state: real keys and labels, the file is only read
const BM = JSON.parse(fs.readFileSync(new URL('../fixtures/bm-style.v3.json', import.meta.url), 'utf8'));
const CV5 = '#cv > section:nth-child(5) > ul:nth-child(2) > li';
const SPAN_BN = ' > a:nth-child(1) > span:nth-child(1) > span:nth-child(1) > span:nth-child(2)';
const GONE_DEL = ['#cv > p:nth-child(2)', ...[1, 2, 3].map((n) => `${CV5}:nth-child(${n}) > a:nth-child(1) > span:nth-child(4)`), '#soc > div:nth-child(1) > p:nth-child(2) > span:nth-child(1)'];
const GONE_TXT = `${CV5}:nth-child(2)${SPAN_BN}`;
const OK_DEL = ['#cv > p:nth-child(3)', '#soc > p:nth-child(1) > span:nth-child(3)'];   // controls: still the same element
const OK_TXT = GONE_TXT.replace('section:nth-child(5)', 'section:nth-child(6)');
const PUBLISHED = {
  v: 3,
  del: { b: Object.fromEntries([...GONE_DEL, ...OK_DEL].map((k) => [k, 1])) },
  txt: Object.fromEntries([GONE_TXT, OK_TXT].map((k) => [k, BM.txt[k]])),
  lab: Object.fromEntries([...GONE_DEL, ...OK_DEL, GONE_TXT, OK_TXT].map((k) => [k, BM.lab[k]])),
};

async function seed(page, state, query = '') {   // the state in place, the editor not open yet
  await page.goto('/fixtures/stale.html' + query);
  await page.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify(state)]);
  await page.reload();
}
async function openEditor(page) {
  await page.evaluate(() => window.veStale.toggle(true));
  await expect(page.locator('#edx')).toBeVisible();
}
async function open(page, state, query) { await seed(page, state, query); await openEditor(page); }
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const settle = (page) => page.waitForTimeout(450);   // commit() merges edits closer than 400 ms
const stale = (page) => page.locator('#edx-ch li.is-stale');
async function expectStale(page, n) {
  const b = page.locator('#edx-stale');
  if (n) await expect(b).toHaveText(`⚠ ${n} a confirmar`); else await expect(b).toBeHidden();
}
async function showStale(page) { await page.click('#edx-stale'); }   // the Alterações list renders only when open
async function select(page, css) {   // VE.rt.find: a key as the editor resolves it, also after a paste or a move adds placeholders
  await page.evaluate((s) => { const el = window.VE.rt.find(s); if (!el) throw new Error('no element for ' + s); window.veStale.select(el); }, css);
}
async function hide(page, css) {   // an unrelated edit through the UI
  await select(page, css); await page.keyboard.press('Delete'); await page.click('#edx-cf-ok'); await settle(page);
}
async function twoEdits(page) { await hide(page, CELL1); await hide(page, CELL2); }
async function drop(page) { await showStale(page); await stale(page).first().locator('[data-x="chdrop"]').click(); await settle(page); }
async function keep(page) { await showStale(page); await stale(page).first().locator('[data-x="chkeep"]').click(); await settle(page); }
async function undo(page) { await page.click('#edx-undo'); await settle(page); }
async function ioSection(page) { await page.evaluate(() => { document.querySelector('#edx [data-sec="io"]').open = true; }); }

async function expectStaleText(page, text) {
  await showStale(page);
  await expect(stale(page).first()).toContainText(text);
}
async function expectStillFlaggedAfterTwoEdits(page) {
  await twoEdits(page);
  await expectStale(page, 1);
  expect((await saved(page)).fp?.[P1]).toBeUndefined();
}

test('staleCheck_PublishedSiteKeys_FlagsExactlySix', async ({ page }) => {
  await open(page, PUBLISHED);
  await expectStale(page, 6);
  await expect(page.locator('#edx-ch-n')).toHaveText('9 · 6 a confirmar');
  await showStale(page);
  await expect(stale(page).filter({ hasText: 'Mudou: era p.cv-h' })).toHaveCount(1);
  await expect(stale(page).filter({ hasText: 'Não encontrado na página.' })).toHaveCount(5);
});

test('staleCheck_OpenAndReview_SavesNothing', async ({ page }) => {
  await seed(page, PUBLISHED);
  const read = () => page.evaluate((k) => ({ raw: localStorage.getItem(k), json: window.veStale.json() }), KEY);
  const before = await read();
  await openEditor(page);
  await showStale(page);
  await expect(stale(page)).toHaveCount(6);
  await settle(page);
  expect(await page.evaluate(() => window.veSaves)).toBe(0);
  expect(await read()).toEqual(before);
});

test('fpDiff_OtherTagOrClass_Flagged', async ({ page }) => {
  for (const s of ['div.old', 'p.other', 'p']) {
    await open(page, fp(P1, s, ''));
    await expectStale(page, 1);
  }
});

test('fpDiff_StateClassOrNewText_NotFlagged', async ({ page }) => {
  await open(page, fp(P5, 'p', ''));
  await expectStale(page, 0);
  await open(page, fp(P1, 'p.old', 'qualquer outro'));
  await expectStale(page, 0);
});

test('fpDiff_ClasslessTextChanged_FlaggedInSameLanguage', async ({ page }) => {
  await open(page, fp(P2, 'p', 'Texto antigo diferente'));
  await expectStale(page, 1);
  await open(page, fp(P2, 'p', 'Texto antigo diferente'), '?lang=en');
  await expectStale(page, 0);
});

test('fpDiff_ClasslessPrefixEmptyOrTextEdit_NotFlagged', async ({ page }) => {
  const states = [fp(P2, 'p', 'Sem classe'), fp(P2, 'p', ''), { ...fp(P2, 'p', 'Texto antigo diferente'), txt: { [P2]: { t: 'Outro' } } }];
  for (const state of states) {
    await open(page, state);
    await expectStale(page, 0);
  }
});

test('fpLab_LegacyLabelWithAndWithoutPrefix_Flagged', async ({ page }) => {
  for (const lab of ['p.gone · x', 'todos iguais: p.gone · x']) {
    await open(page, edit(P1, lab));
    await expectStale(page, 1);
    await expectStaleText(page, 'Mudou: era p.gone');
  }
});

test('fpLab_OrderLabelOnly_Flagged', async ({ page }) => {
  await open(page, { v: 4, ord: { b: { [GRID]: ORD(3, 'div.antiga · 123') } } });
  await expectStale(page, 1);
  await expectStaleText(page, 'Mudou: era div.antiga');
});

test('fpLab_ClasslessLegacyText_NeedsLegacyLang', async ({ page }) => {
  const state = edit(P2, 'p · Texto antigo diferente');
  await open(page, state);
  await expectStale(page, 0);
  await open(page, state, '?legacy=pt-BR');
  await expectStale(page, 1);
});

test('staleCheck_OrderItemCountChanged_Flagged', async ({ page }) => {
  await open(page, { v: 4, ord: { b: { [GRID]: ORD(4, 'div.grid · 123') } } });
  await expectStaleText(page, 'O bloco agora tem 3 itens; a ordem foi feita com 4.');
});

test('staleCheck_PatternWithoutElements_Flagged', async ({ page }) => {
  await open(page, { v: 4, pat: { b: { 'p.nope': RED } } });
  await expectStale(page, 1);
  await expectStaleText(page, 'Não encontrado na página.');
});

test('staleCheck_MoveTargetMissing_OwnMessage', async ({ page }) => {
  await open(page, { v: 4, mov: { b: { [P1]: { to: '#lab > div:nth-child(9)', i: 0 } } }, lab: { [P1]: 'p.old · Alfa' } });
  await expectStaleText(page, 'O bloco de destino não existe mais na página.');
});

test('liveKey_CopyOfOtherWidth_Skipped', async ({ page }) => {
  await page.goto('/fixtures/stale.html');
  const h = await page.evaluate((k) => window.VE.hsh(k), P1);
  const inCopy = `[data-ccm-d="${h}-1"] > span:nth-child(1)`;   // the copy of P1 has no span
  for (const [sc, n] of [['m', 0], ['d', 1]]) {
    await open(page, { v: 4, els: { b: { [inCopy]: { ...RED } } }, dup: { [sc]: { [P1]: [1] } } });
    await expectStale(page, n);
  }
});

test('drop_OneOfTwoEdits_RemovesOnlyThatOne', async ({ page }) => {
  await open(page, flaggedPlus({ [GRID]: RED }, { [GRID]: 'div.grid · 123' }));
  await expectStale(page, 1);
  await drop(page);
  await expectStale(page, 0);
  const els = (await saved(page)).els.b;
  expect(els[P1]).toBeUndefined();
  expect(els[GRID]).toEqual(RED);
});

test('drop_OneOfTwoPropsOnSameKey_StaysFlagged', async ({ page }) => {
  await open(page, flaggedPlus({ [P1]: { ...RED, 'font-size': '20px' } }));
  await expectStale(page, 2);
  await drop(page);
  await expectStale(page, 1);
});

test('staleKeep_FlaggedKey_RewritesFingerprintAndUndoRestores', async ({ page }) => {
  await open(page, FLAGGED);
  await keep(page);
  await expectStale(page, 0);
  const st = await saved(page);
  expect(st.fp[P1].s).toBe('p.old');
  expect(st.lab[P1].startsWith('p.old · ')).toBe(true);
  await undo(page);
  await expectStale(page, 1);
});

test('stampNew_NewEdit_GetsFingerprintAndLegacyStaysUnstamped', async ({ page }) => {
  await open(page, FLAGGED);
  await hide(page, CELL1);
  const st = await saved(page);
  expect(st.fp[CELL1]).toBeDefined();
  expect(st.fp[P1]).toBeUndefined();
  await expectStale(page, 1);
});

test('stampNew_KeyLeavesState_FingerprintDeleted', async ({ page }) => {
  await open(page, fp(P1, 'div.old', ''));
  await drop(page);
  expect((await saved(page)).fp[P1]).toBeUndefined();
});

test('undo_AfterDrop_StaysFlagged', async ({ page }) => {
  await open(page, FLAGGED);
  await drop(page);
  await expectStale(page, 0);
  await undo(page);
  await expectStillFlaggedAfterTwoEdits(page);
});

test('undo_AfterDeleteAll_StaysFlagged', async ({ page }) => {
  await open(page, FLAGGED);
  await ioSection(page);
  await page.click('#edx-rst');
  await page.click('#edx-rst');
  await settle(page);
  await expectStale(page, 0);
  await undo(page);
  await expectStillFlaggedAfterTwoEdits(page);
});

test('undo_AfterRestoreRemoved_StaysFlagged', async ({ page }) => {
  await open(page, { v: 4, del: { b: { [P1]: 1 } }, lab: { [P1]: GONE } });
  await page.click('[data-x="undel"]');
  await settle(page);
  await expectStale(page, 0);
  await undo(page);
  await expectStillFlaggedAfterTwoEdits(page);
});

test('load_StoreFails_LegacyKeyStillFlagged', async ({ page }) => {
  await open(page, FLAGGED, '?loadfail');
  await expectStale(page, 1);
});

// a nudged P1 with a legacy label and an original that is not what the element computes now
const MOVED = (fpP1) => ({ v: 4, els: { b: { [P1]: { translate: '5px 0px' } } }, orig: { ['b|' + P1 + '|translate']: '9px 9px' }, lab: { [P1]: GONE }, ...fpP1 });
async function reedit(page) { await select(page, P1); await page.keyboard.press('ArrowRight'); }
async function expectReeditAsNew(page, state) {
  await open(page, state);
  await drop(page);
  await reedit(page);
  await expectStale(page, 0);   // read right after the re-edit, no other edit in between
  expect((await saved(page)).orig['b|' + P1 + '|translate']).toBe('none');
  await settle(page);
  const st = await saved(page);
  expect(st.fp[P1].s).toBe('p.old');
  expect(st.lab[P1].startsWith('p.old · ')).toBe(true);
}

test('drop_LegacyKeyReedited_NotFlaggedAndFreshOrigin', async ({ page }) => {
  await expectReeditAsNew(page, MOVED({}));
});

test('drop_FingerprintedKeyReedited_NotFlagged', async ({ page }) => {
  await expectReeditAsNew(page, MOVED({ fp: { [P1]: { s: 'p.gone', x: '', l: 'pt-BR' } } }));
});

test('drop_TextEdit_ForgetsStoredOriginal', async ({ page }) => {
  await open(page, { v: 4, txt: { [P1]: { t: 'Novo' } }, orig: { ['txt|' + P1 + '|t']: 'valor antigo' }, lab: { [P1]: GONE } });
  await drop(page);
  expect((await saved(page)).orig['txt|' + P1 + '|t']).toBeUndefined();
});

test('undo_AfterKeep_StaysFlagged', async ({ page }) => {
  await open(page, FLAGGED);
  await keep(page);
  await undo(page);
  await expectStillFlaggedAfterTwoEdits(page);
});

test('undo_AfterImport_StaysFlagged', async ({ page }) => {
  await open(page, FLAGGED);
  await ioSection(page);
  await page.fill('#edx-io', JSON.stringify(edit(GRID, 'div.grid · 123')));
  await page.click('[data-x="imp"]');
  await settle(page);
  await undo(page);
  await expectStillFlaggedAfterTwoEdits(page);
});

test('load_StoreFails_EditsDoNotConfirmLegacyKey', async ({ page }) => {
  await open(page, FLAGGED, '?loadfail');
  await expectStillFlaggedAfterTwoEdits(page);
});

test('paste_FlaggedKey_CopyNotFlagged', async ({ page }) => {
  await open(page, FLAGGED);
  await select(page, P1);
  await page.keyboard.press('Control+c');
  await select(page, DEST);
  await page.keyboard.press('Control+v');
  await settle(page);
  const moved = Object.keys((await saved(page)).mov.b);
  expect(moved).toHaveLength(1);
  expect(moved[0].startsWith('[data-ccm-d=')).toBe(true);
  await expectStale(page, 2);   // the original: its css row and the "cópias" row the paste adds
  await showStale(page);
  await expect(stale(page)).toHaveCount(2);
  await expect(stale(page).locator('.ch-t[title^="[data-ccm-d="]')).toHaveCount(0);
  await hide(page, CELL1);
  await expectStale(page, 2);
});

test('staleCheck_OrphanLabel_ReeditNotFlagged', async ({ page }) => {
  await open(page, { v: 4, lab: { [P1]: 'p.gone · x' } });
  await reedit(page);
  await expectStale(page, 0);
});

test('redo_AfterUndoneKeep_StaysConfirmed', async ({ page }) => {
  await open(page, FLAGGED);
  await keep(page);
  await undo(page);
  await page.click('#edx-redo');
  await settle(page);
  await hide(page, CELL1);
  await expectStale(page, 0);
  expect((await saved(page)).fp[P1].s).toBe('p.old');
});

test('drop_Key_KeepsDescendantOrigin', async ({ page }) => {
  const D = P1 + ' > span:nth-child(1)';
  await open(page, flaggedPlus({ [D]: RED }, {}, { orig: { ['b|' + D + '|color']: 'rgb(1, 2, 3)' } }));
  await showStale(page);
  await stale(page).filter({ hasText: 'Mudou' }).locator('[data-x="chdrop"]').click();
  await settle(page);
  expect((await saved(page)).orig['b|' + D + '|color']).toBe('rgb(1, 2, 3)');
});

// a legacy key whose only label is the order's rotulo
const OLD_ORD = 'div.antiga · 123';
const ORD_ONLY = { v: 4, ord: { b: { [GRID]: ORD(3, OLD_ORD) } } };
async function expectOldLabelKept(page, rows) {
  await expectStale(page, rows);
  const st = await saved(page);
  expect(st.lab[GRID]).toBe(OLD_ORD);
  expect(st.fp?.[GRID]).toBeUndefined();
}
async function nudgeGridThenHide(page) {
  await select(page, GRID);
  await page.keyboard.press('ArrowRight');
  await settle(page);
  await hide(page, CELL1);
}

test('staleCheck_OrderLabelKeyNudged_StaysFlagged', async ({ page }) => {
  await open(page, ORD_ONLY);
  await expectStale(page, 1);
  expect(await page.evaluate(() => window.veSaves)).toBe(0);   // opening writes nothing
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe(JSON.stringify(ORD_ONLY));
  await nudgeGridThenHide(page);
  await expectOldLabelKept(page, 2);   // the order row and the new translate row
});

test('copy_OrderLabelKeyThenUnrelatedEdit_StaysFlagged', async ({ page }) => {
  await open(page, ORD_ONLY);
  await select(page, GRID);
  await page.keyboard.press('Control+c');
  await hide(page, CELL1);
  await expectOldLabelKept(page, 1);
});

test('staleCheck_OrderLabelKeyNudgedThenReload_StaysFlagged', async ({ page }) => {
  await open(page, ORD_ONLY);
  await nudgeGridThenHide(page);
  await page.reload();
  await openEditor(page);
  await expectOldLabelKept(page, 2);
});

test('moveTo_StaleCountOrderRedone_KeepsOldLabel', async ({ page }) => {
  // flex on the grid: the order can be redone there
  await open(page, { v: 4, els: { b: { [GRID]: { display: 'flex' } } }, ord: { b: { [GRID]: ORD(4, OLD_ORD) } } });
  await select(page, CELL1);
  await page.keyboard.press('Alt+ArrowRight');
  await settle(page);
  expect((await saved(page)).ord.b[GRID].n).toBe(3);   // the order was redone
  await expectOldLabelKept(page, 2);
});

// a flagged P1 copied and pasted for phones only while the window is desktop wide
async function pasteForPhones(page) {
  await open(page, FLAGGED);
  await page.click('#edx [data-x="sc"][data-v="m"]');
  await select(page, P1);
  await page.keyboard.press('Control+c');
  await select(page, DEST);
  await page.keyboard.press('Control+v');
  await settle(page);
  expect(Object.keys((await saved(page)).mov.m)).toHaveLength(1);
}
async function expectOnlyOriginalFlagged(page) {
  await expectStale(page, 2);   // the original: its css row and the "cópias" row the paste adds
  await showStale(page);
  await expect(stale(page)).toHaveCount(2);
  await expect(stale(page).locator('.ch-t[title^="[data-ccm-d="]')).toHaveCount(0);
}

test('paste_OtherScopeThenUndoRedo_CopyNotFlagged', async ({ page }) => {
  await pasteForPhones(page);
  await undo(page);
  await page.click('#edx-redo');
  await settle(page);
  await page.setViewportSize({ width: 960, height: 900 });
  await settle(page);
  await page.evaluate(() => window.veStale.refresh());   // a resize alone does not re-run the check
  await expectOnlyOriginalFlagged(page);
});

test('paste_OtherScopeThenReload_CopyNotFlagged', async ({ page }) => {
  await pasteForPhones(page);
  await page.setViewportSize({ width: 960, height: 900 });
  await page.reload();
  await openEditor(page);
  await expectOnlyOriginalFlagged(page);
});

test('stale_CardSelect_SavedKeyNotTheElementsOwn_StillScrolls', async ({ page }) => {   // the reveal stops for a key that left the selection, never for one that was not in it
  await seed(page, fp(P2, 'p', 'outro texto'));
  await page.evaluate((s) => { const el = document.querySelector(s); el.id = 'fundo'; el.style.marginTop = '2000px'; }, P2);   // its own key is #fundo now
  await openEditor(page);
  await showStale(page);
  await expect(page.locator('#fundo')).not.toBeInViewport();
  await stale(page).first().locator('[data-x="chsel"]').click();
  await expect(page.locator('#fundo')).toBeInViewport();
});
