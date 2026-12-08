---
adr: none
---

### Added
- `ve/tools/ve-inject.mjs`: embute o editor visual num HTML comum, num arquivo só; `--remove` o retira. (#106)
- `ve/adapters/generic.js`: visitante vê o embutido; o dono edita com `#ve-edit`. (#106)
- Editor do `ve/`: modo só exportar (`publish: false`) e `store.consumed`. (#106)
- Guia `ve/docs/embutir.md` e a seção "Página injetada". (#106)

### Fixed
- Adaptador de exemplo do `ve/`: uma cópia com outro nome não abria o editor. (#106)
  Root-cause: #106 · Regression-test: ve/e2e/ve-adapter-path.spec.js::adapterPath_RenamedCopy_OpensEditor
- Editor do `ve/`: a faixa do rascunho dizia que ele foi salvo depois de o armazenamento recusar a gravação. (#106)
  Root-cause: #NA · Regression-test: ve/e2e/ve-inject.spec.js::inject_NoLocalStorage_StillExports
- `ve-inject.mjs`: entrada injetada velha não desfaz mais a camada sem `--force`. (#106)
  Root-cause: #106 · Regression-test: ve/test/ve-inject.test.js::cli_OldInjectedInputOverNewerOutput_Exit2
- "Página injetada": uma lista já embutida mantém o `consumed` e não é aplicada duas vezes. (#106)
  Root-cause: #106 · Regression-test: manual, comandos do doc em cópias
- Editor do `ve/`: o aviso de exportação não reconhecida aparece também quando o estado embutido mudou. (#106)
  Root-cause: #106 · Regression-test: ve/e2e/ve-export-only.spec.js::exportOnly_UnknownConsumedAndStateChanged_ShowsUnknownExport
- Editor do `ve/`: descartar o rascunho com a gravação recusada não esconde mais o aviso na próxima abertura. (#106)
  Root-cause: #106 · Regression-test: ve/e2e/ve-export-only.spec.js::exportOnly_DiscardWithFailedSave_WarnsAgainOnReload

### Perf
- measured — fixture `plain.html`: 610 B sem o VE, 337312 B injetada.
- measured — o visitante compila só o runtime e o adaptador, 21461 B; o editor compila no primeiro clique do dono.
- measured — DOMContentLoaded mediano (2 rodadas, n=40, sem rede): 6.9 e 7.9 ms sem o VE, 18.5 e 22.4 ms injetada.
