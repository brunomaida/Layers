---
adr: updated
---

### Fixed
- Cada propriedade é gravada na regra que de fato manda nela, e não na primeira classe do elemento ou de um ancestral. (S12.1)
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Origin_EgCornersAllEqual_WritesTheRuleThatWinsAndLeavesContainerIntact
- Dois blocos com o mesmo seletor não caem mais no primeiro; um `.css` mudado fora do Layers é recusado com aviso.
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Origin_OutsideEditBeforeDraft_WritesNothing
- A prévia dá ao `*` do projeto a força que o navegador dá; a geometria no palco muda em projetos que usam `*`.
  Root-cause: #NA · Regression-test: test/layers-core.test.js::UniversalViraDescendente
- "Todos iguais" e "Só este" alcançam quem a prévia mostra; ajustes em `.css` salvos por versão anterior são descartados com aviso.
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Origin_AllEqual_SkipsNodesAnotherRuleWins
- Um ajuste não vai mais para o `<style>` do mock, que nunca é gravado, quando há um `.css` onde ele pode ficar.
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Origin_MockStyleOwnRule_EditGoesToTheCssRule
- Com vários ajustes no mesmo elemento, a prévia mostra o que vence no arquivo, também depois de desfazer, reverter e recarregar.
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Origin_FileOrder_BothApproved_TheFileOnDiskGivesThePreview
- Aprovar que não gravou nada fica no rascunho e diz por quê; o bloco de commit lista só os arquivos gravados.
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Approve_NothingWritten_StaysOnTheDraftWithAWarning
- Reverter que não conseguiu gravar avisa, mantém a entrada no histórico e não mostra o valor antigo como restaurado.
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Rollback_WriteFails_KeepsTheEntryAndTheApprovedValue

### Perf
- measured — `plain-admin`, 657 elementos (`Origin_AssignPlainAdmin_UnderBudget`, mediana de 3): `assignOrigins` 84,1 ms e `buildOrigin` 77,4 ms na suíte; 122,6 e 126,4 ms com o teste sozinho. Orçamento: 300 ms.
- measured — `scan/1500-tags-ms` 65,7 ms (orçamento 300 ms). `LayoutSwitch_CostsNoMoreThanColdLoad` dura 10,5 s na branch e 10,9 s em `develop`.
- measured — carga do projeto até a árvore aparecer, mediana de 9, Chromium, `develop` contra a branch: `plain-admin` 859 ms e 1143 ms, `ecommerce-jsx` 647 ms e 763 ms. A revisão final, com outro método e antes das últimas correções, mediu 1317 e 1558 ms, 1169 e 1279 ms. As correções custam até 35 ms na carga (1108 e 750 ms antes delas).
