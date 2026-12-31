---
adr: none
---

### Added
- Na Mesa (`?ui=mesa`): a coluna Página com Níveis, Árvore e Regras, busca por texto e por valor de cor ou comprimento, e o código da regra na própria linha. (S12.4c)
- Solo e realce de nível, força do destaque, opacidade das demais e três rampas de cor por profundidade.
- Menu do botão direito com as camadas sob o cursor, separar as camadas a partir de um elemento e esconder o que cobre outro.
- Esqueleto da página no palco, com o papel de cada caixa e a intensidade.

### Fixed
- Na Mesa, trocar de layout ou de projeto não leva as marcas de câmera, ramo e isolamento do anterior.
- Na Mesa, com o último projeto ainda por abrir, mexer no palco não troca a câmera guardada dele.
- Na Mesa, levar o Plano a 0 não perde mais a distância entre camadas.

### Perf
- measured — busca por valor (`1rem`, 4 achados) em 1657 nós: de 80,6 a 127,9 ms em cinco execuções (orçamento 200 ms).
- measured — órbita no `traval` com o esqueleto ligado: tempo da thread principal por movimento do mouse na Mesa é 0,580, 0,665 e 0,693 do da tela atual em três execuções, e 0,606 depois do último ajuste (limite 1,1). Sem o esqueleto: 0,327 e 0,333.
- measured — o primeiro quadro de um arrasto com o esqueleto ligado leva de 150 a 183 ms, contra 83 a 117 ms sem ele (desenho por software num contêiner).
