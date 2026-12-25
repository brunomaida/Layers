---
title: "S12 — Mesa de luz: spec geral"
type: spec
solution: Layers
status: draft
created: 2026-12-25
---

# S12 — Mesa de luz: spec geral

Define a arquitetura, os contratos entre as 12 folhas, a ordem, a chave da tela nova e o aceite. Cada folha ainda ganha spec e plano próprios.

## Contexto

O pedido, a régua completa e o inventário (58 funções do Layers e 42 do ve) estão no [text-spec](../../text-specs/2026-12-25-s12-light-table-redesign.md) e não se repetem aqui. O desenho está em [docs/design/s12-light-table](../../design/s12-light-table/README.md). `develop` continua em `bce8604`, a base do inventário.

O código contradiz o text-spec em cinco pontos. Vale o que está aqui:

| # | O text-spec diz | O código mostra | Efeito |
|---|---|---|---|
| T1 | A resposta do Claude volta como `ve-changes/1` e entra na pilha | O import do ve recusa essa lista (`ve/ve-editor.js:3585`). Ela aponta caminhos do DOM; o app usa `arquivo\|seletor\|linha` | Dois formatos (C6) |
| T2 | `@media` responde à janela; aceitar o limite | `@container` no shadow root segue a largura do host (testado no Chromium 159) | Larguras sem iframe no app (C7) |
| T3 | S12.6 depende de S12.1, S12.2 e S12.4 | A parte do ve usa a barra da S12.8 | Dependência acrescentada |
| T4 | A exceção ao visual congelado é só para a tela nova | O modo embutido (S12.3) esconde a barra superior da tela atual | A exceção cobre os dois |
| T5 | Um arquivo puro copiado para os dois lados | O ve é entregue em três arquivos, que `ve-inject` e cada host carregam um a um | A cópia vai como bloco dentro de `ve-editor.js` (C5) |

- **Reuses:** `parseSheet`, `patchCssAt`, `scopeAst`, `mergeLayoutChanges`, `getPending`/`setPending`, `ACTIONS` (`lib/layers-core.js`); `buildMockDom`, `mountMockDom`, `scanRoot`, `scene`, `makeDraft`, `approve`, `writeText` (`index.html`); `VE.review`, `VE.PROPS`, `VE.clean` e o contrato `store` (`ve/`).
- **ADRs:** as quatro de 2026-12-25 em [architecture-decisions](../../architecture-decisions.md), mais 2026-12-07, 2026-12-05 (ve), 2026-10-16 e 2026-09-18.
- **Out of scope:** S8, S11, o repositório do Atlas e a lista "Fora de escopo" do text-spec.

## Design: Architecture & Flows

A tela nova é uma segunda casca sobre o mesmo motor. Leitura, câmera, gravação e estado continuam únicos; mudam a origem da regra, a prova antes de gravar e a forma de guardar mudanças.

### Topology

```
                      index.html (um componente, um estado)
 ┌──────────────────────────────────────────────────────────────────────┐
 │  sem ?ui        ┌──────────────┐      ?ui=mesa  ┌──────────────┐     │
 │  (padrão) ────▶ │ Tela atual   │  ────────────▶ │ Mesa de luz  │     │
 │                 │ congelada    │                │ [NOVO] S12.4 │     │
 │                 └──────┬───────┘                └──────┬───────┘     │
 │                        └───────────┬───────────────────┘             │
 │                                    ▼                                 │
 │   motor: loader · scan · scene · ACTIONS · undo · pending            │
 │     ├─ origem por propriedade  [NOVO] S12.1                          │
 │     ├─ pilha de grupos         [NOVO] S12.5                          │
 │     └─ prova de efeito         [NOVO] S12.2 ──▶ writeText (existe)   │
 └───────────┬──────────────────────────────┬───────────────────────────┘
             ▼                              ▼
   lib/layers-core.js             lib/layers-handles.js [NOVO] S12.6
   (lógica pura)                            │ cópia byte a byte, com teste
                                            ▼
                                  ve/ve-editor.js (bloco marcado)
                                  VE.mount({ ui: 'bar' }) [NOVO] S12.8
```

### Fluxo: ajustar e gravar

```
gesto ─▶ origem da propriedade ─▶ grupo ligado ─▶ prévia inline ─▶ Revisar
           (C1)                    (C4)                               │
                                                                      ▼
 recusa com motivo ◀─ não ─ o valor calculado bate? ◀─ patch em cópia na memória
                                      │ sim                 (C2)
                                      ▼
                     rascunho ─▶ aprovação do dono ─▶ writeText na pasta conectada
```

### Fluxo: pedir ao Claude

```
 Layers com pasta    layers/outbox/<uid>.md  ─▶ sessão do Claude Code ─▶ layers/inbox/<uid>.json
 Layers no Atlas     postMessage layers:request ─▶ caixa da sessão ────▶ layers/inbox/<uid>.json
 Layers sem pasta    área de transferência ─▶ qualquer conversa ───────▶ colar a resposta
 ve                  área de transferência ─▶ qualquer conversa ───────▶ colar ve-changes/1
                                                                            │
          grupo "Claude" na pilha (app) ou rascunho em Revisar (ve) ◀───────┘
          nunca direto no arquivo
```

### Mockup: Layers, Mesa de luz (1440 × 900)

Wireframe do board `Main`, aberto no Chromium. A fonte visual é o canvas.

```
┌────────────────────────────────────────────────────────────────────────────┐
│ Layers  Projeto ▾ │ Início ④ Horários … Lado a lado ▾   ● Claude  ↶ ↷ [Revisar 4] │
├───────────────┬──────────────────────────────────────────┬─────────────────┤
│ Mudanças      │   [Enquadrar][Esqueleto][Medir][Caixa]   │ .eg             │
│ ☑ Claude (3)  │                        [Usar a página]   │ style.css, L213 │
│ ☑ Seus (1)    │                                          │ Pai Filho Ramo  │
├───────────────┤          página, plana na abertura       │ Só este │ Os 5  │
│ Página        │          (separar é um gesto)            │        Perguntar│
│ Níveis│Árvore │                                          │ Espaço ──●── 1  │
│       │Regras │        alças na seleção <-- S12.6        │ Cantos ────●─ 2 │
│ buscar  /     │                                          │ Sombra          │
│ ▱ .eg     20  │                                          ├─────────────────┤
│ ▱ main     6  │  ┌────────────────────────────────────┐  │ Todas as propr. │
│               │  │ Pedir ao Claude sobre .eg e 4 iguais│  │ Código da regra │
│ Plano──●──Sep.│  │ O que deve mudar aqui?      [Pedir] │  │                 │
│ 3/4 Topo …    │  └────────────────────────────────────┘  │                 │
└───────────────┴──────────────────────────────────────────┴─────────────────┘
```

### Mockup: ve, barra e gavetas (1280 × 760)

```
        ┌─ seleção na página ──────────────────────┐ [⠿][+][−]
        │ Texto de abertura                        ○
        └──────────────────○───────────────────────○ 756 × 59
        ┌──────────────────────────────────────────┐
        │ ▱ Abertura ▱ Bloco ▱ Texto       Fixar   │  caminho
        │ − Tamanho 21 +  ● ● ●  Texto Estilo Estrutura │  gavetas
        │ Pedir ao Claude…                 [Pedir] │
        └──────────────────────────────────────────┘
   ┌────────────────────────────────────────────────────────────────┐
   │ 3D  Esqueleto  Lista │ Todas Computador Celular │ ↶ ↷ [Revisar 2] × │
   └────────────────────────────────────────────────────────────────┘
```

## Decisões do dono (2026-12-25)

| Tema | Decisão | Onde fica |
|---|---|---|
| Classificação | S12 macro com 12 folhas meso | [roadmap](../../roadmap.md) |
| Visual congelado | Exceção só para a Mesa de luz e para `?embed=atlas` | ADR "Pôr a Mesa de luz atrás de uma chave" |
| Fonte visual | Canvas novo para a S12; o antigo descreve a tela atual até a S12.12 | Mesma ADR |
| Código comum | Fonte em `lib/`, cópia em bloco no ve, teste de igualdade | ADR "Copiar a conta das alças" |
| Larguras no app | `@container`, sem iframe; alvo 92 | ADR "Trocar `@media` de largura" |
| Pedido ao Claude | Sem API; `layers-changes/1` no app e `ve-changes/1` no ve | ADR "Receber respostas do Claude por arquivo" |
| ve no celular | Ver, pedir, revisar e publicar; sem edição direta | Regra de `ve/CLAUDE.md`, mantida |
| `sessions.html` | Resolve no repositório do Atlas; não bloqueia a S12.3 | Pendência do Atlas |

## Contratos entre as folhas

### C1 · Origem por propriedade (S12.1 → 2, 4, 5, 6, 7)

- Uma regra é identificada por `arquivo|seletor|linha`, o formato atual do `data-src`. Nenhum dado salvo muda de forma.
- O core ganha funções puras. Elas recebem do app o teste de seletor, a avaliação de `@media` e a expansão de atalhos (`padding` em `padding-top` etc.), porque o core não toca no DOM.
- Para cada par elemento e propriedade, o resultado lista as regras que casam, em ordem: a que vence e as que perderam. O motivo é um destes: `importante`, `inline`, `camada`, `especificidade`, `ordem` ou `media` (condição inativa).
- `change.src` passa a ser a regra que vence **naquela propriedade**. Se nenhuma a declara, vale a regra padrão do elemento.
- A regra padrão mantém a precedência de hoje: `rules` do manifesto, `tpl:` e `data-src` autoral vencem a derivada. Só a derivada muda: deixa de ser a primeira classe indexada e passa a ser a regra mais forte que casa.
- "Todos iguais" reúne os elementos que casam com a regra. Aqueles em que outra regra vence são contados à parte, porque não vão mudar.
- O patch localiza a regra pela linha do texto lido, e não só pelo seletor. Hoje `patchCssAt` ignora a linha, e dois blocos com o mesmo seletor caem no primeiro. Com várias edições no arquivo, todas as posições são calculadas antes de escrever.
- Na tela atual, os nomes da árvore não mudam. A aba Elementos agrupa por regra, então seus grupos passam a refletir a origem corrigida: muda o dado, não o visual.
- **Custo:** testar todas as regras em todos os elementos é inviável no scan (1.500 nós × 1.000 regras = 1,5 milhão de testes). As regras são separadas pela parte final do seletor (id, classe ou tag), e a lista completa por propriedade só é montada para a seleção. O orçamento de scan, menos de 300 ms para 1.500 nós, continua valendo.

### C2 · Prova de efeito (S12.2 → 5, 6, 7)

- Antes do rascunho, os patches são aplicados a cópias em memória, e o mock é montado num host temporário fora da tela, como já fazem `probeOne` e `lodSnapshot`.
- Para cada mudança compara-se o valor calculado na cópia com o da prévia. Transições e animações ficam desligadas nos dois lados durante a leitura; sem isso, um `transition: all` devolve valores intermediários.
- Resultado: `ok`; `NO_EFFECT`, com a regra que venceu; ou `SIDE_EFFECT`, com os elementos fora da mudança que também mudaram naquela propriedade.
- `NO_EFFECT` recusa a gravação daquele arquivo. `SIDE_EFFECT` avisa e deixa o dono decidir.
- `approve` só grava se o rascunho em disco for idêntico ao texto provado.
- Mudança `tpl:` não passa pela montagem, porque o mock não é regenerado a partir do template. Continua com as recusas de `patchDc`, e a interface diz que a prova é só textual.
- Num Salvar com vários layouts, cada layout incluído é provado no próprio mock.

### C3 · Chave da tela (S12.4 → 5, 6, 7, 10, 11, 12)

- `?ui=mesa` abre a tela nova. Sem o parâmetro abre a tela atual, com o mesmo DOM e o mesmo visual. A chave não é salva: um link sem parâmetro sempre abre o padrão.
- As duas telas usam a mesma classe, o mesmo estado e o mesmo registro `ACTIONS`. Cada uma tem a sua raiz no template e o seu método de valores, e só o da tela ativa roda.
- Preferências da tela nova ficam em `layers/v1/ui › mesa`. A tela atual regrava `ui` inteiro, então precisa carregar `mesa` sem alterá-la; exportar, importar e zerar configuração também a tratam.
- `?embed=atlas` (S12.3) é independente de `?ui` e funciona nas duas telas.
- Archivo e Spline Sans Mono entram em `fonts/` por `scripts/vendor-assets.py`. Nenhuma requisição externa.
- A S12.4 atualiza `CLAUDE.md` (exceção ao visual congelado) e a skill `layers-ui-mock` (dois canvases).
- A S12.12 inverte o padrão. A tela antiga fica uma release em `?ui=atual` e só então é removida, com OK do dono.

### C4 · Pilha de grupos (S12.5 → 7, 11)

- Um grupo tem `id`, `origin` (`manual` ou `claude`), `title`, `on`, `createdAt` e `changes[]`. Uma resposta do Claude vira um grupo; os ajustes manuais ficam em outro.
- `state.changes` continua existindo, como resultado dos grupos ligados. Diff, Salvar, badge, prova e Exportar seguem lendo só essa lista.
- Há choque quando dois grupos ligados mudam a mesma propriedade da mesma regra ou do mesmo elemento. Vence o grupo de cima. Todo choque aparece em Revisar, com os dois valores e a troca de ordem, antes de gravar.
- Os passos de desfazer guardam também os grupos. Ligar e desligar é um passo.
- `layers/v1/pending` ganha `groups` ao lado de `changes`. `getPending` e `setPending` hoje descartam campos desconhecidos, então a mudança vale também para a tela atual: ela aplica só `changes` e preserva `groups`. Se ela editar algo, a diferença volta como grupo manual. Grupo desligado nunca é aplicado nem perdido.
- O teto de 200 mudanças conta todos os grupos.

### C5 · Conta das alças (S12.6)

- `lib/layers-handles.js` tem só funções puras, em ES5: deslocamento do ponteiro, escala da vista, unidade, passo e alvos do ímã entram; valor, texto e alvo atingido saem.
- O trecho entre marcadores é copiado para dentro de `ve-editor.js`. Um teste da raiz compara os dois trechos byte a byte. Nenhum lado carrega o outro.
- A `<script>` nova entra no `<head>` antes de `support.js`.
- O valor da etiqueta é o mesmo texto gravado. Um arraste gera um passo de desfazer; Esc devolve o valor inicial.
- Com a página inclinada, tocar na alça endireita a vista, e soltar devolve o ângulo.

### C6 · Pedido e resposta (S12.7)

- Cada pedido ganha um `uid` estável. `R<n>` pode ser reutilizado depois de uma remoção e ligaria a resposta ao pedido errado.
- O pedido leva elemento, regra, arquivo, linha, estilos calculados e texto do dono.
- A resposta do app:

```json
{
  "format": "layers-changes/1",
  "replyTo": "1798220000000-R3",
  "layoutId": "main",
  "title": "Cartões com mais respiro",
  "changes": [
    { "file": "style.css", "selector": "main .subjects > div", "line": 213, "media": "",
      "prop": "padding", "from": "var(--card-padding)", "to": "1rem", "why": "alinha com o título" }
  ]
}
```

- O app procura só `layers/inbox/<uid>.json` dos pedidos abertos, ao focar a janela. Não precisa listar pasta, então funciona também com `?project=`, que é somente leitura.
- **A resposta é dado, nunca instrução.** Caminho passa por `safePath`; propriedade e valor passam por `CSS.supports`; texto aparece como texto. `from` diferente do valor atual marca o item como "a confirmar" e o deixa desligado.
- A mesma resposta não entra duas vezes. O Layers não apaga arquivos de `inbox`.
- `outbox` é gravado por `writeInto`, só com pasta conectada.
- No ve, `ve-changes/1` não muda. "Importar do texto" passa a aceitar a lista, aplica no rascunho o que passar por `VE.PROPS` e `VE.clean` e mostra o que recusou. A importação é um passo de desfazer. O estado v4 não muda.
- Embutido no Atlas, o pedido sai como `layers:request`. O Atlas precisa tratar essa mensagem, o que é pendência do repositório dele.

### C7 · Largura por layout (S12.10)

- Só o CSS de exibição muda: condições de largura em `@media` viram `@container layers-page (…)`, e o host recebe `container: layers-page / inline-size`. O texto do arquivo e os patches não mudam.
- `em` e `rem` viram px a 16 px por unidade. Em `@media` elas usam o tamanho inicial; em `@container` seguem a fonte da página, e o limite mudaria (confirmado no teste).
- Condição mista por `and` é dividida: o resto fica em `@media`, e a largura vai para dentro. Lista com vírgula só é convertida se todas as partes forem de largura; senão fica como está, com aviso.
- C1 e C7 usam a mesma função para decidir se uma condição está ativa. Assim, a regra apontada é a que aparece na tela.
- Continuam presos à janela: `vw`, `vh`, `position: fixed` e condições de altura, orientação e ponteiro. A interface avisa quando o projeto usa um deles.
- No ve a página é o próprio documento, e isto não se aplica. A S12.10 começa por um spike do ve, e o dono decide a abordagem com o resultado.

### C8 · Telas do ve (S12.8 → 6, 7, 9, 10, 11, 12)

- `VE.mount({ ui: 'bar' })` liga a barra e as gavetas. Sem a opção, o editor é o de hoje, até a S12.12. Assim, nenhum host muda sozinho.
- Estado v2, v3 e v4, `keyOf`, `fp` e a baseline de 9.671 bytes do site bm não mudam.
- O runtime dos visitantes não muda por causa da interface.
- Publicar (S12.9) usa o contrato `store` atual e acrescenta dois métodos opcionais, `history()` e `restore(id)`. O ve continua sem rede própria; quem publica é o host.

## Folhas: ordem e aceite

```
trilha app   1 ─▶ 2 ─────┐
             └──▶ 4 ─────┴▶ 5 ─┬─▶ 7 ─┐
trilha ve    8 ─────────────┬──┘      │
             └──▶ 9         ├─▶ 6     ├─▶ 12
             8 + 4 ─▶ 10    └─▶ 11    │
Atlas        3 (entrega cedo; o critério fecha depois da 7) ┘
```

Ordem proposta, uma folha por vez: 1, 2, 3, 4, 8, 5, 6, 7, 9, 10, 11, 12.

| Folha | Entrega | Verificação automática |
|---|---|---|
| S12.1 | C1 na tela atual | Teste que reproduz `.eg` primeiro: cantos com "Todos iguais" gravam em `main .subjects > div` (L213), e `.container` fica intacto. Depois, 200 elementos de três fixtures comparados com `CSS.getMatchedStylesForNode` do Chromium |
| S12.2 | C2 na tela atual | Uma mudança sem efeito é recusada e o arquivo não muda. Falha injetada em 50 pontos da gravação: cada arquivo fica inteiro, na versão antiga ou na nova |
| S12.3 | [Text-spec de 19/10](../../text-specs/2026-10-19-atlas-embed-mode.md), com ADR própria | Os critérios do text-spec; sem o parâmetro, DOM idêntico |
| S12.4 | C3 e a tela nova | Até 50 controles na abertura; contraste de 4,5 ou mais nos sete temas; 50 quadros por segundo com 1.500 planos; sem `?ui`, E2E de hoje verde |
| S12.5 | C4 e Revisar | 30 casos de choque; ida e volta de `pending` entre as duas telas sem perder grupo |
| S12.6 | C5 no app e no ve | Igualdade dos blocos; valor gravado igual ao mostrado nas 78 propriedades do app e nas 51 do ve |
| S12.7 | C6 | Resposta malformada, com caminho fora da pasta ou repetida é recusada; nenhuma requisição externa |
| S12.8 | C8, barra, gavetas, esqueleto e 3D | Baseline do bm; unit e E2E do ve verdes sem a opção; até 32 controles na abertura |
| S12.9 | `history` e `restore` num adaptador | Publicar e voltar 20 vezes, com o mesmo arquivo no fim |
| S12.10 | C7 no app; spike no ve | Cada layout igual ao navegador em cinco larguras, fora os limites de C7 |
| S12.11 | Três abas e alvos de 44 px | Alvos medidos em 390 × 844 |
| S12.12 | Paridade e troca do padrão | 58 + 42 funções conferidas nas telas novas; E2E da tela antiga portados |

Valem para toda folha com tela:

- Código só com o mock aprovado no canvas novo.
- A tela real é aberta no Chromium do ambiente e conferida por captura antes de fechar cada tarefa.
- `npm test`, unit do ve (se tocar `ve/`) e E2E verdes.
- Dúvida sobre uma função do inventário vira pergunta ao dono, nunca corte.

S12.4 e S12.8 são grandes. Se a spec de uma delas passar de um plano revisável, ela é dividida em folhas micro pelo `phase-intake`.

## Régua

Valem os critérios e alvos do text-spec, com três ajustes:

| Critério | Ajuste | Motivo |
|---|---|---|
| ve: Celular (S12.11) | A prova passa a "Pedir, revisar e publicar com um polegar" | Decisão sobre o celular |
| Comparar vários layouts (S12.10) | O alvo 92 fica; a prova exclui os limites de C7 | `vw` e `fixed` seguem a janela |
| Dentro do Atlas (S12.3) | Só é medido depois da S12.7 e das pendências do Atlas | Embutido, o Layers não grava |

> [!DECISION] regua-como-gate
> Notas e limites só viram gate com a confirmação do dono.
> - **Opção A (recomendada)**: as provas automáticas bloqueiam a folha. As que dependem de pessoas ou de aparelho (três pessoas novas, dez buscas do dono, 18 de 20 pedidos reais, celular de verdade) bloqueiam só a S12.12.
> - **Opção B**: toda prova bloqueia a própria folha.
> - **Opção C**: a régua é só referência; bloqueiam o inventário e a verificação automática.

## Riscos e pontos abertos

| # | Ponto | Tratamento |
|---|---|---|
| R1 | O app no celular: a API de pasta exige HTTPS ou `localhost`, e o celular não alcança o `localhost` do computador. "Gravar com um polegar" pode não ter como rodar | A S12.11 começa por um spike num aparelho real; o dono decide com o resultado |
| R2 | O protótipo promete "uma imagem do trecho" no pedido. Não está no inventário, e gerar imagem do DOM não tem caminho pronto no app | Fora do contrato C6, salvo pedido do dono |
| R3 | O protótipo mostra "Claude Code conectado". O navegador não sabe se há sessão aberta | A interface mostra o destino do pedido e se a resposta chegou, sem afirmar conexão |
| R4 | S12.9 não diz qual host publica. O adaptador do bm tem premissas não verificadas sobre `edit.js`, que está fora deste repositório | Pergunta ao dono na abertura da S12.9 |
| R5 | `index.html` passa a ter duas telas até a S12.12 | Só a tela ativa calcula valores; o custo da outra é tamanho de arquivo |
| R6 | 700 + 700 planos mede cerca de 47 quadros por segundo hoje | A meta de 50 da S12.10 depende de melhorar esse caso; medir antes de desenhar |

## Implementation Outline

- **Regra e prova** — corrigir onde o Layers grava, na tela atual → S12.1 e S12.2
- **Ponte do Atlas** — modo embutido e mensagens → S12.3
- **Telas novas** — Mesa de luz e barra do ve, atrás das chaves → S12.4 e S12.8
- **Mudanças** — pilha, alças, pedido e resposta → S12.5, S12.6 e S12.7
- **Alcance** — publicar, larguras e celular → S12.9, S12.10 e S12.11
- **Troca** — paridade e novo padrão → S12.12

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| Spec de cada folha | gen | Architectural | Architect | contratos e telas novas |
| Mock das folhas com tela | gen | Architectural | Architect | `layers-ui-mock` pede `/design` nesse nível |
| Implementação e testes | gen | Standard | Workhorse | padrão; o plano de cada folha detalha |
| Reconstruir roadmap e índice, rodar suítes | gen | Mechanical | Executor | comando e resumo |
| Revisão de spec, plano, tarefa e branch | review | Architectural | Architect | verificador no nível do gerador ou acima |

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — esta branch só entrega documentos. Cada folha passa pelo `gh-issue-gate` quando a spec dela for aprovada.

> [!DECISION] phase-intake
> Classificação: **macro** `S12` com 12 folhas **meso**, confirmada pelo dono em 2026-12-25. Destino: Unreleased. Não é fork de folha existente.

> [!DECISION] execution
> Method: esta spec não é executada direto. Depois do merge, a S12.1 começa em branch própria, com o teste que reproduz o erro primeiro. Default **Subagent-driven** por folha.
