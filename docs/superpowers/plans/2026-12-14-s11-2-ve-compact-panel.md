---
title: "S11.2 · Topo compacto e textos dentro das Camadas: plano de implementação"
type: plan
solution: Layers
status: draft
created: 2026-12-14
---

# S11.2 · Topo compacto e textos dentro das Camadas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

`ve/ve-editor.js` e `ve/ve-editor.css` trocam a aba Textos pela chave "Só textos" na seção Camadas, compactam o topo em ícones, refazem o editor na linha e dão à lista uma alça de altura.

## Context

Spec (autoridade): `docs/superpowers/specs/2026-12-14-s11-2-ve-compact-panel-design.md`. Mock: `ve/docs/mock/s11-2-panel.html` (a spec vence o mock). Os SVGs novos, as medidas e o CSS de referência estão no mock.

Pontos de partida em `ve/ve-editor.js` (números de linha de hoje):

| O quê | Onde |
|---|---|
| `UI` (estado do painel em `<uiKey>.ui`) | 786-787 |
| Árvore de camadas: `ltFill`, `ltInit` | 2439-2483 |
| Aba Textos: `TAB`, `tabOn`, `tabRows`, `tabRow`, `tabPaint`, `bodyShow`, `tabSet`, `tabInit` | 2485-2692 |
| Editor na linha: `txBuild`, `txOpen`, `txSave`, `txClose`, `txLeave`, `tabAlert` | 2694-2839 |
| `IC` (ícones) | 3007 |
| `build` (marcação do painel) | 3161-3262 |
| `onBtn`, `onKey`, `fill`, `chFill` | 3315-3500 |
| Trocas de aba: `askDel`, `pickModel`, `styNew`, botão `stale` | 1733, 2071, 2347, 3390 |

Reuses: `txExtract`, `tabRead`, `tabDraw`, `txSave`, `txLeave`, `gripInit` (padrão da alça), `uiSave`, os helpers `seed`/`open`/`openEditor`/`stored` de `ve/e2e/ve-texts.spec.js`.

ADRs: 2026-12-05 · Hospedar o layers-ve em `ve/`. Nenhuma entrada nova.

Out of scope: estado v4, runtime, schema, adaptadores, revisão e diff; tema claro; celular; o rodapé `#edx-st`; o site bm (vem depois do merge).

## Design: Architecture & Flows

As duas listas passam a morar na seção Camadas; a chave decide qual aparece. A leitura da página ganha um segundo caminho, só para a contagem.

### Topology (micro)

```
 summary "Camadas"  ──[Só textos N]── click ──▶ txSet(v) ──▶ UI.tx ──▶ uiSave
                                                   │ (v=false: txLeave, pode recusar)
                                                   ▼
                                                lyShow()
                         UI.tx=false ┌─────────────┴─────────────┐ UI.tx=true
                                     ▼                           ▼
                             #edx-lyt: #edx-q            #edx-texts: chrome,
                             #edx-tree (ltFill)          #edx-txg, #edx-txl (tabDraw)
                                     └───────── .edx-vgrip (UI.lh) ─────┘

 commit / onRender ──▶ tabSoon ──▶ UI.tx ? tabRead+tabDraw : tabCountSoon (500 ms) ──▶ #edx-txt-c
```

### Mockup: painel `#edx` (340 px)

```
┌──────────────────────────────────────┐
│ Edição visual     ↶ ↷   ⧉ ◧  ×       │ <-- sem borda, × no lugar de "Fechar"
│ [▣▢▯] [1▪ ▪▪ ?]  [+] [✦] [▢̸]        │ <-- NOVO: ícones
│ …> section#hero > div.ctas > a.btn ⚠2│ <-- uma linha
├──────────────────────────────────────┤
│ ▾ Camadas  [T Só textos 10]  3 etapas│ <-- NOVO: chave
│  [busca ................. Recolher]  │
│  [Tipos 5/8 ▾][Sem tradução 1][PT|EN]│
│  site tabela do host · livre ...     │
│  ┌────────────────────────────────┐  │
│  │ BOT Vamos falar?     ×3 ✓ ✕    │  │ <-- NOVO: linha em edição
│  │   [PT] Vamos falar?___________ │  │ <-- NOVO: só os campos
│  │   [EN] Let's talk?____________ │  │
│  │ BOT Começar          site   ✎  │  │ <-- NOVO: lápis
│  └────────────────────────────────┘  │
│                ═════                 │ <-- NOVO: alça de altura
└──────────────────────────────────────┘
```

## Global Constraints

- Só `ve/` muda no código; `docs/` e `changelog.d/` para os registros. Nada em `index.html`, `support.js`, `lib/`, `test/`, `e2e/` da raiz.
- ES2020 sem módulos, sem dependência, sem build. Comentários de código em EN, no máximo 1 linha.
- Textos da interface em PT-BR, iguais aos de hoje, salvo os novos da spec.
- O formato do estado salvo (v4) não muda. `UI.tx` e `UI.lh` são preferências do painel.
- Topo: ≤ 110 px no caso base e ≤ 150 px no pior, a 340 px; no máximo 5 linhas a 280 px.
- Altura da lista: 90 px a 80% da janela; padrão `min(38vh, 340px)`; setas 10 px.
- Com a chave desligada, nenhuma leitura da página a cada tecla ou arraste; 500 ms após a última mudança.
- Commits: Conventional Commits em EN com `S11.2 Task <n>` no assunto, sem trailer nem atribuição a IA.
- Gates por task: `npm test`, `npx vitest run --config ve/vitest.config.js`, `npx playwright test --config ve/playwright.config.js` (todos na raiz do repo).

## Review Focus

1. Revisar aberto com a chave ligada: ao voltar, a chave e a lista continuam, e nada digitado se perdeu (Task 1).
2. Seção Camadas salva fechada com `UI.tx = true`: nada é lido no boot; abrir a seção desenha a lista (Task 1).
3. Editor na linha aberto e o elemento removido (Delete, menu de contexto): o campo fica, sem erro no console (Task 3).
4. Outro elemento com a mesma chave do site selecionado com o campo aberto: o inspetor continua travado (Task 3).
5. `UI.lh` salvo maior que 80% da janela atual: a lista respeita o teto (Task 4).

### Task 1: Chave "Só textos" no lugar da aba Textos

**Files:**
- Modify: `ve/ve-editor.js` (`UI`, `tabOn`/`bodyShow`/`tabSet`, `build`, `onBtn`, `onKey`, `RUN.search`, `toggle` das seções, `askDel`, `pickModel`, `styNew`, botão `stale`)
- Modify: `ve/ve-editor.css` (regras `.edx-tabs`, `#edx.is-tx`, `#edx-texts`, `.edx-txl`, novo `.ly-tx`)
- Test: `ve/e2e/ve-texts.spec.js`

**Interfaces:**
- Produces: `UI.tx: boolean`; `tabOn(): boolean` = `on && UI.tx && !rvOn && secOpen('ly')`; `txSet(v: boolean): boolean` (false = o campo aberto não pôde ser gravado; substitui `tabSet`); `lyShow(): void` (substitui `bodyShow`); `tabCount(): void` e `tabCountSoon(): void`.
- DOM: no `<summary>` de `ly`, `<button type="button" class="ly-tx" data-x="tx" aria-pressed>` com `<i id="edx-txt-c">` (um `<small>` herdaria a pílula e o `:empty` do `summary`); `#edx-lyt` envolve a busca e `#edx-tree`; `#edx-texts` (sem a classe `edx-body`) fica dentro da seção `ly`, com `#edx-txl` e `#edx-txg`.

- [ ] **Step 1: Trocar os helpers e escrever os testes que falham** em `ve/e2e/ve-texts.spec.js`

```js
const txKey = (page) => page.locator('#edx [data-x="tx"]');
const pressOn = async (b, attr) => { if ((await b.getAttribute(attr)) !== 'true') await b.click(); };
const openTypes = (page) => pressOn(page.locator('#edx [data-x="txtypes"]'), 'aria-expanded');
const openTab = async (page) => { await pressOn(txKey(page), 'aria-pressed'); await expect(page.locator('#edx-texts')).toBeVisible(); await openTypes(page); };

test('toggle_OnOff_KeepsSectionOpenAndSelection', async ({ page }) => {
  await open(page);
  const sec = page.locator('#edx [data-sec="ly"]');
  await select(page, FOOT);
  await txKey(page).click();
  await expect(sec).toHaveAttribute('open', '');
  await expect(txKey(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#edx-body')).toBeVisible();
  await expect(page.locator(LEAF + '.is-sel')).toBeInViewport();
  await txKey(page).click();
  await expect(sec).toHaveAttribute('open', '');
  await expect(page.locator('#edx-tree .lt-r.is-sel')).toBeInViewport();
});

test('toggle_SavedTabTx_OpensWithToggleOn', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ve.texts.ui', JSON.stringify({ tab: 'tx', sec: { ly: false } })));
  await openEditor(page);
  await expect(page.locator('#edx-texts')).toBeVisible();
  const ui = await stored(page, 've.texts.ui');
  expect(ui.tx).toBe(true);
  expect(ui.tab).toBeUndefined();
});

test('toggle_Off_CountIsReadWithoutDrawing', async ({ page }) => {
  await open(page);
  await expect(page.locator('#edx-txt-c')).toHaveText('10');
  await expect(page.locator(LEAF)).toHaveCount(0);
  await page.evaluate(() => performance.clearMeasures());
  await select(page, H1);
  await page.evaluate(() => { for (let i = 0; i < 3; i++) window.veRender(); });
  expect(await page.evaluate(() => performance.getEntriesByName('ve:tx-extract').length)).toBe(0);
  await expect.poll(() => page.evaluate(() => performance.getEntriesByName('ve:tx-extract').length)).toBe(1);
});

test('toggle_SectionSavedClosed_ReadsOnlyWhenOpened', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ve.texts.ui', JSON.stringify({ tx: true, sec: { ly: false } })));
  await openEditor(page);
  expect(await page.evaluate(() => performance.getEntriesByName('ve:tx-extract').length)).toBe(0);
  await page.locator('#edx [data-sec="ly"] > summary').click({ position: { x: 4, y: 4 } });
  await expect(page.locator(LEAF)).toHaveCount(10);
});

test('toggle_ReviewAndBack_ListAndTypedTextStay', async ({ page }) => {
  await open(page);
  await openTab(page);
  await rowOf(page, 'Rápido').dblclick();
  await field(page).fill('Veloz');
  await page.click('#edx-rv-t');
  await expect(page.locator('#edx-texts')).toBeHidden();
  await page.click('#edx-rv-t');
  await expect(rowOf(page, 'Veloz')).toHaveCount(1);   // opening the review writes the open field
  await expect(page.locator(LEAF)).toHaveCount(10);
});

test('toggle_Types_OpenOnDemand', async ({ page }) => {
  await open(page);
  await txKey(page).click();
  const types = page.locator('#edx [data-x="txtypes"]');
  await expect(types).toHaveText('Tipos 5/8 ▾');
  await expect(filter(page, 'btn')).toBeHidden();
  await types.click();
  await expect(filter(page, 'btn')).toBeVisible();
  await filter(page, 'text').click();
  await expect(types).toContainText('Tipos 6/8');
  await expect(page.locator('#edx-texts .edx-txleg')).toHaveAttribute('title', /tabela do host/);
});
```

- [ ] **Step 2: Rodar e ver falhar.** `npx playwright test --config ve/playwright.config.js ve-texts -g "toggle_"` → FAIL (não existe `[data-x="tx"]`).
- [ ] **Step 3: Estado e migração.** Em `UI` (786), trocar `tab: 'ed'` por `tx: false`. Depois do merge com o salvo: se `UI.tab === 'tx'`, `UI.tx = true` e `UI.sec.ly = true`; sempre `delete UI.tab`; gravar com `uiSave()`.
- [ ] **Step 4: Marcação.** Mover o miolo de `#edx-texts` para dentro da seção `ly`, envolver a busca e a árvore em `#edx-lyt`, pôr o botão `.ly-tx` no título e remover `.edx-tabs`. `lyShow` alterna `#edx-lyt` e `#edx-texts` por `UI.tx`, e `#edx-review`, `#edx-rv-acts` e `#edx-body` por `rvOn`. `rvShow` (linha 1211) passa a chamar `lyShow`. A regra do aviso de prévia "uma vez por sessão" (`TAB.pv`, linhas 2646 e 3567) continua, agora ligada à chave.
- [ ] **Step 4b: Controles de texto** (spec § 2). Botão `[data-x="txtypes"]` com o texto "Tipos N/8 ▾" e `aria-expanded`; os chips `.edx-txf` ficam escondidos até abrir (`TAB.types`, só na sessão). "Sem tradução", PT | EN e "página em PT" ficam na mesma linha. A legenda `.edx-txleg` vira uma linha, com o texto completo no `title`.
- [ ] **Step 5: Comportamento.** `onBtn` `x === 'tx'`: `e.preventDefault()`, `txSet(!UI.tx)`; ligar com a seção fechada abre a seção. Depois de `txSet`, rolar até a seleção (na árvore, zerar `LT.sig` e `LT.selSig` e, se o selecionado está em `ltOuter()`, ligar `LT.out`; nos textos, a linha cujo `sel` está em `sel`). `RUN.search` abre `ly` e foca `#edx-txq` se `UI.tx`, senão `#edx-q`. O `toggle` de `ly` aberta chama `tabRefresh()`/`tabCount()`.
- [ ] **Step 6: Contagem.** `tabCount` faz `tabRead()` e escreve `#edx-txt-c`, sem desenhar. `tabSoon` com a chave desligada chama `tabCountSoon` (um `setTimeout` de 500 ms, reiniciado). O callback reconfere `on && !UI.tx && secOpen('ly')`; `txSet(true)` e `setOn(false)` fazem `clearTimeout`. `setOn(true)` e abrir `ly` chamam `tabCount` na hora. Ligar com a seção fechada lê uma vez só (pelo handler de `toggle`). Nada com a seção fechada. Os testes `perf_*` continuam com 20 medidas.
- [ ] **Step 7: Remover as trocas de aba** em `askDel`, `pickModel`, `styNew` e no botão `stale`; cada um só abre a sua seção.
- [ ] **Step 8: CSS.** `.ly-tx` como no mock; `#edx-texts` em bloco; `.edx-txl` com `height: min(38vh, 340px)`, `min-height: 90px`, a mesma borda de `.edx-tree`. Remover `.edx-tabs` e `#edx.is-tx`.
- [ ] **Step 9: Atualizar os testes existentes** de `ve-texts.spec.js` que usam `tabBtn`, `aria-selected`, `#edx-body` oculto ou `UI.tab` (`tab_Open_…`, `tab_Choice_SurvivesReload`, `tab_ClickRow_…`, casos `leave`).
- [ ] **Step 10: Gates** (os três de Global Constraints) → PASS.
- [ ] **Step 11: Commit** `feat(S11.2): replace the Texts tab with a filter in Layers (S11.2 Task 1)`.

### Task 2: Topo em ícones

**Files:**
- Modify: `ve/ve-editor.js` (`IC`, `build`, `fill`, `chFill`, `layout`, novo `fitCrumb`)
- Modify: `ve/ve-editor.css` (`.edx-hd`, `.edx-tools`, novos `.edx-g`, `.edx-hist`, `.edx-path`, `.edx-sr`)
- Create: `ve/e2e/ve-panel.spec.js`
- Modify: `ve/e2e/ve-keys.spec.js`, `ve-review.spec.js`, `ve-mark.spec.js`, `ve-stale.spec.js` (só onde o seletor mudar)

**Interfaces:**
- Consumes: Task 1 (sem a linha de abas).
- Produces: os `data-x` de hoje (`undo`, `redo`, `x3`, `dock`, `close`, `sc`, `one`, `all`, `ask`, `add`, `same`, `none`, `crumb`, `stale`) e os ids `#edx-one`, `#edx-all`, `#edx-ask`, `#edx-who`, `#edx-crumb`, `#edx-stale`, `#edx-aff` continuam. `fitCrumb(): void`.

- [ ] **Step 1: Escrever `ve/e2e/ve-panel.spec.js`**, sobre `fixtures/texts.html?owner` com `seed`, `openEditor`, `open`, `select`, `BTN` e `H1` copiados de `ve-texts.spec.js`

```js
const top = (page) => page.locator('#edx .edx-top').evaluate((n) => n.getBoundingClientRect().height);
const lines = (page) => page.evaluate(() => {
  const ys = [...document.querySelectorAll('#edx .edx-top :is(h2, button, p)')]
    .filter((n) => n.getClientRects().length && !n.classList.contains('edx-sr'))
    .map((n) => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; }).sort((a, b) => a - b);
  return ys.filter((y, i) => !i || y - ys[i - 1] > 10).length;
});

test('header_Base_ThreeLines', async ({ page }) => {
  await open(page);
  await select(page, BTN);
  expect(await top(page)).toBeLessThanOrEqual(110);
  expect(await lines(page)).toBe(3);
  await expect(page.locator('#edx-one')).toHaveAttribute('aria-label', 'Selecionados (1)');
  await expect(page.locator('#edx-crumb')).toHaveAttribute('title', /Selecionado: a/);
  await expect(page.locator('#edx-who')).toHaveClass(/edx-sr/);
});

test('header_Worst_FourLinesAtDefaultFiveAtMin', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { let p = document.querySelector('#list .chips li'); for (let i = 0; i < 6; i++) { const d = document.createElement('div'); d.className = 'deep-wrapper-level'; p.appendChild(d); p = d; } p.textContent = 'fundo'; });
  await select(page, '#list .deep-wrapper-level .deep-wrapper-level .deep-wrapper-level .deep-wrapper-level .deep-wrapper-level .deep-wrapper-level');
  await page.click('#edx-all');
  expect(await top(page)).toBeLessThanOrEqual(150);
  expect(await lines(page)).toBeLessThanOrEqual(4);
  await expect(page.locator('#edx-crumb')).toContainText('…');
  await page.locator('#edx .edx-grip').focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  expect(await lines(page)).toBeLessThanOrEqual(5);
});

test('header_TitleIcons_ShareOneCentre', async ({ page }) => {
  await open(page);
  const ys = await page.evaluate(() => [...document.querySelectorAll('#edx .edx-hd svg path')].map((p) => { const b = p.getBBox(), m = p.getScreenCTM(); return m.f + m.d * (b.y + b.height / 2); }));
  expect(ys).toHaveLength(5);
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(0.5);
});

test('header_NoSelection_ShowsHintInPathSlot', async ({ page }) => {
  await open(page);
  await expect(page.locator('#edx-who')).toBeVisible();
  await expect(page.locator('#edx-who')).toContainText('Clique num elemento');
  await select(page, H1);
  await expect(page.locator('#edx-who')).toHaveClass(/edx-sr/);
  await page.click('#edx [data-x="none"]');
  await expect(page.locator('#edx-who')).not.toHaveClass(/edx-sr/);
  await select(page, H1);
  await expect(page.locator('#edx-crumb button')).not.toHaveCount(0);
});
```

- [ ] **Step 2: Rodar e ver falhar.** `npx playwright test --config ve/playwright.config.js ve-panel` → FAIL (altura acima de 110).
- [ ] **Step 3: Ícones.** Em `IC`: subir `undo` e `redo` 1 px (`M5.5 2.5 2.5 5.5l3 3M2.5 5.5h7a4 4 0 0 1 0 8H7` e `M10.5 2.5l3 3-3 3M13.5 5.5h-7a4 4 0 0 0 0 8H9`); acrescentar `close`, `scB`, `scD`, `scM`, `apOne`, `apAll`, `apAsk`, `selAdd`, `selSame` (varinha), `selNone`, com os desenhos do mock. Se o teste de centro falhar em `x3`/`dock`/`close`, ajustar o `d`, não o botão.
- [ ] **Step 4: Marcação e CSS** conforme a tabela da spec § 1: linha 1 (`.edx-hist` com desfazer/refazer, `.edx-g` sem borda, 6 px antes do ×), linha 2 (dois `.edx-seg` e três botões, com `title`/`aria-label` = texto de hoje; `#edx-one`/`#edx-all` com a contagem num `<i>`), linha 3 (`.edx-path` = `#edx-crumb`, `#edx-who`, `#edx-stale`), depois `#edx-aff` numa linha.
- [ ] **Step 5: `fill` e `chFill`.** `fill` escreve `title`/`aria-label` e o `<i>` de `#edx-one`/`#edx-all` (não mais `textContent`), escreve o texto de hoje em `#edx-who`, alterna `edx-sr` nele quando há elemento (antes do `return` de `if (!el)`, linha 3468), copia o texto para `#edx-crumb.title` e chama `fitCrumb`. `#edx-stale` passa a `⚠ N<span class="edx-sr"> a confirmar</span>`.
- [ ] **Step 6: `fitCrumb`.** Uma linha (`flex-wrap: nowrap`); enquanto `scrollWidth > clientWidth`, esconder o primeiro nível visível e o seu separador, com "…" no começo. O último nível nunca some. Chamar em `fill` e em `layout`. `fill` roda a cada arraste: antes de escrever `#edx-crumb.innerHTML`, comparar a assinatura (HTML da cadeia + `UI.w` + `#edx-stale.hidden` + seu texto) com a anterior; igual, pular a escrita e o ajuste; diferente, escrever e chamar `fitCrumb`. O ramo `!el`, que esvazia o caminho, zera a assinatura antes do `return`.
- [ ] **Step 7: Ajustar os outros specs** que quebrarem e rodar os três gates → PASS.
- [ ] **Step 8: Commit** `feat(S11.2): compact the panel header into icons (S11.2 Task 2)`.

### Task 3: Editor na linha, lápis, idiomas e inspetor travado

**Files:**
- Modify: `ve/ve-editor.js` (`tabRow`, `tabInit`, `txBuild`, `txOpen`, `txClose`, `txMarkSync`, `fill`, novo `txLock`)
- Modify: `ve/ve-editor.css` (`.edx-txed*`, novo `.lt-ed`)
- Modify: `ve/fixtures/texts-adapter.js` (`?es`)
- Test: `ve/e2e/ve-texts.spec.js`, `ve/e2e/ve-mark.spec.js`

**Interfaces:**
- Consumes: Task 1 (`#edx-texts` na seção, `txSet`).
- Produces: dentro de `.edx-txed`, a linha `.lt-r.is-ed` (tipo, valor gravado, `×N` como `[data-x="txsee"]`, `[data-x="txok"]`, `[data-x="txno"]`) e o bloco `.edx-txflds` com `#edx-tv0…N` e `.edx-lang`; `[data-x="txmk"]` dentro do campo. A linha `.is-ed` não tem `data-tn` nem `data-r`. `txLock(): void`.

- [ ] **Step 1: `?es` na fixture**: `BASE.es = { 'hero.title': 'Bienvenido', 'cta.talk': '¿Hablamos?', 'cta.go': 'Empezar' }`; `langs: () => (Q.has('es') ? ['pt', 'en', 'es'] : ['pt', 'en'])`.
- [ ] **Step 2: Escrever os testes que falham**

```js
test('inline_Open_RowKeepsSavedTextUntilOk', async ({ page }) => {
  await openTexts(page);
  await rowOf(page, 'Rápido').hover();
  await rowOf(page, 'Rápido').locator('[data-lt="edit"]').click();
  await expect(page.locator(ED + ' .is-ed .edx-txv')).toHaveText('Rápido');
  await field(page).fill('Veloz');
  await expect(page.locator(ED + ' .is-ed .edx-txv')).toHaveText('Rápido');
  await page.click(ED + ' [data-x="txok"]');
  await expect(rowOf(page, 'Veloz')).toHaveCount(1);
});

test('inline_ThreeLanguages_WritesTheThird', async ({ page }) => {
  await openTexts(page, { query: '?owner&es' });
  await edit(rowOf(page, 'Começar'));
  await expect(page.locator(ED + ' .edx-lang')).toHaveText(['PT', 'EN', 'ES']);
  await page.locator('#edx-tv2').fill('Ya');
  await page.locator('#edx-tv2').press('Enter');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ve.texts.draft'))?.tx?.['cta.go']?.v?.es)).toBe('Ya');
});

test('inline_Open_LocksTheInspectorFields', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await expect(page.locator('#edx-t0')).toBeDisabled();
  await expect(page.locator('#edx-t0')).toHaveAttribute('title', 'Em edição na lista');
  await page.click(ED + ' [data-x="txno"]');
  await expect(page.locator('#edx-t0')).toBeEnabled();
  await filter(page, 'attr').click();
  await edit(rowOf(page, 'voce@empresa.com'));
  await expect(page.locator('#edx-ta-placeholder')).toBeDisabled();
  await page.click(ED + ' [data-x="txno"]');
  await expect(page.locator('#edx-ta-placeholder')).toBeEnabled();
});

test('inline_SameSiteKeyElsewhere_StaysLocked', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Vamos falar?').first());
  await select(page, FOOT);
  await expect(page.locator('#edx-t0')).toBeDisabled();
});

test('inline_FreeTextOpen_OtherFreeElementStaysEnabled', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await select(page, '#list .chips li:nth-child(2)');
  await expect(page.locator('#edx-t0')).toBeEnabled();
  await select(page, '#list .chips');
  await expect(page.locator('#edx-t0')).toBeDisabled();   // no own text: txFill owns it
});

test('inline_OkAndCancel_ByKeyboard', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.locator(ED + ' [data-x="txok"]').press('Enter');
  await expect(page.locator('.chips li').first()).toHaveText('Veloz');
  await edit(rowOf(page, 'Seguro'));
  await page.locator(ED + ' [data-x="txno"]').press('Space');
  await expect(page.locator(ED)).toHaveCount(0);
});

test('inline_CollapseSection_KeepsFieldAndLock', async ({ page }) => {
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.locator('#edx [data-sec="ly"] > summary').click({ position: { x: 4, y: 4 } });
  await expect(page.locator('#edx-t0')).toBeDisabled();
  await page.locator('#edx [data-sec="ly"] > summary').click({ position: { x: 4, y: 4 } });
  await expect(field(page)).toHaveValue('Veloz');
});

test('inline_ElementRemoved_FieldStaysAndNoErrors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openTexts(page);
  await edit(rowOf(page, 'Rápido'));
  await field(page).fill('Veloz');
  await page.evaluate(() => document.querySelector('.chips li').remove());
  await rerender(page);
  await expect(field(page)).toHaveValue('Veloz');
  expect(errors).toEqual([]);
});
```

- [ ] **Step 3: Rodar e ver falhar.** `npx playwright test --config ve/playwright.config.js ve-texts -g "inline_"` → FAIL (não existe `[data-lt="edit"]`).
- [ ] **Step 4: Lápis.** `tabRow` acrescenta `<button class="lt-ed" data-lt="edit" tabindex="-1" title="Editar (duplo clique, Enter ou F2)">`; o clique chama `txOpen`; visível no hover, no foco e na linha selecionada.
- [ ] **Step 5: `txBuild` novo** (spec § 4). `TAB.ed.box` = linha `.is-ed` + `.edx-txflds`; o nó nunca sai de `#edx-txl` num redesenho (`tabPut` não muda). Idiomas do bloco: `A.text.langs()` inteiro, o da página primeiro; o seletor e `tabLangs` seguem com dois. Caminho, aviso do texto do site e atalhos vão para `title`. `Enter`, `Ctrl+Enter`, `Tab`, `Shift+Tab` e `Esc` não mudam. `click`, `dblclick` e `keydown` de `tabInit` retornam cedo quando `TAB.ed?.box.contains(e.target)`, senão Enter em ✓ viraria clique de linha. `txMarkSync` passa a escrever `title`/`aria-label` no botão-ícone, não `textContent`.
- [ ] **Step 6: `txLock`.** Só trava, nunca guarda estado anterior. Primeiro limpa `disabled` e `title` dos `[data-ta]` e o `title` de `#edx-t0`/`#edx-t1` (o `disabled` destes é do `txFill`, que o recalcula a cada `fill`). Trava quando `TAB.ed` existe e o elemento selecionado é `TAB.ed.el`, ou quando `TAB.ed.src === 'site' && TAB.ed.key != null` e a chave do selecionado é a mesma: desabilita `#edx-t0`, `#edx-t1`, os botões `[data-x="mark"]` e `[data-ta="<attr>"]` quando `TAB.ed.attr !== 't'`, com `title` "Em edição na lista". Chamar no fim de `fill` e em `txOpen` depois de atribuir `TAB.ed`; `txClose` e `txLeave` destravam chamando `fill()`.
- [ ] **Step 7: Atualizar** os testes que dependem da marcação antiga (`.edx-txed-h`, `.edx-aff` dentro do editor, texto "Gravar", "Destacar trecho" como rótulo) em `ve-texts.spec.js` e `ve-mark.spec.js`; rodar os três gates → PASS.
- [ ] **Step 8: Commit** `feat(S11.2): slim inline text editor with pencil and inspector lock (S11.2 Task 3)`.

### Task 4: Altura da lista e barras de rolagem

**Files:**
- Modify: `ve/ve-editor.js` (`UI`, `build`, novo `lhInit`/`lhSet`, `keyCtx` `noNudge`)
- Modify: `ve/ve-editor.css` (`.edx-tree`, `.edx-txl`, novo `.edx-vgrip`, scrollbars)
- Test: `ve/e2e/ve-panel.spec.js`; Create: `ve/e2e/ve-scroll.spec.js`

**Interfaces:**
- Consumes: Task 1 (as duas listas na seção `ly`).
- Produces: `UI.lh: number` (0 = padrão); `lhSet(px: number): void` (limita a 90…80% da janela, aplica `--edx-lh` em `#edx`, redesenha a janela de textos); `.edx-vgrip[role="separator"]`.

- [ ] **Step 1: Escrever os testes que falham**

```js
const height = (page) => page.locator('#edx-tree').evaluate((n) => n.getBoundingClientRect().height);
const vgrip = (page) => page.locator('#edx .edx-vgrip');

test('height_DragKeysDoubleClickReload', async ({ page }) => {
  await open(page);
  expect(await height(page)).toBe(340);
  const b = await vgrip(page).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 74); await page.mouse.up();
  expect(await height(page)).toBe(414);
  await vgrip(page).press('ArrowUp');
  expect(await height(page)).toBe(404);
  await page.reload(); await openEditor(page);
  expect(await height(page)).toBe(404);
  await vgrip(page).dblclick();
  expect(await height(page)).toBe(340);
});

test('height_SavedTooTall_IsClamped', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ve.texts.ui', JSON.stringify({ lh: 5000 })));
  await openEditor(page);
  expect(await height(page)).toBe(720);
});

test('height_ArrowsOnGrip_DoNotNudgeTheSelection', async ({ page }) => {
  await open(page);
  await select(page, H1);
  await vgrip(page).press('ArrowDown');
  expect(await page.evaluate(() => window.veTexts.count())).toBe(0);
});
```

`ve/e2e/ve-scroll.spec.js` (arquivo próprio: o headless esconde as barras, e `launchOptions` vale para o arquivo inteiro), com os mesmos helpers:

```js
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) } });

test('scrollbars_PanelBodyIsEightPx', async ({ page }) => {
  await open(page);
  await select(page, H1);
  const w = await page.locator('#edx-body').evaluate((n) => (n.scrollHeight > n.clientHeight ? n.offsetWidth - n.clientWidth : -1));
  expect(w).toBe(8);
});
```

- [ ] **Step 2: Rodar e ver falhar.** `npx playwright test --config ve/playwright.config.js ve-panel -g "height_"` e `… ve-scroll` → FAIL.
- [ ] **Step 3: Alça** no padrão de `gripInit`: `pointerdown` guarda a altura atual; `pointermove` chama `lhSet`; `pointerup` chama `uiSave`; `dblclick` zera `UI.lh`; `ArrowUp`/`ArrowDown` mudam 10 px com `stopPropagation`. Somar `.edx-vgrip` ao seletor `noNudge`. `aria-label`: "Altura da lista: setas mudam, duplo clique volta ao padrão".
- [ ] **Step 4: CSS.** `.edx-tree, .edx-txl { height: var(--edx-lh, min(38vh, 340px)); min-height: 90px; max-height: 80vh; }`, sem `resize`. Scrollbars em `#edx`: `::-webkit-scrollbar` de 8 px, trilho transparente, sem botões, `--line` e `--line2` no hover; `scrollbar-width: thin` e `scrollbar-color` só dentro de `@supports not selector(::-webkit-scrollbar)`.
- [ ] **Step 5: Gates** → PASS.
- [ ] **Step 6: Commit** `feat(S11.2): resizable list and themed scrollbars (S11.2 Task 4)`.

### Task 5: Docs, changelog e verificação

**Files:**
- Modify: `ve/README.md` (linhas 26, 163 e 172), `ve/docs/text-capture.md` (linhas 21 e 117), `ve/ve-editor.js` (comentário da linha 27)
- Create: `changelog.d/feature-261214-0-s11-2-ve-compact-panel.md`
- Modify: `docs/superpowers/specs/2026-12-14-s11-2-ve-compact-panel-design.md` (desvios, se houver)

- [ ] **Step 1: Docs.** O README passa a descrever a chave "Só textos", o lápis, o editor na linha e a altura. `text-capture.md` e o comentário do cabeçalho trocam "aba Textos" por "lista de textos (chave Só textos)". `grep -ri "aba .\?textos\|Textos tab" ve --exclude-dir=node_modules --exclude-dir=mock` e `grep -nwi aba ve/README.md` sem menção à aba do painel.
- [ ] **Step 2: Changelog** com `### Perf` (measured): mediana de `ve:tx-extract` em 1.500 elementos com a chave desligada, e quantas leituras um arraste de 2 s provoca (esperado: 1).
- [ ] **Step 3: Gates.** Os três de Global Constraints, saída completa → PASS.
- [ ] **Step 4: Conferir no olho** `ve/fixtures/texts.html?owner` a 1440×900 contra o mock, com captura de tela do topo, da chave ligada e do editor aberto.
- [ ] **Step 5: Commit** `docs(S11.2): document the compact panel (S11.2 Task 5)`.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1, 2, 3, 4 (todos os steps) | gen | Standard | Workhorse | DOM, estado e testes num arquivo só |
| 1, 2, 3, 4 | review | Architectural | Architect | revisão por task; Task 1 troca estado salvo |
| 5.1, 5.2, 5.4, 5.5 | gen | Standard | Workhorse | prosa, conferência visual e commit |
| 5.3 | gen | Mechanical | Executor | roda os gates; o chamador valida `exit_code` e a cauda da saída |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

> [!DECISION] gh-issue-gate
> Issue-worthy: **Yes** — user-visible behavior change across the panel.
> Draft to be created (via `gh-issue-gate`):
> - **Title**: `feat: compact ve panel header and merge texts into Layers`
> - **Labels**: enhancement
> - **Milestone**: (none)
> - **Body**:
>   **Context.** The ve panel header takes 8 lines (14 at worst) before any content, and the Texts tab gives no hint that rows are editable.
>   **Proposal.** Icon header, a "text only" toggle inside the Layers section replacing the Texts tab, a resizable list and a slimmer inline editor.
>   **Acceptance criteria.** Header ≤ 3 lines (4 at worst) at 340 px; toggling keeps the selection; pencil, ✓ and ✕ edit in place; list height is remembered; ve e2e suite green.
>   **Refs.** `docs/superpowers/specs/2026-12-14-s11-2-ve-compact-panel-design.md`

> [!DECISION] phase-intake
> Classification: **meso** `S11.2` under **S11 Textos e identificação no editor ve**, target **Unreleased**.
> Current tree: S11 (in-progress) › S11.1 done · S11.1a done · S11.2 registered.
> Fork of an existing row? **No**.
> - **Option A**: meso `S11.2` (recommended, already reserved)
> - **Option B**: micro under S11.1

> [!DECISION] execution
> Method: Default **Subagent-driven**, Native only by reviewer note (Mechanical rows still go to the `executor` subagent).
