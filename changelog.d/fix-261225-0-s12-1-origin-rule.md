---
adr: updated
---

### Fixed
- Cada propriedade é gravada na regra que manda nela, não na primeira classe do elemento ou de um ancestral. (S12.1)
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Origin_EgCornersAllEqual_WritesTheRuleThatWinsAndLeavesContainerIntact
- Blocos com o mesmo seletor não caem mais no primeiro; um `.css` mudado fora do Layers é recusado com aviso.
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Origin_OutsideEditBeforeDraft_WritesNothing
- O `*` do projeto tem na prévia a força que o navegador dá; a geometria do palco muda nesses projetos.
  Root-cause: #NA · Regression-test: test/layers-core.test.js::UniversalViraDescendente
- "Todos iguais" e "Só este" alcançam quem a prévia mostra; ajustes em `.css` salvos por versão anterior caem com aviso.
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Origin_AllEqual_SkipsNodesAnotherRuleWins
- Com vários ajustes no mesmo elemento, a prévia mostra o que vence no arquivo.
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Origin_FileOrder_BothApproved_TheFileOnDiskGivesThePreview
- Aprovar ou Reverter que não gravou avisa e não mostra sucesso.
  Root-cause: #NA · Regression-test: e2e/origin-rule.spec.js::Approve_NothingWritten_StaysOnTheDraftWithAWarning

### Perf
- measured — `plain-admin`, 657 elementos: `assignOrigins` 99,8 ms e `buildOrigin` 91,9 ms na suíte final (orçamento 300 ms).
- measured — carga até a árvore aparecer, mediana de 9, `develop` contra a branch: `plain-admin` 859 e 1143 ms, `ecommerce-jsx` 647 e 763 ms.
