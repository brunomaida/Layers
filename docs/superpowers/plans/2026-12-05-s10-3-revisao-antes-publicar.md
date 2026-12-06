---
title: "Plano S10.3 — Revisão antes de publicar"
type: plan
solution: Layers
status: draft
created: 2026-12-05
---

# S10.3 · Revisão antes de publicar no editor do `ve/`

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

[Spec](../specs/2026-12-05-s10-3-revisao-antes-publicar-design.md) · [Pedido](../../text-specs/2026-12-05-s10-3-revisao-antes-publicar.md) · [Mock aprovado, proposta A](../../../ve/docs/mock/s10-3-revisao.html) · issue #102.

**Goal:** Edições ficam em rascunho neste navegador; o dono revê o que difere do publicado e aprova para publicar.

**Architecture:** A diferença é lógica pura (`VE.review`) no topo de `ve-editor.js`, testada no Vitest. O `mount` ganha um controlador que só existe quando o adaptador traz `store.published` e `store.publish`. Sem os dois, o editor se comporta como hoje.

**Tech Stack:** JavaScript ES2020 sem build, Vitest (`ve/vitest.config.js`), Playwright (`ve/playwright.config.js`, servidor `ve/tools/serve.mjs`, porta 5181).

**Spec:** `docs/superpowers/specs/2026-12-05-s10-3-revisao-antes-publicar-design.md`. A spec manda; este plano a detalha.

## Global Constraints

- Só `ve/`, mais `docs/` e `changelog.d/`. Nada em `index.html`, `support.js`, `lib/`, `test/` e `e2e/` **da raiz**, `package.json`. Sem dependência nova.
- Estado v4 sem mudança de formato. `VE.css(VE.norm(fixtures/bm-style.v3.json))` continua com 9671 bytes, sha256 `877d40e401e3f248…`.
- Runtime sem UI nem rede. Nada é apagado, confirmado ou publicado sem ação do dono.
- Sem `store.published` **e** `store.publish`: `load`, `save`, textos e interface iguais aos de hoje.
- Textos de interface: os do mock, copiados como estão neste plano. Classes CSS novas usam os tokens de `ve-editor.css`.
- Nomes de teste `Metodo_Cenario_Esperado`. Comentários e commits em EN; docs em PT-BR.
- Commits: Conventional, com `(S10.3 Task N)` no assunto. **Nunca** trailer `Claude-Session` ou `Co-Authored-By`: o hook recusa.
- Gate antes de cada commit: `npm test` e `npx vitest run --config ve/vitest.config.js`.
- Não adicionar ao git `e2e/menu-visual.spec.js-snapshots/` nem `layers-finall-localcopy.zip`.
- `ve-editor.js` é grande: edite com âncoras únicas.

## Review Focus

- `save` rejeita (cota do `localStorage`): aparece "Não foi possível guardar o rascunho.", a edição fica na tela e a seguinte tenta gravar de novo (Task 2).
- Voltar um texto ao publicado mostra o texto **publicado**, não o da página original (Task 3).
- Voltar uma cópia com o elemento dela selecionado: sem erro de página, seleção some (Task 3).
- Duplo clique em "Aprovar e publicar": `publish` é chamado uma vez (Task 4).
- Rascunho guardado com JSON inválido: o editor abre com o publicado, sem erro de página (Task 5).

## Context

Hoje `keep()` chama `store.save` a cada commit, e o adaptador publica. Decisões, estados da interface e desvios do mock estão na spec.

Reuses: `summary()`, `purge`, `restore`, `legacy`/`staleCheck`/`staleKeep`, a ação `chsel`, `.edx-cf`, `VE.norm`, `VE.hsh`, `ve/e2e/ve-stale.spec.js` como padrão de E2E.
ADRs: 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`.
Out of scope: desfazer publicação; publicar item a item; rascunho em outro computador; aviso do host com o editor fechado; textos do `A.text` no rascunho; celular.

## Design: Architecture & Flows

```
                    ┌──────────────── VE.mount ─────────────────┐
 store.load() ─────▶│ E (rascunho) ─┐                           │
 store.save(E) ◀────│   fila        ├─▶ VE.review.diff ─▶ faixa │
 store.published() ▶│ pub (publicado)┘        │          revisão│
 store.publish(E) ◀─│ aprovar                 └─▶ group/revert  │
                    └───────────────────────────────────────────┘
```

```
T1 VE.review ─▶ T2 rascunho + faixa ─▶ T3 revisão ─▶ T4 aprovar ─▶ T5 adaptadores + docs ─▶ T6 gates
```

---

### Task 1: `VE.review`, a diferença pura

**Files:**
- Modify: `ve/ve-runtime.js` (mover `isCp` e `cpKey` para antes de `if (typeof document === 'undefined') return;` e publicá-los como `VE.isCp`, `VE.cpKey`; continuam também em `R`)
- Modify: `ve/ve-editor.js` (IIFE, `VE.review`, `summary` e `keysOf` saem do `mount`)
- Create: `ve/test/ve-review.test.js`

**Interfaces:**
- Produces:
  - O IIFE de `ve-editor.js` recebe `typeof window !== 'undefined' ? window : globalThis`; define `VE.review` quando há `VE`, e só depois faz `if (!VE.rt) return;`.
  - `VE.review.summary(state, mq) → row[]`: a saída de hoje, sem mudança. No `mount`: `const summary = (e) => VE.review.summary(e, MQ);`.
  - `VE.review.keysOf(state) → Set<string>`; no `mount`: `const keysOf = VE.review.keysOf;` (usado por `staleCheck`, `stampNew`, `legacy` e `pasteCopy`).
  - `VE.review.form(x) → string`: `JSON.stringify(VE.norm(x))`; `null` = `VE.newState()`.
  - `VE.review.diff(pub, draft) → Row[]`: estados normalizados.
  - `diff`, `group` e `revert` aceitam `null` em `pub` e em `draft` (= `VE.newState()`).
  - `VE.review.group(rows, pub, draft) → { row: Row, children: Row[] }[]`
  - `VE.review.revert(pub, draft, rows) → { state, txt: string[] }`
  - `VE.review.nextId(draft, pub, key) → number`: 1 + maior id de cópia de `key` em qualquer escopo de `draft` e `pub` (`pub` pode ser `null` ou `undefined`).
  - `Row = { rid, kind, op: 'add'|'change'|'remove', scope, sel, prop, id?, target?, from, to }`
    - `kind`: os de `summary` (`css`, `css-todos-iguais`, `hide`, `order`, `move`, `copy`, `text`, `style`, `style-def`) mais `style-name`, `ref`, `rule-order` e `move-home` (só em `group`).
    - `sel`/`id`/`prop` seguem `summary`: em `style`, `sel` = chave e `id` = estilo; em `style-def` e `style-name`, `sel` = estilo (`prop` de `style-name` = `'nome'`); em `text`, `prop` = `text` ou o atributo; `ref` tem `prop: 'fp'`; `rule-order` tem `sel: ''`.
    - `rid = JSON.stringify([kind, scope, sel, prop, id || ''])`.
    - `from` = valor publicado, senão o original de `orig`, senão `''`; `to` = valor do rascunho, senão `''`.

Regras (spec § `VE.review`):

- Compara as entradas do estado, nunca `from`/`to` de `summary`. `ord`: `order`, `n`, `disp`. `mov`: `to`, `i`. `dup`: lista de ids na ordem guardada. `use`: presença por (chave, id).
- Um estilo conta se tem propriedade ou uso; senão é ausente dos dois lados.
- `ref`: chave em `keysOf` dos dois lados e `draft.fp[k]` definido e diferente de `pub.fp[k]`.
- `rule-order` (uma só linha): a ordem das chaves comuns difere em `els`/`pat` por escopo, em `sty`, ou nas propriedades de uma chave comum.
- `group`: para cada linha `copy`, ids acrescentados e tirados formam prefixos `VE.cpKey(sel, id)`; é filha a linha com `sel` igual ao prefixo ou começando em `prefixo + ' > '`, ou `move` com `target` assim. Para id tirado, cada `mov` do rascunho com `to` sob o prefixo e sem linha vira filha `move-home`. Para `style-name` `add` ou `remove`, são filhas as linhas `style` com aquele `id` e `style-def` com aquele `sel`. Cada linha tem no máximo um pai; cópia de chave mais curta primeiro.
- `revert`: nunca altera `pub` nem `draft`; devolve cópias profundas.
  - Linha `copy`: para cada id acrescentado ou tirado, apaga do estado tudo sob o prefixo (`els`, `del`, `ord`, `mov`, `txt`, `use`, `lab`, `orig`, `fp`) e repõe o que `pub` tem sob ele; depois `dup[scope][sel]` = o de `pub`.
  - `style-name` `add`: apaga o estilo (ou repõe o de `pub`, se existia sem contar) e tira o id de todo `use`.
  - `move-home` não muda nada. `ref`: `fp` e `lab` de `pub`.
  - Chave que volta a existir recebe `lab`, `fp` e `orig` de `pub`; chave que continua no rascunho mantém os seus.
  - Objetos tocados (e todos os de `els`/`pat`/`sty` quando há `rule-order`) são remontados: chaves na ordem de `pub`, depois as só do rascunho.
  - `txt` = chaves cujo texto mudou ou foi apagado.

- [ ] **Step 1: Escrever `ve/test/ve-review.test.js`**

```js
import { describe, it, expect, beforeAll } from 'vitest';

let VE, V;
beforeAll(async () => {
  await import('../ve-runtime.js'); await import('../ve-editor.js');
  VE = globalThis.VE; V = VE.review;
});

const S = (o) => VE.norm(structuredClone(o));
const K = '#a', RED = { color: 'red' };
const css = (props, k = K) => ({ els: { b: { [k]: props } } });
const kinds = (rows) => rows.map((r) => `${r.kind}:${r.op}`).sort();
const all = (pub, draft) => V.group(V.diff(pub, draft), pub, draft).flatMap((g) => [g.row, ...g.children]);

describe('VE.review.diff', () => {
  it('diff_SameValuesOtherLabAndOrig_Clean', () => {
    expect(V.diff(S({ ...css(RED), lab: { [K]: 'x' } }), S({ ...css(RED), orig: { ['b|' + K + '|color']: 'blue' } }))).toEqual([]);
  });
  it('diff_CssProp_AddChangeRemove', () => {
    const rows = V.diff(S(css({ color: 'red', width: '1px' })), S(css({ color: 'blue', height: '2px' })));
    expect(kinds(rows)).toEqual(['css:add', 'css:change', 'css:remove']);
    expect(rows.find((r) => r.op === 'change')).toMatchObject({ sel: K, prop: 'color', from: 'red', to: 'blue' });
  });
  it('diff_NullPublished_EveryEntryIsAdd', () => {
    const rows = V.diff(null, S({
      del: { b: { '#h': 1 } }, ord: { b: { '#o': { n: 2, order: [2, 1], disp: '' } } }, mov: { d: { '#m': { to: '#t', i: 0 } } },
      dup: { m: { '#c': [1] } }, txt: { '#x': { t: 'novo' } }, sty: { s1: { n: 'Um', b: { color: 'red' } } }, use: { '#u': ['s1'] },
    }));
    expect(kinds(rows)).toEqual(['copy:add', 'hide:add', 'move:add', 'order:add', 'style-def:add', 'style-name:add', 'style:add', 'text:add']);
  });
  it('diff_OrderItemCountChanged_Change', () => {
    const o = (n) => ({ ord: { b: { '#o': { n, order: [2, 1], disp: '', rotulo: 'r' + n } } } });
    expect(kinds(V.diff(S(o(2)), S(o(3))))).toEqual(['order:change']);
  });
  it('diff_StyleWithoutPropsOrUse_NoRow', () => {
    expect(V.diff(null, S({ sty: { s1: { n: 'Vazio' } } }))).toEqual([]);
  });
  it('diff_FpChangedOnPublishedKey_RefRow', () => {
    const fp = (x) => ({ ...css(RED), fp: { [K]: { s: 'p', x, l: 'pt' } } });
    expect(kinds(V.diff(S(fp('antes')), S(fp('depois'))))).toEqual(['ref:change']);
    expect(kinds(V.diff(null, S(fp('depois'))))).toEqual(['css:add']);
  });
  it('diff_CommonKeysReordered_RuleOrderRow', () => {
    const two = (a, b) => ({ els: { b: { [a]: RED, [b]: RED } } });
    expect(kinds(V.diff(S(two('#a', '#b')), S(two('#b', '#a'))))).toEqual(['rule-order:change']);
  });
});

describe('VE.review nulls and equal entries', () => {
  it('diff_EqualEntriesDistinctObjects_Clean', () => {
    const X = { ...css(RED), del: { b: { '#h': 1 } }, ord: { b: { '#o': { n: 2, order: [2, 1], disp: '' } } }, mov: { d: { '#m': { to: '#t', i: 0 } } },
      dup: { m: { '#c': [1] } }, txt: { '#x': { t: 'a' } }, sty: { s1: { n: 'Um', b: RED } }, use: { [K]: ['s1'] }, fp: { [K]: { s: 'p', x: 'x', l: 'pt' } } };
    expect(V.diff(S(X), S(X))).toEqual([]);
  });
  it('revert_NullPublished_EmptiesDraft', () => {
    const d = S({ ...css(RED), dup: { b: { [K]: [1] } } });
    const r = V.revert(null, d, all(null, d));
    expect(V.diff(null, r.state)).toEqual([]);
    expect(V.diff(S(css(RED)), null)).toHaveLength(1);
  });
});

describe('VE.review.group', () => {
  it('group_CopyAdded_EditsInsideAndMovesIntoItAreChildren', () => {
    const cp = VE.cpKey(K, 1);
    const draft = S({ dup: { b: { [K]: [1] } }, ...css(RED, cp), mov: { b: { '#m': { to: cp, i: 0 } } } });
    const g = V.group(V.diff(null, draft), null, draft);
    expect(g).toHaveLength(1);
    expect(g[0].row.kind).toBe('copy');
    expect(kinds(g[0].children)).toEqual(['css:add', 'move:add']);
  });
  it('group_CopyRemovedWithMoveIntoIt_MoveHomeChild', () => {
    const cp = VE.cpKey(K, 1), mov = { b: { '#m': { to: cp, i: 0 } } };
    const pub = S({ dup: { b: { [K]: [1] } }, mov }), draft = S({ mov });
    const g = V.group(V.diff(pub, draft), pub, draft);
    expect(g[0].children).toMatchObject([{ kind: 'move-home', sel: '#m' }]);
  });
  it('group_StyleAdded_UseAndPropsAreChildren', () => {
    const draft = S({ sty: { s1: { n: 'Um', b: RED } }, use: { [K]: ['s1'] } });
    const g = V.group(V.diff(null, draft), null, draft);
    expect(g).toHaveLength(1);
    expect(g[0].row.kind).toBe('style-name');
    expect(kinds(g[0].children)).toEqual(['style-def:add', 'style:add']);
  });
});

describe('VE.review.revert', () => {
  const PUB = { ...css({ color: 'red', width: '1px' }), del: { b: { '#h': 1 } }, txt: { '#x': { t: 'pub' } }, dup: { b: { '#c': [1] } }, sty: { s1: { n: 'Um', b: RED } }, use: { '#u': ['s1'] } };
  const draftOf = () => {
    const d = S(PUB);
    delete d.els.b[K].color; d.els.b[K].height = '2px'; d.els.b['#z'] = { color: 'blue' };
    delete d.del.b['#h']; d.txt['#x'].t = 'rascunho'; delete d.dup.b['#c']; d.sty.s1.n = 'Dois';
    return d;
  };
  it('revert_EveryRow_CssAndDiffEqualPublished', () => {
    const pub = S(PUB), draft = draftOf(), r = V.revert(pub, draft, all(pub, draft));
    expect(V.diff(pub, r.state)).toEqual([]);
    expect(VE.css(r.state)).toBe(VE.css(pub));
    expect(r.txt).toContain('#x');
  });
  it('revert_ThenEdit_PublishedAndDraftUntouched', () => {
    const pub = S(PUB), draft = draftOf(), before = [JSON.stringify(pub), JSON.stringify(draft)];
    const r = V.revert(pub, draft, all(pub, draft));
    r.state.els.b[K].color = 'green'; r.state.dup.b['#c'].push(9);
    expect([JSON.stringify(pub), JSON.stringify(draft)]).toEqual(before);
  });
  it('revert_CopyRemoved_RestoresEditsInside', () => {
    const cp = VE.cpKey(K, 1), pub = S({ dup: { b: { [K]: [1] } }, ...css(RED, cp), lab: { [cp]: 'c' } }), draft = S({});
    const r = V.revert(pub, draft, all(pub, draft));
    expect(r.state.els.b[cp]).toEqual(RED);
    expect(r.state.lab[cp]).toBe('c');
  });
  it('revert_KeyStillEdited_KeepsItsOwnFp', () => {
    const fp = (x) => ({ [K]: { s: 'p', x, l: 'pt' } });
    const pub = S({ ...css(RED), fp: fp('antes') }), draft = S({ ...css({ color: 'blue' }), fp: fp('depois') });
    const r = V.revert(pub, draft, V.diff(pub, draft).filter((x) => x.kind === 'css'));
    expect(r.state.fp[K].x).toBe('depois');
  });
  it('revert_KeyComesBack_TakesPublishedLabAndFp', () => {
    const pub = S({ ...css(RED), lab: { [K]: 'rótulo' }, fp: { [K]: { s: 'p', x: 't', l: 'pt' } } }), draft = S({});
    const r = V.revert(pub, draft, V.diff(pub, draft));
    expect(r.state.lab[K]).toBe('rótulo');
    expect(r.state.fp[K]).toEqual(pub.fp[K]);
  });
});

describe('VE.review.nextId', () => {
  it('nextId_PublishedCopyRemovedInDraft_NotReused', () => {
    expect(V.nextId(S({}), S({ dup: { d: { [K]: [3] } } }), K)).toBe(4);
    expect(V.nextId(S({ dup: { b: { [K]: [2] } } }), undefined, K)).toBe(3);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run --config ve/vitest.config.js` → falha em `ve-review.test.js` (importar `ve-editor.js` dá `ReferenceError: window is not defined`).
- [ ] **Step 3: Implementar** conforme Interfaces e Regras.
- [ ] **Step 4: Verde.** `npx vitest run --config ve/vitest.config.js` (inclui o baseline do bm), `npm test`, e `npx playwright test --config ve/playwright.config.js` (nada mudou na tela).
- [ ] **Step 5: Commit** `feat(ve): pure published-vs-draft diff and revert (S10.3 Task 1)`

---

### Task 2: Rascunho, publicado e faixa de status

**Files:**
- Modify: `ve/ve-editor.js` (boot, `keep()`, faixa), `ve/ve-editor.css`
- Create: `ve/fixtures/review.html`, `ve/fixtures/review-adapter.js`, `ve/e2e/ve-review.spec.js`

**Interfaces:**
- Consumes: `VE.review.{diff, form}`, `VE.hsh`.
- Produces (dentro do `mount`):
  - `const REV = !!(A.store && A.store.published && A.store.publish);`
  - `rv = { load: 'loading'|'ok'|'fail', pub: undefined|null|state, flag: null|'tabs'|'moved', next: null, sent: null, found: false }`
  - `rvRead() → Promise<state|null>`: `published()` com limite de 10000 ms (com `setTimeout`, para o relógio do Playwright). `null` continua `null`, sem normalizar; o resto vira cópia normalizada.
  - `rvApply({ state, txt }, { keep = true } = {})`: `txt.forEach(R.restoreTxt)`, `setE(state)`, `legacy()`, `applyAll()`, `sel = sel.filter((k) => R.find(k))`, `lastCommit = 0`, `commit()` (só com `keep`), nesta ordem.
  - `rvRows() → Row[]` (`[]` sem `pub` carregado; memorizado pela chave `snap()` + identidade de `rv.pub`, porque `E` é mutado no lugar)
  - `rvBase()`: grava `localStorage[UK + '.draftBase'] = VE.hsh(VE.review.form(rv.pub))`
  - `rvDrain() → Promise`: resolve com a fila vazia (ou parada em `tabs`)
  - `rvPaint()`: chamado por `fill()` e depois de cada passo assíncrono; sem efeito sem `REV` ou com o painel fechado
- DOM: `#edx-draft` (entre o cabeçalho e `#edx-body`, oculto sem `REV`; classe `is-clean` no estado limpo), `#edx-draft-s` (título), `#edx-draft-n` (nota).

Comportamento (spec § Estado no editor):

- Boot: `ready` continua só com `load()`. Com `REV`: `lastKept = form(d)`, `rv.found = d != null`; há rascunho → `E` = cópia normalizada dele; não há → `E = R.e`. `rvRead()` corre à parte; falha ou limite → `rv.load = 'fail'`.
- Quando `ready` e `published()` terminam:
  - sem rascunho: `rvBase()` sempre (sobrescreve o `'?'` desta sessão); `E` = cópia do publicado só se nada foi editado desde o boot.
  - com rascunho, nesta ordem: (1) sem linhas → `rvBase()`; (2) hash do publicado igual ao `draftBase` → normal; (3) só se `snap()` não mudou desde o boot **e** `VE.hsh(form(E)) === draftBase` → `E` = cópia do publicado, grava rascunho e `rvBase()`; (4) senão (inclusive `draftBase` ausente ou `'?'`, ou edição feita durante o carregamento) → `rv.flag = 'moved'`.
  - Toda troca de `E` pelo publicado, nos dois casos, usa `rvApply({ state: cópia, txt: Object.keys(E.txt) })` e, se o painel está aberto, `resetHist()` em seguida. No caso sem rascunho, com `{ keep: false }`: abrir o editor não grava um rascunho que o dono não fez. Sem isso, `stampNew` carimba chaves antigas (D2 da S10.7) e textos só do rascunho ficam na página.
- Com `pub` não carregado e sem rascunho no boot, a primeira gravação põe `draftBase = '?'`. Um `draftBase` já gravado não é sobrescrito.
- `keep()` com `REV`: `pending = snap()` e `rvDrain()`; continua chamando `A.onState`. A fila grava um de cada vez: relê `load()`; se `form` difere de `lastKept`, `rv.flag = 'tabs'` e não grava; senão `save(JSON.parse(pending))` e `lastKept = form(await load())`. `save` rejeitado → `status('Não foi possível guardar o rascunho.')`. Com `flag === 'moved'` a fila continua gravando.
- Faixa, título por prioridade: `'Comparando…'` (loading) · `'Rascunho · não comparado'` (fail) · `` `Nada publicado ainda · ${n} no rascunho` `` (`pub === null` e linhas) · `` `Rascunho · ${n} sem publicar` `` · `'Publicado · sem rascunho'`. `n` = `'1 mudança'` ou `` `${q} mudanças` ``.
- Nota: com linhas, `'Rascunho salvo neste navegador.'`; em `tabs`, `'As edições desta aba não estão sendo guardadas.'` **no lugar** da frase anterior; com `A.text`, acrescentar `'Textos do site publicam na hora.'`.

- [ ] **Step 1: Fixtures.**

`ve/fixtures/review.html`: como `stale.html` (mesmo `<head>`, título `VE · revisão`), com

```html
<main id="page">
  <section id="intro"><h1 class="title" id="ttl">Título da página</h1><p class="lead" id="lead">Texto de abertura.</p></section>
  <section id="cards"><div class="grid" id="grid"><div class="card">Alfa</div><div class="card">Beta</div><div class="card">Gama</div></div>
    <ul class="list" id="list"><li>Um</li><li>Dois</li><li>Três</li></ul></section>
</main>
<script src="../ve-runtime.js"></script>
<script src="../ve-editor.js"></script>
<script src="review-adapter.js"></script>
```

`ve/fixtures/review-adapter.js`:

```js
/* Test host for review-before-publish. Query: ?owner (applies the draft), ?pubfail / ?pubhang (published rejects / never settles),
 * ?erase (save drops a draft equal to the published one), ?norev (host without published/publish).
 * The editor mounts only for the owner: a visitor never runs store.load().
 * window.veCtl toggles at run time: saveFail, publishFail (rejects, nothing published), publishLate (publishes, then rejects), publishHold (a promise to await). */
(function () {
  'use strict';
  const PUB = 've.review.pub', DRAFT = 've.review.draft', Q = new URLSearchParams(location.search), SC = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const ctl = window.veCtl = { saveFail: false, publishFail: false, publishLate: false, publishHold: null };
  window.veSaves = 0; window.vePublishes = 0;
  VE.apply(Q.has('owner') ? read(DRAFT) || read(PUB) : read(PUB), { scopes: SC });
  const store = {
    load: () => Promise.resolve(read(DRAFT)),
    save: (st) => {
      if (ctl.saveFail) return Promise.reject(new Error('quota'));
      window.veSaves++;
      if (Q.has('erase') && VE.review.form(st) === VE.review.form(read(PUB))) localStorage.removeItem(DRAFT); else write(DRAFT, st);
      return Promise.resolve();
    }
  };
  if (!Q.has('norev')) {
    store.published = () => (Q.has('pubfail') ? Promise.reject(new Error('net')) : Q.has('pubhang') ? new Promise(() => {}) : Promise.resolve(read(PUB)));
    store.publish = async (st) => {
      window.vePublishes++; await ctl.publishHold;
      if (ctl.publishFail) throw new Error('publish');
      write(PUB, st);
      if (ctl.publishLate) throw new Error('late');
    };
  }
  if (Q.has('owner')) window.veReview = VE.mount({ root: '#page', pages: '#page > section', scopes: SC, uiKey: 've.review', store, canEdit: () => Promise.resolve(true) });
})();
```

- [ ] **Step 2: Escrever `ve/e2e/ve-review.spec.js`** com os helpers abaixo e os testes desta tarefa.

```js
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
```

Testes (cada um com as asserções dadas):

| Teste | Arranjo | Asserção |
|---|---|---|
| `boot_NoDraft_PublishedStatusClean` | `pub: st('#ttl', RED)` | `stored(DRAFT)` = `null`; `title` = `Publicado · sem rascunho`; `#edx-draft` tem classe `is-clean` |
| `edit_WithReview_SavesDraftNotPublished` | `pub: st('#ttl', RED)`; `hide(CARD1)` | `title` = `Rascunho · 1 mudança sem publicar`; `stored(DRAFT).del.b[CARD1]` = 1; `stored(PUB).del` indefinido; `vePublishes` = 0 |
| `visitor_WithDraft_SeesPublishedOnly` | como acima, depois `goto('/fixtures/review.html')` sem `?owner` | `.card` primeiro visível; `#ttl` vermelho |
| `boot_PublishedRejects_NotCompared` | `query: '?owner&pubfail'` | editor abre; `title` = `Rascunho · não comparado` |
| `boot_PublishedHangs_OpensThenNotCompared` | `page.clock.install()` antes; `?owner&pubhang` | `title` = `Comparando…`; após `page.clock.fastForward(10001)`, `Rascunho · não comparado` |
| `boot_NeverPublished_SaysSo` | `draft: st('#ttl', RED)`, sem `pub` | `title` = `Nada publicado ainda · 1 mudança no rascunho` |
| `boot_DraftEqualsItsBase_AdoptsNewPublished` | `draft: st('#ttl', RED)`, `pub: st('#ttl', GREEN)`, `base: 'draft'` | `title` = `Publicado · sem rascunho`; `#ttl` verde; `stored(DRAFT).els.b['#ttl']` toEqual `GREEN` |
| `save_Rejects_MessageAndRetriedOnNextEdit` | `veCtl.saveFail = true`; `hide(CARD1)`; `saveFail = false`; `hide(LI3)` | após o primeiro, `#edx-st` = `Não foi possível guardar o rascunho.` e o card oculto; após o segundo, `stored(DRAFT).del.b` tem os dois |
| `save_HostErasesCleanDraft_NoOtherTab` | `?owner&erase`; `hide(CARD1)`; Ctrl+Z; `settle`; `hide(LI3)` | `stored(DRAFT).del.b[LI3]` = 1; `#edx-draft-n` contém `Rascunho salvo neste navegador.` |
| `save_ChangedInOtherTab_NotOverwritten` | duas páginas no mesmo contexto, ambas abertas; `hide(B, CARD1)`; `hide(A, LI3)` | `stored(DRAFT).del.b` só com `CARD1`; `#edx-draft-n` de A = `As edições desta aba não estão sendo guardadas.` |
| `mount_WithoutPublish_NoStripAndSaveAsBefore` | `?owner&norev`; `hide(CARD1)` | `#edx-draft` oculto; `veSaves` ≥ 1 |

- [ ] **Step 3: Ver falhar.** `npx playwright test --config ve/playwright.config.js ve-review` → falha por `#edx-draft-s` inexistente.
- [ ] **Step 4: Implementar** em `ve-editor.js`. CSS (tokens do mock): `.edx-draft` em linha, `padding: 8px 12px`, borda inferior `--line`, fundo `color-mix(in srgb, var(--gold) 12%, var(--panel))`; `.is-clean` com `--ok` a 10%; ponto de 8 px antes do título; `.edx-draft[hidden] { display: none }`.
- [ ] **Step 5: Verde.** As três suítes (`npm test`, Vitest do `ve/`, Playwright do `ve/`).
- [ ] **Step 6: Commit** `feat(ve): keep edits as a local draft beside the published state (S10.3 Task 2)`

---

### Task 3: Lista de revisão, voltar ao publicado e etiquetas

**Files:**
- Modify: `ve/ve-editor.js`, `ve/ve-editor.css`, `ve/e2e/ve-review.spec.js`

**Interfaces:**
- Consumes: Task 1 e Task 2 (inclusive `rvApply`).
- Produces:
  - DOM: `#edx-rv-t` (botão da faixa: `Revisar` / `Voltar a editar`), `#edx-review` (`.edx-body`; alterna com `#edx-body`), `#edx-rv-msg`, `#edx-rv-list`, `#edx-rv-acts` (vazio até a Task 4). Ações `data-x`: `rv`, `rvsel`, `rvback`, `rvkeep`, com `data-i` = índice do grupo e `data-j` = índice da filha (`-1` = linha pai).
  - `whatOf(row) → html` e `whyOf(row) → string|null`, extraídos de `chFill`/`chStale` e usados pelos dois.
  - `goTo(row)`, extraído da ação `chsel` e usado pelos dois; `style-name` vale como `style-def` (`styUsers(sel)`).
  - `rvStale() → number`: chama `staleCheck()` e conta as linhas do rascunho (`op !== 'remove'`) marcadas por `stOf`.
  - `rvBlocked() → boolean`: `loading`, `fail`, `rv.sent` ocupado, `tabs` ou `moved`.
- Ids de cópia: `dupEls` e `pasteCopy` usam `VE.review.nextId(E, rv.pub, k)`. Em `pasteCopy` já existe um `base` local: não reutilizar o nome.

Interface:

- Grupos `Novas · n`, `Mudadas · n`, `Saem do publicado · n`, com etiquetas `NOVA`, `MUDOU`, `SAI DO PUBLICADO`. O grupo é o `op` da linha pai.
- Linha: etiqueta, `lab` (do rascunho, senão do publicado, senão a chave), `[Só desktop]`/`[Só celular]` quando houver, e `whatOf`. Textos novos: `hide` que sai = `deixa de estar removido; volta a aparecer`; outro `remove` = `volta ao original`; `ref` = `referência atualizada`; `rule-order` = `A ordem das regras mudou`; `style-name` = ``estilo <code>nome</code>`` ou `nome: a → b`.
- Botão da linha pai: `Voltar ao publicado` (`Tirar do rascunho` com `pub === null`), com ` (+N)` quando há filhas. Desligado com `rvBlocked()`. Chama `rvApply(VE.review.revert(rv.pub, E, [row, ...children]))` e `status('De volta ao publicado. Ctrl+Z desfaz.')`.
- Filha: recuada, sem botão, com `segue a cópia`, `segue o estilo` ou `volta ao bloco de origem` (`move-home`).
- Linha marcada: `⚠ ` + `whyOf`; `Manter (atualizar)` só para "Mudou" (`staleKeep`). Sem "Descartar".
- Grupo `Já publicadas, a confirmar · n`: linhas de `summary(E)` marcadas e sem linha no `diff`; cada uma com `não bloqueia` e `Resolva em Alterações.`.
- Vazio: `Nada a publicar. O rascunho é igual ao que os visitantes veem.`, num `<p>` fora de `#edx-rv-list`.
- Com a revisão aberta, `#edx-body` fica oculto, e com ele a confirmação de remoção (`#edx-cf`): Delete não remove ali. Os testes voltam a editar antes de usar `hide()`.
- Sem `pub` carregado: sem lista.
- Alterações, só com `REV` e `pub` carregado: etiqueta `rascunho` se há linha no `diff` com o mesmo `kind`, `scope`, `sel`, `prop` e `id`, senão `publicada`; o `×` recebe `aria-label` e `title` = `Remover a edição`.

- [ ] **Step 1: Acrescentar testes** a `ve/e2e/ve-review.spec.js`, com `const review = (page) => page.click('#edx-rv-t'); const rows = (page) => page.locator('#edx-rv-list li');`

| Teste | Arranjo | Asserção |
|---|---|---|
| `review_ThreeKinds_Grouped` | `pub: st('#ttl', RED, { del: { b: { [LI3]: 1 } } })`, `draft: st('#ttl', GREEN, { del: { b: { [CARD1]: 1 } } })` | `#edx-rv-list` contém `Novas · 1`, `Mudadas · 1`, `Saem do publicado · 1` |
| `back_ChangedRow_PagePublishedAndUndo` | `pub` vermelho, rascunho verde; clicar `[data-x="rvback"]` | `#ttl` vermelho; `rows` vazio com a mensagem de vazio; `#edx-undo` volta o verde |
| `back_TextRow_PublishedTextNotOriginal` | `pub.txt['#lead'] = { t: 'Publicado.' }`, rascunho `{ t: 'Rascunho.' }`; voltar | `#lead` = `Publicado.` |
| `back_AddedCopySelected_GoneWithoutErrors` | selecionar `CARD1`, Ctrl+D (a cópia fica selecionada); mudar o texto dela em `#edx-t0`; `settle`; abrir revisão; voltar a linha da cópia | antes de voltar, o botão termina em ` (+1)`; depois, 3 `.card`; zero `pageerror` |
| `row_Click_SelectsElement` | uma linha de `#ttl`; clicar nela | `#edx-who` contém `h1.title` |
| `keep_ChangedDraftRow_ClearsWarning` | rascunho em `#lead` com `fp: { '#lead': { s: 'p.velha', x: 'x', l: 'pt-BR' } }` | a linha tem `⚠ Mudou`; após `Manter (atualizar)`, sem `⚠` |
| `keep_PublishedStale_BecomesRefRow` | o mesmo `fp` velho em `pub` e `draft`; resolver por `Manter` em Alterações | `rows` contém `referência atualizada` |
| `review_PublishedStale_ListedApart` | `pub` = `draft` com chave inexistente `#nada` | contém `Já publicadas, a confirmar · 1`; `title` = `Publicado · sem rascunho` |
| `back_LegacyKeyRestored_StaysFlagged` | `pub` com chave antiga sem `fp` e `lab` que não casa; rascunho sem ela; voltar | `#edx-stale` = `⚠ 1 a confirmar` |
| `changes_Labels_PublishedAndDraft` | `pub` com 1 edição, rascunho com ela e mais uma; abrir Alterações | uma linha com `publicada`, uma com `rascunho` (abrir a seção `[data-sec="ch"]` antes) |
| `duplicate_PublishedCopyRemoved_NewIdNotReused` | `pub.dup.b[CARD1] = [1]`, rascunho `st('#ttl', RED)` sem cópia; Ctrl+D em `CARD1` | `stored(DRAFT).dup.b[CARD1]` = `[2]` |

- [ ] **Step 2: Ver falhar** (`#edx-rv-t` inexistente).
- [ ] **Step 3: Implementar.** CSS do mock: `.edx-grp` (10px mono, maiúsculas, `--muted`), `.edx-tag` com `.is-add` (`#12352a`/`--ok`), `.is-chg` (`#33300f`/`--gold`), `.is-del` (`#3a2412`/`#ffd7a8`), `.edx-rvl` no mesmo desenho de `#edx-ch`, `li.is-child` com `padding-left: 18px`.
- [ ] **Step 4: Verde** nas três suítes, com `ve-stale` intacto.
- [ ] **Step 5: Commit** `feat(ve): review list with back-to-published and change labels (S10.3 Task 3)`

---

### Task 4: Aprovar, descartar, falha e conflitos

**Files:**
- Modify: `ve/ve-editor.js`, `ve/ve-editor.css`, `ve/e2e/ve-review.spec.js`

**Interfaces:**
- Consumes: `rv`, `rvRead`, `rvDrain`, `rvBase`, `rvApply`, `rvStale`, `rvBlocked`.
- `rvBusy`: booleano posto antes do primeiro `await` de `rvApprove` e liberado em `finally`, em todo "fim". A caixa de confirmação guarda `rv.ask = { over }`; `rvyes` chama `rvApprove({ over: rv.ask.over, confirmed: true })`.
- Produces: `rvApprove({ over, confirmed })`, `rvDiscard()`, `rvReload()`, `rvSee()`, `rvRetry()`. DOM: `#edx-rv-pub`, `#edx-rv-drop`, `#edx-rv-cf` (reusa `.edx-cf`, com `#edx-rv-cf-ok` e `#edx-rv-cf-no`). Ações `data-x`: `rvpub`, `rvdrop`, `rvyes`, `rvno`, `rvsee`, `rvover`, `rvreload`, `rvretry`.

`rvApprove`, nesta ordem; ignorado com `rvBusy`:

1. `await rvDrain()`; `form(await load()) !== lastKept` → `flag = 'tabs'`, fim.
2. `cur = await rvRead()`; rejeitou → `load = 'fail'`, fim.
3. Sem `over` e `diff(cur, rv.pub).length` ≠ 0 → `flag = 'moved'`, `next = cur`, fim.
4. `rvStale() > 0` e sem `confirmed` → caixa de confirmação, fim.
5. `shot = JSON.parse(snap())`; `sent = { k: 'busy' }`; `await publish(cópia de shot)`.
6. Sucesso: `pub = VE.norm(cópia de shot)`, `rvBase()`, `flag = null`, `next = null`, `sent = { k: 'ok', at: 'HH:MM' }`. Rejeição: `try { cur = await rvRead() } catch { sent = { k: 'fail' } }`; `cur` lido e `diff(cur, shot)` sem linhas → mesmo caminho de sucesso; senão `sent = { k: 'fail' }`.

- Botões. `#edx-rv-pub`: `Publicando…` (busy), `` `Publicar com ${n} a confirmar` `` (`rvStale()`), senão `Aprovar e publicar`; desligado sem linhas ou com `rvBlocked()`. `#edx-rv-drop`: `Descartar rascunho`; desligado sem linhas, `loading`, `fail`, busy ou `tabs`.
- `rvDiscard` (após confirmar): `flag = null`; com `next`, `pub = next` e `next = null`; depois `rvApply({ state: cópia de pub ou VE.newState(), txt: Object.keys(E.txt) })`, `rvBase()`.
- `rvReload`: `d = await load()`; `lastKept = form(d)`; `flag = null`; descarta o pendente; `rvApply` com `d ?? pub ?? VE.newState()`.
- `rvSee`: `pub = next ?? pub`, `rvBase()`, `flag = null`, `next = null`.
- `Publicar por cima` = `rvApprove({ over: true })`.
- `rvRetry`: em `fail` de leitura, `load = 'loading'`, relê o publicado e repete só a comparação (nunca relê `load()`; só troca `E` pelas regras do boot); em falha de envio, `rvApprove`.
- Escape fecha `#edx-rv-cf`; fechar o editor também.

Caixas de confirmação:

| Caixa | Texto | Botões |
|---|---|---|
| Descartar | `Descartar N sem publicar?` (`N` = `1 mudança` / `2 mudanças`) + `A página volta ao que os visitantes veem. Ctrl+Z desfaz enquanto o editor estiver aberto; não desfaz uma publicação.` | `Cancelar` · `Descartar rascunho` |
| A confirmar | `Publicar com N a confirmar?` + `Esses alvos sumiram ou mudaram: o ajuste pode cair no lugar errado ou não aparecer. Nada é descartado.` | `Cancelar` · `Publicar assim mesmo` |

Mensagem em `#edx-rv-msg` (uma, a primeira que valer), `role="alert"` nas de erro e `role="status"` nas de sucesso:

| Quando | Texto | Botões |
|---|---|---|
| leitura falhou | `Não foi possível ler a versão publicada, então não há o que comparar. As edições continuam no rascunho.` | `Tentar de novo` |
| `tabs` | `O rascunho mudou em outra aba. Recarregue antes de publicar.` | `Recarregar rascunho` |
| `moved` | `O publicado mudou desde o seu rascunho (outro aparelho ou release). Publicar agora sobrescreve essas mudanças.` | `Ver a diferença atual` · `Publicar por cima` |
| envio falhou | `Não foi possível publicar. O rascunho continua neste navegador.` | `Tentar de novo` |
| publicado, sem linhas | `Publicado às HH:MM. Os visitantes já veem esta versão.` | |
| publicado, com linhas | `Publicado às HH:MM. As N mudanças abaixo são novas desde então e ainda não estão no ar.` (uma: `A mudança abaixo é nova desde então e ainda não está no ar.`) | |
| rascunho do boot, com linhas | `Há edições neste navegador que ainda não foram publicadas. Os visitantes não as veem.` | |
| `pub === null`, com linhas | `Primeira publicação: nada foi publicado ainda, tudo é novo.` | |
| `rvStale()` | `⚠ N a confirmar nesta publicação. Resolva antes ou confirme ao publicar.` | |

- [ ] **Step 1: Acrescentar testes**, com `const approve = async (page) => { if (await page.locator('#edx-review').isHidden()) await review(page); await page.click('#edx-rv-pub'); }; const msg = (page) => page.locator('#edx-rv-msg');` (`msg` é lido com a revisão aberta)

| Teste | Arranjo | Asserção |
|---|---|---|
| `approve_Draft_PublishesAndClean` | 1 mudança; aprovar | `stored(PUB)` tem a mudança; `msg` contém `Os visitantes já veem esta versão.`; `title` = `Publicado · sem rascunho` |
| `approve_DoubleClick_PublishesOnce` | `publishHold` preso; `page.evaluate(() => { const b = document.querySelector('#edx-rv-pub'); b.click(); b.click(); })`; soltar | preso: `#edx-rv-pub` = `Publicando…` e desligado; no fim `vePublishes` = 1 |
| `approve_EditWhilePublishing_StaysDraft` | `publishHold` preso; aprovar; `#edx-rv-t` (Voltar a editar); `hide(LI3)`; soltar; `review(page)` | `stored(PUB)` sem `LI3`; `title` = `Rascunho · 1 mudança sem publicar`; `msg` contém `A mudança abaixo é nova` |
| `approve_Fails_DraftStays` | `publishFail` | `msg` contém `O rascunho continua neste navegador.`; `stored(PUB)` inalterado; `Tentar de novo` com `publishFail = false` publica |
| `approve_RejectsButArrived_CountsAsPublished` | `publishLate` | `msg` contém `Publicado às` |
| `approve_WithStale_AsksFirst` | rascunho com 1 marcada; aprovar | `#edx-rv-pub` = `Publicar com 1 a confirmar`; `#edx-rv-cf` visível e `vePublishes` = 0; Escape fecha; aprovar + `#edx-rv-cf-ok` publica |
| `approve_PublishedChangedOutside_AsksThenOver` | trocar `PUB` por `evaluate` depois de abrir; aprovar | `msg` contém `O publicado mudou`; `#edx-rv-pub` desligado; `Publicar por cima` publica |
| `see_CurrentDifference_NewBaseAndBackEnabled` | mesmo arranjo; `Ver a diferença atual` | `msg` **não** contém `O publicado mudou`; `[data-x="rvback"]` habilitado |
| `boot_PublishedMovedUnderDraft_Warns` | `base: 'outro'`, rascunho ≠ publicado | `msg` contém `O publicado mudou` |
| `boot_NoDraftBaseMarker_Warns` | `base: '?'`, rascunho ≠ publicado | idem |
| `approve_OtherTab_ReloadTakesItsDraft` | `draft: st('#ttl', RED)`, sem `pub`; abrir A e B com o mesmo seed (A ainda não gravou nada); `hide(B, CARD1)`; A: `approve` | `msg` de A contém `mudou em outra aba`; `Recarregar rascunho` mostra a edição de B; `vePublishes` de A = 0 |
| `discard_Confirmed_BackToPublishedAndUndo` | 1 mudança; `#edx-rv-drop`, `#edx-rv-cf-ok` | `stored(DRAFT)` sem a mudança; `#edx-undo` a traz de volta |
| `found_DraftAtBoot_MessageShown` | `pub` vermelho, rascunho verde; abrir a revisão | `msg` contém `Há edições neste navegador que ainda não foram publicadas.` |
| `first_NeverPublished_MessageAndLabel` | só rascunho, sem `pub`; abrir a revisão | `msg` contém `Primeira publicação`; `[data-x="rvback"]` = `Tirar do rascunho` |
| `readFailed_Review_ButtonsOffNoList` | `?owner&pubfail`; abrir a revisão | `#edx-rv-pub` e `#edx-rv-drop` desligados; sem `li` |

- [ ] **Step 2: Ver falhar.**
- [ ] **Step 3: Implementar.** CSS do mock: `.edx-acts` (grid, `gap: 6px`, `padding: 10px 12px`, borda superior), `.edx-b--go` (fundo `--cyan`, texto `#06201d`, 700), `.edx-b--no` (borda e texto `--bad`, sem fundo), `.edx-msg` com `.is-warn` (`#3a2412`/`#ffd7a8`), `.is-ok` (`#12352a`/`#a9f0c0`), `.is-err` (`#3a1517`/`#ffc4bd`).
- [ ] **Step 4: Verde** nas três suítes.
- [ ] **Step 5: Commit** `feat(ve): approve, discard and conflict handling before publishing (S10.3 Task 4)`

---

### Task 5: Adaptadores, docs e changelog

**Files:**
- Modify: `ve/adapters/example.js`, `ve/adapters/bm-site.js`, `ve/README.md`, `ve/ve-editor.js` (comentário do cabeçalho), `ve/e2e/ve-smoke.spec.js` (só testes novos)
- Create: `changelog.d/feature-261205-0-s10-3-revisao-antes-publicar.md`

**Interfaces:**
- Consumes: o contrato de `store` da spec.

- [ ] **Step 1: Testes novos em `ve-smoke.spec.js`** (os dois atuais ficam como estão)
  - `visitor_DraftStored_NotApplied`: `ve.example` vermelho e `ve.example.draft` verde → sem `?owner`, `.title` vermelho; com `?owner`, verde.
  - `owner_CorruptDraft_OpensWithPublished`: `ve.example.draft = '{x'` → editor abre, `.title` vermelho, zero `pageerror`, `#edx-draft-s` = `Publicado · sem rascunho`.
- [ ] **Step 2: Ver falhar.**
- [ ] **Step 3: `adapters/example.js`.** `PUB = 've.example'`, `DRAFT = 've.example.draft'`. Boot: `VE.apply(owner ? read(DRAFT) || read(PUB) : read(PUB), …)`. `store`: `load` lê o rascunho (JSON inválido = `null`); `save` grava o rascunho; `published` lê `PUB` e **rejeita** com JSON inválido; `publish` grava `PUB`. Atualizar o comentário do topo.
- [ ] **Step 4: `adapters/bm-site.js`** (referência, não executável aqui).
  - Boot: com `local`, não chamar mais `save(0)` nem preencher `styleOut`; igual ao publicado continua limpando `site.style`.
  - `load`: `veLoaded.then(() => veJ(localStorage.getItem('site.style') || 'null'))`.
  - `save`: só `localStorage.setItem('site.style', …)` e `editNote()`.
  - `published`: `fetch('style.json', { cache: 'no-store' })`; 404 → `null`; outro `!ok` → rejeita.
  - `publish(st)`: `styleOut = JSON.stringify(st)`, `save(1500)`, resolve em `styleSaved`; sem resposta em 30000 ms, tira o resolvedor de `styleWait`, volta `styleOut = null` e rejeita. No sucesso, `stylePub = JSON.stringify(VE.norm(st))` (é texto).
  - Comentário no topo do bloco: não verificado contra o `edit.js` do host.
  - `node --check ve/adapters/bm-site.js` → sem saída (se o fragmento não for um script completo, registrar no relatório e seguir).
- [ ] **Step 5: Docs.** Cabeçalho de `ve-editor.js`: o `store` com `published`/`publish` opcionais, como na spec § Contrato. `ve/README.md`: seção `## Rascunho e publicação` com o contrato, as obrigações do host e o que muda sem os dois métodos. Fragmento:

```markdown
---
adr: none
---

### Added
- Editor do `ve/`: as edições ficam em rascunho neste navegador; "Revisar" lista o que difere do publicado, cada mudança pode voltar ao publicado e "Aprovar e publicar" publica o rascunho. Vale para hosts com `store.published` e `store.publish`; os demais ficam como antes. (#102)

### Perf
- N/A — a diferença é calculada no editor do dono, só com a revisão ligada; o runtime dos visitantes não ganha código além de dois helpers movidos.
```

- [ ] **Step 6: Verde** nas três suítes.
- [ ] **Step 7: Commit** (com `docs/_index.md`, se o hook o regenerou) `docs(ve): adapters, contract docs and changelog for review before publishing (S10.3 Task 5)`

---

### Task 6: Gates finais

**Files:** nenhum.

- [ ] **Step 1:** `npm test` → `exit_code` 0.
- [ ] **Step 2:** `npx vitest run --config ve/vitest.config.js` → `exit_code` 0.
- [ ] **Step 3:** `npx playwright test --config ve/playwright.config.js --repeat-each=3` → `exit_code` 0.
- [ ] **Step 4:** `git status --short` → só `e2e/menu-visual.spec.js-snapshots/` e `layers-finall-localcopy.zip` sem rastreio.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1 | gen | Standard | Workhorse | lógica pura de diff e reversão |
| 2 | gen | Standard | Workhorse | boot assíncrono e fila de gravação |
| 3 | gen | Standard | Workhorse | UI e reversão pela tela |
| 4 | gen | Standard | Workhorse | publicação e conflitos |
| 5 | gen | Standard | Workhorse | adaptadores e prosa |
| 6 | gen | Mechanical | Executor | rodar comandos e resumir; o chamador valida `exit_code` |
| 1-5 (rows) | review | Architectural | Architect | publicação e perda de edições |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

> [!DECISION] gh-issue-gate
> Issue-worthy: **Yes** — já criada na aprovação da spec: #102 (nada a criar).

> [!DECISION] phase-intake
> Classification: **meso** `S10.3` under **S10 Editor visual embutível**, target **Unreleased**.
> Fork of an existing row? **No**.

> [!DECISION] execution
> Method: **Subagent-driven**.
