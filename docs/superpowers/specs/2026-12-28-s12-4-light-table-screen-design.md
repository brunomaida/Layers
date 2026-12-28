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
| Os mesmos, sem as linhas que vêm do projeto | atual 93; protótipo plano 49 | O desenho passa por um, sem folga para as alças da S12.6 |
| Texto secundário do tema Linho sobre a mesa | 4,38 | Abaixo de 4,5; precisa de cor nova |
| Cor da seleção como texto sobre `mesa` ou `campo` | abaixo de 4,5 em seis dos sete temas; só Sala escura passa em tudo | Precisa de regra de uso ou de cor nova |
| `.b:is(:hover, [data-layers-force~="hover"])` no shadow root | vence `.b`, empata com `.b.b` e perde para ela quando ela vem depois; funciona em `:not()`, `:has()`, antes de `::before` e no ancestral | A troca de C2 vale e mantém a especificidade |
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
        └─▶ sel.match ────────▶ matchBlocks ─▶ targetOf ─▶ regra do estado
```

### Mockup: abertura (fatia b, sujeita ao mock)

```
┌────────────────────────────────────────────────────────────────────────┐
│ Layers  Student Dashboard ▾   Início  Lado a lado ▾   ↶ ↷  [Revisar]   │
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
- Sem `ui=mesa`, o DOM do app é igual ao de `5e69150` (ou ao da S12.3, se ela já estiver em `develop`), e a suíte E2E de hoje fica verde.
- A Mesa só responde às teclas cujo efeito ela mostra. Uma ação que abre algo que a Mesa ainda não desenha, como `shortcuts`, não roda: o estado aberto e invisível prenderia o teclado.
- A Mesa abre plana em toda carga. A câmera continua na sessão comum; por isso, abrir a tela atual depois da Mesa mostra a última câmera usada, como hoje entre duas cargas.

### Preferências

- Ficam em `layers/v1/ui`, na chave `mesa`, um objeto. A tela atual o carrega sem mudar, porque `mesa` entra em `UI_KEYS` e no estado inicial.
- `LayersCore.mesaPrefs(raw)` valida na leitura, na importação e na exportação: aceita só as chaves conhecidas, com o tipo e o conjunto certos, e completa com o padrão. Hoje `loadUi` aceita qualquer valor e `sanitizeUi` só compara `typeof`, o que deixaria passar `null` e listas.
- Restaurar padrões da Mesa não mexe nas chaves da tela atual, e o contrário também não.
- Com `?embed=atlas`, nada vai para `layers/v1/*`; a regra vem da S12.3. Se a S12.3 não estiver em `develop`, `embed` continua sem efeito nas duas telas.

## Estado forçado (C2)

### Marca

| Estado pedido | No elemento | Nos ancestrais, até o host |
|---|---|---|
| Hover | `hover` | `hover` |
| Foco | `focus focus-visible focus-within` | `focus-within` |
| Clique | `active hover` | `active hover` |

A marca é o atributo `data-layers-force` e imita o navegador: o mouse sobre um filho também liga `:hover` no pai, e quem clica está sobre o elemento. Estados podem ser somados. A marca vale para a seleção atual; trocar de seleção, de layout ou de projeto a remove. Ela nunca vai para arquivo, exportação, requisição ou sessão.

### Seletor

- `scopeSelector` troca `:hover`, `:active`, `:focus`, `:focus-visible` e `:focus-within` por `:is(<pseudo>, [data-layers-force~="<nome>"])`, pela árvore sintática. Texto igual dentro de string, comentário ou seletor de atributo não muda.
- Vale dentro de `:is`, `:not`, `:has`, `:host()` e regra aninhada.
- A troca acontece nas duas telas. Sem a marca, o resultado é igual ao de hoje, e assim a tela atual também consegue provar e gravar uma mudança de estado que ficou pendente.
- `spec`, `selector` e `full` continuam os do autor. Só `match` e o CSS mostrado mudam.
- `sel.states` lista os estados que o seletor pede fora de `:not()`.

### Edição

1. Com um estado forçado, a regra de destino é a mais forte, entre as ativas do elemento, que pede algum dos estados forçados. A preferência é a que já declara a propriedade.
2. A mudança leva `states`: os estados que são pedidos pela regra e estão forçados. Ajuste normal não tem o campo.
3. Sem regra para o estado, a edição é recusada: `Nenhuma regra de <estado> neste elemento. Crie a regra no código para editar este estado.` Criar a regra sozinha fica fora desta folha.
4. "Só este" usa o caminho do elemento mais `:is(<seletor da regra>)`, que já carrega o estado.
5. Duas mudanças da mesma propriedade, uma normal e uma de estado, são independentes.

### Prévia

Uma mudança com `states` só aparece no elemento que tem todas essas marcas. Ao soltar o estado, a prévia volta ao valor normal, e a mudança continua na lista. Em "Os N iguais", a prévia aparece no elemento forçado, e a gravação vale para os N.

### Prova

- **Rodada normal:** a de hoje, sem marca nas cópias. Só as mudanças sem `states` são pintadas; as propriedades das outras também são comparadas. Se uma mudança de `:hover` altera o estado normal, ela aparece como efeito colateral.
- **Uma rodada por conjunto de estados:** as duas cópias recebem a marca nos alvos e ancestrais. Na cópia A entram todas as mudanças, com as de estado por último. Só os alvos e as propriedades dessas mudanças são comparados.
- A ordem entre mudanças e o teste "a regra alcança o elemento" são calculados com a marca ligada.
- A comparação restrita aos alvos pode recusar uma mudança em `em` cuja fonte também muda no `:hover`; nunca aprova uma sem efeito. Está em Limites.

## A tela, por fatia

| Fatia | Entrega | Mock | Depende |
|---|---|---|---|
| **S12.4a** Fundação | Chave, raiz da Mesa com cabeçalho e palco planos, preferências, fontes, estado forçado no motor, lista de paridade | `Main`, só cabeçalho e palco | — |
| **S12.4b** Abertura e aparência | Menu do projeto, projetos e arquivos, colunas, câmera, sete temas, claro e escuro do sistema, aviso de cor ilegível | **Abertura calma e cores: falta desenhar** | a |
| **S12.4c** Página | Níveis, Árvore, Regras, busca por valor, esconder elemento, menu do botão direito, esqueleto com papéis | `Main`, `Regras`, `Esqueleto`; falta o esconder | b |
| **S12.4d** Propriedades | Painel completo, regras que perdem, estado forçado na tela, alcance, código da regra | `Propriedades`; falta o seletor de estado | b |
| **S12.4e** Palco e fechamento | Medir entre dois elementos, caixa, usar a página, estados do projeto, lado a lado, cobertura, atalhos; aceite da folha | `Main`; falta medir entre dois | c, d |

Uma fatia com "falta" começa pelo board, no canvas da S12, e só vira código depois da aprovação do dono. Cada fatia tem o próprio plano, escrito quando a anterior entra em `develop`.

### b · Abertura e aparência

- **Controle à vista** é cada elemento operável (botão, campo, deslizador, seletor, link ou divisória com teclado), habilitado ou não, com 2 px ou mais, dentro da janela e não coberto. Linhas que repetem dados do projeto não contam: níveis, elementos da árvore, regras, layouts e mudanças. Sem isso, o limite dependeria do tamanho do projeto.
- **Medição:** 1440 × 900, `student-dashboard`, um elemento selecionado, armazenamento vazio. Um helper de E2E aplica a mesma regra às duas telas.
- O gate é até 50. O mock mira em 40, para a S12.6 pôr as alças sem estourar. Candidatos a sair da vista, com acesso por tecla, menu ou cursor: os quatro ângulos, Caixa, Usar a página, a explicação de Mudanças vazia, o controle numérico repetido ao lado do deslizador. O que sai é decisão do mock.
- O protótipo mostra Pedir ao Claude e Mudanças. Até a S12.7 e a S12.5, o lugar fica livre; a Mesa não mostra botão sem função.
- **Contraste:** todo texto com 4,5 ou mais sobre o fundo em que aparece, nos sete temas e nas quatro cores de seleção. O mock troca as cores que falharam. Um teste calcula os pares a partir da tabela de temas, e o E2E mede o texto renderizado.
- **Sistema:** a opção Seguir o sistema escolhe entre um tema claro e um escuro pela `prefers-color-scheme` e troca sem recarregar. Vem ligada.
- **Cor ilegível:** se a cor da seleção tiver menos de 4,5 no tema atual, o painel de aparência avisa e oferece a mais próxima que passa. Nada é trocado sozinho.
- **Projetos e arquivos:** o E2E de hoje desse grupo roda nas duas telas, com seletores por tela num helper.

### c · Página

- **Busca por valor:** texto que é cor ou número com unidade procura também nos valores. Cores são comparadas depois de normalizadas (`#7380ec` = `rgb(115, 128, 236)`); comprimentos, pelo valor escrito na regra vencedora ou pelo calculado em px. O resultado diz a propriedade achada. A varredura espera 150 ms sem digitação.
- **Esconder:** tira um elemento do palco sem isolar e sem mudar a página nem o arquivo. Clique no elemento de cima e esconder são os dois cliques que chegam ao de baixo. Há uma marca na linha e Mostrar tudo.
- **Papéis no esqueleto,** a primeira regra que casar: `role` ou `aria-label`; tag semântica (`h1`–`h6` título, `ul`/`ol` lista, `button` botão, `a` link, `img`/`svg` imagem, `input` campo, `table` tabela, `nav`, `header`, `footer`, `main`, `form`); três ou mais filhos iguais, "lista de N"; só texto, "texto"; id ou classe; por fim, "caixa" com o tamanho. Nenhuma fica sem nome.

### d · Propriedades

- Cada propriedade mostra a regra vencedora e, ao abrir, as que perderam, riscadas, com o motivo de `resolveProp` em texto: `importante`, `inline`, `camada`, `especificidade`, `ordem`, `media`.
- A ajuda cita o limite do `:nth-child` conhecido desde a S12.1.
- O seletor de estado oferece Normal, Hover, Foco e Clique. Com um estado ligado, o painel diz qual regra recebe a edição.

### e · Palco e fechamento

- Medir entre dois elementos quaisquer: o primeiro clique marca, o segundo mede. As distâncias vêm dos retângulos da página plana, também com o palco inclinado.
- Fecha a lista de paridade da folha e os critérios de aceite abaixo.

## Lista de paridade

`docs/s12-parity.md`, criada na fatia a: uma linha por função das 58 do Layers, com `Função`, `Grupo`, `Folha ou fatia`, `Teste na tela nova` e `Situação` (`na Mesa` ou `só na atual`). Um teste confere que são 58 linhas, sem repetição, e que toda linha `na Mesa` cita um teste que existe. A S12.12 só fecha com todas `na Mesa`.

## Falhas e casos de borda

| Situação | Comportamento |
|---|---|
| `ui=Mesa`, `ui=` ou `ui=mesa&ui=x` | Tela atual, exceto o último: vale o primeiro valor |
| `layers/v1/ui.mesa` corrompido, `null` ou lista | Padrões da Mesa; as outras preferências ficam |
| Elemento sumiu do DOM com estado forçado | A marca sai dos nós que ainda existem e o estado volta a Normal |
| Projeto já usa `data-layers-force` | O loader remove o atributo do autor, na carga |
| `:hover` em bloco com seletor que o navegador recusa | O bloco continua inválido, como hoje |
| Mudança pendente com `states` inválido | A entrada é descartada pela validação de pendentes |

## Implementation Outline

- **S12.4a** — fundação e motor de estado → plano em [2026-12-28-s12-4a-light-table-foundation](../plans/2026-12-28-s12-4a-light-table-foundation.md)
- **S12.4b** — board da abertura calma e das cores, depois casca, projetos e temas → plano próprio
- **S12.4c** — Níveis, Árvore, Regras, busca por valor, esconder e esqueleto → plano próprio
- **S12.4d** — propriedades, regras que perdem e estado forçado na tela → plano próprio
- **S12.4e** — medir, usar a página, lado a lado, cobertura, atalhos e aceite → plano próprio

## Verificação

| Critério | Prova | Fatia |
|---|---|---|
| Sem `?ui`, nada muda | E2E de hoje verde e DOM comparado com o de referência | a, e em todas |
| Editar `:hover` e gravar na regra certa | E2E em `student-dashboard`, `traval` e `vcard-portfolio`: editar, provar e conferir o arquivo; pela tela na fatia d | a, d |
| Marca com a mesma especificidade | Unit de `scopeAst` e `parseSheet`; E2E no shadow root | a |
| Até 50 controles na abertura | E2E com a regra acima | b, e |
| Contraste de 4,5 em todo texto, sete temas | Unit na tabela de temas e E2E no texto renderizado | b, e |
| Busca por valor | `2rem` e `#7380ec` acham os elementos certos | c |
| Coberto em até dois cliques | E2E em três projetos | c |
| Nenhuma caixa sem nome | E2E em três projetos | c |
| Medida igual à do navegador | 100 pares sorteados com semente fixa | e |
| Órbita até 1,1 × a da tela atual | Mediana de 5 rodadas alternadas, mesma execução | a (palco), e |
| Paridade | Teste da lista | a, e em todas |
| Interface | Captura no Chromium em toda task de tela, comparada ao board | todas |

As dez buscas do dono, as três pessoas em 60 segundos e os 50 quadros por segundo com 1.500 planos são gate da S12.12, como diz a spec geral.

## Limites

- Estado forçado cobre hover, foco e clique. `:checked`, `:disabled` e `:target` ficam com Usar a página.
- Animações disparadas pelo estado aparecem no palco, mas são canceladas nas cópias da prova.
- Efeito colateral de uma mudança de estado fora dos alvos não é medido na rodada do estado.
- Uma folha que usa `[data-layers-force]` nos próprios seletores deixa de casar.

## Decisões

| Tema | Decisão | Por quê | Origem |
|---|---|---|---|
| Entrega | Cinco fatias micro, em ordem | Cada plano fica revisável e a chave esconde o que falta | Spec geral, § Paridade |
| Contagem | Linhas de dados do projeto não contam | O limite não pode depender do projeto | Proposta desta spec |
| Meta do mock | 40, com gate em 50 | As alças da S12.6 entram no mesmo limite | Proposta desta spec |
| Troca de seletor | Nas duas telas | Um caminho só; a pendência de estado pode ser provada em qualquer uma | Proposta desta spec |
| Estado sem regra | Recusar | Criar `:hover` muda o projeto além do valor pedido | Proposta desta spec |
| Mock | O canvas da S12 vira a fonte da Mesa; `docs/design/s12-light-table` continua separado de `ui-mock` até a S12.12 | O teste de cobertura do `ui-mock` descreve a tela atual | ADR de 2026-12-25 |
| Visual congelado | A exceção para `?ui=mesa` entra no `CLAUDE.md`; se a S12.3 já a criou, a linha é completada | ADR | ADR de 2026-12-25 |

Para o dono decidir no mock da fatia b, sem bloquear a fatia a: o que sai da vista na abertura e as cores que falharam no contraste.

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
