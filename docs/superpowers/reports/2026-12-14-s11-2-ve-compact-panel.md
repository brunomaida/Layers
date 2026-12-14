# Implementation Report — s11-2-ve-compact-panel

- **Branch:** `feature/261214-0-s11-2-ve-compact-panel`
- **Range:** `develop..HEAD`
- **Período:** 2026-12-14 10:18 → 2026-12-14 15:35
- **Status:** `final`
- **Spec:** [docs\superpowers\specs\2026-12-14-s11-2-ve-compact-panel-design.md](../specs/2026-12-14-s11-2-ve-compact-panel-design.md)
- **Gerado em:** 2026-12-14 15:35

## Resumo

**S11.2 · Topo compacto e textos dentro das Camadas (design)**

title: "S11.2 — Topo compacto e textos dentro das Camadas — design" type: spec solution: Layers status: implemented created: 2026-12-14 Esta leaf muda o painel do editor `ve`, sem mudar o que ele grava: A fonte visual é o mock [s11-2-panel.html](../../../ve/docs/mock/s11-2-panel.html), aprovado pelo dono em 2026-12-14. Onde o mock e esta spec discordam, vale a spec. O topo ocupa 246 px (8 linhas; 381 px e 14 linhas no pior caso, a 1440×900), antes de qualquer conteúdo. O dono quer no máximo 5 linhas. A aba Textos já edita (duplo clique, Enter ou F2), mas nada na tela avisa, e o dono entendeu q…

## Solicitação & Spec

### Spec definida

**S11.2 · Topo compacto e textos dentro das Camadas (design)**

title: "S11.2 — Topo compacto e textos dentro das Camadas — design" type: spec solution: Layers status: implemented created: 2026-12-14 Esta leaf muda o painel do editor `ve`, sem mudar o que ele grava: A fonte visual é o mock [s11-2-panel.html](../../../ve/docs/mock/s11-2-panel.html), aprovado pelo dono em 2026-12-14. Onde o mock e esta spec discordam, vale a spec. O topo ocupa 246 px (8 linhas; 381 px e 14 linhas no pior caso, a 1440×900), antes de qualquer conteúdo. O dono quer no máximo 5 linhas. A aba Textos já edita (duplo clique, Enter ou F2), mas nada na tela avisa, e o dono entendeu q…

[Ver spec completa: `docs\superpowers\specs\2026-12-14-s11-2-ve-compact-panel-design.md`](../specs/2026-12-14-s11-2-ve-compact-panel-design.md)

## Mudanças

### Added (6)

- `changelog.d/feature-261214-0-s11-2-ve-compact-panel.md` (+21/-0, doc)
- `docs/superpowers/plans/2026-12-14-s11-2-ve-compact-panel.md` (+491/-0, doc)
- `docs/superpowers/specs/2026-12-14-s11-2-ve-compact-panel-design.md` (+156/-0, test)
- `ve/docs/mock/s11-2-panel.html` (+740/-0, doc)
- `ve/e2e/ve-panel.spec.js` (+153/-0, src)
- `ve/e2e/ve-scroll.spec.js` (+31/-0, src)

### Changed (11)

- `docs/_index.md` (+4/-4, doc)
- `docs/roadmap.config.json` (+2/-1, doc)
- `docs/roadmap.data.json` (+45/-19, doc)
- `docs/roadmap.md` (+1/-0, doc)
- `ve/README.md` (+43/-6, doc)
- `ve/docs/text-capture.md` (+2/-2, doc)
- `ve/e2e/ve-keys.spec.js` (+1/-1, src)
- `ve/e2e/ve-texts.spec.js` (+392/-32, src)
- `ve/fixtures/texts-adapter.js` (+4/-3, src)
- `ve/ve-editor.css` (+104/-26, other)
- `ve/ve-editor.js` (+210/-95, src)

### Changelog fragment

**Added:**
- `ve/`: lápis na linha de texto, para abrir o editor sem saber o atalho. (#108)
- `ve/`: alça de altura da lista (arraste, ↑ ↓, duplo clique volta ao padrão), lembrada neste navegador. (#108)

**Changed:**
- `ve/`: topo do painel em ícones, de 8 para 3 linhas (4 no pior caso). (#108)
- `ve/`: a aba "Textos" sai; a chave "Só textos", na seção Camadas, mostra a lista de textos. (#108)
- `ve/`: editor na linha só com os campos, um por idioma do host, o da página primeiro. (#108)
- `ve/`: com o editor na linha aberto, o inspetor desabilita os campos do mesmo texto. (#108)
- `ve/`: barras de rolagem finas e no tema dentro do painel. (#108)

**Perf:**
- measured — 1.523 elementos, chave desligada: `ve:tx-extract` mediana 5,7 e 6,1 ms em duas rodadas de 20 leituras (orçamento estimado 8 ms), sem desenho.
- measured — chave desligada, arraste de 2,5 a 3 s: mover de bloco e controle deslizante, 1 leitura ao soltar; deslocar, redimensionar e arrastar o rótulo, nenhuma.
- measured — chave ligada, 610 textos: cada edição confirmada no inspetor lê (mediana 5,5 ms) e redesenha a lista (3,6 ms), porque as duas ficam na tela.
- measured — chave ligada: nos campos de texto e de atributo e no seletor de cor do inspetor, 10 eventos `input` seguidos (um por frame) fazem 1 leitura, 150 ms depois do último (antes, 10); com a chave desligada, 1 leitura no fim. O controle deslizante não lê durante o arraste.
- measured — 401 linhas, todas desenhadas: `ve:tx-draw` mediana 13,4 a 16,1 ms em 6 rodadas de 20 (orçamento 16 ms, sensível à carga); `16b9081`, alternado na mesma máquina, 13,3 a 14,4 ms.

## Arquivos tocados

### src (6)

- [`ve/e2e/ve-keys.spec.js`](../../../ve/e2e/ve-keys.spec.js) — M (+1/-1)
- [`ve/e2e/ve-panel.spec.js`](../../../ve/e2e/ve-panel.spec.js) — A (+153/-0)
- [`ve/e2e/ve-scroll.spec.js`](../../../ve/e2e/ve-scroll.spec.js) — A (+31/-0)
- [`ve/e2e/ve-texts.spec.js`](../../../ve/e2e/ve-texts.spec.js) — M (+392/-32)
- [`ve/fixtures/texts-adapter.js`](../../../ve/fixtures/texts-adapter.js) — M (+4/-3)
- [`ve/ve-editor.js`](../../../ve/ve-editor.js) — M (+210/-95)

### test (1)

- [`docs/superpowers/specs/2026-12-14-s11-2-ve-compact-panel-design.md`](../specs/2026-12-14-s11-2-ve-compact-panel-design.md) — A (+156/-0)

### doc (9)

- [`changelog.d/feature-261214-0-s11-2-ve-compact-panel.md`](../../../changelog.d/feature-261214-0-s11-2-ve-compact-panel.md) — A (+21/-0)
- [`docs/_index.md`](../../_index.md) — M (+4/-4)
- [`docs/roadmap.config.json`](../../roadmap.config.json) — M (+2/-1)
- [`docs/roadmap.data.json`](../../roadmap.data.json) — M (+45/-19)
- [`docs/roadmap.md`](../../roadmap.md) — M (+1/-0)
- [`docs/superpowers/plans/2026-12-14-s11-2-ve-compact-panel.md`](../plans/2026-12-14-s11-2-ve-compact-panel.md) — A (+491/-0)
- [`ve/README.md`](../../../ve/README.md) — M (+43/-6)
- [`ve/docs/mock/s11-2-panel.html`](../../../ve/docs/mock/s11-2-panel.html) — A (+740/-0)
- [`ve/docs/text-capture.md`](../../../ve/docs/text-capture.md) — M (+2/-2)

### other (1)

- [`ve/ve-editor.css`](../../../ve/ve-editor.css) — M (+104/-26)

## Testes

_Sem testes adicionados ou modificados no range._

## Commits ↔ changelog

- **Added:** `ve/`: lápis na linha de texto, para abrir o editor sem saber o atalho. (#108)
  - [`c37a8cd`](https://github.com/brunomaida/Layers/commit/c37a8cde65bb05fd0712705a33270996400f106b) feat(S11.2): slim inline text editor with pencil and inspector lock (S11.2 Task 3)
- **Added:** `ve/`: alça de altura da lista (arraste, ↑ ↓, duplo clique volta ao padrão), lembrada neste navegador. (#108)
  - [`78f2ed2`](https://github.com/brunomaida/Layers/commit/78f2ed20f215a0e087079686c94f5d91f0526ed2) docs(S11.2): reserve leaf for compact ve panel and text filter
  - [`dfc16f1`](https://github.com/brunomaida/Layers/commit/dfc16f1e7be7583cd85ac580d1979a881df43599) docs(S11.2): add design spec and approved mock
  - [`15d6fc0`](https://github.com/brunomaida/Layers/commit/15d6fc00d820c242d98a8df010d783efdd99cb17) docs(S11.2): cover attribute fields in inspector rule and link spec
  - [`a5b3516`](https://github.com/brunomaida/Layers/commit/a5b35165545e17f52412a059a8f4358afa5a5160) docs(S11.2): add implementation plan
  - [`daf544b`](https://github.com/brunomaida/Layers/commit/daf544b46aeb8ba58f96d00c8fbeed5cd0f432d4) docs(S11.2): fix plan per adversarial review
  - [`345130f`](https://github.com/brunomaida/Layers/commit/345130fc7b55d101d4443b8635a58a89cb9f7f68) docs(S11.2): fix second review findings in the plan
  - [`0013a41`](https://github.com/brunomaida/Layers/commit/0013a414ce0d392b5cc6a63b389405bd807062ae) docs(S11.2): reset crumb signature when selection clears
  - [`f445862`](https://github.com/brunomaida/Layers/commit/f445862dda19012f20c52b5cd174335c83290909) docs(S11.2): link issue #108
  - [`f4fe15f`](https://github.com/brunomaida/Layers/commit/f4fe15f8af46e0cc7c0717666fd7c5511a8e54ac) feat(S11.2): replace the Texts tab with a filter in Layers (S11.2 Task 1)
  - [`625dcf7`](https://github.com/brunomaida/Layers/commit/625dcf75e33161988199045927a1f4e6e1f73f64) feat(S11.2): compact the panel header into icons (S11.2 Task 2)
  - [`0af0c43`](https://github.com/brunomaida/Layers/commit/0af0c435d467eef98ddb39f67a4d94fcf28599b0) fix(S11.2): restore header icon colour and mono breadcrumb (S11.2 Task 2)
  - [`c37a8cd`](https://github.com/brunomaida/Layers/commit/c37a8cde65bb05fd0712705a33270996400f106b) feat(S11.2): slim inline text editor with pencil and inspector lock (S11.2 Task 3)
  - [`16b9081`](https://github.com/brunomaida/Layers/commit/16b9081bfe81262cb15562b9cc3297a2113a50dc) fix(S11.2): clear the mark buttons' lock title and draw the pencil in CSS (S11.2 Task 3)
  - [`1ba9fcc`](https://github.com/brunomaida/Layers/commit/1ba9fcc1590932262bc296885d3781b319e30b77) fix(S11.2): keep the inspector lock across rerenders and order the page language first (S11.2 Task 3)
  - [`e45c53c`](https://github.com/brunomaida/Layers/commit/e45c53c4f4bb29a152c42e99dc0f2bca0e2a0fd1) feat(S11.2): resizable list and themed scrollbars (S11.2 Task 4)
  - [`00f229e`](https://github.com/brunomaida/Layers/commit/00f229e16289bf27c07d0bb24350abf8f4f4ed9d) fix(S11.2): reset host scrollbar properties inside the panel (S11.2 Task 4)
  - [`9261355`](https://github.com/brunomaida/Layers/commit/926135509f34c50ba6a0506a442ec573f44697fc) docs(S11.2): document the compact panel (S11.2 Task 5)
  - [`f281d61`](https://github.com/brunomaida/Layers/commit/f281d6131c190bb1b74e040138f5187581bf9135) docs(S11.2): record the draw cost measured on head (S11.2 Task 5)
  - [`c1b3786`](https://github.com/brunomaida/Layers/commit/c1b3786ea784cacfcf0a294a998f1f6b2050efeb) fix(S11.2): apply the final review findings (S11.2 Task 5)
  - [`50085a2`](https://github.com/brunomaida/Layers/commit/50085a2ba08fc2b1d7051a9fd6009a8086795d23) docs(S11.2): record as-built deviations (S11.2 Task 5)
- **Changed:** `ve/`: topo do painel em ícones, de 8 para 3 linhas (4 no pior caso). (#108)
  - [`78f2ed2`](https://github.com/brunomaida/Layers/commit/78f2ed20f215a0e087079686c94f5d91f0526ed2) docs(S11.2): reserve leaf for compact ve panel and text filter
  - [`dfc16f1`](https://github.com/brunomaida/Layers/commit/dfc16f1e7be7583cd85ac580d1979a881df43599) docs(S11.2): add design spec and approved mock
  - [`15d6fc0`](https://github.com/brunomaida/Layers/commit/15d6fc00d820c242d98a8df010d783efdd99cb17) docs(S11.2): cover attribute fields in inspector rule and link spec
  - [`a5b3516`](https://github.com/brunomaida/Layers/commit/a5b35165545e17f52412a059a8f4358afa5a5160) docs(S11.2): add implementation plan
  - [`daf544b`](https://github.com/brunomaida/Layers/commit/daf544b46aeb8ba58f96d00c8fbeed5cd0f432d4) docs(S11.2): fix plan per adversarial review
  - [`345130f`](https://github.com/brunomaida/Layers/commit/345130fc7b55d101d4443b8635a58a89cb9f7f68) docs(S11.2): fix second review findings in the plan
  - [`0013a41`](https://github.com/brunomaida/Layers/commit/0013a414ce0d392b5cc6a63b389405bd807062ae) docs(S11.2): reset crumb signature when selection clears
  - [`f445862`](https://github.com/brunomaida/Layers/commit/f445862dda19012f20c52b5cd174335c83290909) docs(S11.2): link issue #108
  - [`f4fe15f`](https://github.com/brunomaida/Layers/commit/f4fe15f8af46e0cc7c0717666fd7c5511a8e54ac) feat(S11.2): replace the Texts tab with a filter in Layers (S11.2 Task 1)
  - [`625dcf7`](https://github.com/brunomaida/Layers/commit/625dcf75e33161988199045927a1f4e6e1f73f64) feat(S11.2): compact the panel header into icons (S11.2 Task 2)
  - [`0af0c43`](https://github.com/brunomaida/Layers/commit/0af0c435d467eef98ddb39f67a4d94fcf28599b0) fix(S11.2): restore header icon colour and mono breadcrumb (S11.2 Task 2)
  - [`c37a8cd`](https://github.com/brunomaida/Layers/commit/c37a8cde65bb05fd0712705a33270996400f106b) feat(S11.2): slim inline text editor with pencil and inspector lock (S11.2 Task 3)
  - [`16b9081`](https://github.com/brunomaida/Layers/commit/16b9081bfe81262cb15562b9cc3297a2113a50dc) fix(S11.2): clear the mark buttons' lock title and draw the pencil in CSS (S11.2 Task 3)
  - [`1ba9fcc`](https://github.com/brunomaida/Layers/commit/1ba9fcc1590932262bc296885d3781b319e30b77) fix(S11.2): keep the inspector lock across rerenders and order the page language first (S11.2 Task 3)
  - [`e45c53c`](https://github.com/brunomaida/Layers/commit/e45c53c4f4bb29a152c42e99dc0f2bca0e2a0fd1) feat(S11.2): resizable list and themed scrollbars (S11.2 Task 4)
  - [`00f229e`](https://github.com/brunomaida/Layers/commit/00f229e16289bf27c07d0bb24350abf8f4f4ed9d) fix(S11.2): reset host scrollbar properties inside the panel (S11.2 Task 4)
  - [`9261355`](https://github.com/brunomaida/Layers/commit/926135509f34c50ba6a0506a442ec573f44697fc) docs(S11.2): document the compact panel (S11.2 Task 5)
  - [`f281d61`](https://github.com/brunomaida/Layers/commit/f281d6131c190bb1b74e040138f5187581bf9135) docs(S11.2): record the draw cost measured on head (S11.2 Task 5)
  - [`c1b3786`](https://github.com/brunomaida/Layers/commit/c1b3786ea784cacfcf0a294a998f1f6b2050efeb) fix(S11.2): apply the final review findings (S11.2 Task 5)
  - [`50085a2`](https://github.com/brunomaida/Layers/commit/50085a2ba08fc2b1d7051a9fd6009a8086795d23) docs(S11.2): record as-built deviations (S11.2 Task 5)
- **Changed:** `ve/`: a aba "Textos" sai; a chave "Só textos", na seção Camadas, mostra a lista de textos. (#108)
  - [`78f2ed2`](https://github.com/brunomaida/Layers/commit/78f2ed20f215a0e087079686c94f5d91f0526ed2) docs(S11.2): reserve leaf for compact ve panel and text filter
  - [`dfc16f1`](https://github.com/brunomaida/Layers/commit/dfc16f1e7be7583cd85ac580d1979a881df43599) docs(S11.2): add design spec and approved mock
  - [`15d6fc0`](https://github.com/brunomaida/Layers/commit/15d6fc00d820c242d98a8df010d783efdd99cb17) docs(S11.2): cover attribute fields in inspector rule and link spec
  - [`a5b3516`](https://github.com/brunomaida/Layers/commit/a5b35165545e17f52412a059a8f4358afa5a5160) docs(S11.2): add implementation plan
  - [`daf544b`](https://github.com/brunomaida/Layers/commit/daf544b46aeb8ba58f96d00c8fbeed5cd0f432d4) docs(S11.2): fix plan per adversarial review
  - [`345130f`](https://github.com/brunomaida/Layers/commit/345130fc7b55d101d4443b8635a58a89cb9f7f68) docs(S11.2): fix second review findings in the plan
  - [`0013a41`](https://github.com/brunomaida/Layers/commit/0013a414ce0d392b5cc6a63b389405bd807062ae) docs(S11.2): reset crumb signature when selection clears
  - [`f445862`](https://github.com/brunomaida/Layers/commit/f445862dda19012f20c52b5cd174335c83290909) docs(S11.2): link issue #108
  - [`f4fe15f`](https://github.com/brunomaida/Layers/commit/f4fe15f8af46e0cc7c0717666fd7c5511a8e54ac) feat(S11.2): replace the Texts tab with a filter in Layers (S11.2 Task 1)
  - [`625dcf7`](https://github.com/brunomaida/Layers/commit/625dcf75e33161988199045927a1f4e6e1f73f64) feat(S11.2): compact the panel header into icons (S11.2 Task 2)
  - [`0af0c43`](https://github.com/brunomaida/Layers/commit/0af0c435d467eef98ddb39f67a4d94fcf28599b0) fix(S11.2): restore header icon colour and mono breadcrumb (S11.2 Task 2)
  - [`c37a8cd`](https://github.com/brunomaida/Layers/commit/c37a8cde65bb05fd0712705a33270996400f106b) feat(S11.2): slim inline text editor with pencil and inspector lock (S11.2 Task 3)
  - [`16b9081`](https://github.com/brunomaida/Layers/commit/16b9081bfe81262cb15562b9cc3297a2113a50dc) fix(S11.2): clear the mark buttons' lock title and draw the pencil in CSS (S11.2 Task 3)
  - [`1ba9fcc`](https://github.com/brunomaida/Layers/commit/1ba9fcc1590932262bc296885d3781b319e30b77) fix(S11.2): keep the inspector lock across rerenders and order the page language first (S11.2 Task 3)
  - [`e45c53c`](https://github.com/brunomaida/Layers/commit/e45c53c4f4bb29a152c42e99dc0f2bca0e2a0fd1) feat(S11.2): resizable list and themed scrollbars (S11.2 Task 4)
  - [`00f229e`](https://github.com/brunomaida/Layers/commit/00f229e16289bf27c07d0bb24350abf8f4f4ed9d) fix(S11.2): reset host scrollbar properties inside the panel (S11.2 Task 4)
  - [`9261355`](https://github.com/brunomaida/Layers/commit/926135509f34c50ba6a0506a442ec573f44697fc) docs(S11.2): document the compact panel (S11.2 Task 5)
  - [`f281d61`](https://github.com/brunomaida/Layers/commit/f281d6131c190bb1b74e040138f5187581bf9135) docs(S11.2): record the draw cost measured on head (S11.2 Task 5)
  - [`c1b3786`](https://github.com/brunomaida/Layers/commit/c1b3786ea784cacfcf0a294a998f1f6b2050efeb) fix(S11.2): apply the final review findings (S11.2 Task 5)
  - [`50085a2`](https://github.com/brunomaida/Layers/commit/50085a2ba08fc2b1d7051a9fd6009a8086795d23) docs(S11.2): record as-built deviations (S11.2 Task 5)
- **Changed:** `ve/`: editor na linha só com os campos, um por idioma do host, o da página primeiro. (#108)
  - [`c37a8cd`](https://github.com/brunomaida/Layers/commit/c37a8cde65bb05fd0712705a33270996400f106b) feat(S11.2): slim inline text editor with pencil and inspector lock (S11.2 Task 3)
  - [`00f229e`](https://github.com/brunomaida/Layers/commit/00f229e16289bf27c07d0bb24350abf8f4f4ed9d) fix(S11.2): reset host scrollbar properties inside the panel (S11.2 Task 4)
- **Changed:** `ve/`: com o editor na linha aberto, o inspetor desabilita os campos do mesmo texto. (#108)
  - [`c37a8cd`](https://github.com/brunomaida/Layers/commit/c37a8cde65bb05fd0712705a33270996400f106b) feat(S11.2): slim inline text editor with pencil and inspector lock (S11.2 Task 3)
- **Changed:** `ve/`: barras de rolagem finas e no tema dentro do painel. (#108)
  - [`78f2ed2`](https://github.com/brunomaida/Layers/commit/78f2ed20f215a0e087079686c94f5d91f0526ed2) docs(S11.2): reserve leaf for compact ve panel and text filter
  - [`dfc16f1`](https://github.com/brunomaida/Layers/commit/dfc16f1e7be7583cd85ac580d1979a881df43599) docs(S11.2): add design spec and approved mock
  - [`15d6fc0`](https://github.com/brunomaida/Layers/commit/15d6fc00d820c242d98a8df010d783efdd99cb17) docs(S11.2): cover attribute fields in inspector rule and link spec
  - [`a5b3516`](https://github.com/brunomaida/Layers/commit/a5b35165545e17f52412a059a8f4358afa5a5160) docs(S11.2): add implementation plan
  - [`daf544b`](https://github.com/brunomaida/Layers/commit/daf544b46aeb8ba58f96d00c8fbeed5cd0f432d4) docs(S11.2): fix plan per adversarial review
  - [`345130f`](https://github.com/brunomaida/Layers/commit/345130fc7b55d101d4443b8635a58a89cb9f7f68) docs(S11.2): fix second review findings in the plan
  - [`0013a41`](https://github.com/brunomaida/Layers/commit/0013a414ce0d392b5cc6a63b389405bd807062ae) docs(S11.2): reset crumb signature when selection clears
  - [`f445862`](https://github.com/brunomaida/Layers/commit/f445862dda19012f20c52b5cd174335c83290909) docs(S11.2): link issue #108
  - [`f4fe15f`](https://github.com/brunomaida/Layers/commit/f4fe15f8af46e0cc7c0717666fd7c5511a8e54ac) feat(S11.2): replace the Texts tab with a filter in Layers (S11.2 Task 1)
  - [`625dcf7`](https://github.com/brunomaida/Layers/commit/625dcf75e33161988199045927a1f4e6e1f73f64) feat(S11.2): compact the panel header into icons (S11.2 Task 2)
  - [`0af0c43`](https://github.com/brunomaida/Layers/commit/0af0c435d467eef98ddb39f67a4d94fcf28599b0) fix(S11.2): restore header icon colour and mono breadcrumb (S11.2 Task 2)
  - [`c37a8cd`](https://github.com/brunomaida/Layers/commit/c37a8cde65bb05fd0712705a33270996400f106b) feat(S11.2): slim inline text editor with pencil and inspector lock (S11.2 Task 3)
  - [`16b9081`](https://github.com/brunomaida/Layers/commit/16b9081bfe81262cb15562b9cc3297a2113a50dc) fix(S11.2): clear the mark buttons' lock title and draw the pencil in CSS (S11.2 Task 3)
  - [`1ba9fcc`](https://github.com/brunomaida/Layers/commit/1ba9fcc1590932262bc296885d3781b319e30b77) fix(S11.2): keep the inspector lock across rerenders and order the page language first (S11.2 Task 3)
  - [`e45c53c`](https://github.com/brunomaida/Layers/commit/e45c53c4f4bb29a152c42e99dc0f2bca0e2a0fd1) feat(S11.2): resizable list and themed scrollbars (S11.2 Task 4)
  - [`00f229e`](https://github.com/brunomaida/Layers/commit/00f229e16289bf27c07d0bb24350abf8f4f4ed9d) fix(S11.2): reset host scrollbar properties inside the panel (S11.2 Task 4)
  - [`9261355`](https://github.com/brunomaida/Layers/commit/926135509f34c50ba6a0506a442ec573f44697fc) docs(S11.2): document the compact panel (S11.2 Task 5)
  - [`f281d61`](https://github.com/brunomaida/Layers/commit/f281d6131c190bb1b74e040138f5187581bf9135) docs(S11.2): record the draw cost measured on head (S11.2 Task 5)
  - [`c1b3786`](https://github.com/brunomaida/Layers/commit/c1b3786ea784cacfcf0a294a998f1f6b2050efeb) fix(S11.2): apply the final review findings (S11.2 Task 5)
  - [`50085a2`](https://github.com/brunomaida/Layers/commit/50085a2ba08fc2b1d7051a9fd6009a8086795d23) docs(S11.2): record as-built deviations (S11.2 Task 5)
- **Perf:** measured — 1.523 elementos, chave desligada: `ve:tx-extract` mediana 5,7 e 6,1 ms em duas rodadas de 20 leituras (orçamento estimado 8 ms), sem desenho.
  - [`f281d61`](https://github.com/brunomaida/Layers/commit/f281d6131c190bb1b74e040138f5187581bf9135) docs(S11.2): record the draw cost measured on head (S11.2 Task 5)
- **Perf:** measured — chave desligada, arraste de 2,5 a 3 s: mover de bloco e controle deslizante, 1 leitura ao soltar; deslocar, redimensionar e arrastar o rótulo, nenhuma.
  - [`f281d61`](https://github.com/brunomaida/Layers/commit/f281d6131c190bb1b74e040138f5187581bf9135) docs(S11.2): record the draw cost measured on head (S11.2 Task 5)
- **Perf:** measured — chave ligada, 610 textos: cada edição confirmada no inspetor lê (mediana 5,5 ms) e redesenha a lista (3,6 ms), porque as duas ficam na tela.
  - [`f281d61`](https://github.com/brunomaida/Layers/commit/f281d6131c190bb1b74e040138f5187581bf9135) docs(S11.2): record the draw cost measured on head (S11.2 Task 5)
- **Perf:** measured — chave ligada: nos campos de texto e de atributo e no seletor de cor do inspetor, 10 eventos `input` seguidos (um por frame) fazem 1 leitura, 150 ms depois do último (antes, 10); com a chave desligada, 1 leitura no fim. O controle deslizante não lê durante o arraste.
  - [`f281d61`](https://github.com/brunomaida/Layers/commit/f281d6131c190bb1b74e040138f5187581bf9135) docs(S11.2): record the draw cost measured on head (S11.2 Task 5)
- **Perf:** measured — 401 linhas, todas desenhadas: `ve:tx-draw` mediana 13,4 a 16,1 ms em 6 rodadas de 20 (orçamento 16 ms, sensível à carga); `16b9081`, alternado na mesma máquina, 13,3 a 14,4 ms.
  - [`16b9081`](https://github.com/brunomaida/Layers/commit/16b9081bfe81262cb15562b9cc3297a2113a50dc) fix(S11.2): clear the mark buttons' lock title and draw the pencil in CSS (S11.2 Task 3)
  - [`f281d61`](https://github.com/brunomaida/Layers/commit/f281d6131c190bb1b74e040138f5187581bf9135) docs(S11.2): record the draw cost measured on head (S11.2 Task 5)

### Todos os commits

- [`78f2ed2`](https://github.com/brunomaida/Layers/commit/78f2ed20f215a0e087079686c94f5d91f0526ed2) docs(S11.2): reserve leaf for compact ve panel and text filter
- [`dfc16f1`](https://github.com/brunomaida/Layers/commit/dfc16f1e7be7583cd85ac580d1979a881df43599) docs(S11.2): add design spec and approved mock
- [`15d6fc0`](https://github.com/brunomaida/Layers/commit/15d6fc00d820c242d98a8df010d783efdd99cb17) docs(S11.2): cover attribute fields in inspector rule and link spec
- [`a5b3516`](https://github.com/brunomaida/Layers/commit/a5b35165545e17f52412a059a8f4358afa5a5160) docs(S11.2): add implementation plan
- [`daf544b`](https://github.com/brunomaida/Layers/commit/daf544b46aeb8ba58f96d00c8fbeed5cd0f432d4) docs(S11.2): fix plan per adversarial review
- [`345130f`](https://github.com/brunomaida/Layers/commit/345130fc7b55d101d4443b8635a58a89cb9f7f68) docs(S11.2): fix second review findings in the plan
- [`0013a41`](https://github.com/brunomaida/Layers/commit/0013a414ce0d392b5cc6a63b389405bd807062ae) docs(S11.2): reset crumb signature when selection clears
- [`f445862`](https://github.com/brunomaida/Layers/commit/f445862dda19012f20c52b5cd174335c83290909) docs(S11.2): link issue #108
- [`f4fe15f`](https://github.com/brunomaida/Layers/commit/f4fe15f8af46e0cc7c0717666fd7c5511a8e54ac) feat(S11.2): replace the Texts tab with a filter in Layers (S11.2 Task 1)
- [`625dcf7`](https://github.com/brunomaida/Layers/commit/625dcf75e33161988199045927a1f4e6e1f73f64) feat(S11.2): compact the panel header into icons (S11.2 Task 2)
- [`0af0c43`](https://github.com/brunomaida/Layers/commit/0af0c435d467eef98ddb39f67a4d94fcf28599b0) fix(S11.2): restore header icon colour and mono breadcrumb (S11.2 Task 2)
- [`c37a8cd`](https://github.com/brunomaida/Layers/commit/c37a8cde65bb05fd0712705a33270996400f106b) feat(S11.2): slim inline text editor with pencil and inspector lock (S11.2 Task 3)
- [`16b9081`](https://github.com/brunomaida/Layers/commit/16b9081bfe81262cb15562b9cc3297a2113a50dc) fix(S11.2): clear the mark buttons' lock title and draw the pencil in CSS (S11.2 Task 3)
- [`1ba9fcc`](https://github.com/brunomaida/Layers/commit/1ba9fcc1590932262bc296885d3781b319e30b77) fix(S11.2): keep the inspector lock across rerenders and order the page language first (S11.2 Task 3)
- [`e45c53c`](https://github.com/brunomaida/Layers/commit/e45c53c4f4bb29a152c42e99dc0f2bca0e2a0fd1) feat(S11.2): resizable list and themed scrollbars (S11.2 Task 4)
- [`00f229e`](https://github.com/brunomaida/Layers/commit/00f229e16289bf27c07d0bb24350abf8f4f4ed9d) fix(S11.2): reset host scrollbar properties inside the panel (S11.2 Task 4)
- [`9261355`](https://github.com/brunomaida/Layers/commit/926135509f34c50ba6a0506a442ec573f44697fc) docs(S11.2): document the compact panel (S11.2 Task 5)
- [`f281d61`](https://github.com/brunomaida/Layers/commit/f281d6131c190bb1b74e040138f5187581bf9135) docs(S11.2): record the draw cost measured on head (S11.2 Task 5)
- [`c1b3786`](https://github.com/brunomaida/Layers/commit/c1b3786ea784cacfcf0a294a998f1f6b2050efeb) fix(S11.2): apply the final review findings (S11.2 Task 5)
- [`50085a2`](https://github.com/brunomaida/Layers/commit/50085a2ba08fc2b1d7051a9fd6009a8086795d23) docs(S11.2): record as-built deviations (S11.2 Task 5)

## Custo (tokens + tempo)

| Sessão | Início | Duração | Input | Output | Cache read | Cache create |
|---|---|---:|---:|---:|---:|---:|
| `edc1dbb4` | 2026-12-13 16:46 | 22.81h | 878 | 378.5k | 80.25M | 2.29M |
| `agent-a3` | 2026-12-14 10:21 | 8.4m | 104 | 57.3k | 4.61M | 268.1k |
| `agent-a3` | 2026-12-14 10:42 | 19.1m | 152 | 107.5k | 8.88M | 378.6k |
| `agent-a8` | 2026-12-14 11:04 | 38.8m | 226 | 233.0k | 18.11M | 2.09M |
| `agent-a4` | 2026-12-14 12:10 | 10.2m | 96 | 60.9k | 3.74M | 237.1k |
| `agent-ae` | 2026-12-14 12:21 | 38.4m | 298 | 283.3k | 23.58M | 1.87M |
| `agent-a0` | 2026-12-14 12:45 | 7.6m | 82 | 60.4k | 2.84M | 250.7k |
| `agent-a1` | 2026-12-14 13:00 | 1.9m | 28 | 6.3k | 320.9k | 41.7k |
| `agent-a7` | 2026-12-14 13:02 | 56.9m | 372 | 212.7k | 34.55M | 1.41M |
| `agent-ab` | 2026-12-14 13:36 | 11.5m | 126 | 74.0k | 5.66M | 332.6k |
| `agent-a6` | 2026-12-14 13:59 | 1.9m | 30 | 12.5k | 342.2k | 74.0k |
| `agent-a1` | 2026-12-14 14:04 | 22.7m | 150 | 84.4k | 8.63M | 481.0k |
| `agent-a1` | 2026-12-14 14:27 | 4.6m | 64 | 26.6k | 1.44M | 170.2k |
| `agent-ac` | 2026-12-14 14:32 | 19.3m | 236 | 162.7k | 17.43M | 787.4k |
| `agent-a3` | 2026-12-14 14:52 | 5.0m | 16 | 6.2k | 81.0k | 30.0k |
| `agent-a1` | 2026-12-14 14:52 | 16.2m | 156 | 86.4k | 8.53M | 369.8k |
| `agent-a7` | 2026-12-14 15:09 | 19.0m | 174 | 94.4k | 16.38M | 851.4k |
| `agent-a3` | 2026-12-14 15:28 | 4.7m | 56 | 26.7k | 1.35M | 142.7k |
| **Total (18)** | — | **27.59h** | **3.2k** | **1.97M** | **236.74M** | **12.08M** |
