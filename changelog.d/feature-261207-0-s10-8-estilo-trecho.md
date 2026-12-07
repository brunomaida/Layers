---
adr: none
---

### Added
- Editor do `ve/`: botão "Destacar trecho" sob o campo de texto grava `==trecho==` em volta da seleção (ou tira), nos textos em que o adaptador declara `text.marks`. (#104)

### Fixed
- Editor do `ve/`: um Ctrl+Z ou refazer no campo de texto do painel que traria um valor que o campo nunca teve para o elemento e idioma mostrados agora é ignorado, também em textos não vinculados. Antes, o texto de um elemento podia ser gravado em outro. (#104)
  Root-cause: #NA · Regression-test: ve/e2e/ve-mark.spec.js::undo_AfterElementSwitched_OtherTextUnchanged
- Editor do `ve/`: um campo de texto do painel com foco agora é atualizado quando passa a mostrar outro elemento ou idioma. Antes, o texto antigo podia ser gravado no novo. (#104)
  Root-cause: #NA · Regression-test: ve/e2e/ve-mark.spec.js::blur_LanguageSwappedUnderFocus_NeverWritesOtherLanguage

### Perf
- estimated — a cada mudança de seleção, digitação ou preenchimento do painel, até 2 chamadas de `text.marks` e 2 de `VE.mark` (até 4 passadas de expressão regular sobre textos curtos), e o preenchimento do painel chama `text.marks` mais uma vez para a dica; cada campo guarda os valores que teve para o elemento e idioma mostrados (um texto por tecla, até mudar o elemento selecionado ou o idioma), custo irrelevante em textos curtos; o runtime dos visitantes não muda.
