---
title: "S12.1 — Regra de origem certa: design"
type: spec
solution: Layers
status: draft
created: 2026-12-25
---

# S12.1 · Regra de origem certa (design)

O Layers passa a gravar cada propriedade na regra que de fato manda nela, e não na primeira classe do elemento. Implementa o contrato C1 da [spec geral](2026-12-25-s12-light-table-redesign-design.md#c1--origem-por-propriedade-s121--2-4-5-6-7), na tela atual e sem elemento visual novo.

## Contexto

O índice atual (`buildIndex`, `lib/layers-core.js`) só guarda seletores que começam por uma classe. Um elemento sem regra no índice herda o `data-src` do ancestral. Em `student-dashboard`, `.eg` recebe os cantos de `main .subjects > div` (L213), mas aponta para `.container` (L79), e a edição é gravada lá. O teste [origin-rule.spec.js](../../../e2e/origin-rule.spec.js) reproduz o erro até o arquivo gravado.

O caso não é isolado. Medido no Chromium, a 1280 × 760:

| Fixture | Elementos | Seletores | Têm regra própria e hoje herdam a errada | Só casam com `*` |
|---|---|---|---|---|
| student-dashboard | 151 | 108 | 110 | 25 |
| axai | 124 | 178 | 41 | 32 |
| plain-admin | 658 | 11.465 | 286 | 79 |
| pico-css | 243 | 693 | 212 | 16 |
| ecommerce-jsx | 479 | 1.550 | 268 | 20 |

Testar todo seletor em todo elemento levou 7,9 s em plain-admin. O filtro pela parte final do seletor é obrigatório (orçamento de scan: 300 ms para 1.500 nós).

- **Reuses:** `parseSheet`, `scopeAst`, `patchCssAt`, `findRule` (`lib/layers-core.js`); `buildProjectFromHtml`, `mountMockDom`, `sharedIds`, `scopedSelector`, `patchSel`, `applyEdit`, `approve`, `rollback` (`index.html`).
- **ADRs:** 2026-12-05 (JS puro) e uma nova: origem por propriedade resolvida pela cascata.
- **Out of scope:** a lista das regras que perderam na interface (S12.4), a prova de efeito (S12.2), estado forçado (S12.4).

## Design: Architecture & Flows

O core conhece o texto das folhas; o app conhece o DOM. O core não toca no DOM: recebe funções do app.

```
 folhas na ordem real da cascata (coladas pelo loader)
        │
        ▼
 ┌─ lib/layers-core.js ───────────────────────────────┐
 │ parseSheet  + match, conds, layerKey, props [EDIT] │
 │ buildOrigin(sheets) ─▶ regras + baldes       [NEW] │
 │ matchRules(origin, el, env) ─▶ ordem cascata [NEW] │
 │ resolveProp(matched, prop, env)              [NEW] │
 │     ─▶ { winner, losers[{rule, reason}] }          │
 │ patchCssAt(…, line) · remapLine              [EDIT]│
 └──────────▲────────────────────────────┬────────────┘
            │ env: matches, cond, expand │
 ┌─ index.html ───────────────────────────▼───────────┐
 │ carga:  assignOrigins(rootEl) depois do mount [NEW]│
 │ edição: targetSrc(id, prop) ─▶ change.src     [NEW]│
 │         sharedIds(id, src, prop)             [EDIT]│
 │ grava:  patched() com linha · refreshOrigin   [NEW]│
 └────────────────────────────────────────────────────┘
```

## 1. Leitura das folhas

`parseSheet` mantém os campos de hoje e ganha:

| Campo | Conteúdo |
|---|---|
| `match` | Seletor a testar: já escopado como `scopeAst` faz, com o pai resolvido quando a regra é aninhada (`&` vira `:is(pai)`) |
| `conds` | Lista de condições `{ kind, text }`, de fora para dentro: `media`, `supports`, `container` |
| `layerKey` | Nome completo da camada; camada anônima recebe nome interno único |
| `props` | Declarações com nome, valor e `important` |
| `spec` | Especificidade `[a, b, c]`, com `:is`, `:not`, `:has`, `:where` e `:nth-child(… of …)` pela norma |

- Regras de `@keyframes`, `@font-face` e `@page` não entram: não casam com elemento.
- `buildOrigin` recebe as folhas **na ordem em que o loader as cola no shadow root**. Hoje `css.concat(kept)` não segue essa ordem quando uma folha ocupa o lugar de um bloco de snapshot, então o loader passa a devolver a lista na ordem real.
- A ordem das camadas segue a primeira aparição, incluindo `@layer a, b;`.
- As regras são separadas pela parte final do seletor: id, classe, tag ou nenhuma. Só as do balde do elemento são testadas.

`buildIndex` continua, usado para os nomes da árvore e para corrigir `data-src` autoral velho.

## 2. Regra que vence

`matchRules` devolve as regras que casam, da mais fraca para a mais forte. Casar usa `el.matches` com o elemento já montado; `:host …` só casa depois do mount.

`resolveProp` compara as que declaram a propriedade. Atalhos e propriedades longas são comparados pelas longas (`border-radius` são quatro), com a expansão feita pelo próprio navegador. Declaração que o navegador recusa (`CSS.supports`) não conta.

| Motivo de perder | Quando |
|---|---|
| `media` | Uma condição está inativa agora |
| `inline` | O `style=""` do autor declara a propriedade |
| `importante` | A outra é `!important` |
| `camada` | A outra está em camada mais forte; com `!important` a ordem inverte |
| `especificidade` | A outra é mais específica |
| `ordem` | Empate; a outra vem depois |

- O motivo é o primeiro critério que separa a regra da vencedora.
- O `inline` autoral é o valor de antes da prévia: `fromInline` quando há mudança, senão `style` do elemento.
- Quando a edição é num atalho e as longas têm vencedoras diferentes, vale a mais forte entre elas: escrita ali, a declaração cobre as outras.
- `@container` do próprio projeto é tratado como inativo, com aviso no registro da carga: o core não sabe avaliá-lo.

## 3. Onde a edição grava

**Regra padrão (carga).** Depois do mount, `assignOrigins` dá `data-src` a cada elemento que ainda não tem um: a regra ativa mais forte que casa, fora `*`. Se só houver regra em condição inativa, vale a mais forte delas. Autoral, `rules` do manifesto e `tpl:` continuam vencendo. O nome na árvore continua vindo de `buildIndex`. A carga e a sonda dos outros layouts usam a mesma função.

**Regra da propriedade (edição).** `targetSrc(id, prop)`:

| Situação | `change.src` |
|---|---|
| O `data-src` próprio aponta algo que não casa com o elemento (`.ts`, `tpl:`, mapa à mão como o do traval) | O próprio `data-src`: é uma ligação feita pelo autor |
| Uma regra vence naquela propriedade | A vencedora |
| A vencedora é `*` e o elemento tem regra própria | A regra padrão (ver decisão `regra-universal`) |
| Nenhuma regra declara a propriedade | A regra padrão |
| O elemento só casa com `*` ou com nada | O `data-src` herdado, como hoje |

O último caso continua podendo gravar no ancestral. É o comportamento atual, e a S12.2 passa a recusar quando não houver efeito.

**Todos iguais.** `sharedIds(id, src, prop)` passa a ser: os nós que casam com a regra `src` e nos quais ela venceria se declarasse `prop`. Os que casam mas têm outra regra mais forte ficam fora, porque não mudariam. Tag e "tem filhos" deixam de filtrar, já que a regra não filtra por isso. Quando `src` não casa com o próprio elemento, vale o agrupamento de hoje. Sem propriedade (contagem do painel), vale a regra padrão.

**Outros layouts.** A sonda passa a contar por regra, isto é, quantos nós do layout casam com cada uma. A frase "também afeta" usa a regra em que a edição grava.

**Só este.** O seletor com `:nth-child` de hoje é mantido quando casa com o elemento, só com ele e com especificidade não menor que a da regra vencedora. Senão tenta-se a própria regra com `:nth-child(k)` nas mesmas condições. Se nenhum servir, fica o de hoje.

**Editor de código da regra.** Continua gravando na regra que mostra; os elementos da prévia passam a ser os de `sharedIds` para cada propriedade.

## 4. Gravação pela linha

- `patchCssAt` ganha um argumento opcional `line`. Com ele, a regra é a de mesmo seletor naquela linha. Sem ele, ou se a linha não bater, vale a escolha de hoje; o teste `DentroDeMedia_AcertaOBloco` não muda.
- Com várias edições no arquivo, a posição de cada uma é decidida no texto original, antes da primeira escrita. Guarda-se a posição da regra na lista, que não muda quando uma declaração entra.
- `ruleText`, `declaredIn` e o cache `cssRules` também passam a usar a linha.
- Depois de Aprovar ou Reverter, as linhas mudam sem recarga. `remapLine` acha a mesma ocorrência do seletor no texto novo, e o app atualiza `data-src`, os nós, as mudanças que restaram e o índice de origem.

O formato `arquivo|seletor|linha` e as mudanças salvas em `layers/v1/pending` não mudam. Uma mudança salva antes desta versão continua apontando a regra antiga.

## O que muda na tela atual

Só dados, com os componentes de hoje:

- A origem mostrada no painel passa a ser a regra certa.
- A aba Elementos ganha grupos, porque mais elementos têm regra própria.
- "Todos iguais (N)" muda de número.

```
 antes   .eg   style.css › .container · L79               Todos iguais (N de .container)
 depois  .eg   style.css › main .subjects > div · L213    Todos iguais (5)
```

Baselines visuais que mudarem por isso são regeradas e listadas no relatório, com a causa de cada uma.

## Verificação

| O que | Como |
|---|---|
| Caso `.eg` | `e2e/origin-rule.spec.js`, que hoje falha, passa |
| Mesma regra que o DevTools | 200 elementos de `student-dashboard`, `axai` e `plain-admin`: a vencedora de cada propriedade é igual à que `CSS.getMatchedStylesForNode` dá na página do projeto aberta direto, sem o escopo do Layers |
| Especificidade, camadas, `!important`, aninhamento, atalhos | Unit no core |
| Dois blocos com o mesmo seletor; regra dentro de `@media` ativo | Unit de `patchCssAt` e E2E que grava |
| Segunda edição depois de Aprovar, sem recarregar | E2E: grava na regra certa apesar da linha deslocada |
| "Todos iguais" e "Só este" | E2E: cada elemento da prévia muda também no arquivo gravado |
| Custo | `e2e/perf.spec.js`: scan de 1.500 nós continua abaixo de 300 ms; tempo de `assignOrigins` em plain-admin registrado |
| Nada mais quebrou | `npm test` e E2E do Chromium comparados com a base de `develop` |

## Prévia igual ao arquivo: a força do `*`

`scopeAst` troca `*` por `.__layers-root, .__layers-root *`. Isso sobe a especificidade de 0 para a de uma classe, e na prévia o `*` do projeto vence regras de tag que no navegador ganham dele. Então a regra que vence no arquivo não é a que aparece na tela.

Comparação da prévia com a página aberta direto no Chromium (cor, exibição, e margem e respiro zerados ou não):

| Fixture | Elementos diferentes hoje | Com `:where(.__layers-root, .__layers-root *)` |
|---|---|---|
| student-dashboard | 16 de 151 | 0 |
| plain-admin | 76 de 658 | 29 |
| ecommerce-jsx | 211 de 479 | 190 |
| axai | 6 de 124 | 6 |
| pico-css | 0 de 243 | 0 |

As diferenças que sobram têm outras causas e ficam fora desta folha. A origem é sempre calculada com a especificidade do texto original.

## Riscos

| # | Risco | Tratamento |
|---|---|---|
| R1 | `rootEl` e `:host`: regras de `html` e `body` são reescritas, e parte delas vai para o host, que não é um nó da árvore | Regra que só casa com o host não é atribuída a ninguém; o L0 fica com a de `body` |
| R2 | O texto escopado difere do original (URL remota removida, `@font-face` retirado) | Linha e posição vêm sempre do texto original; só o `match` é escopado |
| R3 | `body` também vira classe na prévia e ganha força sobre regras de tag no L0 | Sem correção equivalente simples; só afeta o próprio L0. Registrado como limite |
| R4 | "Todos iguais" alcança mais elementos que hoje | É o que a regra já fazia no arquivo; a prévia passa a mostrar |

> [!DECISION] regra-universal
> `*{margin:0}` é comum. Se a pessoa edita a margem de um elemento e só `*` a declara, "gravar na regra que vence" mudaria a página inteira.
> - **Opção A (recomendada)**: gravar na regra própria do elemento, que vence `*` por ser mais específica. A spec geral ganha essa exceção.
> - **Opção B**: gravar em `*`, literalmente como a spec geral diz.

> [!DECISION] forca-do-asterisco
> Corrigir a força do `*` muda a aparência da prévia de projetos que usam `*`: ela fica igual à do navegador.
> - **Opção A (recomendada)**: corrigir nesta folha. Sem isso, a regra apontada e o que a tela mostra divergem nesses elementos.
> - **Opção B**: deixar para uma folha própria. A origem fica certa para o arquivo, mas a prévia continua diferente.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| Plano e implementação | gen | Standard | Workhorse | detalhe por tarefa no plano |
| Revisão da spec, do plano e da branch | review | Architectural | Architect | verificador no nível do gerador ou acima |

Executor: none — o plano separa as tarefas mecânicas.

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — o trabalho já é rastreado pela folha S12.1 do roadmap.

> [!DECISION] phase-intake
> Classificação: **meso** `S12.1` sob **S12**, já registrada e confirmada pelo dono. Destino: Unreleased. Não é fork.
