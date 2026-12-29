# Implementation Report — s12-4b-light-table-opening

- **Branch:** `feature/261229-0-s12-4b-light-table-opening`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-29 06:32 → 2026-12-29 15:02
- **Status:** `final`
- **Gerado em:** 2026-12-29 15:02

## Resumo

Na Mesa (`?ui=mesa`): abrir, fechar, recarregar e reanalisar projetos, com histórico e aviso de arquivo mudado. (S12.4b)

## Mudanças

### Added (10)

- `changelog.d/feature-261229-0-s12-4b-light-table-opening.md` (+12/-0, doc)
- `docs/design/s12-light-table/boards/Abertura.dc.html` (+26/-0, doc)
- `docs/design/s12-light-table/boards/AberturaAparencia.dc.html` (+26/-0, doc)
- `docs/design/s12-light-table/boards/AberturaCheia.dc.html` (+26/-0, doc)
- `docs/design/s12-light-table/boards/AberturaCores.dc.html` (+36/-0, doc)
- `docs/design/s12-light-table/boards/AberturaErro.dc.html` (+26/-0, doc)
- `docs/design/s12-light-table/boards/AberturaEscura.dc.html` (+26/-0, doc)
- `docs/design/s12-light-table/boards/AberturaPalco.dc.html` (+26/-0, doc)
- `docs/design/s12-light-table/boards/AberturaVazia.dc.html` (+26/-0, doc)
- `docs/superpowers/plans/2026-12-29-s12-4b-light-table-opening.md` (+395/-0, doc)

### Changed (26)

- `docs/ARCHITECTURE.md` (+11/-3, doc)
- `docs/LOCAL-SETUP.md` (+13/-1, doc)
- `docs/RELEASE-CHECKLIST.md` (+1/-0, doc)
- `docs/_index.md` (+2/-2, doc)
- `docs/design/s12-light-table/README.md` (+35/-2, doc)
- `docs/design/s12-light-table/boards/Main.dc.html` (+37/-24, doc)
- `docs/design/s12-light-table/canvas.json` (+1/-1, doc)
- `docs/roadmap.data.json` (+16/-4, doc)
- `docs/roadmap.md` (+1/-1, doc)
- `docs/s12-parity.md` (+20/-26, doc)
- `docs/superpowers/specs/2026-12-28-s12-4-light-table-screen-design.md` (+20/-11, test)
- `e2e/autocreate.spec.js` (+21/-17, src)
- `e2e/browser-compat.spec.js` (+25/-28, src)
- `e2e/ctx-helpers.js` (+1/-1, src)
- `e2e/folder-helpers.js` (+64/-22, src)
- `e2e/layout-drift.spec.js` (+81/-109, src)
- `e2e/mesa-helpers.js` (+61/-0, src)
- `e2e/mesa.spec.js` (+1443/-9, src)
- `e2e/pending-persist.spec.js` (+114/-87, src)
- `e2e/perf-helpers.js` (+2/-2, src)
- `e2e/perf.spec.js` (+4/-4, src)
- `e2e/stale-banner.spec.js` (+48/-42, src)
- `e2e/watch-globs.spec.js` (+65/-81, src)
- `index.html` (+423/-56, other)
- `lib/layers-core.js` (+83/-5, src)
- `test/mesa.test.js` (+64/-5, test)

### Changelog fragment

**Added:**
- Na Mesa (`?ui=mesa`): abrir, fechar, recarregar e reanalisar projetos, com histórico e aviso de arquivo mudado. (S12.4b)
- Colunas que recolhem e mudam de largura, Plano e painel da câmera.
- Aparência: sete temas, claro e escuro do sistema, quatro cores de seleção, tamanho do texto, exportar, importar e restaurar.
- Testes de aceite: controles na abertura, contraste de todo texto e janela de 390 px.

**Perf:**
- measured — órbita no `traval`: tempo da thread principal por movimento do mouse na Mesa é 0,321 do da tela atual (12,11 contra 37,76 ms; limite 1,1).

## Arquivos tocados

### src (13)

- [`e2e/autocreate.spec.js`](../../../e2e/autocreate.spec.js) — M (+21/-17)
- [`e2e/browser-compat.spec.js`](../../../e2e/browser-compat.spec.js) — M (+25/-28)
- [`e2e/ctx-helpers.js`](../../../e2e/ctx-helpers.js) — M (+1/-1)
- [`e2e/folder-helpers.js`](../../../e2e/folder-helpers.js) — M (+64/-22)
- [`e2e/layout-drift.spec.js`](../../../e2e/layout-drift.spec.js) — M (+81/-109)
- [`e2e/mesa-helpers.js`](../../../e2e/mesa-helpers.js) — M (+61/-0)
- [`e2e/mesa.spec.js`](../../../e2e/mesa.spec.js) — M (+1443/-9)
- [`e2e/pending-persist.spec.js`](../../../e2e/pending-persist.spec.js) — M (+114/-87)
- [`e2e/perf-helpers.js`](../../../e2e/perf-helpers.js) — M (+2/-2)
- [`e2e/perf.spec.js`](../../../e2e/perf.spec.js) — M (+4/-4)
- [`e2e/stale-banner.spec.js`](../../../e2e/stale-banner.spec.js) — M (+48/-42)
- [`e2e/watch-globs.spec.js`](../../../e2e/watch-globs.spec.js) — M (+65/-81)
- [`lib/layers-core.js`](../../../lib/layers-core.js) — M (+83/-5)

### test (2)

- [`docs/superpowers/specs/2026-12-28-s12-4-light-table-screen-design.md`](../specs/2026-12-28-s12-4-light-table-screen-design.md) — M (+20/-11)
- [`test/mesa.test.js`](../../../test/mesa.test.js) — M (+64/-5)

### doc (20)

- [`changelog.d/feature-261229-0-s12-4b-light-table-opening.md`](../../../changelog.d/feature-261229-0-s12-4b-light-table-opening.md) — A (+12/-0)
- [`docs/ARCHITECTURE.md`](../../ARCHITECTURE.md) — M (+11/-3)
- [`docs/LOCAL-SETUP.md`](../../LOCAL-SETUP.md) — M (+13/-1)
- [`docs/RELEASE-CHECKLIST.md`](../../RELEASE-CHECKLIST.md) — M (+1/-0)
- [`docs/_index.md`](../../_index.md) — M (+2/-2)
- [`docs/design/s12-light-table/README.md`](../../design/s12-light-table/README.md) — M (+35/-2)
- [`docs/design/s12-light-table/boards/Abertura.dc.html`](../../design/s12-light-table/boards/Abertura.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/boards/AberturaAparencia.dc.html`](../../design/s12-light-table/boards/AberturaAparencia.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/boards/AberturaCheia.dc.html`](../../design/s12-light-table/boards/AberturaCheia.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/boards/AberturaCores.dc.html`](../../design/s12-light-table/boards/AberturaCores.dc.html) — A (+36/-0)
- [`docs/design/s12-light-table/boards/AberturaErro.dc.html`](../../design/s12-light-table/boards/AberturaErro.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/boards/AberturaEscura.dc.html`](../../design/s12-light-table/boards/AberturaEscura.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/boards/AberturaPalco.dc.html`](../../design/s12-light-table/boards/AberturaPalco.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/boards/AberturaVazia.dc.html`](../../design/s12-light-table/boards/AberturaVazia.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/boards/Main.dc.html`](../../design/s12-light-table/boards/Main.dc.html) — M (+37/-24)
- [`docs/design/s12-light-table/canvas.json`](../../design/s12-light-table/canvas.json) — M (+1/-1)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+16/-4)
- [`docs/roadmap.md`](../../roadmap.md) — M (+1/-1)
- [`docs/s12-parity.md`](../../s12-parity.md) — M (+20/-26)
- [`docs/superpowers/plans/2026-12-29-s12-4b-light-table-opening.md`](../plans/2026-12-29-s12-4b-light-table-opening.md) — A (+395/-0)

### other (1)

- [`index.html`](../../../index.html) — M (+423/-56)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`test/mesa.test.js`](../../../test/mesa.test.js)

## Commits ↔ changelog

- **Added:** Na Mesa (`?ui=mesa`): abrir, fechar, recarregar e reanalisar projetos, com histórico e aviso de arquivo mudado. (S12.4b)
  - [`375c5b8`](https://github.com/brunomaida/Layers/commit/375c5b8006602985b3ff5dba8239187ae44ac9ea) docs(S12.4b): start the Light Table opening leaf
  - [`7da770d`](https://github.com/brunomaida/Layers/commit/7da770d53039d90be2906656279f2b82c49fe4e7) docs(S12.4b): approve the calm opening boards and close D2
  - [`c2abcd2`](https://github.com/brunomaida/Layers/commit/c2abcd2cf6be4273766622af1d1370e417ef87d0) docs(S12.4b): implementation plan for the opening slice
  - [`eb6bfa9`](https://github.com/brunomaida/Layers/commit/eb6bfa945f34126d5393a0190027620b4e7a1c3c) docs(S12.4b): fix the plan after its review
  - [`1aa6731`](https://github.com/brunomaida/Layers/commit/1aa6731d74e2f59d2d18108411b92f712b6089b6) docs(S12.4b): per-screen variants of the project tests
  - [`d308f49`](https://github.com/brunomaida/Layers/commit/d308f49c4d8aba6a1fd1dbfe32296b46b5a9807c) feat(S12.4b): Light Table themes, colors and preferences (S12.4b Task 1)
  - [`036e1c7`](https://github.com/brunomaida/Layers/commit/036e1c774ec273268f83db37f86b81dd88952efb) fix(S12.4b): reject non-string theme names in Light Table preferences (S12.4b Task 1)
  - [`61f5f5a`](https://github.com/brunomaida/Layers/commit/61f5f5a44766a77f6d2753e8b8c4f5db156a1427) feat(S12.4b): Light Table shell, columns and system theme (S12.4b Task 2)
  - [`1152ee5`](https://github.com/brunomaida/Layers/commit/1152ee59ba8a55f0afb58465741a850e0e98100b) fix(S12.4b): keep stored column widths and focus on the Light Table (S12.4b Task 2)
  - [`76d92f6`](https://github.com/brunomaida/Layers/commit/76d92f674307e056547eeb6c6f79e1e8b482a6a4) feat(S12.4b): open, close and reload projects on the Light Table (S12.4b Task 3)
  - [`329847c`](https://github.com/brunomaida/Layers/commit/329847ca38e52c9c67db16154316dc756fd4e704) fix(S12.4b): project dialog measures and menu focus on the Light Table (S12.4b Task 3)
  - [`4249506`](https://github.com/brunomaida/Layers/commit/42495064ae6bd475380c1b33d30f266f3cd52a48) feat(S12.4b): Light Table appearance and settings file (S12.4b Task 4)
  - [`c18d207`](https://github.com/brunomaida/Layers/commit/c18d207217f5156e371554eb0cbf62efb90c87a6) fix(S12.4b): keep unknown stored keys on a Light Table import (S12.4b Task 4)
  - [`1f346da`](https://github.com/brunomaida/Layers/commit/1f346da5c8b71cb1ae66e16ce687217fea82c572) test(S12.4b): prove the Light Table settings round trip (S12.4b Task 4)
  - [`602e274`](https://github.com/brunomaida/Layers/commit/602e2748c2f868eef90b423b59c659c45dbe5c83) feat(S12.4b): Light Table plane slider and camera panel (S12.4b Task 5)
  - [`cd58f51`](https://github.com/brunomaida/Layers/commit/cd58f517f4bcc8178743f50e930132974a61cfb7) fix(S12.4b): fit the page in the camera angles and orbit across the panel (S12.4b Task 5)
  - [`4c226d4`](https://github.com/brunomaida/Layers/commit/4c226d4b4d0a746c4f1ec65f16751f26121f9df7) test(S12.4b): control count, contrast and parity of the opening (S12.4b Task 6)
  - [`3a622b6`](https://github.com/brunomaida/Layers/commit/3a622b678ca556c4479a29a25e1b8c8f913664a8) docs(S12.4b): amend the camera angle rows of the plan (S12.4b Task 6)
  - [`17a6740`](https://github.com/brunomaida/Layers/commit/17a6740f2ac50f31ceeaa063ad33d62ce3706e94) fix(S12.4b): keep the stage drag over panels and the plane distance on reset (S12.4b Task 6)
  - [`38e4ea2`](https://github.com/brunomaida/Layers/commit/38e4ea28dace085e0ddab67fee0883bdddca5a0b) test(S12.4b): tighten the contrast checks and docs of the opening (S12.4b Task 6)
  - [`fd424d2`](https://github.com/brunomaida/Layers/commit/fd424d2be59d3406a276a427925a220d408856c3) docs(S12.4b): record as-built deviations and notes for the next slices (S12.4b Task 6)
- **Added:** Colunas que recolhem e mudam de largura, Plano e painel da câmera.
  - [`375c5b8`](https://github.com/brunomaida/Layers/commit/375c5b8006602985b3ff5dba8239187ae44ac9ea) docs(S12.4b): start the Light Table opening leaf
  - [`7da770d`](https://github.com/brunomaida/Layers/commit/7da770d53039d90be2906656279f2b82c49fe4e7) docs(S12.4b): approve the calm opening boards and close D2
  - [`c2abcd2`](https://github.com/brunomaida/Layers/commit/c2abcd2cf6be4273766622af1d1370e417ef87d0) docs(S12.4b): implementation plan for the opening slice
  - [`eb6bfa9`](https://github.com/brunomaida/Layers/commit/eb6bfa945f34126d5393a0190027620b4e7a1c3c) docs(S12.4b): fix the plan after its review
  - [`1aa6731`](https://github.com/brunomaida/Layers/commit/1aa6731d74e2f59d2d18108411b92f712b6089b6) docs(S12.4b): per-screen variants of the project tests
  - [`d308f49`](https://github.com/brunomaida/Layers/commit/d308f49c4d8aba6a1fd1dbfe32296b46b5a9807c) feat(S12.4b): Light Table themes, colors and preferences (S12.4b Task 1)
  - [`036e1c7`](https://github.com/brunomaida/Layers/commit/036e1c774ec273268f83db37f86b81dd88952efb) fix(S12.4b): reject non-string theme names in Light Table preferences (S12.4b Task 1)
  - [`61f5f5a`](https://github.com/brunomaida/Layers/commit/61f5f5a44766a77f6d2753e8b8c4f5db156a1427) feat(S12.4b): Light Table shell, columns and system theme (S12.4b Task 2)
  - [`1152ee5`](https://github.com/brunomaida/Layers/commit/1152ee59ba8a55f0afb58465741a850e0e98100b) fix(S12.4b): keep stored column widths and focus on the Light Table (S12.4b Task 2)
  - [`76d92f6`](https://github.com/brunomaida/Layers/commit/76d92f674307e056547eeb6c6f79e1e8b482a6a4) feat(S12.4b): open, close and reload projects on the Light Table (S12.4b Task 3)
  - [`329847c`](https://github.com/brunomaida/Layers/commit/329847ca38e52c9c67db16154316dc756fd4e704) fix(S12.4b): project dialog measures and menu focus on the Light Table (S12.4b Task 3)
  - [`4249506`](https://github.com/brunomaida/Layers/commit/42495064ae6bd475380c1b33d30f266f3cd52a48) feat(S12.4b): Light Table appearance and settings file (S12.4b Task 4)
  - [`c18d207`](https://github.com/brunomaida/Layers/commit/c18d207217f5156e371554eb0cbf62efb90c87a6) fix(S12.4b): keep unknown stored keys on a Light Table import (S12.4b Task 4)
  - [`1f346da`](https://github.com/brunomaida/Layers/commit/1f346da5c8b71cb1ae66e16ce687217fea82c572) test(S12.4b): prove the Light Table settings round trip (S12.4b Task 4)
  - [`602e274`](https://github.com/brunomaida/Layers/commit/602e2748c2f868eef90b423b59c659c45dbe5c83) feat(S12.4b): Light Table plane slider and camera panel (S12.4b Task 5)
  - [`cd58f51`](https://github.com/brunomaida/Layers/commit/cd58f517f4bcc8178743f50e930132974a61cfb7) fix(S12.4b): fit the page in the camera angles and orbit across the panel (S12.4b Task 5)
  - [`4c226d4`](https://github.com/brunomaida/Layers/commit/4c226d4b4d0a746c4f1ec65f16751f26121f9df7) test(S12.4b): control count, contrast and parity of the opening (S12.4b Task 6)
  - [`28d9c42`](https://github.com/brunomaida/Layers/commit/28d9c4276354bedaa46b46a047d604a99d4bac82) chore: regenerate docs index and roadmap data
  - [`3a622b6`](https://github.com/brunomaida/Layers/commit/3a622b678ca556c4479a29a25e1b8c8f913664a8) docs(S12.4b): amend the camera angle rows of the plan (S12.4b Task 6)
  - [`17a6740`](https://github.com/brunomaida/Layers/commit/17a6740f2ac50f31ceeaa063ad33d62ce3706e94) fix(S12.4b): keep the stage drag over panels and the plane distance on reset (S12.4b Task 6)
  - [`38e4ea2`](https://github.com/brunomaida/Layers/commit/38e4ea28dace085e0ddab67fee0883bdddca5a0b) test(S12.4b): tighten the contrast checks and docs of the opening (S12.4b Task 6)
  - [`fd424d2`](https://github.com/brunomaida/Layers/commit/fd424d2be59d3406a276a427925a220d408856c3) docs(S12.4b): record as-built deviations and notes for the next slices (S12.4b Task 6)
- **Added:** Aparência: sete temas, claro e escuro do sistema, quatro cores de seleção, tamanho do texto, exportar, importar e restaurar.
  - [`375c5b8`](https://github.com/brunomaida/Layers/commit/375c5b8006602985b3ff5dba8239187ae44ac9ea) docs(S12.4b): start the Light Table opening leaf
  - [`7da770d`](https://github.com/brunomaida/Layers/commit/7da770d53039d90be2906656279f2b82c49fe4e7) docs(S12.4b): approve the calm opening boards and close D2
  - [`c2abcd2`](https://github.com/brunomaida/Layers/commit/c2abcd2cf6be4273766622af1d1370e417ef87d0) docs(S12.4b): implementation plan for the opening slice
  - [`eb6bfa9`](https://github.com/brunomaida/Layers/commit/eb6bfa945f34126d5393a0190027620b4e7a1c3c) docs(S12.4b): fix the plan after its review
  - [`1aa6731`](https://github.com/brunomaida/Layers/commit/1aa6731d74e2f59d2d18108411b92f712b6089b6) docs(S12.4b): per-screen variants of the project tests
  - [`d308f49`](https://github.com/brunomaida/Layers/commit/d308f49c4d8aba6a1fd1dbfe32296b46b5a9807c) feat(S12.4b): Light Table themes, colors and preferences (S12.4b Task 1)
  - [`036e1c7`](https://github.com/brunomaida/Layers/commit/036e1c774ec273268f83db37f86b81dd88952efb) fix(S12.4b): reject non-string theme names in Light Table preferences (S12.4b Task 1)
  - [`61f5f5a`](https://github.com/brunomaida/Layers/commit/61f5f5a44766a77f6d2753e8b8c4f5db156a1427) feat(S12.4b): Light Table shell, columns and system theme (S12.4b Task 2)
  - [`1152ee5`](https://github.com/brunomaida/Layers/commit/1152ee59ba8a55f0afb58465741a850e0e98100b) fix(S12.4b): keep stored column widths and focus on the Light Table (S12.4b Task 2)
  - [`76d92f6`](https://github.com/brunomaida/Layers/commit/76d92f674307e056547eeb6c6f79e1e8b482a6a4) feat(S12.4b): open, close and reload projects on the Light Table (S12.4b Task 3)
  - [`329847c`](https://github.com/brunomaida/Layers/commit/329847ca38e52c9c67db16154316dc756fd4e704) fix(S12.4b): project dialog measures and menu focus on the Light Table (S12.4b Task 3)
  - [`4249506`](https://github.com/brunomaida/Layers/commit/42495064ae6bd475380c1b33d30f266f3cd52a48) feat(S12.4b): Light Table appearance and settings file (S12.4b Task 4)
  - [`c18d207`](https://github.com/brunomaida/Layers/commit/c18d207217f5156e371554eb0cbf62efb90c87a6) fix(S12.4b): keep unknown stored keys on a Light Table import (S12.4b Task 4)
  - [`1f346da`](https://github.com/brunomaida/Layers/commit/1f346da5c8b71cb1ae66e16ce687217fea82c572) test(S12.4b): prove the Light Table settings round trip (S12.4b Task 4)
  - [`602e274`](https://github.com/brunomaida/Layers/commit/602e2748c2f868eef90b423b59c659c45dbe5c83) feat(S12.4b): Light Table plane slider and camera panel (S12.4b Task 5)
  - [`cd58f51`](https://github.com/brunomaida/Layers/commit/cd58f517f4bcc8178743f50e930132974a61cfb7) fix(S12.4b): fit the page in the camera angles and orbit across the panel (S12.4b Task 5)
  - [`4c226d4`](https://github.com/brunomaida/Layers/commit/4c226d4b4d0a746c4f1ec65f16751f26121f9df7) test(S12.4b): control count, contrast and parity of the opening (S12.4b Task 6)
  - [`28d9c42`](https://github.com/brunomaida/Layers/commit/28d9c4276354bedaa46b46a047d604a99d4bac82) chore: regenerate docs index and roadmap data
  - [`3a622b6`](https://github.com/brunomaida/Layers/commit/3a622b678ca556c4479a29a25e1b8c8f913664a8) docs(S12.4b): amend the camera angle rows of the plan (S12.4b Task 6)
  - [`17a6740`](https://github.com/brunomaida/Layers/commit/17a6740f2ac50f31ceeaa063ad33d62ce3706e94) fix(S12.4b): keep the stage drag over panels and the plane distance on reset (S12.4b Task 6)
  - [`38e4ea2`](https://github.com/brunomaida/Layers/commit/38e4ea28dace085e0ddab67fee0883bdddca5a0b) test(S12.4b): tighten the contrast checks and docs of the opening (S12.4b Task 6)
  - [`fd424d2`](https://github.com/brunomaida/Layers/commit/fd424d2be59d3406a276a427925a220d408856c3) docs(S12.4b): record as-built deviations and notes for the next slices (S12.4b Task 6)
- **Added:** Testes de aceite: controles na abertura, contraste de todo texto e janela de 390 px.
  - [`375c5b8`](https://github.com/brunomaida/Layers/commit/375c5b8006602985b3ff5dba8239187ae44ac9ea) docs(S12.4b): start the Light Table opening leaf
  - [`7da770d`](https://github.com/brunomaida/Layers/commit/7da770d53039d90be2906656279f2b82c49fe4e7) docs(S12.4b): approve the calm opening boards and close D2
  - [`c2abcd2`](https://github.com/brunomaida/Layers/commit/c2abcd2cf6be4273766622af1d1370e417ef87d0) docs(S12.4b): implementation plan for the opening slice
  - [`eb6bfa9`](https://github.com/brunomaida/Layers/commit/eb6bfa945f34126d5393a0190027620b4e7a1c3c) docs(S12.4b): fix the plan after its review
  - [`1aa6731`](https://github.com/brunomaida/Layers/commit/1aa6731d74e2f59d2d18108411b92f712b6089b6) docs(S12.4b): per-screen variants of the project tests
  - [`d308f49`](https://github.com/brunomaida/Layers/commit/d308f49c4d8aba6a1fd1dbfe32296b46b5a9807c) feat(S12.4b): Light Table themes, colors and preferences (S12.4b Task 1)
  - [`036e1c7`](https://github.com/brunomaida/Layers/commit/036e1c774ec273268f83db37f86b81dd88952efb) fix(S12.4b): reject non-string theme names in Light Table preferences (S12.4b Task 1)
  - [`61f5f5a`](https://github.com/brunomaida/Layers/commit/61f5f5a44766a77f6d2753e8b8c4f5db156a1427) feat(S12.4b): Light Table shell, columns and system theme (S12.4b Task 2)
  - [`1152ee5`](https://github.com/brunomaida/Layers/commit/1152ee59ba8a55f0afb58465741a850e0e98100b) fix(S12.4b): keep stored column widths and focus on the Light Table (S12.4b Task 2)
  - [`76d92f6`](https://github.com/brunomaida/Layers/commit/76d92f674307e056547eeb6c6f79e1e8b482a6a4) feat(S12.4b): open, close and reload projects on the Light Table (S12.4b Task 3)
  - [`329847c`](https://github.com/brunomaida/Layers/commit/329847ca38e52c9c67db16154316dc756fd4e704) fix(S12.4b): project dialog measures and menu focus on the Light Table (S12.4b Task 3)
  - [`4249506`](https://github.com/brunomaida/Layers/commit/42495064ae6bd475380c1b33d30f266f3cd52a48) feat(S12.4b): Light Table appearance and settings file (S12.4b Task 4)
  - [`c18d207`](https://github.com/brunomaida/Layers/commit/c18d207217f5156e371554eb0cbf62efb90c87a6) fix(S12.4b): keep unknown stored keys on a Light Table import (S12.4b Task 4)
  - [`1f346da`](https://github.com/brunomaida/Layers/commit/1f346da5c8b71cb1ae66e16ce687217fea82c572) test(S12.4b): prove the Light Table settings round trip (S12.4b Task 4)
  - [`602e274`](https://github.com/brunomaida/Layers/commit/602e2748c2f868eef90b423b59c659c45dbe5c83) feat(S12.4b): Light Table plane slider and camera panel (S12.4b Task 5)
  - [`cd58f51`](https://github.com/brunomaida/Layers/commit/cd58f517f4bcc8178743f50e930132974a61cfb7) fix(S12.4b): fit the page in the camera angles and orbit across the panel (S12.4b Task 5)
  - [`4c226d4`](https://github.com/brunomaida/Layers/commit/4c226d4b4d0a746c4f1ec65f16751f26121f9df7) test(S12.4b): control count, contrast and parity of the opening (S12.4b Task 6)
  - [`28d9c42`](https://github.com/brunomaida/Layers/commit/28d9c4276354bedaa46b46a047d604a99d4bac82) chore: regenerate docs index and roadmap data
  - [`3a622b6`](https://github.com/brunomaida/Layers/commit/3a622b678ca556c4479a29a25e1b8c8f913664a8) docs(S12.4b): amend the camera angle rows of the plan (S12.4b Task 6)
  - [`17a6740`](https://github.com/brunomaida/Layers/commit/17a6740f2ac50f31ceeaa063ad33d62ce3706e94) fix(S12.4b): keep the stage drag over panels and the plane distance on reset (S12.4b Task 6)
  - [`38e4ea2`](https://github.com/brunomaida/Layers/commit/38e4ea28dace085e0ddab67fee0883bdddca5a0b) test(S12.4b): tighten the contrast checks and docs of the opening (S12.4b Task 6)
  - [`fd424d2`](https://github.com/brunomaida/Layers/commit/fd424d2be59d3406a276a427925a220d408856c3) docs(S12.4b): record as-built deviations and notes for the next slices (S12.4b Task 6)
- **Perf:** measured — órbita no `traval`: tempo da thread principal por movimento do mouse na Mesa é 0,321 do da tela atual (12,11 contra 37,76 ms; limite 1,1).
  - [`375c5b8`](https://github.com/brunomaida/Layers/commit/375c5b8006602985b3ff5dba8239187ae44ac9ea) docs(S12.4b): start the Light Table opening leaf
  - [`7da770d`](https://github.com/brunomaida/Layers/commit/7da770d53039d90be2906656279f2b82c49fe4e7) docs(S12.4b): approve the calm opening boards and close D2
  - [`c2abcd2`](https://github.com/brunomaida/Layers/commit/c2abcd2cf6be4273766622af1d1370e417ef87d0) docs(S12.4b): implementation plan for the opening slice
  - [`eb6bfa9`](https://github.com/brunomaida/Layers/commit/eb6bfa945f34126d5393a0190027620b4e7a1c3c) docs(S12.4b): fix the plan after its review
  - [`1aa6731`](https://github.com/brunomaida/Layers/commit/1aa6731d74e2f59d2d18108411b92f712b6089b6) docs(S12.4b): per-screen variants of the project tests
  - [`d308f49`](https://github.com/brunomaida/Layers/commit/d308f49c4d8aba6a1fd1dbfe32296b46b5a9807c) feat(S12.4b): Light Table themes, colors and preferences (S12.4b Task 1)
  - [`036e1c7`](https://github.com/brunomaida/Layers/commit/036e1c774ec273268f83db37f86b81dd88952efb) fix(S12.4b): reject non-string theme names in Light Table preferences (S12.4b Task 1)
  - [`61f5f5a`](https://github.com/brunomaida/Layers/commit/61f5f5a44766a77f6d2753e8b8c4f5db156a1427) feat(S12.4b): Light Table shell, columns and system theme (S12.4b Task 2)
  - [`1152ee5`](https://github.com/brunomaida/Layers/commit/1152ee59ba8a55f0afb58465741a850e0e98100b) fix(S12.4b): keep stored column widths and focus on the Light Table (S12.4b Task 2)
  - [`76d92f6`](https://github.com/brunomaida/Layers/commit/76d92f674307e056547eeb6c6f79e1e8b482a6a4) feat(S12.4b): open, close and reload projects on the Light Table (S12.4b Task 3)
  - [`329847c`](https://github.com/brunomaida/Layers/commit/329847ca38e52c9c67db16154316dc756fd4e704) fix(S12.4b): project dialog measures and menu focus on the Light Table (S12.4b Task 3)
  - [`4249506`](https://github.com/brunomaida/Layers/commit/42495064ae6bd475380c1b33d30f266f3cd52a48) feat(S12.4b): Light Table appearance and settings file (S12.4b Task 4)
  - [`c18d207`](https://github.com/brunomaida/Layers/commit/c18d207217f5156e371554eb0cbf62efb90c87a6) fix(S12.4b): keep unknown stored keys on a Light Table import (S12.4b Task 4)
  - [`1f346da`](https://github.com/brunomaida/Layers/commit/1f346da5c8b71cb1ae66e16ce687217fea82c572) test(S12.4b): prove the Light Table settings round trip (S12.4b Task 4)
  - [`602e274`](https://github.com/brunomaida/Layers/commit/602e2748c2f868eef90b423b59c659c45dbe5c83) feat(S12.4b): Light Table plane slider and camera panel (S12.4b Task 5)
  - [`cd58f51`](https://github.com/brunomaida/Layers/commit/cd58f517f4bcc8178743f50e930132974a61cfb7) fix(S12.4b): fit the page in the camera angles and orbit across the panel (S12.4b Task 5)
  - [`4c226d4`](https://github.com/brunomaida/Layers/commit/4c226d4b4d0a746c4f1ec65f16751f26121f9df7) test(S12.4b): control count, contrast and parity of the opening (S12.4b Task 6)
  - [`28d9c42`](https://github.com/brunomaida/Layers/commit/28d9c4276354bedaa46b46a047d604a99d4bac82) chore: regenerate docs index and roadmap data
  - [`3a622b6`](https://github.com/brunomaida/Layers/commit/3a622b678ca556c4479a29a25e1b8c8f913664a8) docs(S12.4b): amend the camera angle rows of the plan (S12.4b Task 6)
  - [`17a6740`](https://github.com/brunomaida/Layers/commit/17a6740f2ac50f31ceeaa063ad33d62ce3706e94) fix(S12.4b): keep the stage drag over panels and the plane distance on reset (S12.4b Task 6)
  - [`38e4ea2`](https://github.com/brunomaida/Layers/commit/38e4ea28dace085e0ddab67fee0883bdddca5a0b) test(S12.4b): tighten the contrast checks and docs of the opening (S12.4b Task 6)
  - [`fd424d2`](https://github.com/brunomaida/Layers/commit/fd424d2be59d3406a276a427925a220d408856c3) docs(S12.4b): record as-built deviations and notes for the next slices (S12.4b Task 6)

### Todos os commits

- [`375c5b8`](https://github.com/brunomaida/Layers/commit/375c5b8006602985b3ff5dba8239187ae44ac9ea) docs(S12.4b): start the Light Table opening leaf
- [`7da770d`](https://github.com/brunomaida/Layers/commit/7da770d53039d90be2906656279f2b82c49fe4e7) docs(S12.4b): approve the calm opening boards and close D2
- [`c2abcd2`](https://github.com/brunomaida/Layers/commit/c2abcd2cf6be4273766622af1d1370e417ef87d0) docs(S12.4b): implementation plan for the opening slice
- [`eb6bfa9`](https://github.com/brunomaida/Layers/commit/eb6bfa945f34126d5393a0190027620b4e7a1c3c) docs(S12.4b): fix the plan after its review
- [`1aa6731`](https://github.com/brunomaida/Layers/commit/1aa6731d74e2f59d2d18108411b92f712b6089b6) docs(S12.4b): per-screen variants of the project tests
- [`d308f49`](https://github.com/brunomaida/Layers/commit/d308f49c4d8aba6a1fd1dbfe32296b46b5a9807c) feat(S12.4b): Light Table themes, colors and preferences (S12.4b Task 1)
- [`036e1c7`](https://github.com/brunomaida/Layers/commit/036e1c774ec273268f83db37f86b81dd88952efb) fix(S12.4b): reject non-string theme names in Light Table preferences (S12.4b Task 1)
- [`61f5f5a`](https://github.com/brunomaida/Layers/commit/61f5f5a44766a77f6d2753e8b8c4f5db156a1427) feat(S12.4b): Light Table shell, columns and system theme (S12.4b Task 2)
- [`1152ee5`](https://github.com/brunomaida/Layers/commit/1152ee59ba8a55f0afb58465741a850e0e98100b) fix(S12.4b): keep stored column widths and focus on the Light Table (S12.4b Task 2)
- [`76d92f6`](https://github.com/brunomaida/Layers/commit/76d92f674307e056547eeb6c6f79e1e8b482a6a4) feat(S12.4b): open, close and reload projects on the Light Table (S12.4b Task 3)
- [`329847c`](https://github.com/brunomaida/Layers/commit/329847ca38e52c9c67db16154316dc756fd4e704) fix(S12.4b): project dialog measures and menu focus on the Light Table (S12.4b Task 3)
- [`4249506`](https://github.com/brunomaida/Layers/commit/42495064ae6bd475380c1b33d30f266f3cd52a48) feat(S12.4b): Light Table appearance and settings file (S12.4b Task 4)
- [`c18d207`](https://github.com/brunomaida/Layers/commit/c18d207217f5156e371554eb0cbf62efb90c87a6) fix(S12.4b): keep unknown stored keys on a Light Table import (S12.4b Task 4)
- [`1f346da`](https://github.com/brunomaida/Layers/commit/1f346da5c8b71cb1ae66e16ce687217fea82c572) test(S12.4b): prove the Light Table settings round trip (S12.4b Task 4)
- [`602e274`](https://github.com/brunomaida/Layers/commit/602e2748c2f868eef90b423b59c659c45dbe5c83) feat(S12.4b): Light Table plane slider and camera panel (S12.4b Task 5)
- [`cd58f51`](https://github.com/brunomaida/Layers/commit/cd58f517f4bcc8178743f50e930132974a61cfb7) fix(S12.4b): fit the page in the camera angles and orbit across the panel (S12.4b Task 5)
- [`4c226d4`](https://github.com/brunomaida/Layers/commit/4c226d4b4d0a746c4f1ec65f16751f26121f9df7) test(S12.4b): control count, contrast and parity of the opening (S12.4b Task 6)
- [`28d9c42`](https://github.com/brunomaida/Layers/commit/28d9c4276354bedaa46b46a047d604a99d4bac82) chore: regenerate docs index and roadmap data
- [`3a622b6`](https://github.com/brunomaida/Layers/commit/3a622b678ca556c4479a29a25e1b8c8f913664a8) docs(S12.4b): amend the camera angle rows of the plan (S12.4b Task 6)
- [`17a6740`](https://github.com/brunomaida/Layers/commit/17a6740f2ac50f31ceeaa063ad33d62ce3706e94) fix(S12.4b): keep the stage drag over panels and the plane distance on reset (S12.4b Task 6)
- [`38e4ea2`](https://github.com/brunomaida/Layers/commit/38e4ea28dace085e0ddab67fee0883bdddca5a0b) test(S12.4b): tighten the contrast checks and docs of the opening (S12.4b Task 6)
- [`fd424d2`](https://github.com/brunomaida/Layers/commit/fd424d2be59d3406a276a427925a220d408856c3) docs(S12.4b): record as-built deviations and notes for the next slices (S12.4b Task 6)

## Custo (tokens + tempo)

_Sem sessões Claude detectadas no range._
