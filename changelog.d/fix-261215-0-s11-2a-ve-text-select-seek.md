---
adr: none
---

### Fixed
- `ve/`: com "Só textos" ligado, selecionar um elemento na página abre a etapa e o grupo, desenha a linha e rola até ela, como na árvore completa. (S11.2a)
- `ve/`: o texto do selecionado aparece mesmo quando o tipo dele está desligado no filtro; o filtro salvo não muda. (S11.2a)

### Perf
- measured — a lista só é redesenhada numa mudança de seleção quando as linhas mudam (etapa ou grupo recolhido, linha de tipo desligado). Seleção entre linhas visíveis, com 140 e 310 textos: 0 `ve:tx-draw` em 20 seleções.
- measured — seleção que entra e sai de um tipo desligado: `ve:tx-draw` mediana 5,5 ms com 140 textos e 9,9 ms com 310 (20 seleções, Chromium, 1440×900).
- measured — Tab entre linhas do campo aberto e ligar "Só textos": 1 `ve:tx-draw`, como antes.
