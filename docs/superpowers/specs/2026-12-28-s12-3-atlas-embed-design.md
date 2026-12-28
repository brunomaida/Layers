---
title: "S12.3 — Layers embutido no Atlas: design"
type: spec
solution: Layers
status: draft
created: 2026-12-28
---

# S12.3 · Layers embutido no Atlas (design)

Com `?embed=atlas`, o Layers abre dentro do Atlas sem a barra superior, conversa com ele por `postMessage` e entrega as mudanças como texto. Implementa o [pedido de 19/10](../../text-specs/2026-10-19-atlas-embed-mode.md) com as regras de C3 da [spec geral da S12](2026-12-25-s12-light-table-redesign-design.md#c3--chave-da-tela-s124--5-6-7-10-11-12). Sem o parâmetro, nada muda.

## Contexto

- O lado do Atlas já está publicado (0.1.0). Ele abre `http://localhost:5180/?project=<pasta>&embed=atlas&panels=collapsed` num iframe e espera as mensagens desta spec. O contrato abaixo segue o código dele; nada muda lá.
- O Atlas remove o iframe sem perguntar, no Esc e ao receber um text-spec. Por isso os ajustes precisam sobreviver à remoção.
- Esta folha usa a tela atual. A tela nova é a S12.4, que herda tudo o que está marcado como **comum**.

### Medido em 2026-12-28

Chromium 159, página de teste em `:5190` com os atributos reais do iframe do Atlas (`sandbox="allow-scripts allow-same-origin allow-forms allow-modals"`, `allow="clipboard-write"`, `referrerpolicy="no-referrer"`).

| Pergunta | Resultado |
|---|---|
| `sessionStorage` sobrevive à remoção do iframe? | Sim, e também ao F5 do Atlas, nas duas origens |
| `localStorage` do Layers é visível no iframe? | Atlas em `localhost:5190`: sim. Em `127.0.0.1:5190`: não, o navegador particiona |
| O Layers sabe quem o embute? | `location.ancestorOrigins[0]` traz a origem exata; `document.referrer` vem vazio |
| O seletor de pasta abre? | Não: `SecurityError`, "Cross origin sub frames aren't allowed to show a file picker" |
| Copiar funciona com um clique? | Sim, pela API e por `execCommand` |
| `pagehide` roda quando o iframe é removido? | Sim, e a gravação feita nele persiste |
| `beforeunload` avisa? | Só no F5 do Atlas, quando nada se perde. Na remoção do iframe, não roda |

## Approaches

| Abordagem | Troca | Veredito |
|---|---|---|
| **A. Mesma barra em dois formatos.** O cabeçalho atual vira o canto; armazenamento e ponte são módulos do core | Uma só cópia do popover Aparência; o template ganha condições | **Escolhida** |
| B. Barra separada para o modo embutido | Template atual intacto, mas cerca de 20 linhas do popover duplicadas, que divergem | Descartada |
| C. Esconder a barra por CSS injetado | Menor diff, mas projetos e atalhos continuam focáveis pelo teclado, e o CSS inline do app não tem classes | Descartada |

## Design: Architecture & Flows

```
 Atlas  http://127.0.0.1:5190 | http://localhost:5190
 ┌───────────────────────────────────────────────────────────────┐
 │ iframe  http://localhost:5180/?project=…&embed=atlas&panels=… │
 │ ┌───────────────────────────────────────────────────────────┐ │
 │ │ index.html                                                │ │
 │ │  EMBED ◀── LayersCore.embedMode            [NOVO] comum   │ │
 │ │  LS_STORE, SS_STORE ◀── LayersCore.embedStore ──▶ sessionStorage
 │ │                                             layers/embed/v1/*
 │ │  canto ⚙ ↩ 💾 e diálogo em texto   [NOVO] só tela atual   │ │
 │ │  ponte ◀── embedTargets, embedPhases       [NOVO] comum   │ │
 │ └──────┬──────────────────────────────────────▲─────────────┘ │
 └────────┼──────────────────────────────────────┼───────────────┘
          │ ready · state · exit · textspec      │ phases
          ▼                                      │
        web/src/layers-bridge.js (existe, não muda)
```

### Quando o modo vale (comum)

- Embutido = `embed=atlas` **e** a página está num iframe. Numa aba própria o parâmetro é ignorado: sem a barra, não haveria como trocar de projeto.
- `panels=collapsed` só vale embutido. Os dois painéis começam recolhidos a cada carga, seja qual for a preferência salva; abrir funciona como hoje.
- O modo é lido uma vez, na carga.

### Armazenamento (comum)

- Embutido, `LS_STORE` e `SS_STORE` passam a ser um só adaptador sobre `sessionStorage`. Ele troca o prefixo `layers/v1/` por `layers/embed/v1/`. Chave sem esse prefixo lê `null` e não grava.
- Na primeira carga da aba, o adaptador copia `layers/v1/ui` do `localStorage`, se for legível, e grava o próprio `meta`. Só a aparência e a disposição são herdadas: nem projetos, nem sessão, nem ajustes pendentes. Com o Atlas em `127.0.0.1` a cópia não existe e valem os padrões.
- Nada é escrito em `layers/v1/*`, nem a sonda `layers/v1/probe`.
- Sem `sessionStorage`, usa a memória, como hoje.
- `layers:exit` e `layers:textspec` só saem depois de gravar o que está no atraso de 400 ms. Se o Atlas remove o iframe por conta própria, o `pagehide` que já existe grava.
- Os limites de `pending` continuam: 200 ajustes e 200 solicitações por layout, e descarte se o arquivo mudou no disco.
- **Se algo não pôde ser guardado** (acima do limite, armazenamento cheio, ou fonte não lida na carga), Esc não envia `layers:exit`. Aparece o aviso "Há mudanças que não puderam ser guardadas. Use Salvar › Copiar texto; o Esc da barra do Atlas sai mesmo assim.". O text-spec sai assim mesmo: o texto leva tudo.

### Ponte (comum)

Envelope `{ t, ...campos }`. O destino é sempre uma origem exata, nunca `*`.

| Mensagem | Sentido | Campos | Quando |
|---|---|---|---|
| `layers:ready` | sai | — | Uma vez por carga da página, quando há algo para ver: planos na tela, erro na tela ou nenhum projeto |
| `layers:state` | sai | `adj`, `req` (inteiros ≥ 0) | Logo depois de `ready` e, com 150 ms de atraso, quando um dos números muda |
| `layers:exit` | sai | — | Esc sem nada para fechar ou desmarcar (§ Esc) |
| `layers:textspec` | sai | `phase`, `title`, `text` | Botão "Criar text-spec…" |
| `layers:phases` | entra | `phases: [{ id, title }]` | A cada envio do Atlas; substitui a lista anterior |

- **Destino:** se `ancestorOrigins` existe, só `ancestorOrigins[0]`, e apenas se for uma das duas origens do Atlas; com outra origem, nada sai. Sem `ancestorOrigins`, ou com o valor mascarado `"null"`, a mensagem vai às duas origens exatas, e o navegador entrega só à que for a do pai.
- **Entrada:** exige `event.origin` numa das duas origens **e** `event.source === window.parent`. O resto é ignorado em silêncio.
- **Fases:** a lista é refeita só com textos validados. `id` segue `^(?:[A-Z]{1,4}|[A-Z][a-z]{1,2})\d+(?:\.\d+[a-z]?)?$`, o `ROW_ID` do Atlas; título em uma linha, sem caractere de controle, cortado em 120; até 64 itens; id repetido sai. Item inválido sai sozinho. Se `phases` não é lista, a mensagem é ignorada.
- `ready` também sai com erro na tela porque o Atlas, sem ele, cobre o Layers com "não respondeu" depois de 8 s e esconde o motivo.
- `adj` conta os ajustes do layout ativo e os guardados dos outros, como o número do Salvar hoje. `req` conta as solicitações de todos os layouts.
- **Fora da regra:** `support.js`, gerado, já manda `__dc_booted` e `__dc_design_mode` ao pai com `*`. O conteúdo é só o nome do componente e os metadados das props de desenvolvimento, sem dado do projeto; o Atlas descarta. Ele também ouve `__dc_theme` e `__dc_probe` de qualquer origem; o efeito é só a cor de fundo do modo canvas, que o app não usa. O critério "nenhuma mensagem para outra origem" vale para `layers:*`.

### Esc (comum)

A ordem é a de hoje, em `escape()`: menu de contexto, Atalhos, pergunta de alcance, diff, cobertura, diálogo, lista aberta, menu, espalhar, isolar, solo. Se nada disso está aberto e há seleção (`selId` diferente de `'0'` ou `active` diferente de 0), Esc desmarca. Só quando nem isso há, sai `layers:exit`. A repetição da tecla presa não envia.

### Mockup: canto e diálogo

```
 stage                                                       rail
┌──────────────────────────────────────────────────────────┬────┐
│   .chart-toolbar·L3 ▧ ↔ ◎ ▶        ⚙   ↩²  [💾 2]        │ «  │  <-- NOVO (36 px)
│ ┌──┐                    ┌──────────────────────────────┐ │ P  │
│ │» │                    │ SALVAR 2 ajustes · 1 so…   × │ │ R  │  <-- NOVO (432 px)
│ │2 │                    │ TEXTO A GRAVAR               │ │ O  │
│ │Á │                    │ ┌──────────────────────────┐ │ │ P  │
│ │R │                    │ │ ## Mudanças no editor    │ │ │    │
│ │V │                    │ │ - .chips · border-radius…│ │ │    │
│ │O │                    │ └──────────────────────────┘ │ │    │
│ │R │                    │ ARQUIVO                      │ │    │
│ │E │                    │ [Nome livre][text-spec·fase] │ │    │
│ └──┘                    │ FASE [S13 · Radar         ▾] │ │    │
│                         │ docs/text-specs/…            │ │    │
│                         │ [⧉ Copiar texto]             │ │    │
│                         │ [Aplicar…] [Criar text-spec…]│ │    │
│                         └──────────────────────────────┘ │    │
└──────────────────────────────────────────────────────────┴────┘
```

Fonte visual: board `Layers.dc.html` do Atlas, já aprovado (pedido de 19/10). Cores e fontes são as variáveis de hoje.

### Canto (só tela atual)

- A linha de 36 px sai do grid e o palco sobe. Somem projetos, contagens, a marca LAYERS e o ícone Atalhos; a tecla `?` continua.
- ⚙, ↩ e 💾 ficam na linha do dock, 12 px à esquerda do painel direito, e o acompanham quando ele abre.
- ↩ tem um selo cinza com os ajustes do **layout ativo**, os que ele desfaz. Em 0: sem selo, esmaecido e desabilitado.
- 💾 tem um selo âmbar com `adj`. Em 0: sem selo. Acima de 99, os selos mostram `99+`; o canto tem largura fixa e não cresce com o tamanho da fonte.
- O dock nunca passa por baixo do canto. A largura reservada para o canto entra nas duas contas: centrado enquanto houver 420 px, deslocado para a esquerda abaixo disso. Quando o dock quebra em duas linhas, como já faz hoje, o canto fica na primeira.
- O popover Aparência abre sob o canto, com a mesma borda direita, e acompanha o painel. Hoje ele usa a posição fixa `31px`/`12px`, que fora do modo embutido não muda. O canto não fica dentro do dock, que tem `transform`.
- Dois textos mudam no modo embutido, para não citar menus que sumiram:

| Hoje | Embutido |
|---|---|
| Aviso de somente leitura (`readOnlyBlock`), usado também por "Exportar versões completas…" | "Somente leitura dentro do Atlas. Abra pela Nova aba ↗ e conecte a pasta para gravar." |
| Tela sem projeto ("Abra Projetos recentes…") | "O Atlas não informou um projeto. Abra o Layers a partir de um projeto do Atlas ou use a Nova aba ↗." |

### Diálogo Salvar em texto (só tela atual)

Abre pelo 💾 e por Ajustes › Ações › Aplicar nos arquivos…. Sem ajuste e sem solicitação, não abre, e um aviso diz "Nada para salvar ainda.". Fica sob o canto, sem escurecer o palco; Esc, × ou 💾 de novo fecham, e Esc fecha também com o foco no nome ou na fase. O texto acompanha as mudanças feitas com ele aberto. As outras teclas de atalho ficam bloqueadas, como nos diálogos de hoje.

O título conta `2 ajustes · 1 solicitação`; a parte em 0 some.

**Texto**, montado por uma função pura:

```
Layers · Wave · 2026-10-19

## Mudanças no editor

- .chips · border-radius: 3px → 999px
  src/ui/chart.css › .chips · L88
- .card ×3 · padding: 4px → 8px
  src/ui/card.css › .card · L12 · layout: mobile

## Solicitações manuais

- .chart-toolbar: centralizar os chips na vertical
  main > .chart-toolbar · alvo a confirmar
```

- Seção vazia não aparece. `×n` só com mais de um elemento; `layout:` só com mais de um layout.
- A primeira linha não é título: o Atlas recusa `# ` num text-spec. O mock mostrava `# Layers · …`.
- Toda quebra (`\r\n`, `\r` sozinho, U+2028, U+2029) vira `\n` primeiro. Texto do usuário com várias linhas continua com 4 espaços, para não abrir título nem bloco de código. Os outros campos ficam numa linha. Caracteres de controle, fora tab e quebra de linha, viram espaço.
- Ajustes guardados de outros layouts entram pelo que foi gravado, sem reabrir o layout. O `layout:` os identifica; se o arquivo deles mudou no disco, só abrir o layout revela.

**Destino e botões:**

| Destino | Campos | Botões |
|---|---|---|
| Nome livre | nome sugerido `<projeto>-ajustes-layers.md` | Copiar texto; Aplicar e Gravar desabilitados |
| text-spec · fase ativa | fase, da lista do Atlas; caminho previsto | Copiar texto; Aplicar desabilitado; **Criar text-spec…** |

- Com fases, abre em text-spec, o único destino que grava algo, com a primeira fase escolhida. Sem fases, abre em Nome livre, com o outro segmento desabilitado e a dica "O Atlas não informou fases ativas.".
- Se a fase escolhida some de uma lista nova, volta para a primeira; se não resta nenhuma, para Nome livre.
- Título enviado: `Ajustes Layers: <projeto>`, em uma linha, até 60 unidades UTF-16 (a medida do Atlas), sem partir um emoji.
- O caminho aparece como `docs/text-specs/<data>-<fase>-‹n›-ajustes-layers-<projeto>.md`, pela mesma regra de nome do Atlas (`normTitle`), com a nota "o Atlas define o número".
- Acima de 32 KiB em UTF-8, "Criar text-spec…" fica desabilitado com a dica "Texto acima de 32 KiB: use Copiar texto.". Nada é cortado.
- Se a mensagem não passa nos limites do Atlas, nada é enviado e o aviso diz "O Atlas não aceitaria este texto. Use Copiar texto.". Copiar confirma com "Texto copiado.".
- Enviar não limpa os ajustes. O Atlas fecha o Layers e abre o formulário preenchido.
- `Aplicar nos arquivos…` e `Gravar` ficam **sempre** desabilitados no modo embutido, não só com `?project=`: o navegador bloqueia o seletor de pasta.

Dicas fixas:

- Nome livre: "somente leitura (?project=) · Aplicar e Gravar pela Nova aba ↗, onde a pasta conectada grava"
- text-spec: "via painel de requisição do Atlas (create-only): o formulário abre preenchido; nada é gravado sem Criar"
- Sempre: "Os ajustes ficam só nesta aba do Atlas: fechar a aba os descarta."

Fora do diálogo, com `adj` + `req` maior que 0, o `title` do 💾 traz a mesma frase, e o selo indica a pendência. Os dois juntos são o aviso que C3 pede.

## Verificação

| Critério | Prova |
|---|---|
| Sem o parâmetro, DOM idêntico | `outerHTML` da raiz, do cabeçalho e do dock gravado de `develop` antes da mudança e comparado, sem os números que o runtime dá aos elementos (`data-dc-tpl`, `scp…`); o mesmo com `?embed=atlas` numa aba própria |
| Embutido não grava em `layers/v1/*` | E2E nas duas origens (só em `localhost:5190` o armazenamento é compartilhado): gancho instalado antes dos scripts registra `setItem`/`removeItem` do `localStorage` em carga, edição, painéis e aparência; nenhuma chamada, e o conteúdo é igual antes e depois |
| Ajuste sobrevive | E2E: editar, remover o iframe na hora, montar de novo: ajuste de volta |
| Só o Atlas recebe e é ouvido | Unit das regras; E2E com um pai em outra porta: nenhum `layers:*` chega e as fases dele são ignoradas |
| `ready` em sucesso, erro e sem projeto | E2E nos três casos |
| Esc | E2E: fecha o diálogo, também com foco na fase e no nome; depois desmarca; depois sai; tecla presa não sai; com 201 ajustes, avisa e não sai |
| Contagens | E2E: `layers:state` com ajuste em outro layout, um só envio por rajada, `adj` 0 depois de Cancelar |
| Canto e dock | E2E: retângulos do canto, do dock e do painel não se cruzam, com painéis recolhidos e abertos, em 1440 e 1024 |
| Limites do diálogo | E2E: acima de 32 KiB o botão desabilita e Copiar leva tudo; sem mudança, "Nada para salvar ainda." |
| Copiar e Criar text-spec | E2E com clique real; a mensagem passa por cópias de `parseIn`, `mdToSections` e `scanBody` do Atlas, com pedidos hostis (`# x`, crases, `\r` sozinho, U+2028) |
| Iframe permitido | Teste do servidor: `/` sem `X-Frame-Options` nem `frame-ancestors` |
| Nenhuma requisição externa | E2E: todas as do iframe em `localhost:5180` |
| Visual | Capturas em 1440 × 845 e 1024 × 700: painéis recolhidos e abertos, diálogo nos dois destinos |

O E2E sobe uma página de teste em `:5190` com um servidor `http` do Node, porque o Chromium bloqueia uma página simulada por `page.route` que abre `localhost`. Ele também religa o particionamento, que o Playwright desliga por padrão. Se a porta estiver ocupada (Atlas aberto), o teste para dizendo isso.

## Limites aceitos

- Esc com o foco num campo ou controle deslizante não sai, como hoje.
- Ajuste feito embutido não aparece na Nova aba ↗: o texto é o transporte.
- A aparência muda por aba do Atlas e não volta para o Layers comum.
- Fechar a aba com ajustes não pergunta nada. `beforeunload` só apareceria no F5, quando nada se perde.
- Recusa do Atlas a um text-spec é silenciosa; os limites da mensagem daqui são os dele, para que não aconteça.
- Um texto perto de 32 KiB abre o formulário e pode ser criado, mas o rascunho automático do Atlas não o guarda (64 KiB por arquivo, com o texto em dobro). Os ajustes continuam no Layers.
- Projeto que leva mais de 8 s mostra "não respondeu" até o `ready` chegar; o Atlas aceita o atraso.

## Decisões

| Tema | Decisão | Origem |
|---|---|---|
| Onde ficam os ajustes | `sessionStorage` próprio. O mock citava `layers/v1/pending`; C3 é posterior e vale | C3 |
| Canto e diálogo | Do mock aprovado, com três desvios: primeira linha sem `# `, a dica da aba e o ↩ contando só o layout ativo, que é o que ele desfaz | Mock; contrato do Atlas |
| Param numa aba própria | Ignorado | Esta spec |
| `ready` | O pedido dizia "palco montado"; sai também com erro ou sem projeto. Uma exceção não tratada não envia, e o Atlas avisa | Esta spec |
| Aviso de pendência | Selo e `title` do 💾, mais a dica do diálogo | Leitura de C3 |
| Destino inicial | text-spec quando há fases | Esta spec |
| `support.js` | Não muda; exceção registrada na ADR | `CLAUDE.md` |

Fora do escopo: mudanças no Atlas, `layers:request`/`apply`/`applied` (S12.7), gravação em disco embutida, tela nova (S12.4), `ve/`.

## Para quem implementa

- ADR nova: protocolo, origens, armazenamento e a exceção do `support.js`.
- `CLAUDE.md`: exceção ao visual congelado para `?embed=atlas`, como a ADR de 2026-12-25 pede. ARCHITECTURE, TOPOLOGY § Fronteiras e RELEASE-CHECKLIST.
- Rótulos, dicas e nomes citados aqui são exatos. Nomes internos são do plano.
