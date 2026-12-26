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

### Perf
- measured — `plain-admin`, 657 elementos (`Origin_AssignPlainAdmin_UnderBudget`, mediana de 3): `assignOrigins` 84,1 ms e `buildOrigin` 77,4 ms na suíte; 122,6 e 126,4 ms com o teste sozinho. Orçamento: 300 ms.
- measured — `scan/1500-tags-ms` 65,7 ms (orçamento 300 ms). `LayoutSwitch_CostsNoMoreThanColdLoad` dura 10,5 s na branch e 10,9 s em `develop`.
