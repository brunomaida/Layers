---
title: "S12.16 — <body> de verdade no palco: design"
type: spec
solution: Layers
status: implemented
created: 2026-12-30
---

# S12.16 · `<body>` de verdade no palco (design)

O palco passa a ter um `<html>` e um `<body>` de verdade. As regras do projeto casam neles como na página, sem reescrita. A árvore de camadas continua igual.

## Contexto

O loader não põe `<body>` no shadow root. Ele troca `html` e `body` por uma classe em cada seletor (`scopeSelector`) e, conforme o mock, põe essa classe num `<div>` novo (vários filhos) ou no próprio filho único. O índice de origem casa pelos mesmos seletores reescritos, então o erro da prévia vira erro de gravação.

Medido no app em 2026-12-30, com a mesma página aberta no Chromium:

| Caso | Página | Palco hoje |
|---|---|---|
| `html body .x` contra `main .x` | vence `html body .x` | vence `main .x`, e a edição de `color` mira `main .x` |
| `body.dark .x`, filho único | borda de 3px | sem borda: a classe do `<body>` se perde |
| `body{padding:20px}`, filho único | respiro no `<body>` | respiro no filho, que também perde o próprio fundo |
| Margem padrão do `<body>` | 8px | não existe |

- **Objetivo:** com o mesmo HTML, CSS e tamanho, o palco calcula os mesmos valores que a página, e a edição mira a regra que vence nela.
- **Seria um fracasso:** mudar o id de uma camada. Pendências, seleção e sessões salvas usam esse id.
- **Resolve limites da [spec S12.1](2026-12-25-s12-1-origin-rule-design.md#riscos):** R3, R8 e, em § Limites aceitos, a regra aninhada com `html`/`body`/`:root`, `html:not(.a .b)` e `body { > div {} }`.
- **Reuses:** `buildProjectFromHtml`, `mountMockDom`, `mountOther`, `hostAttrsFromHtml`, `scanRoot`, `twinCopies`, `scopeAst`.
- **Out of scope:** `rem` (§ Limites), `<body>` como camada em página de filho único, `ve/`, visual do dock e dos painéis.

## Approaches

| Abordagem | Ganha | Perde | Situação |
|---|---|---|---|
| **`<body>` real, árvore igual** | Mesmo resultado da página; ids preservados | Regras de `html` e `body` só são editáveis quando o `<body>` é o L0, e aí só as que casam no `<body>` | **Escolhida pelo dono em 2026-12-30** |
| `<body>` real e sempre L0 | Regras de `body` editáveis em toda página | Em página de filho único todo id desce um nível: exige migrar pendências, seleção e sessões | Recusada |
| Só corrigir a reescrita | Menor mudança | `<body>` e filho único continuam fundidos: respiro e fundo errados | Recusada |

Medido em 2026-12-30 em 29 fixtures: todos os elementos de dentro do `<body>`, página real contra shadow root, mesmo tamanho.

| Palco | Fixtures com diferença | Observação |
|---|---|---|
| Hoje | 24 | De 1 valor (`app-shell`) a 2.301 (`pico-css`) |
| Proposto | 2 | `student-dashboard` e `pico-css`, que usam `rem`. Com o `rem` alinhado, `pico-css` cai a 0 e `student-dashboard` a 285 valores, ainda sem causa apurada. Nas outras 27, posição e tamanho também são iguais |

A medição usou um protótipo que troca os seletores por texto, fora do app e com a raiz do documento em 16px. Ela prova o DOM, não o código. No app a raiz tem 13px, e o `rem` difere em cinco fixtures (§ Limites). Um segundo protótipo, no código do app, confirmou em 2026-12-31: com a raiz em 16px, só `student-dashboard` e `pico-css` diferem.

## Design: Architecture & Flows

```
 hoje                                  proposto
 host  ◀─ atributos do <html>          host  ◀─ só tamanho e posição
 └ #shadow                             └ #shadow
   ├ <style>  html, body ▶ classe        ├ <html data-layers-page …atributos>
   └ L0                                  │   ├ <head> vazio
     (div novo ou filho único)           │   └ <body …atributos>   ◀─ L0 se há vários filhos
                                         │       └ filho único     ◀─ L0 se há um só
                                         └ <style>  base do palco + CSS do autor
```

### Montagem

- `buildProjectFromHtml` devolve `pageEl` (o `<html>`) além de `rootEl` (o L0). `mountMockDom` insere `pageEl`; quem usa o L0 continua recebendo `rootEl`, então `elAtPath` e os ids não mudam.
- O L0 segue a regra de hoje: filho único que não é `<dialog>`; senão o `<body>`, sempre com o nome `body`.
- O `<div>` sintético, seu `style` e a classe `__layers-root` deixam de existir.
- O `<style>` entra depois do `<html>`, e o `<head>` fica, vazio. Com outra ordem, `* + *` e `:first-child` casam no elemento errado.
- A folha começa com a base do palco, igual em todos os hosts (palco, LOD, outro layout, cópia da prova):

```css
@layer {
  :host { all: initial; display: block }
  :where(html) { display: flow-root; pointer-events: auto; color: CanvasText }
}
```

A camada anônima vem antes de tudo, então qualquer regra do autor vence a base. `color: CanvasText` faz o texto sem cor seguir o `color-scheme` do `<html>`.

O loader descarta `<meta name="color-scheme">`, e sem ela texto, botões e a cor `Canvas` saem errados (`pico-css` declara `light dark`). O valor é lido antes do descarte e, se `CSS.supports('color-scheme', valor)`, a base ganha `:where(html){color-scheme:<valor>}`. Valor inválido é ignorado.

A primeira regra impede que fonte, cor e `pointer-events` do editor cheguem à página. A segunda dá ao `<html>` o contexto de bloco que ele tem como raiz do documento; sem ela as margens vazam e as camadas saem do lugar em `traval`, `mobile-select` e `vcard-portfolio`.

- **Atributos:** `<html>` e `<body>` passam pelo mesmo filtro dos outros elementos. Além do que ele já tira (`on*`, URL remota), caem `background`, `data-layers-*`, `data-src`, `data-name`, `data-dc-tpl` e, com aviso em `warn`, o `hidden` do `<body>` e o `display:none` do `style` do `<html>` e do `<body>`. O `style` passa por `dropRemoteUrls`. As variáveis `--*` ficam no `style` do `<html>`. O filtro passa a tirar `background` de qualquer elemento.
- **Caixa zero:** `scanRoot` nunca descarta o L0 quando ele é o `<body>`. Um `<body>` só com filhos fixos, absolutos ou flutuantes tem altura 0, e `scanRoot` para numa raiz sem tamanho: a Árvore ficaria vazia. Hoje o `min-height` do `<div>` evita isso.

### Seletores

`scopeSelector` passa a trocar só isto:

| Autor | Palco | Motivo |
|---|---|---|
| `html`, `body`, `*` | sem troca | Casam nos elementos reais, com a força certa |
| `:root` | `[data-layers-page]` | `:root` não casa dentro de um shadow root; um atributo tem a mesma força (0,1,0) |
| `:host`, `:host(…)`, `:host-context(…)` | `[data-layers-none]` | Não casam numa página comum. No palco casariam no host e aplicariam duas vezes o que o autor pôs em `:host,:root` (caso do `pico-css`) |
| Estado forçado | como hoje | S12.4a |

`scopeAst` faz a mesma troca em seletores aninhados, inclusive dentro de `@media`. Hoje só o índice faz: `.card{:root.dark &{…}}` não é pintado, mas a edição mira essa regra.

Saem `hostTail`, `dropRootName`, `dropRootNames`, a opção `soloRoot` do core, `facts.notPage` e o `tag: ''` do L0 em `matchOn`. `varIndex` deixa de preferir `:host` e `.__layers-root`. `[data-layers-page]` e `[data-layers-none]` nunca aparecem em `selector`, `full` nem num arquivo: só em `match` e na folha do palco. O filtro do mock remove os dois do HTML do projeto, como já faz com a marca de estado.

### Página e fundo

- O navegador pinta na janela inteira o fundo do `<html>`, ou o do `<body>` quando o do `<html>` é transparente (alfa zero em qualquer espaço de cor, e sem imagem). O `<body>` sem caixa (`display: none` ou `contents`) não cede fundo, e `background-clip` não vale na janela. Sem nenhum dos dois, `page.bg` fica transparente e a folha mostra `page.canvas`: a cor `Canvas` calculada com o `color-scheme` do `<html>`: branco, ou escuro quando ele é `dark`. Numa página de filho único esse fundo não pertence a camada nenhuma.
- `scanRoot` devolve também `page: { canvas, bg, bgImg, body }`, lido por essa regra; `canvas` é sempre a cor `Canvas`, opaca. O palco pinta `page` numa folha atrás do L0, que cobre a página (`0, 0, pageW, pageH`) e vai até a direita e a base do L0, quando ele passa dela. Um `bg` opaco é a própria cor da folha, sem outra por baixo, que apareceria como linha clara na borda; senão, `canvas` fica embaixo, com `bg` e `bgImg` por cima, todos como camadas de `background-image`. Sem a base, um fundo translúcido ou uma imagem com transparência mostraria o palco do editor: `rgba(255,0,0,.5)` é `255,127,127` na página, e `137,9,9` com `color-scheme: dark`. A folha fica sem seleção, sem hover e fora da Árvore. Ela não se desloca na vista explodida e some ao isolar uma camada.
- O fundo que foi para a folha não é pintado de novo no L0. Se o `<html>` tem fundo próprio, o do `<body>` fica no L0. Se aí o L0 é o filho único, o `<body>` não é camada: a folha pinta também a caixa dele (`page.body`: posição, tamanho, cor e imagem) sobre o fundo do `<html>`, a não ser com `visibility` diferente de `visible` ou `background-clip: text`, em que o navegador não pinta a caixa.
- O nó `0` cujo fundo foi para a folha sai com `hasBg: false`, `bgImg: 'none'` e `onSheet: true`. O L0 `<body>` transparente recebe `onSheet: true` também quando o fundo da folha veio do `<html>`. Sem fundo do autor, não recebe. `onSheet` conta como fundo próprio em três lugares: no preenchimento de `Plane` (senão a Mesa cobre a página com 25% da cor do nível), em `painted` (senão o esqueleto trata o L0 como caixa que só agrupa) e em `showWire`.
- A folha acompanha o plano `0` em todos os modos de vista:

| Modo | Folha |
|---|---|
| Plano, explodido, ramo separado, arraste | 1,5px atrás da profundidade do plano `0`, qualquer que seja. A moldura de nível fica 1px atrás do nível dela, então continua visível na vista plana |
| Foco de camada, realce ao pousar, só um nível | Mesmo fator de opacidade do plano `0`, sem o `opacity` do próprio elemento |
| Esqueleto | Clareia com a mesma conta dos planos; sem contorno e sem papel |
| Cores das camadas | Nunca recebe a cor do nível |
| Isolar | Some, a não ser que o isolado seja o `0` |
| Elemento escondido | Fica: o `0` não pode ser escondido |

- Enquadrar o `0` (`frame`, `frameBranch`) inclui `0, 0, pageW, pageH` e a caixa do L0: a folha inteira cabe, com um L0 menor ou maior que a página.
- `page` entra no estado. No Espalhar, a placa escura que hoje é a caixa do L0 passa a cobrir a mesma área da folha, com a mesma cor.

### Origem e edição

- Com filho único, o L0 só tem as próprias regras. Hoje já é assim: com `body{color}`, editar a cor do L0 cria `body > div`.
- Com vários filhos, o L0 casa as regras de `body`. As de `html`, que hoje ele também casa, deixam de ser alvo.
- `authorInline` inclui o L0 nos dois casos: o `style` dele agora é do autor.
- Uma regra que também atinge `<html>` ou `<body>` conta esses elementos no alcance (`pageEls`, `hasSibs`, `reachOf`) e no teste de seletor único. Hoje, editar `.card` em `body, .card{…}` não avisa que a página toda muda.
- O mesmo vale entre layouts. `probeOne` conta também os blocos que casam em `<html>` e `<body>`, e `mountOther` devolve os `hits` dos dois e do L0, que hoje fica de fora; assim `alsoAffects` avisa que `body, .card{…}` muda outro layout. Um elemento que já é nó conta uma vez.
- `man.rules` com a chave `"body"` passa a valer para o L0 `<body>`, como o nome diz.
- Estado forçado: `forceNodes` e `markedSet` marcam de `pageEl` para baixo. O host deixa de receber marca.

### Prova de efeito

`twinCopies` clona `pageEl` e acha o L0 da cópia pela mesma posição. A comparação inclui `<html>` e `<body>`: uma mudança que altera um deles sem ser alvo é `SIDE_EFFECT`. Para o aviso não se perder, `ctxOf` testa contra `pageEl`, e `asked` não desculpa nem `<html>` nem `<body>`.

A recusa sem diferença medida passa pelos mesmos caminhos no Gerar, no Aprovar e no Exportar. Um rascunho editado à mão não a encontra, porque só recebe os ajustes que a primeira prova manteve.

### Interagir

Hoje uma ação de `interactions` com `body` ou `html` no seletor nunca acha alvo, e o aviso "sem alvo no mock" diz isso. Com o `<body>` real, o aviso sumiria e a ação, em página de filho único, continuaria sem efeito. A busca e o aviso passam a usar a mesma função, que procura do `<html>` para baixo e ignora o `<head>`. Assim `class: {selector: "body", name: "dark"}` funciona. `:root` continua sem alvo: use `html`.

### Pendências salvas

Os ids não mudam. Um ajuste salvo pelo L0 que mirava uma regra de `html{}` não alcança mais o elemento. Ele continua na lista, mas não é gravado: um ajuste do L0 cujo bloco não casa mais com o `<body>` é recusado, com o motivo «regras de `html` não são editáveis pelo painel».

Esse ajuste não pode prender as edições seguintes. `applyEdit` e `applyCodeText` (caixa de código do painel) reaproveitam o ajuste existente da mesma propriedade, camada e estado antes de escolher alvo. Quando o bloco do existente não casa mais com o elemento editado, só esse elemento sai do ajuste, a prévia nele é desfeita e a edição escolhe um alvo novo (`body{}` ou regra própria). O resto continua na lista, no mesmo lugar, e é gravado: de `html, .card{color:red}` salvo no L0 e no `.card`, fica a parte do `.card`. O ajuste inteiro só sai quando a regra não alcança nenhum outro elemento dele. Desfazer traz de volta o original; a resposta recusada da pergunta "Aplicar a", também, com o valor que a parte mantida tiver ganhado no meio tempo, e sem a parte que o usuário removeu.

Vale também para uma propriedade que escreve os mesmos lados: `padding` salvo em `html{}` sai quando o usuário edita `padding-top`, e o contrário. O ajuste sai inteiro, não só o lado editado, porque os outros lados são de `html{}`, nunca seriam gravados, e a prévia deles mostraria o que o arquivo não dá. Quando ele mudava um lado que a edição não cobre, um aviso diz qual ajuste saiu e que desfazer o traz de volta.

## Mudanças

| Arquivo | O quê |
|---|---|
| `lib/layers-core.js` | `scopeSelector`, `scopeAst`, `parseSheet`, `buildOrigin`, `matchBlocks`, `varIndex`; sai `hostAttrsFromHtml` |
| `index.html` | `buildProjectFromHtml`, `styleFor`, `mountMockDom`, `applyHostAttrs` (sai), `lodSnapshot`, `mountOther`, `matchOn`, `forceNodes`, `markedSet`, `pageEls`, `authorInline`, `twinCopies`, `proveSet`, `ctxOf`, `asked`, `scanRoot`, `LodPlane`, a folha da página; da S12.4c, `writtenBy` (perde o caso do `<div>` sintético), `Plane`, `painted`, `showWire`; do Interagir, `mockQ` e a contagem dada a `deadInteractions`; `probeOne` (alcance em outros layouts), `applyEdit` e `applyCodeText` (ajuste antigo sem alvo), `frame` e `frameBranch`; o `transitionend` da busca por valor passa do L0 para o `<html>` |
| `tools/layers-snapshot.js` | Grava todos os atributos do `<body>` menos `on*`, com `esc()` no valor, como já faz com os do `<html>`; hoje só `class`, e `body[data-theme]` se perde na captura |
| `tools/layers-suggest.js` | Acha o L0 sem supor que é o último filho do shadow root |
| Testes que supõem o DOM de hoje | `test/layers-core.test.js`, `test/forced-state.test.js`; em `e2e/`: `snap-fidelity`, `context-menu`, `origin-rule`, `origin-default`, `perf`, `spread`, `forced-state` (remonta o palco com `innerHTML`, que apaga `<html>` e `<body>`: passa a clonar), `effect-proof`, `tree-helpers.js`, `__snapshots__/tree.json` e `data/atual-dom-*.html` |
| `docs/` | architecture-decisions (uma entrada nova), ARCHITECTURE (§ Fidelidade do snapshot, § Loader), layers-json (itens 2 e 3, `interactions`), layers-requisitos, limites da spec S12.1 |

A S12.2a e a S12.4c já estão em `develop`. O desenho foi conferido no código de `0c234b1`.

## Critérios de aceite

| # | Dado | Então |
|---|---|---|
| A1 | Toda fixture que abre, em cada layout e estado de mock (37 casos em 31 fixtures hoje; fica de fora quem não tem `layers.json` ou cujo mock não existe), página real e palco, com a janela do navegador do tamanho do layout e a raiz do editor com o `font-size` calculado do `<html>` da página real, só no teste, para isolar o `rem` | Zero diferença de `getComputedStyle`, também em `::before` e `::after`, e de posição e tamanho com folga de 0,05px. Fora da comparação: variáveis `--*`. Sem exceção por fixture. `<html>` e `<body>` também, fora `display` e `view-transition-name` do `<html>`. As folhas lidas pelo loader mantêm arquivo, mídia e ordem |
| A2 | Os quatro casos de § Contexto, com vários filhos e com filho único | Mesmos valores da página, `<body>` incluído; editar `color` de `.x` mira `html body .x` |
| A3 | Cada fixture, antes e depois | Mesmos ids, profundidades e nomes de camada |
| A4 | Sessão com pendências gravada antes da mudança, uma delas em `html{}` numa página de vários filhos | Reabre com as mesmas pendências nos mesmos elementos; a de `html{}` é recusada com motivo; editar de novo a mesma propriedade do L0 mira `body` e é gravado |
| A5 | `<body onload onclick background="http://…" data-layers-x data-src data-name style="background:url(http://…);mask-image:image-set('http://…' 1x)">`; `<html style>` com `-webkit-image-set('//…' 1x)`; `image-set()` com endereço remoto numa folha do projeto | Esses atributos e as URLs não existem no palco; os endereços locais do mesmo `image-set()` ficam |
| A6 | Filho único menor que a página, com `body{background:…}`, com `html{background:…}`, sem nenhum, sem nenhum com `html{color-scheme:dark}`, sem nenhum com `<meta name="color-scheme" content="dark">`, e com `rgba(255,0,0,.5)` ou imagem sem cor, em claro e escuro | A folha cobre a página com a cor certa (branco sem nenhum; escura, com texto claro, nos dois `dark`; a mesma mistura da página nos translúcidos), não é selecionável e não está na Árvore |
| A7 | `:root[data-theme=dark]`, `html.dark .x`, `html:has(.x)`, `* + *`, `body:not(:first-child)`, `.card{html.dark &{}}`, `.card{:root.dark &{}}`, `.card{@media all{:root.dark &{}}}`, `body{> div{}}`, `:host,:root{font-size:120%}` | Mesmo resultado da página, em prévia e em origem |
| A8 | `body:hover .x` e `:root:hover .x`, dois `.x`, um em hover forçado, com filho único | A regra vale na prévia e na prova, e o grupo tem os dois |
| A9 | `<body>` de vários filhos, todos `fixed`, `absolute` ou `float`; e `<body hidden>` e `<body style="display:none">` | Mesmos nós de antes |
| A10 | Filho único, `.card` editado em `body, .card{…}` | O alcance conta o `<body>`, e a prova mostra o efeito nele; com dois layouts que usam a folha, o aviso cita o outro mesmo que lá só o `<body>` case |
| A11 | Um mock de 1.500 nós | Carga e montagem dentro dos orçamentos de RELEASE-CHECKLIST § D |
| A12 | `interactions` com `class` em `body` e em `html`, com filho único e com vários | A classe alterna, a regra `body.x .y` vale no palco e na origem, e não há aviso de seletor sem alvo; `:root` continua no aviso |
| A13 | `body{background}` ou só `html{background}`, com vários filhos, na Mesa, em cada modo da tabela de § Página e fundo | A folha segue a tabela; o L0 não recebe a cor do nível e não conta entre os que "só agrupam"; a moldura de nível continua visível na vista plana |
| A14 | Mock sem cor própria, ao trocar o tema do Layers de escuro para claro, nas duas telas | As cores lidas dos elementos não mudam (G13) |

A1 a A10 e A12 a A14 viram teste automático. A1 relê a pasta de fixtures, para pegar fixture nova.

## Limites

| Área | Limite |
|---|---|
| `rem` | Continua relativo ao documento do editor, que tem 13px (`index.html:30`), não ao `<html>` do projeto: com a raiz padrão de 16px, sai 18,75% menor. Já é assim hoje. Atinge `plain-admin`, `ecommerce-jsx`, `tailwind`, `pico-css` e `student-dashboard`. Pede outra leaf, porque a saída é trocar valores, não seletores |
| Edição | Regra de `html` nunca é editável pelo painel; a de `body`, só com vários filhos |
| Ajuste salvo que só alcança `html{}` | A janela de diff mostra a mudança em `html{}` como se fosse gravada; Salvar e Exportar a recusam, com o motivo |
| Ajuste salvo que não vence mais | Quando a regra de um ajuste salvo ainda casa, mas perde com a força real das tags (A2: `html body .x` contra `main .x`), a prova o recusa e dá o nome da regra que vence. As próximas edições da propriedade reaproveitam esse ajuste e são recusadas do mesmo jeito, até o usuário o remover da lista |
| Variáveis do editor | `all: initial` não limpa `--*`: um `var(--x)` sem definição no projeto pode achar a do editor. Já é assim hoje |
| Fundo da página | A folha não repete `background-size`, `position`, `repeat`, `attachment` nem `background-blend-mode`. Uma cor translúcida fora do sRGB se mistura com a base de outro jeito: `oklch(.7 .25 150 / .6)` dá `50,220,135` na página e `102,220,135` no app. Da caixa do `<body>` sob um fundo de `<html>`, pinta só cor e imagem: sem raio, borda, sombra, `opacity` nem `filter`, e `background-clip: padding-box` e `content-box` valem como `border-box`. A caixa do `<body>` de filho único que passa da página e do L0 é cortada no fim da folha, com o fundo dele na folha ou sob o do `<html>` |
| Borda da folha | Com fundo translúcido ou imagem, uma linha de 1 pixel do dispositivo pode sair até um quarto da cor de baixo (`Canvas`, ou o fundo do `<html>` sob o do `<body>`) na vista plana: cada camada do fundo é suavizada à parte. Era até 200 de 255 por canal; com as cores como camadas de imagem, até cerca de 60. Recusados: `will-change` na folha (sem efeito), pintar além da borda numa camada própria (abre emendas dentro da página) e `clip-path` (cria a linha na Mesa) |
| Efeitos no `<html>` | `opacity` e `filter` do `<html>` não chegam à folha |
| Nome e tag do L0 | Com vários filhos a tag passa de `div` a `body`; com só um `<dialog>` e `<body class>`, o nome passa da classe a `body` |
| `position: fixed` | Continua preso ao host, como hoje |
| Rolagem | `overflow` do `<body>` não passa para a janela: não há janela no palco. Com ele, a margem dos filhos fica dentro da caixa do `<body>`, que sai mais alta que na página. Se ela se fundiria com a do `<body>`, os filhos descem: com `body{overflow-x:hidden}`, margem padrão e `<h1>`, y de 29,44 contra 21,44. Com `margin:0` são iguais. Nenhuma fixture cai nesse caso, então A1 não o isenta |
| `vh` e `vw` | Seguem a janela do editor, não o layout. A unidade já era medida assim, mas o resultado é uma regressão visível quando o L0 é o `<body>` e tem `min-height:100vh`: antes o `min-height:100%` do `<div>` o esticava até a altura do layout, agora ele para na altura da janela. O L0 de `axai` passa de 1600 a 760 numa janela de 760 |
| `display` do `<html>` | O palco dá `flow-root` ao `<html>`, e um `html{display:block}` (ou `inline`) do projeto o troca. A margem do primeiro e do último filho atravessa então a caixa do `<html>`, que começa mais abaixo e sai mais baixa que na página: com a margem padrão e um `<h1>`, y 21,4 e altura 76,4 contra 0 e 113,9. O `<body>` e os filhos ficam no lugar certo, menos quando o `<html>` tem margem própria (com 10px, o `<body>` sobe 10px) ou é `position:relative` com filhos absolutos (erro igual ao da caixa). Com `inline-block` a caixa encolhe ao conteúdo, e com `contents` ela não existe. `flex`, `grid`, `table`, `float` e `position:absolute` são iguais à página. Sem correção pequena: um pai `flex` ou `grid` quebra `margin:0 auto`, e forçar `flow-root` quebra páginas com `html{display:flex}`. Nenhuma fixture usa esse caso |
| Contenção | Com `contain`, `container-type` ou `content-visibility` no `<html>` ou no `<body>`, o navegador não propaga o fundo do `<body>`; a folha propaga |
| Irmãos do `<html>` | O `<style>` é irmão: `html:last-child` e `html:only-child` não casam |
| `:scope` | Fora de `@scope` e de aninhamento, equivale a `:root` na página e não casa no palco |
| Mock sem doctype | O palco não entra em modo quirks: `height:50%` sem altura no pai não vale |
| Link para outro site | Fica sem `href` no palco, porque o filtro de rede do loader o tira, como já fazia: `:link`, `:any-link` e `a[href]` não casam nele. A régua tira o mesmo `href` da página real |
| Filtro de endereço remoto | O filtro lê o texto do CSS e cobre o caso comum; a barreira é a CSP (`img-src`). Numa folha feita para enganá-lo um endereço passa, por exemplo: por `var()` ou `env()`, com escape do CSS (`\68ttp://`, `im\61ge-set(`), com tab ou quebra de linha no meio, com `https:/` de uma barra só, ou depois de um `url(` que o filtro não reconhece como o navegador (`<!--url(a")`). `var()` e escape conferidos no Chromium com um servidor local: com a CSP não conectam, sem ela conectam |
| Atributos e direção | `<body link>`, `vlink` e `alink` não pintam links; `writing-mode` no `<body>` e `dir=rtl` com `<html>` mais estreito não mudam a página como no documento |
| `document.documentElement` alheio | O `<html>` do palco é um elemento comum; `document.body` do editor não muda (conferido no spike) |

## Riscos

| # | Risco | Tratamento |
|---|---|---|
| R1 | O visual de projetos conhecidos muda (margem de 8px, fundo no lugar certo) | É o valor da página. Entra na nota de versão |
| R2 | Algo dependia do `min-height:100%` do `<div>` | A1 mede altura; A6 cobre o fundo; A9, a caixa zero |
| R3 | Firefox ou WebKit tratam `<html>`/`<body>` em shadow root de outro modo | Só medido em Chromium: os outros não existem no container. A `e2e/browser-compat.spec.js` roda na máquina do dono antes da release |
| R4 | Outra leaf em `index.html` ao mesmo tempo (S12.3 tem branch de desenho, S12.4d ainda não começou) | Implementar esta antes da S12.4d; conferir as âncoras por nome ao trazer `develop` |

## Decisões

Do dono, em 2026-12-30: `<body>` real com a árvore igual; branco quando a página não define fundo; regras de `html{}` deixam de ser editáveis. Minhas, para conferir: o fundo da página como folha não selecionável; os atributos que caem; `:host` do projeto sem efeito; `man.rules` com `"body"`; `rem` fora desta leaf. Da revisão de 2026-12-31, também para conferir: a tabela de modos da folha, `onSheet` contar como fundo do L0, as ações de Interagir alcançarem `body` e `html`, editar de novo substituir o ajuste antigo de `html{}`, e enquadrar o `0` mostrar a página inteira.

## Revisão de 2026-12-31

O desenho aprovado em 2026-12-30 não muda. A revisão o confere contra o que a S12.2a e a S12.4c puseram em `develop`:

| O que mudou no código | O que entrou aqui |
|---|---|
| Mesa com cores por nível, esqueleto, foco e ramo separado (S12.4c) | Tabela de modos da folha, `onSheet`, A13 |
| Busca por valor lê `soloRoot` e ouve transições no L0 (S12.4c) | `writtenBy` e `transitionend` em § Mudanças |
| Exportar também passa pela prova (S12.2a) | Parágrafo final de § Prova de efeito |
| Nada novo: lacuna do desenho anterior | § Interagir, A12; teste de tema do G13, A14; decisão em architecture-decisions |

Duas revisões em Opus 5.6 (high), com protótipo em Chromium, trouxeram:

| Achado | O que entrou aqui |
|---|---|
| Fundo translúcido perde a cor `Canvas` | `page.canvas`, A6 |
| `<meta name="color-scheme">` é descartada | Leitura antes do descarte, A6 |
| Folha a 0,5px cobre a moldura de nível | 1,5px, A13 |
| Ajuste antigo de `html{}` prende as edições seguintes | `applyEdit`, A4 |
| Regra partilhada com o `<body>` de outro layout não avisa | `probeOne`, A10 |
| A raiz do editor tem 13px, não 16px | A1 e § Limites |

## As-built deviations

O corpo da spec já foi corrigido durante a implementação; a tabela registra o que mudou em relação ao texto aprovado em 2026-12-31.

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| D1 | A1 | Raiz do editor fixada em 16px no teste, com exceções | Raiz igual à do `<html>` da página real; zero diferença, também em `::before` e `::after`, sem exceção por fixture | spec-error | impl, review | `432ed8a`, `467a01f` |
| D2 | Fundo da página | Folha de `pageW × pageH`, `canvas` sempre embaixo | Cobre também o L0 que passa da página; um fundo opaco é a própria cor da folha; `page.body` pinta a caixa do `<body>` filho único | review-finding | review | `9509852` |
| D3 | Prova de efeito | A edição tira da lista o ajuste antigo de `html{}` | Só o elemento editado sai do ajuste; o resto fica. Vale também entre propriedades que escrevem os mesmos lados | review-finding | review | `fd747f5` |
| D4 | A5 | Só `url()` remota sai | Também os endereços em texto de `image-set()`, em tempo linear | review-finding | review | `fd747f5`, `7f46d39` |
| D5 | Limites | Nada sobre regressão em `vh` | O `<body>` com `min-height:100vh` segue a janela do editor: regressão visível | review-finding | review | `c2101aa` |

Visto e deixado fora desta leaf, sem id no roadmap:

- Dock e Navegação da tela atual perdem contraste sobre a folha branca (pior caso medido: 6,2 para 1,36; `plain-admin` já tinha 1,68). Corrigir muda o dock, que está congelado.
- `vh`/`vw` relativos ao layout e `rem` relativo ao `<html>` do projeto.
- A primeira expressão de `dropRemoteUrls`, anterior a esta leaf, é quadrática: 7 a 16 s com 200 KB de CSS hostil. `csstree.tokenize`, já em `vendor/`, serve para trocar as duas expressões e fecha os desvios de § Limites.
- Na tela atual com Espalhar, um segundo arraste que começa numa página congelada pode virar arraste nativo e parar o giro (45 de 108 em `develop`, 20 de 108 na branch).

Não verificado: Firefox e Safari, orçamentos de quadro com GPU, e as imagens de referência de `LAYERS_VISUAL`, que precisam ser regravadas.
