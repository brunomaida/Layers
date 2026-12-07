---
title: "S10.4 — Registro único de ações e atalhos — design"
type: spec
solution: Layers
status: implemented
created: 2026-12-07
---

# S10.4 · Registro único de ações e atalhos no `ve/` (design)

Cria `VE.keys` (puro) em `ve/ve-editor.js`, faz o `keydown` global resolver as teclas por ele e tira dele as teclas mostradas no painel "Atalhos" e nas dicas. O comportamento e os textos não mudam.

## Context

Pedido e respostas: [text spec](../../text-specs/2026-12-07-s10-4-registro-atalhos.md). Issue: #103.

O `keydown` global (`ve/ve-editor.js:2292-2317`) é uma cadeia de `if`/`else if` com o contexto embutido: campo de texto, menu aberto, arraste, 3D, foco no painel, modificadores. As mesmas teclas são repetidas à mão no painel "Atalhos" e em `title`s. Não há teste unitário de tecla, e várias não têm E2E.

Reuses: o padrão do `VE.review` (puro, antes do guarda `!VE.rt`, carregado pelo Vitest); a ideia do `LayersCore.ACTIONS` (S3.3), sem compartilhar código; `fixtures/stale.html` e `stale-adapter.js` para o E2E.
ADRs ([registro](../../architecture-decisions.md)): 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/` (lógica compartilhada, revista na S10.2).
Out of scope: teclas configuráveis; a cadeia `data-x` do `onBtn` (só os `title`s mudam de origem); os handlers locais (menus, árvore, spinners, alça, busca, campos numéricos); cliques com modificador; mensagens de status (inclusive "Ctrl+Z desfaz." e "L ou Esc fecha.") e notas em prosa do painel; `lib/layers-core.js`.

## Design: Architecture & Flows

Só o `ve-editor.js` muda de código: a decisão "qual ação é esta tecla" sai do `mount` e vira uma tabela pura.

### Topology

```
┌──────────────────────────────── ve-editor.js ────────────────────────────────┐
│ VE.keys  [NOVO, puro]                    VE.mount  [EDIT]                    │
│  BIND: lista ordenada                      keydown (window, captura)         │
│  resolve(evento, ctx) ◀── evento + ctx ──  keyCtx(alvo)  [NOVO]              │
│         └── entrada | null ──────────────▶ stop(e); RUN[id](arg, e) [NOVO]   │
│  hint(id) ── texto da tecla ─────────────▶ title · rótulo · painel "Atalhos" │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Fluxo de uma tecla

```
editor fechado ─▶ nada                      (antes de montar o ctx)
pergunta aberta + Esc ─▶ askCancel          (vale mesmo digitando)
campo de texto ou menu aberto ─▶ nada
arraste ─▶ Esc: dragCancel · outra: nada    (as demais linhas nem são olhadas)
senão ─▶ primeira entrada de BIND que casa tecla, modificadores e contexto
          ├─ achou ─▶ preventDefault + stopImmediatePropagation + ação
          └─ não ───▶ o evento segue intocado
```

### Mockup: painel "Atalhos" e dicas

A tela fica igual. Os trechos entre `‹›` passam a vir de `hint`; o resto continua escrito à mão. O desenho abrevia o texto; o literal é o de `ve-editor.js:2021`.

```
┌ ▾ Atalhos ───────────────────────────────────────────────────┐
│ Clique num elemento; Shift ou Ctrl + clique soma.            │
│ ‹Enter› = primeiro filho, ‹Shift+Enter› = pai,               │
│ ‹Tab› / ‹Shift+Tab› = vizinho, ‹/› = buscar, ‹L› = 3D.       │
│ ‹Esc› limpa, ‹Delete› remove, ‹Ctrl+Z› / ‹Ctrl+Y› ...,       │
│ Alt + setas trocam a ordem, setas deslocam (Shift = 10),     │
│ ‹Ctrl+D› duplica, ‹Ctrl+C› / ‹Ctrl+X› / ‹Ctrl+V› ...         │
└──────────────────────────────────────────────────────────────┘
```

## Implementation Outline

- **1** — Caracterizar as teclas e os textos de hoje → `ve/e2e/ve-keys.spec.js` verde no código atual, sem mudar o editor.
- **2** — Tabela e resolvedor puros → `VE.keys` e `ve/test/ve-keys.test.js`.
- **3** — Ligar o `keydown` global ao `VE.keys` → cadeia antiga removida.
- **4** — Painel "Atalhos", `title`s e rótulos com `VE.keys.hint` → textos idênticos.
- **5** — Docs e changelog → README, cabeçalho, comparação, briefing, fragmento.

## Abordagens

| Opção | Ganha | Perde | Escolha |
|---|---|---|---|
| Lista ordenada + `resolve` puro no topo de `ve-editor.js` | Cascata testável no Vitest; nenhum arquivo novo nos hosts | `ve-editor.js` cresce | **Escolhida** |
| Mapa tecla → ação, como o `keyAction` do Layers | Menor | Não expressa a cascata de contexto | Não |
| Tabela com funções dentro do `mount` | Sem separar id e execução | Só testável no navegador | Não |
| Arquivo `ve-keys.js` | Arquivo menor | Todo adaptador carrega um terceiro script (recusado na S10.3) | Não |

## Desenho

### `VE.keys`

- `resolve(e, ctx)` recebe o próprio evento (`key`, `ctrlKey`, `metaKey`, `altKey`, `shiftKey`) e devolve a entrada `{ id, arg }` ou `null`.
- Compara `(e.key || '').toLowerCase()`: há `keydown` sem `key` (autofill).

> As-built: see D1

- Cada entrada: `id`, `key` (minúscula), `ctrl` (Ctrl **ou** Meta), `alt`, `shift` (`true`/`false`; ausente = tanto faz), `need` e `not` (campos do `ctx`), `arg`, `hint`.
- **Exatamente uma entrada por `id` declara `hint`** (`redo`: Ctrl+Y; `remove`: Delete; `orderUp`: Alt+↑; `orderDown`: Alt+↓; `x3Close`: Esc). `hint(id)` devolve esse texto.

| Ordem | Teclas | Modificadores | Exige | `id` |
|---|---|---|---|---|
| 0a | Esc | qualquer | `asking` (antes de `typing`/`menu`) | `askCancel` |
| — | `typing` ou `menu` | | devolve `null` | |
| 0b | Esc | qualquer | `drag`; outra tecla no arraste devolve `null` | `dragCancel` |
| 1a | Esc | qualquer | `x3` | `x3Close` |
| 1b | L | sem Ctrl/Alt; Shift tanto faz | `x3` | `x3Close` |
| 2 | setas | sem Ctrl/Alt; Shift tanto faz | `x3`, não `inOwn` | `x3Turn` |
| 3 | L | sem Ctrl/Alt/Shift | | `x3Open` |
| 4 | `/` | sem Ctrl/Alt | | `search` |
| 5 | Enter, Shift+Enter, Tab, Shift+Tab | sem Ctrl/Alt; Shift escolhe o `id` | `sel`, não `inOwn` | `child`, `parent`, `next`, `prev` |
| 6 | D, X, C, V | Ctrl, sem Alt; Shift tanto faz | `sel` (V: também `clip`) | `dup`, `cut`, `copy`, `paste` |
| 7 | ↑ ←, ↓ →, Home, End | Alt; o resto tanto faz | `sel` | `orderUp`, `orderDown`, `orderHome`, `orderEnd` |
| 8 | setas | sem Ctrl | `sel`, não `noNudge` | `nudge` (Shift = 10) |
| 9 | Esc | qualquer | `rvAsk` | `reviewNo` |
| 10 | Esc | qualquer | `confirm` | `removeNo` |
| 11 | Esc | qualquer | `sel` | `deselect` |
| 12 | Delete, Backspace | qualquer | `sel` | `remove` |
| 13 | Shift+Z · Z · Y | Ctrl; Alt tanto faz | | `redo`, `undo`, `redo` |

**Preservado de propósito** (comportamento de hoje, não corrigido nesta leaf): Ctrl+Shift+D/C/X/V agem como sem Shift; Delete, Backspace e Esc valem com qualquer modificador; Ctrl+Alt+Z (AltGr) desfaz e Ctrl+Alt+Y refaz; Alt+seta reordena mesmo com Ctrl ou Shift; Shift+L fecha o 3D mas não o abre.

### No `mount`

O listener continua em `window`, na captura, no mesmo ponto do boot, com `if (!on) return;` **antes** de `keyCtx` (`#edx-cf` só existe depois da primeira abertura).

| Campo do `ctx` | Valor |
|---|---|
| `asking` | `askQ.length > 0` (não a variável `ask`) |
| `typing` | `typing(e.target)` |
| `menu` | `cmIsOpen()` |
| `drag` | `!!drag` |
| `x3` | `X3.on` |
| `inOwn` | `!!(e.target.closest && e.target.closest(OWN))` |
| `noNudge` | `inOwn && !!e.target.closest('#edx-tree, .xb-v, .edx-grip, #edx-3d')` |
| `sel` | `sel.length > 0` |
| `clip` | `!!(clip \|\| cb)` (recortado ou copiado) |
| `rvAsk` | `!!rv.ask` |
| `confirm` | `cfOpen()` |

`RUN` é um objeto `id → função`, montado uma vez, chamando as mesmas funções de hoje.

> As-built: see D2

### Dicas que passam a usar `hint`

| Onde (`ve-editor.js`) | Texto | `id` |
|---|---|---|
| `:693`, `:1073` | "(Esc cancela)" na alça e na zona de soltar | `dragCancel` |
| `:868` | "Cancelar (Esc)" da pergunta | `askCancel` |
| `:1698` | botão "Fechar · Esc" do 3D | `x3Close` |
| `:1815`, `:1822` | pai, duplicar, remover (barra flutuante) | `parent`, `dup`, `remove`, `undo` |
| `:1893` | "Remover este item (Ctrl+Z desfaz)" | `undo` |
| `:1961`, `:1962` | desfazer, refazer, "Camadas em 3D (L)" | `undo`, `redo`, `x3Open` |
| `:1968`, `:1979`, `:2007` | "Limpar" (Esc), os dois "Remover" (Delete) | `deselect`, `remove` |
| `:1974` | placeholder "Buscar elemento ou texto  ( / )" | `search` |
| `:1999` | quatro botões de ordem | `order*` |
| `:2007`, `:2008` | Duplicar, Copiar, Recortar, Colar | `dup`, `copy`, `cut`, `paste` |
| `:2021` | painel "Atalhos" (trechos do mockup) | vários |

Critério: `title`, rótulo e placeholder que nomeiam uma tecla do `keydown` global usam `hint`. Textos compostos são montados no local, como `` `Remover (${hint('remove')}; ${hint('undo')} desfaz)` ``.

## Testes

| Camada | Cobre |
|---|---|
| Playwright `ve/e2e/ve-keys.spec.js` (antes do código) | Ctrl+Y, Ctrl+Shift+Z, Meta+Z; Ctrl+X e V; L, Shift+L e setas no 3D; `/`; Enter, Shift+Enter, Tab, Shift+Tab; Backspace; Alt+Home/End/↑/↓/← (com `display:flex` semeado no grid); nudge 1 e 10, nada com foco na árvore; Esc em 3D, confirmação de remoção, seleção; Esc na pergunta com foco num campo; no arraste, Esc cancela e Delete não remove; textos das dicas literais |
| Sonda no E2E | listener de `keydown` em `document` registra se o evento chegou e o `defaultPrevented` (Ctrl+V sem nada copiado; campo de texto) |
| Existente `ve-review` | Esc na confirmação da revisão (`rvAsk`; o `stale.html` não tem revisão) |
| Vitest `ve/test/ve-keys.test.js`, permanente | casos literais (evento, `ctx`) → `id`, escritos à mão: Esc com `x3`+`rvAsk`+`confirm`+`sel` → `x3Close`; Alt+seta no 3D → `order*`; seta no 3D com `inOwn` e `sel` → `nudge`; Ctrl+V sem `clip` → `null`; Ctrl+Enter → `null`; arraste; guardas; cada preservado; um `hint` por `id`; cada `hint` resolve para o próprio `id` (o teste mapeia Esc→Escape, ↑→ArrowUp, ↓→ArrowDown e monta o `ctx` a partir do `need` da entrada) |
| Vitest temporário (passos 2 e 3) | comparação exaustiva (teclas × modificadores × `ctx`) entre `resolve` e a cadeia antiga copiada **verbatim**; sai depois de verde |

Nomes `Metodo_Cenario_Esperado`.

> As-built: see D3

## Critério de pronto

> As-built: see D4

- `npm test`, `npx vitest run --config ve/vitest.config.js` e `npx playwright test --config ve/playwright.config.js` verdes, o E2E também com `--repeat-each=3`.
- Nenhuma comparação de `e.key` no listener global.
- `ve/README.md` e o cabeçalho de `ve-editor.js` documentam o `VE.keys`; `comparacao-layers-ve.md` e `briefing.md` deixam de marcar o registro como pendente.
- Fragmento em `changelog.d/` com `### Changed` e `### Perf` (estimado: varredura linear de ~30 entradas por `keydown`).

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1-5 | gen | Standard | Workhorse | testes, refactor e docs |
| 5. Rodar as suítes no fim | gen | Mechanical | Executor | rodar comandos e resumir |
| 2, 3. Revisão por task | review | Architectural | Architect | a ordem da cascata é fácil de quebrar |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

> [!DECISION] gh-issue-gate
> Issue-worthy: **Yes** — refactor não trivial em mais de 2 arquivos (critério do gate). Responda "No" para seguir sem issue, como na S10.7.
> Draft to be created (via `gh-issue-gate`):
> - **Title**: `refactor(ve): single keyboard action registry (S10.4)`
> - **Labels**: enhancement
> - **Milestone**: (none)
> - **Body**:
>   - **Context**: the VE editor decides shortcuts in an if/else chain and repeats the key names by hand in the UI.
>   - **Proposal**: a pure `VE.keys` table with the context of each action, read by the global keydown handler and by the shortcut hints. No behaviour or text change.
>   - **Acceptance criteria**: every shortcut behaves as before; hints take their key names from the table; the table is unit tested; keys without coverage get E2E tests.

> [!DECISION] phase-intake
> Classification: **meso** `S10.4` under **S10 Editor visual embutível**, target **Unreleased**.
> Current tree: S10 › S10.1, S10.2, S10.3, S10.7 (done) · **S10.4 (in-progress)** · S10.5, S10.6 (registered).
> Fork of an existing row? **No** (linha já registrada).
> - **Option A**: uma leaf, uma branch (recomendada)

> [!DECISION] execution
> Method: **Subagent-driven**.

## As-built deviations

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| D1 | Desenho › `VE.keys` | `keydown` sem `key` vem do autofill | O autofill tem como alvo um campo, onde o código antigo já retornava cedo; o que muda de fato é o `keydown` sem `key` fora de um campo (evento sintético) | spec-error | review | bb3a5d2 |
| D2 | Desenho › No `mount` | `confirm` = `cfOpen()`, sem mudança na função | `cfOpen` passou a aceitar o painel ausente, porque agora roda em toda tecla | review-finding | review | bb3a5d2 |
| D3 | Testes | Cenários listados na tabela | Dois E2E a mais no listener: `keydown` sem `key` e painel destacado | review-finding | review | bb3a5d2 |
| D4 | Critério de pronto | `briefing.md` deixa de marcar o registro como pendente | `briefing.md` não foi editado: é o prompt original citado | spec-error | impl | 2c38c5e |

Anterior à branch e não tocado: a linha 4 de `ve/docs/comparacao-layers-ve.md` ainda diz "pendente" para a revisão antes de gravar (S10.3, entregue).
