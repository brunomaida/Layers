---
adr: none
---

### Added
- `ve/`: aba "Textos" no painel, com árvore por etapa, busca, filtro por tipo e idioma e edição na linha. (#107)
- `ve/`: formato `ve-texts/1`, captura por `ed.capture()` e por `ve/tools/ve-texts.mjs`, guia `ve/docs/text-capture.md`. (#107)
- `ve/`: `placeholder` editável; `text.key` e `text.preview` opcionais (no adaptador do bm, não verificados no host). (#107)

### Changed
- `ve/`: com revisão, o texto do site vai ao rascunho (`tx`) e publica em "Revisar"; `text.set` só na aprovação. (#107)
- `ve/`: cabeçalhos de seção do painel mais altos e legíveis. (#107)

### Fixed
- `ve-inject.mjs`: a página injetada não leva o rascunho dos textos do site (`tx`). (#107)
  Root-cause: #107 · Regression-test: ve/test/ve-inject.test.js::Inject_StateWithTx_EmbedsWithoutTx

### Perf
- measured — 1.500 elementos: `ve:tx-extract` mediana 5,2 a 5,4 ms (orçamento estimado 8 ms).
- measured — 1.500 elementos: `ve:tx-draw` mediana 1,5 a 1,6 ms (orçamento estimado 16 ms).
- `txSync` custa O(entradas de `tx`) enquanto o seletor de cada uma resolve; chave ausente ou movida custa uma varredura da raiz.
