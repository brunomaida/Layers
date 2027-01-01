---
adr: updated
---

### Changed
- O palco mostra a página como o navegador: `<html>` e `<body>` do projeto existem nele, com classes, atributos e a margem padrão de 8px. (S12.16)
- O fundo da página aparece atrás do elemento raiz, na página inteira, também no Espalhar; página sem fundo próprio fica branca, ou escura com `color-scheme: dark`. (S12.16)
- Regras de `html{}` não são mais editáveis pelo painel. Um ajuste salvo para uma delas fica na lista com o motivo e não é gravado. (S12.16)
- Interagir (`layers.json`) alcança `body` e `html`, com um ou com vários filhos no `<body>`. (S12.16)
- O snapshot guarda todos os atributos do `<body>`, não só a classe, menos `on*`. (S12.16)

### Fixed
- Uma edição numa página com classe no `<body>` vai para a regra que vence no navegador. (S12.16)
  Root-cause: #NA · Regression-test: e2e/page-fidelity.spec.js::Edit_BodyAttributesRuleWins_TargetsItAndIsProven
- Regras de `body` e `html` têm na prévia e na prova a força de uma tag, não a de uma classe. (S12.16)
  Root-cause: #NA · Regression-test: e2e/page-fidelity.spec.js::Proof_StateRuleOfThePageTag_HasTheStrengthOfATag
- Texto, fonte e cor do Layers não vazam para o projeto, e trocar de tema não muda as cores dele. (S12.16)
  Root-cause: #NA · Regression-test: e2e/page-fidelity.spec.js::Theme_Change_KeepsThePageColors

### Perf
- measured — leitura de 1.500 nós, mediana de 3 rodadas alternadas: 40 ms em `develop`, 44,6 ms na branch (orçamento 300 ms). (S12.16)
- measured — recarregar e trocar de layout com 1.500 nós: 343 e 327 ms em `develop`, 146 e 146 ms na branch. (S12.16)
- measured — reescrita dos seletores na maior folha das fixtures (`materialdesignicons`), uma vez por carga: 31,2 ms em `develop`, 36,3 ms na branch. (S12.16)
- measured — girar com Espalhar ligado e três layouts, em máquina sem GPU: 21,8 ms por quadro em `develop`, 26,5 ms na branch; o tempo de script não mudou. (S12.16)
