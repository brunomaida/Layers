---
title: "S10.7 — Testes da checagem de edições velhas — design"
type: spec
solution: Layers
status: implemented
created: 2026-12-05
---

# S10.7: testes da checagem de edições velhas do `ve/`

Pedido: [text spec](../../text-specs/2026-12-05-s10-7-checagem-velhas.md).

Cobrir a checagem de edições velhas de `ve/ve-editor.js` com E2E Playwright e corrigir, no mesmo arquivo, os defeitos que fazem um aviso voltar, sumir ou aparecer sem motivo.

## Context

A checagem marca "N a confirmar" quando o alvo de uma edição sumiu ou mudou. Ela não tem nenhum teste, e a S10.3 (revisão antes de publicar) parte dela. O contrato está em `ve/CLAUDE.md`: **nada apagado sozinho; só a ação do dono descarta ou atualiza.**

Defeitos reproduzidos em 2026-12-05 com scripts descartáveis (D1 e D2 por mim; D3 e o segundo gatilho de D2 pela revisão em Opus):

| # | Passos | Hoje | Esperado |
|---|---|---|---|
| D1 | Edição marcada "Mudou" → Descartar → editar o mesmo elemento | O aviso volta. Sem `fp`, fica; com `fp`, some sozinho na edição seguinte | Sem aviso: a edição é nova |
| D2 | Manter → Ctrl+Z, ou Importar → Ctrl+Z → duas edições em outros elementos | A 1ª grava a `fp` do elemento errado; na 2ª o aviso some | O aviso fica até o dono agir |
| D3 | Copiar e colar uma edição antiga marcada, ou reeditar chave com rótulo órfão | A chave nova nasce marcada e é confirmada sozinha depois | Chave nova não é marcada |

D2 quebra o contrato. D2 e D3 foram achados na própria leaf e aprovados com esta spec.

> As-built: see DV1

Causa:
- `LEG` (chaves sem `fp`) só é recalculado ao abrir e ao importar. `restore()` (undo e redo) não o recalcula, então `stampNew()` carimba uma chave antiga restaurada (D2).
- `E.lab[k]` e a entrada em `LEG` sobrevivem à saída da chave (D1).
- A checagem roda antes de `stampNew()` e lê o rótulo de qualquer chave sem `fp`, inclusive as recém-criadas (D1 com `fp`, D3).

Reuses: `ve/playwright.config.js`, `ve/tools/serve.mjs`, `ve/fixtures/bm-style.v3.json` (só leitura), `ve/adapters/example.js` como modelo do adaptador de teste, `VE.hsh` (chave de cópia).
ADRs: 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`.
Out of scope: formato do estado, `ve-runtime.js`, visual do editor, qualquer arquivo da raiz fora de docs e `changelog.d/`, itens pendentes de `ve/docs/comparacao-layers-ve.md`.

## Design: Architecture & Flows

Os testes são caixa-preta: semeiam o `localStorage`, abrem o editor e leem o DOM e o estado salvo. Nenhuma API nova.

### Topology (micro)

```
┌─────────────────────┐  seed estado   ┌──────────────────────────┐
│ ve-stale.spec.js    │ ─────────────▶ │ fixtures/stale.html      │
│   [NOVO]            │                │ + stale-adapter.js [NOVO]│
│                     │ ◀───────────── │   ve-runtime.js          │
└─────────────────────┘  DOM + estado  │   ve-editor.js [EDIT]    │
          │                            └──────────────────────────┘
          │ lê 6 chaves e rótulos reais
          ▼
┌─────────────────────┐
│ bm-style.v3.json    │  (não é alterado)
└─────────────────────┘
```

### Fluxo corrigido

```
edição ──▶ applyAll ──▶ checagem ──▶ commit ──▶ stampNew
                          │                       │ chave saiu do estado:
                          │ rótulo só vale        │ apaga fp, lab e LEG
                          │ para chave em LEG     │
                          │ (parte 3)             ▼ (parte 1)
undo/redo ──▶ restore ──▶ recalcula LEG ──▶ applyAll ──▶ checagem   (parte 2)
```

## Abordagens

| Opção | Ganha | Perde | Escolha |
|---|---|---|---|
| E2E Playwright em `ve/` | Sem mudar API nem dependências; DOM real | Roda à mão, fora do gate de commit | **Escolhida por você** |
| Unit no Vitest com jsdom | Entra no gate de commit | API nova no editor e dependência na raiz | Não |

## Desenho

### Correção (`ve/ve-editor.js`)

> As-built: see DV1, DV2

As três partes são um conjunto e vão no mesmo commit: a 1 sozinha reabre D2, e a 3 sem a 1 deixa D1 permanente.

1. `stampNew()`: para cada chave que tinha `fp` ou estava em `LEG` e saiu do estado, apagar `E.fp[k]`, `E.lab[k]`, a entrada em `LEG` e as entradas de `E.orig` dessa chave nos três escopos e no texto. Casar o prefixo **com a barra final** (`<escopo>|k|` e `txt|k|`), senão a limpeza alcança os descendentes e os ids com o mesmo prefixo (`#cv` e `#cv2`). Sem essa limpeza, a reedição mostra como "de" o valor do elemento antigo, e `setTxt` descarta um texto igual ao antigo. Chaves de "Todos iguais" (`pat`) não entram nesse conjunto.
2. `restore()`: chamar `legacy()` logo após `setE()`.
3. `staleCheck()`: ler o rótulo só de chave antiga: `E.fp[k] || (LEG.has(k) ? fpLab(E.lab[k] || ordLab(k)) : null)`. Isso exige que todo estado vindo de fora passe por `legacy()`: abrir, importar, undo e redo (parte 2) e o ramo de erro do `store.load`, que hoje não chama e passa a ser `() => { E = R.e; legacy(); }`.

Consequências declaradas:
- A cópia colada de uma edição marcada **não** é marcada: o dono a criou sobre o elemento atual. A original continua marcada, inclusive a linha "cópias" que o colar cria nela.
- Um estado já salvo com rótulo e "de" órfãos de um descarte anterior mantém os dois textos velhos na lista de Alterações. É só o texto; não há aviso.

### Decisão: chave esvaziada conta como descarte

Com a parte 1, qualquer ação que tira a última edição de uma chave antiga conta como descarte, e a edição seguinte nela não é marcada. Todas são ações do dono e o Ctrl+Z desfaz.

- **Uma chave**: apagar o valor de um campo, deslocar de volta a zero, olho da árvore, texto igual ao original, "Voltar ao lugar", "Ordem original", "Voltar ao bloco de origem" (ou mover de volta para casa), limpar as edições dos selecionados, tirar um estilo, remover uma cópia.
- **Em lote**: excluir um estilo, "Restaurar removidos", "Apagar todas".

Alternativa descartada: só "Descartar" e o `×` limparem, o que exigiria rastrear a origem da remoção.

### Fixtures

- `ve/fixtures/stale.html`: três blocos. `#cv` e `#soc` imitam o site **depois** da mudança; `#lab` tem os elementos dos casos sintéticos.
- `ve/fixtures/stale-adapter.js`: estado em `localStorage`, contador de chamadas de `store.save`, `lang` e `legacyLang` vindos da query (`?lang=pt-BR&legacy=pt-BR`) e `?loadfail`, que faz o `store.load` falhar.

### Casos (`ve/e2e/ve-stale.spec.js`)

A semente do caso publicado é **um subconjunto**: as 6 chaves e rótulos reais de `bm-style.v3.json` (os mesmos do relatório, 5 `del` e 1 `txt`) mais controles nomeados que não podem ser marcados. Cada chave semeada gera uma linha só, porque o badge conta linhas.

| Grupo | Verifica | Hoje |
|---|---|---|
| Site publicado | Badge com exatamente 6; 1 "Mudou" (`p.cv-h` virou `p.cv-t`) e 5 "Não encontrado"; controles sem aviso | passa |
| Somente leitura | Abrir e ver Alterações: zero `save`; a string da chave de estado no `localStorage` e `ed.json()` iguais antes e depois (não comparar com a semente nem o `localStorage` inteiro: `norm` reordena e a UI grava `ve.ui`) | passa |
| Tag e classe | Outra tag ou outra primeira classe marca; `fp` sem classe contra elemento com classe marca; classe de estado é ignorada; mesma classe com texto novo não marca | passa |
| Texto sem classe | Marca no mesmo idioma (string exata); não marca em outro idioma, com edição de texto na chave, com prefixo igual ou texto vazio | passa |
| Estado antigo | Leitura de `lab` e de `rotulo` de ordem; parser `fpLab` aceita o prefixo `todos iguais: `; sem `legacyLang` o texto não conta, com ele conta | passa |
| Estrutura | Contagem de itens da ordem; `pat` sem elemento; destino de "mover" ausente (mensagem própria); cópia de outra largura é ignorada | passa |
| Ações do dono | Descartar remove só aquela alteração; Manter reescreve `fp` e `lab`; Ctrl+Z restaura o aviso | passa |
| Carimbo | Edição nova ganha `fp`; chave antiga não é carimbada por outra edição; `fp` órfã é apagada | passa |
| Guardas | Descartar, "Apagar todas" e "Restaurar removidos" → Ctrl+Z → duas edições: aviso continua | passa |
| D1 | Descartar e reeditar não marca, com e sem `fp`; ler o badge **logo após** a reedição; o "de" da lista é o valor do elemento atual (semente com uma linha só e `orig` diferente do estilo calculado) | **falha** |
| D2 | Manter → Ctrl+Z, Importar → Ctrl+Z e `store.load` com falha → duas edições: aviso continua e nenhuma `fp` é gravada na chave antiga | **falha** |
| D3 | Colar chave marcada: as linhas da cópia (CSS e "mudou de bloco") não têm `.is-stale`; o badge conta só a original (linha CSS e linha "cópias"), logo após colar e depois de outra edição. Rótulo órfão no estado não marca na reedição | **falha** |

Nomes no padrão `Metodo_Cenario_Esperado`. Cuidados da automação:
- `commit()` junta edições com menos de 400 ms: esperar entre passos que precisam de undo separado.
- Ctrl+Z é ignorado com o foco num campo: usar `#edx-undo`.
- A lista Alterações só é desenhada aberta: clicar em `#edx-stale` antes de ler as linhas.

### Critério de pronto

> As-built: see DV1

- Antes da correção: D1, D2 e D3 falham, o resto passa.
- Depois: `npx playwright test --config ve/playwright.config.js` todo verde, também com `--repeat-each=3`.
- `npm test` e `npx vitest run --config ve/vitest.config.js` verdes; o baseline de CSS não muda.
- Fragmento em `changelog.d/` com `Fixed` (D1, D2, D3, cada um com `Root-cause` e `Regression-test`) e `### Perf` N/A.

## Implementation Outline

- **1** — Fixtures e testes de caracterização → `stale.html`, `stale-adapter.js` e os casos que passam hoje.
- **2** — Testes de D1, D2 e D3 vermelhos, depois as três partes num commit → `ve-editor.js` e testes verdes.
- **3** — Docs → changelog e, se a lista de arquivos pedir, `ve/README.md`.
- **4** — Gates → rodar as três suítes e reportar a saída.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1 | gen | Standard | Workhorse | autoria de testes e fixtures |
| 2 | gen | Standard | Workhorse | correção de estado e testes de regressão |
| 3 | gen | Standard | Workhorse | prosa de docs |
| 4 | gen | Mechanical | Executor | rodar comandos e resumir com `exit_code` |
| 2 | review | Architectural | Architect | defeito que apaga aviso sozinho |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

## Gates do processo

| Gate | Decisão |
|---|---|
| Issue no GitHub | Não: defeitos achados e corrigidos na mesma branch |
| Fase | `S10.7` (meso, sob S10), com a correção de D1, D2 e D3; Unreleased |
| Execução do plano | Subagent-driven |

## As-built deviations

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| DV1 | § Context, § Correção, § Critério de pronto | Três defeitos (D1 a D3) e correção em três partes | Quarto defeito (D4): uma chave antiga marcada só pelo rótulo da ordem era confirmada sem ação do dono (deslocar, Ctrl+C, refazer a ordem). `legacy()` passou a copiar esse rótulo para `E.lab` em memória | review-finding | review | c78176e |
| DV2 | § Correção, D3 | As três partes bastam para a cópia colada não ser marcada | Colar em outro escopo de largura ainda marcava a cópia após undo/redo ou recarga; `pasteCopy` passou a gravar a `fp` da cópia a partir do elemento de origem | review-finding | review | c78176e |

Adiado, sem leaf própria:

- S10.3: o rótulo copiado para `E.lab` (DV1) vai junto na próxima gravação. Editar e desfazer num estado com chave só de ordem salva um estado que difere do publicado só por `lab`; a revisão antes de publicar vai mostrar essa diferença. `bm-style.v3.json` não tem `ord`.
- O painel de mover mostra o rótulo antigo e a mensagem de `copy()` mostra o atual (só texto).
- Estado editado à mão com chave órfã de cópia: colar pode reusar o mesmo id.
- Sem teste: ids irmãos com o mesmo prefixo na limpeza de `orig`; `ed.json()` ao abrir um estado só de ordem (difere pelo `lab` de DV1).
