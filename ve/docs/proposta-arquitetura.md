---
type: reference
solution: Layers
status: draft
---

# Proposta de arquitetura: layers-ve, ponte e site

## 1. layers-ve dentro do Layers

```
            layers-ve (embutido)                      Layers (app)
   edita ao vivo dentro do artefato/site     lê o projeto, mostra em camadas, grava
   → estado JSON (style.json)                 de volta no CSS de origem (diff, rascunho, aprovar)
                     │                                        ▲
                     └──── exporta como changes[] do Layers ──┘
```

Estrutura adotada (subprojeto isolado, ver [adr-draft.md](adr-draft.md)):

```
Layers/
├─ index.html, support.js, lib/, test/, e2e/   app: sem mudança
└─ ve/                                         layers-ve
   ├─ CLAUDE.md, README.md
   ├─ ve-runtime.js                            todos os visitantes; sem dependência
   ├─ ve-editor.js, ve-editor.css              VE.mount(adapter); só o dono
   ├─ ve-state.schema.json
   ├─ adapters/example.js, adapters/bm-site.js
   ├─ fixtures/host.html, fixtures/bm-style.v3.json
   ├─ test/ (Vitest), e2e/ (Playwright), tools/serve.mjs
   ├─ vitest.config.js, playwright.config.js   fora dos gates da raiz
   └─ docs/
```

### Contrato do adaptador (`VE.mount`)

| Campo | Obrigatório | Papel |
|---|---|---|
| `root` | sim | Documento ou nó raiz do host. |
| `pages` | não | Seletor das páginas ou etapas, usado na árvore e no 3D. |
| `scopes` | sim | `{ b: null, d: '<media>', m: '<media>' }`. |
| `own` | sim | Seletores do próprio host que nunca são editáveis. |
| `models` | não | `[nome, seletor][]`, os modelos de texto. |
| `tokens()` | não | Tokens de cor do tema: uma cor escolhida vira `var(--token)`. |
| `text` | não | `{ get(el, lang), set(el, value, lang), langs() }`, os textos vinculados a idioma. |
| `store` | sim | `{ load(): Promise<state>, save(state): Promise }`. |
| `canEdit()` | sim | `Promise<bool>`: só o dono abre o editor. |
| `onRender` | não | Reaplica depois que o host re-renderiza. Com estrutura movida, use também `VE.around(renderFn)`. |
| extras | não | `pageNav`, `whole`, `structures`, `snap`, `fonts`, `uiKey`, `onToggle`, `onState`, `onLayout`. Ver o cabeçalho de `ve-editor.js`. |

### Estado v4

O estado é um superset do v3:
- `els`, `pat`, `del`, `ord`, `mov` e `dup` por escopo;
- `txt`, `orig` e `lab`;
- `sty` e `use`, os estilos nomeados;
- `fp`, a impressão por chave para a checagem de edições velhas.

As chaves são caminhos `tag:nth-child` ancorados no `[data-ve-id]` ou no `id` único mais próximo.

### Plug, unplug e release (hoje no build do site)

| Comando | Resultado |
|---|---|
| `build.py` | `EDITOR = True`: runtime e adaptador inline, editor em `ve/` carregado sob demanda. |
| `build.py --no-editor` | Só o runtime, lendo o `style.json`. |
| `build.py --release` | `dist/index.html` com o CSS embutido e o estado inline, sem editor e sem `style.json`. |

## 2. Site legível em camadas (passo 2)

### Diagnóstico medido

| Ponto | Hoje |
|---|---|
| CSS | Página base de 245 KB + `reused.css` + `v3.css` (539 regras, 102 com prefixo `:root` para vencer a base, 9 rodadas "vN"). O `.tb-m` aparece em 22 regras. |
| Estrutura | Gerada por JS: 41 pontos com `innerHTML`. |
| Âncoras | Nenhum `data-src` nem `data-ve-id`. As chaves `nth-child` quebram quando a estrutura muda, e as 6 edições velhas vieram daí. |
| Saída | Um `index.html` colado pelo `build.py`, sem arquivo por componente. |

### Alvo

```
site/
├─ layers.json                 manifesto: cada etapa = um layout do Layers
├─ index.html                  estrutura estática, com data-ve-id
├─ css/
│  ├─ tokens.css               cores, tipos, espaços (temas = só tokens)
│  ├─ base.css
│  ├─ components/*.css         um arquivo por componente
│  └─ stages/*.css             só o específico de cada etapa
├─ js/                         comportamento; preenche textos, não cria estrutura
└─ content/copy.json           textos PT/EN
```

Regras do alvo:
- cada propriedade num lugar só;
- sem `:root` para ganhar especificidade, sem `!important` e sem rodadas "vN";
- onde o JS precisar gerar estrutura, carimbar `data-src="css/components/x.css|.seletor|linha"` e `data-ve-id`.

Para validar, compare o estilo calculado de todos os elementos (hoje 1.323) e os textos antes e depois, nas 11 etapas, em 1440, 1920 e 2560.

## 3. A ponte (passo 3)

> Revisto na S10.5: a gravação no fonte passa pelo Claude Code, não pelo app Layers. Ver a entrada
> "2026-12-07 · Gravar no fonte passa pelo Claude Code, não pelo Layers" em
> [architecture-decisions.md](../../docs/architecture-decisions.md). Os passos abaixo são a proposta original.

1. O `layers-ve` exporta o estado como `changes[] { key, ids, prop, from, to, src, scope }`, com `src` vindo do `data-src`.
2. O Layers abre o site pelo `layers.json`, mostra o diff (`lineDiff`), gera o rascunho, aprova e grava com `patchCss`, preservando a formatação.
3. A release passa a ser o CSS real atualizado, e o `style.json` volta a ficar vazio.
