# Implementation Report — s10-8-estilo-trecho

- **Branch:** `feature/261207-0-s10-8-estilo-trecho`
- **Range:** `2c54404..HEAD`
- **Período:** 2026-12-07 10:34 → 2026-12-07 15:55
- **Status:** `final`
- **Spec:** [docs\superpowers\specs\2026-12-07-s10-8-estilo-trecho-design.md](../specs/2026-12-07-s10-8-estilo-trecho-design.md)
- **Gerado em:** 2026-12-07 15:56

## Resumo

**S10.8 · Destaque de um trecho de texto no editor do `ve/` (design)**

title: "S10.8 — Destaque de um trecho de texto — design" type: spec solution: Layers status: implemented created: 2026-12-07 Um botão "Destacar trecho" sob cada campo de texto do painel grava `==trecho==` em volta da seleção, ou tira a marca. A página do host desenha o destaque; o editor só escreve a marca. Pedido, respostas e mock escolhido: [text spec](../../text-specs/2026-12-07-s10-8-estilo-trecho.md). O site bm (S4.6 do repositório bm) já desenha `==trecho==` como destaque, com `hl()` em `main.js`, mas só nos resultados de experiência (`exp.stops.<id>.res.<n>`) e nas descrições das etapas…

## Solicitação & Spec

### Solicitação original

---
title: "S10.8 — Estilo aplicado a um trecho de texto"
type: text-spec
solution: Layers
created: 2026-12-07
level: meso
---

##### Text spec — Aplicar estilo a um trecho selecionado no editor do `ve/`

Pedido original, literal. Veio de um comentário no artefato do site bm, âncora `#tp-sie`.

```text
Neste quadro de descrições, destacar, nos bullets, os tópicos importantes com texto sublinhado e cor do tema. Ex; "tempo de integração de soluções... clientes", "de 6 dias para 5-10 minutos", "+2-5% de interações diárias e menos consulta a superiores", "renovação de contrato" "confiança do cliente". Crie um estilo para isso para que na edição manual eu possa selecionar o estilo para o texto selecionado na ediçãi visual de elementos.
```

###### Respostas

| Pergunta | Escolha |
|---|---|
| Onde implementar a seleção de trecho | Recurso no `Layers/ve`, não no código do site |
| O que fica no bm | O resto do pedido: o estilo de destaque e os trechos marcados (bm S4.6) |
| Onde o usuário seleciona o trecho | No campo "Texto" do painel, com o botão "Destacar trecho" |

###### Mock escolhido

```text
+-- Texto ---------------------------------+
| Texto PT (na tela)                       |
| +--------------------------------------+ |
| | Integracao [de 6 dias para 5-10 min] | |  <- selecao
| +--------------------------------------+ |
| [ Destacar trecho ]                      |
+------------------------------------------+

Campo, depois do clique : Integracao ==de 6 dias para 5-10 min==
Pagina                  : trecho sublinhado, na cor do tema
Trecho ja marcado       : o botao vira [ Tirar destaque ]
```

###### Ponto de partida

| Hoje | Consequência |
|---|---|
| O texto é puro do campo até o estado salvo; `applyTxt` cria só nós de texto e `<br>` | Falta formato para marcar um trecho |
| Estilos nomeados valem para o elemento inteiro, e `PROPS` não tem `text-decoration` | Falta estilo por trecho |
| O site bm passa a renderizar `==trecho==` no texto puro (S4.6) | Proposta a decidir na spec: o editor grava essa marca em volta da seleção, sem HTML no estado |

###### Dependências

- S10.4 (registro único de ações e atalhos): a ação nova entra no registro, e as duas leaves mexem em `ve-editor.js`.
- Mock aprovado antes da spec.

### Spec definida

**S10.8 · Destaque de um trecho de texto no editor do `ve/` (design)**

title: "S10.8 — Destaque de um trecho de texto — design" type: spec solution: Layers status: implemented created: 2026-12-07 Um botão "Destacar trecho" sob cada campo de texto do painel grava `==trecho==` em volta da seleção, ou tira a marca. A página do host desenha o destaque; o editor só escreve a marca. Pedido, respostas e mock escolhido: [text spec](../../text-specs/2026-12-07-s10-8-estilo-trecho.md). O site bm (S4.6 do repositório bm) já desenha `==trecho==` como destaque, com `hl()` em `main.js`, mas só nos resultados de experiência (`exp.stops.<id>.res.<n>`) e nas descrições das etapas…

[Ver spec completa: `docs\superpowers\specs\2026-12-07-s10-8-estilo-trecho-design.md`](../specs/2026-12-07-s10-8-estilo-trecho-design.md)

## Mudanças

### Added (8)

- `changelog.d/feature-261207-0-s10-8-estilo-trecho.md` (+15/-0, doc)
- `docs/superpowers/plans/2026-12-07-s10-8-estilo-trecho.md` (+555/-0, doc)
- `docs/superpowers/specs/2026-12-07-s10-8-estilo-trecho-design.md` (+195/-0, test)
- `docs/text-specs/2026-12-07-s10-8-estilo-trecho.md` (+52/-0, doc)
- `ve/e2e/ve-mark.spec.js` (+244/-0, src)
- `ve/fixtures/mark-adapter.js` (+38/-0, src)
- `ve/fixtures/mark.html` (+23/-0, other)
- `ve/test/ve-mark.test.js` (+50/-0, test)

### Changed (8)

- `docs/_index.md` (+5/-4, doc)
- `docs/roadmap.config.json` (+2/-1, doc)
- `docs/roadmap.data.json` (+27/-1, doc)
- `docs/roadmap.md` (+1/-0, doc)
- `ve/README.md` (+3/-1, doc)
- `ve/adapters/bm-site.js` (+1/-0, src)
- `ve/ve-editor.css` (+1/-0, other)
- `ve/ve-editor.js` (+67/-6, src)

### Changelog fragment

**Added:**
- Editor do `ve/`: botão "Destacar trecho" sob o campo de texto grava `==trecho==` em volta da seleção (ou tira), nos textos em que o adaptador declara `text.marks`. (#104)

**Fixed:**
- Editor do `ve/`: um Ctrl+Z ou refazer no campo de texto do painel que traria um valor que o campo nunca teve para o elemento e idioma mostrados agora é ignorado, também em textos não vinculados. Antes, o texto de um elemento podia ser gravado em outro. (#104)
- Editor do `ve/`: um campo de texto do painel com foco agora é atualizado quando passa a mostrar outro elemento ou idioma. Antes, o texto antigo podia ser gravado no novo. (#104)

**Perf:**
- estimated — a cada mudança de seleção, digitação ou preenchimento do painel, até 2 chamadas de `text.marks` e 2 de `VE.mark` (até 4 passadas de expressão regular sobre textos curtos), e o preenchimento do painel chama `text.marks` mais uma vez para a dica; cada campo guarda os valores que teve para o elemento e idioma mostrados (um texto por tecla, até mudar o elemento selecionado ou o idioma), custo irrelevante em textos curtos; o runtime dos visitantes não muda.

## Arquivos tocados

### src (4)

- [`ve/adapters/bm-site.js`](../../../ve/adapters/bm-site.js) — M (+1/-0)
- [`ve/e2e/ve-mark.spec.js`](../../../ve/e2e/ve-mark.spec.js) — A (+244/-0)
- [`ve/fixtures/mark-adapter.js`](../../../ve/fixtures/mark-adapter.js) — A (+38/-0)
- [`ve/ve-editor.js`](../../../ve/ve-editor.js) — M (+67/-6)

### test (2)

- [`docs/superpowers/specs/2026-12-07-s10-8-estilo-trecho-design.md`](../specs/2026-12-07-s10-8-estilo-trecho-design.md) — A (+195/-0)
- [`ve/test/ve-mark.test.js`](../../../ve/test/ve-mark.test.js) — A (+50/-0)

### doc (8)

- [`changelog.d/feature-261207-0-s10-8-estilo-trecho.md`](../../../changelog.d/feature-261207-0-s10-8-estilo-trecho.md) — A (+15/-0)
- [`docs/_index.md`](../../_index.md) — M (+5/-4)
- [`docs/roadmap.config.json`](../../roadmap.config.json) — M (+2/-1)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+27/-1)
- [`docs/roadmap.md`](../../roadmap.md) — M (+1/-0)
- [`docs/superpowers/plans/2026-12-07-s10-8-estilo-trecho.md`](../plans/2026-12-07-s10-8-estilo-trecho.md) — A (+555/-0)
- [`docs/text-specs/2026-12-07-s10-8-estilo-trecho.md`](../../text-specs/2026-12-07-s10-8-estilo-trecho.md) — A (+52/-0)
- [`ve/README.md`](../../../ve/README.md) — M (+3/-1)

### other (2)

- [`ve/fixtures/mark.html`](../../../ve/fixtures/mark.html) — A (+23/-0)
- [`ve/ve-editor.css`](../../../ve/ve-editor.css) — M (+1/-0)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`ve/test/ve-mark.test.js`](../../../ve/test/ve-mark.test.js)

## Commits ↔ changelog

- **Added:** Editor do `ve/`: botão "Destacar trecho" sob o campo de texto grava `==trecho==` em volta da seleção (ou tira), nos textos em que o adaptador declara `text.marks`. (#104)
  - [`dbbeef3`](https://github.com/brunomaida/Layers/commit/dbbeef3f6d5ef5c13130353de7d7860ac550546c) Merge branch 'develop' into feature/261207-0-s10-8-estilo-trecho
  - [`40bde4d`](https://github.com/brunomaida/Layers/commit/40bde4d01ff6bc8e7e617e1527e6448424a6aa80) feat(ve): mark a selected phrase from the text field (S10.8 Task 2)
- **Fixed:** Editor do `ve/`: um Ctrl+Z ou refazer no campo de texto do painel que traria um valor que o campo nunca teve para o elemento e idioma mostrados agora é ignorado, também em textos não vinculados. Antes, o texto de um elemento podia ser gravado em outro. (#104)
  - [`878a727`](https://github.com/brunomaida/Layers/commit/878a727732c00bcb5fbe209d86190abbdefead49) docs(S10.8): start the leaf
  - [`8c1642c`](https://github.com/brunomaida/Layers/commit/8c1642c625f256cf767747ff9d8f219856e3bddb) docs(S10.8): add the request and scope answers
  - [`433f7fe`](https://github.com/brunomaida/Layers/commit/433f7fe524c8e026fc0fa424d1cabd75e23a0847) docs(S10.8): rebuild the tracker
  - [`dbbeef3`](https://github.com/brunomaida/Layers/commit/dbbeef3f6d5ef5c13130353de7d7860ac550546c) Merge branch 'develop' into feature/261207-0-s10-8-estilo-trecho
  - [`87c9d42`](https://github.com/brunomaida/Layers/commit/87c9d4270f504e20172864468b3bad849bb2c10f) docs(S10.8): record the chosen selection mock
  - [`c653eee`](https://github.com/brunomaida/Layers/commit/c653eee79ae5c6a262485ef50d0978400da92fb0) docs(S10.8): draft the phrase highlight design spec
  - [`2012a70`](https://github.com/brunomaida/Layers/commit/2012a7099f9b4d986a73b3efbf63e8a2ab0438b8) docs(S10.8): rebuild the tracker
  - [`96e52ad`](https://github.com/brunomaida/Layers/commit/96e52ad0c03f6bf0077388add35f3d8c0f86cb38) docs(S10.8): apply the design spec review
  - [`ac6ad4c`](https://github.com/brunomaida/Layers/commit/ac6ad4c22d80e1a01688ab7250b8df235c76cbdd) docs(S10.8): approve the phrase highlight design spec (#104)
  - [`f85d243`](https://github.com/brunomaida/Layers/commit/f85d2432af0c1cdaad706a1b23269e5d33532758) docs(S10.8): add the implementation plan (#104)
  - [`bc706a2`](https://github.com/brunomaida/Layers/commit/bc706a258e4c3bfad677c1d730b007abe04cfaa6) feat(ve): add the pure phrase mark function (S10.8 Task 1)
  - [`d382bf6`](https://github.com/brunomaida/Layers/commit/d382bf6f86eefc600ba05c40c4db53f4e363e5e9) docs(S10.8): refuse a mark removal that would form another mark (#104)
  - [`dcbd52d`](https://github.com/brunomaida/Layers/commit/dcbd52d795bbd539c96882d7cc73651c17e438fb) fix(ve): refuse a mark removal that would form another mark (S10.8 Task 1)
  - [`40bde4d`](https://github.com/brunomaida/Layers/commit/40bde4d01ff6bc8e7e617e1527e6448424a6aa80) feat(ve): mark a selected phrase from the text field (S10.8 Task 2)
  - [`1d2594b`](https://github.com/brunomaida/Layers/commit/1d2594b123845e8861b9bbe4a0136cd4b96ec5b8) docs(S10.8): record the undo guard actually needed (#104)
  - [`09e4f79`](https://github.com/brunomaida/Layers/commit/09e4f798c85a733cc1e408335a0e26f129e04866) fix(ve): keep the field undo history across the climb (S10.8 Task 2)
  - [`412bab5`](https://github.com/brunomaida/Layers/commit/412bab5d3421fe7fad7f0c255163b701da1cd551) docs(ve): document the phrase mark (S10.8 Task 3)
  - [`f636c6c`](https://github.com/brunomaida/Layers/commit/f636c6c4b40fafc2d3de849078acb7c269647db5) docs(ve): limit the null cases to the add path (S10.8 Task 3)
  - [`5b92750`](https://github.com/brunomaida/Layers/commit/5b92750b1f7799809f560a52dd449ed9679ef854) docs(S10.8): follow the texts the bm site highlights today (#104)
  - [`5b3a961`](https://github.com/brunomaida/Layers/commit/5b3a961e028c8359dcfc3dc41d0488d6c71542e1) fix(ve): apply the S10.8 final review
  - [`a5e0464`](https://github.com/brunomaida/Layers/commit/a5e0464e8667e143f1ac519a33382182caefb486) docs(S10.8): record the as-built design and the second fix (#104)
- **Fixed:** Editor do `ve/`: um campo de texto do painel com foco agora é atualizado quando passa a mostrar outro elemento ou idioma. Antes, o texto antigo podia ser gravado no novo. (#104)
  - [`878a727`](https://github.com/brunomaida/Layers/commit/878a727732c00bcb5fbe209d86190abbdefead49) docs(S10.8): start the leaf
  - [`8c1642c`](https://github.com/brunomaida/Layers/commit/8c1642c625f256cf767747ff9d8f219856e3bddb) docs(S10.8): add the request and scope answers
  - [`433f7fe`](https://github.com/brunomaida/Layers/commit/433f7fe524c8e026fc0fa424d1cabd75e23a0847) docs(S10.8): rebuild the tracker
  - [`dbbeef3`](https://github.com/brunomaida/Layers/commit/dbbeef3f6d5ef5c13130353de7d7860ac550546c) Merge branch 'develop' into feature/261207-0-s10-8-estilo-trecho
  - [`87c9d42`](https://github.com/brunomaida/Layers/commit/87c9d4270f504e20172864468b3bad849bb2c10f) docs(S10.8): record the chosen selection mock
  - [`c653eee`](https://github.com/brunomaida/Layers/commit/c653eee79ae5c6a262485ef50d0978400da92fb0) docs(S10.8): draft the phrase highlight design spec
  - [`2012a70`](https://github.com/brunomaida/Layers/commit/2012a7099f9b4d986a73b3efbf63e8a2ab0438b8) docs(S10.8): rebuild the tracker
  - [`96e52ad`](https://github.com/brunomaida/Layers/commit/96e52ad0c03f6bf0077388add35f3d8c0f86cb38) docs(S10.8): apply the design spec review
  - [`ac6ad4c`](https://github.com/brunomaida/Layers/commit/ac6ad4c22d80e1a01688ab7250b8df235c76cbdd) docs(S10.8): approve the phrase highlight design spec (#104)
  - [`f85d243`](https://github.com/brunomaida/Layers/commit/f85d2432af0c1cdaad706a1b23269e5d33532758) docs(S10.8): add the implementation plan (#104)
  - [`bc706a2`](https://github.com/brunomaida/Layers/commit/bc706a258e4c3bfad677c1d730b007abe04cfaa6) feat(ve): add the pure phrase mark function (S10.8 Task 1)
  - [`d382bf6`](https://github.com/brunomaida/Layers/commit/d382bf6f86eefc600ba05c40c4db53f4e363e5e9) docs(S10.8): refuse a mark removal that would form another mark (#104)
  - [`dcbd52d`](https://github.com/brunomaida/Layers/commit/dcbd52d795bbd539c96882d7cc73651c17e438fb) fix(ve): refuse a mark removal that would form another mark (S10.8 Task 1)
  - [`40bde4d`](https://github.com/brunomaida/Layers/commit/40bde4d01ff6bc8e7e617e1527e6448424a6aa80) feat(ve): mark a selected phrase from the text field (S10.8 Task 2)
  - [`1d2594b`](https://github.com/brunomaida/Layers/commit/1d2594b123845e8861b9bbe4a0136cd4b96ec5b8) docs(S10.8): record the undo guard actually needed (#104)
  - [`09e4f79`](https://github.com/brunomaida/Layers/commit/09e4f798c85a733cc1e408335a0e26f129e04866) fix(ve): keep the field undo history across the climb (S10.8 Task 2)
  - [`412bab5`](https://github.com/brunomaida/Layers/commit/412bab5d3421fe7fad7f0c255163b701da1cd551) docs(ve): document the phrase mark (S10.8 Task 3)
  - [`f636c6c`](https://github.com/brunomaida/Layers/commit/f636c6c4b40fafc2d3de849078acb7c269647db5) docs(ve): limit the null cases to the add path (S10.8 Task 3)
  - [`5b92750`](https://github.com/brunomaida/Layers/commit/5b92750b1f7799809f560a52dd449ed9679ef854) docs(S10.8): follow the texts the bm site highlights today (#104)
  - [`5b3a961`](https://github.com/brunomaida/Layers/commit/5b3a961e028c8359dcfc3dc41d0488d6c71542e1) fix(ve): apply the S10.8 final review
  - [`a5e0464`](https://github.com/brunomaida/Layers/commit/a5e0464e8667e143f1ac519a33382182caefb486) docs(S10.8): record the as-built design and the second fix (#104)
- **Perf:** estimated — a cada mudança de seleção, digitação ou preenchimento do painel, até 2 chamadas de `text.marks` e 2 de `VE.mark` (até 4 passadas de expressão regular sobre textos curtos), e o preenchimento do painel chama `text.marks` mais uma vez para a dica; cada campo guarda os valores que teve para o elemento e idioma mostrados (um texto por tecla, até mudar o elemento selecionado ou o idioma), custo irrelevante em textos curtos; o runtime dos visitantes não muda.
  - [`bc706a2`](https://github.com/brunomaida/Layers/commit/bc706a258e4c3bfad677c1d730b007abe04cfaa6) feat(ve): add the pure phrase mark function (S10.8 Task 1)
  - [`d382bf6`](https://github.com/brunomaida/Layers/commit/d382bf6f86eefc600ba05c40c4db53f4e363e5e9) docs(S10.8): refuse a mark removal that would form another mark (#104)
  - [`dcbd52d`](https://github.com/brunomaida/Layers/commit/dcbd52d795bbd539c96882d7cc73651c17e438fb) fix(ve): refuse a mark removal that would form another mark (S10.8 Task 1)
  - [`40bde4d`](https://github.com/brunomaida/Layers/commit/40bde4d01ff6bc8e7e617e1527e6448424a6aa80) feat(ve): mark a selected phrase from the text field (S10.8 Task 2)
  - [`412bab5`](https://github.com/brunomaida/Layers/commit/412bab5d3421fe7fad7f0c255163b701da1cd551) docs(ve): document the phrase mark (S10.8 Task 3)

### Todos os commits

- [`878a727`](https://github.com/brunomaida/Layers/commit/878a727732c00bcb5fbe209d86190abbdefead49) docs(S10.8): start the leaf
- [`8c1642c`](https://github.com/brunomaida/Layers/commit/8c1642c625f256cf767747ff9d8f219856e3bddb) docs(S10.8): add the request and scope answers
- [`433f7fe`](https://github.com/brunomaida/Layers/commit/433f7fe524c8e026fc0fa424d1cabd75e23a0847) docs(S10.8): rebuild the tracker
- [`dbbeef3`](https://github.com/brunomaida/Layers/commit/dbbeef3f6d5ef5c13130353de7d7860ac550546c) Merge branch 'develop' into feature/261207-0-s10-8-estilo-trecho
- [`87c9d42`](https://github.com/brunomaida/Layers/commit/87c9d4270f504e20172864468b3bad849bb2c10f) docs(S10.8): record the chosen selection mock
- [`c653eee`](https://github.com/brunomaida/Layers/commit/c653eee79ae5c6a262485ef50d0978400da92fb0) docs(S10.8): draft the phrase highlight design spec
- [`2012a70`](https://github.com/brunomaida/Layers/commit/2012a7099f9b4d986a73b3efbf63e8a2ab0438b8) docs(S10.8): rebuild the tracker
- [`96e52ad`](https://github.com/brunomaida/Layers/commit/96e52ad0c03f6bf0077388add35f3d8c0f86cb38) docs(S10.8): apply the design spec review
- [`ac6ad4c`](https://github.com/brunomaida/Layers/commit/ac6ad4c22d80e1a01688ab7250b8df235c76cbdd) docs(S10.8): approve the phrase highlight design spec (#104)
- [`f85d243`](https://github.com/brunomaida/Layers/commit/f85d2432af0c1cdaad706a1b23269e5d33532758) docs(S10.8): add the implementation plan (#104)
- [`bc706a2`](https://github.com/brunomaida/Layers/commit/bc706a258e4c3bfad677c1d730b007abe04cfaa6) feat(ve): add the pure phrase mark function (S10.8 Task 1)
- [`d382bf6`](https://github.com/brunomaida/Layers/commit/d382bf6f86eefc600ba05c40c4db53f4e363e5e9) docs(S10.8): refuse a mark removal that would form another mark (#104)
- [`dcbd52d`](https://github.com/brunomaida/Layers/commit/dcbd52d795bbd539c96882d7cc73651c17e438fb) fix(ve): refuse a mark removal that would form another mark (S10.8 Task 1)
- [`40bde4d`](https://github.com/brunomaida/Layers/commit/40bde4d01ff6bc8e7e617e1527e6448424a6aa80) feat(ve): mark a selected phrase from the text field (S10.8 Task 2)
- [`1d2594b`](https://github.com/brunomaida/Layers/commit/1d2594b123845e8861b9bbe4a0136cd4b96ec5b8) docs(S10.8): record the undo guard actually needed (#104)
- [`09e4f79`](https://github.com/brunomaida/Layers/commit/09e4f798c85a733cc1e408335a0e26f129e04866) fix(ve): keep the field undo history across the climb (S10.8 Task 2)
- [`412bab5`](https://github.com/brunomaida/Layers/commit/412bab5d3421fe7fad7f0c255163b701da1cd551) docs(ve): document the phrase mark (S10.8 Task 3)
- [`f636c6c`](https://github.com/brunomaida/Layers/commit/f636c6c4b40fafc2d3de849078acb7c269647db5) docs(ve): limit the null cases to the add path (S10.8 Task 3)
- [`5b92750`](https://github.com/brunomaida/Layers/commit/5b92750b1f7799809f560a52dd449ed9679ef854) docs(S10.8): follow the texts the bm site highlights today (#104)
- [`5b3a961`](https://github.com/brunomaida/Layers/commit/5b3a961e028c8359dcfc3dc41d0488d6c71542e1) fix(ve): apply the S10.8 final review
- [`a5e0464`](https://github.com/brunomaida/Layers/commit/a5e0464e8667e143f1ac519a33382182caefb486) docs(S10.8): record the as-built design and the second fix (#104)

## Pendências / próximas fases

### `[!DECISION]` não resolvidas na spec

- `gh-issue-gate`
- `phase-intake`
- `execution`

## Custo (tokens + tempo)

_Sem sessões Claude detectadas no range._
