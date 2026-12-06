---
adr: none
---

### Fixed
- Editor do `ve/`: depois de "Descartar", editar o mesmo elemento fazia o aviso da edição descartada voltar. A edição nova não é mais marcada.
  Root-cause: #NA · Regression-test: ve/e2e/ve-stale.spec.js::drop_LegacyKeyReedited_NotFlaggedAndFreshOrigin
- "Manter" ou "Importar" seguidos de Ctrl+Z podiam gravar a `fp` do elemento errado, e o aviso sumia sem ação do dono. Agora ele fica até o dono agir.
  Root-cause: #NA · Regression-test: ve/e2e/ve-stale.spec.js::undo_AfterKeep_StaysFlagged
- Colar uma edição marcada, ou reeditar uma chave com rótulo órfão, marcava a chave nova e depois a confirmava sozinha. Ela não é mais marcada, nem a cópia colada em outro escopo de largura após undo/redo ou recarga.
  Root-cause: #NA · Regression-test: ve/e2e/ve-stale.spec.js::paste_FlaggedKey_CopyNotFlagged
- Uma edição antiga marcada só pelo rótulo da ordem (sem `lab`) era confirmada sem ação do dono ao deslocar o elemento, teclar Ctrl+C ou refazer a ordem, e o aviso não voltava após recarregar. Agora ele fica.
  Root-cause: #NA · Regression-test: ve/e2e/ve-stale.spec.js::staleCheck_OrderLabelKeyNudged_StaysFlagged

### Perf
- N/A — conferência e limpeza por chave editada no commit do editor; nenhum código do app nem do runtime dos visitantes muda.
