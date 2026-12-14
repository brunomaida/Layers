import { test, expect } from '@playwright/test';

// Behaviour lock of the editor's global keys and of the key names shown in its hints (S10.4).
const KEY = 've.stale';
const P1 = '#lab > p:nth-child(1)';       // p.old
const P2 = '#lab > p:nth-child(2)';       // no class
const GRID = '#lab > div:nth-child(3)';   // div.grid, 3 items
const DEST = '#lab > div:nth-child(4)';   // div.dest, empty
const CELL1 = GRID + ' > span:nth-child(1)';
const CELL2 = GRID + ' > span:nth-child(2)';
const EMPTY = { v: 4 };
const FLEX = { v: 4, els: { b: { [GRID]: { display: 'flex' } } } };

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
async function select(page, css) {   // VE.rt.find: a key as the editor resolves it, also after a paste or a move adds placeholders
  await page.evaluate((s) => { const el = window.VE.rt.find(s); if (!el) throw new Error('no element for ' + s); window.veStale.select(el); }, css);
}

// every keydown that reaches document: stopImmediatePropagation on window capture keeps handled keys away
const probe = (page) => page.evaluate(() => { window.veSeen = []; document.addEventListener('keydown', (e) => window.veSeen.push([e.key, e.defaultPrevented])); });
const seen = (page) => page.evaluate(() => window.veSeen);
// which key the selection is on: nudge it, read the keys with translate, undo
async function selected(page) {
  await page.keyboard.press('ArrowRight'); await settle(page);
  const els = (await saved(page))?.els?.b || {};
  const k = Object.keys(els).filter((x) => els[x].translate);
  if (k.length) { await page.keyboard.press('Control+z'); await settle(page); }   // nothing moved: do not undo a real edit
  return k;
}

const press = async (page, key) => { await page.keyboard.press(key); await settle(page); };
const translate = async (page, k) => (await saved(page))?.els?.b?.[k]?.translate;
const openLayers = (page) => page.evaluate(() => { document.querySelector('#edx [data-sec="ly"]').open = true; });
const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
async function grab(page, to) {   // start a drag by the pink handle of the selection; to(start) = where the pointer goes
  const h = page.locator('#ccm-ov ccm-h[data-d="dd"]');
  await expect(h).toBeVisible();
  const from = await center(h);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const at = await to(from);
  await page.mouse.move(at.x, at.y, { steps: 8 });
  await expect(page.locator('html')).toHaveClass(/\bccm-dd\b/);
}

let errors;
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(e.message)); });
test.afterEach(() => { expect(errors).toEqual([]); });

test('keydown_BeforeFirstOpen_NoErrorNotPrevented', async ({ page }) => {
  await seed(page, EMPTY);
  await probe(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Delete');
  expect(await seen(page)).toEqual([['Escape', false], ['Delete', false]]);
});

test('history_CtrlYCtrlShiftZMetaZ_UndoRedo', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P1);
  await press(page, 'ArrowRight');
  expect(await translate(page, P1)).toBe('1px 0px');
  await press(page, 'Meta+z');
  expect(await translate(page, P1)).toBeUndefined();
  await press(page, 'Control+y');
  expect(await translate(page, P1)).toBe('1px 0px');
  await press(page, 'Control+z');
  expect(await translate(page, P1)).toBeUndefined();
  await press(page, 'Control+Shift+Z');
  expect(await translate(page, P1)).toBe('1px 0px');
});

test('nudge_ArrowAndShift_OneAndTenPx', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P1);
  await press(page, 'ArrowRight');
  expect(await translate(page, P1)).toBe('1px 0px');
  await press(page, 'Shift+ArrowRight');
  expect(await translate(page, P1)).toBe('11px 0px');
  await press(page, 'ArrowDown');
  expect(await translate(page, P1)).toBe('11px 1px');
  await press(page, 'ArrowLeft');
  expect(await translate(page, P1)).toBe('10px 1px');
  await press(page, 'Shift+ArrowUp');
  expect(await translate(page, P1)).toBe('10px -9px');
});

test('nudge_FocusInTree_Nothing', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P1);
  await openLayers(page);
  const row = page.locator('#edx-tree .lt-r').first();
  await row.focus();
  await expect(row).toBeFocused();
  await press(page, 'ArrowDown');
  await expect(row).not.toBeFocused();   // the key reached the tree
  expect(await page.evaluate(() => !!document.activeElement.closest('#edx-tree'))).toBe(true);
  expect(await translate(page, P1)).toBeUndefined();
});

test('menu_DeleteWhileOpen_Ignored', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P1);
  await page.locator(P1).click({ button: 'right', position: { x: 60, y: 8 } });
  await expect(page.locator('#edx-cm')).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(page.locator('#edx-cm')).toBeVisible();
  await expect(page.locator('#edx-cf')).toBeHidden();
  await page.keyboard.press('Escape');   // control: with the menu closed the same key asks
  await expect(page.locator('#edx-cm')).toBeHidden();
  await page.keyboard.press('Delete');
  await expect(page.locator('#edx-cf')).toBeVisible();
});

test('cutPaste_CtrlXCtrlV_Moves', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P2);
  await page.keyboard.press('Control+x');
  await select(page, DEST);
  await press(page, 'Control+v');
  const st = await saved(page);
  expect(Object.keys(st.mov.b)).toEqual([P2]);   // the original itself moved: a copy would be a [data-ccm-d] key
  expect(st.mov.b[P2].to).toBe(DEST);
  expect(st.dup?.b?.[P2]).toBeUndefined();
});

test('copyPasteDup_CtrlCCtrlVCtrlD_AddCopies', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P2);
  await page.keyboard.press('Control+c');
  await select(page, DEST);
  await press(page, 'Control+v');
  let st = await saved(page);
  expect(st.dup.b[P2]).toHaveLength(1);
  expect(Object.values(st.mov.b).map((m) => m.to)).toEqual([DEST]);
  expect(st.mov.b[P2]).toBeUndefined();   // the original stays
  await select(page, P1);
  await press(page, 'Control+d');
  st = await saved(page);
  expect(st.dup.b[P1]).toHaveLength(1);
});

test('paste_NothingCopied_NativeKept', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P1);
  await probe(page);
  await page.keyboard.press('Control+v');
  expect(await seen(page)).toContainEqual(['v', false]);
});

test('typing_FieldFocused_Untouched', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P1);
  await openLayers(page);
  await page.locator('#edx-q').focus();
  await expect(page.locator('#edx-q')).toBeFocused();
  await probe(page);
  await page.keyboard.press('Delete');
  await page.keyboard.press('l');
  expect(await seen(page)).toEqual([['Delete', false], ['l', false]]);
  await expect(page.locator('#edx-q')).toHaveValue('l');
  await expect(page.locator('#edx-cf')).toBeHidden();
  await expect(page.locator('#edx-3d')).toBeHidden();
});

test('x3_LAndArrows_OpenRotateClose', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P1);
  const v3 = page.locator('#edx-3d');
  await page.keyboard.press('Shift+L');
  await expect(v3).toBeHidden();
  await page.keyboard.press('l');
  await expect(v3).toBeVisible();
  const rot = () => page.locator('#edx-3d .x3-cam').evaluate((c) => ({ x: +/rotateX\((-?[\d.]+)deg\)/.exec(c.style.transform)[1], y: +/rotateY\((-?[\d.]+)deg\)/.exec(c.style.transform)[1] }));
  const before = await saved(page), a = await rot();
  await page.keyboard.press('ArrowLeft');
  expect(await rot()).toEqual({ x: a.x, y: a.y - 8 });
  await page.keyboard.press('ArrowUp');
  expect(await rot()).toEqual({ x: a.x + 8, y: a.y - 8 });
  await page.keyboard.press('ArrowRight');
  expect(await rot()).toEqual({ x: a.x + 8, y: a.y });
  await press(page, 'ArrowDown');
  expect(await rot()).toEqual({ x: a.x, y: a.y });
  expect(await saved(page)).toEqual(before);
  await page.keyboard.press('Shift+L');
  await expect(v3).toBeHidden();
  await page.keyboard.press('l');
  await expect(v3).toBeVisible();
  await page.keyboard.press('l');
  await expect(v3).toBeHidden();
});

test('search_Slash_FocusesQuery', async ({ page }) => {
  await open(page, EMPTY);
  const ly = page.locator('#edx [data-sec="ly"]'), q = page.locator('#edx-q');
  // the section closed and a query in the field, not focused: "/" has to open, focus and select
  await page.evaluate(() => { document.querySelector('#edx [data-sec="ly"]').open = false; document.querySelector('#edx-q').value = 'p'; });
  await expect(ly).not.toHaveAttribute('open');
  await expect(q).not.toBeFocused();
  await page.keyboard.press('/');
  await expect(ly).toHaveAttribute('open');
  await expect(q).toBeFocused();
  await expect(q).toHaveValue('p');   // the slash itself is not typed
  expect(await q.evaluate((i) => [i.selectionStart, i.selectionEnd])).toEqual([0, 1]);
});

test('walk_EnterTabShift_MovesSelection', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, GRID);
  await page.keyboard.press('Enter');
  expect(await selected(page)).toEqual([CELL1]);
  await page.keyboard.press('Tab');
  expect(await selected(page)).toEqual([CELL2]);
  await page.keyboard.press('Shift+Tab');
  expect(await selected(page)).toEqual([CELL1]);
  await page.keyboard.press('Shift+Enter');
  expect(await selected(page)).toEqual([GRID]);
});

test('walk_CtrlEnter_NotHandled', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, GRID);
  await probe(page);
  await page.keyboard.press('Control+Enter');
  expect(await seen(page)).toContainEqual(['Enter', false]);
  expect(await selected(page)).toEqual([GRID]);
});

test('order_AltKeys_Reorders', async ({ page }) => {
  await open(page, FLEX);
  await select(page, CELL2);
  // Home, Up and Left are checked from position 3, End, Down and Right from position 1: from there no other
  // order action gives the same result. The other presses only set up the position; absent = the original order
  const first = [2, 1, 3], last = [1, 3, 2];   // CELL2 at position 1 and 3
  for (const [key, order] of [['Alt+End', last], ['Alt+Home', first], ['Alt+End', last], ['Alt+ArrowUp', undefined], ['Alt+Home', first], ['Alt+ArrowDown', undefined], ['Alt+End', last], ['Alt+ArrowLeft', undefined], ['Alt+Home', first], ['Alt+ArrowRight', undefined]]) {
    await press(page, key);
    expect((await saved(page)).ord?.b?.[GRID]?.order, key).toEqual(order);
    expect(await translate(page, CELL2), key).toBeUndefined();
  }
});

test('remove_Backspace_AsksThenEscCloses', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P1);
  await page.keyboard.press('Backspace');
  await expect(page.locator('#edx-cf')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#edx-cf')).toBeHidden();
  expect(await selected(page)).toEqual([P1]);
  await page.keyboard.press('Escape');
  expect(await selected(page)).toEqual([]);
});

test('x3_EscWithSelection_ClosesOnly3d', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P1);
  await page.keyboard.press('l');
  await expect(page.locator('#edx-3d')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#edx-3d')).toBeHidden();
  expect(await selected(page)).toEqual([P1]);
});

test('ask_EscWhileTyping_Cancels', async ({ page }) => {
  await open(page, EMPTY);
  await page.click('#edx-ask');
  await select(page, CELL1);
  await page.click('#ccm-ov ccm-t [data-t="fs"][data-v="1"]');
  await expect(page.locator('#ccm-ov ccm-q')).toBeVisible();
  const before = await saved(page);
  await openLayers(page);
  await page.locator('#edx-q').focus();
  await expect(page.locator('#edx-q')).toBeFocused();
  await press(page, 'Escape');
  await expect(page.locator('#ccm-ov ccm-q')).toBeHidden();
  expect(await saved(page)).toEqual(before);
});

test('drag_DeleteIgnoredEscCancels', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, CELL1);
  const before = await saved(page);
  await grab(page, (from) => ({ x: from.x, y: from.y + 60 }));
  await probe(page);
  await page.keyboard.press('Delete');
  await expect(page.locator('#edx-cf')).toBeHidden();
  await page.keyboard.press('PageDown');
  expect(await seen(page)).toEqual([['Delete', false], ['PageDown', false]]);
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).not.toHaveClass(/\bccm-dd\b/);
  await page.mouse.up();
  await settle(page);
  expect(await saved(page)).toEqual(before);
  expect(await selected(page)).toEqual([CELL1]);
});

const KB_NOTE = 'Clique num elemento; Shift ou Ctrl + clique soma. Enter = primeiro filho, Shift+Enter = pai, Tab / Shift+Tab = vizinho, / = buscar nas camadas, L = camadas em 3D. Esc limpa, Delete remove (pede confirmação), Ctrl+Z / Ctrl+Y desfazem e refazem, Alt + setas trocam a ordem, setas deslocam (Shift = 10), Ctrl+D duplica, Ctrl+C / Ctrl+X / Ctrl+V copiam, recortam e colam (a cópia segue o layout de onde entra). Botão direito lista as camadas sob o cursor (L0 a Ln: clique seleciona qualquer uma; ↑ ↓ Enter, → abre as ações: posição, modelo de texto, isolar no 3D); Shift + botão direito abre posição e alinhamento do selecionado. Perguntar: na primeira edição de cada seleção, escolha só este ou todos iguais. Nos campos de número, ↑ ↓ mudam o valor; arrastar o rótulo para o lado também. Valor sem unidade vira px; vazio volta ao original. A roda do mouse sobre a página continua trocando de etapa; sobre o painel, rola o painel. Tudo é salvo sozinho.';

test('hints_AllSites_LiteralTexts', async ({ page }) => {
  await open(page, FLEX);
  await select(page, CELL1);
  const title = (sel, text) => expect(page.locator(sel)).toHaveAttribute('title', text);

  await title('#edx-undo', 'Desfazer (Ctrl+Z)');
  await title('#edx-redo', 'Refazer (Ctrl+Y)');
  await title('#edx-3d-b', 'Camadas em 3D (L)');
  await title('#edx [data-x="none"]', 'Limpar (Esc)');
  const del = page.locator('#edx [data-x="del"]');
  await expect(del).toHaveCount(2);
  for (const b of await del.all()) await expect(b).toHaveAttribute('title', 'Delete');
  for (const [v, t] of [['home', 'Alt+Home'], ['up', 'Alt+↑'], ['down', 'Alt+↓'], ['end', 'Alt+End']]) await title(`#edx [data-x="ord"][data-v="${v}"]`, t);
  await title('#edx [data-x="dup"]', 'Ctrl+D');
  await title('#edx [data-x="copy"]', 'Ctrl+C');
  await title('#edx [data-x="cut"]', 'Ctrl+X');
  await title('#edx [data-x="pin"]', 'Ctrl+V: dentro do selecionado se ele for um bloco, senão logo depois');
  await expect(page.locator('#edx-q')).toHaveAttribute('placeholder', 'Buscar elemento ou texto  ( / )');
  expect(await page.locator('#edx [data-sec="kb"] .edx-note').evaluate((n) => n.textContent)).toBe(KB_NOTE);
  await title('#ccm-ov ccm-h[data-d="dd"]', 'Arrastar para outro bloco ou etapa (Esc cancela)');
  await title('#ccm-ov ccm-t [data-t="par"]', 'Selecionar o bloco pai (Shift+Enter)');
  await title('#ccm-ov ccm-t [data-t="dup"]', 'Duplicar (Ctrl+D)');
  await title('#ccm-ov ccm-t [data-t="del"]', 'Remover (Delete; Ctrl+Z desfaz)');

  // the "remove this item" badge of the item under the pointer; its centre: the "+" badges cover both edges of a narrow cell
  const c2 = await center(page.locator(CELL2));
  await page.mouse.move(c2.x, c2.y);
  const rm = page.locator('#ccm-ov ccm-p[data-k="rm"]:visible');
  await expect(rm).toHaveAttribute('title', 'Remover este item (Ctrl+Z desfaz)');

  await page.click('#edx-ask');
  await page.click('#ccm-ov ccm-t [data-t="fs"][data-v="1"]');
  await title('#ccm-ov ccm-q button[data-q="x"]', 'Cancelar (Esc)');
  await page.keyboard.press('Escape');
  await expect(page.locator('#ccm-ov ccm-q')).toBeHidden();

  await page.keyboard.press('l');
  await expect(page.locator('#edx-3d .x3-x')).toBeVisible();
  expect(await page.locator('#edx-3d .x3-x').evaluate((n) => n.textContent)).toBe('Fechar · Esc');
  await page.keyboard.press('Escape');
  await expect(page.locator('#edx-3d')).toBeHidden();

  await grab(page, () => center(page.locator('#edx')));
  await expect(page.locator('#ccm-ov ccm-z')).toHaveText('Aqui não: solte dentro de um bloco (Esc cancela)');
  await page.keyboard.press('Escape');
  await page.mouse.up();
});

// Event, not KeyboardEvent: a KeyboardEvent defaults to key ''
test('keydown_NoKey_IgnoredNoError', async ({ page }) => {
  await open(page, EMPTY);
  await select(page, P1);
  await page.evaluate(() => document.body.dispatchEvent(new Event('keydown', { bubbles: true })));
  await settle(page);
  expect(errors).toEqual([]);
});

test('keydown_PaneDetached_NoError', async ({ page }) => {
  await open(page, EMPTY);   // nothing selected: no other code reads the pane on its own
  await page.evaluate(() => document.getElementById('edx').remove());
  await settle(page);   // control: the idle placement tick runs without the pane
  expect(errors).toEqual([]);
  await press(page, 'q');   // no action, but every key builds the context
  expect(errors).toEqual([]);
});
