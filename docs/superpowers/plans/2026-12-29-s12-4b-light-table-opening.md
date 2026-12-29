---
title: "S12.4b — Abertura, projetos e aparência da Mesa: plano de implementação"
type: plan
solution: Layers
status: draft
created: 2026-12-29
---

# S12.4b · Abertura, projetos e aparência da Mesa: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** em `?ui=mesa`, abrir, trocar, recarregar e fechar projetos, escolher tema e cor, seguir o claro e o escuro do sistema, e usar colunas e câmera, com a abertura aprovada no mock.

**Architecture:** temas, preferências e contas de layout são funções puras em `lib/layers-core.js`. No `index.html`, os valores de projeto saem de `atualVals()` para `projectVals()`, lido pelas duas telas; a raiz da Mesa ganha cabeçalho, colunas, menu, diálogos e câmera. Loader, histórico, gravação e desfazer não mudam.

**Tech Stack:** JS puro (core em ES5), React 18 UMD via `support.js`, Vitest, Playwright.

**Spec:** [2026-12-28-s12-4-light-table-screen-design.md](../specs/2026-12-28-s12-4-light-table-screen-design.md), fatia S12.4b

## Context

- **Reuses:** `menuGo`, `menuRoots`, `menuAct`, `menuEscape`; `pickDir`, `pickZip`, `addRepo`, `useRepo`, `openHist`, `saveHist`, `resetUI`, `reloadProject`, `restructureProject`, `retryCreateLayersJson`, `switchLayout`, `dismissStale`, `exportCfg`, `importCfg`; `orbit`, `pan`, `zoomBy`, `frame`, `resetView`; `undo`, `redo`; `uiMode`, `mesaPrefs`; `openMesa`, `connectEntries`, `connectZip`, `act`.
- **ADRs:** 2026-12-25 (Mesa de luz atrás de uma chave), 2026-12-05 (JS puro). Nenhuma nova.
- **Out of scope:** listas de Níveis, Árvore e Regras, busca, esqueleto (S12.4c); painel de propriedades (S12.4d); Medir, Caixa, Usar a página, menu ⋯ do palco, Lado a lado, Cobertura e Atalhos (S12.4e); pilha, Revisar e Salvar (S12.5); três abas do celular.

## Decisões deste plano

| Tema | Decisão | Por quê |
|---|---|---|
| Botão sem função | Fica fora até a fatia dele. O menu do projeto não mostra Cobertura nem Atalhos; o menu ⋯ chega na S12.4e | Regra da spec |
| Colunas antes da c e da d | Esquerda: título Página, contagem de elementos e Plano. Direita: nome, `arquivo:linha` e tamanho do elemento, só leitura | A casca já se testa; as listas entram no lugar delas |
| Frames com intensidade | A linha de paridade passa à S12.4c | No mock, a intensidade mora no Esqueleto |
| Cores de origem e estilo dos títulos | A linha de paridade passa à S12.4d | Só têm efeito no painel de propriedades |
| Cores das camadas | Entram na S12.4c | Só têm efeito em Níveis |
| Projeto sem `layers.json` | Botão Criar layers.json, sem a lista de páginas a marcar do quadro | A criação automática de hoje escolhe a página; marcar é função nova |
| Fechar com ajuste pendente | `closeProject()` nova guarda ajustes e requisições, como no quadro. Só confirma quando algo se perderia | `resetUI` apaga também as requisições e os ajustes dos outros layouts |
| Recarregar com ajuste pendente | Pede confirmação e descarta, como na tela atual; o texto do menu diz isso | O quadro diz que os ajustes continuam; reaplicar depois da releitura é da S12.5 |
| Lista de projetos no início | O cartão sem projeto mostra também `Últimos projetos` | O quadro só tem os três botões; reabrir o último custaria um clique a mais |
| Importar | Seletor de arquivo, como na tela atual | O quadro cola texto; o arquivo já existe e funciona |
| E2E nas duas telas | `autoCreate_*`, `Watch_*`, `WatchGlobs_*`, `Restructure_*`, `Reload_*` e `Compat_GithubRepoMocked_*` | É o grupo Projetos e arquivos que a spec pede |
| Tamanho do texto | `calc(Npx*var(--fs))`, como na tela atual, e não `zoom` | `zoom` muda as coordenadas do palco |

## Global Constraints

- Branch: `feature/261229-0-s12-4b-light-table-opening`.
- `support.js` não é editado. `lib/layers-core.js` continua ES5 e sem DOM.
- Sem `ui=mesa`, o DOM do app é igual ao de referência (`Atual_SemUi_DomIgual`).
- Nenhuma requisição externa no carregamento; `<style>` do helmet só com `@font-face`, `@keyframes` e resets. Regras da Mesa ali começam por `[data-ui="mesa"]` e só tratam foco, `:disabled` e placeholder.
- Medidas, espaços e textos: os quadros `Abertura*` e `Main` em `docs/design/s12-light-table/boards/`. Onde o quadro e este plano divergem, vale o plano.
- A Mesa lê cor só por variável: mesa `--bg0`, painel `--bg1`, campo `--bg2`, tinta `--fg0`, sub `--fg3`, linha `--line1`, seleção `--sel`, texto na seleção `--onSel`.
- Sobre a cor mesa, texto só em tinta: sub e seleção não chegam a 4,5 ali.
- Controle é elemento nativo ou com papel, com nome acessível, foco visível de 2 px e alvo de 24 px, menos as divisórias.
- Linha que repete dado do projeto leva `data-row` e fica fora da contagem. Só abas de layout e itens do histórico usam `data-row` nesta fatia.
- A Mesa grava só `mesa` em `layers/v1/ui`, com uma exceção: Importar.
- `index.html` é editado por âncora única, com a contagem conferida.
- Testes: `Metodo_Cenario_Esperado`; os da Mesa em `e2e/mesa.spec.js`. Comentários e commits em EN, sem atribuição a IA. `npm test` verde em cada commit.
- Toda task de tela abre o app no Chromium e confere a captura ao lado do quadro antes do commit. Os quadros não abrem do repositório, porque falta o runtime do Design: quem coordena passa a captura do quadro no despacho.
- O contêiner da Mesa continua com só dois filhos, a raiz `data-ui="mesa"` e o host. O palco mantém `aria-label="Página"`, único na tela, e o cartão de erro mantém `role="alert"`.
- Setas, Enter, Espaço e Esc tratados por menu, divisória, deslizador ou diálogo não chegam ao `onKey` da janela.
- `ok` e `err` só colorem o palco; texto da Mesa usa tinta, sub ou seleção.
- E2E: `npx playwright test <arquivo> --project=chromium --trace off`; execuções em paralelo com `--output` próprio.

## Review Focus

| Entrada | Comportamento esperado | Task |
|---|---|---|
| Janela de 1024 px com as duas colunas no máximo | O palco fica com 360 px ou mais, e a largura guardada não muda | 2 |
| Projeto do GitHub aberto na Mesa | A confirmação aparece antes de qualquer requisição | 3 |
| Fechar com ajuste e requisição pendentes, e reabrir | Os dois voltam, e também os do outro layout | 3 |
| Importar na Mesa um arquivo da tela atual | O tema e os painéis da tela atual são gravados e não mexem na Mesa aberta | 4 |
| Só mexer no Plano e abrir a tela atual | A câmera da Mesa é a que vale, como nos outros movimentos | 5 |

## Design: Architecture & Flows

```
 lib/layers-core.js (puro)              index.html
 ┌──────────────────────────┐   ┌─────────────────────────────────────────┐
 │ MESA_THEMES, MESA_SELS   │──▶│ applyTheme ─▶ variáveis CSS             │ T1, T2
 │ mesaPrefs         [EDIT] │──▶│ setMesa(patch) ─▶ state.mesa            │ T2
 │ mesaTheme, mesaVars      │   │   ▲ matchMedia ─▶ state.sysDark         │ T2
 │ mesaCols          [NOVO] │──▶│ colunas da Mesa                         │ T2
 │ planeDepth, perspOf      │──▶│ Plano e Perspectiva                     │ T5
 └──────────────────────────┘   │                                         │
                                │ atualVals ─┐                            │
                                │            ├─ projectVals [NOVO] ◀ hist │ T3
                                │ mesaVals ──┘   stale, modal, loadError  │
                                └─────────────────────────────────────────┘
```

### Mockup: a Mesa ao fim da fatia b

```
┌───────────────────────────────────────────────────────────────────────┐
│ Layers  Student Dashboard ▾  Início  Notas              ↶  ↷          │ <-- NOVO
├──────────────┬─────────────────────────────────────────┬──────────────┤
│ Página 93  « │ [ style.css mudou no disco  Recarregar ×]│ .eg        » │ <-- NOVO
│              │                                         │ style.css 213│
│              │        página plana, seleção            │ 320 × 180    │
│              │                                         │              │
│ Plano ●──    │ [✛]                                     │              │ <-- NOVO
└──────────────┴─────────────────────────────────────────┴──────────────┘
 Menu do projeto: Abrir projeto · Fechar o projeto · Recarregar do disco ·
                  Analisar de novo, do zero · Aparência
```

## Critical Files

| Arquivo | Papel |
|---|---|
| `lib/layers-core.js` | Temas, cores, preferências, larguras, Plano e Perspectiva |
| `index.html` | Tema do sistema, `projectVals`, raiz da Mesa |
| `test/mesa.test.js` | Unit |
| `e2e/mesa.spec.js`, `e2e/mesa-helpers.js`, `e2e/folder-helpers.js` | E2E e seletores por tela |
| `docs/s12-parity.md`, `docs/ARCHITECTURE.md`, `docs/LOCAL-SETUP.md`, `docs/RELEASE-CHECKLIST.md` | Docs |

### Task 1: Temas, cores e preferências no core

**Files:**
- Modify: `lib/layers-core.js` (bloco Light Table)
- Test: `test/mesa.test.js`

**Interfaces:**
- Produces:
  - `MESA_THEMES`: objeto congelado `nome -> { dark: boolean, c: [mesa, painel, campo, tinta, sub, linha] }`; `MESA_SELS`: `nome -> [claro, escuro]`;
  - `MESA_DEFAULTS = { theme: 'Mesa de luz', follow: true, light: 'Mesa de luz', dark: 'Sala escura', sel: 'Magenta', size: 1, left: 272, right: 296, leftOpen: true, rightOpen: true, persp: 4200, depth: 62, camOpen: false, camX: 14, camY: 16 }`;
  - `mesaPrefs(raw) -> object` com exatamente essas chaves;
  - `mesaTheme(prefs, sysDark) -> string`; `mesaVars(prefs, sysDark) -> object` de nomes sem `--`;
  - `contrast(hexA, hexB) -> number` (WCAG).

Valores, na ordem de `c`:

| Tema | dark | c |
|---|---|---|
| Mesa de luz | não | `#D3DCE1 #F6F9FA #E4EBEE #13222C #465864 #C5D0D6` |
| Linho | não | `#D9D2C4 #FBF9F4 #EDE8DC #2B2519 #655C4B #D2C9B6` |
| Papel | não | `#DADADA #FFFFFF #EEEEEE #1B1B1B #555555 #CFCFCF` |
| Sala escura | sim | `#16212A #212E37 #2E3D47 #ECF2F4 #A9B8C0 #3C4D58` |
| Ardósia | sim | `#1B2430 #263241 #344255 #EDF1F6 #ABB8C8 #42526A` |
| Cinza quente | sim | `#221F1C #302C28 #403B36 #F3EFEA #B9B0A6 #504A43` |
| Grafite | sim | `#1D1F23 #2A2D32 #383C42 #EEF0F2 #AEB4BB #464B52` |

Seleção: Magenta `#C4154A #FF8CA9`; Azul `#0B5CC2 #7DB6FF`; Laranja `#AC4800 #FFA25C`; Verde `#0E763C #6FDC9A`.

- [ ] **Step 1:** unit que falha.

```js
const names = Object.keys(core.MESA_THEMES), sels = Object.keys(core.MESA_SELS);
it.each(names.flatMap((t) => sels.map((s) => [t, s])))('mesaVars_%s_%s_TextoCom4e5', (theme, sel) => {
  const v = core.mesaVars(core.mesaPrefs({ theme, follow: false, sel }), false);
  const pairs = [['fg0', 'bg0'], ['fg0', 'bg1'], ['fg0', 'bg2'], ['fg3', 'bg1'], ['fg3', 'bg2'], ['sel', 'bg1'], ['sel', 'bg2'], ['onSel', 'sel'], ['bg1', 'fg0']];
  expect(pairs.filter(([a, b]) => core.contrast(v[a], v[b]) < 4.5)).toEqual([]);
});
it.each([['#000000', '#FFFFFF', 21], ['#777777', '#FFFFFF', 4.48]])('contrast_%s_%s', (a, b, n) => expect(core.contrast(a, b)).toBeCloseTo(n, 2));
it.each([[{}, false, 'Mesa de luz'], [{}, true, 'Sala escura'], [{ light: 'Papel', dark: 'Grafite' }, true, 'Grafite'],
  [{ follow: false, theme: 'Linho' }, true, 'Linho']])('mesaTheme_%j_%s', (p, d, t) => expect(core.mesaTheme(core.mesaPrefs(p), d)).toBe(t));
it.each([[undefined], [null], [[]], ['x'], [{ theme: 'toString', sel: 'constructor' }], [{ follow: 'sim', size: NaN, left: '300', leftOpen: 1, camX: Infinity }],
  [{ light: 'Grafite', dark: 'Papel' }]])('mesaPrefs_Invalido_DevolveOPadrao', (raw) => expect(core.mesaPrefs(raw)).toEqual(core.MESA_DEFAULTS));
it('mesaPrefs_ForaDaFaixa_Limita', () => expect(core.mesaPrefs({ size: 9, left: 1, right: 9999, persp: 1, depth: 0, camX: -5 }))
  .toMatchObject({ size: 1.3, left: 220, right: 560, persp: 900, depth: 1, camX: 4 }));
it('mesaPrefs_DaFatiaA_SegueOSistema', () => expect(core.mesaPrefs({ theme: 'Mesa de luz' }).follow).toBe(true));
```

- [ ] **Step 2:** rodar `npx vitest run test/mesa.test.js`: falha por `MESA_SELS` indefinido.
- [ ] **Step 3:** implementar. Faixas: `size` 0,8 a 1,3; `left` 220 a 520; `right` 260 a 560; `persp` 900 a 20000; `depth` 1 a 100; `camX` e `camY` 4 a 4000. Número finito fora da faixa é limitado; `NaN`, `Infinity` e outro tipo voltam ao padrão. `light` só aceita tema claro e `dark`, só escuro. `mesaVars` devolve `scheme` (`light` ou `dark`), `bg0`, `bg1`, `bg2`, `fg0`, `fg1` = tinta, `fg2` = `fg3` = sub, `line1`, `acc` = `sel` = `selHover`, `onSel` (`#FFFFFF` no claro, `#16212A` no escuro), `hlFg` = tinta, `bg1Rgb` e `selRgb` no formato `'196,21,74'`, sem espaços, `fs` = `String(size)`, `shadow2` (`rgba(19,34,44,.24)` no claro, `rgba(0,0,0,.45)` no escuro), e `ok`, `err`, `okRgb`, `errRgb` com os valores de `LIGHT_SEM` e `DARK_SEM` do `index.html`.
- [ ] **Step 4:** ajustar os testes da fatia a que esperam só `{ theme }`: `test/mesa.test.js` e `DEFAULTS` em `e2e/mesa.spec.js`, que passa a ser o objeto completo. `npm test` verde.
- [ ] **Step 5:** commit `feat(S12.4b): Light Table themes, colors and preferences (S12.4b Task 1)`.

### Task 2: Casca com cabeçalho, colunas e tema do sistema

**Files:**
- Modify: `lib/layers-core.js` (`mesaCols`); `index.html` (raiz da Mesa, `applyTheme`, `componentDidMount`, `componentWillUnmount`, `mesaVals`, estado inicial; remover `MESA_VARS`)
- Test: `test/mesa.test.js`, `e2e/mesa.spec.js`, `e2e/perf.spec.js`, `e2e/perf-helpers.js`

**Interfaces:**
- Consumes: Task 1.
- Produces: `setMesa(patch)`, que passa por `mesaPrefs`, chama `applyTheme` e deixa a gravação ao `persistSig`; `state.sysDark: boolean`; `LayersCore.mesaCols(prefs, vw) -> { left, right }` em px, com coluna recolhida valendo 46; âncoras `data-mesa="left" | "right" | "stage" | "shell"`; `aria-label` das divisórias `Largura da coluna da página` e `Largura da coluna do elemento`.

- [ ] **Step 1:** unit.

```js
it.each([
  [{}, 1440, { left: 272, right: 296 }], [{ leftOpen: false }, 1440, { left: 46, right: 296 }],
  [{ left: 520, right: 560 }, 1440, { left: 520, right: 560 }], [{ leftOpen: false, rightOpen: false }, 390, { left: 46, right: 46 }],
])('mesaCols_%j_%i', (p, vw, out) => expect(core.mesaCols(core.mesaPrefs(p), vw)).toEqual(out));
it('mesaCols_JanelaEstreita_PalcoFicaCom360', () => {
  const c = core.mesaCols(core.mesaPrefs({ left: 520, right: 560 }), 1024);
  expect(1024 - c.left - c.right).toBeGreaterThanOrEqual(360);
  expect(Math.min(c.left, c.right)).toBeGreaterThanOrEqual(220);
});
```

Quando falta lugar para os 360 px de palco, a ordem é: encolher a direita até 260, encolher a esquerda até 220, recolher a direita para 46, recolher a esquerda para 46.

- [ ] **Step 2:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_SeguirOSistema_TrocaSemRecarregar` | `emulateMedia` claro, escuro, claro: `--bg0` vai de `#D3DCE1` a `#16212A` e volta; um marcador posto em `window` continua lá; `color-scheme` calculado acompanha |
| `Mesa_SistemaDesligado_FicaNoTema` | `follow: false, theme: 'Linho'`: `emulateMedia` escuro não muda `--bg0` |
| `Mesa_Colunas_RecolhemEVoltam` | O botão recolhe para 46 px, `aria-expanded` acompanha, o palco cresce e a página se reenquadra; recarregada, continua recolhida |
| `Mesa_Colunas_LarguraPorArrasteTeclaEDoisCliques` | Arrastar 60 px dá 332; seta para a direita soma 10 e não muda `panX`; dois cliques voltam a 272; `aria-valuenow` acompanha; a coluna direita faz o espelho |
| `Mesa_JanelaDe1024_PalcoVisivel` | Com 520 e 560 guardados: palco com 360 px ou mais, sem rolagem horizontal, e `mesa.left` e `mesa.right` intactos |
| `Mesa_Layouts_Trocam` | Em `multi-layout`: um botão por layout, `aria-pressed` no ativo, clique troca `project.layoutId`; em `student-dashboard`, sem `nav` |
| `Mesa_DesfazerERefazer_PorBotao` | Sem histórico, os dois `disabled`; depois de `edit`, Desfazer tira a mudança e Refazer a devolve; sem projeto, os dois somem |

- [ ] **Step 3:** adaptar os testes que a casca muda.
  - `Mesa_ControlesDaAtual_Inalcancaveis`: sai a contagem zero de controles. Ficam `[data-menu="hist"]` ausente, `Importar configuração…` ausente e a checagem do Tab.
  - `Orbit_Mesa_NoMaximo1p1DaAtual`: a janela da Mesa passa a 1508 px de largura (940 + 272 + 296), com a altura que der o palco de 724 px; `CAMERA` ganha `persp: 1600`; `orbitDrag` procura primeiro `[data-mesa="stage"]` e mantém a busca pelo `radial-gradient` para a tela atual. As divisórias ficam sobre as colunas e as bordas entram na largura delas (`box-sizing: border-box`), para o palco ter 940 px exatos. A igualdade de cena continua exigida.
- [ ] **Step 4:** implementar. `applyTheme`, na Mesa, escreve `mesaVars(state.mesa, state.sysDark)`. O ouvinte de `matchMedia('(prefers-color-scheme: dark)')` só existe na Mesa e sai no `componentWillUnmount`. Cores literais da raiz viram variáveis; textos em `calc(Npx*var(--fs))`; altura de cabeçalho e botões com `min-height`. A coluna esquerda leva `aria-label="Painel da página"` e a direita, `Painel do elemento`. O arraste usa `pointer capture` e grava ao soltar. `Página` conta `s.nodes.length`. Na direita, `sel.name`, `arquivo:linha` de `ruleOf(sel)` e `w × h`.
- [ ] **Step 5:** `mesa.spec.js`, `appearance-defaults`, `layouts` e `npm test` verdes; `Orbit_Mesa_NoMaximo1p1DaAtual`, sozinho, verde; captura ao lado de `Abertura.dc.html` e `AberturaEscura.dc.html`.
- [ ] **Step 6:** commit `feat(S12.4b): Light Table shell, columns and system theme (S12.4b Task 2)`.

### Task 3: Projetos, erros e avisos

**Files:**
- Modify: `index.html` (`atualVals` para `projectVals`, `menuRoots`, `menuH`, `MESA_KEYS`, `onKey`, `escape`, `restoreSession`, raiz da Mesa); `e2e/folder-helpers.js`, `e2e/mesa-helpers.js`, `e2e/autocreate.spec.js`, `e2e/stale-banner.spec.js`, `e2e/watch-globs.spec.js`, `e2e/layout-drift.spec.js`, `e2e/pending-persist.spec.js`, `e2e/browser-compat.spec.js`
- Test: `e2e/mesa.spec.js`

**Interfaces:**
- Consumes: `setMesa`, `data-mesa`.
- Produces:
  - `projectVals()`: `hist*`, `connectDir`, `openZip`, `reloadItem`, `restructureItem`, `stale*` menos posição, `dismissStale`, `confirm*`, `isConfirm`, `modalTitle`, `closeModal`, `empty*`; só dados e ações, as cores (`iconColor`, `color`) ficam em `atualVals`;
  - `closeProject()`: sai se `writeBusy`; `writeConfig()`, `loadSeq + 1`, `unloadProject()`, `dir: null`, `dirName: ''`, `zip` e `repo` nulos, `projectId = null`, `markTab()`, câmera plana e centrada. Não chama `dropPending`, `clearLayoutEntries` nem `resetUI`;
  - `state.mesaDlg: null | 'projetos' | 'aparencia'`; `openDlg(name)` e `closeDlg()`, que devolve o foco ao botão do cabeçalho que abriu o menu, ou ao botão do cartão; menu `mesaProj` em `menuGo`, só por clique;
  - `connectFixture`, `connectEntries` e `connectZip` com opção `ui: 'atual' | 'mesa'`, padrão `'atual'`.

- [ ] **Step 1:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_SemProjeto_MostraComoAbrir` | Título `Nenhum projeto aberto`; botões `Pasta deste computador`, `Arquivo .zip` e `GitHub`; com histórico, `Últimos projetos`; o botão do cabeçalho diz `Projetos`; colunas ausentes |
| `Mesa_AbreProjeto_PastaZipEGithub` | Pasta e `.zip` pelos botões; GitHub com `route` em `api.github.com` e `raw.githubusercontent.com`: nenhuma requisição antes de Carregar, e a página monta depois; Cancelar não deixa o repositório no histórico. Abrir fecha o diálogo. Com a cena separada, outro projeto abre plano e centrado. Endereço inválido mostra `Use github.com/usuario/repo.` junto ao campo e não fecha o diálogo |
| `Mesa_Historico_FixaRemoveELimpa` | Fixar sobe o item e troca `aria-pressed`; Remover tira só aquele; `Limpar os não fixados` mantém os fixados |
| `Mesa_FechaProjeto_VoltaAoInicio` | Com ajuste e requisição, em `multi-layout` e com ajuste também no outro layout: fecha direto, a tela fica sem projeto, e F5 não reabre a pasta; reabrir traz tudo de volta. Com texto não aplicado em `codeBuf`, pede confirmação e Cancelar mantém |
| `Mesa_RecarregaEAnalisa` | `r` relê um arquivo mudado; com pendência, confirma; Analisar grava `.design-history/` depois de confirmar. Em `.zip` e fixture, os dois itens somem |
| `Mesa_SemLayersJson_CriaPeloBotao` | Pasta reaberta sem clique e sem o arquivo: cartão com `Criar layers.json`; clicar grava o arquivo e monta a página |
| `Mesa_ErroDeCarga_TemSaida` | JSON inválido: texto do erro, `Tentar de novo` (só com pasta conectada) e `Abrir outro projeto`; corrigido o arquivo, `Tentar de novo` monta a página |
| `Mesa_UltimoProjeto_CitaOMenuDaMesa` | O texto do cartão é o do Step 3 para pasta, `.zip` e GitHub, e o caminho que ele descreve reabre a pasta |
| `Mesa_ArquivoMudou_Avisa` | Mudar o `.css` no disco e focar a janela: aviso com o nome do arquivo e `Recarregar`; mudar o mock: `Analisar de novo`; `Ignorar` fecha |
| `Mesa_Dialogo_FocoEEsc` | Abrir põe o foco dentro e a casca fica `inert`; Esc fecha só o diálogo, sem soltar a seleção, e devolve o foco, também com o foco no campo do GitHub; `f` com o diálogo aberto não mexe na câmera |
| `Mesa_MenuDoProjeto_Teclado` | Enter abre no primeiro item; setas circulam sem mudar `panX` e `panY`; Esc fecha e devolve o foco; clicar fora fecha |

- [ ] **Step 2:** extrair `projectVals()` sem mudar valores; `Atual_SemUi_DomIgual`, `menu-open` e `stale-banner` verdes antes de tocar na raiz da Mesa.
- [ ] **Step 3:** implementar.
  - Menu, título e descrição: `Abrir projeto` / `Pasta, .zip, GitHub e os últimos usados`; `Fechar o projeto` / `Volta à tela sem projeto; os pendentes ficam guardados`; `Recarregar do disco` / `Tecla R. Com ajuste pendente, pede confirmação`; `Analisar de novo, do zero` / `Relê tudo e guarda a versão atual em .design-history`; `Aparência` / `Tema, cor da seleção, tamanho do texto`. Aparência entra na Task 4.
  - Visíveis: Fechar com projeto; Recarregar com `s.dir`; Analisar com `s.dir` e projeto.
  - O diálogo `Abrir projeto` e o cartão sem projeto usam os mesmos botões e a mesma lista. O campo do GitHub usa `parseRepo` e chama `useRepo`; quem registra no histórico é `loadRepo`, depois de Carregar. Na Mesa, abrir é o que se pediu; a tela atual continua só registrando.
  - Fechar chama `writeConfig()` e só então decide. Confirma se algo se perderia: `codeBuf` com texto; `changes` com itens e sem `pendingReady` ou sem `pendingKey`; `changes` ou `requests` acima de `PENDING_CAP`; ou `pendingQuotaWarned`. Sem isso, chama `closeProject()` direto. Título `Fechar o projeto?`, texto `Há edições que não podem ser guardadas; fechar descarta todas.`, botão `Fechar`.
  - A confirmação é `role="alertdialog"`, com Cancelar e `confirmLabel`; o foco começa em Cancelar.
  - `escape()`, na Mesa: confirmação, diálogo, menu e só então o que a fatia a já faz. `onKey` para nas teclas do palco com `mesaDlg`, `modal` ou menu aberto. O `onKey` sai cedo quando o foco está em campo, então a raiz do diálogo trata Esc no próprio `onKeyDown`. O React 18 ignora `inert` booleano: o valor é `''` quando ativo e `null` quando não.
  - `reload` entra em `MESA_KEYS`. Em `Mesa_Teclas_SoAsQueMostram`, `r` sai de `filtered`; a prova dele fica em `Mesa_RecarregaEAnalisa`.
  - `staleMsg` não muda: os `Watch_*` conferem o texto.
  - Textos de `restoreSession` na Mesa: `Abra o menu do projeto, escolha Abrir projeto e clique em <nome>: o navegador só dá acesso à pasta a partir de um clique seu.`; zip: `Um .zip não fica guardado: abra o arquivo de novo em Abrir projeto.`; GitHub: `Para carregar de novo, abra o menu do projeto, escolha Abrir projeto e clique em <nome>.` Os da tela atual não mudam.
  - Erro com o projeto ainda aberto fica sobre o palco, com `Fechar aviso`.
- [ ] **Step 4:** rodar nas duas telas, por um laço em `ui`, os testes abaixo. Os nomes e as asserções da tela atual não mudam; os seletores e rótulos por tela ficam nos helpers.
  - `autoCreate_*`, `Watch_*`, `WatchGlobs_*`: só a conexão e os seletores mudam. `watch-globs` e `layout-drift` trocam o `connect` local por `connectEntries`.
  - `Restructure_*`: na Mesa, o aviso diz `Analisar de novo` e o menu, `Analisar de novo, do zero`.
  - `Reload_*`: na Mesa, o ajuste vem de `edit(page, '.sum-stat', 'boxShadow', <a mesma sombra>, 'one')`, a requisição entra pelo método do componente via `act`, e a conferência lê `state.changes`, `state.requests` e o toast, porque a árvore, as propriedades e a lista de requisições chegam em outras fatias.
  - `Compat_GithubRepoMocked_*`: na Mesa, abre pelo campo do diálogo e por Carregar; a recusa de gravar é provada com `edit` e `act(page, 'openSave')` e `act(page, 'makeDraft')`. A checagem de saída de rede é a mesma.
- [ ] **Step 5:** `mesa`, `autocreate`, `stale-banner`, `menu-open`, `onkey-keys`, `watch-globs`, `layout-drift`, `pending-persist`, `browser-compat` e `npm test` verdes; capturas ao lado de `AberturaVazia` e `AberturaErro`.
- [ ] **Step 6:** commit `feat(S12.4b): open, close and reload projects on the Light Table (S12.4b Task 3)`.

### Task 4: Aparência e configuração

**Files:**
- Modify: `index.html` (raiz da Mesa, `mesaVals`, `importCfg`)
- Test: `e2e/mesa.spec.js`

**Interfaces:**
- Consumes: `openDlg`, `setMesa`, `MESA_THEMES`, `MESA_SELS`.
- Produces: diálogo `Aparência`; `resetMesa()`, que grava `MESA_DEFAULTS` e leva junto o que nasce deles no estado, como `persp`.

- [ ] **Step 1:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_Temas_UmPorCasoDoSistema` | Ligado: `Quando o sistema está claro` com três temas e `Quando o sistema está escuro` com quatro; escolher Grafite no claro não muda a tela até o sistema ficar escuro. Desligar fixa o tema em uso e mostra uma lista de sete; religar volta às duas escolhas guardadas |
| `Mesa_CorDaSelecao_NoPalcoENosControles` | Escolher Azul: a borda calculada do plano selecionado é a azul do tema; no escuro, a azul clara |
| `Mesa_TamanhoDoTexto_CresceSemCortar` | Em 130%: o texto do cabeçalho cresce 1,3 vez, nenhum botão da casca tem `scrollWidth` maior que `clientWidth` e `cam().fit` é o mesmo de 100%, com diferença só pela altura do cabeçalho |
| `Mesa_Configuracao_ExportaImportaERestaura` | Exportar grava `ui.mesa` completa e as outras chaves como estavam; importar aplica `mesa` e o histórico; `Restaurar padrões` volta a `MESA_DEFAULTS` e não toca nas chaves da tela atual nem no histórico |
| `Mesa_ImportaDaAtual_GravaSemMexerNaMesa` | Arquivo com `theme: 'Dark'`, `spacing: 200` e `colOpen: false`, sem `mesa`: a Mesa aberta não muda; aberta sem `?ui`, a tela atual mostra os três |

- [ ] **Step 2:** implementar. Texto sob Seguir o sistema: `O sistema está no <claro|escuro> agora, então o tema é <nome>.`; desligado: `Desligado: o tema fica em <nome>, de dia e de noite.` Na Mesa, `importCfg` só põe `hist` e `mesa` no estado, e `CONF.ui` recebe as chaves limpas do arquivo pela mesma regra da tela atual: `cfg` substituído, `UI_KEYS` presentes sobrepostas. Sem `mesa` no arquivo, a da tela fica.
- [ ] **Step 3:** `mesa`, `appearance-defaults` e `npm test` verdes; captura ao lado de `AberturaAparencia`.
- [ ] **Step 4:** commit `feat(S12.4b): Light Table appearance and settings file (S12.4b Task 4)`.

### Task 5: Plano e câmera

**Files:**
- Modify: `lib/layers-core.js` (`planeDepth`, `perspOf`, `perspAt`); `index.html` (raiz da Mesa, `mesaVals`, estado inicial)
- Test: `test/mesa.test.js`, `e2e/mesa.spec.js`

**Interfaces:**
- Consumes: `setMesa`, `mesaPrefs`; o clamp de `orbit` (yaw −85 a 85 menos a base −32; tilt −70 a 70).
- Produces: `planeDepth(v) -> { flat, spacing }`; `perspOf(v) -> px` e `perspAt(px) -> v`, com `v` de 0 a 100; `setAngle(name)`.

- [ ] **Step 1:** unit.

```js
it.each([[0, { flat: true, spacing: 2 }], [1, { flat: false, spacing: 2 }], [62, { flat: false, spacing: 124 }], [100, { flat: false, spacing: 200 }]])(
  'planeDepth_%i', (v, out) => expect(core.planeDepth(v)).toEqual(out));
it.each([[0, 20000], [100, 900]])('perspOf_%i', (v, px) => expect(core.perspOf(v)).toBe(px));
it('perspAt_IdaEVolta', () => { for (let v = 0; v <= 100; v++) expect(core.perspAt(core.perspOf(v))).toBe(v); });
```

`perspOf(v) = Math.round(900 * Math.pow(20000 / 900, (100 - v) / 100))`.

- [ ] **Step 2:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_Plano_SeparaEAchata` | De 0 a 62: `flat` é `false`, `spacing` é 124 e os planos têm profundidades diferentes; de volta a 0, plana e centrada. `mesa.depth` guarda 62. A sessão recebe a câmera, e `layers/v1/ui.spacing` não muda |
| `Mesa_Camera_AbreArrastaEFecha` | O botão abre o painel; arrastar pelo título move e a posição volta depois de recarregar; em janela menor, o painel fica inteiro dentro do palco |
| `Mesa_Camera_AngulosEBotoes` | Os quatro ângulos dão os valores do Step 3, com pan 0, foco não nulo, todos os planos dentro do palco e a mesma seleção e nível ativo. Girar muda só `yaw`; inclinar, só `tilt`; mover, só `panX` ou `panY`; afastar e aproximar mudam `zoom` por 1,2 e compensam `panX` e `panY`; enquadrar e recentrar dão o mesmo estado de `f` e `0`; `aria-pressed` marca o ângulo em uso e some ao girar |
| `Mesa_Camera_Perspectiva` | Mover até 100 dá `state.persp` 900 e `perspective: 900px` no palco; recarregada, continua. A tela atual abre com 1600 |
| `Mesa_Gestos_GiraMoveAproxima` | Arrastar gira; Shift + arrastar move; roda aproxima mantendo parado o ponto sob o cursor, com folga de 2 px; `f` enquadra; `0` recentra |
| `Mesa_CtrlArrastar_MoveNoPlano` | Com a cena inclinada, Ctrl + arrastar muda `focus` e deixa `panX` e `panY` |

- [ ] **Step 3:** implementar. O Plano mostra `flat ? 0 : spacing / 2` e sempre põe `camMoved = true`. Em 0, liga `flat` e não grava `depth`; de 1 a 100, grava. Ângulos, sempre com `camMoved = true`, `flat: false`, `spacing` de `mesa.depth`, `panX: 0`, `panY: 0` e `yaw`, `tilt`: 3/4 `0, 30`; Topo `32, 0`; Frente `32, 70`; Lado `-53, 0`. Zoom e foco vêm de `frame()` da raiz, chamado depois, que enquadra a página inteira sem trocar a seleção nem o nível ativo (com `zoom: 1`, as páginas fundas saem do palco em 3/4 e Frente). Os botões chamam `orbit(∓10, 0)`, `orbit(0, ±8)`, `pan(∓40, 0)`, `pan(0, ∓40)`, `zoomBy(1.2)`, `zoomBy(1 / 1.2)`, `frame(selId)` e `resetView()`. `state.persp` da Mesa nasce de `mesa.persp`. Destaque do nível e Opacidade das demais ficam para a S12.4c.
- [ ] **Step 4:** `mesa`, `forced-state` e `npm test` verdes; depois, sozinho, `perf.spec.js` no teste de órbita comparada da S12.4a. Captura ao lado de `AberturaPalco`.
- [ ] **Step 5:** commit `feat(S12.4b): Light Table plane slider and camera panel (S12.4b Task 5)`.

### Task 6: Aceite, paridade e docs

**Files:**
- Modify: `e2e/mesa-helpers.js`, `e2e/mesa.spec.js`, `docs/s12-parity.md`, `docs/ARCHITECTURE.md`, `docs/LOCAL-SETUP.md`, `docs/RELEASE-CHECKLIST.md`
- Create: `changelog.d/feature-261229-0-s12-4b-light-table-opening.md`

**Interfaces:**
- Produces: `controls(page) -> string[]`, um rótulo por controle à vista, pela regra da spec e sem o que está dentro de `[data-row]`; `lowContrast(page) -> { text, ratio }[]`, texto da Mesa fora de `[data-plane]`, de controle desabilitado e de `aria-hidden`, com fundo composto pelos ancestrais; inclui placeholder.

- [ ] **Step 1:** E2E.

| Teste | Asserção |
|---|---|
| `Mesa_Abertura_Ate50Controles` | 1440 × 900, `student-dashboard`, `.eg` selecionado, armazenamento vazio: até 50, e o número vai para o relatório. A lista contém `Desfazer`, `Câmera` e as duas divisórias, prova de que o contador enxerga |
| `Mesa_LinhaDeDados_SoOndeVale` | Todo `[data-row]` está na `nav` de layouts ou na lista de projetos |
| `Mesa_Contraste_TodoTexto` | Sete temas × quatro cores, nas cenas abertura, menu, câmera, Aparência, sem projeto e confirmação: `lowContrast` vazio e mais de 10 textos medidos em cada cena. Com a cor sub posta à mão sobre a mesa no Linho, a função acusa |
| `Mesa_Celular_SemRolagemLateral` | 390 × 844: sem rolagem horizontal, menu e diálogos inteiros na janela |

- [ ] **Step 2:** paridade. Passam a `na Mesa`, com o teste da linha:

Só as colunas Teste e Situação mudam: `test/parity.test.js` confere o nome das 58 funções, e os rótulos abaixo são abreviados.

| Função | Teste |
|---|---|
| Abrir pasta, .zip e repositório do GitHub | `Mesa_AbreProjeto_PastaZipEGithub` |
| Histórico de projetos | `Mesa_Historico_FixaRemoveELimpa` |
| Fechar o projeto | `Mesa_FechaProjeto_VoltaAoInicio` |
| Criar layers.json | `Mesa_SemLayersJson_CriaPeloBotao` |
| Recarregar e analisar do zero | `Mesa_RecarregaEAnalisa` |
| Aviso de arquivo mudado | `Mesa_ArquivoMudou_Avisa` |
| Exportar, importar e restaurar | `Mesa_Configuracao_ExportaImportaERestaura` |
| Girar, inclinar, zoom, mover, enquadrar, recentrar | `Mesa_Gestos_GiraMoveAproxima` |
| Mover no plano da página | `Mesa_CtrlArrastar_MoveNoPlano` |
| Painel de câmera | `Mesa_Camera_AbreArrastaEFecha` |
| Distância entre camadas | `Mesa_Plano_SeparaEAchata` |
| Perspectiva contínua | `Mesa_Camera_Perspectiva` |
| Desfazer e refazer | `Mesa_DesfazerERefazer_PorBotao` |
| Temas | `Mesa_Temas_UmPorCasoDoSistema` |
| Cor da seleção | `Mesa_CorDaSelecao_NoPalcoENosControles` |
| Tamanho do texto | `Mesa_TamanhoDoTexto_CresceSemCortar` |
| Recolher colunas | `Mesa_Colunas_RecolhemEVoltam` |
| Redimensionar painéis | `Mesa_Colunas_LarguraPorArrasteTeclaEDoisCliques` |

`Frames com intensidade` muda para a folha S12.4c e `Cores de origem e estilo dos títulos`, para a S12.4d. As notas do topo que falam de cobertura parcial saem.

- [ ] **Step 3:** docs: `ARCHITECTURE.md` § Tela nova (casca, `projectVals`, `setMesa`, tema do sistema, exceção de Importar); `LOCAL-SETUP.md` (padrões de `mesa` e como limpar); `RELEASE-CHECKLIST.md` (linha da S12.4b); fragmento de changelog com `### Perf` e a medida da órbita da Task 5.
- [ ] **Step 4:** `npm test` e a suíte E2E inteira, em partes paralelas com `perf.spec.js` à parte. Falha só vale como antiga se também falhar no commit-base.
- [ ] **Step 5:** commit `test(S12.4b): control count, contrast and parity of the opening (S12.4b Task 6)`.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1. Temas e preferências | gen | Standard | Workhorse | funções puras com valores fechados |
| 2. Casca e tema do sistema | gen | Standard | Workhorse | quadro aprovado e testes descritos |
| 3. Projetos, erros e avisos | gen | Architectural | Architect | extrai valores comuns às duas telas e muda foco, Esc e confirmações |
| 4. Aparência e configuração | gen | Standard | Workhorse | diálogo pronto na Task 3 |
| 5. Plano e câmera | gen | Standard | Workhorse | contas fechadas |
| 6. Aceite, paridade e docs | gen | Standard | Workhorse | teste e documentação |
| 1-6. Revisão de cada task | review | Architectural | Architect | verificador no tier do gerador ou acima |
| Revisão da branch inteira | review | Architectural | Architect | antes do merge |

Executor: none — toda task escreve teste ou decide layout.

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — o trabalho já é rastreado pela folha S12.4b no roadmap.

> [!DECISION] phase-intake
> Classificação: **micro** `S12.4b` sob **S12.4**, já registrada. Destino: Unreleased. Não é fork.

> [!DECISION] execution
> Method: Default **Subagent-driven**, uma task por vez, com revisão depois de cada uma.
