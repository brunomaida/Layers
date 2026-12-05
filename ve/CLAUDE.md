---
type: guide
solution: Layers
---

# layers-ve — instruções para o Claude Code

Subprojeto do Layers: o editor visual que se embute em páginas e artefatos (runtime + editor + adaptador). Leia primeiro [README.md](README.md) e o cabeçalho de `ve-runtime.js` e de `ve-editor.js`, que documentam a API.

Este arquivo vale para `ve/`. As regras do `CLAUDE.md` da raiz continuam valendo, exceto as que estão em **Overrides**. Abra a sessão com o diretório de trabalho em `ve/`: o Claude Code carrega os dois arquivos.

## Escopo (hard)

- Trabalho em VE mexe só em `ve/`. Nada na raiz: `index.html`, `support.js`, `lib/`, `test/`, `e2e/`, `package.json` e configs.
- Se uma mudança em VE pedir algo da raiz, pare e registre como decisão. Exemplos: compartilhar código de `lib/layers-core.js`, adicionar dependência, ligar os testes de VE no gate da raiz.
- O app Layers nunca carrega `ve/`. VE nunca depende do app em tempo de execução.

## Overrides do `CLAUDE.md` da raiz (só dentro de `ve/`)

| Regra da raiz | Em `ve/` |
|---|---|
| "index.html + support.js são o app inteiro" | VE é um entregável separado: `ve-runtime.js`, `ve-editor.js`/`.css`, `ve-state.schema.json`, `adapters/`. |
| "Visual congelado" (dock, painéis) | Não se aplica: VE tem visual próprio. Ele segue congelado no app. |
| "Estilo inline" | `ve-editor.css` é um arquivo próprio; o editor não usa React. |
| Estilo de código ES5 do núcleo (`var`/`function`, UMD) | ES2020 sem módulos (`const`, arrow, IIFE que publica `VE` em `window`/`globalThis`), sem dependência e sem build. |
| Commit gate `npm test` | Rode `npm test` (a raiz, intacta) **e** `npx vitest run --config ve/vitest.config.js`. |

## Contratos que não podem quebrar

- **Estado salvo.**
  - v4 é superset: o runtime lê v2, v3 e v4 sem migração.
  - Mudou o formato? Atualize `ve-state.schema.json` e acrescente um caso em `test/ve-runtime.test.js`.
- **Baseline do site bm.**
  - `VE.css(VE.norm(fixtures/bm-style.v3.json))` tem 9671 bytes e sha256 `877d40e401e3f248…`, o mesmo CSS que o `build.py --release` do site embutiu em 2026-12-05.
  - Se essa saída mudar, a mudança tem que ser intencional e registrada no changelog.
- **Runtime para visitantes.**
  - Sem UI, sem rede, sem dependência, idempotente (`VE.apply` pode rodar de novo após o host re-renderizar).
  - Carrega no `<body>`, porque observa `document.body` ao carregar.
  - O editor só carrega para o dono, sob demanda.
- **Nada apagado sozinho.**
  - Edições velhas (alvo sumiu ou mudou) são marcadas "a confirmar" pela impressão `fp`.
  - Só a ação do dono descarta ou atualiza.

## Testes

- **Unit:** `npx vitest run --config ve/vitest.config.js`, na raiz do repo. Arquivos em `ve/test/`, nomes `Metodo_Cenario_Esperado`.
- **E2E:** `npx playwright test --config ve/playwright.config.js`.
  - Usa servidor estático próprio (`ve/tools/serve.mjs`, porta 5181) e o host de teste `ve/fixtures/host.html`.
  - `CHROME=<caminho>` usa outro Chromium.
- **Isolamento:** a config da raiz não coleta nada disso. O `include` do Vitest é `test/**/*.test.js` na raiz e o `testDir` do Playwright é `e2e/`.
- **Escopo de edição:** só desktop, 1440 px ou mais. O código de edição no celular fica como está, sem novos ajustes.

## Processo

- Branch, leaf, spec, plano e changelog seguem o processo global e o da raiz.
  - Leaves de VE moram no `docs/roadmap.md` do Layers, numa fase própria criada pela ADR do subprojeto.
  - O token da leaf vai no slug da branch, e há um fragmento em `changelog.d/` com `### Perf`.
- Prosa dos docs em PT-BR; comentários e commits em EN.
- Docs do subprojeto em `ve/docs/`, com frontmatter `type`/`solution`.

## Pendente antes do primeiro commit

1. **ADR na raiz** (`docs/architecture-decisions.md`) aceitando `ve/` como subprojeto, com estas decisões: local, estilo ES2020, testes fora do gate da raiz e relação com `lib/layers-core.js`. Rascunho em [docs/adr-draft.md](docs/adr-draft.md).
2. **Fase e leaves de VE no `docs/roadmap.md`,** por `/roadmap`.
3. **Uma linha no `CLAUDE.md` da raiz** apontando para este arquivo (a ADR decide).
