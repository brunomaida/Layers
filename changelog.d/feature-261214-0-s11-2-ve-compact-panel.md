---
adr: none
---

### Added
- `ve/`: lápis na linha de texto, para abrir o editor sem saber o atalho. (#108)
- `ve/`: alça de altura da lista (arraste, ↑ ↓, duplo clique volta ao padrão), lembrada neste navegador. (#108)

### Changed
- `ve/`: topo do painel em ícones, de 8 para 3 linhas (4 no pior caso). (#108)
- `ve/`: a aba "Textos" sai; a chave "Só textos", na seção Camadas, mostra a lista de textos. (#108)
- `ve/`: editor na linha só com os campos, um por idioma do host, o da página primeiro. (#108)
- `ve/`: com o editor na linha aberto, o inspetor desabilita os campos do mesmo texto. (#108)
- `ve/`: barras de rolagem finas e no tema dentro do painel. (#108)

### Perf
- measured — 1.523 elementos, chave desligada: `ve:tx-extract` mediana 5,7 e 6,1 ms em duas rodadas de 20 leituras (orçamento estimado 8 ms), sem desenho.
- measured — chave desligada, arraste de 2,5 a 3 s: mover de bloco e controle deslizante, 1 leitura ao soltar; deslocar, redimensionar e arrastar o rótulo, nenhuma.
- measured — chave ligada, 610 textos: cada edição confirmada no inspetor lê (mediana 5,5 ms) e redesenha a lista (3,6 ms), porque as duas ficam na tela.
- measured — chave ligada: nos campos de texto e de atributo e no seletor de cor do inspetor, 10 eventos `input` seguidos (um por frame) fazem 1 leitura, 150 ms depois do último (antes, 10); com a chave desligada, 1 leitura no fim. O controle deslizante não lê durante o arraste.
- measured — 401 linhas, todas desenhadas: `ve:tx-draw` mediana 13,4 a 16,1 ms em 6 rodadas de 20 (orçamento 16 ms, sensível à carga); `16b9081`, alternado na mesma máquina, 13,3 a 14,4 ms.
