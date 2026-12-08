---
title: "S10.5 — Aprovar só o marcado e levar ao fonte — design"
type: spec
solution: Layers
status: implemented
created: 2026-12-07
---

# S10.5 · Aprovar só o marcado e levar ao fonte (design)

No painel "Revisar" do `ve/` o dono marca as mudanças, publica só as marcadas na camada de estilo e exporta a lista. Um procedimento do Claude Code usa a lista para gerar o diff ou aplicar a mudança no fonte e tirar da camada o que já foi aplicado.

## Context

O pedido: validar dois modos de gravação, (a) gerar diffs para aplicar a partir de um mock ou artefato e (b) deixar a mudança já aplicada no mock depois de aprovar a lista de itens marcados. Respostas do dono em 2026-12-07:

| Pergunta | Resposta |
|---|---|
| O que são os "1-N mocks" do artefato privado | várias telas dentro de um mesmo HTML (um estado só) |
| Onde a mudança fica gravada na aprovação | na camada de estilo (`style.json`); o CSS do mock muda depois, pelo Claude |
| Mock do painel | aprovado (reproduzido abaixo) |

A linha da leaf previa `data-src` e `patchCss` pelo app Layers. Esse caminho foi trocado: as chaves do editor são caminhos do DOM sem ligação com o arquivo de origem, o Layers não grava o `<style>` de um HTML único, e mover, copiar e texto não viram CSS.

Reuses: `VE.review.diff`, `group`, `revert` e `nextId`; o fluxo de rascunho e publicação da S10.3; a área de exportação por texto já usada no painel.
ADRs ([registro](../../architecture-decisions.md)): 2026-12-05 · Hospedar o editor visual embutível (layers-ve) em `ve/`. Esta leaf acrescenta uma entrada: gravar no fonte passa pelo Claude Code, não pelo Layers.
Out of scope: reescrever o CSS do mock na hora da aprovação; vários arquivos HTML ou vários artefatos; gravar pelo app Layers; os textos do site (`text` do adaptador), que continuam publicando na hora; o guia de embutir e o comando de injeção (S10.6); qualquer arquivo do repositório bm.

## Design: Architecture & Flows

### Topology

```
┌─────────────── artefato / página (dono) ────────────────┐
│ ve-editor.js                                            │
│  Revisar: marcas [NOVO] ─▶ VE.review.split [NOVO, puro] │──▶ store.publish(parcial)
│  Exportar marcadas [NOVO] ─▶ VE.review.list [NOVO]      │         │
└──────────────────────────────┬──────────────────────────┘         ▼
                               │ JSON "ve-changes/1"            style.json
                               ▼                                    ▲
┌──────────────── Claude Code ─────────────────────────────┐        │
│ ve/docs/aplicar-no-fonte.md [NOVO]                       │        │
│  fonte local ou remoto ─▶ diff | branch ─▶ conferir      │        │
│  ve/tools/ve-trim.mjs [NOVO] ─▶ VE.review.trim [NOVO] ───┼────────┘
└──────────────────────────────────────────────────────────┘
```

O contrato do adaptador não muda: `store.publish` recebe um estado v4, agora possivelmente parcial.

### Fluxo

```
rascunho (inteiro) ──┬── marcadas ──▶ publicado novo = publicado + marcadas
                     └── não marcadas ──▶ seguem no rascunho, visíveis só para o dono

lista ──┬─▶ "só o diff": patch num arquivo; o fonte não muda
        └─▶ "aplicar": branch ─▶ conferir estilo computado ─▶ push/PR (com OK)
                                  └─▶ publica mock + style.json podado (com OK)
```

### Mockup aprovado

```
┌─────────────────────────────────────────────────────┐
│ Rascunho · 4 mudanças sem publicar [Voltar a editar]│
├─────────────────────────────────────────────────────┤
│ [-] Marcar todas                     3 de 4 marcadas│
│ Mudadas · 3                                         │
│ [x] MUDOU  Título da capa     [Voltar ao publicado] │
│            cor: #111 → #c33                         │
│ [x] MUDOU  Chip de filtro     [Voltar ao publicado] │
│            [celular] fonte: 14px → 13px             │
│ [ ] MUDOU  Rodapé             [Voltar ao publicado] │
│            margem: 24px → 8px                       │
│ Novas · 1                                           │
│ [x] NOVA   estilo Destaque    [Voltar ao pub. (+2)] │
│       └ Botão principal       segue o estilo        │
│       └ Pílula de produto     segue o estilo        │
├─────────────────────────────────────────────────────┤
│ [Publicar 3 de 4]  [Exportar 3 marcadas]            │
│ [Descartar rascunho]                                │
└─────────────────────────────────────────────────────┘
┌─────────────────────────────────────────────────────┐
│ ✓ Publicado às 14:32: 3 mudanças. 1 segue rascunho. │
│   [Exportar o que foi publicado]                    │
│ Copie e entregue ao Claude Code:                    │
│ ┌─────────────────────────────────────────────────┐ │
│ │ { "format": "ve-changes/1", "changes": [ … ] }  │ │
│ └─────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────┘
```

## Implementation Outline

- **1** — Funções puras de separar, listar, tirar entradas e podar → `VE.review.split`, `list`, `entries`, `drop`, `trim`, `rebase` e `ve/test/ve-select.test.js`.
- **2** — Marcas, publicação parcial, exportação, recusas e rascunho depois da poda → `ve-editor.js`, `ve-editor.css`, `ve/e2e/ve-select.spec.js`.
- **3** — Poda pela linha de comando e procedimento → `ve/tools/ve-trim.mjs`, `ve/docs/aplicar-no-fonte.md`.
- **4** — Documentação, decisão e changelog → `ve/README.md`, cabeçalho de `ve-editor.js`, `docs/architecture-decisions.md`, nota em `ve/docs/proposta-arquitetura.md`, fragmento.

## Abordagens

| Opção | Ganha | Perde | Escolha |
|---|---|---|---|
| Publicar o marcado na camada; Claude leva ao fonte | Pequeno; vale para fonte gerado por build; cobre mover, copiar e texto | O CSS do mock só muda num segundo passo, com IA | **Escolhida** |
| Reescrever o CSS do mock na aprovação | Mock já limpo | Só serve para HTML escrito à mão e estilo; regra compartilhada muda outros elementos; um build apaga | Não |
| Anexar o CSS gerado num `<style>` do mock | Simples | Seletores `body > …` com `!important` no fonte | Não |
| Layers grava no fonte (`data-src` + `patchCss`) | Sem IA | Faltam as marcas de origem; mexe no app; não cobre estrutura nem texto | Não |

## Desenho

### Seleção

- A unidade é o grupo de `VE.review.group`: a linha pai leva as filhas. Só a linha pai tem caixa.
- A linha "Ordem das regras" não tem caixa. Ela mostra "vai junto quando tudo está marcado": numa publicação parcial ela não vai. Marcá-la sozinha deixaria a diferença no rascunho.
- A seção "Já publicadas, a confirmar" não tem caixa.
- Tudo começa marcado. Guardam-se só as desmarcadas, pelo `rid` da linha pai, em `localStorage['<uiKey>.off']`: chave de interface, fora do estado v4.
- A lista é reduzida aos `rid` de linhas pai que existem agora em três momentos: ao carregar, depois de uma publicação e ao descartar o rascunho. Assim uma edição nova nunca nasce desmarcada por causa de uma marca antiga. Uma linha pai que vira filha segue o novo pai.
- Depois de "Ver a diferença atual", as linhas que desfazem mudanças feitas fora começam marcadas, como hoje.
- "Marcar todas" tem três estados. A contagem "k de m marcadas" ignora a linha de ordem.
- As caixas ficam ativas enquanto o publicado está lido e não há publicação em curso, inclusive com "O publicado mudou".

### Publicação parcial

> As-built: see D5

`VE.review.split(pub, draft, off)` → `{ state, rows, lost, leaked, k, m }`, pura:

- `left` = linhas (pai e filhas) dos grupos desmarcados, mais a de ordem das regras.
- Sem grupo desmarcado, `state` é uma cópia do rascunho.
- Com grupo desmarcado, `state = VE.review.revert(pub, draft, left).state`.
- `rows` = `diff(pub, state)`: o que de fato vai ao ar. A exportação e a mensagem de sucesso usam `rows`, nunca as marcas.
- `lost` = linhas marcadas que ficaram fora de `rows`; `leaked` = linhas de `rows` que não estavam marcadas. Com uma das duas não vazia, publicar é recusado.

O caso conhecido: uma cópia marcada usa um estilo novo desmarcado. Reverter o estilo o tira também de dentro da cópia (`lost`).

Verificado em 2026-12-07 por um teste descartável: fora essa dependência entre grupos e a ordem das regras, `diff(pub, state)` é exatamente o marcado e `diff(state, draft)` é o resto, para todos os tipos de linha.

No painel, `rvApprove` publica `split(...).state`. O rascunho guardado não muda. Depois do sucesso, o publicado em memória e a base (`draftBase`) passam a ser o estado enviado, e `rv.found` continua verdadeiro se sobrou linha. A conferência após erro compara com o estado enviado.

Numa publicação parcial as regras saem na ordem do publicado; uma mudança marcada pode render diferente no ar quando atalho e propriedade longa ou seletores sobrepostos dependem da ordem. `lab`, `fp` e `orig` de elementos não publicados podem ir no arquivo publicado; eles não aplicam nada.

*As-built:* não aplicar nada não basta, porque o `style.json` é público: o texto de uma edição desmarcada não vai ao ar. `fp` e `lab` são lidos da página com o rascunho aplicado, e o trecho de um ancestral, de um destino de movimento ou de uma cópia cita o texto de dentro. Por isso, com alguma linha de texto desmarcada, o que ainda não é público vai sem o trecho da página: `fp` sem `x`, `lab` e o `rotulo` de uma ordem só com `tag.classes · ` (um rótulo em outro formato sai), e sem o `orig` de texto de elemento de cópia. O rascunho guarda os valores inteiros. Um `fp` publicado sem `x` casa pela tag, classes e idioma, então não cria linha "a referência mudou"; `trim` e `rebase` ignoram o `rotulo`. Custo: nesses itens a lista exportada não traz o texto no `label`, e quem adota o publicado não compara o texto de um elemento sem classe.

*As-built, limite:* um texto que não é mais linha do rascunho (desfeito ou voltado ao publicado), ou a primeira versão de um texto reescrito, pode seguir em `fp`, `lab` ou `rotulo` de um elemento carimbado enquanto ele estava na página, e ir numa publicação posterior, total ou parcial. É assim desde a S10.3 e não é coberto aqui.

### Botões e recusas

> As-built: see D3, D4

| Marcadas | "A confirmar" entre as marcadas | Rótulo do botão de publicar |
|---|---|---|
| todas | 0 | Aprovar e publicar (como hoje) |
| todas | q | Publicar com q a confirmar (como hoje) |
| k de m | 0 | Publicar k de m |
| k de m | q | Publicar k de m (q a confirmar) |
| nenhuma | — | Publicar 0 de m, desativado, com "Marque ao menos uma mudança." |

| Situação | Comportamento |
|---|---|
| Nenhuma marcada | Publicar e Exportar desativados |
| Item marcado depende de um desmarcado (`lost` ou `leaked`) | Publicar desativado: "“<item>” depende de uma mudança desmarcada. Marque o que ele usa ou desmarque-o." |
| Item marcado "a confirmar" | A confirmação atual, "Publicar assim mesmo". Item desmarcado não conta |
| "O publicado mudou", com alguma desmarcada | Só "Ver a diferença atual". "Publicar por cima" some: ele gravaria nas desmarcadas o valor antigo por cima do que mudou fora. A guarda fica dentro de `rvApprove`, porque a confirmação e a retentativa chamam `over` direto |
| "O rascunho mudou em outra aba", publicado ilegível ou publicação em curso | Publicar e Exportar bloqueados, mensagens atuais |
| Falha ao publicar (inclui artefato público, que não grava arquivos) | Mensagem atual com "Tentar de novo"; as marcas ficam |

*As-built:* há uma segunda frase de recusa, só para `leaked` sem `lost`. Quando uma linha marcada remove o mesmo estilo, a primeira frase nomeia o grupo dela. Sem essa linha, o texto é: "“<item>” iria ao ar sem estar marcada. Marque-a ou desmarque o que depende dela."

Mensagem de sucesso de uma publicação parcial: "Publicado às HH:MM: k mudanças. N seguem no rascunho." Numa publicação total o texto de hoje fica.

Sem `store.published` e `store.publish` o editor não tem revisão, e nada muda.

### Lista exportada

`VE.review.list(pub, draft, rows, mq)` → objeto; o botão o escreve num campo só de leitura na vista de revisão, já selecionado ("Exportado: copie o texto.").

```json
{
  "format": "ve-changes/1",
  "exportedAt": "2026-12-07T14:32:00.000Z",
  "media": { "b": "", "d": "(min-width: 861px)", "m": "(max-width: 860px)" },
  "changes": [
    { "rid": "[\"css\",\"b\",\"#capa > h1:nth-child(1)\",\"color\",\"\"]", "kind": "css", "op": "change",
      "scope": "b", "media": "", "sel": "#capa > h1:nth-child(1)", "label": "Título da capa",
      "prop": "color", "from": "#111", "to": "#c33", "val": "#c33" }
  ],
  "styles": {}
}
```

- Entram as linhas de `split(...).rows`, pai e filhas. `ref` e ordem das regras ficam fora: não há o que aplicar.
- `val` é o valor cru do estado (`to` é só o texto de tela). Em `move`, `{to, i}`; em `order`, o objeto inteiro.
- `copy` leva `added` e `removed`, cada um com `{id, cpKey}`, para ligar a cópia aos seletores das linhas filhas.
- `style`, `style-def` e `style-name` levam o `id`, e `styles` traz a definição de cada um citado.
- "Exportar o que foi publicado" usa as linhas da última publicação desta sessão e some com a mensagem de sucesso. Depois disso, `ve-trim.mjs --list <style.json>` gera a lista de tudo que está publicado.
- "Importar" continua recusando este formato ("Nada para importar.").
- O "Exportar" que já existe (`bm-site-edits/1`) não muda.

### Entradas e poda

A poda não usa `revert`: reverter uma linha `copy` ou de estilo apaga mais que o pedido. Ela trabalha sobre **entradas**, as folhas do estado:

| Entrada | Caminho | Valor comparado |
|---|---|---|
| CSS | `els`/`pat` · escopo · chave · propriedade | texto |
| Ocultar, ordem, mover | `del`/`ord`/`mov` · escopo · chave | o valor inteiro |
| Cópia | `dup` · escopo · chave · **um id** | existência, mais tudo sob `cpKey(chave, id)` e os movimentos para dentro dela |
| Texto | `txt` · chave · atributo | texto |
| Uso de estilo | `use` · chave · id | existência |
| Propriedade de estilo | `sty` · id · escopo · propriedade | texto |

`VE.review.entries(state)` lista as entradas e `VE.review.drop(state, ids)` devolve uma cópia sem elas. Tirar uma cópia leva o que está sob o `cpKey`, os `mov` com destino dentro dela (a mesma regra de `movesInto`) e os `lab`, `fp` e `orig` sob o `cpKey`, para que `nextId` não herde sobras. Um estilo que fica sem uso e sem propriedade sai junto.

`VE.review.trim(state, applied)` → `{ state, kept }`. `applied` é a lista só do que foi **aplicado no fonte e conferido**, nunca a lista inteira:

- entrada presente com o mesmo `val`: sai;
- ausente, ou com `val` diferente (o dono mudou depois): fica e entra em `kept`;
- cópia: sai o id só se tudo sob ele estiver em `applied` com o mesmo valor;
- estilo, nas duas direções: um uso sai só se **todas** as propriedades do estilo, em todos os escopos, estiverem em `applied` com o mesmo valor; uma propriedade sai só se todos os usos também saírem. Senão ficam em `kept`;
- linhas `op: "remove"` não têm o que podar.

`ve/tools/ve-trim.mjs <style.json> <aplicadas.json>` escreve o estado podado na saída padrão e `kept` na saída de erro. Sai com 1 se `kept` não estiver vazio e com 2 se a entrada for inválida. Com `--list <style.json> --media d=<consulta>,m=<consulta>` escreve a lista `ve-changes/1` de todo o publicado. Sem `--media` sai com 2: o padrão do runtime (981/980 px) pode não ser o da página.

### Rascunho depois da poda

> As-built: see D1, D2, D4

Sem tratamento, o rascunho do dono (que ainda tem o que foi podado) republicaria tudo: cópias em dobro e regras `!important` por cima do fonte. Nada sai do rascunho sozinho ([contrato do `ve/`](../../../ve/CLAUDE.md)): o dono decide.

- A base passa a guardar também o estado publicado, em `localStorage['<uiKey>.base']`, gravado junto com `draftBase`. Ela só vale se o hash dela for igual ao `draftBase`; senão, ou sem a chave, tudo fica como hoje.
- `VE.review.rebase(base, pub, draft)` → `{ gone, clash }`, pura: das entradas que estão na base e não estão mais no publicado, `gone` são as que o rascunho ainda tem com o valor da base; `clash`, as que o dono mudou depois.
  - *As-built:* o retorno é `{ gone, clash, onlyLost }`. Os valores e os usos de um estilo andam juntos: um uso só fica em `gone` com todos os valores como estavam, e um valor não fica em `gone` enquanto um uso dele não estiver. Uma cópia que guarda uma entrada `clash` fica em `clash`.
  - *As-built:* `onlyLost` é falso quando o publicado ganhou ou mudou uma entrada, ou quando um estilo publicado é novo ou foi renomeado em relação à base. É o "só perdeu entradas" da escolha abaixo.
- Rascunho igual à base (publicação total): o editor adota o publicado, como hoje. Nada muda.
- Com `gone` não vazio, a revisão mostra, ao abrir e antes de qualquer outro aviso: "N itens saíram do publicado (foram para o fonte?)." com **[Tirar do rascunho]** e **[Manter]**. Publicar fica bloqueado até a escolha.
- "Tirar do rascunho" aplica `drop` das `gone` (entra no Ctrl+Z). "Manter" as deixa, desmarcadas.
- As `clash` ficam no rascunho, desmarcadas na linha pai do grupo, com a nota na linha "saiu do publicado; publicar pode duplicar o que já está no fonte" (a nota vale nesta sessão).
- Depois da escolha, se o publicado só perdeu entradas, `draftBase` e `.base` passam a ser o publicado lido. Se ele também ganhou ou mudou valores, segue o aviso de hoje, "O publicado mudou".
- Com `gone` vazio, o comportamento é o de hoje.
- *As-built:* "Publicar por cima" não é oferecido quando o publicado perdeu uma entrada que o rascunho ainda tem, em relação à `.base` ou ao publicado que esta aba leu, mesmo com tudo marcado; a retentativa de uma publicação por cima também some. A segunda comparação não usa a chave `.base`. Limite: sem a chave, uma retirada anterior à leitura da aba não é percebida, e o botão aparece como antes.

### Procedimento do Claude Code

> As-built: see D6

`ve/docs/aplicar-no-fonte.md`, com estes passos e limites:

1. **Entradas:** a lista exportada (ou a de `--list`), o fonte (pasta local ou repositório remoto, clonado numa pasta nova) e o modo. No modo "aplicar", se alguma linha não está no `style.json` publicado, não começar: pedir que o dono publique no editor. O modo "só o diff" aceita rascunho.
2. **Localizar:** abrir o mock com a camada e resolver cada `sel` na página. Fonte gerado por build: editar as entradas do build, nunca a saída.
3. **Modo "só o diff":** editar numa cópia, escrever um `.patch` e deixar o fonte intocado. Nada é podado.
4. **Modo "aplicar":** branch nova e commit. Ocultar vira CSS, nunca remoção do elemento. Nenhum atributo `data-ccm-*` vai para o fonte.
5. **Conferir**, nas larguras de desktop e de celular, para **toda** linha e também para as chaves que **ficam** na camada: elemento atingido e estilo computado antes e depois. Copiar ou mover no fonte desloca chaves `nth-child`; se alguma chave restante passar a apontar para outro elemento, parar e relatar.
6. **Podar** só o que foi aplicado e conferido.
7. **Publicar:** push, PR e a publicação do mock com o `style.json` podado, numa única versão, só com OK explícito. Reler o publicado logo antes; se `VE.review.form` diferir do estado que foi podado, abortar e refazer (no artefato, `base_version` recusa o conflito). Em release com CSS embutido (`build.py --release`), refazer o build.
8. **Recusar e relatar, sem adivinhar:** seletor sem elemento ou com rótulo que não bate; regra de origem usada por elementos fora da mudança (criar uma regra restrita e dizer); mudança que o fonte não permite expressar (fica na camada); `op: "remove"` (nada a fazer no fonte).

### Fora do `ve/`

Só documentação: a entrada na ADR e a linha da leaf. Nenhum código, teste ou config da raiz.

## Testes

| Camada | Cobre |
|---|---|
| Vitest `ve/test/ve-select.test.js` | `split`: para subconjuntos de um estado com todos os tipos, o publicado traz só o marcado e o resto continua na diferença; primeira publicação; `VE.css(state)` sem declaração desmarcada; ordem das regras; cópia marcada com estilo desmarcado dá `lost`. `list`: `val`, `added`/`removed` com `cpKey`, `ref` e ordem fora, `styles`. `trim`: sai o igual; fica o de valor mudado (inclusive `move` com o mesmo rótulo); cópia antiga não exportada sobrevive; cópia com filha mudada e propriedade de estilo com outro uso ficam; propriedade recusada mantém o uso; cópia tirada leva o movimento para dentro dela e `nextId` não herda sobras. `rebase`: item podado entra em `gone`; item mudado depois fica em `clash` |
| Playwright `ve/e2e/ve-select.spec.js` | padrão tudo marcado e rótulos de hoje; desmarcar e publicar só o marcado; o resto segue na lista; marcas sobrevivem ao recarregar; nenhuma marcada; "a confirmar" só das marcadas; "publicado mudou" parcial sem "Publicar por cima"; falha mantém marcas; lista exportada e "Exportar o que foi publicado"; publicação parcial, poda do publicado e recarga mostram o aviso; "Tirar do rascunho" não republica o podado e Ctrl+Z traz de volta; "Manter" deixa desmarcado e o aviso não volta |
| Manual | uma execução do procedimento sobre uma fixture, nos dois modos, registrada no relatório da leaf |
| Existentes | `ve-keys`, `ve-mark`, `ve-review`, `ve-smoke`, `ve-stale` sem edição |

Nomes `Metodo_Cenario_Esperado`.

## Critério de pronto

- `npm test`, `npx vitest run --config ve/vitest.config.js` e `npx playwright test --config ve/playwright.config.js` verdes, o E2E novo também com `--repeat-each=3`.
- Baseline do site bm inalterado (9671 bytes, sha256 `877d40e401e3f248…`).
- `ve/README.md` e o cabeçalho de `ve-editor.js` documentam as marcas, `split`, `list`, `entries`, `drop`, `trim`, `rebase`, a chave `.base`, o formato `ve-changes/1` e o procedimento.
- Fragmento em `changelog.d/` com `### Added` e `### Perf` (estimado: `split` é memorizado pelo rascunho, pelas marcas e pelo publicado, e só roda quando um deles muda e há desmarcada; `list` roda no clique; por repintura, uma consulta num `Set` por grupo).

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| 1, 2 | gen | Standard | Workhorse | funções puras sobre o diff e UI |
| 3, 4 | gen | Standard | Workhorse | ferramenta pequena e docs |
| Rodar as suítes no fim | gen | Mechanical | Executor | rodar comandos e resumir |
| 1, 2. Revisão por task | review | Architectural | Architect | verifier ≥ generator |
| Pre-merge review | review | Architectural | Architect | verifier ≥ generator |

> [!DECISION] gh-issue-gate
> Issue-worthy: **Yes** — recurso novo em mais de 2 arquivos.
> Draft to be created (via `gh-issue-gate`):
> Title: feat: approve selected visual edits and export them for the source
> Labels: enhancement
> Milestone: (none)
> Body:
> ## Context
> The visual editor publishes the whole draft or nothing, and its edits never reach the mock's source files.
> ## Proposal
> Mark changes in the review panel, publish only the marked ones to the style layer, export them as a list, and apply that list to the source through a Claude Code procedure.
> ## Acceptance criteria
> - [ ] Publish only the marked changes; the rest stays in the draft
> - [ ] Export the marked or just published changes as `ve-changes/1`
> - [ ] Procedure produces a patch or a branch and trims the applied items from the layer
> - [ ] Trimmed items never return to the layer without the owner's action

## As-built deviations

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| D1 | Rascunho depois da poda | Cada entrada igual à base sai sozinha | Valores e usos de um estilo, e uma cópia com o que ela guarda, saem ou ficam juntos | spec-error | impl, review | 8863507, 33601c2 |
| D2 | Rascunho depois da poda | `rebase` devolve `{ gone, clash }` | Devolve também `onlyLost`, falso com estilo novo ou renomeado fora | spec-error | impl, review | 33601c2 |
| D3 | Botões e recusas | Uma frase de recusa | Segunda frase para `leaked` sem `lost` | spec-error | impl | 7925366 |
| D4 | Botões e recusas, Rascunho depois da poda | "Publicar por cima" com tudo marcado | Não aparece quando o publicado perdeu uma entrada que o rascunho ainda tem | review-finding | review | f0a6094 |
| D5 | Publicação parcial | `lab`, `fp` e `orig` vão ao publicado | Com texto desmarcado, os trechos de página ainda não públicos ficam fora | spec-error | review | d7daca9 |
| D6 | Procedimento do Claude Code | Passos 1 e 5 | Passo 1 nomeia a lista de cada modo e confirma a lista antes de pedir publicação; passo 5 resolve cada chave que fica e compara elemento e texto | review-finding | review, real-run | 316a41d |

Adiado: `sameFp` só tolera texto ausente no lado publicado, e entre dois dispositivos pode surgir uma linha "a referência mudou". Nada se perde nem se duplica.
