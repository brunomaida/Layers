---
title: "Plano S10.7 — Testes da checagem de edições velhas"
type: plan
solution: Layers
status: draft
created: 2026-12-05
---

# S10.7 · Testes da checagem de edições velhas do `ve/`

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

[Spec](../specs/2026-12-05-s10-7-checagem-velhas-design.md) · [Pedido](../../text-specs/2026-12-05-s10-7-checagem-velhas.md).

**Goal:** Cobrir a checagem de edições velhas de `ve/ve-editor.js` com E2E e corrigir D1, D2 e D3.

**Architecture:** Testes caixa-preta sobre uma página host própria, que semeia o `localStorage` e lê DOM e estado salvo. A correção são três partes em `ve/ve-editor.js`, num só commit.

**Tech Stack:** JavaScript ES2020 sem build, Playwright (`ve/playwright.config.js`), servidor `ve/tools/serve.mjs` (porta 5181).

## Global Constraints

- Só `ve/`, mais `docs/` e `changelog.d/`. Nada em `index.html`, `support.js`, `lib/`, `test/`, `e2e/`, `package.json`. Sem dependência nova.
- Não alterar `ve/ve-runtime.js`, o formato do estado, o visual do editor nem `ve/fixtures/bm-style.v3.json`.
- Nomes de teste `Metodo_Cenario_Esperado`. Comentários e commits em EN; docs em PT-BR.
- Commits: Conventional, com `(S10.7 Task N)` no assunto. **Nunca** trailer `Claude-Session` ou `Co-Authored-By`: o hook recusa.
- Gate antes de cada commit: `npm test` e `npx vitest run --config ve/vitest.config.js`.
- Não adicionar ao git `e2e/menu-visual.spec.js-snapshots/` nem `layers-finall-localcopy.zip`.

## Review Focus

- Refazer (Ctrl+Y) depois de desfazer um "Manter": continua confirmado (Task 2).
- Duas edições na mesma chave, descartar uma: a chave continua marcada (Task 1).
- Limpeza de `orig` de uma chave não toca descendentes nem ids com o mesmo prefixo, como `#cv` e `#cv2` (Task 2).
- `store.load` com falha: as chaves antigas continuam conferidas (Tasks 1 e 2).
- Colar num destino que o editor recusa faria o teste de D3 passar sem colar: o teste confere que a cópia existe no estado (Task 2).

## Context

A checagem (`staleCheck`, `fpDiff`, `fpLab`, `stampNew`, `legacy`) é privada de `VE.mount` e não tem teste. Causa dos defeitos e decisões: ver a spec.

Reuses: `ve/playwright.config.js`, `ve/tools/serve.mjs`, `VE.hsh`, `ed.toggle()`, `ed.select(el)`, `ed.json()`.
ADRs: 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`.
Out of scope: itens pendentes de `ve/docs/comparacao-layers-ve.md`; gate de commit para os E2E.

## Design: Architecture & Flows

```
ve-stale.spec.js ──seed──▶ localStorage['ve.stale'] ──▶ stale-adapter.js ──▶ VE.mount
       ▲                                                                       │
       └──── #edx-stale · #edx-ch li · estado salvo · window.veSaves ◀─────────┘
```

```
T1 fixtures + testes que passam hoje ─▶ T2 testes vermelhos + correção ─▶ T3 docs ─▶ T4 gates
```

---

### Task 1: Fixtures e testes de caracterização

**Files:**
- Create: `ve/fixtures/stale.html`, `ve/fixtures/stale-adapter.js`
- Create: `ve/e2e/ve-stale.spec.js`

**Interfaces:**
- Produces: página `/fixtures/stale.html`; `window.veStale` (o `ed` do editor); `window.veSaves` (número); chave de `localStorage` `ve.stale`; os helpers e constantes do spec abaixo, usados pela Task 2.

- [ ] **Step 1: Criar `ve/fixtures/stale.html`**

A estrutura é contrato: as chaves dos testes são caminhos `nth-child`.

```html
<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>VE · checagem de edições velhas</title>
<link rel="stylesheet" href="../ve-editor.css">
<style>
  body { margin: 0; font: 16px/1.5 system-ui, sans-serif; }
  #page > section { padding: 8px 24px; }
  .grid > .c { display: inline-block; padding: 4px 10px; }
  .dest { min-height: 40px; border: 1px dashed #888; }
</style>
</head>
<body>
<main id="page">
  <!-- #cv and #soc mimic the bm site AFTER it changed (ve/docs/comparacao-layers-ve.md) -->
  <section id="cv"><h2>Currículo</h2><p class="cv-t">Frase nova, no lugar da antiga.</p><p class="cv-h">Tecnologia, gestão de portfólio e projetos</p><p>Fim do bloco.</p><section><h3>Antes</h3></section><section><h3>Depois</h3><ul><li><a href="#"><span><span><span>um</span></span></span></a></li><li><a href="#"><span><span><span>dois</span><span class="bn">SportCore</span></span></span></a></li></ul></section></section>
  <section id="soc"><p><span>Rede</span> <span>·</span> <span>Projetos esportivos · desde 2023</span></p></section>
  <section id="lab"><p class="old">Alfa texto original</p><p>Sem classe texto atual</p><div class="grid"><span class="c">1</span><span class="c">2</span><span class="c">3</span></div><div class="dest"></div><p class="on">Estado ativo</p></section>
</main>
<script src="../ve-runtime.js"></script>   <!-- in <body>: the runtime observes document.body when it loads -->
<script src="../ve-editor.js"></script>
<script src="stale-adapter.js"></script>
</body>
</html>
```

- [ ] **Step 2: Criar `ve/fixtures/stale-adapter.js`**

```js
/* Test host for the stale-edit check. Query: ?lang=, ?legacy= (legacyLang), ?loadfail (store.load rejects). */
(function () {
  'use strict';
  const KEY = 've.stale', Q = new URLSearchParams(location.search), SC = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
  const read = () => JSON.parse(localStorage.getItem(KEY) || 'null');
  window.veSaves = 0;
  VE.apply(read(), { scopes: SC });
  window.veStale = VE.mount({
    root: '#page', pages: '#page > section', scopes: SC,
    lang: () => Q.get('lang') || 'pt-BR', legacyLang: Q.get('legacy'),
    store: {
      load: () => (Q.has('loadfail') ? Promise.reject(new Error('load')) : Promise.resolve(read())),
      save: (st) => { window.veSaves++; localStorage.setItem(KEY, JSON.stringify(st)); return Promise.resolve(); }
    },
    canEdit: () => Promise.resolve(true)
  });
})();
```

- [ ] **Step 3: Criar o cabeçalho de `ve/e2e/ve-stale.spec.js`**

```js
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
```

- [ ] **Step 4: Escrever os testes de caracterização**

Cada linha é um `test`. `fp` e `flaggedPlus` vêm do cabeçalho. "contém T" quer dizer `showStale(page)` e `await expect(stale(page).first()).toContainText(T)`.

| Teste | Semente / passos | Asserções |
|---|---|---|
| `staleCheck_PublishedSiteKeys_FlagsExactlySix` | semente publicada (abaixo) | `expectStale(6)`; `#edx-ch-n` = `9 · 6 a confirmar`; `stale` com `Mudou: era p.cv-h` = 1; com `Não encontrado na página.` = 5 |
| `staleCheck_OpenAndReview_SavesNothing` | semente publicada; ler a string de `KEY` e `veStale.json()` antes de abrir; abrir; `showStale` | `veSaves` = 0; string e `json()` iguais |
| `fpDiff_OtherTagOrClass_Flagged` | `fp(P1,'div.old','')`, `fp(P1,'p.other','')`, `fp(P1,'p','')` (um `open` cada) | `expectStale(1)` nos três |
| `fpDiff_StateClassOrNewText_NotFlagged` | `fp(P5,'p','')`; `fp(P1,'p.old','qualquer outro')` | `expectStale(0)` |
| `fpDiff_ClasslessTextChanged_FlaggedInSameLanguage` | `fp(P2,'p','Texto antigo diferente')` | `expectStale(1)`; com `?lang=en`: 0 |
| `fpDiff_ClasslessPrefixEmptyOrTextEdit_NotFlagged` | `fp(P2,'p','Sem classe')`; `fp(P2,'p','')`; `{ ...fp(P2,'p','Texto antigo diferente'), txt: { [P2]: { t: 'Outro' } } }` | `expectStale(0)` nos três |
| `fpLab_LegacyLabelWithAndWithoutPrefix_Flagged` | `edit(P1,'p.gone · x')`; `edit(P1,'todos iguais: p.gone · x')` | `expectStale(1)`; `stale` contém `Mudou: era p.gone` |
| `fpLab_OrderLabelOnly_Flagged` | `{ v:4, ord:{ b:{ [GRID]: ORD(3,'div.antiga · 123') } } }` | `expectStale(1)`; contém `Mudou: era div.antiga` |
| `fpLab_ClasslessLegacyText_NeedsLegacyLang` | `edit(P2,'p · Texto antigo diferente')`, sem e com `?legacy=pt-BR` | 0 e 1 |
| `staleCheck_OrderItemCountChanged_Flagged` | `ord` com `ORD(4,'div.grid · 123')` | contém `O bloco agora tem 3 itens; a ordem foi feita com 4.` |
| `staleCheck_PatternWithoutElements_Flagged` | `{ v:4, pat:{ b:{ 'p.nope': RED } } }` | `expectStale(1)`; contém `Não encontrado na página.` |
| `staleCheck_MoveTargetMissing_OwnMessage` | `{ v:4, mov:{ b:{ [P1]:{ to:'#lab > div:nth-child(9)', i:0 } } }, lab:{ [P1]:'p.old · Alfa' } }` | contém `O bloco de destino não existe mais na página.` |
| `liveKey_CopyOfOtherWidth_Skipped` | `page.goto('/fixtures/stale.html')`; `h = VE.hsh(P1)` via `page.evaluate`; chave `` `[data-ccm-d="${h}-1"] > span:nth-child(1)` `` em `els.b`, com `dup:{ m:{ [P1]:[1] } }`; repetir com `dup:{ d:... }` | `m`: 0; `d`: 1 |
| `drop_OneOfTwoEdits_RemovesOnlyThatOne` | `flaggedPlus({ [GRID]: RED }, { [GRID]: 'div.grid · 123' })`; `drop` | `expectStale(0)`; `saved.els.b` sem P1 e com GRID |
| `drop_OneOfTwoPropsOnSameKey_StaysFlagged` | `flaggedPlus({ [P1]: { ...RED, 'font-size': '20px' } })`; `drop` | `expectStale(1)` |
| `staleKeep_FlaggedKey_RewritesFingerprintAndUndoRestores` | `FLAGGED`; `keep` | 0; `saved.fp[P1].s` = `p.old`; `saved.lab[P1]` começa com `p.old · `; `undo` → 1 |
| `stampNew_NewEdit_GetsFingerprintAndLegacyStaysUnstamped` | `FLAGGED`; `hide(CELL1)` | `saved.fp[CELL1]` definido; `saved.fp[P1]` indefinido; badge 1 |
| `stampNew_KeyLeavesState_FingerprintDeleted` | `fp(P1,'div.old','')`; `drop` | `saved.fp[P1]` indefinido |
| `undo_AfterDrop_StaysFlagged` | `FLAGGED`; `drop`; `undo`; `twoEdits` | badge 1; `saved.fp[P1]` indefinido |
| `undo_AfterDeleteAll_StaysFlagged` | `FLAGGED`; `ioSection`; dois cliques em `#edx-rst`; `settle`; `undo`; `twoEdits` | idem |
| `undo_AfterRestoreRemoved_StaysFlagged` | `{ v:4, del:{ b:{ [P1]:1 } }, lab:{ [P1]:GONE } }`; clicar `[data-x="undel"]`; `settle`; `undo`; `twoEdits` | idem |
| `load_StoreFails_LegacyKeyStillFlagged` | `FLAGGED` com `?loadfail` | `expectStale(1)` |

`ORD = (n, rotulo) => ({ n, order: [2, 1, 3], orig: [1, 2, 3], disp: '', rotulo })`.

Semente publicada (chaves e rótulos reais, só leitura do arquivo):

```js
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
```

- [ ] **Step 5: Rodar**

Run: `npx playwright test --config ve/playwright.config.js ve-stale`
Expected: todos passam com `ve-editor.js` intocado. Um que falhe é erro de fixture ou de teste; se for comportamento real do editor, parar e reportar, sem ajustar a asserção.

- [ ] **Step 6: Gate e commit**

```bash
npm test && npx vitest run --config ve/vitest.config.js
git add ve/fixtures/stale.html ve/fixtures/stale-adapter.js ve/e2e/ve-stale.spec.js
git commit -m "test(S10.7): cover the stale-edit check in the VE editor (S10.7 Task 1)"
```

### Task 2: Testes vermelhos de D1, D2 e D3 e a correção

**Files:**
- Modify: `ve/ve-editor.js` (`staleCheck`, `stampNew`, `restore`, o ramo de erro de `ready`)
- Test: `ve/e2e/ve-stale.spec.js`

**Interfaces:**
- Consumes: helpers e constantes da Task 1.

- [ ] **Step 1: Escrever os testes vermelhos**

`MOVED = (fpP1) => ({ v:4, els:{ b:{ [P1]:{ translate:'5px 0px' } } }, orig:{ ['b|'+P1+'|translate']:'9px 9px' }, lab:{ [P1]:GONE }, ...fpP1 })`. "Reeditar" = `select(P1)` e `page.keyboard.press('ArrowRight')`. Ler o badge **logo após** reeditar, sem outra edição no meio.

| Teste | Passos | Asserções |
|---|---|---|
| `drop_LegacyKeyReedited_NotFlaggedAndFreshOrigin` | `MOVED({})`; `drop`; reeditar | `expectStale(0)`; `saved.orig['b\|'+P1+'\|translate']` = `none`; depois, `settle`: `saved.fp[P1].s` = `p.old` e `saved.lab[P1]` começa com `p.old · ` |
| `drop_FingerprintedKeyReedited_NotFlagged` | `MOVED({ fp:{ [P1]:{ s:'p.gone', x:'', l:'pt-BR' } } })`; `drop`; reeditar | idem |
| `drop_TextEdit_ForgetsStoredOriginal` | `{ v:4, txt:{ [P1]:{ t:'Novo' } }, orig:{ ['txt\|'+P1+'\|t']:'valor antigo' }, lab:{ [P1]:GONE } }`; `drop` | `saved.orig['txt\|'+P1+'\|t']` indefinido |
| `undo_AfterKeep_StaysFlagged` | `FLAGGED`; `keep`; `undo`; `twoEdits` | badge 1; `saved.fp[P1]` indefinido |
| `undo_AfterImport_StaysFlagged` | `FLAGGED`; `ioSection`; `fill('#edx-io', JSON.stringify(edit(GRID,'div.grid · 123')))`; clicar `[data-x="imp"]`; `settle`; `undo`; `twoEdits` | idem |
| `load_StoreFails_EditsDoNotConfirmLegacyKey` | `FLAGGED` com `?loadfail`; `twoEdits` | idem |
| `paste_FlaggedKey_CopyNotFlagged` | `FLAGGED`; `select(P1)`; `Control+c`; `select(DEST)`; `Control+v`; `settle` | `Object.keys(saved.mov.b)` com 1 chave `[data-ccm-d=`; badge 2 (linha CSS e linha "cópias" da original); `showStale`: nenhuma `stale` cujo `.ch-t` tenha `title` começando com `[data-ccm-d=`; `hide(CELL1)` → badge 2 |
| `staleCheck_OrphanLabel_ReeditNotFlagged` | `{ v:4, lab:{ [P1]:'p.gone · x' } }`; reeditar | `expectStale(0)` |

E os dois guardas que passam antes e depois:

| Teste | Passos | Asserções |
|---|---|---|
| `redo_AfterUndoneKeep_StaysConfirmed` | `FLAGGED`; `keep`; `undo`; clicar `#edx-redo`; `settle`; `hide(CELL1)` | `expectStale(0)`; `saved.fp[P1].s` = `p.old` |
| `drop_Key_KeepsDescendantOrigin` | `D = P1 + ' > span:nth-child(1)'`; `flaggedPlus({ [D]: RED }, {}, { orig: { ['b\|'+D+'\|color']: 'rgb(1, 2, 3)' } })`; `showStale`; `stale(page).filter({ hasText: 'Mudou' }).locator('[data-x="chdrop"]').click()`; `settle` | `saved.orig['b\|'+D+'\|color']` continua `rgb(1, 2, 3)` |

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx playwright test --config ve/playwright.config.js ve-stale`
Expected: os 8 testes da primeira tabela falham; todo o resto passa. Registrar a mensagem de cada falha: tem de ser o badge, o `fp` ou o `orig`, não seletor ou timeout de UI.

- [ ] **Step 3: Corrigir `ve/ve-editor.js`**

Quatro trechos; as âncoras são únicas.

Em `staleCheck()`, a linha do `const f`:

```js
        const f = E.fp[k] || (LEG.has(k) ? fpLab(E.lab[k] || ordLab(k)) : null); if (!f) continue;   // the label speaks only for keys that came without a fingerprint
```

`stampNew()` inteira:

```js
    function stampNew() {   // a key edited in this session gets its fingerprint; a key gone from the state is forgotten
      const ks = keysOf(E);
      for (const k of ks) if (!E.fp[k] && !LEG.has(k)) { const el = R.find(k); if (el) E.fp[k] = fpOf(el); }
      for (const k of new Set([...Object.keys(E.fp), ...LEG])) {
        if (ks.has(k)) continue;
        delete E.fp[k]; delete E.lab[k]; LEG.delete(k);
        const pre = [...SCS.map((sc) => `${sc}|${k}|`), `txt|${k}|`];   // the trailing bar spares descendants and ids sharing a prefix (#cv, #cv2)
        for (const o in E.orig) if (pre.some((p) => o.startsWith(p))) delete E.orig[o];
      }
    }
```

`restore()` inteira:

```js
    function restore(j) { R.restoreAllTxt(Object.keys(E.txt)); setE(VE.norm(JSON.parse(j))); legacy(); applyAll(); btns(); keep(); }
```

No fim do boot, o ramo de erro:

```js
    }, () => { E = R.e; legacy(); });
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx playwright test --config ve/playwright.config.js --repeat-each=3`
Expected: tudo passa nas 3 repetições, inclusive `ve-smoke.spec.js`.

- [ ] **Step 5: Gate e commit**

```bash
npm test && npx vitest run --config ve/vitest.config.js
git add ve/ve-editor.js ve/e2e/ve-stale.spec.js
git commit -m "fix(S10.7): keep stale-edit warnings until the owner acts (S10.7 Task 2)"
```

### Task 3: Changelog e README do `ve/`

**Files:**
- Create: `changelog.d/fix-261205-0-s10-7-checagem-velhas.md`
- Modify: `ve/README.md` (tabela "Arquivos")

- [ ] **Step 1: Escrever o fragmento**

Frontmatter `adr: none`. Blocos:

- `### Fixed`, três itens (D1, D2, D3 como na tabela da spec, em PT-BR), cada um com `Root-cause: #NA · Regression-test: ve/e2e/ve-stale.spec.js::<teste>`; testes: `drop_LegacyKeyReedited_NotFlaggedAndFreshOrigin`, `undo_AfterKeep_StaysFlagged`, `paste_FlaggedKey_CopyNotFlagged`.
- `### Perf`, um bullet: `- N/A — conferência e limpeza por chave editada no commit do editor; nenhum código do app nem do runtime dos visitantes muda.`

- [ ] **Step 2: Acrescentar ao `ve/README.md`**

Depois da linha de `fixtures/host.html`:

```markdown
| `fixtures/stale.html`, `fixtures/stale-adapter.js` | Página host dos testes da checagem de edições velhas (`e2e/ve-stale.spec.js`). |
```

- [ ] **Step 3: Commit**

```bash
npm test && npx vitest run --config ve/vitest.config.js
git add changelog.d/fix-261205-0-s10-7-checagem-velhas.md ve/README.md docs/_index.md
git commit -m "docs(S10.7): record the stale-check fixes (S10.7 Task 3)"
```

### Task 4: Gates finais

**Files:** nenhum.

- [ ] **Step 1: Rodar e resumir, cada comando com `exit_code` e o fim da saída**

```bash
npm test
npx vitest run --config ve/vitest.config.js
npx playwright test --config ve/playwright.config.js
git status --short
```

Expected: três `exit_code` 0; `git status` só com os dois itens não rastreados de antes.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1 | gen | Standard | Workhorse | autoria de testes e fixtures |
| 2 | gen | Standard | Workhorse | correção de estado e testes de regressão |
| 3 | gen | Standard | Workhorse | prosa de docs |
| 4 | gen | Mechanical | Executor | rodar comandos e resumir; o chamador valida `exit_code` |
| 1-3 (rows) | review | Architectural | Architect | revisão por tarefa |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

> [!DECISION] execution
> Method: **Subagent-driven**.
