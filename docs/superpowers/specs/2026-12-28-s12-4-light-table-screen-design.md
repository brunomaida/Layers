---
title: "S12.4 — Tela nova do Layers: design"
type: spec
solution: Layers
status: draft
created: 2026-12-28
---

# S12.4 · Tela nova do Layers (design)

`?ui=mesa` abre a Mesa de luz: a página plana e legível, com níveis à esquerda e propriedades à direita. Sem o parâmetro, a tela atual continua igual. A folha cobre os contratos C2 (parte do estado forçado) e C3 da [spec geral](2026-12-25-s12-light-table-redesign-design.md) e é entregue em cinco fatias, porque não cabe num plano revisável.

## Contexto

- **Objetivo:** abrir e entender a tela sem aprender 3D antes, e editar também os estados `:hover`, foco e clique, sem perder função do inventário.
- **Seria um fracasso:** a tela atual mudar; um valor de `:hover` ir para a regra base; uma função sumir sem linha na lista de paridade.
- **Depende de:** S12.1 e S12.2, já em `develop` (`5e69150`). A S12.3 é independente e pode entrar antes ou depois.
- **Quem usa depois:** S12.5, S12.6, S12.7, S12.10, S12.11 e S12.12.
- **Reuses:** `scene`, `cam`, `Plane`, `keyRun`, `ACTIONS`, `resolveProp`, `targetOf`, `soloSelector`, `repaint`, `twinCopies`, `proveLayout`, `coverage`, menus de `menuStep` (`index.html`, `lib/layers-core.js`); protótipo em [docs/design/s12-light-table](../../design/s12-light-table/README.md).
- **ADRs:** 2026-12-25 (Mesa de luz atrás de uma chave) e 2026-12-05 (JS puro), em [architecture-decisions](../../architecture-decisions.md).
- **Out of scope:** pilha de mudanças e revisão (S12.5), alças (S12.6), Pedir ao Claude (S12.7), largura por layout (S12.10), celular (S12.11), troca do padrão (S12.12) e `ve/`.

### Medido em 2026-12-28

Chromium, 1440 × 900, projeto `student-dashboard`, protótipo da versão `1798216034-da70` do canvas.

| Medida | Resultado | Consequência |
|---|---|---|
| Elementos operáveis à vista, contagem bruta | atual 122; protótipo separado 76; protótipo plano 69 | O limite de 50 precisa de uma regra de contagem (abaixo) |
| Os mesmos, sem as linhas que vêm do projeto | atual 93; protótipo plano 49 | O desenho passa por um, sem folga para as alças da S12.6. Medida de spike; o helper da fatia b a refaz |
| Texto secundário do tema Linho sobre a mesa | 4,38 | Abaixo de 4,5; precisa de cor nova |
| Cor da seleção como texto sobre `mesa` ou `campo` | abaixo de 4,5 em seis dos sete temas; só Sala escura passa em tudo | Precisa de regra de uso ou de cor nova |
| `.b:is(:hover, [data-layers-force~="hover"])` no shadow root | vence `.b`, empata com `.b.b` e perde para ela quando ela vem depois; funciona em `:not()`, `:has()`, antes de `::before` e no ancestral | A troca de C2 vale e mantém a especificidade |
| A mesma troca depois de um pseudo-elemento, ou com argumento | `.a::before:hover` e `.a:hover(x)`, que o navegador recusa, passam a ser aceitos; em `::-webkit-scrollbar-thumb:hover` o ramo do atributo é descartado | Esses casos não são trocados |
| Ler 18 propriedades calculadas de 1.500 elementos | 16 ms | Busca por valor pode varrer a página a cada pausa na digitação |

O text-spec cita "49 em vez de 73". O 49 bate com a contagem sem linhas do projeto. O 73 não se repetiu: a tela atual deu 93 neste commit.

## Approaches

### Entrega

| Abordagem | Custo | Situação |
|---|---|---|
| **Cinco fatias, uma por branch, cada uma utilizável atrás da chave** | Cinco revisões; a tela fica incompleta entre elas, e ninguém a vê sem a chave | **Escolhida.** A spec geral já prevê a divisão |
| Um plano único | Mais de 25 tasks, com partes que dependem de mock ainda sem desenho | Recusada: não é revisável |
| Tela completa só com HTML, lógica depois | Rápida de mostrar | Recusada: repete o protótipo e adia o risco |

### Onde fica o estado forçado

| Abordagem | Situação |
|---|---|
| **Trocar o seletor na montagem do CSS e no índice de regras** | **Escolhida.** Uma função só, a que já reescreve seletores para o shadow root; a tela, a cópia da prova e o teste de regra leem o mesmo atributo |
| Simular o mouse com eventos | Recusada: evento sintético não liga `:hover` |
| Copiar as declarações do `:hover` para o estilo direto | Recusada: ignora a cascata e mente sobre a regra que vence |

## Design: Architecture & Flows

Uma classe e um estado. O endereço escolhe qual raiz do template é montada e qual método calcula os valores dela.

```
 location.search
   ├─ ui=mesa ──▶ LayersCore.uiMode ──▶ UI = 'mesa' | 'atual'
   └─ embed=atlas (S12.3) ─ independente ─▶ LS_STORE em memória
                         │
 ┌───────────────────────▼─────────────────────────────────────────┐
 │ Component (index.html)                                          │
 │  estado, loader, câmera, regras, prova, ACTIONS         comum   │
 │                         │                                       │
 │        renderVals() ────┼────────────────┐                      │
 │                         ▼                ▼                      │
 │            atualVals()  [MOVE]   mesaVals()  [NOVO]             │
 │                 │                        │                      │
 │  <sc-if atual> raiz de hoje    <sc-if mesa> raiz da Mesa [NOVO] │
 │                                                                 │
 │  host da página (pageRef)                    comum, fora das duas│
 └─────────────────────────────────────────────────────────────────┘

 Estado forçado
 seletor do autor  .eg:hover .t
        │ scopeSelector  [EDIT]
        ▼
 .eg:is(:hover, [data-layers-force~="hover"]) .t
        ├─▶ CSS mostrado ─────▶ palco
        ├─▶ CSS das cópias ───▶ prova (S12.2)
        └─▶ sel.match ────────▶ stateHits − hitsOf ─▶ regra do estado
```

### Mockup: abertura (fatia b, aprovada em 2026-12-29)

```
┌────────────────────────────────────────────────────────────────────────┐
│ Layers  Student Dashboard ▾   Início  Lado a lado ▾                    │
├──────────────┬──────────────────────────────────────────┬──────────────┤
│ Página       │                    [Esqueleto][Medir][⋯] │ .eg        › │
│ Níveis Árvore│   ┌──────────────────────────────────┐   │ style.css 213│
│ Regras       │   │                                  │   │ Pai Filho    │
│ [Buscar…   ] │   │   página plana, tamanho legível  │   │ Estado:      │ <-- NOVO
│ ▰ Nível 7 20 │   │   ┌─────┐                        │   │ [normal ▾]   │ <-- NOVO
│ ▰ .eg     20 │   │   │ .eg │ seleção                │   │              │
│ ▰ body     1 │   │   └─────┘                        │   │ Espaço   1.8 │
│              │   └──────────────────────────────────┘   │ Cantos     2 │
│ Plano ●── 3D │                                      [✛] │ Todas · Ver  │
└──────────────┴──────────────────────────────────────────┴──────────────┘
```

## Contrato da chave (C3)

- `LayersCore.uiMode(search)` devolve `'mesa'` só para `ui=mesa` exato; qualquer outro valor devolve `'atual'`. É lido uma vez, na carga, e não é gravado.
- As duas raízes ficam em `<sc-if>`; a inativa não gera nó, e as refs dela ficam `null`. Os valores da raiz inativa não são calculados.
- O host da página (`pageRef`) fica fora das duas raízes: trocar de tela não muda como o projeto é montado.
- Sem `ui=mesa`, o DOM do app é igual ao de `5e69150` (ou ao da S12.3, se ela já estiver em `develop`), o estilo calculado do projeto no palco também, e a suíte E2E de hoje fica verde. A única diferença no mock é o atributo `data-layers-force` do autor, que o loader tira nas duas telas.
- A Mesa só responde às teclas cujo efeito ela mostra. Uma ação que abre algo que a Mesa ainda não desenha, como `shortcuts`, não roda: o estado aberto e invisível prenderia o teclado.
- A Mesa abre plana e centrada em toda carga, sem aplicar a câmera guardada. A câmera continua na sessão comum: enquanto o usuário não a mexe na Mesa, a tela atual reabre com a que já estava guardada; depois de mexer, com a última usada. O mesmo vale para o ramo separado: a Mesa abre sem ele e só o troca na sessão depois que o usuário separa ou recolhe um ramo nela.

> As-built: ver D12, em [Desvios as-built](#as-built-deviations).
- As fontes da Mesa têm nomes de família privados (`Mesa Archivo` e `Mesa Spline Sans Mono`, em `fonts/mesa.css`): um projeto que pede Archivo não muda.

### Preferências

> As-built: ver D2 e D3, em [Desvios as-built](#as-built-deviations).

- Ficam em `layers/v1/ui`, na chave `mesa`, um objeto. A tela atual o carrega sem mudar, porque `mesa` entra em `UI_KEYS` e no estado inicial.
- `LayersCore.mesaPrefs(raw)` valida na leitura, na importação e na exportação: aceita só as chaves conhecidas, com o tipo e o conjunto certos, e completa com o padrão. Hoje `loadUi` aceita qualquer valor e `sanitizeUi` só compara `typeof`, o que deixaria passar `null` e listas.
- As duas telas dividem o que é trabalho: histórico de projetos, sessão (projeto, seleção, câmera), mudanças, requisições e pendências. Não dividem o que é aparência ou painel: na Mesa, `uiSnapshot()` devolve as outras chaves de `ui` como foram lidas na carga e só troca `mesa`. Tema, colunas, alcance e distância entre camadas da Mesa vão para `mesa`, cada um na fatia que o usa.
- Restaurar padrões da Mesa não mexe nas chaves da tela atual, e o contrário também não.
- Com `?embed=atlas`, nada vai para `layers/v1/*`; a regra vem da S12.3. Se a S12.3 não estiver em `develop`, `embed` continua sem efeito nas duas telas.

## Estado forçado (C2)

### Marca

> As-built: ver D4, em [Desvios as-built](#as-built-deviations).

| Estado pedido | No elemento | Nos ancestrais, com o wrapper e o host |
|---|---|---|
| Hover | `hover` | `hover` |
| Foco | `focus focus-visible focus-within` | `focus-within` |
| Clique | `active hover` | `active hover` |

A marca é o atributo `data-layers-force` e imita o navegador: o mouse sobre um filho também liga `:hover` no pai, e quem clica está sobre o elemento. Estados podem ser somados. A marca vale para o elemento selecionado, e não para o id, que é posicional; trocar de seleção, de layout ou de projeto a remove. Ela nunca vai para arquivo, exportação, requisição ou sessão.

### Seletor

- `scopeSelector` troca, quando não têm argumento nem vêm depois de um pseudo-elemento no mesmo composto, `:hover`, `:active`, `:focus`, `:focus-visible` e `:focus-within` por `:is(<pseudo>, [data-layers-force~="<nome>"])`, pela árvore sintática. Texto igual dentro de string, comentário ou seletor de atributo não muda.
- Vale dentro de `:is`, `:not`, `:has`, `:host()` e na regra aninhada cujo prelúdio, e o de cada pai aninhado, começa por `&`. O CSS mostrado e `match` são trocados sempre juntos: onde um não pode ser, o outro também não é, e a regra não vira destino.
- A troca acontece nas duas telas. Sem a marca, o resultado é igual ao de hoje, e assim a tela atual também consegue provar e gravar uma mudança de estado que ficou pendente.
- `spec`, `selector` e `full` continuam os do autor. Só `match` e o CSS mostrado mudam.

### Regras com e sem a marca

- `hitsOf(el)`, o cache de hoje, é sempre calculado **sem** marca, mesmo com um estado ligado: a marca sai e volta na mesma chamada síncrona. O `data-src` derivado, o nome na árvore e o seletor curto não mudam quando um estado é forçado.
- `stateHits(el, states)` calcula as regras com a marca posta só naquele elemento e nos ancestrais dele, num cache próprio que cai junto com o outro. Sem nada marcado, ler regras não escreve no DOM.
- **Regra do estado** é um bloco que está em `stateHits` e não está em `hitsOf`. Um bloco como `.a, .a:hover` vale também no estado normal, e por isso não é regra do estado de `.a`.
- Toda leitura de regras feita para uma mudança com `states` usa `stateHits`: destino, ordem entre mudanças, grupo dos iguais, reagrupamento depois de gravar, alcance e texto de quem vence.

### Edição

1. Com um estado forçado, o destino sai só das regras do estado: a que vence a propriedade entre elas; se nenhuma a declara, a mais forte ativa. Se uma regra normal mais forte vence no fim, a prova recusa e diz qual.
2. A mudança leva `states`, com nomes de `hover`, `focus` e `active`: o primeiro estado forçado que sozinho liga a regra, ou todos os forçados se nenhum liga sozinho. Ajuste normal não tem o campo.
3. Com um estado forçado, o vínculo do autor (`data-src` que não aponta uma regra do elemento) e a caixa de código recusam a edição: `Volte ao estado Normal para editar esta regra.` Eles miram uma regra fixa, que pode ser a base.
4. Sem regra para o estado, a edição é recusada: `Nenhuma regra de <estado> neste elemento. Crie a regra no código para editar este estado.` Criar a regra sozinha fica fora desta folha.
5. "Só este" não usa o seletor curto, que vem da regra base; usa o caminho do elemento mais `:is(<seletor da regra>)`, que carrega o estado.
6. "Os N iguais": N são os elementos em que o bloco é regra do estado e venceria a propriedade, testados um a um com a marca em cada um.
7. Uma mudança normal e uma de estado na mesma propriedade são independentes: `states` faz parte da busca pela mudança existente e da rajada de desfazer. Entre layouts, duas mudanças na mesma declaração do arquivo continuam sendo conflito, tenham estado ou não.

### Prévia

Uma mudança com `states` só aparece no elemento que tem as marcas desses estados. O filtro fica nos dois pontos por onde passa toda pintura, `paint` e `repaint`; desfazer, reverter, decidir, regravar e restaurar pendências passam por eles. Num nó marcado, a prévia de uma mudança normal também sai quando uma regra do estado vence a dela: o estilo direto esconderia o `:hover` do autor. Ao soltar o estado, a prévia volta ao valor normal, e a mudança continua na lista. Em "Os N iguais", a prévia aparece no elemento forçado, e a gravação vale para os N.

Na primeira vez que um estado é forçado depois da carga, e daí em diante a cada gravação ou volta de gravação, o CSS do palco passa a ser o dos arquivos, e o estilo direto das mudanças gravadas em `.css` sai, normais e de estado. Assim, forçar um estado mostra o que o arquivo tem. Quem nunca força um estado, como a tela atual, grava pelo caminho de hoje.

### Prova

> As-built: ver D5 e D6, em [Desvios as-built](#as-built-deviations).

- As marcas vivas saem das duas cópias antes de qualquer rodada.
- **Rodada normal:** a de hoje, sem marca nas cópias. Só as mudanças sem `states` são pintadas; as propriedades das outras também são comparadas. Se uma mudança de `:hover` altera o estado normal, ela aparece como efeito colateral.
- **Uma rodada por conjunto de estados:** as duas cópias recebem a marca nos alvos e ancestrais. Na cópia A entram as mudanças normais e as de estados que a marca da rodada liga; as do conjunto que está sendo provado são pintadas por último, acima também das de outros estados. Só os alvos e as propriedades das mudanças desse conjunto são comparados. A rodada se divide quando marcar todos os alvos de uma vez muda as regras deles (`.tab:hover + .tab`).
- A comparação restrita aos alvos pode recusar uma mudança em `em` cuja fonte também muda no `:hover`; nunca aprova uma sem efeito. Está em Limites.

## A tela, por fatia

| Fatia | Entrega | Mock | Depende |
|---|---|---|---|
| **S12.4a** Fundação | Chave, raiz da Mesa com cabeçalho e palco planos, preferências, fontes, estado forçado no motor, lista de paridade | `Main`, só cabeçalho e palco | — |
| **S12.4b** Abertura e aparência | Menu do projeto, projetos e arquivos, colunas, câmera, sete temas, claro e escuro do sistema | `Abertura`, `AberturaPalco`, `AberturaAparencia`, `AberturaVazia`, `AberturaErro`, `AberturaCores` | a |
| **S12.4c** Página | Níveis, Árvore, Regras, busca por valor, esconder elemento, menu do botão direito, esqueleto com papéis | `Main`, `Regras`, `Esqueleto`, `PaginaEsconder`, `PaginaEscondidos`, `PaginaValor`, `PaginaEsqueleto` | b |
| **S12.4d** Propriedades | Painel completo, regras que perdem, estado forçado na tela, alcance, código da regra | `Propriedades`; falta o seletor de estado | b |
| **S12.4e** Palco e fechamento | Medir entre dois elementos, caixa, usar a página, estados do projeto, lado a lado, cobertura, atalhos; aceite da folha | `Main`; falta medir entre dois | c, d |

Uma fatia com "falta" começa pelo board, no canvas da S12, e só vira código depois da aprovação do dono. Cada fatia tem o próprio plano, escrito quando a anterior entra em `develop`.

### b · Abertura e aparência

- **Controle à vista** é cada `button`, `input`, `select`, `textarea`, `a[href]` e elemento com `tabindex="0"` ou papel de botão, deslizador, divisória, caixa de seleção, aba ou item de menu, habilitado ou não, com 2 px ou mais, cujo centro está na janela e responde a `elementFromPoint` nele, num filho ou num pai. Um elemento conta uma vez.
- Linhas que repetem dados do projeto não contam, nem os botões dentro delas: níveis, elementos da árvore, regras, layouts e mudanças. Sem isso, o limite dependeria do tamanho do projeto. Decisão D1 do dono, abaixo.
- **Medição:** 1440 × 900, `student-dashboard`, `.eg` selecionado, armazenamento vazio. A Mesa só usa elementos nativos ou com papel; a tela atual tem alguns `div` com clique, que ficam fora, e por isso o número dela é só referência.
- O gate é até 50. O mock aprovado tem 35, e 38 com Pedir ao Claude no lugar; o protótipo anterior, 49. Restam 12 para o seletor de estado (S12.4d) e as alças (S12.6).
- **O que saiu da vista:** 3/4, Topo, Frente e Lado foram para o painel da câmera; Enquadrar, Caixa e Usar a página, para o menu ⋯ do palco. Caixa e Usar a página aparecem na barra quando ligadas. Mudanças só aparece com a primeira mudança (S12.5) e as sugestões de pedido, ao focar o campo (S12.7). O campo numérico ao lado do deslizador fica.
- O botão do menu mostra o nome do projeto, ou "Projetos" sem projeto aberto. Os textos de erro de carga passam a dizer "menu do projeto" na Mesa.
- O protótipo mostra Pedir ao Claude e Mudanças. Até a S12.7 e a S12.5, o lugar fica livre; a Mesa não mostra botão sem função. Até a S12.5, Revisar e Salvar ficam na tela atual: a mudança feita na Mesa é uma pendência do projeto e aparece lá ao abrir sem `?ui`. Ctrl+Z funciona na Mesa.
- **Contraste:** todo texto da interface com 4,5 ou mais sobre o fundo em que aparece, nos sete temas e em todas as cores de seleção oferecidas. Conta o texto de exemplo dos campos; não contam o conteúdo do projeto no palco nem controle desabilitado. O mock trocou três tons: Laranja claro `#AC4800`, Verde claro `#0E763C` e Magenta escuro `#FF8CA9`; o menor par ficou em 4,66. Um teste calcula os pares a partir da tabela de temas, e o E2E mede o texto renderizado.
- **Sistema:** a opção Seguir o sistema escolhe entre um tema claro e um escuro pela `prefers-color-scheme` e troca sem recarregar. Vem ligada, com Mesa de luz e Sala escura. A Aparência guarda um tema para cada caso; desligar fixa o tema em uso.
- **Projetos e arquivos:** o E2E de hoje desse grupo roda nas duas telas, com seletores por tela num helper.
- **Vindo da fatia a:** os textos de erro de carga citam o menu "Projetos ▾", que a Mesa ainda não tem; o cartão de erro não tem botão para criar o `layers.json`; sem projeto, a Mesa fica vazia; o aviso de arquivo mudado no disco só aparece na tela atual.

### c · Página

> As-built: ver D13 a D32, em [Desvios as-built](#as-built-deviations).

- **Busca por valor:** `#hex`, `rgb()`, `hsl()`, `oklch()` ou número com unidade procura também nos valores. Nome de cor, como `red`, e número sem unidade procuram só texto. Cores são comparadas depois de normalizadas (`#7380ec` = `rgb(115, 128, 236)`); comprimentos, pelo valor escrito na regra vencedora ou pelo calculado em px. Um `rem` vale o corpo de `document.documentElement`, o do app, 13 px hoje, e não o `html{font-size}` do projeto, que o app não aplica. O resultado diz a propriedade achada. A varredura espera 150 ms sem digitação.
- **O que a busca olha:** 18 propriedades de texto, cor, borda, espaço e tamanho. As herdadas só contam no elemento que tem texto próprio; cor de borda, só com borda visível. `em` e `%` só casam com o valor escrito.
- **Esconder:** tira do palco um elemento e o que está dentro dele, sem isolar e sem mudar a página nem o arquivo. Há uma marca na linha e, no palco, um aviso com Mostrar tudo. Segue o elemento, e não o id. Acaba ao trocar de layout, recarregar ou fechar; não vai para a sessão nem para desfazer. A raiz não pode ser escondida.
- **Seleção e esconder:** esconder a seleção, ou um ancestral dela, seleciona o primeiro visível acima. Selecionar um escondido pela Árvore não o mostra.
- **Coberto em até dois cliques:** botão direito no ponto e um clique no elemento, em Camadas sob o cursor, da frente para trás. "Chegar" é ficar selecionado.
- **Papéis no esqueleto,** a primeira regra que casar: `role` ou `aria-label`; tag semântica; três ou mais filhos iguais, "lista de N"; só texto, "texto"; id ou classe; dois ou mais filhos, "grupo de N"; um filho, "envolve" e o papel dele; menor lado até 2 px, "linha"; vazio com fundo ou borda, "forma"; por fim, "caixa". A tabela de tags está no plano. "Caixa" conta como sem nome no critério: o teste exige zero nos três projetos. Medido com as regras acima: zero; com as da primeira versão desta spec, 8, 103 e 1.
- **Os três projetos** dos critérios são `student-dashboard`, `traval` e `vcard-portfolio`.

### d · Propriedades

- Cada propriedade mostra a regra vencedora e, ao abrir, as que perderam, riscadas, com o motivo de `resolveProp` em texto: `importante`, `inline`, `camada`, `especificidade`, `ordem`, `media`.
- A ajuda cita o limite do `:nth-child` conhecido desde a S12.1.
- O seletor de estado oferece Normal, Hover, Foco e Clique. Com um estado ligado, o painel diz qual regra recebe a edição.
- **Vindo da fatia a:** as contagens do cabeçalho de propriedades ignoram o estado forçado; um estado que esconde o próprio elemento se solta sozinho, e falta o aviso; na troca de layout com o Lado a lado ligado, soltar o estado forçado antes de congelar o layout que sai (`freezeLeaving`); e falta teste para o filtro `!d.states` de `index.html`.
- **Vindo da fatia b:** `setPending` descarta sem aviso uma mudança ainda não decidida quando o seletor dela não pode ser guardado; Fechar projeto (`askClose`) e a troca de layout (`switchLayout`) também não contam essas mudanças ao pedir confirmação.

### e · Palco e fechamento

- Medir entre dois elementos quaisquer: o primeiro clique marca, o segundo mede. As distâncias vêm dos retângulos da página plana, também com o palco inclinado.
- **Vindo da fatia b:** com Perspectiva no máximo (900 px), os ângulos da câmera não mostram a página inteira; no `student-dashboard`, Lado deixa 28 de 136 planos fora do palco, até 914 px. Corrigir em `setAngle`, porque `frame()` é comum às duas telas.
- Fecha a lista de paridade da folha e os critérios de aceite abaixo.

## Lista de paridade

[s12-parity](../../s12-parity.md), criada na fatia a: seção Layers, uma linha por função das 58, com `Função`, `Grupo`, `Folha`, `Teste na tela nova` e `Situação` (`na Mesa` ou `só na atual`). Um teste confere que a seção Layers tem 58 linhas, sem repetição, e que toda linha `na Mesa` cita um teste que existe. A S12.8 acrescenta a seção do ve. Para fechar a fatia e, toda linha da S12.4 está `na Mesa`. A S12.12 só fecha com todas `na Mesa`.

## Falhas e casos de borda

| Situação | Comportamento |
|---|---|
| `ui=Mesa`, `ui=` ou `ui=mesa&ui=x` | Tela atual, exceto o último: vale o primeiro valor |
| `layers/v1/ui.mesa` corrompido, `null` ou lista | Padrões da Mesa; as outras preferências ficam |
| Elemento sumiu do DOM com estado forçado | A marca sai dos nós que ainda existem e o estado volta a Normal |
| O estado esconde o próprio elemento | O estado se solta e a seleção cai na raiz; o aviso na tela fica para a S12.4d |
| Projeto já usa `data-layers-force` | O loader remove o atributo do autor, na carga |
| `:hover` em bloco com seletor que o navegador recusa | O bloco continua inválido, como hoje: a troca não toca nos casos que o navegador recusa |
| Mudança pendente com `states` inválido | As mudanças guardadas daquele projeto são descartadas juntas, como qualquer pendência inválida; as requisições ficam |

## Implementation Outline

- **S12.4a** — fundação e motor de estado → plano em [2026-12-28-s12-4a-light-table-foundation](../plans/2026-12-28-s12-4a-light-table-foundation.md)
- **S12.4b** — casca, projetos, temas e câmera → plano em [2026-12-29-s12-4b-light-table-opening](../plans/2026-12-29-s12-4b-light-table-opening.md)
- **S12.4c** — Níveis, Árvore, Regras, busca por valor, esconder e esqueleto → plano em [2026-12-29-s12-4c-light-table-page](../plans/2026-12-29-s12-4c-light-table-page.md)
- **S12.4d** — propriedades, regras que perdem e estado forçado na tela → plano próprio
- **S12.4e** — medir, usar a página, lado a lado, cobertura, atalhos e aceite → plano próprio

## Verificação

> As-built: ver D1 e D7, em [Desvios as-built](#as-built-deviations).

| Critério | Prova | Fatia |
|---|---|---|
| Sem `?ui`, nada muda | E2E de hoje verde; DOM do app comparado com o de referência, com `data-dc-tpl` e classes `scp…` normalizados; estilo calculado do projeto igual com e sem a troca, em seis fixtures | a, e em todas |
| Editar `:hover` e gravar na regra certa | E2E em `student-dashboard`, `traval` e `vcard-portfolio`: editar, provar e conferir o arquivo. No `traval`, o teste põe um botão de classe `btn` no mock, porque nenhum elemento dali casa uma regra `:hover`. Na fatia d, editar pela Mesa, abrir a tela atual e salvar por ela | a, d |
| Marca com a mesma especificidade | Unit de `scopeAst` e `parseSheet`; E2E no shadow root | a |
| Até 50 controles na abertura | E2E com a regra acima | b, e |
| Projetos e arquivos | E2E de hoje do grupo, rodado também na Mesa | b |
| Seguir o sistema | E2E com `emulateMedia` | b |
| Contraste de 4,5 em todo texto, sete temas | Unit na tabela de temas e E2E no texto renderizado | b, e |
| Busca por valor | `2rem` e `#7380ec` acham os elementos certos | c |
| Coberto em até dois cliques | E2E em três projetos | c |
| Nenhuma caixa sem nome | E2E em três projetos | c |
| Medida igual à do navegador | 100 pares sorteados com semente fixa | e |
| Órbita até 1,1 × a da tela atual | Tempo da thread principal por movimento do mouse na órbita: mediana de 5 rodadas alternadas, mesma execução, mesma câmera e separação. O intervalo entre quadros é só registrado: com renderização por software ele oscila e não reage ao custo da thread principal. Medido: 0,22 a 0,29 da tela atual | a (palco), e |
| Paridade | Teste da lista | a, e em todas |
| Interface | Captura no Chromium em toda task de tela, comparada ao board | todas |

As dez buscas do dono, as três pessoas em 60 segundos e os 50 quadros por segundo com 1.500 planos são gate da S12.12, como diz a spec geral.

## Limites

- Estado forçado cobre hover, foco e clique. `:checked`, `:disabled` e `:target` ficam com Usar a página.
- Animações disparadas pelo estado aparecem no palco, mas são canceladas nas cópias da prova.
- Efeito colateral de uma mudança de estado fora dos alvos não é medido na rodada do estado.
- Regra aninhada cujo prelúdio, ou o de um pai aninhado, não começa por `&` não pode ser forçada, como em `.a{.b{&:hover{…}}}`: o css-tree não lê o seletor dela.
- Estado depois de pseudo-elemento, como `::-webkit-slider-thumb:active`, e estado de um irmão, como `.campo:focus + .rotulo`, não podem ser forçados.
- Uma mudança de estado em `em` (ou herdada, ou `currentcolor`) cuja fonte também muda no estado pode ser recusada, porque a rodada do estado compara só os alvos.
- Forçar Foco liga sempre `:focus-visible`; `:focus:not(:focus-visible)` nunca casa. Forçar Clique não liga foco; os dois podem ser somados.
- Uma folha que usa `[data-layers-force]` nos próprios seletores deixa de casar.

## Decisões

| Tema | Decisão | Por quê | Origem |
|---|---|---|---|
| Entrega | Cinco fatias micro, em ordem | Cada plano fica revisável e a chave esconde o que falta | Spec geral, § Paridade |
| Contagem | Linhas de dados do projeto não contam | O limite não pode depender do projeto | Proposta desta spec |
| Meta do mock | 40, com gate em 50 | As alças da S12.6 entram no mesmo limite | Proposta desta spec |
| Troca de seletor | Nas duas telas | Um caminho só; a pendência de estado pode ser provada em qualquer uma | Proposta desta spec |
| Gravar antes da S12.5 | Pela tela atual | A pilha e o Salvar são da S12.5; a pendência já é comum às duas telas | Spec geral, § Paridade |
| Estado sem regra | Recusar | Criar `:hover` muda o projeto além do valor pedido | Proposta desta spec |
| Mock | O canvas da S12 vira a fonte da Mesa; `docs/design/s12-light-table` continua separado de `ui-mock` até a S12.12 | O teste de cobertura do `ui-mock` descreve a tela atual | ADR de 2026-12-25 |
| Visual congelado e skill | Na fatia a: a exceção para `?ui=mesa` entra no `CLAUDE.md`, ou completa a da S12.3; a skill `layers-ui-mock` passa a citar os dois canvases | ADR | ADR de 2026-12-25 |

D1, D2, D3 e D4 estão fechadas.

> [!DECISION] D1 contagem de controles
> - **Opção A**: linhas de dados do projeto não contam; gate de 50, mock em 40 (**escolhida pelo dono em 2026-12-28**)
> - **Opção B**: contam; o protótipo plano, com 69, precisa perder 19 no mesmo projeto

> [!DECISION] D2 abertura calma e cores
> Mock aprovado pelo dono em 2026-12-29, nos quadros `Abertura*` do canvas. O aviso de cor ilegível saiu da spec na mesma data: as quatro cores passam nos sete temas e a Mesa não aceita outra.

> [!DECISION] D3 cores de seleção
> - **Opção A**: as quatro do protótipo na Mesa; as sete continuam na tela atual até a S12.12 (**escolhida pelo dono em 2026-12-28**)
> - **Opção B**: as sete nas duas telas

> [!DECISION] D4 mock de esconder, busca por valor e papéis
> Quadros `PaginaEsconder`, `PaginaEscondidos`, `PaginaValor` e `PaginaEsqueleto` no canvas. O dono aprovou os quatro, junto com o plano da S12.4c, em 2026-12-29.

## Model Routing

| Step | Role | Tier | Model | Rationale |
|---|---|---|---|---|
| S12.4a a S12.4e, código e testes | gen | Standard | Workhorse | interfaces fechadas nos planos |
| Boards das fatias b, c, d, e | gen | Architectural | Architect | `/design`, como pede `layers-ui-mock` |
| Planos b a e | gen | Architectural | Architect | desenho de várias partes |
| Revisão de cada plano, task e branch | review | Architectural | Architect | verificador no tier do gerador ou acima |

Executor: none — as tarefas mecânicas são roteadas dentro de cada plano.

> [!DECISION] gh-issue-gate
> Issue-worthy: **No** — o trabalho já é rastreado pela folha S12.4 e suas fatias no roadmap.

> [!DECISION] phase-intake
> Classificação: **micro** `S12.4a` a `S12.4e` sob **S12.4**, como a spec geral prevê. Destino: Unreleased. Não é fork.

> [!DECISION] execution
> Method: Default **Subagent-driven**, uma branch por fatia; a primeira usa a branch desta spec.

## As-built deviations

As fatias a e b (S12.4a e S12.4b) estão prontas, a c (S12.4c) está na branch dela e faltam d e e; por isso a spec continua `draft`. Nas fatias a e b, o texto das seções já foi corrigido onde a spec estava errada. As linhas D12 em diante são da fatia c: o texto das seções ficou como estava, e vale a linha da tabela.

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| D1 | Verificação, órbita | Limite de 1,1 ×, sem dizer a métrica | O limite vale para o tempo da thread principal por movimento do mouse; o intervalo entre quadros é só registrado | env-constraint | test | `6ed8354` |
| D2 | Preferências, contrato da chave | A tela atual reabre com a última câmera usada | A Mesa abre centrada e ignora a câmera guardada. Se a câmera for mexida nela, a tela atual reabre plana, com o Explodido desligado | review-finding | review | `b3b618d` |
| D3 | Preferências, fontes | Não dizia o nome das famílias | Nomes privados, `Mesa Archivo` e `Mesa Spline Sans Mono`, para não mudar um projeto que pede Archivo | spec-error | impl | `3b57be8` |
| D4 | Marca | Não previa um estado que esconde o próprio elemento | A marca é solta e a seleção cai na raiz; o aviso fica para a S12.4d | spec-error | review | `4ffbe2c` |
| D5 | Prova | Estado pintado por último, uma rodada por conjunto | O conjunto em prova é pintado por último, e a rodada se divide quando marcar todos os alvos juntos muda as regras deles | spec-error | impl | `0c61dab` |
| D6 | Limites | A recusa de `em` estava citada, mas não escrita | Escrita em Limites | spec-error | review | `451ec09` |
| D7 | Verificação, projetos reais | Editar um `:hover` do `traval` | O teste acrescenta um botão `btn` ao mock, porque nenhum elemento dali casa uma regra `:hover` | spec-error | impl | `0c61dab` |
| D8 | Abertura, painel da câmera | O plano fixava zoom 1 e página centrada nos ângulos | 3/4, Topo, Frente e Lado enquadram a página inteira; com zoom 1, os planos de cima saíam do palco | spec-error | impl | `cd58f51` |
| D9 | Abertura, colunas | Não dizia o que acontece quando as colunas não cabem | Em janela estreita, abrir uma coluna fecha a outra, e a largura guardada só muda quando a largura na tela muda | spec-error | review | `1152ee5` |
| D10 | Abertura, palco | Não falava de selecionar texto no palco | O texto da página no palco não pode ser selecionado com o mouse: o arrasto de texto do navegador travava o giro | scope-add | impl | `17a6740` |
| D11 | Mock da abertura | Nome Layers com largura 125% | Largura normal, porque `fonts/mesa.css` não tem o eixo de largura | env-constraint | impl | `61f5f5a` |
| D12 | Contrato da chave | Depois de mexer na câmera na Mesa, a tela atual reabre com a última usada | Fechar e reabrir um projeto na Mesa devolve a vista guardada na carga da página, e não a última usada nela; o mesmo quando o `layers.json` quebra e é consertado. Motivo: protege a vista da tela atual | review-finding | review | `58b89d9` |
| D13 | c, Esconder | Não falava do ramo separado nem do isolamento | Esconder a raiz do ramo separado volta à página plana e recentra a câmera. Esconder a raiz do isolamento, ou quem a contém, sai do isolamento e mantém a câmera. O mesmo quando, depois de um `scan`, o ramo ou o isolamento cai num elemento escondido | spec-error | review | `77ee8e5`, `17f2d24` |
| D14 | c, Esconder | Não falava de enquadrar | Enquadrar um elemento escondido não faz nada, e os filhos escondidos não contam num enquadramento | spec-error | review | `17f2d24` |
| D15 | c, Esconder | Não falava de separar a partir de um escondido | "Separar a partir daqui" num elemento escondido primeiro o mostra | review-finding | review | `17f2d24` |
| D16 | c, Esconder | Só o aviso com Mostrar tudo | O aviso desce quando o banner de arquivo mudado aparece; a segunda metade de um duplo clique num botão que some é descartada; o foco volta ao palco quando H ou R removem o aviso com o foco nele; Shift+H e Caps Lock valem como H; a linha escondida e selecionada mantém a cor da seleção; em Níveis e Regras a marca é só o nome na cor de texto secundário | scope-add | impl | `77ee8e5`, `04d67bd`, `17f2d24` |
| D17 | c, Níveis | Não falava das cores com uma seleção | Na Mesa, a seleção não achata nem esmaece as camadas de fora do ramo dela, e o realce de um nível vale para o nível inteiro. Decisão do dono em 2026-12-30 | scope-add | review | `56cfe02`, `8e15de9` |
| D18 | c, Menu | Não falava dos itens nem do foco | "Código da regra" não aparece para um elemento sem regra própria, nem em janela sem lugar para a coluna; o foco volta ao palco depois de uma ação, menos em "Código da regra", que o leva ao campo do código; com Esc ou Tab, volta à linha que abriu o menu, ou ao palco se não foi uma linha; Ctrl + clique no macOS conta como ponteiro, sem teste em aparelho | spec-error | review | `bf22c19`, `521e2d2` |
| D19 | c, Ramo | Não falava de recentrar, de Esc nem da câmera com um ramo | 0, Recentrar e dois cliques no fundo desfazem o ramo e voltam à vista inicial da página separada inteira (yaw 0 sobre a base de -32, tilt 0); Esc só mexe na câmera quando sai de um isolamento: aí mantém o ramo e vai para 3/4 (yaw -32, tilt 30), que nem sempre é a vista em que o ramo foi separado; a câmera gira na profundidade do que foi enquadrado, e o elemento enquadrado fica no lugar quando o ramo muda | spec-error | review | `d4f4939`, `9e71b58`, `9bc2799` |
| D20 | c, Árvore e Regras | Não detalhava a lista | Em Regras, a contagem e os usos são os do grupo da regra, que alcança mais que as linhas da tela atual; o código fica logo abaixo da regra, antes dos usos, e abri-lo seleciona o elemento; não há controle de alcance, e a edição vale para todos; os arquivos começam abertos; na busca, os ancestrais de um achado abrem mesmo sem "Só os achados", e o texto fora dos achados mantém a cor | spec-error | impl | `26f5253`, `b0529c1` |
| D21 | c, Busca por valor | Comprimento pelo valor escrito na regra vencedora ou pelo calculado; não dizia a lista em que a busca acontece | O valor escrito é o do `style=""` quando ele vence, para um ajuste pendente contar. A busca fica em Regras quando essa é a lista; de Níveis, vai para a Árvore, e o botão marcado é o da lista na tela | review-finding | review | `587d785`, `7f38b17` |
| D22 | c, Papéis | `role` ou `aria-label` | `role="none"`, `role="presentation"` e rótulo em branco contam como ausentes | spec-error | review | `4a82de3` |
| D23 | c, Esqueleto | Não dizia o desenho | O espaço livre é o hachurado da seleção com as caixas dos filhos recortadas; folha de texto são barras sem contorno, salvo com fundo, borda ou sombra; a seleção e as folhas de texto não levam nome, e um elemento com opacidade 0 também não; com "Esconder caixas que só agrupam", o nome sai com a caixa; `video` e `canvas` levam a caixa cruzada; as opções ficam abaixo do Plano; o esqueleto continua ligado na troca de layout | spec-error | impl | `8d8dcb6`, `bd067da` |
| D24 | c, Esqueleto | "Só agrupa" como caixa sem nada próprio | O teste não vê pseudo-elementos, `outline` do CSS, `backdrop-filter` nem `background-clip: text`: uma caixa que só pinta por um deles é desenhada tracejada | env-constraint | review | `8d8dcb6` |
| D25 | c, Esqueleto | Não falava do custo no arrasto | O primeiro quadro de um arrasto fica mais lento com o esqueleto ligado: 150 a 183 ms, contra 83 a 117 ms sem ele, medidos com desenho por software num contêiner | env-constraint | test | `8d8dcb6` |
| D26 | Verificação, órbita | Mesmo protocolo para a órbita | Com o esqueleto, o arrasto de aquecimento é de 1500 ms, e não 800, nas duas telas: com 800, o próprio arrasto de aquecimento rendia menos de 10 quadros e o teste parava antes da medição | env-constraint | test | `8d8dcb6` |
| D27 | c, Menu e teclas | Não falava das teclas | / numa janela estreita abre a coluna, fechando a outra se for preciso | spec-error | impl | `bf22c19` |
| D28 | c, Árvore | Não falava do clique numa linha | Selecionar por uma linha da coluna nunca rola a lista, e em Regras não abre outra regra; a seleção feita no palco leva a lista até o elemento | review-finding | review | `b0529c1` |
| D29 | c, Níveis (contraste) | Texto com 4,5 ou mais | Na Mesa, o rótulo da moldura do nível tem o fundo opaco na cor da seleção; com o alfa de "Destaque do nível" em 0, o padrão, dava de 2,48 a 3,05 nos sete temas | review-finding | test | `98e6102` |
| D30 | c, Ramo | Não falava de Restaurar padrões nem de Importar com um ramo separado | Os dois também aplicam a distância entre camadas ao ramo separado; antes, a página plana não tinha distância a mudar | spec-error | impl | `bf22c19` |
| D31 | c, Ramo | Não falava da distância depois de levar o Plano a 0 | Arrastar o Plano grava a distância só ao soltar, e soltar em 0 mantém a de antes. Pelo teclado, cada passo grava a dele, e em 0 volta a maior desde que o deslizador ganhou o foco; antes, o ramo seguinte se separava com distância 1 a 4 | review-finding | review | `9595528` |
| D32 | c, Árvore e Menu | Não falava de uma carga com a coluna ou o menu em uso | Quando uma carga monta, o realce da linha sob o ponteiro sai e o menu do elemento fecha; cancelar a confirmação mantém o menu. Se a busca por valor fica vazia com o foco num achado, o foco vai ao campo de busca | review-finding | review | `3c5ba49` |

**Sem causa identificada:** na prova de 1500 elementos sem mudança de estado, 10 rodadas alternadas contra o commit-base deram a mesma mediana das repetições (135 e 136 ms), mas um quarto das repetições da branch passa de 194 ms, contra 144. O orçamento é 1000 ms.

**Fica para a S12.5:** abrir outro projeto sem fechar o atual descarta, sem perguntar, as edições que não podem ser guardadas: mais de 200, armazenamento cheio, código digitado e ainda não aplicado, ou projeto carregado pela metade. A tela atual já faz o mesmo.
