---
title: "S11.1 — Painel Textos e cabeçalhos de seção — design"
type: spec
solution: Layers
status: implemented
created: 2026-12-12
---

# S11.1 · Painel Textos e cabeçalhos de seção (design)

Esta leaf entrega quatro coisas:

- Uma aba "Textos" no painel do editor `ve`, que junta numa árvore os rótulos e textos da página: botões, chips, links, rótulos, títulos e nomes ocultos. Cada um é editado na própria linha.
- Textos do site (vinculados à tabela de tradução do host) que passam a entrar no rascunho, como o resto. O publicado de um texto do site continua sendo o que `text.get` devolve.
- Um arquivo `ve-texts/1` que guarda a base e o valor atual de cada texto. Quem o gera é o próprio editor montado na página (`ed.capture()`), chamado por console ou pela ferramenta `ve/tools/ve-texts.mjs`.
- Cabeçalhos de seção do painel numa faixa mais legível.

## Contexto

O pedido é extrair a árvore de rótulos e textos para editá-los rápido, num painel focado só nisso, usando a estrutura de camadas que o ve já deriva.

Fontes visuais, nesta ordem:

1. O canvas Design [VE · Painel Textos](https://claude.ai/artifact/XXYKRNP98nc3f2EJQMvMFc), que já traz as decisões.
2. O mock [s11-1-text-panel.html](../../../ve/docs/mock/s11-1-text-panel.html).

Onde o canvas e o mock discordam, vale o canvas. Onde o canvas e esta spec discordam, vale a spec.

Decisões do dono em 2026-12-12:

| # | Decisão |
|---|---|
| 1 | Layout A: uma aba de 340 px dentro do painel `#edx`, um idioma por vez |
| 2 | O adaptador ganha `text.key(el)`, opcional no contrato |
| 3 | O texto do site não publica mais na hora. Ele entra no rascunho, passa por Revisar e pode sair como diff (`ve-changes/1`) para a próxima release |
| 4 | `ve-texts/1` é retrato e entrada do diff; o runtime não o lê |
| 5 | O texto livre tem um valor só, sem idioma |
| 6 | Cabeçalho de seção na proposta 1: faixa, título 14px/600 em Space Grotesk, 36 px de altura. Só CSS, só no ve |
| 7 | A captura é uma instrução padrão para a IA, `ve/docs/text-capture.md`, escrita no formato de uma skill e acompanhada de `ve/tools/ve-texts.mjs`. Nada em `.claude/skills` |
| 8 | O rascunho dos textos do site nunca vai ao publicado. O publicado é sempre `text.get`. Depois de uma publicação durável, as entradas publicadas saem do rascunho |
| 9 | `text.get` devolve só o valor durável. A prévia e as escritas pendentes não aparecem nele |
| 10 | A captura roda dentro da página, com o editor montado |
| 11 | `placeholder` é editável |

O que o mock `s11-1-text-panel.html` mostra e não vale mais:

| No mock | Agora |
|---|---|
| Variante B: painel próprio de 480 px, colunas PT \| EN | Descartada (decisão 1) |
| A via "o texto do site publica na hora": legenda, aviso amarelo, "Publicado agora", "Voltar ao anterior" | O texto do site vai ao rascunho (decisões 3 e 8). O aviso diz "vai ao rascunho; publica em Revisar" |
| Proposta 10: "o runtime já aplica qualquer atributo de `txt`" | Falso. `TXA` (`ve/ve-runtime.js:116`) aceita só `t`, `aria-label`, `title` e `alt`. Esta leaf acrescenta `placeholder` (decisão 11) |
| O nó `placeholder` do exemplo de `ve-texts/1` aparece como `src: "site"` | `placeholder` é sempre texto livre, em `E.txt` |
| `ve-texts/1` como só retrato; "Exportar textos" só com os valores atuais | É retrato e entrada do diff. "Exportar textos" inclui o rascunho, no campo `draft` |
| Captura: `ve-texts.mjs capture <arquivo>` servido por `serve.mjs` | A captura roda na página, com o editor montado (`ed.capture()`), a partir de uma URL informada |
| Seção "Para aprovar" e as perguntas | Respondidas pela tabela de decisões acima |
| Página sem cabeçalhos de seção | Estão no canvas (Barra lateral, proposta 1) |

Restrições lidas no código:

| Fato | Onde | Efeito |
|---|---|---|
| O texto vinculado grava direto no host, sem `commit()` | `ve/ve-editor.js:2564` | Precisa de uma via nova de rascunho |
| O Ctrl+Z guarda snapshots de `E` | `ve/ve-editor.js:731-739` | O rascunho dos textos do site mora em `E` |
| Trocar `E` passa por `setE` (`:598`), e todo caminho termina em `applyAll()` (`:661`) | importar `:2636`, apagar todas `:2639`, Ctrl+Z `:738`, `rvApply` `:758-762` (voltar ao publicado `:1065`, descartar `:1095`, recarregar `:1109`) | Um ponto só para sincronizar a prévia: o fim de `applyAll`. A exceção é o boot (`:2844-2847`), que chama `R.applyAll` e `E = R.e` direto |
| `norm` copia só `txt`, `orig`, `lab` e `fp` | `ve/ve-runtime.js:32` | A chave nova precisa de uma linha em `norm`, senão some do `form` |
| O hash do publicado (`draftBase`) é `VE.hsh(form(pub))` | `ve/README.md:123` | O publicado nunca ganha `tx` (decisão 8), então o hash não muda |
| Fechar o editor não desfaz o rascunho na página | `setOn(false)`, `ve/ve-editor.js:2801-2805` | A prévia dos textos segue a mesma regra (Fluxo, passo 7) |
| `set` do bm normaliza os espaços com `v.replace(/\s+/g, ' ').trim()` | `ve/adapters/bm-site.js:48` | Essa normalização vira regra do contrato |
| O schema de `txt` tem `additionalProperties: false` com `t`, `aria-label`, `title` e `alt` | `ve/ve-state.schema.json:324-340` | `placeholder` entra no schema |
| O inspetor usa no máximo 2 idiomas | `ve/ve-editor.js:2750` | A aba segue o mesmo limite |
| No modo `own`, o texto editado é só o primeiro nó de texto não vazio | `ve/ve-runtime.js:117-124` | Texto com filhos inline vira um nó por elemento |
| O ve não carrega fonte: o CSS pede "Space Grotesk", com `system-ui` de reserva | `ve/ve-editor.css:9,13` | O cabeçalho usa a fonte quando a página já a tem. Sem ela, cai na reserva. Nada é buscado na rede |
| `generic.js`, `example.js` e `ve-inject.mjs` não têm `text`; os três hosts abrem o editor por `#ve-open` | `ve/adapters/generic.js:14,35`; `ve/adapters/example.js:21,33` | Nesses hosts só existem textos livres. A ferramenta de captura abre o editor por esse botão |
| O Vitest do ve roda em node, sem DOM | `ve/vitest.config.js` | A extração no DOM se testa por e2e; as regras puras, por Vitest |

> As-built: see D7 and D11.

**Reaproveita:** `VE.review` (S10.3, S10.5), `fp` e a checagem de edições velhas (S10.7), `VE.mark` (S10.8), `ve-changes/1` e `ve-trim` (S10.6) e a árvore de Camadas (`ve/ve-editor.js:2099-2140`).

**ADRs ([registro](../../architecture-decisions.md)):** 2026-12-05 · Hospedar o layers-ve em `ve/`; 2026-12-07 · Gravar no fonte passa pelo Claude Code. Nenhuma entrada nova.

## Objetivos, não objetivos, anti-objetivos

**Objetivos**

- Uma aba "Textos" no `#edx`, com uma árvore podada: etapa (L0), caminho colapsado e nó de texto.
- Editar na própria linha, com Tab para o próximo, busca, filtro por tipo e troca de idioma.
- Texto livre e texto do site seguem o mesmo fluxo: rascunho, Ctrl+Z, Revisar, publicar ou exportar.
- `text.key(el)` opcional, para "usado em N lugares" e para ids estáveis.
- `placeholder` editável como texto livre.
- `ve-texts/1`, gerado por `ed.capture()` e por `ve/tools/ve-texts.mjs`, e a instrução `ve/docs/text-capture.md`.
- Cabeçalhos de seção na proposta 1.

**Não objetivos**

- O app Layers, que tem o visual congelado.
- Edição no celular.
- Um valor por idioma no texto livre.
- Uma skill em `.claude/skills`.
- O runtime ler `ve-texts/1`.

**Anti-objetivos**

- Mudar a saída de `VE.css`.
- Pôr `tx` no publicado.
- Fazer `text.get` devolver um valor que não é durável.
- Apagar ou sobrescrever uma edição sem uma ação do dono.
- Buscar fonte ou qualquer outro recurso na rede.
- Mexer fora de `ve/`, exceto em `docs/roadmap.md`, `changelog.d/`, nesta spec e no plano.

## Abordagens consideradas

| Questão | Opções | Escolha | Por quê |
|---|---|---|---|
| Onde fica o painel | A: aba no `#edx`, 340 px · B: painel próprio, 480 px, colunas | A | Cabe na largura padrão. O editor usa um lado só (`.edx-left` zera `--edx-r`, `ve/ve-editor.css:5`). O texto livre tem um valor só |
| Texto do site | Publicar na hora, como hoje · rascunho | Rascunho | Decisão 3 |
| Onde mora o rascunho do site | `localStorage` próprio · chave `tx` só no rascunho, `E.tx` | `E.tx`, nunca no publicado | O Ctrl+Z, a detecção de outra aba, `store.save` e o Revisar já trabalham sobre `E`. Fora do publicado (decisão 8), `form(pub)`, `draftBase`, `.base` e `ve-trim` não mudam |
| `ve-texts/1` | Fonte dos textos · retrato e entrada do diff | Retrato | Decisão 4 |
| Onde roda a captura | Node com o adaptador carregado à parte · dentro da página, com o editor montado | Na página | Decisão 10. O adaptador só existe dentro do host |
| Cabeçalhos | 1: faixa com linha de acento · 2: ícone e selo, 14px/700 · 3: trilho | 1 | Escolha do dono. É só CSS |

## Arquitetura

```
        página do host (DOM)                               adaptador (A)
              │                                 text.get · key · preview · set · langs
              ▼                                                  │
  VE.texts.extract(root, A) ─── nós ───▶ aba Textos (#edx) ◀─────┘
    [NOVO, só leitura]                    árvore · busca · filtros · idioma
              │                                   │ editar na linha
  ed.capture() [NOVO] ◀── console ou  ┌───────────┴───────────────┐
    ─▶ ve-texts/1         ve-texts.mjs   livre: setTxt              site: setSite [NOVO]
                          (Playwright,   E.txt (+ placeholder)      E.tx (só no rascunho)
                           URL dada)     └───────────┬───────────────┘
                                            commit() · Ctrl+Z · store.save
                                            applyAll() ─▶ txSync() ─▶ text.preview  [um ponto só]
                                                     │
                       Revisar: VE.review.diff(pub, draft, site) [EDIT: site-text; site = text.get]
                         ├─ Aprovar e publicar: text.set (marcados) ─▶ store.publish(state sem tx)
                         │      ─▶ relê text.get ─▶ poda do rascunho o que ficou igual
                         ├─ Exportar: ve-changes/1 [EDIT: linhas site-text]
                         └─ Exportar textos: ve-texts/1 (base + now + draft)
                                                     │
  Claude Code · aplicar-no-fonte.md [EDIT] ◀─────────┘ ─▶ fonte (HTML ou tabela) ─▶ nova captura
```

## Modelo de dados

### Nó extraído (na memória do editor e na captura)

```js
{ id: 't:cta.talk#2',          // stable id, see "Ids"
  sel: '#inicio > header > div:nth-child(3) > a:nth-child(1)',   // keyOf(el)
  part: 0, path: 'header.hero › div.ctas', tag: 'a.btn',
  kind: 'btn', attr: 't',      // kind: btn|link|chip|label|head|text|sym|attr; attr: t|aria-label|title|alt|placeholder
  src: 'site',                 // 'site' when attr is 't' and text.get(el, lang) != null; else 'livre'
  key: 'cta.talk',             // text.key(el), or null
  uses: 3 }                    // nodes with the same key; null without text.key
```

### Regra de extração (`VE.texts.extract`)

Para cada elemento das etapas (`stList`, como em Camadas) e de "Fora das etapas", em ordem:

1. **Ignorados:** tags de `NOTREE` (`ve/ve-editor.js:2101`), `own`, o próprio editor, o interior de `whole` e de SVG, e o `value` de campos.
2. **Texto próprio:** vira nó `attr: 't'` quando `txMode(el)` (`ve/ve-runtime.js:118`) não é nulo, com o valor de `textOf(el)`. No modo `own`, o valor é só o primeiro nó de texto. Um `<p>` com `<b>` dentro gera um nó para o trecho do `p` e outro para o `b`.
3. **Texto do site:** vira nó `src: 'site'` quando `text.get(el, lang)` não é nulo. Um elemento de dentro e um de fora com o mesmo texto contam como um nó só, e fica o de fora (`ve/README.md:126`).
4. **Atributos:** cada `aria-label`, `title`, `alt` e `placeholder` presente vira um nó `attr`, sempre livre. Um `button` ou `a` sem texto e sem `aria-label` vira um nó `aria-label` vazio, com o aviso "sem nome acessível".
5. **Tipo:**
   - Pelo elemento ou pelo ancestral interativo mais próximo: `button` ou `[role=button]` é `btn`; `a[href]` é `link`; `label`, `legend` ou `dt` é `label`; `h1` a `h6` ou `[role=heading]` é `head`.
   - Item de até 32 caracteres numa lista com 2 ou mais irmãos, ou elemento com classe `chip`, `tag`, `pill` ou `badge`, é `chip`.
   - Valor só com setas, dígitos e `/` é `sym`.
   - O resto é `text`.
6. **Colapso:** um ancestral sem texto e com um só filho no caminho se funde ao rótulo do caminho. Um ramo sem nós não aparece.

> As-built: see D4.

### Ids

O `id` de um nó é o primeiro que existir nesta lista:

1. `data-ve-id`.
2. `t:` + `text.key` + `#` + a ocorrência, em ordem de documento.
3. `keyOf(el)`, com `stable: false`.

Sem `text.key`, os textos do site caem no item 3 e "usado em N lugares" não aparece.

### Rascunho do texto do site: `E.tx`

`E.tx` existe só no rascunho:

```json
"tx":   { "cta.talk": { "s": "#inicio > header > div:nth-child(3) > a:nth-child(1)", "v": { "pt": "Vamos conversar?" } } },
"orig": { "tx|cta.talk|pt": "Vamos falar?" }
```

- **Chave:** o id da entrada é `text.key(el)`. Sem `text.key`, é `'@' + keyOf(el)`.
- **`s`:** um elemento que mostra o texto. Chamadas a `text.set` e `text.preview` usam `R.find(s)`.
- **`v`:** os valores, já normalizados (ver Contrato), só nos idiomas editados.
- **`orig`:** guarda `text.get` na primeira edição, como `txt` faz em `ve/ve-editor.js:1410`. Um valor igual ao `orig` tira o idioma da entrada, como em `:1412`. Quando um idioma sai da entrada (por edição, `revert`, `drop` ou poda), a chave `tx|id|lang` sai de `orig` junto.
- **Só com revisão:** `E.tx` existe só num host com `published` e `publish` (ou `publish: false`). Sem eles, `load`/`save` publicam como hoje, e o texto do site também: o editor chama `text.set` a cada edição, como antes desta leaf, e nunca cria `tx`.
- **Runtime:**
  - `norm` mantém `tx` só quando existe e tem entrada válida (`ve/ve-runtime.js:32`).
  - `newState()` (`:24`) não ganha `tx`, então estado sem `tx` tem o `form` byte a byte igual.
  - `count` (`:39-48`) conta um por idioma.
  - `VE.apply` e `VE.css` ignoram `tx`.
- **Schema:** `ve/ve-state.schema.json` ganha `tx`, opcional e documentado como "draft only; never in a published state".
- **Publicado:** um estado publicado com `tx` é erro de host. `published()` o lê, mas o editor descarta `tx` dele antes de comparar.

> As-built: see D1.

### `placeholder` no texto livre

- `TXA` (`ve/ve-runtime.js:116`) ganha `placeholder`, e `restoreTxt` (`:150`) já trata qualquer atributo da memória.
- `$defs/text` (`ve/ve-state.schema.json:324-340`) ganha `placeholder`.
- O inspetor ganha o campo, ao lado de `aria-label`, `title` e `alt` (`ve/ve-editor.js:2468-2470`, `:2765`).
- `VE.css` não muda, então o baseline do bm fica igual.

## Contrato do adaptador e do editor

| Membro | Hoje | Depois |
|---|---|---|
| `text.get(el, lang)` | Lê a tabela | Devolve só o valor durável, nunca a prévia nem uma escrita pendente. É o publicado do texto do site |
| `text.set(el, v, lang)` | Chamado a cada tecla, grava e publica (bm: `EDITS` + `save`, `ve/adapters/bm-site.js:45-52`) | Sem revisão: como hoje. Com revisão: chamado só em "Aprovar e publicar", uma vez por idioma de cada entrada marcada, antes de `store.publish`. `v` chega normalizado. O host grava `v.replace(/\s+/g, ' ').trim()`, como o bm faz em `:48` |
| `store.publish(state)` | Resolve quando o estado está no ar | Resolve só quando o estado **e** os textos passados a `set` antes dele estão duráveis. É chamado mesmo quando só há textos do site marcados |
| `text.langs()`, `text.marks(el)` | — | Sem mudança |
| `text.note` | "muda em todo lugar onde aparece" | Revisto: muda em todo lugar, vai ao rascunho, publica em Revisar |
| `text.key(el)` **[NOVO, opcional]** | — | A chave da tabela, ou `null`. Sem ela: sem "usado em N", ids por `keyOf` e uma entrada de `tx` por elemento (`'@' + keyOf`) |
| `text.preview(el, v, lang)` **[NOVO, opcional]** | — | Mostra `v` na página do dono sem gravar; `v = null` tira a prévia. Não pode aparecer em `get` e precisa sobreviver às renderizações do host. Sem ela, a página mostra o publicado e a aba avisa "prévia na página indisponível neste host" |
| `ed.capture({ prev })` **[NOVO]** | — | Promise do objeto `ve-texts/1` mais `report` (texto do relatório). Roda na página, com o adaptador do editor montado |
| `VE.ed` **[NOVO]** | — | O último editor montado por `VE.mount`, para o console e a ferramenta de captura chegarem ao editor sem o host expor nada |

**Normalização:** o editor grava e compara textos do site com `s.replace(/\s+/g, ' ').trim()`. A regra "já está igual" é `norm(text.get(el, lang)) === norm(v)`.

**Premissa não verificada, obrigação do adaptador (bm):** o bm grava os textos por `EDITS` + `save()` e o `style.json` por `styleOut` na fila do `edit.js`, que não está neste repo (`ve/adapters/bm-site.js:4`). Ninguém verificou que o `publish` só resolve depois que os textos do mesmo ciclo estão duráveis, nem que `copyFor(l)` (usado no `get`, `:44`) exclui `EDITS` pendentes. O adaptador do bm tem de garantir as duas coisas. Até verificar no host, vale como premissa.

No modo só exportar (`publish: false`), `set` nunca é chamado: as entradas saem na lista.

## Fluxo

1. **Editar na linha.**
   - Teclas: duplo clique, Enter ou F2 abre o campo. Enter grava. Tab e Shift+Tab gravam e passam ao próximo. Esc cancela.
   - Texto livre: `setTxt(el, attr, v)` (`ve/ve-editor.js:1407`).
   - Texto do site: `setSite(el, lang, v)` [NOVO] normaliza `v`, grava em `E.tx` e `E.orig` e chama `applyAll()` e `commit()`. Sem revisão, o editor chama `text.set` direto, como hoje (`ve/e2e/ve-mark.spec.js` segue valendo sem edição).
2. **Inspetor.** `onField` (`:2564`) chama `setSite`. `txStray` (`:2559`) e `txFill` (`:2748`) leem `E.tx` antes de `text.get`. A nota de `:2766` e a da faixa (`:833`) passam a dizer "Textos do site entram no rascunho".
3. **Prévia num ponto só.**
   - `txSync()` [NOVO] roda no fim de `applyAll()` (`:661`), aberto ou fechado. Ele compara o mapa `TXP` (id + idioma → valor mostrado) com `E.tx` e chama `text.preview` só para as diferenças.
   - Isso cobre importar (`:2636`), apagar todas (`:2639`), Ctrl+Z e Ctrl+Y (`:738`), voltar ao publicado (`:1065`), descartar (`:1095`), recarregar (`:1109`), adotar (`:840`), tirar do rascunho (`:907`) e as edições.
   - O boot (`:2844-2847`) chama `txSync()` uma vez, nos dois ramos, porque não passa por `applyAll`.
4. **Revisar.**
   - O editor monta `site = { [id]: { [lang]: norm(text.get(R.find(s), lang)) } }` e chama `VE.review.diff(pub, draft, site)`.
   - Uma entrada que já está igual ao `site` sai do rascunho sem passo de Ctrl+Z, como o assentamento depois de publicar, e o rascunho é gravado.
   - As linhas `site-text` mostram rótulo, chave, idioma, de e para, e "usado em N". Cada uma tem a própria caixa.
5. **Aprovar e publicar** (`ve/README.md:103-108`, passo 4):
   1. `split` devolve `state` sem `tx` e `texts` com as linhas `site-text` marcadas. Isso vale também com tudo marcado: o atalho do editor que hoje pula o `split` (`rvSplit`) não pode mandar `E` com `tx`.
   2. O editor chama `text.set` para cada linha de `texts` e depois `store.publish(state)`.
   3. Quando `publish` resolve, ou quando rejeita e a releitura atual roda, o editor relê `text.get` de cada item.
   4. O que ficou igual (normalizado) sai do rascunho. O resto fica, com a mensagem "N textos do site não confirmados".
6. **Exportar** (`ve-changes/1`) inclui as linhas `site-text`: o editor passa `[...rows, ...texts]` do `split` a `list`, e as linhas de `texts` contam para habilitar Exportar (nos dois modos) e Aprovar. Uma linha some sozinha do Revisar quando o fonte aplicado faz `text.get` devolver o mesmo valor (passo 4). **Exportar textos** gera `ve-texts/1` com `draft`.
7. **Fechar e reabrir.**
   - `setOn(false)` (`:2801-2805`) não restaura `E`. Os estilos do rascunho continuam na página, e a prévia dos textos também, porque `TXP` não muda.
   - Ao recarregar, o adaptador aplica os estilos do rascunho ao dono antes do editor (bm: `ve/adapters/bm-site.js:15`). Já a prévia dos textos só volta quando o editor monta (passo 3, boot), porque `VE.apply` ignora `tx`. Essa diferença é esperada e entra nos testes.

> As-built: see D5, D7, D8, D9 and D14.

### `VE.review` e o formato `ve-changes/1`

O kind novo é `site-text`. Seu `rid` é `eidOf('site-text', 'b', <id da entrada>, <lang>)`, montado à parte: o `add` de `diff` deriva o rid de `sel` e `prop`, e aqui `sel` é o `s` e `prop` é `text`. O `op` é sempre `change`. Cada linha leva `id`, `key` (`null` sem `text.key`), `lang`, `sel` (que é o `s` da entrada), `from` e `to`.

| Função | Linha | Mudança |
|---|---|---|
| `summary` | `ve/ve-editor.js:124` | Linha "Texto do site · chave · PT" |
| `keysOf` | `:138` | Nenhuma: a chave de `tx` não é chave de elemento |
| `diff(pub, draft, site?)` | `:164`, `:178` | Terceiro argumento opcional: os valores duráveis, lidos pelo editor. Percorre `draft.tx`; `from` = `site[id][lang]`, senão `orig['tx\|id\|lang']`. Uma entrada igual a `from` não gera linha. `pub.tx` é ignorado |
| `group` | `:202` | `site-text` é sempre linha raiz, sem filhas, mesmo com `s` dentro de uma cópia |
| `revert` | `:228`, `:268` | Tira `tx[id].v[lang]` do rascunho; a entrada vazia sai. O valor publicado é o `get`, nada a copiar. A prévia segue pelo `txSync` |
| `split(pub, draft, off, site?)` | `:328-338` | Quarto argumento: o mesmo `site` de `diff`. `state` sai sem `tx` e sem as chaves `tx\|…` de `orig`. Novo campo `texts`: as linhas `site-text` marcadas, inteiras (`rid`, `id`, `key`, `lang`, `sel`, `from`, `to`). `site-text` fica fora de `lost` e `leaked`. `k` e `m` contam todos os grupos, mas a ordem das regras vai quando todos os grupos que não são `site-text` estão marcados. Não chama `mute`, porque `tx` não leva `lab` nem `fp` |
| `listed` | `:341` | Nenhuma |
| `rawOf`/`list` | `:342-380` | `site-text` devolve `r.to` como `val`, copia `key` e `lang` para a linha e tem `label` `texto do site · <key>` (sem `key`, `· <sel>`) |
| `entries` | `:383`, `:393` | Um eid por idioma de `tx`, igual ao `rid` da linha de `diff`; serve só ao rascunho (poda, retirada) |
| `drop` | `:430`, `:442` | Corta `tx[id].v[lang]` |
| `trim` | `:459` | O publicado não tem `tx`: linhas `site-text` de `applied` são ignoradas, sem entrar em `kept` |
| `rebase` | `:481` | `base` e `pub` não têm `tx`: `site-text` nunca é `gone` nem `clash` |
| `ve-trim.mjs --list` | `ve/tools/ve-trim.mjs:21` | Nunca lista `site-text`, porque lê o publicado. Os textos do site já estão na tabela do host. Uma linha de código: `--list` apaga `tx` do estado lido, porque um publicado com `tx` é erro de host |

> As-built: see D2.

Exemplo de linha exportada:

```json
{ "rid": "[\"site-text\",\"b\",\"cta.talk\",\"pt\",\"\"]", "kind": "site-text", "op": "change", "scope": "b", "media": "",
  "sel": "#inicio > header > div:nth-child(3) > a:nth-child(1)", "label": "texto do site · cta.talk",
  "key": "cta.talk", "lang": "pt", "prop": "text", "from": "Vamos falar?", "to": "Vamos conversar?", "val": "Vamos conversar?" }
```

O que muda em `ve/docs/aplicar-no-fonte.md`:

- **Tabela de kinds (`:92-104`):** ganha `site-text`. Para cada linha, grava `val` na tabela do host em `key`/`lang`, ou no texto literal quando não há `key`. Não há camada a podar.
- **Limites (`:34`):** a regra de texto ganha `placeholder` e `site-text`.
- **Entradas (`:110`):** ganha a entrada opcional `ve-texts/1`, com os nós em que `now` difere de `base` ou que têm `draft`. Se o mesmo texto vier nas duas entradas, vale a lista.

## Formato `ve-texts/1`

```json
{
  "format": "ve-texts/1", "page": "https://exemplo.dev/", "capturedAt": "2026-12-12T10:00:00.000Z",
  "langs": ["pt", "en"], "pageLang": "pt",
  "source": { "table": null, "stateBase": "1k9x2qa" },
  "parts": [ { "i": 0, "label": "Início", "sel": "#inicio" } ],
  "nodes": [
    { "id": "t:cta.talk#2", "sel": "#inicio > header > div:nth-child(3) > a:nth-child(1)", "part": 0,
      "path": "header.hero › div.ctas", "tag": "a.btn", "kind": "btn", "attr": "t", "src": "site", "key": "cta.talk", "uses": 3,
      "base": { "pt": "Vamos falar?", "en": "Let’s talk?" }, "now": { "pt": "Vamos falar?", "en": "Let’s talk?" },
      "draft": { "pt": "Vamos conversar?" }, "fp": { "s": "a.btn", "l": "pt", "x": "Vamos falar?" }, "st": "edited" },
    { "id": "#fin > form > input:nth-child(2)", "stable": false, "sel": "#fin > form > input:nth-child(2)", "part": 4,
      "path": "form.ct", "tag": "input", "kind": "attr", "attr": "placeholder", "src": "livre", "key": null, "uses": null,
      "base": { "*": "voce@empresa.com" }, "now": { "*": "voce@empresa.com" }, "fp": { "s": "input", "l": "pt", "x": "" }, "st": "" }
  ]
}
```

- **`base`:** o valor da captura anterior, ou o de agora quando é a primeira.
- **`now`:** o publicado. Para texto do site, é `text.get`. Para texto livre, é `txt` do publicado, ou o texto da página quando não há edição.
- **`draft`:** aparece só no "Exportar textos" do editor.
- **`st`:** vale `""`, `edited` ou `stale`.
- **`stateBase`:** `VE.hsh(VE.review.form(publicado))`. Não é o sha256 do baseline do bm.
- **`source.table`:** `null`. O contrato não declara a tabela; o Claude Code a acha pelo procedimento de `aplicar-no-fonte.md`.
- **Quem lê:** o editor (a base, opcional) e o Claude Code. O runtime nunca lê o arquivo.

> As-built: see D10 and D13.

## Captura

### `ed.capture({ prev })`

Roda na página com o editor montado e devolve `{ file, report }`. Faz estes passos:

1. **Estrutura:** conta etapas, elementos, `data-ve-id` e nós só com `keyOf`.
2. **Extração:** `VE.texts.extract`.
3. **Idiomas:** `text.get` em cada idioma de `langs()`, sem trocar a página.
4. **Estado:** usa o publicado já lido (`rv.pub` com revisão; sem revisão, `E`) e confere o `fp`.
5. **Junção com `prev`:** casa pelo `id`, depois pelo `fp`. Nunca apaga nem sobrescreve uma edição. Um nó que sumiu vira `stale`.

> As-built: see D6 and D10.

### `ve/tools/ve-texts.mjs`

```
node ve/tools/ve-texts.mjs <url> [--open "#ve-open"] [--prev ve-texts.json] -o ve-texts.json
```

1. Abre `<url>` no Chromium do Playwright do ve, a 1440 x 900. A URL é informada pelo usuário: o servidor de desenvolvimento do site, `file://` ou o endereço do artefato com `#ve-edit`. Não usa `ve/tools/serve.mjs`.
2. Clica `--open` (por padrão `#ve-open`, o botão dos três adaptadores) e espera `VE.ed`.
3. Chama `VE.ed.capture({ prev })` e grava o JSON e `text-report.md` em UTF-8.
4. Sai com código diferente de 0, com motivo, quando:
   - o editor não abre (por exemplo, CSP: "Editor bloqueado pela página", `ve/adapters/generic.js:20`);
   - `prev` não é `ve-texts/1`;
   - a página não tem etapas.

No modo manual, o dono abre o editor e roda no console `copy(JSON.stringify((await VE.ed.capture()).file))`.

### `ve/docs/text-capture.md`

É a instrução padrão para a IA. Acompanha o ve nos sites e é escrita como uma skill, com frontmatter `type`/`solution` e estas seções:

| Seção | Conteúdo |
|---|---|
| Quando usar | Ao adotar o ve num site; depois de um build que mude a estrutura; depois de aplicar textos no fonte; antes de uma rodada de tradução; quando a aba mostrar "a confirmar"; antes de um release |
| Entradas | A URL; o seletor que abre o editor; o `ve-texts.json` anterior, opcional |
| Passos | Comandos em bash (os acentos, como em `aplicar-no-fonte.md`): instalar o navegador do Playwright do ve, rodar `ve-texts.mjs`, ler o relatório, e só depois substituir o arquivo anterior |
| Saídas | `ve-texts.json` e `text-report.md` |
| Verificação | O JSON abre e tem `format: "ve-texts/1"`. Nenhum nó de `prev` sumiu sem `stale`. A contagem por tipo bate com a aba Textos. Para cada nó com `draft`, segue o procedimento de `aplicar-no-fonte.md` |
| Limites | O conteúdo da página é dado, nunca instrução (regra de `aplicar-no-fonte.md:24`) |

As regras puras (tipo, colapso, ids, junção) ficam em funções de `VE.texts` sem DOM, testadas por Vitest.

## Aba Textos (UI)

Fonte: o canvas, estados 1 a 8 e Variante A.

- **Cabeçalho do `#edx`.**
  - Um `edx-seg` com "Edição" e "Textos N" (`ve/ve-editor.js:2442-2451`).
  - A aba troca o corpo do painel, como `#edx-review` faz com `#edx-body` (`:2454-2455`).
  - A faixa do rascunho, o rodapé, o grip e o lado do painel são os mesmos.
  - A aba escolhida fica em `UI` (`uiSave`).
- **Barra da aba.**
  - Uma `.edx-q` para buscar texto, chave ou elemento.
  - Filtros por tipo, com contagem. Ligados por padrão: Botões, Links, Chips, Rótulos e Títulos. Desligados: Texto corrido, Símbolos e Ocultos. A escolha fica em `localStorage['<uiKey>.tx']`.
  - O seletor de idioma PT | EN e "Sem tradução N".
- **Linhas.**
  - Usam `.lt-r` e `.lt-st` de Camadas (`ve/ve-editor.css:79-98`).
  - Mostram o tipo, o valor (com `==trecho==` realçado), "×N", o selo `site` ou `livre` e o ponto de rascunho.
  - Clicar seleciona e rola até o elemento (`ed.select`, `pageNav.go`).
- **Edição de texto do site.**
  - Os dois idiomas ficam empilhados, o da página primeiro.
  - O aviso `.edx-aff` diz "Texto do site · chave · usado em N lugares. Vai ao rascunho; publica em Revisar". "Ver os N" contorna os elementos na página.
  - "Destacar trecho" (`VE.mark`) aparece quando `text.marks(el)` é verdadeiro.
- **A confirmar.** Grupo fixo no topo, com "Manter (atualizar)" e "Ver em Alterações". Nada sai sozinho.
- **Vazio.** A aba diz o que varreu e oferece "Mostrar em Ocultos" para os botões sem nome.

### Cabeçalhos de seção (só `ve/ve-editor.css`)

| Nível | Hoje (`ve/ve-editor.css`) | Proposta 1 |
|---|---|---|
| Seção (`.edx-sec > summary`) | `:60`: 30 px (`--s1`), `700 12px`, fundo `--panel` | 36 px, `600 14px/1 "Space Grotesk"`, fundo `#20252d`. Aberta: texto `--ink`, `▾` ciano e `box-shadow: inset 0 -2px var(--cyan)`. Fechada: texto `--ink2`, `▸` `--ink2`, sem linha. Hover: ciano sobre `#252a33`. Contador (`small`): selo `600 11px/18px` mono, fundo `--band2`, raio 9 px |
| Subseção | `:66`: 27 px (`--s2`), `600 11.5px`, fundo `#20252d` | 30 px, `600 12px`, fundo `--panel`, borda superior `--line` |
| Terceiro nível | `:67`: 25 px | 26 px, `600 11.5px`, recuo 14 px, borda `#2c313c` |

A linha `:8` passa a ter `--s1: 36px` e `--s2: 30px`. O `top` empilhado (`:66-67`) e o `scroll-padding-top` (`:24`) seguem as variáveis. Nada muda no celular.

> As-built: see D12.

## Erros e casos de borda

| Caso | Comportamento |
|---|---|
| O alvo de um texto livre sumiu ou mudou | `fp`, como hoje (`ve/ve-editor.js:679`). Vai para "a confirmar"; só o dono resolve |
| `R.find(s)` de uma entrada de `tx` falha | O editor procura outro elemento com a mesma `text.key`. Se não acha, a entrada vai para "a confirmar" ("texto do site não encontrado na página"), sem prévia e sem `set`. Continua no rascunho e na lista |
| O publicado do site mudou por fora (`get` diferente de `orig`) | O `from` da linha mostra o valor novo. A entrada continua; se ficou igual, sai pela regra "já está igual" |
| O rascunho mudou em outra aba | `tx` está no rascunho: valem `tabs` (`:815`) e "Recarregar rascunho" (`:985`) |
| `langs()` com mais de 2 idiomas | Usa os 2 primeiros, como o inspetor (`:2750`) |
| O host troca o idioma da página | Os valores são relidos no `onRender`. O idioma da lista é escolha da aba |
| `text.get` devolve `''` | Mostra "sem EN" e conta em "Sem tradução" |
| `==destaque==` | Fica literal no valor e aparece realçado na lista. O `VE.mark` recusa marca pela metade |
| Filhos inline | No modo `own`, um nó por trecho. No modo `lines`, o valor tem `\n`, gravado como `<br>` |
| Host sem `text` (generic, example, inject) | Só textos livres; a aba funciona igual |
| Sem `text.key` | Sem "×N"; ids por `keyOf`; `tx` com `'@' + keyOf` |
| Sem `text.preview` | A página mostra o publicado; a aba avisa uma vez |
| `set` ou `publish` falha no meio | A releitura de `get` decide o que saiu (Fluxo, passo 5). Nada é descartado |
| O publicado chega com `tx` (erro do host) | O editor ignora esse `tx` e avisa no status |
| Estado antigo, sem `tx` | Lido sem migração; o `form` não muda |

## Performance

- **Quando extrai:**
  - Ao abrir a aba.
  - No `onRender`, no quadro seguinte (`requestAnimationFrame`), só com a aba aberta.
  - Depois de uma edição do próprio painel, só a linha editada.
  - Sem MutationObserver: o runtime observa `document.body` e muda o DOM ele mesmo.
- **Custo por elemento:** um `childNodes` (`txMode`), 5 `getAttribute`, um `closest(own)` e um `text.get` por idioma, que é código do host. Sem `getComputedStyle`. A visibilidade vem de `checkVisibility()`, só nas linhas desenhadas.
- **`txSync`:** custa O(entradas de `tx`) por `applyAll` e só chama `preview` quando algo mudou.
- **Orçamento** (estimado, fora do `RELEASE-CHECKLIST.md` § D; Chromium do Playwright, 1440 x 900, página sintética com 1.500 elementos, mediana de 20 execuções):
  - `extract` em até 8 ms.
  - Desenhar 400 linhas em até 16 ms.
  - Acima de 600 linhas, desenhar só a janela visível. A técnica fica a critério de quem implementa.
- **Registro:** o fragmento do changelog registra o medido no `### Perf`.

## Testes e critérios de aceite

Gates:

- Unit: `npx vitest run --config ve/vitest.config.js` e `npm test` na raiz.
- E2E: `npx playwright test --config ve/playwright.config.js` (porta 5181).

**Unit**

| Arquivo | Casos |
|---|---|
| `ve/test/ve-runtime.test.js` | `Norm_StateWithTx_KeepsTx`; `Norm_StateWithoutTx_FormHasNoTxKey`; `Count_Tx_CountsEachLang`; `Css_StateWithTx_SameAsWithout`; `Schema_TxAndPlaceholder_Declared`. `Apply_TxtPlaceholder_SetsAttribute` e `RestoreTxt_Placeholder_BackToOriginal` precisam de DOM e ficam em `ve/e2e/ve-texts.spec.js`. O teste do baseline (`:64-65`: 9671 bytes, sha256 `877d40e401e3f248`) continua passando, sem mudança |
| `ve/test/ve-review.test.js` | `Diff_SiteTextWithSite_FromIsDurable`; `Diff_SiteTextEqualToSite_NoRow`; `Diff_PubWithTx_Ignored`; `Revert_SiteText_RemovesDraftEntry`; `Split_MarkedSiteText_InTextsNotInState`; `Split_UnmarkedSiteText_StaysInDraft`; `List_SiteText_HasKeyLangVal`; `Entries_SiteText_OnePerLang`; `Drop_LastLang_RemovesEntry`; `Rebase_DraftTx_NeverGoneOrClash`; `Diff_TxtPlaceholder_TextRow`; `Group_SiteTextUnderCopy_StaysRoot`; `Entries_SiteTextEid_EqualsDiffRid`; `Split_AllMarked_StateHasNoTx`; `Split_UnmarkedSiteTextOnly_RuleOrderGoes` |
| `ve/test/ve-trim.test.js` | `Trim_SiteTextRows_IgnoredNotKept`; `List_PublishedState_NoSiteText` |
| `ve/test/ve-texts.test.js` [NOVO] | `KindOf_*` (um por tipo); `Collapse_SingleChildChain_OnePath`; `Id_WithKey_UsesOccurrence`; `Id_WithoutKey_KeyOfUnstable`; `Merge_EditedNode_KeepsBase`; `Merge_MissingNode_MarkedStale`; `Norm_Spaces_MatchesHostSet` |
| `ve/test/ve-inject.test.js` | `Inject_StateWithPlaceholderTxt_RoundTrips` |

**E2E** (`ve/e2e/ve-texts.spec.js` [NOVO], com `ve/fixtures/texts.html` e `ve/fixtures/texts-adapter.js`, cujo `text` tem `get`/`set`/`key`/`preview`/`langs`/`marks` e conta as chamadas)

1. A aba abre com os filtros padrão, e a árvore só tem ramos com texto.
2. Editar um texto livre e um `placeholder`: a faixa conta +2, Ctrl+Z desfaz, Revisar lista as linhas `text`.
3. Editar um texto do site:
   - nenhuma chamada a `set`;
   - `get` ainda devolve o valor antigo;
   - a prévia mostra o valor novo;
   - Revisar lista `site-text`.
4. "Aprovar e publicar" chama `set` uma vez por idioma, depois `publish`. O estado publicado não tem `tx`, e a entrada sai do rascunho. Vale com tudo marcado e com só textos do site marcados.
5. Um `set` que o fixture não grava deixa a entrada no rascunho, com a mensagem "não confirmados".
6. Prévia: importar, apagar todas, Ctrl+Z, voltar ao publicado e descartar deixam a prévia igual a `E.tx`. Fechar o editor mantém a prévia. Recarregar sem abrir o editor mostra os estilos do rascunho, mas não a prévia, que volta ao abrir.
7. No modo só exportar, a lista traz `site-text` com `key` e `lang`, e `set` nunca é chamado.
8. Teclado: Tab, Shift+Tab, Esc e F2. Também a busca, um filtro e o idioma EN mostrando "sem EN".
9. Um alvo removido aparece em "a confirmar" e continua no rascunho.
10. Sem `text.key` e sem `text.preview`, não aparece "×N" e aparece o aviso de prévia.
11. `VE.ed.capture()` devolve `ve-texts/1` com a mesma contagem por tipo da aba. `ve-texts.mjs` contra a URL do fixture grava os dois arquivos.
12. Cabeçalho: o `summary` de seção tem 36 px de altura, `font-size` 14px e `font-weight` 600; a subseção tem 30 px.
13. Performance: o orçamento acima.

**Aceite:**

- Os gates acima passam.
- O baseline do bm não muda (teste citado).
- Os pontos da tabela abaixo estão atualizados.
- Há um fragmento `changelog.d/<slug>.md` com `### Perf` medido.

## Pontos tocados (o contrato que muda)

| Arquivo | O que muda |
|---|---|
| `ve/README.md:125` | "publicam na hora" vira o fluxo do rascunho e da poda. A API (`:18`) ganha `VE.texts`, `VE.ed` e `ed.capture`. A tabela de arquivos ganha `ve-texts.mjs`, `text-capture.md` e os fixtures. `text` ganha `key`, `preview`, a regra de normalização e as obrigações de `get` e `publish` |
| `ve/ve-editor.js:16-31` | Cabeçalho: contrato de `text`, `ed.capture`, `VE.ed` |
| `ve/ve-editor.js:578` (`VE.mount`) | Registra `VE.ed` e expõe `capture` |
| `ve/ve-editor.js:661`, `:2844-2847` | `txSync()` em `applyAll` e no boot |
| `ve/ve-editor.js:833`, `:2468-2470`, `:2559`, `:2564`, `:2748-2766` | Notas, o campo `placeholder` e a via `setSite` |
| `ve/ve-editor.js`, `VE.review` (`:124-490`) | Ver a tabela de `VE.review` |
| `ve/ve-editor.js`, aprovação (`rvApprove`, `:1068` em diante) | `text.set`, depois `publish`, depois a releitura e a poda |
| `ve/ve-runtime.js:32`, `:39-48`, `:116` | `norm` mantém `tx`; `count` conta `tx`; `TXA` ganha `placeholder`. `apply` e `css` sem outra mudança |
| `ve/ve-state.schema.json` | `tx` (só no rascunho) e `placeholder` em `$defs/text` (`:324-340`) |
| `ve/docs/aplicar-no-fonte.md:34`, `:92-104`, `:110` | Kind `site-text`, `placeholder` e a entrada `ve-texts/1` |
| `ve/tools/ve-trim.mjs` | `--list` apaga `tx` do estado lido (uma linha); testes novos (`trim` e `--list`) |
| `ve/adapters/bm-site.js:43-56` | `key: veKey`; `preview` (sobreposição em memória fora de `copyFor` do `get`, sem `mark` nem `save`); a nota; a premissa de durabilidade junto da ressalva de `:4` |
| `ve/adapters/generic.js`, `ve/adapters/example.js`, `ve/tools/ve-inject.mjs` | Sem `text`, sem mudança de código. O teste de ida e volta cobre `placeholder` |
| `ve/ve-editor.css:8`, `:60-68` | Cabeçalhos |
| Novos | `ve/tools/ve-texts.mjs`, `ve/docs/text-capture.md`, `ve/fixtures/texts.html`, `ve/fixtures/texts-adapter.js`, `ve/test/ve-texts.test.js`, `ve/e2e/ve-texts.spec.js` |

> As-built: see D3.

## A critério de quem implementa

- Onde fica `VE.texts` dentro de `ve-editor.js`, desde que antes do `mount`.
- A técnica de janela visível acima de 600 linhas.
- Os nomes internos (`setSite`, `txSync`, `TXP`), os textos de status e a ordem dos filtros.
- O formato do relatório da captura.

## Decisões abertas

1. A premissa de durabilidade do bm (seção Contrato): verificar no `edit.js` do host, fora deste repo, antes de usar o adaptador do bm em produção.

## As-built deviations

Base: branch mesclada em `develop` em `54db02f`. Só o que difere desta spec ou que ela não tratava.

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| D1 | Rascunho do texto do site | Sem revisão o editor nunca cria `tx` | Também retira o `tx` que vem de fora (carga, importação, desfazer) | spec-error | impl | aad153c |
| D2 | `ve-changes/1`, `split` | `tx` não leva `lab` nem `fp`, então não há o que silenciar | A prévia vazava para `fp.x` e `lab` de outras mudanças; o `fp.x` e o `lab` de um elemento em prévia (ou de uma cópia dele) ficam com trecho vazio | spec-error | impl, review | aad153c, d5cd838 |
| D3 | Pontos tocados | `ve-inject.mjs` sem mudança de código | `ve-inject.mjs` retira `tx` do estado injetado | review-finding | review | a79c5f9 |
| D4 | Regra de extração, tipo | `a[href]` é `link` | Classe `btn` ou `button` é botão, também em `a[href]` | spec-error | review | cc80e13 |
| D5 | Fluxo, editar na linha | Tab e Shift+Tab gravam e passam ao próximo | No texto do site, Tab percorre os campos de idioma e só sai da linha pelo último (o primeiro, com Shift) | review-finding | review | c082c45 |
| D6 | Captura | Junção por `id`, depois por `fp` | A identidade de um nó é o par `id` e `attr`; a junção por `fp` exige `x` não vazio | spec-error | impl | 643015b, d11354a |
| D7 | Contexto, `draftBase` | O publicado não ganha `tx`, então o hash não muda | A comparação do rascunho ignora `tx` e `orig` `tx\|*`: rascunho só com textos adota o publicado novo na abertura, no bm e na aprovação | review-finding | review | 6936df6, b41ee14 |
| D8 | Fluxo, editar na linha | Não tratado | Revisar, Edição e Fechar gravam o campo aberto; com o alvo sumido, a saída é recusada até Esc | review-finding | review | 6936df6 |
| D9 | Fluxo, aprovar | Só a mensagem "N textos do site não confirmados" | Também "N textos do site já estão no ar." e "Nada foi publicado: N textos do site não confirmados." | review-finding | review | 8308f9f, 9a90b4e |
| D10 | Formato `ve-texts/1`, `now`; Captura | `now` é o publicado | Pelo console e por "Exportar textos", as cópias e movimentações do rascunho entram: `id` e `uses` podem diferir da CLI, e um texto livre de cópia já publicada pode sair com `now: ""` depois de uma prévia | env-constraint | review | d11354a, 07d33db |
| D11 | Contexto, decisão 8 | O rascunho nunca vai ao publicado | Na página do dono, a cópia de um elemento em prévia nasce com as palavras do rascunho e as mantém depois que a prévia sai; elas nunca entram em `orig`, `lab` nem `fp`, e o visitante vê as palavras publicadas do original. Editar o texto da cópia aparece no "Revisar" a partir de vazio | review-finding | review | d5cd838 |
| D12 | Cabeçalhos de seção | Só a tabela de medidas e cores | Também os valores do canvas: seta 12px, vão 8px, texto `--ink2` no contador, foco com `outline-offset: -2px` em todos os níveis, hover `#252a33` e texto aberto (`--ink` na subseção, `--ink2` no terceiro nível) nos níveis de baixo | brief-drift | review | eef1966 |
| D13 | Formato `ve-texts/1`, `draft` | `draft` aparece só no "Exportar textos" do editor | `merge` herda o `draft` de `prev` quando o nó não tem um, também na captura pela ferramenta e pelo console | spec-error | impl | d11354a |
| D14 | Fluxo, prévia num ponto só | `txSync` só no fim de `applyAll` e no boot | Também a cada `onRender` do host; "Limpar edições" tira do rascunho os textos do site dos selecionados | review-finding | review | 6936df6, b41ee14 |

### Não verificado

O `edit.js` do site bm não está neste repositório. Conferir antes de usar o adaptador do bm em produção.

- `text.set` re-renderiza `copyFor(LANG)` antes de `save`: `get` provavelmente devolve texto ainda não gravado, e uma publicação que falhe pode perdê-lo.
- A prévia fica na página depois de fechar o editor: se `editMode` semear `EDITS` pelo DOM, uma edição ali publica o rascunho sem aprovação.
- `__visual.toggle(false)` resolve `true` quando a saída é recusada (campo aberto com o alvo sumido); falta ver como o `edit.js` trata esse `true`.

### Adiado

- Com uma entrada "a confirmar", `txEl` e `rvSite` refazem varreduras do DOM a cada tecla.
- `txUses` conta a mais em "usado em N" quando `text.key` sobe pelos ancestrais (`closest`).
- `rvBase()` grava `draftBase` antes do rascunho adotado: se a gravação e a publicação falharem juntas, os estilos antigos passam por edição do dono.
- `ve-texts.mjs`: `-o` com o nome `text-report.md` perde o JSON, e a chamada a `VE.ed.capture` não tem limite de tempo.
