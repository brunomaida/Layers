# Implementation Report — s10-3-revisao-antes-publicar

- **Branch:** `feature/261205-0-s10-3-revisao-antes-publicar`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-05 22:27 → 2026-12-06 18:23
- **Status:** `final`
- **Spec:** [docs\superpowers\specs\2026-12-05-s10-3-revisao-antes-publicar-design.md](../specs/2026-12-05-s10-3-revisao-antes-publicar-design.md)
- **Gerado em:** 2026-12-06 18:34

## Resumo

**S10.3: revisão antes de publicar no editor do `ve/`**

title: "S10.3 — Revisão antes de publicar — design" type: spec solution: Layers status: approved created: 2026-12-05 Pedido e respostas: [text spec](../../text-specs/2026-12-05-s10-3-revisao-antes-publicar.md). Mock aprovado (proposta A): [s10-3-revisao.html](../../../ve/docs/mock/s10-3-revisao.html), a fonte visual dos estados e textos. Hoje cada edição chama `store.save`, que publica. Passa a haver rascunho neste navegador, uma lista do que difere do publicado e uma aprovação que publica. Continua valendo (`ve/CLAUDE.md`): nada é apagado nem confirmado sozinho; estado v4 sem mudança de forma…

## Solicitação & Spec

### Solicitação original

---
title: "S10.3 — Revisão antes de publicar"
type: text-spec
solution: Layers
created: 2026-12-05
level: meso
---

##### Text spec — Revisão antes de publicar no editor do `ve/`

Pedido original, literal, e as respostas que o fecharam.

```text
Siga com 10.3, mock para aprovar (valide se com /web-ui-mock mas local/artefato e validado com opus), depois plano/spec (revisado com opus)
```

###### Respostas

| Pergunta | Escolha |
|---|---|
| Onde fica o rascunho até a aprovação | Só neste navegador; visitantes veem a última versão publicada |
| Aprovar tudo ou item a item | Tudo de uma vez; o que não se quer é descartado antes |
| Desfazer uma publicação | Fora desta leaf; só descartar o rascunho |
| Mock aprovado | Proposta A, faixa no painel ([mock](../../ve/docs/mock/s10-3-revisao.html), Artifact `https://claude.ai/artifact/1DFeiohkTH21EftDNWaazP`) |
| Publicar com itens a confirmar | Sim, com uma confirmação extra |
| Textos do site (copy.json, host bm) | Publicam na hora, como hoje |

### Spec definida

**S10.3: revisão antes de publicar no editor do `ve/`**

title: "S10.3 — Revisão antes de publicar — design" type: spec solution: Layers status: approved created: 2026-12-05 Pedido e respostas: [text spec](../../text-specs/2026-12-05-s10-3-revisao-antes-publicar.md). Mock aprovado (proposta A): [s10-3-revisao.html](../../../ve/docs/mock/s10-3-revisao.html), a fonte visual dos estados e textos. Hoje cada edição chama `store.save`, que publica. Passa a haver rascunho neste navegador, uma lista do que difere do publicado e uma aprovação que publica. Continua valendo (`ve/CLAUDE.md`): nada é apagado nem confirmado sozinho; estado v4 sem mudança de forma…

[Ver spec completa: `docs\superpowers\specs\2026-12-05-s10-3-revisao-antes-publicar-design.md`](../specs/2026-12-05-s10-3-revisao-antes-publicar-design.md)

## Mudanças

### Added (9)

- `changelog.d/feature-261205-0-s10-3-revisao-antes-publicar.md` (+9/-0, doc)
- `docs/superpowers/plans/2026-12-05-s10-3-revisao-antes-publicar.md` (+591/-0, doc)
- `docs/superpowers/specs/2026-12-05-s10-3-revisao-antes-publicar-design.md` (+228/-0, test)
- `docs/text-specs/2026-12-05-s10-3-revisao-antes-publicar.md` (+26/-0, doc)
- `ve/docs/mock/s10-3-revisao.html` (+300/-0, doc)
- `ve/e2e/ve-review.spec.js` (+745/-0, src)
- `ve/fixtures/review-adapter.js` (+34/-0, src)
- `ve/fixtures/review.html` (+26/-0, other)
- `ve/test/ve-review.test.js` (+173/-0, test)

### Changed (10)

- `docs/_index.md` (+5/-3, doc)
- `docs/roadmap.data.json` (+29/-16, doc)
- `docs/roadmap.md` (+1/-1, doc)
- `ve/README.md` (+42/-4, doc)
- `ve/adapters/bm-site.js` (+18/-16, src)
- `ve/adapters/example.js` (+14/-7, src)
- `ve/e2e/ve-smoke.spec.js` (+26/-0, src)
- `ve/ve-editor.css` (+38/-4, other)
- `ve/ve-editor.js` (+501/-36, src)
- `ve/ve-runtime.js` (+4/-3, src)

### Changelog fragment

**Added:**
- Editor do `ve/`: as edições ficam em rascunho neste navegador; "Revisar" lista o que difere do publicado, cada mudança pode voltar ao publicado e "Aprovar e publicar" publica o rascunho. Vale para hosts com `store.published` e `store.publish`; os demais ficam como antes. (#102)

**Perf:**
- N/A — a diferença é calculada no editor do dono, só com a revisão ligada; o runtime dos visitantes não ganha código além de dois helpers movidos.

## Arquivos tocados

### src (7)

- [`ve/adapters/bm-site.js`](../../../ve/adapters/bm-site.js) — M (+18/-16)
- [`ve/adapters/example.js`](../../../ve/adapters/example.js) — M (+14/-7)
- [`ve/e2e/ve-review.spec.js`](../../../ve/e2e/ve-review.spec.js) — A (+745/-0)
- [`ve/e2e/ve-smoke.spec.js`](../../../ve/e2e/ve-smoke.spec.js) — M (+26/-0)
- [`ve/fixtures/review-adapter.js`](../../../ve/fixtures/review-adapter.js) — A (+34/-0)
- [`ve/ve-editor.js`](../../../ve/ve-editor.js) — M (+501/-36)
- [`ve/ve-runtime.js`](../../../ve/ve-runtime.js) — M (+4/-3)

### test (2)

- [`docs/superpowers/specs/2026-12-05-s10-3-revisao-antes-publicar-design.md`](../specs/2026-12-05-s10-3-revisao-antes-publicar-design.md) — A (+228/-0)
- [`ve/test/ve-review.test.js`](../../../ve/test/ve-review.test.js) — A (+173/-0)

### doc (8)

- [`changelog.d/feature-261205-0-s10-3-revisao-antes-publicar.md`](../../../changelog.d/feature-261205-0-s10-3-revisao-antes-publicar.md) — A (+9/-0)
- [`docs/_index.md`](../../_index.md) — M (+5/-3)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+29/-16)
- [`docs/roadmap.md`](../../roadmap.md) — M (+1/-1)
- [`docs/superpowers/plans/2026-12-05-s10-3-revisao-antes-publicar.md`](../plans/2026-12-05-s10-3-revisao-antes-publicar.md) — A (+591/-0)
- [`docs/text-specs/2026-12-05-s10-3-revisao-antes-publicar.md`](../../text-specs/2026-12-05-s10-3-revisao-antes-publicar.md) — A (+26/-0)
- [`ve/README.md`](../../../ve/README.md) — M (+42/-4)
- [`ve/docs/mock/s10-3-revisao.html`](../../../ve/docs/mock/s10-3-revisao.html) — A (+300/-0)

### other (2)

- [`ve/fixtures/review.html`](../../../ve/fixtures/review.html) — A (+26/-0)
- [`ve/ve-editor.css`](../../../ve/ve-editor.css) — M (+38/-4)

## Testes

- **Atributos `[Fact]`/`[Theory]` em arquivos de teste tocados:** 0

**Arquivos:**
- [`ve/test/ve-review.test.js`](../../../ve/test/ve-review.test.js)

## Commits ↔ changelog

- **Added:** Editor do `ve/`: as edições ficam em rascunho neste navegador; "Revisar" lista o que difere do publicado, cada mudança pode voltar ao publicado e "Aprovar e publicar" publica o rascunho. Vale para hosts com `store.published` e `store.publish`; os demais ficam como antes. (#102)
  - [`9542aad`](https://github.com/brunomaida/Layers/commit/9542aad2ee5bb01c188861fb46c6350de6a8f923) docs(S10.3): add the request and the review-before-publish mock
  - [`8e95a21`](https://github.com/brunomaida/Layers/commit/8e95a21fb6c72230ac65c64c116790bdfd353ace) docs(S10.3): approve the review-before-publish design spec (#102)
  - [`5561423`](https://github.com/brunomaida/Layers/commit/55614233720c065b34386c86276e2079a83f6446) feat(ve): pure published-vs-draft diff and revert (S10.3 Task 1)
  - [`53ee690`](https://github.com/brunomaida/Layers/commit/53ee6909ec1f798c806270124afeb4c406937fe2) feat(ve): keep edits as a local draft beside the published state (S10.3 Task 2)
  - [`841d7e0`](https://github.com/brunomaida/Layers/commit/841d7e0dfb57adc73abdaef244ef9179cbc1deb0) feat(ve): review list with back-to-published and change labels (S10.3 Task 3)
  - [`85a2cdf`](https://github.com/brunomaida/Layers/commit/85a2cdf0bd0476f65a0714747fb73a50453ed65e) fix(ve): clear the pending style on publish and harden the example adapter (S10.3 Task 5)
  - [`b3c74e7`](https://github.com/brunomaida/Layers/commit/b3c74e77ee57eee8d4a7111003caad690ad71650) fix(ve): resolve a publish only after the cycle that sent the style (S10.3 Task 5)
- **Perf:** N/A — a diferença é calculada no editor do dono, só com a revisão ligada; o runtime dos visitantes não ganha código além de dois helpers movidos.
  - [`025b634`](https://github.com/brunomaida/Layers/commit/025b634d6a9faaa0fe1b3ee6ed7ec4efa2d1a286) docs(S10.3): start the leaf
  - [`9542aad`](https://github.com/brunomaida/Layers/commit/9542aad2ee5bb01c188861fb46c6350de6a8f923) docs(S10.3): add the request and the review-before-publish mock
  - [`6b17057`](https://github.com/brunomaida/Layers/commit/6b17057bc49d9b76dda4c9cae0aa07f3ac5d67bd) docs(S10.3): record the mock approval
  - [`8e95a21`](https://github.com/brunomaida/Layers/commit/8e95a21fb6c72230ac65c64c116790bdfd353ace) docs(S10.3): approve the review-before-publish design spec (#102)
  - [`7caae5c`](https://github.com/brunomaida/Layers/commit/7caae5c16333114119f86c0559902a0d4eb35bfc) docs(S10.3): add the implementation plan (#102)
  - [`5561423`](https://github.com/brunomaida/Layers/commit/55614233720c065b34386c86276e2079a83f6446) feat(ve): pure published-vs-draft diff and revert (S10.3 Task 1)
  - [`edd0103`](https://github.com/brunomaida/Layers/commit/edd01031fae415d24fad6af3cd84bbd2aa462fdc) fix(ve): keep revert inside the chosen rows (S10.3 Task 1)
  - [`53ee690`](https://github.com/brunomaida/Layers/commit/53ee6909ec1f798c806270124afeb4c406937fe2) feat(ve): keep edits as a local draft beside the published state (S10.3 Task 2)
  - [`e18982e`](https://github.com/brunomaida/Layers/commit/e18982ed4a5ddd16c8f4850d4ea48f577b68775d) fix(ve): do not treat a failed draft read as no draft (S10.3 Task 2)
  - [`841d7e0`](https://github.com/brunomaida/Layers/commit/841d7e0dfb57adc73abdaef244ef9179cbc1deb0) feat(ve): review list with back-to-published and change labels (S10.3 Task 3)
  - [`9e06297`](https://github.com/brunomaida/Layers/commit/9e06297191d8b90e96b2037f29eae92b4b37b842) fix(ve): cancel a pending removal when the review opens (S10.3 Task 3)
  - [`ff2df73`](https://github.com/brunomaida/Layers/commit/ff2df738f66b5c16055cc4610770b5a3ba10a293) feat(ve): approve, discard and conflict handling before publishing (S10.3 Task 4)
  - [`9bd796c`](https://github.com/brunomaida/Layers/commit/9bd796c668c94ed38f363adbc06138cfbeeae570) fix(ve): keep the other-tab conflict and report a failed overwrite (S10.3 Task 4)
  - [`069e7cc`](https://github.com/brunomaida/Layers/commit/069e7cca0a0320da4d88d080a5e88f4190de1844) fix(ve): drop a pending overwrite when the draft is reloaded (S10.3 Task 4)
  - [`bed8941`](https://github.com/brunomaida/Layers/commit/bed894176804c21fe7d0c43f9cf227d01dc13503) docs(ve): adapters, contract docs and changelog for review before publishing (S10.3 Task 5)
  - [`85a2cdf`](https://github.com/brunomaida/Layers/commit/85a2cdf0bd0476f65a0714747fb73a50453ed65e) fix(ve): clear the pending style on publish and harden the example adapter (S10.3 Task 5)
  - [`b3c74e7`](https://github.com/brunomaida/Layers/commit/b3c74e77ee57eee8d4a7111003caad690ad71650) fix(ve): resolve a publish only after the cycle that sent the style (S10.3 Task 5)
  - [`c675137`](https://github.com/brunomaida/Layers/commit/c67513763e3e4f8f48769f683c925d795233f53b) fix(ve): re-run the boot rules when the draft is reloaded after a failed read (S10.3)

### Todos os commits

- [`025b634`](https://github.com/brunomaida/Layers/commit/025b634d6a9faaa0fe1b3ee6ed7ec4efa2d1a286) docs(S10.3): start the leaf
- [`9542aad`](https://github.com/brunomaida/Layers/commit/9542aad2ee5bb01c188861fb46c6350de6a8f923) docs(S10.3): add the request and the review-before-publish mock
- [`6b17057`](https://github.com/brunomaida/Layers/commit/6b17057bc49d9b76dda4c9cae0aa07f3ac5d67bd) docs(S10.3): record the mock approval
- [`8e95a21`](https://github.com/brunomaida/Layers/commit/8e95a21fb6c72230ac65c64c116790bdfd353ace) docs(S10.3): approve the review-before-publish design spec (#102)
- [`7caae5c`](https://github.com/brunomaida/Layers/commit/7caae5c16333114119f86c0559902a0d4eb35bfc) docs(S10.3): add the implementation plan (#102)
- [`5561423`](https://github.com/brunomaida/Layers/commit/55614233720c065b34386c86276e2079a83f6446) feat(ve): pure published-vs-draft diff and revert (S10.3 Task 1)
- [`edd0103`](https://github.com/brunomaida/Layers/commit/edd01031fae415d24fad6af3cd84bbd2aa462fdc) fix(ve): keep revert inside the chosen rows (S10.3 Task 1)
- [`53ee690`](https://github.com/brunomaida/Layers/commit/53ee6909ec1f798c806270124afeb4c406937fe2) feat(ve): keep edits as a local draft beside the published state (S10.3 Task 2)
- [`e18982e`](https://github.com/brunomaida/Layers/commit/e18982ed4a5ddd16c8f4850d4ea48f577b68775d) fix(ve): do not treat a failed draft read as no draft (S10.3 Task 2)
- [`841d7e0`](https://github.com/brunomaida/Layers/commit/841d7e0dfb57adc73abdaef244ef9179cbc1deb0) feat(ve): review list with back-to-published and change labels (S10.3 Task 3)
- [`9e06297`](https://github.com/brunomaida/Layers/commit/9e06297191d8b90e96b2037f29eae92b4b37b842) fix(ve): cancel a pending removal when the review opens (S10.3 Task 3)
- [`ff2df73`](https://github.com/brunomaida/Layers/commit/ff2df738f66b5c16055cc4610770b5a3ba10a293) feat(ve): approve, discard and conflict handling before publishing (S10.3 Task 4)
- [`9bd796c`](https://github.com/brunomaida/Layers/commit/9bd796c668c94ed38f363adbc06138cfbeeae570) fix(ve): keep the other-tab conflict and report a failed overwrite (S10.3 Task 4)
- [`069e7cc`](https://github.com/brunomaida/Layers/commit/069e7cca0a0320da4d88d080a5e88f4190de1844) fix(ve): drop a pending overwrite when the draft is reloaded (S10.3 Task 4)
- [`bed8941`](https://github.com/brunomaida/Layers/commit/bed894176804c21fe7d0c43f9cf227d01dc13503) docs(ve): adapters, contract docs and changelog for review before publishing (S10.3 Task 5)
- [`85a2cdf`](https://github.com/brunomaida/Layers/commit/85a2cdf0bd0476f65a0714747fb73a50453ed65e) fix(ve): clear the pending style on publish and harden the example adapter (S10.3 Task 5)
- [`b3c74e7`](https://github.com/brunomaida/Layers/commit/b3c74e77ee57eee8d4a7111003caad690ad71650) fix(ve): resolve a publish only after the cycle that sent the style (S10.3 Task 5)
- [`c675137`](https://github.com/brunomaida/Layers/commit/c67513763e3e4f8f48769f683c925d795233f53b) fix(ve): re-run the boot rules when the draft is reloaded after a failed read (S10.3)

## Pendências / próximas fases

### `[!DECISION]` não resolvidas na spec

- `gh-issue-gate`
- `phase-intake`
- `execution`

## Custo (tokens + tempo)

| Sessão | Início | Duração | Input | Output | Cache read | Cache create |
|---|---|---:|---:|---:|---:|---:|
| `ea30716f` | 2026-12-05 14:52 | 27.70h | 1.2k | 799.0k | 121.64M | 4.23M |
| `agent-a9` | 2026-12-05 22:27 | 2.7m | 86 | 44.0k | 2.63M | 725.7k |
| `agent-a7` | 2026-12-05 22:54 | 11.9m | 108 | 70.4k | 4.08M | 323.2k |
| `agent-a2` | 2026-12-05 23:13 | 15.5m | 96 | 104.3k | 3.80M | 298.1k |
| `agent-ac` | 2026-12-05 23:42 | 20.5m | 118 | 137.5k | 6.27M | 416.8k |
| `agent-aa` | 2026-12-06 07:04 | 27.3m | 96 | 134.9k | 5.00M | 563.7k |
| `agent-a5` | 2026-12-06 07:14 | 19.5m | 128 | 85.4k | 4.53M | 467.0k |
| `agent-af` | 2026-12-06 07:34 | 21.2m | 100 | 57.7k | 4.15M | 443.4k |
| `agent-a9` | 2026-12-06 07:43 | 15.9m | 112 | 78.7k | 3.62M | 247.1k |
| `agent-a2` | 2026-12-06 08:00 | 32.6m | 140 | 99.4k | 8.64M | 685.7k |
| `agent-a8` | 2026-12-06 08:16 | 1.75h | 172 | 68.4k | 6.60M | 712.4k |
| `agent-aa` | 2026-12-06 10:02 | 8.35h | 228 | 134.3k | 14.40M | 1.00M |
| `agent-a8` | 2026-12-06 10:31 | 4.58h | 182 | 110.0k | 7.44M | 572.3k |
| `agent-ae` | 2026-12-06 15:07 | 2.79h | 114 | 43.2k | 4.06M | 312.4k |
| `agent-a9` | 2026-12-06 15:13 | 2.70h | 82 | 63.1k | 2.05M | 276.6k |
| `agent-ac` | 2026-12-06 17:56 | 13.3m | 36 | 7.4k | 181.8k | 76.8k |
| `agent-a4` | 2026-12-06 18:05 | 28.5m | 182 | 121.2k | 10.27M | 548.5k |
| **Total (17)** | — | **51.35h** | **3.2k** | **2.16M** | **209.37M** | **11.90M** |
