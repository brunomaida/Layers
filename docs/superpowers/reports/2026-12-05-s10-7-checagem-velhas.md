# Implementation Report — s10-7-checagem-velhas

- **Branch:** `fix/261205-0-s10-7-checagem-velhas`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-05 15:08 → 2026-12-05 22:13
- **Status:** `final`
- **Spec:** [docs\superpowers\specs\2026-12-05-s10-7-checagem-velhas-design.md](../specs/2026-12-05-s10-7-checagem-velhas-design.md)
- **Gerado em:** 2026-12-05 22:13

## Resumo

**S10.7: testes da checagem de edições velhas do `ve/`**

title: "S10.7 — Testes da checagem de edições velhas — design" type: spec solution: Layers status: implemented created: 2026-12-05 Pedido: [text spec](../../text-specs/2026-12-05-s10-7-checagem-velhas.md). Cobrir a checagem de edições velhas de `ve/ve-editor.js` com E2E Playwright e corrigir, no mesmo arquivo, os defeitos que fazem um aviso voltar, sumir ou aparecer sem motivo. A checagem marca "N a confirmar" quando o alvo de uma edição sumiu ou mudou. Ela não tem nenhum teste, e a S10.3 (revisão antes de publicar) parte dela. O contrato está em `ve/CLAUDE.md`: **nada apagado sozinho; só a aç…

## Solicitação & Spec

### Solicitação original

---
title: "S10.7 — Testes da checagem de edições velhas"
type: text-spec
solution: Layers
created: 2026-12-05
level: meso
---

##### Text spec — Checagem de edições velhas do `ve/`

Pedido original, literal, e as respostas que o fecharam.

```text
Planejar spec/plan 10.7 revisado com opus
```

###### Respostas

| Pergunta | Escolha |
|---|---|
| Em que camada ficam os testes | E2E Playwright, em `ve/` |
| Bug do aviso que volta após descartar | Corrigir na S10.7 |
| Quem escreve e quem revisa | Sonnet escreve, Opus revisa |
| Defeitos achados na leaf (D2 e D3) | Entram na S10.7 (spec aprovada) |
| Ação que esvazia uma chave antiga | Conta como descarte (spec aprovada) |

### Spec definida

**S10.7: testes da checagem de edições velhas do `ve/`**

title: "S10.7 — Testes da checagem de edições velhas — design" type: spec solution: Layers status: implemented created: 2026-12-05 Pedido: [text spec](../../text-specs/2026-12-05-s10-7-checagem-velhas.md). Cobrir a checagem de edições velhas de `ve/ve-editor.js` com E2E Playwright e corrigir, no mesmo arquivo, os defeitos que fazem um aviso voltar, sumir ou aparecer sem motivo. A checagem marca "N a confirmar" quando o alvo de uma edição sumiu ou mudou. Ela não tem nenhum teste, e a S10.3 (revisão antes de publicar) parte dela. O contrato está em `ve/CLAUDE.md`: **nada apagado sozinho; só a aç…

[Ver spec completa: `docs\superpowers\specs\2026-12-05-s10-7-checagem-velhas-design.md`](../specs/2026-12-05-s10-7-checagem-velhas-design.md)

## Mudanças

### Added (8)

- `changelog.d/fix-261205-0-s10-7-checagem-velhas.md` (+16/-0, doc)
- `docs/superpowers/plans/2026-12-05-s10-7-checagem-velhas.md` (+385/-0, doc)
- `docs/superpowers/specs/2026-12-05-s10-7-checagem-velhas-design.md` (+179/-0, test)
- `docs/text-specs/2026-12-05-s10-7-checagem-velhas.md` (+25/-0, doc)
- `ve/docs/_index.md` (+22/-0, doc)
- `ve/e2e/ve-stale.spec.js` (+435/-0, src)
- `ve/fixtures/stale-adapter.js` (+17/-0, src)
- `ve/fixtures/stale.html` (+27/-0, other)

### Changed (5)

- `docs/_index.md` (+4/-2, doc)
- `docs/roadmap.data.json` (+17/-10, doc)
- `docs/roadmap.md` (+1/-1, doc)
- `ve/README.md` (+1/-0, doc)
- `ve/ve-editor.js` (+20/-6, src)

### Changelog fragment

**Fixed:**
- Editor do `ve/`: depois de "Descartar", editar o mesmo elemento fazia o aviso da edição descartada voltar. A edição nova não é mais marcada.
- "Manter" ou "Importar" seguidos de Ctrl+Z podiam gravar a `fp` do elemento errado, e o aviso sumia sem ação do dono. Agora ele fica até o dono agir.
- Colar uma edição marcada, ou reeditar uma chave com rótulo órfão, marcava a chave nova e depois a confirmava sozinha. Ela não é mais marcada, nem a cópia colada em outro escopo de largura após undo/redo ou recarga.
- Uma edição antiga marcada só pelo rótulo da ordem (sem `lab`) era confirmada sem ação do dono ao deslocar o elemento, teclar Ctrl+C ou refazer a ordem, e o aviso não voltava após recarregar. Agora ele fica.

**Perf:**
- N/A — conferência e limpeza por chave editada no commit do editor; nenhum código do app nem do runtime dos visitantes muda.

## Arquivos tocados

### src (3)

- [`ve/e2e/ve-stale.spec.js`](../../../ve/e2e/ve-stale.spec.js) — A (+435/-0)
- [`ve/fixtures/stale-adapter.js`](../../../ve/fixtures/stale-adapter.js) — A (+17/-0)
- [`ve/ve-editor.js`](../../../ve/ve-editor.js) — M (+20/-6)

### test (1)

- [`docs/superpowers/specs/2026-12-05-s10-7-checagem-velhas-design.md`](../specs/2026-12-05-s10-7-checagem-velhas-design.md) — A (+179/-0)

### doc (8)

- [`changelog.d/fix-261205-0-s10-7-checagem-velhas.md`](../../../changelog.d/fix-261205-0-s10-7-checagem-velhas.md) — A (+16/-0)
- [`docs/_index.md`](../../_index.md) — M (+4/-2)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+17/-10)
- [`docs/roadmap.md`](../../roadmap.md) — M (+1/-1)
- [`docs/superpowers/plans/2026-12-05-s10-7-checagem-velhas.md`](../plans/2026-12-05-s10-7-checagem-velhas.md) — A (+385/-0)
- [`docs/text-specs/2026-12-05-s10-7-checagem-velhas.md`](../../text-specs/2026-12-05-s10-7-checagem-velhas.md) — A (+25/-0)
- [`ve/README.md`](../../../ve/README.md) — M (+1/-0)
- [`ve/docs/_index.md`](../../../ve/docs/_index.md) — A (+22/-0)

### other (1)

- [`ve/fixtures/stale.html`](../../../ve/fixtures/stale.html) — A (+27/-0)

## Testes

_Sem testes adicionados ou modificados no range._

## Commits ↔ changelog

- **Fixed:** Editor do `ve/`: depois de "Descartar", editar o mesmo elemento fazia o aviso da edição descartada voltar. A edição nova não é mais marcada.
  - [`5e1add9`](https://github.com/brunomaida/Layers/commit/5e1add9bdd02d5bc7c18e605db70713199b05621) test(S10.7): cover the stale-edit check in the VE editor (S10.7 Task 1)
- **Fixed:** "Manter" ou "Importar" seguidos de Ctrl+Z podiam gravar a `fp` do elemento errado, e o aviso sumia sem ação do dono. Agora ele fica até o dono agir.
  - [`7fa2769`](https://github.com/brunomaida/Layers/commit/7fa2769766df3437ad24c1024339f3c3714e52c3) docs(S10.7): start the leaf and record the request
  - [`afa014f`](https://github.com/brunomaida/Layers/commit/afa014f44d38a460939ff2ce8f0650a887a41f01) docs(S10.7): add the design spec for the stale-check tests
  - [`4fec5ef`](https://github.com/brunomaida/Layers/commit/4fec5ef36ab61ae0cd11e0656f58e547bf80ca78) docs(S10.7): add the implementation plan
  - [`5e1add9`](https://github.com/brunomaida/Layers/commit/5e1add9bdd02d5bc7c18e605db70713199b05621) test(S10.7): cover the stale-edit check in the VE editor (S10.7 Task 1)
  - [`d286132`](https://github.com/brunomaida/Layers/commit/d286132c59ca85ea2697703e0efa7b468877cee6) fix(S10.7): keep stale-edit warnings until the owner acts (S10.7 Task 2)
  - [`c78176e`](https://github.com/brunomaida/Layers/commit/c78176eded49f2db416196a4487651341acd4230) fix(S10.7): keep legacy labels and pasted keys out of silent confirms (S10.7 Task 2)
  - [`f49739f`](https://github.com/brunomaida/Layers/commit/f49739f7a8cdad23db6142cc0f3d697e0ec55981) docs(S10.7): record the stale-check fixes (S10.7 Task 3)
  - [`39a5f20`](https://github.com/brunomaida/Layers/commit/39a5f20b4e13f15ade25ae1bb0bd6d5a338462c4) docs(S10.7): record the as-built deviations
- **Fixed:** Colar uma edição marcada, ou reeditar uma chave com rótulo órfão, marcava a chave nova e depois a confirmava sozinha. Ela não é mais marcada, nem a cópia colada em outro escopo de largura após undo/redo ou recarga.
  - [`7fa2769`](https://github.com/brunomaida/Layers/commit/7fa2769766df3437ad24c1024339f3c3714e52c3) docs(S10.7): start the leaf and record the request
  - [`afa014f`](https://github.com/brunomaida/Layers/commit/afa014f44d38a460939ff2ce8f0650a887a41f01) docs(S10.7): add the design spec for the stale-check tests
  - [`4fec5ef`](https://github.com/brunomaida/Layers/commit/4fec5ef36ab61ae0cd11e0656f58e547bf80ca78) docs(S10.7): add the implementation plan
  - [`5e1add9`](https://github.com/brunomaida/Layers/commit/5e1add9bdd02d5bc7c18e605db70713199b05621) test(S10.7): cover the stale-edit check in the VE editor (S10.7 Task 1)
  - [`d286132`](https://github.com/brunomaida/Layers/commit/d286132c59ca85ea2697703e0efa7b468877cee6) fix(S10.7): keep stale-edit warnings until the owner acts (S10.7 Task 2)
  - [`c78176e`](https://github.com/brunomaida/Layers/commit/c78176eded49f2db416196a4487651341acd4230) fix(S10.7): keep legacy labels and pasted keys out of silent confirms (S10.7 Task 2)
  - [`f49739f`](https://github.com/brunomaida/Layers/commit/f49739f7a8cdad23db6142cc0f3d697e0ec55981) docs(S10.7): record the stale-check fixes (S10.7 Task 3)
  - [`39a5f20`](https://github.com/brunomaida/Layers/commit/39a5f20b4e13f15ade25ae1bb0bd6d5a338462c4) docs(S10.7): record the as-built deviations
- **Fixed:** Uma edição antiga marcada só pelo rótulo da ordem (sem `lab`) era confirmada sem ação do dono ao deslocar o elemento, teclar Ctrl+C ou refazer a ordem, e o aviso não voltava após recarregar. Agora ele fica.
  - [`7fa2769`](https://github.com/brunomaida/Layers/commit/7fa2769766df3437ad24c1024339f3c3714e52c3) docs(S10.7): start the leaf and record the request
  - [`afa014f`](https://github.com/brunomaida/Layers/commit/afa014f44d38a460939ff2ce8f0650a887a41f01) docs(S10.7): add the design spec for the stale-check tests
  - [`4fec5ef`](https://github.com/brunomaida/Layers/commit/4fec5ef36ab61ae0cd11e0656f58e547bf80ca78) docs(S10.7): add the implementation plan
  - [`5e1add9`](https://github.com/brunomaida/Layers/commit/5e1add9bdd02d5bc7c18e605db70713199b05621) test(S10.7): cover the stale-edit check in the VE editor (S10.7 Task 1)
  - [`d286132`](https://github.com/brunomaida/Layers/commit/d286132c59ca85ea2697703e0efa7b468877cee6) fix(S10.7): keep stale-edit warnings until the owner acts (S10.7 Task 2)
  - [`c78176e`](https://github.com/brunomaida/Layers/commit/c78176eded49f2db416196a4487651341acd4230) fix(S10.7): keep legacy labels and pasted keys out of silent confirms (S10.7 Task 2)
  - [`f49739f`](https://github.com/brunomaida/Layers/commit/f49739f7a8cdad23db6142cc0f3d697e0ec55981) docs(S10.7): record the stale-check fixes (S10.7 Task 3)
  - [`39a5f20`](https://github.com/brunomaida/Layers/commit/39a5f20b4e13f15ade25ae1bb0bd6d5a338462c4) docs(S10.7): record the as-built deviations
- **Perf:** N/A — conferência e limpeza por chave editada no commit do editor; nenhum código do app nem do runtime dos visitantes muda.
  - [`5e1add9`](https://github.com/brunomaida/Layers/commit/5e1add9bdd02d5bc7c18e605db70713199b05621) test(S10.7): cover the stale-edit check in the VE editor (S10.7 Task 1)

### Todos os commits

- [`7fa2769`](https://github.com/brunomaida/Layers/commit/7fa2769766df3437ad24c1024339f3c3714e52c3) docs(S10.7): start the leaf and record the request
- [`afa014f`](https://github.com/brunomaida/Layers/commit/afa014f44d38a460939ff2ce8f0650a887a41f01) docs(S10.7): add the design spec for the stale-check tests
- [`4fec5ef`](https://github.com/brunomaida/Layers/commit/4fec5ef36ab61ae0cd11e0656f58e547bf80ca78) docs(S10.7): add the implementation plan
- [`5e1add9`](https://github.com/brunomaida/Layers/commit/5e1add9bdd02d5bc7c18e605db70713199b05621) test(S10.7): cover the stale-edit check in the VE editor (S10.7 Task 1)
- [`d286132`](https://github.com/brunomaida/Layers/commit/d286132c59ca85ea2697703e0efa7b468877cee6) fix(S10.7): keep stale-edit warnings until the owner acts (S10.7 Task 2)
- [`c78176e`](https://github.com/brunomaida/Layers/commit/c78176eded49f2db416196a4487651341acd4230) fix(S10.7): keep legacy labels and pasted keys out of silent confirms (S10.7 Task 2)
- [`f49739f`](https://github.com/brunomaida/Layers/commit/f49739f7a8cdad23db6142cc0f3d697e0ec55981) docs(S10.7): record the stale-check fixes (S10.7 Task 3)
- [`39a5f20`](https://github.com/brunomaida/Layers/commit/39a5f20b4e13f15ade25ae1bb0bd6d5a338462c4) docs(S10.7): record the as-built deviations

## Custo (tokens + tempo)

| Sessão | Início | Duração | Input | Output | Cache read | Cache create |
|---|---|---:|---:|---:|---:|---:|
| `ea30716f` | 2026-12-05 14:52 | 7.35h | 484 | 297.4k | 47.21M | 1.43M |
| `agent-ac` | 2026-12-05 15:11 | 21.2m | 126 | 116.7k | 5.39M | 291.8k |
| `agent-a0` | 2026-12-05 15:39 | 39.1m | 210 | 129.0k | 12.35M | 372.2k |
| `agent-ac` | 2026-12-05 16:49 | 8.5m | 94 | 84.9k | 3.87M | 337.9k |
| `agent-a1` | 2026-12-05 16:58 | 31.4m | 190 | 68.9k | 6.29M | 185.0k |
| `agent-ae` | 2026-12-05 17:29 | 4.07h | 156 | 112.4k | 8.10M | 839.3k |
| `agent-ac` | 2026-12-05 17:39 | 3.67h | 184 | 71.5k | 6.32M | 781.7k |
| `agent-a5` | 2026-12-05 21:34 | 9.2m | 98 | 39.5k | 2.46M | 158.7k |
| `agent-ad` | 2026-12-05 21:43 | 3.6m | 76 | 16.5k | 1.98M | 177.8k |
| `agent-a5` | 2026-12-05 21:47 | 2.1m | 30 | 13.9k | 320.1k | 81.5k |
| `agent-a5` | 2026-12-05 21:50 | 1.8m | 16 | 4.7k | 77.7k | 28.0k |
| `agent-ad` | 2026-12-05 21:52 | 19.6m | 134 | 76.9k | 5.15M | 279.4k |
| **Total (12)** | — | **17.36h** | **1.8k** | **1.03M** | **99.51M** | **4.97M** |
