import { test, expect } from '@playwright/test';

const A = '#res > li:nth-child(1) > span:nth-child(1)';
const B = '#res > li:nth-child(2) > span:nth-child(1)';
const C = '#res > li:nth-child(3) > span:nth-child(1)';
const NOTE = '#note > span:nth-child(1)';
const PLAIN = '#exp > p:nth-child(4)';
const A_PT = 'Integração de 6 dias para 5-10 minutos', A_MARKED = 'Integração ==de 6 dias== para 5-10 minutos';
const HINT = 'Destaque: selecione um trecho sem o sinal = e sem cortar outro destaque.';

async function open(page) {
  await page.goto('/fixtures/mark.html');
  await page.evaluate(() => window.veMark.toggle(true));
  await expect(page.locator('#edx')).toBeVisible();
}
async function select(page, css) {
  await page.evaluate((s) => { const el = window.VE.rt.find(s); if (!el) throw new Error('no element for ' + s); window.veMark.select(el); }, css);
}
const field = (page, i) => page.locator('#edx-t' + i);
const btn = (page, i) => page.locator(`#edx [data-x="mark"][data-v="${i}"]`);
const pick = (page, i, phrase) => field(page, i).evaluate((ta, s) => { const a = ta.value.indexOf(s); ta.focus(); ta.setSelectionRange(a, a + s.length); }, phrase);
const picked = (page, i) => field(page, i).evaluate((ta) => ta.value.slice(ta.selectionStart, ta.selectionEnd));
const copy = (page, l, p) => page.evaluate(([l, p]) => window.veCopy[l][p], [l, p]);
const sets = (page) => page.evaluate(() => window.veSets);
const rerender = (page) => page.waitForTimeout(450);   // the host re-renders 250 ms after set
async function markA(page) { await open(page); await select(page, A); await pick(page, 0, 'de 6 dias'); await btn(page, 0).click(); await rerender(page); }

let errors;
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(e.message)); });
test.afterEach(() => { expect(errors).toEqual([]); });

test('button_MarkableText_BothFieldsDisabledWithHint', async ({ page }) => {
  await open(page); await select(page, A);
  for (const i of [0, 1]) { await expect(btn(page, i)).toBeVisible(); await expect(btn(page, i)).toBeDisabled(); await expect(btn(page, i)).toHaveText('Destacar trecho'); }
  await expect(page.locator('#edx-tx-n')).toContainText(HINT);
});

test('button_NotMarkableOrUnbound_Hidden', async ({ page }) => {
  await open(page);
  for (const k of [NOTE, PLAIN]) {
    await select(page, k);
    await expect(btn(page, 0)).toBeHidden(); await expect(btn(page, 1)).toBeHidden();
    await expect(page.locator('#edx-tx-n')).not.toContainText(HINT);
  }
});

test('mark_Click_SavesAndPageHighlights', async ({ page }) => {
  await markA(page);
  expect(await copy(page, 'pt', 'res.0')).toBe(A_MARKED);
  await expect(page.locator('#res li:nth-child(1) .hl')).toHaveText('de 6 dias');
  await expect(field(page, 0)).toBeFocused();
  expect(await picked(page, 0)).toBe('de 6 dias');
  await expect(btn(page, 0)).toHaveText('Tirar destaque');
});

test('mark_SecondClick_Removes', async ({ page }) => {
  await markA(page);
  await btn(page, 0).click(); await rerender(page);
  expect(await copy(page, 'pt', 'res.0')).toBe(A_PT);
  await expect(page.locator('#res li:nth-child(1) .hl')).toHaveCount(0);
});

test('mark_CtrlZInField_UndoesAndSaves', async ({ page }) => {
  await markA(page);
  await page.keyboard.press('Control+z'); await rerender(page);
  expect(await copy(page, 'pt', 'res.0')).toBe(A_PT);
});

test('button_KeyboardAndMouseSelection_Enables', async ({ page }) => {
  await open(page); await select(page, A);
  await field(page, 0).focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight');
  await expect(btn(page, 0)).toBeEnabled();
  await page.keyboard.press('ArrowRight');
  await expect(btn(page, 0)).toBeDisabled();
  await field(page, 0).dblclick({ position: { x: 12, y: 10 } });   // on the first word of the first line
  await expect(btn(page, 0)).toBeEnabled();
});

test('button_MouseDown_KeepsFieldFocus', async ({ page }) => {
  await open(page); await select(page, A); await pick(page, 0, 'de 6 dias');
  await expect(btn(page, 0)).toBeEnabled();
  await btn(page, 0).hover(); await page.mouse.down();
  await expect(field(page, 0)).toBeFocused();
  await page.mouse.up();
});

test('button_ActivatedByKeyboard_Saves', async ({ page }) => {
  await open(page); await select(page, A); await pick(page, 0, 'de 6 dias');
  await expect(btn(page, 0)).toBeEnabled();   // selectionchange is async and Tab skips a disabled button
  await page.keyboard.press('Tab');
  await expect(btn(page, 0)).toBeFocused();
  await page.keyboard.press('Enter'); await rerender(page);
  expect(await copy(page, 'pt', 'res.0')).toBe(A_MARKED);
});

test('unmark_FromHighlightClickedOnPage_KeepsPanelAndFocus', async ({ page }) => {
  await open(page);
  await page.locator('#res li:nth-child(2) .hl').click();
  await expect(field(page, 0)).toHaveValue('Renovação ==de contrato== anual');
  await pick(page, 0, 'de contrato');
  await expect(btn(page, 0)).toHaveText('Tirar destaque');
  await btn(page, 0).click(); await rerender(page);
  await expect(page.locator('#res li:nth-child(2) .hl')).toHaveCount(0);
  await expect(page.locator('#edx-el')).toBeVisible();
  await expect(field(page, 0)).toBeFocused();
  await expect(field(page, 0)).toHaveValue('Renovação de contrato anual');
  await btn(page, 0).click(); await rerender(page);
  expect(await copy(page, 'pt', 'res.1')).toBe('Renovação ==de contrato== anual');
});

test('mark_SecondLanguage_Independent', async ({ page }) => {
  await open(page); await select(page, A); await pick(page, 1, '6 days');
  await btn(page, 1).click(); await rerender(page);
  expect(await copy(page, 'en', 'res.0')).toBe('Integration from ==6 days== to 5-10 minutes');
  expect(await copy(page, 'pt', 'res.0')).toBe(A_PT);
});

test('button_ElementSwitched_NeverWritesOtherText', async ({ page }) => {
  await open(page); await select(page, A); await pick(page, 0, 'de 6 dias');
  await select(page, B);
  await expect(btn(page, 0)).toBeDisabled();
  await btn(page, 0).evaluate((b) => { b.disabled = false; b.click(); });   // forced on: the click handler must read B now, not a result kept from A
  await rerender(page);
  expect(await sets(page)).toEqual([]);
});

test('undo_AfterElementSwitched_OtherTextUnchanged', async ({ page }) => {
  await markA(page);
  await select(page, B);
  await field(page, 0).focus();
  await page.keyboard.press('Control+z'); await rerender(page);
  await field(page, 0).blur(); await rerender(page);
  expect(await copy(page, 'pt', 'res.1')).toBe('Renovação ==de contrato== anual');
  expect(await copy(page, 'pt', 'res.0')).toBe(A_MARKED);
});

test('mark_MultiSelection_KeepsSelection', async ({ page }) => {
  await open(page); await select(page, A);
  await page.locator('#res li:nth-child(3) span[data-e]').click({ modifiers: ['Shift'] });
  await expect(page.locator('#edx-who')).toContainText('2 selecionados');
  await pick(page, 0, 'Integração');
  await btn(page, 0).click(); await rerender(page);
  await expect(page.locator('#edx-who')).toContainText('2 selecionados');
  expect(await sets(page)).toEqual([['res.0', 'pt', '==Integração== de 6 dias para 5-10 minutos']]);
});

test('render_WhilePhraseSelected_KeepsSelection', async ({ page }) => {
  await open(page); await select(page, A); await pick(page, 0, 'de 6 dias');
  await page.evaluate(() => window.veRender());
  await expect(btn(page, 0)).toBeEnabled();
  expect(await picked(page, 0)).toBe('de 6 dias');
});

test('mark_HtmlCharacters_ShownAsText', async ({ page }) => {
  await open(page); await select(page, C); await pick(page, 0, '<alta> &');
  await btn(page, 0).click(); await rerender(page);
  await expect(page.locator('#res li:nth-child(3) .hl')).toHaveText('<alta> &');
});

const undo = async (page) => { await page.keyboard.press('Control+z'); await rerender(page); };

test('undo_TwiceAfterTypingInOtherElement_FirstTextNeverArrives', async ({ page }) => {
  await markA(page);
  await select(page, B);
  await field(page, 0).focus();
  await page.keyboard.press('End'); await page.keyboard.type('x'); await rerender(page);
  await undo(page); await undo(page);
  await expect(field(page, 0)).toHaveValue('Renovação ==de contrato== anual');
  expect(await copy(page, 'pt', 'res.1')).toBe('Renovação ==de contrato== anual');
  expect(await copy(page, 'pt', 'res.0')).toBe(A_MARKED);
});

test('undo_AfterReturningToElement_TextNotDuplicated', async ({ page }) => {
  await markA(page);
  await select(page, B); await select(page, A);
  await field(page, 0).focus();
  await undo(page);
  await expect(field(page, 0)).toHaveValue(A_MARKED);
  expect(await copy(page, 'pt', 'res.0')).toBe(A_MARKED);
});

test('undo_AfterSwitchToUnboundText_Unchanged', async ({ page }) => {
  await markA(page);
  await select(page, PLAIN);
  await field(page, 0).focus();
  await undo(page);
  await expect(field(page, 0)).toHaveValue('Texto comum');
  await expect(page.locator(PLAIN)).toHaveText('Texto comum');
  expect(await copy(page, 'pt', 'res.0')).toBe(A_MARKED);
});

test('undo_TypingOverSelection_UndoesAndSaves', async ({ page }) => {
  await open(page); await select(page, A); await pick(page, 0, 'de 6 dias');
  await page.keyboard.type('X'); await rerender(page);
  expect(await copy(page, 'pt', 'res.0')).toBe('Integração X para 5-10 minutos');
  await undo(page);
  expect(await copy(page, 'pt', 'res.0')).toBe(A_PT);
});

test('undo_AfterClimbFromHighlight_TypingStillUndoes', async ({ page }) => {
  await open(page);
  await page.locator('#res li:nth-child(2) .hl').click();   // selects the span of the highlight, which the unmark climbs out of
  await expect(field(page, 0)).toHaveValue('Renovação ==de contrato== anual');
  await field(page, 0).focus();
  await page.keyboard.press('End'); await page.keyboard.type('x'); await rerender(page);
  await pick(page, 0, 'de contrato');
  await btn(page, 0).click(); await rerender(page);
  expect(await copy(page, 'pt', 'res.1')).toBe('Renovação de contrato anualx');
  await undo(page); await undo(page);
  expect(await copy(page, 'pt', 'res.1')).toBe('Renovação ==de contrato== anual');
  for (let i = 0; i < 2; i++) { await page.keyboard.press('Control+y'); await rerender(page); }
  expect(await copy(page, 'pt', 'res.1')).toBe('Renovação de contrato anualx');
});

const A_EN = 'Integration from 6 days to 5-10 minutes';
const swapLangs = (page) => page.evaluate(() => { window.veLangs = ['en', 'pt']; window.veRender(); });   // field 0 keeps focus and turns into the EN field
const force = (page, i) => btn(page, i).evaluate((b) => { b.disabled = false; b.click(); });

test('mark_LanguageSwappedUnderFocus_ClickNeverWritesOtherLanguage', async ({ page }) => {
  await open(page); await select(page, A); await pick(page, 0, 'de 6 dias');
  await swapLangs(page);
  await expect(field(page, 0)).toBeFocused();
  await force(page, 0); await rerender(page);
  expect(await copy(page, 'en', 'res.0')).toBe(A_EN);
  await expect(field(page, 0)).toHaveValue(A_EN);
});

test('blur_LanguageSwappedUnderFocus_NeverWritesOtherLanguage', async ({ page }) => {
  await open(page); await select(page, A);
  await field(page, 0).focus();
  await page.keyboard.press('End'); await page.keyboard.type('x'); await rerender(page);   // typed: leaving the field fires change
  await swapLangs(page);
  await field(page, 0).blur(); await rerender(page);
  expect(await copy(page, 'en', 'res.0')).toBe(A_EN);
  expect(await copy(page, 'pt', 'res.0')).toBe(A_PT + 'x');
});

test('button_ForcedOnUnmarkableText_NeverWrites', async ({ page }) => {
  await open(page); await select(page, NOTE); await pick(page, 0, 'sem destaque');
  await force(page, 0); await rerender(page);   // forced on: the click handler must ask marks again
  expect(await sets(page)).toEqual([]);
});
