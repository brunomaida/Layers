---
title: "S10.8 · Destaque de um trecho de texto: plano de implementação"
type: plan
solution: Layers
status: approved
created: 2026-12-07
---

# S10.8 · Destaque de um trecho de texto: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

Um botão sob cada campo de texto do painel do `ve/` grava ou tira `==trecho==` em volta da seleção, só nos textos em que o host desenha a marca.

## Context

Spec aprovada: `docs/superpowers/specs/2026-12-07-s10-8-estilo-trecho-design.md` (autoridade). Issue: #104.

Reuses: o hook `text` do adaptador; `txFill`, `onField`, `TXB` e `select(el, add, keepFocus)` em `ve/ve-editor.js`; o padrão do `VE.keys` (puro, antes de `if (!VE.rt) return;`).
ADRs: 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`.
Out of scope: `ve-runtime.js`, formato salvo, `VE.keys`, atalho de teclado, seleção na página, repositório bm.

**Goal:** destacar um trecho sem digitar a marca.
**Architecture:** função pura `VE.mark` decide e transforma; o painel só mostra o botão e insere no campo; o host grava e desenha.
**Tech Stack:** JS ES2020 sem módulos; Vitest (`ve/test`); Playwright (`ve/e2e`, porta 5181).
**Spec:** `docs/superpowers/specs/2026-12-07-s10-8-estilo-trecho-design.md`

## Design: Architecture & Flows

O editor ganha uma função pura e um botão; o host diz onde a marca vale.

```
┌────────────────── ve-editor.js ──────────────────┐   ┌── adaptador do host ──┐
│ VE.mark(valor, ini, fim)          [NOVO, puro]   │   │ text.get / text.set   │
│        ▲                                         │   │ text.marks(el) [NOVO] │
│ campo PT/EN + botão [NOVO] ── input ─▶ onField ──┼──▶│                       │
└──────────────────────────────────────────────────┘   └───────────┬───────────┘
                                                                   ▼ re-renderiza
                                                     ==x== vira <span class="hl">
```

### Mockup: painel "Texto"

```
┌ ▾ Texto ─────────────────────────────────────┐
│ Texto PT (na tela)                           │
│ ┌──────────────────────────────────────────┐ │
│ │ Integração [de 6 dias] para 5-10 minutos │ │
│ └──────────────────────────────────────────┘ │
│ [ Destacar trecho ]                 <-- NOVO │
│ Texto EN (outro idioma)                      │
│ ┌──────────────────────────────────────────┐ │
│ │ Integration ==from 6 days== to 5-10 min  │ │
│ └──────────────────────────────────────────┘ │
│ [ Tirar destaque ]                  <-- NOVO │
└──────────────────────────────────────────────┘
```

## Global Constraints

- Trabalhe no worktree `C:\Development\Layers-s10-8`, branch `feature/261207-0-s10-8-estilo-trecho`. Nada em `C:\Development\Layers`.
- Só `ve/`, `docs/` e `changelog.d/`. `ve/ve-runtime.js`, `ve/ve-state.schema.json` e a tabela do `VE.keys` não mudam.
- Os E2E existentes (`ve-keys`, `ve-review`, `ve-smoke`, `ve-stale`) passam sem edição.
- Textos literais: "Destacar trecho", "Tirar destaque", "Destaque: selecione um trecho sem o sinal = e sem cortar outro destaque.".
- Marca: `/==([^=\s](?:[^=]*[^=\s])?)==/g`.
- Antes de qualquer E2E, a porta 5181 precisa estar livre: o `reuseExistingServer` serviria outro checkout sem avisar.
- Commit gate: `npm test` e `npx vitest run --config ve/vitest.config.js`.
- Nomes de teste `Metodo_Cenario_Esperado`; comentários e commits em EN; sem trailer de atribuição; sem push.

## Review Focus

- Dois ou mais elementos selecionados: o botão marca só o texto mostrado e a seleção continua (Task 2).
- O host re-renderiza com um trecho selecionado no campo: seleção e botão sobrevivem (Task 2).
- Botão acionado pelo teclado (Tab, Enter): grava o mesmo que o clique (Task 2).
- Texto com emoji antes do trecho: os índices continuam certos (Task 1).
- Trecho com `<` ou `&`: a página mostra o caractere, sem virar HTML (Task 2).

## Antes da Task 1 (controlador)

Gravar este plano em `docs/superpowers/plans/2026-12-07-s10-8-estilo-trecho.md` (frontmatter `type: plan`, `solution: Layers`, `status: approved`), pôr o link na coluna `plan` da linha S10.8 de `docs/roadmap.md`, regenerar o tracker e commitar `docs(S10.8): add the implementation plan (#104)`.

### Task 1: Função pura `VE.mark`

**Files:**
- Modify: `ve/ve-editor.js` (logo antes de `if (!VE.rt) return;`, depois do `VE.keys`)
- Test: `ve/test/ve-mark.test.js` (novo)

**Interfaces:**
- Produces: `VE.mark(value: string, start: number, end: number) → null | { op: 'add' | 'remove', value: string, start: number, end: number }`; `start` e `end` do resultado delimitam o trecho sem os `==`.

- [ ] **Step 1: Instalar dependências no worktree** (não há `node_modules`)

Run: `npm ci` na raiz do worktree. Expected: exit 0.

- [ ] **Step 2: Escrever os testes**

```js
import { describe, it, expect, beforeAll } from 'vitest';

let mark;
beforeAll(async () => {
  await import('../ve-runtime.js'); await import('../ve-editor.js');
  mark = globalThis.VE.mark;
});

const on = (v, phrase) => { const a = v.indexOf(phrase); return mark(v, a, a + phrase.length); };
const add = (value, start, end) => ({ op: 'add', value, start, end });
const rem = (value, start, end) => ({ op: 'remove', value, start, end });
const shown = (v) => v.replace(/==([^=\s](?:[^=]*[^=\s])?)==/g, '$1');

describe('VE.mark', () => {
  it('mark_Phrase_Wraps', () => expect(on('a de 6 dias b', 'de 6 dias')).toEqual(add('a ==de 6 dias== b', 4, 13)));
  it('mark_SpacesAtEnds_StayOutside', () => expect(on('a dias b', ' dias ')).toEqual(add('a ==dias== b', 4, 8)));
  it('mark_WholeTextAndNewline_Wraps', () => { expect(mark('ab', 0, 2)).toEqual(add('==ab==', 2, 4)); expect(mark('a\nb', 0, 3)).toEqual(add('==a\nb==', 2, 5)); });
  it('mark_NbspAndTabAtEnds_StayOutside', () => { const nb = String.fromCharCode(160); expect(mark(nb + 'a' + String.fromCharCode(9), 0, 3)).toEqual(add(nb + '==a==' + String.fromCharCode(9), 3, 4)); });
  it('mark_EmojiBefore_IndicesHold', () => expect(on('😀 alvo', 'alvo')).toEqual(add('😀 ==alvo==', 5, 9)));
  it('mark_InsideOrOnMarks_Removes', () => {
    for (const p of ['b', '==abc==', '==', 'abc']) expect(on('x ==abc== y', p)).toEqual(rem('x abc y', 2, 5));
  });
  it('mark_TwoMarks_RemovesTheOneSelected', () => expect(mark('==a== ==b==', 2, 3)).toEqual(rem('a ==b==', 0, 1)));
  it('mark_EmptyCaretOrSpaces_Null', () => { expect(mark('==abc==', 3, 3)).toBeNull(); expect(mark('a   b', 1, 4)).toBeNull(); expect(mark('', 0, 0)).toBeNull(); });
  it('mark_EqualsInsideCrossingOrContaining_Null', () => {
    expect(on('a=b', 'a=b')).toBeNull();
    expect(on('==abc== def', 'c== d')).toBeNull();
    expect(on('x ==abc== y', 'x ==abc== y')).toBeNull();
  });
  it('mark_NextToMarkOrStraySign_Wraps', () => {
    expect(on('==a==b', 'b')).toEqual(add('==a====b==', 7, 8));
    expect(on('a=b', 'b')).toEqual(add('a===b==', 4, 5));
    expect(on('a==b c', 'c')).toEqual(add('a==b ==c==', 7, 8));
  });
  it('mark_AllShortTexts_VisibleTextKeptAndReversible', () => {
    let all = [''], q = [''];
    for (let n = 1; n <= 8; n++) { q = q.flatMap((s) => ['a', ' ', '='].map((c) => s + c)); all.push(...q); }
    const bad = [];
    for (const v of all) for (let a = 0; a <= v.length; a++) for (let b = a; b <= v.length; b++) {
      const r = mark(v, a, b); if (!r) continue;
      const back = mark(r.value, r.start, r.end);
      if (shown(r.value) !== shown(v) || !back || back.op === r.op || back.value !== v) bad.push([v, a, b]);
      if (bad.length > 20) break;
    }
    expect(bad).toEqual([]);
  });
});
```

- [ ] **Step 3: Ver falhar**

Run: `npx vitest run --config ve/vitest.config.js ve-mark`. Expected: FAIL (`mark is not a function`).

- [ ] **Step 4: Implementar**

```js
  // ---------- VE.mark: wrap or unwrap ==phrase== around a selection of a bound text, pure; the host renders the mark ----------
  VE.mark = (value, start, end) => {
    const marks = (v) => [...v.matchAll(/==([^=\s](?:[^=]*[^=\s])?)==/g)];
    while (start < end && /\s/.test(value[start])) start++;
    while (end > start && /\s/.test(value[end - 1])) end--;
    if (start >= end) return null;
    const was = marks(value), m = was.find((x) => start >= x.index && end <= x.index + x[0].length);
    if (m) return { op: 'remove', value: value.slice(0, m.index) + m[1] + value.slice(m.index + m[0].length), start: m.index, end: m.index + m[1].length };
    const next = value.slice(0, start) + '==' + value.slice(start, end) + '==' + value.slice(end), now = marks(next);   // valid only if the page would render exactly one mark more, over the selection
    return now.length === was.length + 1 && now.some((x) => x.index === start && x.index + x[0].length === end + 4) ? { op: 'add', value: next, start: start + 2, end: end + 2 } : null;
  };
```

- [ ] **Step 5: Ver passar**

Run: `npx vitest run --config ve/vitest.config.js` e `npm test`. Expected: PASS nos dois.

- [ ] **Step 6: Commit**

```bash
git add ve/ve-editor.js ve/test/ve-mark.test.js
git commit -m "feat(ve): add the pure phrase mark function (S10.8 Task 1)"
```

### Task 2: Botão no painel, hook `text.marks` e E2E

**Files:**
- Create: `ve/fixtures/mark.html`, `ve/fixtures/mark-adapter.js`, `ve/e2e/ve-mark.spec.js`
- Modify: `ve/ve-editor.js` (HTML do `build()`, listeners do painel, `onBtn`, `txFill`), `ve/ve-editor.css`

**Interfaces:**
- Consumes: `VE.mark` da Task 1.
- Produces: hook opcional `text.marks(el) → boolean`; botões `#edx [data-x="mark"][data-v="0|1"]`.

- [ ] **Step 1: Fixture que imita o adaptador do bm**

`ve/fixtures/mark.html`: como `fixtures/stale.html` (mesmo `<head>`, CSS `ve-editor.css` e ordem dos scripts, terminando em `mark-adapter.js`), com `.hl { color: #b00; text-decoration: underline; }` e este corpo:

```html
<main id="page">
  <section id="exp"><h2>Experiência</h2><ul id="res"></ul><p id="note"></p><p class="plain">Texto comum</p></section>
</main>
```

`ve/fixtures/mark-adapter.js`:

```js
/* Test host for the phrase mark: bound texts, kept in memory, rendered like the bm site (debounced re-render, ==phrase== as a span). */
(function () {
  'use strict';
  const SC = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
  const COPY = {
    pt: { 'res.0': 'Integração de 6 dias para 5-10 minutos', 'res.1': 'Renovação ==de contrato== anual', 'res.2': 'Meta <alta> & ritmo', note: 'Nota sem destaque' },
    en: { 'res.0': 'Integration from 6 days to 5-10 minutes', 'res.1': 'Yearly ==contract renewal==', 'res.2': 'High <goal> & pace', note: 'Plain note' }
  };
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const hl = (s) => esc(s).replace(/==([^=\s](?:[^=]*[^=\s])?)==/g, '<span class="hl">$1</span>');
  const path = (el) => { const n = el.closest('[data-e]'); return n ? n.getAttribute('data-e') : null; };
  const subs = [];
  let t = 0;
  function render() {
    document.getElementById('res').innerHTML = [0, 1, 2].map((i) => `<li><span data-e="res.${i}">${hl(COPY.pt['res.' + i])}</span></li>`).join('');
    document.getElementById('note').innerHTML = `<span data-e="note">${esc(COPY.pt.note)}</span>`;
    subs.forEach((f) => f());
  }
  window.veCopy = COPY; window.veSets = []; window.veRender = render;
  render();
  VE.apply(null, { scopes: SC });
  window.veMark = VE.mount({
    root: '#page', pages: '#page > section', scopes: SC,
    text: {
      get: (el, l) => { const p = path(el); return p ? COPY[l][p] : null; },
      set: (el, v, l) => {
        const p = path(el); if (!p) return;
        COPY[l][p] = v.replace(/\s+/g, ' ').trim(); window.veSets.push([p, l, COPY[l][p]]);
        clearTimeout(t); t = setTimeout(render, 250);
      },
      langs: () => ['pt', 'en'],
      marks: (el) => /^res\.\d+$/.test(path(el) || '')
    },
    store: { load: () => Promise.resolve(null), save: () => Promise.resolve() },
    onRender: (cb) => { subs.push(cb); },
    canEdit: () => Promise.resolve(true)
  });
})();
```

- [ ] **Step 2: Escrever o E2E**

`ve/e2e/ve-mark.spec.js`:

```js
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
```

Um seletor ou texto que não bata com a fixture se corrige no teste; o que o teste afirma sobre o texto gravado não muda.

- [ ] **Step 3: Ver falhar**

Run: `npx playwright test --config ve/playwright.config.js ve-mark --max-failures=1`. Expected: FAIL (botão inexistente).

- [ ] **Step 4: Implementar o botão**

No HTML do `build()`, logo depois de `#edx-t0` e de `#edx-t1`, respectivamente (com `data-v` e id `0` e `1`):

```html
<div class="edx-row edx-mk" id="edx-mk0-r" hidden><button type="button" class="edx-b" data-x="mark" data-v="0">Destacar trecho</button></div>
```

Em `ve/ve-editor.css`, junto de `.edx-row`:

```css
.edx-mk[hidden] { display: none; }
```

Em `ve/ve-editor.js`, junto de `txFill`:

```js
    function mkSync() {   // the two mark buttons follow their field: shown only where the host renders the mark
      const T = A.text;
      [0, 1].forEach((i) => {
        const b = TXB[i], row = $('#edx-mk' + i + '-r'), can = !!(b && b.bind && T.marks && T.marks(b.bind)); row.hidden = !can; if (!can) return;
        const ta = $('#edx-t' + i), r = VE.mark(ta.value, ta.selectionStart, ta.selectionEnd), bt = row.firstElementChild;
        const label = r && r.op === 'remove' ? 'Tirar destaque' : 'Destacar trecho';
        bt.disabled = !r; if (bt.textContent !== label) bt.textContent = label;   // a new text node would wake the runtime's observer on every selectionchange
      });
    }
    function mkClick(i) {   // everything is read here, at click time: nothing kept from the selection can reach another element's text
      const ta = $('#edx-t' + i), b = TXB[i], r = b && b.bind && VE.mark(ta.value, ta.selectionStart, ta.selectionEnd); if (!r) return;
      if (sel.length === 1) {   // a click on a highlight selects its span, which removing the mark deletes: move up to the whole text
        const T = A.text, L = T.langs ? T.langs() : [null];
        let el = b.bind;
        while (el.parentElement && T.marks(el.parentElement) && L.every((l) => T.get(el.parentElement, l) === T.get(b.bind, l))) el = el.parentElement;
        if (el !== b.bind) select(el, false, true);
      }
      ta.focus(); ta.select();
      if (D.execCommand('insertText', false, r.value)) ta.setSelectionRange(r.start, r.end);   // fires input (onField sets the text) and keeps the field's Ctrl+Z
      mkSync();
    }
```

Ligações:

- Em `txFill`, no fim: chamar `mkSync()`; e acrescentar à nota, quando `bound && T.marks && T.marks(el)`, o texto `' Destaque: selecione um trecho sem o sinal = e sem cortar outro destaque.'`.
- Em `onBtn`: `else if (x === 'mark') mkClick(+v);`.
- No listener `input` do painel, depois de `onField(e)` quando `t.dataset.tx`: `mkSync()`.
- No `build()`, junto dos listeners do painel:

```js
      pane.addEventListener('mousedown', (e) => { if (e.target.closest('[data-x="mark"]')) e.preventDefault(); });   // the field keeps focus and selection
      D.addEventListener('selectionchange', () => { const a = D.activeElement; if (on && a && (a.id === 'edx-t0' || a.id === 'edx-t1')) mkSync(); });
```

- [ ] **Step 5: Ver passar, e tratar o Ctrl+Z entre elementos se falhar**

Run: `npx playwright test --config ve/playwright.config.js ve-mark`. Expected: PASS.

Só se `undo_AfterElementSwitched_OtherTextUnchanged` falhar: no listener `input` do painel, antes de `onField`, quando `t.dataset.tx`, `e.inputType` começa com `history` e `keyOf(TXB[i].bind) + '|' + TXB[i].lang` difere do guardado na última escrita (em `onField`), restaurar `t.value = A.text.get(TXB[i].bind, TXB[i].lang)` e sair. Compare a chave, nunca o nó: o host recria os nós a cada re-render. Relatar no report qual dos dois caminhos valeu.

- [ ] **Step 6: Suítes inteiras**

Run: `npm test`, `npx vitest run --config ve/vitest.config.js`, `npx playwright test --config ve/playwright.config.js`. Expected: PASS nas três.

- [ ] **Step 7: Commit**

```bash
git add ve/ve-editor.js ve/ve-editor.css ve/fixtures/mark.html ve/fixtures/mark-adapter.js ve/e2e/ve-mark.spec.js
git commit -m "feat(ve): mark a selected phrase from the text field (S10.8 Task 2)"
```

### Task 3: Adaptador do bm, documentação e changelog

**Files:**
- Modify: `ve/adapters/bm-site.js`, `ve/README.md`, `ve/ve-editor.js` (só o cabeçalho)
- Create: `changelog.d/feature-261207-0-s10-8-estilo-trecho.md`

**Interfaces:**
- Consumes: `VE.mark` (Task 1), `text.marks` (Task 2).

- [ ] **Step 1: Adaptador**

Em `ve/adapters/bm-site.js`, dentro de `text`, depois de `set`:

```js
        marks: (el) => /^exp\.stops\.[^.]+\.res\.\d+$/.test(veKey(el) || ''),   // the only copy texts the page renders ==phrase== in
```

- [ ] **Step 2: Docs**

- Cabeçalho de `ve-editor.js`: acrescentar `marks: (el) => boolean` à linha do `text` (opcional: a página desenha `==phrase==` neste texto vinculado) e um bloco `VE.mark (pure…)` com a assinatura e o formato do retorno.
- `ve/README.md`: na linha de `ve-editor.js` da tabela de arquivos, citar `VE.mark`; na tabela, uma linha para `fixtures/mark.html`, `fixtures/mark-adapter.js`; junto de "Textos do site", um item dizendo que `text.marks` liga o botão "Destacar trecho", que grava `==trecho==`, e que a página é quem desenha.

- [ ] **Step 3: Changelog**

```markdown
---
adr: none
---

### Added
- Editor do `ve/`: botão "Destacar trecho" sob o campo de texto grava `==trecho==` em volta da seleção (ou tira), nos textos em que o adaptador declara `text.marks`. (#104)

### Perf
- estimated — uma passada de expressão regular sobre um texto curto a cada mudança de seleção no campo; o runtime dos visitantes não muda.
```

- [ ] **Step 4: Commit gate e commit**

Run: `npm test` e `npx vitest run --config ve/vitest.config.js`. Expected: PASS.

```bash
git add ve/adapters/bm-site.js ve/README.md ve/ve-editor.js changelog.d/feature-261207-0-s10-8-estilo-trecho.md
git commit -m "docs(ve): document the phrase mark (S10.8 Task 3)"
```

- [ ] **Step 5: Gates finais** (executor, porta 5181 livre)

Run: `npm test`; `npx vitest run --config ve/vitest.config.js`; `npx playwright test --config ve/playwright.config.js --repeat-each=3`. Expected: exit 0 nos três.

## Verificação

Os três comandos do Task 3 Step 5, mais a revisão final da branch.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1, 2, 3 | gen | Standard | Workhorse | função, UI, testes e docs |
| 3. Step 5, rodar as suítes | gen | Mechanical | Executor | rodar comandos e resumir; o chamador confere formato e `exit_code` |
| 1, 2, 3. Revisão por task | review | Architectural | Architect | verifier ≥ generator |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — already tracked in #104.

> [!DECISION] phase-intake
> Classification: **meso** `S10.8` under **S10 Editor visual embutível**, target **Unreleased**.
> Current tree: S10 › S10.1, S10.2, S10.3, S10.4, S10.7 (done) · **S10.8 (in-progress)** · S10.5, S10.6 (registered).
> Fork of an existing row? **No** (linha já registrada).
> - **Option A**: uma leaf, uma branch (recomendada)

> [!DECISION] execution
> Method: **Subagent-driven**.
