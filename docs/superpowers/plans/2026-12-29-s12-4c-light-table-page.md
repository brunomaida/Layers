---
title: "S12.4c — Níveis, Árvore, Regras e esqueleto na Mesa: plano de implementação"
type: plan
solution: Layers
status: draft
created: 2026-12-29
---

# S12.4c · Níveis, Árvore, Regras e esqueleto na Mesa: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** em `?ui=mesa`, achar qualquer elemento da página por nível, árvore, regra, texto ou valor, alcançar o que está coberto em até dois cliques, tirar da frente o que cobre e ler a página como esqueleto com papéis.

**Architecture:** rampas, papéis e casamento de valor são funções puras em `lib/layers-core.js`. No `index.html`, a montagem das linhas da árvore e das regras sai de `atualVals()` para métodos lidos pelas duas telas; a Mesa ganha a lista única da coluna esquerda, o menu do botão direito e o esqueleto. `scene()` recebe cinco entradas novas, todas neutras na tela atual. Loader, gravação, prova e desfazer não mudam.

**Tech Stack:** JS puro (core em ES5), React 18 UMD via `support.js`, Vitest, Playwright.

**Spec:** [2026-12-28-s12-4-light-table-screen-design.md](../specs/2026-12-28-s12-4-light-table-screen-design.md), fatia S12.4c

## Context

- **Reuses:** `scan`, `select`, `isolate`, `frame`, `revealInTree`, `treeSync`, `treeFocus`, `observeTree`; `treeWindow`, `treeSlots`; `codeFor`, `codeRow`, `applyCode`, `loadRule`, `loadFile`; `ruleKey`, `ruleOrd`, `shownOf`, `defaultGroup`; `explodeHere`, `collapseHere`, `branchInfo`, `branchOf`; `onStageCtx`, `openCtx`, `closeCtx`, `ctxRef`, `rdown`; `hitsOf`, `envOf`, `resolveProp`; `setMesa`, `mesaPrefs`, `contrast`, `planeDepth`; `openMesa`, `controls`, `textContrast`, `lowContrast`, `act`, `edit`, `planePoint`, `rightClick`.
- **ADRs:** 2026-12-25 (Mesa de luz atrás de uma chave), 2026-12-05 (JS puro). Nenhuma nova.
- **Out of scope:** painel de propriedades e seletor de estado (S12.4d); Medir, Caixa, Usar a página, menu ⋯, Lado a lado, Cobertura e Atalhos (S12.4e); Pedir ao Claude (S12.7); níveis no trilho da coluna recolhida; três abas do celular.

## Decisões deste plano

| Tema | Decisão | Por quê |
|---|---|---|
| Uma lista só | Níveis, Árvore e Regras usam a mesma caixa rolável, com linhas de 26 px (as de nível, 33, como no quadro) e a janela de linhas de hoje. O nível aberto mostra **todos** os elementos dele, como linhas dessa lista | O quadro usa uma caixa rolável dentro da outra e lista só os irmãos, embora o número ao lado conte todos. O `traval` tem 115 elementos num nível |
| Papel da lista | `role="list"` e botões, sem `role="tree"` | `tree` promete navegação por setas, que nem a tela atual tem |
| Busca no nível | Digitar com Níveis escolhido mostra a Árvore; em Regras, a busca fica em Regras. A preferência não muda; limpar volta a Níveis. O botão aceso é o da lista à vista, e clicar em Níveis limpa a busca | Níveis não tem onde mostrar um achado |
| Escopo do esconder | O elemento **e o que está dentro dele**, só no palco. A raiz não pode ser escondida | Esconder o cartão e deixar o texto flutuando não descobre nada |
| Duração do esconder | Até trocar de layout, recarregar ou fechar o projeto. Não vai para sessão nem para desfazer | É estado de olhar, não de trabalho; o aviso no palco tem Mostrar tudo |
| Identidade do escondido | Pelo elemento do DOM, não pelo id | O id é posicional e passa a apontar outro elemento depois de um `scan` |
| `rem` no palco | Vale `getComputedStyle(document.documentElement).fontSize`, lido na hora (13 px hoje), e não 16, nem o corpo de `mockRoot`, nem o `html{font-size}` do projeto | É o que o navegador calcula ali. No `student-dashboard`, `2rem` é 26 px |
| Valor escrito | `resolveProp` nas 18 propriedades de cada elemento, sem varredura prévia | Medido em protótipo, cinco vezes por projeto: 14 a 28 ms, com 106 a 414 elementos |
| Cor por nome | `red` procura só texto | Como valor, qualquer palavra que é cor viraria busca de cor |
| Opções do esqueleto com a coluna recolhida | Só o botão e a tecla K; as opções voltam ao abrir a coluna | O quadro tem um segundo painel solto, para o mesmo conteúdo |
| Itens do menu fora | Medir, Ver margem e Pedir ao Claude ficam para as fatias deles | A Mesa não mostra botão sem função |
| Cores das camadas | `Alternada` repete depois do oitavo nível; `Espectro` e `Azul` interpolam | Interpolar cores alternadas gera tons parecidos, o contrário do que ela promete |

> [!DECISION] mock-esconder
> Aprovar este plano aprova os quatro quadros novos do canvas: [Esconder o que cobre](https://claude.ai/artifact/TMb683EkXdmuLXLHqCvcLm#artboard-PaginaEsconder), [Elementos escondidos](https://claude.ai/artifact/TMb683EkXdmuLXLHqCvcLm#artboard-PaginaEscondidos), [Busca por valor](https://claude.ai/artifact/TMb683EkXdmuLXLHqCvcLm#artboard-PaginaValor) e [Esqueleto com papéis](https://claude.ai/artifact/TMb683EkXdmuLXLHqCvcLm#artboard-PaginaEsqueleto). O dono aprovou em 2026-12-29.

## Global Constraints

- Branch: `feature/261229-0-s12-4c-light-table-page`.
- `support.js` não é editado. `lib/layers-core.js` continua ES5 e sem DOM.
- Sem `ui=mesa`, o DOM do app é igual ao de referência (`Atual_SemUi_DomIgual`).
- Nenhuma requisição externa no carregamento; `<style>` do helmet só com `@font-face`, `@keyframes` e resets. Regras da Mesa ali começam por `[data-ui="mesa"]` e só tratam foco, `:disabled` e placeholder.
- Medidas, espaços e textos: os quadros `Main`, `Regras`, `Esqueleto` e `Pagina*` em `docs/design/s12-light-table/boards/`. Onde o quadro e este plano divergem, vale o plano.
- A Mesa lê cor só por variável: mesa `--bg0`, painel `--bg1`, campo `--bg2`, tinta `--fg0`, sub `--fg3`, linha `--line1`, seleção `--sel`, texto na seleção `--onSel`. Exceção: as cores das camadas, de `rampColor`.
- Sobre a cor mesa, texto só em tinta. Texto nunca perde opacidade: para apagar uma linha, só a amostra de cor muda.
- Controle é elemento nativo ou com papel, com nome acessível, foco visível de 2 px e alvo de 24 px. Tamanho de texto em `calc(Npx*var(--fs))`.
- Linha que repete dado do projeto leva `data-row` e fica fora da contagem: elementos, níveis, regras e as camadas sob o cursor.
- A Mesa grava só `mesa` em `layers/v1/ui`; `treeTab`, `treeMode`, `layerFocus`, `focusStr`, `othersOp`, `wire` e `wireAlpha` são da tela atual, e a Mesa nem lê nem muda.
- O contêiner da Mesa continua com só dois filhos, a raiz `data-ui="mesa"` e o host. O palco mantém `aria-label="Página"`, único na tela.
- Setas, Enter, Espaço e Esc tratados por menu, lista ou campo não chegam ao `onKey` da janela.
- `index.html` é editado por âncora única, com a contagem conferida.
- Testes: `Metodo_Cenario_Esperado`; os da Mesa em `e2e/mesa.spec.js`. Comentários e commits em EN, sem atribuição a IA. `npm test` verde em cada commit.
- Toda task de tela abre o app no Chromium e confere a captura ao lado do quadro antes do commit. Os quadros não abrem do repositório: quem coordena passa a captura do quadro no despacho.
- E2E: `npx playwright test <arquivo> --project=chromium --trace off`; execuções em paralelo com `--output` próprio. `perf.spec.js` roda sozinho.

## Review Focus

| Entrada | Comportamento esperado | Task |
|---|---|---|
| Tela atual com o foco de camada desligado, depois a Mesa | Pousar num nível destaca na Mesa; a tela atual continua com o foco desligado | 2 |
| Busca aberta e a página muda (`scan`) | Os achados por valor são refeitos, e nenhum id antigo fica marcado | 4 |
| Botão direito, arrastar mais de 3 px e soltar, com `contextmenu` no fim (Windows ou eventos despachados) | Nenhum menu | 5 |
| Ramo separado na Mesa e a tela atual reaberta | O mesmo ramo, e a câmera da Mesa | 5 |
| Esconder um elemento e um irmão anterior sumir do DOM | Continua escondido o mesmo elemento, e não o que herdou o id | 6 |
| Esconder o pai da seleção, com ele isolado | A seleção sobe para o primeiro visível e o isolamento acaba | 6 |
| Esqueleto ligado durante a órbita | Os contornos giram junto com os planos | 7 |

## Design: Architecture & Flows

```
 lib/layers-core.js (puro)             index.html
 ┌───────────────────────────┐   ┌──────────────────────────────────────────┐
 │ LAYER_RAMPS, rampColor,   │──▶│ Níveis, Árvore, palco, esqueleto         │ T2-T7
 │ inkOn             [NOVO]  │   │                                          │
 │ mesaPrefs         [EDIT]  │──▶│ setMesa ─▶ state.mesa                    │ T2-T7
 │ treeWindow, treeSlots     │──▶│ listWindow [NOVO] ◀─ atualVals, mesaVals │ T3
 │                           │   │   ▲ treeLines, ruleLines [NOVO]          │ T3
 │ valueQuery, valueProps,   │──▶│ valueScan ─▶ state.valHits  (150 ms)     │ T4
 │ valueLabel        [NOVO]  │   │   getComputedStyle + resolveProp         │
 │ roleOf            [NOVO]  │──▶│ Bone ─▶ scene()                          │ T7
 └───────────────────────────┘   │                                          │
                                 │ scene() [EDIT] ◀─ hidden, hoverIds,      │ T2-T7
                                 │                   ramp, foco, bones      │
                                 │ contextmenu ─▶ layersAt ─▶ ctx.stack     │ T5
                                 └──────────────────────────────────────────┘
```

### Mockup: a coluna Página e o esqueleto

```
┌──────────────────┬────────────────────────────────────────────────────┐
│ Página 136     « │ [◌ 2 elementos escondidos · Mostrar tudo][Esqueleto]│ <-- NOVO
│ [Níveis|Árvore|R]│                                                    │ <-- NOVO
│ [Buscar… /     ] │   ┌ cabeçalho ───────────────────────┐             │ <-- NOVO
│ 16 achados       │   │ navegação                        │             │ <-- NOVO
│       ☑ Só achad.│   └──────────────────────────────────┘             │
│ ▾ ▰ .timetable   │   ┌ lista de 5 ──────────┐ ┌ .right ─┐             │ <-- NOVO
│   ▰ .eg      ◌   │   │ ╱╲  ╱╲  ╱╲  ╱╲  ╱╲   │ │         │             │
│     border-r:2rem│   └──────────────────────┘ └─────────┘             │
│                  │                                                    │
│ Página ─●─ Esq.  │                                                    │ <-- NOVO
│ ☑ Nomes ☑ Espaço │                                                    │
│ Plano ●── Separ. │ [✛]                                                │
│ A partir de .eg  │                                                    │ <-- NOVO
│   [Página toda]  │                                                    │
└──────────────────┴────────────────────────────────────────────────────┘
```

### Mockup: menu do botão direito

```
┌───────────────────────────────┐
│ Camadas sob o cursor          │ <-- NOVO, a da frente primeiro
│ ▰ h3            120 × 24      │
│ ▰ .eg           320 × 180     │
│ ▰ .subjects     900 × 180     │
├───────────────────────────────┤
│ Só este ramo     Duplo clique │ <-- NOVO
│ Só este nível                 │
│ Esconder                    H │
│ Separar a partir daqui        │
│ Selecionar o pai  Shift Enter │
│ Ver no esqueleto            K │
│ Código da regra               │
│ Copiar seletor                │
└───────────────────────────────┘
```

## Critical Files

| Arquivo | Papel |
|---|---|
| `lib/layers-core.js` | Rampas, papéis, busca por valor, preferências |
| `index.html` | `treeLines`, `ruleLines`, `listWindow`, `valueScan`, menu, esconder, `scene()`, raiz da Mesa |
| `test/mesa.test.js` | Unit |
| `e2e/mesa.spec.js`, `e2e/mesa-helpers.js`, `e2e/perf.spec.js` | E2E, helpers e orçamentos |
| `docs/s12-parity.md`, `docs/ARCHITECTURE.md`, `docs/LOCAL-SETUP.md`, `docs/RELEASE-CHECKLIST.md` | Docs |

### Task 1: Rampas, papéis, valores e preferências no core

**Files:**
- Modify: `lib/layers-core.js` (bloco Light Table)
- Test: `test/mesa.test.js`, `e2e/mesa.spec.js` (constante `DEFAULTS`)

**Interfaces:**
- Produces:
  - `LAYER_RAMPS`: objeto congelado `nome -> 8 cores '#RRGGBB'`;
  - `rampColor(ramp, depth, maxDepth) -> '#RRGGBB'`; `inkOn(hex) -> '#000000' | '#FFFFFF'`, a de maior `contrast`;
  - `valueQuery(text) -> null | { kind: 'color', css } | { kind: 'len', n, unit }`;
  - `valueProps(query, probe) -> string[]`, com `probe = { computed: {prop: string}, written: prop => string | null, hasText: boolean, rootPx: number, rgba: css => [r, g, b, a] | null }`; `computed` traz as 18 e também `border-top-width`; `rgba` devolve os quatro canais de 0 a 255; `hasText` é `!!n.text` do `scan`, o texto de um elemento sem filhos;
  - `valueLabel(props, text) -> string`; `VALUE_PROPS`: as 18 propriedades;
  - `roleOf(f) -> string`, com `f = { role, label, tag, name, text, w, h, painted, kids: [f] }`;
  - `MESA_DEFAULTS` ganha `ramp: 'Espectro', list: 'niveis', onlyHits: true, hl: 0, others: 13, bones: 82, boneNames: true, boneFree: true, boneGroups: false`; `MESA_RANGES` ganha `hl [0,100]`, `others [2,100]`, `bones [0,100]`.

| Rampa | Do nível 0 ao 7 |
|---|---|
| Espectro | `#2A3580 #2B529F #2776B4 #1F93AB #2BA486 #6DB458 #B7BB3E #ECB430` |
| Azul | `#152A52 #1D3D74 #285497 #386DB4 #5187C8 #70A2D7 #93BCE4 #B8D6F0` |
| Alternada | `#2A3580 #B4541F #1F7F95 #8A3F7E #2B8F5B #A88512 #2776B4 #7A4A2A` |

**`rampColor`:** com `maxDepth` até 7, a cor do índice. Acima, `Espectro` e `Azul` interpolam em RGB na posição `depth * 7 / maxDepth`; `Alternada` usa `depth % 8`.

**`valueQuery`:** cor é `#` com 3, 4, 6 ou 8 dígitos hexadecimais, ou `rgb()`, `rgba()`, `hsl()`, `hsla()`, `oklch()` fechados. Comprimento é número com sinal e decimais opcionais mais `px`, `rem`, `em` ou `%`. Zero, número sem unidade e o resto devolvem `null`.

**`valueProps`,** na ordem de `VALUE_PROPS`:

| Busca | Casa quando |
|---|---|
| Cor | `rgba(computed)` difere de `rgba(query)` em até 1 em cada um dos quatro canais. Alfa 0 nunca casa. `border-top-color` só com `border-top-width` calculado acima de 0 |
| `px` | O calculado em px é igual, com folga de 0,01, em todas, com `width` e `height` |
| `rem` | O escrito é o mesmo número com a mesma unidade; ou o calculado é `n * rootPx`, menos em `width` e `height` |
| `em`, `%` | Só o escrito |

`color`, `font-size`, `line-height` e `letter-spacing` são herdadas: só contam com `hasText`. As outras 14 são `background-color`, `border-top-color`, os quatro `padding-*`, os quatro `margin-*`, `border-top-left-radius`, `row-gap`, `width` e `height`.

**`valueLabel`:** `<propriedade>: <texto digitado>`. Os quatro lados viram `padding` ou `margin`; `border-top-left-radius`, `border-radius`; `border-top-color`, `border-color`; `row-gap`, `gap`. Os nomes repetidos depois dessa troca contam uma vez, e um lado sozinho mantém o nome dele. Mais de um nome: o primeiro e ` e mais N`.

**`roleOf`,** a primeira que casar:

1. `role` conhecido: `button` botão; `link` link; `img` imagem; `heading` título; `list` lista; `listitem` item; `navigation` navegação; `banner` cabeçalho; `contentinfo` rodapé; `main` conteúdo principal; `complementary` lateral; `form` e `search` formulário; `textbox`, `searchbox`, `combobox`, `checkbox`, `radio` e `slider` campo; `table` e `grid` tabela; `row` linha da tabela; `cell`, `gridcell` e `columnheader` célula; `dialog` diálogo; `separator` linha. Senão `label`, cortado em 24 caracteres; senão o próprio `role`. `none` e `presentation` contam como sem `role`, e um `label` só de espaços, como vazio.
2. Tag: `h1`–`h6` título; `ul ol dl` lista; `li dt dd` item; `button` botão; `a` link; `img svg canvas` imagem; `video` vídeo; `iframe` página embutida; `input select textarea` campo; `label` rótulo; `table` tabela; `thead tbody tfoot` parte da tabela; `tr` linha da tabela; `th td` célula; `nav` navegação; `header` cabeçalho; `footer` rodapé; `main` conteúdo principal; `form` formulário; `fieldset` grupo de campos; `aside` lateral; `section` seção; `article` artigo; `dialog` diálogo; `p` texto; `pre code` código; `figure` figura; `figcaption` legenda; `hr` linha.
3. Três ou mais filhos, todos com a mesma `tag` e o mesmo `name`: `lista de N`.
4. Sem filhos e com texto: `texto`.
5. `name` que não é só a tag: o próprio `name`.
6. Dois ou mais filhos: `grupo de N`. Um filho: `envolve ` e o papel dele.
7. Menor lado até 2 px: `linha`. `painted`: `forma`. Senão, `caixa`.

Quem chama monta `f` a partir do nó do `scan`: `role` e `label` são os atributos `role` e `aria-label` do elemento, ou `''`; `tag`, `name`, `text`, `w` e `h` são os do nó; `painted` é `hasBg || hasBorder || bgImg !== 'none'`; `kids` são os filhos presentes em `nodes`.

- [ ] **Step 1:** unit que falha.

```js
it.each(Object.keys(core.LAYER_RAMPS).flatMap((r) => [7, 10, 15].map((max) => [r, max])))('rampColor_%s_Max%i_TextoCom4e5', (ramp, max) => {
  for (let d = 0; d <= max; d++) {
    const c = core.rampColor(ramp, d, max);
    expect(c).toMatch(/^#[0-9A-F]{6}$/);
    expect(core.contrast(c, core.inkOn(c))).toBeGreaterThanOrEqual(4.5);
  }
});
it('rampColor_Pontas_NoPrimeiroENoUltimo', () => {
  expect([core.rampColor('Espectro', 0, 10), core.rampColor('Espectro', 10, 10)]).toEqual(['#2A3580', '#ECB430']);
  expect(core.rampColor('Alternada', 8, 10)).toBe('#2A3580');
});
it.each([
  ['#7380ec', { kind: 'color', css: '#7380ec' }], ['rgb(1, 2, 3)', { kind: 'color', css: 'rgb(1, 2, 3)' }],
  ['2rem', { kind: 'len', n: 2, unit: 'rem' }], ['-0.5EM', { kind: 'len', n: -0.5, unit: 'em' }],
  ['12', null], ['0px', null], ['red', null], ['#73', null], ['rgb(1,', null], ['main', null],
])('valueQuery_%s', (text, expected) => { expect(core.valueQuery(text)).toEqual(expected); });

const probe = (o) => ({ computed: {}, written: () => null, hasText: false, rootPx: 13, rgba: (css) => (css.match(/[\d.]+/g) || []).map(Number), ...o });
it('valueProps_RemCalculado_PelaRaizDoApp', () => {
  const p = probe({ computed: { 'border-top-left-radius': '26px', width: '26px' } });
  expect(core.valueProps(core.valueQuery('2rem'), p)).toEqual(['border-top-left-radius']);
});
it('valueProps_Escrito_AchaLargura', () => {
  const p = probe({ computed: { width: '26px' }, written: (k) => (k === 'width' ? '2.0rem' : null) });
  expect(core.valueProps(core.valueQuery('2rem'), p)).toEqual(['width']);
});
it('valueProps_Herdada_SoComTexto', () => {
  const computed = { 'font-size': '26px' };
  expect(core.valueProps(core.valueQuery('26px'), probe({ computed }))).toEqual([]);
  expect(core.valueProps(core.valueQuery('26px'), probe({ computed, hasText: true }))).toEqual(['font-size']);
});
it('valueLabel_QuatroLados_ViraUmNome', () => {
  expect(core.valueLabel(['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap'], '2rem')).toBe('padding: 2rem e mais 1');
});
const box = (o) => ({ role: '', label: '', tag: 'div', name: 'div', text: '', w: 10, h: 10, painted: false, kids: [], ...o });
it.each([
  [{ role: 'button', tag: 'div' }, 'botão'], [{ label: 'Fechar' }, 'Fechar'], [{ tag: 'nav' }, 'navegação'],
  [{ kids: [box({}), box({}), box({})] }, 'lista de 3'], [{ text: 'oi' }, 'texto'], [{ name: '.eg' }, '.eg'],
  [{ kids: [box({}), box({ tag: 'p' })] }, 'grupo de 2'], [{ kids: [box({ tag: 'img' })] }, 'envolve imagem'],
  [{ h: 1 }, 'linha'], [{ painted: true }, 'forma'], [{}, 'caixa'],
])('roleOf_%o_%s', (o, expected) => { expect(core.roleOf(box(o))).toBe(expected); });
```

- [ ] **Step 2:** rodar `npx vitest run test/mesa.test.js`: falha por `LAYER_RAMPS` indefinido.
- [ ] **Step 3:** implementar. `mesaPrefs` valida `ramp` por `LAYER_RAMPS` e `list` por `niveis`, `arvore`, `regras`, as duas com `dcHas` e antes do ramo que valida tema; `mesaPrefs_Invalido` ganha `{ ramp: 'toString' }` e `{ list: 'constructor' }`. Completar os testes de `mesaPrefs` e a `DEFAULTS` do E2E com as chaves novas.
- [ ] **Step 4:** `npm test` e `mesa.spec.js` verdes.
- [ ] **Step 5:** commit `feat(S12.4c): layer ramps, skeleton roles and value matching (S12.4c Task 1)`.

### Task 2: Níveis, foco e cores das camadas

**Files:**
- Modify: `index.html` (`scene`, `Plane`, `camVals`, `aparVals`, `mesaVals`, raiz da Mesa)
- Test: `e2e/mesa.spec.js`

**Interfaces:**
- Consumes: `rampColor`, preferências da Task 1.
- Produces:
  - `state.hoverIds: Set<string> | null`, `null` sempre na tela atual;
  - `sceneLook() -> { focus, hl, others, wire, wireAlpha, tint }`: na tela atual, `layerFocus`, `focusStr`, `othersOp`, `wire`, `wireAlpha` e `tint: null`; na Mesa, `true`, `mesa.hl`, `mesa.others`, `false`, `0` e `tint: string[]`, uma cor de `rampColor` por nível, refeita só quando `ramp` ou `maxDepth` muda;
  - `mesaList() -> 'niveis' | 'arvore' | 'regras'`, a lista à vista;
  - `levelLines() -> linhas`, `{ kind: 'level', id: 'n:' + d, d, name, count, open, solo }` e `{ kind: 'node', id, n }`.

- [ ] **Step 1:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_Nivel_SoloERealce` | Clicar na amostra de um nível liga `solo` nele, e de novo desliga. Pousar na linha põe `hoverLayer`, os planos dos outros níveis ficam com opacidade 0,13 vezes a deles e o quadro do nível aparece; sair desfaz. Com `layerFocus: false` gravado pela tela atual, tudo acima vale, e o valor gravado não muda |
| `Mesa_Nivel_AbreEListaTodos` | No `student-dashboard`, abrir um nível mostra tantas linhas de elemento quanto o número ao lado; clicar numa delas a seleciona. O nível da seleção e os dos ancestrais mostram o nome do elemento, o seguinte diz `N elementos dentro` e os demais, `Nível N` |
| `Mesa_Foco_DestaqueEOpacidade` | No painel Câmera e foco, Opacidade das demais em 60 muda a opacidade dos outros níveis para 0,6 e Destaque do nível em 100 aumenta o alfa da borda do quadro; os dois ficam em `mesa` e voltam ao recarregar; `focusStr` e `othersOp` gravados não mudam |
| `Mesa_CoresDasCamadas_TresRampas` | Com os planos separados, contorno do plano e amostra do nível têm a cor de `rampColor`. Trocar em Aparência muda os dois. Com a página plana, nenhum plano ganha contorno |

Dois testes mudam junto: `Mesa_LinhaDeDados_SoOndeVale` aceita também a lista da coluna Página, e `Mesa_Camera_AbreArrastaEFecha`, com o localizador `camPanel`, passa a procurar `Câmera e foco` no título do painel.

- [ ] **Step 2:** implementar.
  - `scene()` lê `sceneLook()`. `hoverIds`, quando existe, entra no lugar de `layerSet` e de `hL` na conta de `dim`, `op` e `z`; o quadro do nível só aparece com `hL`.
  - `Plane` ganha `lv`, a cor do nível ou `null`. Com `lv`, separação acima de 0, sem seleção, pouso ou realce: contorno de 1 px na cor e, sem fundo, texto, borda ou svg próprios, fundo na cor com alfa 0,25. `lv` é string, para o `React.memo` continuar valendo.
  - Níveis do mais fundo ao 0. Cada linha tem a amostra inclinada, `Mostrar só o nível N` com `aria-pressed`, e o botão que abre, com `aria-expanded`. O nível aberto é `state.levelOpen`, um por vez, e não é gravado.
  - Três botões com `aria-pressed`, Níveis, Árvore e Regras, gravam `mesa.list`. Até a Task 3, só Níveis aparece.
  - O painel Câmera passa a `Câmera e foco` no título e no `aria-label`; o botão continua `Câmera`. Entram os dois deslizadores.
  - Aparência ganha `Cores das camadas`, com quatro amostras por opção, no desenho dos grupos que já existem.
- [ ] **Step 3:** `mesa`, `appearance-defaults`, `layouts` e `npm test` verdes; `Orbit_Mesa_NoMaximo1p1DaAtual`, sozinho, verde; captura ao lado de `Main`.
- [ ] **Step 4:** commit `feat(S12.4c): levels, level focus and layer colors on the Light Table (S12.4c Task 2)`.

### Task 3: Árvore, Regras, busca por texto e código na linha

**Files:**
- Modify: `index.html` (`atualVals`, constantes `TREE_*`, `observeTree`, `mesaVals`, raiz da Mesa)
- Test: `e2e/mesa.spec.js`

**Interfaces:**
- Consumes: `mesaList`, `levelLines`, `hoverIds`.
- Produces:
  - `treeLines({ hit, filter }) -> { lines, hits, collapsible }`, com linhas `{ kind: 'node', id, n, kids, closed, hit: 'hit' | 'anc' | '', codeOpen }` e `{ kind: 'code', id, rule, one }`;
  - `ruleLines({ hit, fileHit, ruleHit, filter }) -> { lines, hits, ruleCount }`, com `file`, `rule`, `use` e `code`;
  - `hit(n)`, `fileHit(file)` e `ruleHit(rule)` devolvem booleano e vêm de quem chama;
  - `listWindow(rows, scale) -> { slots }`, que preenche `_treeAll`, `_treeH`, `_treeWinOn` e `_treeCodeN`;
  - `mesaHit(n) -> { text: boolean, value: string } | null`; nesta task, `value` é `''`.

- [ ] **Step 1:** extrair `treeLines`, `ruleLines` e `listWindow` de `atualVals()`, que passa a só dar cor e rótulo a cada linha. Nenhum valor muda: `Atual_SemUi_DomIgual`, `virtual-tree`, `tree-visual`, `tree-snapshot`, `context-menu` e `origin-rule` verdes **antes** de tocar na raiz da Mesa.
- [ ] **Step 2:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_Arvore_BuscaDestacaEFiltra` | Digitar parte do nome mostra `N achados`, só as linhas achadas e os ancestrais delas. Sem `Só os achados`, todas as linhas voltam, as achadas em negrito e com fundo de seleção. Texto que só existe no conteúdo de um elemento também acha. Limpar volta a Níveis, e `mesa.list` não mudou. Busca sem resultado diz `0 achados` e a lista fica vazia |
| `Mesa_Arvore_SelecionaIsolaEPousa` | Clique seleciona, pousar põe `hoverId`, duplo clique isola. Clicar num plano do palco com a Árvore à vista rola até a linha dele |
| `Mesa_Regras_UsosESelecao` | Arquivo, regra e usos com a contagem de `defaultGroup`. Pousar na regra põe os usos em `hoverIds` e apaga os outros planos; clicar abre e seleciona o primeiro uso, a não ser que a seleção já seja um deles; duplo clique isola |
| `Mesa_Codigo_NaLinhaAplica` | Com a pasta conectada (`openFolder` e `openMesaHere`), o código abre sob a linha na Árvore e em Regras, com o texto do arquivo; editar e Aplicar, ou Ctrl+Enter, cria a mudança; Descartar volta. Esc no campo só tira o foco: a seleção fica. Com um estado forçado, o campo é só leitura e mostra `FIXED_RULE` |
| `Mesa_Lista_RecolheEAbreTudo` | Em Árvore e em Regras, `Recolher tudo` deixa a raiz e os filhos, ou os arquivos; `Abrir tudo` mostra tudo |
| `Mesa_Lista_1500Nos_MontaPoucasLinhas` | Com a página de `virtual-tree.spec.js`, Árvore e o nível aberto montam menos de 120 linhas, e rolar até o fim mostra o último elemento |

- [ ] **Step 3:** implementar.
  - `TREE_ROW_H` passa a `UI === 'mesa' ? 26 : 22`. A instrução `const` inteira, com `TREE_PAD`, `TREE_OVERSCAN` e `TREE_SCROLL_STEP`, vai para logo depois da de `UI`: antes dela, a leitura de `UI` derruba as duas telas na carga. As três listas usam 26 px e a mesma caixa, com `treeScrollRef` e os manipuladores de rolagem e foco de hoje; a linha leva `data-row`, `data-node-id` ou `data-code-key`. Trocar de lista ou de busca zera a rolagem.
  - A assinatura de alturas em `observeTree` ganha `mesa.size` e a largura da coluna.
  - `revealInTree` roda com a Árvore à vista; em Níveis e Regras, só quando a linha existe em `_treeAll`.
  - Linha da Árvore: abrir, amostra do nível, nome, texto do elemento em sub e, no fim, o botão de código. Fora da família da seleção, a amostra fica a 0,45. Família é a seleção, os ancestrais e os descendentes.
  - Campo `Buscar elemento ou texto, tecla /`, do tipo `search`, com `state.treeQ`. Esc limpa o texto e, vazio, devolve o foco ao palco.
  - `Recolher tudo` só aparece em Árvore e Regras, sem busca.
- [ ] **Step 4:** `mesa`, `virtual-tree`, `tree-visual`, `tree-snapshot`, `context-menu`, `forced-state` e `npm test` verdes; captura ao lado de `Regras` e `PaginaValor`.
- [ ] **Step 5:** commit `feat(S12.4c): tree, rules, text search and inline code on the Light Table (S12.4c Task 3)`.

### Task 4: Busca por valor

**Files:**
- Modify: `index.html` (`componentDidUpdate`, `mesaHit`, linha da Árvore)
- Test: `e2e/mesa.spec.js`, `e2e/perf.spec.js`

**Interfaces:**
- Consumes: `valueQuery`, `valueProps`, `valueLabel`, `VALUE_PROPS`, `mesaHit`.
- Produces: `valueScan(query, text) -> Map<id, rótulo>`; `state.valHits: { q, nodes, map } | null`; `rgbaOf(css) -> [r, g, b, a] | null`, por um canvas de 1 px e com cache por texto.

- [ ] **Step 1:** E2E, com a janela de 1280 × 760.

| Teste | Asserção |
|---|---|
| `Mesa_BuscaPorValor_Comprimento` | `student-dashboard`, `2rem`: exatamente os 17 elementos `0.0.0.0` (`width` e `height` escritos), `0.0.1.0` a `0.0.1.4`, `0.0.3`, `0.1.0.0`, `0.1.1.1.0` a `0.1.1.1.4`, `0.1.1.2`, `0.1.1.2.2`, `0.1.2.0.1` e `0.1.2.1`; `.eg` mostra `border-radius: 2rem`, embora a regra diga `var(--card-border-radius)`. `26px` acha os mesmos 17, porque a imagem do logo também mede 26 px, e pode achar outros pela largura e pela altura |
| `Mesa_BuscaPorValor_Cor` | `#7380ec`, `rgb(115, 128, 236)` e a mesma cor em `hsl()`: exatamente `0.0.3.0`, `0.1.1.1.0.0` e `0.1.1.1.4.0`, com `background-color`. `#73` e `red` só procuram texto |
| `Mesa_BuscaPorValor_EsperaEAcompanha` | Dez teclas em 100 ms fazem uma varredura, e não dez. Com a busca aberta, mudar o fundo de um elemento para `#7380ec` pelo helper `edit` o inclui no resultado; remover do DOM um achado e chamar `scan()` o tira, sem erro. O `scan` não vem sozinho nesse caso: o observador só vê o tamanho da raiz |
| `Mesa_BuscaPorValor_Ate200ms` (`perf.spec.js`) | Na página de 1500 elementos de `Scan_1500Tags_UnderBudget`, a mediana de 5 chamadas de `valueScan` por `2rem`, com `hitsOf` já calculado, fica abaixo de 200 ms, e o número é registrado |

- [ ] **Step 2:** implementar. `componentDidUpdate`, só na Mesa, agenda a varredura 150 ms depois da última mudança de `treeQ`, e de novo quando `nodes` muda com a busca aberta. O resultado com `q` ou `nodes` diferentes dos atuais é ignorado. O valor escrito vem de `resolveProp(hitsOf(el), prop, envOf(el), authorInline)`: percorrendo as declarações do bloco vencedor da última para a primeira, com as `!important` antes, a que cobre a propriedade segundo `expandDecl`, que só devolve nomes. O valor dela sai do `scratchStyle`: `setProperty(nome, valor)` e `getPropertyValue(propriedade)`, com cache por `nome:valor:propriedade`. Com `var()`, o navegador devolve vazio, e vale só o calculado. Quando `resolveProp` diz `inline`, o valor vem de `el.style`. O texto continua sendo procurado junto. Em Regras, uma regra com um uso achado também conta. O temporizador cai ao desmontar.
- [ ] **Step 3:** `mesa` e `npm test` verdes; depois, sozinho, o teste de custo. Acima de 200 ms, parar e trazer a medida: não reduzir a lista de propriedades por conta própria.
- [ ] **Step 4:** commit `feat(S12.4c): search elements by color and length (S12.4c Task 4)`.

### Task 5: Menu do botão direito, ramo separado e teclas

**Files:**
- Modify: `index.html` (`onKey`, `onStageCtx`, `openCtx`, `fitCtx`, `setPlane`, `setAngle`, `mesaSession`, raiz da Mesa)
- Test: `e2e/mesa.spec.js`

**Interfaces:**
- Produces:
  - `layersAt(x, y) -> string[]`, os ids de `[data-plane]` em `document.elementsFromPoint`, na ordem do navegador, sem repetição;
  - `ctx.stack: string[]` na Mesa: `layersAt` quando vem do palco, a cadeia do elemento à raiz quando vem de uma linha;
  - `branchFrom(id)`, `branchClear()` e `branchMoved: boolean`;
  - `MESA_OWN_KEYS`: `'/'` busca, `k` esqueleto, `h` esconder, `Shift+Enter` pai. Cada tecla entra na task que faz a ação: aqui, `/` e `Shift+Enter`.

- [ ] **Step 1:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_Coberto_AteDoisCliques` | `student-dashboard`, `traval` e `vcard-portfolio`, página plana. Para **todo** elemento cujo plano tem os dois lados com 1 px ou mais na tela e o centro no palco, `layersAt` no centro contém o id dele. Em 10 elementos por projeto, espaçados pela lista e cobertos no próprio centro por outro plano: botão direito ali, um clique na camada e `selId` é ele |
| `Mesa_MenuDireito_ItensETeclado` | Seleciona o da frente e mostra as camadas da frente para trás. Foco no primeiro item; setas, Home e End andam; Esc fecha e devolve o foco ao palco, sem mudar a seleção. Pousar numa camada põe `hoverId`. Clicar nela seleciona e o menu fica, agora para ela. Clicar fora fecha |
| `Mesa_MenuDireito_NaoAbre` | No fundo do palco. Também depois de arrastar mais de 3 px com o botão direito: o teste despacha `mousedown` com `button: 2` e `contextmenu` 10 px adiante, sobre um plano; como controle, repete sem deslocamento e o menu abre. Com o mouse do Playwright, o caso só existe no Windows; no Linux e no macOS o `contextmenu` vem antes do arrasto, e o menu abre, como na tela atual |
| `Mesa_MenuDireito_CabeNaJanela` | Nos quatro cantos do palco e em 1024 × 500: o menu inteiro na janela, com rolagem própria quando é mais alto que ela |
| `Mesa_MenuDireito_Acoes` | Só este ramo isola; Só este nível liga `solo`; Selecionar o pai sobe um; Código da regra abre a Árvore com o código na linha; Copiar seletor põe na área de transferência o seletor da regra mostrada, ou o nome do elemento quando não há regra, e avisa. Na raiz, Selecionar o pai não aparece |
| `Mesa_SepararDaqui_SoORamo` | Na página plana: só o ramo ganha profundidade, a câmera gira para 3/4 e a faixa `A partir de <nome>` aparece. Plano mostra a distância do ramo e a muda; em 0, desfaz. Recolher até aqui junta os níveis seguintes, e o item vira Abrir as camadas daqui. Os quatro ângulos mantêm o ramo. Página toda separa todos os planos |
| `Mesa_MenuDireito_NaLinha` | Botão direito e tecla de menu numa linha da Árvore, de elemento em Níveis e de uso em Regras: o menu abre com a cadeia do elemento à raiz |
| `Mesa_SepararDaqui_CabeNoPalco` | Ramo `0.1` do `student-dashboard`, 1440 × 900: nos quatro ângulos, nenhum `[data-plane]` passa da caixa do palco |
| `Mesa_SepararDaqui_FicaNaSessao` | Com a pasta conectada, porque o fixture não guarda ramo: depois de separar na Mesa, a tela atual abre com o mesmo ramo. Só abrir a Mesa não muda o ramo guardado (`Mesa_RamoExplodido_NaoAbreNemSePerde` continua verde) |
| `Mesa_Teclas_Proprias` | `/` foca a busca sem escrever nela; Shift+Enter sobe para o pai, e com o foco num botão aciona só o botão. Com menu, diálogo ou campo em uso, nenhuma age. Na tela atual, nenhuma faz nada |

`Mesa_Teclas_SoAsQueMostram` passa a esperar o menu no botão direito e o fecha com Esc antes de seguir para o `q`. `Mesa_LinhaDeDados_SoOndeVale` aceita as camadas do menu. `h` sai de `filtered` na Task 6.

- [ ] **Step 2:** implementar.
  - `onKey` resolve `MESA_OWN_KEYS` antes de `keyAction`, sem Ctrl, Meta ou Alt. `ctx` aberto entra na guarda da camada aberta: só Esc passa.
  - O palco da Mesa ganha `onContextMenu`. Sem `rdown`, o evento veio do teclado: vale a seleção, no centro do plano dela, seja qual for o ponto.
  - No palco vale só `layersAt`: lista vazia, sem menu, e nunca o `hoverId`. Linha da Árvore, de elemento em Níveis e de uso em Regras também tem `onContextMenu`, e pelo teclado o menu abre ao lado da linha. Seleção sem plano: no centro do palco, com a cadeia até a raiz. Item do menu que age devolve o foco ao palco.
  - Mesmo `ctxRef` e mesmo fechamento de hoje. `fitCtx` ganha o ramo da Mesa, que mede o menu e o prende a 8 px das bordas; a conta da tela atual não muda.
  - Itens, nesta ordem: Só este ramo, Só este nível, Separar a partir daqui ou Separar a página toda, Recolher até aqui ou Abrir as camadas daqui, Selecionar o pai, Código da regra, Copiar seletor. Esconder e Ver no esqueleto entram nas tasks deles.
  - Na raiz do ramo separado, o item é Separar a página toda, que chama `branchClear()`, e Recolher não aparece. Dentro do ramo, abaixo da raiz, Recolher até aqui chama `collapseHere`; no nível recolhido ou abaixo dele, vira Abrir as camadas daqui, que põe `collapseAt: null`. Fora do ramo, só Separar a partir daqui.
  - `/` com a coluna recolhida abre a coluna e foca a busca; se a janela não a comporta, não faz nada.
  - `branchFrom(id)`: `flat: true`, `explodeFrom: id`, `collapseAt: null`, `spacing` de `mesa.depth`. A guinada visível não muda: vindo de `flat: false`, `yaw - 32`; com yaw e tilt em 0, yaw −32 e tilt 30. `branchClear()`: `flat: false`, `explodeFrom: null`, `collapseAt: null` e `yaw + 32`, com o mesmo `spacing`; só `setPlane(0)` volta à página plana.
  - `setPlane`, com ramo: `flat` fica ligado, e 0 limpa o ramo e volta à página plana. `setAngle`, com ramo: usa `yaw - 32`, mantém `flat` e calcula o zoom e o centro com a profundidade do ramo, `branchInfo().span * spacing`; `frame()` não muda. Em `camVals`, com ramo, `plane` é `spacing / 2`, e não 0; em `camPanelVals`, com ramo, o ângulo aceso não exige `!s.flat` e compara com `yaw + 32`.
  - `mesaSession` só devolve o ramo guardado enquanto `branchMoved` é falso; as ações acima o ligam, junto com `camMoved`.
- [ ] **Step 3:** `mesa`, `context-menu`, `onkey-keys`, `shortcuts` e `npm test` verdes; captura ao lado de `PaginaEsconder`.
- [ ] **Step 4:** commit `feat(S12.4c): layers under the cursor, branch depth and keys on the Light Table (S12.4c Task 5)`.

### Task 6: Esconder o que cobre

**Files:**
- Modify: `index.html` (`scan`, `scene`, `isolate`, fim da carga em `loadProject`, `unloadProject`, menu, linha da Árvore, palco da Mesa)
- Test: `e2e/mesa.spec.js`

**Interfaces:**
- Consumes: menu e `MESA_OWN_KEYS` da Task 5; linhas da Task 3.
- Produces: `hiddenEls: Set<Element>`, na instância; `state.hidden: { roots: Set<string>, all: Set<string> } | null`, `null` sempre na tela atual e quando nada está escondido; `hideEl(id)`, `showEl(id)`, `showAll()`.

- [ ] **Step 1:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_Esconder_TiraORamoDoPalco` | Pelo menu e pela tecla H: nenhum `[data-plane]` do ramo no palco; o DOM do projeto e as mudanças não mudam; na sessão, sem ramo nem isolamento feitos na Mesa, só `selId`; a câmera não se mexe; a seleção passa ao pai. O que estava embaixo recebe o clique no mesmo ponto. Vale também com os planos separados (a caixa de um plano que fica não se move) e com `solo` ligado (o mesmo nível continua à vista). `keydown` com `repeat` não esconde o seguinte |
| `Mesa_Esconder_MarcaEMostra` | O aviso diz `1 elemento escondido` e `2 elementos escondidos`, tem `role="status"` e aparece com a coluna recolhida. A linha tem o botão `Mostrar <nome>`, que devolve só aquele. Mostrar tudo devolve todos. Esconder `h3` e depois o pai dele conta 1. Duplo clique em Mostrar tudo não mexe na câmera. Depois de cada ação, o foco não cai em `BODY` |
| `Mesa_Esconder_SelecaoEIsolamento` | Esconder o pai da seleção sobe a seleção para o primeiro visível; esconder a raiz do isolamento sai dele. A raiz da página não tem o item, e H nela não faz nada. Selecionar pela Árvore um escondido não o mostra, e então H o mostra. Duplo clique na linha de um escondido o mostra e isola. Esconder a raiz do ramo separado, ou um ancestral dela, volta à página plana |
| `Mesa_Esconder_SegueOElemento` | Escondido `.cs`, remover do DOM o irmão anterior e chamar `scan()`: `.cs` continua fora do palco, e o elemento que ficou com o id antigo aparece |
| `Mesa_Esconder_NaoFica` | Trocar de layout, R, fechar e recarregar a página mostram tudo. Cancelar a troca mantém escondido |
| `Mesa_Esconder_ForaDasOutrasLeituras` | O escondido não aparece nas camadas do palco; o menu aberto pela linha dele tem Mostrar nem entra no quadro do nível; continua na busca, com a marca |

- [ ] **Step 2:** implementar.
  - `scan` tira de `hiddenEls` os que saíram do DOM e refaz `state.hidden` pelos ids novos. `all` são as raízes escondidas e os descendentes delas.
  - Em `scene()`, um id em `hidden.all` é pulado no ponto em que `isoId` já filtra, e também na conta do quadro do nível.
  - `hideEl` mantém `active`, porque a câmera gira e o `solo` mostra por ele, e zera `hoverId`. Tira de `hiddenEls` os que estão dentro do que acaba de esconder. Se a raiz do ramo separado entra em `hidden.all`, chama `setPlane(0)`, que volta à página plana; `branchClear()` não serve, porque deixa todos os planos separados. Com isso a câmera e o ramo da sessão passam a ser os da Mesa. Tirar o isolamento por esconder não mexe na câmera: é `isoId: null`, e não `isoOff()`, que recentra.
  - Esconder só pula planos: o elemento continua no DOM, em `nodes` e em `pageEls()`. As contagens de `defaultGroup`, `codeCount` e `reachOf`, os usos em Regras e a busca por valor não mudam.
  - `isolate` de um elemento em `hidden.all` mostra antes a raiz escondida que o cobre. Ele já liga `isoMoved`: daí em diante a sessão guarda o isolamento da Mesa, e não o da tela atual.
  - Tudo volta no `setState` do fim da carga e em `unloadProject`, e não em `switchLayout`, que ainda pode ser cancelado.
  - `h` e `k` ignoram `e.repeat`.
  - A marca aparece nas três listas; o botão `Mostrar`, só na Árvore, com a reserva do recuo em 164 px nessa linha.
  - Menu: `Esconder`, tecla H, depois de Só este nível; sobre um escondido, ou dentro de um, `Mostrar`, que devolve a raiz escondida mais próxima. A linha escondida tem a amostra a 0,6 e o nome em sub.
  - O aviso, e depois o botão Esqueleto, ficam numa caixa só, irmã do palco em `grid-area: 2 / 2`, como `[data-mesa="cam"]`: `flex` com `wrap`, `space-between`, vão de 8 px, 12 px das bordas e `pointer-events: none`, com `auto` nos filhos. Dentro do palco, o duplo clique zeraria a câmera. O aviso fica à esquerda, em painel. Esc não mostra os escondidos.
- [ ] **Step 3:** tirar `h` de `filtered` em `Mesa_Teclas_SoAsQueMostram`. `mesa`, `layouts`, `virtual-tree` e `npm test` verdes; captura ao lado de `PaginaEsconder` e `PaginaEscondidos`.
- [ ] **Step 4:** commit `feat(S12.4c): hide what covers an element on the Light Table (S12.4c Task 6)`.

### Task 7: Esqueleto com papéis

**Files:**
- Modify: `index.html` (`scene`, componente `Bone`, `mesaVals`, menu, raiz da Mesa)
- Test: `e2e/mesa.spec.js`, `e2e/perf.spec.js`

**Interfaces:**
- Consumes: `roleOf`, `rampColor`, `inkOn`, `state.hidden`, `MESA_OWN_KEYS`.
- Produces: `state.bones: boolean`, não gravado; `rolesOf() -> Map<id, string>`, com cache por `nodes`; `Bone`, componente memoizado, com `data-bone`, `aria-hidden="true"` e `pointer-events: none`.

- [ ] **Step 1:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_Esqueleto_NenhumaCaixaSemNome` | `student-dashboard`, `traval` e `vcard-portfolio`: os ids de `[data-bone]` são os de `[data-plane]`, e nenhum papel termina em `caixa` |
| `Mesa_Esqueleto_Intensidade` | Botão, tecla K e item do menu ligam. Intensidade 0: a página inteira e os contornos a 0,25; 100: a página a 0,04 e os contornos cheios. O valor fica em `mesa.bones` |
| `Mesa_Esqueleto_NomesEspacoEGrupos` | Nomes no nível da seleção e nos filhos dela, com a cor do nível e o texto de `inkOn`; desligar a opção os tira. Com intensidade 0, a opacidade acumulada de cada `[data-bone-name]` é 1 e o contraste dele, 4,5 ou mais. O parágrafo `0.1.0.0.0.1.0` do `student-dashboard`, com texto e filho, tem contorno contínuo. Espaço livre hachura a seleção e cobre os filhos. Esconder caixas que só agrupam tira os contornos tracejados, menos o da seleção |
| `Mesa_Esqueleto_SeguePalco` | Clicar num contorno seleciona o elemento, porque o clique chega ao plano. Isolar, solo e esconder valem para os contornos. Durante o arrasto, cada contorno fica no mesmo grupo de z do plano dele, e a contagem de `[data-plane]` não muda. Duplo clique em Esqueleto não mexe na câmera |
| `Orbit_MesaEsqueleto_NoMaximo1p1DaAtual` (`perf.spec.js`) | O protocolo de `Orbit_Mesa_NoMaximo1p1DaAtual`, com o esqueleto ligado na Mesa por um ajuste aplicado depois da carga; `[data-bone]` acima de 0 antes e durante o arrasto |

- [ ] **Step 2:** implementar.
  - A página é apagada na opacidade do plano: `op * (1 - .96 * bones / 100)`. O contorno tem `op * min(1, .25 + bones / 60)`.
  - `Bone` vem logo depois do plano, no mesmo z, e entra em `leaf` durante o arrasto, com `id: 'b:' + n.id`, igual à chave, para dividir o grupo sem tomar o lugar do plano. Recebe o `culled` do plano.
  - Contorno na cor do nível, dentro da caixa: tracejado quando o elemento só agrupa, contínuo nos demais. Só agrupa quem tem filhos, `ownText(n)` vazio, nenhum svg, fundo, imagem de fundo, borda ou sombra, e não é `img`, `canvas`, `video`, `iframe`, `input`, `select` nem `textarea`. Texto vira barras na altura da linha; imagem e svg, uma caixa com um X; a seleção usa `--sel`.
  - Espessuras e nomes dividem por `fit * zoom`, com piso de 0,24, para manter o tamanho na tela; o valor vem arredondado em 0,1 px e não muda durante o arrasto, para o `memo` valer. O nome é um nó à parte, `data-bone-name`, com `aria-hidden`, depois de todos os planos e contornos, em z + 1 e sempre com opacidade 1. Só aparece se couber no elemento, e não aparece se ele está apagado por `solo`, por nível ou por regra em realce.
  - Botão `Esqueleto` à direita na caixa do aviso, da Task 6, com `aria-pressed`. Só com ele ligado, as opções ficam no pé da coluna esquerda, com o texto `Tracejado só agrupa, contínuo tem estilo próprio. Nesta página, N de M só agrupam.`
  - Item `Ver no esqueleto`, tecla K, depois de Selecionar o pai; com ele ligado, `Sair do esqueleto`.
- [ ] **Step 3:** `mesa`, `viewport-culling` e `npm test` verdes; depois, sozinhos, os dois testes de órbita da Mesa. Se o do esqueleto passar de 1,1, parar e trazer a medida. Captura ao lado de `Esqueleto` e `PaginaEsqueleto`.
- [ ] **Step 4:** commit `feat(S12.4c): page skeleton with roles on the Light Table (S12.4c Task 7)`.

### Task 8: Aceite, paridade e docs

**Files:**
- Modify: `e2e/mesa.spec.js`, `docs/s12-parity.md`, `docs/ARCHITECTURE.md`, `docs/LOCAL-SETUP.md`, `docs/RELEASE-CHECKLIST.md`
- Create: `changelog.d/feature-261229-0-s12-4c-light-table-page.md`

**Interfaces:**
- Consumes: tudo acima.

- [ ] **Step 1:** E2E.

| Teste | Mudança |
|---|---|
| `Mesa_Abertura_Ate50Controles` | Continua até 50. Eram 10 antes desta fatia e são 14 depois da Task 5, com as três listas e a busca; o esperado é 15, com Esqueleto. Diferença vai para o relatório, com a lista |
| `Mesa_LinhaDeDados_SoOndeVale` | Nas três listas, todo botão de elemento, nível ou regra está num `[data-row]`; os itens de ação do menu, não |
| `Mesa_Contraste_TodoTexto` | Cenas novas: Níveis com um aberto, Árvore com achados e `Só os achados` desligado, Regras com código aberto, menu do botão direito, dois escondidos com a Árvore à vista, um deles selecionado e outro achado pela busca, esqueleto com as opções e os nomes, Câmera e foco |
| `Mesa_Celular_SemRolagemLateral` | Também com o menu do botão direito aberto; as duas colunas ficam em trilho e a busca não aparece. Com dois escondidos, o aviso e o botão Esqueleto não se cruzam, em 390 e em 1024 com `size` 1,3 |

- [ ] **Step 2:** paridade. Só mudam as colunas Teste e Situação, que passa a `na Mesa`:

| Função | Teste |
|---|---|
| Separar a partir de um elemento e recolher até ele | `Mesa_SepararDaqui_SoORamo` |
| Mostrar só um nível; realce ao pousar no nível | `Mesa_Nivel_SoloERealce` |
| Força do destaque e opacidade das demais | `Mesa_Foco_DestaqueEOpacidade` |
| Frames com intensidade | `Mesa_Esqueleto_Intensidade` |
| Hierarquia, busca, destacar e filtrar | `Mesa_Arvore_BuscaDestacaEFiltra` |
| Regras de estilo e onde são usadas | `Mesa_Regras_UsosESelecao` |
| Código na própria linha | `Mesa_Codigo_NaLinhaAplica` |
| Recolher e abrir tudo | `Mesa_Lista_RecolheEAbreTudo` |
| Menu do botão direito | `Mesa_MenuDireito_ItensETeclado` |
| Camadas sob o cursor no menu | `Mesa_Coberto_AteDoisCliques` |

- [ ] **Step 3:** docs: `ARCHITECTURE.md` § Tela nova (lista única, `treeLines`/`ruleLines`/`listWindow`, `sceneLook`, busca por valor, esconder, menu, esqueleto; o ramo na sessão entra no texto de `mesaSession` que já está em "Preferências e câmera"); na spec, as linhas da fatia c em "As-built deviations"; `LOCAL-SETUP.md` (padrões novos de `mesa`); `RELEASE-CHECKLIST.md` (linha da S12.4c); fragmento de changelog com `### Perf` e as medidas das Tasks 4 e 7.
- [ ] **Step 4:** `npm test` e a suíte E2E inteira, em partes paralelas com `perf.spec.js` à parte. Falha só vale como antiga se também falhar no commit-base.
- [ ] **Step 5:** commit `test(S12.4c): control count, contrast and parity of the page column (S12.4c Task 8)`.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1. Core | gen | Standard | Workhorse | funções puras com valores fechados |
| 2. Níveis, foco e cores | gen | Standard | Workhorse | quadro pronto e pontos de `scene()` descritos |
| 3. Árvore, Regras e código | gen | Architectural | Architect | extrai a montagem comum às duas telas e a janela de linhas |
| 4. Busca por valor | gen | Standard | Workhorse | casamento pronto na Task 1 |
| 5. Menu, ramo e teclas | gen | Architectural | Architect | muda foco, teclas, câmera e sessão |
| 6. Esconder | gen | Standard | Workhorse | regras e casos fechados |
| 7. Esqueleto | gen | Architectural | Architect | dobra os planos do palco e mexe no arrasto |
| 8. Aceite, paridade e docs | gen | Standard | Workhorse | teste e documentação |
| 1-8. Revisão de cada task | review | Architectural | Architect | verificador no tier do gerador ou acima |
| Revisão da branch inteira | review | Architectural | Architect | antes do merge |

Executor: none — toda task escreve teste ou decide layout.

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — o trabalho já é rastreado pela folha S12.4c no roadmap.

> [!DECISION] phase-intake
> Classificação: **micro** `S12.4c` sob **S12.4**, já registrada. Destino: Unreleased. Não é fork.

> [!DECISION] execution
> Method: Default **Subagent-driven**, uma task por vez, com revisão depois de cada uma.
