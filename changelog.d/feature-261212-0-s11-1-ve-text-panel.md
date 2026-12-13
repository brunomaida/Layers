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
- `ve/`: rascunho só com textos adota o publicado novo; "Limpar edições" tira também os textos da seleção. (#107)
- `ve/`: com campo aberto de alvo sumido, sair pede Esc; `toggle(false)` devolve `true`. (#107)
- `ve-inject.mjs`: a página injetada nunca leva `tx`, o rascunho dos textos do site. (#107)

### Perf
- measured — 1.500 elementos: `ve:tx-extract` mediana 5,2 a 5,4 ms (orçamento estimado 8 ms).
- measured — 1.500 elementos, 614 textos: `ve:tx-draw` mediana 1,5 a 1,6 ms, só a janela visível.
- measured — 401 linhas, todas desenhadas: `ve:tx-draw` mediana 9,1 a 9,4 ms (orçamento estimado 16 ms).
- estimated — `txSync` custa O(entradas de `tx`) enquanto o seletor de cada uma resolve; chave ausente ou movida custa uma varredura da raiz.
