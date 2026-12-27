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

## As-built

O corpo acima é o texto aprovado; esta seção registra o que saiu diferente ou a mais.

### Interfaces

| Onde | Assinatura |
|---|---|
| `LayersCore` | `judgeProof(diffs) → {failed, side}`; `settleProof(keys, judge) → {kept, refused, side}`; `mergeLayoutChanges` devolve `parts: {layoutId, key}[]`, com o balde do storage |
| `index.html` | `proveSet(changes, {set, live, after, read}) → null \| {kept, refused, notes, skipped, texts, failed}` |
| `index.html` | `proveLayout(ctx, changes, before, after)` (síncrona), `twinCopies`, `activeCtx()`, `layoutCtx(layoutId, mb)`, `readLayout(id)`, `movedIn`, `proveDrafts`, `keepRefused`; `unprovable(c, ctx) → motivo \| ''`, `unreached(c, ctx) → id[]`, `blockOf(c, ctx)`, `nothingLeft(proof)` |

### Desvios

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| D1 | As duas cópias | Cada recusada volta sozinha, na ordem do documento | A volta se repete até nenhuma recusada entrar; nenhum plano é julgado duas vezes (ruling) | review-finding | revisão | `8b13971` |
| D2 | O que é comparado | Sobreposição segue `fileOrder` | Mudança coberta por outra do mesmo plano não é recusada: pode sobrar uma declaração sem efeito no arquivo (ruling) | ruling | revisão | `e6be155` |
| D3 | O que é comparado | Membro sem tamanho num "Todos iguais" é `ok` | Também o que herda dele; um membro que ganha tamanho depois da edição avisa `SIDE_EFFECT` (ruling) | implementação | implementação | `e6be155` |
| D4 | Sem prova possível | Três casos | Também folha que o layout não carrega e alvo em popover: `UNPROVEN` | implementação | implementação | `8a4a299` |
| D5 | Outros layouts | Mudança só de outro layout gera `SIDE_EFFECT` com contagem | Ela fica nas duas cópias do julgamento e é medida por um par à parte; tirá-la de `before` recusava mudança que funciona (ruling) | medição | implementação | `3c05133` |
| D6 | Outros layouts | Nada sobre layout que não monta ou com fonte mudada na hora da prova | As mudanças dele saem do plano; na segunda prova do Aprovar, nada é gravado | implementação | implementação | `3c05133` |
| D7 | Fluxo de gravação | Aprovar recusa o arquivo editado | Um arquivo por rodada, os editados primeiro; um não editado pode ser o recusado, com o nome do editado na linha | review-finding | revisão | `6638cd5` |
| D8 | Fluxo de gravação | Nada sobre fechar o modal ou recarregar no Aprovar | Fechar antes da primeira gravação cancela; depois, vai até o fim. Recarregar, trocar de layout, de estado ou de projeto, Reanalisar e Zerar são recusados com um toast enquanto Gerar, Aprovar ou Reverter roda (D18); se outra carga entrar mesmo assim, as gravações param, sem entrada no histórico (ruling) | review-finding | revisão | `e783801`, `a4cd4e8` |
| D9 | Fluxo de gravação | Nada sobre edição feita enquanto o Aprovar grava | Ela continua pendente | review-finding | revisão | `f5f01d1` |
| D10 | Exportar | Recusada aparece no registro | Tudo recusado: nada é escrito (nem manifesto nem `layers-export.log`) e o diálogo diz `nada foi gravado` (ruling) | implementação | implementação | `92933c3` |
| D11 | Gravação interrompida | Dois defeitos de `writeText` | Também: arquivo sem data apagado por fora faz o Reverter recusar, e rascunho apagado é recriado | review-finding | revisão | `b51b266`, `e783801` |
| D12 | Verificação | "1.500 nós" | Medido com `plain-admin` repetido (1.976 elementos) | medição | medição | `3a7c52a` |
| D13 | Sem prova possível | Nada sobre ligação autoral | Alvo que a regra gravada não alcança no mock é `UNPROVEN`; o que ela alcança é provado, e um `style=""` do autor que vence ali recusa. Em `traval`, 347 de 354 edições em `.css` eram recusadas e hoje nenhuma é (ruling) | medição | medição | `6a7a7b1` |
| D14 | Outros layouts | Nada sobre a mudança do ativo que sai por um layout pulado | Ela é citada no registro | review-finding | revisão | `75e1c86` |
| D15 | Exportar | Nada sobre Exportar e Salvar ao mesmo tempo | Exportar recusa durante Gerar ou Aprovar; nenhum dos dois substitui o diálogo do outro. Recusa mais só ligação `.ts`: nada é escrito, nem o manifesto | review-finding | revisão | `75e1c86` |
| D16 | Fluxo de gravação | Nada sobre refazer um ajuste enquanto o Aprovar grava | O mesmo valor refeito para outra regra continua pendente; o que foi desfeito e gravado volta à tela com todos os aprovados na ordem do arquivo | review-finding | revisão | `75e1c86` |
| D17 | Sem prova possível | Nada sobre alvo que sai da regra depois do ajuste | Alvo que uma regra do arquivo não alcança mais é `UNPROVEN`; os outros são provados. Seletor criado pelo plano para um elemento comum ("Só este", regra nova) continua `NO_EFFECT`; o "Só este" de uma ligação autoral é `UNPROVEN` (ruling) | review-finding | revisão | `921bb6b` |
| D18 | Fluxo de gravação | Nada sobre Salvar, Reverter e troca de projeto durante uma gravação | Uma gravação por vez: Salvar não abre durante Aprovar ou Reverter; Reverter é recusado durante Gerar ou Aprovar e com um plano ou rascunho aberto; os dois esperam a carga do projeto | review-finding | revisão | `a4cd4e8` |
| D19 | Gravação interrompida | Nada sobre arquivo com data apagado por fora | O Reverter recusa quando o arquivo foi apagado ou não pode ser lido, também depois de um reload | review-finding | revisão | `a4cd4e8` |
| D20 | Sem prova possível | Nada sobre regra que o navegador descarta | Ligação autoral para uma regra com seletor desconhecido (`.a, .a::-moz-focus-inner`) é julgada pela cópia e sai `NO_EFFECT` | review-finding | revisão | `09b771d` |
| D21 | Gravação interrompida | Nada sobre o nome da cópia no histórico | `.design-history/<caminho>.<carimbo>`, com `-2`, `-3`… se o nome já existe: nenhuma cópia é sobrescrita | defeito reproduzido | revisão | `711beb2` |

### Textos além da spec

`<prop>`, `<layout>` e `<arquivo>` são preenchidos pelo app. Na recusa, `de <lado>` aparece quando falha um lado de um atalho.

- `(medido junto de outros ajustes recusados)`; `vence: style="" do elemento`; `1 elemento fora do ajuste também muda`
- `UNPROVEN: a regra está numa @media inativa na largura atual, e o efeito não foi conferido`; `UNPROVEN: o elemento está num popover aberto, que a cópia não reproduz`; `UNPROVEN: a folha não faz parte deste layout, e a cópia não a mostra`
- `UNPROVEN: a regra não alcança o elemento no mock, e a cópia não mostra o efeito`; com mais de um alvo, `a regra não alcança N de M elementos no mock, e a cópia não mostra o efeito neles`
- `UNPROVEN: a regra não alcança mais o elemento, e a cópia não mostra o efeito`; com mais de um alvo, `a regra não alcança mais N de M elementos, e a cópia não mostra o efeito neles`
- `✗ <arquivo>:<linha> <prop> — não gravado: o ajuste também é de <layout> (<motivo>) · continua na lista`
- `✗ a prova falhou: <erro> — nada foi gravado`; `✗ o projeto foi recarregado durante a prova — nada foi gravado; feche e abra Salvar de novo`
- `✗ <arquivo>: a edição à mão em <arquivos> tira o efeito de <prop> em <seletor> — nada foi gravado neste arquivo`
- ` [<layout>]` depois da propriedade ou do seletor; `⚠ <layout> — SIDE_EFFECT: N elementos também mudam, por ajustes de outro layout`
- `⚠ pendências de <layout> não regravadas (<motivo>)`; `⚠ N pendências de <layout> retiradas: os blocos do CSS gravado mudaram de lugar`; `✗ um layout do plano mudou durante a prova — nada foi gravado; feche e abra Salvar de novo`
- toast `Nada foi gravado: <layout> (<motivo>). Os ajustes continuam na lista.`
- Exportar: toast `O projeto foi recarregado durante a prova — nada foi gravado. Exporte de novo.`; com outro diálogo aberto, `Exportado para a pasta: <pasta>`, ou `Nada foi gravado: ...`, e as linhas `✗` e `⚠` saem num só toast
- Durante uma gravação: toast `O <Salvar ou Reverter> ainda está gravando — <o que não foi feito> quando ele terminar.`, com `nada foi exportado. Exporte de novo`; `o projeto não foi recarregado. Recarregue de novo`; `o layout não foi trocado. Troque de novo`; `o estado não foi trocado. Troque de novo`; `o projeto não foi reanalisado. Reanalise de novo`; `o projeto não foi trocado. Escolha de novo`; `a interface não foi zerada. Zere de novo`; `o plano não foi aberto. Abra Salvar de novo`; `nada foi revertido. Reverta de novo`; `nada foi desfeito. Desfaça de novo`; `nada foi refeito. Refaça de novo`; `nada foi feito. Confirme de novo`
- Salvar e Reverter durante uma carga: toast `O projeto ainda está carregando — tente de novo em instantes.`; Reverter com um plano aberto: `feche o painel aberto antes de reverter`
- Aprovar interrompido: toast `O projeto foi recarregado durante o Aprovar: ...` e a linha `✗ <arquivo>: o projeto foi recarregado durante o Aprovar — nada foi gravado neste arquivo`; com o modal fechado, as linhas de recusa e aviso saem no toast.

### Limites conhecidos

| # | Limite |
|---|---|
| 6 | A recusa é por arquivo no rascunho editado à mão: as mudanças boas dele também não são gravadas |
| 7 | Dois ajustes ativos no mesmo bloco e propriedade, com valores diferentes e outro layout pendente, são recusados juntos (ruling) |
| 8 | Propriedade escrita pela prévia e pelo Interagir (`display`) vale o valor do autor nas cópias; propriedades lógicas são lidas como numa página da esquerda para a direita |
| 9 | Depois de uma data não lida, uma edição externa feita antes do primeiro `checkStale` vira a referência; a trava por texto do `.css` continua (ruling) |
| 11 | O Aprovar descarta os passos de desfazer do layout, inclusive os de edições feitas durante a gravação |
| 12 | A mensagem de commit sugerida conta as recusadas; pasta trocada durante a prova do Exportar é registrada como "projeto recarregado" |
| 13 | Num mock desenhado à mão que não leva as classes do app, toda edição por ligação autoral sai `UNPROVEN`: a que não tem efeito passa com o aviso, e os efeitos dela em outros elementos não são medidos |
| 14 | Alvo que perdeu a classe pelo Interagir depois do ajuste sai `UNPROVEN`: a regra vale quando a classe volta, mas, se outra a vencer com a classe, a mudança passa com o aviso |
| 15 | O Aprovar de um rascunho editado à mão não repete as linhas `UNPROVEN` nem percebe que a edição desfez uma mudança que só tinha alvos assim (lido no código, não testado) |
| 16 | A regra descartada é a do navegador em que o Layers roda: no Chromium, `.a, .a::-moz-focus-inner` recusa uma edição que teria efeito no Firefox |
| 17 | Depois de reverter a aprovação mais nova de um arquivo, a mais antiga é recusada, porque a data mudou; a cópia dela fica em `.design-history/` (S12.13, itens 12 a 16) |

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
