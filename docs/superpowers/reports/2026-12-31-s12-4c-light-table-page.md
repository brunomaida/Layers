# Implementation Report — s12-4c-light-table-page

- **Branch:** `feature/261229-0-s12-4c-light-table-page`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-29 16:16 → 2026-12-31 19:12
- **Status:** `final`
- **Gerado em:** 2026-12-31 19:12

## Resumo

Na Mesa (`?ui=mesa`): a coluna Página com Níveis, Árvore e Regras, busca por texto e por valor de cor ou comprimento, e o código da regra na própria linha. (S12.4c)

## Mudanças

### Added (6)

- `changelog.d/feature-261229-0-s12-4c-light-table-page.md` (+19/-0, doc)
- `docs/design/s12-light-table/boards/PaginaEsconder.dc.html` (+26/-0, doc)
- `docs/design/s12-light-table/boards/PaginaEscondidos.dc.html` (+26/-0, doc)
- `docs/design/s12-light-table/boards/PaginaEsqueleto.dc.html` (+26/-0, doc)
- `docs/design/s12-light-table/boards/PaginaValor.dc.html` (+26/-0, doc)
- `docs/superpowers/plans/2026-12-29-s12-4c-light-table-page.md` (+516/-0, doc)

### Changed (18)

- `docs/ARCHITECTURE.md` (+25/-5, doc)
- `docs/LOCAL-SETUP.md` (+5/-0, doc)
- `docs/RELEASE-CHECKLIST.md` (+3/-2, doc)
- `docs/_index.md` (+2/-2, doc)
- `docs/design/s12-light-table/README.md` (+22/-2, doc)
- `docs/design/s12-light-table/boards/Main.dc.html` (+21/-14, doc)
- `docs/design/s12-light-table/canvas.json` (+1/-1, doc)
- `docs/roadmap.data.json` (+10/-4, doc)
- `docs/roadmap.md` (+2/-2, doc)
- `docs/s12-parity.md` (+10/-10, doc)
- `docs/superpowers/specs/2026-12-25-s12-1-origin-rule-design.md` (+5/-3, test)
- `docs/superpowers/specs/2026-12-28-s12-4-light-table-screen-design.md` (+40/-9, test)
- `e2e/mesa-helpers.js` (+1/-1, src)
- `e2e/mesa.spec.js` (+2758/-11, src)
- `e2e/perf.spec.js` (+59/-13, src)
- `index.html` (+715/-126, other)
- `lib/layers-core.js` (+127/-3, src)
- `test/mesa.test.js` (+83/-6, test)

### Changelog fragment

**Added:**
- Na Mesa (`?ui=mesa`): a coluna Página com Níveis, Árvore e Regras, busca por texto e por valor de cor ou comprimento, e o código da regra na própria linha. (S12.4c)
- Solo e realce de nível, força do destaque, opacidade das demais e três rampas de cor por profundidade.
- Menu do botão direito com as camadas sob o cursor, separar as camadas a partir de um elemento e esconder o que cobre outro.
- Esqueleto da página no palco, com o papel de cada caixa e a intensidade.

**Fixed:**
- Na Mesa, trocar de layout ou de projeto não leva as marcas de câmera, ramo e isolamento do anterior.
- Na Mesa, com o último projeto ainda por abrir, mexer no palco não troca a câmera guardada dele.
- Na Mesa, levar o Plano a 0 não perde mais a distância entre camadas.

**Perf:**
- measured — busca por valor (`1rem`, 4 achados) em 1657 nós: de 80,6 a 127,9 ms em cinco execuções (orçamento 200 ms).
- measured — órbita no `traval` com o esqueleto ligado: tempo da thread principal por movimento do mouse na Mesa é 0,580, 0,665 e 0,693 do da tela atual em três execuções, e 0,606 depois do último ajuste (limite 1,1). Sem o esqueleto: 0,327 e 0,333.
- measured — o primeiro quadro de um arrasto com o esqueleto ligado leva de 150 a 183 ms, contra 83 a 117 ms sem ele (desenho por software num contêiner).

## Arquivos tocados

### src (4)

- [`e2e/mesa-helpers.js`](../../../e2e/mesa-helpers.js) — M (+1/-1)
- [`e2e/mesa.spec.js`](../../../e2e/mesa.spec.js) — M (+2758/-11)
- [`e2e/perf.spec.js`](../../../e2e/perf.spec.js) — M (+59/-13)
- [`lib/layers-core.js`](../../../lib/layers-core.js) — M (+127/-3)

### test (3)

- [`docs/superpowers/specs/2026-12-25-s12-1-origin-rule-design.md`](../specs/2026-12-25-s12-1-origin-rule-design.md) — M (+5/-3)
- [`docs/superpowers/specs/2026-12-28-s12-4-light-table-screen-design.md`](../specs/2026-12-28-s12-4-light-table-screen-design.md) — M (+40/-9)
- [`test/mesa.test.js`](../../../test/mesa.test.js) — M (+83/-6)

### doc (16)

- [`changelog.d/feature-261229-0-s12-4c-light-table-page.md`](../../../changelog.d/feature-261229-0-s12-4c-light-table-page.md) — A (+19/-0)
- [`docs/ARCHITECTURE.md`](../../ARCHITECTURE.md) — M (+25/-5)
- [`docs/LOCAL-SETUP.md`](../../LOCAL-SETUP.md) — M (+5/-0)
- [`docs/RELEASE-CHECKLIST.md`](../../RELEASE-CHECKLIST.md) — M (+3/-2)
- [`docs/_index.md`](../../_index.md) — M (+2/-2)
- [`docs/design/s12-light-table/README.md`](../../design/s12-light-table/README.md) — M (+22/-2)
- [`docs/design/s12-light-table/boards/Main.dc.html`](../../design/s12-light-table/boards/Main.dc.html) — M (+21/-14)
- [`docs/design/s12-light-table/boards/PaginaEsconder.dc.html`](../../design/s12-light-table/boards/PaginaEsconder.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/boards/PaginaEscondidos.dc.html`](../../design/s12-light-table/boards/PaginaEscondidos.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/boards/PaginaEsqueleto.dc.html`](../../design/s12-light-table/boards/PaginaEsqueleto.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/boards/PaginaValor.dc.html`](../../design/s12-light-table/boards/PaginaValor.dc.html) — A (+26/-0)
- [`docs/design/s12-light-table/canvas.json`](../../design/s12-light-table/canvas.json) — M (+1/-1)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+10/-4)
- [`docs/roadmap.md`](../../roadmap.md) — M (+2/-2)
- [`docs/s12-parity.md`](../../s12-parity.md) — M (+10/-10)
- [`docs/superpowers/plans/2026-12-29-s12-4c-light-table-page.md`](../plans/2026-12-29-s12-4c-light-table-page.md) — A (+516/-0)

### other (1)

- [`index.html`](../../../index.html) — M (+715/-126)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`test/mesa.test.js`](../../../test/mesa.test.js)

## Commits ↔ changelog

- **Added:** Na Mesa (`?ui=mesa`): a coluna Página com Níveis, Árvore e Regras, busca por texto e por valor de cor ou comprimento, e o código da regra na própria linha. (S12.4c)
  - [`692af99`](https://github.com/brunomaida/Layers/commit/692af997090a8de9e97fc6ebc1f190ffaf77cff4) docs(S12.4c): mock boards for hiding, value search and skeleton roles
  - [`808f462`](https://github.com/brunomaida/Layers/commit/808f4629d2ca02fa26882decd2d5abea97795382) docs(S12.4c): spec update and implementation plan for the page slice
  - [`e50acb0`](https://github.com/brunomaida/Layers/commit/e50acb0fa9cd58e83b6b1fa20db01dffbf9b797b) docs(S12.4c): fix the plan after review
  - [`8c99542`](https://github.com/brunomaida/Layers/commit/8c99542dca5a48e39f4fabe54bcf79e73474d14d) docs(S12.4c): tighten four plan details from the second review
  - [`01c931b`](https://github.com/brunomaida/Layers/commit/01c931b806e5106913d1df3e360c876040325349) docs(S12.4c): record the owner's approval of the plan and boards
  - [`f1a42e5`](https://github.com/brunomaida/Layers/commit/f1a42e515c4f58b3aeae292271d9faaa54e2e13d) feat(S12.4c): layer ramps, skeleton roles and value matching (S12.4c Task 1)
  - [`4a82de3`](https://github.com/brunomaida/Layers/commit/4a82de34651163ccdc3c6acfd74b1e0b494d5e0e) fix(S12.4c): cover value matching and role edge cases (S12.4c Task 1)
  - [`5f14587`](https://github.com/brunomaida/Layers/commit/5f14587096b07c12e83d836056f9b0232237ebdf) docs(S12.4c): record the role edge cases of the skeleton
  - [`43b9c39`](https://github.com/brunomaida/Layers/commit/43b9c39249b841b68a0fe1bbddb40217f26b9015) feat(S12.4c): levels, level focus and layer colors on the Light Table (S12.4c Task 2)
  - [`8e15de9`](https://github.com/brunomaida/Layers/commit/8e15de9649e2b88a8b8f0c8885497ba2bf5dd411) fix(S12.4c): light the whole level when an element is selected (S12.4c Task 2)
  - [`2ebc6fd`](https://github.com/brunomaida/Layers/commit/2ebc6fd4adda78594ddcee38368930df32eac2b5) fix(S12.4c): level focus, solo and keyboard focus on the level list (S12.4c Task 2)
  - [`0fd16fd`](https://github.com/brunomaida/Layers/commit/0fd16fdf02ad10f36e4ef5d648a20faed9382695) refactor(S12.4c): share the tree, rules and window code of the layer lists (S12.4c Task 3)
  - [`26f5253`](https://github.com/brunomaida/Layers/commit/26f5253df6188b7b92fe45e78c89323c0a32fd8f) feat(S12.4c): tree, rules, text search and inline code on the Light Table (S12.4c Task 3)
  - [`b0529c1`](https://github.com/brunomaida/Layers/commit/b0529c1034dd369d838fdd9fe561470c2840eaa9) fix(S12.4c): reveal, search text and rule defaults of the page lists (S12.4c Task 3)
  - [`2291857`](https://github.com/brunomaida/Layers/commit/2291857910e68e21a54de2070bcdc812a0940ff0) fix(S12.4c): nested hits and the no-folder note (S12.4c Task 3)
  - [`587d785`](https://github.com/brunomaida/Layers/commit/587d785a5054c7555d076299720c980024d047d9) feat(S12.4c): search elements by color and length (S12.4c Task 4)
  - [`ecb6e27`](https://github.com/brunomaida/Layers/commit/ecb6e27044a17cdf6bed2b87979361ea578ce32c) fix(S12.4c): keep value hits across a page scan (S12.4c Task 4)
  - [`7f38b17`](https://github.com/brunomaida/Layers/commit/7f38b17abcbeeb6e23470c1621d5641574024baa) fix(S12.4c): search inside Rules, transitions and logical properties (S12.4c Task 4)
  - [`e44a90b`](https://github.com/brunomaida/Layers/commit/e44a90bb9ba60ce85024486033fc8eceea140650) fix(S12.4c): mark found uses in Rules (S12.4c Task 4)
  - [`bf22c19`](https://github.com/brunomaida/Layers/commit/bf22c1914e0f8245f9b40742ef94cdd5d3405e23) feat(S12.4c): layers under the cursor, branch depth and keys on the Light Table (S12.4c Task 5)
  - [`5d75ab0`](https://github.com/brunomaida/Layers/commit/5d75ab0aecffe71ce973df05510ef17b8f5dfb8c) docs(S12.4c): fix tasks 5 to 8 of the plan after a full review
  - [`521e2d2`](https://github.com/brunomaida/Layers/commit/521e2d2eff7702ac584ce37605e3c0fe5bb97530) fix(S12.4c): menu by the event, beside the row, and its branch items (S12.4c Task 5)
  - [`d4f4939`](https://github.com/brunomaida/Layers/commit/d4f4939edd8e745e6f0baab206ea52a4bf4da553) fix(S12.4c): fit the branch in the stage, keep it on Esc, undo it on recentre (S12.4c Task 5)
  - [`56cfe02`](https://github.com/brunomaida/Layers/commit/56cfe028b9fe211bc7113dd633f12ce042f2d735) fix(S12.4c): keep every layer separated and in full color with a selection (S12.4c Task 5)
  - [`f6e5ba0`](https://github.com/brunomaida/Layers/commit/f6e5ba095f78fc5fedc879d6fb791521f070f174) fix(S12.4c): frame an element at its depth in a separated branch (S12.4c Task 5)
  - [`9e71b58`](https://github.com/brunomaida/Layers/commit/9e71b58fb60b0ccc813b1709003262434f3eca31) fix(S12.4c): turn the camera around the framed depth of a branch (S12.4c Task 5)
  - [`9bc2799`](https://github.com/brunomaida/Layers/commit/9bc2799fd30bdea53fcfc8aace1a5307bddc9790) fix(S12.4c): keep the framed element in place when the branch changes (S12.4c Task 5)
  - [`4ffd158`](https://github.com/brunomaida/Layers/commit/4ffd158004d852325d505dd71d0f2686d30b9631) Merge remote-tracking branch 'origin/develop' into feature/261229-0-s12-4c-light-table-page
  - [`b690c34`](https://github.com/brunomaida/Layers/commit/b690c34cc7f3475c294f65b472e06b5bce1d4670) fix(S12.4c): give back what the Light Table did not change in each layout
  - [`3e707f3`](https://github.com/brunomaida/Layers/commit/3e707f30c55dcfd445c3905c71e5820849af6ade) docs(S12.4c): bring the plan and the session notes up to the merged code
  - [`58b89d9`](https://github.com/brunomaida/Layers/commit/58b89d94a4ac41f93bbb58cd299acfe95c6d3434) fix(S12.4c): start each layout and project without the view marks of the last one
  - [`77ee8e5`](https://github.com/brunomaida/Layers/commit/77ee8e5f52d277a870f367bb721a012f8c10849d) feat(S12.4c): hide what covers an element on the Light Table (S12.4c Task 6)
  - [`04d67bd`](https://github.com/brunomaida/Layers/commit/04d67bd1257aa5fd09cce44937ccd2ce655bef6e) fix(S12.4c): keep the focus when a key empties the hidden notice (S12.4c Task 6)
  - [`17f2d24`](https://github.com/brunomaida/Layers/commit/17f2d240252780e95d7245cf394af178d0eb3342) fix(S12.4c): keep hidden elements out of isolation, branch and framing, and the notice clear of the banner (S12.4c Task 6)
  - [`8d8dcb6`](https://github.com/brunomaida/Layers/commit/8d8dcb65426d4020b06f61822fe8a5fd8c005402) feat(S12.4c): page skeleton with roles on the Light Table (S12.4c Task 7)
  - [`bd067da`](https://github.com/brunomaida/Layers/commit/bd067da9b7da0a82d66da59cfdbbbab2c621da5d) fix(S12.4c): skeleton names, fallback text and selection outline (S12.4c Task 7)
  - [`98e6102`](https://github.com/brunomaida/Layers/commit/98e610212a22215b381bc76e1534cd4326efa3e0) fix(S12.4c): opaque level frame label on the Light Table (S12.4c Task 8)
  - [`e879724`](https://github.com/brunomaida/Layers/commit/e8797242a0895c4af1a36c4dba1763ab5d1e04c2) test(S12.4c): control count, contrast and parity of the page column (S12.4c Task 8)
  - [`28dda0c`](https://github.com/brunomaida/Layers/commit/28dda0c8d6fa71c552cccd9e5acfa15bb929b3a0) docs(S12.4c): complete the as-built rows of the page slice (S12.4c Task 8)
  - [`5dad6fb`](https://github.com/brunomaida/Layers/commit/5dad6fb14cd614fc5039ef6ec38a28128bada9a3) docs(S12.4c): correct the camera rows and tighten two contrast scenes (S12.4c Task 8)
  - [`9595528`](https://github.com/brunomaida/Layers/commit/959552877dcad900f1abf4715928da463bce5a9d) fix(S12.4c): keep the plane distance when the Plano slider goes to 0
  - [`cdc349e`](https://github.com/brunomaida/Layers/commit/cdc349ea7b276a87720e57e4c80e6d1243074444) fix(S12.4c): keep the stored camera while no project is open
  - [`eceffc1`](https://github.com/brunomaida/Layers/commit/eceffc16ce2c3e3e02f2d51148874ef2f74836f3) fix(S12.4c): lift the level label above the one of the selection
  - [`3c5ba49`](https://github.com/brunomaida/Layers/commit/3c5ba4928c30aa071c40f28bc809bf92b49eaba1) fix(S12.4c): leave no row hover, menu or lost focus behind when a load mounts
  - [`a3639ad`](https://github.com/brunomaida/Layers/commit/a3639adac9f964d294bc3211d44b277a38be30ca) test(S12.4c): time a value search that finds something
  - [`563c792`](https://github.com/brunomaida/Layers/commit/563c792f2cadb816b7e1624aa3e07673f0d41075) chore(S12.4c): put the comment of the camera angles back on its line
  - [`f19a190`](https://github.com/brunomaida/Layers/commit/f19a190aee0abeea94966d3c6ac839fe376ece17) test(S12.4c): move the Plano slider tests out of the camera test
  - [`df544a9`](https://github.com/brunomaida/Layers/commit/df544a9336a143824ac1642c31be62ea2ded06e3) docs(S12.4c): record the final fixes of the page slice
  - [`accf2d4`](https://github.com/brunomaida/Layers/commit/accf2d44a92a721d03b6d1dd5e6a6fbfdb9963ee) docs(S12.4c): close G14 and add three small items to the backlog
- **Added:** Solo e realce de nível, força do destaque, opacidade das demais e três rampas de cor por profundidade.
  - [`2ebc6fd`](https://github.com/brunomaida/Layers/commit/2ebc6fd4adda78594ddcee38368930df32eac2b5) fix(S12.4c): level focus, solo and keyboard focus on the level list (S12.4c Task 2)
- **Added:** Menu do botão direito com as camadas sob o cursor, separar as camadas a partir de um elemento e esconder o que cobre outro.
  - [`bf22c19`](https://github.com/brunomaida/Layers/commit/bf22c1914e0f8245f9b40742ef94cdd5d3405e23) feat(S12.4c): layers under the cursor, branch depth and keys on the Light Table (S12.4c Task 5)
  - [`521e2d2`](https://github.com/brunomaida/Layers/commit/521e2d2eff7702ac584ce37605e3c0fe5bb97530) fix(S12.4c): menu by the event, beside the row, and its branch items (S12.4c Task 5)
  - [`3c5ba49`](https://github.com/brunomaida/Layers/commit/3c5ba4928c30aa071c40f28bc809bf92b49eaba1) fix(S12.4c): leave no row hover, menu or lost focus behind when a load mounts
- **Added:** Esqueleto da página no palco, com o papel de cada caixa e a intensidade.
  - [`692af99`](https://github.com/brunomaida/Layers/commit/692af997090a8de9e97fc6ebc1f190ffaf77cff4) docs(S12.4c): mock boards for hiding, value search and skeleton roles
  - [`808f462`](https://github.com/brunomaida/Layers/commit/808f4629d2ca02fa26882decd2d5abea97795382) docs(S12.4c): spec update and implementation plan for the page slice
  - [`e50acb0`](https://github.com/brunomaida/Layers/commit/e50acb0fa9cd58e83b6b1fa20db01dffbf9b797b) docs(S12.4c): fix the plan after review
  - [`8c99542`](https://github.com/brunomaida/Layers/commit/8c99542dca5a48e39f4fabe54bcf79e73474d14d) docs(S12.4c): tighten four plan details from the second review
  - [`01c931b`](https://github.com/brunomaida/Layers/commit/01c931b806e5106913d1df3e360c876040325349) docs(S12.4c): record the owner's approval of the plan and boards
  - [`f1a42e5`](https://github.com/brunomaida/Layers/commit/f1a42e515c4f58b3aeae292271d9faaa54e2e13d) feat(S12.4c): layer ramps, skeleton roles and value matching (S12.4c Task 1)
  - [`4a82de3`](https://github.com/brunomaida/Layers/commit/4a82de34651163ccdc3c6acfd74b1e0b494d5e0e) fix(S12.4c): cover value matching and role edge cases (S12.4c Task 1)
  - [`5f14587`](https://github.com/brunomaida/Layers/commit/5f14587096b07c12e83d836056f9b0232237ebdf) docs(S12.4c): record the role edge cases of the skeleton
  - [`43b9c39`](https://github.com/brunomaida/Layers/commit/43b9c39249b841b68a0fe1bbddb40217f26b9015) feat(S12.4c): levels, level focus and layer colors on the Light Table (S12.4c Task 2)
  - [`8e15de9`](https://github.com/brunomaida/Layers/commit/8e15de9649e2b88a8b8f0c8885497ba2bf5dd411) fix(S12.4c): light the whole level when an element is selected (S12.4c Task 2)
  - [`2ebc6fd`](https://github.com/brunomaida/Layers/commit/2ebc6fd4adda78594ddcee38368930df32eac2b5) fix(S12.4c): level focus, solo and keyboard focus on the level list (S12.4c Task 2)
  - [`0fd16fd`](https://github.com/brunomaida/Layers/commit/0fd16fdf02ad10f36e4ef5d648a20faed9382695) refactor(S12.4c): share the tree, rules and window code of the layer lists (S12.4c Task 3)
  - [`26f5253`](https://github.com/brunomaida/Layers/commit/26f5253df6188b7b92fe45e78c89323c0a32fd8f) feat(S12.4c): tree, rules, text search and inline code on the Light Table (S12.4c Task 3)
  - [`b0529c1`](https://github.com/brunomaida/Layers/commit/b0529c1034dd369d838fdd9fe561470c2840eaa9) fix(S12.4c): reveal, search text and rule defaults of the page lists (S12.4c Task 3)
  - [`2291857`](https://github.com/brunomaida/Layers/commit/2291857910e68e21a54de2070bcdc812a0940ff0) fix(S12.4c): nested hits and the no-folder note (S12.4c Task 3)
  - [`587d785`](https://github.com/brunomaida/Layers/commit/587d785a5054c7555d076299720c980024d047d9) feat(S12.4c): search elements by color and length (S12.4c Task 4)
  - [`ecb6e27`](https://github.com/brunomaida/Layers/commit/ecb6e27044a17cdf6bed2b87979361ea578ce32c) fix(S12.4c): keep value hits across a page scan (S12.4c Task 4)
  - [`7f38b17`](https://github.com/brunomaida/Layers/commit/7f38b17abcbeeb6e23470c1621d5641574024baa) fix(S12.4c): search inside Rules, transitions and logical properties (S12.4c Task 4)
  - [`e44a90b`](https://github.com/brunomaida/Layers/commit/e44a90bb9ba60ce85024486033fc8eceea140650) fix(S12.4c): mark found uses in Rules (S12.4c Task 4)
  - [`bf22c19`](https://github.com/brunomaida/Layers/commit/bf22c1914e0f8245f9b40742ef94cdd5d3405e23) feat(S12.4c): layers under the cursor, branch depth and keys on the Light Table (S12.4c Task 5)
  - [`5d75ab0`](https://github.com/brunomaida/Layers/commit/5d75ab0aecffe71ce973df05510ef17b8f5dfb8c) docs(S12.4c): fix tasks 5 to 8 of the plan after a full review
  - [`521e2d2`](https://github.com/brunomaida/Layers/commit/521e2d2eff7702ac584ce37605e3c0fe5bb97530) fix(S12.4c): menu by the event, beside the row, and its branch items (S12.4c Task 5)
  - [`d4f4939`](https://github.com/brunomaida/Layers/commit/d4f4939edd8e745e6f0baab206ea52a4bf4da553) fix(S12.4c): fit the branch in the stage, keep it on Esc, undo it on recentre (S12.4c Task 5)
  - [`56cfe02`](https://github.com/brunomaida/Layers/commit/56cfe028b9fe211bc7113dd633f12ce042f2d735) fix(S12.4c): keep every layer separated and in full color with a selection (S12.4c Task 5)
  - [`f6e5ba0`](https://github.com/brunomaida/Layers/commit/f6e5ba095f78fc5fedc879d6fb791521f070f174) fix(S12.4c): frame an element at its depth in a separated branch (S12.4c Task 5)
  - [`9e71b58`](https://github.com/brunomaida/Layers/commit/9e71b58fb60b0ccc813b1709003262434f3eca31) fix(S12.4c): turn the camera around the framed depth of a branch (S12.4c Task 5)
  - [`9bc2799`](https://github.com/brunomaida/Layers/commit/9bc2799fd30bdea53fcfc8aace1a5307bddc9790) fix(S12.4c): keep the framed element in place when the branch changes (S12.4c Task 5)
  - [`4ffd158`](https://github.com/brunomaida/Layers/commit/4ffd158004d852325d505dd71d0f2686d30b9631) Merge remote-tracking branch 'origin/develop' into feature/261229-0-s12-4c-light-table-page
  - [`b690c34`](https://github.com/brunomaida/Layers/commit/b690c34cc7f3475c294f65b472e06b5bce1d4670) fix(S12.4c): give back what the Light Table did not change in each layout
  - [`3e707f3`](https://github.com/brunomaida/Layers/commit/3e707f30c55dcfd445c3905c71e5820849af6ade) docs(S12.4c): bring the plan and the session notes up to the merged code
  - [`58b89d9`](https://github.com/brunomaida/Layers/commit/58b89d94a4ac41f93bbb58cd299acfe95c6d3434) fix(S12.4c): start each layout and project without the view marks of the last one
  - [`77ee8e5`](https://github.com/brunomaida/Layers/commit/77ee8e5f52d277a870f367bb721a012f8c10849d) feat(S12.4c): hide what covers an element on the Light Table (S12.4c Task 6)
  - [`04d67bd`](https://github.com/brunomaida/Layers/commit/04d67bd1257aa5fd09cce44937ccd2ce655bef6e) fix(S12.4c): keep the focus when a key empties the hidden notice (S12.4c Task 6)
  - [`17f2d24`](https://github.com/brunomaida/Layers/commit/17f2d240252780e95d7245cf394af178d0eb3342) fix(S12.4c): keep hidden elements out of isolation, branch and framing, and the notice clear of the banner (S12.4c Task 6)
  - [`8d8dcb6`](https://github.com/brunomaida/Layers/commit/8d8dcb65426d4020b06f61822fe8a5fd8c005402) feat(S12.4c): page skeleton with roles on the Light Table (S12.4c Task 7)
  - [`bd067da`](https://github.com/brunomaida/Layers/commit/bd067da9b7da0a82d66da59cfdbbbab2c621da5d) fix(S12.4c): skeleton names, fallback text and selection outline (S12.4c Task 7)
  - [`98e6102`](https://github.com/brunomaida/Layers/commit/98e610212a22215b381bc76e1534cd4326efa3e0) fix(S12.4c): opaque level frame label on the Light Table (S12.4c Task 8)
  - [`e879724`](https://github.com/brunomaida/Layers/commit/e8797242a0895c4af1a36c4dba1763ab5d1e04c2) test(S12.4c): control count, contrast and parity of the page column (S12.4c Task 8)
  - [`28dda0c`](https://github.com/brunomaida/Layers/commit/28dda0c8d6fa71c552cccd9e5acfa15bb929b3a0) docs(S12.4c): complete the as-built rows of the page slice (S12.4c Task 8)
  - [`5dad6fb`](https://github.com/brunomaida/Layers/commit/5dad6fb14cd614fc5039ef6ec38a28128bada9a3) docs(S12.4c): correct the camera rows and tighten two contrast scenes (S12.4c Task 8)
  - [`9595528`](https://github.com/brunomaida/Layers/commit/959552877dcad900f1abf4715928da463bce5a9d) fix(S12.4c): keep the plane distance when the Plano slider goes to 0
  - [`cdc349e`](https://github.com/brunomaida/Layers/commit/cdc349ea7b276a87720e57e4c80e6d1243074444) fix(S12.4c): keep the stored camera while no project is open
  - [`eceffc1`](https://github.com/brunomaida/Layers/commit/eceffc16ce2c3e3e02f2d51148874ef2f74836f3) fix(S12.4c): lift the level label above the one of the selection
  - [`3c5ba49`](https://github.com/brunomaida/Layers/commit/3c5ba4928c30aa071c40f28bc809bf92b49eaba1) fix(S12.4c): leave no row hover, menu or lost focus behind when a load mounts
  - [`a3639ad`](https://github.com/brunomaida/Layers/commit/a3639adac9f964d294bc3211d44b277a38be30ca) test(S12.4c): time a value search that finds something
  - [`563c792`](https://github.com/brunomaida/Layers/commit/563c792f2cadb816b7e1624aa3e07673f0d41075) chore(S12.4c): put the comment of the camera angles back on its line
  - [`f19a190`](https://github.com/brunomaida/Layers/commit/f19a190aee0abeea94966d3c6ac839fe376ece17) test(S12.4c): move the Plano slider tests out of the camera test
  - [`df544a9`](https://github.com/brunomaida/Layers/commit/df544a9336a143824ac1642c31be62ea2ded06e3) docs(S12.4c): record the final fixes of the page slice
  - [`accf2d4`](https://github.com/brunomaida/Layers/commit/accf2d44a92a721d03b6d1dd5e6a6fbfdb9963ee) docs(S12.4c): close G14 and add three small items to the backlog
- **Fixed:** Na Mesa, trocar de layout ou de projeto não leva as marcas de câmera, ramo e isolamento do anterior.
  - [`b690c34`](https://github.com/brunomaida/Layers/commit/b690c34cc7f3475c294f65b472e06b5bce1d4670) fix(S12.4c): give back what the Light Table did not change in each layout
  - [`58b89d9`](https://github.com/brunomaida/Layers/commit/58b89d94a4ac41f93bbb58cd299acfe95c6d3434) fix(S12.4c): start each layout and project without the view marks of the last one
- **Fixed:** Na Mesa, com o último projeto ainda por abrir, mexer no palco não troca a câmera guardada dele.
  - [`692af99`](https://github.com/brunomaida/Layers/commit/692af997090a8de9e97fc6ebc1f190ffaf77cff4) docs(S12.4c): mock boards for hiding, value search and skeleton roles
  - [`808f462`](https://github.com/brunomaida/Layers/commit/808f4629d2ca02fa26882decd2d5abea97795382) docs(S12.4c): spec update and implementation plan for the page slice
  - [`e50acb0`](https://github.com/brunomaida/Layers/commit/e50acb0fa9cd58e83b6b1fa20db01dffbf9b797b) docs(S12.4c): fix the plan after review
  - [`8c99542`](https://github.com/brunomaida/Layers/commit/8c99542dca5a48e39f4fabe54bcf79e73474d14d) docs(S12.4c): tighten four plan details from the second review
  - [`01c931b`](https://github.com/brunomaida/Layers/commit/01c931b806e5106913d1df3e360c876040325349) docs(S12.4c): record the owner's approval of the plan and boards
  - [`f1a42e5`](https://github.com/brunomaida/Layers/commit/f1a42e515c4f58b3aeae292271d9faaa54e2e13d) feat(S12.4c): layer ramps, skeleton roles and value matching (S12.4c Task 1)
  - [`4a82de3`](https://github.com/brunomaida/Layers/commit/4a82de34651163ccdc3c6acfd74b1e0b494d5e0e) fix(S12.4c): cover value matching and role edge cases (S12.4c Task 1)
  - [`5f14587`](https://github.com/brunomaida/Layers/commit/5f14587096b07c12e83d836056f9b0232237ebdf) docs(S12.4c): record the role edge cases of the skeleton
  - [`43b9c39`](https://github.com/brunomaida/Layers/commit/43b9c39249b841b68a0fe1bbddb40217f26b9015) feat(S12.4c): levels, level focus and layer colors on the Light Table (S12.4c Task 2)
  - [`8e15de9`](https://github.com/brunomaida/Layers/commit/8e15de9649e2b88a8b8f0c8885497ba2bf5dd411) fix(S12.4c): light the whole level when an element is selected (S12.4c Task 2)
  - [`2ebc6fd`](https://github.com/brunomaida/Layers/commit/2ebc6fd4adda78594ddcee38368930df32eac2b5) fix(S12.4c): level focus, solo and keyboard focus on the level list (S12.4c Task 2)
  - [`0fd16fd`](https://github.com/brunomaida/Layers/commit/0fd16fdf02ad10f36e4ef5d648a20faed9382695) refactor(S12.4c): share the tree, rules and window code of the layer lists (S12.4c Task 3)
  - [`26f5253`](https://github.com/brunomaida/Layers/commit/26f5253df6188b7b92fe45e78c89323c0a32fd8f) feat(S12.4c): tree, rules, text search and inline code on the Light Table (S12.4c Task 3)
  - [`b0529c1`](https://github.com/brunomaida/Layers/commit/b0529c1034dd369d838fdd9fe561470c2840eaa9) fix(S12.4c): reveal, search text and rule defaults of the page lists (S12.4c Task 3)
  - [`2291857`](https://github.com/brunomaida/Layers/commit/2291857910e68e21a54de2070bcdc812a0940ff0) fix(S12.4c): nested hits and the no-folder note (S12.4c Task 3)
  - [`587d785`](https://github.com/brunomaida/Layers/commit/587d785a5054c7555d076299720c980024d047d9) feat(S12.4c): search elements by color and length (S12.4c Task 4)
  - [`ecb6e27`](https://github.com/brunomaida/Layers/commit/ecb6e27044a17cdf6bed2b87979361ea578ce32c) fix(S12.4c): keep value hits across a page scan (S12.4c Task 4)
  - [`7f38b17`](https://github.com/brunomaida/Layers/commit/7f38b17abcbeeb6e23470c1621d5641574024baa) fix(S12.4c): search inside Rules, transitions and logical properties (S12.4c Task 4)
  - [`e44a90b`](https://github.com/brunomaida/Layers/commit/e44a90bb9ba60ce85024486033fc8eceea140650) fix(S12.4c): mark found uses in Rules (S12.4c Task 4)
  - [`bf22c19`](https://github.com/brunomaida/Layers/commit/bf22c1914e0f8245f9b40742ef94cdd5d3405e23) feat(S12.4c): layers under the cursor, branch depth and keys on the Light Table (S12.4c Task 5)
  - [`5d75ab0`](https://github.com/brunomaida/Layers/commit/5d75ab0aecffe71ce973df05510ef17b8f5dfb8c) docs(S12.4c): fix tasks 5 to 8 of the plan after a full review
  - [`521e2d2`](https://github.com/brunomaida/Layers/commit/521e2d2eff7702ac584ce37605e3c0fe5bb97530) fix(S12.4c): menu by the event, beside the row, and its branch items (S12.4c Task 5)
  - [`d4f4939`](https://github.com/brunomaida/Layers/commit/d4f4939edd8e745e6f0baab206ea52a4bf4da553) fix(S12.4c): fit the branch in the stage, keep it on Esc, undo it on recentre (S12.4c Task 5)
  - [`56cfe02`](https://github.com/brunomaida/Layers/commit/56cfe028b9fe211bc7113dd633f12ce042f2d735) fix(S12.4c): keep every layer separated and in full color with a selection (S12.4c Task 5)
  - [`f6e5ba0`](https://github.com/brunomaida/Layers/commit/f6e5ba095f78fc5fedc879d6fb791521f070f174) fix(S12.4c): frame an element at its depth in a separated branch (S12.4c Task 5)
  - [`9e71b58`](https://github.com/brunomaida/Layers/commit/9e71b58fb60b0ccc813b1709003262434f3eca31) fix(S12.4c): turn the camera around the framed depth of a branch (S12.4c Task 5)
  - [`9bc2799`](https://github.com/brunomaida/Layers/commit/9bc2799fd30bdea53fcfc8aace1a5307bddc9790) fix(S12.4c): keep the framed element in place when the branch changes (S12.4c Task 5)
  - [`4ffd158`](https://github.com/brunomaida/Layers/commit/4ffd158004d852325d505dd71d0f2686d30b9631) Merge remote-tracking branch 'origin/develop' into feature/261229-0-s12-4c-light-table-page
  - [`b690c34`](https://github.com/brunomaida/Layers/commit/b690c34cc7f3475c294f65b472e06b5bce1d4670) fix(S12.4c): give back what the Light Table did not change in each layout
  - [`3e707f3`](https://github.com/brunomaida/Layers/commit/3e707f30c55dcfd445c3905c71e5820849af6ade) docs(S12.4c): bring the plan and the session notes up to the merged code
  - [`58b89d9`](https://github.com/brunomaida/Layers/commit/58b89d94a4ac41f93bbb58cd299acfe95c6d3434) fix(S12.4c): start each layout and project without the view marks of the last one
  - [`77ee8e5`](https://github.com/brunomaida/Layers/commit/77ee8e5f52d277a870f367bb721a012f8c10849d) feat(S12.4c): hide what covers an element on the Light Table (S12.4c Task 6)
  - [`04d67bd`](https://github.com/brunomaida/Layers/commit/04d67bd1257aa5fd09cce44937ccd2ce655bef6e) fix(S12.4c): keep the focus when a key empties the hidden notice (S12.4c Task 6)
  - [`17f2d24`](https://github.com/brunomaida/Layers/commit/17f2d240252780e95d7245cf394af178d0eb3342) fix(S12.4c): keep hidden elements out of isolation, branch and framing, and the notice clear of the banner (S12.4c Task 6)
  - [`8d8dcb6`](https://github.com/brunomaida/Layers/commit/8d8dcb65426d4020b06f61822fe8a5fd8c005402) feat(S12.4c): page skeleton with roles on the Light Table (S12.4c Task 7)
  - [`bd067da`](https://github.com/brunomaida/Layers/commit/bd067da9b7da0a82d66da59cfdbbbab2c621da5d) fix(S12.4c): skeleton names, fallback text and selection outline (S12.4c Task 7)
  - [`98e6102`](https://github.com/brunomaida/Layers/commit/98e610212a22215b381bc76e1534cd4326efa3e0) fix(S12.4c): opaque level frame label on the Light Table (S12.4c Task 8)
  - [`e879724`](https://github.com/brunomaida/Layers/commit/e8797242a0895c4af1a36c4dba1763ab5d1e04c2) test(S12.4c): control count, contrast and parity of the page column (S12.4c Task 8)
  - [`28dda0c`](https://github.com/brunomaida/Layers/commit/28dda0c8d6fa71c552cccd9e5acfa15bb929b3a0) docs(S12.4c): complete the as-built rows of the page slice (S12.4c Task 8)
  - [`5dad6fb`](https://github.com/brunomaida/Layers/commit/5dad6fb14cd614fc5039ef6ec38a28128bada9a3) docs(S12.4c): correct the camera rows and tighten two contrast scenes (S12.4c Task 8)
  - [`9595528`](https://github.com/brunomaida/Layers/commit/959552877dcad900f1abf4715928da463bce5a9d) fix(S12.4c): keep the plane distance when the Plano slider goes to 0
  - [`cdc349e`](https://github.com/brunomaida/Layers/commit/cdc349ea7b276a87720e57e4c80e6d1243074444) fix(S12.4c): keep the stored camera while no project is open
  - [`eceffc1`](https://github.com/brunomaida/Layers/commit/eceffc16ce2c3e3e02f2d51148874ef2f74836f3) fix(S12.4c): lift the level label above the one of the selection
  - [`3c5ba49`](https://github.com/brunomaida/Layers/commit/3c5ba4928c30aa071c40f28bc809bf92b49eaba1) fix(S12.4c): leave no row hover, menu or lost focus behind when a load mounts
  - [`a3639ad`](https://github.com/brunomaida/Layers/commit/a3639adac9f964d294bc3211d44b277a38be30ca) test(S12.4c): time a value search that finds something
  - [`563c792`](https://github.com/brunomaida/Layers/commit/563c792f2cadb816b7e1624aa3e07673f0d41075) chore(S12.4c): put the comment of the camera angles back on its line
  - [`f19a190`](https://github.com/brunomaida/Layers/commit/f19a190aee0abeea94966d3c6ac839fe376ece17) test(S12.4c): move the Plano slider tests out of the camera test
  - [`df544a9`](https://github.com/brunomaida/Layers/commit/df544a9336a143824ac1642c31be62ea2ded06e3) docs(S12.4c): record the final fixes of the page slice
  - [`accf2d4`](https://github.com/brunomaida/Layers/commit/accf2d44a92a721d03b6d1dd5e6a6fbfdb9963ee) docs(S12.4c): close G14 and add three small items to the backlog
- **Fixed:** Na Mesa, levar o Plano a 0 não perde mais a distância entre camadas.
  - [`9595528`](https://github.com/brunomaida/Layers/commit/959552877dcad900f1abf4715928da463bce5a9d) fix(S12.4c): keep the plane distance when the Plano slider goes to 0
  - [`f19a190`](https://github.com/brunomaida/Layers/commit/f19a190aee0abeea94966d3c6ac839fe376ece17) test(S12.4c): move the Plano slider tests out of the camera test
- **Perf:** measured — busca por valor (`1rem`, 4 achados) em 1657 nós: de 80,6 a 127,9 ms em cinco execuções (orçamento 200 ms).
  - [`692af99`](https://github.com/brunomaida/Layers/commit/692af997090a8de9e97fc6ebc1f190ffaf77cff4) docs(S12.4c): mock boards for hiding, value search and skeleton roles
  - [`808f462`](https://github.com/brunomaida/Layers/commit/808f4629d2ca02fa26882decd2d5abea97795382) docs(S12.4c): spec update and implementation plan for the page slice
  - [`e50acb0`](https://github.com/brunomaida/Layers/commit/e50acb0fa9cd58e83b6b1fa20db01dffbf9b797b) docs(S12.4c): fix the plan after review
  - [`8c99542`](https://github.com/brunomaida/Layers/commit/8c99542dca5a48e39f4fabe54bcf79e73474d14d) docs(S12.4c): tighten four plan details from the second review
  - [`01c931b`](https://github.com/brunomaida/Layers/commit/01c931b806e5106913d1df3e360c876040325349) docs(S12.4c): record the owner's approval of the plan and boards
  - [`f1a42e5`](https://github.com/brunomaida/Layers/commit/f1a42e515c4f58b3aeae292271d9faaa54e2e13d) feat(S12.4c): layer ramps, skeleton roles and value matching (S12.4c Task 1)
  - [`4a82de3`](https://github.com/brunomaida/Layers/commit/4a82de34651163ccdc3c6acfd74b1e0b494d5e0e) fix(S12.4c): cover value matching and role edge cases (S12.4c Task 1)
  - [`5f14587`](https://github.com/brunomaida/Layers/commit/5f14587096b07c12e83d836056f9b0232237ebdf) docs(S12.4c): record the role edge cases of the skeleton
  - [`43b9c39`](https://github.com/brunomaida/Layers/commit/43b9c39249b841b68a0fe1bbddb40217f26b9015) feat(S12.4c): levels, level focus and layer colors on the Light Table (S12.4c Task 2)
  - [`8e15de9`](https://github.com/brunomaida/Layers/commit/8e15de9649e2b88a8b8f0c8885497ba2bf5dd411) fix(S12.4c): light the whole level when an element is selected (S12.4c Task 2)
  - [`2ebc6fd`](https://github.com/brunomaida/Layers/commit/2ebc6fd4adda78594ddcee38368930df32eac2b5) fix(S12.4c): level focus, solo and keyboard focus on the level list (S12.4c Task 2)
  - [`0fd16fd`](https://github.com/brunomaida/Layers/commit/0fd16fdf02ad10f36e4ef5d648a20faed9382695) refactor(S12.4c): share the tree, rules and window code of the layer lists (S12.4c Task 3)
  - [`26f5253`](https://github.com/brunomaida/Layers/commit/26f5253df6188b7b92fe45e78c89323c0a32fd8f) feat(S12.4c): tree, rules, text search and inline code on the Light Table (S12.4c Task 3)
  - [`b0529c1`](https://github.com/brunomaida/Layers/commit/b0529c1034dd369d838fdd9fe561470c2840eaa9) fix(S12.4c): reveal, search text and rule defaults of the page lists (S12.4c Task 3)
  - [`2291857`](https://github.com/brunomaida/Layers/commit/2291857910e68e21a54de2070bcdc812a0940ff0) fix(S12.4c): nested hits and the no-folder note (S12.4c Task 3)
  - [`587d785`](https://github.com/brunomaida/Layers/commit/587d785a5054c7555d076299720c980024d047d9) feat(S12.4c): search elements by color and length (S12.4c Task 4)
  - [`ecb6e27`](https://github.com/brunomaida/Layers/commit/ecb6e27044a17cdf6bed2b87979361ea578ce32c) fix(S12.4c): keep value hits across a page scan (S12.4c Task 4)
  - [`7f38b17`](https://github.com/brunomaida/Layers/commit/7f38b17abcbeeb6e23470c1621d5641574024baa) fix(S12.4c): search inside Rules, transitions and logical properties (S12.4c Task 4)
  - [`e44a90b`](https://github.com/brunomaida/Layers/commit/e44a90bb9ba60ce85024486033fc8eceea140650) fix(S12.4c): mark found uses in Rules (S12.4c Task 4)
  - [`bf22c19`](https://github.com/brunomaida/Layers/commit/bf22c1914e0f8245f9b40742ef94cdd5d3405e23) feat(S12.4c): layers under the cursor, branch depth and keys on the Light Table (S12.4c Task 5)
  - [`5d75ab0`](https://github.com/brunomaida/Layers/commit/5d75ab0aecffe71ce973df05510ef17b8f5dfb8c) docs(S12.4c): fix tasks 5 to 8 of the plan after a full review
  - [`521e2d2`](https://github.com/brunomaida/Layers/commit/521e2d2eff7702ac584ce37605e3c0fe5bb97530) fix(S12.4c): menu by the event, beside the row, and its branch items (S12.4c Task 5)
  - [`d4f4939`](https://github.com/brunomaida/Layers/commit/d4f4939edd8e745e6f0baab206ea52a4bf4da553) fix(S12.4c): fit the branch in the stage, keep it on Esc, undo it on recentre (S12.4c Task 5)
  - [`56cfe02`](https://github.com/brunomaida/Layers/commit/56cfe028b9fe211bc7113dd633f12ce042f2d735) fix(S12.4c): keep every layer separated and in full color with a selection (S12.4c Task 5)
  - [`f6e5ba0`](https://github.com/brunomaida/Layers/commit/f6e5ba095f78fc5fedc879d6fb791521f070f174) fix(S12.4c): frame an element at its depth in a separated branch (S12.4c Task 5)
  - [`9e71b58`](https://github.com/brunomaida/Layers/commit/9e71b58fb60b0ccc813b1709003262434f3eca31) fix(S12.4c): turn the camera around the framed depth of a branch (S12.4c Task 5)
  - [`9bc2799`](https://github.com/brunomaida/Layers/commit/9bc2799fd30bdea53fcfc8aace1a5307bddc9790) fix(S12.4c): keep the framed element in place when the branch changes (S12.4c Task 5)
  - [`4ffd158`](https://github.com/brunomaida/Layers/commit/4ffd158004d852325d505dd71d0f2686d30b9631) Merge remote-tracking branch 'origin/develop' into feature/261229-0-s12-4c-light-table-page
  - [`b690c34`](https://github.com/brunomaida/Layers/commit/b690c34cc7f3475c294f65b472e06b5bce1d4670) fix(S12.4c): give back what the Light Table did not change in each layout
  - [`3e707f3`](https://github.com/brunomaida/Layers/commit/3e707f30c55dcfd445c3905c71e5820849af6ade) docs(S12.4c): bring the plan and the session notes up to the merged code
  - [`58b89d9`](https://github.com/brunomaida/Layers/commit/58b89d94a4ac41f93bbb58cd299acfe95c6d3434) fix(S12.4c): start each layout and project without the view marks of the last one
  - [`77ee8e5`](https://github.com/brunomaida/Layers/commit/77ee8e5f52d277a870f367bb721a012f8c10849d) feat(S12.4c): hide what covers an element on the Light Table (S12.4c Task 6)
  - [`04d67bd`](https://github.com/brunomaida/Layers/commit/04d67bd1257aa5fd09cce44937ccd2ce655bef6e) fix(S12.4c): keep the focus when a key empties the hidden notice (S12.4c Task 6)
  - [`17f2d24`](https://github.com/brunomaida/Layers/commit/17f2d240252780e95d7245cf394af178d0eb3342) fix(S12.4c): keep hidden elements out of isolation, branch and framing, and the notice clear of the banner (S12.4c Task 6)
  - [`8d8dcb6`](https://github.com/brunomaida/Layers/commit/8d8dcb65426d4020b06f61822fe8a5fd8c005402) feat(S12.4c): page skeleton with roles on the Light Table (S12.4c Task 7)
  - [`bd067da`](https://github.com/brunomaida/Layers/commit/bd067da9b7da0a82d66da59cfdbbbab2c621da5d) fix(S12.4c): skeleton names, fallback text and selection outline (S12.4c Task 7)
  - [`98e6102`](https://github.com/brunomaida/Layers/commit/98e610212a22215b381bc76e1534cd4326efa3e0) fix(S12.4c): opaque level frame label on the Light Table (S12.4c Task 8)
  - [`e879724`](https://github.com/brunomaida/Layers/commit/e8797242a0895c4af1a36c4dba1763ab5d1e04c2) test(S12.4c): control count, contrast and parity of the page column (S12.4c Task 8)
  - [`28dda0c`](https://github.com/brunomaida/Layers/commit/28dda0c8d6fa71c552cccd9e5acfa15bb929b3a0) docs(S12.4c): complete the as-built rows of the page slice (S12.4c Task 8)
  - [`5dad6fb`](https://github.com/brunomaida/Layers/commit/5dad6fb14cd614fc5039ef6ec38a28128bada9a3) docs(S12.4c): correct the camera rows and tighten two contrast scenes (S12.4c Task 8)
  - [`9595528`](https://github.com/brunomaida/Layers/commit/959552877dcad900f1abf4715928da463bce5a9d) fix(S12.4c): keep the plane distance when the Plano slider goes to 0
  - [`cdc349e`](https://github.com/brunomaida/Layers/commit/cdc349ea7b276a87720e57e4c80e6d1243074444) fix(S12.4c): keep the stored camera while no project is open
  - [`eceffc1`](https://github.com/brunomaida/Layers/commit/eceffc16ce2c3e3e02f2d51148874ef2f74836f3) fix(S12.4c): lift the level label above the one of the selection
  - [`3c5ba49`](https://github.com/brunomaida/Layers/commit/3c5ba4928c30aa071c40f28bc809bf92b49eaba1) fix(S12.4c): leave no row hover, menu or lost focus behind when a load mounts
  - [`a3639ad`](https://github.com/brunomaida/Layers/commit/a3639adac9f964d294bc3211d44b277a38be30ca) test(S12.4c): time a value search that finds something
  - [`563c792`](https://github.com/brunomaida/Layers/commit/563c792f2cadb816b7e1624aa3e07673f0d41075) chore(S12.4c): put the comment of the camera angles back on its line
  - [`f19a190`](https://github.com/brunomaida/Layers/commit/f19a190aee0abeea94966d3c6ac839fe376ece17) test(S12.4c): move the Plano slider tests out of the camera test
  - [`df544a9`](https://github.com/brunomaida/Layers/commit/df544a9336a143824ac1642c31be62ea2ded06e3) docs(S12.4c): record the final fixes of the page slice
  - [`accf2d4`](https://github.com/brunomaida/Layers/commit/accf2d44a92a721d03b6d1dd5e6a6fbfdb9963ee) docs(S12.4c): close G14 and add three small items to the backlog
- **Perf:** measured — órbita no `traval` com o esqueleto ligado: tempo da thread principal por movimento do mouse na Mesa é 0,580, 0,665 e 0,693 do da tela atual em três execuções, e 0,606 depois do último ajuste (limite 1,1). Sem o esqueleto: 0,327 e 0,333.
  - [`692af99`](https://github.com/brunomaida/Layers/commit/692af997090a8de9e97fc6ebc1f190ffaf77cff4) docs(S12.4c): mock boards for hiding, value search and skeleton roles
  - [`808f462`](https://github.com/brunomaida/Layers/commit/808f4629d2ca02fa26882decd2d5abea97795382) docs(S12.4c): spec update and implementation plan for the page slice
  - [`e50acb0`](https://github.com/brunomaida/Layers/commit/e50acb0fa9cd58e83b6b1fa20db01dffbf9b797b) docs(S12.4c): fix the plan after review
  - [`8c99542`](https://github.com/brunomaida/Layers/commit/8c99542dca5a48e39f4fabe54bcf79e73474d14d) docs(S12.4c): tighten four plan details from the second review
  - [`01c931b`](https://github.com/brunomaida/Layers/commit/01c931b806e5106913d1df3e360c876040325349) docs(S12.4c): record the owner's approval of the plan and boards
  - [`f1a42e5`](https://github.com/brunomaida/Layers/commit/f1a42e515c4f58b3aeae292271d9faaa54e2e13d) feat(S12.4c): layer ramps, skeleton roles and value matching (S12.4c Task 1)
  - [`4a82de3`](https://github.com/brunomaida/Layers/commit/4a82de34651163ccdc3c6acfd74b1e0b494d5e0e) fix(S12.4c): cover value matching and role edge cases (S12.4c Task 1)
  - [`5f14587`](https://github.com/brunomaida/Layers/commit/5f14587096b07c12e83d836056f9b0232237ebdf) docs(S12.4c): record the role edge cases of the skeleton
  - [`43b9c39`](https://github.com/brunomaida/Layers/commit/43b9c39249b841b68a0fe1bbddb40217f26b9015) feat(S12.4c): levels, level focus and layer colors on the Light Table (S12.4c Task 2)
  - [`8e15de9`](https://github.com/brunomaida/Layers/commit/8e15de9649e2b88a8b8f0c8885497ba2bf5dd411) fix(S12.4c): light the whole level when an element is selected (S12.4c Task 2)
  - [`2ebc6fd`](https://github.com/brunomaida/Layers/commit/2ebc6fd4adda78594ddcee38368930df32eac2b5) fix(S12.4c): level focus, solo and keyboard focus on the level list (S12.4c Task 2)
  - [`0fd16fd`](https://github.com/brunomaida/Layers/commit/0fd16fdf02ad10f36e4ef5d648a20faed9382695) refactor(S12.4c): share the tree, rules and window code of the layer lists (S12.4c Task 3)
  - [`26f5253`](https://github.com/brunomaida/Layers/commit/26f5253df6188b7b92fe45e78c89323c0a32fd8f) feat(S12.4c): tree, rules, text search and inline code on the Light Table (S12.4c Task 3)
  - [`b0529c1`](https://github.com/brunomaida/Layers/commit/b0529c1034dd369d838fdd9fe561470c2840eaa9) fix(S12.4c): reveal, search text and rule defaults of the page lists (S12.4c Task 3)
  - [`2291857`](https://github.com/brunomaida/Layers/commit/2291857910e68e21a54de2070bcdc812a0940ff0) fix(S12.4c): nested hits and the no-folder note (S12.4c Task 3)
  - [`587d785`](https://github.com/brunomaida/Layers/commit/587d785a5054c7555d076299720c980024d047d9) feat(S12.4c): search elements by color and length (S12.4c Task 4)
  - [`ecb6e27`](https://github.com/brunomaida/Layers/commit/ecb6e27044a17cdf6bed2b87979361ea578ce32c) fix(S12.4c): keep value hits across a page scan (S12.4c Task 4)
  - [`7f38b17`](https://github.com/brunomaida/Layers/commit/7f38b17abcbeeb6e23470c1621d5641574024baa) fix(S12.4c): search inside Rules, transitions and logical properties (S12.4c Task 4)
  - [`e44a90b`](https://github.com/brunomaida/Layers/commit/e44a90bb9ba60ce85024486033fc8eceea140650) fix(S12.4c): mark found uses in Rules (S12.4c Task 4)
  - [`bf22c19`](https://github.com/brunomaida/Layers/commit/bf22c1914e0f8245f9b40742ef94cdd5d3405e23) feat(S12.4c): layers under the cursor, branch depth and keys on the Light Table (S12.4c Task 5)
  - [`5d75ab0`](https://github.com/brunomaida/Layers/commit/5d75ab0aecffe71ce973df05510ef17b8f5dfb8c) docs(S12.4c): fix tasks 5 to 8 of the plan after a full review
  - [`521e2d2`](https://github.com/brunomaida/Layers/commit/521e2d2eff7702ac584ce37605e3c0fe5bb97530) fix(S12.4c): menu by the event, beside the row, and its branch items (S12.4c Task 5)
  - [`d4f4939`](https://github.com/brunomaida/Layers/commit/d4f4939edd8e745e6f0baab206ea52a4bf4da553) fix(S12.4c): fit the branch in the stage, keep it on Esc, undo it on recentre (S12.4c Task 5)
  - [`56cfe02`](https://github.com/brunomaida/Layers/commit/56cfe028b9fe211bc7113dd633f12ce042f2d735) fix(S12.4c): keep every layer separated and in full color with a selection (S12.4c Task 5)
  - [`f6e5ba0`](https://github.com/brunomaida/Layers/commit/f6e5ba095f78fc5fedc879d6fb791521f070f174) fix(S12.4c): frame an element at its depth in a separated branch (S12.4c Task 5)
  - [`9e71b58`](https://github.com/brunomaida/Layers/commit/9e71b58fb60b0ccc813b1709003262434f3eca31) fix(S12.4c): turn the camera around the framed depth of a branch (S12.4c Task 5)
  - [`9bc2799`](https://github.com/brunomaida/Layers/commit/9bc2799fd30bdea53fcfc8aace1a5307bddc9790) fix(S12.4c): keep the framed element in place when the branch changes (S12.4c Task 5)
  - [`4ffd158`](https://github.com/brunomaida/Layers/commit/4ffd158004d852325d505dd71d0f2686d30b9631) Merge remote-tracking branch 'origin/develop' into feature/261229-0-s12-4c-light-table-page
  - [`b690c34`](https://github.com/brunomaida/Layers/commit/b690c34cc7f3475c294f65b472e06b5bce1d4670) fix(S12.4c): give back what the Light Table did not change in each layout
  - [`3e707f3`](https://github.com/brunomaida/Layers/commit/3e707f30c55dcfd445c3905c71e5820849af6ade) docs(S12.4c): bring the plan and the session notes up to the merged code
  - [`58b89d9`](https://github.com/brunomaida/Layers/commit/58b89d94a4ac41f93bbb58cd299acfe95c6d3434) fix(S12.4c): start each layout and project without the view marks of the last one
  - [`77ee8e5`](https://github.com/brunomaida/Layers/commit/77ee8e5f52d277a870f367bb721a012f8c10849d) feat(S12.4c): hide what covers an element on the Light Table (S12.4c Task 6)
  - [`04d67bd`](https://github.com/brunomaida/Layers/commit/04d67bd1257aa5fd09cce44937ccd2ce655bef6e) fix(S12.4c): keep the focus when a key empties the hidden notice (S12.4c Task 6)
  - [`17f2d24`](https://github.com/brunomaida/Layers/commit/17f2d240252780e95d7245cf394af178d0eb3342) fix(S12.4c): keep hidden elements out of isolation, branch and framing, and the notice clear of the banner (S12.4c Task 6)
  - [`8d8dcb6`](https://github.com/brunomaida/Layers/commit/8d8dcb65426d4020b06f61822fe8a5fd8c005402) feat(S12.4c): page skeleton with roles on the Light Table (S12.4c Task 7)
  - [`bd067da`](https://github.com/brunomaida/Layers/commit/bd067da9b7da0a82d66da59cfdbbbab2c621da5d) fix(S12.4c): skeleton names, fallback text and selection outline (S12.4c Task 7)
  - [`98e6102`](https://github.com/brunomaida/Layers/commit/98e610212a22215b381bc76e1534cd4326efa3e0) fix(S12.4c): opaque level frame label on the Light Table (S12.4c Task 8)
  - [`e879724`](https://github.com/brunomaida/Layers/commit/e8797242a0895c4af1a36c4dba1763ab5d1e04c2) test(S12.4c): control count, contrast and parity of the page column (S12.4c Task 8)
  - [`28dda0c`](https://github.com/brunomaida/Layers/commit/28dda0c8d6fa71c552cccd9e5acfa15bb929b3a0) docs(S12.4c): complete the as-built rows of the page slice (S12.4c Task 8)
  - [`5dad6fb`](https://github.com/brunomaida/Layers/commit/5dad6fb14cd614fc5039ef6ec38a28128bada9a3) docs(S12.4c): correct the camera rows and tighten two contrast scenes (S12.4c Task 8)
  - [`9595528`](https://github.com/brunomaida/Layers/commit/959552877dcad900f1abf4715928da463bce5a9d) fix(S12.4c): keep the plane distance when the Plano slider goes to 0
  - [`cdc349e`](https://github.com/brunomaida/Layers/commit/cdc349ea7b276a87720e57e4c80e6d1243074444) fix(S12.4c): keep the stored camera while no project is open
  - [`eceffc1`](https://github.com/brunomaida/Layers/commit/eceffc16ce2c3e3e02f2d51148874ef2f74836f3) fix(S12.4c): lift the level label above the one of the selection
  - [`3c5ba49`](https://github.com/brunomaida/Layers/commit/3c5ba4928c30aa071c40f28bc809bf92b49eaba1) fix(S12.4c): leave no row hover, menu or lost focus behind when a load mounts
  - [`a3639ad`](https://github.com/brunomaida/Layers/commit/a3639adac9f964d294bc3211d44b277a38be30ca) test(S12.4c): time a value search that finds something
  - [`563c792`](https://github.com/brunomaida/Layers/commit/563c792f2cadb816b7e1624aa3e07673f0d41075) chore(S12.4c): put the comment of the camera angles back on its line
  - [`f19a190`](https://github.com/brunomaida/Layers/commit/f19a190aee0abeea94966d3c6ac839fe376ece17) test(S12.4c): move the Plano slider tests out of the camera test
  - [`df544a9`](https://github.com/brunomaida/Layers/commit/df544a9336a143824ac1642c31be62ea2ded06e3) docs(S12.4c): record the final fixes of the page slice
  - [`accf2d4`](https://github.com/brunomaida/Layers/commit/accf2d44a92a721d03b6d1dd5e6a6fbfdb9963ee) docs(S12.4c): close G14 and add three small items to the backlog
- **Perf:** measured — o primeiro quadro de um arrasto com o esqueleto ligado leva de 150 a 183 ms, contra 83 a 117 ms sem ele (desenho por software num contêiner).
  - [`692af99`](https://github.com/brunomaida/Layers/commit/692af997090a8de9e97fc6ebc1f190ffaf77cff4) docs(S12.4c): mock boards for hiding, value search and skeleton roles
  - [`808f462`](https://github.com/brunomaida/Layers/commit/808f4629d2ca02fa26882decd2d5abea97795382) docs(S12.4c): spec update and implementation plan for the page slice
  - [`e50acb0`](https://github.com/brunomaida/Layers/commit/e50acb0fa9cd58e83b6b1fa20db01dffbf9b797b) docs(S12.4c): fix the plan after review
  - [`8c99542`](https://github.com/brunomaida/Layers/commit/8c99542dca5a48e39f4fabe54bcf79e73474d14d) docs(S12.4c): tighten four plan details from the second review
  - [`01c931b`](https://github.com/brunomaida/Layers/commit/01c931b806e5106913d1df3e360c876040325349) docs(S12.4c): record the owner's approval of the plan and boards
  - [`f1a42e5`](https://github.com/brunomaida/Layers/commit/f1a42e515c4f58b3aeae292271d9faaa54e2e13d) feat(S12.4c): layer ramps, skeleton roles and value matching (S12.4c Task 1)
  - [`4a82de3`](https://github.com/brunomaida/Layers/commit/4a82de34651163ccdc3c6acfd74b1e0b494d5e0e) fix(S12.4c): cover value matching and role edge cases (S12.4c Task 1)
  - [`5f14587`](https://github.com/brunomaida/Layers/commit/5f14587096b07c12e83d836056f9b0232237ebdf) docs(S12.4c): record the role edge cases of the skeleton
  - [`43b9c39`](https://github.com/brunomaida/Layers/commit/43b9c39249b841b68a0fe1bbddb40217f26b9015) feat(S12.4c): levels, level focus and layer colors on the Light Table (S12.4c Task 2)
  - [`8e15de9`](https://github.com/brunomaida/Layers/commit/8e15de9649e2b88a8b8f0c8885497ba2bf5dd411) fix(S12.4c): light the whole level when an element is selected (S12.4c Task 2)
  - [`2ebc6fd`](https://github.com/brunomaida/Layers/commit/2ebc6fd4adda78594ddcee38368930df32eac2b5) fix(S12.4c): level focus, solo and keyboard focus on the level list (S12.4c Task 2)
  - [`0fd16fd`](https://github.com/brunomaida/Layers/commit/0fd16fdf02ad10f36e4ef5d648a20faed9382695) refactor(S12.4c): share the tree, rules and window code of the layer lists (S12.4c Task 3)
  - [`26f5253`](https://github.com/brunomaida/Layers/commit/26f5253df6188b7b92fe45e78c89323c0a32fd8f) feat(S12.4c): tree, rules, text search and inline code on the Light Table (S12.4c Task 3)
  - [`b0529c1`](https://github.com/brunomaida/Layers/commit/b0529c1034dd369d838fdd9fe561470c2840eaa9) fix(S12.4c): reveal, search text and rule defaults of the page lists (S12.4c Task 3)
  - [`2291857`](https://github.com/brunomaida/Layers/commit/2291857910e68e21a54de2070bcdc812a0940ff0) fix(S12.4c): nested hits and the no-folder note (S12.4c Task 3)
  - [`587d785`](https://github.com/brunomaida/Layers/commit/587d785a5054c7555d076299720c980024d047d9) feat(S12.4c): search elements by color and length (S12.4c Task 4)
  - [`ecb6e27`](https://github.com/brunomaida/Layers/commit/ecb6e27044a17cdf6bed2b87979361ea578ce32c) fix(S12.4c): keep value hits across a page scan (S12.4c Task 4)
  - [`7f38b17`](https://github.com/brunomaida/Layers/commit/7f38b17abcbeeb6e23470c1621d5641574024baa) fix(S12.4c): search inside Rules, transitions and logical properties (S12.4c Task 4)
  - [`e44a90b`](https://github.com/brunomaida/Layers/commit/e44a90bb9ba60ce85024486033fc8eceea140650) fix(S12.4c): mark found uses in Rules (S12.4c Task 4)
  - [`bf22c19`](https://github.com/brunomaida/Layers/commit/bf22c1914e0f8245f9b40742ef94cdd5d3405e23) feat(S12.4c): layers under the cursor, branch depth and keys on the Light Table (S12.4c Task 5)
  - [`5d75ab0`](https://github.com/brunomaida/Layers/commit/5d75ab0aecffe71ce973df05510ef17b8f5dfb8c) docs(S12.4c): fix tasks 5 to 8 of the plan after a full review
  - [`521e2d2`](https://github.com/brunomaida/Layers/commit/521e2d2eff7702ac584ce37605e3c0fe5bb97530) fix(S12.4c): menu by the event, beside the row, and its branch items (S12.4c Task 5)
  - [`d4f4939`](https://github.com/brunomaida/Layers/commit/d4f4939edd8e745e6f0baab206ea52a4bf4da553) fix(S12.4c): fit the branch in the stage, keep it on Esc, undo it on recentre (S12.4c Task 5)
  - [`56cfe02`](https://github.com/brunomaida/Layers/commit/56cfe028b9fe211bc7113dd633f12ce042f2d735) fix(S12.4c): keep every layer separated and in full color with a selection (S12.4c Task 5)
  - [`f6e5ba0`](https://github.com/brunomaida/Layers/commit/f6e5ba095f78fc5fedc879d6fb791521f070f174) fix(S12.4c): frame an element at its depth in a separated branch (S12.4c Task 5)
  - [`9e71b58`](https://github.com/brunomaida/Layers/commit/9e71b58fb60b0ccc813b1709003262434f3eca31) fix(S12.4c): turn the camera around the framed depth of a branch (S12.4c Task 5)
  - [`9bc2799`](https://github.com/brunomaida/Layers/commit/9bc2799fd30bdea53fcfc8aace1a5307bddc9790) fix(S12.4c): keep the framed element in place when the branch changes (S12.4c Task 5)
  - [`4ffd158`](https://github.com/brunomaida/Layers/commit/4ffd158004d852325d505dd71d0f2686d30b9631) Merge remote-tracking branch 'origin/develop' into feature/261229-0-s12-4c-light-table-page
  - [`b690c34`](https://github.com/brunomaida/Layers/commit/b690c34cc7f3475c294f65b472e06b5bce1d4670) fix(S12.4c): give back what the Light Table did not change in each layout
  - [`3e707f3`](https://github.com/brunomaida/Layers/commit/3e707f30c55dcfd445c3905c71e5820849af6ade) docs(S12.4c): bring the plan and the session notes up to the merged code
  - [`58b89d9`](https://github.com/brunomaida/Layers/commit/58b89d94a4ac41f93bbb58cd299acfe95c6d3434) fix(S12.4c): start each layout and project without the view marks of the last one
  - [`77ee8e5`](https://github.com/brunomaida/Layers/commit/77ee8e5f52d277a870f367bb721a012f8c10849d) feat(S12.4c): hide what covers an element on the Light Table (S12.4c Task 6)
  - [`04d67bd`](https://github.com/brunomaida/Layers/commit/04d67bd1257aa5fd09cce44937ccd2ce655bef6e) fix(S12.4c): keep the focus when a key empties the hidden notice (S12.4c Task 6)
  - [`17f2d24`](https://github.com/brunomaida/Layers/commit/17f2d240252780e95d7245cf394af178d0eb3342) fix(S12.4c): keep hidden elements out of isolation, branch and framing, and the notice clear of the banner (S12.4c Task 6)
  - [`8d8dcb6`](https://github.com/brunomaida/Layers/commit/8d8dcb65426d4020b06f61822fe8a5fd8c005402) feat(S12.4c): page skeleton with roles on the Light Table (S12.4c Task 7)
  - [`bd067da`](https://github.com/brunomaida/Layers/commit/bd067da9b7da0a82d66da59cfdbbbab2c621da5d) fix(S12.4c): skeleton names, fallback text and selection outline (S12.4c Task 7)
  - [`98e6102`](https://github.com/brunomaida/Layers/commit/98e610212a22215b381bc76e1534cd4326efa3e0) fix(S12.4c): opaque level frame label on the Light Table (S12.4c Task 8)
  - [`e879724`](https://github.com/brunomaida/Layers/commit/e8797242a0895c4af1a36c4dba1763ab5d1e04c2) test(S12.4c): control count, contrast and parity of the page column (S12.4c Task 8)
  - [`28dda0c`](https://github.com/brunomaida/Layers/commit/28dda0c8d6fa71c552cccd9e5acfa15bb929b3a0) docs(S12.4c): complete the as-built rows of the page slice (S12.4c Task 8)
  - [`5dad6fb`](https://github.com/brunomaida/Layers/commit/5dad6fb14cd614fc5039ef6ec38a28128bada9a3) docs(S12.4c): correct the camera rows and tighten two contrast scenes (S12.4c Task 8)
  - [`9595528`](https://github.com/brunomaida/Layers/commit/959552877dcad900f1abf4715928da463bce5a9d) fix(S12.4c): keep the plane distance when the Plano slider goes to 0
  - [`cdc349e`](https://github.com/brunomaida/Layers/commit/cdc349ea7b276a87720e57e4c80e6d1243074444) fix(S12.4c): keep the stored camera while no project is open
  - [`eceffc1`](https://github.com/brunomaida/Layers/commit/eceffc16ce2c3e3e02f2d51148874ef2f74836f3) fix(S12.4c): lift the level label above the one of the selection
  - [`3c5ba49`](https://github.com/brunomaida/Layers/commit/3c5ba4928c30aa071c40f28bc809bf92b49eaba1) fix(S12.4c): leave no row hover, menu or lost focus behind when a load mounts
  - [`a3639ad`](https://github.com/brunomaida/Layers/commit/a3639adac9f964d294bc3211d44b277a38be30ca) test(S12.4c): time a value search that finds something
  - [`563c792`](https://github.com/brunomaida/Layers/commit/563c792f2cadb816b7e1624aa3e07673f0d41075) chore(S12.4c): put the comment of the camera angles back on its line
  - [`f19a190`](https://github.com/brunomaida/Layers/commit/f19a190aee0abeea94966d3c6ac839fe376ece17) test(S12.4c): move the Plano slider tests out of the camera test
  - [`df544a9`](https://github.com/brunomaida/Layers/commit/df544a9336a143824ac1642c31be62ea2ded06e3) docs(S12.4c): record the final fixes of the page slice
  - [`accf2d4`](https://github.com/brunomaida/Layers/commit/accf2d44a92a721d03b6d1dd5e6a6fbfdb9963ee) docs(S12.4c): close G14 and add three small items to the backlog

### Todos os commits

- [`692af99`](https://github.com/brunomaida/Layers/commit/692af997090a8de9e97fc6ebc1f190ffaf77cff4) docs(S12.4c): mock boards for hiding, value search and skeleton roles
- [`808f462`](https://github.com/brunomaida/Layers/commit/808f4629d2ca02fa26882decd2d5abea97795382) docs(S12.4c): spec update and implementation plan for the page slice
- [`e50acb0`](https://github.com/brunomaida/Layers/commit/e50acb0fa9cd58e83b6b1fa20db01dffbf9b797b) docs(S12.4c): fix the plan after review
- [`8c99542`](https://github.com/brunomaida/Layers/commit/8c99542dca5a48e39f4fabe54bcf79e73474d14d) docs(S12.4c): tighten four plan details from the second review
- [`01c931b`](https://github.com/brunomaida/Layers/commit/01c931b806e5106913d1df3e360c876040325349) docs(S12.4c): record the owner's approval of the plan and boards
- [`f1a42e5`](https://github.com/brunomaida/Layers/commit/f1a42e515c4f58b3aeae292271d9faaa54e2e13d) feat(S12.4c): layer ramps, skeleton roles and value matching (S12.4c Task 1)
- [`4a82de3`](https://github.com/brunomaida/Layers/commit/4a82de34651163ccdc3c6acfd74b1e0b494d5e0e) fix(S12.4c): cover value matching and role edge cases (S12.4c Task 1)
- [`5f14587`](https://github.com/brunomaida/Layers/commit/5f14587096b07c12e83d836056f9b0232237ebdf) docs(S12.4c): record the role edge cases of the skeleton
- [`43b9c39`](https://github.com/brunomaida/Layers/commit/43b9c39249b841b68a0fe1bbddb40217f26b9015) feat(S12.4c): levels, level focus and layer colors on the Light Table (S12.4c Task 2)
- [`8e15de9`](https://github.com/brunomaida/Layers/commit/8e15de9649e2b88a8b8f0c8885497ba2bf5dd411) fix(S12.4c): light the whole level when an element is selected (S12.4c Task 2)
- [`2ebc6fd`](https://github.com/brunomaida/Layers/commit/2ebc6fd4adda78594ddcee38368930df32eac2b5) fix(S12.4c): level focus, solo and keyboard focus on the level list (S12.4c Task 2)
- [`0fd16fd`](https://github.com/brunomaida/Layers/commit/0fd16fdf02ad10f36e4ef5d648a20faed9382695) refactor(S12.4c): share the tree, rules and window code of the layer lists (S12.4c Task 3)
- [`26f5253`](https://github.com/brunomaida/Layers/commit/26f5253df6188b7b92fe45e78c89323c0a32fd8f) feat(S12.4c): tree, rules, text search and inline code on the Light Table (S12.4c Task 3)
- [`b0529c1`](https://github.com/brunomaida/Layers/commit/b0529c1034dd369d838fdd9fe561470c2840eaa9) fix(S12.4c): reveal, search text and rule defaults of the page lists (S12.4c Task 3)
- [`2291857`](https://github.com/brunomaida/Layers/commit/2291857910e68e21a54de2070bcdc812a0940ff0) fix(S12.4c): nested hits and the no-folder note (S12.4c Task 3)
- [`587d785`](https://github.com/brunomaida/Layers/commit/587d785a5054c7555d076299720c980024d047d9) feat(S12.4c): search elements by color and length (S12.4c Task 4)
- [`ecb6e27`](https://github.com/brunomaida/Layers/commit/ecb6e27044a17cdf6bed2b87979361ea578ce32c) fix(S12.4c): keep value hits across a page scan (S12.4c Task 4)
- [`7f38b17`](https://github.com/brunomaida/Layers/commit/7f38b17abcbeeb6e23470c1621d5641574024baa) fix(S12.4c): search inside Rules, transitions and logical properties (S12.4c Task 4)
- [`e44a90b`](https://github.com/brunomaida/Layers/commit/e44a90bb9ba60ce85024486033fc8eceea140650) fix(S12.4c): mark found uses in Rules (S12.4c Task 4)
- [`bf22c19`](https://github.com/brunomaida/Layers/commit/bf22c1914e0f8245f9b40742ef94cdd5d3405e23) feat(S12.4c): layers under the cursor, branch depth and keys on the Light Table (S12.4c Task 5)
- [`5d75ab0`](https://github.com/brunomaida/Layers/commit/5d75ab0aecffe71ce973df05510ef17b8f5dfb8c) docs(S12.4c): fix tasks 5 to 8 of the plan after a full review
- [`521e2d2`](https://github.com/brunomaida/Layers/commit/521e2d2eff7702ac584ce37605e3c0fe5bb97530) fix(S12.4c): menu by the event, beside the row, and its branch items (S12.4c Task 5)
- [`d4f4939`](https://github.com/brunomaida/Layers/commit/d4f4939edd8e745e6f0baab206ea52a4bf4da553) fix(S12.4c): fit the branch in the stage, keep it on Esc, undo it on recentre (S12.4c Task 5)
- [`56cfe02`](https://github.com/brunomaida/Layers/commit/56cfe028b9fe211bc7113dd633f12ce042f2d735) fix(S12.4c): keep every layer separated and in full color with a selection (S12.4c Task 5)
- [`f6e5ba0`](https://github.com/brunomaida/Layers/commit/f6e5ba095f78fc5fedc879d6fb791521f070f174) fix(S12.4c): frame an element at its depth in a separated branch (S12.4c Task 5)
- [`9e71b58`](https://github.com/brunomaida/Layers/commit/9e71b58fb60b0ccc813b1709003262434f3eca31) fix(S12.4c): turn the camera around the framed depth of a branch (S12.4c Task 5)
- [`9bc2799`](https://github.com/brunomaida/Layers/commit/9bc2799fd30bdea53fcfc8aace1a5307bddc9790) fix(S12.4c): keep the framed element in place when the branch changes (S12.4c Task 5)
- [`4ffd158`](https://github.com/brunomaida/Layers/commit/4ffd158004d852325d505dd71d0f2686d30b9631) Merge remote-tracking branch 'origin/develop' into feature/261229-0-s12-4c-light-table-page
- [`b690c34`](https://github.com/brunomaida/Layers/commit/b690c34cc7f3475c294f65b472e06b5bce1d4670) fix(S12.4c): give back what the Light Table did not change in each layout
- [`3e707f3`](https://github.com/brunomaida/Layers/commit/3e707f30c55dcfd445c3905c71e5820849af6ade) docs(S12.4c): bring the plan and the session notes up to the merged code
- [`58b89d9`](https://github.com/brunomaida/Layers/commit/58b89d94a4ac41f93bbb58cd299acfe95c6d3434) fix(S12.4c): start each layout and project without the view marks of the last one
- [`77ee8e5`](https://github.com/brunomaida/Layers/commit/77ee8e5f52d277a870f367bb721a012f8c10849d) feat(S12.4c): hide what covers an element on the Light Table (S12.4c Task 6)
- [`04d67bd`](https://github.com/brunomaida/Layers/commit/04d67bd1257aa5fd09cce44937ccd2ce655bef6e) fix(S12.4c): keep the focus when a key empties the hidden notice (S12.4c Task 6)
- [`17f2d24`](https://github.com/brunomaida/Layers/commit/17f2d240252780e95d7245cf394af178d0eb3342) fix(S12.4c): keep hidden elements out of isolation, branch and framing, and the notice clear of the banner (S12.4c Task 6)
- [`8d8dcb6`](https://github.com/brunomaida/Layers/commit/8d8dcb65426d4020b06f61822fe8a5fd8c005402) feat(S12.4c): page skeleton with roles on the Light Table (S12.4c Task 7)
- [`bd067da`](https://github.com/brunomaida/Layers/commit/bd067da9b7da0a82d66da59cfdbbbab2c621da5d) fix(S12.4c): skeleton names, fallback text and selection outline (S12.4c Task 7)
- [`98e6102`](https://github.com/brunomaida/Layers/commit/98e610212a22215b381bc76e1534cd4326efa3e0) fix(S12.4c): opaque level frame label on the Light Table (S12.4c Task 8)
- [`e879724`](https://github.com/brunomaida/Layers/commit/e8797242a0895c4af1a36c4dba1763ab5d1e04c2) test(S12.4c): control count, contrast and parity of the page column (S12.4c Task 8)
- [`28dda0c`](https://github.com/brunomaida/Layers/commit/28dda0c8d6fa71c552cccd9e5acfa15bb929b3a0) docs(S12.4c): complete the as-built rows of the page slice (S12.4c Task 8)
- [`5dad6fb`](https://github.com/brunomaida/Layers/commit/5dad6fb14cd614fc5039ef6ec38a28128bada9a3) docs(S12.4c): correct the camera rows and tighten two contrast scenes (S12.4c Task 8)
- [`9595528`](https://github.com/brunomaida/Layers/commit/959552877dcad900f1abf4715928da463bce5a9d) fix(S12.4c): keep the plane distance when the Plano slider goes to 0
- [`cdc349e`](https://github.com/brunomaida/Layers/commit/cdc349ea7b276a87720e57e4c80e6d1243074444) fix(S12.4c): keep the stored camera while no project is open
- [`eceffc1`](https://github.com/brunomaida/Layers/commit/eceffc16ce2c3e3e02f2d51148874ef2f74836f3) fix(S12.4c): lift the level label above the one of the selection
- [`3c5ba49`](https://github.com/brunomaida/Layers/commit/3c5ba4928c30aa071c40f28bc809bf92b49eaba1) fix(S12.4c): leave no row hover, menu or lost focus behind when a load mounts
- [`a3639ad`](https://github.com/brunomaida/Layers/commit/a3639adac9f964d294bc3211d44b277a38be30ca) test(S12.4c): time a value search that finds something
- [`563c792`](https://github.com/brunomaida/Layers/commit/563c792f2cadb816b7e1624aa3e07673f0d41075) chore(S12.4c): put the comment of the camera angles back on its line
- [`f19a190`](https://github.com/brunomaida/Layers/commit/f19a190aee0abeea94966d3c6ac839fe376ece17) test(S12.4c): move the Plano slider tests out of the camera test
- [`df544a9`](https://github.com/brunomaida/Layers/commit/df544a9336a143824ac1642c31be62ea2ded06e3) docs(S12.4c): record the final fixes of the page slice
- [`accf2d4`](https://github.com/brunomaida/Layers/commit/accf2d44a92a721d03b6d1dd5e6a6fbfdb9963ee) docs(S12.4c): close G14 and add three small items to the backlog

## Custo (tokens + tempo)

_Sem sessões Claude detectadas no range._
