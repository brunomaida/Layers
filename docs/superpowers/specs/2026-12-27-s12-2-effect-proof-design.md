---
title: "S12.2 — Prova de efeito antes de gravar: design"
type: spec
solution: Layers
status: approved
created: 2026-12-27
---

# S12.2 · Prova de efeito antes de gravar (design)

Antes de gravar um `.css`, o Layers aplica as mudanças numa cópia em memória e confere, no navegador, se cada elemento chega ao valor que a prévia promete. Mudança sem efeito é recusada com motivo. Implementa o contrato C2 da [spec geral](2026-12-25-s12-light-table-redesign-design.md#c2--prova-de-efeito-s122-estado-forçado-na-s124--5-6-7), na tela atual e sem elemento visual novo.

## Contexto

A prévia é estilo direto no elemento e vence quase tudo; o arquivo depende da cascata. Hoje `makeDraft` grava o texto de `patchCssAll` sem conferir o resultado. Com `.a{padding:1px !important}`, editar `padding-top` gera um rascunho que não muda nada na página, e o Layers diz que deu certo.

- **Objetivo:** nenhum arquivo recebe uma mudança que não produz o valor pedido, e nenhuma falha de gravação deixa um arquivo pela metade.
- **Seria um fracasso:** recusar uma mudança que funciona. Por isso a prova é comparada com outra cópia, e não com o palco.
- **Depende de:** S12.1, já em `develop`. **Quem usa depois:** S12.4, S12.5, S12.6 e S12.7.
- **Reuses:** `buildMockDom`, `probeOne`, `fileOrder`, `writeInline`, `makeDraft`, `approve`, `exportFull`, `writeText` (`index.html`); `patchCssAll`, `buildOrigin`, `resolveProp` (`lib/layers-core.js`).
- **Out of scope:** estado forçado, `:hover` e foco (S12.4); revisão na pilha (S12.5); corrigir a ordem ao juntar layouts (S12.13); provar o Ver diff e o Reverter.

## Approaches

Medido em 2026-12-27 no Chromium, sem nenhuma edição, em 9 fixtures:

| Abordagem | Diferenças falsas | Situação |
|---|---|---|
| **Duas cópias:** uma com a prévia, outra com o arquivo alterado | 0 | **Escolhida.** 27 a 95 ms para montar as duas e ler 3 propriedades, com 1.504 a 1.974 elementos |
| Uma cópia contra o palco (texto literal de C2) | 373 valores em 5 fixtures, quase todos de largura e altura | Recusaria edições corretas |
| Só texto: `resolveProp` sobre o arquivo alterado | não medido | O mesmo motor que escolheu a regra conferiria a si mesmo; o navegador não opina |

O tempo acima não inclui refazer o CSS das folhas. O plano mede o total.

## Design: Architecture & Flows

```
 plano do Salvar (lista ativa ou fundida)
        │
        ▼
 textos atuais dos .css ──▶ patchCssAll ──▶ textos alterados (memória)
        │                                        │
        ▼                                        ▼
 cópia A: folhas atuais                  cópia B: folhas alteradas
 + valores da prévia, !important         sem nenhum estilo da prévia
        │                                        │
        └──────────▶ getComputedStyle ◀──────────┘
                          │
        ┌─────────────────┼──────────────────────┐
        ▼                 ▼                      ▼
       ok            SIDE_EFFECT             NO_EFFECT
        │          avisa e segue        sai do plano, com motivo;
        └────────┬────────┘             o restante é provado de novo
                 ▼
      rascunho ─▶ Aprovar ─▶ writeText
                    │
                    └─ rascunho editado à mão? prova de novo o texto do disco
```

### As duas cópias

- As duas nascem de `cloneNode(true)` da árvore viva do layout ativo, então mantêm atributos e classes que "Usar a página" mudou. `checked`, `indeterminate`, `value` e `selectedIndex` são copiados à mão.
- **Toda propriedade que alguma prévia escreveu volta ao valor do autor** nas duas cópias, inclusive a de mudanças já aprovadas. Voltar só ao valor de antes da mudança pendente (`fromInline`) seria errado: depois de um Aprovar, o valor aprovado continua como estilo direto no palco e esconderia o arquivo. As outras propriedades do `style` ficam, porque "Usar a página" abre e fecha painéis por elas.
- Em **A**, cada mudança do plano é escrita no elemento com `!important`. Sem isso, a prévia também perderia para um `!important` do projeto, as duas cópias ficariam iguais e a mudança sem efeito passaria. Quando várias cobrem o mesmo valor, vale a ordem de `fileOrder`, calculada com as folhas do layout que a cópia representa.
- Em **B**, só as folhas mudam.
- As folhas das duas saem do texto **atual do disco**, com o mesmo escopo que o mock recebe. Só o CSS das folhas é refeito, não o mock.
- Cada cópia tem um host fora da tela, com os atributos do host do palco e o mesmo tamanho. Transições e animações são **canceladas** nas duas (`getAnimations().cancel()`), e não desligadas por regra: desligar faria toda edição de `transition` parecer sem efeito. Os hosts são criados, lidos e removidos sem `await` no meio, com remoção em `finally`.

### O que é comparado

Para cada mudança, as propriedades longas que ela escreve (`padding` vira as quatro de `padding-*`), em todos os elementos:

| Elemento | A ≠ B | Resultado |
|---|---|---|
| Alvo da mudança | sim | `NO_EFFECT`, com os elementos e a regra que venceu |
| Fora de toda mudança do plano naquela propriedade | sim | `SIDE_EFFECT`, com os elementos |
| Sem tamanho na tela, na regra de um "Todos iguais" | sim | `ok`: faz parte do pedido, só não estava na árvore |
| Qualquer | não | `ok` |

- A diferença num alvo pertence à mudança que vence ali em A.
- Largura e altura são valores usados: recusar a mudança de um pai pode fazer o filho falhar por tabela. **Regra:** uma mudança só é recusada se também falhar somada ao plano final. As que falham saem juntas; depois cada uma volta sozinha, na ordem do documento, e fica se o plano inteiro passar.
- O `style=""` do autor que vence a regra dá `NO_EFFECT`: gravar na folha não muda esse elemento.
- A prova vale pela mudança inteira: `padding` que só chega a três lados é `NO_EFFECT`, e o motivo cita o lado que falhou.
- A regra vencedora do motivo vem de `resolveProp` sobre os textos alterados, calculada só quando há recusa.

### Outros layouts

- Um layout não montado, com ajustes no plano, é provado pelo caminho de `probeOne`, com o próprio mock e um par de cópias.
- Em cada layout, a cópia A pinta só a lista dele, nos elementos dele. A lista fundida não serve: traz os elementos do layout vencedor. Num conflito já anunciado, vale o valor do vencedor.
- Uma mudança que só existe em outro layout e altera este gera um `SIDE_EFFECT` por layout, com a contagem, em vez de um por elemento.
- O arquivo juntado é um só: a recusa vinda de qualquer layout tira a mudança do plano todo.
- `margin-top` 5px e depois `margin` 4px nos dois layouts (S12.13, item 1) passa a ser recusado, em vez de gravado diferente da tela.
- Layout sem ajuste no plano não é provado; continua o aviso "também afeta".

### Sem prova possível

| Caso | O que acontece |
|---|---|
| Mudança de template (`tpl:`) | Continua com as recusas de `patchDc`; o registro diz que a prova é só do texto |
| Regra numa `@media` inativa na largura atual | `UNPROVEN`: avisa e segue. A edição foi feita em outra largura e pode funcionar lá |
| Alvo dentro de diálogo modal ou popover aberto | `UNPROVEN`: avisa e segue; a decisão é sua |
| A prova falha com erro inesperado | Nada é gravado; o registro mostra o erro |

## Fluxo de gravação

**Gerar rascunho.** Confere arquivos mudados fora, prova, tira as recusadas, grava os rascunhos e guarda o texto provado de cada arquivo. Se nada sobra, nenhum rascunho nasce e o modal volta ao plano. Fechar o modal durante a prova cancela sem gravar.

**Aprovar.** Primeiro lê e confere todos os arquivos, depois grava. Se todo rascunho é igual ao texto provado, grava. Se algum foi editado à mão, prova de novo com os textos do disco:

- sem `NO_EFFECT`: grava, e registra os avisos `SIDE_EFFECT` novos;
- com `NO_EFFECT`: recusa aquele arquivo e diz qual ajuste perdeu o efeito. Os outros são provados sem ele;
- depois de gravar, o tratamento de blocos da S12.1 para arquivos editados à mão continua igual.

**Exportar.** Passa pela mesma prova. Uma mudança recusada fica fora do arquivo e do manifesto, e aparece no registro.

**Mudança recusada.** Continua na lista e na prévia, e será provada de novo no próximo Salvar. Aprovar não pode tirá-la da lista só porque outras mudanças do mesmo arquivo foram gravadas; ela também não entra no histórico.

Num layout não ativo, a pendência guardada é regravada depois do Aprovar: ficam só as recusadas, com o hash novo e os blocos remapeados. Hoje ela seria apagada, ou descartada depois como "fonte mudou".

Exceção: se o arquivo foi editado à mão, as mudanças presas aos blocos dele caem, com aviso, como a S12.1 já faz. Isso inclui as recusadas.

### Textos novos no registro do Salvar

Ficam no registro e no toast que já existem, no formato das recusas atuais:

```
✗ style.css:12 padding-top — NO_EFFECT: no arquivo o valor ficaria 1px, não 8px
    vence: .a { padding: 1px !important } (style.css:12) · o ajuste continua na lista
⚠ style.css:20 margin-top — SIDE_EFFECT: 3 elementos fora do ajuste também mudam: h2.title, p.note, div.card
⚠ style.css:31 color — UNPROVEN: o elemento está num diálogo aberto, que a cópia não reproduz
· mock.dc.html — prova só do texto: o template não é montado de novo
```

- A lista mostra até 3 elementos e depois `+N`.
- Tudo recusado: toast `Nada foi gravado: N ajuste(s) sem efeito no arquivo. Os ajustes continuam na lista.`
- Rascunho editado à mão e recusado: `✗ style.css: o rascunho editado à mão tira o efeito de padding-top em .a — nada foi gravado neste arquivo`

## Gravação interrompida

O aceite pede 50 pontos de falha. O teste envolve as chamadas de disco (`getFileHandle`, `getFile`, `createWritable`, `write`, `close`, `move`, `removeEntry`) e interrompe a de número N em Gerar, Aprovar e Reverter, com dois arquivos no plano.

- **50 pontos por exceção** e **10 fechando a página** no mesmo ponto.
- Depois de cada um, todo arquivo do projeto é byte a byte a versão antiga ou a nova; o histórico tem o texto antigo antes de o original ser trocado; tentar de novo funciona.
- Pode sobrar um `.tmp` ou um rascunho incompleto, nunca um original incompleto.

Dois defeitos de `writeText` a corrigir aqui:

- **Leitura:** qualquer erro ao ler o arquivo atual é engolido, e a gravação segue sem `.bak` e sem conferir se ele mudou fora. Só "o arquivo não existe" pode seguir, conferido antes de criar o arquivo.
- **Data:** se a leitura da data falha depois de gravar, fica guardada a antiga, e o Reverter recusa dizendo que o arquivo mudou fora do Layers. Sem a data, o Reverter compara o conteúdo.

O teste usa a pasta privada do navegador (OPFS). Nela, `move` substitui o arquivo existente de uma vez, conferido no Chromium.

## Verificação

| O que | Como |
|---|---|
| Sem efeito não grava | E2E: `.a{padding:1px !important}` com `padding-top` editado; o arquivo e a pasta ficam iguais, e o motivo aparece. O mesmo para um valor que o `style=""` do autor vence |
| Sem recusa falsa | E2E: largura do pai com filhos em %; segunda edição do mesmo valor depois de Aprovar; `transition` editada; animação em curso; painel aberto por "Usar a página"; janela redimensionada entre editar e salvar |
| Efeito em outros | E2E: `.card{padding:16px}` e `.card.featured{padding-top:0}` com `padding` em "Todos iguais" avisa e deixa Aprovar |
| Recusa parcial | E2E: duas mudanças no mesmo arquivo, uma recusada; só a boa é gravada e a outra continua na lista, sem entrar no histórico |
| Rascunho à mão | E2E: edição inofensiva grava; edição que tira o efeito é recusada |
| Vários layouts | E2E: o caso da S12.13, item 1, é recusado; a recusada continua guardada no layout dela depois de Aprovar e abrir o layout |
| Exportar | E2E: a recusada não sai no arquivo nem no manifesto |
| Interrupção | E2E dos 50 pontos e dos 10 fechamentos |
| Custo | `e2e/perf.spec.js`: prova sem recusa em até 1 s, com 1.500 nós e em `plain-admin` |
| Visual | Capturas no Chromium do registro com cada aviso |
| Nada mais quebrou | `npm test` e E2E do Chromium comparados com `develop` |

Pasta real do computador, Chrome, Edge, Firefox e WebKit não são verificáveis neste ambiente e ficam declarados no fechamento.

## Limites aceitos

| # | Limite |
|---|---|
| 1 | Pseudo-elementos (`::before`) não são comparados |
| 2 | `@media` responde à janela do Layers, como na S12.1: a prova vale para a largura atual |
| 3 | Se a gravação de um arquivo falha no meio do Aprovar, os outros já provados em conjunto continuam gravados |
| 4 | Ver diff mostra também a mudança que a prova recusaria |
| 5 | O elemento que só existe por JavaScript do projeto não está no mock e não é provado |

## Decisões

> [!DECISION] rascunho-editado-a-mao
> **Decidido pelo dono em 2026-12-27: provar de novo e gravar.**
> Substitui a última regra de C2 ("`approve` só grava se o rascunho em disco for idêntico ao texto provado"), que acabaria com uma função de hoje.

Decisões do Claude, para conferir:

| Decisão | Custo se estiver errada |
|---|---|
| Comparar duas cópias, e não a cópia com o palco como diz C2 | Uma cópia a mais por prova |
| Mudança recusada continua na lista | A pessoa precisa reverter à mão o que não quer |
| `SIDE_EFFECT` aparece no registro antes de Aprovar; Aprovar é a decisão | Um aviso ignorado grava |
| Exportar também prova | Exportação um pouco mais lenta |
| Regra em `@media` inativa avisa, sem recusar | Um ajuste sem efeito pode passar em outra largura |
| Um elemento sem efeito recusa a mudança inteira (C2) | Separar o elemento com "Só este" e salvar de novo |
| Limite de 1 s | Rever o número depois da medição |

## Para quem implementa

Nomes de funções, onde guardar o estilo do autor, como casar elementos das cópias com os nós e como reaproveitar a montagem do mock. A comparação pura pode ir para o core, desde que ele não toque no DOM.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| Plano e implementação | gen | Standard | Workhorse | detalhe por tarefa no plano |
| Revisão da spec, do plano e da branch | review | Architectural | Architect | verificador no nível do gerador ou acima |

Executor: none — o plano separa as tarefas mecânicas.

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — o trabalho já é rastreado pela folha S12.2 do roadmap.

> [!DECISION] phase-intake
> Classificação: **meso** `S12.2` sob **S12**, já registrada. Destino: Unreleased. Não é fork.
