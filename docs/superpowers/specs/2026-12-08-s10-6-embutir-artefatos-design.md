---
title: "S10.6 — Embutir o editor visual em artefatos e mocks — design"
type: spec
solution: Layers
status: draft
created: 2026-12-08
---

# S10.6 · Embutir o editor visual em artefatos e mocks (design)

Um comando (`ve/tools/ve-inject.mjs`) embute o VE num HTML comum e gera um arquivo só. Quem abre a página vê as edições embutidas. O dono abre o editor com `#ve-edit`, edita no próprio navegador, exporta, e o Claude Code grava o resultado na página.

## Context

Hoje embutir o VE é manual: copiar `adapters/example.js`, ajustar seletores, carregar arquivos de `ve/` por caminho relativo. A cópia renomeada do adaptador não abre o editor, porque o `example.js` acha o editor pelo próprio nome.

Respostas do dono em 2026-12-08:

| Pergunta | Resposta |
|---|---|
| Como as edições chegam a quem abre a página | o dono exporta; o Claude Code grava (a página não publica) |
| Que HTML o comando gera | um arquivo só, com o editor inerte até o dono abrir |
| O que é o comando | script Node em `ve/tools/` |
| O que conta como mock | HTML comum; canvas do `/design` fica fora |
| Como exportar numa página que não publica | modo "só exportar" no painel Revisar |

Restrições medidas ou lidas:

| Restrição | Efeito no desenho |
|---|---|
| Em artefato do claude.ai a query string não chega à página; só `#nome` | o sinal de dono é `#ve-edit`, não `?owner` |
| Num `<script>` inline, `document.currentScript.src` é vazio | o adaptador genérico lê o editor de blocos da própria página |
| Em artefato, `localStorage` vale só para um navegador e pode lançar exceção | o rascunho é conveniência local; o que vale é o estado embutido |
| `ve-editor.js` usa `$$` em 28 linhas | o injetor concatena por posição, nunca `String.replace` com texto |
| `ve-runtime.js`, `ve-editor.js` e `.css` não contêm `</script` nem `<!--` | podem ir inline; o injetor confere e recusa se mudar |
| O runtime observa `document.body` | o bloco injetado vai no fim do `<body>` |
| As chaves do estado são caminhos `nth-child` | nada é inserido antes do conteúdo da página |

Reuses: `ve-runtime.js` (`VE.apply`, `VE.norm`); o fluxo de revisão da S10.3 e S10.5 (`VE.review.split`, `list`, `rebase`); `ve/tools/ve-trim.mjs`; [o procedimento de levar ao fonte](../../../ve/docs/aplicar-no-fonte.md).
ADRs ([registro](../../architecture-decisions.md)): 2026-12-05 · Hospedar o layers-ve em `ve/`; 2026-12-07 · Gravar no fonte passa pelo Claude Code. Nenhuma entrada nova.
Out of scope: canvas do `/design` e `.dc.html`; publicar pelo banco do artefato; modo com arquivos ao lado (`--link`); skill do Claude Code; edição no celular; páginas que já carregam o VE por `<script src>`; o app Layers e qualquer arquivo fora de `ve/` além de roadmap, changelog e docs desta leaf.

## Design: Architecture & Flows

### Topology

```
┌──────── Claude Code ─────────┐        ┌──────── página.html (um arquivo) ─────────┐
│ ve/tools/ve-inject.mjs [NOVO]│        │ <body> conteúdo original, sem mudança     │
│  página + estado + config    │──────▶ │ <!-- ve:begin -->                          │
│                              │        │  ve-config · ve-state (JSON, dados)        │
│                              │        │  ve-src-css · ve-src-js (texto inerte)     │
│                              │        │  <script> ve-runtime.js                    │
│                              │        │  <script> adapters/generic.js [NOVO]       │
│                              │        │ <!-- ve:end -->                            │
└──────────────▲───────────────┘        └───────────────────┬────────────────────────┘
               │ JSON "ve-changes/1" com `state` [NOVO]     │ dono: #ve-edit
               └──────────── Revisar › Exportar ◀───────────┘ editor [EDIT: só exportar]
```

### Fluxo

```
visitante ─▶ aplica ve-state ─▶ fim (o editor nunca é compilado)

dono (#ve-edit) ─▶ aplica rascunho ou ve-state ─▶ botão Editar ─▶ executa ve-src-* ─▶ VE.mount
      │
      └─▶ edita ─▶ Revisar ─▶ marca ─▶ Exportar ─▶ cola no Claude Code
                                                       │
                        ┌──────────────────────────────┴───────────────────────┐
                        ▼                                                      ▼
          "embutir": ve-inject --state lista.json            "aplicar no fonte": procedimento
          ─▶ republica a página (com OK)                     de aplicar-no-fonte.md
```

### Mockup: painel Revisar no modo só exportar

```
┌─────────────────────────────────────────────────────┐
│ Rascunho · 3 mudanças sem publicar [Voltar a editar]│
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

## Implementation Outline

- **1** — Modo só exportar no editor → `ve-editor.js`, `ve/e2e/ve-export-only.spec.js` com fixture própria.
- **2** — Caminho do editor no `example.js` → `ve/adapters/example.js`, teste com a cópia renomeada.
- **3** — Adaptador genérico e comando de injeção → `ve/adapters/generic.js`, `ve/tools/ve-inject.mjs`, `ve/test/ve-inject.test.js`.
- **4** — Ciclo completo numa página injetada → `ve/e2e/ve-inject.spec.js`, `ve/fixtures/plain.html`.
- **5** — Guia e documentação → `ve/docs/embutir.md`, `ve/docs/aplicar-no-fonte.md`, `ve/README.md`, cabeçalho de `ve-editor.js`, fragmento.

## Abordagens

| Opção | Ganha | Perde | Escolha |
|---|---|---|---|
| Um arquivo, editor como texto inerte | Funciona solto, em `file://` e em artefato; visitante não compila o editor | Cerca de 330 KB a mais por página | **Escolhida** |
| Um arquivo, editor como `<script>` normal | Código mais simples | Todo visitante compila 276 KB; quebra o contrato "o editor só carrega para o dono" | Não |
| Arquivos ao lado, por caminho relativo | Página pequena e em cache | Exige publicar vários arquivos; não serve para enviar um HTML | Não |

## Desenho

### Modo só exportar (`ve-editor.js`)

- Liga com `store.publish === false` **explícito**, junto com `store.published`. Um host com `published` e sem a chave `publish` continua como hoje (sem revisão).
- O botão "Aprovar e publicar" não aparece e nenhum caminho chama `publish`. "Publicar por cima" e "Tentar de novo" de publicação também não.
- "Exportar k marcadas" vira o botão principal. O objeto exportado é o `ve-changes/1` de hoje **mais** `state`: o publicado com as mudanças marcadas (`VE.review.split(...).state`). Um só texto serve para embutir (`state`) e para aplicar no fonte (`changes`).
- Efeito aceito: "Importar do texto" aceita essa lista, porque ela tem `state`. Fora do modo só exportar o formato não muda e "Importar" continua recusando.

| Situação | Texto no modo só exportar |
|---|---|
| Há rascunho | "Há edições só neste navegador. Exporte e entregue ao Claude Code para os visitantes verem." |
| Nada embutido ainda | "Nada embutido ainda: tudo é novo. Exporte e entregue ao Claude Code." |
| Estado embutido mudou | "O publicado mudou desde o seu rascunho (outra versão da página). Veja a diferença antes de exportar." + [Ver a diferença atual] |
| Rascunho mudou em outra aba | "O rascunho mudou em outra aba. Recarregue antes de exportar." |
| Itens a confirmar entre as marcadas | "⚠ q a confirmar entre as marcadas. Resolva antes de exportar." (não bloqueia) |

As demais mensagens e recusas (nenhuma marcada, dependência entre marcas, itens que saíram do publicado) não mudam.

### Adaptador genérico (`ve/adapters/generic.js`)

- Lê `ve-config` e `ve-state` da página.
- Visitante: `VE.apply(ve-state)`. Com `#ve-edit` no carregamento, aplica o rascunho se houver, senão o `ve-state`. Um `hashchange` para `#ve-edit` mostra o botão.
- Botão "Editar": criado em `<html>`, fora do `<body>`, para não entrar na árvore nem nas chaves. No primeiro clique cria um `<style>` e um `<script>` com o texto dos blocos inertes, confere que `VE.mount` existe e monta. Se não existir (CSP da página), o botão passa a dizer "Editor bloqueado pela página".
- `store`: `load`/`save` em `localStorage['ve.<key>.draft']`; `published` devolve o `ve-state` embutido, `null` sem ele e rejeita se estiver corrompido; `publish: false`. `uiKey` = `ve.<key>`.
- Sem `localStorage` (acesso lança exceção), `load` devolve `null`: dá para editar e exportar na sessão, e o aviso "Não foi possível guardar o rascunho." aparece.
- `canEdit` = `#ve-edit` presente. Não é controle de acesso: quem forçar o `#` só edita o próprio navegador.
- Config padrão: `root` = `body`; `pages` = filhos de `body` que não são `script`, `style`, `link`, `template`, `noscript` nem os painéis do editor; `own` = o botão. `models`, `scopes`, `root`, `pages` e `own` podem vir da config; `own` da config soma ao botão.

### Comando (`ve/tools/ve-inject.mjs`)

```
node ve/tools/ve-inject.mjs <página.html> -o <saída.html> [--state <arquivo.json>] [--config <arquivo.json>] [--key <nome>]
node ve/tools/ve-inject.mjs <página.html> -o <saída.html> --remove
node ve/tools/ve-inject.mjs <página.html> --extract-state
```

- Escreve o bloco antes do último `</body>`. Sem `</body>`, recusa. `-o` pode ser a própria entrada (lê tudo antes de gravar).
- `--state` aceita um estado VE (v 2, 3 ou 4) ou um objeto com `state` assim (a lista do modo só exportar e o `bm-site-edits/1`). Outro formato é recusado.
- `--key` identifica o rascunho no navegador. Padrão: o nome do arquivo de entrada, só com letras, números e hífen.
- Estado, config e chave não informados são herdados do bloco da entrada; se ela não tem bloco, do bloco do arquivo de saída existente. Assim reconstruir a partir do mock limpo não apaga a camada publicada.
- JSON embutido troca `<` por `<`.
- Injetar duas vezes dá o mesmo arquivo; `--remove` devolve os bytes originais (inclusive BOM e fim de linha).
- Avisa na saída de erro quando a página não declara `charset`.
- Saída 0 feito; 2 entrada ou uso inválido, sem escrever nada. `--extract-state` sem estado embutido escreve `null`.
- A função de montar o texto é exportada para os testes; a linha de comando só lê, chama e grava.

### Caminho do editor (`example.js`)

A base passa a ser a pasta acima do adaptador (`new URL('../', script.src)`), qualquer que seja o nome do arquivo. Um adaptador copiado para `ve/adapters/` abre o editor.

### Guia (`ve/docs/embutir.md`)

Comando e config; como o dono abre, edita e exporta; os dois caminhos no Claude Code (embutir o `state`, ou aplicar no fonte); publicar como artefato (privado, `base_version`, só com OK do dono); limites (edição em 1440 px ou mais; página desenhada por JS precisa de `data-ve-id` ou `VE.around`; CSP que proíba script inline; `#ve-edit` conflita com página que roteia por `#`; dois mocks de mesmo nome em `file://` precisam de `--key`).

### Depois de aplicar no fonte

Mudanças que foram direto ao fonte, sem nunca estar no estado embutido, continuam no rascunho do dono, e o editor não tem como saber. O procedimento manda avisar o dono para usar "Voltar ao publicado" nesses itens (ou "Descartar rascunho") antes da próxima exportação. Os visitantes não são afetados. `aplicar-no-fonte.md` ganha a seção "Página injetada": o `style.json` é a saída de `--extract-state`, publicar é `ve-inject --state`, e o passo que exige a lista publicada não se aplica.

## Testes

| Camada | Cobre |
|---|---|
| Vitest `ve/test/ve-inject.test.js` | injetar é idempotente; `--remove` devolve os bytes; o texto inerte é igual ao arquivo (`$$` intacto); texto com `</script>` no estado não fecha o bloco; `--state` aceita cru e envelopado e recusa o resto; herança da entrada e da saída existente; recusa sem `</body>`; as três fontes sem `</script` e `<!--` |
| Playwright `ve/e2e/ve-export-only.spec.js` | sem botão de publicar; exportação com `state` e `changes` só do marcado; textos do modo; `publish` nunca é chamado; "Ver a diferença atual" libera exportar |
| Playwright `ve/e2e/ve-inject.spec.js` | página injetada: visitante vê o estado embutido, `VE.mount` indefinido e nenhum nó do editor; `#ve-edit` mostra o botão e o editor abre; chaves iguais às da página sem injeção; exportar, reinjetar e recarregar mostra a mudança ao visitante e o rascunho limpo; funciona em `file://`; sem `localStorage` ainda exporta |
| Playwright (junto) | cópia renomeada do `example.js` abre o editor |
| Manual | publicar uma fixture injetada como artefato privado (com OK do dono): editor abre sob a CSP, rascunho persiste, chaves resolvem; registrado no relatório da leaf |
| Existentes | `ve-keys`, `ve-mark`, `ve-review`, `ve-select`, `ve-smoke`, `ve-stale`, sem edição |

Nomes `Metodo_Cenario_Esperado`.

## Critério de pronto

- `npm test`, `npx vitest run --config ve/vitest.config.js` e `npx playwright test --config ve/playwright.config.js` verdes, os E2E novos também com `--repeat-each=3`.
- Baseline do site bm inalterado (9671 bytes, sha256 `877d40e401e3f248…`).
- `ve/README.md` e o cabeçalho de `ve-editor.js` documentam `publish: false`, o comando e o guia.
- Fragmento em `changelog.d/` com `### Added`, `### Fixed` e `### Perf` (estimado: o visitante baixa cerca de 330 KB a mais e compila só o runtime e o adaptador, cerca de 21 KB; o editor é compilado no primeiro clique do dono).

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1, 3, 4 | gen | Standard | Workhorse | UI, ferramenta e testes |
| 2, 5 | gen | Standard | Workhorse | correção pequena com teste, e docs |
| 1, 3. Revisão por task | review | Architectural | Architect | verifier ≥ generator |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

Executor: none — cada passo escreve teste, código ou prosa.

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
> - [ ] Re-injecting the export shows the changes to visitors
> - [ ] A renamed adapter copy opens the editor
