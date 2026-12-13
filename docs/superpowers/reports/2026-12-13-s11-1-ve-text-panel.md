# Implementation Report — s11-1-ve-text-panel

- **Branch:** `feature/261212-0-s11-1-ve-text-panel`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-12 17:48 → 2026-12-13 03:59
- **Status:** `final`
- **Spec:** [docs\superpowers\specs\2026-12-12-s11-1-ve-text-panel-design.md](../specs/2026-12-12-s11-1-ve-text-panel-design.md)
- **Gerado em:** 2026-12-13 03:59

## Resumo

**S11.1 · Painel Textos e cabeçalhos de seção (design)**

title: "S11.1 — Painel Textos e cabeçalhos de seção — design" type: spec solution: Layers status: draft created: 2026-12-12 Esta leaf entrega quatro coisas: O pedido é extrair a árvore de rótulos e textos para editá-los rápido, num painel focado só nisso, usando a estrutura de camadas que o ve já deriva. Fontes visuais, nesta ordem: 1. O canvas Design [VE · Painel Textos](https://claude.ai/artifact/XXYKRNP98nc3f2EJQMvMFc), que já traz as decisões. 2. O mock [s11-1-text-panel.html](../../../ve/docs/mock/s11-1-text-panel.html). Onde o canvas e o mock discordam, vale o canvas. Onde o canvas e est…

## Solicitação & Spec

### Spec definida

**S11.1 · Painel Textos e cabeçalhos de seção (design)**

title: "S11.1 — Painel Textos e cabeçalhos de seção — design" type: spec solution: Layers status: draft created: 2026-12-12 Esta leaf entrega quatro coisas: O pedido é extrair a árvore de rótulos e textos para editá-los rápido, num painel focado só nisso, usando a estrutura de camadas que o ve já deriva. Fontes visuais, nesta ordem: 1. O canvas Design [VE · Painel Textos](https://claude.ai/artifact/XXYKRNP98nc3f2EJQMvMFc), que já traz as decisões. 2. O mock [s11-1-text-panel.html](../../../ve/docs/mock/s11-1-text-panel.html). Onde o canvas e o mock discordam, vale o canvas. Onde o canvas e est…

[Ver spec completa: `docs\superpowers\specs\2026-12-12-s11-1-ve-text-panel-design.md`](../specs/2026-12-12-s11-1-ve-text-panel-design.md)

## Mudanças

### Added (10)

- `changelog.d/feature-261212-0-s11-1-ve-text-panel.md` (+19/-0, doc)
- `docs/superpowers/plans/2026-12-12-s11-1-ve-text-panel.md` (+539/-0, doc)
- `docs/superpowers/specs/2026-12-12-s11-1-ve-text-panel-design.md` (+505/-0, test)
- `ve/docs/mock/s11-1-text-panel.html` (+705/-0, doc)
- `ve/docs/text-capture.md` (+129/-0, doc)
- `ve/e2e/ve-texts.spec.js` (+1805/-0, src)
- `ve/fixtures/texts-adapter.js` (+61/-0, src)
- `ve/fixtures/texts.html` (+46/-0, other)
- `ve/test/ve-texts.test.js` (+125/-0, test)
- `ve/tools/ve-texts.mjs` (+56/-0, other)

### Changed (18)

- `docs/_index.md` (+4/-4, doc)
- `docs/roadmap.config.json` (+7/-0, doc)
- `docs/roadmap.data.json` (+57/-15, doc)
- `docs/roadmap.md` (+2/-0, doc)
- `ve/README.md` (+59/-11, doc)
- `ve/adapters/bm-site.js` (+28/-6, src)
- `ve/docs/_index.md` (+1/-0, doc)
- `ve/docs/aplicar-no-fonte.md` (+7/-2, doc)
- `ve/test/ve-inject.test.js` (+18/-0, test)
- `ve/test/ve-review.test.js` (+134/-0, test)
- `ve/test/ve-runtime.test.js` (+39/-0, test)
- `ve/test/ve-trim.test.js` (+11/-0, test)
- `ve/tools/ve-inject.mjs` (+9/-2, other)
- `ve/tools/ve-trim.mjs` (+1/-0, other)
- `ve/ve-editor.css` (+65/-3, other)
- `ve/ve-editor.js` (+850/-87, src)
- `ve/ve-runtime.js` (+15/-2, src)
- `ve/ve-state.schema.json` (+26/-0, config)

### Changelog fragment

**Added:**
- `ve/`: aba "Textos" no painel, com árvore por etapa, busca, filtro por tipo e idioma e edição na linha. (#107)
- `ve/`: formato `ve-texts/1`, captura por `ed.capture()` e por `ve/tools/ve-texts.mjs`, guia `ve/docs/text-capture.md`. (#107)
- `ve/`: `placeholder` editável; `text.key` e `text.preview` opcionais (no adaptador do bm, não verificados no host). (#107)

**Changed:**
- `ve/`: com revisão, o texto do site vai ao rascunho (`tx`) e publica em "Revisar"; `text.set` só na aprovação. (#107)
- `ve/`: cabeçalhos de seção do painel mais altos e legíveis. (#107)
- `ve-inject.mjs`: a página injetada nunca leva `tx`, o rascunho dos textos do site. (#107)

**Perf:**
- measured — 1.500 elementos: `ve:tx-extract` mediana 5,2 a 5,4 ms (orçamento estimado 8 ms).
- measured — 1.500 elementos, 614 textos: `ve:tx-draw` mediana 1,5 a 1,6 ms, só a janela visível.
- measured — 401 linhas, todas desenhadas: `ve:tx-draw` mediana 9,1 a 9,4 ms (orçamento estimado 16 ms).
- estimated — `txSync` custa O(entradas de `tx`) enquanto o seletor de cada uma resolve; chave ausente ou movida custa uma varredura da raiz.

## Arquivos tocados

### src (5)

- [`ve/adapters/bm-site.js`](../../../ve/adapters/bm-site.js) — M (+28/-6)
- [`ve/e2e/ve-texts.spec.js`](../../../ve/e2e/ve-texts.spec.js) — A (+1805/-0)
- [`ve/fixtures/texts-adapter.js`](../../../ve/fixtures/texts-adapter.js) — A (+61/-0)
- [`ve/ve-editor.js`](../../../ve/ve-editor.js) — M (+850/-87)
- [`ve/ve-runtime.js`](../../../ve/ve-runtime.js) — M (+15/-2)

### test (6)

- [`docs/superpowers/specs/2026-12-12-s11-1-ve-text-panel-design.md`](../specs/2026-12-12-s11-1-ve-text-panel-design.md) — A (+505/-0)
- [`ve/test/ve-inject.test.js`](../../../ve/test/ve-inject.test.js) — M (+18/-0)
- [`ve/test/ve-review.test.js`](../../../ve/test/ve-review.test.js) — M (+134/-0)
- [`ve/test/ve-runtime.test.js`](../../../ve/test/ve-runtime.test.js) — M (+39/-0)
- [`ve/test/ve-texts.test.js`](../../../ve/test/ve-texts.test.js) — A (+125/-0)
- [`ve/test/ve-trim.test.js`](../../../ve/test/ve-trim.test.js) — M (+11/-0)

### doc (11)

- [`changelog.d/feature-261212-0-s11-1-ve-text-panel.md`](../../../changelog.d/feature-261212-0-s11-1-ve-text-panel.md) — A (+19/-0)
- [`docs/_index.md`](../../_index.md) — M (+4/-4)
- [`docs/roadmap.config.json`](../../roadmap.config.json) — M (+7/-0)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+57/-15)
- [`docs/roadmap.md`](../../roadmap.md) — M (+2/-0)
- [`docs/superpowers/plans/2026-12-12-s11-1-ve-text-panel.md`](../plans/2026-12-12-s11-1-ve-text-panel.md) — A (+539/-0)
- [`ve/README.md`](../../../ve/README.md) — M (+59/-11)
- [`ve/docs/_index.md`](../../../ve/docs/_index.md) — M (+1/-0)
- [`ve/docs/aplicar-no-fonte.md`](../../../ve/docs/aplicar-no-fonte.md) — M (+7/-2)
- [`ve/docs/mock/s11-1-text-panel.html`](../../../ve/docs/mock/s11-1-text-panel.html) — A (+705/-0)
- [`ve/docs/text-capture.md`](../../../ve/docs/text-capture.md) — A (+129/-0)

### config (1)

- [`ve/ve-state.schema.json`](../../../ve/ve-state.schema.json) — M (+26/-0)

### other (5)

- [`ve/fixtures/texts.html`](../../../ve/fixtures/texts.html) — A (+46/-0)
- [`ve/tools/ve-inject.mjs`](../../../ve/tools/ve-inject.mjs) — M (+9/-2)
- [`ve/tools/ve-texts.mjs`](../../../ve/tools/ve-texts.mjs) — A (+56/-0)
- [`ve/tools/ve-trim.mjs`](../../../ve/tools/ve-trim.mjs) — M (+1/-0)
- [`ve/ve-editor.css`](../../../ve/ve-editor.css) — M (+65/-3)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`ve/test/ve-inject.test.js`](../../../ve/test/ve-inject.test.js)
- [`ve/test/ve-review.test.js`](../../../ve/test/ve-review.test.js)
- [`ve/test/ve-runtime.test.js`](../../../ve/test/ve-runtime.test.js)
- [`ve/test/ve-texts.test.js`](../../../ve/test/ve-texts.test.js)
- [`ve/test/ve-trim.test.js`](../../../ve/test/ve-trim.test.js)

## Commits ↔ changelog

- **Added:** `ve/`: aba "Textos" no painel, com árvore por etapa, busca, filtro por tipo e idioma e edição na linha. (#107)
  - [`8ae48ac`](https://github.com/brunomaida/Layers/commit/8ae48acad3a813f6d854a838027019eb626c6099) feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7) (#107)
  - [`a1d991b`](https://github.com/brunomaida/Layers/commit/a1d991b8cb4c0338a46684b6b562ecbf710acc7c) feat(ve): edit texts in place in the Textos tab (S11.1 Task 8) (#107)
  - [`6936df6`](https://github.com/brunomaida/Layers/commit/6936df698d3211f1324fd964c90c5c6fdb3602a3) fix(ve): keep drafted site texts safe across new publishes, exits and late renders (S11.1) (#107)
  - [`b41ee14`](https://github.com/brunomaida/Layers/commit/b41ee14433560db4fe485b306d4d017b04db10b7) fix(ve): adopt a newer published state at approval under text-only drafts (S11.1) (#107)
- **Added:** `ve/`: formato `ve-texts/1`, captura por `ed.capture()` e por `ve/tools/ve-texts.mjs`, guia `ve/docs/text-capture.md`. (#107)
  - [`cdfced5`](https://github.com/brunomaida/Layers/commit/cdfced5d0eb3c7a406b81dd11ebc52afabf53d12) docs(S11.1): register the ve texts panel leaf
  - [`6e2c119`](https://github.com/brunomaida/Layers/commit/6e2c119e99ef618b5b8f168d46e5f76132180fa8) docs(S11.1): add the ve texts panel design spec and mock
  - [`b4568ab`](https://github.com/brunomaida/Layers/commit/b4568ab87e8e625c741d3dda211382f653c47c4a) docs(S11.1): add the implementation plan and switch new files to English names
  - [`a8b782b`](https://github.com/brunomaida/Layers/commit/a8b782b841a713d41a3a6be17b9a812aa9075ec2) docs(S11.1): scope the draft criterion and mark perf budgets as estimated
  - [`b0719b5`](https://github.com/brunomaida/Layers/commit/b0719b5a62a12c5e256ad48cb88ab21c1903cd50) docs(S11.1): link issue #107 on the roadmap leaf (#107)
  - [`0b2a088`](https://github.com/brunomaida/Layers/commit/0b2a088dfebbd328f654f016fd34d98a8bc52a06) feat(ve): keep draft site texts in the state and make placeholder editable (S11.1 Task 2) (#107)
  - [`ae52bd6`](https://github.com/brunomaida/Layers/commit/ae52bd6c5939b3fa9fd767497ee5ad449c83712a) feat(ve): review, split and export draft site texts as site-text rows (S11.1 Task 3) (#107)
  - [`643015b`](https://github.com/brunomaida/Layers/commit/643015b8befacbcdc5b69fadf54af29916f86340) feat(ve): add the pure text rules (kind, fold, ids, merge) (S11.1 Task 4) (#107)
  - [`aad153c`](https://github.com/brunomaida/Layers/commit/aad153c541761ad5563744cacf443c6ef7f4c476) feat(ve): draft site texts with a page preview instead of publishing at once (S11.1 Task 5) (#107)
  - [`d5cd838`](https://github.com/brunomaida/Layers/commit/d5cd83805a667f6c029b00761b05bda6ce394d0a) fix(ve): keep previewed site texts out of stamps and published states (S11.1 Task 5) (#107)
  - [`f008523`](https://github.com/brunomaida/Layers/commit/f0085239c01cb78277d737f4a3867c192c4ee8e8) feat(ve): publish marked site texts through set, then prune what the host confirms (S11.1 Task 6) (#107)
  - [`8308f9f`](https://github.com/brunomaida/Layers/commit/8308f9fb26b5a94707fd7284ef6c5f53b53bdc17) fix(ve): report what actually went live and confirm missing text targets (S11.1 Task 6) (#107)
  - [`9a90b4e`](https://github.com/brunomaida/Layers/commit/9a90b4ee00d518196f9f323fa45b97b09426193a) fix(ve): report live texts when the publish reread also fails (S11.1 Task 6) (#107)
  - [`8ae48ac`](https://github.com/brunomaida/Layers/commit/8ae48acad3a813f6d854a838027019eb626c6099) feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7) (#107)
  - [`cc80e13`](https://github.com/brunomaida/Layers/commit/cc80e1377690662ad3f24594498083af54356b98) fix(ve): treat button-classed links as buttons in the text tree (S11.1 Task 7) (#107)
  - [`a1d991b`](https://github.com/brunomaida/Layers/commit/a1d991b8cb4c0338a46684b6b562ecbf710acc7c) feat(ve): edit texts in place in the Textos tab (S11.1 Task 8) (#107)
  - [`c082c45`](https://github.com/brunomaida/Layers/commit/c082c4532f83a7ebcc6dade149efa84232e935c5) fix(ve): keep words apart, reach both languages and keep focus in the text tab (S11.1 Task 8) (#107)
  - [`d11354a`](https://github.com/brunomaida/Layers/commit/d11354aaf397118f6d723c27f08adb414eb16be4) feat(ve): capture the page texts as ve-texts/1 from the mounted editor (S11.1 Task 9) (#107)
  - [`814c716`](https://github.com/brunomaida/Layers/commit/814c716cd06c2f3f9e26b3e39bed8b35f2f91440) fix(ve): leave the output as it was when the text report cannot be written (S11.1 Task 9) (#107)
  - [`a79c5f9`](https://github.com/brunomaida/Layers/commit/a79c5f9c6340eaaad0f1e951efce774823511837) fix(ve): keep draft site texts out of injected pages (S11.1 Task 10) (#107)
  - [`07d33db`](https://github.com/brunomaida/Layers/commit/07d33db06006ab7b76fd55b930e1837e83b9b62b) docs(ve): document the text panel contract, capture and bm preview (S11.1 Task 10) (#107)
  - [`5ee4e64`](https://github.com/brunomaida/Layers/commit/5ee4e641490e6b3fe416f6b8248ef820d9d1c255) docs(ve): correct the perf figures and state the bm durability risk (S11.1 Task 10) (#107)
  - [`6936df6`](https://github.com/brunomaida/Layers/commit/6936df698d3211f1324fd964c90c5c6fdb3602a3) fix(ve): keep drafted site texts safe across new publishes, exits and late renders (S11.1) (#107)
  - [`b41ee14`](https://github.com/brunomaida/Layers/commit/b41ee14433560db4fe485b306d4d017b04db10b7) fix(ve): adopt a newer published state at approval under text-only drafts (S11.1) (#107)
  - [`a53d0ec`](https://github.com/brunomaida/Layers/commit/a53d0ece4d771dedce41b142441eebfea3e99838) docs(ve): state the text-only draft adoption of a newer publish (S11.1) (#107)
- **Added:** `ve/`: `placeholder` editável; `text.key` e `text.preview` opcionais (no adaptador do bm, não verificados no host). (#107)
  - [`0b2a088`](https://github.com/brunomaida/Layers/commit/0b2a088dfebbd328f654f016fd34d98a8bc52a06) feat(ve): keep draft site texts in the state and make placeholder editable (S11.1 Task 2) (#107)
  - [`ae52bd6`](https://github.com/brunomaida/Layers/commit/ae52bd6c5939b3fa9fd767497ee5ad449c83712a) feat(ve): review, split and export draft site texts as site-text rows (S11.1 Task 3) (#107)
  - [`643015b`](https://github.com/brunomaida/Layers/commit/643015b8befacbcdc5b69fadf54af29916f86340) feat(ve): add the pure text rules (kind, fold, ids, merge) (S11.1 Task 4) (#107)
  - [`aad153c`](https://github.com/brunomaida/Layers/commit/aad153c541761ad5563744cacf443c6ef7f4c476) feat(ve): draft site texts with a page preview instead of publishing at once (S11.1 Task 5) (#107)
  - [`f008523`](https://github.com/brunomaida/Layers/commit/f0085239c01cb78277d737f4a3867c192c4ee8e8) feat(ve): publish marked site texts through set, then prune what the host confirms (S11.1 Task 6) (#107)
  - [`8308f9f`](https://github.com/brunomaida/Layers/commit/8308f9fb26b5a94707fd7284ef6c5f53b53bdc17) fix(ve): report what actually went live and confirm missing text targets (S11.1 Task 6) (#107)
  - [`8ae48ac`](https://github.com/brunomaida/Layers/commit/8ae48acad3a813f6d854a838027019eb626c6099) feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7) (#107)
  - [`cc80e13`](https://github.com/brunomaida/Layers/commit/cc80e1377690662ad3f24594498083af54356b98) fix(ve): treat button-classed links as buttons in the text tree (S11.1 Task 7) (#107)
  - [`a1d991b`](https://github.com/brunomaida/Layers/commit/a1d991b8cb4c0338a46684b6b562ecbf710acc7c) feat(ve): edit texts in place in the Textos tab (S11.1 Task 8) (#107)
  - [`c082c45`](https://github.com/brunomaida/Layers/commit/c082c4532f83a7ebcc6dade149efa84232e935c5) fix(ve): keep words apart, reach both languages and keep focus in the text tab (S11.1 Task 8) (#107)
  - [`814c716`](https://github.com/brunomaida/Layers/commit/814c716cd06c2f3f9e26b3e39bed8b35f2f91440) fix(ve): leave the output as it was when the text report cannot be written (S11.1 Task 9) (#107)
  - [`07d33db`](https://github.com/brunomaida/Layers/commit/07d33db06006ab7b76fd55b930e1837e83b9b62b) docs(ve): document the text panel contract, capture and bm preview (S11.1 Task 10) (#107)
  - [`6936df6`](https://github.com/brunomaida/Layers/commit/6936df698d3211f1324fd964c90c5c6fdb3602a3) fix(ve): keep drafted site texts safe across new publishes, exits and late renders (S11.1) (#107)
  - [`b41ee14`](https://github.com/brunomaida/Layers/commit/b41ee14433560db4fe485b306d4d017b04db10b7) fix(ve): adopt a newer published state at approval under text-only drafts (S11.1) (#107)
  - [`a53d0ec`](https://github.com/brunomaida/Layers/commit/a53d0ece4d771dedce41b142441eebfea3e99838) docs(ve): state the text-only draft adoption of a newer publish (S11.1) (#107)
- **Changed:** `ve/`: com revisão, o texto do site vai ao rascunho (`tx`) e publica em "Revisar"; `text.set` só na aprovação. (#107)
  - [`0b2a088`](https://github.com/brunomaida/Layers/commit/0b2a088dfebbd328f654f016fd34d98a8bc52a06) feat(ve): keep draft site texts in the state and make placeholder editable (S11.1 Task 2) (#107)
  - [`ae52bd6`](https://github.com/brunomaida/Layers/commit/ae52bd6c5939b3fa9fd767497ee5ad449c83712a) feat(ve): review, split and export draft site texts as site-text rows (S11.1 Task 3) (#107)
  - [`643015b`](https://github.com/brunomaida/Layers/commit/643015b8befacbcdc5b69fadf54af29916f86340) feat(ve): add the pure text rules (kind, fold, ids, merge) (S11.1 Task 4) (#107)
  - [`aad153c`](https://github.com/brunomaida/Layers/commit/aad153c541761ad5563744cacf443c6ef7f4c476) feat(ve): draft site texts with a page preview instead of publishing at once (S11.1 Task 5) (#107)
  - [`d5cd838`](https://github.com/brunomaida/Layers/commit/d5cd83805a667f6c029b00761b05bda6ce394d0a) fix(ve): keep previewed site texts out of stamps and published states (S11.1 Task 5) (#107)
  - [`f008523`](https://github.com/brunomaida/Layers/commit/f0085239c01cb78277d737f4a3867c192c4ee8e8) feat(ve): publish marked site texts through set, then prune what the host confirms (S11.1 Task 6) (#107)
  - [`8308f9f`](https://github.com/brunomaida/Layers/commit/8308f9fb26b5a94707fd7284ef6c5f53b53bdc17) fix(ve): report what actually went live and confirm missing text targets (S11.1 Task 6) (#107)
  - [`8ae48ac`](https://github.com/brunomaida/Layers/commit/8ae48acad3a813f6d854a838027019eb626c6099) feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7) (#107)
  - [`cc80e13`](https://github.com/brunomaida/Layers/commit/cc80e1377690662ad3f24594498083af54356b98) fix(ve): treat button-classed links as buttons in the text tree (S11.1 Task 7) (#107)
  - [`c082c45`](https://github.com/brunomaida/Layers/commit/c082c4532f83a7ebcc6dade149efa84232e935c5) fix(ve): keep words apart, reach both languages and keep focus in the text tab (S11.1 Task 8) (#107)
  - [`814c716`](https://github.com/brunomaida/Layers/commit/814c716cd06c2f3f9e26b3e39bed8b35f2f91440) fix(ve): leave the output as it was when the text report cannot be written (S11.1 Task 9) (#107)
  - [`a79c5f9`](https://github.com/brunomaida/Layers/commit/a79c5f9c6340eaaad0f1e951efce774823511837) fix(ve): keep draft site texts out of injected pages (S11.1 Task 10) (#107)
  - [`07d33db`](https://github.com/brunomaida/Layers/commit/07d33db06006ab7b76fd55b930e1837e83b9b62b) docs(ve): document the text panel contract, capture and bm preview (S11.1 Task 10) (#107)
  - [`6936df6`](https://github.com/brunomaida/Layers/commit/6936df698d3211f1324fd964c90c5c6fdb3602a3) fix(ve): keep drafted site texts safe across new publishes, exits and late renders (S11.1) (#107)
  - [`b41ee14`](https://github.com/brunomaida/Layers/commit/b41ee14433560db4fe485b306d4d017b04db10b7) fix(ve): adopt a newer published state at approval under text-only drafts (S11.1) (#107)
  - [`a53d0ec`](https://github.com/brunomaida/Layers/commit/a53d0ece4d771dedce41b142441eebfea3e99838) docs(ve): state the text-only draft adoption of a newer publish (S11.1) (#107)
- **Changed:** `ve/`: cabeçalhos de seção do painel mais altos e legíveis. (#107)
  - [`cdfced5`](https://github.com/brunomaida/Layers/commit/cdfced5d0eb3c7a406b81dd11ebc52afabf53d12) docs(S11.1): register the ve texts panel leaf
  - [`6e2c119`](https://github.com/brunomaida/Layers/commit/6e2c119e99ef618b5b8f168d46e5f76132180fa8) docs(S11.1): add the ve texts panel design spec and mock
  - [`b4568ab`](https://github.com/brunomaida/Layers/commit/b4568ab87e8e625c741d3dda211382f653c47c4a) docs(S11.1): add the implementation plan and switch new files to English names
  - [`a8b782b`](https://github.com/brunomaida/Layers/commit/a8b782b841a713d41a3a6be17b9a812aa9075ec2) docs(S11.1): scope the draft criterion and mark perf budgets as estimated
  - [`b0719b5`](https://github.com/brunomaida/Layers/commit/b0719b5a62a12c5e256ad48cb88ab21c1903cd50) docs(S11.1): link issue #107 on the roadmap leaf (#107)
  - [`53d6e11`](https://github.com/brunomaida/Layers/commit/53d6e1108d5d78b99d4201a139085f14cb26effa) style(ve): taller, readable section headers in the editor panel (S11.1 Task 1) (#107)
  - [`eef1966`](https://github.com/brunomaida/Layers/commit/eef1966995dde798f6754690e46c8da931240d4b) style(ve): match the approved header proposal and keep style cards (S11.1 Task 1) (#107)
  - [`0b2a088`](https://github.com/brunomaida/Layers/commit/0b2a088dfebbd328f654f016fd34d98a8bc52a06) feat(ve): keep draft site texts in the state and make placeholder editable (S11.1 Task 2) (#107)
  - [`ae52bd6`](https://github.com/brunomaida/Layers/commit/ae52bd6c5939b3fa9fd767497ee5ad449c83712a) feat(ve): review, split and export draft site texts as site-text rows (S11.1 Task 3) (#107)
  - [`643015b`](https://github.com/brunomaida/Layers/commit/643015b8befacbcdc5b69fadf54af29916f86340) feat(ve): add the pure text rules (kind, fold, ids, merge) (S11.1 Task 4) (#107)
  - [`aad153c`](https://github.com/brunomaida/Layers/commit/aad153c541761ad5563744cacf443c6ef7f4c476) feat(ve): draft site texts with a page preview instead of publishing at once (S11.1 Task 5) (#107)
  - [`d5cd838`](https://github.com/brunomaida/Layers/commit/d5cd83805a667f6c029b00761b05bda6ce394d0a) fix(ve): keep previewed site texts out of stamps and published states (S11.1 Task 5) (#107)
  - [`f008523`](https://github.com/brunomaida/Layers/commit/f0085239c01cb78277d737f4a3867c192c4ee8e8) feat(ve): publish marked site texts through set, then prune what the host confirms (S11.1 Task 6) (#107)
  - [`8308f9f`](https://github.com/brunomaida/Layers/commit/8308f9fb26b5a94707fd7284ef6c5f53b53bdc17) fix(ve): report what actually went live and confirm missing text targets (S11.1 Task 6) (#107)
  - [`9a90b4e`](https://github.com/brunomaida/Layers/commit/9a90b4ee00d518196f9f323fa45b97b09426193a) fix(ve): report live texts when the publish reread also fails (S11.1 Task 6) (#107)
  - [`8ae48ac`](https://github.com/brunomaida/Layers/commit/8ae48acad3a813f6d854a838027019eb626c6099) feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7) (#107)
  - [`cc80e13`](https://github.com/brunomaida/Layers/commit/cc80e1377690662ad3f24594498083af54356b98) fix(ve): treat button-classed links as buttons in the text tree (S11.1 Task 7) (#107)
  - [`a1d991b`](https://github.com/brunomaida/Layers/commit/a1d991b8cb4c0338a46684b6b562ecbf710acc7c) feat(ve): edit texts in place in the Textos tab (S11.1 Task 8) (#107)
  - [`c082c45`](https://github.com/brunomaida/Layers/commit/c082c4532f83a7ebcc6dade149efa84232e935c5) fix(ve): keep words apart, reach both languages and keep focus in the text tab (S11.1 Task 8) (#107)
  - [`a9f9c2e`](https://github.com/brunomaida/Layers/commit/a9f9c2e18b8676ba59aae5080e9f38ba666cecdb) fix(ve): restore alert focus by entry, not position (S11.1 Task 8) (#107)
  - [`d11354a`](https://github.com/brunomaida/Layers/commit/d11354aaf397118f6d723c27f08adb414eb16be4) feat(ve): capture the page texts as ve-texts/1 from the mounted editor (S11.1 Task 9) (#107)
  - [`814c716`](https://github.com/brunomaida/Layers/commit/814c716cd06c2f3f9e26b3e39bed8b35f2f91440) fix(ve): leave the output as it was when the text report cannot be written (S11.1 Task 9) (#107)
  - [`a79c5f9`](https://github.com/brunomaida/Layers/commit/a79c5f9c6340eaaad0f1e951efce774823511837) fix(ve): keep draft site texts out of injected pages (S11.1 Task 10) (#107)
  - [`07d33db`](https://github.com/brunomaida/Layers/commit/07d33db06006ab7b76fd55b930e1837e83b9b62b) docs(ve): document the text panel contract, capture and bm preview (S11.1 Task 10) (#107)
  - [`5ee4e64`](https://github.com/brunomaida/Layers/commit/5ee4e641490e6b3fe416f6b8248ef820d9d1c255) docs(ve): correct the perf figures and state the bm durability risk (S11.1 Task 10) (#107)
  - [`6936df6`](https://github.com/brunomaida/Layers/commit/6936df698d3211f1324fd964c90c5c6fdb3602a3) fix(ve): keep drafted site texts safe across new publishes, exits and late renders (S11.1) (#107)
  - [`b41ee14`](https://github.com/brunomaida/Layers/commit/b41ee14433560db4fe485b306d4d017b04db10b7) fix(ve): adopt a newer published state at approval under text-only drafts (S11.1) (#107)
  - [`a53d0ec`](https://github.com/brunomaida/Layers/commit/a53d0ece4d771dedce41b142441eebfea3e99838) docs(ve): state the text-only draft adoption of a newer publish (S11.1) (#107)
- **Changed:** `ve-inject.mjs`: a página injetada nunca leva `tx`, o rascunho dos textos do site. (#107)
  - [`0b2a088`](https://github.com/brunomaida/Layers/commit/0b2a088dfebbd328f654f016fd34d98a8bc52a06) feat(ve): keep draft site texts in the state and make placeholder editable (S11.1 Task 2) (#107)
  - [`ae52bd6`](https://github.com/brunomaida/Layers/commit/ae52bd6c5939b3fa9fd767497ee5ad449c83712a) feat(ve): review, split and export draft site texts as site-text rows (S11.1 Task 3) (#107)
  - [`aad153c`](https://github.com/brunomaida/Layers/commit/aad153c541761ad5563744cacf443c6ef7f4c476) feat(ve): draft site texts with a page preview instead of publishing at once (S11.1 Task 5) (#107)
  - [`d5cd838`](https://github.com/brunomaida/Layers/commit/d5cd83805a667f6c029b00761b05bda6ce394d0a) fix(ve): keep previewed site texts out of stamps and published states (S11.1 Task 5) (#107)
  - [`f008523`](https://github.com/brunomaida/Layers/commit/f0085239c01cb78277d737f4a3867c192c4ee8e8) feat(ve): publish marked site texts through set, then prune what the host confirms (S11.1 Task 6) (#107)
  - [`8ae48ac`](https://github.com/brunomaida/Layers/commit/8ae48acad3a813f6d854a838027019eb626c6099) feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7) (#107)
  - [`a1d991b`](https://github.com/brunomaida/Layers/commit/a1d991b8cb4c0338a46684b6b562ecbf710acc7c) feat(ve): edit texts in place in the Textos tab (S11.1 Task 8) (#107)
  - [`a79c5f9`](https://github.com/brunomaida/Layers/commit/a79c5f9c6340eaaad0f1e951efce774823511837) fix(ve): keep draft site texts out of injected pages (S11.1 Task 10) (#107)
  - [`6936df6`](https://github.com/brunomaida/Layers/commit/6936df698d3211f1324fd964c90c5c6fdb3602a3) fix(ve): keep drafted site texts safe across new publishes, exits and late renders (S11.1) (#107)
  - [`b41ee14`](https://github.com/brunomaida/Layers/commit/b41ee14433560db4fe485b306d4d017b04db10b7) fix(ve): adopt a newer published state at approval under text-only drafts (S11.1) (#107)
- **Perf:** measured — 1.500 elementos: `ve:tx-extract` mediana 5,2 a 5,4 ms (orçamento estimado 8 ms).
  - [`cdfced5`](https://github.com/brunomaida/Layers/commit/cdfced5d0eb3c7a406b81dd11ebc52afabf53d12) docs(S11.1): register the ve texts panel leaf
  - [`6e2c119`](https://github.com/brunomaida/Layers/commit/6e2c119e99ef618b5b8f168d46e5f76132180fa8) docs(S11.1): add the ve texts panel design spec and mock
  - [`b4568ab`](https://github.com/brunomaida/Layers/commit/b4568ab87e8e625c741d3dda211382f653c47c4a) docs(S11.1): add the implementation plan and switch new files to English names
  - [`a8b782b`](https://github.com/brunomaida/Layers/commit/a8b782b841a713d41a3a6be17b9a812aa9075ec2) docs(S11.1): scope the draft criterion and mark perf budgets as estimated
  - [`b0719b5`](https://github.com/brunomaida/Layers/commit/b0719b5a62a12c5e256ad48cb88ab21c1903cd50) docs(S11.1): link issue #107 on the roadmap leaf (#107)
  - [`53d6e11`](https://github.com/brunomaida/Layers/commit/53d6e1108d5d78b99d4201a139085f14cb26effa) style(ve): taller, readable section headers in the editor panel (S11.1 Task 1) (#107)
  - [`eef1966`](https://github.com/brunomaida/Layers/commit/eef1966995dde798f6754690e46c8da931240d4b) style(ve): match the approved header proposal and keep style cards (S11.1 Task 1) (#107)
  - [`0b2a088`](https://github.com/brunomaida/Layers/commit/0b2a088dfebbd328f654f016fd34d98a8bc52a06) feat(ve): keep draft site texts in the state and make placeholder editable (S11.1 Task 2) (#107)
  - [`ae52bd6`](https://github.com/brunomaida/Layers/commit/ae52bd6c5939b3fa9fd767497ee5ad449c83712a) feat(ve): review, split and export draft site texts as site-text rows (S11.1 Task 3) (#107)
  - [`643015b`](https://github.com/brunomaida/Layers/commit/643015b8befacbcdc5b69fadf54af29916f86340) feat(ve): add the pure text rules (kind, fold, ids, merge) (S11.1 Task 4) (#107)
  - [`aad153c`](https://github.com/brunomaida/Layers/commit/aad153c541761ad5563744cacf443c6ef7f4c476) feat(ve): draft site texts with a page preview instead of publishing at once (S11.1 Task 5) (#107)
  - [`d5cd838`](https://github.com/brunomaida/Layers/commit/d5cd83805a667f6c029b00761b05bda6ce394d0a) fix(ve): keep previewed site texts out of stamps and published states (S11.1 Task 5) (#107)
  - [`f008523`](https://github.com/brunomaida/Layers/commit/f0085239c01cb78277d737f4a3867c192c4ee8e8) feat(ve): publish marked site texts through set, then prune what the host confirms (S11.1 Task 6) (#107)
  - [`8308f9f`](https://github.com/brunomaida/Layers/commit/8308f9fb26b5a94707fd7284ef6c5f53b53bdc17) fix(ve): report what actually went live and confirm missing text targets (S11.1 Task 6) (#107)
  - [`9a90b4e`](https://github.com/brunomaida/Layers/commit/9a90b4ee00d518196f9f323fa45b97b09426193a) fix(ve): report live texts when the publish reread also fails (S11.1 Task 6) (#107)
  - [`8ae48ac`](https://github.com/brunomaida/Layers/commit/8ae48acad3a813f6d854a838027019eb626c6099) feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7) (#107)
  - [`cc80e13`](https://github.com/brunomaida/Layers/commit/cc80e1377690662ad3f24594498083af54356b98) fix(ve): treat button-classed links as buttons in the text tree (S11.1 Task 7) (#107)
  - [`a1d991b`](https://github.com/brunomaida/Layers/commit/a1d991b8cb4c0338a46684b6b562ecbf710acc7c) feat(ve): edit texts in place in the Textos tab (S11.1 Task 8) (#107)
  - [`c082c45`](https://github.com/brunomaida/Layers/commit/c082c4532f83a7ebcc6dade149efa84232e935c5) fix(ve): keep words apart, reach both languages and keep focus in the text tab (S11.1 Task 8) (#107)
  - [`a9f9c2e`](https://github.com/brunomaida/Layers/commit/a9f9c2e18b8676ba59aae5080e9f38ba666cecdb) fix(ve): restore alert focus by entry, not position (S11.1 Task 8) (#107)
  - [`d11354a`](https://github.com/brunomaida/Layers/commit/d11354aaf397118f6d723c27f08adb414eb16be4) feat(ve): capture the page texts as ve-texts/1 from the mounted editor (S11.1 Task 9) (#107)
  - [`814c716`](https://github.com/brunomaida/Layers/commit/814c716cd06c2f3f9e26b3e39bed8b35f2f91440) fix(ve): leave the output as it was when the text report cannot be written (S11.1 Task 9) (#107)
  - [`a79c5f9`](https://github.com/brunomaida/Layers/commit/a79c5f9c6340eaaad0f1e951efce774823511837) fix(ve): keep draft site texts out of injected pages (S11.1 Task 10) (#107)
  - [`07d33db`](https://github.com/brunomaida/Layers/commit/07d33db06006ab7b76fd55b930e1837e83b9b62b) docs(ve): document the text panel contract, capture and bm preview (S11.1 Task 10) (#107)
  - [`5ee4e64`](https://github.com/brunomaida/Layers/commit/5ee4e641490e6b3fe416f6b8248ef820d9d1c255) docs(ve): correct the perf figures and state the bm durability risk (S11.1 Task 10) (#107)
  - [`6936df6`](https://github.com/brunomaida/Layers/commit/6936df698d3211f1324fd964c90c5c6fdb3602a3) fix(ve): keep drafted site texts safe across new publishes, exits and late renders (S11.1) (#107)
  - [`b41ee14`](https://github.com/brunomaida/Layers/commit/b41ee14433560db4fe485b306d4d017b04db10b7) fix(ve): adopt a newer published state at approval under text-only drafts (S11.1) (#107)
  - [`a53d0ec`](https://github.com/brunomaida/Layers/commit/a53d0ece4d771dedce41b142441eebfea3e99838) docs(ve): state the text-only draft adoption of a newer publish (S11.1) (#107)
- **Perf:** measured — 1.500 elementos, 614 textos: `ve:tx-draw` mediana 1,5 a 1,6 ms, só a janela visível.
  - [`8ae48ac`](https://github.com/brunomaida/Layers/commit/8ae48acad3a813f6d854a838027019eb626c6099) feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7) (#107)
  - [`a1d991b`](https://github.com/brunomaida/Layers/commit/a1d991b8cb4c0338a46684b6b562ecbf710acc7c) feat(ve): edit texts in place in the Textos tab (S11.1 Task 8) (#107)
- **Perf:** measured — 401 linhas, todas desenhadas: `ve:tx-draw` mediana 9,1 a 9,4 ms (orçamento estimado 16 ms).
  - [`cdfced5`](https://github.com/brunomaida/Layers/commit/cdfced5d0eb3c7a406b81dd11ebc52afabf53d12) docs(S11.1): register the ve texts panel leaf
  - [`6e2c119`](https://github.com/brunomaida/Layers/commit/6e2c119e99ef618b5b8f168d46e5f76132180fa8) docs(S11.1): add the ve texts panel design spec and mock
  - [`b4568ab`](https://github.com/brunomaida/Layers/commit/b4568ab87e8e625c741d3dda211382f653c47c4a) docs(S11.1): add the implementation plan and switch new files to English names
  - [`a8b782b`](https://github.com/brunomaida/Layers/commit/a8b782b841a713d41a3a6be17b9a812aa9075ec2) docs(S11.1): scope the draft criterion and mark perf budgets as estimated
  - [`b0719b5`](https://github.com/brunomaida/Layers/commit/b0719b5a62a12c5e256ad48cb88ab21c1903cd50) docs(S11.1): link issue #107 on the roadmap leaf (#107)
  - [`53d6e11`](https://github.com/brunomaida/Layers/commit/53d6e1108d5d78b99d4201a139085f14cb26effa) style(ve): taller, readable section headers in the editor panel (S11.1 Task 1) (#107)
  - [`eef1966`](https://github.com/brunomaida/Layers/commit/eef1966995dde798f6754690e46c8da931240d4b) style(ve): match the approved header proposal and keep style cards (S11.1 Task 1) (#107)
  - [`0b2a088`](https://github.com/brunomaida/Layers/commit/0b2a088dfebbd328f654f016fd34d98a8bc52a06) feat(ve): keep draft site texts in the state and make placeholder editable (S11.1 Task 2) (#107)
  - [`ae52bd6`](https://github.com/brunomaida/Layers/commit/ae52bd6c5939b3fa9fd767497ee5ad449c83712a) feat(ve): review, split and export draft site texts as site-text rows (S11.1 Task 3) (#107)
  - [`643015b`](https://github.com/brunomaida/Layers/commit/643015b8befacbcdc5b69fadf54af29916f86340) feat(ve): add the pure text rules (kind, fold, ids, merge) (S11.1 Task 4) (#107)
  - [`aad153c`](https://github.com/brunomaida/Layers/commit/aad153c541761ad5563744cacf443c6ef7f4c476) feat(ve): draft site texts with a page preview instead of publishing at once (S11.1 Task 5) (#107)
  - [`d5cd838`](https://github.com/brunomaida/Layers/commit/d5cd83805a667f6c029b00761b05bda6ce394d0a) fix(ve): keep previewed site texts out of stamps and published states (S11.1 Task 5) (#107)
  - [`f008523`](https://github.com/brunomaida/Layers/commit/f0085239c01cb78277d737f4a3867c192c4ee8e8) feat(ve): publish marked site texts through set, then prune what the host confirms (S11.1 Task 6) (#107)
  - [`8308f9f`](https://github.com/brunomaida/Layers/commit/8308f9fb26b5a94707fd7284ef6c5f53b53bdc17) fix(ve): report what actually went live and confirm missing text targets (S11.1 Task 6) (#107)
  - [`9a90b4e`](https://github.com/brunomaida/Layers/commit/9a90b4ee00d518196f9f323fa45b97b09426193a) fix(ve): report live texts when the publish reread also fails (S11.1 Task 6) (#107)
  - [`8ae48ac`](https://github.com/brunomaida/Layers/commit/8ae48acad3a813f6d854a838027019eb626c6099) feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7) (#107)
  - [`cc80e13`](https://github.com/brunomaida/Layers/commit/cc80e1377690662ad3f24594498083af54356b98) fix(ve): treat button-classed links as buttons in the text tree (S11.1 Task 7) (#107)
  - [`a1d991b`](https://github.com/brunomaida/Layers/commit/a1d991b8cb4c0338a46684b6b562ecbf710acc7c) feat(ve): edit texts in place in the Textos tab (S11.1 Task 8) (#107)
  - [`c082c45`](https://github.com/brunomaida/Layers/commit/c082c4532f83a7ebcc6dade149efa84232e935c5) fix(ve): keep words apart, reach both languages and keep focus in the text tab (S11.1 Task 8) (#107)
  - [`a9f9c2e`](https://github.com/brunomaida/Layers/commit/a9f9c2e18b8676ba59aae5080e9f38ba666cecdb) fix(ve): restore alert focus by entry, not position (S11.1 Task 8) (#107)
  - [`d11354a`](https://github.com/brunomaida/Layers/commit/d11354aaf397118f6d723c27f08adb414eb16be4) feat(ve): capture the page texts as ve-texts/1 from the mounted editor (S11.1 Task 9) (#107)
  - [`814c716`](https://github.com/brunomaida/Layers/commit/814c716cd06c2f3f9e26b3e39bed8b35f2f91440) fix(ve): leave the output as it was when the text report cannot be written (S11.1 Task 9) (#107)
  - [`a79c5f9`](https://github.com/brunomaida/Layers/commit/a79c5f9c6340eaaad0f1e951efce774823511837) fix(ve): keep draft site texts out of injected pages (S11.1 Task 10) (#107)
  - [`07d33db`](https://github.com/brunomaida/Layers/commit/07d33db06006ab7b76fd55b930e1837e83b9b62b) docs(ve): document the text panel contract, capture and bm preview (S11.1 Task 10) (#107)
  - [`5ee4e64`](https://github.com/brunomaida/Layers/commit/5ee4e641490e6b3fe416f6b8248ef820d9d1c255) docs(ve): correct the perf figures and state the bm durability risk (S11.1 Task 10) (#107)
  - [`6936df6`](https://github.com/brunomaida/Layers/commit/6936df698d3211f1324fd964c90c5c6fdb3602a3) fix(ve): keep drafted site texts safe across new publishes, exits and late renders (S11.1) (#107)
  - [`b41ee14`](https://github.com/brunomaida/Layers/commit/b41ee14433560db4fe485b306d4d017b04db10b7) fix(ve): adopt a newer published state at approval under text-only drafts (S11.1) (#107)
  - [`a53d0ec`](https://github.com/brunomaida/Layers/commit/a53d0ece4d771dedce41b142441eebfea3e99838) docs(ve): state the text-only draft adoption of a newer publish (S11.1) (#107)
- **Perf:** estimated — `txSync` custa O(entradas de `tx`) enquanto o seletor de cada uma resolve; chave ausente ou movida custa uma varredura da raiz.
  - [`a8b782b`](https://github.com/brunomaida/Layers/commit/a8b782b841a713d41a3a6be17b9a812aa9075ec2) docs(S11.1): scope the draft criterion and mark perf budgets as estimated

### Todos os commits

- [`cdfced5`](https://github.com/brunomaida/Layers/commit/cdfced5d0eb3c7a406b81dd11ebc52afabf53d12) docs(S11.1): register the ve texts panel leaf
- [`6e2c119`](https://github.com/brunomaida/Layers/commit/6e2c119e99ef618b5b8f168d46e5f76132180fa8) docs(S11.1): add the ve texts panel design spec and mock
- [`b4568ab`](https://github.com/brunomaida/Layers/commit/b4568ab87e8e625c741d3dda211382f653c47c4a) docs(S11.1): add the implementation plan and switch new files to English names
- [`a8b782b`](https://github.com/brunomaida/Layers/commit/a8b782b841a713d41a3a6be17b9a812aa9075ec2) docs(S11.1): scope the draft criterion and mark perf budgets as estimated
- [`b0719b5`](https://github.com/brunomaida/Layers/commit/b0719b5a62a12c5e256ad48cb88ab21c1903cd50) docs(S11.1): link issue #107 on the roadmap leaf (#107)
- [`53d6e11`](https://github.com/brunomaida/Layers/commit/53d6e1108d5d78b99d4201a139085f14cb26effa) style(ve): taller, readable section headers in the editor panel (S11.1 Task 1) (#107)
- [`eef1966`](https://github.com/brunomaida/Layers/commit/eef1966995dde798f6754690e46c8da931240d4b) style(ve): match the approved header proposal and keep style cards (S11.1 Task 1) (#107)
- [`0b2a088`](https://github.com/brunomaida/Layers/commit/0b2a088dfebbd328f654f016fd34d98a8bc52a06) feat(ve): keep draft site texts in the state and make placeholder editable (S11.1 Task 2) (#107)
- [`ae52bd6`](https://github.com/brunomaida/Layers/commit/ae52bd6c5939b3fa9fd767497ee5ad449c83712a) feat(ve): review, split and export draft site texts as site-text rows (S11.1 Task 3) (#107)
- [`643015b`](https://github.com/brunomaida/Layers/commit/643015b8befacbcdc5b69fadf54af29916f86340) feat(ve): add the pure text rules (kind, fold, ids, merge) (S11.1 Task 4) (#107)
- [`aad153c`](https://github.com/brunomaida/Layers/commit/aad153c541761ad5563744cacf443c6ef7f4c476) feat(ve): draft site texts with a page preview instead of publishing at once (S11.1 Task 5) (#107)
- [`d5cd838`](https://github.com/brunomaida/Layers/commit/d5cd83805a667f6c029b00761b05bda6ce394d0a) fix(ve): keep previewed site texts out of stamps and published states (S11.1 Task 5) (#107)
- [`f008523`](https://github.com/brunomaida/Layers/commit/f0085239c01cb78277d737f4a3867c192c4ee8e8) feat(ve): publish marked site texts through set, then prune what the host confirms (S11.1 Task 6) (#107)
- [`8308f9f`](https://github.com/brunomaida/Layers/commit/8308f9fb26b5a94707fd7284ef6c5f53b53bdc17) fix(ve): report what actually went live and confirm missing text targets (S11.1 Task 6) (#107)
- [`9a90b4e`](https://github.com/brunomaida/Layers/commit/9a90b4ee00d518196f9f323fa45b97b09426193a) fix(ve): report live texts when the publish reread also fails (S11.1 Task 6) (#107)
- [`8ae48ac`](https://github.com/brunomaida/Layers/commit/8ae48acad3a813f6d854a838027019eb626c6099) feat(ve): add the Textos tab with a pruned text tree, filters and language (S11.1 Task 7) (#107)
- [`cc80e13`](https://github.com/brunomaida/Layers/commit/cc80e1377690662ad3f24594498083af54356b98) fix(ve): treat button-classed links as buttons in the text tree (S11.1 Task 7) (#107)
- [`a1d991b`](https://github.com/brunomaida/Layers/commit/a1d991b8cb4c0338a46684b6b562ecbf710acc7c) feat(ve): edit texts in place in the Textos tab (S11.1 Task 8) (#107)
- [`c082c45`](https://github.com/brunomaida/Layers/commit/c082c4532f83a7ebcc6dade149efa84232e935c5) fix(ve): keep words apart, reach both languages and keep focus in the text tab (S11.1 Task 8) (#107)
- [`a9f9c2e`](https://github.com/brunomaida/Layers/commit/a9f9c2e18b8676ba59aae5080e9f38ba666cecdb) fix(ve): restore alert focus by entry, not position (S11.1 Task 8) (#107)
- [`d11354a`](https://github.com/brunomaida/Layers/commit/d11354aaf397118f6d723c27f08adb414eb16be4) feat(ve): capture the page texts as ve-texts/1 from the mounted editor (S11.1 Task 9) (#107)
- [`814c716`](https://github.com/brunomaida/Layers/commit/814c716cd06c2f3f9e26b3e39bed8b35f2f91440) fix(ve): leave the output as it was when the text report cannot be written (S11.1 Task 9) (#107)
- [`a79c5f9`](https://github.com/brunomaida/Layers/commit/a79c5f9c6340eaaad0f1e951efce774823511837) fix(ve): keep draft site texts out of injected pages (S11.1 Task 10) (#107)
- [`07d33db`](https://github.com/brunomaida/Layers/commit/07d33db06006ab7b76fd55b930e1837e83b9b62b) docs(ve): document the text panel contract, capture and bm preview (S11.1 Task 10) (#107)
- [`5ee4e64`](https://github.com/brunomaida/Layers/commit/5ee4e641490e6b3fe416f6b8248ef820d9d1c255) docs(ve): correct the perf figures and state the bm durability risk (S11.1 Task 10) (#107)
- [`6936df6`](https://github.com/brunomaida/Layers/commit/6936df698d3211f1324fd964c90c5c6fdb3602a3) fix(ve): keep drafted site texts safe across new publishes, exits and late renders (S11.1) (#107)
- [`b41ee14`](https://github.com/brunomaida/Layers/commit/b41ee14433560db4fe485b306d4d017b04db10b7) fix(ve): adopt a newer published state at approval under text-only drafts (S11.1) (#107)
- [`a53d0ec`](https://github.com/brunomaida/Layers/commit/a53d0ece4d771dedce41b142441eebfea3e99838) docs(ve): state the text-only draft adoption of a newer publish (S11.1) (#107)

## Custo (tokens + tempo)

| Sessão | Início | Duração | Input | Output | Cache read | Cache create |
|---|---|---:|---:|---:|---:|---:|
| `c1ed669c` | 2026-12-11 15:29 | 36.50h | 830 | 323.1k | 76.66M | 2.25M |
| `agent-ab` | 2026-12-11 15:33 | 27.57h | 620 | 609.3k | 58.62M | 3.19M |
| `agent-a3` | 2026-12-12 18:00 | 4.7m | 56 | 25.4k | 2.34M | 164.4k |
| `agent-aa` | 2026-12-12 20:10 | 28.8m | 268 | 134.4k | 16.18M | 624.7k |
| `agent-a8` | 2026-12-12 20:24 | 2.7m | 40 | 17.5k | 435.6k | 118.5k |
| `agent-a6` | 2026-12-12 20:39 | 2.6m | 44 | 15.0k | 552.1k | 129.9k |
| `agent-a5` | 2026-12-12 20:44 | 9.6m | 120 | 70.1k | 5.58M | 518.6k |
| `agent-a5` | 2026-12-12 20:54 | 3.6m | 62 | 19.1k | 1.04M | 157.7k |
| `agent-ae` | 2026-12-12 20:58 | 11.6m | 116 | 147.2k | 5.82M | 476.9k |
| `agent-a5` | 2026-12-12 21:10 | 3.9m | 46 | 23.7k | 968.0k | 183.4k |
| `agent-a9` | 2026-12-12 21:15 | 8.2m | 74 | 72.7k | 2.78M | 335.5k |
| `agent-a4` | 2026-12-12 21:24 | 4.5m | 62 | 19.8k | 956.5k | 143.5k |
| `agent-aa` | 2026-12-12 21:29 | 50.9m | 220 | 361.2k | 22.28M | 3.83M |
| `agent-ab` | 2026-12-12 21:56 | 10.4m | 80 | 70.0k | 2.49M | 252.4k |
| `agent-a0` | 2026-12-12 22:20 | 7.7m | 94 | 31.4k | 2.02M | 150.5k |
| `agent-a2` | 2026-12-12 22:28 | 55.6m | 312 | 437.1k | 29.11M | 2.46M |
| `agent-a3` | 2026-12-12 22:56 | 8.9m | 100 | 44.8k | 2.98M | 220.5k |
| `agent-ad` | 2026-12-12 23:24 | 4.4m | 54 | 24.7k | 991.9k | 109.0k |
| `agent-ad` | 2026-12-12 23:29 | 50.0m | 274 | 332.1k | 26.53M | 3.27M |
| `agent-a1` | 2026-12-13 00:06 | 6.7m | 74 | 54.5k | 2.24M | 248.1k |
| `agent-a0` | 2026-12-13 00:20 | 3.0m | 56 | 10.1k | 747.5k | 85.1k |
| `agent-aa` | 2026-12-13 00:23 | 1.19h | 336 | 301.3k | 35.48M | 1.82M |
| `agent-a5` | 2026-12-13 01:04 | 11.0m | 104 | 57.4k | 3.38M | 217.4k |
| `agent-a8` | 2026-12-13 01:35 | 2.5m | 36 | 15.9k | 483.4k | 73.7k |
| `agent-ac` | 2026-12-13 01:38 | 24.7m | 206 | 187.7k | 19.06M | 1.15M |
| `agent-ab` | 2026-12-13 02:04 | 8.7m | 78 | 54.0k | 2.32M | 204.2k |
| `agent-ad` | 2026-12-13 02:13 | 26.4m | 190 | 120.4k | 13.61M | 1.34M |
| `agent-a0` | 2026-12-13 02:28 | 12.5m | 38 | 14.4k | 474.0k | 88.2k |
| `agent-a3` | 2026-12-13 02:28 | 9.4m | 100 | 43.6k | 3.46M | 224.2k |
| `agent-aa` | 2026-12-13 02:40 | 2.2m | 44 | 8.9k | 458.3k | 56.4k |
| `agent-a4` | 2026-12-13 02:43 | 17.3m | 192 | 103.1k | 10.66M | 406.0k |
| `agent-ae` | 2026-12-13 03:01 | 49.4m | 336 | 293.8k | 37.96M | 956.8k |
| `agent-aa` | 2026-12-13 03:51 | 7.5m | 88 | 48.9k | 2.92M | 238.2k |
| **Total (33)** | — | **72.76h** | **5.3k** | **4.09M** | **391.58M** | **25.68M** |
