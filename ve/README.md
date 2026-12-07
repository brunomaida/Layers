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
| `ve-editor.js`, `ve-editor.css` | `VE.mount(adapter)` → `ed.toggle()`, `ed.select(el)`, `ed.json()`, `ed.css()`… e `VE.review` (diff, group, revert, nextId, form, summary, keysOf), puro, e `VE.keys` (`BIND`, `resolve`, `hint`), puro, e `VE.mark(value, start, end)`, puro. Só para o dono. |
| `ve-state.schema.json` | Estado v4 (lê v2 e v3). |
| `adapters/example.js` | Adaptador mínimo comentado: publicado e rascunho em `localStorage`, dono por `?owner`, editor carregado no primeiro uso. |
| `adapters/bm-site.js` | Adaptador real do site bm, como referência. Depende do build do site (`/*@VE*/`) e não roda sozinho; o rascunho e a publicação dele não foram verificados contra o `edit.js` do host. |
| `fixtures/host.html` | Página host dos testes e2e. |
| `fixtures/stale.html`, `fixtures/stale-adapter.js` | Página host dos testes da checagem de edições velhas (`e2e/ve-stale.spec.js`). |
| `fixtures/mark.html`, `fixtures/mark-adapter.js` | Página host dos testes do destaque de trecho (`e2e/ve-mark.spec.js`). |
| `fixtures/bm-style.v3.json` | Estado publicado do site bm: fixture de compatibilidade (v3) e baseline do CSS. |
| `test/`, `e2e/` | Vitest e Playwright do subprojeto, fora dos gates da raiz. |
| `tools/serve.mjs` | Servidor estático de `ve/` para os e2e (porta 5181). |
| `docs/` | Comparação com o Layers, arquitetura, rascunho da ADR e briefing. |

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

## Rascunho e publicação

Com `store.published` **e** `store.publish`, as edições ficam num rascunho neste navegador. O painel mostra uma faixa ("Rascunho · N mudanças sem publicar"), "Revisar" lista o que difere do publicado e "Aprovar e publicar" publica o rascunho inteiro. Sem os dois métodos nada muda: `load` e `save` valem como antes e `save` publica.

```js
store: {
  load: () => Promise<estado|null>,       // o rascunho guardado, relido a cada chamada (objeto novo); null = não há
  save: (estado) => Promise,              // guarda o rascunho; não publica
  published: () => Promise<estado|null>,  // o que os visitantes veem; null = nunca publicado
  publish: (estado) => Promise            // resolve quando o estado está no ar
}
```

**Obrigações do host**

- `store.load` é **obrigatório** para o fluxo do rascunho. O editor não exige, mas sem `load` nada é guardado nem publicado (um host com `published` e `publish` precisa implementar `load`).
- Visitante nunca recebe o rascunho: a página aplica o rascunho só ao dono e o publicado a todos os outros (o adaptador lê `published` para quem não é dono).
- `published()` **rejeita** (nunca devolve `null`) quando o publicado não pode ser lido ou está corrompido; o editor mostra "Não foi possível ler a versão publicada" e não publica nada. `null` significa só "nunca publicado".
- `load()` devolve o rascunho ou `null` e rejeita se a leitura falhar. Ele só resolve depois que a página aplicou o publicado.
- `save()` só guarda o rascunho. Nada é publicado sozinho ao carregar.
- `publish()` resolve só quando o estado publicado está durável. Se cancelar um envio pendente (estouro de tempo), rejeita depois de tirá-lo da fila.

**Fluxo de "Aprovar e publicar"**

1. Espera a fila de gravação do rascunho esvaziar e relê `load()`. Se o rascunho guardado não é o que esta aba gravou por último, mostra "O rascunho mudou em outra aba" e só libera depois de "Recarregar rascunho".
2. Relê `published()`. Se rejeitar, mostra "não foi possível ler" e nada é publicado. Se o publicado mudou desde a última leitura do editor, mostra "O publicado mudou" com duas saídas: "Ver a diferença atual" (o publicado novo vira a base da comparação) ou "Publicar por cima".
3. Se há itens "a confirmar" (alvo que sumiu ou mudou), pede uma confirmação extra, "Publicar assim mesmo", também no "por cima". Nada é descartado.
4. Chama `publish(cópia do rascunho)`. Se rejeitar, o editor relê `published()` uma vez: se já está igual à cópia enviada, conta como publicado; senão mostra "Não foi possível publicar" e o rascunho continua, com "Tentar de novo". Editar durante a publicação é permitido e o que vier depois fica no rascunho.

**Outras ações**

- **Voltar ao publicado:** em cada mudança da lista (uma cópia ou um estilo novo leva as suas filhas junto). Entra no Ctrl+Z. Sem publicado ainda, o botão é "Tirar do rascunho".
- **Descartar rascunho:** pede confirmação, só com o publicado carregado, e devolve a página ao que os visitantes veem. Entra no Ctrl+Z. Ctrl+Z nunca desfaz uma publicação.
- **Marcador `draftBase`:** `localStorage['<uiKey>.draftBase']` guarda o hash do publicado de onde o rascunho saiu (`'?'` se não foi lido). Ao abrir com rascunho: sem diferença = limpo; publicado igual ao marcador = rascunho normal; rascunho sem edição própria = adota o publicado novo; o resto = "O publicado mudou". É chave de interface, fora do estado v4.
- **Textos do site** (`text` do adaptador) publicam na hora, ficam fora do rascunho e da lista.
- **Destacar trecho:** `text.marks(el)` (opcional) liga o botão nos textos do site em que devolve `true`. O botão grava `==trecho==` em volta da seleção do campo, ou tira a marca; quem desenha o destaque é a página. O clique também chama `text.marks` e `text.get` nos elementos ancestrais: os dois precisam aceitar qualquer elemento (`false` e `null` onde não há texto), e um elemento de dentro e um de fora que devolvem o mesmo texto contam como o mesmo texto. `VE.mark` devolve `null` (botão desativado) sem trecho selecionado; fora de uma marca (os `==` dela contam como dentro): com `=` dentro, cortando ou contendo uma marca; ou quando tirar a marca formaria outra com sinais `=` soltos.

O `example.js` guarda o publicado em `ve.example` e o rascunho em `ve.example.draft`. O `bm-site.js` guarda o rascunho em `site.style`, lê `style.json` como publicado e publica pela fila de gravação do `edit.js`.

## Testes (na raiz do repo)

```
npx vitest run --config ve/vitest.config.js
npx playwright test --config ve/playwright.config.js
```
