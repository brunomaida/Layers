---
adr: updated
---

### Changed
- O palco monta o `<html>` e o `<body>` do projeto, com atributos e margem de 8px. (S12.16)
- O fundo da página cobre a página inteira, também no Espalhar; sem fundo próprio, fica branca. (S12.16)
- Regras de `html{}` não são editáveis. Um ajuste salvo fica na lista e não é gravado; o motivo aparece ao salvar. (S12.16)
- Regressão visível: `<body>` com vários filhos e `min-height:100vh` segue a janela do editor (`axai`: 1600 para 760px). (S12.16)
- Interagir alcança `body` e `html`; o snapshot guarda os atributos do `<body>`, menos `on*`. (S12.16)

### Fixed
- Edição em página com classe no `<body>` vai para a regra que vence no navegador. (S12.16)
  Root-cause: #NA · Regression-test: page-fidelity::Edit_BodyAttributesRuleWins_TargetsItAndIsProven
- Regras de `body` e `html` têm na prévia e na prova a força de uma tag. (S12.16)
  Root-cause: #NA · Regression-test: page-fidelity::Proof_StateRuleOfThePageTag_HasTheStrengthOfATag
- O projeto não herda mais fonte, cor e tamanho de texto do Layers (fora `rem` e `--*`). (S12.16)
  Root-cause: #NA · Regression-test: page-fidelity::Theme_Change_KeepsThePageColors
- Endereço remoto em texto dentro de `image-set()` sai do palco, como em `url()`. (S12.16)
  Root-cause: #NA · Regression-test: page-fidelity::Stage_RemoteStringInImageSet_IsDropped

### Perf
- measured — leitura de 1.500 nós: 40 para 44,6 ms (orçamento 300). (S12.16)
- measured — recarregar e trocar de layout: 343 e 327 para 146 ms; causa não investigada. (S12.16)
- measured — reescrita dos seletores na maior folha: 31,2 para 36,3 ms por carga. (S12.16)
- measured — girar com Espalhar, sem GPU: 21,8 para 26,5 ms por quadro. (S12.16)
