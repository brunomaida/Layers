---
adr: none
---

### Added
- `ve/tools/ve-inject.mjs`: um comando embute o editor visual num HTML comum e gera um arquivo só; `--remove` o retira. (#106)
- `ve/adapters/generic.js`: o visitante vê as edições embutidas; o dono abre o editor com `#ve-edit`. (#106)
- Editor do `ve/`: modo só exportar (`publish: false`) e `store.consumed`, para páginas que não publicam. (#106)
- Guia `ve/docs/embutir.md` e o caminho "Página injetada" em `ve/docs/aplicar-no-fonte.md`. (#106)

### Fixed
- Adaptador de exemplo do `ve/`: uma cópia com outro nome não abria o editor. (#106)
  Root-cause: #106 · Regression-test: ve/e2e/ve-adapter-path.spec.js::adapterPath_RenamedCopy_OpensEditor
- Editor do `ve/`: a faixa do rascunho dizia que ele foi salvo depois de o armazenamento recusar a gravação. (#106)
  Root-cause: #NA · Regression-test: ve/e2e/ve-inject.spec.js::inject_NoLocalStorage_StillExports
- `ve-inject.mjs`: uma cópia injetada velha como entrada não desfaz mais a camada da saída sem `--force`. (#106)
  Root-cause: #106 · Regression-test: ve/test/ve-inject.test.js::cli_OldInjectedInputOverNewerOutput_Exit2
- Procedimento "Página injetada": reinjetar uma lista já embutida mantém o `consumed`, para a mudança não ser aplicada duas vezes. (#106)
  Root-cause: #106 · Regression-test: manual, comandos de `ve/docs/aplicar-no-fonte.md` rodados em cópias descartáveis
- Editor do `ve/`: o aviso de exportação não reconhecida aparece também quando o estado embutido mudou. (#106)
  Root-cause: #106 · Regression-test: ve/e2e/ve-export-only.spec.js::exportOnly_UnknownConsumedAndStateChanged_ShowsUnknownExport
- Editor do `ve/`: descartar o rascunho com a gravação recusada não esconde mais o aviso na próxima abertura. (#106)
  Root-cause: #106 · Regression-test: ve/e2e/ve-export-only.spec.js::exportOnly_DiscardWithFailedSave_WarnsAgainOnReload

### Perf
- measured — fixture `plain.html`: 610 B sem o VE, 337312 B injetada.
- measured — o visitante compila só o runtime e o adaptador, 21461 B; o editor vai como texto inerte e é compilado no primeiro clique do dono.
- measured — DOMContentLoaded, mediana em duas rodadas (n=40 cada, Playwright `page.route`, sem custo de rede): 6.9 e 7.9 ms sem o VE, 18.5 e 22.4 ms injetada.
