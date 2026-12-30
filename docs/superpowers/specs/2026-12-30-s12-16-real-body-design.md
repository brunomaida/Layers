---
title: "S12.16 — <body> de verdade no palco: design"
type: spec
solution: Layers
status: draft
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
| **`<body>` real, árvore igual** | Mesmo resultado da página; ids preservados | Com filho único, as regras de `body` não são editáveis pelo L0 | **Escolhida pelo dono em 2026-12-30** |
| `<body>` real e sempre L0 | Regras de `body` editáveis em toda página | Em página de filho único todo id desce um nível: exige migrar pendências, seleção e sessões | Recusada |
| Só corrigir a reescrita | Menor mudança | `<body>` e filho único continuam fundidos: respiro e fundo errados | Recusada |

Spike nas 29 fixtures com mock legível, com `getComputedStyle` de todos os elementos de dentro do `<body>` contra a página real:

| Palco | Fixtures com diferença | Observação |
|---|---|---|
| Hoje | 24 | De 1 valor (`app-shell`) a 2.301 (`pico-css`) |
| Proposto | 2 | `student-dashboard` e `pico-css`, as duas por `rem`. Com o `rem` alinhado, `pico-css` cai a 0 e `student-dashboard` a 285 valores, ainda sem causa apurada |

O spike trocou os seletores por texto e não passou pelo app. Ele prova o DOM, não o código.

## Design: Architecture & Flows

```
 hoje                                  proposto
 host  ◀─ atributos do <html>          host  ◀─ só tamanho e posição
 └ #shadow                             └ #shadow
   ├ <style>  html, body ▶ classe        ├ <style>  html, body: como no autor
   └ L0                                  └ <html data-layers-page …atributos>
     (div novo ou filho único)               └ <body …atributos>   ◀─ L0 se há vários filhos
                                                 └ filho único     ◀─ L0 se há um só
```

### Montagem

- `buildProjectFromHtml` devolve `pageEl` (o `<html>`) além de `rootEl` (o L0). `mountMockDom` insere `pageEl`; todo o resto continua recebendo `rootEl`, então `elAtPath` e os ids não mudam.
- A regra do L0 é a de hoje: filho único que não é `<dialog>` é o L0; senão o L0 é o `<body>`, com o nome `body`.
- O `<div>` sintético, seu `style` e a classe `__layers-root` deixam de existir. O `<head>` sai de `pageEl`.
- **Atributos do `<html>`:** os que `hostAttrsFromHtml` já aceita, agora no `<html>` do palco. As variáveis `--*` entram na mesma regra de fim de folha, com `!important`, em `[data-layers-page]`.
- **Atributos do `<body>`:** `id`, `class`, `style`, `lang`, `dir`, `role`, `hidden`, `data-*` e `aria-*`, menos `data-layers-*`; o resto cai. Lista fechada porque um `on*` no `<body>` ouviria a janela do editor e `background="…"` pediria uma imagem à rede. O `style` passa por `dropRemoteUrls`.
- O host recebe `font-size:16px`, para `%` e `em` do `<html>` não herdarem a fonte do editor. Os outros valores herdados do editor continuam como hoje.

### Seletores

`scopeSelector` passa a trocar só isto:

| Autor | Palco | Motivo |
|---|---|---|
| `html`, `body`, `*` | sem troca | Casam nos elementos reais, com a força certa |
| `:root` | `[data-layers-page]` | `:root` não casa dentro de um shadow root; um atributo tem a mesma força (0,1,0) |
| `:host`, `:host(…)`, `:host-context(…)` | `[data-layers-none]` | Não casam numa página comum. No palco casariam no host e aplicariam duas vezes o que o autor pôs em `:host,:root` (caso do `pico-css`) |
| Estado forçado | como hoje | S12.4a |

Saem `hostTail`, `dropRootName`, `dropRootNames`, a opção `soloRoot` do core, `facts.notPage` e o `tag: ''` do L0 em `matchOn`. `[data-layers-page]` e `[data-layers-none]` nunca aparecem em `selector`, `full` nem num arquivo: só em `match` e na folha do palco. O filtro do mock remove os dois do HTML do projeto, como já faz com a marca de estado.

### Página e fundo

- O navegador pinta o fundo do `<html>`, ou o do `<body>` quando o do `<html>` é transparente, na janela inteira. Numa página de filho único esse fundo não pertence a camada nenhuma.
- `scanRoot` devolve também `page: { bg, bgImg }`, lido por essa regra. O palco pinta `page` numa folha de `pageW × pageH` atrás do L0, sem seleção, sem hover e fora da Árvore. Se o L0 é o `<body>`, o fundo vai para essa folha e não é pintado duas vezes.
- `LodPlane` e as outras vistas que leem `scanRoot` usam o mesmo campo.

### Origem e edição

- O L0 de filho único só tem as próprias regras. Propriedade que ele herda do `<body>` é editada como em qualquer outro elemento: na regra própria mais forte dele, ou numa regra nova.
- `body > X` casa sem tratamento especial. `newSel` continua escrevendo `body > …` a partir do L0.
- Estado forçado: `forceNodes` marca os ancestrais até `pageEl`. O host deixa de receber marca.

### Prova de efeito

`twinCopies` clona `pageEl` e acha o L0 da cópia pela mesma posição. A comparação inclui `<html>` e `<body>`: uma mudança que altera o `<body>` sem ser alvo é `SIDE_EFFECT`.

### Pendências salvas

Os ids não mudam. Um ajuste salvo que mirava uma regra de `body` pelo L0 de filho único não alcança mais o elemento. Ele continua na lista e a prova o trata como hoje: recusa com motivo ou `UNPROVEN`, nunca grava calado.

## Mudanças

| Arquivo | O quê |
|---|---|
| `lib/layers-core.js` | `scopeSelector`, `scopeAst`, `parseSheet`, `buildOrigin`, `matchBlocks`; `bodyAttrsFromHtml` novo ao lado de `hostAttrsFromHtml` |
| `index.html` | `buildProjectFromHtml`, `buildMockDom` (`styleFor`), `mountMockDom`, `applyHostAttrs`, `lodSnapshot`, `mountOther`, `matchOn`, `forceNodes`, `twinCopies`, `scanRoot`, o plano da página |
| `docs/` | ARCHITECTURE (§ Fidelidade do snapshot, § Loader), layers-json (itens 2 e 3), layers-requisitos, limites da spec S12.1 |

`index.html` também está em edição na S12.2a e na S12.4c, em outra sessão. Esta leaf começa depois do merge da S12.2a.

## Critérios de aceite

| # | Dado | Então |
|---|---|---|
| A1 | As 29 fixtures do spike, página real e palco no mesmo tamanho | Zero diferença de `getComputedStyle` dentro do `<body>`, fora `student-dashboard` e `pico-css`, que não pioram |
| A2 | Os quatro casos de § Contexto, com vários filhos e com filho único | Mesmos valores da página, e editar `color` de `.x` mira `html body .x` |
| A3 | Cada fixture, antes e depois | Mesmos ids, profundidades e nomes de camada |
| A4 | Sessão com pendências gravada antes da mudança | Reabre com as mesmas pendências nos mesmos elementos |
| A5 | `<body onload onclick background="http://…" data-layers-x style="background:url(http://…)">` | Nada executa, nenhuma requisição sai, só os atributos permitidos ficam |
| A6 | Filho único menor que a página e `body{background:…}` | A cor cobre a página inteira, não é selecionável e não está na Árvore |
| A7 | `:root[data-theme=dark]`, `html.dark .x`, `html:has(.x)`, `.card{html.dark &{}}`, `body{> div{}}`, `:host,:root{font-size:120%}` | Mesmo resultado da página, em prévia e em origem |
| A8 | `body:hover .x` e `:root:hover .x` com `.x` em hover forçado | A regra vale na prévia e na prova |
| A9 | Um mock de 1.500 nós | Carga e montagem dentro dos orçamentos de RELEASE-CHECKLIST § D |

A1 a A8 viram teste automático; A1 fica como E2E que relê as fixtures, para pegar fixture nova. Os testes que fixam a reescrita antiga (`test/layers-core.test.js`, `test/forced-state.test.js`) mudam de valor esperado: o plano lista cada um.

## Limites

| Área | Limite |
|---|---|
| `rem` | Continua relativo ao documento do editor (16px), não ao `<html>` do projeto. Já é assim hoje. Pede outra leaf, porque a saída é trocar valores, não seletores |
| Edição | Com filho único, regra de `body` ou `html` não é editável pelo painel |
| `position: fixed` | Continua preso ao host, como hoje |
| Rolagem | `overflow` do `<body>` não passa para a janela: não há janela no palco |
| `document.documentElement` alheio | O `<html>` do palco é um elemento comum; `document.body` do editor não muda (conferido no spike) |

## Riscos

| # | Risco | Tratamento |
|---|---|---|
| R1 | O visual de projetos conhecidos muda (margem de 8px, fundo no lugar certo) | É o valor da página. Entra na nota de versão |
| R2 | A altura do `<body>` fica menor que a página e corta algo que dependia do `min-height:100%` sintético | A1 inclui altura; A6 cobre o fundo |
| R3 | Navegador que trate `<html>`/`<body>` em shadow root de outro modo | O spike só rodou em Chromium. O plano confere Firefox e WebKit antes de mudar o código |
| R4 | Conflito com a outra sessão em `index.html` | Começar depois da S12.2a |

## Decisões

Do dono: `<body>` real com a árvore igual (2026-12-30). Minhas, para conferir: a lista fechada de atributos do `<body>`; o fundo da página como folha não selecionável; `:host` do projeto sem efeito; `rem` fora desta leaf.
