---
adr: none
---

### Fixed
- O filtro do HTML de projeto testa cada endereço sem caracteres de controle e com `\` lida como `/`, um pouco mais rígido que o navegador. Antes, um endereço de script ou remoto disfarçado passava. (S12.14)
- Animação SVG que escreve em `href` é removida ao abrir o projeto; as outras animações ficam. (S12.14)

### Perf
- estimated — duas substituições por atributo de URL, só ao abrir o projeto; nada muda por quadro nem por edição.
