---
type: report
solution: Layers
---

# Comparação: Layers × editor visual do artefato (ve)

Base: Layers `develop` `8ad5ffd` (CHANGELOG 0.25.0) contra o `ve` publicado no artefato `1796417704-e89d`, em 04/12/2026.

## Medição da vista 3D

Mesma máquina e mesmo arrasto (60 movimentos), Chromium headless **sem GPU**. Os números absolutos ficam piores que num i7 com GPU, mas a comparação entre as linhas vale.

| Caso | Planos | ms/quadro média | p95 |
|---|---|---|---|
| ve, etapa Início | 99 | 34 | 67 |
| ve, etapa Perfil | 179 | 50 | 83 |
| ve, etapa Benchmarks | 138 | 32 | 50 |
| ve, etapa Portfolio | 78 | 24 | 50 |
| Layers, `student-dashboard` | 136 | 62 | 92 |
| Layers, `plain-admin` | 461 | 208 | 340 |

O `ve` move a câmera inteira com uma só transformação e serve bem até uns 200 planos. O corte por viewport e o agrupamento por `z` do Layers (S4.5, S4.9) só pagam acima de uns 400 planos.

Tempo para abrir o 3D no `ve`: 73 a 185 ms. Medido no `ve`: cerca de 24 ms para selecionar e cerca de 52 ms por edição.

## O que o Layers tem e o ve não tinha

| # | Recurso do Layers | Situação no ve | Status |
|---|---|---|---|
| 1 | Botão direito com as camadas L0…Ln sob o ponteiro e o submenu "Ações do ramo" (`ctxMenuModel`, `ancestorAt`, `fitCtx`) | não tinha | **portado** em 04/12 |
| 2 | Explodir ramo com `collapseAt` | só isola o ramo com duplo clique | pendente |
| 3 | Escopo `ask` e "também afeta N usos" (`countUses`) | só Selecionados / Todos iguais | **portado** em 04/12, como o modo Perguntar e "afeta N elementos" |
| 4 | Revisão antes de gravar: ver diff (`lineDiff`), rascunho, aprovar, reverter com `.bak` | cada edição publica o `style.json` | pendente |
| 5 | Gravar no CSS de origem (`patchCss`, `data-src`) | a release embute um CSS gerado | feito (S10.5): publicar só os marcados, exportar a lista e [procedimento do Claude Code](aplicar-no-fonte.md) |
| 6 | Registro único de ações e atalhos (`ACTIONS`, `SHORTCUTS`, `keyAction`, `tooltip`) | atalhos espalhados no handler | feito (S10.4): VE.keys |
| 7 | Requisições manuais → Markdown (`requestsMarkdown`) | não tem | pendente |
| 8 | Núcleo puro testado (Vitest, bench, orçamentos e2e) | nenhum teste automatizado | pendente (ciclo 1 do briefing) |
| 9 | Espalhar: várias páginas lado a lado com LOD | o 3D mostra uma etapa por vez | pendente |
| 10 | Pendências com hash e "alvo a confirmar" | não tinha | **portado** em 04/12, adaptado: impressão `fp` por chave e "N a confirmar" |
| 11 | Escala: árvore virtualizada (`treeSlots`), corte e agrupamento por `z` no 3D, `will-change` só no arrasto | árvore até 400 filhos por nó, 3D até 700 planos | pendente (só em artefato grande) |

## Onde o ve está à frente

- Edita ao vivo dentro do host, sem snapshot nem varredura fora da tela.
- Faz operações de estrutura: mover entre blocos e etapas, duplicar, mudar a ordem, colunas e linhas de grade, e `+`/`−` na própria página.
- Tem escopos por largura de tela (`b`, `d`, `m` com media queries).
- Edita textos bilíngues PT/EN.
- Tem estilos nomeados (`sty`, `use`).
- Separa runtime e editor, com build `--no-editor` e `--release`.

## O que não se aplica ao ve

Ficam fora porque são do produto Layers, não de um módulo embutido:
- FS Access;
- loader de pasta, zip ou GitHub;
- cobertura de layouts;
- temas e Aparência;
- multi-projeto.

## Checagem de edições velhas no estado publicado

A checagem marcou 6 itens do `fixtures/style.live.json`:

| Chave | Situação | Detalhe |
|---|---|---|
| `#cv > p:nth-child(2)` (removido) | **mudou** | Era `p.cv-h` ("Tecnologia, gestão…") e agora aponta para a frase nova `p.cv-t`, que fica escondida. |
| 3 × `span.ini-go` em `#cv > section:nth-child(5) …` (removido) | some | A lista foi para a seção 6, onde já há remoções equivalentes. |
| `#soc > div:nth-child(1) > p:nth-child(2) > span:nth-child(1)` (removido) | some | A página Ações foi refeita em linhas. |
| texto `span.bn` "SportCore ↗" em `section:nth-child(5)` | some | Já existe o mesmo texto gravado na seção 6. |

Essas 6 viram casos de teste da checagem.
