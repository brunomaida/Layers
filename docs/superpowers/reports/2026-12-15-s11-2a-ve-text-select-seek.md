# Implementation Report — s11-2a-ve-text-select-seek

- **Branch:** `fix/261215-0-s11-2a-ve-text-select-seek`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-15 19:26 → 2026-12-15 20:00
- **Status:** `final`
- **Gerado em:** 2026-12-15 20:00

## Resumo

`ve/`: com "Só textos" ligado, selecionar um elemento na página abre a etapa e o grupo, desenha a linha e rola até ela, como na árvore completa. (S11.2a)

## Mudanças

### Added (1)

- `changelog.d/fix-261215-0-s11-2a-ve-text-select-seek.md` (+12/-0, doc)

### Changed (6)

- `docs/roadmap.config.json` (+2/-1, doc)
- `docs/roadmap.data.json` (+23/-4, doc)
- `docs/roadmap.md` (+1/-0, doc)
- `ve/README.md` (+1/-1, doc)
- `ve/e2e/ve-texts.spec.js` (+146/-0, src)
- `ve/ve-editor.js` (+44/-10, src)

### Changelog fragment

**Fixed:**
- `ve/`: com "Só textos" ligado, selecionar um elemento na página abre a etapa e o grupo, desenha a linha e rola até ela, como na árvore completa. (S11.2a)
- `ve/`: o texto do selecionado aparece mesmo quando o tipo dele está desligado no filtro; o filtro salvo não muda. (S11.2a)

**Perf:**
- measured — a lista só é redesenhada numa mudança de seleção quando as linhas mudam (etapa ou grupo recolhido, linha de tipo desligado). Seleção entre linhas visíveis, com 140 e 310 textos: 0 `ve:tx-draw` em 20 seleções.
- measured — seleção que entra e sai de um tipo desligado: `ve:tx-draw` mediana 5,5 ms com 140 textos e 9,9 ms com 310 (20 seleções, Chromium, 1440×900).
- measured — Tab entre linhas do campo aberto e ligar "Só textos": 1 `ve:tx-draw`, como antes.

## Arquivos tocados

### src (2)

- [`ve/e2e/ve-texts.spec.js`](../../../ve/e2e/ve-texts.spec.js) — M (+146/-0)
- [`ve/ve-editor.js`](../../../ve/ve-editor.js) — M (+44/-10)

### doc (5)

- [`changelog.d/fix-261215-0-s11-2a-ve-text-select-seek.md`](../../../changelog.d/fix-261215-0-s11-2a-ve-text-select-seek.md) — A (+12/-0)
- [`docs/roadmap.config.json`](../../roadmap.config.json) — M (+2/-1)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+23/-4)
- [`docs/roadmap.md`](../../roadmap.md) — M (+1/-0)
- [`ve/README.md`](../../../ve/README.md) — M (+1/-1)

## Testes

_Sem testes adicionados ou modificados no range._

## Commits ↔ changelog

- **Fixed:** `ve/`: com "Só textos" ligado, selecionar um elemento na página abre a etapa e o grupo, desenha a linha e rola até ela, como na árvore completa. (S11.2a)
  - [`f6f561e`](https://github.com/brunomaida/Layers/commit/f6f561e44ed589c47bbca77948913705d5cdad25) chore(S11.2a): register the text list selection leaf
  - [`d7d2d26`](https://github.com/brunomaida/Layers/commit/d7d2d26e280b44b2816ffa62641fbc424098a026) fix(S11.2a): bring the page selection into view in the text list
  - [`4adbd67`](https://github.com/brunomaida/Layers/commit/4adbd6761c44aa89476749b351cb86f706d76e5b) fix(S11.2a): apply the review findings to the selection seek
  - [`c8ab6d1`](https://github.com/brunomaida/Layers/commit/c8ab6d1b447d8a404c8c9aae7b4100cf5baaabea) fix(S11.2a): seek again only for a selection whose text was not read yet
- **Fixed:** `ve/`: o texto do selecionado aparece mesmo quando o tipo dele está desligado no filtro; o filtro salvo não muda. (S11.2a)
  - [`f6f561e`](https://github.com/brunomaida/Layers/commit/f6f561e44ed589c47bbca77948913705d5cdad25) chore(S11.2a): register the text list selection leaf
  - [`d7d2d26`](https://github.com/brunomaida/Layers/commit/d7d2d26e280b44b2816ffa62641fbc424098a026) fix(S11.2a): bring the page selection into view in the text list
  - [`4adbd67`](https://github.com/brunomaida/Layers/commit/4adbd6761c44aa89476749b351cb86f706d76e5b) fix(S11.2a): apply the review findings to the selection seek
  - [`c8ab6d1`](https://github.com/brunomaida/Layers/commit/c8ab6d1b447d8a404c8c9aae7b4100cf5baaabea) fix(S11.2a): seek again only for a selection whose text was not read yet
- **Perf:** measured — a lista só é redesenhada numa mudança de seleção quando as linhas mudam (etapa ou grupo recolhido, linha de tipo desligado). Seleção entre linhas visíveis, com 140 e 310 textos: 0 `ve:tx-draw` em 20 seleções.
  - [`f6f561e`](https://github.com/brunomaida/Layers/commit/f6f561e44ed589c47bbca77948913705d5cdad25) chore(S11.2a): register the text list selection leaf
  - [`d7d2d26`](https://github.com/brunomaida/Layers/commit/d7d2d26e280b44b2816ffa62641fbc424098a026) fix(S11.2a): bring the page selection into view in the text list
  - [`4adbd67`](https://github.com/brunomaida/Layers/commit/4adbd6761c44aa89476749b351cb86f706d76e5b) fix(S11.2a): apply the review findings to the selection seek
  - [`c8ab6d1`](https://github.com/brunomaida/Layers/commit/c8ab6d1b447d8a404c8c9aae7b4100cf5baaabea) fix(S11.2a): seek again only for a selection whose text was not read yet
- **Perf:** measured — seleção que entra e sai de um tipo desligado: `ve:tx-draw` mediana 5,5 ms com 140 textos e 9,9 ms com 310 (20 seleções, Chromium, 1440×900).
  - [`f6f561e`](https://github.com/brunomaida/Layers/commit/f6f561e44ed589c47bbca77948913705d5cdad25) chore(S11.2a): register the text list selection leaf
  - [`d7d2d26`](https://github.com/brunomaida/Layers/commit/d7d2d26e280b44b2816ffa62641fbc424098a026) fix(S11.2a): bring the page selection into view in the text list
  - [`4adbd67`](https://github.com/brunomaida/Layers/commit/4adbd6761c44aa89476749b351cb86f706d76e5b) fix(S11.2a): apply the review findings to the selection seek
  - [`c8ab6d1`](https://github.com/brunomaida/Layers/commit/c8ab6d1b447d8a404c8c9aae7b4100cf5baaabea) fix(S11.2a): seek again only for a selection whose text was not read yet
- **Perf:** measured — Tab entre linhas do campo aberto e ligar "Só textos": 1 `ve:tx-draw`, como antes.
  - [`f6f561e`](https://github.com/brunomaida/Layers/commit/f6f561e44ed589c47bbca77948913705d5cdad25) chore(S11.2a): register the text list selection leaf
  - [`d7d2d26`](https://github.com/brunomaida/Layers/commit/d7d2d26e280b44b2816ffa62641fbc424098a026) fix(S11.2a): bring the page selection into view in the text list
  - [`4adbd67`](https://github.com/brunomaida/Layers/commit/4adbd6761c44aa89476749b351cb86f706d76e5b) fix(S11.2a): apply the review findings to the selection seek
  - [`c8ab6d1`](https://github.com/brunomaida/Layers/commit/c8ab6d1b447d8a404c8c9aae7b4100cf5baaabea) fix(S11.2a): seek again only for a selection whose text was not read yet

### Todos os commits

- [`f6f561e`](https://github.com/brunomaida/Layers/commit/f6f561e44ed589c47bbca77948913705d5cdad25) chore(S11.2a): register the text list selection leaf
- [`d7d2d26`](https://github.com/brunomaida/Layers/commit/d7d2d26e280b44b2816ffa62641fbc424098a026) fix(S11.2a): bring the page selection into view in the text list
- [`4adbd67`](https://github.com/brunomaida/Layers/commit/4adbd6761c44aa89476749b351cb86f706d76e5b) fix(S11.2a): apply the review findings to the selection seek
- [`c8ab6d1`](https://github.com/brunomaida/Layers/commit/c8ab6d1b447d8a404c8c9aae7b4100cf5baaabea) fix(S11.2a): seek again only for a selection whose text was not read yet

## Custo (tokens + tempo)

| Sessão | Início | Duração | Input | Output | Cache read | Cache create |
|---|---|---:|---:|---:|---:|---:|
| `8f5f0bca` | 2026-12-15 19:17 | 42.6m | 230 | 128.0k | 15.56M | 629.9k |
| `agent-ab` | 2026-12-15 19:19 | 35.8m | 130 | 82.8k | 4.64M | 345.4k |
| **Total (2)** | — | **1.31h** | **360** | **210.8k** | **20.19M** | **975.4k** |
