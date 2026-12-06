---
adr: none
---

### Added
- Editor do `ve/`: as edições ficam em rascunho neste navegador; "Revisar" lista o que difere do publicado, cada mudança pode voltar ao publicado e "Aprovar e publicar" publica o rascunho. Vale para hosts com `store.published` e `store.publish`; os demais ficam como antes. (#102)

### Perf
- N/A — a diferença é calculada no editor do dono, só com a revisão ligada; o runtime dos visitantes não ganha código além de dois helpers movidos.
