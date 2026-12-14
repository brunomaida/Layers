---
title: "S11.2 — Topo compacto e textos dentro das Camadas — design"
type: spec
solution: Layers
status: implemented
created: 2026-12-14
---

# S11.2 · Topo compacto e textos dentro das Camadas (design)

Esta leaf muda o painel do editor `ve`, sem mudar o que ele grava:

- O topo do modo Edição vira ícones e passa de 8 para 3 linhas (4 no pior caso).
- A aba "Textos" deixa de existir. A seção Camadas ganha a chave "Só textos".
- A lista (árvore de camadas ou de textos) ganha uma alça para mudar a altura, e a altura é lembrada.
- O editor de texto na linha fica só com os campos.

A fonte visual é o mock [s11-2-panel.html](../../../ve/docs/mock/s11-2-panel.html), aprovado pelo dono em 2026-12-14. Onde o mock e esta spec discordam, vale a spec.

## Intenção

O topo ocupa 246 px (8 linhas; 381 px e 14 linhas no pior caso, a 1440×900), antes de qualquer conteúdo. O dono quer no máximo 5 linhas. A aba Textos já edita (duplo clique, Enter ou F2), mas nada na tela avisa, e o dono entendeu que ela só mostrava. Juntar a lista de textos com as Camadas e mostrar um lápis resolve os dois.

Não é objetivo: mudar o estado salvo, o runtime, o adaptador, a revisão ou o diff. Não há tema claro no painel (o `ve` é só escuro). Não há ajuste para celular. O rodapé de mensagens (`#edx-st`) fica como está.

## Abordagens

| Tema | Consideradas | Escolha |
|---|---|---|
| Topo | A: barra única de ícones. B e C: variantes no mock da primeira rodada | A, escolhida pelo dono; B e C descartadas |
| Textos | Manter a aba e só avisar como editar; fundir como filtro no título das Camadas | Fundir (pedido do dono) |
| Como fundir | Uma árvore só, com as linhas de camada filtradas por "tem texto"; duas listas na mesma seção, trocadas pela chave | Duas listas (escolha do Claude Code, não do dono). A árvore de textos já tem agrupamento, janela de desenho, busca e editor próprios; filtrar a árvore de camadas obrigaria a refazer isso tudo |

## 1. Topo

| Linha | Conteúdo | Estilo |
|---|---|---|
| 1 | Título, desfazer, refazer, 3D, lado do painel, fechar (×) | Desfazer e refazer: par junto, sem borda nem fundo, ícone claro. 3D, lado e ×: sem borda nem fundo, ícone cinza. Há 6 px entre o lado e o × |
| 2 | "Vale para" (3 ícones de tela), "Aplicar a" (3 ícones de caixa), seleção (somar, iguais em varinha, limpar) | Botões cheios com borda; o ligado em ciano. "Aplicar a" mostra a contagem ao lado do ícone |
| 3 | Caminho do elemento; na ponta direita, o selo "⚠ N" das edições a confirmar | Uma linha só. O que não couber é cortado no começo, com "…", como no mock. O selo mostra "⚠ N"; "a confirmar" continua no DOM, escondido só visualmente |
| extra | "Afeta" (`#edx-aff`), só quando existe hoje | Uma linha, com Selecionar e Mostrar |

- Cada ícone leva o texto de hoje em `title` e `aria-label`, com a contagem: "Todos iguais (3)", "Todo o modelo (3)", "Selecionados (1)".
- A linha "Selecionado: …" (`#edx-who`) sai da tela quando há elemento selecionado, mas continua no DOM, escondida só visualmente, para o leitor de tela. O mesmo texto vira o `title` do caminho.
- Sem seleção, ou com o selecionado fora da etapa, `#edx-who` aparece no lugar do caminho, com o texto de hoje.
- Os ícones de desfazer e refazer (`IC.undo`, `IC.redo`) sobem 1 px no desenho, para alinhar com os outros.
- A linha de abas sai.
- As 3 linhas (4 no pior caso) valem a partir da largura padrão, 340 px. Entre 280 e 339 px a linha 2 pode quebrar em duas, o que ainda cabe nas 5 linhas.

## 2. Camadas com "Só textos"

> As-built: see D1, D2, D6

A chave fica no `<summary>` da seção, como `Só textos N`. O clique nela não abre nem fecha a seção. Ligar com a seção fechada também abre a seção. `N` é o total dos tipos ligados (o número que hoje fica na aba).

| | Desligada | Ligada |
|---|---|---|
| Corpo | Busca, Recolher, árvore de camadas | Busca, Recolher, controles de texto, faixa "A confirmar", árvore de textos |
| Clique | Seleciona | Seleciona |
| Duplo clique | Expande ou recolhe | Abre o editor |
| Enter / F2 | Enter seleciona | Abre o editor |
| Fim da linha | Olho (ocultar) | Lápis, na linha sob o mouse e na selecionada. `title`: "Editar (duplo clique, Enter ou F2)" |

Controles de texto, três linhas:

1. Busca e Recolher.
2. "Tipos 5/8 ▾" (abre os 8 chips logo abaixo, com contagens), "Sem tradução N", PT | EN, "página em PT". As três últimas só com 2 ou mais idiomas, como hoje.
3. Legenda `site` / `livre` numa linha; o texto completo no `title`.

O aviso "Prévia na página indisponível neste host" continua onde hoje, só com a chave ligada.

Regras:

- **Seleção.** É uma só nos dois modos. Ao ligar ou desligar, ela continua e a lista rola até ela.
- **Busca.** Cada modo guarda a própria busca. O atalho de busca foca o campo do modo atual e abre a seção.
- **Editor aberto.** Desligar a chave grava o campo aberto como Enter gravaria (`txLeave`). Se o texto saiu da página, a chave fica ligada. Recolher a seção não grava nem descarta.
- **Ações que hoje trocam de aba** (remover, escolher modelo, novo estilo, selo "⚠"): o corpo de edição está sempre na tela, então elas só abrem a sua seção. Não mexem na chave nem no campo aberto.
- **Leitura da página.** As linhas só são desenhadas com a chave ligada, nos gatilhos de hoje. Com a chave desligada, lê-se só para a contagem `N`: ao abrir o editor, ao abrir a seção e 500 ms depois da última mudança, nunca a cada tecla ou arraste. A leitura custa de 5,2 a 5,4 ms em 1.500 elementos (medido na S11.1). Com a seção fechada, nada é lido.
- **Estado lembrado.** `UI.tab` vira `UI.tx` (booleano). Um `UI.tab === 'tx'` salvo vira `UI.tx = true` com a seção Camadas aberta. Os tipos ligados continuam em `<uiKey>.tx`.
- **Topo.** Com a chave ligada, o topo fica inteiro (hoje a aba Textos esconde "Vale para" e "Aplicar a"). As seções de baixo continuam disponíveis.

## 3. Altura da lista

> As-built: see D5, D7

- Uma alça visível embaixo da lista substitui o `resize: vertical`.
- Arrastar muda a altura, de 90 px a 80% da janela. Com a alça em foco, ↑ e ↓ mudam 10 px, sem mover o elemento selecionado.
- Duplo clique volta ao padrão, `min(38vh, 340px)`.
- A altura vale para as duas listas e é guardada em `UI` (`UI.lh`), e não em `<uiKey>.lyh` como diz o texto do mock.
- Acima de 600 linhas, a lista de textos redesenha a janela visível ao mudar a altura.

## 4. Editor na linha

> As-built: see D3

- A linha do elemento continua na tela, marcada como em edição, com o texto gravado. Ela só muda depois do ✓.
- ✓ (gravar) e ✕ (cancelar) ficam na ponta direita dessa linha, depois do `×N`, só durante a edição, sem borda, com fundo leve no hover.
- Abaixo, um bloco com fundo próprio, só com os campos: um por idioma, com um chip (PT, EN, ES…), o idioma da página primeiro. Texto livre tem um campo, sem chip. Quebra de linha continua em `textarea`.
- O campo tem só a borda de baixo, que acende com o foco, sem fundo nem anel.
- "Destacar trecho" vira um ícone dentro do campo, só onde o host desenha destaques.
- O que sai da tela vai para `title`: o caminho (linha), o aviso do texto do site (campo, ✓ e `×N`) e os atalhos (✓ e ✕).
- `×N` aparece quando o texto é usado em mais de um lugar; durante a edição, o clique faz o que "Ver os N" faz hoje.
- Teclado e gravação não mudam. Se o texto sair da página, o bloco fica com o que foi digitado, como hoje.
- **Inspetor.** Hoje a aba Textos esconde o corpo de edição; agora os dois ficam na tela. Enquanto o editor na linha está aberto, o inspetor desabilita, para o mesmo elemento, os campos de texto (`#edx-t0`, `#edx-t1`) e o campo do atributo aberto na lista (`data-ta`: aria-label, title, alt ou placeholder), com o `title` "Em edição na lista". Assim há um só lugar gravando.
- **Idiomas.** O bloco mostra um campo para cada idioma que o host declarar em `text.langs()`. O seletor PT | EN da lista e os campos do inspetor continuam limitados a dois.

## 5. Barras de rolagem

> As-built: see D4

Dentro de `#edx`: finas, trilho transparente, sem setas, `--line` com `--line2` no hover. Chromium usa `::-webkit-scrollbar`; Firefox usa `scrollbar-width` e `scrollbar-color`, atrás de `@supports` para não anular o primeiro.

## Testes

| Teste | O que prova |
|---|---|
| E2E topo | A 1440×900, altura do topo ≤ 110 px no caso base e ≤ 150 px no pior, com o painel em 340 px; a 280 px, no máximo 5 linhas |
| E2E chave | Liga e desliga sem recolher a seção; a seleção continua; `UI.tab: 'tx'` salvo abre com a chave ligada |
| E2E editor | Duplo clique, lápis, ✓, ✕, Enter, Tab; a linha mostra o texto antigo até gravar |
| E2E 3 idiomas | Um host com 3 idiomas mostra 3 campos e grava o terceiro |
| E2E altura | Arrastar, setas, duplo clique e recarregar |
| E2E inspetor | Com o editor na linha aberto, os campos de texto do inspetor estão desabilitados, e voltam ao fechar; repetir com uma linha de atributo (ATR) |
| E2E existentes | `ve-texts`, `ve-review`, `ve-mark`, `ve-stale` e `ve-keys` atualizados para os novos seletores |
| Gate | `npm test`, `npx vitest run --config ve/vitest.config.js`, `npx playwright test --config ve/playwright.config.js` |

Também mudam: `ve/README.md` (seção "Aba Textos") e o fragmento em `changelog.d/`.

## Fica para quem implementa

- Se os dois campos de busca e as duas caixas de lista continuam como nós separados (esperado) ou viram um só.
- O desenho dos ícones, a partir do mock.
- Como o bloco do editor e a linha em edição são montados, desde que o campo nunca saia da lista durante um redesenho.

## Fora desta spec

Aplicar no site bm vem depois do merge: `ve_sync.py --update`, build, smoke e publicação do artefato só com autorização do dono.

## As-built deviations

| ID | Spec ref | Spec said | As built | Cause | Found by | Commit |
|---|---|---|---|---|---|---|
| D1 | § 2 | Lápis na linha sob o mouse e na selecionada | Também na linha em foco; desenho em CSS (`clip-path`), porque um SVG por linha custava cerca de 4 ms a mais no desenho de 401 linhas | env-constraint | impl | c37a8cd, 16b9081 |
| D2 | § 2 | O selo "⚠" só abre a sua seção | Continua saindo da revisão, onde o corpo de edição fica escondido | spec-error | impl | f4fe15f |
| D3 | § 4 | O inspetor desabilita os campos de texto e de atributo do mesmo elemento | Desabilita também "Destacar trecho"; a trava vale para outro elemento com a mesma chave do site | scope-add | impl | c37a8cd |
| D4 | § 5 | Barras finas com `::-webkit-scrollbar` | `#edx` e os descendentes voltam `scrollbar-color` e `scrollbar-width` a `auto`, para o CSS do host não desligá-las | env-constraint | impl | 00f229e |
| D5 | § 3 | O mock mostra a legenda "altura lembrada" sob a alça | Era um mostrador da demonstração e não aparece no painel | spec-error | review | c1b3786 |
| D6 | § 2 | A lista é redesenhada nos gatilhos de hoje (um quadro) | Com a chave ligada, digitação em campo de texto ou atributo do inspetor e arraste no seletor de cor redesenham 150 ms depois do último evento | review-finding | review | c1b3786 |
| D7 | § 3 | A altura é lembrada | Numa janela menor que a altura salva, ↓ ou arrastar a alça gravam a altura que está na tela, mais baixa | review-finding | review | c1b3786 |

Pendências conhecidas, sem leaf:

- `TAB.keyed` volta a `false` sem `try/finally`: se o `set` do host lançar erro, a lista passa a atualizar com 150 ms de atraso.
- O desenho de 401 linhas mediu de 13,4 a 16,1 ms, contra o orçamento de 16 ms, e é sensível à carga da máquina.
- Outros segmentos ligados (Definidas/Todas) seguem com texto claro sobre ciano, como antes desta leaf.

Não verificado: o ramo Firefox das barras de rolagem (o Playwright do `ve` só roda Chromium).
