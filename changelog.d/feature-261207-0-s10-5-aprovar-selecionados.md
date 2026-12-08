---
adr: updated
---

### Added
- Editor do `ve/`: em "Revisar" o dono marca as mudanças e publica só as marcadas; o resto segue no rascunho. (#105)
- Editor do `ve/`: exporta as mudanças marcadas, ou as recém-publicadas, como lista `ve-changes/1`. (#105)
- `ve/tools/ve-trim.mjs` e o procedimento `ve/docs/aplicar-no-fonte.md`: o Claude Code leva a lista ao fonte (patch ou branch) e poda a camada. (#105)
- Editor do `ve/`: quando itens saem do publicado, o dono escolhe tirá-los do rascunho ou mantê-los desmarcados. (#105)

### Changed
- Obrigação do host (`ve/`): `store.publish()` pode receber um estado parcial e não deve trocar o rascunho guardado por ele. (#105)
- Editor do `ve/`: ao publicar com um texto desmarcado, os trechos de página ainda não públicos ficam fora; os itens publicados e a lista exportada podem sair sem o texto no `label`. (#105)

### Perf
- estimated — `VE.review.split` é memorizado pelo rascunho, pelas marcas e pelo publicado e só roda com alguma desmarcada; `list` roda no clique; por repintura, uma consulta num `Set` por grupo.
- estimated — o editor passa a guardar uma cópia do publicado no `localStorage` (chave `.base`) ao carregar e publicar; o runtime dos visitantes e o CSS do baseline bm não mudam.
