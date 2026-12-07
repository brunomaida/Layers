---
title: "S10.5 · Aprovar só o marcado e levar ao fonte: plano de implementação"
type: plan
solution: Layers
status: approved
created: 2026-12-07
---

# S10.5 · Aprovar só o marcado e levar ao fonte: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

No painel "Revisar" do `ve/`, o dono publica só as mudanças marcadas e exporta a lista; `ve-trim.mjs` e um procedimento do Claude Code levam a lista ao fonte e podam a camada.

## Context

Spec aprovada (autoridade): `docs/superpowers/specs/2026-12-07-s10-5-aprovar-selecionados-design.md`. Issue: #105.

Reuses: `VE.review.diff/group/revert/nextId/form` e os auxiliares `under` e `movesInto` (`ve/ve-editor.js` ~76-300); o fluxo `rv*` (~516-720); `onBtn` (~2192) para cliques `[data-x]`; os helpers `seed`/`open`/`stored` de `ve/e2e/ve-review.spec.js`; `ve/fixtures/review.html` e `review-adapter.js`.
ADRs: 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`.
Out of scope: `ve-runtime.js`, `ve-state.schema.json`, `VE.keys`, `adapters/`, o app Layers, o repositório bm.

**Goal:** publicar uma parte do rascunho e levar o publicado ao fonte sem perder nem duplicar mudança.
**Architecture:** funções puras novas em `VE.review` (separar, listar, tirar entradas, podar, comparar com a base); o painel só mostra marcas e chama essas funções; a poda roda em node.
**Tech Stack:** JS ES2020 sem módulos; Vitest (`ve/test`); Playwright (`ve/e2e`, porta 5181).
**Spec:** `docs/superpowers/specs/2026-12-07-s10-5-aprovar-selecionados-design.md`

## Design: Architecture & Flows

O editor ganha marcas e uma lista; o contrato do adaptador não muda, e `store.publish` passa a poder receber um estado parcial.

```
┌──────────── ve-editor.js ─────────────┐
│ VE.review (puro)                      │      ┌─ adaptador ─┐
│  split · list              [NOVO]     │      │ publish     │
│  entries · drop · trim · rebase [NOVO]│      └──────▲──────┘
│ painel Revisar [EDIT] ────────────────┼─────────────┘ estado parcial
└───────────────┬───────────────────────┘
                │ ve-changes/1
                ▼
   ve/tools/ve-trim.mjs [NOVO] ◀── ve/docs/aplicar-no-fonte.md [NOVO]
```

### Mockup: painel "Revisar"

```
┌─────────────────────────────────────────────────────┐
│ ⚠ 1 item saiu do publicado (foi para o fonte?).     │
│   [Tirar do rascunho] [Manter]              <-- NOVO│
│ [-] Marcar todas            3 de 4 marcadas <-- NOVO│
│ [x] MUDOU  Título          [Voltar ao publicado]    │
│ [ ] MUDOU  Rodapé          [Voltar ao publicado]    │
├─────────────────────────────────────────────────────┤
│ [Publicar 3 de 4] [Exportar 3 marcadas]     <-- NOVO│
│ [Descartar rascunho]                                │
└─────────────────────────────────────────────────────┘
```

## Global Constraints

- Branch `feature/261207-0-s10-5-aprovar-selecionados` no checkout `C:\Development\Layers`. Só `ve/`, `docs/` e `changelog.d/`.
- Spec (autoridade; ler a seção citada pela task): `docs/superpowers/specs/2026-12-07-s10-5-aprovar-selecionados-design.md`.
- `ve/ve-runtime.js`, `ve/ve-state.schema.json`, `VE.keys` e `ve/adapters/` não mudam. Baseline do bm: 9671 bytes, sha256 `877d40e401e3f248…`.
- Estilo de `ve/`: ES2020 sem módulos e sem dependência; as funções novas de `VE.review` não usam DOM.
- Os testes existentes (`ve-keys`, `ve-mark`, `ve-review`, `ve-smoke`, `ve-stale`, unit e E2E) passam **sem edição**. Com tudo marcado, rótulos e mensagens são os de hoje.
- Sem `store.published` e `store.publish`, nada muda.
- Chaves novas de `localStorage`: `<uiKey>.off` (JSON com array de `rid`) e `<uiKey>.base` (`VE.review.form(publicado)`).
- Texto vindo do estado entra no HTML por `hx()` ou `textContent`.
- Commit gate: `npm test` e `npx vitest run --config ve/vitest.config.js`. Antes de E2E, a porta 5181 livre (o `reuseExistingServer` serviria outro checkout).
- Testes `Metodo_Cenario_Esperado`; comentários e commits em EN; sem trailer de atribuição; sem push.
- Nunca stagear `e2e/menu-visual.spec.js-snapshots/` nem `layers-finall-localcopy.zip`.

## Review Focus

1. Espaço numa caixa com foco: marca e desmarca sem disparar atalho do editor nem `onField` (Task 3).
2. `<uiKey>.off` corrompido ou não-array: tudo marcado, sem erro (Task 3).
3. Host sem `published`/`publish`: nenhuma caixa nem botão novo (Task 3).
4. Primeira publicação parcial (publicado `null`) (Task 3).
5. Rótulo com `<` ou aspas: texto na tela e JSON válido na lista (Task 4).

## Escolhas deste plano além da spec

- Com `lost`/`leaked`, **Exportar** também fica desativado: a lista omitiria em silêncio o item marcado.
- Em "O publicado mudou" com seleção parcial, a mensagem de hoje ganha "Para publicar por cima, marque tudo."
- `rebase` devolve também `onlyLost`.

## Antes da Task 1 (controlador)

Gravar este plano em `docs/superpowers/plans/2026-12-07-s10-5-aprovar-selecionados.md`, pôr o link na coluna `plan` da linha S10.5 de `docs/roadmap.md`, regenerar o tracker (`python -X utf8 ~/.claude/design/_build_proto.py .`) e commitar `docs(S10.5): add the implementation plan (#105)`.

---

### Task 1: Separar e listar (`split`, `list`)

**Files:** Modify `ve/ve-editor.js` (dentro de `VE.review`, ~76-300). Create `ve/test/ve-select.test.js`.

**Interfaces — Produces:**
- `split(pub, draft, off)`; `off` = array ou `Set` de `rid` de linha pai. Retorna `{ state, rows, lost, leaked, k, m }`.
  - `m` = grupos de `group(diff(pub, draft))` cuja linha não é `rule-order`; `k` = quantos não estão em `off`.
  - `k < m`: `state = revert(pub, draft, left).state`, com `left` = linhas pai e filhas dos grupos desmarcados mais `rule-order`. `k === m`: `state` = cópia normalizada do rascunho.
  - `rows = diff(pub, state)`. "Marcadas" = pai e filhas dos grupos marcados, sem `move-home`, mais `rule-order` quando `k === m`. `lost` = marcadas fora de `rows`; `leaked` = `rows` fora das marcadas (comparar por `rid`).
- `list(pub, next, rows, mq)` → `{ format: 've-changes/1', exportedAt, media: { b, d, m }, changes, styles }`.
  - `media[sc] = mq[sc] || ''`. Fora: `ref`, `rule-order`, `move-home`.
  - Item: `{ rid, kind, op, scope, media, sel, label, prop, from, to }`, mais `val` (valor cru de `next`; ausente em `op: 'remove'`), `target`+`index` em `move`, `id` em `style`/`style-def`/`style-name` (nos dois últimos `id = row.sel`), `added`+`removed` (`[{ id, cpKey }]`) em `copy`.
  - `val`: `css`/`css-todos-iguais` o texto; `hide` `1`; `order` e `move` o objeto; `copy` o array de ids; `text` o texto; `style` `true`; `style-def` o texto; `style-name` o nome.
  - `label`: `next.lab[sel] || pub.lab[sel] || sel`; só em `style-def` e `style-name` (cujo `sel` é o id do estilo), `'estilo ' + nome`.
  - `styles[id]` = definição em `next.sty`, senão em `pub.sty`.

- [ ] **Step 1: Write the failing tests**

```js
import { describe, it, expect, beforeAll } from 'vitest';

let VE, V;
beforeAll(async () => { await import('../ve-runtime.js'); await import('../ve-editor.js'); VE = globalThis.VE; V = VE.review; });
const S = (o) => VE.norm(structuredClone(o));
const MQ = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
const parents = (p, d) => V.group(V.diff(p, d), p, d).map((g) => g.row).filter((r) => r.kind !== 'rule-order');
const ids = (rows) => rows.filter((r) => r.kind !== 'move-home').map((r) => r.rid).sort();

const mixed = () => {
  const pub = S({ v: 4, els: { b: { '#a': { color: 'red' }, '#b': { width: '1px' } } } });
  const draft = S({ v: 4, els: { b: { '#a': { color: 'green' }, [VE.cpKey('#c', 1)]: { color: 'blue' } } },
    del: { m: { '#d': 1 } }, dup: { b: { '#c': [1] } }, txt: { '#t': { t: 'novo' } },
    ord: { b: { '#l': { n: 3, order: [3, 1, 2], orig: ['x', 'y', 'z'] } } },
    sty: { zz: { n: 'Destaque', b: { 'margin-top': '9px' }, d: {}, m: {} } }, use: { '#e': ['zz'], '#f': ['zz'] } });
  return [pub, draft];
};

describe('VE.review.split', () => {
  it('split_NothingOff_StateIsDraft', () => {
    const [p, d] = mixed(), r = V.split(p, d, []);
    expect(V.form(r.state)).toBe(V.form(d)); expect(r.k).toBe(r.m); expect([r.lost, r.leaked]).toEqual([[], []]);
  });
  it('split_EverySubset_PublishesOnlyMarked', () => {
    const [p, d] = mixed(), groups = V.group(V.diff(p, d), p, d).filter((g) => g.row.kind !== 'rule-order');
    for (let bits = 0; bits < 2 ** groups.length; bits++) {
      const off = groups.filter((g, i) => !(bits & (1 << i))), r = V.split(p, d, off.map((g) => g.row.rid));
      expect([bits, r.lost, r.leaked]).toEqual([bits, [], []]);
      expect(ids(V.diff(r.state, d).filter((x) => x.kind !== 'rule-order'))).toEqual(ids(off.flatMap((g) => [g.row, ...g.children])));
    }
  });
  it('split_OffGroup_NoDeclarationInCss', () => {
    const [p, d] = mixed(), name = parents(p, d).find((r) => r.kind === 'style-name');
    expect(VE.css(d)).toContain('margin-top:9px');
    expect(VE.css(V.split(p, d, [name.rid]).state)).not.toContain('margin-top:9px');
  });
  it('split_PubNull_EverySubset', () => {
    const [, d] = mixed(), groups = V.group(V.diff(null, d), null, d).filter((g) => g.row.kind !== 'rule-order');
    for (let bits = 0; bits < 2 ** groups.length; bits++) {
      const r = V.split(null, d, groups.filter((g, i) => !(bits & (1 << i))).map((g) => g.row.rid));
      expect([bits, r.lost, r.leaked]).toEqual([bits, [], []]);
    }
  });
  it('split_RuleOrderPartial_NoLeak', () => {
    const p = S({ v: 4, els: { b: { '#a': { color: 'red' }, '#b': { color: 'red' } } } });
    const d = S({ v: 4, els: { b: { '#b': { color: 'red' }, '#a': { color: 'green' } } } });
    expect(V.diff(p, d).map((r) => r.kind)).toContain('rule-order');
    const off = parents(p, d)[0].rid, r = V.split(p, d, [off]);
    expect([r.m, r.k, r.leaked]).toEqual([1, 0, []]); expect(r.rows).toEqual([]);
  });
  it('split_CopyUsesUnmarkedStyle_Lost', () => {
    const d = S({ v: 4, dup: { b: { '#c': [1] } }, sty: { t: { n: 'T', b: { color: 'blue' }, d: {}, m: {} } }, use: { [VE.cpKey('#c', 1)]: ['t'] } });
    const copy = parents(null, d).find((r) => r.kind === 'copy'), style = parents(null, d).find((r) => r.kind === 'style-name');
    expect(copy).toBeTruthy(); expect(V.split(null, d, [style.rid]).lost.map((r) => r.kind)).toContain('style');
  });
});

describe('VE.review.list', () => {
  const all = (p, d) => V.list(p, d, V.diff(p, d), MQ);
  it('list_Copy_CarriesIdsAndCpKey', () => {
    const [p, d] = mixed(), c = all(p, d).changes.find((x) => x.kind === 'copy');
    expect(c.added).toEqual([{ id: 1, cpKey: VE.cpKey('#c', 1) }]); expect(c.removed).toEqual([]);
  });
  it('list_ValAndStyles_Raw', () => {
    const [p, d] = mixed(), l = all(p, d);
    expect(l.format).toBe('ve-changes/1'); expect(l.media.m).toBe(MQ.m);
    expect(l.changes.find((x) => x.kind === 'order').val.order).toEqual([3, 1, 2]);
    expect(l.styles.zz.n).toBe('Destaque');
    expect(l.changes.some((x) => x.kind === 'ref' || x.kind === 'rule-order')).toBe(false);
  });
});
```

Se a ordem das chaves de `mixed()` gerar linha `rule-order`, os testes já a excluem; se `VE.norm` descartar alguma entrada do fixture, ajuste o fixture ao schema, não o código.

- [ ] **Step 2: Run** `npx vitest run --config ve/vitest.config.js ve-select` → FAIL (`V.split is not a function`).
- [ ] **Step 3: Implement** `split` e `list` ao lado de `revert`; exportar no `return` de `VE.review`.
- [ ] **Step 4: Run** o mesmo comando → PASS. Depois a suíte inteira do `ve/` → PASS.
- [ ] **Step 5: Commit** `feat(ve): split a draft by marked groups and list the changes (S10.5 Task 1) (#105)`

### Task 2: Entradas, poda e base (`entries`, `drop`, `trim`, `rebase`)

**Files:** Modify `ve/ve-editor.js` (`VE.review`), `ve/test/ve-select.test.js`.

**Interfaces — Produces:**
- `entries(state)` → `Map<eid, valor>`. `eid = JSON.stringify([kind, scope, sel, prop, id])`, igual ao `rid` do `diff`, exceto cópia, que tem um `eid` **por id**: `['copy', sc, sel, 'cópias', id]`, valor `true`. `text` usa `scope 'b'` e `prop` `'text'` para `t`; `style` = `['style','b',sel,'estilo',id]` valor `true`; `style-def` = `['style-def', sc, id, prop, '']`.
- `drop(state, eids)` → estado novo normalizado sem essas entradas. Tirar uma cópia leva tudo sob `cpKey(sel, id)` (inclusive cópias dentro dela), os `mov` com destino dentro (`movesInto`) e os `lab`, `fp`, `orig` sob o `cpKey`. Um estilo **tocado** pelo drop que fica sem uso e sem propriedade sai.
- `trim(state, applied)` (`applied` no formato `ve-changes/1`) → `{ state, kept: [{ rid, why }] }`, `why` ∈ `missing | changed | partial`.
  - Desejadas: cada item com `op !== 'remove'`; `copy` vira um `eid` por `added[].id`; `style-name` é ignorado. Igualdade por `eq` do `val` (cópia e `style`: existência).
  - Guarda (b), **condição fixa, avaliada uma vez** antes das outras: um uso sai só se todas as propriedades do estilo, em todos os escopos, estão em `applied` com o mesmo `val` (não "estão para sair").
  - Guardas repetidas até estabilizar: (a) cópia sai só se toda entrada sob o `cpKey`, inclusive os `mov` de `movesInto`, estiver para sair, senão ela e o que está sob ela ficam; (c) uma propriedade de estilo sai só se todos os usos dele estiverem para sair.
- `rebase(base, pub, draft)` → `{ gone: eid[], clash: eid[], onlyLost: boolean }`.
  - Para cada entrada da base ausente em `pub` e presente no rascunho: igual (cópia: tudo sob ela igual) → `gone`; senão → `clash`. As entradas sob uma cópia em `clash` saem de `gone`.
  - `onlyLost` = toda entrada de `pub` existe na base com o mesmo valor.

- [ ] **Step 1: Write the failing tests**

```js
const listAll = (d) => V.list(null, d, V.diff(null, d), MQ);
const only = (d, pick) => ({ ...listAll(d), changes: listAll(d).changes.filter(pick) });
const eid = (...a) => JSON.stringify(a);

describe('VE.review.trim', () => {
  it('trim_WholeList_EmptiesState', () => {
    const [, d] = mixed(), r = V.trim(d, listAll(d));
    expect(r.kept).toEqual([]); expect(V.entries(r.state).size).toBe(0);
  });
  it('trim_MoveChangedSameLabel_Kept', () => {
    const a = S({ v: 4, mov: { b: { '#m': { to: '#x', i: 0 } } }, lab: { '#x': 'Coluna', '#y': 'Coluna' } });
    const b = S({ v: 4, mov: { b: { '#m': { to: '#y', i: 0 } } }, lab: { '#x': 'Coluna', '#y': 'Coluna' } });
    expect(V.trim(b, listAll(a)).kept.map((k) => k.why)).toEqual(['changed']);
  });
  it('trim_OlderCopyNotExported_Survives', () => {
    const pub = S({ v: 4, dup: { b: { '#c': [1] } } }), next = S({ v: 4, dup: { b: { '#c': [1, 2] } } });
    const r = V.trim(next, V.list(pub, next, V.diff(pub, next), MQ));
    expect(r.state.dup.b['#c']).toEqual([1]);
  });
  it('trim_CopyWithChildNotApplied_Kept', () => {
    const d = S({ v: 4, dup: { b: { '#c': [1] } }, els: { b: { [VE.cpKey('#c', 1)]: { color: 'red' } } } });
    const r = V.trim(d, only(d, (x) => x.kind === 'copy'));
    expect(r.state.dup.b['#c']).toEqual([1]); expect(r.kept[0].why).toBe('partial');
  });
  const styled = () => S({ v: 4, sty: { s: { n: 'S', b: { color: 'red', margin: '2px' }, d: {}, m: {} } }, use: { '#a': ['s'], '#b': ['s'] } });
  it('trim_RefusedStyleProp_UseKept', () => {
    const r = V.trim(styled(), only(styled(), (x) => x.prop !== 'margin'));
    expect(r.state.use).toEqual({ '#a': ['s'], '#b': ['s'] }); expect(r.state.sty.s.b).toEqual({ color: 'red', margin: '2px' });
  });
  it('trim_PropWithOtherUse_UseLeavesPropStays', () => {
    const r = V.trim(styled(), only(styled(), (x) => x.sel !== '#b'));
    expect(r.state.use).toEqual({ '#b': ['s'] }); expect(r.state.sty.s.b).toEqual({ color: 'red', margin: '2px' });
  });
  it('trim_NotInState_Missing', () => {
    const [, d] = mixed();
    expect(V.trim(VE.newState(), listAll(d)).kept.every((k) => k.why === 'missing')).toBe(true);
  });
});

describe('VE.review.drop', () => {
  it('drop_Copy_TakesMovesIntoItAndLeftovers', () => {
    const k = VE.cpKey('#c', 1), d = S({ v: 4, dup: { b: { '#c': [1] } }, mov: { b: { '#e': { to: k, i: 0 } } }, lab: { [k]: 'x' } });
    const out = V.drop(d, [eid('copy', 'b', '#c', 'cópias', 1)]);
    expect(out.mov.b).toEqual({}); expect(out.lab[k]).toBeUndefined(); expect(V.nextId(out, null, '#c')).toBe(1);
  });
});

describe('VE.review.rebase', () => {
  const base = () => S({ v: 4, els: { b: { '#a': { color: 'red' }, '#b': { color: 'red' } } } });
  const pub = () => S({ v: 4, els: { b: { '#b': { color: 'red' } } } });
  const A = () => eid('css', 'b', '#a', 'color', '');
  it('rebase_Trimmed_Gone', () => expect(V.rebase(base(), pub(), base())).toEqual({ gone: [A()], clash: [], onlyLost: true }));
  it('rebase_ChangedAfter_Clash', () => {
    const d = base(); d.els.b['#a'].color = 'blue';
    expect(V.rebase(base(), pub(), d)).toEqual({ gone: [], clash: [A()], onlyLost: true });
  });
  it('rebase_RemovedByOwner_Nothing', () => expect(V.rebase(base(), pub(), pub())).toEqual({ gone: [], clash: [], onlyLost: true }));
  it('rebase_PublishedAlsoChanged_NotOnlyLost', () => {
    const p = pub(); p.els.b['#b'].color = 'blue';
    expect(V.rebase(base(), p, base()).onlyLost).toBe(false);
  });
});
```

`nextId(next, pub, key)`: confira a assinatura real antes de usar e ajuste a chamada.

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** as quatro funções, reusando `under` e `movesInto`; `entries` percorre o estado, nunca o `diff`. **Step 4: Run** → PASS, suíte do `ve/` → PASS.
- [ ] **Step 5: Commit** `feat(ve): trim applied entries from a state and compare with its base (S10.5 Task 2) (#105)`

### Task 3: Marcas e publicação parcial no painel

**Files:** Modify `ve/ve-editor.js` (fluxo `rv*` ~516-720, corpo da revisão na linha ~2057, barra de botões ~2110-2112, `onBtn` ~2220), `ve/ve-editor.css` (~299-331). Create `ve/e2e/ve-select.spec.js`.

`#edx-rv-all` e `#edx-rv-k` são HTML fixo entre `#edx-rv-msg` e `#edx-rv-list`. Nada novo vira `li` dentro de `#edx-rv-list`: os testes atuais contam esses `li`.

**Interfaces — Consumes:** `VE.review.split` (Task 1). **Produces:** `rvOff` (`Set` de `rid`), `rvSplit()` (memorizado por snapshot, publicado e marcas), `rv.sent = { k: 'ok', at, n, part, prev, next }`.

Comportamento:
- Caixa (`type="checkbox" data-x="rvmark"`, `aria-label="Publicar: <rótulo>"`) só na linha pai; a linha `rule-order` mostra a nota "vai junto quando tudo está marcado". "Marcar todas" (`#edx-rv-all`, três estados) e a contagem `k de m marcadas`.
- `rvOff` lido de `<uiKey>.off` (inválido → vazio), gravado a cada marca; reduzido aos `rid` de linha pai atuais **só** em três pontos: dentro de `rvBoot` com `rv.load === 'ok' && rv.found !== null`, após publicar e ao descartar. Nunca em repintura: com o publicado não lido, `rvGrp()` devolve `[]` e apagaria as marcas. "Voltar ao publicado" tira o `rid` da linha.
- Rótulo do botão de publicar (`q` = "a confirmar" entre as linhas que vão ao ar):

| Marcadas | `q` | Rótulo |
|---|---|---|
| todas | 0 | Aprovar e publicar |
| todas | q | Publicar com q a confirmar |
| k de m | 0 | Publicar k de m |
| k de m | q | Publicar k de m (q a confirmar) |
| nenhuma | — | Publicar 0 de m (desativado) |

- `k === 0 && m > 0`: desativado, com "Marque ao menos uma mudança.". `lost`/`leaked`: desativado, com "“<rótulo>” depende de uma mudança desmarcada. Marque o que ele usa ou desmarque-o.".
- `rvApprove`: retorna sem publicar se `k === 0 && m > 0`, se há `lost`/`leaked`, ou se `over && k < m`. Publica `split(...).state`; a conferência após erro compara com ele; sucesso: `rvSetPub(cp(state))`, `rvBase()`, `rv.found` = ainda há diferença com o rascunho.
- A contagem "a confirmar" usa só as linhas publicadas (`split(...).rows`).
- `moved` com `k < m`: sem o botão "Publicar por cima", mensagem com "Para publicar por cima, marque tudo.".
- Sucesso parcial: "Publicado às HH:MM: k mudanças. N seguem no rascunho." (`1 mudança`, `1 segue`). Total: texto de hoje.
- Caixas ativas com publicado lido e sem publicação em curso (inclusive em `moved`). `rvSig` inclui as marcas. `onField` ignora a caixa.

- [ ] **Step 1: Write the failing E2E** (copiar `seed`, `open`, `stored`, `title` de `ve-review.spec.js`; rascunho `D = { v: 4, els: { b: { '#ttl': GREEN, '#lead': GREEN } } }`, publicado `st('#ttl', RED)`; `box = (n) => page.locator('#edx-rv-list [data-x="rvmark"]').nth(n)`)

| Teste | Asserções |
|---|---|
| `select_Default_AllMarkedLabelUnchanged` | 2 caixas marcadas; `#edx-rv-pub` = "Aprovar e publicar"; `#edx-rv-k` = "2 de 2 marcadas" |
| `select_Unmark_PublishesOnlyMarked` | desmarca `#lead` → "Publicar 1 de 2"; após clicar: `PUB.els.b['#ttl'].color` verde, `PUB.els.b['#lead']` ausente, `DRAFT` com os dois; título "Rascunho · 1 mudança sem publicar"; mensagem `/Publicado às \d\d:\d\d: 1 mudança\. 1 segue no rascunho\./` |
| `select_Reload_KeepsMark` | desmarca, recarrega, abre: continua desmarcada |
| `select_NoneMarked_Disabled` | "Marcar todas" desliga tudo: botão desativado e a frase visível; `vePublishes` 0 |
| `select_MovedPartial_NoOverButton` | publicado muda por fora (como `moveOutside`), uma desmarcada: sem `[data-x="rvover"]`; marcando tudo, o botão volta |
| `select_PublishFails_MarksKept` | `veCtl.publishFail = true`: "Não foi possível publicar"; a caixa segue desmarcada |
| `select_StaleUnmarked_NoConfirm` | rascunho com `els.b['#nope']` desmarcado: rótulo sem "a confirmar" e publica sem a caixa de confirmação |
| `select_Space_TogglesWithoutShortcut` | foco na caixa, `Space` alterna; o número de mudanças no título não muda |
| `select_CorruptOff_AllMarked` | `localStorage['ve.review.off'] = '{x'`: tudo marcado, sem erro no console |
| `select_NoReview_NoControls` | `?owner&norev`, painel aberto: `toHaveCount(0)` para `[data-x="rvmark"]` e `#edx-rv-exp` visíveis (`:visible`) |
| `select_PublishedRetry_KeepsMarks` | desmarca; recarrega com `?owner&pubonce`; "Tentar de novo": a caixa segue desmarcada |
| `select_FirstPublishPartial_OnlyMarked` | publicado `null`: `PUB` só com a marcada |

- [ ] **Step 2: Run** `npx playwright test --config ve/playwright.config.js ve-select` → FAIL.
- [ ] **Step 3: Implement** o comportamento acima. **Step 4: Run** `ve-select` e a suíte E2E inteira → PASS.
- [ ] **Step 5: Commit** `feat(ve): publish only the marked changes (S10.5 Task 3) (#105)`

### Task 4: Exportar a lista

**Files:** Modify `ve/ve-editor.js`, `ve/ve-editor.css`, `ve/e2e/ve-select.spec.js`.

**Interfaces — Consumes:** `VE.review.list` (Task 1), `rvSplit()` e `rv.sent.prev/next` (Task 3).

- Botão `#edx-rv-exp` "Exportar k marcadas" ("1 marcada"): `list(rv.pub, split.state, split.rows, MQ)`. Desativado com `rvBlocked()`, `k === 0`, `lost`/`leaked` ou lista vazia.
- Na mensagem de sucesso, `[data-x="rvexpsent"]` "Exportar o que foi publicado": `list(prev, next, diff(prev, next), MQ)`.
- Saída em `<textarea id="edx-rv-io" readonly aria-label="Lista das mudanças">`, selecionada; `status('Exportado: copie o texto.')`. Some ao mudar rascunho, marcas ou publicado, e ao sair da revisão.

- [ ] **Step 1: Failing E2E:** `export_Marked_ListsOnlyMarked` (JSON com `format: 've-changes/1'`, `changes.map(c => c.sel)` = `['#ttl']`); `export_AfterPublish_ListsPublished`; `export_ThenImport_Refused` (colar em `#edx-io`, "Importar" → "Nada para importar."); `export_LabelWithAngleAndQuote_ValidJson` (`lab['#ttl'] = 'A <b> "x"'`: `JSON.parse` devolve igual e a lista não cria elemento `b`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `ve-select` e `ve-review` → PASS.
- [ ] **Step 5: Commit** `feat(ve): export the marked or published changes (S10.5 Task 4) (#105)`

### Task 5: Rascunho depois da poda

**Files:** Modify `ve/ve-editor.js` (`rvBase`, `rvBoot`, `rvSee`, `rvReload`, `rvApprove`, `rvBlocked`, `rvMsg`, `rvRow`, `onBtn`), `ve/e2e/ve-select.spec.js`.

**Interfaces — Consumes:** `VE.review.rebase`, `drop` (Task 2).

- `rvBase()` grava também `<uiKey>.base = rvForm(rv.pub)`. A base só vale se `VE.hsh(base) === draftBase`.
- Uma função `rvGone(pub)`: com base válida, `rebase(base, pub, E)`. `clash` → desmarca a linha pai e guarda `rv.clash` (nota na linha: "saiu do publicado; publicar pode duplicar o que já está no fonte"). `gone` não vazio → `rv.flag = 'gone'` e guarda `gone`.
- Chamadas: em `rvBoot`, depois do ramo que adota o publicado e antes de marcar `moved` (com `'gone'`, retorna sem marcar `moved`); em `rvSee`, depois de `rvSetPub` e do `rv.flag = null`, e **antes** de `rvBase()`: se `rvGone` pôs `'gone'`, `rvSee` **não** chama `rvBase()` (a base só muda na escolha do dono; senão uma recarga sem escolher perde o aviso e o podado volta ao publicado); no fim de `rvReload`, nos dois caminhos (com e sem `boot`). `rv.flag` guarda um estado só: sem essa chamada, "Recarregar rascunho" apagaria o aviso e o podado voltaria ao publicado.
- `rvApprove` retorna sem publicar com `rv.flag === 'gone'` (a guarda dele não usa `rvBlocked()`).
- Achar a linha pai de uma entrada: o `eid` de cópia leva o id e o `rid` do `diff` leva `''`. Para cópia, trocar o último elemento por `''`; depois achar o grupo de `rvGrp()` cuja linha ou filha tem esse `rid` e usar `g.row.rid`.
- `rv.flag === 'gone'`: mensagem "N itens saíram do publicado (foram para o fonte?)." ("1 item saiu do publicado (foi para o fonte?).") com `[data-x="rvgonedrop"]` "Tirar do rascunho" e `[data-x="rvgonekeep"]` "Manter", antes de qualquer outro aviso menos "outra aba" e "não foi possível ler"; `rvBlocked()` verdadeiro; faixa e lista continuam.
- "Tirar do rascunho": `rvApply({ state: VE.review.drop(E, gone), txt: Object.keys(E.txt) })` (entra no Ctrl+Z). "Manter": desmarca as linhas pai dessas entradas.
- Depois da escolha: `onlyLost` → `rvBase()`, `flag = null`; senão apagar `<uiKey>.base` (base inválida: vale o comportamento de hoje e o aviso não se repete em ciclo), `flag = 'moved'` com `rv.next` = o publicado lido.

- [ ] **Step 1: Failing E2E** (fluxo real, para o editor gravar a base: publicação **parcial** pela UI, com `#lead` desmarcado; depois reescrever `PUB` sem `#ttl` e recarregar. Não usar `open()`/`seed()` na recarga, que fazem `localStorage.clear()`: criar `reopen = async (page) => { await page.reload(); await page.evaluate(() => window.veReview.toggle(true)); }`. Para "publicar o resto", remarcar `#lead` antes)

| Teste | Asserções |
|---|---|
| `gone_AfterTrim_PromptBlocksPublish` | mensagem de 1 item; `#edx-rv-pub` desativado |
| `gone_Drop_NotRepublished` | "Tirar do rascunho", publicar o resto: `PUB` sem `#ttl`; recarregar: sem aviso |
| `gone_Drop_UndoBringsBack` | Ctrl+Z: o rascunho volta a ter `#ttl` |
| `gone_Keep_UnmarkedNoRepeat` | "Manter": caixa de `#ttl` desmarcada; recarregar: sem aviso |
| `gone_FullPublishThenTrim_AdoptsAsToday` | publicação total, poda, recarga: "Publicado · sem rascunho" |
| `gone_ChangedAfter_UnmarkedWithNote` | muda `#ttl` no rascunho antes da recarga: linha desmarcada com a nota |
| `gone_StaleBaseHash_AsToday` | `.base` adulterada: aviso de hoje, "O publicado mudou" |
| `gone_ReloadDraft_PromptStays` | com o aviso na tela, outra aba grava o rascunho, "Recarregar rascunho": o aviso continua e publicar segue desativado |
| `gone_KeepWithOtherChange_NoLoop` | `PUB` sem `#ttl` e com outro valor mudado: "Manter" → "O publicado mudou" → "Ver a diferença atual": sem o aviso de itens |
| `gone_SeeThenReload_PromptStays` | sem recarregar após a poda: remarca `#lead`, publica ("O publicado mudou"), "Ver a diferença atual" mostra o aviso; `reopen` sem escolher: o aviso continua e publicar segue desativado |
| `gone_CopyClash_Unmarked` | rascunho com cópia publicada e depois editada por dentro, `PUB` sem a cópia: a caixa da linha da cópia desmarcada |

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `ve-select` e a suíte E2E inteira → PASS.
- [ ] **Step 5: Commit** `feat(ve): ask the owner when published entries left the layer (S10.5 Task 5) (#105)`

### Task 6: `ve-trim.mjs` e o procedimento

**Files:** Create `ve/tools/ve-trim.mjs`, `ve/test/ve-trim.test.js`, `ve/docs/aplicar-no-fonte.md` (frontmatter `type: doc`, `solution: Layers`).

**Interfaces — Consumes:** `trim`, `list`, `diff` (Tasks 1-2).
- `node ve/tools/ve-trim.mjs <style.json> <aplicadas.json>`: estado podado (JSON) no stdout; `kept` no stderr, uma linha `why rid` por item; saída 0, 1 (sobrou `kept`) ou 2 (arquivo ilegível, JSON inválido, `format` diferente de `ve-changes/1`, uso errado).
- `node ve/tools/ve-trim.mjs --list <style.json> --media "d=<consulta>,m=<consulta>"`: lista de todo o publicado; sem `--media` sai 2.
- Carrega o editor com `await import('../ve-runtime.js'); await import('../ve-editor.js');`.

- [ ] **Step 1: Failing tests** com `spawnSync(process.execPath, [...])` sobre arquivos em `os.tmpdir()`: `cli_ListThenTrim_EmptiesState` (saída 0, estado sem entradas); `cli_ChangedValue_Exit1KeptOnStderr`; `cli_ListWithoutMedia_Exit2`; `cli_BadFormat_Exit2`; `cli_ListMedia_UsesTheQueries` (`media.m === '(max-width: 860px)'`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Write** `aplicar-no-fonte.md` com os 8 passos da seção "Procedimento do Claude Code" da spec, os comandos exatos do `ve-trim.mjs` e um exemplo de lista.
- [ ] **Step 6: Commit** `feat(ve): trim the layer from the command line and document the apply procedure (S10.5 Task 6) (#105)`

### Task 7: Documentação, decisão e verificação ponta a ponta

**Files:** Modify `ve/README.md`, cabeçalho de `ve/ve-editor.js`, `docs/architecture-decisions.md`, `ve/docs/proposta-arquitetura.md`. Create `changelog.d/feature-261207-0-s10-5-aprovar-selecionados.md`.

- [ ] **Step 1:** README e cabeçalho: marcas, `split`, `list`, `entries`, `drop`, `trim`, `rebase`, chaves `.off` e `.base`, formato `ve-changes/1`, link para o procedimento. README § "Rascunho e publicação": `publish` pode receber um estado parcial.
- [ ] **Step 2:** ADR "2026-12-07 · Gravar no fonte passa pelo Claude Code, não pelo Layers" no formato das entradas existentes; nota no §3 de `proposta-arquitetura.md` apontando para ela.
- [ ] **Step 3:** changelog (skill `changelog-draft`) com `### Added` e `### Perf` (estimated: `split` memorizado, só com desmarcada; `list` no clique; por repintura uma consulta em `Set` por grupo).
- [ ] **Step 4 (controlador):** ensaio do procedimento nos dois modos sobre uma cópia de `ve/fixtures/review.html` no scratchpad: publicar duas marcas, exportar, "só o diff" (conferir que o fonte não mudou), "aplicar" num repo git temporário, comparar o estilo computado antes e depois nas larguras 1440 e 390, podar. Registrar o resultado no relatório.
- [ ] **Step 5:** `npm test`; `npx vitest run --config ve/vitest.config.js`; `npx playwright test --config ve/playwright.config.js`; `npx playwright test --config ve/playwright.config.js ve-select --repeat-each=3`. Tudo verde; baseline do bm coberto por `ve-runtime.test.js`.
- [ ] **Step 6: Commit** `docs(ve): document selective publishing and the source procedure (S10.5 Task 7) (#105)`

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1, 2, 3, 4, 5, 6 | gen | Standard | Workhorse | funções puras, UI e ferramenta pequena |
| 7 | gen | Standard | Workhorse | docs e ensaio com julgamento |
| 7. Rodar as suítes | gen | Mechanical | Executor | rodar comandos e resumir |
| 1, 2, 3, 5. Revisão por task | review | Architectural | Architect | risco de perder ou duplicar mudança |
| 4, 6, 7. Revisão por task | review | Architectural | Architect | verifier ≥ generator |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — the issue already exists (#105, created when the spec was approved); nothing to create.

> [!DECISION] phase-intake
> Classificação: leaf **S10.5** sob **S10 Editor visual embutível**, já registrada e `in-progress`.

> [!DECISION] execution
> Method: **Subagent-driven**; Native só por nota do revisor (linhas Mechanical vão para o `executor`).
