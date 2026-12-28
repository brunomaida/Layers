# Implementation Report — s12-2-effect-proof

- **Branch:** `feature/261227-0-s12-2-effect-proof`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-27 11:14 → 2026-12-27 22:18
- **Status:** `final`
- **Spec:** [docs/superpowers/specs/2026-12-27-s12-2-effect-proof-design.md](../specs/2026-12-27-s12-2-effect-proof-design.md)
- **Gerado em:** 2026-12-27 22:18

## Resumo

**S12.2 · Prova de efeito antes de gravar (design)**

title: "S12.2 — Prova de efeito antes de gravar: design" type: spec solution: Layers status: approved created: 2026-12-27 Antes de gravar um `.css`, o Layers aplica as mudanças numa cópia em memória e confere, no navegador, se cada elemento chega ao valor que a prévia promete. Mudança sem efeito é recusada com motivo. Implementa o contrato C2 da [spec geral](2026-12-25-s12-light-table-redesign-design.md#c2--prova-de-efeito-s122-estado-forçado-na-s124--5-6-7), na tela atual e sem elemento visual novo. A prévia é estilo direto no elemento e vence quase tudo; o arquivo depende da cascata. Hoje `m…

## Solicitação & Spec

### Spec definida

**S12.2 · Prova de efeito antes de gravar (design)**

title: "S12.2 — Prova de efeito antes de gravar: design" type: spec solution: Layers status: approved created: 2026-12-27 Antes de gravar um `.css`, o Layers aplica as mudanças numa cópia em memória e confere, no navegador, se cada elemento chega ao valor que a prévia promete. Mudança sem efeito é recusada com motivo. Implementa o contrato C2 da [spec geral](2026-12-25-s12-light-table-redesign-design.md#c2--prova-de-efeito-s122-estado-forçado-na-s124--5-6-7), na tela atual e sem elemento visual novo. A prévia é estilo direto no elemento e vence quase tudo; o arquivo depende da cascata. Hoje `m…

[Ver spec completa: `docs/superpowers/specs/2026-12-27-s12-2-effect-proof-design.md`](../specs/2026-12-27-s12-2-effect-proof-design.md)

## Mudanças

### Added (6)

- `changelog.d/feature-261227-0-s12-2-effect-proof.md` (+21/-0, doc)
- `docs/superpowers/plans/2026-12-27-s12-2-effect-proof.md` (+332/-0, doc)
- `docs/superpowers/specs/2026-12-27-s12-2-effect-proof-design.md` (+289/-0, test)
- `e2e/effect-proof.spec.js` (+1336/-0, src)
- `e2e/fault-helpers.js` (+44/-0, src)
- `e2e/write-faults.spec.js` (+866/-0, src)

### Changed (16)

- `docs/ARCHITECTURE.md` (+43/-12, doc)
- `docs/RELEASE-CHECKLIST.md` (+4/-1, doc)
- `docs/_index.md` (+4/-4, doc)
- `docs/architecture-decisions.md` (+44/-0, doc)
- `docs/roadmap.data.json` (+18/-12, doc)
- `docs/roadmap.md` (+2/-2, doc)
- `docs/superpowers/specs/2026-12-25-s12-1-origin-rule-design.md` (+6/-1, test)
- `e2e/apply-flow.spec.js` (+1/-0, src)
- `e2e/ctx-helpers.js` (+10/-0, src)
- `e2e/dc-write.spec.js` (+20/-0, src)
- `e2e/folder-helpers.js` (+1/-1, src)
- `e2e/origin-rule.spec.js` (+1/-10, src)
- `e2e/perf.spec.js` (+89/-1, src)
- `index.html` (+501/-76, other)
- `lib/layers-core.js` (+47/-2, src)
- `test/layers-core.test.js` (+113/-0, test)

### Changelog fragment

**Added:**
- Antes de gravar, Gerar, Aprovar (rascunho editado à mão) e Exportar conferem em duas cópias da página se cada ajuste tem efeito; o que não tem é recusado com o motivo e continua na lista. (S12.2)
- O registro avisa elementos fora do ajuste que também mudam e o que não pôde ser conferido, como a edição de um mock desenhado à mão cuja regra não alcança o elemento.

**Fixed:**
- Arquivo que não pode ser lido, ou apagado por fora, não é mais sobrescrito às cegas.
- Fechar o modal ou editar durante o Aprovar não quebra a tela nem perde a edição; recarregar, trocar de layout ou de projeto, Salvar e Reverter são recusados com aviso até a gravação terminar.
- Exportar e Salvar não substituem mais o diálogo um do outro nem param uma gravação em andamento.
- Cada arquivo aprovado tem a sua cópia em `.design-history/`: nomes iguais em pastas diferentes, ou dois Aprovar no mesmo minuto, não se sobrescrevem mais.

**Perf:**
- measured — prova sem recusa, `plain-admin` (662 elementos): 1ª chamada 251 ms, mediana de 5 154 ms; repetido (1.976 elementos): 581 e 133 ms (orçamento 1.000 ms).
- measured — com 5 recusas, sem orçamento: 987 e 964 ms; 1.246 e 1.193 ms.

## Arquivos tocados

### src (10)

- [`e2e/apply-flow.spec.js`](../../../e2e/apply-flow.spec.js) — M (+1/-0)
- [`e2e/ctx-helpers.js`](../../../e2e/ctx-helpers.js) — M (+10/-0)
- [`e2e/dc-write.spec.js`](../../../e2e/dc-write.spec.js) — M (+20/-0)
- [`e2e/effect-proof.spec.js`](../../../e2e/effect-proof.spec.js) — A (+1336/-0)
- [`e2e/fault-helpers.js`](../../../e2e/fault-helpers.js) — A (+44/-0)
- [`e2e/folder-helpers.js`](../../../e2e/folder-helpers.js) — M (+1/-1)
- [`e2e/origin-rule.spec.js`](../../../e2e/origin-rule.spec.js) — M (+1/-10)
- [`e2e/perf.spec.js`](../../../e2e/perf.spec.js) — M (+89/-1)
- [`e2e/write-faults.spec.js`](../../../e2e/write-faults.spec.js) — A (+866/-0)
- [`lib/layers-core.js`](../../../lib/layers-core.js) — M (+47/-2)

### test (3)

- [`docs/superpowers/specs/2026-12-25-s12-1-origin-rule-design.md`](../specs/2026-12-25-s12-1-origin-rule-design.md) — M (+6/-1)
- [`docs/superpowers/specs/2026-12-27-s12-2-effect-proof-design.md`](../specs/2026-12-27-s12-2-effect-proof-design.md) — A (+289/-0)
- [`test/layers-core.test.js`](../../../test/layers-core.test.js) — M (+113/-0)

### doc (8)

- [`changelog.d/feature-261227-0-s12-2-effect-proof.md`](../../../changelog.d/feature-261227-0-s12-2-effect-proof.md) — A (+21/-0)
- [`docs/ARCHITECTURE.md`](../../ARCHITECTURE.md) — M (+43/-12)
- [`docs/RELEASE-CHECKLIST.md`](../../RELEASE-CHECKLIST.md) — M (+4/-1)
- [`docs/_index.md`](../../_index.md) — M (+4/-4)
- [`docs/architecture-decisions.md`](../../architecture-decisions.md) — M (+44/-0)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+18/-12)
- [`docs/roadmap.md`](../../roadmap.md) — M (+2/-2)
- [`docs/superpowers/plans/2026-12-27-s12-2-effect-proof.md`](../plans/2026-12-27-s12-2-effect-proof.md) — A (+332/-0)

### other (1)

- [`index.html`](../../../index.html) — M (+501/-76)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`test/layers-core.test.js`](../../../test/layers-core.test.js)

## Commits ↔ changelog

- **Added:** Antes de gravar, Gerar, Aprovar (rascunho editado à mão) e Exportar conferem em duas cópias da página se cada ajuste tem efeito; o que não tem é recusado com o motivo e continua na lista. (S12.2)
  - [`fb61920`](https://github.com/brunomaida/Layers/commit/fb61920986a592eb936998ae49d1ec06c6ca70e3) docs(S12.2): design the effect proof before writing
  - [`252b610`](https://github.com/brunomaida/Layers/commit/252b610eff354b4715c902e8dd6b4937cdf016e8) docs(S12.2): plan the effect proof
  - [`e74b44b`](https://github.com/brunomaida/Layers/commit/e74b44b2c63b535dc1f327974709643b412b4c1b) docs(S12.2): approve the plan
  - [`e70b3a3`](https://github.com/brunomaida/Layers/commit/e70b3a303738fc4b969100d76060f2cf1622b240) fix(S12.2): refuse to write over a file that cannot be read (S12.2 Task 1)
  - [`b51b266`](https://github.com/brunomaida/Layers/commit/b51b2663007b070df07f7a35dd8821b1b8289425) fix(S12.2): keep a deleted draft and an unread date from blocking the next step (S12.2 Task 1)
  - [`f3872bb`](https://github.com/brunomaida/Layers/commit/f3872bb8e2a14da422f1eb240ff2b7578158a8b0) feat(S12.2): judge the proof and settle the plan (S12.2 Task 2)
  - [`8b13971`](https://github.com/brunomaida/Layers/commit/8b13971e629163554ccd51f4c9e81bbcd382a23c) fix(S12.2): retry refused changes until none returns (S12.2 Task 2)
  - [`e6be155`](https://github.com/brunomaida/Layers/commit/e6be1553b1988ac8f05edd0b44627e820fead356) feat(S12.2): compare the preview with the patched file on two copies (S12.2 Task 3)
  - [`8a4a299`](https://github.com/brunomaida/Layers/commit/8a4a299881307b19796c8f69cc1465020b69fc09) feat(S12.2): refuse a change the file would not show (S12.2 Task 4)
  - [`06fc059`](https://github.com/brunomaida/Layers/commit/06fc0596a21720f34b8ed388d42d8bb990530a64) feat(S12.2): prove a hand-edited draft before it replaces the file (S12.2 Task 5)
  - [`6638cd5`](https://github.com/brunomaida/Layers/commit/6638cd572208f442d37ddb683d3fd3962ce208f9) fix(S12.2): keep the guard on a refused hand-edited draft (S12.2 Task 5)
  - [`3c05133`](https://github.com/brunomaida/Layers/commit/3c0513348f6b14900b461e5dd32a094e4115b13d) feat(S12.2): prove the stored changes of the other layouts (S12.2 Task 6)
  - [`92933c3`](https://github.com/brunomaida/Layers/commit/92933c3f0e0eb90e686b8095cef3e637f22dd5f4) feat(S12.2): prove before exporting (S12.2 Task 7)
  - [`e783801`](https://github.com/brunomaida/Layers/commit/e7838010a0a513e4a73a635465507fd2ea3db7a1) fix(S12.2): survive a closed modal, a reload and a deleted file while writing (S12.2 Task 8)
  - [`53a4bc0`](https://github.com/brunomaida/Layers/commit/53a4bc0d39150c09b006fb285d2ba2da1318ef6a) test(S12.2): interrupt the write at 50 points (S12.2 Task 8)
  - [`f5f01d1`](https://github.com/brunomaida/Layers/commit/f5f01d1b42365a0266857e97bafdb39af74af3ca) fix(S12.2): keep an edit made while the approval writes (S12.2 Task 8)
  - [`3a7c52a`](https://github.com/brunomaida/Layers/commit/3a7c52af0faf18dab00e253ee4f5c773a84ca7e8) docs(S12.2): document the effect proof (S12.2 Task 9)
  - [`6a7a7b1`](https://github.com/brunomaida/Layers/commit/6a7a7b18935e807f15d19809be7ea6ca5d38bb87) fix(S12.2): warn instead of refusing an authored link the mock does not match
  - [`75e1c86`](https://github.com/brunomaida/Layers/commit/75e1c86f9590353c957d51275dd3a0a025a42352) fix(S12.2): close the review leftovers of the effect proof
  - [`f6b6a2d`](https://github.com/brunomaida/Layers/commit/f6b6a2da27223c5a8816359b7e20eb849e9e0ee5) docs(S12.2): describe the authored link in the effect proof
  - [`921bb6b`](https://github.com/brunomaida/Layers/commit/921bb6b453d0dd89a0e7e0534610c6aaaa12b7f3) fix(S12.2): do not refuse an edit whose element left the rule
  - [`a4cd4e8`](https://github.com/brunomaida/Layers/commit/a4cd4e88bebd4ff9f98a63b712fc879912db128b) fix(S12.2): refuse what replaces the project while a write runs
  - [`09b771d`](https://github.com/brunomaida/Layers/commit/09b771dc5d91358fdb911dc355e9df8980d043b6) fix(S12.2): judge a link to a rule the browser drops, keep the reasons of a refused export
  - [`13f3355`](https://github.com/brunomaida/Layers/commit/13f3355deebdf47922deeeb86565e6bce62eba3f) test(S12.2): the proof perf cases assert what they measured
  - [`dfefb32`](https://github.com/brunomaida/Layers/commit/dfefb3246f4eb932096892692375731f66aee6ee) docs(S12.2): describe the write guard and measure the proof on the final code
  - [`1659c0e`](https://github.com/brunomaida/Layers/commit/1659c0e269e01f7c21810e3ba9ade5e15cb6503d) docs(S12.2): bring the write guard to the remaining limits
  - [`711beb2`](https://github.com/brunomaida/Layers/commit/711beb270d7123b4ad816a0d69b92d2d9109809b) fix(S12.2): give each approved file its own history copy
  - [`9c5e315`](https://github.com/brunomaida/Layers/commit/9c5e31525f16b97d7d0324245b381a922684a379) docs(S12.2): register the review leftovers in S12.13
- **Added:** O registro avisa elementos fora do ajuste que também mudam e o que não pôde ser conferido, como a edição de um mock desenhado à mão cuja regra não alcança o elemento.
  - [`6a7a7b1`](https://github.com/brunomaida/Layers/commit/6a7a7b18935e807f15d19809be7ea6ca5d38bb87) fix(S12.2): warn instead of refusing an authored link the mock does not match
- **Fixed:** Arquivo que não pode ser lido, ou apagado por fora, não é mais sobrescrito às cegas.
  - [`fb61920`](https://github.com/brunomaida/Layers/commit/fb61920986a592eb936998ae49d1ec06c6ca70e3) docs(S12.2): design the effect proof before writing
  - [`252b610`](https://github.com/brunomaida/Layers/commit/252b610eff354b4715c902e8dd6b4937cdf016e8) docs(S12.2): plan the effect proof
  - [`e74b44b`](https://github.com/brunomaida/Layers/commit/e74b44b2c63b535dc1f327974709643b412b4c1b) docs(S12.2): approve the plan
  - [`e70b3a3`](https://github.com/brunomaida/Layers/commit/e70b3a303738fc4b969100d76060f2cf1622b240) fix(S12.2): refuse to write over a file that cannot be read (S12.2 Task 1)
  - [`b51b266`](https://github.com/brunomaida/Layers/commit/b51b2663007b070df07f7a35dd8821b1b8289425) fix(S12.2): keep a deleted draft and an unread date from blocking the next step (S12.2 Task 1)
  - [`f3872bb`](https://github.com/brunomaida/Layers/commit/f3872bb8e2a14da422f1eb240ff2b7578158a8b0) feat(S12.2): judge the proof and settle the plan (S12.2 Task 2)
  - [`8b13971`](https://github.com/brunomaida/Layers/commit/8b13971e629163554ccd51f4c9e81bbcd382a23c) fix(S12.2): retry refused changes until none returns (S12.2 Task 2)
  - [`e6be155`](https://github.com/brunomaida/Layers/commit/e6be1553b1988ac8f05edd0b44627e820fead356) feat(S12.2): compare the preview with the patched file on two copies (S12.2 Task 3)
  - [`8a4a299`](https://github.com/brunomaida/Layers/commit/8a4a299881307b19796c8f69cc1465020b69fc09) feat(S12.2): refuse a change the file would not show (S12.2 Task 4)
  - [`06fc059`](https://github.com/brunomaida/Layers/commit/06fc0596a21720f34b8ed388d42d8bb990530a64) feat(S12.2): prove a hand-edited draft before it replaces the file (S12.2 Task 5)
  - [`6638cd5`](https://github.com/brunomaida/Layers/commit/6638cd572208f442d37ddb683d3fd3962ce208f9) fix(S12.2): keep the guard on a refused hand-edited draft (S12.2 Task 5)
  - [`3c05133`](https://github.com/brunomaida/Layers/commit/3c0513348f6b14900b461e5dd32a094e4115b13d) feat(S12.2): prove the stored changes of the other layouts (S12.2 Task 6)
  - [`92933c3`](https://github.com/brunomaida/Layers/commit/92933c3f0e0eb90e686b8095cef3e637f22dd5f4) feat(S12.2): prove before exporting (S12.2 Task 7)
  - [`e783801`](https://github.com/brunomaida/Layers/commit/e7838010a0a513e4a73a635465507fd2ea3db7a1) fix(S12.2): survive a closed modal, a reload and a deleted file while writing (S12.2 Task 8)
  - [`53a4bc0`](https://github.com/brunomaida/Layers/commit/53a4bc0d39150c09b006fb285d2ba2da1318ef6a) test(S12.2): interrupt the write at 50 points (S12.2 Task 8)
  - [`f5f01d1`](https://github.com/brunomaida/Layers/commit/f5f01d1b42365a0266857e97bafdb39af74af3ca) fix(S12.2): keep an edit made while the approval writes (S12.2 Task 8)
  - [`3a7c52a`](https://github.com/brunomaida/Layers/commit/3a7c52af0faf18dab00e253ee4f5c773a84ca7e8) docs(S12.2): document the effect proof (S12.2 Task 9)
  - [`6a7a7b1`](https://github.com/brunomaida/Layers/commit/6a7a7b18935e807f15d19809be7ea6ca5d38bb87) fix(S12.2): warn instead of refusing an authored link the mock does not match
  - [`75e1c86`](https://github.com/brunomaida/Layers/commit/75e1c86f9590353c957d51275dd3a0a025a42352) fix(S12.2): close the review leftovers of the effect proof
  - [`f6b6a2d`](https://github.com/brunomaida/Layers/commit/f6b6a2da27223c5a8816359b7e20eb849e9e0ee5) docs(S12.2): describe the authored link in the effect proof
  - [`921bb6b`](https://github.com/brunomaida/Layers/commit/921bb6b453d0dd89a0e7e0534610c6aaaa12b7f3) fix(S12.2): do not refuse an edit whose element left the rule
  - [`a4cd4e8`](https://github.com/brunomaida/Layers/commit/a4cd4e88bebd4ff9f98a63b712fc879912db128b) fix(S12.2): refuse what replaces the project while a write runs
  - [`09b771d`](https://github.com/brunomaida/Layers/commit/09b771dc5d91358fdb911dc355e9df8980d043b6) fix(S12.2): judge a link to a rule the browser drops, keep the reasons of a refused export
  - [`13f3355`](https://github.com/brunomaida/Layers/commit/13f3355deebdf47922deeeb86565e6bce62eba3f) test(S12.2): the proof perf cases assert what they measured
  - [`dfefb32`](https://github.com/brunomaida/Layers/commit/dfefb3246f4eb932096892692375731f66aee6ee) docs(S12.2): describe the write guard and measure the proof on the final code
  - [`1659c0e`](https://github.com/brunomaida/Layers/commit/1659c0e269e01f7c21810e3ba9ade5e15cb6503d) docs(S12.2): bring the write guard to the remaining limits
  - [`711beb2`](https://github.com/brunomaida/Layers/commit/711beb270d7123b4ad816a0d69b92d2d9109809b) fix(S12.2): give each approved file its own history copy
  - [`9c5e315`](https://github.com/brunomaida/Layers/commit/9c5e31525f16b97d7d0324245b381a922684a379) docs(S12.2): register the review leftovers in S12.13
- **Fixed:** Fechar o modal ou editar durante o Aprovar não quebra a tela nem perde a edição; recarregar, trocar de layout ou de projeto, Salvar e Reverter são recusados com aviso até a gravação terminar.
  - [`e783801`](https://github.com/brunomaida/Layers/commit/e7838010a0a513e4a73a635465507fd2ea3db7a1) fix(S12.2): survive a closed modal, a reload and a deleted file while writing (S12.2 Task 8)
  - [`75e1c86`](https://github.com/brunomaida/Layers/commit/75e1c86f9590353c957d51275dd3a0a025a42352) fix(S12.2): close the review leftovers of the effect proof
  - [`a4cd4e8`](https://github.com/brunomaida/Layers/commit/a4cd4e88bebd4ff9f98a63b712fc879912db128b) fix(S12.2): refuse what replaces the project while a write runs
- **Fixed:** Exportar e Salvar não substituem mais o diálogo um do outro nem param uma gravação em andamento.
  - [`75e1c86`](https://github.com/brunomaida/Layers/commit/75e1c86f9590353c957d51275dd3a0a025a42352) fix(S12.2): close the review leftovers of the effect proof
  - [`a4cd4e8`](https://github.com/brunomaida/Layers/commit/a4cd4e88bebd4ff9f98a63b712fc879912db128b) fix(S12.2): refuse what replaces the project while a write runs
- **Fixed:** Cada arquivo aprovado tem a sua cópia em `.design-history/`: nomes iguais em pastas diferentes, ou dois Aprovar no mesmo minuto, não se sobrescrevem mais.
  - [`fb61920`](https://github.com/brunomaida/Layers/commit/fb61920986a592eb936998ae49d1ec06c6ca70e3) docs(S12.2): design the effect proof before writing
  - [`a4cd4e8`](https://github.com/brunomaida/Layers/commit/a4cd4e88bebd4ff9f98a63b712fc879912db128b) fix(S12.2): refuse what replaces the project while a write runs
  - [`711beb2`](https://github.com/brunomaida/Layers/commit/711beb270d7123b4ad816a0d69b92d2d9109809b) fix(S12.2): give each approved file its own history copy
- **Perf:** measured — prova sem recusa, `plain-admin` (662 elementos): 1ª chamada 251 ms, mediana de 5 154 ms; repetido (1.976 elementos): 581 e 133 ms (orçamento 1.000 ms).
  - [`13f3355`](https://github.com/brunomaida/Layers/commit/13f3355deebdf47922deeeb86565e6bce62eba3f) test(S12.2): the proof perf cases assert what they measured
- **Perf:** measured — com 5 recusas, sem orçamento: 987 e 964 ms; 1.246 e 1.193 ms.
  - [`13f3355`](https://github.com/brunomaida/Layers/commit/13f3355deebdf47922deeeb86565e6bce62eba3f) test(S12.2): the proof perf cases assert what they measured

### Todos os commits

- [`fb61920`](https://github.com/brunomaida/Layers/commit/fb61920986a592eb936998ae49d1ec06c6ca70e3) docs(S12.2): design the effect proof before writing
- [`252b610`](https://github.com/brunomaida/Layers/commit/252b610eff354b4715c902e8dd6b4937cdf016e8) docs(S12.2): plan the effect proof
- [`e74b44b`](https://github.com/brunomaida/Layers/commit/e74b44b2c63b535dc1f327974709643b412b4c1b) docs(S12.2): approve the plan
- [`e70b3a3`](https://github.com/brunomaida/Layers/commit/e70b3a303738fc4b969100d76060f2cf1622b240) fix(S12.2): refuse to write over a file that cannot be read (S12.2 Task 1)
- [`b51b266`](https://github.com/brunomaida/Layers/commit/b51b2663007b070df07f7a35dd8821b1b8289425) fix(S12.2): keep a deleted draft and an unread date from blocking the next step (S12.2 Task 1)
- [`f3872bb`](https://github.com/brunomaida/Layers/commit/f3872bb8e2a14da422f1eb240ff2b7578158a8b0) feat(S12.2): judge the proof and settle the plan (S12.2 Task 2)
- [`8b13971`](https://github.com/brunomaida/Layers/commit/8b13971e629163554ccd51f4c9e81bbcd382a23c) fix(S12.2): retry refused changes until none returns (S12.2 Task 2)
- [`e6be155`](https://github.com/brunomaida/Layers/commit/e6be1553b1988ac8f05edd0b44627e820fead356) feat(S12.2): compare the preview with the patched file on two copies (S12.2 Task 3)
- [`8a4a299`](https://github.com/brunomaida/Layers/commit/8a4a299881307b19796c8f69cc1465020b69fc09) feat(S12.2): refuse a change the file would not show (S12.2 Task 4)
- [`06fc059`](https://github.com/brunomaida/Layers/commit/06fc0596a21720f34b8ed388d42d8bb990530a64) feat(S12.2): prove a hand-edited draft before it replaces the file (S12.2 Task 5)
- [`6638cd5`](https://github.com/brunomaida/Layers/commit/6638cd572208f442d37ddb683d3fd3962ce208f9) fix(S12.2): keep the guard on a refused hand-edited draft (S12.2 Task 5)
- [`3c05133`](https://github.com/brunomaida/Layers/commit/3c0513348f6b14900b461e5dd32a094e4115b13d) feat(S12.2): prove the stored changes of the other layouts (S12.2 Task 6)
- [`92933c3`](https://github.com/brunomaida/Layers/commit/92933c3f0e0eb90e686b8095cef3e637f22dd5f4) feat(S12.2): prove before exporting (S12.2 Task 7)
- [`e783801`](https://github.com/brunomaida/Layers/commit/e7838010a0a513e4a73a635465507fd2ea3db7a1) fix(S12.2): survive a closed modal, a reload and a deleted file while writing (S12.2 Task 8)
- [`53a4bc0`](https://github.com/brunomaida/Layers/commit/53a4bc0d39150c09b006fb285d2ba2da1318ef6a) test(S12.2): interrupt the write at 50 points (S12.2 Task 8)
- [`f5f01d1`](https://github.com/brunomaida/Layers/commit/f5f01d1b42365a0266857e97bafdb39af74af3ca) fix(S12.2): keep an edit made while the approval writes (S12.2 Task 8)
- [`3a7c52a`](https://github.com/brunomaida/Layers/commit/3a7c52af0faf18dab00e253ee4f5c773a84ca7e8) docs(S12.2): document the effect proof (S12.2 Task 9)
- [`6a7a7b1`](https://github.com/brunomaida/Layers/commit/6a7a7b18935e807f15d19809be7ea6ca5d38bb87) fix(S12.2): warn instead of refusing an authored link the mock does not match
- [`75e1c86`](https://github.com/brunomaida/Layers/commit/75e1c86f9590353c957d51275dd3a0a025a42352) fix(S12.2): close the review leftovers of the effect proof
- [`f6b6a2d`](https://github.com/brunomaida/Layers/commit/f6b6a2da27223c5a8816359b7e20eb849e9e0ee5) docs(S12.2): describe the authored link in the effect proof
- [`921bb6b`](https://github.com/brunomaida/Layers/commit/921bb6b453d0dd89a0e7e0534610c6aaaa12b7f3) fix(S12.2): do not refuse an edit whose element left the rule
- [`a4cd4e8`](https://github.com/brunomaida/Layers/commit/a4cd4e88bebd4ff9f98a63b712fc879912db128b) fix(S12.2): refuse what replaces the project while a write runs
- [`09b771d`](https://github.com/brunomaida/Layers/commit/09b771dc5d91358fdb911dc355e9df8980d043b6) fix(S12.2): judge a link to a rule the browser drops, keep the reasons of a refused export
- [`13f3355`](https://github.com/brunomaida/Layers/commit/13f3355deebdf47922deeeb86565e6bce62eba3f) test(S12.2): the proof perf cases assert what they measured
- [`dfefb32`](https://github.com/brunomaida/Layers/commit/dfefb3246f4eb932096892692375731f66aee6ee) docs(S12.2): describe the write guard and measure the proof on the final code
- [`1659c0e`](https://github.com/brunomaida/Layers/commit/1659c0e269e01f7c21810e3ba9ade5e15cb6503d) docs(S12.2): bring the write guard to the remaining limits
- [`711beb2`](https://github.com/brunomaida/Layers/commit/711beb270d7123b4ad816a0d69b92d2d9109809b) fix(S12.2): give each approved file its own history copy
- [`9c5e315`](https://github.com/brunomaida/Layers/commit/9c5e31525f16b97d7d0324245b381a922684a379) docs(S12.2): register the review leftovers in S12.13

## Pendências / próximas fases

### `[!DECISION]` não resolvidas na spec

- `rascunho-editado-a-mao`
- `gh-issue-gate`
- `phase-intake`

## Custo (tokens + tempo)

_Sem sessões Claude detectadas no range._
