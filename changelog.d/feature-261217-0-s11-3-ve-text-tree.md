---
adr: none
---

### Added
- `ve/`: `pageNav.show(el)`, opcional no adaptador, para o host mostrar o que esconde o elemento selecionado; se continuar oculto, a linha leva o marcador "oculto" e o rodapé diz o que o esconde. (#109)

### Changed
- `ve/`: "Só textos" é desenhado na própria árvore de camadas: linhas sem texto apagadas, contagem nas fechadas, atributo como linha filha e editor na linha. (#109)
- `ve/`: toda seleção marca a linha na árvore; clique na página, "Camadas sob o cursor" e `ed.select` também abrem a seção e rolam o painel. (#109)

### Removed
- `ve/`: a lista de textos separada, agrupada por caminho DOM. (#109)

### Perf
- measured — modo texto, 256 linhas, medianas de 20 em 6 páginas (2 rodadas): ligar a chave 8,7 a 13,8 ms; redesenho após um `R.gen` novo (`ve:tx-draw`) 6,9 a 11,1 ms; seleção inteira (com o inspetor) 13,1 a 20,6 ms.
- measured — com `content-visibility` nas linhas, `ve:tx-draw` não inclui mais o layout das linhas à vista: o resto do quadro após o `R.gen` leva 5,8 a 9,6 ms (0,6 ms com a seção fechada).
- measured — `perf_LargestPart_DrawWithinBudget` (orçamento 16 ms), 4 rodadas de 10, no máximo 3 falhas em 40 (16,3 a 16,35 ms), com outra suíte Playwright rodando na máquina; passou na suíte e2e inteira.
- measured — linhas fundas (`min-width: min-content`, o `content-visibility` fica em todas as linhas): `ve:tx-draw` em A/B de 30 amostras, mediana 10,9 ms sem a regra e 10,8 ms com ela. `perf_LargestPart_DrawWithinBudget` passou 9 de 10 com `--repeat-each=10` (uma a 16,45 ms) e 30 de 30 na repetição do A/B com a regra.
