---
title: "S12.1 — Regra de origem certa: design"
type: spec
solution: Layers
status: implemented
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

- **Reuses:** `parseSheet`, `scopeAst`, `patchCssAt`, `mergeLayoutChanges` (`lib/layers-core.js`); `buildProjectFromHtml`, `mountMockDom`, `scopedSelector`, `patchSel`, `applyEdit`, `approve`, `rollback` (`index.html`).
- **ADRs:** 2026-12-05 (JS puro) e uma nova: origem por propriedade resolvida pela cascata.
- **Out of scope:** a lista das regras que perderam na interface (S12.4), a prova de efeito (S12.2), estado forçado (S12.4).

## Design: Architecture & Flows

O core conhece o texto das folhas; o app conhece o DOM. O core não toca no DOM: recebe funções do app.

```
 folhas na ordem real da cascata (coladas pelo loader)
        │
        ▼
 ┌─ lib/layers-core.js ───────────────────────────────┐
 │ parseSheet  + ord, match, full, props        [EDIT]│
 │ buildOrigin(sheets) ─▶ blocos + baldes        [NEW]│
 │ matchBlocks(origin, facts, env)               [NEW]│
 │ resolveProp ─▶ { winner, losers + motivo }    [NEW]│
 │ patchCssAll(text, edits) por ord              [NEW]│
 └──────────▲────────────────────────────┬────────────┘
            │ env: matches, active,      │
            │      expand, valid         │
 ┌─ index.html ───────────────────────────▼───────────┐
 │ carga:  assignOrigins(rootEl) depois do mount [NEW]│
 │ edição: targetOf(id, prop) ─▶ src + ord       [NEW]│
 │         groupOf(id, alvo, prop)               [NEW]│
 │ grava:  patched() por ord · refreshOrigin     [NEW]│
 └────────────────────────────────────────────────────┘
```

## 1. Identidade: o bloco

A regra é o **bloco** `{ … }`, não o seletor. Dois fatos obrigam a isso:

- Em CSS minificado, `arquivo|seletor|linha` se repete: 197 vezes em `bootstrap.min.css` e 339 em `app.css` do ecommerce-jsx, todo na linha 1.
- Uma lista de seletores tem um corpo só. `main .subjects > div.mth span,main .subjects > div.cg span{…}` (L231): gravar por um muda os dois.

Cada bloco tem `ord`, a sua posição no arquivo pela ordem do texto (os vários `<style>` de um mock contam em sequência). As gravações do Layers só acrescentam declarações dentro de blocos ou regras no fim do arquivo, então `ord` continua valendo depois delas; a linha, não. Um rascunho editado à mão ou um Reverter podem mudar a sequência; a seção 5 trata disso.

- A mudança leva `ord` ao lado de `src`, também em `layers/v1/pending`. É um campo a mais, e o formato `arquivo|seletor|linha` não muda.
- `ord` só vale se o bloco naquela posição ainda tiver o seletor que será gravado. É o que separa "Só este", cujo seletor é novo, da edição no bloco.
- `ord` salvo só é usado se o hash da fonte for igual, que já é a regra de hoje.
- A linha passa a ser informação de tela e alternativa quando não há `ord`.

## 2. Leitura das folhas

> Desde a [S12.16](2026-12-30-s12-16-real-body-design.md), o palco tem o `<html>` e o `<body>` de verdade. O que este documento diz do host, do invólucro e de `.__layers-root` descreve o estado anterior.

`parseSheet` mantém os campos de hoje, sai na ordem do texto (hoje a regra aninhada sai fora de ordem) e ganha:

| Campo | Conteúdo |
|---|---|
| `ord` | Posição do bloco; todos os seletores da mesma lista têm o mesmo |
| `match` | Seletor a testar no shadow root: escopado, com o pai resolvido (`&` vira `:is(pai)`) |
| `full` | O mesmo, sem escopo: é o que se pode escrever num arquivo |
| `spec` | Especificidade `[a, b, c]` do seletor **original**, com `:is`, `:not`, `:has`, `:where` e `:nth-child(… of …)` pela norma |
| `conds` | Condições `{ kind, text }`, de fora para dentro: `media`, `supports`, `other` |
| `layerKey` | Nome completo da camada; a anônima recebe nome único por arquivo |
| `props` | Declarações com nome, valor e `important` |

- Regras de `@keyframes`, `@font-face` e `@page` não entram.
- `@container`, `@scope` e `@starting-style` são `other`: o core não sabe avaliá-las. Contam como inativas, com aviso na carga.
- `buildOrigin` recebe as folhas na ordem em que o loader as cola. Hoje `css.concat(kept)` não segue essa ordem quando uma folha ocupa o lugar de um bloco de snapshot.
- Quando o loader não cria o invólucro (o `body` tem um filho só, que não é `dialog`), esse filho é a raiz do Layers (L0), e hoje `body > #app > .x` não casa com nada na prévia. Nesse caso, `scopeAst` e `match` passam a escrever `body > X` como `X.__layers-root`: a regra do autor e a de "Só este" valem na prévia como no navegador.
- A ordem das camadas segue a primeira aparição, incluindo `@layer a, b;`, e é hierárquica: as regras diretas de `a` vencem as de `a.b`.
- Um seletor que o navegador recusa invalida o bloco inteiro, como no navegador. Recusado é o seletor com que `el.matches` lança erro; `CSS.supports('selector(…)')` não serve, porque recusa listas `:is(…)` que a folha aceita. A checagem é feita uma vez por bloco que chega a ser testado.
- Os blocos são separados pela parte final de cada seletor: id, classe, tag ou nenhuma. Só os do balde do elemento são testados.

`buildIndex` continua, usado para os nomes da árvore e para corrigir `data-src` autoral velho.

## 3. Regra que vence

Num elemento, a especificidade do bloco é a do seletor mais forte da lista que casa com ele. A precedência, da mais forte para a mais fraca:

1. `!important` no `style=""` do autor.
2. `!important` nas folhas, com a ordem das camadas invertida.
3. `style=""` do autor.
4. Declaração normal: sem camada, depois as camadas da última para a primeira.
5. Empate: especificidade, e depois ordem. Dentro de uma folha, a ordem é a da declaração no texto: uma declaração do pai escrita depois de um bloco aninhado vem depois dele.

- Só conta declaração de condição ativa e que o navegador aceita (`CSS.supports`).
- Atalhos e propriedades longas são comparados pelas longas, com a expansão feita pelo navegador. Num atalho com vencedoras diferentes por longa, vale a regra mais forte, mas o `!important` só conta se cobrir todas as longas do atalho. `margin-bottom: 8px !important` sozinho não faz a regra vencer em `margin`.
- Cada regra que perde leva o primeiro critério que a separa da vencedora: `media`, `inline`, `importante`, `camada`, `especificidade` ou `ordem`.
- O `style=""` do autor é o de antes da prévia: `fromInline` quando há mudança, senão o do elemento.

## 4. Onde a edição grava

> As-built: see D1, D2, D3 and D4.

**Regra própria** de um elemento é um bloco ativo que casa com ele e não é universal. Universal é o seletor que termina em `*` puro e chega ali por descendência ou só por outros `*`: `*`, `body *`, `* + *`. `.card > *` não é universal.

**Carga.** Depois do mount, `assignOrigins` dá `data-src` a cada elemento que não tem um: a regra própria mais forte que esteja num `.css`; uma regra de `<style>` do mock só é usada quando não há nenhuma num `.css`. A raiz (L0) não recebe, como hoje; os testes de snapshot dependem disso. Autoral, `rules` do manifesto e `tpl:` continuam vencendo. O nome na árvore não muda. O palco e a sonda dos outros layouts usam a mesma função.

**Edição.** `targetOf(id, prop)`, na ordem:

| # | Situação | Alvo |
|---|---|---|
| 1 | O `data-src` próprio não casa com o elemento (`.ts`, `tpl:`, mapa à mão como o do traval), ou é herdado de um assim | O `data-src`, como hoje: é uma ligação feita pelo autor |
| 2 | A vencedora entre as folhas é uma regra própria | A vencedora |
| 3 | Ninguém declara a propriedade, ou quem vence é universal | A regra própria mais forte que venceria se a declarasse; com algum `.css` no layout, só as que estão num `.css` são candidatas |
| 4 | Há regra própria, mas nenhuma venceria (`*` com `!important`, por exemplo) | A regra própria mais forte, com o mesmo filtro. Sem efeito no arquivo; a S12.2 recusa |
| 5 | Não há regra própria (com algum `.css` no layout: nenhuma num `.css`) | Regra nova, só para o elemento (decisão `sem-regra-propria`) |

O `<style>` do mock nunca é gravado: um ajuste apontado para ele se perderia no Aprovar. Quando é ele que declara a propriedade (caso 2), ele continua sendo o alvo, porque nenhuma regra mais fraca faria efeito: o rascunho recusa com o motivo e a mudança fica na lista. As regras dele continuam competindo no cálculo de quem vence.

O `style=""` do autor não muda o alvo: gravar na folha não o vence, e quem recusa é a S12.2.

**Todos iguais.** `groupOf(id, alvo, prop)` são os nós que casam com qualquer seletor do bloco e nos quais ele venceria se declarasse `prop`, contando o `style=""` do autor. Tag e "tem filhos" deixam de filtrar, porque a regra não filtra por isso. No caso 1 vale o agrupamento de hoje; no caso 5, só o próprio elemento. `sharedIds` deixa de existir, para nenhuma chamada ficar com o critério antigo sem querer. Contagem sem propriedade (painel, seleção, requisição) usa a regra padrão, de propósito: o número do cabeçalho pode diferir do de uma edição, que mostra o seu próprio. Os botões de escopo aparecem quando o grupo da regra padrão tem mais de um nó ou quando algum bloco próprio e ativo do nó casa também com outro; numa ligação autoral, só pelo grupo.

**Ajustes sobrepostos.** Quando mais de um ajuste pendente define a mesma longa num nó, a prévia mostra o que vence no arquivo: importância, camada, especificidade e ordem, com a regra a criar no fim do arquivo; no mesmo bloco vale o último escrito. O core dá essa ordem (`editPlaces`, `editOrder`) e toda pintura passa por ela: edição, desfazer, refazer, reverter, Reverter do histórico, carga e mudança de `@media`. A lista continua na ordem de escrita e nenhum ajuste é descartado. Num elemento que já tem um "Só este", "Todos iguais" muda a regra comum e o elemento continua com o valor da regra dele.

**Só este.** Quando a regra alvo casa com mais de um elemento, inclusive fora da tela ou onde outra regra vence (S12.15), a edição vai para uma regra nova no fim do arquivo:

1. O seletor de hoje (`pai > x:nth-child(k)`), se casar só com o elemento e tiver especificidade não menor que a da vencedora.
2. Senão, o caminho completo: `body > div:nth-of-type(1) > p:nth-of-type(2):is(seletor da vencedora)`. Cada passo leva `tag:nth-of-type(k)`, e não `:nth-child`: o loader retira `script`, `link`, `template` e outras tags, que mudariam a contagem por posição mas nunca têm o tipo de um nó mostrado. Ele é sempre único e vence por especificidade. O `:is(…)` usa o seletor sem escopo (`full`) da mais forte entre a vencedora e a regra alvo. O invólucro que o loader cria quando o `body` tem vários filhos é o próprio `body`; quando o filho é um só, o trecho dele vai sem índice: `body > div > p:nth-of-type(2)`.

A regra nova repete as condições `@media` e `@supports` da regra alvo, e leva `!important` se a vencedora levar. Se a vencedora for `!important` dentro de uma camada, regra nenhuma fora dela a vence: "Só este" é recusado com aviso.

O caso 5 da tabela usa o mesmo caminho, sem o `:is(…)`. O arquivo é o da regra do ancestral mais próximo que esteja num `.css`; senão, a última folha `.css` do layout; sem nenhuma, a edição é recusada com aviso.

**Editor de código.** No painel da direita, cada propriedade passa por `targetOf`, como nos outros campos. Nas abas Elementos e Hierarquia, a edição continua na regra mostrada, e a prévia alcança `groupOf` daquela regra e propriedade.

**Outros layouts.** A sonda conta, por bloco, os nós que casam. "Também afeta" usa o bloco em que a edição grava. É uma contagem de alcance da regra: pode incluir nós em que outra regra vence.

**Vários layouts num Salvar.** `mergeLayoutChanges` passa a separar por `arquivo + ord + propriedade`. Hoje a chave não tem linha, e uma edição em `.a` e outra em `.a` dentro de `@media` viram uma só.

## 5. Gravação

> As-built: see D5, D6, D7 and D8.

- `patchCssAll(text, edits)` acha todos os alvos no texto original antes de escrever: por `ord`, se o bloco tiver o seletor da edição; senão por seletor e linha; senão pela escolha de hoje. Uma edição que cria regra só reaproveita uma existente com o mesmo seletor e as mesmas condições. `patchCssAt` mantém assinatura e comportamento; `DentroDeMedia_AcertaOBloco` não muda.
- `ruleText` e `declaredIn` aceitam `ord`. As chaves de `cssRules`, do grupo da aba Elementos e de `elOpen` passam a ser `arquivo#ord`; a ligação autoral, que não tem bloco, mantém a chave de hoje.
- Rascunho, Aprovar, diff e exportação só tocam um `.css` cujo texto tenha o mesmo hash do lido na carga (ou do que o próprio Layers gravou depois). A exceção é um `.css` que o layout não carregou, citado por uma ligação autoral: não há hash para comparar, e ele é alterado. Um arquivo mudado fora, ou que não pôde ser relido, é recusado com aviso: nada é gravado nele e as mudanças continuam na lista.
- Depois de Aprovar ou Reverter, `refreshOrigin` relê as folhas gravadas, refaz o índice de origem e limpa `fileText` e `cssRules`. Roda antes de `pending` ser gravado. Os `data-src` derivados levam a marca `data-layers-derived`; `assignOrigins` apaga e recalcula só os marcados. Para cada arquivo, os blocos de antes e de agora são comparados do começo, por seletores, condições e camada:
  - `ord` dentro do trecho igual continua valendo. É o caso normal, em que tudo é igual e só há acréscimo no fim.
  - Depois do primeiro bloco diferente (rascunho editado à mão, Reverter que tirou uma regra criada), as mudanças que restaram são retiradas da prévia, com aviso de quantas, e os passos de desfazer e refazer que usam esses blocos são descartados.
  - Um rascunho editado à mão pode ganhar um bloco igual ao vizinho, que essa comparação não distingue. Por isso o Layers guarda o texto exato de cada rascunho que gravou; se o lido no Aprovar for diferente, nenhum bloco daquele arquivo conta como o mesmo, nem depois do Aprovar nem depois do Reverter dessa entrada do histórico.
- A entrada de `layers/v1/pending` ganha `v: 2`. `getPending` já devolve uma entrada sem `v` sem as mudanças em `.css` e com a contagem delas para o aviso, então nenhum caminho as grava de novo, porque podem apontar a regra errada; as requisições ficam. Nos outros layouts, Salvar as pula com o motivo "salva por versão anterior".
- `layers/v1/pending` é dado de fora. `ord` precisa ser inteiro ≥ 0 ou `null`, `important` booleano, e `conds` só `media` ou `supports`, sem `{`, `}` nem `;` no texto. Fora disso, a entrada cai, como hoje. O seletor de regra nova é salvo (`scopedSel`, como hoje), porque Salvar grava também layouts que não estão montados. Ele só é aceito se o css-tree o ler como um único seletor (sem vírgula que faça lista), sem erro nem trecho cru (`Raw`), e sem `{`, `}`, `;` ou `/*`. A barra `\` é aceita quando passa por essa leitura: escapes válidos aparecem em nomes como `.md\:flex`, e uma mudança recusada derruba todas as mudanças salvas do layout.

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

> As-built: see D9.

| O que | Como |
|---|---|
| Caso `.eg` | `e2e/origin-rule.spec.js`, que hoje falha, passa |
| Mesma regra que o DevTools | 200 elementos de `student-dashboard`, `axai` e `plain-admin`: a vencedora de cada propriedade é igual à calculada sobre `CSS.getMatchedStylesForNode` na página do projeto aberta direto, sem o escopo do Layers |
| Especificidade, camadas, `!important`, aninhamento, atalhos | Unit no core |
| Dois blocos com o mesmo seletor na mesma linha; lista de seletores; `@media` ativo | Unit de `patchCssAll` e E2E que grava |
| Segunda edição depois de Aprovar ou Reverter, sem recarregar | E2E com o seletor repetido no arquivo, para que a escolha de hoje erre |
| "Todos iguais" e "Só este" | E2E: depois de gravar e recarregar, muda exatamente quem a prévia mostrou, e mais ninguém |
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
| R1 | Parte das regras de `html` e `body` vai para o host, que não é nó da árvore | Regra que só casa com o host não é atribuída a ninguém. Desde a [S12.16](2026-12-30-s12-16-real-body-design.md) nenhuma vai para o host: as de `body` são do L0 quando ele é o `<body>`; as de `html`, de ninguém |
| R2 | O texto escopado difere do original (URL remota removida, `@font-face` retirado) | `ord` e linha vêm sempre do texto original; só o `match` é escopado |
| R3 | `body` e `html` viram classe na prévia: `body .x` ganha a força de uma classe a mais que no navegador | A resolução usa o seletor original e grava no lugar certo; só a prévia pode diferir. Não ocorre nas fixtures. **Resolvido na [S12.16](2026-12-30-s12-16-real-body-design.md).** |
| R4 | "Todos iguais" alcança mais elementos que hoje | É o que a regra já fazia no arquivo; a prévia passa a mostrar |
| R5 | A prévia escreve sem `!important`, então não cobre uma vencedora que o tenha: o arquivo muda e a tela não | Como hoje. Fica como limite até a S12.2 |
| R6 | No seletor curto (`pai > x:nth-child(k)`), `:nth-child` é contado no mock sem `script`, `link` e `template`; se o projeto os tiver no meio dos irmãos, o índice muda. O caminho completo usa `:nth-of-type` e não sofre disso | Já existe hoje. Fica como limite, citado na ajuda da S12.4 |
| R7 | Regra aninhada em pai com seletor recusado: o navegador descarta as duas, a resolução pode aceitar a filha | Raro. Fica como limite |
| R8 | Com a raiz do mock como L0, `body .x` não casa com a própria raiz, e `:nth-child` do autor na raiz conta um a mais por causa do `<style>` | Já existe hoje e não muda o que o Layers grava. **Resolvido na [S12.16](2026-12-30-s12-16-real-body-design.md).** |

## Limites aceitos

Encontrados na implementação e nas revisões; nenhum grava fora da pasta conectada.

| Área | Limite |
|---|---|
| Prévia | Regra aninhada combinada com `html`, `body` ou `:root` (`.card { html.dark & {} }`) não é pintada. **Resolvido na [S12.16](2026-12-30-s12-16-real-body-design.md).** |
| Prévia e origem | `html:not(.a .b)` e `html:not(:has(.m))` viram um `:host(...)` inválido: o bloco cai nas duas. **Resolvido na [S12.16](2026-12-30-s12-16-real-body-design.md).** |
| Origem | Sem invólucro (`body` com um filho só), `body { > div {} }` aninhado não alcança a raiz. **Resolvido na [S12.16](2026-12-30-s12-16-real-body-design.md).** |
| Origem | Uma camada citada primeiro dentro de um `@media` ou `@supports` inativo, ou de uma folha com `media` inativo, já conta para a ordem das camadas |
| Origem | Propriedades lógicas são tratadas como numa página horizontal da esquerda para a direita; escrita vertical ou RTL pode apontar a regra errada |
| Origem | `@media` é avaliada na janela do Layers, não no tamanho do palco |
| Edição sem efeito (a S12.2 recusa) | `.a{padding:1px !important}` editado em `padding-top` |
| Edição com efeito parcial | `.a{padding:1px;padding-top:2px}` editado como `padding`: direita, baixo e esquerda mudam; o topo continua em `2px` |
| Atalho em "Todos iguais" | `.card{padding:16px}` e `.card.featured{padding-top:0}`, com `padding` editado: a prévia muda 2 cards, e o arquivo muda também três lados do terceiro |
| Edição sem efeito | Uma regra escrita à mão, reaproveitada por "Só este", pode vir antes da vencedora de mesma força |
| Tela | O cabeçalho de um nó sem regra própria mostra a regra herdada |
| Arquivo quebrado | Um `}` solto no topo pode ser lido de forma diferente entre leituras e deslocar `ord` |

> [!DECISION] regra-universal
> **Decidido pelo dono em 2026-12-25: Opção A.**
> `*{margin:0}` é comum. Se a pessoa edita a margem de um elemento e só `*` a declara, gravar na regra que vence mudaria a página inteira.
> - **Opção A (recomendada)**: gravar na regra própria do elemento, a mais forte que vença. A spec geral ganha essa exceção.
> - **Opção B**: gravar em `*`, literalmente como a spec geral diz.

> [!DECISION] sem-regra-propria
> **Decidido pelo dono em 2026-12-25: Opção A.**
> Em `student-dashboard`, 25 dos 151 elementos só casam com `*`. Hoje a edição deles cai na regra do ancestral, o mesmo erro do `.eg`.
> - **Opção A (recomendada)**: criar no fim do arquivo uma regra só para aquele elemento, como "Só este" já faz.
> - **Opção B**: manter a gravação no ancestral; a S12.2 recusa quando não houver efeito.

> [!DECISION] forca-do-asterisco
> **Decidido pelo dono em 2026-12-25: Opção A.**
> Corrigir a força do `*` muda a aparência da prévia de projetos que usam `*`: ela fica igual à do navegador.
> - **Opção A (recomendada)**: corrigir nesta folha. Sem isso, a regra apontada e o que a tela mostra divergem nesses elementos.
> - **Opção B**: deixar para uma folha própria. A origem fica certa para o arquivo, mas a prévia continua diferente.

## As-built deviations

O corpo da spec já foi corrigido durante a implementação; a tabela registra o que mudou em relação ao texto aprovado em 2026-12-25.

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| D1 | §4 | Caminho completo de "Só este" com `:nth-child` | `tag:nth-of-type(k)`: as tags que o loader retira não mudam a contagem | spec-error | review | `65ee986` |
| D2 | §4 | Botões de escopo só pelo grupo da regra padrão | Aparecem também quando outro bloco próprio e ativo do nó casa com outro elemento | spec-error | review | `65ee986` |
| D3 | §4 | Sem declaração, vale a regra própria mais forte de qualquer folha | Só entre as que estão num `.css`; o `<style>` do mock nunca é gravado. A regra mostrada também prefere um `.css` | review-finding | review | `78158c0` |
| D4 | §4 | Nada sobre ajustes pendentes que se cruzam | A prévia mostra o que vence no arquivo, não o último editado; "Todos iguais" não descarta um "Só este" | review-finding | review | `94e94c9`, `508d0e7` |
| D5 | §5 | Nada sobre `.css` mudado fora do Layers na sessão | Rascunho, Aprovar, diff e exportação recusam o arquivo; as mudanças ficam na lista | review-finding | review | `19267de` |
| D6 | §5 | Rascunho editado à mão sem regra própria | Detectado pelo texto exato; as mudanças e os passos de desfazer presos àquele arquivo caem, com aviso | review-finding | review | `19267de` |
| D7 | §5 | Aprovar sem gravar nada mostrava sucesso (limite antigo) | Fica no rascunho, sem histórico, com aviso | review-finding | review | `d274b28` |
| D8 | §5 | Reverter engolia falha de gravação (comportamento antigo) | A entrada fica no histórico, com aviso | review-finding | review | `d274b28` |
| D9 | Verificação | Fotografia da árvore lida com a contagem de nós estável | Espera também a altura do palco ficar 2 s sem mudar | review-finding | review | `1674b8b` |

## Pendências (S12.13)

Dezesseis itens nesta tabela e, abaixo, a rerrevisão de 2026-12-30, cujos graves vêm primeiro. Nenhum dos dezesseis danifica o arquivo original; entre eles, o 1 e o 2 vêm antes, porque o arquivo gravado difere da tela ou uma edição se perde.

| # | Pendência | Efeito |
|---|---|---|
| 1 | Salvar vários layouts junta as mudanças em outra ordem (`mergeLayoutChanges`): `margin-top` 5px e depois `margin` 4px nos dois | Desde a S12.2 a mudança é recusada com o motivo, em vez de gravada diferente da tela; falta gravar na ordem certa |
| 2 | Uma edição recusada dentro de um dc que foi gravado por outras edições sai da lista | Edição perdida, só com uma linha no log |
| 3 | Aprovar `margin-top`, editar `margin` e desfazer, reverter ou voltar a aprovação (`fromInline` guarda um valor por propriedade) | Prévia errada até recarregar; o arquivo fica certo. `develop` faz igual |
| 4 | Depois de um Aprovar parcial, o nó editado fica no grupo mesmo que a regra gravada vença ali | Prévia errada até recarregar |
| 5 | O log de outro layout diz "não aplicadas" quando só a parte do mock ficou de fora | Mensagem enganosa; o contador do layout também erra |
| 6 | O grupo de uma mudança pendente não é recontado quando a janela cruza um `@media` | Prévia errada até a próxima gravação |
| 7 | A nota da aba Elementos conta os nós da lista, não os que a edição pinta | Número errado na nota |
| 8 | Reverter depois de recarregar a página deixa o palco no valor aprovado | Prévia errada até recarregar; o arquivo fica certo |
| 9 | "Todos iguais" e "Só este" no mesmo elemento: ele mantém o valor próprio, ou a edição atinge só a regra dele, sem aviso | Decisão do dono: avisar, substituir ou manter |
| 10 | A carga ficou mais lenta: `plain-admin` de 859 para 1143 ms, `ecommerce-jsx` de 647 para 763 ms | Medir a parte de cada etapa antes de mexer |
| 11 | A branch `docs/261225-0-s12-light-table-redesign` continua no GitHub: a exclusão pela sessão na nuvem devolveu HTTP 403 | Apagar pela página do GitHub ou pela máquina do dono |
| 12 | S12.2: o nome da cópia no histórico é conferido arquivo a arquivo, não antes da primeira gravação | Se o nome do segundo não puder ser conferido, o primeiro já foi gravado; o segundo é recusado, sem perda |
| 13 | S12.2: depois de reverter a aprovação mais nova de um arquivo, a lista mostra o nome da cópia dela na linha da mais antiga | Nome errado na tela; o Reverter lê a cópia certa |
| 14 | S12.2: `.design-history/` apagado por fora e novo Aprovar no mesmo minuto | Gravação recusada até o minuto virar ou até recarregar |
| 15 | S12.2: depois de reverter a aprovação mais nova de um arquivo, a mais antiga não pode ser revertida, porque a data mudou | Nada é gravado; o texto original fica em `.design-history/` |
| 16 | S12.2: Reverter depois de zerar a interface, sem pasta conectada, tira a entrada do histórico sem gravar | O texto antigo fica em `.design-history/` |

### Rerrevisão de 2026-12-30

Revisão integral de `develop` em `225f4f9` (S12.1, S12.2, S12.4a e S12.4b). Ficam 8 graves e 20 menores, conferidos no código depois do merge das S12.14 e S12.15. Fechados: na S12.2a, o bloqueante e os três graves da S12.2 e o menor do manifesto do Exportar; na S12.15, o G2 (folha com `media` ou alternativa) e o G6 (elemento sem tamanho fora da conta); na S12.4c, o G14 (Plano arrastado até 0 perdia a distância); na [S12.16](2026-12-30-s12-16-real-body-design.md), os graves G1, G10 e G13 e o menor M2, na tabela "Fechados na S12.16", depois da tabela dos abertos. Os 8 graves entram antes da S12.4d, assim como os menores de estado forçado. "a definir": o relatório não dá motivo para uma fatia. A origem é o relatório e o número do achado nele.

| # | Origem | Arquivo · onde | Efeito para o usuário | Antes de |
|---|---|---|---|---|
| G3 | S12.1 #3 | `index.html` · `buildProjectFromHtml` | `<style>` fica sempre depois das folhas ligadas: o palco mostra o valor errado, e o Aprovar não grava uma edição válida ("a fonte não é .css") | S12.4d |
| G4 | S12.1 #4 | `lib/layers-core.js` · `writeEdit`, `declarationIn`, `wouldWin` | Propriedade longa trocada no lugar quando um atalho posterior do mesmo bloco a cobre: valor perdido sem aviso, ou recusada para sempre com `NO_EFFECT` depois de uma gravação do próprio Layers | S12.4d |
| G5 | S12.1 #5 | `index.html` · `soloSelector`, `proveSet`, `alsoAffects` | "Só este" muda em silêncio outros layouts que usam a mesma folha | S12.4d |
| G7 | S12.1 #7 | `index.html` · `applyCodeText` | Na caixa de código, declaração de regra aninhada é gravada na regra pai | S12.4d |
| G8 | S12.1 #8 | `index.html` · `paint`, `repaint` | A prévia não mostra a edição de propriedade cuja vencedora tem `!important`, nem depois do Aprovar; é o R5 acima, agora mais grave | S12.4d |
| G9 | S12.4a #1 | `index.html` · `setForce`, `scanRoot` | Com transição CSS, o palco não mostra o estado forçado e, ao soltar, o mostra como se fosse o normal; o `from` pode ficar no meio da transição | S12.4d |
| G11 | S12.4a #3 | `index.html` · `shown` | Mudança pendente de um estado esconde a regra do autor de outro estado | S12.4d |
| G12 | S12.4a #4 | `index.html` · `probeOne`, `alsoAffects` | O aviso "também afeta" nunca aparece para regra de estado | S12.4d |
| M1 | S12.1 #9 | `index.html` · `applyCodeText` | Valor com `!important` editado na caixa de código é descartado sem mensagem, e o texto digitado se perde | a definir |
| M3 | S12.1 #11 | `e2e/origin-devtools.spec.js` | A prova "mesma regra do DevTools" não pega G3, nem pegaria a volta do G1 (fechado na S12.16, com teste próprio; o `media` ganhou o dele na S12.15): as fixtures amostradas não têm `<style>`, `@layer` nem atributos no `<body>` | a definir |
| M4 | S12.1 #12 | spec geral da S12, C6 | A resposta ao pedido nomeia a regra por arquivo, seletor, linha e `media`, que se repetem em CSS minificado: pode apontar mais de um bloco | S12.7 |
| M5 | S12.1 #13 | spec geral da S12, C2 | Não diz quais layouts são provados; é a lacuna de onde vem o G5 | a definir |
| M6 | S12.1 #14 | spec geral da S12, C4 | Choque entre grupos é só "a mesma propriedade": `padding` contra `padding-top` fica de fora | S12.5 |
| M7 | S12.1 #15 | spec geral da S12, C1; `index.html` · `groupOf` | "Contados à parte" não foi entregue: desde a S12.15 os elementos sem tamanho entram no total, sem dizer quantos estão escondidos | a definir |
| M8 | S12.1 #16 | spec geral da S12, ordem e C7 | A S12.13 não tem lugar na ordem; a C7 vai ativar `@container` sem nome, que a C1 trata como inativo, e a regra mostrada não será a que vale | S12.10 (o `@container`); a ordem, a definir |
| M9 | S12.2 (5º achado) | `index.html` · `CSS_FILE` e os `/\.css$/` | Edição em `STYLE.CSS` é descartada: o arquivo não muda, a lista esvazia e o histórico registra a mudança | a definir |
| M10 | S12.2 (7º achado) | `index.html` · `proveSet`; `lib/layers-core.js` · `settleProof` | A prova trava a página por um tempo que cresce com o número de recusas | a definir |
| M11 | S12.4a #5 | `index.html` · `mesaSession` | O foco do Espalhar de um layout passa para outro (o ramo explodido foi fechado na S12.15) | a definir |
| M12 | S12.4a #6 | `index.html` · `shown`, `beatenByState` | Com estado forçado, mudança normal pendente aparece errada (atalho com um lado vencido; descendente do elemento forçado) | S12.4d |
| M13 | S12.4a #7 | `index.html` · `reqStyles`, `addRequest` | A requisição não diz que o valor pertence a um estado | S12.4d |
| M14 | S12.4a #8 | `index.html` · `apartWhenForced` | Uma rodada de prova por elemento com regra como `.s:hover ~ .s`, numa só tarefa: a página trava | S12.4d |
| M15 | S12.4a #9 | `index.html` · `markNegated`, `matchedMarked` | "Os N iguais" perde elementos com `:nth-child(… of …:hover)` | S12.4d |
| M16 | S12.4b #3 | `index.html` · `closeProject` | Fechar um projeto de fixture (`?layers=`) apaga da sessão o último projeto de pasta e a câmera | a definir |
| M17 | S12.4b #4 | `index.html` · `loadRepo` | Resposta lenta do GitHub substitui o que foi aberto depois, ou abre um projeto depois do Fechar; o diálogo não mostra que está carregando | a definir |
| M18 | S12.4b #5 | `index.html` · `loadProject` | Se a carga lança erro (ex.: `layers.json` com `null`), a Mesa fica vazia, sem cartão e sem como tentar de novo; com o projeto aberto, o R falha calado, a página antiga fica e as mudanças novas deixam de ser guardadas | a definir |
| M19 | S12.4b #6 | `index.html` · `askClose` | Fechar durante uma troca de layout avisa de uma perda que não acontece | a definir |
| M20 | S12.4b #7 | `index.html` · painel Câmera da Mesa | Com texto em 125% ou mais, o painel corta os botões de ângulo | a definir |
| M21 | S12.4b #8 | `index.html` · lista de projetos da Mesa | Fixar um projeto pelo teclado leva o foco ao fixador de outro | a definir |

Fechados na S12.16, com o teste que prova cada um (`e2e/page-fidelity.spec.js`; o código anterior à S12.16 falha nos de G1, G10 e G13, e o palco sem a base da S12.16, nos de M2):

| # | Origem | O que era | Teste |
|---|---|---|---|
| G1 | S12.1 #1 | Atributos do `<body>` se perdiam, e a edição ia para a regra que perde no navegador | `Edit_BodyAttributesRuleWins_TargetsItAndIsProven` (prévia, origem e prova; filho único e vários), `Stage_BodyClassAndPadding_StayOnBody` |
| G10 | S12.4a #2 | `body` e `html` tinham força de classe na prévia e na prova | `Proof_StateRuleOfThePageTag_HasTheStrengthOfATag` (`body` e `html`: a edição que funciona passa e a sem efeito é recusada), `Edit_HtmlBodyRuleWins_TargetsIt` |
| G13 | S12.4b #1 | Trocar de tema deixava os planos com as cores do tema anterior | `Theme_Change_KeepsThePageColors` (as duas telas): num projeto que não usa variável do editor, as cores lidas da página são as mesmas nos dois temas. Limite: um `var(--x)` que só o editor define ainda muda com o tema, e o plano guarda a cor antiga até a próxima leitura ("Variáveis do editor", [§ Limites](2026-12-30-s12-16-real-body-design.md#limites)) |
| M2 | S12.1 #10 | O mock herdava cor, fonte e tamanho de texto do Layers | `Stage_EveryFixture_MatchesTheRealPage`: os valores calculados, `color`, `font-family` e `font-size` incluídos, iguais aos da página, com o `rem` isolado no teste. No app, texto em `rem` ainda segue os 13px do editor ("rem" e "Variáveis do editor", [§ Limites](2026-12-30-s12-16-real-body-design.md#limites)) |

Achados sem gravidade nos relatórios, três da S12.2a e três da S12.4c, fora da conta acima:

| # | Origem | Arquivo · onde | Efeito para o usuário | Antes de |
|---|---|---|---|---|
| X1 | S12.4a, fora da fatia | `index.html` · `scanSoon`, `scan` | Com transição CSS, uma edição comum na tela atual deixa o plano com um valor do meio da transição; mesma causa do G9 | S12.4d |
| X2 | S12.4a, fora da fatia | `index.html` · `soloSelector` | "Só este" numa regra normal pode usar o seletor curto de outra (`:not(:hover)`), e a mudança deixa de valer com o mouse em cima | a definir |
| X3 | S12.2a | `index.html` · `regroup`, em `refreshOrigin` | Um valor aprovado pode sair do palco até recarregar: folha `.a { padding: 1px; padding-top: 2px; }`, plano com `paddingLeft: 9px` como "Só este" em `#a`, depois `padding: 4px` em `#b` como "Todos" com o plano aberto. O arquivo fica certo | a definir |
| X4 | S12.2a | `index.html` · diálogos da tela atual | Abrir Salvar, Exportar ou uma confirmação não leva o foco ao diálogo: ele fica no `body`, e um leitor de tela não anuncia o que abriu. A página atrás está inerte, e o Tab entra no diálogo | a definir |
| X5 | S12.2a | `index.html` · `repaint`, em `promoteDrafts` | Uma mudança reordenada com o plano aberto fica pendente, mas o palco mostra o valor do arquivo até o `refreshPendingHash` repintar: sem `padding` na folha, `paddingTop: 8px` e `padding: 4px` no plano, depois `paddingTop: 8px` de novo, e o topo aparece com 4px. Se a releitura depois da gravação falhar, fica assim até recarregar. O arquivo e a lista ficam certos | a definir |
| X6 | S12.4c | `index.html` · `setPlane` | Na Mesa, com o Plano levado a 0 num layout, outro layout separado abre com os planos quase juntos (8 px), embora a distância guardada seja outra. Mexer no controle, escolher um ângulo ou separar um ramo resolve | S12.4d |
| X7 | S12.4c | `index.html` · `keepList` | Na Mesa, recarregar com o foco num resultado da busca por valor leva o foco ao campo: apertar R de novo digita na busca | a definir |
| X8 | S12.4c | `index.html` · `unloadProject` | Na Mesa, se recarregar falha com o menu do elemento aberto, o menu some e o foco cai no `body` | a definir |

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
