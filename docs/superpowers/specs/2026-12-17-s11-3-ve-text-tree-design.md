---
title: "S11.3 — Só textos na árvore de camadas — design"
type: spec
solution: Layers
status: draft
created: 2026-12-17
---

# S11.3 · Só textos na árvore de camadas (design)

Fonte visual: o mock [s11-3-tree-text.html](../../../ve/docs/mock/s11-3-tree-text.html), aprovado pelo dono em 2026-12-17. Onde o mock e esta spec discordam, vale a spec. Esta spec substitui a decisão "duas listas" da [spec S11.2](2026-12-14-s11-2-ve-compact-panel-design.md), § "Como fundir". Parte as-built: [spec S11.1](2026-12-12-s11-1-ve-text-panel-design.md).

## Intenção

Com "Só textos" ligado, a lista agrupa por caminho DOM e, numa página funda como a do site bm, os cabeçalhos repetem a cadeia inteira e saem cortados (193 de 203 medidos). O dono quer a mesma árvore das Camadas, com o que não tem texto apagado, e quer que página e lista andem juntas nos dois sentidos, para qualquer elemento.

Não é objetivo: mudar o estado salvo, o runtime, a revisão, o diff, a captura `ve-texts/1`, o topo ou o inspetor. Sem ajuste para celular.

## Abordagens

| Opção | Troca | Escolha |
|---|---|---|
| A. Levar o editor de texto para a árvore de camadas | Uma árvore e uma regra de seleção; o campo aberto tem de sobreviver aos redesenhos de `ltFill` | **Escolhida** (Claude Code): todo elemento precisa de linha, e a árvore já tem |
| B. Fazer a lista de textos desenhar linhas de elemento | Mantém o editor como está, mas reconstrói a árvore dentro de outro motor | Descartada: duas árvores iguais para manter |
| C. Manter a lista e encurtar os cabeçalhos | Menor | Recusada pelo dono |

```
 página ──clique──▶ sel ──fill()──▶ árvore de camadas (#edx-tree)
   ▲                                   │  modo "Só textos": apaga, destaca, edita
   │                                   │  textos vêm de VE.texts.extract
   └── reveal(el) ◀──clique na linha───┘
         ├─ troca de etapa (pageNav.go)
         ├─ rola até o elemento
         └─ oculto? pageNav.show(el)  [NOVO, opcional, no adaptador]
```

## 1. Modo "Só textos"

| Tema | Regra |
|---|---|
| Árvore | A mesma das Camadas: mesmas linhas, níveis, ▸/▾ e "Fora das etapas" |
| Linha com texto próprio | Nome em ciano, valor em claro, selo `site`/`livre`, `×N`, ponto de rascunho. O lápis toma o lugar do olho. Sem chip de tipo |
| Atributos (`aria-label`, `title`, `alt`, `placeholder`) | Linha filha própria, com chip tracejado do atributo |
| Texto do site em elemento interno | O de fora fica apagado; o de dentro tem a cor. Mesma deduplicação de `VE.texts.extract` |
| Linha sem texto | Apagada (opacidade .32 no conteúdo). Continua clicável, expansível e com o olho |
| Linha fechada com textos dentro | Mostra "N textos" no lugar do número de filhos |
| Linha de etapa | Mostra o total de textos da etapa |
| Tipo desligado, "Sem tradução" | A linha fica apagada, não some. O selecionado fica sempre em cor |
| Busca | Resultados planos dos textos, com o caminho, como hoje |
| Ligar a chave | A etapa atual abre até todos os textos dela |
| Mudar de etapa com a chave ligada | A nova etapa abre até os textos; fecha o que o modo abriu sozinho nas outras. O caminho do selecionado e o que o dono abriu à mão ficam. Sem isso os ramos se acumulam (cerca de 1.350 linhas no bm) e o desenho passa do orçamento |
| Desligar a chave | Grava o campo aberto (`txLeave`); o que abriu continua aberto |
| Recolher | Fecha tudo, como hoje |
| Mantidos | Tipos, "Sem tradução", PT \| EN, legenda, faixa "A confirmar", aviso de prévia, mensagens de lista vazia |

A lista de textos separada (`#edx-txl`, `tabRows`, `tabPaint` e a janela de 600 linhas) sai.

### Editor na linha

O de hoje, sem mudança de comportamento: duplo clique, lápis, Enter ou F2 abrem; um campo por idioma do host; ✓ e ✕ na linha; Enter, Esc, Tab e Shift+Tab; "Destacar trecho"; trava do inspetor. Tab anda pelas linhas de texto na ordem da árvore e abre ramos fechados no caminho.

O campo aberto nunca sai da árvore num redesenho: foco, cursor e desfazer nativo sobrevivem a um `R.gen` novo (o host re-renderiza durante a prévia).

## 2. Seleção: página para a lista

A linha é marcada nos dois modos para qualquer origem de seleção: clique na página, `ed.select`, teclas de navegação, "iguais", 3D e caminho no topo. Só o clique na página, o menu "Camadas sob o cursor" (botão direito) e o `ed.select` abrem a seção e rolam o painel. As outras origens rolam apenas dentro da árvore, para não tirar o inspetor da vista a cada tecla.

| Situação | Regra |
|---|---|
| Momento | A linha é marcada no mesmo ciclo da seleção |
| Seção Camadas fechada | Abre (clique na página e `ed.select`) |
| Painel rolado (ex.: no inspetor) | No clique na página e no `ed.select`, rola até a linha ficar visível no painel e dentro da árvore. O dono perde a posição no inspetor, decisão dele em 2026-12-17 |
| Teclado | O foco não sai de onde está |
| Elemento sem linha própria (dentro de SVG ou de miniatura `whole`) | Marca o ancestral mais próximo que tem linha |
| Fora das etapas | O grupo abre |
| Além do limite de 400 filhos | A linha do selecionado é desenhada mesmo assim |
| Busca ativa | O selecionado aparece fixo no topo dos resultados |
| "Só textos", contêiner | Ele fica marcado, a árvore abre até o primeiro texto dentro dele, que ganha contorno. Enter ou F2 editam esse texto |
| Vários selecionados | A lista segue o último clicado |
| Modo Revisar | Sem mudança: a lista não está na tela |

## 3. Seleção: lista para a página

Clicar na linha seleciona e chama `reveal`: troca de etapa, pede ao host que mostre o elemento (`pageNav.show`, em todo `reveal`) e rola até ele.

### `pageNav.show(el)` (novo, opcional)

| Membro | Contrato |
|---|---|
| `pageNav.show(el)` | Abre o que esconde `el` (slide, aba, grupo, diálogo, menu). Devolve `true`, `false` ou uma Promise disso. `false` = não sei mostrar |

Obrigações do host: não fazer nada quando `el` já está na tela; não mudar o estado salvo nem a ordem dos elementos; um diálogo aberto por `show` é **não modal** (`dialog.show()`), porque `showModal()` deixaria o painel do editor inerte; o que `show` abriu, a página fecha como fecha normalmente.

O editor espera a Promise por no máximo 2 s e então rola. "Oculto" = `checkVisibility` com opacidade e visibilidade falso. Se continuar oculto:

- a linha leva o marcador "oculto" (distinto do apagado de "sem texto", e substitui o `is-off` de hoje);
- o rodapé diz o que esconde: "Oculto na página por `div.gal-a`".

O marcador aparece antes do clique, mas só dentro da etapa atual e em "Fora das etapas": as outras etapas estão fora da tela por serem outras, e não levam marcador.

## Testes

| Teste | O que prova |
|---|---|
| E2E página → lista | Nos dois modos: elemento comum, sem texto, interno de SVG, fora das etapas, com seção fechada, painel rolado e busca ativa |
| E2E lista → página | Outra etapa; elemento oculto com `show`; sem `show`, marcador e mensagem; `show` que devolve `false` ou não resolve |
| E2E árvore de textos | Apagado e destaque, contagem nas fechadas, atributo como filho, tipo desligado, "Sem tradução", contêiner |
| E2E editor | Os de hoje em `ve-texts.spec.js`, sobre a árvore; o campo sobrevive a um redesenho do host |
| Desenho | Na maior etapa (cerca de 250 linhas), ligar a chave, selecionar e um `R.gen` novo: até 16 ms (medido em fixture) |
| Gate | `npm test`, `npx vitest run --config ve/vitest.config.js`, `npx playwright test --config ve/playwright.config.js` |
| Aceite no bm | Varredura manual dos dois sentidos numa cópia local, uma vez |

`ve/fixtures/host.html` ou a fixture de textos ganha: ícone SVG, elemento fora das etapas e um contêiner oculto que `show` abre. Também mudam `ve/README.md` e o fragmento em `changelog.d/` com `### Perf`.

## Fica para a leaf do bm

No repositório `pws/bm`, depois do merge desta leaf: `ve_sync.py --update`, implementar `pageNav.show` no adaptador (slides de galeria, listas fechadas, diálogo, menu lateral, métricas), build, smoke e publicação só com autorização do dono. O que só existe no celular continua sem aparecer na tela larga.

## Fica para quem implementa

- Se a árvore de textos reaproveita `#edx-tree` ou um segundo contêiner com o mesmo desenho.
- Como o bloco do editor é mantido durante o redesenho.
- Onde mora o mapa elemento → textos e quando ele é relido (hoje: um quadro, ou 150 ms após digitação).

## Não verificado

O interior das miniaturas (`.frame`) do bm não foi testado: a regra do ancestral vem da leitura de `ltKids`.
