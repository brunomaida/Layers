---
title: "S10.6 — Embutir o editor visual em artefatos e mocks — design"
type: spec
solution: Layers
status: implemented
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
Out of scope: canvas do `/design` e `.dc.html`; publicar pelo banco do artefato; modo com arquivos ao lado (`--link`); skill do Claude Code; edição no celular; páginas que já carregam o VE por `<script src>`; o app Layers e qualquer arquivo fora de `ve/` além de roadmap, changelog, docs desta leaf e a linha `ve/` de `docs/TOPOLOGY.md` (regra de manutenção da raiz).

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

> As-built: see D7, D8

- Liga com `store.publish === false` **explícito**, junto com `store.published`. A condição da revisão passa a ser `published && (publish || publish === false)`, com uma flag própria do modo. Um host com `published` e sem a chave `publish` continua como hoje (sem revisão).
- O botão "Aprovar e publicar" não aparece e nenhum caminho chama `publish`. "Publicar por cima" e a retentativa de publicação também não; o "Tentar de novo" da falha de leitura do publicado fica.
- "Exportar k marcadas" vira o botão principal. O objeto exportado é o `ve-changes/1` de hoje **mais** dois campos: `state`, o publicado com as mudanças marcadas (`VE.review.split(...).state`), e `base`, o `VE.hsh(VE.review.form(publicado))` de onde ele saiu. Um só texto serve para embutir (`state`) e para aplicar no fonte (`changes`).
- Antes de montar a lista, Exportar esvazia a fila do rascunho e relê `load()`, como o passo 1 de "Aprovar e publicar". Rascunho mudado em outra aba bloqueia.
- Exportar fica ativo quando `sp.rows` não está vazio, mesmo sem nada para a lista (só uma linha de referência ou só a ordem das regras): `changes` vem vazio e `state` leva a mudança.
- "Importar do texto" recusa `format: "ve-changes/1"`, como na S10.5. Sem isso, o `state` da lista trocaria o rascunho inteiro e as desmarcadas se perderiam.

**A página reconstruída a partir da exportação**

- Ao exportar, o editor guarda `{ at: exportedAt, state }` em `localStorage['<uiKey>.sent']`, uma lista das 5 últimas exportações.
- `store.consumed()` (novo, opcional, só neste modo) devolve o `exportedAt` da exportação com que a página foi construída, ou `null`.
- No boot, se `consumed()` é igual ao `at` de uma delas, o `state` guardado vira a base (`draftBase` e `.base`) **antes** das regras de hoje; essa entrada e as anteriores saem da lista. Sem par, a lista fica como está. Então:

| A página nova traz | O que as regras de hoje fazem |
|---|---|
| O `state` exportado inteiro | Sem conflito; o rascunho fica só com o que não foi marcado |
| O `state` sem o que foi aplicado no fonte, exportação com tudo marcado e nada editado depois | O rascunho adota o publicado (entra no Ctrl+Z) |
| O mesmo, com alguma desmarcada ou edição posterior | "N itens saíram do publicado (foram para o fonte?)." com [Tirar do rascunho] e [Manter] |

- Um `consumed` novo e sem par em `.sent` (outro navegador ou perfil, ou uma exportação que saiu da lista) mostra, quando há rascunho, **mesmo que o estado embutido não tenha mudado**: "Esta página foi refeita a partir de uma exportação que este navegador não reconhece. Confira se estas mudanças já estão na página antes de exportar." + [Ver a diferença atual], com "Descartar rascunho" visível. Sem isso, uma página reconstruída com tudo aplicado no fonte voltaria sem aviso e o rascunho seria exportado e aplicado de novo. `localStorage['<uiKey>.seen']` guarda o `consumed` já resolvido: é gravado só no modo só exportar, com `consumed` não nulo, e só quando não há rascunho, quando há par, ou quando o dono usa "Ver a diferença atual" ou "Descartar rascunho". Uma falha ao ler o publicado ou o rascunho não grava nada.

| Situação | Texto no modo só exportar |
|---|---|
| Faixa: com rascunho | "Rascunho · N mudanças só neste navegador" |
| Faixa: nada embutido, com rascunho | "Nada embutido ainda · N mudanças no rascunho" |
| Faixa: sem diferença | "Em dia com a página · sem rascunho" |
| Há rascunho | "Há edições só neste navegador. Exporte e entregue ao Claude Code para os visitantes verem." |
| Nada embutido ainda | "Nada embutido ainda: tudo é novo. Exporte e entregue ao Claude Code." |
| Estado embutido mudou | "O publicado mudou desde o seu rascunho (outra versão da página). Veja a diferença antes de exportar." + [Ver a diferença atual] |
| Rascunho mudou em outra aba | "O rascunho mudou em outra aba. Recarregue antes de exportar." |
| Itens a confirmar entre as marcadas | "⚠ q a confirmar entre as marcadas. Resolva antes de exportar." (não bloqueia) |

As demais mensagens e recusas (nenhuma marcada, dependência entre marcas, itens que saíram do publicado) não mudam.

### Adaptador genérico (`ve/adapters/generic.js`)

- Lê `ve-config` e `ve-state` da página (`<script type="application/json">`). O editor vem em `<script type="text/plain" id="ve-src-css">` e `id="ve-src-js"`: o navegador não interpreta nem decodifica o texto.
- Visitante: `VE.apply(ve-state)`. Com `#ve-edit`, aplica o rascunho se houver, senão o `ve-state`.
- O sinal de dono **trava** na primeira vez que `#ve-edit` aparece (no carregamento ou por `hashchange`) e vale até a página fechar. Uma âncora da página que troque o `#` não fecha o editor.
- Botão "Editar": criado em `<html>`, fora do `<body>`, para não entrar na árvore nem nas chaves. No primeiro clique põe no `<head>` um `<style>` e um `<script>` com o texto dos blocos inertes, confere que `VE.mount` existe e monta. Se não existir (CSP por hash ou nonce, que deixa rodar os blocos da página e bloqueia o script criado depois), o botão passa a dizer "Editor bloqueado pela página".
- `store`: `load`/`save` em `localStorage['ve.<key>.draft']`; `published` devolve o `ve-state` embutido, `null` sem ele e rejeita se estiver corrompido; `consumed` devolve `ve-config.consumed`; `publish: false`. `uiKey` = `ve.<key>`.
- Sem `localStorage` (acesso lança exceção), `load` devolve `null`, não rejeita. É um desvio do contrato, registrado no README: sem armazenamento não existe rascunho, e rejeitar desligaria o Exportar. Dá para editar e exportar na sessão, com o aviso "Não foi possível guardar o rascunho."
- `canEdit` = sinal de dono travado. Não é controle de acesso: quem forçar o `#` só edita o próprio navegador.
- Config padrão: `root` = `body`; `pages` = `body > :not(script, style, link, template, noscript, #edx, #edx-cm, #edx-cms)`; `own` = o botão. `models`, `scopes`, `root`, `pages` e `own` podem vir da config; `own` da config soma ao botão.

### Comando (`ve/tools/ve-inject.mjs`)

> As-built: see D1, D2, D3, D4

```
node ve/tools/ve-inject.mjs <página.html> -o <saída.html> [--state <arquivo.json>] [--from <lista.json>] [--force] [--config <arquivo.json>] [--key <nome>]
node ve/tools/ve-inject.mjs <página.html> -o <saída.html> --remove
node ve/tools/ve-inject.mjs <página.html> --extract-state
```

- Escreve o bloco antes do último `</body>` (sem diferenciar maiúsculas, aceita espaço antes do `>`). Sem `</body>`, recusa. `-o` pode ser a própria entrada (lê tudo antes de gravar).
- Marcadores: no máximo um par `<!-- ve:begin -->` / `<!-- ve:end -->`. Marcador órfão ou repetido é recusado.
- `--state` aceita um estado VE (v 2, 3 ou 4) ou um objeto com `state` assim (a lista do modo só exportar e o `bm-site-edits/1`). Outro formato é recusado.
- `--from` é a exportação `ve-changes/1` que esta injeção consome. Quando o `--state` é a própria lista, vale implicitamente. O comando grava `ve-config.consumed = exportedAt`. Um `--state` sem lista `ve-changes/1` (cru ou `bm-site-edits/1`) apaga o `consumed` anterior.
- **Exportação velha é recusada:** a `base` vem do `--from`, senão do próprio `--state`; o estado embutido é o do bloco da entrada, senão o do arquivo de saída existente. Com `base` diferente do hash do embutido e estado novo também diferente do embutido, sai com 2. `--force` aceita assim mesmo. Isso vale também para um estado cru acompanhado de `--from`. Sem `base` (sem `--from` e estado cru), nada é conferido.
- `--key` identifica o rascunho no navegador. Precedência: `--key`, depois a herdada, depois o nome do arquivo de entrada, só com letras, números e hífen. Chave vazia é recusada.
- Estado, config e chave não informados são herdados do bloco da entrada; se ela não tem bloco, do bloco do arquivo de saída existente. O comando diz na saída de erro de onde herdou o estado. Assim reconstruir a partir do mock limpo não apaga a camada publicada.
- Codificação: lê UTF-8 estrito (como o `ve-trim`). Recusa página que não declara UTF-8 (BOM ou `<meta charset>`), porque o editor tem texto acentuado.
- `ve-config` e `ve-state` vão com `<` e todo caractere não ASCII escapados como `\uXXXX`.
- Injetar duas vezes dá o mesmo arquivo; `--remove` devolve os bytes originais (inclusive BOM e fim de linha).
- Saída 0 feito; 2 entrada ou uso inválido, sem escrever nada. `--extract-state` sem estado embutido escreve `null`.
- A função de montar o texto é exportada para os testes; a linha de comando só lê, chama e grava.

### Caminho do editor (`example.js`)

A base passa a ser a pasta acima do adaptador (`src ? new URL('../', src).href : ''`), qualquer que seja o nome do arquivo. Um adaptador copiado para `ve/adapters/` abre o editor. Sem `src` (adaptador colado inline) o script não pode lançar exceção.

### Guia (`ve/docs/embutir.md`)

Comando e config; como o dono abre, edita e exporta; os dois caminhos no Claude Code (embutir o `state`, ou aplicar no fonte); publicar como artefato (privado, `base_version`, só com OK do dono); limites (edição em 1440 px ou mais; página desenhada por JS precisa de `data-ve-id` ou `VE.around`; CSP que proíba script inline; `#ve-edit` conflita com página que roteia por `#`; dois mocks de mesmo nome em `file://` precisam de `--key`).

### Aplicar no fonte a partir de uma página injetada

> As-built: see D5, D6

As mudanças exportadas nunca estiveram no estado embutido, então o procedimento não pode partir dele. `aplicar-no-fonte.md` ganha a seção "Página injetada":

| Passo do procedimento | Na página injetada |
|---|---|
| Camada de trabalho (`style.json`) | o `state` da lista (publicado + marcadas), extraído para um arquivo |
| 1. Entradas | `ve-inject <página> --state lista.json -o <saída descartável>` confirma que a lista não está velha; depois `ve-inject <saída descartável> --extract-state > estado.json` |
| 5. Conferir | "antes" = fonte sem o VE + `estado.json`; o `fp` das chaves que ficam vem dele |
| 6. Podar | `ve-trim estado.json aplicadas.json > podado.json` |
| 7. Publicar | editar fora do bloco `ve:`, depois `ve-inject --state podado.json --from lista.json`, só com OK do dono |

O fonte pode ser o mock limpo ou a própria página injetada (fora do bloco). Se o dono recusou ou o Claude não aplicou um item, ele fica na camada podada e é publicado com ela. Depois de aplicar no fonte, `--state` é obrigatório: herdar o estado antigo duplicaria as mudanças.

### Decisões além do pedido

| Decisão (a última linha é minha; as demais o dono confirmou em 2026-12-08, junto com o mockup do painel) | Alternativa descartada |
|---|---|
| Chaves `.sent` e `.seen` + `store.consumed` | aceitar o aviso "O publicado mudou" a cada ciclo e pedir limpeza manual do rascunho |
| Exportação velha é recusada, com `--force` | só avisar |
| Página sem `charset` UTF-8 é recusada | só avisar e arriscar texto ilegível |
| Página sem `</body>` é recusada | anexar no fim do arquivo |
| "Importar" recusa a lista | aceitar e perder as desmarcadas |

## Testes

| Camada | Cobre |
|---|---|
| Vitest `ve/test/ve-inject.test.js` | injetar é idempotente; `--remove` devolve os bytes; o texto inerte é igual ao arquivo (`$$` intacto); texto com `</script>` e acentos no estado ida e volta; `--state` aceita cru e envelopado e recusa o resto; exportação velha recusada, aceita com `--force` e quando o estado já é o embutido, também com estado cru + `--from` e com entrada limpa sobre saída existente; `consumed` gravado só a partir de `ve-changes/1` e apagado sem ela; precedência da chave; herança da entrada e da saída existente; recusa sem `</body>`, sem charset, não UTF-8 e com marcador órfão; aceita `</BODY >`; as três fontes sem `</script` e `<!--` |
| Playwright `ve/e2e/ve-export-only.spec.js` | sem botão de publicar; exportação com `state`, `base` e `changes` só do marcado; textos do modo; rascunho só com linha de referência ainda exporta; rascunho mudado em outra aba bloqueia; "Importar" recusa a lista; reconstrução com o `state` inteiro, com o `state` podado (adota) e podado com edição própria (pergunta); recarregar antes de reconstruir mantém `.sent`; duas exportações com a primeira embutida; `consumed` sem par avisa mesmo com o estado igual; "Ver a diferença atual" libera exportar |
| Playwright `ve/e2e/ve-inject.spec.js` | página injetada: visitante vê o estado embutido, `VE.mount` indefinido e nenhum nó do editor; `#ve-edit` mostra o botão e o editor abre; chaves iguais às da página sem injeção; exportar parte, reinjetar e recarregar mostra a mudança ao visitante, sem aviso de conflito, e o resto segue no rascunho; âncora da página não fecha o editor; funciona em `file://`; sem `localStorage` ainda exporta |
| Playwright (junto) | cópia renomeada do `example.js` abre o editor |
| Manual | publicar uma fixture injetada como artefato privado (com OK do dono): editor abre sob a CSP, rascunho persiste, chaves resolvem; registrado no relatório da leaf |
| Existentes | `ve-keys`, `ve-mark`, `ve-review`, `ve-select`, `ve-smoke`, `ve-stale`, sem edição |

Nomes `Metodo_Cenario_Esperado`.

## Critério de pronto

- `npm test`, `npx vitest run --config ve/vitest.config.js` e `npx playwright test --config ve/playwright.config.js` verdes, os E2E novos também com `--repeat-each=3`.
- Baseline do site bm inalterado (9671 bytes, sha256 `877d40e401e3f248…`).
- `ve/README.md` e o cabeçalho de `ve-editor.js` documentam `publish: false` (a frase "Sem os dois métodos nada muda" muda), `consumed`, as chaves `.sent` e `.seen`, o comando e o guia.
- Uma execução do caminho "aplicar no fonte" sobre uma fixture injetada, registrada no relatório da leaf.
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

## As-built deviations

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| D1 | Comando, `--from` | `--from` é a exportação consumida; nada exige `--state` | `--from` sem `--state` sai com 2: marcaria como consumida uma exportação sobre o estado antigo | review-finding | review | 9918067 |
| D2 | Comando, marcadores | Só marcador órfão ou repetido é recusado | Um par que não tem o formato que o comando escreve também é recusado: é texto da página e não pode ser cortado | review-finding | review | 9918067 |
| D3 | Comando, `</body>` | Antes do último `</body>` | Antes do último `</body>` fora de comentários, scripts e estilos | review-finding | review | 9918067 |
| D4 | Comando, herança e exportação velha | O bloco da entrada vence o da saída | A precedência fica; a linha de comando recusa, sem `--force`, quando os dois blocos diferem e o estado é herdado ou há `base`. A trava está na linha de comando, não em `inject()`, que só os testes importam | review-finding | review | 175d6a3 |
| D5 | Aplicar no fonte, passo 7 | Editar fora do bloco e injetar `--state podado.json --from lista.json` | O fonte passa por `--remove` e a injeção vai sobre a página publicada, para a conferência de exportação velha olhar o que está no ar | spec-error | impl | 4a16272 |
| D6 | Aplicar no fonte | Um caminho só | Caminho "Lista já embutida": compara o `form` da publicada e injeta `--state podado.json --from lista.json --force`, para manter o `consumed` | spec-error | review | 292f864, 175d6a3 |
| D7 | Modo só exportar | Sem `publish: false` o editor se comporta como antes | A faixa do rascunho deixa de dizer "salvo" quando a gravação falhou, nos dois modos | scope-add | test | d3baaf5 |
| D8 | Modo só exportar, `.seen` | Gravado quando o dono usa "Descartar rascunho" | Gravado só depois que o rascunho vazio foi guardado | review-finding | review | 175d6a3 |

### Verificação registrada (HEAD `175d6a3`)

- Suítes, todas com saída 0: `npm test` 705; Vitest de `ve/` 142; Playwright de `ve/` 233; `ve-export-only` e `ve-inject` com `--repeat-each=3` 87.
- Ensaio "aplicar no fonte" sobre `plain.html` injetada, num repositório git temporário, saída 0:
  1. Exportação com 3 mudanças (css, ocultar, texto).
  2. `ve-inject page.html --state lista.json -o discard.html` e `--extract-state`: saída 0.
  3. Fonte aplicado: estilo calculado, texto e caixas iguais ao "antes" em 1440 e 390 px.
  4. `ve-trim estado.json lista.json`: saída 0, camada vazia.
  5. `ve-inject plain.html -o page.html --state podado.json --from lista.json`: saída 0, página igual ao "antes".
  6. O dono reabre: "Em dia com a página · sem rascunho", rascunho vazio.
- Medido em `plain.html`: 610 B sem o VE, 337312 B injetada; DOMContentLoaded mediano 6,9 e 7,9 ms contra 18,5 e 22,4 ms (duas rodadas, n=40, `page.route`, sem custo de rede). Medida anterior à correção final.

### Não verificado

- Artefato real: o CSP do claude.ai não foi conferido com a página publicada (passo 6 da Task 5). O dono autorizou a publicação privada em 2026-12-08, mas o classificador de permissões do modo automático a negou; o dono mandou integrar sem a conferência.

### Pendências conhecidas, não corrigidas

- `inject()` exportado não tem a trava de D4; movê-la exige editar o teste `inject_InheritsStateAndConfigFromInputThenPrior`.
- A trava de D4 não age sobre uma lista sem `base` (exportação do modo publicar, `bm-site-edits/1`).
- `aplicar-no-fonte.md`, passo 1: a saída 2 da trava de D4 não está no texto (o remédio é apagar a saída descartável).
- `ve-export-only.spec.js`: o teste do descarte lê `.seen` uma vez, sem `expect.poll`; passou em todas as rodadas.
- `rvDiscard` grava a base antes de o rascunho vazio estar guardado; o aviso "saiu do publicado" ainda esconde o de exportação desconhecida.
- Anterior a esta branch (S10.3): um rascunho criado na sessão só mostra "Há edições só neste navegador" depois de recarregar.
- O adaptador genérico não reserva margem: o painel aberto cobre a borda direita da página.

### Fechamento da fase S10: avisos não aplicados

- ADR: `ve/docs/adr-draft.md` segue como rascunho e contradiz a ADR aceita; `ve/CLAUDE.md` mantém a seção "Pendente"; a ADR de 2026-12-05 não aponta a revisão de 2026-12-07.
- README: o da raiz não cita `ve/`; o de `ve/` omite `fixtures/review.html`, `fixtures/review-adapter.js`, `docs/mock/` e `VE.hsh`.
- Roadmap: título e razão da S10.8 prometem mais do que o destaque de trecho que entrou; a razão da S10.7 não cita as correções.
- TOPOLOGY: o grafo não desenha `ve/` e as fronteiras do VE não estão na tabela.
