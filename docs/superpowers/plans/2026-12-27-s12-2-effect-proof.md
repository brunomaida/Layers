---
title: "S12.2 · Prova de efeito antes de gravar: plano de implementação"
type: plan
solution: Layers
status: approved
created: 2026-12-27
---

# S12.2 · Prova de efeito antes de gravar: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

`index.html` passa a montar duas cópias da página antes de gravar um `.css`, e `lib/layers-core.js` decide quais mudanças ficam, saem ou geram aviso.

**Goal:** nenhum `.css` recebe uma mudança que não produz o valor da prévia, e nenhuma falha de gravação deixa um arquivo pela metade.

**Architecture:** o app monta as cópias A (prévia) e B (arquivo alterado) e lista as diferenças de `getComputedStyle`. O core, sem DOM, julga as diferenças e fecha o plano. `makeDraft`, `approve` e `exportFull` só gravam o que a prova devolve.

**Tech Stack:** JS puro (core em ES5), css-tree de `vendor/`, Vitest, Playwright com OPFS.

**Spec:** [2026-12-27-s12-2-effect-proof-design.md](../specs/2026-12-27-s12-2-effect-proof-design.md)

## Context

- **Reuses:** `mountMockDom`, `probeOne`, `scanRoot`, `fileOrder`, `writeInline`, `readInline`, `condActive`, `filesOf`; `patchCssAll`, `buildOrigin`, `matchBlocks`, `resolveProp`, `commonBlocks`; helpers `project`, `act`, `edit`, `readDisk`, `listDisk`.
- **ADRs:** 2026-12-05 (JS puro); uma nova na Task 9: provar por duas cópias.
- **Out of scope:** estado forçado (S12.4), prova no Ver diff, correção da ordem ao juntar layouts (S12.13).

## Global Constraints

- `support.js` não é editado. `lib/layers-core.js` continua ES5 e sem DOM.
- Nenhum elemento visual novo. Os textos vão para o registro do Salvar e para o toast que já existem.
- Toda gravação passa por `writeInto`/`writeText`.
- Os hosts das cópias são criados, lidos e removidos sem `await` no meio, com remoção em `finally`.
- Códigos: `NO_EFFECT`, `SIDE_EFFECT`, `UNPROVEN`. Formatos de linha: os da spec, § Textos novos no registro do Salvar.
- Prova sem recusa em até 1 s, com 1.500 nós e em `plain-admin`.
- Testes: `Metodo_Cenario_Esperado`. Comentários e commits em EN, sem atribuição a IA. `npm test` verde em cada commit.
- `index.html` é editado por âncora única, com a contagem conferida.

## Review Focus

| Entrada | Comportamento esperado | Task |
|---|---|---|
| Segunda edição do mesmo valor depois de Aprovar, sem recarregar | Passa: o valor aprovado, ainda inline no palco, não esconde o arquivo | 3 |
| Pai com largura recusada e filho em `%` também editado | Só o pai é recusado | 2, 3 |
| Valor do autor com `var()` num atalho (`padding: var(--p)`) | As cópias voltam exatamente a ele | 3 |
| Modal fechado, ou projeto recarregado, durante a prova | Nada é gravado e nenhum host sobra no documento | 4 |
| Disco cheio ao gravar o segundo de dois arquivos | O primeiro fica novo, o segundo antigo, e o ajuste do segundo continua na lista | 8 |

## Design: Architecture & Flows

```
 makeDraft ─┐                                   ┌─▶ kept    ─▶ patchCssAll ─▶ writeText
 approve   ─┼─▶ proveSet ─▶ settleProof ────────┤
 exportFull ┘      │            │ judge(plano)  ├─▶ refused ─▶ registro, continua na lista
                   │            ▼               └─▶ notes   ─▶ registro (SIDE_EFFECT, UNPROVEN)
                   │      proveLayout, um por layout com ajustes
                   │      ┌───────────┐   ┌───────────┐
                   └─────▶│ cópia A   │ ≠ │ cópia B   │ ─▶ diffs ─▶ judgeProof
       textos do disco    │ + prévia  │   │ + patch   │
                          └───────────┘   └───────────┘
```

### Task 1: `writeText` não grava às cegas

**Files:**
- Modify: `index.html` (`writeText`, `approve`, `rollback`)
- Create: `e2e/write-faults.spec.js`, `e2e/fault-helpers.js`

**Interfaces:**
- Produces: `faults(page, { at, mode, only, error = 'NotReadableError' }): Promise<void>` em `e2e/fault-helpers.js`. Envolve, na página, `getFileHandle`, `getFile`, `createWritable`, `write`, `close`, `move` e `removeEntry`. A chamada de número `at` lança `DOMException('injected', error)` (`mode: 'throw'`) ou nunca termina (`mode: 'hang'`). `only: string[]` limita as operações contadas. `window.__faultOps` guarda a lista `{ op, name }`.
- Produces: `this.mtimes[path]` é removido quando a data não pode ser lida depois de gravar.
- Produces: `entry.text[path]`, o texto aprovado, só para arquivos sem data.

- [ ] **Step 1: testes que falham**

| Teste | Asserção |
|---|---|
| `WriteText_CurrentFileUnreadable_Refuses` | `getFile` de `style.css` falha em `writeText`: a chamada rejeita, o arquivo fica igual, não nasce `.bak` nem `.tmp` |
| `WriteText_NewFile_IsCreated` | caminho que não existe: arquivo criado com o texto, sem `.bak` |
| `Rollback_MtimeUnreadAfterApprove_ComparesTheText` | a leitura da data falha depois de Aprovar: Reverter restaura o original |
| `Rollback_MtimeUnreadAndFileEdited_Refuses` | o mesmo, com o arquivo mudado fora: Reverter recusa e o arquivo fica igual |

- [ ] **Step 2:** `npx playwright test e2e/write-faults.spec.js --project=chromium --trace off` → falham.
- [ ] **Step 3: implementar.** `writeText` procura o arquivo com `fileHandle(path, false)`. Só `NotFoundError` vale como arquivo novo; qualquer outro erro sobe antes de criar algo. `rollback` compara data quando há, texto quando não há.
- [ ] **Step 4:** os 4 passam; `e2e/apply-flow.spec.js`, `e2e/write-log-hash.spec.js` e `npm test` verdes.
- [ ] **Step 5:** commit `fix(S12.2): refuse to write over a file that cannot be read (S12.2 Task 1)`.

### Task 2: Core julga as diferenças e fecha o plano

**Files:**
- Modify: `lib/layers-core.js` (`mergeLayoutChanges`, `api`)
- Test: `test/layers-core.test.js`

**Interfaces:**
- Produces: `judgeProof(diffs)`, com `diffs: { el, prop, want, got, by: key|null, near: key[] }[]`. `by` é a mudança que vence no alvo; `near`, as mudanças que escrevem `prop` quando o elemento não é alvo. Devolve `{ failed: { [key]: {el, prop, want, got}[] }, side: { [key]: {el, prop}[] } }`. Com `by`, vai para `failed`; sem ele, para `side` da primeira de `near`; sem nenhum, é ignorada.
- Produces: `settleProof(keys, judge)`, com `keys` na ordem do documento e `judge(keys): { failed, side }` síncrona. Devolve `{ kept: key[], refused: { [key]: diff[] }, side }`. As que falham saem juntas, e isso se repete até `judge` passar; depois cada uma volta sozinha e fica se nenhuma falhar. Se só uma saiu, não há nova tentativa. `side` é o do plano final.
- `key` aqui é a **chave da prova**, única no plano: `layoutId + '\n' + change.key`. A `key` da mudança só é única dentro de um layout.
- Produces: `mergeLayoutChanges` devolve em cada mudança `parts: { layoutId, key }[]`, todas as que entraram no grupo.

- [ ] **Step 1: testes que falham**

```js
it('judgeProof_AlvoEVizinho_SeparaFalhaDeEfeito', () => {
  const r = core.judgeProof([
    { el: 1, prop: 'padding-top', want: '8px', got: '1px', by: 'a', near: ['a'] },
    { el: 2, prop: 'padding-top', want: '0px', got: '8px', by: null, near: ['a', 'b'] },
    { el: 3, prop: 'color', want: 'red', got: 'blue', by: null, near: [] },
  ]);
  expect(r.failed).toEqual({ a: [{ el: 1, prop: 'padding-top', want: '8px', got: '1px' }] });
  expect(r.side).toEqual({ a: [{ el: 2, prop: 'padding-top' }] });
});
it('settleProof_FalhaPorTabela_SoORuimSai', () => {
  const judge = (ks) => ({ failed: ks.includes('pai') ? { pai: [1], ...(ks.includes('filho') ? { filho: [1] } : {}) } : {}, side: {} });
  const r = core.settleProof(['pai', 'filho', 'x'], judge);
  expect(r.kept).toEqual(['filho', 'x']);
  expect(Object.keys(r.refused)).toEqual(['pai']);
});
it('settleProof_UmaFalha_DuasRodadas', () => {
  let n = 0; core.settleProof(['a', 'b'], (ks) => { n++; return { failed: ks.includes('a') ? { a: [1] } : {}, side: {} }; });
  expect(n).toBe(2);
});
it('settleProof_FalhaNovaNaSegundaRodada_TambemSai', () => {
  const judge = (ks) => ({ failed: ks.includes('a') ? { a: [1] } : ks.includes('b') ? { b: [1] } : {}, side: {} });
  const r = core.settleProof(['a', 'b', 'c'], judge);
  expect(r.kept).toEqual(['c']);
  expect(Object.keys(r.refused).sort()).toEqual(['a', 'b']);
});
it('settleProof_NadaSobra_PlanoVazio', () => {
  const r = core.settleProof(['a'], (ks) => ({ failed: ks.length ? { a: [1] } : {}, side: {} }));
  expect(r.kept).toEqual([]);
});
it('mergeLayoutChanges_MesmaRegra_GuardaAsPartes', () => {
  const c = (layoutId, key) => ({ key, layoutId, src: 'a.css|.a|1', ord: 0, prop: 'top', to: '1px', scope: 'all', ids: ['0.0'] });
  const r = core.mergeLayoutChanges({ m: [c('m', 'k1')], n: [c('n', 'k2')] }, 'm', ['m', 'n'], () => '.a');
  expect(r.changes[0].parts).toEqual([{ layoutId: 'n', key: 'k2' }, { layoutId: 'm', key: 'k1' }]);
});
```

- [ ] **Step 2:** `npx vitest run test/layers-core.test.js` → os novos falham.
- [ ] **Step 3:** implementar as três.
- [ ] **Step 4:** `npm test` verde.
- [ ] **Step 5:** commit `feat(S12.2): judge the proof and settle the plan (S12.2 Task 2)`.

### Task 3: As duas cópias do layout ativo

**Files:**
- Modify: `index.html` (`buildProjectFromHtml`, `buildMockDom`, `loadProject`, `paint`, `repaint` e `writeInline`, novos `twinCopies` e `proveLayout`)
- Create: `e2e/effect-proof.spec.js`; `edit` sai de `e2e/origin-rule.spec.js` para `e2e/ctx-helpers.js`, exportado

**Interfaces:**
- Consumes: `judgeProof`.
- Produces: `mb.styleFor(texts: { [path]: string }): string`, o CSS que o mock recebe com esses textos no lugar dos da carga, na mesma ordem de colagem. O resultado por arquivo e texto é guardado. Em `loadProject`, `this.styleFor`.
- Produces: `this.authorStyle: WeakMap<Element, string>`, o `style` da montagem, e `this.previewed: WeakMap<Element, Set<longhand>>`, tudo que alguma prévia escreveu. `paint` grava em `style` sem passar por `writeInline` e também registra.
- Produces: `proveLayout(ctx, changes, before, after): diff[]`, síncrona. `before` e `after` são textos por caminho. `ctx = { layoutId, root, host, W, H, styleFor, els, hitsOf, order, inTree }`; `this.activeCtx()` monta o do palco. `el` nas diferenças é o elemento de `ctx.root`.

- [ ] **Step 1: testes que falham.** Cada um monta um projeto com `project()`, edita com `applyEdit` e chama `proveLayout` com `before` do disco e `after` de `patched`.

| Teste | CSS e edição | Diferenças esperadas |
|---|---|---|
| `Proof_ImportantInTheSameRule_TargetDiffers` | `.a{padding:1px !important}`, `padding-top` 8px | alvo, `want 8px`, `got 1px` |
| `Proof_PercentChildren_NoDiff` | pai com `width` editada, filhos `width:50%` | nenhuma |
| `Proof_SecondEditAfterApprove_NoDiff` | 8px, Aprovar, 9px | nenhuma |
| `Proof_AuthorInlineWins_TargetDiffers` | `style="color:red"` no elemento, `color` azul | alvo |
| `Proof_AuthorVarShorthand_Restored` | `style="padding:var(--p)"`, `padding-left` editado e revertido, `color` editada | nenhuma |
| `Proof_TransitionEdited_NoDiff` | `transition` editada | nenhuma |
| `Proof_RunningAnimation_NoDiff` | `opacity` editada com `@keyframes` em curso na mesma propriedade | nenhuma |
| `Proof_InteractOpenedPanel_KeepsItOpen` | painel aberto por `interactions`, `width:50%` dentro dele | nenhuma, e a largura lida é em `px` |
| `Proof_SharedShorthand_OtherElementDiffers` | `.card{padding:16px}` e `.card.featured{padding-top:0}`, `padding` em "Todos iguais" | 3 lados do `.featured`, com `by: null` |
| `Proof_ZeroSizeMember_NoDiff` | `.card` dentro de `display:none`, "Todos iguais" | nenhuma |
| `Proof_Always_LeavesNoHost` | qualquer, e uma com erro forçado | `[data-proof-host]` some do documento e o palco fica igual |

- [ ] **Step 2:** `npx playwright test e2e/effect-proof.spec.js --project=chromium --trace off` → falham.
- [ ] **Step 3: implementar.** A e B nascem de `ctx.root.cloneNode(true)` com `checked`, `indeterminate`, `value` e `selectedIndex` copiados. As propriedades de `previewed` voltam a `authorStyle`. Em A, cada mudança é escrita com `important`, na ordem de `ctx.order`. O CSS de A é `styleFor(before)`, o de B `styleFor(after)`. Depois do primeiro estilo, `getAnimations().forEach(a => a.cancel())` no shadow root das duas. São lidas, em todos os elementos, só as propriedades longas das mudanças. Um elemento fora de `inTree` que casa com o bloco de uma mudança `all` não vira diferença.
- [ ] **Step 4:** testes novos verdes; `e2e/origin-rule.spec.js`, `e2e/undo-redo.spec.js` e `npm test` verdes.
- [ ] **Step 5:** commit `feat(S12.2): compare the preview with the patched file on two copies (S12.2 Task 3)`.

### Task 4: Gerar e Aprovar passam pela prova

**Files:**
- Modify: `index.html` (`planChanges`, `makeDraft`, `discardDraft`, `approve`, novos `proveSet` e `proofLines`)
- Test: `e2e/effect-proof.spec.js`

**Interfaces:**
- Consumes: `proveLayout`, `settleProof`, `judgeProof`.
- Produces: `proveSet(changes, { set, live, after = null }): Promise<null | { kept, refused: { change, diffs, winner }[], notes: { code, change, els|count, layoutId }[], texts: { [path]: string } }>`. `live(): boolean` é conferida depois de cada `await`; falsa, devolve `null` e nada é gravado. `makeDraft` passa o teste do modal e do `loadSeq`; `approve` e `exportFull`, só o do `loadSeq`. `after` troca os textos de B pelos do disco. `texts` é o texto provado de cada `.css`.
- Produces: `modal.set.proof`, o resultado. `planChanges()` devolve `proof.kept` quando existe. `discardDraft` o apaga, e o plano volta inteiro.
- Produces: `proofLines(result): string[]`, no formato da spec.

- [ ] **Step 1: testes que falham**

| Teste | Asserção |
|---|---|
| `Draft_NoEffect_WritesNothing` | `.a{padding:1px !important}`: `listDisk` igual ao de antes, registro com `NO_EFFECT`, `1px`, `8px` e a regra vencedora, toast "Nada foi gravado", mudança na lista, estágio `plan` e histórico do mesmo tamanho |
| `Draft_OneOfTwoRefused_WritesTheGoodOne` | o arquivo aprovado tem só a boa; a recusada continua em `state.changes` e fora de `history[0].changes` e `history[0].dom` |
| `Draft_RefusedThenRevertApproval_KeepsRefusedPreview` | Reverter restaura o arquivo; a prévia da recusada continua |
| `Draft_SideEffect_WarnsAndApproves` | caso `.featured`: linha `SIDE_EFFECT` antes de Aprovar; Aprovar grava |
| `Draft_InactiveMedia_IsUnproven` | editar a 600 px, salvar a 1280 px: `UNPROVEN`, e o arquivo é gravado |
| `Draft_InsideModalDialog_IsUnproven` | alvo dentro de `dialog` aberto por `showModal()`: `UNPROVEN`, gravado |
| `Draft_InsideOpenPopover_IsUnproven` | alvo dentro de `popover` aberto por `showPopover()`: o mesmo |
| `Draft_FiveSideElements_ShowsThreeAndTheRest` | a linha cita 3 elementos e `+2` |
| `Draft_TemplateChange_SaysTextOnly` | fixture `dc-template`: linha "prova só do texto"; gravação igual à de hoje |
| `Draft_ProofThrows_WritesNothing` | `styleFor` lança: registro com o erro, nenhum arquivo novo |
| `Draft_ModalClosedWhileProving_WritesNothing` | nenhum arquivo novo, nenhum host |
| `Draft_ReloadWhileProving_WritesNothing` | `loadProject` durante a prova: o mesmo |
| `Draft_AllRefusedWithOtherLayout_KeepsItsStoredChanges` | nada sobra no plano: a pendência guardada do outro layout fica igual |
| `Draft_DiscardAfterRefusal_PlanIsWhole` | Descartar devolve o plano com as duas mudanças |

- [ ] **Step 2:** rodar o arquivo → os novos falham.
- [ ] **Step 3: implementar.** Ordem em `makeDraft`: ler os `.css` do layout, tirar os arquivos com `drifted`, provar, gravar `texts`. `UNPROVEN` não é pintada em A nem julgada. A regra vencedora sai de `resolveProp` sobre `buildOrigin` dos textos alterados, só quando há recusa. Só as mudanças com `layoutId` do ativo são pintadas e julgadas aqui; as outras entram na Task 6 e até lá passam sem prova. Se nada gravável sobra, o modal volta a `stage: 'plan'` e `proof` é apagado, para Aprovar não rodar sobre um plano vazio. Em `approve`, `left` inclui as recusadas do layout ativo, achadas pela chave da prova.
- [ ] **Step 4:** testes novos, `e2e/apply-flow.spec.js`, `e2e/dc-write.spec.js`, `e2e/layouts.spec.js`, `e2e/pending-persist.spec.js` e `npm test` verdes.
- [ ] **Step 5:** capturas no Chromium do registro com `NO_EFFECT`, `SIDE_EFFECT` e `UNPROVEN`, conferidas: texto inteiro, sem corte.
- [ ] **Step 6:** commit `feat(S12.2): refuse a change the file would not show (S12.2 Task 4)`.

### Task 5: Rascunho editado à mão

**Files:**
- Modify: `index.html` (`approve`)
- Test: `e2e/effect-proof.spec.js`

**Interfaces:**
- Consumes: `proveSet` com `after`.

- [ ] **Step 1: testes que falham**

| Teste | Asserção |
|---|---|
| `Approve_HandEditHarmless_WritesTheDraft` | comentário e regra nova no rascunho: o disco recebe o texto editado |
| `Approve_HandEditKillsAChange_RefusesThatFile` | a declaração é apagada do rascunho: `style.css` igual, a linha cita a propriedade e o seletor, o estágio continua no rascunho |
| `Approve_TwoFilesOneKilled_WritesTheOther` | o outro arquivo é provado sem o recusado e gravado |
| `Approve_HandEditMovesOthers_WarnsAndWrites` | linha `SIDE_EFFECT`, arquivo gravado |
| `Approve_UntouchedDraft_DoesNotProveAgain` | `proveLayout` não é chamado |

- [ ] **Step 2:** rodar → falham.
- [ ] **Step 3: implementar.** `approve` lê e confere todos os arquivos antes da primeira gravação. Se um rascunho difere de `proof.texts`, prova com os textos do disco; um arquivo recusado volta ao texto atual e o resto é provado de novo. O tratamento de blocos da S12.1 (`entry.hand`) não muda.
- [ ] **Step 4:** testes novos, `Origin_HandEditedDraft_*`, `Apply_HandEditedDraft*` e `npm test` verdes.
- [ ] **Step 5:** commit `feat(S12.2): prove a hand-edited draft before it replaces the file (S12.2 Task 5)`.

### Task 6: Outros layouts

**Files:**
- Modify: `index.html` (`probeOne`, `buildSaveSet`, `proveSet`, `approve`, `clearOtherPending`)
- Test: `e2e/effect-proof.spec.js`

**Interfaces:**
- Consumes: `parts` de `mergeLayoutChanges`, `proveLayout`.
- Produces: `set.byLayout: { [layoutId]: change[] }`, a lista de cada layout, com o valor do vencedor nos conflitos.
- Produces: `layoutCtx(layoutId): Promise<ctx>`, montado como em `probeOne`, com origem, elementos e ordem do próprio layout. `dispose()` remove o host.
- Produces: `keepRefused(layoutId, keys, before, after): Promise<void>`, que regrava a pendência só com as recusadas, os blocos remapeados por `commonBlocks` e o hash de uma sonda nova.

- [ ] **Step 1: testes que falham**, com a fixture `multi-layout` ou um projeto de dois layouts que dividem `style.css`

| Teste | Asserção |
|---|---|
| `Proof_OtherLayoutGood_IsWritten` | mudança só em B: provada nos elementos de B, gravada |
| `Proof_SameIdOtherElement_NoFalseRefusal` | `0.1` é outro elemento em cada layout: nenhuma recusa |
| `Proof_MergeOrderDiffers_IsRefused` | `.n{color:red}`; no ativo, `margin-top` 5px e depois `margin` 4px; no outro, a ordem inversa. A lista fundida gravaria 5px com 4px na tela do ativo. `margin` é recusada, e o arquivo aprovado ganha só `margin-top: 5px` |
| `Proof_SameKeyInTwoLayouts_RefusesOnlyOne` | a mesma `key` em blocos diferentes, uma sem efeito: só ela sai, e a outra é gravada |
| `Proof_RefusedInOneLayout_LeavesTheWholePlan` | a recusa em B tira a mudança fundida e mantém as `parts` nos dois |
| `Proof_ForeignChangeMovesActive_OneLinePerLayout` | uma linha `SIDE_EFFECT` com o nome do layout e a contagem |
| `Approve_RefusedInOtherLayout_StaysStored` | depois de Aprovar, abrir B mostra a recusada, sem aviso de "fonte mudou", apontando para o mesmo bloco |
| `Proof_ConflictLoser_UsesTheWinnerValue` | conflito anunciado: nenhuma recusa no layout perdedor |

- [ ] **Step 2:** rodar → falham.
- [ ] **Step 3: implementar.** `judge` junta as diferenças de todos os layouts com ajustes no plano. As cópias de cada layout vivem só durante uma chamada; o `ctx` fica montado até o fim da prova e some em `finally`.
- [ ] **Step 4:** testes novos, `e2e/layouts.spec.js`, `e2e/scope-all-equal.spec.js` e `npm test` verdes.
- [ ] **Step 5:** commit `feat(S12.2): prove the stored changes of the other layouts (S12.2 Task 6)`.

### Task 7: Exportar

**Files:**
- Modify: `index.html` (`exportFull`)
- Test: `e2e/effect-proof.spec.js`

- [ ] **Step 1: testes que falham:** `Export_RefusedChange_StaysOutOfFileAndManifest` (arquivo sem ela, `layers-changes.json` sem ela, registro com `NO_EFFECT`) e `Export_AllRefused_WritesNoSheet` (nenhum `.css` na pasta de destino, toast "Nada foi gravado"). O destino é uma pasta OPFS dada por `showDirectoryPicker` substituído.
- [ ] **Step 2:** rodar → falham.
- [ ] **Step 3:** `exportFull` prova depois do seletor de pasta e grava `texts`.
- [ ] **Step 4:** testes novos, `e2e/write-log-hash.spec.js` e `npm test` verdes.
- [ ] **Step 5:** commit `feat(S12.2): prove before exporting (S12.2 Task 7)`.

### Task 8: 50 pontos de falha

**Files:**
- Modify: `e2e/write-faults.spec.js`; `index.html` só se um ponto falhar

**Interfaces:**
- Consumes: `faults`, com `error`

- [ ] **Step 1: testes.** Projeto com dois `.css` e uma mudança em cada. Uma passada sem falha conta as operações de Gerar, Aprovar e Reverter. Os 50 pontos são espalhados por igual entre elas; se houver menos de 50, os que faltam repetem os pontos de `write`, `close` e `move` com outro erro (`QuotaExceededError`).

| Teste | Em cada ponto |
|---|---|
| `Faults_50Throws_EveryFileIsWhole` | `a.css` e `b.css` são byte a byte a versão antiga ou a nova; se a nova está lá, o `.design-history/` tem a antiga; o ajuste de um arquivo não gravado continua na lista; repetir a ação sem falha termina com os dois certos |
| `Faults_10PageCloses_EveryFileIsWhole` | a operação fica presa, a página é fechada e outra, no mesmo contexto, lê a pasta: mesmas condições sobre os arquivos |

- [ ] **Step 2:** rodar. O tempo total fica abaixo de 60 s por teste; os 50 pontos são divididos em testes de 10 se passar disso.
- [ ] **Step 3:** corrigir o que aparecer em `writeText`, `approve` ou `rollback`, um teste por causa.
- [ ] **Step 4:** arquivo inteiro e `npm test` verdes.
- [ ] **Step 5:** commit `test(S12.2): interrupt the write at 50 points (S12.2 Task 8)`.

### Task 9: Custo, documentação e fechamento

**Files:**
- Modify: `e2e/perf.spec.js`, `docs/ARCHITECTURE.md`, `docs/architecture-decisions.md`, `docs/RELEASE-CHECKLIST.md`, a spec (as-built)
- Create: `changelog.d/feature-261227-0-s12-2-effect-proof.md` (até 2.048 bytes, com `### Perf`)

- [ ] **Step 1:** `Proof_PlainAdmin_UnderBudget` e `Proof_1500Tags_UnderBudget`: uma mudança "Todos iguais" boa, mediana de 5, até 1.000 ms, gravada em `results`. Registrar também o caso com 5 recusas, sem limite.
- [ ] **Step 2:** rodar `npm test` e a suíte E2E do Chromium em segundo plano; devolver `exit_code`, totais e nomes dos que falharam.
- [ ] **Step 3:** comparar as falhas com as de `develop` já conhecidas (`Orbit_*` e a guarda de resultados de `perf.spec.js`). Qualquer outra é investigada.
- [ ] **Step 4:** ARCHITECTURE (§ Ciclo do rascunho, § Guarda de conflito, § Edição entre layouts e uma seção da prova), ADR nova, checklist, fragmento e as-built. A linha da folha só vira `done` no fechamento.
- [ ] **Step 5:** commit `docs(S12.2): document the effect proof (S12.2 Task 9)`.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1, 2, 5, 7 | gen | Standard | Workhorse | interfaces e testes fechados |
| 3, 4, 6 | gen | Architectural | Architect | uma prova errada recusa edição boa ou grava edição sem efeito |
| 8 | gen | Standard | Workhorse | teste novo e correções localizadas |
| 9.1, 9.3, 9.4, 9.5 | gen | Standard | Workhorse | medição, comparação e prosa |
| 9.2 | gen | Mechanical | Executor | roda as suítes e resume, com `exit_code` |
| 1-9 | review | Architectural | Architect | revisão por tarefa, verificador no nível do gerador ou acima |
| Pre-merge review | review | Architectural | Architect | branch inteira |

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — o trabalho já é rastreado pela folha S12.2 do roadmap.

> [!DECISION] phase-intake
> Classificação: **meso** `S12.2` sob **S12**, já registrada. Destino: Unreleased. Não é fork.

> [!DECISION] execution
> Method: Default **Subagent-driven**. A linha Mechanical vai para o `executor`.
