---
type: adr
solution: Layers
status: draft
---

# Rascunho de ADR: `ve/` como subprojeto do Layers

Rascunho para `docs/architecture-decisions.md` da raiz, no formato de lá. Revise pelo processo antes de mover.

## 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`, isolado do app

**Contexto.**
- O editor visual nasceu dentro do site bm (artefato) e virou um módulo: runtime, editor e adaptador, com estado JSON v4.
- Ele resolve a outra metade do problema do Layers: editar ao vivo dentro da página, em vez de ler o projeto de fora.
- O `CLAUDE.md` da raiz define `index.html` + `support.js` como o app inteiro.

**Decisão.**
- **Local:** `ve/` é um entregável separado no mesmo repo. O app não o carrega e ele não depende do app em tempo de execução.
- **Código:** ES2020 sem módulos e sem build. O núcleo (`lib/layers-core.js`) segue ES5/UMD.
- **Testes:** configs próprias (`ve/vitest.config.js`, `ve/playwright.config.js`), fora do `npm test` e do `testDir` da raiz. O commit que toca `ve/` roda também o unit de VE.
- **Visual:** a regra de visual congelado vale para o app, não para `ve/`.
- **Rede:** VE não faz requisição externa; o host fornece o `store`.
- **Lógica compartilhada:** `ancestorAt`, `ctxMenuModel`, `countUses` e a ideia de pendência com hash estão hoje **copiadas e adaptadas** em `ve-editor.js`. Unificar com `lib/layers-core.js` fica para uma leaf própria, que decide entre carregar o núcleo inteiro só para o dono (127 KB) e extrair um núcleo menor compartilhado.

**Consequências.**
- Dois entregáveis no repo, cada um com seus testes.
- Uma correção de lógica compartilhada exige mexer nos dois lugares até a leaf de unificação.
- O `CLAUDE.md` da raiz ganha uma linha apontando para `ve/CLAUDE.md`.
- O roadmap ganha a fase de VE.

**Alternativas descartadas.**
- **Repo próprio (`visual-editor`):** perde o reuso do núcleo e a proximidade com a ponte de gravação.
- **Dentro do `index.html`:** o app é React com estilo inline e visual congelado, e VE precisa rodar sem React em qualquer host.
