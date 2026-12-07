# Implementation Report — s10-4-registro-atalhos

- **Branch:** `refactor/261207-0-s10-4-registro-atalhos`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-07 09:55 → 2026-12-07 11:58
- **Status:** `final`
- **Spec:** [docs\superpowers\specs\2026-12-07-s10-4-registro-atalhos-design.md](../specs/2026-12-07-s10-4-registro-atalhos-design.md)
- **Gerado em:** 2026-12-07 11:58

## Resumo

**S10.4 · Registro único de ações e atalhos no `ve/` (design)**

title: "S10.4 — Registro único de ações e atalhos — design" type: spec solution: Layers status: implemented created: 2026-12-07 Cria `VE.keys` (puro) em `ve/ve-editor.js`, faz o `keydown` global resolver as teclas por ele e tira dele as teclas mostradas no painel "Atalhos" e nas dicas. O comportamento e os textos não mudam. Pedido e respostas: [text spec](../../text-specs/2026-12-07-s10-4-registro-atalhos.md). Issue: #103. O `keydown` global (`ve/ve-editor.js:2292-2317`) é uma cadeia de `if`/`else if` com o contexto embutido: campo de texto, menu aberto, arraste, 3D, foco no painel, modificado…

## Solicitação & Spec

### Solicitação original

---
title: "S10.4 — Registro único de ações e atalhos"
type: text-spec
solution: Layers
created: 2026-12-07
level: meso
---

##### Text spec — Registro único de ações e atalhos no editor do `ve/`

Pedido original, literal, e as respostas que o fecharam.

```text
planejar spec/plan S10.4 (revisado com opus)
Siga com escopo, já revisou ou opus?
```

###### Respostas

| Pergunta | Escolha |
|---|---|
| O que muda para quem usa o editor | Nada: aceito o escopo proposto (reorganização do código) |
| O que entra | Registro único em `ve-editor.js` com o contexto de cada ação; o `keydown` global passa a lê-lo; painel "Atalhos" e dicas tiram as teclas do registro |
| O que fica fora | Teclas configuráveis; handlers locais dos menus, árvore e campos |
| Testes | Vitest no registro; E2E nas teclas hoje sem cobertura |

### Spec definida

**S10.4 · Registro único de ações e atalhos no `ve/` (design)**

title: "S10.4 — Registro único de ações e atalhos — design" type: spec solution: Layers status: implemented created: 2026-12-07 Cria `VE.keys` (puro) em `ve/ve-editor.js`, faz o `keydown` global resolver as teclas por ele e tira dele as teclas mostradas no painel "Atalhos" e nas dicas. O comportamento e os textos não mudam. Pedido e respostas: [text spec](../../text-specs/2026-12-07-s10-4-registro-atalhos.md). Issue: #103. O `keydown` global (`ve/ve-editor.js:2292-2317`) é uma cadeia de `if`/`else if` com o contexto embutido: campo de texto, menu aberto, arraste, 3D, foco no painel, modificado…

[Ver spec completa: `docs\superpowers\specs\2026-12-07-s10-4-registro-atalhos-design.md`](../specs/2026-12-07-s10-4-registro-atalhos-design.md)

## Mudanças

### Added (6)

- `changelog.d/refactor-261207-0-s10-4-registro-atalhos.md` (+9/-0, doc)
- `docs/superpowers/plans/2026-12-07-s10-4-registro-atalhos.md` (+320/-0, doc)
- `docs/superpowers/specs/2026-12-07-s10-4-registro-atalhos-design.md` (+218/-0, test)
- `docs/text-specs/2026-12-07-s10-4-registro-atalhos.md` (+25/-0, doc)
- `ve/e2e/ve-keys.spec.js` (+374/-0, src)
- `ve/test/ve-keys.test.js` (+106/-0, test)

### Changed (6)

- `docs/_index.md` (+5/-4, doc)
- `docs/roadmap.data.json` (+29/-22, doc)
- `docs/roadmap.md` (+1/-1, doc)
- `ve/README.md` (+1/-1, doc)
- `ve/docs/comparacao-layers-ve.md` (+1/-1, doc)
- `ve/ve-editor.js` (+101/-41, src)

### Changelog fragment

**Changed:**
- Editor do `ve/`: as teclas e os nomes delas nas dicas vêm de uma tabela única, `VE.keys`; nada muda no uso, salvo um `keydown` sem `key` fora de um campo de texto (evento sintético), que antes gerava erro no console e agora é ignorado. (#103)

**Perf:**
- estimated — cada `keydown` com o editor aberto monta um objeto de contexto e varre ~35 entradas; custo irrelevante à taxa de repetição do teclado; o runtime dos visitantes não muda.

## Arquivos tocados

### src (2)

- [`ve/e2e/ve-keys.spec.js`](../../../ve/e2e/ve-keys.spec.js) — A (+374/-0)
- [`ve/ve-editor.js`](../../../ve/ve-editor.js) — M (+101/-41)

### test (2)

- [`docs/superpowers/specs/2026-12-07-s10-4-registro-atalhos-design.md`](../specs/2026-12-07-s10-4-registro-atalhos-design.md) — A (+218/-0)
- [`ve/test/ve-keys.test.js`](../../../ve/test/ve-keys.test.js) — A (+106/-0)

### doc (8)

- [`changelog.d/refactor-261207-0-s10-4-registro-atalhos.md`](../../../changelog.d/refactor-261207-0-s10-4-registro-atalhos.md) — A (+9/-0)
- [`docs/_index.md`](../../_index.md) — M (+5/-4)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+29/-22)
- [`docs/roadmap.md`](../../roadmap.md) — M (+1/-1)
- [`docs/superpowers/plans/2026-12-07-s10-4-registro-atalhos.md`](../plans/2026-12-07-s10-4-registro-atalhos.md) — A (+320/-0)
- [`docs/text-specs/2026-12-07-s10-4-registro-atalhos.md`](../../text-specs/2026-12-07-s10-4-registro-atalhos.md) — A (+25/-0)
- [`ve/README.md`](../../../ve/README.md) — M (+1/-1)
- [`ve/docs/comparacao-layers-ve.md`](../../../ve/docs/comparacao-layers-ve.md) — M (+1/-1)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`ve/test/ve-keys.test.js`](../../../ve/test/ve-keys.test.js)

## Commits ↔ changelog

- **Changed:** Editor do `ve/`: as teclas e os nomes delas nas dicas vêm de uma tabela única, `VE.keys`; nada muda no uso, salvo um `keydown` sem `key` fora de um campo de texto (evento sintético), que antes gerava erro no console e agora é ignorado. (#103)
  - [`9de16bd`](https://github.com/brunomaida/Layers/commit/9de16bdb8a3b74c948923c2b5bb1ad0ba7eb9795) test(ve): characterize editor shortcuts and hint texts (S10.4 Task 1)
  - [`746ec32`](https://github.com/brunomaida/Layers/commit/746ec3277e75f1bd277a8c36feab43150af806d7) refactor(ve): resolve editor shortcuts through VE.keys (S10.4 Task 3)
  - [`358f3f5`](https://github.com/brunomaida/Layers/commit/358f3f5b1023a8b6353a4065576f1fdf179ee004) refactor(ve): take shortcut hints from VE.keys (S10.4 Task 4)
  - [`2c38c5e`](https://github.com/brunomaida/Layers/commit/2c38c5e2da90d51889fe0ef0ef4d07079b0b110f) docs(ve): document VE.keys (S10.4 Task 5)
  - [`bb3a5d2`](https://github.com/brunomaida/Layers/commit/bb3a5d27567d703510cb35709c7f2ec84cb14b9c) fix(ve): cover keydown without key and keep keys alive without the pane (S10.4 Task 3)
- **Perf:** estimated — cada `keydown` com o editor aberto monta um objeto de contexto e varre ~35 entradas; custo irrelevante à taxa de repetição do teclado; o runtime dos visitantes não muda.
  - [`9de16bd`](https://github.com/brunomaida/Layers/commit/9de16bdb8a3b74c948923c2b5bb1ad0ba7eb9795) test(ve): characterize editor shortcuts and hint texts (S10.4 Task 1)
  - [`746ec32`](https://github.com/brunomaida/Layers/commit/746ec3277e75f1bd277a8c36feab43150af806d7) refactor(ve): resolve editor shortcuts through VE.keys (S10.4 Task 3)
  - [`bb3a5d2`](https://github.com/brunomaida/Layers/commit/bb3a5d27567d703510cb35709c7f2ec84cb14b9c) fix(ve): cover keydown without key and keep keys alive without the pane (S10.4 Task 3)

### Todos os commits

- [`080795b`](https://github.com/brunomaida/Layers/commit/080795b24eeccbc83eabcf82ad0667de9e8bf81e) docs(S10.4): start the leaf
- [`bee365b`](https://github.com/brunomaida/Layers/commit/bee365b685bfeebfbcd45eba1ff6cd7ba818280a) docs(S10.4): add the request and scope answers
- [`b3e4f63`](https://github.com/brunomaida/Layers/commit/b3e4f63bd591e6382c5f77c4b699e8eae1e9debc) docs(S10.4): approve the keyboard registry design spec (#103)
- [`23b6534`](https://github.com/brunomaida/Layers/commit/23b6534b0f053155ce201964dfb920aadd538bc3) docs(S10.4): add the implementation plan (#103)
- [`9de16bd`](https://github.com/brunomaida/Layers/commit/9de16bdb8a3b74c948923c2b5bb1ad0ba7eb9795) test(ve): characterize editor shortcuts and hint texts (S10.4 Task 1)
- [`3c43e28`](https://github.com/brunomaida/Layers/commit/3c43e284efb8d5fdbc0488f87bd80f2562148318) test(ve): tighten order and search characterization (S10.4 Task 1)
- [`c482445`](https://github.com/brunomaida/Layers/commit/c482445c28db1733067c3fb3ed4d8e1d969bbc94) refactor(ve): add the pure keyboard action table (S10.4 Task 2)
- [`a187145`](https://github.com/brunomaida/Layers/commit/a187145ef122a691e1f00eb1f115387c563ef273) test(ve): pin table order, modifiers and args (S10.4 Task 2)
- [`746ec32`](https://github.com/brunomaida/Layers/commit/746ec3277e75f1bd277a8c36feab43150af806d7) refactor(ve): resolve editor shortcuts through VE.keys (S10.4 Task 3)
- [`358f3f5`](https://github.com/brunomaida/Layers/commit/358f3f5b1023a8b6353a4065576f1fdf179ee004) refactor(ve): take shortcut hints from VE.keys (S10.4 Task 4)
- [`2c38c5e`](https://github.com/brunomaida/Layers/commit/2c38c5e2da90d51889fe0ef0ef4d07079b0b110f) docs(ve): document VE.keys (S10.4 Task 5)
- [`bb3a5d2`](https://github.com/brunomaida/Layers/commit/bb3a5d27567d703510cb35709c7f2ec84cb14b9c) fix(ve): cover keydown without key and keep keys alive without the pane (S10.4 Task 3)
- [`665eeb8`](https://github.com/brunomaida/Layers/commit/665eeb8db9461c5500389098b629e0770488c7eb) docs(S10.4): close the leaf and record as-built deviations (#103)

## Pendências / próximas fases

### `[!DECISION]` não resolvidas na spec

- `gh-issue-gate`
- `phase-intake`
- `execution`

## Custo (tokens + tempo)

| Sessão | Início | Duração | Input | Output | Cache read | Cache create |
|---|---|---:|---:|---:|---:|---:|
| `5467f063` | 2026-12-07 09:43 | 2.25h | 558 | 417.4k | 55.28M | 2.12M |
| `agent-ad` | 2026-12-07 09:57 | 10.7m | 96 | 66.6k | 2.72M | 205.1k |
| `agent-a1` | 2026-12-07 10:23 | 16.2m | 154 | 108.0k | 7.27M | 324.8k |
| `agent-a7` | 2026-12-07 10:42 | 24.7m | 192 | 84.6k | 10.87M | 1.01M |
| `agent-a0` | 2026-12-07 10:58 | 10.0m | 76 | 61.3k | 1.80M | 188.2k |
| `agent-a9` | 2026-12-07 11:08 | 13.0m | 124 | 98.5k | 3.91M | 211.3k |
| `agent-ae` | 2026-12-07 11:15 | 6.8m | 62 | 32.4k | 1.16M | 114.3k |
| `agent-a5` | 2026-12-07 11:22 | 5.7m | 66 | 38.8k | 2.05M | 176.8k |
| `agent-ae` | 2026-12-07 11:28 | 3.4m | 50 | 20.5k | 810.3k | 99.5k |
| `agent-a0` | 2026-12-07 11:32 | 5.1m | 70 | 31.4k | 2.30M | 186.2k |
| `agent-a8` | 2026-12-07 11:37 | 1.6m | 34 | 10.5k | 500.9k | 106.0k |
| `agent-ab` | 2026-12-07 11:39 | 1.7m | 54 | 20.5k | 1.26M | 148.8k |
| `agent-a0` | 2026-12-07 11:41 | 5.8m | 28 | 9.9k | 143.2k | 83.5k |
| `agent-a2` | 2026-12-07 11:41 | 15.4m | 124 | 46.0k | 4.73M | 495.0k |
| `agent-a2` | 2026-12-07 11:51 | 4.9m | 68 | 15.3k | 2.13M | 143.1k |
| **Total (15)** | — | **4.33h** | **1.8k** | **1.06M** | **96.94M** | **5.62M** |
