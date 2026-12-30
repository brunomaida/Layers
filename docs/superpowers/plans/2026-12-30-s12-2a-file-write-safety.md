---
title: "S12.2a — Gravação que não perde nem danifica arquivos: plano de implementação"
type: plan
solution: Layers
status: draft
created: 2026-12-30
---

# S12.2a · Gravação que não perde nem danifica arquivos: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** nenhum caminho de gravação altera bytes que o usuário não editou, perde uma mudança feita com o Salvar aberto ou sobrescreve um arquivo sem cópia.

**Architecture:** tudo no `index.html`, nas camadas que já existem: `readText`, `writeText`, `proveSet`, `promoteDrafts` e `exportFull`. Nenhuma camada nova.

**Tech Stack:** JS puro, File System Access API, Vitest, Playwright.

**Spec:** [2026-12-27-s12-2-effect-proof-design.md](../specs/2026-12-27-s12-2-effect-proof-design.md), garantia "byte a byte a versão antiga ou a nova"

## Context

- **Origem:** rerrevisão completa da S12.2 na `develop` (`225f4f9`), 1 bloqueador e 3 graves, todos reproduzidos. O dono pediu estes quatro antes de retomar a S12.4c.
- **Reuses:** `proof.failed` já recusa um arquivo com motivo e mantém as mudanças; `isApproved` já separa o que foi aprovado do que mudou depois; `resolve` e `isSameEntry` são da própria API.
- **ADRs:** nenhuma nova.
- **Out of scope:** converter outra codificação; os outros achados da rerrevisão, registrados na Task 4; aparência.

## Global Constraints

- Branch: `fix/261230-0-s12-2a-file-write-safety`, no worktree `/home/user/Layers-s12-2a`. O checkout principal está em outra branch: não tocar nele.
- `support.js` não é editado. O DOM da tela atual sem diálogo aberto não muda (`Atual_SemUi_DomIgual`), e a aparência também não.
- Toda gravação no projeto passa por `writeText`/`writeInto`.
- Recusar mantém as mudanças na lista e diz o motivo. Uma recusa não grava nada: nem rascunho, nem `.bak`, nem histórico daquele arquivo.
- `index.html` é editado por âncora única, com a contagem conferida. As linhas citadas são de `225f4f9`.
- Testes: `Metodo_Cenario_Esperado`, com bytes lidos do disco (OPFS), e não texto. Comentários e commits em EN, sem atribuição a IA. `npm test` verde em cada commit.
- E2E: `npx playwright test <arquivo> --project=chromium --trace off`, com `--output` próprio.

## Review Focus

| Entrada | Comportamento esperado | Task |
|---|---|---|
| CSS com um byte `e3` solto, longe da regra editada | Gerar recusa o arquivo; os bytes no disco são os mesmos | 1 |
| CSS com BOM | O arquivo e o histórico mantêm o BOM; Reverter devolve os bytes originais | 1 |
| `style.css.bak` e `style.css.tmp` do usuário | Nenhum dos dois muda | 1 |
| Edição por teclado com o plano aberto | Não é possível; e, se a lista mudar por outro caminho, a mudança continua pendente | 2 |
| Exportar para a pasta do projeto, uma subpasta dela, ou a pasta acima que cairia nela | Recusado, e nada é gravado | 3 |

### Task 1: Bytes preservados na leitura, no `.bak`, no histórico e no temporário

**Files:**
- Modify: `index.html` (`readText` 3849, `writeText` 3898, `rawWrite`, `proveSet` 3653, `draftDc`, `promoteDrafts` 4187-4198, `openDiff`, `exportFull`, cópia de layout 2791-2813)
- Test: `e2e/write-bytes.spec.js` (novo), `e2e/write-faults.spec.js`

**Interfaces:**
- `readSource(path, quiet)`: `readText` que lança `NOT_UTF8` quando os bytes do arquivo não são UTF-8 válido.
- `const NOT_UTF8 = 'o arquivo não está em UTF-8 — nada foi gravado nele; converta-o para UTF-8 e recarregue o projeto (R)'`.

- [ ] **Step 1: testes que falham**

| Teste | Cenário e resultado |
|---|---|
| `Gerar_CssForaDeUtf8_RecusaSemTocarNoArquivo` | `style.css` com `/* Bot\xe3o */`; editar outra regra e Gerar: o log traz `NOT_UTF8`, não há rascunho, `.bak` nem histórico, os bytes não mudam e a mudança continua na lista |
| `Gerar_UmForaDeUtf8EUmValido_GravaSoOValido` | Duas folhas: a válida é gravada até o fim; a outra fica pendente |
| `Aprovar_ArquivoViraForaDeUtf8_Recusa` | O arquivo muda por fora, para bytes inválidos, entre Gerar e Aprovar: recusado, e nada é gravado nele |
| `Aprovar_CssComBom_PreservaOsBytes` | O arquivo gravado difere do original só no valor; o histórico e o `.bak` são iguais ao original, byte a byte; Reverter devolve os bytes originais |
| `Aprovar_BakDoUsuario_NaoSobrescreve` | `style.css.bak` com texto próprio: igual depois de Aprovar; o original está no histórico |
| `Aprovar_TmpDoUsuario_NaoSobrescreve` | `style.css.tmp` com texto próprio: igual depois de Aprovar |
| `GravarPedidos_ComBakAntigo_GuardaCopiaNova` | `layers-requests.md` e o `.bak` dele já existem: o texto antigo vai para `.bak-2`, e o `.bak` não muda |
| `CopiaDoLayout_MockForaDeUtf8_AvisaENaoCopiaCorrompido` | Analisar do zero com o mock fora de UTF-8: ele não entra na cópia, com o aviso que já existe para mock não lido |

- [ ] **Step 2: implementar**
  - Leitura da pasta por bytes, com `new TextDecoder('utf-8', { fatal: true })`. `readText` continua lendo com troca de bytes para a prévia, e a carga não falha. `readSource` é a usada por toda leitura cujo texto volta ao disco.
  - `writeText` confere os bytes atuais antes de criar qualquer coisa e lança `NOT_UTF8`. Se o arquivo tem BOM e o texto novo não, o BOM volta. O histórico recebe o BOM do original.
  - `.bak` recebe os bytes lidos. Um `.bak` existente nunca é sobrescrito: se tem os mesmos bytes, serve; se não, usa-se o primeiro nome livre de `.bak-2` em diante. Exceção: ao gravar um original que já tem cópia no histórico, um `.bak` existente dispensa outro.
  - Falha ao gravar o `.bak` continua sem impedir a gravação, como hoje.
  - O temporário passa a se chamar `<arquivo>.layers.tmp`.
  - O hash "antes" do log é o dos bytes do disco.
- [ ] **Step 3:** `write-bytes`, `write-faults`, `apply-flow`, `dc-write`, `write-log-hash` e `npm test` verdes.
- [ ] **Step 4:** commit `fix(S12.2a): keep every byte of the project files on write (S12.2a Task 1)`

### Task 2: O Salvar aprova só o que estava no plano

**Files:**
- Modify: `index.html` (`openSave` 3988, `promoteDrafts` 4177, raiz da tela atual 46, `onKey`, `renderVals`)
- Test: `e2e/apply-flow.spec.js`

**Interfaces:**
- `modal.set.mine`: a lista do layout ativo no momento em que o plano foi feito.

- [ ] **Step 1: testes que falham**

| Teste | Cenário e resultado |
|---|---|
| `Salvar_DialogoAberto_FundoForaDoTeclado` | Com o diálogo aberto, 100 vezes Tab: o foco nunca chega a um controle fora dele. Fechar devolve o alcance do teclado e o foco ao botão Salvar |
| `Salvar_DialogoAberto_AtalhosNaoMudamALista` | Desfazer, refazer e as teclas de edição não alteram `changes`; Esc continua fechando |
| `Approve_EditMadeAfterThePlan_StaysPending` | A lista ganha `width` por código, com o plano aberto; Gerar e Aprovar: só o que estava no plano é gravado; `width` continua na lista, em `layers/v1/pending` e fora do histórico |
| `Approve_ValueChangedAfterThePlan_StaysPending` | O mesmo ajuste passa de 8 px para 20 px com o plano aberto: o arquivo recebe 8 px, e 20 px continua pendente, com `from` igual a 8 px |
| `Approve_RevertedAfterThePlan_ShowsTheFile` | O ajuste é revertido com o plano aberto: o arquivo recebe o valor do plano e o palco mostra o mesmo valor |
| `Approve_EditAfterThePlan_OtherLayouts` | O caso da edição nova com um plano de dois layouts |

- [ ] **Step 2: implementar**
  - `listed` passa a ser `set.mine`, guardada em `openSave`. Com plano de vários layouts, é a lista lida por `buildSaveSet`, e não a do fim da espera.
  - `inert` nos blocos da tela atual por trás do diálogo enquanto `modalOpen`; sem diálogo, o atributo não aparece no DOM. Vale para os diálogos que usam `modalOpen`. Os avisos (toasts) continuam alcançáveis.
  - A guarda de atalhos fica no `onKey`, uma vez só.
- [ ] **Step 3:** `apply-flow`, `effect-proof`, `undo-redo`, `onkey-keys`, `mesa` e `npm test` verdes. Captura do diálogo no Chromium igual à de `225f4f9`.
- [ ] **Step 4:** commit `fix(S12.2a): approve only what the plan listed (S12.2a Task 2)`

### Task 3: Exportar nunca sobrescreve o projeto

**Files:**
- Modify: `index.html` (`exportFull` 4311-4330)
- Test: `e2e/write-bytes.spec.js`

- [ ] **Step 1: testes que falham**

| Teste | Cenário e resultado |
|---|---|
| `Exportar_NaPastaDoProjeto_Recusa` | Aviso, nenhum arquivo do projeto muda, nem o manifesto é criado; as mudanças continuam na lista |
| `Exportar_NumaSubpastaDoProjeto_Recusa` | Idem |
| `Exportar_NaPastaAcima_RecusaSeCairNoProjeto` | Projeto `css/` com o arquivo `css/style.css`, destino a pasta acima: a gravação cairia no `style.css` do projeto; recusado |
| `Exportar_NaPastaAcima_SemColisao_Exporta` | Projeto `proj/` com `style.css`, destino a pasta acima: exporta |
| `Exportar_ForaDeUtf8_NaoExporta` | O arquivo fora de UTF-8 sai do export com `NOT_UTF8` no log, e do manifesto |

- [ ] **Step 2: implementar**
  - Logo depois do seletor: recusa se `isSameEntry` ou se `dir.resolve(target)` não é `null`. O aviso: `Escolha uma pasta fora do projeto: exportar nela sobrescreveria os originais sem cópia.`
  - Com `target.resolve(dir)` diferente de `null`, recusa se algum caminho a gravar começa pelo caminho achado.
  - O manifesto lista só mudanças de arquivos gravados.
- [ ] **Step 3:** `write-bytes`, `effect-proof`, `write-log-hash`, `origin-rule` e `npm test` verdes.
- [ ] **Step 4:** commit `fix(S12.2a): refuse to export over the project (S12.2a Task 3)`

### Task 4: Registro e documentação

**Files:**
- Modify: `docs/ARCHITECTURE.md` (§ Camadas de gravação), `README.md` (parágrafo do `.bak`), `docs/RELEASE-CHECKLIST.md`, `docs/LOCAL-SETUP.md`, `docs/superpowers/specs/2026-12-25-s12-1-origin-rule-design.md` (Pendências), `docs/roadmap.md` (S12.13)
- Create: `changelog.d/fix-261230-0-s12-2a-file-write-safety.md`

- [ ] **Step 1:** ARCHITECTURE, README, RELEASE-CHECKLIST e LOCAL-SETUP descrevem UTF-8 obrigatório, BOM, `.bak-N`, `.layers.tmp`, o fundo inerte e a recusa do Exportar. Sai a frase "BOM e bytes não UTF-8 do original não se preservam".
- [ ] **Step 2:** na seção Pendências, uma tabela "Rerrevisão de 2026-12-30" com os achados que ficam: os 14 graves e os menores da S12.1, S12.2, S12.4a e S12.4b, com arquivo, efeito e a fatia antes da qual entram. Os de estado forçado vêm antes da S12.4d. A linha S12.13 do roadmap cita a tabela. Fonte: os relatórios que quem coordena passa no despacho.
- [ ] **Step 3:** fragmento do changelog com `### Perf`. Suítes E2E de gravação e `npm test` verdes.
- [ ] **Step 4:** commit `docs(S12.2a): file write safety and the re-review backlog (S12.2a Task 4)`

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1-3 | gen | Architectural | Architect | erro aqui danifica arquivo do usuário |
| 4 | gen | Standard | Workhorse | prosa e triagem com fonte pronta |
| 1-4 | review | Architectural | Architect | custo de erro alto |
| Pre-merge review | review | Architectural | Architect | branch inteira |

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — rastreado pela folha S12.2a do roadmap.

> [!DECISION] phase-intake
> Classificação: **micro** `S12.2a` sob **S12.2**, registrada nesta branch. Destino: Unreleased. O dono escolheu corrigir estes quatro antes de retomar a S12.4c.

> [!DECISION] execution
> Method: Default **Subagent-driven**.
