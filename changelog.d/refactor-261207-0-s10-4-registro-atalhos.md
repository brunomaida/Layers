---
adr: none
---

### Changed
- Editor do `ve/`: as teclas e os nomes delas nas dicas vêm de uma tabela única, `VE.keys`; nada muda no uso, salvo um `keydown` sem `key` fora de um campo de texto (evento sintético), que antes gerava erro no console e agora é ignorado. (#103)

### Perf
- estimated — cada `keydown` com o editor aberto monta um objeto de contexto e varre ~35 entradas; custo irrelevante à taxa de repetição do teclado; o runtime dos visitantes não muda.
