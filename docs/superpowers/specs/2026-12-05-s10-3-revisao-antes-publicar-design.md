---
title: "S10.3 — Revisão antes de publicar — design"
type: spec
solution: Layers
status: approved
created: 2026-12-05
---

# S10.3: revisão antes de publicar no editor do `ve/`

Pedido e respostas: [text spec](../../text-specs/2026-12-05-s10-3-revisao-antes-publicar.md).
Mock aprovado (proposta A): [s10-3-revisao.html](../../../ve/docs/mock/s10-3-revisao.html), a fonte visual dos estados e textos.

## Context

Hoje cada edição chama `store.save`, que publica. Passa a haver rascunho neste navegador, uma lista do que difere do publicado e uma aprovação que publica.

| Tema | Decisão do dono |
|---|---|
| Rascunho | Só neste navegador; visitantes veem o último publicado |
| Aprovação | Publica o rascunho inteiro; o que não se quer volta ao publicado antes |
| Desfazer publicação | Fora desta leaf |
| UI | Proposta A: faixa no painel; "Revisar" troca o corpo do painel pela lista |
| Itens "a confirmar" | Publica com uma confirmação extra |
| Textos do site (`A.text`, copy.json no bm) | Publicam na hora, como hoje; ficam fora do rascunho e da lista |

Continua valendo (`ve/CLAUDE.md`): nada é apagado nem confirmado sozinho; estado v4 sem mudança de formato; runtime sem UI nem rede; CSS do bm byte a byte; só `ve/`.

Reuses: `summary()`, `purge`, o caminho de `restore`, `legacy`/`staleCheck` (S10.7), `chsel`, `VE.norm`, `VE.hsh`, fixtures e Playwright de `ve/`.
ADRs: 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`.
Out of scope: desfazer publicação; escolher item a item o que publicar; rascunho em outro computador; aviso do host com o editor fechado; diff de CSS; textos do `A.text` no rascunho; edição em celular.

## Design: Architecture & Flows

### Topology

```
┌────────────────────────────── ve-editor.js ──────────────────────────────┐
│ VE.review  [NOVO, puro]            VE.mount                              │
│   diff(base, E) → linhas             E (rascunho)   base (publicado)     │
│   group(linhas)                      faixa · revisão · diálogos [NOVO]   │
│   revert(E, base, linhas)            fila de gravação do rascunho [NOVO] │
└──────────────┬───────────────────────────────┬───────────────────────────┘
               │ store.load() / save(E)        │ store.published() / publish(E)  [NOVO]
               ▼                               ▼
        rascunho local                   publicado (visitantes)
```

### Fluxo de aprovação

```
Aprovar (espera a fila de gravação esvaziar)
  │ load() difere do último gravado ──▶ "outra aba": Recarregar rascunho
  │ published() ──rejeita──▶ "não carregou" (nada é publicado)
  │      └─ difere de base ─▶ "o publicado mudou": Ver a diferença atual | Publicar por cima
  │ há "a confirmar" (também no "por cima") ─▶ confirmação extra ─ Cancelar
  ▼
foto = cópia de E ─ publish(foto) ─ rejeita ─▶ "falha"; o rascunho fica
                        └─ resolve ─▶ base = cópia da foto ─▶ "publicado" (+ "N novas")
```

## Implementation Outline

- **1** — `VE.review` puro → Vitest.
- **2** — Contrato, base, fila de gravação, descartar, aprovar, conflito, outra aba → fixtures e E2E.
- **3** — Faixa, lista de revisão e etiquetas em Alterações → E2E.
- **4** — Diálogos e mensagens de publicar, falha, conflito e outra aba → E2E.
- **5** — Adaptadores e docs: example, bm-site, README, cabeçalho, changelog → suítes completas.

## Abordagens

| Onde fica a diferença | Ganha | Perde | Escolha |
|---|---|---|---|
| `VE.review` puro no topo de `ve-editor.js` | Testável no Vitest; nenhum arquivo novo nos hosts; visitante não baixa | `ve-editor.js` cresce | **Escolhida** |
| Em `ve-runtime.js` | Testável | Todo visitante baixa código que não usa | Não |
| Arquivo novo `ve-review.js` | Arquivo menor | Todo adaptador carrega um terceiro arquivo | Não |

| Contrato do adaptador | Ganha | Perde | Escolha |
|---|---|---|---|
| Dois métodos opcionais, `published` e `publish` | Quem não implementa fica como hoje | `load`/`save` mudam de sentido só para quem adota | **Escolhida** |
| Flag de modo no `mount` | Explícito | Opção que sempre acompanha os dois métodos | Não |

## Desenho

### Contrato do adaptador

```
store: {
  load: () => Promise<estado|null>,       // com revisão: relê o rascunho guardado a CADA chamada, objeto novo; null = não há
  save: (estado) => Promise,              // com revisão: guarda o rascunho; não publica
  published: () => Promise<estado|null>,  // opcional: o que os visitantes veem; null = nunca publicado; rejeita = não deu para ler
  publish: (estado) => Promise            // opcional: resolve quando está no ar; só rejeita depois de cancelar o envio pendente
}
```

- A revisão só existe com `published` **e** `publish`. Sem eles, `load` e `save` e a interface ficam como hoje.
- Obrigações do host: visitante recebe só o publicado; nada é publicado sozinho ao carregar.

### `VE.review` (puro)

- O IIFE de `ve-editor.js` passa a receber `typeof window !== 'undefined' ? window : globalThis`; `VE.review` é definido antes do guarda `!VE.rt`. `isCp`/`cpKey` sobem para a parte pura do runtime e são exportados.
- `summary()` sai do `mount` e serve **só para rótulos e exibição**. A comparação lê as entradas do estado, nunca `from`/`to`.

| Entrada | Linha por | Compara |
|---|---|---|
| `els`, `pat` | escopo, chave, propriedade | valor |
| `del` | escopo, chave | presença |
| `ord` | escopo, chave | `order`, `n`, `disp` |
| `mov` | escopo, chave | `to`, `i` |
| `dup` | escopo, chave | lista de ids, na ordem guardada |
| `txt` | chave, atributo | valor |
| `use` | chave, id do estilo | presença |
| `sty` propriedades | id, escopo, propriedade | valor |
| `sty` nome | id | `n` (linha própria, só ela restaura o nome) |
| `fp` | chave presente nos dois | diferença vira linha "referência atualizada" (o "Manter") |

- `diff(base, E)` marca cada linha como `add`, `change` ou `remove`. `base = null` = estado vazio. `orig`, `lab` e `rotulo` não contam. Estilo sem propriedade e sem uso não conta.
- **Ordem das regras**: se a ordem das chaves comuns difere em `els`/`pat` (por escopo), em `sty` ou nas propriedades de uma chave, há uma linha "A ordem das regras mudou", cujo "Voltar ao publicado" repõe a ordem.
- **Limpo** = nenhuma linha.
- **Grupos**: linhas sob uma cópia criada ou removida (chave começando em `cpKey(k, id)`, inclusive mover para dentro) são filhas da linha da cópia. Linhas de um estilo criado ou removido (nome, `use`, propriedades) são filhas dele. Filha mostra "segue a cópia" (ou o estilo) e não tem botão.
- Cópia removida com um `mov` cujo `to` está dentro dela: linha filha "volta ao bloco de origem", mesmo com o `mov` igual nos dois lados.
- **`revert`** devolve `{ estado, txt }`, sem tocar o DOM:
  - cada entrada recebe uma **cópia profunda** do publicado, ou é apagada;
  - os objetos tocados são remontados na ordem de chaves de `base`; as chaves só do rascunho vão depois;
  - voltar uma cópia apaga exatamente os ids acrescentados e repõe os tirados, com as filhas;
  - `lab`, `orig` e `fp` vêm do publicado só quando a chave volta a existir ou quando a linha é a de referência; chave que continua no rascunho mantém o seu `fp`.
- O editor aplica `{ estado, txt }` pelo caminho de `restore`: `R.restoreTxt` das chaves, `setE`, `legacy()`, `applyAll()`, `lastCommit = 0`, `commit()`. `legacy()` antes de `commit()` evita carimbar chave antiga (defeito D2 da S10.7).
- Id de cópia nova: 1 + maior id em `E` **e** `base` (nos dois pontos que criam cópia, `dupEls` e `pasteCopy`). Sem `base` carregada, vale a regra de hoje.

### Estado no editor

- **Cópias**: toda passagem entre `base`, `E` e a foto é cópia profunda; `base` é sempre `VE.norm` de uma cópia do que veio de `published()`.
- **Boot**: `ready` continua só com `load()`. `published()` corre à parte, com captura e limite de 10 s; falha ou estouro deixam `base` indefinida e o editor abre assim mesmo. Sem rascunho, `E` é o que a página já mostra; por isso `load()` só resolve depois que a página aplicou o publicado.
- **Fila de gravação**: uma gravação por vez, guardando só a última pendente (o texto de `snap()`, nunca o objeto vivo). Antes de gravar, relê `load()`; se difere do último guardado, não grava e entra em "outra aba". Depois de cada `save` resolver, relê `load()` e guarda esse resultado como "último guardado" (o host pode normalizar ou apagar o que recebeu). Nesse estado de conflito as edições desta aba ficam só na memória, e a faixa avisa.
- **Forma de comparação**: `JSON.stringify(VE.norm(x))`, com `null` igual ao estado vazio. Vale para a fila e para o hash.
- **Base do rascunho**: `localStorage['<uiKey>.draftBase']` = `VE.hsh` da forma de comparação do publicado de onde o rascunho saiu (chave de interface, fora do estado v4). Grava quando o rascunho começa a divergir, depois de publicar, de descartar e de "Publicar por cima". Sem publicado carregado, grava o marcador `'?'`. Enquanto há conflito, não muda.
- **Boot sem rascunho** (`load()` = `null`): estado limpo, e o `draftBase` é atualizado. O "último guardado" da fila começa no `load()` do boot e é renovado em "Recarregar rascunho". Rascunho sem `draftBase` (anterior a esta leaf) cai na regra (4).
- **Boot com rascunho**, nesta ordem: (1) `diff(publicado, rascunho)` sem linhas = limpo, e o `draftBase` é atualizado; (2) publicado igual ao `draftBase` = rascunho normal; (3) rascunho igual à sua base pelo hash (sem edição própria) = adota o publicado novo; (4) o resto, inclusive `'?'`, = "o publicado mudou".
- **Publicar**: botões desligados; editar continua liberado e o que vier depois fica no rascunho. Se `publish` rejeitar, o editor chama `published()` uma vez: igual à foto (sem linhas) conta como sucesso; senão, "falha".
- **Ver a diferença atual**: o publicado novo vira a base, o `draftBase` recebe o hash dele, o conflito sai e a lista volta com "Voltar ao publicado" ligado.
- **Recarregar rascunho**: `E` = rascunho guardado, com `lastCommit = 0`; entra no Ctrl+Z.
- **Nome no código**: o publicado se chama `pub` (`pasteCopy` já tem um `base` local).
- **Descartar**: só com `base` carregada (`null` = estado vazio). Confirmação, depois `E` = cópia de `base`, com `lastCommit = 0`. Entra no Ctrl+Z.
- Ctrl+Z nunca desfaz uma publicação.
- Linhas de `base` calculadas uma vez por `base`; o `diff` é refeito só quando `E` ou `base` mudam.

### Interface (mock, proposta A)

| Estado | O que aparece | Desligado |
|---|---|---|
| Rascunho | "Rascunho · N mudanças sem publicar", "Rascunho salvo neste navegador.", "Revisar" / "Voltar a editar" | |
| Comparando | "Comparando…" | aprovar, descartar, voltar |
| Limpo | "Publicado · sem rascunho" | aprovar, descartar |
| Nunca publicado | "Nada publicado ainda · N mudanças no rascunho"; "Primeira publicação…"; linha: "Tirar do rascunho" | |
| Encontrado ao abrir | "Há edições neste navegador que ainda não foram publicadas." "Os visitantes não as veem." | |
| A confirmar | Linhas com ⚠; "Voltar ao publicado" e "Manter (atualizar)"; "Publicar com N a confirmar"; confirmação "Publicar assim mesmo" | |
| Já publicadas a confirmar | Grupo à parte; não conta nem bloqueia; resolve em Alterações | |
| Publicando | "Publicando…" | aprovar, descartar, voltar |
| Publicado / publicado + novas | Mensagem com hora; "As N mudanças abaixo são novas desde então" | |
| Falha | "Não foi possível publicar. O rascunho continua neste navegador." + "Tentar de novo" | |
| Não carregou | "Rascunho · não comparado"; "Tentar de novo"; sem lista | aprovar, descartar, voltar |
| Publicado mudou | "Ver a diferença atual", "Publicar por cima" | aprovar, voltar |
| Outra aba | "O rascunho mudou em outra aba. Recarregue antes de publicar." + "Recarregar rascunho" | aprovar, descartar, voltar |

- Lista agrupada em Novas, Mudadas e Saem do publicado; o botão do pai mostra "(+N)"; clicar numa linha seleciona o elemento.
- Alterações continua contra a página original. Etiqueta "rascunho" se há linha no `diff` para a chave e propriedade, senão "publicada". `×` passa a "Remover a edição".

### Desvios do mock

| Desvio | Motivo |
|---|---|
| "Encontrado ao abrir" sem data | O estado não guarda uma data |
| Estado "Comparando…" | `published()` pode demorar |
| "As edições desta aba não estão sendo guardadas." | Consequência de não sobrescrever a outra aba |
| "Não foi possível guardar o rascunho." (só com revisão) | A mensagem de hoje fala em publicar |
| Aviso "Textos do site publicam na hora." (com `A.text`) | Eles ficam fora da revisão |
| Linha "A ordem das regras mudou" | Diferença visível sem diferença de valor |

### Adaptadores

- `adapters/example.js`: publicado em `ve.example` (o que já existe continua sendo o publicado), rascunho em `ve.example.draft`. Visitante aplica o publicado; dono (`?owner`) aplica o rascunho se houver.
- `adapters/bm-site.js` (**referência**, fora do critério de pronto: o `edit.js` do host não está no repositório): `load` relê `localStorage['site.style']`; `save` só local; `published` lê `style.json` (404 = `null`, outro erro rejeita); `publish` põe a foto na fila e, no estouro de tempo, tira da fila antes de rejeitar; `styleNow()` devolve só o publicado aprovado; sai o envio ao carregar.

## Testes

| Camada | Cobre |
|---|---|
| Vitest `ve/test/ve-review.test.js` | cada linha da tabela de entradas; limpo ignora `lab`/`orig`; grupos de cópia e estilo; `mov` para cópia removida; id de cópia reaproveitado; `fp` preservado; `base` intacta depois de `revert` e edição; `VE.css(revert(tudo)) === VE.css(base)`; linha de ordem das regras |
| Playwright `ve/e2e/ve-review.spec.js` + `fixtures/review.html`, `review-adapter.js` | cada estado da Interface; visitante não vê o rascunho; `save` não publica; duas abas; `published` rejeita ou fica pendente e o editor abre; chave antiga restaurada continua marcada; `draftBase` (adota, conflito, `'?'`); host que apaga o rascunho igual ao publicado não acusa outra aba; `publish` que rejeita com a foto no ar; sem `publish` nada muda |
| Existentes | `ve-smoke` e `ve-stale` verdes; CSS do bm inalterado |

Nomes `Metodo_Cenario_Esperado`.

## Critério de pronto

- `npm test`, `npx vitest run --config ve/vitest.config.js` e `npx playwright test --config ve/playwright.config.js` verdes, o E2E também com `--repeat-each=3`.
- `ve/README.md` e o cabeçalho de `ve-editor.js` documentam o contrato novo.
- Fragmento em `changelog.d/` com `### Added` e `### Perf`.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1-5 | gen | Standard | Workhorse | lógica de estado, UI e docs |
| Rodar suítes no fim | gen | Mechanical | Executor | rodar comandos e resumir |
| 1-4 | review | Architectural | Architect | publicação e perda de edições |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

> [!DECISION] gh-issue-gate
> Issue-worthy: **Yes** — funcionalidade nova com contrato novo de adaptador, usada por outros hosts.
> Draft to be created (via `gh-issue-gate`); aprovar este plano autoriza criar:
> - **Title**: `feat(ve): review before publishing (S10.3)`
> - **Labels**: enhancement
> - **Milestone**: (none)
> - **Body**:
>   - **Context**: the VE editor publishes `style.json` on every edit.
>   - **Proposal**: keep a local draft, show what differs from the published state, publish only on approval. Adapters opt in with `store.published` and `store.publish`.
>   - **Acceptance criteria**: visitors never receive the draft; approval publishes the whole draft; each change can return to the published value; hosts without the new methods behave as today.

> [!DECISION] phase-intake
> Classification: **meso** `S10.3` under **S10 Editor visual embutível**, target **Unreleased**.
> Current tree: S10 › S10.1, S10.2, S10.7 (done) · **S10.3 (in-progress)** · S10.4, S10.5, S10.6 (registered).
> Fork of an existing row? **No** (linha já registrada).
> - **Option A**: uma leaf, uma branch (recomendada)
> - **Option B**: dividir em S10.3a (lógica e fluxo) e S10.3b (interface)

> [!DECISION] execution
> Method: **Subagent-driven**.
