---
type: adr
solution: Layers
---

# LAYERS — Decisões de arquitetura

Decisões com consequência duradoura. Uma entrada por decisão, mais nova em cima.
Registrar o que foi **descartado** e por quê — é o que evita refazer a análise.

---

## 2027-01-01 · Montar o `<html>` e o `<body>` de verdade dentro do shadow root

**Contexto.** O loader trocava `html` e `body` por uma classe em cada seletor e a punha num `<div>` novo ou
no filho único do `<body>`. Isso mudava a força das regras, perdia os atributos do `<body>` e fundia o
`<body>` com o filho. Em 29 fixtures, 24 calculavam algum valor diferente da página aberta direto no
Chromium. A origem e a prova usam os mesmos seletores, então o erro da prévia virava gravação na regra errada.

**Decisão.**

- O palco tem o `<html>` e o `<body>` do mock, com os atributos deles. A árvore de camadas não muda: o L0
  é o filho único ou, com vários filhos, o `<body>`.
- Só `:root` (`[data-layers-page]`) e `:host` (`[data-layers-none]`) são trocados, por atributos de mesma
  força, e só para casar regras e para a folha do palco.
- O fundo que o navegador pinta na janela vira uma folha atrás do L0, fora da Árvore, que cobre a página.
  Sem fundo no projeto, ela é branca, ou escura com `color-scheme: dark`.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| `<body>` real e sempre L0 | Em página de filho único todo id desce um nível: pendências, seleção e sessões teriam de ser migradas |
| Só corrigir a reescrita dos seletores | `<body>` e filho único continuariam fundidos: respiro e fundo errados |

**Consequências.**

- Com o `rem` isolado no teste, toda fixture que abre calcula os mesmos valores e posições da página
  (`e2e/page-fidelity.spec.js`).
- O visual de projetos conhecidos muda: margem padrão de 8px no `<body>`, fundo no lugar certo, e branco em
  volta de um app escuro que não define fundo de página.
- Fica pior: regras de `html{}` deixam de ser editáveis pelo painel. Um ajuste salvo para uma delas fica na
  lista, mas não é gravado, e o motivo só aparece ao salvar ou exportar.
- `rem` continua relativo ao documento do editor. Os demais limites estão na
  [spec S12.16](superpowers/specs/2026-12-30-s12-16-real-body-design.md#limites).

---

## 2026-12-27 · Provar o efeito em duas cópias da página antes de gravar

**Contexto.** A prévia é estilo direto no elemento e vence quase tudo; o arquivo depende da cascata.
Com `.a{padding:1px !important}`, editar `padding-top` gerava um rascunho que não mudava nada, e o
Layers dizia que tinha dado certo.

**Decisão.**

- Comparar, por `getComputedStyle`, uma cópia com as folhas do disco mais a prévia e outra com as
  folhas alteradas. Mudança sem efeito sai do plano com o motivo; efeito fora do alvo avisa.
- O que as cópias não mostram passa como `UNPROVEN`, sem recusa. Inclui o alvo de uma ligação autoral que a
  regra gravada não alcança no mock, e o alvo que saiu de uma regra do arquivo depois do ajuste (Interagir tirou a
  classe); o alvo que ela alcança é provado. Seletor criado pelo plano que não alcança um
  elemento comum é recusado; o "Só este" de uma ligação autoral passa como `UNPROVEN`.
- Uma mudança coberta por outra do mesmo plano não é recusada: a tela já mostra o valor vencedor.

**Evidência.** Chromium, sem nenhuma edição, em 9 fixtures: 0 diferenças falsas entre as duas cópias,
contra 373 valores diferentes em 5 fixtures na comparação com o palco. Em 17 fixtures com uma edição
"Todos iguais" num bloco de `.css`: 0 diferenças. O primeiro zero é sem edição e o segundo só tem mudança de bloco:
nenhum cobre ligação autoral. Em `fixtures/traval`, com `data-src` à mão, a primeira versão recusava 347 de 354 edições em
`.css` (padding, cor e fonte; "Todos iguais" e "Só este") que o arquivo recebe; hoje as 354 saem `UNPROVEN`, sem
nenhuma recusa. Custo de `proveSet` (Chromium 159, contêiner de
4 vCPU Xeon 2,10 GHz; 1ª chamada e mediana de 5): `plain-admin` (662 elementos, 48 alvos) 251 e
154 ms; `plain-admin` repetido (1.976 elementos, 144 alvos) 581 e 133 ms; com 5 recusas, 987 e
964 ms, e 1.246 e 1.193 ms.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Uma cópia contra o palco | Largura e altura divergem sem edição: recusaria edições corretas |
| Só o texto (`resolveProp` sobre o arquivo alterado) | O motor que escolheu a regra conferiria a si mesmo; o navegador não opina |

**Consequências.**

- A mudança com `NO_EFFECT` não é gravada; a coberta por outra, `UNPROVEN`, template dc e arquivo que não é
  `.css` seguem sem essa garantia. Num mock todo desenhado à mão, como o `traval`, isso é toda edição.
- Fica pior: Gerar, Exportar e o Aprovar de um rascunho editado montam cópias. Cada layout com
  mudança de outro layout monta mais um par, e cada recusa acrescenta rodadas (com 5, o custo passa de
  1 s em 1.976 elementos, sem orçamento).
- Os limites estão na [spec S12.2](superpowers/specs/2026-12-27-s12-2-effect-proof-design.md#as-built).

---

## 2026-12-26 · Resolver a origem por propriedade pela cascata, com o bloco como identidade

**Contexto.** O índice só guardava seletores que começam por classe, e um elemento sem regra nele
herdava o `data-src` do ancestral. Em `student-dashboard`, `.eg` recebe os cantos de
`main .subjects > div`, mas a edição ia para `.container`. Testar todo seletor em todo elemento levou
7,9 s em `plain-admin`, e `arquivo|seletor|linha` se repete em CSS minificado.

**Decisão.**

- O core resolve, para cada elemento e propriedade, qual regra vence (`!important`, camadas,
  especificidade, ordem, `@media`), com os blocos separados pela parte final do seletor.
- A identidade da regra é o bloco `{ }` (`ord`); `data-src` mantém o formato.
- Se quem vence é universal ou não há declaração, grava na regra própria; sem regra própria, cria
  uma só para o elemento. Uma regra de `<style>` do mock não serve de regra própria quando o layout
  tem um `.css`, porque o mock não é gravado.
- Com ajustes sobrepostos, a prévia mostra o que vence no arquivo, não o último feito.
- A gravação por bloco exige o texto lido na carga (ou o gravado pelo próprio Layers): arquivo mudado fora é recusado.
- O `*` escopado passa a usar `:where`, para a prévia ter a mesma força do navegador.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Estender o índice por classe | Continua sem saber quem vence por propriedade |
| Gravar literalmente em `*` quando ele vence | Editar a margem de um elemento mudaria a página inteira |
| Identificar a regra por `seletor` e linha | Repete em CSS minificado e em listas de seletores |
| Remapear `ord` num arquivo mudado fora | Um palpite errado grava na regra de outro elemento |

**Consequências.**

- Mais elementos têm regra própria: a aba Elementos ganha grupos, "Todos iguais (N)" muda e a prévia
  de projetos com `*` muda de geometria.
- Quem tiver pendências salvas antes perde as que são em `.css`, com aviso.
- Uma edição externa obriga a recarregar antes de gravar aquele arquivo.
- Fica pior: `assignOrigins` roda na carga (medido em `plain-admin`: 84 a 123 ms, mais 77 a 126 ms de
  `buildOrigin`). Os limites aceitos estão na
  [spec S12.1](superpowers/specs/2026-12-25-s12-1-origin-rule-design.md#limites-aceitos).

---

## 2026-12-25 · Pôr a Mesa de luz atrás de uma chave, com a tela atual congelada

**Contexto.** A S12 refaz cores, tipografia e painéis, e o `CLAUDE.md` congela o visual do app. O
protótipo nasceu num canvas diferente do que a skill `layers-ui-mock` usa. O modo embutido no Atlas
(S12.3) também esconde partes da tela atual.

**Decisão.**

- A exceção ao visual congelado vale só para a tela aberta por `?ui=mesa` e para `?embed=atlas`.
- A tela atual continua congelada e é a padrão até a S12.12. A chave não é salva.
- O canvas `TMb683EkXdmuLXLHqCvcLm` é a fonte visual da S12. O `YAjnzs8CsEDpSbwpn5CCuJ` descreve a
  tela atual e é aposentado na S12.12.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Descongelar o app todo | Perde a referência estável para conferir a paridade |
| Exceção só para a tela nova | Bloqueia a S12.3, que muda a tela atual quando embutida |
| Um canvas só | Mistura a tela atual com a nova, ou deixa a padrão sem mock |

**Consequências.**

- `index.html` carrega duas telas até a S12.12, sobre o mesmo estado e o mesmo motor.
- O `CLAUDE.md` recebe a exceção na S12.3, a primeira folha que a usa; a skill `layers-ui-mock`, na S12.4.
- Os avisos da S12.2 usam o modal e o toast atuais, sem elemento visual novo.

---

## 2026-12-25 · Copiar a conta das alças para o ve, com teste de igualdade

**Contexto.** As alças da S12.6 fazem a mesma conta no app e no ve (espaço, distância, cantos, ímã). A
entrada **2026-12-05 · Hospedar o editor visual embutível** dizia que não há código a unificar e pedia
reavaliação quando o ve precisasse de lógica pura do núcleo. Esta decisão revê só esse ponto.

**Decisão.** A fonte é `lib/layers-handles.js`, puro e em ES5. O trecho entre marcadores é copiado para
dentro de `ve-editor.js`, e um teste da raiz exige igualdade byte a byte. Nenhum lado carrega o outro.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Cópia em arquivo separado no ve | `ve-inject` e cada host teriam de carregar mais um arquivo |
| Duas implementações | A mesma alça pode dar valores diferentes, e cada correção é feita duas vezes |

**Consequências.**

- O bloco copiado segue ES5 dentro de um arquivo ES2020.
- Mudar a conta exige atualizar os dois arquivos no mesmo commit; o teste acusa o esquecimento. Isso
  pede uma exceção ao escopo de `ve/CLAUDE.md`, que o dono decide na spec geral da S12.

---

## 2026-12-25 · Trocar `@media` de largura por `@container` na exibição

**Contexto.** Na S12.10 cada layout aparece na própria largura, mas `@media` responde à janela. A entrada
de **2026-09-18** proíbe pôr o projeto-alvo em iframe.

**Decisão.** Só no CSS de exibição do shadow root, as condições de largura de `@media` viram
`@container`. O container é um elemento acima do host do layout, porque as regras de `:host`
não podem consultar o próprio host. O arquivo do projeto e os patches não mudam. A decisão
de 2026-09-18 continua inteira. Vale só para o app; o ve decide à parte, depois de um spike.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Aceitar o limite atual | Todos os layouts respondem à largura da janela |
| Reabrir a ADR do iframe | Volta a pôr código do projeto perto do handle de pasta gravável |

**Consequências.**

- `vw`, `vh` e condições de altura, orientação e ponteiro continuam presos à janela.
- `@container` sem nome do próprio projeto pode passar a casar com o nosso container.
- `em` e `rem` precisam virar px na conversão, porque têm outra base em `@container`.
- O alvo de "Comparar vários layouts" fica em 92.

---

## 2026-12-25 · Receber respostas do Claude por arquivo ou colagem, com um formato por editor

**Contexto.** A S12.7 manda pedidos ao Claude e recebe propostas. O `CLAUDE.md` só permite rede para o
GitHub. O `ve-changes/1` identifica o alvo por caminho do DOM; o app grava por arquivo, seletor e linha.

**Decisão.**

- Nenhuma chamada de API. O pedido sai por arquivo na pasta conectada, pela ponte do Atlas ou pela área
  de transferência.
- Embutido no Atlas, as mudanças aprovadas saem como `layers:apply`; a sessão ao lado grava e responde
  `layers:applied`, item por item. Até a resposta, o item fica marcado "enviado".
- O app lê `layers-changes/1` da pasta do projeto (conectada ou aberta por `?project=`) ou colado. A resposta entra como proposta na pilha.
- O ve passa a importar `ve-changes/1` como rascunho, sem mudar o formato.
- A resposta é dado: é validada, só altera regra que já existe e nunca grava direto.
- Gravar no fonte do mock do ve continua com o Claude Code (**2026-12-07**).

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Estender `ve-changes/1` para os dois | Mexe no contrato de `ve-trim`, `ve-inject` e do procedimento de aplicar |
| Chamar a API do Claude | Nova saída de rede e chave de API no navegador |

**Consequências.**

- São dois formatos para manter, cada um com o alvo do seu editor.
- Há um passo manual fora da pasta conectada: colar a resposta.

---

## 2026-12-07 · Gravar no fonte passa pelo Claude Code, não pelo Layers

**Contexto.** O editor do `ve/` grava numa camada de estilo (`style.json`) e as edições nunca chegavam
ao CSS do mock. A leaf S10.5 previa `data-src` no estado e `patchCss` pelo app Layers. Mas as chaves
do editor são caminhos do DOM sem ligação com o arquivo de origem, o Layers não grava o `<style>` de
um HTML único, e mover, copiar e texto não viram CSS.

**Decisão.**

- O dono marca as mudanças, publica só as marcadas na camada e exporta a lista `ve-changes/1`.
- Um [procedimento do Claude Code](../ve/docs/aplicar-no-fonte.md) leva a lista ao fonte, como patch
  ou numa branch, e `ve/tools/ve-trim.mjs` tira da camada o que foi aplicado e conferido.
- Push, PR e a publicação do mock com a camada podada exigem o OK explícito do dono.
- O rascunho não perde nada sozinho: depois de uma poda, o dono escolhe tirar ou manter.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Layers grava no fonte (`data-src` + `patchCss`) | Faltam as marcas de origem; mexe no app; não cobre estrutura nem texto |
| Reescrever o CSS do mock na aprovação | Só serve para HTML escrito à mão e estilo; uma regra compartilhada muda outros elementos; um build apaga |
| Anexar o CSS gerado num `<style>` do mock | Deixa seletores `body > …` com `!important` no fonte |

**Consequências.**

- O CSS do mock só muda num segundo passo, feito por IA e conferido pelo estilo computado.
- A lista `ve-changes/1` vira um contrato entre o editor, a poda e o procedimento.
- O app Layers não muda e nada de `lib/` passa a ser compartilhado com o `ve/`.

---

## 2026-12-05 · Liberar o push de `develop` no `pre-push`

**Contexto.** O repo recusava push com destino `develop` por um hook local, diferente dos outros
repos, onde o fluxo é merge local seguido de push. O motivo anotado (proteção de branch indisponível
em repo privado) deixou de valer: o repo é público.

**Decisão.** `.githooks/pre-push` guarda `master`. `develop` aceita push depois do merge local; a
exclusão da `develop` remota continua recusada.
Toda mudança continua nascendo numa branch; PR segue disponível.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| `git push --no-verify` a cada vez | Pula também o gate de `changelog.d` e as guardas de CDN e `support.js` |
| Proteção de branch no GitHub | Com PR obrigatório recusaria o mesmo push; sem essa exigência só barraria push forçado e exclusão, reforço não adotado agora |

**Consequências.**

- Um commit direto ou um push forçado em `develop` deixa de ser barrado: vira convenção.
- As guardas de CDN e `support.js` e o gate de `changelog.d` continuam como antes.

---

## 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`, isolado do app

**Contexto.** O editor visual nasceu dentro do site bm (artefato) e virou um módulo: runtime,
editor e adaptador, com estado JSON v4. Ele resolve a outra metade do problema do Layers: editar
ao vivo dentro da página, em vez de ler o projeto de fora. O `CLAUDE.md` da raiz define
`index.html` + `support.js` como o app inteiro, então um segundo entregável precisa de decisão.

**Decisão.**
- **Local:** `ve/` é um entregável separado no mesmo repo. O app não o carrega e ele não depende
  do app em tempo de execução.
- **Código:** ES2020 sem módulos e sem build. O núcleo (`lib/layers-core.js`) mantém o estilo
  `var`/`function` num script clássico.
- **Testes:** configs próprias (`ve/vitest.config.js`, `ve/playwright.config.js`), fora do
  `npm test` e do `testDir` da raiz. O commit que toca `ve/` roda também o unit de VE.
- **Visual:** a regra de visual congelado vale para o app, não para `ve/`.
- **Rede:** VE não faz requisição externa; o host fornece o `store`.
- **Lógica compartilhada (revisto na S10.2):** não há código a unificar, salvo a conta das alças
  (ver a entrada de 2026-12-25). VE e o núcleo aplicam
  ideias parecidas a dados diferentes: VE lê o DOM vivo (`usesOf`, `lyChain`, `lyRender`); o
  núcleo lê a árvore de nós do Layers (`countUses`, `ancestorAt`, `ctxMenuModel`). O VE não
  carrega `lib/layers-core.js`: ele é embutido em hosts onde `lib/` não existe.
  - A única cópia real, cerca de 6 linhas de posicionamento do menu (`lyFit` e `fitCtx` do
    `index.html`), é aceita.
  - `hsh` (FNV-1a, `ve-runtime.js`) fica congelado: entra nos seletores do CSS gerado e do
    estado salvo, e não é trocado por `hash53`.
  - A política de `fp` difere de propósito: VE marca por chave e nunca descarta uma edição sozinho; `restorePlan`
    descarta as mudanças quando o hash das fontes diverge.
  - Reavaliar quando VE precisar de lógica pura já existente no núcleo, como `lineDiff`
    (S10.3 ou S10.5).
- **Instruções:** as regras de VE ficam em `ve/CLAUDE.md`; o `CLAUDE.md` da raiz ganha uma linha
  em `## Regras` apontando para ele.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Repo próprio (`visual-editor`) | Perde a proximidade com o núcleo (lógica pura a reavaliar) e com a ponte de gravação |
| Dentro do `index.html` | O app é React com estilo inline e visual congelado; VE precisa rodar sem React em qualquer host |

**Consequências.**

- Dois entregáveis no repo, cada um com seus testes.
- Uma correção no posicionamento do menu mexe nos dois lugares.
- A regra de rodar o unit de VE no commit é de convenção: nenhum hook a impõe.
- O roadmap ganha a fase de VE.

---

## 2026-10-16 · Manter os defaults de aparência no código

**Contexto.** Os defaults de aparência moravam em `data-props` do `<script data-dc-script>` e eram
repetidos em fallbacks do `index.html` (`THEMES.Dark`, `theme: 'Dark'`, `|| 'Dark'`, `|| 85`).
A regra "último que mudou" apagava `state.cfg[k]` quando um tweak do host mudava. Isso supera a
entrada **2026-09-12 · `data-props` é a fonte de verdade dos defaults visuais**.

**Decisão.** `LayersCore.APPEARANCE_DEFAULTS` (congelado, em `lib/layers-core.js`) é o único dono dos
defaults; `cfg(k)` lê `state.cfg` e cai nele. Precedência: `localStorage` (menu Aparência) ›
constante › literais do `:root` (placeholder antes do `applyTheme()`). `data-props` fica só com
`fixture` e `histMax`. `accent` e `sliderScale` ficam fixos na constante.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| B: controles novos de `accent` e `sliderScale` no menu Aparência | Muda o popover (visual congelado) e cria chave nova em `layers/v1/ui` |
| C: só deduplicar os fallbacks e manter os tweaks | Não cumpre o item do checklist ("tweaks do host saem") e mantém duas fontes |

**Consequências.**

- Mudar um default visual = editar a constante, não o `index.html` nem o `:root`.
- O host de design perde as seis props `theme`, `accent`, `selectColor`, `originColors`, `sliderScale` e `panelHeader`.
- `accent` e `sliderScale` deixam de ser ajustáveis fora do código.
- Um `logoGrad` salvo deixa de ser lido (a chave saiu de `CFG_KEYS`; nunca teve UI).
- Um `theme` salvo inválido cai em Grafite (o default real), não mais em Dark.

---

## 2026-09-18 · Ler apps renderizados por JS em processo separado; nunca iframe, nunca mesma origem

**Contexto.** O editor é ele próprio um app dc (`<x-dc>` + `support.js`): o DOM só existe depois do
runtime rodar, então um parser estático não vê as camadas. `docs/ARCHITECTURE.md` e
`docs/TOPOLOGY.md` prometiam um `<iframe>` de mesma origem com `walk()` em `contentDocument`, mas o
que foi entregue na v2.24 é um mock sanitizado num shadow root, sem executar script do projeto.
A pergunta era como ler e editar apps assim sem perder essa garantia.

**Decisão.** (1) Nenhum código do projeto-alvo roda na origem do editor. (2) O caminho para apps
renderizados por JS é um **snapshot headless**: um endpoint Node em `/__layers/*` no `:5180`
dirige um Chromium separado contra o dev server do alvo (loopback) e devolve HTML + trace, que
entra no sanitizer existente. Fica para um plano próprio. (3) Já entregue e independente disso: o
runtime dc carimba `data-dc-tpl="N"` em cada elemento, então `LayersCore.mapDcTemplate` mapeia o
elemento renderizado ao `style=""` do template fonte, e `patchDc` grava. Toda recusa devolve um
código estável (`LayersCore.DC_CODES`); a frase de UI deriva do código. O **CSP não muda**.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Proxy same-origin em `:5180` + iframe com `contentDocument` | O código do alvo rodaria na origem do editor e alcançaria o handle de pasta gravável guardado em IndexedDB (`layers-hist`) e a permissão `readwrite` já concedida (`ensureWrite`). Não há `sandbox` que recupere isso: o ponto da opção é ser same-origin |
| Iframe cross-origin + script sonda injetado | Custo do pipeline ≈ o do snapshot (serializar DOM e CSS, postMessage, remontar) mais `frame-src` e uma injeção que só funciona em alvo proxiado |
| Spawnar o dev server do alvo a partir de um comando do `layers.json` | RCE quando o `layers.json` vem de `.zip` ou GitHub. Allowlist de comando é teatro (`npm run dev` roda scripts arbitrários do `package.json`). v1 só aceita URL loopback que o usuário já subiu |
| `layers/overrides.css` para propriedade não gravável | O alvo não importa o arquivo, muda a cascata em silêncio e uma gravação sem efeito é pior que uma recusa. Recusa com motivo e snippet |

**Regras para o endpoint headless (slice futura).** Escreve nada e não recebe caminho: devolve
HTML + trace no corpo e o editor persiste sob clique (R1). `Origin` exato (`http://localhost:5180`
ou `127.0.0.1:5180`) + `Sec-Fetch-Site` + checagem de `Host`, com o middleware registrado depois
dos internos do Vite (o padrão de `server.cors` aceita qualquer `localhost:*`, inclusive o alvo).
Entry só loopback, `http:`, porta ≠ 5180, inerte para `.zip`/GitHub e confirmado por clique.
`import('playwright')` dinâmico, 501 quando ausente: `npm run dev` nunca depende dele. R1 vale
só para o snapshot; qualquer tool que grava precisa de regra própria.

**Política de escrita como contrato.** Qualquer escritor futuro (Node, MCP) tem de reproduzir o
comportamento de `writeText` (`index.html`), descrito em [ARCHITECTURE](ARCHITECTURE.md)
§ Guarda de conflito na gravação e atualizado na S12.2a: guarda de `lastModified` na leitura e de novo logo antes
de substituir, UTF-8 estrito com o BOM mantido, cópia do que vai ser substituído em `.bak` ou no
primeiro `.bak-N` livre (nunca sobre um que exista), `<arquivo>.layers.tmp` + `move()` com fallback,
nenhum arquivo vazio depois de uma falha, `writeLog`, escopo por `safePath` e raiz fixada fora dos
argumentos. Um servidor MCP não consegue forçar confirmação; com a tool auto-aprovada ele fica
mais fraco que o gate por clique de hoje, e só as defesas mecânicas sobrevivem.

**Consequências.** O `data-src` ganha a camada `arquivo|tpl:N|linha` (o slot do seletor guarda o
índice do template). Só se grava valor **literal** em `style=""` do template; cor via `var(--x)`,
`{{ }}`, `:root` do `<helmet>` e `<style>` de snapshot (CSS serializado) recusam. Se as tags do
mapa não batem com o render, nenhuma gravação `tpl:` é feita. O rascunho de um alvo `.html`
(`index.design-draft.html`) cai na raiz servida, por isso o `vite.config.js` passou a ignorar
rascunho, histórico, `.bak` e `.tmp`. Playwright/Chromium (~170 MB, baixado da CDN na instalação)
fica restrito ao endpoint opcional.

---

## 2026-09-13 · Reusar o IndexedDB `layers-hist` e gravar configuração por picker

**Contexto.** A fatia 4 do plano do loader previa um IndexedDB novo (`layers-store` v1, store
`handles`) e o export da configuração em arquivo. Duas colisões com o que já existe: o
`layers-hist` v1 (store `h`) já guarda exatamente `id do histórico -> handle` e tem projetos
reais conectados; e o `CLAUDE.md` diz que toda gravação passa por `writeInto`/`writeText`, que
são escopados à pasta do projeto — configuração não tem pasta de projeto.

**Decisão.** O banco continua `layers-hist`/`h`, sem renomear. `layers-config.json` é gravado
por `showSaveFilePicker`, com o alvo escolhido no clique, do mesmo jeito que o `exportFull` já
usa `showDirectoryPicker`.

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Criar `layers-store` e copiar os handles na primeira abertura | Código de migração para ganhar um nome melhor; quem não reabrir o editor perde o handle |
| Criar `layers-store` sem copiar | Orfana os projetos já conectados |
| Gravar a configuração por `writeInto`, na pasta do projeto | Preferência de interface não é artefato do projeto, e sem projeto conectado não haveria onde gravar |
| Download por `<a download>` | Não é File System Access, não diz onde gravou e não dá erro legível |

**Consequências.** O nome do banco (`layers-hist`) ficou mais estreito que o conteúdo (handle
de pasta de qualquer origem) — custo aceito, registrado aqui para não parecer esquecimento.
`writeInto`/`writeText` seguem exclusivos da pasta conectada; a única gravação fora dela é a
configuração, e sempre no arquivo que o usuário escolheu.

---

## 2026-09-12 · Vendorizar React e fontes sem tocar no `support.js`

**Contexto.** O app buscava três recursos em runtime: React e ReactDOM do `unpkg.com`
e as três famílias de fonte do Google Fonts. Isso quebra offline, deixa o render
dependente de um CDN, e as fontes ausentes mudam toda a métrica de texto. O
`CLAUDE.md` proíbe editar `support.js`, que é gerado upstream.

**Decisão.** Versionar os recursos em `vendor/` e `fonts/`, e carregá-los por tags
locais no `<head>` **antes** de `support.js`.

```js
// support.js:1839 — o escape que torna a edição desnecessária
function loadReactUmd() {
  const w = window;
  if (w.React && w.ReactDOM) return Promise.resolve();
  ...
}
```

**Alternativas descartadas.**

| Opção | Por que não |
|---|---|
| Editar as três constantes de URL no `support.js` | Viola a regra de não editar arquivo gerado; perde-se na próxima regeneração upstream |
| `window.__resources = { url: caminhoLocal }` (hook oficial do runtime) | Funciona, mas tem efeito colateral: `support.js:158` usa `if (!window.__resources)` para decidir se refaz o fetch do template. Defini-lo muda a semântica de boot por um ganho nulo |
| Inline dos `@font-face` no `<style>` do `<helmet>` | ~18 KB a mais no `index.html` e regenerar exigiria patch no HTML. O `<link>` externo funciona e mantém o arquivo gerado separado |
| Baixar as fontes de rsms.me / jetbrains.com | Builds diferentes, com hinting e métricas diferentes. O objetivo era render idêntico, não "a mesma família" |

**Consequências.**

- `vendor/` e `fonts/` são commitados e regenerados só por `scripts/vendor-assets.py`.
- A **ordem** das tags no `<head>` virou invariante. Guardada pelo `.githooks/pre-push`.
- `.gitattributes` marca `vendor/**` e `support.js` como `-text`: conversão de fim de
  linha mudaria os bytes e invalidaria a validação por SRI num clone novo.
- `@babel/standalone`, também declarado no `support.js`, não foi vendorizado — só é
  usado por `x-import` com `kind "jsx"`, e o `index.html` não tem nenhum. Se algum dia
  entrar um `x-import` JSX, ele volta a ser dependência de rede.

---

## 2026-09-12 · `data-props` é a fonte de verdade dos defaults visuais

> Superada pela entrada **Manter os defaults de aparência no código** (2026-10-16).

**Contexto.** Três lugares descreviam o tema inicial e discordavam: o `README.md`
(`Dark / acento 1 Aço / seleção Azul`), os literais do `:root` no `<style>`
(`--bg0:#0e1116`, `--acc:#60a5fa`) e os `data-props` do `<script data-dc-script>`
(`Gray · 1 Grafite`, `5 · Cinza médio`, `Coral`).

**Decisão.** Valem os `data-props`. Verificado em runtime sem `localStorage`:
`--bg0:#2a2e34`, `--acc:#8b96a3`, `--sel:#f08c6c`.

Os literais do `:root` são placeholders para o intervalo antes de `applyTheme()`
rodar — nunca são o estado final. O `README` estava simplesmente errado.

**Consequências.**

- Precedência documentada: `localStorage` › `data-props` › literais do `:root`.
- Ao comparar render, limpar `layers/v1/*` e as chaves antigas que a migração ainda lê (snippet em [LOCAL-SETUP.md](LOCAL-SETUP.md)).
- Mudar default visual = editar `data-props`, não o `:root`.

---

## Formato

```
## AAAA-MM-DD · Título no imperativo

**Contexto.** O que forçou a decisão.
**Decisão.** O que foi escolhido.
**Alternativas descartadas.** Tabela: opção | por que não.
**Consequências.** O que passa a ser verdade, incluindo o que fica pior.
```
