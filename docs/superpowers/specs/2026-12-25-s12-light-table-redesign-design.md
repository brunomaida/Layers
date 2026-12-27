---
title: "S12 — Mesa de luz: spec geral"
type: spec
solution: Layers
status: approved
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
| T2 | `@media` responde à janela; aceitar o limite | `@container` segue a largura do layout quando o container é um elemento acima do host (testado no Chromium 159) | Larguras sem iframe no app (C7) |
| T3 | S12.6 depende de S12.1, S12.2 e S12.4 | A parte do ve usa a barra da S12.8 | Dependência acrescentada |
| T4 | A exceção ao visual congelado é só para a tela nova | O modo embutido (S12.3) esconde a barra superior da tela atual | A exceção cobre os dois |
| T5 | Um arquivo puro copiado para os dois lados | `ve-inject` embute uma lista fixa de quatro arquivos, e cada host carrega os do ve um a um | A cópia vai como bloco dentro de `ve-editor.js` (C5) |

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
| ve no celular | Ver, pedir, revisar e publicar; sem edição direta | C8; `ve/CLAUDE.md` é ajustado na S12.8 |
| Régua | Provas automáticas bloqueiam a folha; as de pessoas ou aparelho bloqueiam só a S12.12 | `regua-como-gate` |
| Folhas que tocam app e ve | Uma branch por folha, commits separados | `escopo-ve`; `ve/CLAUDE.md` é ajustado na S12.6 |
| Edição do ve no celular | Termina quando a tela antiga for removida | `ve-celular-apos-troca` |
| `sessions.html` | Resolve no repositório do Atlas; não bloqueia a S12.3 | Pendência do Atlas |

## Contratos entre as folhas

### C1 · Origem por propriedade (S12.1 → 2, 4, 5, 6, 7)

- A regra é o bloco `{ }`: a sua posição no arquivo (`ord`) acompanha o `arquivo|seletor|linha` do `data-src`, que sozinho se repete em CSS minificado e em listas de seletores. O `data-src` não muda de forma; `layers/v1/pending` ganha `ord` e `v: 2` (S12.1).
- O core ganha funções puras. Elas recebem do app o teste de seletor, a avaliação de `@media` e a expansão de atalhos (`padding` em `padding-top` etc.), porque o core não toca no DOM.
- Para cada par elemento e propriedade, o resultado lista as regras que casam, em ordem: a que vence e as que perderam. O motivo é um destes: `importante`, `inline` (só o autoral, nunca o que a prévia escreveu), `camada`, `especificidade`, `ordem` ou `media` (condição inativa).
- `change.src` passa a ser a regra que vence **naquela propriedade**. Se nenhuma a declara, vale a regra padrão do elemento. Exceção: se quem vence é universal (`*`), a edição vai para a regra própria do elemento, para não mudar a página inteira; sem regra própria, nasce uma regra só para ele.
- A regra padrão mantém a precedência de hoje: `rules` do manifesto, `tpl:` e `data-src` autoral vencem a derivada. Só a derivada muda: deixa de ser a primeira classe indexada e passa a ser a regra mais forte que casa.
- "Todos iguais" reúne os elementos que casam com a regra. Aqueles em que outra regra vence são contados à parte e não são alvo da mudança: nem a prévia nem a prova os incluem.
- O patch localiza a regra pelo bloco (`ord`) do texto lido, depois pela linha, e não só pelo seletor. Hoje `patchCssAt` ignora a linha, e dois blocos com o mesmo seletor caem no primeiro. Se a regra que vence está dentro de um `@media` ativo, a edição grava nela, e a interface mostra a condição; a regra base aparece na lista das que perderam e pode ser escolhida. `patchCssAt` chamado sem linha mantém o comportamento e o teste de hoje (`DentroDeMedia_AcertaOBloco`). Com várias edições no arquivo, todas as posições são calculadas antes de escrever.
- Na tela atual, os nomes da árvore não mudam. A aba Elementos agrupa por regra, então seus grupos passam a refletir a origem corrigida: muda o dado, não o visual.
- **Custo:** testar todas as regras em todos os elementos é inviável no scan (1.500 nós × 1.000 regras = 1,5 milhão de testes). As regras são separadas pela parte final do seletor (id, classe ou tag), e a lista completa por propriedade só é montada para a seleção. O orçamento de scan, menos de 300 ms para 1.500 nós, continua valendo.

### C2 · Prova de efeito (S12.2; estado forçado na S12.4 → 5, 6, 7)

- Antes do rascunho, os patches são aplicados a cópias dos textos em memória. A árvore viva do layout ativo é clonada para um host temporário fora da tela, sem os estilos inline da prévia e com as folhas já alteradas. Clonar, em vez de remontar o mock, conserva os atributos, as classes e os nós que "Usar a página" e as ações mudaram. `cloneNode` não copia o estado vivo, então a cópia recebe à mão `checked`, `indeterminate`, `value` e `selectedIndex`. Diálogo modal e popover abertos não são reproduzidos: a mudança que depende deles sai com o aviso "não provado", e o dono decide.
- Depois da S12.10, a cópia fica dentro de um container igual ao do layout, com a mesma largura. Sem ele, as condições de largura dariam outro resultado.
- Layout não montado é provado pelo caminho de `probeOne`, com o próprio mock.
- Estado forçado (`:hover`, foco, clique) entra na S12.4, com o próprio teste; a S12.2 prova só o estado normal. A S12.4 o cria no CSS de exibição, trocando `:hover` por `:is(:hover, [data-layers-force~="hover"])`, que tem a mesma especificidade; a cópia leva o mesmo atributo. O teste de seletor de C1 também recebe o estado forçado: sem isso, a edição de um `:hover` iria para a regra base.
- Para cada mudança e elemento compara-se o valor calculado na cópia com o da prévia. Transições e animações ficam desligadas nos dois lados; sem isso, um `transition: all` devolve valores intermediários.
- Resultado por mudança: `ok`; `NO_EFFECT`, se ao menos um elemento alvo não chegou ao valor, com a lista deles e a regra que venceu; ou `SIDE_EFFECT`, com os elementos fora da mudança que também mudaram naquela propriedade.
- `NO_EFFECT` tira a mudança do plano, com o motivo, e o restante é provado de novo. `SIDE_EFFECT` avisa e deixa o dono decidir.
- Na tela atual os avisos usam o registro do modal de Salvar e o toast que já existem. Nenhum elemento visual novo.
- `approve` só grava se o rascunho em disco for idêntico ao texto provado.
- Mudança `tpl:` não passa pela montagem, porque o mock não é regenerado a partir do template. Continua com as recusas de `patchDc`, e a interface diz que a prova é só textual.

### C3 · Chave da tela (S12.4 → 5, 6, 7, 10, 11, 12)

- `?ui=mesa` abre a tela nova. Sem o parâmetro abre a tela atual, com o mesmo DOM e o mesmo visual. A chave não é salva: um link sem parâmetro sempre abre o padrão.
- As duas telas usam a mesma classe, o mesmo estado e o mesmo registro `ACTIONS`. Cada uma tem a sua raiz no template e o seu método de valores, e só o da tela ativa roda.
- Preferências da tela nova ficam em `layers/v1/ui › mesa`. A tela atual regrava `ui` inteiro, então precisa carregar `mesa` sem alterá-la; exportar, importar e zerar configuração também a tratam.
- `?embed=atlas` (S12.3) é independente de `?ui` e funciona nas duas telas.
- Archivo e Spline Sans Mono entram em `fonts/` por `scripts/vendor-assets.py`. Nenhuma requisição externa.
- A exceção entra no `CLAUDE.md` na S12.3, a primeira folha que a usa. A S12.4 atualiza a skill `layers-ui-mock` (dois canvases).
- **Embutido, nada é gravado em `layers/v1/*`** (contrato de 19/10). Grupos, pedidos e respostas ficam em `sessionStorage`, numa chave própria do modo embutido, e voltam se o Atlas reabrir o Layers na mesma aba. Fechar a aba os descarta, e a interface avisa quando há algo pendente.
- A S12.12 inverte o padrão. A tela antiga fica uma release em `?ui=atual` e só então é removida, com OK do dono.

### C4 · Pilha de grupos (S12.5 → 6, 7, 11)

- Um grupo tem `id`, `origin` (`manual` ou `claude`), `title`, `on`, `createdAt` e `changes[]`. Cada mudança também tem `on`, para um item "a confirmar" ficar desligado dentro de um grupo ligado. Uma resposta do Claude vira um grupo; os ajustes manuais ficam em outro.
- `state.changes` continua existindo, como resultado do que está ligado. Diff, Salvar, badge, prova e Exportar seguem lendo só essa lista.
- Há choque quando dois grupos ligados mudam a mesma propriedade do **mesmo elemento**, ainda que por regras diferentes. Todo choque aparece em Revisar, com os dois valores, antes de gravar:
  - **Mesma regra:** vence o grupo de cima, e o dono pode trocar a ordem.
  - **Regras diferentes:** quem vence é a cascata, não a ordem dos grupos. Revisar mostra a regra que vence (C1), a prévia mostra o valor dela, e o dono desliga um dos itens. Enquanto os dois estiverem ligados, gravar fica bloqueado.
- Os passos de desfazer guardam também os grupos. Ligar e desligar é um passo.
- `layers/v1/pending` ganha `groups` ao lado de `changes`. `getPending` e `setPending` descartam campos desconhecidos hoje, então a S12.5 muda também o caminho da tela atual.
- A tela atual aplica só `changes`. Ao gravar, uma função pura reconcilia os grupos com ela:

| Na tela atual | Nos grupos |
|---|---|
| Mudança revertida ou descartada | Sai de **todos** os grupos ligados. Tirar só do vencedor faria o valor coberto reaparecer |
| Valor alterado ou mudança nova | Vai para o grupo manual, no topo |
| Item ou grupo desligado | Fica como está; nunca é aplicado |

- Todo código que grava `layers/v1/pending` passa pela mesma reconciliação: `writePending`, `rewritePending`, `clearOtherPending` e a limpeza da carga.
- Depois de gravar, só saem os itens que foram para o arquivo, no layout ativo e nos outros incluídos (`clearOtherPending`). Itens desligados e "a confirmar" ficam, e a entrada recebe o hash dos arquivos já gravados; com o hash antigo, a próxima carga os descartaria.
- Os limites de hoje continuam: 200 mudanças por entrada, contando as desligadas; 30 dias; perda da entrada se o armazenamento encher; e perda de todas as mudanças, ligadas ou não, se um arquivo do layout for editado fora do Layers (`restorePlan` compara o hash). A interface avisa quantas foram perdidas. Resposta que passaria de 200 é recusada inteira, com aviso, e o arquivo continua em `inbox`.

### C5 · Conta das alças (S12.6)

- `lib/layers-handles.js` tem só funções puras, em ES5: deslocamento do ponteiro, escala da vista, unidade, passo e alvos do ímã entram; valor, texto e alvo atingido saem.
- O trecho entre marcadores é copiado para dentro de `ve-editor.js`. Um teste da raiz compara os dois trechos byte a byte. Nenhum lado carrega o outro.
- Os marcadores são comentários de JS, e o trecho não pode conter `<!--` nem `</script`: `ve-inject` recusa o arquivo.
- A `<script>` nova entra no `<head>` antes de `support.js`.
- O valor da etiqueta é o mesmo texto gravado. Um arraste gera um passo de desfazer; Esc devolve o valor inicial.
- Com a página inclinada, tocar na alça endireita a vista, e soltar devolve o ângulo.

### C6 · Pedido e resposta (S12.7)

**App: pedido.** Cada pedido ganha um `uid` estável, porque `R<n>` pode ser reutilizado depois de uma remoção. Ele leva elemento, regra, arquivo, linha, estilos calculados e o texto do dono. `outbox` é gravado por `writeInto`, só com pasta conectada. "Requisições Manuais" (copiar e exportar `layers-requests.md`) continua como está.

**App: resposta.**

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

- O app procura só `layers/inbox/<uid>.json` dos pedidos abertos, ao focar a janela, ou recebe o texto colado. Não lista pasta, então também lê com `?project=`, que é somente leitura.
- O `layers-changes.json` que "Exportar versões completas" já grava é uma lista sem `format`. Colado aqui, é recusado com motivo.
- O hash de cada resposta aceita fica no pedido. O mesmo conteúdo não entra duas vezes; conteúdo novo para o mesmo `uid` entra como outro grupo. O Layers não apaga arquivos de `inbox`.

**A resposta é dado, nunca instrução.** Tudo é validado antes de entrar na pilha:

| Campo | Regra | Se falhar |
|---|---|---|
| `replyTo`, `layoutId` | Iguais ao pedido e ao layout dele | Recusa a resposta |
| `file`, `selector`, `line`, `media` | Apontam uma regra **já existente** numa folha que o layout carregou | Recusa o item. Nunca cria regra: hoje `patchCssAt` acrescenta ao arquivo um seletor que não encontra, e um seletor forjado escreveria CSS qualquer |
| `prop`, `to` | Uma propriedade e um valor aceitos por `CSS.supports`, sem `;`, `{`, `}` nem comentário | Recusa o item |
| `from` | Igual ao valor atual no arquivo; vazio (`""`) se a regra não declara a propriedade | Item "a confirmar", desligado |
| `title`, `why` | Mostrados como texto | — |

**Embutido no Atlas.** O pedido sai como `layers:request`, e as mudanças aprovadas saem como `layers:apply`, para a sessão ao lado aplicar no fonte. As duas seguem a regra de origem exata do text-spec de 19/10, nunca `*`. O Atlas precisa tratar as duas, o que é pendência do repositório dele. Até lá, "Copiar texto" cobre os dois casos.

`layers:apply` leva um `id` e a lista de mudanças. O ciclo de cada item enviado:

| Momento | Item na pilha |
|---|---|
| Enviado | Fica marcado "enviado", continua na prévia e não pode ser editado nem reenviado |
| Chega `layers:applied`, com o mesmo `id` e o resultado por item | Aplicado sai da pilha, e o Layers relê os arquivos. Recusado volta a ligado, com o motivo |
| Nenhuma resposta | Continua "enviado". O dono pode marcar como aplicado ou cancelar o envio |

No modo embutido, a sessão ao lado muda os arquivos de propósito, então o hash diferente não descarta a pilha. Cada item restante, de todos os layouts, é conferido na releitura: se a regra existe e o valor atual é o `from`, ele fica como estava; se o valor atual já é o `to`, um item enviado sai como aplicado; nos outros casos, vira "a confirmar", desligado.

**ve.** O formato `ve-changes/1` e o estado v4 não mudam.

- O pedido leva a chave do elemento (`keyOf`), o alcance, a consulta de `@media`, o rótulo, os estilos calculados e o texto. Sem a chave, o Claude não tem como escrever uma lista válida.
- "Importar do texto" passa a aceitar a lista e a aplica no rascunho. A importação é um passo de desfazer.

| `kind` | Na importação |
|---|---|
| `css`, `css-todos-iguais` | Aceito, com `VE.PROPS` e `VE.clean`; o que `VE.clean` alteraria é recusado |
| `hide`, `order`, `text`, `site-text` | Aceito, pelas regras de escrita de `aplicar-no-fonte.md`. `text` e `site-text` entram sempre como texto puro; `order` é validado como `{n, order, disp}` |
| `move`, `copy`, `style`, `style-def`, `style-name` | Recusado e listado, porque depende de ids que só o editor cria |
| Qualquer um, com chave de cópia (`[data-ccm-d=…]`) | Recusado e listado, pelo mesmo motivo |

- `op: remove` tira do rascunho a edição correspondente, se existir; senão é listado como sem efeito.
- O editor guarda a impressão (`fp`) do elemento ao pedir. Se ela mudou, ou se não há pedido para aquela chave, o item entra "a confirmar". `from` não serve para isso: é só texto de tela.

### C7 · Largura por layout (S12.10)

- Vale só com `?ui=mesa`. Sem o parâmetro, a tela atual não ganha o elemento novo nem converte `@media`, e o DOM continua o mesmo.
- Só o CSS de exibição muda: condições de largura em `@media` viram `@container layers-page (…)`. O texto do arquivo e os patches não mudam.
- O container é um elemento novo **acima** do host do layout, com `container: layers-page / inline-size` e a largura do layout. Não pode ser o próprio host: um elemento não consulta a si mesmo, e as regras que `scopeAst` leva para `:host` (`:root`, `html[…]`) deixariam de valer em silêncio.
- `em` e `rem` viram px a 16 px por unidade. Em `@media` elas usam o tamanho inicial; em `@container` seguem a fonte da página, e o limite mudaria (confirmado no teste).
- Condição mista por `and` é dividida: o resto fica em `@media`, e a largura vai para dentro. Lista com vírgula só é convertida se todas as partes forem de largura, repetindo o nome em cada parte; senão fica como está, com aviso.
- C1 e C7 usam a mesma função para decidir se uma condição está ativa. Assim, a regra apontada é a que aparece na tela.
- **Limites:** `vw`, `vh` e condições de altura, orientação e ponteiro continuam presos à janela. `@container` sem nome do próprio projeto, que no navegador não acharia container, passa a achar o nosso. As unidades `cqw`, `cqi` e semelhantes do projeto, que sem container usariam a janela, também passam a usar o nosso. A interface avisa quando o projeto usa um desses casos. `position: fixed` já acompanha o layout, porque o host tem `transform`.
- No ve a página é o próprio documento, e isto não se aplica. A S12.10 começa por um spike do ve, e o dono decide a abordagem com o resultado.

### C8 · Telas do ve (S12.8 → 6, 7, 9, 10, 11, 12)

- `VE.mount({ ui: 'bar' })` liga a barra e as gavetas. Sem a opção, o editor é o de hoje, até a S12.12. Assim, nenhum host muda sozinho.
- Estado v2, v3 e v4, `keyOf`, `fp` e a baseline de 9.671 bytes do site bm não mudam.
- O runtime dos visitantes não muda por causa da interface.
- Na barra nova, a largura de celular mostra ver, pedir, revisar e publicar, sem alças nem gavetas. O editor atual já edita no celular, pelo painel que sobe da base; ele fica intacto enquanto existir (ver a decisão `ve-celular-apos-troca`). `ve/CLAUDE.md` recebe essa regra na S12.8, a primeira folha com código novo de celular.
- O ve não carrega fontes. Os boards usam Archivo e Spline Sans Mono; o editor pede essas famílias e cai na fonte do sistema quando a página não as tem. O mock da S12.8 mostra o resultado com a fonte do sistema.
- Publicar (S12.9) usa o contrato `store` atual e acrescenta dois métodos opcionais, `history()` e `restore(id)`. O ve continua sem rede própria; quem publica é o host.

## Folhas: ordem e aceite

| Folha | Depende de | Observação |
|---|---|---|
| S12.1 | — | Tela atual |
| S12.2 | 1 | Tela atual |
| S12.3 | — | Entrega cedo; o critério "Dentro do Atlas" fecha depois da 7 |
| S12.4 | 1, 2 | O estado forçado estende a prova da 2 |
| S12.8 | — | Só o ve |
| S12.5 | 2, 4 | |
| S12.6 | 1, 2, 4, 5; 8 no ve | |
| S12.7 | 5, 8; 3 no Atlas | |
| S12.9 | 8 | |
| S12.10 | 4, 8 | |
| S12.11 | 5, 7, 8 | A prova inclui pedir |
| S12.12 | todas | |

Ordem proposta, uma folha por vez: 1, 2, 3, 4, 8, 5, 6, 7, 9, 10, 11, 12.

| Folha | Entrega | Verificação automática |
|---|---|---|
| S12.1 | C1 na tela atual | Teste que reproduz `.eg` primeiro: cantos com "Todos iguais" gravam em `main .subjects > div` (L213), e `.container` fica intacto. Depois, 200 elementos de três fixtures comparados com `CSS.getMatchedStylesForNode` do Chromium |
| S12.2 | C2 na tela atual | Uma mudança sem efeito é recusada e o arquivo não muda. Falha injetada em 50 pontos da gravação: cada arquivo fica inteiro, na versão antiga ou na nova |
| S12.3 | [Text-spec de 19/10](../../text-specs/2026-10-19-atlas-embed-mode.md), com ADR própria | Os critérios do text-spec; sem o parâmetro, DOM idêntico |
| S12.4 | C3 e a tela nova | Até 50 controles na abertura, ainda sem alças; contraste de 4,5 ou mais nos sete temas; órbita no máximo 1,1 × a da tela atual, medidas na mesma execução; editar um `:hover`, provar com o estado forçado e gravar na regra certa; sem `?ui`, E2E de hoje verde |
| S12.5 | C4 e Revisar | 30 casos de choque, inclusive por regras diferentes, em que a cascata contraria a ordem dos grupos; gravar dois layouts com itens desligados nos dois, que continuam lá depois de recarregar; ida e volta de `pending` entre as duas telas, com reverter, descartar tudo e grupo desligado |
| S12.6 | C5 no app e no ve | Igualdade dos blocos; recontagem com alças (até 50 no app e 32 no ve); valor gravado igual ao mostrado nas 78 propriedades do app e nas 51 do ve |
| S12.7 | C6 | Recusa de resposta malformada, repetida, de outro pedido ou layout, com caminho fora da pasta, seletor inexistente ou forjado; cada `kind` do ve aceito ou recusado conforme a tabela; `layers:apply` com resposta, com recusa parcial e sem resposta; nenhuma requisição externa |
| S12.8 | C8, barra, gavetas, esqueleto e 3D | Baseline do bm; unit e E2E do ve verdes sem a opção; até 32 controles na abertura, ainda sem alças |
| S12.9 | `history` e `restore` num adaptador | Publicar e voltar 20 vezes, com o mesmo arquivo no fim |
| S12.10 | C7 no app; spike no ve | Cada layout igual ao navegador em cinco larguras, fora os limites de C7 |
| S12.11 | Três abas e alvos de 44 px | Alvos medidos em 390 × 844 |
| S12.12 | Paridade e troca do padrão | Nenhuma linha vazia na lista de paridade (abaixo); E2E da tela antiga portados |

Valem para toda folha com tela:

- Código só com o mock aprovado no canvas novo.
- A tela real é aberta no Chromium do ambiente e conferida por captura antes de fechar cada tarefa.
- `npm test`, unit do ve (se tocar `ve/`) e E2E verdes.
- Dúvida sobre uma função do inventário vira pergunta ao dono, nunca corte.

### Paridade: quem refaz cada grupo do inventário

| Grupo do inventário | Folha | Exceções |
|---|---|---|
| Layers · Projeto e arquivos | S12.4 | |
| Layers · Câmera e camadas | S12.4 | |
| Layers · Layouts e estados | S12.4 | Largura própria: S12.10 |
| Layers · Árvore | S12.4 | |
| Layers · Propriedades | S12.4 | Alças na página: S12.6 |
| Layers · Ajustes e gravação | S12.5 | Requisição, pedidos em Markdown e alvo a confirmar: S12.7 |
| Layers · Aparência e janela | S12.4 | |
| ve · Painel e alcance, Selecionar, Textos, Estilo, Estrutura, 3D | S12.8 | |
| ve · Alças na página | S12.8 | Conta comum e ímã nas variáveis: S12.6. Régua de tamanho: S12.10 |
| ve · Rascunho | S12.8 | Publicar: S12.9 |

Uma função que a tela nova ainda não tem continua acessível na tela atual, que segue sendo a padrão. A S12.4 e a S12.8 criam a lista de paridade, com uma linha por função e o teste que a exercita na tela nova. A S12.12 só fecha sem linha vazia.

S12.4 e S12.8 são grandes. Se a spec de uma delas passar de um plano revisável, ela é dividida em folhas micro pelo `phase-intake`.

## Régua

Valem os critérios e alvos do text-spec, com três ajustes:

| Critério | Ajuste | Motivo |
|---|---|---|
| ve: Celular (S12.11) | A prova passa a "Pedir, revisar e publicar com um polegar" | Decisão sobre o celular |
| Comparar vários layouts (S12.10) | O alvo 92 fica; a prova exclui os limites de C7 | `vw` e `vh` seguem a janela |
| Navegar em 3D (S12.4) | 50 quadros por segundo vira medida da S12.12; a S12.4 responde por não piorar | O repositório já mede menos que isso perto de 1.500 planos (R6) |
| Dentro do Atlas (S12.3) | Só é medido depois da S12.7 e das pendências do Atlas; "gravar" quer dizer a sessão ao lado aplicar | Embutido, o Layers não grava |

> [!DECISION] regua-como-gate
> Define quais notas e limites da régua bloqueiam uma folha.
> - **Opção A (recomendada)**: as provas automáticas bloqueiam a folha. As que dependem de pessoas ou de aparelho (três pessoas novas, dez buscas do dono, 18 de 20 pedidos reais, celular de verdade) bloqueiam só a S12.12.
> - **Opção B**: toda prova bloqueia a própria folha.
> - **Opção C**: a régua é só referência; bloqueiam o inventário e a verificação automática.
>
> **Escolhida pelo dono em 2026-12-25: Opção A.**

> [!DECISION] escopo-ve
> `ve/CLAUDE.md` proíbe que um trabalho em VE mexa na raiz. S12.6, S12.7, S12.10, S12.11 e S12.12 tocam os dois lados.
> - **Opção A (recomendada)**: essas cinco folhas podem mexer nos dois lados na mesma branch, em commits separados, assim como toda mudança futura no bloco das alças. A S12.6 escreve a exceção em `ve/CLAUDE.md`.
> - **Opção B**: cada uma se divide em duas branches, uma do app e uma do ve. O bloco das alças continua precisando de um commit comum.
>
> **Escolhida pelo dono em 2026-12-25: Opção A.**

> [!DECISION] ve-celular-apos-troca
> O editor atual do ve já edita no celular. A barra nova, pela sua decisão, não edita.
> - **Opção A (recomendada)**: a edição no celular termina quando a tela antiga for removida, depois da S12.12.
> - **Opção B**: o painel atual continua disponível no celular, sem ajustes, mesmo depois da troca. O código antigo fica no editor por tempo indeterminado.
>
> **Escolhida pelo dono em 2026-12-25: Opção A.**

## Riscos e pontos abertos

| # | Ponto | Tratamento |
|---|---|---|
| R1 | O app no celular: a API de pasta exige HTTPS ou `localhost`, e o celular não alcança o `localhost` do computador. "Gravar com um polegar" pode não ter como rodar | A S12.11 começa por um spike num aparelho real; o dono decide com o resultado |
| R2 | O protótipo promete "uma imagem do trecho" no pedido. Não está no inventário, e gerar imagem do DOM não tem caminho pronto no app | Fora do contrato C6, salvo pedido do dono |
| R3 | O protótipo mostra "Claude Code conectado". O navegador não sabe se há sessão aberta | A interface mostra o destino do pedido e se a resposta chegou, sem afirmar conexão |
| R4 | S12.9 não diz qual host publica. O adaptador do bm tem premissas não verificadas sobre `edit.js`, que está fora deste repositório | Pergunta ao dono na abertura da S12.9 |
| R5 | `index.html` passa a ter duas telas até a S12.12 | Só a tela ativa calcula valores; o custo da outra é tamanho de arquivo |
| R6 | 700 + 700 planos mede cerca de 47 quadros por segundo hoje | A meta de 50 da S12.10 depende de melhorar esse caso; medir antes de desenhar |
| R7 | A cópia da S12.2 clona a página inteira a cada Salvar | Medir com 1.500 nós na S12.2; a referência é a sonda de layouts, que já monta um mock inteiro |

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
