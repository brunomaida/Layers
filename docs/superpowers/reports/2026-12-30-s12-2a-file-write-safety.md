# Implementation Report — s12-2a-file-write-safety

- **Branch:** `fix/261230-0-s12-2a-file-write-safety`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-30 10:34 → 2026-12-30 22:11
- **Status:** `final`
- **Gerado em:** 2026-12-30 22:11

## Resumo

Arquivo que não é UTF-8 é recusado antes de qualquer gravação, e o BOM se mantém no arquivo, no histórico, no Reverter e no Exportar. (S12.2a)

## Mudanças

### Added (14)

- `changelog.d/docs-261230-0-s12-16-real-body.md` (+9/-0, doc)
- `changelog.d/fix-261230-0-s12-14-import-filter.md` (+10/-0, doc)
- `changelog.d/fix-261230-0-s12-15-wrong-writes.md` (+12/-0, doc)
- `changelog.d/fix-261230-0-s12-2a-file-write-safety.md` (+27/-0, doc)
- `docs/superpowers/plans/2026-12-30-s12-16-real-body.md` (+277/-0, doc)
- `docs/superpowers/plans/2026-12-30-s12-2a-file-write-safety.md` (+172/-0, doc)
- `docs/superpowers/reports/2026-12-30-s12-14-import-filter.html` (+701/-0, doc)
- `docs/superpowers/reports/2026-12-30-s12-14-import-filter.md` (+88/-0, doc)
- `docs/superpowers/reports/2026-12-30-s12-15-wrong-writes.html` (+701/-0, doc)
- `docs/superpowers/reports/2026-12-30-s12-15-wrong-writes.md` (+106/-0, doc)
- `docs/superpowers/specs/2026-12-30-s12-16-real-body-design.md` (+178/-0, test)
- `e2e/import-filter.spec.js` (+37/-0, src)
- `e2e/write-bytes.spec.js` (+914/-0, src)
- `e2e/wrong-target.spec.js` (+195/-0, src)

### Changed (19)

- `README.md` (+8/-5, doc)
- `docs/ARCHITECTURE.md` (+72/-26, doc)
- `docs/LOCAL-SETUP.md` (+11/-0, doc)
- `docs/RELEASE-CHECKLIST.md` (+5/-4, doc)
- `docs/_index.md` (+11/-11, doc)
- `docs/architecture-decisions.md` (+5/-2, doc)
- `docs/layers-json.md` (+2/-2, doc)
- `docs/layers-requisitos.md` (+2/-1, doc)
- `docs/roadmap.config.json` (+5/-1, doc)
- `docs/roadmap.data.json` (+155/-18, doc)
- `docs/roadmap.md` (+5/-1, doc)
- `docs/shortcuts.md` (+4/-4, doc)
- `docs/superpowers/specs/2026-12-25-s12-1-origin-rule-design.md` (+53/-3, test)
- `e2e/apply-flow.spec.js` (+258/-1, src)
- `e2e/effect-proof.spec.js` (+28/-1, src)
- `e2e/write-faults.spec.js` (+7/-7, src)
- `index.html` (+270/-128, other)
- `lib/layers-core.js` (+27/-10, src)
- `test/layers-core.test.js` (+47/-0, test)

### Changelog fragment

**Fixed:**
- Arquivo que não é UTF-8 é recusado antes de qualquer gravação, e o BOM se mantém no arquivo, no histórico, no Reverter e no Exportar. (S12.2a)
- Um `.bak` ou `.tmp` do usuário não é mais sobrescrito: uma cópia nova vai para o primeiro `.bak-N` livre e o temporário é `<arquivo>.layers.tmp`. Aprovar e reverter em várias sessões não acumula cópias (`Reverter_EmVariasSessoes_NaoAcumulaBak`).
- A gravação fica na pasta em que começou e recusa o arquivo mudado por fora durante ela; "Gravar pedidos" grava um de cada vez.
- O Aprovar aprova só o que o plano listou; o que foi editado depois fica pendente.
- Com um diálogo aberto, a página atrás dele fica inerte; ao fechar, o foco volta, e o Esc fecha primeiro o diálogo.
- O Exportar recusa o projeto como destino, e o manifesto não lista o que foi recusado.
- Um rascunho salvo à mão durante o Aprovar, ou depois de fechar o diálogo no meio do Gerar, não é mais apagado; o Gerar seguinte guarda uma cópia antes de substituí-lo.
- Uma gravação que falha não deixa mais um arquivo novo vazio, nem no histórico nem em `layers-requests.md`.

**Perf:**
- estimated — o Aprovar lê cada rascunho mais uma vez antes de removê-lo; não medido.
- estimated — abrir ou fechar um diálogo refaz uma vez o estilo da página atrás dele (`inert`); o tempo não foi medido.
- estimated — com vários `.bak-N`, cada gravação que precisa de cópia lê os existentes até achar os mesmos bytes ou um nome livre; não medido.
- estimated — os bytes da última leitura de cada arquivo do projeto ficam em memória até a próxima carga; o consumo não foi medido.

## Arquivos tocados

### src (7)

- [`e2e/apply-flow.spec.js`](../../../e2e/apply-flow.spec.js) — M (+258/-1)
- [`e2e/effect-proof.spec.js`](../../../e2e/effect-proof.spec.js) — M (+28/-1)
- [`e2e/import-filter.spec.js`](../../../e2e/import-filter.spec.js) — A (+37/-0)
- [`e2e/write-bytes.spec.js`](../../../e2e/write-bytes.spec.js) — A (+914/-0)
- [`e2e/write-faults.spec.js`](../../../e2e/write-faults.spec.js) — M (+7/-7)
- [`e2e/wrong-target.spec.js`](../../../e2e/wrong-target.spec.js) — A (+195/-0)
- [`lib/layers-core.js`](../../../lib/layers-core.js) — M (+27/-10)

### test (3)

- [`docs/superpowers/specs/2026-12-25-s12-1-origin-rule-design.md`](../specs/2026-12-25-s12-1-origin-rule-design.md) — M (+53/-3)
- [`docs/superpowers/specs/2026-12-30-s12-16-real-body-design.md`](../specs/2026-12-30-s12-16-real-body-design.md) — A (+178/-0)
- [`test/layers-core.test.js`](../../../test/layers-core.test.js) — M (+47/-0)

### doc (22)

- [`README.md`](../../../README.md) — M (+8/-5)
- [`changelog.d/docs-261230-0-s12-16-real-body.md`](../../../changelog.d/docs-261230-0-s12-16-real-body.md) — A (+9/-0)
- [`changelog.d/fix-261230-0-s12-14-import-filter.md`](../../../changelog.d/fix-261230-0-s12-14-import-filter.md) — A (+10/-0)
- [`changelog.d/fix-261230-0-s12-15-wrong-writes.md`](../../../changelog.d/fix-261230-0-s12-15-wrong-writes.md) — A (+12/-0)
- [`changelog.d/fix-261230-0-s12-2a-file-write-safety.md`](../../../changelog.d/fix-261230-0-s12-2a-file-write-safety.md) — A (+27/-0)
- [`docs/ARCHITECTURE.md`](../../ARCHITECTURE.md) — M (+72/-26)
- [`docs/LOCAL-SETUP.md`](../../LOCAL-SETUP.md) — M (+11/-0)
- [`docs/RELEASE-CHECKLIST.md`](../../RELEASE-CHECKLIST.md) — M (+5/-4)
- [`docs/_index.md`](../../_index.md) — M (+11/-11)
- [`docs/architecture-decisions.md`](../../architecture-decisions.md) — M (+5/-2)
- [`docs/layers-json.md`](../../layers-json.md) — M (+2/-2)
- [`docs/layers-requisitos.md`](../../layers-requisitos.md) — M (+2/-1)
- [`docs/roadmap.config.json`](../../roadmap.config.json) — M (+5/-1)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+155/-18)
- [`docs/roadmap.md`](../../roadmap.md) — M (+5/-1)
- [`docs/shortcuts.md`](../../shortcuts.md) — M (+4/-4)
- [`docs/superpowers/plans/2026-12-30-s12-16-real-body.md`](../plans/2026-12-30-s12-16-real-body.md) — A (+277/-0)
- [`docs/superpowers/plans/2026-12-30-s12-2a-file-write-safety.md`](../plans/2026-12-30-s12-2a-file-write-safety.md) — A (+172/-0)
- [`docs/superpowers/reports/2026-12-30-s12-14-import-filter.html`](2026-12-30-s12-14-import-filter.html) — A (+701/-0)
- [`docs/superpowers/reports/2026-12-30-s12-14-import-filter.md`](2026-12-30-s12-14-import-filter.md) — A (+88/-0)
- [`docs/superpowers/reports/2026-12-30-s12-15-wrong-writes.html`](2026-12-30-s12-15-wrong-writes.html) — A (+701/-0)
- [`docs/superpowers/reports/2026-12-30-s12-15-wrong-writes.md`](2026-12-30-s12-15-wrong-writes.md) — A (+106/-0)

### other (1)

- [`index.html`](../../../index.html) — M (+270/-128)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`test/layers-core.test.js`](../../../test/layers-core.test.js)

## Commits ↔ changelog

- **Fixed:** Arquivo que não é UTF-8 é recusado antes de qualquer gravação, e o BOM se mantém no arquivo, no histórico, no Reverter e no Exportar. (S12.2a)
  - [`9d48d1a`](https://github.com/brunomaida/Layers/commit/9d48d1a15c4b50d2be64f4ba91f9ef65da9ad799) docs(S12.2a): reserve the leaf and plan the file write fixes
  - [`8d411f6`](https://github.com/brunomaida/Layers/commit/8d411f6b5b81a4ef59f15a63434bf2cd048cf192) docs(S12.2a): fix the plan after its review
  - [`198db6c`](https://github.com/brunomaida/Layers/commit/198db6ce180781eac855698ace2c950a9af38a0a) fix(S12.2a): keep every byte of the project files on write (S12.2a Task 1)
  - [`fc26a17`](https://github.com/brunomaida/Layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
  - [`9f862ab`](https://github.com/brunomaida/Layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them
  - [`adf13f2`](https://github.com/brunomaida/Layers/commit/adf13f2d3950f04db78da140325f59e07a44a377) docs(S12.14): close leaf S12.14
  - [`385fb3a`](https://github.com/brunomaida/Layers/commit/385fb3a765f58c05753462f75926f6628045bcc3) fix(S12.2a): skip a .bak only after this page made one (S12.2a Task 1)
  - [`12612a0`](https://github.com/brunomaida/Layers/commit/12612a0e175932236a5ab0ba17d61fb4736f6e56) docs(S12.2a): exported copies keep the byte order mark
  - [`3b08484`](https://github.com/brunomaida/Layers/commit/3b08484529ccad4728f9917688e4eeac41624ff1) fix(S12.14): tighten the import filter test and align docs
  - [`dcd00ca`](https://github.com/brunomaida/Layers/commit/dcd00cabddbbb19c465d5d58f7cd7bb6ae007867) Merge branch 'fix/261230-0-s12-14-import-filter' into develop
  - [`f57dbad`](https://github.com/brunomaida/Layers/commit/f57dbadadf6d3dab071f302965aedfe4244a00d1) docs(S12.15): register the wrong-target fixes leaf
  - [`ce6889a`](https://github.com/brunomaida/Layers/commit/ce6889a8f0664281af840dbac23583b12b133a2a) fix(S12.2a): keep a write in its folder and refuse a late outside change (S12.2a Task 1)
  - [`d5387f9`](https://github.com/brunomaida/Layers/commit/d5387f9d13d2ca8f0ec7a3f37741b98c25601832) fix(S12.15): write to the rule the browser applies and only to it
  - [`fcda9be`](https://github.com/brunomaida/Layers/commit/fcda9beb8a6f504a918b7e13ca1fbfa8333529ad) fix(S12.2a): one requests write at a time (S12.2a Task 1)
  - [`7925981`](https://github.com/brunomaida/Layers/commit/79259814768c11e05a1a39c7a287e1fc556cf35e) fix(S12.2a): approve only what the plan listed (S12.2a Task 2)
  - [`20d17b6`](https://github.com/brunomaida/Layers/commit/20d17b66d5eb3465228b8582ceffaa0242077e33) fix(S12.15): keep new rules out of inactive sheets and the saved session whole
  - [`ad63b09`](https://github.com/brunomaida/Layers/commit/ad63b0986237ba0d748c92ab25847ae8f580e9e1) docs(S12.15): close leaf S12.15
  - [`d95458b`](https://github.com/brunomaida/Layers/commit/d95458bd0d2b83a08aa8dab1039f811e1eeeab3b) Merge branch 'fix/261230-0-s12-15-wrong-writes' into develop
  - [`e79eff4`](https://github.com/brunomaida/Layers/commit/e79eff496ab2bdccc88309cc7d0227cb821ad919) fix(S12.2a): keep a moved edit pending and answer every refused request write (S12.2a Task 2)
  - [`6401dd7`](https://github.com/brunomaida/Layers/commit/6401dd713320517299c0695a99c5cbb3614987f9) fix(S12.2a): hold a written edit only when a late order shows (S12.2a Task 2)
  - [`e39e7d2`](https://github.com/brunomaida/Layers/commit/e39e7d2543b37f14b367b7d1f2dfabc4d1087b3f) docs(S12.16): register the real body leaf and draft its spec
  - [`25f3ec4`](https://github.com/brunomaida/Layers/commit/25f3ec4961066c1ec987cbfe9b9dbee50997a2d1) docs(S12.16): correct the fixture counts of the spike
  - [`c53d93d`](https://github.com/brunomaida/Layers/commit/c53d93dae1fac83641b8df6a1e25eb0b46606043) docs(S12.16): rewrite the design after the review and record the owner's answers
  - [`88e2910`](https://github.com/brunomaida/Layers/commit/88e29109bcb46e708bc34ffe85f42303006842c9) fix(S12.2a): refuse to export over the project (S12.2a Task 3)
  - [`f57157e`](https://github.com/brunomaida/Layers/commit/f57157efb7860d7a2f7fb7e466e9d21c6e0fea83) docs(S12.16): close the second review of the design
  - [`73aeb3d`](https://github.com/brunomaida/Layers/commit/73aeb3d952fdfbded5a02ae156fedeb179c1628d) fix(S12.2a): export only what was written and keep the project still while it writes (S12.2a Task 3)
  - [`232f1c6`](https://github.com/brunomaida/Layers/commit/232f1c63c9fdcfe43f798b2ed4aa76c37f52b1e3) fix(S12.2a): never let two exports write together (S12.2a Task 3)
  - [`53f5b0e`](https://github.com/brunomaida/Layers/commit/53f5b0e463c5556864c53de16e14ebd000221e76) docs(S12.16): plan the real body on the stage
  - [`50c91b9`](https://github.com/brunomaida/Layers/commit/50c91b9acf8699d2920ee709f08eb82e8b1fc3ea) docs(S12.16): close the review of the plan
  - [`38f65bd`](https://github.com/brunomaida/Layers/commit/38f65bd0cb0fa09825c880c7f37d228f68663d62) docs(S12.2a): file write safety and the re-review backlog (S12.2a Task 4)
  - [`dd9aa5f`](https://github.com/brunomaida/Layers/commit/dd9aa5f6e6f2c2b336c53db6c50dac0aac8855d5) docs(S12.16): approve the plan
  - [`baac04b`](https://github.com/brunomaida/Layers/commit/baac04bddf105c6cd35e5c7419cf85553f5628cf) Merge branch 'docs/261230-0-s12-16-real-body' into develop
  - [`d17929b`](https://github.com/brunomaida/Layers/commit/d17929b5413e4f6b4b514d9ef0e3a3a52c2a5d34) Merge remote-tracking branch 'origin/develop' into fix/261230-0-s12-2a-file-write-safety
  - [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
  - [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
  - [`a4edb21`](https://github.com/brunomaida/Layers/commit/a4edb213329ca9044cd4dafe444d39f949bf532d) fix(S12.2a): keep a draft saved by hand when its Gerar was closed
  - [`9743712`](https://github.com/brunomaida/Layers/commit/974371292c13e38f07ba6728d869413e902cdc20) fix(S12.2a): no .bak of a text that this page wrote over a copied one
  - [`1ef9191`](https://github.com/brunomaida/Layers/commit/1ef91919c958fc412e072d7710328855b7c96258) fix(S12.2a): leave no empty file after a failed write
  - [`2ede87c`](https://github.com/brunomaida/Layers/commit/2ede87c15d09d50c5988c61054c4d75c77b6c778) docs(S12.2a): close the review findings and recount the backlog
  - [`54a74f0`](https://github.com/brunomaida/Layers/commit/54a74f01e9a64d8a82e85ab67eb0a6148a75677b) docs(S12.2a): list the draft window among the writes that can lose text
  - [`9408e0e`](https://github.com/brunomaida/Layers/commit/9408e0e9397b3b30384fbc49fcda610a2b3f95fc) fix(S12.2a): check a file is still empty before each removal
  - [`5630bee`](https://github.com/brunomaida/Layers/commit/5630bee6b14bc35bcbacf9f87e2076188ba65546) docs(S12.2a): record the late repaint after a reorder as X5
- **Fixed:** Um `.bak` ou `.tmp` do usuário não é mais sobrescrito: uma cópia nova vai para o primeiro `.bak-N` livre e o temporário é `<arquivo>.layers.tmp`. Aprovar e reverter em várias sessões não acumula cópias (`Reverter_EmVariasSessoes_NaoAcumulaBak`).
  - [`385fb3a`](https://github.com/brunomaida/Layers/commit/385fb3a765f58c05753462f75926f6628045bcc3) fix(S12.2a): skip a .bak only after this page made one (S12.2a Task 1)
  - [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
  - [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
  - [`9743712`](https://github.com/brunomaida/Layers/commit/974371292c13e38f07ba6728d869413e902cdc20) fix(S12.2a): no .bak of a text that this page wrote over a copied one
- **Fixed:** A gravação fica na pasta em que começou e recusa o arquivo mudado por fora durante ela; "Gravar pedidos" grava um de cada vez.
  - [`9d48d1a`](https://github.com/brunomaida/Layers/commit/9d48d1a15c4b50d2be64f4ba91f9ef65da9ad799) docs(S12.2a): reserve the leaf and plan the file write fixes
  - [`8d411f6`](https://github.com/brunomaida/Layers/commit/8d411f6b5b81a4ef59f15a63434bf2cd048cf192) docs(S12.2a): fix the plan after its review
  - [`198db6c`](https://github.com/brunomaida/Layers/commit/198db6ce180781eac855698ace2c950a9af38a0a) fix(S12.2a): keep every byte of the project files on write (S12.2a Task 1)
  - [`fc26a17`](https://github.com/brunomaida/Layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
  - [`9f862ab`](https://github.com/brunomaida/Layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them
  - [`adf13f2`](https://github.com/brunomaida/Layers/commit/adf13f2d3950f04db78da140325f59e07a44a377) docs(S12.14): close leaf S12.14
  - [`b380373`](https://github.com/brunomaida/Layers/commit/b380373eaa76d836457de0626eecdf3a29a08cf5) chore: regenerate docs index and roadmap data
  - [`385fb3a`](https://github.com/brunomaida/Layers/commit/385fb3a765f58c05753462f75926f6628045bcc3) fix(S12.2a): skip a .bak only after this page made one (S12.2a Task 1)
  - [`12612a0`](https://github.com/brunomaida/Layers/commit/12612a0e175932236a5ab0ba17d61fb4736f6e56) docs(S12.2a): exported copies keep the byte order mark
  - [`3b08484`](https://github.com/brunomaida/Layers/commit/3b08484529ccad4728f9917688e4eeac41624ff1) fix(S12.14): tighten the import filter test and align docs
  - [`54e80cb`](https://github.com/brunomaida/Layers/commit/54e80cb1298cc13efe9d50a11dea25e9fd882901) chore: regenerate docs index and roadmap data
  - [`dcd00ca`](https://github.com/brunomaida/Layers/commit/dcd00cabddbbb19c465d5d58f7cd7bb6ae007867) Merge branch 'fix/261230-0-s12-14-import-filter' into develop
  - [`f57dbad`](https://github.com/brunomaida/Layers/commit/f57dbadadf6d3dab071f302965aedfe4244a00d1) docs(S12.15): register the wrong-target fixes leaf
  - [`ce6889a`](https://github.com/brunomaida/Layers/commit/ce6889a8f0664281af840dbac23583b12b133a2a) fix(S12.2a): keep a write in its folder and refuse a late outside change (S12.2a Task 1)
  - [`d5387f9`](https://github.com/brunomaida/Layers/commit/d5387f9d13d2ca8f0ec7a3f37741b98c25601832) fix(S12.15): write to the rule the browser applies and only to it
  - [`fcda9be`](https://github.com/brunomaida/Layers/commit/fcda9beb8a6f504a918b7e13ca1fbfa8333529ad) fix(S12.2a): one requests write at a time (S12.2a Task 1)
  - [`7925981`](https://github.com/brunomaida/Layers/commit/79259814768c11e05a1a39c7a287e1fc556cf35e) fix(S12.2a): approve only what the plan listed (S12.2a Task 2)
  - [`20d17b6`](https://github.com/brunomaida/Layers/commit/20d17b66d5eb3465228b8582ceffaa0242077e33) fix(S12.15): keep new rules out of inactive sheets and the saved session whole
  - [`ad63b09`](https://github.com/brunomaida/Layers/commit/ad63b0986237ba0d748c92ab25847ae8f580e9e1) docs(S12.15): close leaf S12.15
  - [`ebbefce`](https://github.com/brunomaida/Layers/commit/ebbefcefa010de14604a83cb07772dd20b127e22) chore: regenerate docs index and roadmap data
  - [`d95458b`](https://github.com/brunomaida/Layers/commit/d95458bd0d2b83a08aa8dab1039f811e1eeeab3b) Merge branch 'fix/261230-0-s12-15-wrong-writes' into develop
  - [`e79eff4`](https://github.com/brunomaida/Layers/commit/e79eff496ab2bdccc88309cc7d0227cb821ad919) fix(S12.2a): keep a moved edit pending and answer every refused request write (S12.2a Task 2)
  - [`6401dd7`](https://github.com/brunomaida/Layers/commit/6401dd713320517299c0695a99c5cbb3614987f9) fix(S12.2a): hold a written edit only when a late order shows (S12.2a Task 2)
  - [`e39e7d2`](https://github.com/brunomaida/Layers/commit/e39e7d2543b37f14b367b7d1f2dfabc4d1087b3f) docs(S12.16): register the real body leaf and draft its spec
  - [`25f3ec4`](https://github.com/brunomaida/Layers/commit/25f3ec4961066c1ec987cbfe9b9dbee50997a2d1) docs(S12.16): correct the fixture counts of the spike
  - [`c53d93d`](https://github.com/brunomaida/Layers/commit/c53d93dae1fac83641b8df6a1e25eb0b46606043) docs(S12.16): rewrite the design after the review and record the owner's answers
  - [`88e2910`](https://github.com/brunomaida/Layers/commit/88e29109bcb46e708bc34ffe85f42303006842c9) fix(S12.2a): refuse to export over the project (S12.2a Task 3)
  - [`f57157e`](https://github.com/brunomaida/Layers/commit/f57157efb7860d7a2f7fb7e466e9d21c6e0fea83) docs(S12.16): close the second review of the design
  - [`73aeb3d`](https://github.com/brunomaida/Layers/commit/73aeb3d952fdfbded5a02ae156fedeb179c1628d) fix(S12.2a): export only what was written and keep the project still while it writes (S12.2a Task 3)
  - [`232f1c6`](https://github.com/brunomaida/Layers/commit/232f1c63c9fdcfe43f798b2ed4aa76c37f52b1e3) fix(S12.2a): never let two exports write together (S12.2a Task 3)
  - [`53f5b0e`](https://github.com/brunomaida/Layers/commit/53f5b0e463c5556864c53de16e14ebd000221e76) docs(S12.16): plan the real body on the stage
  - [`f6948ec`](https://github.com/brunomaida/Layers/commit/f6948ecde0b558028407d44ade8c6d8d04c0e305) chore: regenerate docs index and roadmap data
  - [`50c91b9`](https://github.com/brunomaida/Layers/commit/50c91b9acf8699d2920ee709f08eb82e8b1fc3ea) docs(S12.16): close the review of the plan
  - [`38f65bd`](https://github.com/brunomaida/Layers/commit/38f65bd0cb0fa09825c880c7f37d228f68663d62) docs(S12.2a): file write safety and the re-review backlog (S12.2a Task 4)
  - [`dd9aa5f`](https://github.com/brunomaida/Layers/commit/dd9aa5f6e6f2c2b336c53db6c50dac0aac8855d5) docs(S12.16): approve the plan
  - [`baac04b`](https://github.com/brunomaida/Layers/commit/baac04bddf105c6cd35e5c7419cf85553f5628cf) Merge branch 'docs/261230-0-s12-16-real-body' into develop
  - [`d17929b`](https://github.com/brunomaida/Layers/commit/d17929b5413e4f6b4b514d9ef0e3a3a52c2a5d34) Merge remote-tracking branch 'origin/develop' into fix/261230-0-s12-2a-file-write-safety
  - [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
  - [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
  - [`a4edb21`](https://github.com/brunomaida/Layers/commit/a4edb213329ca9044cd4dafe444d39f949bf532d) fix(S12.2a): keep a draft saved by hand when its Gerar was closed
  - [`9743712`](https://github.com/brunomaida/Layers/commit/974371292c13e38f07ba6728d869413e902cdc20) fix(S12.2a): no .bak of a text that this page wrote over a copied one
  - [`1ef9191`](https://github.com/brunomaida/Layers/commit/1ef91919c958fc412e072d7710328855b7c96258) fix(S12.2a): leave no empty file after a failed write
  - [`2ede87c`](https://github.com/brunomaida/Layers/commit/2ede87c15d09d50c5988c61054c4d75c77b6c778) docs(S12.2a): close the review findings and recount the backlog
  - [`54a74f0`](https://github.com/brunomaida/Layers/commit/54a74f01e9a64d8a82e85ab67eb0a6148a75677b) docs(S12.2a): list the draft window among the writes that can lose text
  - [`9408e0e`](https://github.com/brunomaida/Layers/commit/9408e0e9397b3b30384fbc49fcda610a2b3f95fc) fix(S12.2a): check a file is still empty before each removal
  - [`5630bee`](https://github.com/brunomaida/Layers/commit/5630bee6b14bc35bcbacf9f87e2076188ba65546) docs(S12.2a): record the late repaint after a reorder as X5
- **Fixed:** O Aprovar aprova só o que o plano listou; o que foi editado depois fica pendente.
  - [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
  - [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
- **Fixed:** Com um diálogo aberto, a página atrás dele fica inerte; ao fechar, o foco volta, e o Esc fecha primeiro o diálogo.
  - [`9d48d1a`](https://github.com/brunomaida/Layers/commit/9d48d1a15c4b50d2be64f4ba91f9ef65da9ad799) docs(S12.2a): reserve the leaf and plan the file write fixes
  - [`8d411f6`](https://github.com/brunomaida/Layers/commit/8d411f6b5b81a4ef59f15a63434bf2cd048cf192) docs(S12.2a): fix the plan after its review
  - [`198db6c`](https://github.com/brunomaida/Layers/commit/198db6ce180781eac855698ace2c950a9af38a0a) fix(S12.2a): keep every byte of the project files on write (S12.2a Task 1)
  - [`fc26a17`](https://github.com/brunomaida/Layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
  - [`9f862ab`](https://github.com/brunomaida/Layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them
  - [`adf13f2`](https://github.com/brunomaida/Layers/commit/adf13f2d3950f04db78da140325f59e07a44a377) docs(S12.14): close leaf S12.14
  - [`b380373`](https://github.com/brunomaida/Layers/commit/b380373eaa76d836457de0626eecdf3a29a08cf5) chore: regenerate docs index and roadmap data
  - [`385fb3a`](https://github.com/brunomaida/Layers/commit/385fb3a765f58c05753462f75926f6628045bcc3) fix(S12.2a): skip a .bak only after this page made one (S12.2a Task 1)
  - [`12612a0`](https://github.com/brunomaida/Layers/commit/12612a0e175932236a5ab0ba17d61fb4736f6e56) docs(S12.2a): exported copies keep the byte order mark
  - [`3b08484`](https://github.com/brunomaida/Layers/commit/3b08484529ccad4728f9917688e4eeac41624ff1) fix(S12.14): tighten the import filter test and align docs
  - [`54e80cb`](https://github.com/brunomaida/Layers/commit/54e80cb1298cc13efe9d50a11dea25e9fd882901) chore: regenerate docs index and roadmap data
  - [`dcd00ca`](https://github.com/brunomaida/Layers/commit/dcd00cabddbbb19c465d5d58f7cd7bb6ae007867) Merge branch 'fix/261230-0-s12-14-import-filter' into develop
  - [`f57dbad`](https://github.com/brunomaida/Layers/commit/f57dbadadf6d3dab071f302965aedfe4244a00d1) docs(S12.15): register the wrong-target fixes leaf
  - [`ce6889a`](https://github.com/brunomaida/Layers/commit/ce6889a8f0664281af840dbac23583b12b133a2a) fix(S12.2a): keep a write in its folder and refuse a late outside change (S12.2a Task 1)
  - [`d5387f9`](https://github.com/brunomaida/Layers/commit/d5387f9d13d2ca8f0ec7a3f37741b98c25601832) fix(S12.15): write to the rule the browser applies and only to it
  - [`fcda9be`](https://github.com/brunomaida/Layers/commit/fcda9beb8a6f504a918b7e13ca1fbfa8333529ad) fix(S12.2a): one requests write at a time (S12.2a Task 1)
  - [`7925981`](https://github.com/brunomaida/Layers/commit/79259814768c11e05a1a39c7a287e1fc556cf35e) fix(S12.2a): approve only what the plan listed (S12.2a Task 2)
  - [`20d17b6`](https://github.com/brunomaida/Layers/commit/20d17b66d5eb3465228b8582ceffaa0242077e33) fix(S12.15): keep new rules out of inactive sheets and the saved session whole
  - [`ad63b09`](https://github.com/brunomaida/Layers/commit/ad63b0986237ba0d748c92ab25847ae8f580e9e1) docs(S12.15): close leaf S12.15
  - [`ebbefce`](https://github.com/brunomaida/Layers/commit/ebbefcefa010de14604a83cb07772dd20b127e22) chore: regenerate docs index and roadmap data
  - [`d95458b`](https://github.com/brunomaida/Layers/commit/d95458bd0d2b83a08aa8dab1039f811e1eeeab3b) Merge branch 'fix/261230-0-s12-15-wrong-writes' into develop
  - [`e79eff4`](https://github.com/brunomaida/Layers/commit/e79eff496ab2bdccc88309cc7d0227cb821ad919) fix(S12.2a): keep a moved edit pending and answer every refused request write (S12.2a Task 2)
  - [`6401dd7`](https://github.com/brunomaida/Layers/commit/6401dd713320517299c0695a99c5cbb3614987f9) fix(S12.2a): hold a written edit only when a late order shows (S12.2a Task 2)
  - [`e39e7d2`](https://github.com/brunomaida/Layers/commit/e39e7d2543b37f14b367b7d1f2dfabc4d1087b3f) docs(S12.16): register the real body leaf and draft its spec
  - [`25f3ec4`](https://github.com/brunomaida/Layers/commit/25f3ec4961066c1ec987cbfe9b9dbee50997a2d1) docs(S12.16): correct the fixture counts of the spike
  - [`c53d93d`](https://github.com/brunomaida/Layers/commit/c53d93dae1fac83641b8df6a1e25eb0b46606043) docs(S12.16): rewrite the design after the review and record the owner's answers
  - [`88e2910`](https://github.com/brunomaida/Layers/commit/88e29109bcb46e708bc34ffe85f42303006842c9) fix(S12.2a): refuse to export over the project (S12.2a Task 3)
  - [`f57157e`](https://github.com/brunomaida/Layers/commit/f57157efb7860d7a2f7fb7e466e9d21c6e0fea83) docs(S12.16): close the second review of the design
  - [`73aeb3d`](https://github.com/brunomaida/Layers/commit/73aeb3d952fdfbded5a02ae156fedeb179c1628d) fix(S12.2a): export only what was written and keep the project still while it writes (S12.2a Task 3)
  - [`232f1c6`](https://github.com/brunomaida/Layers/commit/232f1c63c9fdcfe43f798b2ed4aa76c37f52b1e3) fix(S12.2a): never let two exports write together (S12.2a Task 3)
  - [`53f5b0e`](https://github.com/brunomaida/Layers/commit/53f5b0e463c5556864c53de16e14ebd000221e76) docs(S12.16): plan the real body on the stage
  - [`f6948ec`](https://github.com/brunomaida/Layers/commit/f6948ecde0b558028407d44ade8c6d8d04c0e305) chore: regenerate docs index and roadmap data
  - [`50c91b9`](https://github.com/brunomaida/Layers/commit/50c91b9acf8699d2920ee709f08eb82e8b1fc3ea) docs(S12.16): close the review of the plan
  - [`38f65bd`](https://github.com/brunomaida/Layers/commit/38f65bd0cb0fa09825c880c7f37d228f68663d62) docs(S12.2a): file write safety and the re-review backlog (S12.2a Task 4)
  - [`dd9aa5f`](https://github.com/brunomaida/Layers/commit/dd9aa5f6e6f2c2b336c53db6c50dac0aac8855d5) docs(S12.16): approve the plan
  - [`baac04b`](https://github.com/brunomaida/Layers/commit/baac04bddf105c6cd35e5c7419cf85553f5628cf) Merge branch 'docs/261230-0-s12-16-real-body' into develop
  - [`d17929b`](https://github.com/brunomaida/Layers/commit/d17929b5413e4f6b4b514d9ef0e3a3a52c2a5d34) Merge remote-tracking branch 'origin/develop' into fix/261230-0-s12-2a-file-write-safety
  - [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
  - [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
  - [`a4edb21`](https://github.com/brunomaida/Layers/commit/a4edb213329ca9044cd4dafe444d39f949bf532d) fix(S12.2a): keep a draft saved by hand when its Gerar was closed
  - [`9743712`](https://github.com/brunomaida/Layers/commit/974371292c13e38f07ba6728d869413e902cdc20) fix(S12.2a): no .bak of a text that this page wrote over a copied one
  - [`1ef9191`](https://github.com/brunomaida/Layers/commit/1ef91919c958fc412e072d7710328855b7c96258) fix(S12.2a): leave no empty file after a failed write
  - [`2ede87c`](https://github.com/brunomaida/Layers/commit/2ede87c15d09d50c5988c61054c4d75c77b6c778) docs(S12.2a): close the review findings and recount the backlog
  - [`54a74f0`](https://github.com/brunomaida/Layers/commit/54a74f01e9a64d8a82e85ab67eb0a6148a75677b) docs(S12.2a): list the draft window among the writes that can lose text
  - [`9408e0e`](https://github.com/brunomaida/Layers/commit/9408e0e9397b3b30384fbc49fcda610a2b3f95fc) fix(S12.2a): check a file is still empty before each removal
  - [`5630bee`](https://github.com/brunomaida/Layers/commit/5630bee6b14bc35bcbacf9f87e2076188ba65546) docs(S12.2a): record the late repaint after a reorder as X5
- **Fixed:** O Exportar recusa o projeto como destino, e o manifesto não lista o que foi recusado.
  - [`9d48d1a`](https://github.com/brunomaida/Layers/commit/9d48d1a15c4b50d2be64f4ba91f9ef65da9ad799) docs(S12.2a): reserve the leaf and plan the file write fixes
  - [`8d411f6`](https://github.com/brunomaida/Layers/commit/8d411f6b5b81a4ef59f15a63434bf2cd048cf192) docs(S12.2a): fix the plan after its review
  - [`198db6c`](https://github.com/brunomaida/Layers/commit/198db6ce180781eac855698ace2c950a9af38a0a) fix(S12.2a): keep every byte of the project files on write (S12.2a Task 1)
  - [`fc26a17`](https://github.com/brunomaida/Layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
  - [`9f862ab`](https://github.com/brunomaida/Layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them
  - [`adf13f2`](https://github.com/brunomaida/Layers/commit/adf13f2d3950f04db78da140325f59e07a44a377) docs(S12.14): close leaf S12.14
  - [`b380373`](https://github.com/brunomaida/Layers/commit/b380373eaa76d836457de0626eecdf3a29a08cf5) chore: regenerate docs index and roadmap data
  - [`385fb3a`](https://github.com/brunomaida/Layers/commit/385fb3a765f58c05753462f75926f6628045bcc3) fix(S12.2a): skip a .bak only after this page made one (S12.2a Task 1)
  - [`12612a0`](https://github.com/brunomaida/Layers/commit/12612a0e175932236a5ab0ba17d61fb4736f6e56) docs(S12.2a): exported copies keep the byte order mark
  - [`3b08484`](https://github.com/brunomaida/Layers/commit/3b08484529ccad4728f9917688e4eeac41624ff1) fix(S12.14): tighten the import filter test and align docs
  - [`54e80cb`](https://github.com/brunomaida/Layers/commit/54e80cb1298cc13efe9d50a11dea25e9fd882901) chore: regenerate docs index and roadmap data
  - [`dcd00ca`](https://github.com/brunomaida/Layers/commit/dcd00cabddbbb19c465d5d58f7cd7bb6ae007867) Merge branch 'fix/261230-0-s12-14-import-filter' into develop
  - [`f57dbad`](https://github.com/brunomaida/Layers/commit/f57dbadadf6d3dab071f302965aedfe4244a00d1) docs(S12.15): register the wrong-target fixes leaf
  - [`ce6889a`](https://github.com/brunomaida/Layers/commit/ce6889a8f0664281af840dbac23583b12b133a2a) fix(S12.2a): keep a write in its folder and refuse a late outside change (S12.2a Task 1)
  - [`d5387f9`](https://github.com/brunomaida/Layers/commit/d5387f9d13d2ca8f0ec7a3f37741b98c25601832) fix(S12.15): write to the rule the browser applies and only to it
  - [`fcda9be`](https://github.com/brunomaida/Layers/commit/fcda9beb8a6f504a918b7e13ca1fbfa8333529ad) fix(S12.2a): one requests write at a time (S12.2a Task 1)
  - [`7925981`](https://github.com/brunomaida/Layers/commit/79259814768c11e05a1a39c7a287e1fc556cf35e) fix(S12.2a): approve only what the plan listed (S12.2a Task 2)
  - [`20d17b6`](https://github.com/brunomaida/Layers/commit/20d17b66d5eb3465228b8582ceffaa0242077e33) fix(S12.15): keep new rules out of inactive sheets and the saved session whole
  - [`ad63b09`](https://github.com/brunomaida/Layers/commit/ad63b0986237ba0d748c92ab25847ae8f580e9e1) docs(S12.15): close leaf S12.15
  - [`ebbefce`](https://github.com/brunomaida/Layers/commit/ebbefcefa010de14604a83cb07772dd20b127e22) chore: regenerate docs index and roadmap data
  - [`d95458b`](https://github.com/brunomaida/Layers/commit/d95458bd0d2b83a08aa8dab1039f811e1eeeab3b) Merge branch 'fix/261230-0-s12-15-wrong-writes' into develop
  - [`e79eff4`](https://github.com/brunomaida/Layers/commit/e79eff496ab2bdccc88309cc7d0227cb821ad919) fix(S12.2a): keep a moved edit pending and answer every refused request write (S12.2a Task 2)
  - [`6401dd7`](https://github.com/brunomaida/Layers/commit/6401dd713320517299c0695a99c5cbb3614987f9) fix(S12.2a): hold a written edit only when a late order shows (S12.2a Task 2)
  - [`e39e7d2`](https://github.com/brunomaida/Layers/commit/e39e7d2543b37f14b367b7d1f2dfabc4d1087b3f) docs(S12.16): register the real body leaf and draft its spec
  - [`25f3ec4`](https://github.com/brunomaida/Layers/commit/25f3ec4961066c1ec987cbfe9b9dbee50997a2d1) docs(S12.16): correct the fixture counts of the spike
  - [`c53d93d`](https://github.com/brunomaida/Layers/commit/c53d93dae1fac83641b8df6a1e25eb0b46606043) docs(S12.16): rewrite the design after the review and record the owner's answers
  - [`88e2910`](https://github.com/brunomaida/Layers/commit/88e29109bcb46e708bc34ffe85f42303006842c9) fix(S12.2a): refuse to export over the project (S12.2a Task 3)
  - [`f57157e`](https://github.com/brunomaida/Layers/commit/f57157efb7860d7a2f7fb7e466e9d21c6e0fea83) docs(S12.16): close the second review of the design
  - [`73aeb3d`](https://github.com/brunomaida/Layers/commit/73aeb3d952fdfbded5a02ae156fedeb179c1628d) fix(S12.2a): export only what was written and keep the project still while it writes (S12.2a Task 3)
  - [`232f1c6`](https://github.com/brunomaida/Layers/commit/232f1c63c9fdcfe43f798b2ed4aa76c37f52b1e3) fix(S12.2a): never let two exports write together (S12.2a Task 3)
  - [`53f5b0e`](https://github.com/brunomaida/Layers/commit/53f5b0e463c5556864c53de16e14ebd000221e76) docs(S12.16): plan the real body on the stage
  - [`f6948ec`](https://github.com/brunomaida/Layers/commit/f6948ecde0b558028407d44ade8c6d8d04c0e305) chore: regenerate docs index and roadmap data
  - [`50c91b9`](https://github.com/brunomaida/Layers/commit/50c91b9acf8699d2920ee709f08eb82e8b1fc3ea) docs(S12.16): close the review of the plan
  - [`38f65bd`](https://github.com/brunomaida/Layers/commit/38f65bd0cb0fa09825c880c7f37d228f68663d62) docs(S12.2a): file write safety and the re-review backlog (S12.2a Task 4)
  - [`dd9aa5f`](https://github.com/brunomaida/Layers/commit/dd9aa5f6e6f2c2b336c53db6c50dac0aac8855d5) docs(S12.16): approve the plan
  - [`baac04b`](https://github.com/brunomaida/Layers/commit/baac04bddf105c6cd35e5c7419cf85553f5628cf) Merge branch 'docs/261230-0-s12-16-real-body' into develop
  - [`d17929b`](https://github.com/brunomaida/Layers/commit/d17929b5413e4f6b4b514d9ef0e3a3a52c2a5d34) Merge remote-tracking branch 'origin/develop' into fix/261230-0-s12-2a-file-write-safety
  - [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
  - [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
  - [`a4edb21`](https://github.com/brunomaida/Layers/commit/a4edb213329ca9044cd4dafe444d39f949bf532d) fix(S12.2a): keep a draft saved by hand when its Gerar was closed
  - [`9743712`](https://github.com/brunomaida/Layers/commit/974371292c13e38f07ba6728d869413e902cdc20) fix(S12.2a): no .bak of a text that this page wrote over a copied one
  - [`1ef9191`](https://github.com/brunomaida/Layers/commit/1ef91919c958fc412e072d7710328855b7c96258) fix(S12.2a): leave no empty file after a failed write
  - [`2ede87c`](https://github.com/brunomaida/Layers/commit/2ede87c15d09d50c5988c61054c4d75c77b6c778) docs(S12.2a): close the review findings and recount the backlog
  - [`54a74f0`](https://github.com/brunomaida/Layers/commit/54a74f01e9a64d8a82e85ab67eb0a6148a75677b) docs(S12.2a): list the draft window among the writes that can lose text
  - [`9408e0e`](https://github.com/brunomaida/Layers/commit/9408e0e9397b3b30384fbc49fcda610a2b3f95fc) fix(S12.2a): check a file is still empty before each removal
  - [`5630bee`](https://github.com/brunomaida/Layers/commit/5630bee6b14bc35bcbacf9f87e2076188ba65546) docs(S12.2a): record the late repaint after a reorder as X5
- **Fixed:** Um rascunho salvo à mão durante o Aprovar, ou depois de fechar o diálogo no meio do Gerar, não é mais apagado; o Gerar seguinte guarda uma cópia antes de substituí-lo.
  - [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
  - [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
  - [`a4edb21`](https://github.com/brunomaida/Layers/commit/a4edb213329ca9044cd4dafe444d39f949bf532d) fix(S12.2a): keep a draft saved by hand when its Gerar was closed
- **Fixed:** Uma gravação que falha não deixa mais um arquivo novo vazio, nem no histórico nem em `layers-requests.md`.
  - [`fcda9be`](https://github.com/brunomaida/Layers/commit/fcda9beb8a6f504a918b7e13ca1fbfa8333529ad) fix(S12.2a): one requests write at a time (S12.2a Task 1)
- **Perf:** estimated — o Aprovar lê cada rascunho mais uma vez antes de removê-lo; não medido.
  - [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
  - [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
- **Perf:** estimated — abrir ou fechar um diálogo refaz uma vez o estilo da página atrás dele (`inert`); o tempo não foi medido.
  - [`9d48d1a`](https://github.com/brunomaida/Layers/commit/9d48d1a15c4b50d2be64f4ba91f9ef65da9ad799) docs(S12.2a): reserve the leaf and plan the file write fixes
  - [`8d411f6`](https://github.com/brunomaida/Layers/commit/8d411f6b5b81a4ef59f15a63434bf2cd048cf192) docs(S12.2a): fix the plan after its review
  - [`198db6c`](https://github.com/brunomaida/Layers/commit/198db6ce180781eac855698ace2c950a9af38a0a) fix(S12.2a): keep every byte of the project files on write (S12.2a Task 1)
  - [`fc26a17`](https://github.com/brunomaida/Layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
  - [`9f862ab`](https://github.com/brunomaida/Layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them
  - [`adf13f2`](https://github.com/brunomaida/Layers/commit/adf13f2d3950f04db78da140325f59e07a44a377) docs(S12.14): close leaf S12.14
  - [`b380373`](https://github.com/brunomaida/Layers/commit/b380373eaa76d836457de0626eecdf3a29a08cf5) chore: regenerate docs index and roadmap data
  - [`385fb3a`](https://github.com/brunomaida/Layers/commit/385fb3a765f58c05753462f75926f6628045bcc3) fix(S12.2a): skip a .bak only after this page made one (S12.2a Task 1)
  - [`12612a0`](https://github.com/brunomaida/Layers/commit/12612a0e175932236a5ab0ba17d61fb4736f6e56) docs(S12.2a): exported copies keep the byte order mark
  - [`3b08484`](https://github.com/brunomaida/Layers/commit/3b08484529ccad4728f9917688e4eeac41624ff1) fix(S12.14): tighten the import filter test and align docs
  - [`54e80cb`](https://github.com/brunomaida/Layers/commit/54e80cb1298cc13efe9d50a11dea25e9fd882901) chore: regenerate docs index and roadmap data
  - [`dcd00ca`](https://github.com/brunomaida/Layers/commit/dcd00cabddbbb19c465d5d58f7cd7bb6ae007867) Merge branch 'fix/261230-0-s12-14-import-filter' into develop
  - [`f57dbad`](https://github.com/brunomaida/Layers/commit/f57dbadadf6d3dab071f302965aedfe4244a00d1) docs(S12.15): register the wrong-target fixes leaf
  - [`ce6889a`](https://github.com/brunomaida/Layers/commit/ce6889a8f0664281af840dbac23583b12b133a2a) fix(S12.2a): keep a write in its folder and refuse a late outside change (S12.2a Task 1)
  - [`d5387f9`](https://github.com/brunomaida/Layers/commit/d5387f9d13d2ca8f0ec7a3f37741b98c25601832) fix(S12.15): write to the rule the browser applies and only to it
  - [`fcda9be`](https://github.com/brunomaida/Layers/commit/fcda9beb8a6f504a918b7e13ca1fbfa8333529ad) fix(S12.2a): one requests write at a time (S12.2a Task 1)
  - [`7925981`](https://github.com/brunomaida/Layers/commit/79259814768c11e05a1a39c7a287e1fc556cf35e) fix(S12.2a): approve only what the plan listed (S12.2a Task 2)
  - [`20d17b6`](https://github.com/brunomaida/Layers/commit/20d17b66d5eb3465228b8582ceffaa0242077e33) fix(S12.15): keep new rules out of inactive sheets and the saved session whole
  - [`ad63b09`](https://github.com/brunomaida/Layers/commit/ad63b0986237ba0d748c92ab25847ae8f580e9e1) docs(S12.15): close leaf S12.15
  - [`ebbefce`](https://github.com/brunomaida/Layers/commit/ebbefcefa010de14604a83cb07772dd20b127e22) chore: regenerate docs index and roadmap data
  - [`d95458b`](https://github.com/brunomaida/Layers/commit/d95458bd0d2b83a08aa8dab1039f811e1eeeab3b) Merge branch 'fix/261230-0-s12-15-wrong-writes' into develop
  - [`e79eff4`](https://github.com/brunomaida/Layers/commit/e79eff496ab2bdccc88309cc7d0227cb821ad919) fix(S12.2a): keep a moved edit pending and answer every refused request write (S12.2a Task 2)
  - [`6401dd7`](https://github.com/brunomaida/Layers/commit/6401dd713320517299c0695a99c5cbb3614987f9) fix(S12.2a): hold a written edit only when a late order shows (S12.2a Task 2)
  - [`e39e7d2`](https://github.com/brunomaida/Layers/commit/e39e7d2543b37f14b367b7d1f2dfabc4d1087b3f) docs(S12.16): register the real body leaf and draft its spec
  - [`25f3ec4`](https://github.com/brunomaida/Layers/commit/25f3ec4961066c1ec987cbfe9b9dbee50997a2d1) docs(S12.16): correct the fixture counts of the spike
  - [`c53d93d`](https://github.com/brunomaida/Layers/commit/c53d93dae1fac83641b8df6a1e25eb0b46606043) docs(S12.16): rewrite the design after the review and record the owner's answers
  - [`88e2910`](https://github.com/brunomaida/Layers/commit/88e29109bcb46e708bc34ffe85f42303006842c9) fix(S12.2a): refuse to export over the project (S12.2a Task 3)
  - [`f57157e`](https://github.com/brunomaida/Layers/commit/f57157efb7860d7a2f7fb7e466e9d21c6e0fea83) docs(S12.16): close the second review of the design
  - [`73aeb3d`](https://github.com/brunomaida/Layers/commit/73aeb3d952fdfbded5a02ae156fedeb179c1628d) fix(S12.2a): export only what was written and keep the project still while it writes (S12.2a Task 3)
  - [`232f1c6`](https://github.com/brunomaida/Layers/commit/232f1c63c9fdcfe43f798b2ed4aa76c37f52b1e3) fix(S12.2a): never let two exports write together (S12.2a Task 3)
  - [`53f5b0e`](https://github.com/brunomaida/Layers/commit/53f5b0e463c5556864c53de16e14ebd000221e76) docs(S12.16): plan the real body on the stage
  - [`f6948ec`](https://github.com/brunomaida/Layers/commit/f6948ecde0b558028407d44ade8c6d8d04c0e305) chore: regenerate docs index and roadmap data
  - [`50c91b9`](https://github.com/brunomaida/Layers/commit/50c91b9acf8699d2920ee709f08eb82e8b1fc3ea) docs(S12.16): close the review of the plan
  - [`38f65bd`](https://github.com/brunomaida/Layers/commit/38f65bd0cb0fa09825c880c7f37d228f68663d62) docs(S12.2a): file write safety and the re-review backlog (S12.2a Task 4)
  - [`dd9aa5f`](https://github.com/brunomaida/Layers/commit/dd9aa5f6e6f2c2b336c53db6c50dac0aac8855d5) docs(S12.16): approve the plan
  - [`baac04b`](https://github.com/brunomaida/Layers/commit/baac04bddf105c6cd35e5c7419cf85553f5628cf) Merge branch 'docs/261230-0-s12-16-real-body' into develop
  - [`d17929b`](https://github.com/brunomaida/Layers/commit/d17929b5413e4f6b4b514d9ef0e3a3a52c2a5d34) Merge remote-tracking branch 'origin/develop' into fix/261230-0-s12-2a-file-write-safety
  - [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
  - [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
  - [`a4edb21`](https://github.com/brunomaida/Layers/commit/a4edb213329ca9044cd4dafe444d39f949bf532d) fix(S12.2a): keep a draft saved by hand when its Gerar was closed
  - [`9743712`](https://github.com/brunomaida/Layers/commit/974371292c13e38f07ba6728d869413e902cdc20) fix(S12.2a): no .bak of a text that this page wrote over a copied one
  - [`1ef9191`](https://github.com/brunomaida/Layers/commit/1ef91919c958fc412e072d7710328855b7c96258) fix(S12.2a): leave no empty file after a failed write
  - [`2ede87c`](https://github.com/brunomaida/Layers/commit/2ede87c15d09d50c5988c61054c4d75c77b6c778) docs(S12.2a): close the review findings and recount the backlog
  - [`54a74f0`](https://github.com/brunomaida/Layers/commit/54a74f01e9a64d8a82e85ab67eb0a6148a75677b) docs(S12.2a): list the draft window among the writes that can lose text
  - [`9408e0e`](https://github.com/brunomaida/Layers/commit/9408e0e9397b3b30384fbc49fcda610a2b3f95fc) fix(S12.2a): check a file is still empty before each removal
  - [`5630bee`](https://github.com/brunomaida/Layers/commit/5630bee6b14bc35bcbacf9f87e2076188ba65546) docs(S12.2a): record the late repaint after a reorder as X5
- **Perf:** estimated — com vários `.bak-N`, cada gravação que precisa de cópia lê os existentes até achar os mesmos bytes ou um nome livre; não medido.
  - [`385fb3a`](https://github.com/brunomaida/Layers/commit/385fb3a765f58c05753462f75926f6628045bcc3) fix(S12.2a): skip a .bak only after this page made one (S12.2a Task 1)
  - [`9743712`](https://github.com/brunomaida/Layers/commit/974371292c13e38f07ba6728d869413e902cdc20) fix(S12.2a): no .bak of a text that this page wrote over a copied one
- **Perf:** estimated — os bytes da última leitura de cada arquivo do projeto ficam em memória até a próxima carga; o consumo não foi medido.
  - [`9d48d1a`](https://github.com/brunomaida/Layers/commit/9d48d1a15c4b50d2be64f4ba91f9ef65da9ad799) docs(S12.2a): reserve the leaf and plan the file write fixes
  - [`8d411f6`](https://github.com/brunomaida/Layers/commit/8d411f6b5b81a4ef59f15a63434bf2cd048cf192) docs(S12.2a): fix the plan after its review
  - [`198db6c`](https://github.com/brunomaida/Layers/commit/198db6ce180781eac855698ace2c950a9af38a0a) fix(S12.2a): keep every byte of the project files on write (S12.2a Task 1)
  - [`fc26a17`](https://github.com/brunomaida/Layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
  - [`9f862ab`](https://github.com/brunomaida/Layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them
  - [`adf13f2`](https://github.com/brunomaida/Layers/commit/adf13f2d3950f04db78da140325f59e07a44a377) docs(S12.14): close leaf S12.14
  - [`b380373`](https://github.com/brunomaida/Layers/commit/b380373eaa76d836457de0626eecdf3a29a08cf5) chore: regenerate docs index and roadmap data
  - [`385fb3a`](https://github.com/brunomaida/Layers/commit/385fb3a765f58c05753462f75926f6628045bcc3) fix(S12.2a): skip a .bak only after this page made one (S12.2a Task 1)
  - [`12612a0`](https://github.com/brunomaida/Layers/commit/12612a0e175932236a5ab0ba17d61fb4736f6e56) docs(S12.2a): exported copies keep the byte order mark
  - [`3b08484`](https://github.com/brunomaida/Layers/commit/3b08484529ccad4728f9917688e4eeac41624ff1) fix(S12.14): tighten the import filter test and align docs
  - [`54e80cb`](https://github.com/brunomaida/Layers/commit/54e80cb1298cc13efe9d50a11dea25e9fd882901) chore: regenerate docs index and roadmap data
  - [`dcd00ca`](https://github.com/brunomaida/Layers/commit/dcd00cabddbbb19c465d5d58f7cd7bb6ae007867) Merge branch 'fix/261230-0-s12-14-import-filter' into develop
  - [`f57dbad`](https://github.com/brunomaida/Layers/commit/f57dbadadf6d3dab071f302965aedfe4244a00d1) docs(S12.15): register the wrong-target fixes leaf
  - [`ce6889a`](https://github.com/brunomaida/Layers/commit/ce6889a8f0664281af840dbac23583b12b133a2a) fix(S12.2a): keep a write in its folder and refuse a late outside change (S12.2a Task 1)
  - [`d5387f9`](https://github.com/brunomaida/Layers/commit/d5387f9d13d2ca8f0ec7a3f37741b98c25601832) fix(S12.15): write to the rule the browser applies and only to it
  - [`fcda9be`](https://github.com/brunomaida/Layers/commit/fcda9beb8a6f504a918b7e13ca1fbfa8333529ad) fix(S12.2a): one requests write at a time (S12.2a Task 1)
  - [`7925981`](https://github.com/brunomaida/Layers/commit/79259814768c11e05a1a39c7a287e1fc556cf35e) fix(S12.2a): approve only what the plan listed (S12.2a Task 2)
  - [`20d17b6`](https://github.com/brunomaida/Layers/commit/20d17b66d5eb3465228b8582ceffaa0242077e33) fix(S12.15): keep new rules out of inactive sheets and the saved session whole
  - [`ad63b09`](https://github.com/brunomaida/Layers/commit/ad63b0986237ba0d748c92ab25847ae8f580e9e1) docs(S12.15): close leaf S12.15
  - [`ebbefce`](https://github.com/brunomaida/Layers/commit/ebbefcefa010de14604a83cb07772dd20b127e22) chore: regenerate docs index and roadmap data
  - [`d95458b`](https://github.com/brunomaida/Layers/commit/d95458bd0d2b83a08aa8dab1039f811e1eeeab3b) Merge branch 'fix/261230-0-s12-15-wrong-writes' into develop
  - [`e79eff4`](https://github.com/brunomaida/Layers/commit/e79eff496ab2bdccc88309cc7d0227cb821ad919) fix(S12.2a): keep a moved edit pending and answer every refused request write (S12.2a Task 2)
  - [`6401dd7`](https://github.com/brunomaida/Layers/commit/6401dd713320517299c0695a99c5cbb3614987f9) fix(S12.2a): hold a written edit only when a late order shows (S12.2a Task 2)
  - [`e39e7d2`](https://github.com/brunomaida/Layers/commit/e39e7d2543b37f14b367b7d1f2dfabc4d1087b3f) docs(S12.16): register the real body leaf and draft its spec
  - [`25f3ec4`](https://github.com/brunomaida/Layers/commit/25f3ec4961066c1ec987cbfe9b9dbee50997a2d1) docs(S12.16): correct the fixture counts of the spike
  - [`c53d93d`](https://github.com/brunomaida/Layers/commit/c53d93dae1fac83641b8df6a1e25eb0b46606043) docs(S12.16): rewrite the design after the review and record the owner's answers
  - [`88e2910`](https://github.com/brunomaida/Layers/commit/88e29109bcb46e708bc34ffe85f42303006842c9) fix(S12.2a): refuse to export over the project (S12.2a Task 3)
  - [`f57157e`](https://github.com/brunomaida/Layers/commit/f57157efb7860d7a2f7fb7e466e9d21c6e0fea83) docs(S12.16): close the second review of the design
  - [`73aeb3d`](https://github.com/brunomaida/Layers/commit/73aeb3d952fdfbded5a02ae156fedeb179c1628d) fix(S12.2a): export only what was written and keep the project still while it writes (S12.2a Task 3)
  - [`232f1c6`](https://github.com/brunomaida/Layers/commit/232f1c63c9fdcfe43f798b2ed4aa76c37f52b1e3) fix(S12.2a): never let two exports write together (S12.2a Task 3)
  - [`53f5b0e`](https://github.com/brunomaida/Layers/commit/53f5b0e463c5556864c53de16e14ebd000221e76) docs(S12.16): plan the real body on the stage
  - [`f6948ec`](https://github.com/brunomaida/Layers/commit/f6948ecde0b558028407d44ade8c6d8d04c0e305) chore: regenerate docs index and roadmap data
  - [`50c91b9`](https://github.com/brunomaida/Layers/commit/50c91b9acf8699d2920ee709f08eb82e8b1fc3ea) docs(S12.16): close the review of the plan
  - [`38f65bd`](https://github.com/brunomaida/Layers/commit/38f65bd0cb0fa09825c880c7f37d228f68663d62) docs(S12.2a): file write safety and the re-review backlog (S12.2a Task 4)
  - [`dd9aa5f`](https://github.com/brunomaida/Layers/commit/dd9aa5f6e6f2c2b336c53db6c50dac0aac8855d5) docs(S12.16): approve the plan
  - [`baac04b`](https://github.com/brunomaida/Layers/commit/baac04bddf105c6cd35e5c7419cf85553f5628cf) Merge branch 'docs/261230-0-s12-16-real-body' into develop
  - [`d17929b`](https://github.com/brunomaida/Layers/commit/d17929b5413e4f6b4b514d9ef0e3a3a52c2a5d34) Merge remote-tracking branch 'origin/develop' into fix/261230-0-s12-2a-file-write-safety
  - [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
  - [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
  - [`a4edb21`](https://github.com/brunomaida/Layers/commit/a4edb213329ca9044cd4dafe444d39f949bf532d) fix(S12.2a): keep a draft saved by hand when its Gerar was closed
  - [`9743712`](https://github.com/brunomaida/Layers/commit/974371292c13e38f07ba6728d869413e902cdc20) fix(S12.2a): no .bak of a text that this page wrote over a copied one
  - [`1ef9191`](https://github.com/brunomaida/Layers/commit/1ef91919c958fc412e072d7710328855b7c96258) fix(S12.2a): leave no empty file after a failed write
  - [`2ede87c`](https://github.com/brunomaida/Layers/commit/2ede87c15d09d50c5988c61054c4d75c77b6c778) docs(S12.2a): close the review findings and recount the backlog
  - [`54a74f0`](https://github.com/brunomaida/Layers/commit/54a74f01e9a64d8a82e85ab67eb0a6148a75677b) docs(S12.2a): list the draft window among the writes that can lose text
  - [`9408e0e`](https://github.com/brunomaida/Layers/commit/9408e0e9397b3b30384fbc49fcda610a2b3f95fc) fix(S12.2a): check a file is still empty before each removal
  - [`5630bee`](https://github.com/brunomaida/Layers/commit/5630bee6b14bc35bcbacf9f87e2076188ba65546) docs(S12.2a): record the late repaint after a reorder as X5

### Todos os commits

- [`9d48d1a`](https://github.com/brunomaida/Layers/commit/9d48d1a15c4b50d2be64f4ba91f9ef65da9ad799) docs(S12.2a): reserve the leaf and plan the file write fixes
- [`8d411f6`](https://github.com/brunomaida/Layers/commit/8d411f6b5b81a4ef59f15a63434bf2cd048cf192) docs(S12.2a): fix the plan after its review
- [`198db6c`](https://github.com/brunomaida/Layers/commit/198db6ce180781eac855698ace2c950a9af38a0a) fix(S12.2a): keep every byte of the project files on write (S12.2a Task 1)
- [`fc26a17`](https://github.com/brunomaida/Layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
- [`9f862ab`](https://github.com/brunomaida/Layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them
- [`adf13f2`](https://github.com/brunomaida/Layers/commit/adf13f2d3950f04db78da140325f59e07a44a377) docs(S12.14): close leaf S12.14
- [`b380373`](https://github.com/brunomaida/Layers/commit/b380373eaa76d836457de0626eecdf3a29a08cf5) chore: regenerate docs index and roadmap data
- [`385fb3a`](https://github.com/brunomaida/Layers/commit/385fb3a765f58c05753462f75926f6628045bcc3) fix(S12.2a): skip a .bak only after this page made one (S12.2a Task 1)
- [`12612a0`](https://github.com/brunomaida/Layers/commit/12612a0e175932236a5ab0ba17d61fb4736f6e56) docs(S12.2a): exported copies keep the byte order mark
- [`3b08484`](https://github.com/brunomaida/Layers/commit/3b08484529ccad4728f9917688e4eeac41624ff1) fix(S12.14): tighten the import filter test and align docs
- [`54e80cb`](https://github.com/brunomaida/Layers/commit/54e80cb1298cc13efe9d50a11dea25e9fd882901) chore: regenerate docs index and roadmap data
- [`dcd00ca`](https://github.com/brunomaida/Layers/commit/dcd00cabddbbb19c465d5d58f7cd7bb6ae007867) Merge branch 'fix/261230-0-s12-14-import-filter' into develop
- [`f57dbad`](https://github.com/brunomaida/Layers/commit/f57dbadadf6d3dab071f302965aedfe4244a00d1) docs(S12.15): register the wrong-target fixes leaf
- [`ce6889a`](https://github.com/brunomaida/Layers/commit/ce6889a8f0664281af840dbac23583b12b133a2a) fix(S12.2a): keep a write in its folder and refuse a late outside change (S12.2a Task 1)
- [`d5387f9`](https://github.com/brunomaida/Layers/commit/d5387f9d13d2ca8f0ec7a3f37741b98c25601832) fix(S12.15): write to the rule the browser applies and only to it
- [`fcda9be`](https://github.com/brunomaida/Layers/commit/fcda9beb8a6f504a918b7e13ca1fbfa8333529ad) fix(S12.2a): one requests write at a time (S12.2a Task 1)
- [`7925981`](https://github.com/brunomaida/Layers/commit/79259814768c11e05a1a39c7a287e1fc556cf35e) fix(S12.2a): approve only what the plan listed (S12.2a Task 2)
- [`20d17b6`](https://github.com/brunomaida/Layers/commit/20d17b66d5eb3465228b8582ceffaa0242077e33) fix(S12.15): keep new rules out of inactive sheets and the saved session whole
- [`ad63b09`](https://github.com/brunomaida/Layers/commit/ad63b0986237ba0d748c92ab25847ae8f580e9e1) docs(S12.15): close leaf S12.15
- [`ebbefce`](https://github.com/brunomaida/Layers/commit/ebbefcefa010de14604a83cb07772dd20b127e22) chore: regenerate docs index and roadmap data
- [`d95458b`](https://github.com/brunomaida/Layers/commit/d95458bd0d2b83a08aa8dab1039f811e1eeeab3b) Merge branch 'fix/261230-0-s12-15-wrong-writes' into develop
- [`e79eff4`](https://github.com/brunomaida/Layers/commit/e79eff496ab2bdccc88309cc7d0227cb821ad919) fix(S12.2a): keep a moved edit pending and answer every refused request write (S12.2a Task 2)
- [`6401dd7`](https://github.com/brunomaida/Layers/commit/6401dd713320517299c0695a99c5cbb3614987f9) fix(S12.2a): hold a written edit only when a late order shows (S12.2a Task 2)
- [`e39e7d2`](https://github.com/brunomaida/Layers/commit/e39e7d2543b37f14b367b7d1f2dfabc4d1087b3f) docs(S12.16): register the real body leaf and draft its spec
- [`25f3ec4`](https://github.com/brunomaida/Layers/commit/25f3ec4961066c1ec987cbfe9b9dbee50997a2d1) docs(S12.16): correct the fixture counts of the spike
- [`c53d93d`](https://github.com/brunomaida/Layers/commit/c53d93dae1fac83641b8df6a1e25eb0b46606043) docs(S12.16): rewrite the design after the review and record the owner's answers
- [`88e2910`](https://github.com/brunomaida/Layers/commit/88e29109bcb46e708bc34ffe85f42303006842c9) fix(S12.2a): refuse to export over the project (S12.2a Task 3)
- [`f57157e`](https://github.com/brunomaida/Layers/commit/f57157efb7860d7a2f7fb7e466e9d21c6e0fea83) docs(S12.16): close the second review of the design
- [`73aeb3d`](https://github.com/brunomaida/Layers/commit/73aeb3d952fdfbded5a02ae156fedeb179c1628d) fix(S12.2a): export only what was written and keep the project still while it writes (S12.2a Task 3)
- [`232f1c6`](https://github.com/brunomaida/Layers/commit/232f1c63c9fdcfe43f798b2ed4aa76c37f52b1e3) fix(S12.2a): never let two exports write together (S12.2a Task 3)
- [`53f5b0e`](https://github.com/brunomaida/Layers/commit/53f5b0e463c5556864c53de16e14ebd000221e76) docs(S12.16): plan the real body on the stage
- [`f6948ec`](https://github.com/brunomaida/Layers/commit/f6948ecde0b558028407d44ade8c6d8d04c0e305) chore: regenerate docs index and roadmap data
- [`50c91b9`](https://github.com/brunomaida/Layers/commit/50c91b9acf8699d2920ee709f08eb82e8b1fc3ea) docs(S12.16): close the review of the plan
- [`38f65bd`](https://github.com/brunomaida/Layers/commit/38f65bd0cb0fa09825c880c7f37d228f68663d62) docs(S12.2a): file write safety and the re-review backlog (S12.2a Task 4)
- [`dd9aa5f`](https://github.com/brunomaida/Layers/commit/dd9aa5f6e6f2c2b336c53db6c50dac0aac8855d5) docs(S12.16): approve the plan
- [`baac04b`](https://github.com/brunomaida/Layers/commit/baac04bddf105c6cd35e5c7419cf85553f5628cf) Merge branch 'docs/261230-0-s12-16-real-body' into develop
- [`d17929b`](https://github.com/brunomaida/Layers/commit/d17929b5413e4f6b4b514d9ef0e3a3a52c2a5d34) Merge remote-tracking branch 'origin/develop' into fix/261230-0-s12-2a-file-write-safety
- [`9590d9e`](https://github.com/brunomaida/Layers/commit/9590d9e39dd7f8e42f000243a3361349f0d398ce) test(S12.2a): wait for the end of Aprovar before reading the stage
- [`923a11c`](https://github.com/brunomaida/Layers/commit/923a11c822a574778b6eebc1e623296f6ee954c5) fix(S12.2a): keep a draft saved again during Aprovar
- [`a4edb21`](https://github.com/brunomaida/Layers/commit/a4edb213329ca9044cd4dafe444d39f949bf532d) fix(S12.2a): keep a draft saved by hand when its Gerar was closed
- [`9743712`](https://github.com/brunomaida/Layers/commit/974371292c13e38f07ba6728d869413e902cdc20) fix(S12.2a): no .bak of a text that this page wrote over a copied one
- [`1ef9191`](https://github.com/brunomaida/Layers/commit/1ef91919c958fc412e072d7710328855b7c96258) fix(S12.2a): leave no empty file after a failed write
- [`2ede87c`](https://github.com/brunomaida/Layers/commit/2ede87c15d09d50c5988c61054c4d75c77b6c778) docs(S12.2a): close the review findings and recount the backlog
- [`54a74f0`](https://github.com/brunomaida/Layers/commit/54a74f01e9a64d8a82e85ab67eb0a6148a75677b) docs(S12.2a): list the draft window among the writes that can lose text
- [`9408e0e`](https://github.com/brunomaida/Layers/commit/9408e0e9397b3b30384fbc49fcda610a2b3f95fc) fix(S12.2a): check a file is still empty before each removal
- [`5630bee`](https://github.com/brunomaida/Layers/commit/5630bee6b14bc35bcbacf9f87e2076188ba65546) docs(S12.2a): record the late repaint after a reorder as X5

## Custo (tokens + tempo)

_Sem sessões Claude detectadas no range._
