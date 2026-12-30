---
title: "S12.2a — Gravação que não perde nem danifica arquivos: plano de implementação"
type: plan
solution: Layers
status: draft
created: 2026-12-30
---

# S12.2a · Gravação que não perde nem danifica arquivos: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** nenhuma gravação na pasta do projeto altera bytes que o usuário não editou, perde uma mudança feita com o Salvar aberto ou sobrescreve um arquivo sem cópia.

**Architecture:** nas camadas que já existem no `index.html`: `readText`, `writeText`, `proveSet`, `promoteDrafts`, `restoreFiles`, `backupLayout` e `exportFull`. No core, só `contentHash` passa a aceitar bytes.

**Tech Stack:** JS puro, File System Access API, Vitest, Playwright.

**Spec:** [2026-12-27-s12-2-effect-proof-design.md](../specs/2026-12-27-s12-2-effect-proof-design.md), garantia "byte a byte a versão antiga ou a nova"

## Context

- **Origem:** rerrevisão completa da S12.2 na `develop` (`225f4f9`), 1 bloqueador e 3 graves, todos reproduzidos. O dono pediu estes quatro antes de retomar a S12.4c.
- **Reuses:** `proof.failed` já recusa um arquivo com motivo e mantém as mudanças; `isApproved` já separa o que foi aprovado do que mudou depois; `resolve` e `isSameEntry` são da própria API.
- **ADRs:** nenhuma nova.
- **Out of scope:** converter outra codificação; os outros achados da rerrevisão, registrados na Task 4; arquivos que já existem numa pasta de exportação fora do projeto, que continuam sendo substituídos; aparência.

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
- Modify: `index.html` (`readText` 3849, `writeText` 3898, `rawWrite`, `proveSet` 3653, `draftDc`, `promoteDrafts` 4187-4198, `restoreFiles` 4271, `openDiff` 4294, `exportFull`, `backupLayout` 2791-2813, `this.loaded` 1959), `lib/layers-core.js` (`contentHash` 2055)
- Test: `e2e/write-bytes.spec.js` (novo), `e2e/write-faults.spec.js`, `test/layers-core.test.js`

**Interfaces:**
- `readSource(path, quiet)` devolve `{ text, bytes }`. Chama `this.readText`, que os testes interceptam, e lança `notUtf8(path)` quando os bytes não são UTF-8 válido. `text` vem sem BOM, como hoje, para o hash da carga continuar valendo.
- `notUtf8(path)`: `path + ' não está em UTF-8 — nada foi gravado; converta-o para UTF-8 e recarregue o projeto (R)'`. O caminho é o do arquivo lido, que pode ser o rascunho.
- `writeText(path, data)`: texto ou `Uint8Array`. Bytes são gravados como estão. A assinatura continua com dois argumentos.
- `LayersCore.contentHash(data)`: texto ou bytes.

- [ ] **Step 1: testes que falham**

| Teste | Cenário e resultado |
|---|---|
| `Gerar_CssForaDeUtf8_RecusaSemTocarNoArquivo` | `style.css` com `/* Bot\xe3o */`; editar outra regra e Gerar: o log traz o motivo, não há rascunho, `.bak` nem histórico, os bytes não mudam e a mudança continua na lista |
| `Gerar_UmForaDeUtf8EUmValido_GravaSoOValido` | Duas folhas: a válida é gravada até o fim; a outra fica pendente |
| `Gerar_FolhaSemEdicaoForaDeUtf8_NaoImpede` | Só a folha válida tem edição: é gravada, e a outra não muda |
| `VerDiff_CssForaDeUtf8_DizOMotivo` | A nota do arquivo traz o motivo, e não "simulado" |
| `Aprovar_ArquivoViraForaDeUtf8_Recusa` | O original tem um U+FFFD de verdade (`ef bf bd`); entre Gerar e Aprovar ele vira um byte `e3` solto: recusado por não ser UTF-8, e os bytes no disco não mudam |
| `Aprovar_RascunhoForaDeUtf8_Recusa` | Rascunho regravado à mão com byte `e3`: recusado, a mensagem cita o rascunho, e nada é gravado no original |
| `Aprovar_CssComBom_PreservaOsBytes` | O arquivo gravado difere do original só no valor; o histórico e o `.bak` são iguais ao original, byte a byte; os hashes do log são os do disco; Reverter devolve os bytes originais |
| `Aprovar_BakDoUsuario_NaoSobrescreve` | `style.css.bak` com texto próprio: igual depois de Aprovar; o original está no histórico |
| `Aprovar_TmpDoUsuario_NaoSobrescreve` | `style.css.tmp` com texto próprio: igual depois de Aprovar |
| `GravarPedidos_ComBakAntigo_GuardaCopiaNova` | `layers-requests.md` e o `.bak` dele já existem: o texto antigo vai para `.bak-2`, e o `.bak` não muda |
| `GravarPedidos_EditadoDuasVezesComR_GuardaAsDuas` | Texto próprio, R, gravar, outro texto próprio, R, gravar: os dois textos existem em cópias |
| `GravarPedidos_FalhaNoBak_NaoGrava` | A cópia falha: `layers-requests.md` não muda, o aviso diz o motivo e não sobra `.bak` vazio |
| `CopiaDoLayout_MockForaDeUtf8_CopiaOsBytesDaCarga` | O mock ativo tem um byte `e3`, é trocado no disco e o projeto é reanalisado: a cópia tem os bytes da carga. Idem para `layers.json` com BOM e para o mock de outro layout |

- [ ] **Step 2: implementar**
  - Leitura da pasta por bytes, com `new TextDecoder('utf-8', { fatal: true })`, sem `ignoreBOM`. `readText` continua trocando bytes inválidos para a prévia, e a carga não falha.
  - `readSource` é usada por toda leitura cujo texto ou bytes voltam ao disco: original, rascunho, histórico no Reverter, template e Exportar. As folhas que a prova só lê (3668) continuam em `readText`.
  - `openDiff` mostra o motivo na nota do arquivo, como faz com `DRIFTED`.
  - `writeText` confere os bytes atuais antes de criar qualquer coisa. Ao gravar texto, recusa um original fora de UTF-8; se ele tem BOM e o texto novo não, o BOM volta.
  - Histórico, Reverter e cópia de layout passam bytes. `this.loaded` guarda também os bytes lidos na carga, porque a cópia do layout pode ser a única versão antiga.
  - `.bak` recebe os bytes lidos e nunca sobrescreve outro: um com os mesmos bytes serve; se não, usa-se o primeiro nome livre de `.bak-2` em diante.
  - `this.baks` deixa de ser só uma marca. A cópia é dispensada quando esta página já fez uma deste caminho, nesta pasta, e os bytes no disco são os últimos que ela gravou ali. Trocar de pasta zera o registro.
  - Exceção: ao gravar um original que já está no histórico, um `.bak` existente dispensa outro. `promoteDrafts` guarda em `this.histCopied` os bytes que acabou de copiar, por caminho, e `writeText` aplica a exceção só se os bytes do disco são esses.
  - Falha no `.bak` só é tolerada se o original já está no histórico. Senão, nada é gravado e o aviso diz o motivo. Um `.bak` vazio deixado pela falha é apagado.
  - O temporário passa a se chamar `<arquivo>.layers.tmp`; os nomes em `e2e/write-faults.spec.js` acompanham.
  - Os hashes "antes" e "depois" do log são os dos bytes lidos e gravados.
- [ ] **Step 3:** `write-bytes`, `write-faults`, `apply-flow`, `dc-write`, `write-log-hash`, `effect-proof`, `origin-rule`, `layouts`, `layout-drift`, `request` e `npm test` verdes.
- [ ] **Step 4:** commit `fix(S12.2a): keep every byte of the project files on write (S12.2a Task 1)`

### Task 2: O Salvar aprova só o que estava no plano

**Files:**
- Modify: `index.html` (`openSave` 3988, `promoteDrafts` 4177, raiz da tela atual 43, painéis fora dela 805-995, host da página 1239, `renderVals`)
- Test: `e2e/apply-flow.spec.js`

**Interfaces:**
- `modal.set.mine`: a lista do layout ativo no momento em que o plano foi feito.

- [ ] **Step 1: testes que falham**

| Teste | Cenário e resultado |
|---|---|
| `Salvar_DialogoAberto_FundoForaDoTeclado` | Projeto com link no mock e a pergunta de alcance aberta; com o diálogo aberto, 100 vezes Tab: o foco nunca chega a um controle fora dele. Fechar devolve o alcance do teclado e o foco ao botão Salvar |
| `Salvar_DialogoAberto_TecladoNaoEdita` | Com o diálogo aberto, Tab até Largura, `123`, Enter: `changes` não muda. Esc continua fechando |
| `Approve_EditMadeAfterThePlan_StaysPending` | A lista ganha `width` por código, com o plano aberto; Gerar e Aprovar: só o que estava no plano é gravado; `width` continua na lista, em `layers/v1/pending` e fora do histórico |
| `Approve_ValueChangedAfterThePlan_StaysPending` | O mesmo ajuste passa de 8 px para 20 px com o plano aberto: o arquivo recebe 8 px, e 20 px continua pendente, com `from` igual a 8 px |
| `Approve_RevertedAfterThePlan_ShowsTheFile` | O ajuste é revertido com o plano aberto: o arquivo recebe o valor do plano e o palco mostra o mesmo valor |
| `Approve_EditAfterThePlan_OtherLayouts` | O caso da edição nova com um plano de dois layouts |

- [ ] **Step 2: implementar**
  - `listed` passa a ser `set.mine`, guardada em `openSave`. Com plano de vários layouts, é a lista lida por `buildSaveSet`, e não a do fim da espera.
  - `inert` enquanto `modalOpen` na raiz (43), na pergunta de alcance (805-817), nos outros painéis fora da raiz (819-995) e no host da página (1239, junto com `mesaInert`), com valor `''` ou `null`: sem diálogo, o atributo não aparece no DOM. Só o aviso (toast, 996) continua alcançável.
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
| `Exportar_CssComBom_MantemOBom` | A cópia exportada difere do original só no valor, byte a byte |
| `Exportar_ForaDeUtf8_NaoExporta` | O arquivo fora de UTF-8 sai do export com o motivo no log, e do manifesto |

- [ ] **Step 2: implementar**
  - Logo depois do seletor: recusa se `isSameEntry` ou se `dir.resolve(target)` não é `null`. O aviso: `Escolha uma pasta fora do projeto: exportar nela sobrescreveria os originais sem cópia.`
  - Com `target.resolve(dir)` diferente de `null`, recusa se algum caminho a gravar, comparado segmento a segmento e sem diferenciar maiúsculas, fica dentro do caminho achado. Esta checagem roda depois da prova, quando os caminhos são conhecidos, e antes da primeira gravação.
  - O arquivo exportado mantém o BOM do original.
  - O manifesto deixa de fora só as mudanças de um `.css` ou template que não foi gravado; as de fonte TS/JS continuam, como registro. Sem arquivo gravado e sem registro, não grava manifesto nem log, e o diálogo diz que nada foi gravado.
  - `Export_OnlyATsLink_StillWritesTheManifest` passa a conferir o conteúdo da entrada.
- [ ] **Step 3:** `write-bytes`, `effect-proof`, `write-log-hash`, `origin-rule` e `npm test` verdes.
- [ ] **Step 4:** commit `fix(S12.2a): refuse to export over the project (S12.2a Task 3)`

### Task 4: Registro e documentação

**Files:**
- Modify: `docs/ARCHITECTURE.md` (§ Camadas de gravação), `README.md` (parágrafo do `.bak`), `docs/RELEASE-CHECKLIST.md`, `docs/LOCAL-SETUP.md`, `docs/superpowers/specs/2026-12-25-s12-1-origin-rule-design.md` (Pendências), `docs/roadmap.md` (S12.13)
- Create: `changelog.d/fix-261230-0-s12-2a-file-write-safety.md`

- [ ] **Step 1:** ARCHITECTURE, README, RELEASE-CHECKLIST e LOCAL-SETUP descrevem UTF-8 obrigatório, BOM, `.bak-N`, `.layers.tmp`, o fundo inerte e a recusa do Exportar. Saem a frase "BOM e bytes não UTF-8 do original não se preservam" e o limite 2 da tabela de limites (linha 757), que esta fatia fecha.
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
