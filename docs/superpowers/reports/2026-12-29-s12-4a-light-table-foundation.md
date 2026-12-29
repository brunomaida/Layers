# Implementation Report — s12-4a-light-table-foundation

- **Branch:** `feature/261228-0-s12-4-light-table-screen`
- **Range:** `origin/devel..HEAD`
- **Período:** 2026-12-28 17:28 → 2026-12-29 01:34
- **Status:** `final`
- **Gerado em:** 2026-12-29 02:08

## Resumo

(sem changelog)

## Mudanças

### Added (18)

- `changelog.d/feature-261228-0-s12-4-light-table-screen.md` (+13/-0, doc)
- `docs/s12-parity.md` (+85/-0, doc)
- `docs/superpowers/plans/2026-12-28-s12-4a-light-table-foundation.md` (+367/-0, doc)
- `docs/superpowers/specs/2026-12-28-s12-4-light-table-screen-design.md` (+318/-0, test)
- `e2e/data/atual-dom-multi-layout.html` (+3035/-0, other)
- `e2e/data/atual-dom-student-dashboard.html` (+4885/-0, other)
- `e2e/forced-state.spec.js` (+889/-0, src)
- `e2e/mesa-helpers.js` (+42/-0, src)
- `e2e/mesa.spec.js` (+411/-0, src)
- `fonts/archivo-2d6953d7.woff2` (+0/-0, other)
- `fonts/archivo-594978ed.woff2` (+0/-0, other)
- `fonts/archivo-89b8e14e.woff2` (+0/-0, other)
- `fonts/mesa.css` (+161/-0, other)
- `fonts/splinesansmono-4285f809.woff2` (+0/-0, other)
- `fonts/splinesansmono-50f6d450.woff2` (+0/-0, other)
- `test/forced-state.test.js` (+115/-0, test)
- `test/mesa.test.js` (+22/-0, test)
- `test/parity.test.js` (+66/-0, test)

### Changed (17)

- `.claude/skills/layers-ui-mock/SKILL.md` (+2/-1, doc)
- `CLAUDE.md` (+1/-0, doc)
- `docs/ARCHITECTURE.md` (+32/-2, doc)
- `docs/LOCAL-SETUP.md` (+7/-2, doc)
- `docs/RELEASE-CHECKLIST.md` (+2/-1, doc)
- `docs/_index.md` (+5/-4, doc)
- `docs/design/s12-light-table/README.md` (+1/-1, doc)
- `docs/roadmap.config.json` (+5/-0, doc)
- `docs/roadmap.data.json` (+165/-23, doc)
- `docs/roadmap.md` (+6/-1, doc)
- `e2e/perf-helpers.js` (+3/-1, src)
- `e2e/perf.spec.js` (+84/-0, src)
- `fonts/README.md` (+5/-0, doc)
- `index.html` (+306/-69, other)
- `lib/layers-core.js` (+112/-21, src)
- `scripts/vendor-assets.py` (+21/-1, src)
- `test/layers-core.test.js` (+2/-2, test)

## Arquivos tocados

### src (7)

- [`e2e/forced-state.spec.js`](../../../e2e/forced-state.spec.js) — A (+889/-0)
- [`e2e/mesa-helpers.js`](../../../e2e/mesa-helpers.js) — A (+42/-0)
- [`e2e/mesa.spec.js`](../../../e2e/mesa.spec.js) — A (+411/-0)
- [`e2e/perf-helpers.js`](../../../e2e/perf-helpers.js) — M (+3/-1)
- [`e2e/perf.spec.js`](../../../e2e/perf.spec.js) — M (+84/-0)
- [`lib/layers-core.js`](../../../lib/layers-core.js) — M (+112/-21)
- [`scripts/vendor-assets.py`](../../../scripts/vendor-assets.py) — M (+21/-1)

### test (5)

- [`docs/superpowers/specs/2026-12-28-s12-4-light-table-screen-design.md`](../specs/2026-12-28-s12-4-light-table-screen-design.md) — A (+318/-0)
- [`test/forced-state.test.js`](../../../test/forced-state.test.js) — A (+115/-0)
- [`test/layers-core.test.js`](../../../test/layers-core.test.js) — M (+2/-2)
- [`test/mesa.test.js`](../../../test/mesa.test.js) — A (+22/-0)
- [`test/parity.test.js`](../../../test/parity.test.js) — A (+66/-0)

### doc (14)

- [`.claude/skills/layers-ui-mock/SKILL.md`](../../../.claude/skills/layers-ui-mock/SKILL.md) — M (+2/-1)
- [`CLAUDE.md`](../../../CLAUDE.md) — M (+1/-0)
- [`changelog.d/feature-261228-0-s12-4-light-table-screen.md`](../../../changelog.d/feature-261228-0-s12-4-light-table-screen.md) — A (+13/-0)
- [`docs/ARCHITECTURE.md`](../../ARCHITECTURE.md) — M (+32/-2)
- [`docs/LOCAL-SETUP.md`](../../LOCAL-SETUP.md) — M (+7/-2)
- [`docs/RELEASE-CHECKLIST.md`](../../RELEASE-CHECKLIST.md) — M (+2/-1)
- [`docs/_index.md`](../../_index.md) — M (+5/-4)
- [`docs/design/s12-light-table/README.md`](../../design/s12-light-table/README.md) — M (+1/-1)
- [`docs/roadmap.config.json`](../../roadmap.config.json) — M (+5/-0)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+165/-23)
- [`docs/roadmap.md`](../../roadmap.md) — M (+6/-1)
- [`docs/s12-parity.md`](../../s12-parity.md) — A (+85/-0)
- [`docs/superpowers/plans/2026-12-28-s12-4a-light-table-foundation.md`](../plans/2026-12-28-s12-4a-light-table-foundation.md) — A (+367/-0)
- [`fonts/README.md`](../../../fonts/README.md) — M (+5/-0)

### other (9)

- [`e2e/data/atual-dom-multi-layout.html`](../../../e2e/data/atual-dom-multi-layout.html) — A (+3035/-0)
- [`e2e/data/atual-dom-student-dashboard.html`](../../../e2e/data/atual-dom-student-dashboard.html) — A (+4885/-0)
- [`fonts/archivo-2d6953d7.woff2`](../../../fonts/archivo-2d6953d7.woff2) — A (+0/-0)
- [`fonts/archivo-594978ed.woff2`](../../../fonts/archivo-594978ed.woff2) — A (+0/-0)
- [`fonts/archivo-89b8e14e.woff2`](../../../fonts/archivo-89b8e14e.woff2) — A (+0/-0)
- [`fonts/mesa.css`](../../../fonts/mesa.css) — A (+161/-0)
- [`fonts/splinesansmono-4285f809.woff2`](../../../fonts/splinesansmono-4285f809.woff2) — A (+0/-0)
- [`fonts/splinesansmono-50f6d450.woff2`](../../../fonts/splinesansmono-50f6d450.woff2) — A (+0/-0)
- [`index.html`](../../../index.html) — M (+306/-69)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`test/forced-state.test.js`](../../../test/forced-state.test.js)
- [`test/layers-core.test.js`](../../../test/layers-core.test.js)
- [`test/mesa.test.js`](../../../test/mesa.test.js)
- [`test/parity.test.js`](../../../test/parity.test.js)

## Commits ↔ changelog

### Todos os commits

- [`652e6cc`](https://github.com/brunomaida/Layers/commit/652e6cc542fecf4289427979678568d1c1dfc710) docs(S12.4): split the leaf into S12.4a-e on the roadmap
- [`08d231f`](https://github.com/brunomaida/Layers/commit/08d231f8fb474b47659e414d733b307017d1e111) docs(S12.4): design of the Light Table screen
- [`a77b403`](https://github.com/brunomaida/Layers/commit/a77b403dfbb21ac1a617b645bcf91fc51c8f9543) docs(S12.4a): foundation plan, spec fixes from the review
- [`85c22a7`](https://github.com/brunomaida/Layers/commit/85c22a7b94d48499ad292b541155bf04497a69d6) docs(S12.4a): close the plan review findings
- [`a3c79f5`](https://github.com/brunomaida/Layers/commit/a3c79f5578ce2c7a5ff319a945b666c472205870) docs(S12.4a): marks follow the css-tree visit, saved edits leave the inline style
- [`fce9a63`](https://github.com/brunomaida/Layers/commit/fce9a63da2e3892b92f05510eb611015c2ee40c3) docs(S12.4a): sync the stage only once a state was forced
- [`b92d113`](https://github.com/brunomaida/Layers/commit/b92d113d28a7a53d5f25e1d343255db4f5086438) docs(S12.4a): sync only the edits saved in the current load
- [`d9289ca`](https://github.com/brunomaida/Layers/commit/d9289ca0c76070f030d678e81e4f489e20c31d1b) docs(S12.4): record the owner's decisions on control count and selection colors
- [`3067259`](https://github.com/brunomaida/Layers/commit/30672591d668089bbd9be04b5cbe43e71a34e986) chore: regenerate docs index and roadmap data
- [`f723d28`](https://github.com/brunomaida/Layers/commit/f723d28a70cdb22557207261e6534b6487a20542) feat(S12.4a): scope state pseudo-classes with a forced mark (S12.4a Task 1)
- [`f0d275a`](https://github.com/brunomaida/Layers/commit/f0d275acebd8dcbb2ed8a7f7df9daef561ed2128) fix(S12.4a): decide the mark-only case by structure (S12.4a Task 1)
- [`4ffbe2c`](https://github.com/brunomaida/Layers/commit/4ffbe2c3dfde830f8c2c2b1fcd83bcac723e0bdb) feat(S12.4a): force hover, focus and active on the selected element (S12.4a Task 2)
- [`296ec21`](https://github.com/brunomaida/Layers/commit/296ec211831cdebfd84ba73bb6c91f5007edb32d) fix(S12.4a): clear forced marks on unload (S12.4a Task 2)
- [`344b967`](https://github.com/brunomaida/Layers/commit/344b967e50b904b3fd22a0bd9397cced8c0b9bb3) feat(S12.4a): edit the rule of the forced state (S12.4a Task 3)
- [`b700145`](https://github.com/brunomaida/Layers/commit/b700145c42d38e4c73dfa95d0d449071d2b20006) fix(S12.4a): hide a normal preview by the change's own place (S12.4a Task 3)
- [`0c61dab`](https://github.com/brunomaida/Layers/commit/0c61dab27aa911a64f09c3efc961a33547204b99) feat(S12.4a): prove and restore edits of a forced state (S12.4a Task 4)
- [`95f17b5`](https://github.com/brunomaida/Layers/commit/95f17b5d6ce9ff7315196afc3a59c9500a142bc3) feat(S12.4a): ui=mesa key, preferences and fonts (S12.4a Task 5)
- [`3b57be8`](https://github.com/brunomaida/Layers/commit/3b57be875dd0f1bee2006bb3a6b718d2201be4f1) fix(S12.4a): private font names for the Light Table (S12.4a Task 5)
- [`407c48c`](https://github.com/brunomaida/Layers/commit/407c48c1720adb0a64bcc5dd7b193c8537a3e45c) fix(S12.4a): keep the stored preferences as read on the Light Table (S12.4a Task 5)
- [`951f4a8`](https://github.com/brunomaida/Layers/commit/951f4a8c2924a36ec76cb96cf1fdf1cb6f0fbdb3) test(S12.4a): DOM reference of the current screen (S12.4a Task 6)
- [`93ceb1d`](https://github.com/brunomaida/Layers/commit/93ceb1d3f1bead3725e3ff8f290e2afd4dbcb353) feat(S12.4a): Light Table root with a flat stage (S12.4a Task 6)
- [`b3b618d`](https://github.com/brunomaida/Layers/commit/b3b618db36c63dc9a0371109193357c420b3bd99) fix(S12.4a): open the Light Table at zoom 1 and record user camera moves (S12.4a Task 6)
- [`8410f33`](https://github.com/brunomaida/Layers/commit/8410f33cf9896cfc871fe934cceeb61a1a0ec53e) test(S12.4a): orbit cost of the Light Table against the current screen (S12.4a Task 7)
- [`6ed8354`](https://github.com/brunomaida/Layers/commit/6ed835438f64ef05e9fbff64b52c83004c104a53) test(S12.4a): gate the Light Table orbit on main-thread time per move (S12.4a Task 7)
- [`451ec09`](https://github.com/brunomaida/Layers/commit/451ec09b0ec368af0e1b3cff6e90cade262509bc) docs(S12.4a): parity list, Light Table exception and as-built (S12.4a Task 8)
- [`c32fc5d`](https://github.com/brunomaida/Layers/commit/c32fc5de57c8b56be026dbe43c07d5c8464c1296) test(S12.4a): bound the real-project write and align the docs (S12.4a Task 8)

## Custo (tokens + tempo)

_Sem sessões Claude detectadas no range._
