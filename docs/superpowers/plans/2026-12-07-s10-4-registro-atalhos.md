---
title: "Plano S10.4 — Registro único de ações e atalhos"
type: plan
solution: Layers
status: approved
created: 2026-12-07
---

# S10.4 · Registro único de ações e atalhos: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

Cria `VE.keys` em `ve/ve-editor.js`, liga o `keydown` global a ele e tira dele os nomes de tecla das dicas. Comportamento e textos não mudam.

## Context

**Spec:** [design](../specs/2026-12-07-s10-4-registro-atalhos-design.md) · Issue #103 · branch `refactor/261207-0-s10-4-registro-atalhos` (já criada, leaf `in-progress`).

**Tech Stack:** JS ES2020 sem módulos nem dependência; Vitest (`ve/test`); Playwright (`ve/e2e`, porta 5181).

Reuses: padrão do `VE.review`; helpers de `ve/e2e/ve-stale.spec.js` (`open`, `select`, `saved`, `settle`); `fixtures/stale.html`.
ADRs ([registro](../../architecture-decisions.md)): 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`.
Out of scope: teclas configuráveis, cadeia `data-x` do `onBtn`, handlers locais, cliques com modificador, mensagens de status, `lib/layers-core.js`.

## Design: Architecture & Flows

```
┌──────────────────────────────── ve-editor.js ────────────────────────────────┐
│ VE.keys  [NOVO, puro]                    VE.mount  [EDIT]                    │
│  BIND · resolve(evento, ctx) ◀─────────── keydown + keyCtx(alvo)             │
│         └── entrada | null ─────────────▶ stop(e); RUN[id](arg, e)           │
│  hint(id) ──────────────────────────────▶ title · rótulo · painel "Atalhos"  │
└──────────────────────────────────────────────────────────────────────────────┘
```

A tela não muda; não há mockup novo além do que está na spec.

## Global Constraints

- Só `ve/` e docs. Nada na raiz do app (`index.html`, `lib/`, `test/`, `e2e/`, configs). Exceção: `changelog.d/` e `docs/`.
- Nenhum comportamento nem texto visível muda. Um teste da Task 1 que precise ser editado nas Tasks 3 ou 4 é regressão. Única diferença, intencional: um `keydown` sem `key` fora de um campo hoje lança `TypeError`; passa a ser ignorado.
- Sem arquivo novo de código para os hosts; sem dependência; ES2020 sem módulos.
- Comentários e commits em EN; nomes de teste `Metodo_Cenario_Esperado`.
- Commits com `(S10.4 Task N)` no assunto. **Nunca** `Co-Authored-By` nem `Claude-Session`.
- Gate de commit, da raiz do repo: `npm test` e `npx vitest run --config ve/vitest.config.js`.
- Não incluir no commit `e2e/menu-visual.spec.js-snapshots/` nem `layers-finall-localcopy.zip`.
- Desvio da spec: `ve/docs/briefing.md` é o pedido original citado; não é editado. Só `comparacao-layers-ve.md` muda de "pendente".

## Review Focus

- AltGr (Ctrl+Alt) e Meta no macOS: mesmas ações de hoje (Task 2, casos literais).
- Ctrl+V sem nada copiado: a colagem nativa continua (Tasks 1 e 2).
- Tecla antes da primeira abertura do editor: nenhum erro na página (Task 1).
- `keydown` sem `key` (autofill): `resolve` devolve `null` (Task 2).
- Delete durante o arraste: não remove (Tasks 1 e 2).

## Critical Files

| Arquivo | Papel |
|---|---|
| `ve/ve-editor.js` | `VE.keys` antes do guarda `if (!VE.rt) return;` (~`:268`); listener `~:2290-2317`; dicas |
| `ve/test/ve-keys.test.js` | casos literais permanentes |
| `ve/test/ve-keys-oracle.test.js` | temporário: Task 2 cria, Task 3 apaga |
| `ve/e2e/ve-keys.spec.js` | caracterização |

### Task 1: Characterize today's keys and texts

**Files:**
- Create: `ve/e2e/ve-keys.spec.js`

**Interfaces:**
- Produces: a suite that passes on the unchanged editor and must pass unedited after Tasks 3 and 4.

- [ ] **Step 1: Write the helpers.** Copy `KEY`, `P1`, `P2`, `GRID`, `DEST`, `CELL1`, `CELL2`, `seed`, `openEditor`, `open`, `saved`, `settle`, `select` from `ve-stale.spec.js`. Add:

```js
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
```

- [ ] **Step 2: Write the key tests.** `EMPTY = { v: 4 }`. Collect `pageerror` in every test and assert none.

| Test | Steps and assertions |
|---|---|
| `keydown_BeforeFirstOpen_NoErrorNotPrevented` | `seed`, `probe`, press `Escape`, `Delete` → `seen` has both with `false`; no errors |
| `history_CtrlYCtrlShiftZMetaZ_UndoRedo` | select `P1`, `ArrowRight`; `Meta+z` → no `translate`; `Control+y` → back; `Control+z` then `Control+Shift+Z` → back |
| `nudge_ArrowAndShift_OneAndTenPx` | select `P1`; `ArrowRight` → `translate` of 1 px on x; `Shift+ArrowRight` → 11 px (assert the literal string `saved` holds today) |
| `nudge_FocusInTree_Nothing` | select `P1`, open section `ly`, focus a `#edx-tree .lt-r`, `ArrowDown` → `saved()?.els?.b?.[P1]?.translate` stays absent |
| `menu_DeleteWhileOpen_Ignored` | select `P1`, right-click it → `#edx-cm` visible; `Delete` → `#edx-cf` stays hidden |
| `cutPaste_CtrlXCtrlV_Moves` | select `P2`, `Control+x`, select `DEST`, `Control+v` → `Object.keys(mov.b)` has length 1 |
| `paste_NothingCopied_NativeKept` | select `P1`, `probe`, `Control+v` → `seen` contains `['v', false]` |
| `typing_FieldFocused_Untouched` | select `P1`, focus `#edx-q`, `probe`, press `Delete`, `l` → both reach `document` with `false`; `#edx-cf` hidden; `#edx-3d` not visible |
| `x3_LAndArrows_OpenRotateClose` | select `P1`; `Shift+L` → `#edx-3d` not visible; `l` → visible; read the `transform` of `#edx-3d .x3-cam`; `ArrowLeft` → its `rotateY` is 8 lower; `ArrowUp` → its `rotateX` is 8 higher; `saved` unchanged; `Shift+L` → hidden |
| `search_Slash_FocusesQuery` | press `/` → `#edx-q` focused |
| `walk_EnterTabShift_MovesSelection` | select `GRID`; `Enter` → `selected` = `[CELL1]`; `Tab` → `[CELL2]`; `Shift+Tab` → `[CELL1]`; `Shift+Enter` → `[GRID]` |
| `walk_CtrlEnter_NotHandled` | select `GRID`, `probe`, `Control+Enter` → `['Enter', false]` |
| `order_AltKeys_Reorders` | open `{ v: 4, els: { b: { [GRID]: { display: 'flex' } } } }`, select `CELL2`; `Alt+Home`, `Alt+End`, `Alt+ArrowUp`, `Alt+ArrowDown`, `Alt+ArrowLeft`, each followed by `settle` → assert `ord.b[GRID]?.order` equals the value observed today (absent = original order) |
| `remove_Backspace_AsksThenEscCloses` | select `P1`, `Backspace` → `#edx-cf` visible; `Escape` → hidden, selection kept (`selected` = `[P1]`); `Escape` → `selected` = `[]` |
| `x3_EscWithSelection_ClosesOnly3d` | select `P1`, `l`, `Escape` → 3D hidden, `selected` = `[P1]` |
| `ask_EscWhileTyping_Cancels` | click `#edx-ask`, select `CELL1`, click `#ccm-ov ccm-t [data-t="fs"][data-v="1"]` → `#ccm-ov ccm-q` visible; focus `#edx-q`; `Escape` → hidden, `saved` unchanged |
| `drag_DeleteIgnoredEscCancels` | select `CELL1` (never `P1`/`P2`: their `dd` handle sits under the panel), mouse down on the center of `#ccm-ov ccm-h[data-d="dd"]`, move 60 px down in steps; `probe`; `Delete` → `#edx-cf` hidden; `PageDown` → reaches `document` with `false`; `Escape` → `html` loses class `ccm-dd`; mouse up → `saved` unchanged |

- [ ] **Step 3: Write `hints_AllSites_LiteralTexts`.** Open `{ v: 4, els: { b: { [GRID]: { display: 'flex' } } } }` (a `block` grid is no structure: no `rm` badge), select `CELL1`, and assert these exact strings (copy any long one from the live DOM; never from `VE.keys`):

| Locator | Expected |
|---|---|
| `#edx-undo` / `#edx-redo` title | `Desfazer (Ctrl+Z)` / `Refazer (Ctrl+Y)` |
| `#edx-3d-b` title | `Camadas em 3D (L)` |
| `#edx [data-x="none"]` title | `Esc` |
| every `#edx [data-x="del"]` title | `Delete` |
| `#edx [data-x="ord"][data-v="home"\|"up"\|"down"\|"end"]` title | `Alt+Home`, `Alt+↑`, `Alt+↓`, `Alt+End` |
| `#edx [data-x="dup"\|"copy"\|"cut"]` title | `Ctrl+D`, `Ctrl+C`, `Ctrl+X` |
| `#edx [data-x="pin"]` title | `Ctrl+V: dentro do selecionado se ele for um bloco, senão logo depois` |
| `#edx-q` placeholder | `Buscar elemento ou texto  ( / )` (dois espaços) |
| `#edx [data-sec="kb"] .edx-note` textContent | o parágrafo inteiro, literal |
| `#ccm-ov ccm-h[data-d="dd"]` title | o literal atual, que contém `(Esc cancela)` |
| `#ccm-ov ccm-t [data-t="par"\|"dup"\|"del"]` title | `Selecionar o bloco pai (Shift+Enter)`, `Duplicar (Ctrl+D)`, `Remover (Delete; Ctrl+Z desfaz)` |
| `#ccm-ov ccm-q button[data-q="x"]` title (modo Perguntar) | `Cancelar (Esc)` |
| `#edx-3d .x3-x` text (3D aberto) | `Fechar · Esc` |
| `#ccm-ov ccm-p[data-k="rm"]` title (com `CELL1` selecionado, mouse sobre `CELL2`) | `Remover este item (Ctrl+Z desfaz)` |
| `#ccm-ov ccm-z` text (durante o arraste `dd`, ponteiro no centro de `#edx`) | `Aqui não: solte dentro de um bloco (Esc cancela)` |

- [ ] **Step 4: Run on the unchanged editor.** `npx playwright test --config ve/playwright.config.js ve-keys --repeat-each=3` → all pass. A failure means the test is wrong: fix the test, never `ve-editor.js`. `git diff --stat ve/ve-editor.js` is empty.
- [ ] **Step 5: Commit** `test(ve): characterize editor shortcuts and hint texts (S10.4 Task 1)`

### Task 2: Pure `VE.keys` table and resolver

**Files:**
- Modify: `ve/ve-editor.js` (after the `VE.review` IIFE, before `if (!VE.rt) return;`)
- Create: `ve/test/ve-keys.test.js`, `ve/test/ve-keys-oracle.test.js`

**Interfaces:**
- Produces: `VE.keys = { BIND, resolve(e, ctx) → entry | null, hint(id) → string }`. `entry = { id, key, ctrl?, alt?, shift?, need?, not?, arg?, hint? }`. `ctx` booleans: `asking, typing, menu, drag, x3, inOwn, noNudge, sel, clip, rvAsk, confirm`. Load in Vitest like `ve-review.test.js` (`import('../ve-runtime.js')`, then `../ve-editor.js`).

- [ ] **Step 1: Write the failing tests** in `ve-keys.test.js`. `ev(key, mods)` builds `{ key, ctrlKey, metaKey, altKey, shiftKey }`; `id(e, c)` returns `VE.keys.resolve(e, c)?.id ?? null`.

| Test | Assertions |
|---|---|
| `resolve_EscStack_X3First` | Esc with `x3,rvAsk,confirm,sel` → `x3Close`; without `x3` → `reviewNo`; then `removeNo`; then `deselect` |
| `resolve_Guards_AskBeforeTyping` | Esc with `asking,typing` → `askCancel`; Delete with `typing,sel` → null; with `menu,sel` → null |
| `resolve_Drag_OnlyEsc` | Esc with `drag` → `dragCancel`; Delete with `drag,sel` → null; PageDown with `drag` → null |
| `resolve_AltArrowIn3d_Orders` | Alt+ArrowUp with `x3,sel` → `orderUp`; Alt+ArrowRight → `orderDown` |
| `resolve_ArrowIn3dFromPanel_Nudges` | ArrowUp with `x3,inOwn,sel` → `nudge`; with `x3,inOwn,noNudge,sel` → null; with `x3,sel` → `x3Turn` |
| `resolve_CtrlVNothingCopied_Null` | Ctrl+V with `sel` → null; with `sel,clip` → `paste`; Meta+V → `paste` |
| `resolve_ModifiedEnterTab_Null` | Ctrl+Enter, Alt+Enter, Ctrl+Shift+Enter, Ctrl+Tab with `sel` → null |
| `resolve_KeptQuirks_SameAsBefore` | with `sel`: Ctrl+Shift+D/C/X → `dup`,`copy`,`cut`; Ctrl+Delete, Alt+Backspace → `remove`; Shift+Esc → `deselect`; Ctrl+Alt+ArrowUp → `orderUp`. With `sel,clip`: Ctrl+Shift+V → `paste`. Empty ctx: Ctrl+Alt+Z → `undo`; Ctrl+Alt+Y → `redo`; Shift+L → null. With `x3`: Shift+L → `x3Close` |
| `resolve_NoKey_Null` | `ev(undefined)` → null with any ctx |
| `hint_OnePerId_ResolvesToItself` | no id has two entries with `hint`; for each entry with `hint`, parse it (`Ctrl+`, `Alt+`, `Shift+` prefixes; `Esc`→`Escape`, `↑`→`ArrowUp`, `↓`→`ArrowDown`; a single letter has no Shift) and resolve with a ctx built from `need` → its `id` |
| `hint_Values_AsShownToday` | `redo`→`Ctrl+Y`, `undo`→`Ctrl+Z`, `remove`→`Delete`, `orderUp`→`Alt+↑`, `x3Close`→`Esc` |

- [ ] **Step 2: Run** `npx vitest run --config ve/vitest.config.js ve-keys` → FAIL (`VE.keys` undefined).
- [ ] **Step 3: Implement.**

```js
  // ---------- VE.keys: which action a keydown means. Pure: ordered table, first match wins ----------
  VE.keys = (() => {
    const K = (id, key, o) => ({ id, key, ...o });
    const PLAIN = { ctrl: false, alt: false };   // ctrl = Ctrl or Meta; a modifier left out is not checked
    const ASK = K('askCancel', 'escape', { need: ['asking'], hint: 'Esc' });
    const DRAG = K('dragCancel', 'escape', { need: ['drag'], hint: 'Esc' });
    const turn = (key, arg) => K('x3Turn', key, { ...PLAIN, need: ['x3'], not: ['inOwn'], arg });
    const walk = (id, key, shift, hint) => K(id, key, { ...PLAIN, shift, need: ['sel'], not: ['inOwn'], hint });
    const clipKey = (id, key, need, hint) => K(id, key, { ctrl: true, alt: false, need, hint });
    const order = (id, key, hint) => K(id, key, { alt: true, need: ['sel'], hint });
    const nudge = (key, arg) => K('nudge', key, { ctrl: false, need: ['sel'], not: ['noNudge'], arg });
    const BIND = [
      ASK, DRAG,
      K('x3Close', 'escape', { need: ['x3'], hint: 'Esc' }),
      K('x3Close', 'l', { ...PLAIN, need: ['x3'] }),
      turn('arrowleft', [0, -8]), turn('arrowright', [0, 8]), turn('arrowup', [8, 0]), turn('arrowdown', [-8, 0]),
      K('x3Open', 'l', { ...PLAIN, shift: false, hint: 'L' }),
      K('search', '/', { ...PLAIN, hint: '/' }),
      walk('child', 'enter', false, 'Enter'), walk('parent', 'enter', true, 'Shift+Enter'),
      walk('next', 'tab', false, 'Tab'), walk('prev', 'tab', true, 'Shift+Tab'),
      clipKey('dup', 'd', ['sel'], 'Ctrl+D'), clipKey('cut', 'x', ['sel'], 'Ctrl+X'),
      clipKey('copy', 'c', ['sel'], 'Ctrl+C'), clipKey('paste', 'v', ['sel', 'clip'], 'Ctrl+V'),
      order('orderUp', 'arrowup', 'Alt+↑'), order('orderUp', 'arrowleft'),
      order('orderDown', 'arrowdown', 'Alt+↓'), order('orderDown', 'arrowright'),
      order('orderHome', 'home', 'Alt+Home'), order('orderEnd', 'end', 'Alt+End'),
      nudge('arrowup', [0, -1]), nudge('arrowdown', [0, 1]), nudge('arrowleft', [-1, 0]), nudge('arrowright', [1, 0]),
      K('reviewNo', 'escape', { need: ['rvAsk'] }),
      K('removeNo', 'escape', { need: ['confirm'] }),
      K('deselect', 'escape', { need: ['sel'], hint: 'Esc' }),
      K('remove', 'delete', { need: ['sel'], hint: 'Delete' }), K('remove', 'backspace', { need: ['sel'] }),
      K('redo', 'z', { ctrl: true, shift: true }),
      K('undo', 'z', { ctrl: true, shift: false, hint: 'Ctrl+Z' }),
      K('redo', 'y', { ctrl: true, hint: 'Ctrl+Y' }),
    ];
    const mod = (want, got) => want === undefined || want === !!got;
    function resolve(e, c) {
      const k = (e.key || '').toLowerCase();   // autofill sends keydown without key
      if (c.asking && k === 'escape') return ASK;
      if (c.typing || c.menu) return null;
      if (c.drag) return k === 'escape' ? DRAG : null;   // other keys pass: PageUp/PageDown change the stage mid-drag
      for (const b of BIND) {
        if (b.key !== k || !mod(b.ctrl, e.ctrlKey || e.metaKey) || !mod(b.alt, e.altKey) || !mod(b.shift, e.shiftKey)) continue;
        if ((b.need && !b.need.every((f) => c[f])) || (b.not && b.not.some((f) => c[f]))) continue;
        return b;
      }
      return null;
    }
    const HINT = Object.fromEntries(BIND.filter((b) => b.hint).map((b) => [b.id, b.hint]));
    return { BIND, resolve, hint: (id) => HINT[id] };
  })();
```

- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Write the differential test** `ve-keys-oracle.test.js`. A `harness(s, log)` defines everything the listener reads or calls, so listener code can be pasted into it unchanged.
  - State: `on = true`, `askQ = s.asking ? [1] : []`, `drag = s.drag`, `X3 = { on: s.x3, rx: s.rx, ry: 0 }`, `sel = s.sel ? ['k'] : []`, `clip = s.clip ? 'k' : null`, `cb = null`, `rv = { ask: s.rvAsk }`, `OWN = 'own'`; `typing = () => s.typing`, `cmIsOpen = () => s.menu`, `cfOpen = () => s.confirm`.
  - Event target: `closest(q)` returns `s.inOwn` when `q === OWN`, else `s.noNudge`.
  - Every action stub (`askAnswer`, `hEnd`, `x3Open`, `x3Cam`, `selRel`, `dupEls`, `cut`, `copy`, `paste`, `moveTo`, `nudge`, `rvNo`, `cancelDel`, `select`, `askDel`, `undo`, `redo`) pushes its name and arguments to `log`; `x3Cam` also pushes `X3.rx,X3.ry`; `stop` pushes `'stop'`; `els` and `refF` push nothing; `$` records the search focus exactly once.
  - `old(e, s)`: the body of the current `window.addEventListener('keydown', …)` (`ve-editor.js:2292-2317`) **pasted verbatim**.
  - `now(e, s)`: calls `VE.keys.resolve` and produces the same log from `id`, `arg`, `e.shiftKey` (Task 3 replaces it with the real new code).
  - Keys: `Escape l L / Enter Tab d D x c v V ArrowUp ArrowDown ArrowLeft ArrowRight Home End Delete Backspace z Z y a PageUp`.
  - All 16 modifier combinations; all combinations of the 11 `ctx` booleans, skipping `noNudge && !inOwn`; when `x3`, also `rx` in `0, 84, -84` (clamp).
  - Assert the list of mismatches (first 20) is `[]`; do not call `expect` per case.
- [ ] **Step 6: Run** `npx vitest run --config ve/vitest.config.js` → all pass, zero mismatches. On a mismatch, `old` is the reference; the fault is in `VE.keys`, in `now` or in a stub.
- [ ] **Step 7: Commit** `refactor(ve): add the pure keyboard action table (S10.4 Task 2)`

### Task 3: Wire the global keydown listener

**Files:**
- Modify: `ve/ve-editor.js` (`// ---------- keyboard ----------`, ~`:2289-2317`)
- Delete: `ve/test/ve-keys-oracle.test.js`

**Interfaces:**
- Consumes: `VE.keys.resolve(e, ctx)`.

- [ ] **Step 1: Replace the listener.** `typing` and `stop` stay. Same registration point, `window`, capture.

```js
    function keyCtx(t) {
      const own = !!(t.closest && t.closest(OWN));
      return { asking: askQ.length > 0, typing: typing(t), menu: cmIsOpen(), drag: !!drag, x3: X3.on, inOwn: own,
        noNudge: own && !!t.closest('#edx-tree, .xb-v, .edx-grip, #edx-3d'), sel: sel.length > 0, clip: !!(clip || cb),
        rvAsk: !!rv.ask, confirm: cfOpen() };
    }
    window.addEventListener('keydown', (e) => {
      if (!on) return;   // before keyCtx: #edx-cf exists only after the first open
      const b = VE.keys.resolve(e, keyCtx(e.target)); if (!b) return;
      stop(e); RUN[b.id](b.arg, e);
    }, true);
```

- [ ] **Step 2: Add `RUN`** above it, one entry per id, calling what the chain calls today: `askCancel`→`askAnswer('x')`; `dragCancel`→`hEnd(false)`; `x3Close`→`x3Open(false)`; `x3Turn([rx, ry])`→clamp `X3.rx + rx` to ±88, add `ry` to `X3.ry`, `x3Cam()`; `x3Open`→`x3Open()`; `search`→open `[data-sec="ly"]`, focus and select `#edx-q`; `child`/`parent`/`next`/`prev`→`selRel('kid'|'par'|'next'|'prev')`; `dup`→`dupEls(els(refF()))`; `cut`, `copy`; `paste`→`paste(null)`; `orderUp`/`Down`/`Home`/`End`→`moveTo('up'|'down'|'home'|'end')`; `nudge([dx, dy], e)`→times 10 with Shift; `reviewNo`→`rvNo()`; `removeNo`→`cancelDel(true)`; `deselect`→`select(null)`; `remove`→`askDel()`; `undo`, `redo`.
- [ ] **Step 3: Point the oracle at the real code.** In `ve-keys-oracle.test.js`, replace the body of `now(e, s)` with the new `keyCtx`, `RUN` and listener body **pasted verbatim** under the same `harness` stubs (`old` stays). Run `npx vitest run --config ve/vitest.config.js` → zero mismatches. Then delete the file and run again → pass.
- [ ] **Step 4: Run** `npx playwright test --config ve/playwright.config.js` → all suites pass; `ve-keys.spec.js` unedited. `npm test` → pass. Search the `// ---------- keyboard ----------` block of `ve-editor.js` for `e.key` → 0 matches.
- [ ] **Step 5: Commit** `refactor(ve): resolve editor shortcuts through VE.keys (S10.4 Task 3)`

### Task 4: Hints take key names from `VE.keys`

**Files:**
- Modify: `ve/ve-editor.js`

**Interfaces:**
- Consumes: `VE.keys.hint(id)`; alias it once as `const keyHint = VE.keys.hint;` at the top of `mount`.

- [ ] **Step 1: Replace the key names** at these sites (line numbers before Tasks 2-3; locate by text). Compose in place, e.g. `` `Remover (${keyHint('remove')}; ${keyHint('undo')} desfaz)` ``.

| Site | `id` |
|---|---|
| `:693`, `:1073` "(Esc cancela)" | `dragCancel` |
| `:868` "Cancelar (Esc)" | `askCancel` |
| `:1698` "Fechar · Esc" | `x3Close` |
| `:1815`, `:1822` toolbar | `parent`, `dup`, `remove`, `undo` |
| `:1893` "(Ctrl+Z desfaz)" | `undo` |
| `:1961`, `:1962` | `undo`, `redo`, `x3Open` |
| `:1968`, `:1979`, `:2007` | `deselect`, `remove` |
| `:1974` placeholder | `search` |
| `:1999` | `orderHome`, `orderUp`, `orderDown`, `orderEnd` |
| `:2007`, `:2008` | `dup`, `copy`, `cut`, `paste` |
| `:2021` painel "Atalhos" | `child`, `parent`, `next`, `prev`, `search`, `x3Open`, `deselect`, `remove`, `undo`, `redo`, `dup`, `copy`, `cut`, `paste` |

Build the `:1893` title once, as a `const` at the top of `mount`: its function runs every 160 ms.

Stay literal: "Alt + setas", "setas deslocam (Shift = 10)", mouse gestures, local widget keys, status messages, `edx-note` paragraphs other than the shortcuts one (including the import note, `:2020`), `#edx-cf-t` (`:939`), `#edx-mv-i` (`:2249`), `#edx-rv-cf-d` (`:580`).

- [ ] **Step 2: Run** `npx playwright test --config ve/playwright.config.js` → all pass, `hints_AllSites_LiteralTexts` unedited. `npx vitest run --config ve/vitest.config.js` and `npm test` → pass.
- [ ] **Step 3: Commit** `refactor(ve): take shortcut hints from VE.keys (S10.4 Task 4)`

### Task 5: Docs, changelog and full gates

**Files:**
- Modify: `ve/README.md` (row of `ve-editor.js`), `ve/ve-editor.js` (header comment), `ve/docs/comparacao-layers-ve.md:36`
- Create: `changelog.d/refactor-261207-0-s10-4-registro-atalhos.md`

- [ ] **Step 1: Docs.** README row: add `VE.keys` (`BIND`, `resolve`, `hint`), pure. Header: a `VE.keys` block after the `VE.review` one, same style. Comparison row 6: status `pendente` → `feito (S10.4): VE.keys`.
- [ ] **Step 2: Changelog** with frontmatter `adr: none`, `### Changed` ("Editor do `ve/`: as teclas e os nomes delas nas dicas vêm de uma tabela única, `VE.keys`; nada muda no uso, salvo um `keydown` sem `key` (autofill), que antes gerava erro no console e agora é ignorado. (#103)") and `### Perf` ("estimated — cada `keydown` com o editor aberto monta um objeto de contexto e varre ~35 entradas; custo irrelevante à taxa de repetição do teclado; o runtime dos visitantes não muda.").
- [ ] **Step 3: Full gates** (Mechanical): `npm test`; `npx vitest run --config ve/vitest.config.js`; `npx playwright test --config ve/playwright.config.js --repeat-each=3`. Report exit code and output tail of each.
- [ ] **Step 4: Commit** (with any regenerated `_index.md`) `docs(ve): document VE.keys (S10.4 Task 5)`

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1 | gen | Standard | Workhorse | escrever testes |
| 2, 3, 4 | gen | Standard | Workhorse | refactor e testes |
| 5.1, 5.2, 5.4 | gen | Standard | Workhorse | prosa de docs e changelog |
| 5.3 | gen | Mechanical | Executor | rodar comandos; exit code e cauda |
| 1, 2, 3, 4, 5 | review | Architectural | Architect | revisão por task; verifier ≥ generator |
| Pre-merge review | review | Architectural | Architect | branch inteira |

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — já rastreado na issue #103, criada na aprovação da spec; nada novo a criar.

> [!DECISION] phase-intake
> Classification: **meso** `S10.4` under **S10 Editor visual embutível**, target **Unreleased**.
> Fork of an existing row? **No**.

> [!DECISION] execution
> Method: **Subagent-driven**.
