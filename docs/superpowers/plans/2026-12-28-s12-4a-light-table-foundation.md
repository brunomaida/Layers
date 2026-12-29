---
title: "S12.4a — Fundação da Mesa de luz e estado forçado: plano de implementação"
type: plan
solution: Layers
status: draft
created: 2026-12-28
---

# S12.4a · Fundação da Mesa de luz e estado forçado: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `?ui=mesa` abre uma segunda raiz com cabeçalho e palco planos, e o motor edita, mostra, prova e grava regras de `:hover`, foco e clique; sem o parâmetro, a tela atual não muda.

**Architecture:** as regras novas são funções puras em `lib/layers-core.js`. A troca de seletor entra em `scopeSelector`, que já alimenta o CSS mostrado e o índice de regras. O `index.html` ganha a segunda raiz em `<sc-if>` e separa `renderVals()` por tela; estado, loader, câmera e gravação continuam comuns.

**Tech Stack:** JS puro (core em ES5), React 18 UMD via `support.js`, css-tree, Vitest, Playwright.

**Spec:** [2026-12-28-s12-4-light-table-screen-design.md](../specs/2026-12-28-s12-4-light-table-screen-design.md), fatia S12.4a

## Context

- **Reuses:** `scopeSelector`, `rewriteArgs`, `buildOrigin`, `matchBlocks`, `resolveProp`, `ownRule`, `inlineDelta`, `editOrder`; `matchOn`, `targetOf`, `soloSelector`, `paint`, `repaint`, `fileOrder`, `twinCopies`, `proveLayout`, `unreached`; helpers `act`, `project`, `edit` e `connectFixture`.
- **ADRs:** 2026-12-25 (Mesa de luz atrás de uma chave), 2026-12-05 (JS puro). Nenhuma nova.
- **Out of scope:** colunas, menus, temas além do padrão, seletor de estado na tela e tudo das fatias b a e.

## Global Constraints

- Branch: `feature/261228-0-s12-4-light-table-screen`, a mesma da spec e deste plano.
- `support.js` não é editado. `lib/layers-core.js` continua ES5 e sem DOM.
- Sem `ui=mesa`, o DOM do app é igual ao do commit-base da branch.
- Nenhuma requisição externa no carregamento. Fontes só por `scripts/vendor-assets.py`.
- Estilo inline na raiz nova; `<style>` do helmet só com `@font-face`, `@keyframes` e resets.
- A Mesa só mostra o que funciona nela.
- `index.html` é editado por âncora única, com a contagem conferida. As linhas citadas são de `5e69150`.
- Testes: `Metodo_Cenario_Esperado`. Comentários e commits em EN, sem atribuição a IA. `npm test` verde em cada commit.
- Toda task de tela abre o app no Chromium e confere a captura antes do commit.
- E2E: `npx playwright test <arquivo> --project=chromium --trace off`.

## Review Focus

| Entrada | Comportamento esperado | Task |
|---|---|---|
| `[title=":hover"]`, `content: ":hover"`, `/* :hover */`, `.a::before:hover` | O texto não muda | 1 |
| Ajuste normal e ajuste de `:hover` na mesma propriedade | Dois ajustes; cada um grava na própria regra; desfazer tira um só | 3 |
| Estado solto com ajuste de `:hover` pendente | A página volta ao normal e o ajuste continua na lista | 3 |
| Projeto recarregado com ajuste de `:hover` pendente | Volta para a lista, sem aparecer na página normal, e ainda pode ser provado | 4 |
| Tecla `?`, `p` ou `m` na Mesa | Nada abre invisível e as outras teclas continuam funcionando | 6 |

## Design: Architecture & Flows

```
 lib/layers-core.js (puro)                index.html
 ┌──────────────────────────┐   ┌───────────────────────────────────────┐
 │ scopeSelector     [EDIT] │──▶│ styleFor, matchOn (sem mudança)       │ T1
 │ forceMarks        [NOVO] │──▶│ setForce, hitsOf, stateHits           │ T2
 │ (só teste do merge)      │──▶│ targetOf ─▶ c.states ─▶ paint, repaint│ T3
 │ validPendingChange[EDIT] │──▶│ proveLayout: normal + por estado      │ T4
 │ uiMode, mesaPrefs [NOVO] │──▶│ UI ─▶ atualVals | mesaVals            │ T5, T6
 └──────────────────────────┘   └───────────────────────────────────────┘
```

### Mockup: o que a fatia a mostra com `?ui=mesa`

```
┌───────────────────────────────────────────────────────────────┐
│ Layers   Student Dashboard                                    │ <-- NOVO
├───────────────────────────────────────────────────────────────┤
│                                                               │
│        ┌───────────────────────────────────────────┐          │
│        │  página plana (scene), seleção em magenta │          │ <-- NOVO
│        └───────────────────────────────────────────┘          │
│                      [ aviso, quando houver ]                 │
└───────────────────────────────────────────────────────────────┘
```

## Critical Files

| Arquivo | Papel |
|---|---|
| `lib/layers-core.js` | Troca de seletor, estados, modo da tela, preferências, validação |
| `index.html` | Marca, destino, prévia, prova, segunda raiz |
| `test/forced-state.test.js`, `test/mesa.test.js`, `test/parity.test.js` | Unit novos |
| `e2e/forced-state.spec.js`, `e2e/mesa.spec.js`, `e2e/mesa-helpers.js` | E2E novos |
| `scripts/vendor-assets.py`, `fonts/` | Archivo e Spline Sans Mono |
| `docs/s12-parity.md` | Lista de paridade |

### Task 1: Seletor com estado no core

**Files:**
- Modify: `lib/layers-core.js` (`scopeSelector`, `dropRootName`, `readSelectors`, `buildOrigin`)
- Test: `test/forced-state.test.js`, `e2e/forced-state.spec.js`

**Interfaces:**
- Produces: `FORCE_NAMES = ['hover', 'active', 'focus', 'focus-visible', 'focus-within']`; `scopeAst` e `match` com `:is(<pseudo>, [data-layers-force~="<nome>"])`.

- [ ] **Step 1:** unit. `H` é `:is(:hover, [data-layers-force~="hover"])`.

```js
const css = (s, o) => core.scopeAst(s + '{top:0}', undefined, o).css.replace('{top:0}', '');
it.each([
  ['.b:hover', `.b${H}`],
  ['.b:HOVER::before', `.b:is(:HOVER, [data-layers-force~="hover"])::before`],
  ['.a:hover > .b', `.a${H} > .b`],
  ['.b:not(:hover)', `.b:not(${H})`],
  ['.p:has(.c:hover) .b', `.p:has(.c${H}) .b`],
  [':root:hover .b', `:host(${H}) .b`],
  ['body:hover', `.__layers-root${H}`],
])('scopeAst_Estado_GanhaAMarca', (a, b) => expect(css(a)).toBe(b));
it.each(['.x, .a::before:hover', '.x, .a:first-line:hover', '.a:hover(x)', '.a::-webkit-scrollbar-thumb:hover', '[title=":hover"]', '.hover'])(
  'scopeAst_%s_NaoMuda', (s) => expect(css(s)).toBe(s));
it('scopeAst_TextoEComentario_NaoMudam', () => {
  const src = '.a{content:":hover"} /* a:hover */';
  expect(core.scopeAst(src).css).toBe(src);
});
it('parseSheet_Estado_SoOMatchMuda', () => {
  const [r] = core.parseSheet('a.css', '.b:hover{top:0}');
  expect([r.selector, r.full, r.match]).toEqual(['.b:hover', '.b:hover', `.b${H}`]);
  expect(r.spec).toEqual(core.parseSheet('a.css', '.b.c{top:0}')[0].spec);
});
it('buildOrigin_PseudoSozinho_FicaNoBaldeGeral', () => {
  expect(core.buildOrigin([{ file: 'a.css', text: ':hover{top:0}', whole: true }]).buckets['*']).toHaveLength(1);
});
```

```js
it.each([
  ['.x{&:hover{top:0}}', 1], ['.x{& .y:hover{top:0}}', 1], ['.x{&:hover, .z:hover{top:0}}', 2],
  ['.x{.y:hover{top:0}}', 0], ['.x{body &:hover{top:0}}', 0], ['.x{.y{&:hover{top:0}}}', 0], ['.x{.z:hover, &:hover{top:0}}', 0],
])('scopeAst_Aninhada_%s_MostradoEMatchJuntos', (src, n) => {
  expect(core.scopeAst(src).css.split('data-layers-force').length - 1).toBe(n);
  expect(core.parseSheet('a.css', src).filter((r) => r.match.includes('data-layers-force'))).toHaveLength(n);
});
```

- [ ] **Step 2:** E2E `Force_SemMarca_EstiloIgual`, em `student-dashboard`, `traval`, `vcard-portfolio`, `plain-admin`, `pico-css` e `marketview`: numa cópia do shadow root, trocar no texto do `<style>` cada `:is(:X, [data-layers-force~="X"])` por `:X`. O número de `cssRules` e o estilo calculado de todos os elementos são iguais nas duas.
- [ ] **Step 3:** rodar e ver falhar o unit.
- [ ] **Step 4:** implementar `forceArg(part)`, chamada no laço de `scopeSelector` e em `dropRootName`, para `PseudoClassSelector` sem `children`, com o nome em minúsculas em `FORCE_NAMES` e sem `PseudoElementSelector` antes no mesmo composto. `:before`, `:after`, `:first-line` e `:first-letter` contam como pseudo-elemento, pela lista que `nodeSpecificity` já usa. A leitura das folhas só marca o `match` de um seletor que o css-tree visita na folha inteira, os mesmos que `scopeAst` reescreve; a decisão é pelo offset visitado, e não pelo texto do seletor. `buildOrigin` escolhe o balde pelos nós do autor quando a única mudança foi a marca, sem segundo parse. O texto do autor fica dentro do `:is`.
- [ ] **Step 5:** `npm test` e o E2E verdes. Um teste antigo só pode mudar se a entrada dele tiver um dos cinco pseudos.
- [ ] **Step 6:** commit `feat(S12.4a): scope state pseudo-classes with a forced mark (S12.4a Task 1)`.

### Task 2: Marca no palco e regras do estado

**Files:**
- Modify: `lib/layers-core.js`; `index.html` (`refreshHits`, `hitsOf`, `scan`, `buildProjectFromHtml`, estado inicial)
- Test: `test/forced-state.test.js`, `e2e/forced-state.spec.js`

**Interfaces:**
- Produces:
  - `LayersCore.forceMarks(states) -> { self: string[], up: string[] }`, com `states` de `'hover' | 'focus' | 'active'`, na ordem de `FORCE_NAMES`;
  - `state.force: string[]`, `[]` no início; `setForce(states)`;
  - `withForce(host, root, el, states, fn)`: tira as marcas vivas, marca `el` e os ancestrais até `host`, roda `fn` síncrona e restaura o que havia, também se ela lançar; `el` nulo só tira. Os nós marcados ficam na lista `this.forced`, sem busca no DOM; sem marca viva e com `el` nulo, nenhuma escrita;
  - `hitsWith(origin, el, states, at) -> hit[]`, `matchOn` dentro de `withForce`, sem cache; `at = { host, root, soloRoot }`;
  - `allHits(el, states) -> hit[]`, `hitsWith` da página viva com `this.origin`, em cache; `stateHits(el, states) -> hit[]`, os de `allHits` cujo bloco não está em `hitsOf(el)`.

- [ ] **Step 1:** unit.

```js
it.each([
  [['hover'], { self: ['hover'], up: ['hover'] }],
  [['focus'], { self: ['focus', 'focus-visible', 'focus-within'], up: ['focus-within'] }],
  [['active'], { self: ['hover', 'active'], up: ['hover', 'active'] }],
  [[], { self: [], up: [] }],
])('forceMarks_%s', (a, b) => expect(core.forceMarks(a)).toEqual(b));
```

- [ ] **Step 2:** E2E com `project` e `act`. Folha: `.c{color:rgb(1,1,1)} .c:hover{color:rgb(2,2,2)} .c:hover .t{color:rgb(3,3,3)} .t:focus-visible{color:rgb(4,4,4)}`, corpo `<div class="c"><p class="t">x</p></div><div class="c" id="o">y</div>`.

| Teste | Asserção |
|---|---|
| `Force_HoverNoFilho_LigaOPai` | Com `.t` selecionado e `['hover']`: `.t` calcula `rgb(3, 3, 3)`, `.c` calcula `rgb(2, 2, 2)`, `#o` continua `rgb(1, 1, 1)` |
| `Force_Foco_LigaFocusVisible` | `['focus']` em `.t`: `rgb(4, 4, 4)` |
| `Force_Regras_SeparadasDasNormais` | Com o estado ligado, `hitsOf(.t)` e todo `data-src` são iguais aos de antes; `stateHits(.t, ['hover'])` tem só `.c:hover .t` |
| `Force_BlocoMisto_NaoERegraDoEstado` | `.m, .m:hover{top:0}`: `stateHits(.m, ['hover'])` é vazio |
| `Force_TrocaDeSelecao_Solta` | Depois de selecionar `#o`: `state.force` é `[]` e nenhum nó da página nem o host tem `data-layers-force` |
| `Force_RecargaELayout_Soltam` | O mesmo após `loadProject()` e após trocar de layout em `multi-layout` |
| `Force_ElementoSumiu_Solta` | Elemento removido do DOM e `scan()`: `force` é `[]` |
| `Force_IrmaoSumiu_Solta` | Um irmão anterior sai e outro nó herda o id selecionado: `force` é `[]` e nenhuma marca fica |
| `Force_SemMarca_NaoEscreveNoDom` | Sem estado forçado, um `scan()` e um `edit` não geram mutação de `data-layers-force` (`MutationObserver`) |
| `Force_AtributoDoAutor_Removido` | Mock com `data-layers-force="hover"`: o atributo não chega ao palco |
| `Force_PlanosMostramOEstado` | O plano de `.t` no palco 3D usa a cor nova depois do `scan` |

- [ ] **Step 3:** implementar. Em `hitsOf`, só a falha de cache roda dentro de `withForce(…, null, [], …)`; em `refreshHits`, a chamada inteira, uma vez. O cache de `allHits` é por elemento e estados e cai em `refreshHits`. `setForce` escreve as marcas e chama `scan()`. A marca é solta quando `this.els[selId]` deixa de ser o elemento marcado, conferido em `componentDidUpdate` e no fim de `scan()`. `buildProjectFromHtml` remove o atributo do documento antes de montar.
- [ ] **Step 4:** os testes, `origin-rule`, `origin-sample` e `npm test` verdes.
- [ ] **Step 5:** commit `feat(S12.4a): force hover, focus and active on the selected element (S12.4a Task 2)`.

### Task 3: Destino e prévia da edição de estado

**Files:**
- Modify: `lib/layers-core.js` (só se o unit abaixo falhar); `index.html` (`refreshOrigin`, `targetOf`, `groupOf`, `groupCache`, `soloSelector`, edição da caixa de código, `fileOrder`, `repaint`, `paint`, `newChange`, `applyEdit`, `applyStep`)
- Test: `test/forced-state.test.js`, `e2e/forced-state.spec.js`

**Interfaces:**
- Consumes: `state.force`, `forceMarks`, `stateHits`, `allHits`.
- Produces: `change.states?: string[]`, subconjunto não vazio de `['hover', 'focus', 'active']`, sempre nessa ordem; `target.states`, igual; `shown(changes) -> changes`: cópias rasas com `ids` filtrados aos nós cuja marca viva contém `forceMarks(states).self`, sem as que ficam vazias; de uma mudança sem `states` saem só os nós marcados em que, por `resolveProp` sobre `allHits`, uma regra do estado vence a propriedade.

- [ ] **Step 1:** unit de `mergeLayoutChanges`: duas mudanças com o mesmo arquivo, `ord` e `prop`, uma com `states: ['hover']` e outra sem, em layouts diferentes e com valores diferentes, geram conflito, como hoje; com `ord` diferente, as duas saem.
- [ ] **Step 2:** E2E, folha da Task 2.

| Teste | Asserção |
|---|---|
| `ForceEdit_Hover_MiraARegraDoEstado` | `edit('.t','color',…)` com hover: `src` aponta `.c:hover .t`, `states` é `['hover']` |
| `ForceEdit_SemRegraDeclarando_UsaADoEstado` | `paddingTop` em `.c` com hover: `src` aponta `.c:hover`, não `.c` |
| `ForceEdit_CliqueNumaRegraDeHover_GuardaHover` | Com `['active']` em `.c`: `states` é `['hover']` |
| `ForceEdit_LinkDoAutorECodigo_Recusam` | Com hover, num elemento com `data-src` de um `.ts` e pela caixa de código: nenhuma mudança e o toast `Volte ao estado Normal para editar esta regra.` |
| `ForceEdit_ArrasteComClique_UmaMudanca` | Com `['active']`, três valores seguidos numa regra de hover: 1 mudança e 1 passo de desfazer |
| `ForceEdit_IgualQuePerde_FicaFora` | Um terceiro `.c` com `#p.c:hover{color:…}`: `ids` continua com 2 |
| `ForcePreview_NormalSobHover_MostraAoAutor` | `.c` com cor normal pendente; com hover, calcula a cor de `.c:hover`; solto, a pendente |
| `ForceEdit_SemRegraDoEstado_Recusa` | Com `['focus']` em `#o`: nenhuma mudança e o toast `Nenhuma regra de foco neste elemento. Crie a regra no código para editar este estado.` |
| `ForceEdit_NormalEHover_SaoDois` | Mesma propriedade nos dois estados, no mesmo `evaluate`, dentro dos 600 ms de `inBurst`: 2 mudanças e 2 passos de desfazer; a segunda edição de cada estado altera só a sua |
| `ForceEdit_Soltar_VoltaAoNormal` | Sem o estado: `style.color` do elemento volta ao valor de antes e a mudança continua em `state.changes` |
| `ForceEdit_DesfazerERefazer_ComEstadoSolto` | A mudança invisível sai e volta sem pintar; o toast diz `Desfeito: color` |
| `ForceEdit_TodosIguais_ContaOsDois` | Dois `.c`: `ids` tem 2 e só o forçado mostra a cor |
| `ForceEdit_SoEste_CarregaOEstado` | `scope: 'one'`: `scopedSel` contém `:is(.c:hover)`, mesmo quando o seletor curto venceria; o arquivo só muda aquele elemento sob hover |

- [ ] **Step 3:** implementar.
  - Com `force` ligado, a caixa de código recusa antes de criar mudanças, e `targetOf` trata o estado antes do retorno do vínculo do autor, que recusa.
  - `targetOf` com `force` ligado: `resolveProp` e, sem vencedor, `ownRule`, sobre `stateHits` e com o mesmo filtro de arquivo de hoje; nada sobra: recusa. No aviso, `hover`, `foco` ou `clique`, juntos por ` + `.
  - `states`: o primeiro de `hover`, `focus`, `active`, entre os ligados por `forceMarks(force).self`, que sozinho traz o bloco em `stateHits`; senão, `force` inteiro.
  - `groupOf` com `states`: candidatos que casam com todos os nós marcados, depois confirmados um a um: o bloco está em `stateHits` e `wouldWin` a propriedade sobre `allHits` daquele nó. `states` entra na chave do cache.
  - `applyEdit` só reaproveita uma mudança cujos `states` são os de `target.states`, e não os de `state.force`, e a chave de `inBurst` os inclui.
  - `soloSelector` com destino de estado pula o seletor curto e usa o caminho com `is`.
  - `fileOrder` recebe em `at` a função de regras: `allHits` na página viva, `hitsWith` com a origem do layout na prova, com a união dos `states` da lista daquele nó. `refreshOrigin` reagrupa por `groupOf` com `states`.
  - `paint` e `repaint` trabalham sobre `shown(...)`, nos dois lados. `setForce` repinta de `shown` antes para `shown` depois. O toast de `applyStep` usa as propriedades das mudanças cujo `key`, `to` ou `ids` difere entre as duas listas.
- [ ] **Step 4:** `forced-state`, `undo-redo`, `scope-all-equal`, `origin-rule`, `layouts` e `npm test` verdes.
- [ ] **Step 5:** commit `feat(S12.4a): edit the rule of the forced state (S12.4a Task 3)`.

### Task 4: Prova, gravação e pendentes de estado

**Files:**
- Modify: `lib/layers-core.js` (`validPendingChange`); `index.html` (`twinCopies`, `proveLayout`, `unreached`, `winnerText`, `approve` depois de gravar, `restoreFiles`)
- Test: `test/forced-state.test.js`, `e2e/forced-state.spec.js`

**Interfaces:**
- Consumes: `change.states`, `hitsWith`, `shown`, `forceMarks`.
- Produces: `twinCopies(ctx, sides, use)`, com `mark?: { els: Element[], states: string[] }` por lado, `els` da página viva; `proveLayout` com a mesma assinatura e o mesmo retorno.

- [ ] **Step 1:** unit: `validPendingChange` aceita `states` ausente ou subconjunto não vazio de `['hover', 'focus', 'active']` nessa ordem; recusa `[]`, `'hover'`, `['checked']`, `['active','hover']` e `['hover','hover']`.
- [ ] **Step 2:** E2E.

| Teste | Asserção |
|---|---|
| `ForceProof_HoverValido_Grava` | A regra do estado recebe o valor; o resto do arquivo é igual byte a byte |
| `ForceProof_HoverPerdeParaImportant_Recusa` | `.c{color:red !important} .c:hover{color:blue}`: recusa `NO_EFFECT`, `vence:` cita `.c`, arquivo intacto |
| `ForceProof_HoverPerdeParaHover_Recusa` | `.c.c:hover{color:green}` também está na folha. Com uma mudança montada no teste, em `state.changes`, para o bloco de `.c:hover`, a prova recusa e `vence:` cita `.c.c:hover`. |
| `ForceProof_DepoisDeGravar_PalcoMostraOArquivo` | Gravada com o estado solto, forçar mostra o valor novo; gravada com ele ligado, soltar mostra o normal; gravada uma mudança normal de `.c`, forçar hover mostra a cor de `.c:hover`; desfazer a gravação volta aos valores antigos. Com uma edição pendente na mesma propriedade, revertê-la mostra o valor do arquivo |
| `ForceProof_SemEstado_GravacaoComoHoje` | Sem estado forçado desde a carga, gravar e desfazer não mudam o texto do `<style>` do palco, e o estilo direto fica como hoje |
| `ForceProof_NormalHoverEFoco_OsTresGravam` | Mesma propriedade em `.c`, `.c:hover` e `.c:focus`, uma gravação, nenhuma recusa |
| `ForceProof_RegraDeListaMudaONormal_Avisa` | `.c:hover, .d{…}` com um `.d` na página: `SIDE_EFFECT` |
| `ForceProof_EstadoSoltoOuLigado_MesmoResultado` | Salvar com o estado solto e com ele ligado grava o mesmo texto; uma mudança normal salva com o estado ligado também |
| `ForceProof_CopiasSemRestos` | Depois da prova, nenhum `[data-proof-host]`, e as marcas do palco são as de antes |
| `ForceProof_DepoisDeGravar_GrupoIntacto` | Com hover pendente em dois `.c`, gravar outro arquivo: `ids` continua com 2 |
| `ForceProof_OutroLayout_Prova` | Mudança de hover pendente em outro layout, num projeto de dois layouts, grava. Gravar em A, ir para B e forçar um estado: o atributo `style` de cada elemento de B não muda |
| `ForcePending_Recarga_VoltaInvisivel` | Recarregada, a mudança está na lista, o elemento mostra o valor normal e Salvar grava |
| `ForceReal_TresProjetos` | Em `student-dashboard`, `traval` e `vcard-portfolio`, por `connectFixture`: editar uma propriedade de uma regra `:hover` da folha, provar e conferir que só a linha dela mudou |

- [ ] **Step 3:** implementar.
  - `twinCopies` tira as marcas da raiz clonada e do host antes de `paint`, e aplica `mark` antes de cancelar as animações.
  - `proveLayout`: primeiro a rodada de hoje, com `paint` só das mudanças sem `states` e `props` de todas; depois uma por conjunto distinto de `states`. Na de estado, `mark` nas duas cópias com os alvos; `paint` aplica as normais e as que têm `forceMarks(c.states).self` contido no da rodada, as de estado por último; a comparação fica nos alvos e propriedades das mudanças daquele conjunto. Os resultados são concatenados.
  - A ordem, `unreached` e `winnerText` usam `hitsWith` com os `states` da mudança e a origem que cada um já usa hoje: a do layout, a de uma regra só e a dos textos novos.
  - `syncStage()`: `textContent` do `<style>` do palco recebe `styleFor(textos atuais dos arquivos)`, e o estilo direto das mudanças já gravadas em `.css`, normais e de estado, só das entradas do histórico com o `layoutId` ativo e gravadas desde a carga atual (o `loadSeq` fica na entrada), volta a `fromInline`, sem passar pelo filtro. Mudanças de template (`isTplChange`) ficam. As pendentes são repintadas depois, com `fromInline` rebaseado para o valor de antes das gravadas.
  - `setForce` chama `syncStage()` na primeira vez que liga um estado desde a carga do layout. A partir daí, até a próxima carga, `approve` e `restoreFiles` também a chamam no fim. Sem nenhum estado forçado desde a carga, o caminho de gravação é o de hoje, linha por linha; a tela atual não força estados.
- [ ] **Step 4:** `forced-state`, `effect-proof`, `apply-flow`, `write-faults`, `undo-redo`, `pending-persist`, `layouts` e `npm test` verdes.
- [ ] **Step 5:** anotar no relatório da task o tempo de `proveLayout` com 0 e com 1 mudança de estado em `plain-admin`, mediana de 5.
- [ ] **Step 6:** commit `feat(S12.4a): prove and restore edits of a forced state (S12.4a Task 4)`.

### Task 5: Chave, preferências e fontes

**Files:**
- Modify: `lib/layers-core.js`; `index.html` (`UI_KEYS`, `loadUi`, estado inicial, `uiSnapshot`, `sanitizeUi`); `scripts/vendor-assets.py`, `fonts/`
- Test: `test/mesa.test.js`, `e2e/mesa.spec.js`

**Interfaces:**
- Produces: `LayersCore.uiMode(search) -> 'mesa' | 'atual'`; `LayersCore.MESA_DEFAULTS = { theme: 'Mesa de luz' }`; `LayersCore.mesaPrefs(raw) -> object`, sempre objeto novo; constante `UI` e `state.mesa`.

- [ ] **Step 1:** unit.

```js
it.each([['?ui=mesa', 'mesa'], ['?layers=a/&ui=mesa', 'mesa'], ['?ui=mesa&embed=atlas', 'mesa'], ['?ui=mesa&ui=x', 'mesa'],
  ['', 'atual'], ['?ui=Mesa', 'atual'], ['?ui=', 'atual'], ['?ui=x&ui=mesa', 'atual'], [undefined, 'atual']])(
  'uiMode_%s_%s', (a, b) => expect(core.uiMode(a)).toBe(b));
it.each([[undefined], [null], [[]], ['x'], [{}], [{ theme: 'toString' }], [{ theme: 3, extra: 1 }]])(
  'mesaPrefs_Invalido_DevolveOPadrao', (raw) => expect(core.mesaPrefs(raw)).toEqual({ theme: 'Mesa de luz' }));
```

- [ ] **Step 2:** E2E `Mesa_Preferencias_SobrevivemATelaAtual`: com `ui.mesa = { theme: 'Mesa de luz' }` semeado, abrir a tela atual, mudar um ajuste dela e ler `layers/v1/ui`: `mesa` igual e o ajuste gravado. `Mesa_PreferenciaCorrompida_NaoDerruba`: `mesa: null` e `mesa: []` abrem as duas telas sem erro no console. `Mesa_NaoMexeNaTelaAtual`: com `theme`, `colOpen` e `spacing` semeados, mudar os três no estado da Mesa e gravar: em `layers/v1/ui`, só `mesa` pode diferir. `Mesa_ExportaEImporta`: `sanitizeUi` e o texto exportado levam `mesa` validada.
- [ ] **Step 3:** implementar. Os temas aceitos ficam em `MESA_THEMES`, no core, só com `'Mesa de luz'` nesta fatia. Na Mesa, `uiSnapshot()` devolve `{ ...CONF.ui, mesa }`: as outras chaves como foram lidas na carga.
- [ ] **Step 4:** fontes: um conjunto novo em `FONT_SETS`, saída `fonts/mesa.css`, com `Archivo:wght@400;500;600;700` e `Spline+Sans+Mono:wght@400;500`. Rodar o script e descartar qualquer mudança nos outros dois conjuntos. O `<link>` entra depois do de `fonts/fonts.css`. Conferir em E2E que o carregamento não pede nada fora de `localhost:5180` e que, sem `?ui`, nenhum `.woff2` novo é baixado.
- [ ] **Step 5:** `npm test` e `mesa.spec.js` verdes; commit `feat(S12.4a): ui=mesa key, preferences and fonts (S12.4a Task 5)`.

### Task 6: Raiz da Mesa com palco plano

**Files:**
- Modify: `index.html` (template, da raiz em L38 até o host da página, `renderVals`, `onKey`, `applyTheme`, `restoreSession`)
- Create: `e2e/mesa-helpers.js`
- Test: `e2e/mesa.spec.js`

**Interfaces:**
- Consumes: `UI`, `state.mesa`.
- Produces: `atualVals()` e `mesaVals()`; `data-ui="mesa"` na raiz nova; `MESA_KEYS`, lista de ids de `ACTIONS`; `openMesa(page, fixture)` em `mesa-helpers.js`.

- [ ] **Step 1:** guardar a referência: num worktree do commit-base, um script grava o `outerHTML` do app, sem o host da página, em `student-dashboard` e `multi-layout`, e os dois arquivos entram em commit antes de o template mudar. O teste `Atual_SemUi_DomIgual` só lê e falha se o arquivo faltar. A comparação é feita com os atributos `data-dc-tpl` e as classes `scp…` retirados dos dois lados. Os arquivos ficam em `e2e/data/`.
- [ ] **Step 2:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_ComUi_SoUmaRaiz` | Um `[data-ui="mesa"]`; nenhum nó da raiz atual; sem erro no console |
| `Mesa_Abertura_Plana` | `state.flat` é `true`, giro e inclinação 0, também com uma sessão gravada em 3D |
| `Mesa_Selecao_PorClique` | Clique real num plano muda `selId` |
| `Mesa_Teclas_SoAsQueMostram` | `?`, `p`, `m` e `r` com pendência não mudam o estado; botão direito não abre `ctx`; depois disso, `q` ainda gira e Ctrl+Z desfaz |
| `Mesa_ErroDeCarga_Aparece` | Pasta sem `layers.json`: o texto de `loadError` está na tela |
| `Mesa_Aviso_Aparece` | `toast('x')` aparece com `role="status"` |
| `Mesa_EditaHover_AtualGrava` | Editar um hover com `ui=mesa`, abrir sem `?ui`, salvar lá: a regra `:hover` do arquivo muda |
| `Mesa_ComEmbed_MesmaTela` | `ui=mesa&embed=atlas` abre a Mesa |

- [ ] **Step 3:** implementar.
  - As raízes de L38 até antes do host da página ficam num `<sc-if value="{{ uiAtual }}">`; a nova, em `<sc-if value="{{ uiMesa }}">`; `pageRef` fora das duas.
  - `renderVals()` devolve os valores comuns (`uiAtual`, `uiMesa`, `pageRef`, `pageWpx`, `pageHpx`, `stageRef`, `scene` e os eventos do palco, extraídos para `stageVals()`) mais os da tela ativa. `atualVals()` é o corpo de hoje, só movido.
  - Raiz: grade `55px 1fr`; cabeçalho `Layers` e nome do projeto; palco com `stageRef`, os mesmos eventos de L202, menos `onContextMenu`, e `{{ scene }}`; aviso e erro de carga.
  - Cores de `Main.dc.html`, tema Mesa de luz: mesa `#D3DCE1`, painel `#F6F9FA`, campo `#E4EBEE`, tinta `#13222C`, sub `#465864`, linha `#C5D0D6`, seleção `#C4154A`; Archivo 14 px. `applyTheme`, na Mesa, dá às variáveis lidas por `scene` e `Plane` os valores desta tabela.
  - `MESA_KEYS`: `panLeft`, `panRight`, `panUp`, `panDown`, `layerUp`, `layerDown`, `orbitLeft`, `orbitRight`, `tiltUp`, `tiltDown`, `zoomIn`, `zoomOut`, `frame`, `center`, `resetView`, `escape`. `reload` fica fora: com pendência, abre uma confirmação que a Mesa ainda não desenha. Desfazer e refazer seguem ligados.
- [ ] **Step 4:** capturas em 1440 × 900 de `student-dashboard` e `plain-admin`, comparadas ao palco e ao cabeçalho de `Main.dc.html` no estado plano. As diferenças vão para o relatório da task.
- [ ] **Step 5:** `mesa.spec.js`, `menu-open`, `onkey-keys`, `appearance-defaults`, `tooltips` e `npm test` verdes.
- [ ] **Step 6:** commit `feat(S12.4a): Light Table root with a flat stage (S12.4a Task 6)`.

### Task 7: Órbita comparada

**Files:**
- Modify: `e2e/perf.spec.js`, `e2e/perf-helpers.js`

- [ ] **Step 1:** `Orbit_Mesa_NoMaximo1p1DaAtual`: projeto `traval`, as duas telas com `flat: false`, a mesma separação e a mesma câmera, o mesmo arrasto de `Orbit_Drag_RecordsFrameInterval`, 5 rodadas alternadas por tela na mesma execução. Asserção: mediana da Mesa ≤ 1,1 × a da atual, em tempo da thread principal por movimento do mouse. O intervalo entre quadros é só registrado.
- [ ] **Step 2:** rodar três vezes. Se falhar, a causa é medida antes de qualquer mudança; o limite não muda.
- [ ] **Step 3:** commit `test(S12.4a): orbit cost of the Light Table against the current screen (S12.4a Task 7)`.

### Task 8: Paridade, documentação e fechamento

**Files:**
- Create: `docs/s12-parity.md`, `test/parity.test.js`
- Modify: `CLAUDE.md`, `.claude/skills/layers-ui-mock/SKILL.md`, `docs/ARCHITECTURE.md`, `docs/LOCAL-SETUP.md`, `docs/RELEASE-CHECKLIST.md`, `docs/design/s12-light-table/README.md`, a spec (as-built)
- Modify: `changelog.d/feature-261228-0-s12-4-light-table-screen.md`

- [ ] **Step 1:** `test/parity.test.js`: a tabela da seção Layers tem as colunas Função, Grupo, Folha, Teste na tela nova e Situação; 58 funções sem repetição; `Situação` é `na Mesa` ou `só na atual`; cada linha `na Mesa` cita um título de teste que existe em `e2e/`. Rodar e ver falhar.
- [ ] **Step 2:** escrever a lista a partir do inventário do [text-spec](../../text-specs/2026-12-25-s12-light-table-redesign.md), separando por ponto e vírgula. São 58, porque "Mostrar só um nível; realce ao pousar no nível" é uma função só. Só ficam `na Mesa` as funções que a Task 6 testa.
- [ ] **Step 3:** documentos. `CLAUDE.md`: exceção ao visual congelado para `?ui=mesa`, completando a linha da S12.3 se ela existir. `layers-ui-mock`: dois canvases, `TMb683EkXdmuLXLHqCvcLm` para a Mesa e `YAjnzs8CsEDpSbwpn5CCuJ` para a tela atual até a S12.12. ARCHITECTURE: raízes, estado forçado, prova. LOCAL-SETUP: `fonts/mesa.css` e a chave `mesa`. Checklist § E: `?ui=mesa` e o caso de `:hover`. Fragmento com `### Perf` medido nas Tasks 4 e 7.
- [ ] **Step 4:** `npm test` e a suíte E2E do Chromium; devolver `exit_code`, totais e nomes dos que falharam.
- [ ] **Step 5:** comparar as falhas, nome a nome, com as de `develop` rodada no commit-base com o mesmo comando. Um nome que só falha na branch é investigado; `Orbit_Mesa_NoMaximo1p1DaAtual` nunca é tratado como conhecido.
- [ ] **Step 6:** commit `docs(S12.4a): parity list, Light Table exception and as-built (S12.4a Task 8)`. A linha da folha só vira `done` no fechamento.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1-3, 5-7 | gen | Standard | Workhorse | interfaces e casos fechados |
| 4 | gen | Architectural | Architect | a prova decide o que entra no arquivo; duas rodadas e cópias |
| 8.4 | gen | Mechanical | Executor | roda as suítes e resume, com `exit_code` |
| 8.1-8.3, 8.5, 8.6 | gen | Standard | Workhorse | teste, comparação e prosa |
| 1-8 | review | Architectural | Architect | gravar na regra errada tem custo de erro alto |
| Pre-merge review | review | Architectural | Architect | branch inteira |

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — o trabalho já é rastreado pela folha S12.4a do roadmap.

> [!DECISION] phase-intake
> Classificação: **micro** `S12.4a` sob **S12.4**, registrada nesta branch. Destino: Unreleased. Não é fork.

> [!DECISION] execution
> Method: Default **Subagent-driven**. A linha Mechanical vai para o `executor`.
