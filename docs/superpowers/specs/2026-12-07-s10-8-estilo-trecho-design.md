---
title: "S10.8 — Destaque de um trecho de texto — design"
type: spec
solution: Layers
status: draft
created: 2026-12-07
---

# S10.8 · Destaque de um trecho de texto no editor do `ve/` (design)

Um botão "Destacar trecho" sob cada campo de texto do painel grava `==trecho==` em volta da seleção, ou tira a marca. A página do host desenha o destaque; o editor só escreve a marca.

## Context

Pedido, respostas e mock escolhido: [text spec](../../text-specs/2026-12-07-s10-8-estilo-trecho.md).

O site bm (S4.6 do repositório bm) já desenha `==trecho==` como destaque, com `hl()` em `main.js`, mas só nos resultados de experiência (`exp.stops.<id>.res.<n>`). Em qualquer outro texto os `==` aparecem na tela. Esses textos são "vinculados": o editor os lê e grava por `text.get`/`text.set` do adaptador, fora do estado do editor.

Reuses: o hook `text` do adaptador; `txFill`/`TXB` (os dois campos de idioma); o padrão do `VE.keys` (puro, antes do guarda `!VE.rt`, carregado pelo Vitest).
ADRs ([registro](../../architecture-decisions.md)): 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`.
Out of scope: desenhar a marca no `ve-runtime.js` ou em textos não vinculados; atalho de teclado; outros estilos de trecho; selecionar o trecho direto na página; qualquer arquivo do repositório bm.

## Design: Architecture & Flows

O editor ganha uma função pura e um botão; quem sabe desenhar a marca é o host, e é ele que diz em quais textos ela vale.

### Topology

```
┌────────────────── ve-editor.js ──────────────────┐   ┌── adaptador do host ──┐
│ VE.mark(valor, ini, fim)          [NOVO, puro]   │   │ text.get / text.set   │
│        ▲                                         │   │ text.marks(el) [NOVO] │
│ painel "Texto": campo PT/EN + botão [NOVO] ──────┼──▶│                       │
└──────────────────────────────────────────────────┘   └───────────┬───────────┘
                                                     host re-renderiza: ==x== vira
                                                     <span class="hl">x</span>
```

### Fluxo do clique

```
seleção no campo ─▶ VE.mark ─┬─ null ──▶ botão desativado
                             └─ {op, value, start, end}
clique ─▶ campo recebe value ─▶ text.set(el, value, idioma) ─▶ foco e seleção voltam ao trecho
```

### Mockup: painel "Texto"

```
┌ ▾ Texto ─────────────────────────────────────┐
│ Texto PT (na tela)                           │
│ ┌──────────────────────────────────────────┐ │
│ │ Integração [de 6 dias para 5-10 min]     │ │
│ └──────────────────────────────────────────┘ │
│ [ Destacar trecho ]                 <-- NOVO │
│ Texto EN (outro idioma)                      │
│ ┌──────────────────────────────────────────┐ │
│ │ Integration ==from 6 days to 5-10 min==  │ │
│ └──────────────────────────────────────────┘ │
│ [ Tirar destaque ]                  <-- NOVO │
└──────────────────────────────────────────────┘
```

## Implementation Outline

- **1** — Função pura de marcar e desmarcar → `VE.mark` e `ve/test/ve-mark.test.js`.
- **2** — Botão nos campos e hook `text.marks` → painel, fixture própria e `ve/e2e/ve-mark.spec.js`.
- **3** — Adaptador de exemplo do bm, documentação e changelog → `ve/adapters/bm-site.js`, `ve/README.md`, cabeçalho, fragmento.

## Abordagens

| Opção | Ganha | Perde | Escolha |
|---|---|---|---|
| Selecionar no campo do painel | Posições exatas no texto salvo; pouco código | A marca `==` aparece no campo | **Escolhida** |
| Selecionar direto na página | Mais natural | O clique hoje escolhe elementos; exige modo de seleção e converter a seleção renderizada em posição no texto salvo | Não |
| Campo rico (`contenteditable`) | Não mostra a marca | Guarda ou converte HTML; muito maior | Não |

## Desenho

### `VE.mark(value, start, end)`

Puro. Devolve `null` (não há o que fazer) ou `{ op: 'add' | 'remove', value, start, end }`, em que `start` e `end` delimitam o trecho sem os `==`.

A marca é a mesma expressão do site, e é o contrato entre o editor e o host: `==([^=\s](?:[^=]*[^=\s])?)==`, global.

1. Espaços e quebras de linha nas pontas da seleção saem dela. Sobrou nada: `null`.
2. A seleção está inteira dentro de uma marca existente (os `==` contam como dentro): `remove` dessa marca.
3. Senão, envolve a seleção com `==`. Vale (`add`) só se o resultado tiver exatamente uma marca a mais que o texto anterior e ela começar onde a seleção começava e cobrir exatamente a seleção. Senão: `null`.

A regra 3 recusa, sem casos especiais, seleção com `=` dentro, seleção que corta uma marca e seleção que contém uma marca inteira.

### Adaptador

`text.marks(el) → boolean`, opcional: `true` quando a página desenha `==trecho==` neste texto vinculado. Sem o hook, ou com `false`, nada muda na tela. Em `ve/adapters/bm-site.js`: caminho do texto casa com `^exp\.stops\.[^.]+\.res\.\d+$`.

### Botão

| Situação | Botão |
|---|---|
| Texto não vinculado, host sem `text.marks`, ou `marks` devolve `false` | não existe na tela |
| `VE.mark` devolve `null` | "Destacar trecho", desativado, `title` "Selecione um trecho do texto, sem o sinal = e sem cortar um destaque" |
| `op: 'add'` | "Destacar trecho" |
| `op: 'remove'` | "Tirar destaque" |

- Um botão por campo de idioma, logo abaixo dele.
- O botão acompanha a seleção feita com mouse ou teclado, e a digitação.
- Apertar o botão não tira o foco do campo antes do clique.
- No clique: o campo recebe o novo valor, `text.set` é chamado como na digitação, e o foco volta ao campo com o trecho selecionado, de modo que um segundo clique desfaz.
- A escuta de seleção sai cedo quando o foco não está num dos dois campos de texto.

### Efeitos que já vêm do texto vinculado

- A mudança vale na hora, fora do rascunho, da lista de revisão e do Ctrl+Z do editor, como toda digitação nesse campo.
- O valor é escrito por código, então o Ctrl+Z do próprio campo não desfaz a marca: "Tirar destaque" desfaz.
- O estado salvo do editor, o `ve-runtime.js` e o `VE.keys` não mudam. Sem atalho, a ação não entra no registro da S10.4 (o text spec previa que entraria).

### Fora do `ve/`

O site bm recebe o recurso com `python ve_sync.py --update` e precisa do mesmo `text.marks` no adaptador dele (`site/src/site-ve.js`). É trabalho do repositório bm, depois do merge desta leaf.

## Testes

| Camada | Cobre |
|---|---|
| Vitest `ve/test/ve-mark.test.js` | marcar; espaços nas pontas; desmarcar com seleção no meio, na marca inteira e nos `==`; seleção vazia ou só de espaços; com `=`; cortando uma marca; contendo uma marca; encostada em outra marca (`==a==b` marca o `b`); texto com `==` solto |
| Playwright `ve/e2e/ve-mark.spec.js` com `fixtures/mark.html` e `mark-adapter.js` | botão só no texto que aceita; desativado sem seleção; seleção por teclado e por mouse; marcar grava e a página desenha o destaque; segundo clique desfaz; o campo do outro idioma é independente; elemento não vinculado sem botão |
| Existentes | `ve-keys`, `ve-review`, `ve-smoke`, `ve-stale` sem edição |

Nomes `Metodo_Cenario_Esperado`.

## Critério de pronto

- `npm test`, `npx vitest run --config ve/vitest.config.js` e `npx playwright test --config ve/playwright.config.js` verdes, o E2E novo também com `--repeat-each=3`.
- `ve/README.md` e o cabeçalho de `ve-editor.js` documentam `VE.mark`, a marca `==trecho==` e `text.marks`.
- Fragmento em `changelog.d/` com `### Added` e `### Perf` (estimado: uma passada de expressão regular sobre um texto curto a cada mudança de seleção no campo).

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1-3 | gen | Standard | Workhorse | função pura, UI e docs |
| 3. Rodar as suítes no fim | gen | Mechanical | Executor | rodar comandos e resumir |
| 1, 2. Revisão por task | review | Architectural | Architect | verifier ≥ generator |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

> [!DECISION] gh-issue-gate
> Issue-worthy: **Yes** — recurso novo em mais de 2 arquivos, como na S10.4.
> Draft to be created (via `gh-issue-gate`):
> - **Title**: `feat(ve): highlight a selected phrase in bound texts (S10.8)`
> - **Labels**: enhancement
> - **Milestone**: (none)
> - **Body**:
>   - **Context**: the bm site renders `==phrase==` as a highlight, but the owner has to type the marks by hand in the VE text field.
>   - **Proposal**: a button under each bound text field that wraps or unwraps the selection, shown only where the adapter says the page renders the mark.
>   - **Acceptance criteria**: mark and unmark from the field; no button where the host does not render it; saved state and runtime unchanged.

> [!DECISION] phase-intake
> Classification: **meso** `S10.8` under **S10 Editor visual embutível**, target **Unreleased**.
> Current tree: S10 › S10.1, S10.2, S10.3, S10.4, S10.7 (done) · **S10.8 (in-progress)** · S10.5, S10.6 (registered).
> Fork of an existing row? **No** (linha já registrada).
> - **Option A**: uma leaf, uma branch (recomendada)

> [!DECISION] execution
> Method: **Subagent-driven**.
