---
title: "layers-ve"
type: readme
solution: Layers
---

# layers-ve

Editor visual embutível. Uma página carrega o **runtime**, que aplica as edições salvas para todos os visitantes. O dono carrega também o **editor** sob demanda e edita a página ao vivo. Ele vê as camadas por parte, um inspetor só com o que está definido, controles na própria página e uma vista 3D explodida, e salva tudo num estado JSON.

Origem: o editor do site bm (artefato "Bruno Maida", v1), em 05/12/2026. Comparação com o app Layers em [docs/comparacao-layers-ve.md](docs/comparacao-layers-ve.md).

## Arquivos

| Caminho | Papel |
|---|---|
| `ve-runtime.js` | `VE.apply`, `VE.css`, `VE.around`, `VE.norm`, `VE.count`, `VE.isCp`, `VE.cpKey`. Sem UI, sem dependência. Carrega no `<body>`. |
| `ve-editor.js`, `ve-editor.css` | `VE.mount(adapter)` → `ed.toggle()`, `ed.select(el)`, `ed.json()`, `ed.css()`… e `VE.review` (diff, group, revert, nextId, form, summary, keysOf, split, list, listed, entries, drop, trim, rebase), puro, e `VE.keys` (`BIND`, `resolve`, `hint`), puro, e `VE.mark(value, start, end)`, puro. `ed.capture({ prev })` → Promise de `{ file, report }` ([`ve-texts/1`](docs/text-capture.md)); `VE.ed` é o último editor montado; `VE.texts` (norm, kindOf, fold, ids, merge, puros; extract lê o DOM). Só para o dono. |
| `ve-state.schema.json` | Estado v4 (lê v2 e v3). |
| `adapters/example.js` | Adaptador mínimo comentado: publicado e rascunho em `localStorage`, dono por `?owner`, editor carregado no primeiro uso. |
| `adapters/generic.js` | Adaptador que o `ve-inject.mjs` embute: dono por `#ve-edit`, rascunho em `localStorage`, modo só exportar. |
| `adapters/bm-site.js` | Adaptador real do site bm, como referência. Depende do build do site (`/*@VE*/`) e não roda sozinho; o rascunho, a publicação, a prévia e os textos do site dele não foram verificados contra o `edit.js` do host. |
| `fixtures/host.html` | Página host dos testes e2e. |
| `fixtures/stale.html`, `fixtures/stale-adapter.js` | Página host dos testes da checagem de edições velhas (`e2e/ve-stale.spec.js`). |
| `fixtures/mark.html`, `fixtures/mark-adapter.js` | Página host dos testes do destaque de trecho (`e2e/ve-mark.spec.js`). |
| `fixtures/texts.html`, `fixtures/texts-adapter.js` | Página host dos testes dos textos do site, do modo "Só textos" e da captura (`e2e/ve-texts.spec.js`, `e2e/ve-texts-tree.spec.js`). |
| `fixtures/sync.html` | Página host dos testes da seleção entre página e árvore (`e2e/ve-sync.spec.js`). |
| `fixtures/bm-style.v3.json` | Estado publicado do site bm: fixture de compatibilidade (v3) e baseline do CSS. |
| `fixtures/plain.html` | Página comum, sem VE: entrada dos testes de injeção (`e2e/ve-inject.spec.js`). |
| `test/`, `e2e/` | Vitest e Playwright do subprojeto, fora dos gates da raiz. |
| `tools/serve.mjs` | Servidor estático de `ve/` para os e2e (porta 5181). |
| `tools/ve-trim.mjs` | Poda de um `style.json` o que uma lista `ve-changes/1` diz estar no fonte, ou lista tudo que está publicado (`--list`). Node, só escreve na saída padrão. |
| `tools/ve-inject.mjs` | Embute o VE num HTML comum e gera um arquivo só; também retira (`--remove`) e lê o estado (`--extract-state`). Node. |
| `tools/ve-texts.mjs` | Captura os textos de uma URL pelo editor montado nela e grava `ve-texts/1` e `text-report.md`. Node, com o Chromium do Playwright. |
| `docs/text-capture.md` | Instrução para a IA capturar os textos (`ve-texts/1`). |
| `docs/` | Comparação com o Layers, arquitetura, rascunho da ADR, briefing, o [guia para embutir](docs/embutir.md) e o [procedimento para levar as mudanças ao fonte](docs/aplicar-no-fonte.md). |

## Plugar numa página

```html
<body>
  …
  <script src="ve/ve-runtime.js"></script>     <!-- no <body>: todos os visitantes -->
  <script src="ve/adapters/meu-host.js"></script>  <!-- VE.apply(estado) + VE.mount(...) só para o dono -->
</body>
```

- **Desplugar o editor:** tire o `VE.mount` do adaptador. O runtime continua aplicando as edições.
- **Desplugar tudo:** tire os dois scripts.
- **Release estático:** `VE.css(state, scopes)` é puro e roda no node. O build do host embute o CSS e passa só `mov`, `dup` e `txt` ao runtime, como faz o `build.py --release` do bm.

## Embutir

Um HTML comum (mock ou artefato) recebe o VE por um comando, sem adaptador próprio:

```bash
node ve/tools/ve-inject.mjs "$W/mock.html" -o "$W/pagina.html"   # W = a pasta dos seus arquivos
```

O dono abre `pagina.html#ve-edit`, edita, exporta, e o Claude Code grava o resultado. Comando, config, publicação e limites: [guia para embutir](docs/embutir.md).

## Elementos que o site esconde

Uma página que esconde partes de si (slide, aba, grupo, diálogo, menu) pode dizer ao editor como mostrá-las. `show` é um membro opcional de `pageNav`, no `VE.mount`, e não exige `current` nem `go`:

```js
pageNav: {
  show: (el) => true | false | Promise   // abre o que esconde el; false = não sei mostrar
}
```

O editor o chama sempre que leva a página até um elemento (linha da árvore, abrir um texto, teclas de navegação, `ed.select`), espera a Promise por no máximo 2 s e então rola.

**Obrigações do host**

- Não fazer nada quando `el` já está na tela.
- Não mudar o estado salvo nem a ordem dos elementos.
- Abrir diálogo como **não modal** (`dialog.show()`): `showModal()` deixaria o painel do editor inerte.
- Com transição, devolver uma Promise que resolve quando ela termina. Quando o editor rola, ele só confere `el` depois que a rolagem assenta (`scrollend`, no máximo 1,5 s, mais dois quadros), também sem `show`; sem rolagem, confere logo depois.
- O que `show` abriu, a página fecha como fecha normalmente.

## Rascunho e publicação

Com `store.published` **e** `store.publish`, as edições ficam num rascunho neste navegador. O painel mostra uma faixa ("Rascunho · N mudanças sem publicar"), "Revisar" lista o que difere do publicado e "Aprovar e publicar" publica o que está marcado (por padrão, o rascunho inteiro). Com `store.published` e `publish: false` vale a mesma revisão no modo só exportar (abaixo). Fora desses dois casos (sem `published`, ou sem a chave `publish`) nada muda: `load` e `save` valem como antes e `save` publica.

```js
store: {
  load: () => Promise<estado|null>,       // o rascunho guardado, relido a cada chamada (objeto novo); null = não há
  save: (estado) => Promise,              // guarda o rascunho; não publica
  published: () => Promise<estado|null>,  // o que os visitantes veem; null = nunca publicado
  publish: (estado) => Promise,           // resolve quando o estado e os textos de `set` antes dele estão duráveis; o estado pode ser parcial. false = só exportar
  consumed: () => string|null|Promise     // opcional, só exportar: o exportedAt da lista com que a página foi feita
}
```

**Obrigações do host**

- `store.load` é **obrigatório** para o fluxo do rascunho. O editor não exige, mas sem `load` nada é guardado nem publicado (um host com `published` e `publish` precisa implementar `load`).
- Visitante nunca recebe o rascunho: a página aplica o rascunho só ao dono e o publicado a todos os outros (o adaptador lê `published` para quem não é dono).
- `published()` **rejeita** (nunca devolve `null`) quando o publicado não pode ser lido ou está corrompido; o editor mostra "Não foi possível ler a versão publicada" e não publica nada. `null` significa só "nunca publicado".
- `load()` devolve o rascunho ou `null` e rejeita se a leitura falhar. Ele só resolve depois que a página aplicou o publicado. Desvio do `adapters/generic.js`: sem `localStorage` (o acesso lança exceção) `load` devolve `null`, porque não existe rascunho e rejeitar desligaria o Exportar; o `save` rejeita e o editor avisa.
- `save()` só guarda o rascunho. Nada é publicado sozinho ao carregar.
- `publish()` resolve só quando o estado publicado **e** os textos do site passados a `text.set` antes dele estão duráveis. É chamado mesmo quando só há textos do site marcados. Se cancelar um envio pendente (estouro de tempo), rejeita depois de tirá-lo da fila.
- `publish()` pode receber um estado **parcial**: o publicado mais as mudanças marcadas, diferente do rascunho guardado. O host grava o que recebe e não troca o rascunho por ele.

**Marcar o que publicar**

- Cada mudança da lista tem uma caixa; as filhas (de uma cópia ou de um estilo) seguem a pai. "Ordem das regras" e "Já publicadas, a confirmar" não têm caixa. Cada texto do site tem a própria caixa. A ordem das regras só vai quando tudo que não é texto do site está marcado.
- Tudo começa marcado e "Marcar todas" marca ou desmarca o conjunto. Só as desmarcadas são guardadas, em `localStorage['<uiKey>.off']` (chave de interface, fora do estado v4), e as outras abas seguem a mudança.
- Com algo desmarcado o botão vira "Publicar k de m". O que ficou de fora continua no rascunho, que não muda. Numa publicação parcial as regras saem na ordem do publicado.
- Publicar e exportar ficam bloqueados, com o motivo na tela, sem nenhuma marcada ou quando uma marcada depende de uma desmarcada (exemplo: uma cópia que usa um estilo novo desmarcado).

**Exportar para o fonte**

"Exportar k marcadas" escreve num campo só de leitura a lista `ve-changes/1` do que iria ao ar. Depois de publicar, "Exportar o que foi publicado" faz o mesmo com o que acabou de mudar, enquanto a mensagem de sucesso está na tela. A lista é a entrada do [procedimento do Claude Code](docs/aplicar-no-fonte.md), que descreve o formato, gera o patch ou a branch no fonte e poda a camada. "Importar" não aceita esse formato. As linhas `site-text` vão em "Exportar k marcadas"; o que o "Aprovar e publicar" gravou já está na tabela do host e não aparece em "Exportar o que foi publicado".

"Exportar textos", também em "Revisar", escreve o retrato [`ve-texts/1`](docs/text-capture.md) com o rascunho no campo `draft`.

**Modo só exportar**

Liga com `publish: false` (esse valor) junto com `published`, para uma página que não consegue publicar.

- "Aprovar e publicar" não aparece e nada chama `publish`. "Exportar k marcadas" é o botão principal e fica ativo mesmo quando a diferença não gera linha na lista (só uma referência ou a ordem das regras).
- Antes de exportar, o editor grava o rascunho e relê `load()`; rascunho mudado em outra aba bloqueia.
- Os textos do site marcados saem como linhas `site-text`, com `key` e `lang`; `text.set` nunca é chamado.
- A lista `ve-changes/1` ganha `state` (o publicado mais as marcadas, sem `tx`) e `base` (`VE.hsh(VE.review.form(publicado))`).
- `localStorage['<uiKey>.sent']` guarda `{ at, state }` das 5 últimas exportações. Quando `consumed()` é o `at` de uma delas, esse `state` vira a base do rascunho, sem aviso de conflito.
- Um `consumed()` que este navegador não reconhece avisa enquanto há rascunho. `localStorage['<uiKey>.seen']` guarda o `consumed` já resolvido. Um `consumed()` que rejeita conta como `null`.

**Fluxo de "Aprovar e publicar"**

1. Espera a fila de gravação do rascunho esvaziar e relê `load()`. Se o rascunho guardado não é o que esta aba gravou por último, mostra "O rascunho mudou em outra aba" e só libera depois de "Recarregar rascunho".
2. Relê `published()`. Se rejeitar, mostra "não foi possível ler" e nada é publicado. Se o publicado mudou desde a última leitura do editor, mostra "O publicado mudou" com duas saídas: "Ver a diferença atual" (o publicado novo vira a base da comparação) ou "Publicar por cima". "Publicar por cima" não aparece com alguma mudança desmarcada, nem quando o publicado perdeu algo que o rascunho ainda tem (ver "Depois de uma poda"). Exceção: um rascunho só com textos do site adota o publicado novo sem pergunta, e a publicação segue (o histórico do Ctrl+Z recomeça).
3. Se há itens "a confirmar" (alvo que sumiu ou mudou) entre os marcados, pede uma confirmação extra, "Publicar assim mesmo", também no "por cima". Nada é descartado.
4. Chama `text.set` uma vez por idioma de cada texto do site marcado e depois `publish` com uma cópia do que está marcado, sempre sem `tx`: o rascunho inteiro ou o estado parcial de `VE.review.split`. Depois relê `text.get` (ver [Textos do site](#textos-do-site)). Se rejeitar, o editor relê `published()` uma vez: se já está igual à cópia enviada, conta como publicado; senão mostra "Não foi possível publicar", o rascunho e as marcas continuam e há "Tentar de novo" quando a seleção ainda pode ir. Editar durante a publicação é permitido e o que vier depois fica no rascunho.

**Depois de uma poda**

Quando entradas saem do publicado (foram para o fonte) e o rascunho ainda as tem como estavam, "Revisar" avisa "N itens saíram do publicado (foram para o fonte?)." e bloqueia a publicação até a escolha (um rascunho sem edição própria só adota o publicado novo, sem pergunta):

- **Tirar do rascunho:** remove os itens; entra no Ctrl+Z.
- **Manter:** os deixa no rascunho, desmarcados.

O que o dono mudou depois fica no rascunho, desmarcado, com a nota "saiu do publicado; publicar pode duplicar o que já está no fonte". A comparação precisa da chave `.base`; sem ela vale o aviso "O publicado mudou", e uma retirada anterior à abertura não é percebida.

**Outras ações**

- **Voltar ao publicado:** em cada mudança da lista (uma cópia ou um estilo novo leva as suas filhas junto). Entra no Ctrl+Z. Sem publicado ainda, o botão é "Tirar do rascunho".
- **Descartar rascunho:** pede confirmação, só com o publicado carregado, e devolve a página ao que os visitantes veem. Entra no Ctrl+Z. Ctrl+Z nunca desfaz uma publicação.
- **Marcador `draftBase`:** `localStorage['<uiKey>.draftBase']` guarda o hash do publicado de onde o rascunho saiu (`'?'` se não foi lido). Ao abrir com rascunho: sem diferença = limpo; publicado igual ao marcador = rascunho normal; rascunho sem edição própria (textos do site não contam) = adota o publicado novo, mantendo os textos; o resto = "O publicado mudou". É chave de interface, fora do estado v4.
- **Chave `.base`:** `localStorage['<uiKey>.base']` guarda o próprio publicado, gravado junto com `draftBase`, e só vale se o hash dele for o do marcador. É o que permite perceber uma poda ao reabrir.
- **Textos do site** (`text` do adaptador) entram no rascunho e passam pelo "Revisar": ver [Textos do site](#textos-do-site).
- **Destacar trecho:** `text.marks(el)` (opcional) liga o botão nos textos do site em que devolve `true`. O botão grava `==trecho==` em volta da seleção do campo, ou tira a marca; quem desenha o destaque é a página. O clique também chama `text.marks` e `text.get` nos elementos ancestrais: os dois precisam aceitar qualquer elemento (`false` e `null` onde não há texto), e um elemento de dentro e um de fora que devolvem o mesmo texto contam como o mesmo texto. `VE.mark` devolve `null` (botão desativado) sem trecho selecionado; fora de uma marca (os `==` dela contam como dentro): com `=` dentro, cortando ou contendo uma marca; ou quando tirar a marca formaria outra com sinais `=` soltos.

O `generic.js` lê o publicado do bloco da própria página e guarda o rascunho em `ve.<chave>.draft`. O `example.js` guarda o publicado em `ve.example` e o rascunho em `ve.example.draft`. O `bm-site.js` guarda o rascunho em `site.style`, lê `style.json` como publicado e publica pela fila de gravação do `edit.js`.

## Painel

**Topo em ícones**, em 3 linhas (4 quando a linha "Afeta" aparece):

1. Título, desfazer, refazer, 3D, lado do painel e fechar.
2. "Vale para", "Aplicar a" (com a contagem) e a seleção (somar, iguais, limpar).
3. Caminho do elemento (o que não cabe é cortado no começo, com "…") e o selo "⚠ N" das edições a confirmar.

O texto de cada ícone está em `title` e `aria-label`. Abaixo dos 340 px padrão, a segunda linha pode quebrar em duas.

**Camadas e "Só textos"**

A seção Camadas é uma árvore da página por etapa, em que todo elemento tem linha. A chave "Só textos N", no título da seção, mostra os textos nessa mesma árvore: as mesmas linhas, níveis, ▸/▾ e "Fora das etapas". `N` é o total dos tipos ligados. Desligar a chave grava o campo aberto, como Enter, e o que estava aberto continua aberto.

No modo "Só textos":

- A linha com texto próprio mostra o nome em ciano, o valor, o selo `site`/`livre`, `×N`, o ponto de rascunho e o lápis no lugar do olho.
- `aria-label`, `title`, `alt` e `placeholder` são linhas filhas do elemento, com o nome do atributo.
- As linhas sem texto ficam apagadas, mas continuam clicáveis, expansíveis e com o olho. Um tipo desligado ou "Sem tradução" apaga a linha, não a remove. O selecionado fica sempre em cor.
- A linha fechada com textos dentro mostra "N textos". A linha de etapa mostra o total da etapa.
- Ligar a chave abre a etapa atual até os textos. Ao mudar de etapa, o que o modo abriu sozinho se fecha, menos o caminho até o selecionado. O que o dono abriu à mão fica.
- A busca mostra resultados planos dos textos, com o caminho. Filtro por tipo ("Tipos 5/8 ▾") e, com 2 ou mais idiomas, "Sem tradução" e PT | EN ficam acima da árvore, como a faixa "A confirmar".

**Seleção nos dois sentidos**

Da página para a árvore (nos dois modos):

- Toda seleção marca a linha: clique na página, `ed.select`, teclas de navegação, "iguais", 3D e caminho no topo. O foco do teclado não muda de lugar.
- Clique na página, menu "Camadas sob o cursor" e `ed.select` também abrem a seção e rolam o painel até a linha. As outras origens rolam só dentro da árvore.
- Um elemento sem linha própria (dentro de SVG ou de miniatura `whole`) marca o ancestral mais próximo que tem.
- Fora das etapas, o grupo abre. Além dos 400 filhos desenhados por elemento, a linha do selecionado é desenhada mesmo assim. Com busca ativa, o selecionado fica no topo dos resultados.
- Em "Só textos", um contêiner sem texto próprio fica marcado e a árvore abre até o primeiro texto dentro dele, que ganha contorno. Enter ou F2 editam esse texto.
- Com vários selecionados, a árvore segue o último clicado.

Da árvore para a página: clicar na linha seleciona o elemento, vai à etapa dele, pede ao host que o mostre ([`pageNav.show`](#elementos-que-o-site-esconde)) e rola até ele. Se ele continuar oculto, a linha leva o marcador "oculto" e o rodapé diz o que o esconde ("Oculto na página por div.gal-a"). O marcador aparece antes do clique só na etapa atual e em "Fora das etapas".

**Editar um texto**

- O lápis aparece na linha de texto sob o mouse, em foco ou selecionada. Duplo clique, Enter ou F2 também abrem o editor.
- A linha continua com o valor gravado até o ✓. Abaixo há um campo para cada idioma que o host declara em `text.langs()`, o idioma da página primeiro. Texto livre tem um campo.
- Enter grava (Ctrl+Enter quando o texto tem quebra de linha) e Esc cancela. Tab e Shift+Tab andam pelos campos e, depois do último ou antes do primeiro, gravam e abrem o texto vizinho na ordem da página, abrindo os ramos fechados no caminho. Textos fora dos filtros ou da busca são pulados.
- O campo aberto sobrevive aos redesenhos da árvore e às renderizações do host, com foco, cursor e desfazer nativo.
- Com o editor aberto, o inspetor desabilita os campos de texto, os botões "Destacar trecho" e o campo do atributo aberto, para o mesmo elemento ou a mesma chave do site. O `title` diz "Em edição na árvore".

**Altura da árvore**

A alça embaixo da árvore muda a altura dela, de 90 px a 80% da janela: arraste, ou use ↑ e ↓ (10 px). Duplo clique volta ao padrão, `min(38vh, 340px)`.

**Estado lembrado**

`<uiKey>.ui` guarda a chave (`tx`) e a altura (`lh`); um `tab: 'tx'` salvo por uma versão anterior abre com a chave ligada. Os tipos ligados ficam em `localStorage['<uiKey>.tx']`.

**Leitura da página**

Com a chave desligada, a página é lida só para a contagem `N`: ao abrir o editor, ao abrir a seção e 500 ms depois da última mudança. Com a chave ligada, a árvore acompanha cada mudança, no máximo uma vez por quadro. Com a seção fechada, nada é lido.

**Barras de rolagem**

Dentro do painel são finas e seguem o tema, mesmo que a página host defina `scrollbar-color` ou `scrollbar-width`.

## Textos do site

Texto do site é o que a tabela de tradução do host guarda. O adaptador o expõe em `text`; sem `text` (`generic.js`, `example.js`), a página só tem textos livres.

```js
text: {
  get: (el, lang) => string | null,        // o valor durável; null = o elemento não é vinculado
  set: (el, value, lang) => {},            // grava na tabela
  langs: () => ['pt', 'en'],               // opcional; um campo por idioma no editor da linha, PT | EN e inspetor usam os 2 primeiros
  key: (el) => string | null,              // opcional: a chave da tabela
  preview: (el, value | null, lang) => {}, // opcional: mostra o rascunho na página; null tira
  marks: (el) => boolean,                  // opcional: a página desenha ==trecho== neste texto
  note: ''                                 // opcional: o aviso do inspetor
}
```

**Obrigações do host**

- `get` devolve só o valor durável, nunca a prévia nem uma escrita pendente. É o publicado do texto do site.
- O editor grava e compara os textos com `s.replace(/\s+/g, ' ').trim()` (`VE.review.normText`). Com revisão, `set` recebe o valor já normalizado. O host grava `v.replace(/\s+/g, ' ').trim()`.
- `preview` não grava, não aparece em `get` e sobrevive às renderizações do host.
- O publicado nunca tem `tx`. Se tiver, é erro do host: o editor o ignora e avisa.

**Rascunho, publicação e poda** (host com `published` e `publish`, ou `publish: false`)

1. Editar um texto do site grava em `tx` e `orig['tx|id|lang']` do rascunho, sem chamar `set`. Entra no Ctrl+Z e no contador da faixa. Voltar ao valor original tira a entrada.
2. O `id` da entrada é `text.key(el)`; sem `text.key`, `'@' +` a chave do elemento. Sem `text.key` também não há "usado em N lugares" e cada elemento tem a própria entrada.
3. A página do dono mostra o rascunho por `preview`, com o editor aberto ou fechado. Ao recarregar, a prévia só volta quando o editor monta. Sem `preview`, a página mostra o publicado e o editor avisa.
4. "Revisar" lista uma linha `site-text` por idioma que difere de `get`. Uma entrada que já está igual sai do rascunho.
5. "Aprovar e publicar" chama `set` nas marcadas e depois `publish`. Quando `publish` resolve ou rejeita, o editor relê `get`: o que ficou igual sai do rascunho, o resto fica, com o aviso de textos não confirmados.
6. Uma entrada sem elemento na página vai para "a confirmar": fica no rascunho e na lista, sem prévia e sem `set`.

`tx` nunca vai ao publicado: nem em `publish`, nem no `state` e no `base` da exportação, nem em `.sent`, nem na página do `ve-inject.mjs`. O JSON `bm-site-edits/1` do painel o mantém, como cópia de segurança do rascunho.

Sem revisão nada muda: o editor chama `set` a cada edição e não cria `tx`.

**Captura**

`ed.capture({ prev })` e `tools/ve-texts.mjs` gravam o retrato `ve-texts/1` da página: ver [captura de textos](docs/text-capture.md).

## Testes (na raiz do repo)

```
npx vitest run --config ve/vitest.config.js
npx playwright test --config ve/playwright.config.js
```
