---
title: "S10.1 — Importar o subprojeto ve/ — design"
type: spec
solution: Layers
status: implemented
created: 2026-12-05
---

# S10.1 — Importar o subprojeto `ve/` — design

Pedido: [text spec](../../text-specs/2026-12-05-s10-1-importar-ve.md). Plano: [S10.1](../plans/2026-12-05-s10-1-importar-ve.md). Decisão: [ADRs](../../architecture-decisions.md). Issue #101.

## Intenção

`ve/` é o editor visual embutível: uma página carrega o runtime, e o dono carrega o editor para editar ao vivo. Ele cobre a metade que o app Layers não cobre, que lê o projeto de fora. Esta leaf o coloca sob versionamento e abre a fase S10.

## Objetivos

- ADR que aceita `ve/` como subprojeto isolado.
- Fase S10 no roadmap, com `S10.1` a `S10.6`.
- `ve/` commitado como está e uma linha no `CLAUDE.md` da raiz.
- Raiz intacta: `npm test` com a mesma contagem (7 arquivos, 703 testes).

## Não objetivos

- Mudar qualquer arquivo de `ve/`, inclusive o rascunho da ADR e a seção de pendências de `ve/CLAUDE.md`.
- `docs/TOPOLOGY.md`, `docs/ARCHITECTURE.md` ou hook que force o unit de VE.

## Abordagens

| Opção | Troca | Escolha |
|---|---|---|
| Subprojeto `ve/` no mesmo repo, isolado | Dois entregáveis; lógica compartilhada duplicada até a S10.2 | **Escolhida** (ADR) |
| Repo próprio | Perde o reuso do núcleo e a proximidade com a ponte de gravação | Descartada |
| Dentro do `index.html` | VE precisa rodar sem React em qualquer host | Descartada |

## Design: Architecture & Flows

> As-built: see D1

```
Layers/
┌──────────────────────────────┐          ┌──────────────────────────────┐
│ APP (sem mudança)            │          │ ve/  [novo no git]           │
│ index.html · support.js      │          │ ve-runtime.js (visitantes)   │
│ lib/layers-core.js (classic) │ ┄cópia┄▶ │ ve-editor.js/.css (dono)     │
│ test/ · e2e/                 │ adaptada │ adapters/ · fixtures/        │
│ gate: npm test               │          │ test/ · e2e/ (configs de ve) │
└──────────────────────────────┘          └──────────────────────────────┘
        ▲                                              │
        └──── S10.5: ponte para o CSS de origem ───────┘   (futuro)
```

## Restrições

> As-built: see D2

- Fora de `ve/`: ADR, roadmap (e os arquivos gerados), fragmento de changelog, uma linha no `CLAUDE.md` e os docs do processo.
- Gates nesta ordem: `npm test`; `npx vitest run --config ve/vitest.config.js` (8); `npx playwright test --config ve/playwright.config.js` (2).
- Repositório público: o push publica `ve/`, inclusive o adaptador e o fixture do site bm.

## Deixado para as próximas leaves

| Leaf | Assunto |
|---|---|
| S10.2 | Unificar a lógica compartilhada com `lib/layers-core.js` |
| S10.3 | Revisão antes de publicar (mock antes da spec) |
| S10.4 | Registro único de ações e atalhos |
| S10.5 | Ponte para gravar no CSS de origem (mock antes da spec) |
| S10.6 | Embutir em artefatos e mocks, com a correção do caminho do editor em `adapters/example.js` |

## As-built deviations

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| D1 | ADR "Código"; diagrama | Núcleo "ES5/UMD" | Estilo `var`/`function` num script clássico; o núcleo usa `const` e `async` | spec-error | review | 4aa15fb |
| D2 | Linha no `CLAUDE.md` | "ao trabalhar nele, siga ve/CLAUDE.md" | A linha diz que os overrides de lá valem só dentro de `ve/` | review-finding | review | 619818a |

Pendências sem leaf própria, mantidas por `ve/` ter entrado como está: a tabela "Pendências já conhecidas" do [plano](../plans/2026-12-05-s10-1-importar-ve.md).
