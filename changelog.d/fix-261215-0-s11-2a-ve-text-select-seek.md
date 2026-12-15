---
adr: none
---

### Fixed
- `ve/`: com "Só textos" ligado, selecionar um elemento na página abre a etapa e o grupo, desenha a linha e rola até ela, como na árvore completa. (S11.2a)
- `ve/`: o texto do selecionado aparece mesmo quando o tipo dele está desligado no filtro; o filtro salvo não muda. (S11.2a)

### Perf
- measured — a cada mudança de seleção com "Só textos" ligado há um redesenho da lista (antes, só a troca de classe): `ve:tx-draw` mediana 5,6 ms com 140 textos e 10,2 ms com 310 (20 seleções cada, Chromium, 1440×900). Redesenho sem mudança de seleção não muda.
