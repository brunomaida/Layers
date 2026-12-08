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

### Perf
- measured — fixture `plain.html`: 610 B sem o VE, 337312 B injetada.
- measured — o visitante compila só o runtime e o adaptador, 21461 B; o editor vai como texto inerte e é compilado no primeiro clique do dono.
- measured — DOMContentLoaded, mediana em duas rodadas (n=40 cada, Playwright `page.route`, sem custo de rede): 6.9 e 7.9 ms sem o VE, 18.5 e 22.4 ms injetada.
