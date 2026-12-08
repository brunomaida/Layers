# Implementation Report — s10-5-aprovar-selecionados

- **Branch:** `feature/261207-0-s10-5-aprovar-selecionados`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-07 19:42 → 2026-12-07 23:52
- **Status:** `final`
- **Spec:** [docs\superpowers\specs\2026-12-07-s10-5-aprovar-selecionados-design.md](../specs/2026-12-07-s10-5-aprovar-selecionados-design.md)
- **Gerado em:** 2026-12-08 00:02

## Resumo

**S10.5 · Aprovar só o marcado e levar ao fonte (design)**

title: "S10.5 — Aprovar só o marcado e levar ao fonte — design" type: spec solution: Layers status: approved created: 2026-12-07 No painel "Revisar" do `ve/` o dono marca as mudanças, publica só as marcadas na camada de estilo e exporta a lista. Um procedimento do Claude Code usa a lista para gerar o diff ou aplicar a mudança no fonte e tirar da camada o que já foi aplicado. O pedido: validar dois modos de gravação, (a) gerar diffs para aplicar a partir de um mock ou artefato e (b) deixar a mudança já aplicada no mock depois de aprovar a lista de itens marcados. Respostas do dono em 2026-12-07…

## Solicitação & Spec

### Spec definida

**S10.5 · Aprovar só o marcado e levar ao fonte (design)**

title: "S10.5 — Aprovar só o marcado e levar ao fonte — design" type: spec solution: Layers status: approved created: 2026-12-07 No painel "Revisar" do `ve/` o dono marca as mudanças, publica só as marcadas na camada de estilo e exporta a lista. Um procedimento do Claude Code usa a lista para gerar o diff ou aplicar a mudança no fonte e tirar da camada o que já foi aplicado. O pedido: validar dois modos de gravação, (a) gerar diffs para aplicar a partir de um mock ou artefato e (b) deixar a mudança já aplicada no mock depois de aprovar a lista de itens marcados. Respostas do dono em 2026-12-07…

[Ver spec completa: `docs\superpowers\specs\2026-12-07-s10-5-aprovar-selecionados-design.md`](../specs/2026-12-07-s10-5-aprovar-selecionados-design.md)

## Mudanças

### Added (8)

- `changelog.d/feature-261207-0-s10-5-aprovar-selecionados.md` (+16/-0, doc)
- `docs/superpowers/plans/2026-12-07-s10-5-aprovar-selecionados.md` (+419/-0, doc)
- `docs/superpowers/specs/2026-12-07-s10-5-aprovar-selecionados-design.md` (+296/-0, test)
- `ve/docs/aplicar-no-fonte.md` (+203/-0, doc)
- `ve/e2e/ve-select.spec.js` (+725/-0, src)
- `ve/test/ve-select.test.js` (+301/-0, test)
- `ve/test/ve-trim.test.js` (+82/-0, test)
- `ve/tools/ve-trim.mjs` (+39/-0, other)

### Changed (9)

- `docs/_index.md` (+4/-4, doc)
- `docs/architecture-decisions.md` (+31/-0, doc)
- `docs/roadmap.data.json` (+20/-13, doc)
- `docs/roadmap.md` (+1/-1, doc)
- `ve/README.md` (+30/-7, doc)
- `ve/docs/_index.md` (+3/-0, doc)
- `ve/docs/proposta-arquitetura.md` (+4/-0, doc)
- `ve/ve-editor.css` (+11/-1, other)
- `ve/ve-editor.js` (+390/-35, src)

### Changelog fragment

**Added:**
- Editor do `ve/`: em "Revisar" o dono marca as mudanças e publica só as marcadas; o resto segue no rascunho. (#105)
- Editor do `ve/`: exporta as mudanças marcadas, ou as recém-publicadas, como lista `ve-changes/1`. (#105)
- `ve/tools/ve-trim.mjs` e o procedimento `ve/docs/aplicar-no-fonte.md`: o Claude Code leva a lista ao fonte (patch ou branch) e poda a camada. (#105)
- Editor do `ve/`: quando itens saem do publicado, o dono escolhe tirá-los do rascunho ou mantê-los desmarcados. (#105)

**Changed:**
- Obrigação do host (`ve/`): `store.publish()` pode receber um estado parcial e não deve trocar o rascunho guardado por ele. (#105)

**Perf:**
- estimated — `VE.review.split` é memorizado pelo rascunho, pelas marcas e pelo publicado e só roda com alguma desmarcada; `list` roda no clique; por repintura, uma consulta num `Set` por grupo.
- estimated — o editor passa a guardar uma cópia do publicado no `localStorage` (chave `.base`) ao carregar e publicar; o runtime dos visitantes e o CSS do baseline bm não mudam.

## Arquivos tocados

### src (2)

- [`ve/e2e/ve-select.spec.js`](../../../ve/e2e/ve-select.spec.js) — A (+725/-0)
- [`ve/ve-editor.js`](../../../ve/ve-editor.js) — M (+390/-35)

### test (3)

- [`docs/superpowers/specs/2026-12-07-s10-5-aprovar-selecionados-design.md`](../specs/2026-12-07-s10-5-aprovar-selecionados-design.md) — A (+296/-0)
- [`ve/test/ve-select.test.js`](../../../ve/test/ve-select.test.js) — A (+301/-0)
- [`ve/test/ve-trim.test.js`](../../../ve/test/ve-trim.test.js) — A (+82/-0)

### doc (10)

- [`changelog.d/feature-261207-0-s10-5-aprovar-selecionados.md`](../../../changelog.d/feature-261207-0-s10-5-aprovar-selecionados.md) — A (+16/-0)
- [`docs/_index.md`](../../_index.md) — M (+4/-4)
- [`docs/architecture-decisions.md`](../../architecture-decisions.md) — M (+31/-0)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+20/-13)
- [`docs/roadmap.md`](../../roadmap.md) — M (+1/-1)
- [`docs/superpowers/plans/2026-12-07-s10-5-aprovar-selecionados.md`](../plans/2026-12-07-s10-5-aprovar-selecionados.md) — A (+419/-0)
- [`ve/README.md`](../../../ve/README.md) — M (+30/-7)
- [`ve/docs/_index.md`](../../../ve/docs/_index.md) — M (+3/-0)
- [`ve/docs/aplicar-no-fonte.md`](../../../ve/docs/aplicar-no-fonte.md) — A (+203/-0)
- [`ve/docs/proposta-arquitetura.md`](../../../ve/docs/proposta-arquitetura.md) — M (+4/-0)

### other (2)

- [`ve/tools/ve-trim.mjs`](../../../ve/tools/ve-trim.mjs) — A (+39/-0)
- [`ve/ve-editor.css`](../../../ve/ve-editor.css) — M (+11/-1)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`ve/test/ve-select.test.js`](../../../ve/test/ve-select.test.js)
- [`ve/test/ve-trim.test.js`](../../../ve/test/ve-trim.test.js)

## Commits ↔ changelog

- **Added:** Editor do `ve/`: em "Revisar" o dono marca as mudanças e publica só as marcadas; o resto segue no rascunho. (#105)
  - [`a236d8b`](https://github.com/brunomaida/Layers/commit/a236d8b5ff68e5d45a34d9928b3613dc0f09e8bf) docs(S10.5): open the leaf with the approved direction
  - [`9aae9ff`](https://github.com/brunomaida/Layers/commit/9aae9ff31523550d4f8e71a6c4b28f9d210de069) docs(S10.5): add the design spec for approving selected edits
  - [`d8ab9e5`](https://github.com/brunomaida/Layers/commit/d8ab9e5f79a6ad60fe53317c471ac8078235b897) docs(S10.5): approve the spec and link the issue (#105)
  - [`4b7dd10`](https://github.com/brunomaida/Layers/commit/4b7dd10ac89fe2772f08becbc2c4ca0092a557c5) docs(S10.5): add the implementation plan (#105)
  - [`8841008`](https://github.com/brunomaida/Layers/commit/88410080537cc97c2c77d69d6d5d3c83197ba066) feat(ve): split a draft by marked groups and list the changes (S10.5 Task 1) (#105)
  - [`f45d8b1`](https://github.com/brunomaida/Layers/commit/f45d8b18371178b01e28a921afe131fea240d847) feat(ve): trim applied entries from a state and compare with its base (S10.5 Task 2) (#105)
  - [`8863507`](https://github.com/brunomaida/Layers/commit/886350793bf10ee552f9b9c0787bc0f30db2e0cf) fix(ve): keep a style's values and uses together when rebasing a draft (S10.5 Task 2) (#105)
  - [`33601c2`](https://github.com/brunomaida/Layers/commit/33601c2be80dc658e42e654f9471fd5a34ded906) fix(ve): keep clashing entries and their copy in the draft (S10.5 Task 2) (#105)
  - [`2a5de83`](https://github.com/brunomaida/Layers/commit/2a5de836dbb47339acdf83588da5828a7d4dd8c5) feat(ve): publish only the marked changes (S10.5 Task 3) (#105)
  - [`1506d4b`](https://github.com/brunomaida/Layers/commit/1506d4b1795f2ca0c4c6b276dc256b0f945bf5a8) feat(ve): export the marked or published changes (S10.5 Task 4) (#105)
  - [`f529516`](https://github.com/brunomaida/Layers/commit/f529516bce9a077fae7ee87a4e86ede8892f6db4) fix(ve): close the gaps found reviewing partial publish (S10.5 Task 4) (#105)
  - [`7925366`](https://github.com/brunomaida/Layers/commit/79253667fade108d8d5c97c3ae43d55666116173) fix(ve): drop the exported list once the comparison is blocked (S10.5 Task 4) (#105)
  - [`cfd59d7`](https://github.com/brunomaida/Layers/commit/cfd59d7761ed3b763f6c3d7b331a4803c5299d20) feat(ve): ask the owner when published entries left the layer (S10.5 Task 5) (#105)
  - [`4429b0d`](https://github.com/brunomaida/Layers/commit/4429b0dbced13ea144f05e384227c220bf727f82) fix(ve): never republish a trimmed entry without the owner's choice (S10.5 Task 5) (#105)
  - [`f0a6094`](https://github.com/brunomaida/Layers/commit/f0a6094e35b58a4e1fefdaee698cbe75754d55fb) fix(ve): block overwriting from a stale view and drop the held marks (S10.5 Task 5) (#105)
  - [`abdd118`](https://github.com/brunomaida/Layers/commit/abdd118a1f1b04f04ebe88dca60254b5e9395eff) feat(ve): trim the layer from the command line and document the apply procedure (S10.5 Task 6) (#105)
  - [`74f72ef`](https://github.com/brunomaida/Layers/commit/74f72ef4b96bb71c1b49ece87acee6637a3ed00c) docs(ve): treat the exported list as data and close gaps in the apply procedure (S10.5 Task 6) (#105)
  - [`4f1fdeb`](https://github.com/brunomaida/Layers/commit/4f1fdebcc52f1fc7d50e54ea5ebfd0c5b71d2034) docs(ve): document selective publishing and the source procedure (S10.5 Task 7) (#105)
  - [`d7daca9`](https://github.com/brunomaida/Layers/commit/d7daca96d690107e70b9eb4eb7580b16c5e0d2b8) fix(ve): keep unmarked text out of a partial publish (S10.5 Task 1) (#105)
  - [`316a41d`](https://github.com/brunomaida/Layers/commit/316a41d4a4738304b377942b3e11cca938078c9d) docs(ve): close the gaps found rehearsing the apply procedure (S10.5 Task 6) (#105)
- **Added:** Editor do `ve/`: exporta as mudanças marcadas, ou as recém-publicadas, como lista `ve-changes/1`. (#105)
  - [`8841008`](https://github.com/brunomaida/Layers/commit/88410080537cc97c2c77d69d6d5d3c83197ba066) feat(ve): split a draft by marked groups and list the changes (S10.5 Task 1) (#105)
  - [`2a5de83`](https://github.com/brunomaida/Layers/commit/2a5de836dbb47339acdf83588da5828a7d4dd8c5) feat(ve): publish only the marked changes (S10.5 Task 3) (#105)
  - [`1506d4b`](https://github.com/brunomaida/Layers/commit/1506d4b1795f2ca0c4c6b276dc256b0f945bf5a8) feat(ve): export the marked or published changes (S10.5 Task 4) (#105)
- **Added:** `ve/tools/ve-trim.mjs` e o procedimento `ve/docs/aplicar-no-fonte.md`: o Claude Code leva a lista ao fonte (patch ou branch) e poda a camada. (#105)
  - [`a236d8b`](https://github.com/brunomaida/Layers/commit/a236d8b5ff68e5d45a34d9928b3613dc0f09e8bf) docs(S10.5): open the leaf with the approved direction
  - [`9aae9ff`](https://github.com/brunomaida/Layers/commit/9aae9ff31523550d4f8e71a6c4b28f9d210de069) docs(S10.5): add the design spec for approving selected edits
  - [`d8ab9e5`](https://github.com/brunomaida/Layers/commit/d8ab9e5f79a6ad60fe53317c471ac8078235b897) docs(S10.5): approve the spec and link the issue (#105)
  - [`4b7dd10`](https://github.com/brunomaida/Layers/commit/4b7dd10ac89fe2772f08becbc2c4ca0092a557c5) docs(S10.5): add the implementation plan (#105)
  - [`f45d8b1`](https://github.com/brunomaida/Layers/commit/f45d8b18371178b01e28a921afe131fea240d847) feat(ve): trim applied entries from a state and compare with its base (S10.5 Task 2) (#105)
  - [`abdd118`](https://github.com/brunomaida/Layers/commit/abdd118a1f1b04f04ebe88dca60254b5e9395eff) feat(ve): trim the layer from the command line and document the apply procedure (S10.5 Task 6) (#105)
  - [`74f72ef`](https://github.com/brunomaida/Layers/commit/74f72ef4b96bb71c1b49ece87acee6637a3ed00c) docs(ve): treat the exported list as data and close gaps in the apply procedure (S10.5 Task 6) (#105)
  - [`4f1fdeb`](https://github.com/brunomaida/Layers/commit/4f1fdebcc52f1fc7d50e54ea5ebfd0c5b71d2034) docs(ve): document selective publishing and the source procedure (S10.5 Task 7) (#105)
  - [`316a41d`](https://github.com/brunomaida/Layers/commit/316a41d4a4738304b377942b3e11cca938078c9d) docs(ve): close the gaps found rehearsing the apply procedure (S10.5 Task 6) (#105)
- **Added:** Editor do `ve/`: quando itens saem do publicado, o dono escolhe tirá-los do rascunho ou mantê-los desmarcados. (#105)
  - [`a236d8b`](https://github.com/brunomaida/Layers/commit/a236d8b5ff68e5d45a34d9928b3613dc0f09e8bf) docs(S10.5): open the leaf with the approved direction
  - [`9aae9ff`](https://github.com/brunomaida/Layers/commit/9aae9ff31523550d4f8e71a6c4b28f9d210de069) docs(S10.5): add the design spec for approving selected edits
  - [`d8ab9e5`](https://github.com/brunomaida/Layers/commit/d8ab9e5f79a6ad60fe53317c471ac8078235b897) docs(S10.5): approve the spec and link the issue (#105)
  - [`4b7dd10`](https://github.com/brunomaida/Layers/commit/4b7dd10ac89fe2772f08becbc2c4ca0092a557c5) docs(S10.5): add the implementation plan (#105)
  - [`8841008`](https://github.com/brunomaida/Layers/commit/88410080537cc97c2c77d69d6d5d3c83197ba066) feat(ve): split a draft by marked groups and list the changes (S10.5 Task 1) (#105)
  - [`f45d8b1`](https://github.com/brunomaida/Layers/commit/f45d8b18371178b01e28a921afe131fea240d847) feat(ve): trim applied entries from a state and compare with its base (S10.5 Task 2) (#105)
  - [`8863507`](https://github.com/brunomaida/Layers/commit/886350793bf10ee552f9b9c0787bc0f30db2e0cf) fix(ve): keep a style's values and uses together when rebasing a draft (S10.5 Task 2) (#105)
  - [`33601c2`](https://github.com/brunomaida/Layers/commit/33601c2be80dc658e42e654f9471fd5a34ded906) fix(ve): keep clashing entries and their copy in the draft (S10.5 Task 2) (#105)
  - [`2a5de83`](https://github.com/brunomaida/Layers/commit/2a5de836dbb47339acdf83588da5828a7d4dd8c5) feat(ve): publish only the marked changes (S10.5 Task 3) (#105)
  - [`1506d4b`](https://github.com/brunomaida/Layers/commit/1506d4b1795f2ca0c4c6b276dc256b0f945bf5a8) feat(ve): export the marked or published changes (S10.5 Task 4) (#105)
  - [`f529516`](https://github.com/brunomaida/Layers/commit/f529516bce9a077fae7ee87a4e86ede8892f6db4) fix(ve): close the gaps found reviewing partial publish (S10.5 Task 4) (#105)
  - [`7925366`](https://github.com/brunomaida/Layers/commit/79253667fade108d8d5c97c3ae43d55666116173) fix(ve): drop the exported list once the comparison is blocked (S10.5 Task 4) (#105)
  - [`cfd59d7`](https://github.com/brunomaida/Layers/commit/cfd59d7761ed3b763f6c3d7b331a4803c5299d20) feat(ve): ask the owner when published entries left the layer (S10.5 Task 5) (#105)
  - [`4429b0d`](https://github.com/brunomaida/Layers/commit/4429b0dbced13ea144f05e384227c220bf727f82) fix(ve): never republish a trimmed entry without the owner's choice (S10.5 Task 5) (#105)
  - [`f0a6094`](https://github.com/brunomaida/Layers/commit/f0a6094e35b58a4e1fefdaee698cbe75754d55fb) fix(ve): block overwriting from a stale view and drop the held marks (S10.5 Task 5) (#105)
  - [`abdd118`](https://github.com/brunomaida/Layers/commit/abdd118a1f1b04f04ebe88dca60254b5e9395eff) feat(ve): trim the layer from the command line and document the apply procedure (S10.5 Task 6) (#105)
  - [`74f72ef`](https://github.com/brunomaida/Layers/commit/74f72ef4b96bb71c1b49ece87acee6637a3ed00c) docs(ve): treat the exported list as data and close gaps in the apply procedure (S10.5 Task 6) (#105)
  - [`4f1fdeb`](https://github.com/brunomaida/Layers/commit/4f1fdebcc52f1fc7d50e54ea5ebfd0c5b71d2034) docs(ve): document selective publishing and the source procedure (S10.5 Task 7) (#105)
  - [`d7daca9`](https://github.com/brunomaida/Layers/commit/d7daca96d690107e70b9eb4eb7580b16c5e0d2b8) fix(ve): keep unmarked text out of a partial publish (S10.5 Task 1) (#105)
  - [`316a41d`](https://github.com/brunomaida/Layers/commit/316a41d4a4738304b377942b3e11cca938078c9d) docs(ve): close the gaps found rehearsing the apply procedure (S10.5 Task 6) (#105)
- **Changed:** Obrigação do host (`ve/`): `store.publish()` pode receber um estado parcial e não deve trocar o rascunho guardado por ele. (#105)
  - [`2a5de83`](https://github.com/brunomaida/Layers/commit/2a5de836dbb47339acdf83588da5828a7d4dd8c5) feat(ve): publish only the marked changes (S10.5 Task 3) (#105)
  - [`f529516`](https://github.com/brunomaida/Layers/commit/f529516bce9a077fae7ee87a4e86ede8892f6db4) fix(ve): close the gaps found reviewing partial publish (S10.5 Task 4) (#105)
  - [`d7daca9`](https://github.com/brunomaida/Layers/commit/d7daca96d690107e70b9eb4eb7580b16c5e0d2b8) fix(ve): keep unmarked text out of a partial publish (S10.5 Task 1) (#105)
- **Perf:** estimated — `VE.review.split` é memorizado pelo rascunho, pelas marcas e pelo publicado e só roda com alguma desmarcada; `list` roda no clique; por repintura, uma consulta num `Set` por grupo.
  - [`8841008`](https://github.com/brunomaida/Layers/commit/88410080537cc97c2c77d69d6d5d3c83197ba066) feat(ve): split a draft by marked groups and list the changes (S10.5 Task 1) (#105)
  - [`7925366`](https://github.com/brunomaida/Layers/commit/79253667fade108d8d5c97c3ae43d55666116173) fix(ve): drop the exported list once the comparison is blocked (S10.5 Task 4) (#105)
  - [`74f72ef`](https://github.com/brunomaida/Layers/commit/74f72ef4b96bb71c1b49ece87acee6637a3ed00c) docs(ve): treat the exported list as data and close gaps in the apply procedure (S10.5 Task 6) (#105)
- **Perf:** estimated — o editor passa a guardar uma cópia do publicado no `localStorage` (chave `.base`) ao carregar e publicar; o runtime dos visitantes e o CSS do baseline bm não mudam.
  - [`f45d8b1`](https://github.com/brunomaida/Layers/commit/f45d8b18371178b01e28a921afe131fea240d847) feat(ve): trim applied entries from a state and compare with its base (S10.5 Task 2) (#105)

### Todos os commits

- [`a236d8b`](https://github.com/brunomaida/Layers/commit/a236d8b5ff68e5d45a34d9928b3613dc0f09e8bf) docs(S10.5): open the leaf with the approved direction
- [`9aae9ff`](https://github.com/brunomaida/Layers/commit/9aae9ff31523550d4f8e71a6c4b28f9d210de069) docs(S10.5): add the design spec for approving selected edits
- [`d8ab9e5`](https://github.com/brunomaida/Layers/commit/d8ab9e5f79a6ad60fe53317c471ac8078235b897) docs(S10.5): approve the spec and link the issue (#105)
- [`4b7dd10`](https://github.com/brunomaida/Layers/commit/4b7dd10ac89fe2772f08becbc2c4ca0092a557c5) docs(S10.5): add the implementation plan (#105)
- [`8841008`](https://github.com/brunomaida/Layers/commit/88410080537cc97c2c77d69d6d5d3c83197ba066) feat(ve): split a draft by marked groups and list the changes (S10.5 Task 1) (#105)
- [`f45d8b1`](https://github.com/brunomaida/Layers/commit/f45d8b18371178b01e28a921afe131fea240d847) feat(ve): trim applied entries from a state and compare with its base (S10.5 Task 2) (#105)
- [`8863507`](https://github.com/brunomaida/Layers/commit/886350793bf10ee552f9b9c0787bc0f30db2e0cf) fix(ve): keep a style's values and uses together when rebasing a draft (S10.5 Task 2) (#105)
- [`33601c2`](https://github.com/brunomaida/Layers/commit/33601c2be80dc658e42e654f9471fd5a34ded906) fix(ve): keep clashing entries and their copy in the draft (S10.5 Task 2) (#105)
- [`2a5de83`](https://github.com/brunomaida/Layers/commit/2a5de836dbb47339acdf83588da5828a7d4dd8c5) feat(ve): publish only the marked changes (S10.5 Task 3) (#105)
- [`1506d4b`](https://github.com/brunomaida/Layers/commit/1506d4b1795f2ca0c4c6b276dc256b0f945bf5a8) feat(ve): export the marked or published changes (S10.5 Task 4) (#105)
- [`f529516`](https://github.com/brunomaida/Layers/commit/f529516bce9a077fae7ee87a4e86ede8892f6db4) fix(ve): close the gaps found reviewing partial publish (S10.5 Task 4) (#105)
- [`7925366`](https://github.com/brunomaida/Layers/commit/79253667fade108d8d5c97c3ae43d55666116173) fix(ve): drop the exported list once the comparison is blocked (S10.5 Task 4) (#105)
- [`cfd59d7`](https://github.com/brunomaida/Layers/commit/cfd59d7761ed3b763f6c3d7b331a4803c5299d20) feat(ve): ask the owner when published entries left the layer (S10.5 Task 5) (#105)
- [`4429b0d`](https://github.com/brunomaida/Layers/commit/4429b0dbced13ea144f05e384227c220bf727f82) fix(ve): never republish a trimmed entry without the owner's choice (S10.5 Task 5) (#105)
- [`f0a6094`](https://github.com/brunomaida/Layers/commit/f0a6094e35b58a4e1fefdaee698cbe75754d55fb) fix(ve): block overwriting from a stale view and drop the held marks (S10.5 Task 5) (#105)
- [`abdd118`](https://github.com/brunomaida/Layers/commit/abdd118a1f1b04f04ebe88dca60254b5e9395eff) feat(ve): trim the layer from the command line and document the apply procedure (S10.5 Task 6) (#105)
- [`74f72ef`](https://github.com/brunomaida/Layers/commit/74f72ef4b96bb71c1b49ece87acee6637a3ed00c) docs(ve): treat the exported list as data and close gaps in the apply procedure (S10.5 Task 6) (#105)
- [`4f1fdeb`](https://github.com/brunomaida/Layers/commit/4f1fdebcc52f1fc7d50e54ea5ebfd0c5b71d2034) docs(ve): document selective publishing and the source procedure (S10.5 Task 7) (#105)
- [`d7daca9`](https://github.com/brunomaida/Layers/commit/d7daca96d690107e70b9eb4eb7580b16c5e0d2b8) fix(ve): keep unmarked text out of a partial publish (S10.5 Task 1) (#105)
- [`316a41d`](https://github.com/brunomaida/Layers/commit/316a41d4a4738304b377942b3e11cca938078c9d) docs(ve): close the gaps found rehearsing the apply procedure (S10.5 Task 6) (#105)

## Pendências / próximas fases

### `[!DECISION]` não resolvidas na spec

- `gh-issue-gate`

## Custo (tokens + tempo)

| Sessão | Início | Duração | Input | Output | Cache read | Cache create |
|---|---|---:|---:|---:|---:|---:|
| `5467f063` | 2026-12-07 09:43 | 14.32h | 2.0k | 1.40M | 217.06M | 5.52M |
| `agent-a5` | 2026-12-07 19:45 | 15.5m | 132 | 122.4k | 5.05M | 302.1k |
| `agent-a5` | 2026-12-07 20:08 | 23.0m | 136 | 152.2k | 7.19M | 644.8k |
| `agent-ac` | 2026-12-07 20:35 | 4.3m | 76 | 45.4k | 2.76M | 261.2k |
| `agent-a6` | 2026-12-07 20:39 | 2.5m | 36 | 23.4k | 504.0k | 122.0k |
| `agent-ac` | 2026-12-07 20:42 | 22.3m | 186 | 158.9k | 9.81M | 1.04M |
| `agent-af` | 2026-12-07 20:55 | 10.2m | 80 | 62.5k | 2.10M | 234.7k |
| `agent-a2` | 2026-12-07 21:06 | 22.0m | 174 | 385.4k | 13.30M | 1.20M |
| `agent-ad` | 2026-12-07 21:28 | 8.4m | 90 | 64.7k | 3.01M | 228.9k |
| `agent-a3` | 2026-12-07 21:37 | 27.0m | 168 | 132.3k | 10.30M | 972.0k |
| `agent-ac` | 2026-12-07 21:55 | 10.0m | 68 | 34.5k | 1.85M | 208.9k |
| `agent-ab` | 2026-12-07 22:05 | 46.5m | 250 | 362.6k | 18.96M | 1.38M |
| `agent-a8` | 2026-12-07 22:34 | 18.2m | 94 | 109.5k | 3.08M | 544.5k |
| `agent-a1` | 2026-12-07 22:53 | 17.1m | 134 | 123.0k | 5.72M | 1.04M |
| `agent-a1` | 2026-12-07 23:00 | 11.2m | 110 | 54.1k | 3.46M | 210.5k |
| `agent-ab` | 2026-12-07 23:12 | 5.3m | 106 | 70.7k | 4.83M | 427.0k |
| `agent-a1` | 2026-12-07 23:18 | 10.6m | 140 | 81.2k | 8.13M | 426.9k |
| `agent-a3` | 2026-12-07 23:18 | 4.3m | 26 | 6.1k | 155.0k | 33.0k |
| `agent-ad` | 2026-12-07 23:18 | 3.7m | 60 | 43.7k | 1.72M | 257.7k |
| `agent-af` | 2026-12-07 23:29 | 30.2m | 146 | 85.1k | 6.44M | 533.9k |
| `agent-ad` | 2026-12-07 23:39 | 17.7m | 108 | 118.8k | 7.86M | 517.9k |
| **Total (21)** | — | **19.48h** | **4.4k** | **3.64M** | **333.29M** | **16.11M** |
