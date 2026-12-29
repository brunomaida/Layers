---
adr: none
---

### Added
- Começo da tela nova, a Mesa de luz, em `?ui=mesa`: por enquanto só o cabeçalho e o palco plano, com cores e fontes próprias. Sem o parâmetro, a tela atual continua igual; as preferências salvas e o `layers-config.json` exportado ganham a chave `mesa`. (S12.4a)
- O motor já edita, prova e grava as regras de `:hover`, foco e clique com o estado forçado. Ainda não há controle na tela para ligar um estado.
- Uma mudança de estado pendente volta ao reabrir o projeto e pode ser gravada.
- Lista de paridade (`docs/s12-parity.md`) das 58 funções do Layers; spec e plano da S12.4a.

### Perf
- measured — `proveLayout` em `plain-admin`, mediana de 5: 25,7 ms sem mudança de estado (antes 24,8 e 26,2); 56,4 ms com uma.
- measured — órbita no `traval`: tempo da thread principal por movimento do mouse na Mesa é 0,22 a 0,29 do da tela atual (limite 1,1).
- measured — prova de 1500 elementos sem estado, 10 rodadas alternadas: mediana das repetições 135 → 136 ms; terceiro quartil 144 → 194 ms, causa não identificada (orçamento 1000 ms).
