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
- measured — chave ligada: um campo de texto do inspetor lê e redesenha a cada tecla (10 teclas, 10 de cada); com a chave desligada, 1 leitura no fim.
- measured — 401 linhas, todas desenhadas: `ve:tx-draw` 11,6 a 12,1 ms com o lápis em CSS (antes 10,0 a 10,7 ms; orçamento 16 ms).
