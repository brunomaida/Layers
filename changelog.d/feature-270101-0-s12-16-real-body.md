---
adr: updated
---

### Changed
- O palco monta a página como o navegador: `<html>` e `<body>` do projeto existem nele, com classes, atributos e a margem padrão de 8px. (S12.16)
- O fundo da página aparece atrás do elemento raiz, na página inteira, também no Espalhar; página sem fundo próprio fica branca, ou escura com `color-scheme: dark`. (S12.16)
- Regras de `html{}` não são mais editáveis pelo painel. Um ajuste salvo para uma delas fica na lista, mas não é gravado, e o motivo só aparece ao salvar ou exportar; a janela de diff ainda o mostra como se fosse gravado. Editar de novo a propriedade tira só o elemento raiz do ajuste. (S12.16)
- Regressão visível: um `<body>` com vários filhos e `min-height:100vh` segue agora a altura da janela do editor, não a do layout. O de `axai` passa de 1600 a 760px numa janela de 760. (S12.16)
- Interagir (`layers.json`) alcança `body` e `html`, com um ou com vários filhos no `<body>`. (S12.16)
- O snapshot guarda todos os atributos do `<body>`, não só a classe, menos `on*`. (S12.16)

### Fixed
- Uma edição numa página com classe no `<body>` vai para a regra que vence no navegador. (S12.16)
  Root-cause: #NA · Regression-test: e2e/page-fidelity.spec.js::Edit_BodyAttributesRuleWins_TargetsItAndIsProven
- Regras de `body` e `html` têm na prévia e na prova a força de uma tag, não a de uma classe. (S12.16)
  Root-cause: #NA · Regression-test: e2e/page-fidelity.spec.js::Proof_StateRuleOfThePageTag_HasTheStrengthOfATag
- Fonte, cor e tamanho de texto do Layers não são mais herdados pelo projeto, nem mudam com o tema. Continuam de fora `rem` e variáveis `--*` que só o Layers define (`docs/superpowers/specs/2026-12-30-s12-16-real-body-design.md`, § Limites). (S12.16)
  Root-cause: #NA · Regression-test: e2e/page-fidelity.spec.js::Theme_Change_KeepsThePageColors
- Um endereço remoto escrito como texto dentro de `image-set()` é tirado do palco, como já era em `url()`. (S12.16)
  Root-cause: #NA · Regression-test: e2e/page-fidelity.spec.js::Stage_RemoteStringInImageSet_IsDropped

### Perf
- measured — leitura de 1.500 nós, mediana de 3 rodadas alternadas: 40 ms em `develop`, 44,6 ms na branch (orçamento 300 ms). (S12.16)
- measured — recarregar e trocar de layout com 1.500 nós: 343 e 327 ms em `develop`, 146 e 146 ms na branch; causa da diferença não investigada. (S12.16)
- measured — reescrita dos seletores na maior folha das fixtures (`materialdesignicons`), uma vez por carga: 31,2 ms em `develop`, 36,3 ms na branch. (S12.16)
- measured — girar com Espalhar ligado e três layouts, em máquina sem GPU: 21,8 ms por quadro em `develop`, 26,5 ms na branch; o tempo de script não mudou. (S12.16)
