---
title: "S10.6 · Embutir o editor visual em artefatos e mocks: plano de implementação"
type: plan
solution: Layers
status: draft
created: 2026-12-08
---

# S10.6 · Embutir o editor visual em artefatos e mocks: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

`ve/tools/ve-inject.mjs` embute runtime, adaptador genérico e editor inerte num HTML; o painel Revisar ganha o modo só exportar (`publish: false`); o `example.js` acha o editor por qualquer nome; um guia e o procedimento de aplicar no fonte cobrem a página injetada.

## Context

Spec aprovada (autoridade): `docs/superpowers/specs/2026-12-08-s10-6-embutir-artefatos-design.md`. Issue: criada na aprovação deste plano (callout abaixo); até lá, `0` no slug.

Reuses: `VE.review.split/list/form`, `rvBase`, `rvJoin`, `rvDrain`, `rvExport`, `rvMsg`, `rvActs`, `rvPaint` (`ve/ve-editor.js` ~733-1070); `VE.hsh`, `VE.norm` (`ve/ve-runtime.js`); `ve/tools/ve-trim.mjs` (padrão de CLI e de saídas 0/2); `ve/fixtures/review.html` e `review-adapter.js`; os helpers `seed`/`show`/`stored` de `ve/e2e/ve-select.spec.js`.
ADRs: 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`; 2026-12-07 · Gravar no fonte passa pelo Claude Code. Nenhuma entrada nova.
Out of scope: `ve-runtime.js`, `ve-state.schema.json`, `VE.keys`, `adapters/bm-site.js`, o app Layers, canvas do `/design`, banco do artefato, modo `--link`, skill do Claude.

**Goal:** embutir o VE num HTML comum com um comando e levar as edições do dono de volta à página sem perder nem duplicar mudança.
**Architecture:** o injetor é uma função pura sobre texto (`inject`, `remove`, `extractState`) com uma CLI fina; o adaptador genérico lê dois blocos JSON e executa o editor de blocos inertes só no primeiro clique do dono; o editor ganha um modo em que o painel Revisar exporta (`state`, `base`, `changes`) em vez de publicar, e reconhece a página reconstruída pela chave `.sent` e por `store.consumed()`.
**Tech Stack:** JS ES2020 sem módulos e sem dependência; Node para o injetor; Vitest (`ve/test`); Playwright (`ve/e2e`, porta 5181).
**Spec:** `docs/superpowers/specs/2026-12-08-s10-6-embutir-artefatos-design.md`

## Design: Architecture & Flows

```
┌─ ve/tools/ve-inject.mjs [NOVO] ─┐   escreve    ┌──────── página.html ────────────────┐
│ inject · remove · extractState  │────────────▶ │ bloco ve:begin…ve:end no fim do body │
│ CLI: -o --state --from --force  │              │  ve-config · ve-state (JSON)         │
│      --config --key --remove    │              │  ve-src-css · ve-src-js (inerte)     │
│      --extract-state            │              │  runtime · adapters/generic.js [NOVO]│
└───────────────▲─────────────────┘              └───────────────────┬─────────────────┘
                │ lista com state + base + exportedAt                │ #ve-edit, clique em Editar
                │                                                    ▼
                │                              ┌─ ve-editor.js [EDIT] ────────────────┐
                └──── Revisar › Exportar ◀─────│ modo só exportar: sem publicar       │
                                               │ .sent + store.consumed: reconhece o  │
                                               │ que a página reconstruída já traz    │
                                               └──────────────────────────────────────┘
```

### Mockup: painel Revisar no modo só exportar

```
┌─────────────────────────────────────────────────────┐
│ Rascunho · 3 mudanças só neste navegador            │
│                                    [Voltar a editar]│
├─────────────────────────────────────────────────────┤
│ ⚠ Há edições só neste navegador. Exporte e entregue │  <-- texto NOVO
│   ao Claude Code para os visitantes verem.          │
│ [-] Marcar todas                     2 de 3 marcadas│
│ [x] MUDOU  h1 · Título        [Voltar ao publicado] │
│ [x] MUDOU  p.lead · Abertura  [Voltar ao publicado] │
│ [ ] NOVA   div.card · Gama    [Voltar ao publicado] │
├─────────────────────────────────────────────────────┤
│ [Exportar 2 marcadas]   <-- vira o botão principal  │
│ [Descartar rascunho]    <-- sem "Aprovar e publicar"│
└─────────────────────────────────────────────────────┘
```

Na página, o único acréscimo visível é o botão "Editar" fixo no canto inferior direito, só com `#ve-edit`.

## Global Constraints

- Branch `feature/261208-0-s10-6-embutir-artefatos` no checkout `C:\Development\Layers`. Só `ve/`, `docs/` e `changelog.d/`.
- Spec (autoridade; ler a seção citada pela task): `docs/superpowers/specs/2026-12-08-s10-6-embutir-artefatos-design.md`.
- `ve/ve-runtime.js`, `ve/ve-state.schema.json`, `VE.keys` e `ve/adapters/bm-site.js` não mudam. Baseline do bm: 9671 bytes, sha256 `877d40e401e3f248…`.
- Estilo de `ve/`: ES2020 sem módulos e sem dependência; o injetor concatena por posição (`slice`), nunca `String.replace` com texto (o editor tem `$$`).
- Os testes existentes (`ve-keys`, `ve-mark`, `ve-review`, `ve-select`, `ve-smoke`, `ve-stale`, unit e E2E) passam **sem edição**. Sem `publish: false`, o editor se comporta como hoje.
- Chaves novas de `localStorage`: `<uiKey>.sent` (array de até 5 `{ at, state }`), `<uiKey>.seen` (texto) e `ve.<key>.draft` (só no adaptador genérico).
- Texto vindo do estado entra no HTML por `hx()` ou `textContent`.
- Commit gate: `npm test` e `npx vitest run --config ve/vitest.config.js`. Antes de E2E, a porta 5181 livre (o `reuseExistingServer` serviria outro checkout).
- Testes `Metodo_Cenario_Esperado`; comentários e commits em EN; commit cita `(S10.6 Task N)` e `(#N)` depois que a issue existir; sem trailer de atribuição; sem push.
- Nunca stagear `e2e/menu-visual.spec.js-snapshots/` nem `layers-finall-localcopy.zip`.

## Review Focus

1. Exportar parte, reconstruir a página com o `state` e recarregar: sem aviso falso de "O publicado mudou", e o resto segue como rascunho (Tasks 1 e 4).
2. Rascunho só com linha de referência ou só com a ordem das regras ainda exporta (Task 1).
3. Exportação velha contra um estado embutido mais novo é recusada, e reaplicar a mesma exportação não (Task 3).
4. Estado com `</script>`, `$$` e acentos ida e volta; página com `</body>` dentro de uma string de JS e `</BODY >` maiúsculo (Task 3).
5. `localStorage` que lança exceção: o dono edita e exporta na sessão (Task 4).

## Antes da Task 1 (controlador)

Spec e plano já estão commitados e ligados na linha S10.6. Rodar `pre-change-audit` e `gh-issue-gate` pelo caminho pré-decidido (o callout abaixo é o consentimento): criar a issue, pôr `#N` no roadmap e nos commits seguintes.

---

### Task 1: Modo só exportar no editor

**Files:** Modify `ve/ve-editor.js` (`REV` ~734, `rvBoot`/boot ~2804, `rvPaint` ~818, `rvMsg` ~950, `rvActs` ~968, `rvExport` ~994, `rvApprove` ~1023, `imp` ~2590, template ~2464, cabeçalho ~38-51), `ve/fixtures/review-adapter.js`. Create `ve/e2e/ve-export-only.spec.js`.

**Interfaces — Produces:**
- Adaptador: `store.publish === false` com `store.published` liga o modo; `store.consumed?: () => string | null | Promise<…>`. `REV = !!(A.store && A.store.published && (A.store.publish || A.store.publish === false))`; `XO = REV && A.store.publish === false`.
- Lista exportada em XO: `list(...)` mais `state` (`sp.state`) e `base` (`VE.hsh(rvForm(rv.pub))`).
- `review-adapter.js`: `?xo` põe `store.publish = false` e `store.consumed = () => localStorage.getItem('ve.review.consumed')`; sem `?xo` nada muda.

- [ ] **Step 1: Failing tests** em `ve-export-only.spec.js` (copiar os helpers `seed`/`show`/`stored` e usar `/fixtures/review.html?owner&xo`):
  - `exportOnly_Review_ExportInPlaceOfPublish` (`#edx-rv-pub` oculto **e** `#edx-rv-exp` visível e ativo; sem `pageerror`).
  - `exportOnly_ExportMarked_ListHasStateBaseAndOnlyMarkedChanges` (desmarcar `#lead`; `state.els.b['#ttl']` presente e `#lead` ausente; `base === VE.hsh(VE.review.form(pub))`; `changes` só com `#ttl`).
  - `exportOnly_OnlyRefRow_ExportEnabled` (rascunho só com uma linha `ref`: botão ativo, `changes` vazio, `state` com a mudança).
  - `exportOnly_DraftChangedInAnotherTab_ExportBlocked` (mudar `ve.review.draft` por fora antes de exportar → mensagem "O rascunho mudou em outra aba. Recarregue antes de exportar.").
  - `exportOnly_ImportList_Refused` ("Nada para importar." e o rascunho intacto).
  - `exportOnly_Strip_TextsOfTheMode` (as três faixas e as mensagens da tabela da spec).
  - `exportOnly_RebuiltWithFullState_NoConflictAndRestStaysDraft`: exportar 1 de 2, gravar `PUB = lista.state` e `ve.review.consumed = lista.exportedAt`, recarregar → sem "O publicado mudou"; faixa "Rascunho · 1 mudança só neste navegador"; `.sent` apagada.
  - `exportOnly_RebuiltWithAppliedTrimmed_AdoptsPublishedWhenDraftUntouched` e `…_AsksWhenDraftHasOwnEdit` (exportar com **tudo marcado**; PUB = `state` sem as entradas aplicadas; no segundo, uma edição nova no rascunho → "N itens saíram do publicado" com os dois botões).
  - `exportOnly_ReloadBeforeRebuild_SentSurvives` (exportar, recarregar com o `consumed` antigo: `.sent` intacta).
  - `exportOnly_TwoExportsFirstInjected_MatchesTheOlderOne` (exportar t1 e t2; `consumed = t1` → sem aviso falso; `.sent` fica só com t2).
  - `exportOnly_UnknownConsumedSameState_WarnsUntilSeen` (PUB igual ao anterior, `consumed` sem par, rascunho presente → "Esta página foi refeita a partir de uma exportação que este navegador não reconhece…"; recarregar mantém; "Recarregar rascunho" depois do aviso de outra aba também mantém; "Ver a diferença atual" libera Exportar e grava `.seen`).
  - `exportOnly_WithoutXo_NoSeenKey` (`?owner` sem `xo`, usar "Descartar rascunho": `ve.review.seen` não existe).
  - `exportOnly_WithoutXo_ReviewUnchanged` (`?owner` sem `xo`: botão "Aprovar e publicar" presente).
- [ ] **Step 2: Run** `npx playwright test --config ve/playwright.config.js ve-export-only` → FAIL.
- [ ] **Step 3: Implement** na ordem: (a) `REV`/`XO` e o cabeçalho; (b) `rvActs`: `pub.hidden = XO`, Exportar ativo com `XO ? !rvBlocked() && !no && sp.rows.length : <condição atual da linha 977>` (`export_NothingToList_Disabled` de `ve-select` não muda), classe `edx-b--go` no Exportar em XO; `rvApprove` volta cedo em XO; (c) `rvMsg` e `rvPaint` com os textos da spec, sem `rvover` nem `rvretry` de publicação em XO; (d) `rvExport` assíncrono, com `rvBusy` como trava contra clique duplo: em XO, `await rvDrain()`, `await A.store.load()` (rejeição → `rv.found = null`, sair), comparar `rvForm(d)` com `lastKept` (diferente → `rv.flag = 'tabs'`, sair); soltar `rvBusy` **antes** de preencher o campo (senão `rvActs` zera `rvOut`); acrescentar `state` e `base` e anexar `{ at: o.exportedAt, state: sp.state }` ao array `.sent`, cortado nas 5 últimas; (e) `imp`: recusar `format === 've-changes/1'`; (f) boot: ler `A.store.consumed` junto de `ready` e `pubRead` (erro conta como `null`), guardar em `rv.con` e chamar `rvTake(c)` antes de `rvJoin`. `rvTake(c) → boolean`: lê `.sent` em `try`; se há entrada com `at === c`, grava `rvBaseKey = rvForm(s.state)` e `rvKey = VE.hsh(rvForm(s.state))`, remove essa entrada e as anteriores e devolve `true`; senão não toca em nada. Regra `rvCon()`, só com `XO`, `c != null`, `rv.load === 'ok'` e `rv.found !== null` (senão não faz nada): sem par, com `c !== .seen`, linhas e `rv.flag` vazio → `rv.flag = 'moved'` e `rv.unknown = true` (`rvMsg` usa o texto próprio da spec); com par ou sem linhas → `.seen = c`. Chamar depois de `rvJoin` no boot e no fim de `rvReload`. `rvSee` e `rvDiscard` zeram `rv.unknown` e, com `XO` e `c != null`, gravam `.seen`. As regras de `rvJoin` ficam como estão.
- [ ] **Step 4: Run** a suíte nova → PASS; depois `npx playwright test --config ve/playwright.config.js` e `npx vitest run --config ve/vitest.config.js` → tudo verde sem editar teste existente.
- [ ] **Step 5: Commit** `feat(ve): add an export-only mode to the review panel (S10.6 Task 1)`

### Task 2: Caminho do editor no `example.js`

**Files:** Modify `ve/adapters/example.js:11`. Create `ve/e2e/ve-adapter-path.spec.js`.

- [ ] **Step 1: Failing tests:** `adapterPath_RenamedCopy_OpensEditor` (serve `fixtures/host.html` por `page.route` com `example.js` trocado por `outro-nome.js` e `adapters/outro-nome.js` com o corpo do `example.js`; `?owner`; clicar em Editar → `#edx` visível); `adapterPath_InlinePaste_DoesNotThrow` (página só com o runtime e o botão; `page.addScriptTag({ content })` com o corpo do `example.js`; sem `pageerror` e `window.veExample` definido). O segundo é guarda: já passa hoje e impede um `new URL` sem proteção.
- [ ] **Step 2: Run** → FAIL no primeiro; o segundo passa.
- [ ] **Step 3: Implement** `base = src ? new URL('../', src).href : ''` com `src = (document.currentScript && document.currentScript.src) || ''`.
- [ ] **Step 4: Run** a suíte nova e `ve-smoke` → PASS.
- [ ] **Step 5: Commit** `fix(ve): find the editor files from any adapter file name (S10.6 Task 2)`

### Task 3: `ve-inject.mjs` e o adaptador genérico

**Files:** Create `ve/tools/ve-inject.mjs`, `ve/adapters/generic.js`, `ve/test/ve-inject.test.js`.

`generic.js` nasce aqui porque o injetor o embute; o comportamento dele é provado no E2E da Task 4. Ele segue a spec § Adaptador genérico: IIFE com `'use strict'`; lê `ve-config` e `ve-state`; `VE.apply` antes de tudo; nada no `body`; `canEdit` trava com `#ve-edit`; botão "Editar" (`id="ve-open"`, `own`) em `document.documentElement`; no primeiro clique cria `<style>` e `<script>` no `<head>` com o texto de `ve-src-css`/`ve-src-js`, confere `VE.mount`, senão o botão diz "Editor bloqueado pela página"; `store` com `load`/`save` em `ve.<key>.draft` (sem `localStorage`: `load` devolve `null`), `published`, `consumed`, `publish: false`; `uiKey = 've.' + key`.

**Interfaces — Produces:** (a CLI só roda quando o arquivo é o ponto de entrada; as funções são exportadas)
- `inject(html: string, o: { state?: object | null, from?: object | null, force?: boolean, config?: object | null, key?: string | null, name: string, prior?: string | null }) → { html: string, notes: string[] }`. `state`/`from` já são objetos lidos; `prior` é o texto do arquivo de saída existente; `name` é o nome do arquivo de entrada. Recusa com `throw new Error(<motivo>)`; a CLI traduz em saída 2.
- `remove(html: string) → string`; `extractState(html: string) → object | null`.
- Bloco, nesta ordem, entre `<!-- ve:begin -->` e `<!-- ve:end -->` seguido de uma quebra de linha, antes do último `</body>`: `<script type="application/json" id="ve-config">`, `id="ve-state"` (só com estado), `<script type="text/plain" id="ve-src-css">`, `id="ve-src-js"`, `<script>` com `ve-runtime.js`, `<script>` com `adapters/generic.js`. Config: `{ key, consumed?, root?, pages?, own?, models?, scopes? }`.
- CLI conforme a spec § Comando: `<página> -o <saída> [--state f] [--from f] [--force] [--config f] [--key n]`, `--remove`, `--extract-state`; saída 0 ou 2, nada escrito no 2.

- [ ] **Step 1: Failing tests** (`inject` direto; a CLI com `spawnSync` como em `ve-trim.test.js`): `inject_Twice_SameFile`; `remove_AfterInject_RestoresBytes` (com BOM e CRLF); `inject_EditorSource_ByteEqualToFile` (o texto de `ve-src-js` é igual a `ve-editor.js`, `$$` intacto); `inject_StateWithScriptCloseAndAccents_RoundTrips` (`extractState` devolve o mesmo objeto); `inject_StateRawOrEnveloped_Accepted` (estado cru, lista com `state`, `bm-site-edits/1`) e `inject_OtherFormat_Refused`; `inject_StaleExport_RefusedUnlessForceOrAlreadyEmbedded`; `inject_StaleRawStateWithFrom_Refused`; `inject_CleanInputOverPrior_ChecksThePriorState`; `inject_From_WritesConsumed`; `inject_StateWithoutChangesList_ClearsConsumed` (cru e `bm-site-edits/1`); `inject_KeyPrecedence_FlagThenInheritedThenFileName` e `inject_EmptyKey_Refused`; `inject_InheritsStateAndConfigFromInputThenPrior` (e a nota diz de onde); `inject_NoBody_Refused`; `inject_BodyCloseInsideScriptString_UsesLastRealClose`; `inject_UpperCaseBodyWithSpace_Accepted`; `inject_NoCharset_Refused`, `inject_NonUtf8Charset_Refused`, `cli_InvalidUtf8_Exit2`; `inject_OrphanOrDuplicateMarker_Refused`; `sources_NoScriptCloseNoCommentOpen` (as quatro fontes sem `</script` e `<!--`, sem diferenciar maiúsculas); `cli_Exit2WritesNothing`.
- [ ] **Step 2: Run** `npx vitest run --config ve/vitest.config.js ve-inject` → FAIL.
- [ ] **Step 3: Implement.** Carregar `ve-runtime.js` e `ve-editor.js` como o `ve-trim` para `VE.norm`, `VE.hsh` e `VE.review.form`. Escape do JSON embutido: `<` e todo caractere ≥ U+0080 como escape unicode de 4 dígitos. `</body>` por regex `/<\/body\s*>/gi`, último match. Marcadores contados antes de qualquer escrita. Leitura com `TextDecoder('utf-8', { fatal: true, ignoreBOM: true })`; `-o` pode ser a entrada.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(ve): add the generic adapter and the injection command (S10.6 Task 3)`

### Task 4: Ciclo completo numa página injetada

**Files:** Modify `ve/adapters/generic.js` (o que os testes reprovarem). Create `ve/fixtures/plain.html` (HTML com `<meta charset="utf-8">`, `main` com seções por `id`, `<footer><p>` direto no `body`, sem nenhum script do VE), `ve/e2e/ve-inject.spec.js`.

**Interfaces — Consumes:** `inject`, `extractState`, `generic.js` (Task 3); modo só exportar e `store.consumed` (Task 1).

- [ ] **Step 1: Failing tests** em `ve-inject.spec.js` (página montada com `inject(readFileSync(new URL('../fixtures/plain.html', import.meta.url), 'utf8'), { name: 'plain', state })` e servida por `page.route('**/inj/*.html', …)` com `content-type: text/html; charset=utf-8`; no teste `file://`, gravar em `os.tmpdir()`):
  - `inject_Visitor_SeesEmbeddedStateAndNeverRunsEditor` (estilo aplicado; `typeof VE.mount === 'undefined'`; sem `#edx`, sem `#ve-open` visível).
  - `inject_OwnerHash_ShowsButtonAndOpensEditor`; `inject_HashChangedByPageAnchor_KeepsEditorOpen`.
  - `inject_Keys_SameAsCleanPage` (na página injetada, com o editor aberto, `VE.rt.keyOf` do `<p>` do rodapé é o literal `body > footer:nth-child(2) > p:nth-child(1)`, a posição dele na fixture limpa).
  - `inject_ExportPartThenReinjectAndReload_VisitorSeesItAndNoFalseConflict` (editar duas coisas, desmarcar uma, exportar; `inject` **sobre o HTML já injetado** com `state: lista` e `from: lista`; recarregar como visitante vê só a marcada; como dono, sem "O publicado mudou", e a outra segue no rascunho).
  - `inject_ApplyToSourcePath_AdoptsOrAsks` (exportar com tudo marcado; página reconstruída com o `state` podado das entradas aplicadas → o rascunho sem edição própria adota; com edição própria pergunta).
  - `inject_FileUrl_Works` e `inject_NoLocalStorage_StillExports` (`Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked') } })` via `addInitScript`; avisa "Não foi possível guardar o rascunho." e a exportação sai).
  - `inject_EditorBlockedByCsp_ButtonSaysSo` (meta CSP `script-src` só com os `sha256` dos dois `<script>` executáveis do bloco, calculados no teste sobre a saída do `inject`, sem `unsafe-inline`).
- [ ] **Step 2: Run** `npx playwright test --config ve/playwright.config.js ve-inject` → FAIL.
- [ ] **Step 3: Implement** em `generic.js` o que os testes reprovarem.
- [ ] **Step 4: Run** a suíte nova com `--repeat-each=3`, depois todo o `ve` → verde. Medir uma vez, na fixture `plain.html` injetada, o tamanho do HTML e o tempo até `DOMContentLoaded` com e sem injeção; anotar para o relatório.
- [ ] **Step 5: Commit** `test(ve): run the full embed cycle on an injected page (S10.6 Task 4)`

### Task 5: Guia, procedimento, documentação e verificação

**Files:** Create `ve/docs/embutir.md` (`type: doc`, `solution: Layers`), `changelog.d/feature-261208-0-s10-6-embutir-artefatos.md`. Modify `ve/docs/aplicar-no-fonte.md`, `ve/README.md`, `docs/TOPOLOGY.md` (linha `ve/`).

- [ ] **Step 1:** `embutir.md` com o conteúdo da spec § Guia: comando e config; dono abre, edita, exporta; os dois caminhos no Claude Code; publicar como artefato (privado, `base_version`, só com OK); limites. Exemplos com os comandos exatos do injetor e uma config.
- [ ] **Step 2:** `aplicar-no-fonte.md`: seção "Página injetada" com a tabela da spec; `--state` obrigatório depois de aplicar no fonte; nota no passo 1 de que a regra "a lista está publicada" não vale ali.
- [ ] **Step 3:** `README.md`: linhas de `adapters/generic.js`, `tools/ve-inject.mjs`, `fixtures/plain.html`; seção "Embutir" apontando o guia; contrato: `publish: false`, `store.consumed`, chaves `.sent` e `.seen`, `load` que devolve `null` sem armazenamento, troca da frase "Sem os dois métodos nada muda". `TOPOLOGY.md`: citar o injetor na linha `ve/`.
- [ ] **Step 4:** changelog (skill `changelog-draft`) com `### Added`, `### Fixed` e `### Perf` (estimated: o visitante baixa cerca de 330 KB a mais e compila só o runtime e o adaptador, cerca de 21 KB; o editor compila no primeiro clique; usar os números medidos na Task 4 se existirem).
- [ ] **Step 5 (controlador):** ensaio do caminho "aplicar no fonte" sobre `plain.html` injetada num repo git temporário do scratchpad: exportar, `ve-inject` de teste para conferir a lista, `--extract-state` para `estado.json`, aplicar no fonte, comparar estilo computado antes e depois nas larguras 1440 e 390, podar, `ve-inject --state podado.json --from lista.json`, reabrir como dono e ver o rascunho adotar o publicado. Registrar no relatório.
- [ ] **Step 6 (controlador, com OK do dono):** publicar `plain.html` injetada como artefato **privado**; conferir sob a CSP real que o editor abre, o rascunho persiste e as chaves resolvem. Sem OK, registrar "não verificado em artefato real" no relatório.
- [ ] **Step 7 (Mechanical):** `npm test`; `npx vitest run --config ve/vitest.config.js`; `npx playwright test --config ve/playwright.config.js`; `npx playwright test --config ve/playwright.config.js ve-export-only ve-inject --repeat-each=3`. Devolver o `exit_code` e a cauda da saída de cada um. Baseline do bm coberto por `ve-runtime.test.js`.
- [ ] **Step 8: Commit** `docs(ve): add the embed guide and the injected-page procedure (S10.6 Task 5)`

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1, 3, 4 | gen | Standard | Workhorse | UI do editor, ferramenta e adaptador |
| 2, 5 | gen | Standard | Workhorse | correção pequena com teste, e docs com julgamento |
| 5. Rodar as suítes (Step 7) | gen | Mechanical | Executor | rodar comandos e resumir |
| 1, 3, 4. Revisão por task | review | Architectural | Architect | risco de perder ou duplicar mudança |
| 2, 5. Revisão por task | review | Architectural | Architect | verifier ≥ generator |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

> [!DECISION] gh-issue-gate
> Issue-worthy: **Yes** — recurso novo em mais de 2 arquivos.
> Draft to be created (via `gh-issue-gate`):
> Title: feat: embed the visual editor into plain HTML mocks and artifacts
> Labels: enhancement
> Milestone: (none)
> Body:
> ## Context
> Plugging the visual editor into a page is manual, and a renamed copy of the example adapter cannot find the editor.
> ## Proposal
> A Node command inlines the runtime, a generic adapter and an on-demand editor into one HTML file. The page cannot publish: the owner exports the marked changes and Claude Code writes them back.
> ## Acceptance criteria
> - [ ] One command produces a self-contained page; running it twice changes nothing and removing it restores the original bytes
> - [ ] Visitors get the embedded edits and never run the editor
> - [ ] The owner reviews, marks and exports without a publish button
> - [ ] Re-injecting the export shows the changes to visitors without a false conflict
> - [ ] A renamed adapter copy opens the editor

> [!DECISION] phase-intake
> Classificação: leaf **S10.6** sob **S10 Editor visual embutível**, já registrada e `in-progress`.

> [!DECISION] execution
> Method: **Subagent-driven**; Native só por nota do revisor (linhas Mechanical vão para o `executor`).
