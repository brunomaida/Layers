---
title: "S10.8 — Destaque de um trecho de texto — design"
type: spec
solution: Layers
status: implemented
created: 2026-12-07
---

# S10.8 · Destaque de um trecho de texto no editor do `ve/` (design)

Um botão "Destacar trecho" sob cada campo de texto do painel grava `==trecho==` em volta da seleção, ou tira a marca. A página do host desenha o destaque; o editor só escreve a marca.

## Context

Pedido, respostas e mock escolhido: [text spec](../../text-specs/2026-12-07-s10-8-estilo-trecho.md).

O site bm (S4.6 do repositório bm) já desenha `==trecho==` como destaque, com `hl()` em `main.js`, mas só nos resultados de experiência (`exp.stops.<id>.res.<n>`) e nas descrições das etapas de produto (`prod.steps.<n>.d`, que o bm passou a desenhar durante esta leaf). Em qualquer outro texto os `==` aparecem na tela. Esses textos são "vinculados": o editor os lê e grava por `text.get`/`text.set` do adaptador, fora do estado do editor.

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
                             └─ add | remove ──▶ rótulo do botão
clique ─▶ VE.mark de novo ─▶ sobe a seleção para o texto inteiro ─▶ insere no campo
          (nada guardado)     (só se o clique foi num pedaço dele)       │ evento input
                                                                          ▼
                       foco e seleção no trecho ◀── onField ─▶ text.set(el, valor, idioma)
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

1. O que casa com `\s` nas pontas da seleção sai dela (espaço, quebra de linha, tab, NBSP). Sobrou nada: `null`. Cursor sem seleção é `null`, mesmo dentro de uma marca.
2. A seleção está inteira dentro de uma marca existente (os `==` contam como dentro): `remove` dessa marca. Vale só se todas as outras marcas continuarem iguais no texto resultante, nas mesmas posições (menos 4 nas que vêm depois). Senão: `null`, porque sinais `=` soltos formariam outra marca e a página mudaria o que mostra (ajuste da revisão da Task 1).
3. Senão, envolve a seleção com `==`. Vale (`add`) só se o texto resultante tiver exatamente uma marca a mais que o anterior e uma delas começar no `start` já aparado e terminar em `end + 4`, contados no texto resultante. Senão: `null`.

A regra 3 recusa, sem casos especiais, seleção com `=` dentro, seleção que corta uma marca e seleção que contém uma marca inteira.

### Adaptador

`text.marks(el) → boolean`, opcional: `true` quando a página desenha `==trecho==` neste texto vinculado. Sem o hook, ou com `false`, nada muda na tela. Em `ve/adapters/bm-site.js`: caminho do texto casa com `^(exp\.stops\.[^.]+\.res\.\d+|prod\.steps\.\d+\.d)$`.

### Botão

| Situação | Botão |
|---|---|
| Texto não vinculado, host sem `text.marks`, ou `marks` devolve `false` | não existe na tela |
| `VE.mark` devolve `null` | "Destacar trecho", desativado |
| `op: 'add'` | "Destacar trecho" |
| `op: 'remove'` | "Tirar destaque" |

Onde fica e quando atualiza:

- Um botão por campo de idioma, num `div.edx-row` logo abaixo dele (o `.edx-f` é uma grade de uma coluna e esticaria um botão solto). A linha some junto com o campo.
- Quando há botão, a nota `#edx-tx-n` ganha "Destaque: selecione um trecho sem o sinal = e sem cortar outro destaque.". Não se usa `title` em botão desativado.
- Atualiza em `selectionchange` (no `document`) e em `input`, saindo cedo quando o elemento com foco não é `#edx-t0` nem `#edx-t1`.
- `txFill` recalcula os dois botões a cada `fill()`, inclusive quando o host re-renderiza ou a seleção da página muda.
- Apertar o botão não tira o foco do campo antes do clique (`preventDefault` no `mousedown`).

No clique, nesta ordem:

1. Lê `value`, `selectionStart`, `selectionEnd` e `TXB[i]` **na hora**. Nada fica guardado entre a seleção e o clique, para o texto de um elemento nunca ser gravado em outro.
2. `VE.mark`; `null` encerra.
3. Só com um elemento selecionado: sobe dele enquanto o pai também aceita a marca (`text.marks`) e `text.get` devolve o mesmo texto em todos os idiomas. Se subiu, `select(pai, false, true)`, que mantém o foco. Motivo: clicar num destaque na página seleciona o `<span class="hl">`; ao desmarcar, o host o apaga e o painel perderia a seleção.
4. Foca o campo, seleciona todo o conteúdo e escreve o valor novo com `document.execCommand('insertText')`. Isso dispara `input`, que chega ao `text.set` pelo mesmo `onField` da digitação, e mantém o Ctrl+Z do campo. Se `execCommand` devolver `false`, o clique encerra aqui.
5. Seleciona o trecho (`start`, `end`), de modo que um segundo clique desfaz.

### Efeitos que já vêm do texto vinculado

- A mudança vale na hora, fora do rascunho, da lista de revisão e do Ctrl+Z do editor, como toda digitação nesse campo.
- Com o foco no campo, o Ctrl+Z do navegador desfaz a marca e o valor anterior vale na hora, como uma digitação.
- Risco que já existe com a digitação: marcar em A, selecionar B e apertar Ctrl+Z no campo não pode gravar o texto de A em B. O risco se confirmou: o Chromium guarda os passos de desfazer do campo mesmo depois de o painel trocar o texto. Por isso cada campo lembra os valores que já teve para o elemento e idioma que mostra (comparados pela chave, nunca pelo nó), e um `historyUndo`/`historyRedo` que resulte em outro valor é descartado, sem gravar. Vale também para texto não vinculado. Se o host mudar a posição do texto na página, a chave muda e o passo antigo é descartado (ajuste da execução da Task 2).
- O estado salvo do editor, o `ve-runtime.js` e o `VE.keys` não mudam. Sem atalho, a ação não entra no registro da S10.4 (o text spec previa que entraria).

### Fora do `ve/`

O site bm recebe o recurso com `python ve_sync.py --update` e precisa do mesmo `text.marks` no adaptador dele (`site/src/site-ve.js`). É trabalho do repositório bm, depois do merge desta leaf.

## Testes

| Camada | Cobre |
|---|---|
| Vitest `ve/test/ve-mark.test.js` | marcar; espaços nas pontas; texto inteiro; quebra de linha dentro da seleção; desmarcar com seleção no meio, na marca inteira e nos `==`; cursor dentro de marca e seleção só de espaços (`null`); com `=`; cortando uma marca; contendo uma marca; encostada em outra marca (`==a==b` marca o `b`); `a=b` marcando o `b`; `a==b c` marcando o `c`; duas marcas, tirar a primeira. Mais um teste de propriedade: todos os textos sobre `a`, espaço e `=` até 8 caracteres, todas as seleções, conferindo que o texto visível não muda e que `remove` seguido de `add` no trecho devolvido restaura o original |
| Playwright `ve/e2e/ve-mark.spec.js` com `fixtures/mark.html` e `mark-adapter.js` | botão só no texto que aceita; desativado sem seleção; seleção por teclado e por mouse; marcar grava e a página desenha o destaque; segundo clique desfaz; Ctrl+Z no campo desfaz; clicar no destaque da página e tirar mantém o painel e o foco; selecionar no elemento A, clicar no B e apertar o botão não grava o texto de A em B; marcar em A, selecionar B e Ctrl+Z no campo não muda B; o campo do outro idioma é independente; elemento não vinculado sem botão |
| Existentes | `ve-keys`, `ve-review`, `ve-smoke`, `ve-stale` sem edição |

Nomes `Metodo_Cenario_Esperado`.

A fixture imita o adaptador do bm, porque nenhuma outra usa `text`: `set` junta espaços e apara as pontas; re-renderiza depois de uma espera de 250 ms; recria o nó vinculado por `innerHTML` com a mesma expressão da marca; o `span` vinculado fica dentro de um `li` não vinculado.

## Critério de pronto

- `npm test`, `npx vitest run --config ve/vitest.config.js` e `npx playwright test --config ve/playwright.config.js` verdes, o E2E novo também com `--repeat-each=3`.
- `ve/README.md` e o cabeçalho de `ve-editor.js` documentam `VE.mark`, a marca `==trecho==` e `text.marks`.
- Fragmento em `changelog.d/` com `### Added` e `### Perf` (estimado: uma passada de expressão regular sobre um texto curto a cada mudança de seleção no campo).

## Como foi construído

Diferenças em relação ao texto aprovado, todas já refletidas acima ou no código. O [plano](../plans/2026-12-07-s10-8-estilo-trecho.md) fica como registro do que se pretendia.

| Ajuste | Motivo |
|---|---|
| Tirar um destaque é recusado (`null`) quando os sinais `=` soltos formariam outra marca | a página passaria a destacar outro texto, e o segundo clique não desfaria |
| A trava do Ctrl+Z lembra os valores que cada campo teve por elemento e idioma, também em texto não vinculado | a trava prevista, só pela chave, ainda gravava textos concatenados |
| Subir ao elemento de fora no clique mantém esses valores | sem isso um desfazer legítimo era descartado |
| Um campo com foco é atualizado quando passa a mostrar outro elemento ou idioma | o texto antigo podia ser gravado no idioma novo |
| O clique confere `text.marks` de novo | o estado do botão não é a autoridade |
| O adaptador do bm cobre também `prod.steps.<n>.d` | o site passou a desenhar a marca ali durante a leaf |

Limite conhecido: um texto vinculado diferente, desenhado na mesma posição da página e no mesmo idioma enquanto o campo tem foco, não é detectado. Nenhum fluxo do bm chega a isso.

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
