# Implementation Report — s12-14-import-filter

- **Branch:** `fix/261230-0-s12-14-import-filter`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-30 12:19 → 2026-12-30 12:24
- **Status:** `final`
- **Gerado em:** 2026-12-30 12:35

## Resumo

O filtro do HTML de projeto testa cada endereço sem caracteres de controle e com `\` lida como `/`, do jeito que o navegador lê. Antes, um endereço de script ou remoto disfarçado passava. (S12.14)

## Mudanças

### Added (2)

- `changelog.d/fix-261230-0-s12-14-import-filter.md` (+10/-0, doc)
- `e2e/import-filter.spec.js` (+36/-0, src)

### Changed (7)

- `docs/RELEASE-CHECKLIST.md` (+1/-1, doc)
- `docs/layers-requisitos.md` (+1/-1, doc)
- `docs/roadmap.config.json` (+2/-1, doc)
- `docs/roadmap.md` (+1/-0, doc)
- `index.html` (+5/-3, other)
- `lib/layers-core.js` (+9/-0, src)
- `test/layers-core.test.js` (+20/-0, test)

### Changelog fragment

**Fixed:**
- O filtro do HTML de projeto testa cada endereço sem caracteres de controle e com `\` lida como `/`, do jeito que o navegador lê. Antes, um endereço de script ou remoto disfarçado passava. (S12.14)
- Animação SVG que escreve em `href` é removida ao abrir o projeto; as outras animações ficam. (S12.14)

**Perf:**
- estimated — duas substituições por atributo de URL, só ao abrir o projeto; nada muda por quadro nem por edição.

## Arquivos tocados

### src (2)

- [`e2e/import-filter.spec.js`](../../../e2e/import-filter.spec.js) — A (+36/-0)
- [`lib/layers-core.js`](../../../lib/layers-core.js) — M (+9/-0)

### test (1)

- [`test/layers-core.test.js`](../../../test/layers-core.test.js) — M (+20/-0)

### doc (5)

- [`changelog.d/fix-261230-0-s12-14-import-filter.md`](../../../changelog.d/fix-261230-0-s12-14-import-filter.md) — A (+10/-0)
- [`docs/RELEASE-CHECKLIST.md`](../../RELEASE-CHECKLIST.md) — M (+1/-1)
- [`docs/layers-requisitos.md`](../../layers-requisitos.md) — M (+1/-1)
- [`docs/roadmap.config.json`](../../roadmap.config.json) — M (+2/-1)
- [`docs/roadmap.md`](../../roadmap.md) — M (+1/-0)

### other (1)

- [`index.html`](../../../index.html) — M (+5/-3)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`test/layers-core.test.js`](../../../test/layers-core.test.js)

## Commits ↔ changelog

- **Fixed:** O filtro do HTML de projeto testa cada endereço sem caracteres de controle e com `\` lida como `/`, do jeito que o navegador lê. Antes, um endereço de script ou remoto disfarçado passava. (S12.14)
  - [`fc26a17`](https://github.com/brunomaida/layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
  - [`9f862ab`](https://github.com/brunomaida/layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them
- **Fixed:** Animação SVG que escreve em `href` é removida ao abrir o projeto; as outras animações ficam. (S12.14)
  - [`fc26a17`](https://github.com/brunomaida/layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
  - [`9f862ab`](https://github.com/brunomaida/layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them
- **Perf:** estimated — duas substituições por atributo de URL, só ao abrir o projeto; nada muda por quadro nem por edição.
  - [`fc26a17`](https://github.com/brunomaida/layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
  - [`9f862ab`](https://github.com/brunomaida/layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them

### Todos os commits

- [`fc26a17`](https://github.com/brunomaida/layers/commit/fc26a17b94451deeaf60bb61e1deaecff8d74c7b) docs(S12.14): register the project HTML filter leaf
- [`9f862ab`](https://github.com/brunomaida/layers/commit/9f862ab2c3230b263f8c285ba596e8b2163c55b5) fix(S12.14): test project addresses the way the browser reads them

## Custo (tokens + tempo)

_Sem sessões Claude detectadas no range._
