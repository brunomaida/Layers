---
title: "S11.1 · Painel Textos e cabeçalhos de seção: plano de implementação"
type: plan
solution: Layers
status: draft
created: 2026-12-12
---

# S11.1 · Painel Textos e cabeçalhos de seção: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

`ve/ve-editor.css` ganha os cabeçalhos da proposta 1. `ve/ve-runtime.js` e `ve/ve-state.schema.json` ganham `tx` e `placeholder`. `ve/ve-editor.js` ganha `VE.review` com `site-text`, `VE.texts`, o rascunho dos textos do site, a aba Textos e `ed.capture`/`VE.ed`. Também entram `ve/tools/ve-texts.mjs`, `ve/docs/text-capture.md`, os fixtures `texts.*` e as mudanças de contrato em `bm-site.js`, `README.md` e `aplicar-no-fonte.md`.

## Context

Spec (autoridade): `docs/superpowers/specs/2026-12-12-s11-1-ve-text-panel-design.md`. Mock: `ve/docs/mock/s11-1-text-panel.html` (o canvas vence o mock). Issue: a criar pelo callout `gh-issue-gate`. O slug da branch fica com `0`.

Reuses:
- Em `ve/ve-editor.js`: `VE.review` (`diff`, `group`, `revert`, `split`, `list`, `entries`, `drop`, `trim`, `rebase`, `:105-490`); `setTxt` (`:1407`); `staleCheck`/`STL`/`stOf` (`:679-700`); `commit`/`hist` (`:731-739`); `rvRows`/`rvSplit`/`rvApprove`/`rvExport` (`:765-1068`); a árvore de Camadas (`ltRow`, `NOTREE`, `ltOuter`, `:2099-2140`); `txFill`/`txStray`/`onField` (`:2555-2766`); `VE.mark`.
- `R.find`, `txMode`, `textOf`, `restoreTxt` (`ve/ve-runtime.js`).
- Os helpers `seed`/`open`/`stored` de `ve/e2e/ve-review.spec.js` e o padrão de CLI de `ve/tools/ve-trim.mjs` (saídas 0/2).

ADRs: 2026-12-05 · Hospedar o layers-ve em `ve/`; 2026-12-07 · Gravar no fonte passa pelo Claude Code. Nenhuma entrada nova.

Out of scope: o app Layers; `VE.css`; `VE.keys`; `adapters/generic.js`, `adapters/example.js` e `tools/ve-inject.mjs` (sem código novo); `docs/TOPOLOGY.md`; `.claude/skills`; o `edit.js` do bm (premissa de durabilidade, decisão aberta 1 da spec).

**Goal:** editar rótulos e textos da página numa aba própria, com o texto do site no rascunho até Revisar, e capturar tudo num `ve-texts/1`.
**Architecture:**
- As regras puras ficam em `VE.review` e `VE.texts`, antes do `mount`, e são testadas por Vitest.
- O editor guarda o rascunho dos textos do site em `E.tx`, que nunca vai ao publicado, e sincroniza a prévia num ponto só (`txSync` no fim de `applyAll`).
- "Aprovar e publicar" chama `text.set`, depois `store.publish`, depois relê `text.get` e poda.
- A aba Textos e a captura usam a mesma extração (`VE.texts.extract`).

**Tech Stack:** JS ES2020 sem módulos e sem dependência; Vitest (`ve/test`); Playwright (`ve/e2e`, porta 5181); Node para `ve-texts.mjs`.
**Spec:** `docs/superpowers/specs/2026-12-12-s11-1-ve-text-panel-design.md`

## Design: Architecture & Flows

O desenho mostra as peças que mudam no editor e o caminho do texto do site, do campo até o host.

```
┌─ ve-runtime.js [EDIT] ──────┐     ┌─ ve-editor.js ─────────────────────────────────────────────┐
│ norm/count: tx (só rascunho)│     │ VE.review [EDIT] site-text · diff/split(…, site)           │
│ TXA + placeholder           │     │ VE.texts [NOVO] norm · kindOf · fold · ids · merge · extract│
└──────────────▲──────────────┘     │                                                            │
               │ R.set(E)           │ aba Textos [NOVO] ── edita ──▶ setTxt (livre: E.txt)        │
               │                    │ inspetor [EDIT]  ── edita ──▶ setSite [NOVO] (E.tx)         │
               └────────────────────│   applyAll() ─▶ txSync() ─▶ A.text.preview (TXP)           │
                                    │ Revisar: rvSite() = text.get ─▶ diff/split ─▶ linhas        │
                                    │   Aprovar: text.set × texts ─▶ store.publish(sem tx)        │
                                    │            ─▶ relê get ─▶ txSettle() poda o igual          │
                                    │   Exportar: list(rows + texts) · Exportar textos: ve-texts/1│
                                    │ ed.capture / VE.ed [NOVO] ◀── ve-texts.mjs (Playwright)    │
                                    └───────────────────────────┬────────────────────────────────┘
                                                                │ text.get · set · key · preview
                                                    ┌───────────▼───────────┐
                                                    │ adaptador (host)      │
                                                    │ bm-site.js [EDIT]     │
                                                    │ texts-adapter.js [NOVO]│
                                                    └───────────────────────┘
```

### Mockup: aba Textos no `#edx` (340 px) e cabeçalhos

```
┌──────────────────────────────────────┐
│ Edição visual        ↶ ↷ ◇ ⇆ [Fechar]│
│ [ Edição | Textos 42 ]   <-- NOVO    │
│ … (Vale para, Aplicar a: só Edição)  │
├──────────────────────────────────────┤
│ Rascunho · 3 mudanças sem publicar   │
│ Textos do site entram no rascunho.   │  <-- texto NOVO
│                            [Revisar] │
├──────────────────────────────────────┤
│ [Buscar texto, chave ou elemento  ]  │  <-- NOVO
│ [Botões 6][Links 4][Chips 3][Rótulos │
│  2][Títulos 2] Texto 5 Símb 1 Ocul 4 │
│ [ PT | EN ]  Sem tradução 1          │
│ ▾ A confirmar · 1                    │
│ ▾ L0 Início                          │
│   header.hero › div.ctas             │
│     btn  Vamos falar?  ×3  site •    │
│     btn  Começar           site      │
│ ▸ L0 Lista                           │
│ ▸ Fora das etapas                    │
├──────────────────────────────────────┤
│ Exportado: copie o texto.            │
└──────────────────────────────────────┘

Cabeçalhos da aba Edição (proposta 1):
┏━ ▾ Camadas                  (4 etapas)┓  36 px, 600 14px, fundo #20252d,
┃━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┃  linha ciano de 2 px embaixo
│ ▾ Texto                                │  30 px, 600 12px, borda --line
│   ▾ Espaçamento                        │  26 px, 600 11.5px, recuo 14 px
```

## Global Constraints

- Checkout `C:\Development\Layers`, branch `feature/261212-0-s11-1-ve-text-panel`. Só `ve/`, `changelog.d/`, `docs/roadmap.md`, a spec e este plano.
- Nomes de arquivo novos em inglês. A prosa dos docs é PT-BR; comentários de código e commits são EN.
- `VE.css` não muda. Baseline do bm: 9671 bytes, sha256 `877d40e401e3f248` (`ve/test/ve-runtime.test.js:64-65`, sem edição).
- `tx` nunca vai ao publicado: nem em `store.publish`, nem em `.sent`, nem no `state` da exportação, nem no `base`.
- `E.tx` existe só com revisão (`published` com `publish` ou `publish: false`). Sem revisão, o texto do site chama `text.set` a cada edição, como hoje.
- Normalização única: `VE.review.normText(s) = String(s ?? '').replace(/\s+/g, ' ').trim()`.
- Estilo de `ve/`: ES2020, IIFE, sem módulos, sem dependência. Texto vindo da página ou do estado entra no HTML por `hx()` ou `textContent`.
- Chaves novas: `UI.tab` (`'ed'` | `'tx'`) em `<uiKey>.ui`; `localStorage['<uiKey>.tx']` (array dos tipos ligados).
- Os testes existentes passam sem edição, inclusive `ve/e2e/ve-mark.spec.js` (host sem revisão).
- Gates: `npx vitest run --config ve/vitest.config.js` e `npm test` antes de cada commit. Antes de E2E, a porta 5181 livre.
- Testes `Metodo_Cenario_Esperado`. Commits Conventional citando `(S11.1 Task N)` e `(#N)` depois que a issue existir. Sem trailer nem atribuição de IA. Sem push. Nenhuma task marca a leaf como `done`.
- Nunca `git add -A`. Nunca stagear `e2e/menu-visual.spec.js-snapshots/` nem `layers-finall-localcopy.zip`.

## Review Focus

1. Aprovar com tudo marcado, ou só com textos do site marcados: `publish` é chamado uma vez e o estado publicado não tem `tx` (Task 6).
2. Edição que só muda espaços ("Vamos  falar?" contra "Vamos falar?"): nenhuma entrada em `tx` (Task 5).
3. O host re-renderiza com um campo da aba aberto: o valor digitado continua no campo (Task 8).
4. Entrada de `tx` cujo elemento sumiu: vai para "a confirmar", `set` não é chamado para ela e ela fica no rascunho (Task 6).
5. Só um texto do site desmarcado: a ordem das regras ainda vai na publicação (Task 3).

## Antes da Task 1 (controlador)

A spec e este plano entram por commits do controlador. Depois, rodar `gh-issue-gate` pelo caminho já decidido: o callout abaixo é o consentimento. Pôr `#N` na linha S11.1 do roadmap e nos commits seguintes, e o link do plano com status `in-progress`.

---

### Task 1: Cabeçalhos de seção do painel

**Files:** Modify `ve/ve-editor.css` (`:8` tokens, `:24`, `:59-68`). Create `ve/e2e/ve-texts.spec.js`.

**Interfaces — Produces:** `--s1: 36px; --s2: 30px` em `#edx`. O nível 3 usa 26 px fixos.

- [ ] **Step 1: Failing test** em `ve-texts.spec.js`, com `/fixtures/host.html?owner`: clicar `#ve-open`, selecionar `.title` (clique), abrir `[data-sec="pr"]`.
  - `headers_Section_36pxFont14Weight600`: o `summary` de `[data-sec="ly"]` tem `boundingBox().height === 36`, `font-size` `14px` e `font-weight` `600`. Aberto: `box-shadow` contém `inset`; fechado (clicar o `summary`): `box-shadow` é `none`.
  - `headers_Subsection_30px`: o `summary` de `[data-sec="tx"]` tem 30 px.
  - `headers_ThirdLevel_26px`: o `summary` de `[data-sec="pg0"]` tem 26 px.
- [ ] **Step 2: Run** `npx playwright test --config ve/playwright.config.js ve-texts` → FAIL (30, 27 e 25 px hoje).
- [ ] **Step 3: Implement** os valores da spec § Cabeçalhos de seção, só em CSS:
  - **L1** (`#edx .edx-body .edx-sec > summary`): `height: var(--s1)`; `font: 600 14px/1 "Space Grotesk", system-ui, sans-serif`; fundo `#20252d`.
    - Aberta: cor `--ink`, `▾` ciano, `box-shadow: inset 0 -2px var(--cyan)`.
    - Fechada: cor `--ink2`, `▸` `--ink2`, sem sombra.
    - Hover: ciano sobre `#252a33`.
    - `small` como selo: `600 11px/18px var(--mono)`, fundo `--band2`, `border-radius: 9px`, `padding: 0 6px`.
  - **L2:** `height: var(--s2)`, `600 12px`, fundo `--panel`, `border-top: 1px solid var(--line)`.
  - **L3:** `height: 26px`, `600 11.5px`, `padding-left: 14px`, borda `#2c313c`.
  - O `top` empilhado e o `scroll-padding-top` continuam pelas variáveis. Nada muda em `@media` do celular.
- [ ] **Step 4: Run** a suíte nova → PASS; depois `npx playwright test --config ve/playwright.config.js` inteiro → verde sem editar teste.
- [ ] **Step 5: Commit** `style(ve): taller, readable section headers in the editor panel (S11.1 Task 1)`

### Task 2: `tx` e `placeholder` no runtime e no schema

**Files:** Modify `ve/ve-runtime.js` (`norm` `:28-37`, `count` `:39-48`, `TXA` `:116`), `ve/ve-state.schema.json` (raiz e `$defs/text` `:324-340`), `ve/ve-editor.js` (campo do inspetor `:2468-2470` e a lista de `:2765`). Test: `ve/test/ve-runtime.test.js`, `ve/test/ve-inject.test.js`, `ve/e2e/ve-texts.spec.js`.

**Interfaces — Produces:**
- `VE.norm(o)`: copia `o.tx` só quando é objeto com ao menos uma entrada válida.
  - Entrada válida: `{ s: string, v: { [lang]: string } }`, com `v` não vazio. Idiomas com valor não string saem; entradas vazias saem.
  - A chave `tx` é a última do objeto. Sem `tx` válido, a chave não existe, e o `form` fica byte a byte igual.
- `VE.count(e)` soma um por idioma de cada entrada de `tx`.
- `TXA = ['t', 'aria-label', 'title', 'alt', 'placeholder']`.
- Schema: `properties.tx` com a descrição `"draft only; never in a published state"`. É mapa de `{ s: string, v: { <lang>: string } }`, com `required: ['s', 'v']` e `additionalProperties: false`. `$defs/text.properties.placeholder: { type: 'string' }`.
- Inspetor: `<label for="edx-ta-placeholder">Texto de exemplo (placeholder)</label><input type="text" id="edx-ta-placeholder" data-ta="placeholder">`, preenchido como os outros três atributos.

- [ ] **Step 1: Failing tests** (`ve-runtime.test.js`):
  - `Norm_StateWithTx_KeepsTx`: `norm({ v: 4, tx: { a: { s: '#x', v: { pt: 'Oi' } } } }).tx` igual à entrada.
  - `Norm_StateWithoutTx_FormHasNoTxKey`: `'tx' in VE.norm({ v: 4 })` é `false`. Também `VE.norm({ v: 4, tx: { a: { s: '#x', v: {} } } })` não tem `tx`.
  - `Count_Tx_CountsEachLang`: `tx: { a: { s: '#x', v: { pt: '1', en: '2' } } }` dá `2`.
  - `Css_StateWithTx_SameAsWithout`.
  - O Vitest do ve não tem DOM, então `Apply_TxtPlaceholder_SetsAttribute` e `RestoreTxt_Placeholder_BackToOriginal` vão para `ve/e2e/ve-texts.spec.js`, em `/fixtures/host.html`. O teste cria `<input id="ph" placeholder="velho">` no `body` e chama `VE.apply({ v: 4, txt: { '#ph': { placeholder: 'novo' } } })`: o atributo vira `novo`. Depois `VE.rt.restoreTxt('#ph')` devolve `velho`.
  - `Schema_TxAndPlaceholder_Declared`: ler o JSON do schema; `properties.tx` e `$defs.text.properties.placeholder` existem.
  - `ve-inject.test.js`: `Inject_StateWithPlaceholderTxt_RoundTrips` (`txt: { '#f > input:nth-child(1)': { placeholder: 'voce@empresa.com' } }`; `extractState` devolve o mesmo).
- [ ] **Step 2: Run** `npx vitest run --config ve/vitest.config.js` e `npx playwright test --config ve/playwright.config.js ve-texts` → FAIL nos novos.
- [ ] **Step 3: Implement** as interfaces acima e o campo do inspetor.
- [ ] **Step 4: Run** os dois comandos do Step 2 e `npm test` → PASS. O baseline do bm segue verde.
- [ ] **Step 5: Commit** `feat(ve): keep draft site texts in the state and make placeholder editable (S11.1 Task 2)`

### Task 3: Kind `site-text` em `VE.review`

**Files:** Modify `ve/ve-editor.js` (`VE.review`, `:105-490`; cabeçalho de `VE.review` `:61-86`), `ve/tools/ve-trim.mjs` (`--list`, `:21`). Test: `ve/test/ve-review.test.js`, `ve/test/ve-trim.test.js`.

**Interfaces — Produces** (todas puras):
- `normText(s) → string`, exportada em `VE.review`.
- `diff(pub, draft, site?)`. `site = { [id]: { [lang]: string } }` traz os valores duráveis, já normalizados. Para cada `id`/`lang` de `draft.tx`, `pub.tx` é ignorado:
  - `from = site?.[id]?.[lang] ?? draft.orig['tx|' + id + '|' + lang] ?? ''`.
  - Sem linha quando `normText(to) === normText(from)`.
  - Linha `{ rid: eidOf('site-text', 'b', id, lang), kind: 'site-text', op: 'change', scope: 'b', sel: draft.tx[id].s, prop: 'text', id, key: id[0] === '@' ? null : id, lang, from, to }`. Ela não passa pelo `add`.
- `summary(e, mq)`: uma linha por idioma, `{ kind: 'site-text', scope: 'b', media: '', sel: s, id, lang, label: 'Texto do site · ' + (key || s) + ' · ' + lang.toUpperCase(), prop: 'text', from: orig ?? '', to }`.
- `group`: `site-text` é sempre raiz. As varreduras de cópia e de estilo pulam esse kind.
- `revert(pub, draft, rows)`, caso `site-text`: apaga `tx[id].v[lang]` e `orig['tx|id|lang']`. Entrada e `tx` vazios saem.
- `split(pub, draft, off, site?) → { state, rows, lost, leaked, k, m, texts }`:
  - `state`: sem `tx` e sem chaves `tx|…` em `orig`, inclusive com tudo marcado.
  - `rows = diff(pub, state)`. `texts` = linhas `site-text` marcadas, inteiras.
  - `lost` e `leaked` ignoram `site-text`. `k`/`m` contam todos os grupos.
  - A ordem das regras vai quando todos os grupos que não são `site-text` estão marcados (`orderGoes`). Dois pontos mudam juntos em `split` (`:328-338`): `left` leva `order` só sem `orderGoes`, e `marked` leva `order` só com `orderGoes`. Mudar só `left` põe `rule-order` em `leaked`, e o editor recusa publicar.
- `list(pub, next, rows, mq)`: para `site-text`, `val = r.to`, mais `key`, `lang` e `label: 'texto do site · ' + (r.key || r.sel)`. `listed` conta `site-text`.
- `entries(state)`: um eid `eidOf('site-text', 'b', id, lang)` por idioma de `tx`.
- `drop(state, eids)`, caso `site-text`: corta o idioma e o `orig`. Entrada e `tx` vazios saem do objeto devolvido.
- `trim`: `continue` para `c.kind === 'site-text'` antes de montar `want`. `rebase`: nenhuma mudança de código.
- `ve-trim.mjs --list`: `delete pub.tx` depois do `norm`.

- [ ] **Step 1: Failing tests** em `ve-review.test.js` (helper `TX = (v) => ({ tx: { 'cta.talk': { s: '#a', v } }, orig: { 'tx|cta.talk|pt': 'Vamos falar?' } })`):
  - `Diff_SiteTextWithSite_FromIsDurable`: `site = { 'cta.talk': { pt: 'Falar' } }`, linha `from === 'Falar'`, `to === 'Vamos conversar?'`, `key === 'cta.talk'`.
  - `Diff_SiteTextEqualToSite_NoRow`: o rascunho `'Vamos  conversar? '` contra o site `'Vamos conversar?'` não gera linha.
  - `Diff_PubWithTx_Ignored`: `diff(S(TX({ pt: 'x' })), S({}))` é `[]`.
  - `Revert_SiteText_RemovesDraftEntry`: `state.tx` indefinido e sem `orig['tx|cta.talk|pt']`.
  - `Split_MarkedSiteText_InTextsNotInState`, `Split_UnmarkedSiteText_StaysInDraft` (fora de `texts`, sem `lost`/`leaked`), `Split_AllMarked_StateHasNoTx` (`off` vazio).
  - `Split_UnmarkedSiteTextOnly_RuleOrderGoes`: rascunho com um CSS mudado (marcado), um `site-text` desmarcado e as regras em outra ordem. `diff(pub, state)` **tem** `rule-order`, e `lost` e `leaked` estão vazios. Hoje o teste falha, porque `k < m` reverte a ordem.
  - `List_SiteText_HasKeyLangVal`: `list(pub, state, [...rows, ...texts], {})` tem `{ kind: 'site-text', key: 'cta.talk', lang: 'pt', val: 'Vamos conversar?', label: 'texto do site · cta.talk' }`.
  - `Entries_SiteText_OnePerLang`, `Entries_SiteTextEid_EqualsDiffRid`, `Drop_LastLang_RemovesEntry`.
  - `Rebase_DraftTx_NeverGoneOrClash`: base e pub sem `tx`, rascunho com `tx` dá `gone`/`clash` vazios.
  - `Group_SiteTextUnderCopy_StaysRoot`: `s` sob `VE.cpKey('#c', 1)` e uma linha `copy` de `#c`; a linha `site-text` é raiz.
  - `Diff_TxtPlaceholder_TextRow`: `txt.placeholder` dá a linha `text` com `prop: 'placeholder'`.
  - `Summary_SiteText_OneLinePerLang`.
- [ ] **Step 2: Failing tests** em `ve-trim.test.js`:
  - `Trim_SiteTextRows_IgnoredNotKept`: lista com uma linha `site-text`; `kept` vazio e o estado igual.
  - `List_PublishedState_NoSiteText`: o estado lido tem `tx`; a saída não tem `site-text`.
- [ ] **Step 3: Run** `npx vitest run --config ve/vitest.config.js ve-review ve-trim` → FAIL.
- [ ] **Step 4: Implement** as interfaces. Documentar no cabeçalho `VE.review` (`:61-86`) o terceiro argumento de `diff`, o quarto de `split`, `texts` e `normText`.
- [ ] **Step 5: Run** a suíte Vitest e `npm test` → PASS, sem editar testes existentes.
- [ ] **Step 6: Commit** `feat(ve): review, split and export draft site texts as site-text rows (S11.1 Task 3)`

### Task 4: Regras puras de `VE.texts`

**Files:** Modify `ve/ve-editor.js` (bloco novo `VE.texts`, depois de `VE.mark` e antes de `if (!VE.rt) return;`). Create `ve/test/ve-texts.test.js`.

**Interfaces — Produces:**
- `VE.texts.norm = VE.review.normText`.
- `kindOf({ attr, near, value, inList, chipCls }) → 'btn'|'link'|'chip'|'label'|'head'|'text'|'sym'|'attr'`:
  - `attr` diferente de `'t'` dá `'attr'`.
  - Senão vale `near` (`'btn'|'link'|'label'|'head'|null`, que o chamador lê do elemento ou do ancestral).
  - Senão `chipCls`, ou `inList` com `value.length <= 32`, dá `'chip'`.
  - Senão um valor só com setas (`←→↑↓↗↘↙↖›‹»«`), dígitos, `/` e espaços dá `'sym'`.
  - Senão `'text'`.
- `fold(t) → Tree | null`. `t = { name, own?: boolean, kids: Array<Tree | Leaf> }` e `Leaf = { leaf: true, ... }`.
  - Um nó sem `own` com um único filho não folha funde com ele: `name = a.name + ' › ' + b.name`.
  - Ramo sem folha some. Folhas nunca fundem.
- `ids(nodes) → nodes`. Entrada em ordem de documento, com `{ veId, key, sel }`. Cada nó ganha `id`, `uses` e, no terceiro caso, `stable: false`:
  - com `veId`, `id = veId`;
  - com `key`, `id = 't:' + key + '#' + n`, `n` a ocorrência a partir de 1;
  - senão `id = sel` e `stable: false`.
  - `uses` = nós com a mesma `key`, ou `null` sem `key`.
- `merge(prev, nodes) → nodes`. `prev` é um `ve-texts/1` ou `null`; cada nó tem `now` e `fp`.
  - Casa pelo `id`, depois pelo `fp` (`s`, `l` e `x` iguais).
  - Casado: `base = prev.base`. Senão `base = now`.
  - `st = 'edited'` quando algum idioma de `now` difere de `base`, senão `''`.
  - Nó de `prev` sem par entra no fim com `st: 'stale'`, mantendo `base`, `now` e `draft`.
  - Lança `Error('prev não é ve-texts/1')` quando o formato não confere.

- [ ] **Step 1: Failing tests** em `ve-texts.test.js` (carregar como `ve-review.test.js`):
  - `KindOf_Button_Btn`, `KindOf_Link_Link`, `KindOf_Label_Label`, `KindOf_Heading_Head`, `KindOf_ShortListItem_Chip`, `KindOf_ChipClass_Chip`, `KindOf_LongListItem_Text`, `KindOf_ArrowsDigits_Sym` (`'→ 1/3'`), `KindOf_Attribute_Attr`.
  - `Collapse_SingleChildChain_OnePath`: `{ name: 'header.hero', kids: [{ name: 'div.ctas', kids: [L1, L2] }] }` dá um nó `'header.hero › div.ctas'` com 2 folhas.
  - `Collapse_EmptyBranch_Dropped`.
  - `Id_WithKey_UsesOccurrence`: duas chaves `cta.talk` dão `t:cta.talk#1` e `t:cta.talk#2`, `uses` 2.
  - `Id_WithoutKey_KeyOfUnstable`, `Id_VeId_Wins`.
  - `Merge_EditedNode_KeepsBase`, `Merge_MatchByFp_WhenIdChanged`, `Merge_MissingNode_MarkedStale`, `Merge_WrongFormat_Throws`.
  - `Norm_Spaces_MatchesHostSet`: `' a \n  b '` dá `'a b'`.
- [ ] **Step 2: Run** `npx vitest run --config ve/vitest.config.js ve-texts` → FAIL.
- [ ] **Step 3: Implement** as funções. Comentar no cabeçalho do arquivo, como `VE.mark`.
- [ ] **Step 4: Run** a suíte Vitest e `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(ve): add the pure text rules (kind, fold, ids, merge) (S11.1 Task 4)`

### Task 5: Rascunho e prévia do texto do site no editor

**Files:** Modify `ve/ve-editor.js`: `applyAll` `:661`; `staleCheck`/`stOf` `:679-700`; `rvRead` `:765`; a nota da faixa `:833`; `unChange`; `txStray`/`onField` `:2559-2564`; `txFill` `:2748-2766`; boot `:2844-2847`. Create `ve/fixtures/texts.html`, `ve/fixtures/texts-adapter.js`. Test: `ve/e2e/ve-texts.spec.js`.

**Interfaces — Consumes:** `tx` no `norm` (Task 2); `VE.review.normText` e as linhas `site-text` (Task 3).

**Interfaces — Produces** (internos ao `mount`):
- `txId(el) → string`: `A.text.key?.(el) ?? '@' + keyOf(el)`.
- `txEl(id, s) → Element | null`: `R.find(s)`. Sem resultado e com `id` sem `@`, o primeiro elemento da raiz com `A.text.key(el) === id`.
- `setSite(el, lang, v)`, só com `REV`:
  - `v = normText(v)`.
  - Na primeira edição, `orig['tx|id|lang'] = normText(A.text.get(el, lang) ?? '')`.
  - Valor igual ao `orig` apaga o idioma e o `orig`. Senão grava em `E.tx[id] = { s: keyOf(el), v }`.
  - `tx` vazio sai. Depois `applyAll(); commit()`.
- `txSync()`: `TXP: Map<id + '|' + lang, valor mostrado>`.
  - Chama `A.text.preview(el, v, lang)` só nas diferenças com `E.tx`, e `preview(el, null, lang)` no que saiu.
  - Sem `A.text.preview`, não faz nada.
  - Guarda em `TXM: Set<id>` as entradas sem elemento.
- `staleCheck` põe `STL.set('tx|' + id, { k: 'missing' })` para cada `id` de `TXM`. `stOf` de `site-text` lê essa chave.
- `rvRead`: um publicado com `tx` perde `tx` e as chaves `tx|…` de `orig`. Status: `"O publicado trouxe textos em rascunho (tx): ignorados."`.
- Fixtures:
  - `texts.html`, `lang="pt"`. `#page > section`:
    - `#hero`: `header.hero` com `h1[data-k="hero.title"]`, `nav > a[data-k="cta.talk"]`, `div.ctas` com `a.btn[data-k="cta.talk"]` e `button[data-k="cta.go"]`.
    - `#list`: `ul.chips` com 3 `li`, um `p` com `<b>`, `span` `"→ 1/3"`.
    - `#form`: `form#f` com `label`, `input#em[placeholder="voce@empresa.com"]`, `button[aria-label="Enviar"]` "✉", `button.ic` vazio, `img[alt="Logo"]`.
    - Fora do `#page`: `footer#foot > a[data-k="cta.talk"]`, mais um `button#ve-open` "Editar".
  - `texts-adapter.js`, no estilo de `review-adapter.js`:
    - Chaves de `localStorage`: `ve.texts.pub`, `ve.texts.draft` e `ve.texts.copy`. A última é a tabela durável, com o padrão `{ pt: { 'hero.title': 'Bem-vindo', 'cta.talk': 'Vamos falar?', 'cta.go': 'Começar' }, en: { 'hero.title': 'Welcome', 'cta.talk': 'Let’s talk?', 'cta.go': '' } }`.
    - `render()` escreve `PREV[lang|k] ?? COPY[lang][k]` em todo `[data-k]` e chama os `onRender`.
    - `text`: `get` lê só `COPY`; `set` grava em `COPY` (`?setdrop`: não grava); `key` (`?nokey`: ausente); `preview` grava em `PREV` e renderiza (`?noprev`: ausente); `langs: () => ['pt', 'en']`; `marks: () => false`.
    - Flags: `?owner` aplica o rascunho; `?xo` dá `publish: false`; `?norev` tira `published`/`publish`.
    - `window.veCalls = { set: [], preview: [], publish: 0 }`, `window.veRender()`, `window.veLang`.
    - Montagem só sob demanda: `window.veOpen()` monta uma vez (`uiKey: 've.texts'`, `own: '#ve-open'`) e chama `toggle(true)`; `#ve-open` chama `veOpen`.
- Helpers no spec: `seed(page, { pub, draft, copy, query })`, `open(page, opts)` (seed, `veOpen()`, `#edx` visível), `calls(page)`, `stored(page, k)`.

- [ ] **Step 1: Failing tests** (pelo inspetor: selecionar com `window.veTexts.select(VE.rt.find(s))`):
  - `site_EditInInspector_DraftOnlyNoSet`: editar `#edx-t0` no botão `.ctas a.btn`. `veCalls.set` vazio; `get` ainda antigo; a página mostra o novo nos 3 `[data-k="cta.talk"]`; o rascunho guardado tem `tx['cta.talk'].v.pt`.
  - `setSite_OnlySpacesDiffer_NoEntry`: `"Vamos  falar? "` não cria `tx`.
  - `free_TextAndPlaceholder_TwoChangesUndoable`: o texto do `p` e o `#edx-ta-placeholder` do `#em` somam 2 em `count()`; Ctrl+Z volta 1.
  - `preview_FollowsEveryStateSwap`: importar, "Apagar todas", Ctrl+Z, voltar ao publicado (Revisar) e descartar deixam o texto de `[data-k="cta.talk"]` igual a `E.tx`, ou ao `COPY` quando não há entrada.
  - `preview_CloseKeeps_ReloadShowsOnOpen`: fechar mantém a prévia. Recarregar com `?owner` sem `veOpen()` mostra o `COPY` (os estilos do rascunho aplicados); `veOpen()` traz a prévia.
  - `site_TargetRemoved_GoesToConfirm`: rascunho com `s` de elemento removido; o botão `#edx-stale` aparece e a entrada fica em `ve.texts.draft`.
  - `boot_PublishedWithTx_IgnoredAndWarned`.
  - `noReview_SiteEdit_CallsSetAtOnce` (`?owner&norev`): `set` chamado e nenhum `tx`.
- [ ] **Step 2: Run** `npx playwright test --config ve/playwright.config.js ve-texts` → FAIL.
- [ ] **Step 3: Implement**:
  - `onField` e o `insertText` de `mkClick`: `b.bind` com `REV` chama `setSite`, sem `REV` chama `A.text.set`.
  - `txFill` e `txStray` mostram `E.tx[id]?.v[lang] ?? A.text.get(el, lang)`.
  - `unChange` trata `site-text` (apaga o idioma e o `orig`).
  - `applyAll` chama `txSync()` depois de `R.applyAll()`, aberto ou fechado. O boot chama `txSync()` nos dois ramos.
  - Notas com revisão: faixa (`:833`) `'Textos do site entram no rascunho.'`. Padrão do inspetor `'Texto do site: muda em todo lugar onde aparece. Vai ao rascunho; publica em Revisar.'`. Sem revisão, as notas ficam como hoje.
- [ ] **Step 4: Run** a suíte nova; depois `ve-mark`, `ve-review` e `ve-select` → verdes sem edição.
- [ ] **Step 5: Commit** `feat(ve): draft site texts with a page preview instead of publishing at once (S11.1 Task 5)`

### Task 6: Revisar, publicar e exportar os textos do site

**Files:** Modify `ve/ve-editor.js`: `rvRows`/`rvSplit` `~765-806`; `rvBoot` `:843`; `rvShow` `:922`; `rvLab`/`rvRow` `:928-950`; `rvMsg`/`rvActs` `:980-1010`; `rvFresh`/`rvExport` `:1025-1045`; `rvApprove` `:1068`. Test: `ve/e2e/ve-texts.spec.js`.

**Interfaces — Consumes:** `diff(pub, draft, site)`, `split(pub, draft, off, site)` com `texts`, `list` (Task 3); `txEl`, `TXM` e o fixture (Task 5).

**Interfaces — Produces:**
- `rvSite() → { [id]: { [lang]: string } }`: `normText(A.text.get(el, lang) ?? '')` para cada entrada de `E.tx` com elemento. `{}` sem `A.text`.
  - `rvRows` passa esse mapa a `diff`, e o memo inclui `JSON.stringify(site)`.
  - `rvSplit` passa o mapa a `split`. O atalho que hoje pula o `split` só vale sem `E.tx`.
- `txSettle() → number`:
  - Apaga, por `VE.review.drop`, os idiomas de `E.tx` iguais ao `rvSite()`.
  - Sem novo passo de Ctrl+Z: `setE(...)`, `applyAll()`, `hist[hi] = snap()` só com `hi >= 0` (no boot, com o painel fechado, `hi` é `-1` e `resetHist` reabre o histórico), `keep()`.
  - Devolve quantos saíram.
  - Roda no fim de `rvBoot`, ao abrir Revisar e depois de cada tentativa de publicar.
- `rvApprove`, depois das checagens:
  1. Para cada linha de `sp.texts` com `txEl`, `A.text.set(el, r.to, r.lang)` em `try`. Sem elemento, a linha é pulada.
  2. `store.publish(sp.state)` sempre, mesmo quando `sp.state` é igual ao publicado.
  3. `txSettle()` no sucesso e na falha. `rv.sent.tx` guarda as linhas de `texts` que seguem no rascunho.
  4. A contagem `n` soma `sp.texts.length`.
- `rvMsg`: com `rv.sent.tx > 0`, acrescenta `` `${n} textos do site não confirmados.` ``.
- Botões:
  - Aprovar exige `rvRows().length`.
  - Exportar habilitado com `sp.rows.length + sp.texts.length` (só exportar) ou `listed([...sp.rows, ...sp.texts])` (normal).
  - `rvFresh` aceita `sp.texts.length`.
  - `rvExport`: `list(rv.pub, sp.state, [...sp.rows, ...sp.texts], MQ)`. `rvRemember` recebe `sp.state`, que vem sem `tx`.
- Linha do Revisar: `rvLab(site-text) = 'Texto do site · ' + (key || sel) + ' · ' + LANG`, com "usado em N" (contagem de `A.text.key`), de → para e caixa própria. Clicar seleciona `txEl`.

- [ ] **Step 1: Failing tests**:
  - `review_SiteText_ListedWithFromTo`: uma linha com `from` = `COPY` e `to` = rascunho.
  - `approve_SiteText_SetThenPublishNoTx`: `veCalls.set` tem 1 chamada por idioma editado antes de `publish`. `ve.texts.pub` sem `tx`. `COPY` com o valor novo. A entrada sai de `ve.texts.draft`. A faixa fica limpa.
  - `approve_AllMarkedWithCss_PublishedHasNoTx`: um CSS mais um texto, tudo marcado.
  - `approve_OnlySiteTexts_PublishCalledOnce`: `veCalls.publish === 1`.
  - `approve_SetNotStored_StaysWithMessage` (`?setdrop`): a entrada fica e aparece "1 textos do site não confirmados" (o texto exato é o da interface).
  - `approve_TxTargetMissing_NoSetEntryStays`.
  - `review_SourceAlreadyEqual_EntryPrunedNoUndoStep`: com `COPY` já igual ao rascunho, abrir Revisar não mostra linha e o rascunho guardado não tem `tx`; Ctrl+Z não traz o valor de volta como linha.
  - `exportOnly_SiteText_InListNoSet` (`?xo`): a lista tem `site-text` com `key` e `lang`, `state` sem `tx`, `veCalls.set` vazio. Exportar fica habilitado com só o texto do site.
- [ ] **Step 2: Run** `npx playwright test --config ve/playwright.config.js ve-texts` → FAIL nos novos.
- [ ] **Step 3: Implement** as interfaces.
- [ ] **Step 4: Run** a suíte nova com `--repeat-each=3`; depois `ve-review`, `ve-select`, `ve-export-only`, `ve-inject` e `ve-stale` → verdes sem edição.
- [ ] **Step 5: Commit** `feat(ve): publish marked site texts through set, then prune what the host confirms (S11.1 Task 6)`

### Task 7: Aba Textos: extração, árvore, filtros e idioma

**Files:** Modify `ve/ve-editor.js`: `VE.texts.extract`; o `build` (`:2442-2456`); `rvShow`; `fill`; os cliques do painel; o `onRender` (`:2841`). Modify `ve/ve-editor.css` (`.edx-tx*`, reusando `.lt-r`/`.lt-st`). Test: `ve/e2e/ve-texts.spec.js`.

**Interfaces — Consumes:** `VE.texts.kindOf/fold/ids/norm` (Task 4); `txId`, `TXM` e o fixture (Task 5).

**Interfaces — Produces:**
- `VE.texts.extract(ctx) → { parts: [{ i, label, sel }], nodes, tree }`.
  - `ctx = { parts: Element[], outer: Element[], label: (i) => string, skip: (el) => boolean, keyOf, text: A.text | null, langs: string[], lang: string | null, notree: RegExp }`.
  - Nó: `{ id, stable?, sel, part, path, tag, kind, attr, src: 'site'|'livre', key, uses, el, empty?: true }`. `part` é `-1` fora das etapas. `tree[i]` é o resultado de `fold` por etapa, com as folhas apontando para o índice em `nodes`.
  - Segue a spec § Regra de extração, passos 1 a 6.
  - O nó do site interno sai quando um ancestral é do site com os mesmos valores em todos os idiomas.
  - `button`/`a` sem texto e sem `aria-label` vira nó `aria-label` vazio, com `empty: true`.
- Cabeçalho do painel: `<span class="edx-seg" role="tablist">` com `data-x="tab" data-v="ed"` "Edição" e `data-v="tx"` `Textos <small id="edx-txt-c"></small>`.
  - Corpo `<div class="edx-body" id="edx-texts" hidden>`.
  - `bodyShow()`: `#edx-review` com `rvOn`; senão `#edx-body` ou `#edx-texts` por `UI.tab`. Gravar com `uiSave()`.
- Barra:
  - `#edx-txq`: busca no valor, na chave e no `tag`.
  - Filtros `data-x="txf" data-v="<kind>"`, com contagem. Rótulos: Botões, Links, Chips, Rótulos e Títulos (ligados); Texto corrido, Símbolos e Ocultos (`attr`, desligados). A escolha fica em `localStorage['<uiKey>.tx']`.
  - Idioma `data-x="txl"` com os 2 primeiros de `langs()`. "Sem tradução N" conta os nós do site com `get` `''` no outro idioma.
  - Sem `A.text.preview` e com `E.tx`, a nota `"Prévia na página indisponível neste host."`, uma vez por sessão.
- Linhas: `.lt-r` com `data-tn="<índice>"`, mostrando o tipo, o valor (`==x==` como `<mark>`), `×N`, o selo `site`/`livre` e `.lt-e` com rascunho.
  - O valor do site é `E.tx[id]?.v[lang] ?? get`. O livre é o da página.
  - Etapa como `.lt-st`; caminho fundido como linha própria. Clicar: `PN.go(part)` e `select(el, false); reveal(el)`.
  - Vazio: o que varreu, mais "Mostrar em Ocultos" quando há nós `empty`.
- Quando extrai: ao abrir a aba; no `onRender`, por `requestAnimationFrame`, só com a aba aberta; sem MutationObserver.
- Medidas: `performance.measure('ve:tx-extract', …)` e `('ve:tx-draw', …)`. Acima de 600 linhas, desenhar só a janela visível (técnica livre).

- [ ] **Step 1: Failing tests**:
  - `tab_Open_DefaultFiltersAndOnlyBranchesWithText`: filtros padrão marcados; `ul.chips` com 3 chips; nenhum ramo sem folha; `#edx-txt-c` com a contagem filtrada.
  - `tab_Choice_SurvivesReload` (`UI.tab` e `.tx`).
  - `tab_SearchFilterAndEn_ShowsNoEn`: a busca `"falar"` dá 3 linhas; ligar Ocultos mostra `placeholder`, `aria-label` e o nome vazio; EN mostra "sem EN" em `cta.go` e "Sem tradução 1".
  - `tab_ClickRow_SelectsAndScrolls`.
  - `tab_NoKeyNoPreview_NoUsesAndNotice` (`?nokey&noprev`): nenhum `×N`, e a nota de prévia depois de um rascunho do site.
  - `tab_ReviewOpen_HidesTab`.
  - `perf_SyntheticPage_WithinBudget`: o teste acrescenta 1.500 elementos a `#list` (300 × `li > a`, `button`, `span`, `p`). Depois 20 vezes `veRender()` mais um quadro. Mediana de `ve:tx-extract` ≤ 8 ms e de `ve:tx-draw` ≤ 16 ms, com Ocultos ligado. A contagem de `.lt-r` no DOM fica menor que o total.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** as interfaces. Visual com os tokens de `#edx`; nada muda no app Layers.
- [ ] **Step 4: Run** a suíte nova e todo o `ve` E2E → verde. Anotar as medianas para o changelog (Task 10).
- [ ] **Step 5: Commit** `feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7)`

### Task 8: Edição na linha e "a confirmar" na aba

**Files:** Modify `ve/ve-editor.js` (a aba da Task 7) e `ve/ve-editor.css`. Test: `ve/e2e/ve-texts.spec.js`.

**Interfaces — Consumes:** a aba e `data-tn` (Task 7); `setTxt`, `setSite`, `staleKeep`, `STL` (Tasks 2 e 5); `VE.mark`.

**Interfaces — Produces:**
- `txOpen(i)`: abre na linha um `<input>`, ou `<textarea>` no modo `lines`. Abre com duplo clique, Enter ou F2 na linha focada.
- No campo, o `keydown` com `stopPropagation`:
  - Enter grava (no `textarea`, Ctrl+Enter).
  - Tab e Shift+Tab gravam e abrem a linha visível seguinte ou anterior.
  - Esc cancela e devolve o foco à linha.
- Gravar:
  - livre `t` chama `setTxt(el, 't', v)`; livre de atributo chama `setTxt(el, attr, v)`;
  - site com `REV` chama `setSite(el, lang, v)`; sem `REV`, `A.text.set(el, v, lang)`.
- Bloco do site: os idiomas empilhados, o da página primeiro.
  - `.edx-aff`: `Texto do site · ${key} · usado em ${N} lugares. Vai ao rascunho; publica em Revisar.`
  - "Ver os N" chama `flash` nos elementos com a mesma chave. "Destacar trecho" aparece quando `marks(el)`, como `mkClick`.
- Um redesenho com campo aberto não troca o campo: o nó editado e o valor digitado ficam.
- Grupo fixo "A confirmar · N" no topo: as chaves de `STL` dos nós e de `TXM`. Os botões "Manter (atualizar)" (`staleKeep`) e "Ver em Alterações" (ação `stale`) atendem esse grupo. Nada sai sozinho.

- [ ] **Step 1: Failing tests**:
  - `inline_Keyboard_EnterTabShiftTabEscF2`: F2 abre; digitar e Tab grava e abre a seguinte; Shift+Tab volta; Esc não grava; Enter grava.
  - `inline_FreeAndPlaceholder_RowsAndUndo`: pela aba, o texto livre e o `placeholder` somam +2 na faixa; Ctrl+Z desfaz; Revisar lista 2 linhas `text`.
  - `inline_SiteText_DraftWithAffNote`: a nota `.edx-aff` com `usado em 3 lugares`; nenhum `set`; Revisar lista `site-text`.
  - `inline_HostRendersWhileOpen_FieldKeepsValue`: com o campo aberto e texto digitado, `veRender()`; o campo e o valor seguem.
  - `confirm_RemovedTarget_ListedAndKept`: remover o `p` do DOM; "A confirmar · 1"; a entrada segue no rascunho.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** as interfaces.
- [ ] **Step 4: Run** a suíte nova e todo o `ve` E2E → verde.
- [ ] **Step 5: Commit** `feat(ve): edit texts in place in the Textos tab (S11.1 Task 8)`

### Task 9: Captura `ve-texts/1`

**Files:** Modify `ve/ve-editor.js`: o retorno de `VE.mount` (`:2855`), o cabeçalho (`:16-31`) e um botão "Exportar textos" (`#edx-rv-tx`) nas ações do Revisar. Create `ve/tools/ve-texts.mjs`, `ve/docs/text-capture.md`. Test: `ve/e2e/ve-texts.spec.js`.

**Interfaces — Consumes:** `VE.texts.extract/merge/ids` (Tasks 4 e 7); `rvSite`, `rv.pub` (Task 6).

**Interfaces — Produces:**
- `ed.capture({ prev } = {}) → Promise<{ file, report }>`. Funciona com o painel fechado.
  - `file` segue a spec § Formato: `format: 've-texts/1'`, `page: location.href`, `capturedAt`, `langs`, `pageLang`, `source: { table: null, stateBase }`, `parts` e `nodes`.
  - `stateBase = VE.hsh(VE.review.form(REV ? rv.pub : E))`.
  - `now`: do site, `get` por idioma. Do livre, `{ '*': pub.txt[sel]?.[attr] ?? E.orig['txt|sel|attr'] ?? valor da página }`.
  - `fp = { s: sigOf(el), l: lang(), x: snip(el) }`.
  - `merge(prev, nodes)` dá `base` e `st`. `el` não vai ao arquivo.
  - `report`: Markdown com etapas, elementos, `data-ve-id`, nós só com `keyOf`, contagem por tipo, ids estáveis X de N, botões sem nome, `edited` e `stale`.
- "Exportar textos" escreve no campo de saída o `file` com `draft` (os valores de `E.tx` e `E.txt` por nó).
- `VE.ed`: o objeto devolvido pelo último `VE.mount`.
- CLI: `node ve/tools/ve-texts.mjs <url> [--open "#ve-open"] [--prev ve-texts.json] -o ve-texts.json`.
  - Usa o `chromium` de `@playwright/test`, a 1440 x 900.
  - Clica `--open` e espera `VE.ed` por até 15 s. Chama `VE.ed.capture({ prev })`.
  - Grava o JSON e `text-report.md` na pasta de `-o`, em UTF-8.
  - Saída 0, ou 2 com o motivo em stderr e nada gravado quando: o editor não abre (repassa "Editor bloqueado pela página" quando o botão mostra isso); `prev` não é `ve-texts/1`; não há etapas.
- `text-capture.md`: frontmatter `type: doc`, `solution: Layers`, `status: draft`. Seções Quando usar, Entradas, Passos, Saídas, Verificação e Limites da spec § `ve/docs/text-capture.md`, com os comandos exatos e o modo manual `copy(JSON.stringify((await VE.ed.capture()).file))`.

- [ ] **Step 1: Failing tests**:
  - `capture_InPage_SameCountsAsTab`: `VE.ed.capture()` com a contagem por tipo igual à da aba (todos os filtros ligados), `stable === false` só nos nós sem chave, `uses` 3 em `cta.talk`.
  - `capture_WithPrev_EditedAndStale`: `prev` com um nó a mais e uma base diferente dá um `stale` e um `edited`.
  - `exportTexts_HasDraft`.
  - `tool_FixtureUrl_WritesBothFiles`: `spawnSync(process.execPath, [tool, 'http://127.0.0.1:5181/fixtures/texts.html?owner', '-o', tmp])` sai 0, e os dois arquivos existem.
  - `tool_PrevWrongFormat_Exit2NothingWritten`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** as interfaces e o doc.
- [ ] **Step 4: Run** a suíte nova → PASS. Abrir `text-capture.md` e conferir que cada comando citado existe.
- [ ] **Step 5: Commit** `feat(ve): capture the page texts as ve-texts/1 from the mounted editor (S11.1 Task 9)`

### Task 10: Adaptador do bm, contrato, changelog e verificação

**Files:** Modify `ve/adapters/bm-site.js` (`:4`, `:43-56`), `ve/README.md` (`:18`, `:103-126`, tabela de arquivos), `ve/docs/aplicar-no-fonte.md` (`:34`, `:92-104`, `:110`), `ve/ve-editor.js` (cabeçalho `:16-31`: `text.key`, `text.preview`, as obrigações de `get` e `publish`, a normalização). Create `changelog.d/feature-261212-0-s11-1-ve-text-panel.md`.

- [ ] **Step 1:** `bm-site.js`:
  - `key: veKey`.
  - `preview`: um mapa `PREV` fora de `copyFor`, reaplicado depois de cada render por `veRender`. Sem `mark` nem `save`.
  - A nota nova: `'Texto do site: muda em todo lugar onde aparece, vai ao rascunho e publica em Revisar (copy.json).'`.
  - A premissa de durabilidade (spec § Contrato) junto da ressalva de `:4`.
  - `get` fica como está.
- [ ] **Step 2:** `README.md` e o cabeçalho do editor:
  - A API: `VE.texts`, `VE.ed`, `ed.capture`.
  - O fluxo do rascunho e da poda, no lugar de "publicam na hora".
  - `text.key` e `text.preview`, a normalização e as obrigações de `get` e `publish`.
  - Na tabela de arquivos: `tools/ve-texts.mjs`, `docs/text-capture.md` e os fixtures `texts.*`.
  - `aplicar-no-fonte.md`: o kind `site-text` (grava `val` na tabela do host em `key`/`lang`, ou no literal sem `key`; não há camada a podar), `placeholder` nos Limites e a entrada opcional `ve-texts/1` ("se o mesmo texto vier nas duas entradas, vale a lista").
- [ ] **Step 3:** changelog (skill `changelog-draft`) com:
  - `### Added`: aba Textos, `ve-texts/1`, captura, `placeholder`.
  - `### Changed`: o texto do site vai ao rascunho; cabeçalhos.
  - `### Perf`, measured: as medianas da Task 7 (`extract`, desenho de 400 linhas) e o custo de `txSync` O(entradas de `tx`).
- [ ] **Step 4 (Mechanical):** rodar e devolver o `exit_code` e a cauda da saída de cada comando:
  - `npm test`;
  - `npx vitest run --config ve/vitest.config.js`;
  - `npx playwright test --config ve/playwright.config.js`;
  - `npx playwright test --config ve/playwright.config.js ve-texts --repeat-each=3`.

  O baseline do bm segue coberto por `ve-runtime.test.js`.
- [ ] **Step 5: Commit** `docs(ve): document the text panel contract, capture and bm preview (S11.1 Task 10)`

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1, 2, 4 | gen | Standard | Workhorse (`claude-sonnet-5-5`) | CSS com E2E, runtime e regras puras com testes |
| 3, 5, 6 | gen | Standard | Workhorse (`claude-sonnet-5-5`) | review, rascunho e publicação; testes escritos junto |
| 7, 8, 9 | gen | Standard | Workhorse (`claude-sonnet-5-5`) | UI da aba, teclado, perf e ferramenta |
| 10 | gen | Standard | Workhorse (`claude-sonnet-5-5`) | adaptador e docs de contrato pedem julgamento |
| 10. Rodar as suítes (Step 4) | gen | Mechanical | Executor (`claude-haiku-5-5`) | rodar comandos e resumir com `exit_code` |
| 3, 5, 6. Revisão por task | review | Architectural | Architect (`claude-opus-5-5`) | risco de `tx` no publicado ou de perder edição |
| 1, 2, 4, 7, 8, 9, 10. Revisão por task | review | Architectural | Architect (`claude-opus-5-5`) | verifier ≥ generator |
| Pre-merge review | review | Architectural | Architect (`claude-opus-5-5`) | verifier ≥ generator, branch inteira |

> [!DECISION] gh-issue-gate
> Issue-worthy: **Yes**. É recurso novo em mais de 2 arquivos e muda o contrato do adaptador (`text.set`, `text.key`, `text.preview`).
> Draft to be created (via `gh-issue-gate`):
> - **Title**: `feat: ve text panel with draft site texts and ve-texts/1 capture`
> - **Labels**: enhancement
> - **Milestone**: (none)
> - **Body**:
>
> ## Context
> Labels and texts are edited one element at a time in the ve inspector. Site texts bound to the host's translation table publish on every keystroke, outside the draft and the review.
>
> ## Proposal
> - A "Textos" tab in the editor panel lists the page's labels and texts as a pruned tree, with search, kind filters and a language switch, and edits them in place.
> - Site texts go to the draft (`tx`, never published). "Revisar" shows them as `site-text` rows. Approving calls the host's `text.set`, then publishes, then prunes what the host confirms.
> - `ed.capture()` and `ve/tools/ve-texts.mjs` write a `ve-texts/1` snapshot.
> - Section headers get a taller, readable style.
>
> ## Acceptance criteria
> - [ ] On hosts with draft and review (`store.published` + `publish`), editing a site text never calls `text.set` before approval and the page previews it (with `text.preview`); hosts without review keep calling `text.set` on each edit
> - [ ] The published state never contains `tx`; the bm CSS baseline (9671 bytes, `877d40e401e3f248`) is unchanged
> - [ ] Approve calls `set` once per edited language, then `publish`, and unconfirmed texts stay in the draft
> - [ ] Export-only lists `site-text` rows with `key` and `lang`
> - [ ] `ve-texts.mjs <url> -o file` writes `ve-texts/1` and a report; the tab's counts match the capture
> - [ ] `placeholder` is editable; text extraction ≤ 8 ms and drawing 400 rows ≤ 16 ms on a 1,500-element page
>
> ## Refs
> - Spec: `docs/superpowers/specs/2026-12-12-s11-1-ve-text-panel-design.md`
> - Plan: `docs/superpowers/plans/2026-12-12-s11-1-ve-text-panel.md`

> [!DECISION] phase-intake
> Classificação: **meso** `S11.1` sob a **macro nova** `S11 Textos e identificação no editor ve`, alvo **Unreleased**. As duas linhas já estão registradas no roadmap (commit `cdfced5`). Não é fork de linha existente.

> [!DECISION] execution
> Method: **Subagent-driven** por padrão; Native só por nota do revisor (a linha Mechanical vai para o `executor`).
