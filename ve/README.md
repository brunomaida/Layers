---
title: "layers-ve"
type: readme
solution: Layers
---

# layers-ve

Editor visual embutível. Uma página carrega o **runtime**, que aplica as edições salvas para todos os visitantes. O dono carrega também o **editor** sob demanda e edita a página ao vivo. Ele vê as camadas por parte, um inspetor só com o que está definido, controles na própria página e uma vista 3D explodida, e salva tudo num estado JSON.

Origem: o editor do site bm (artefato "Bruno Maida", v1), em 05/12/2026. Comparação com o app Layers em [docs/comparacao-layers-ve.md](docs/comparacao-layers-ve.md).

## Arquivos

| Caminho | Papel |
|---|---|
| `ve-runtime.js` | `VE.apply`, `VE.css`, `VE.around`, `VE.norm`, `VE.count`. Sem UI, sem dependência. Carrega no `<body>`. |
| `ve-editor.js`, `ve-editor.css` | `VE.mount(adapter)` → `ed.toggle()`, `ed.select(el)`, `ed.json()`, `ed.css()`… Só para o dono. |
| `ve-state.schema.json` | Estado v4 (lê v2 e v3). |
| `adapters/example.js` | Adaptador mínimo comentado: estado em `localStorage`, dono por `?owner`, editor carregado no primeiro uso. |
| `adapters/bm-site.js` | Adaptador real do site bm, como referência. Depende do build do site (`/*@VE*/`) e não roda sozinho. |
| `fixtures/host.html` | Página host dos testes e2e. |
| `fixtures/stale.html`, `fixtures/stale-adapter.js` | Página host dos testes da checagem de edições velhas (`e2e/ve-stale.spec.js`). |
| `fixtures/bm-style.v3.json` | Estado publicado do site bm: fixture de compatibilidade (v3) e baseline do CSS. |
| `test/`, `e2e/` | Vitest e Playwright do subprojeto, fora dos gates da raiz. |
| `tools/serve.mjs` | Servidor estático de `ve/` para os e2e (porta 5181). |
| `docs/` | Comparação com o Layers, arquitetura, rascunho da ADR e briefing. |

## Plugar numa página

```html
<body>
  …
  <script src="ve/ve-runtime.js"></script>     <!-- no <body>: todos os visitantes -->
  <script src="ve/adapters/meu-host.js"></script>  <!-- VE.apply(estado) + VE.mount(...) só para o dono -->
</body>
```

- **Desplugar o editor:** tire o `VE.mount` do adaptador. O runtime continua aplicando as edições.
- **Desplugar tudo:** tire os dois scripts.
- **Release estático:** `VE.css(state, scopes)` é puro e roda no node. O build do host embute o CSS e passa só `mov`, `dup` e `txt` ao runtime, como faz o `build.py --release` do bm.

## Testes (na raiz do repo)

```
npx vitest run --config ve/vitest.config.js
npx playwright test --config ve/playwright.config.js
```
