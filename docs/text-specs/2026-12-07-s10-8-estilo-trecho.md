---
title: "S10.8 — Estilo aplicado a um trecho de texto"
type: text-spec
solution: Layers
created: 2026-12-07
level: meso
---

### Text spec — Aplicar estilo a um trecho selecionado no editor do `ve/`

Pedido original, literal. Veio de um comentário no artefato do site bm, âncora `#tp-sie`.

```text
Neste quadro de descrições, destacar, nos bullets, os tópicos importantes com texto sublinhado e cor do tema. Ex; "tempo de integração de soluções... clientes", "de 6 dias para 5-10 minutos", "+2-5% de interações diárias e menos consulta a superiores", "renovação de contrato" "confiança do cliente". Crie um estilo para isso para que na edição manual eu possa selecionar o estilo para o texto selecionado na ediçãi visual de elementos.
```

#### Respostas

| Pergunta | Escolha |
|---|---|
| Onde implementar a seleção de trecho | Recurso no `Layers/ve`, não no código do site |
| O que fica no bm | O resto do pedido: o estilo de destaque e os trechos marcados (bm S4.6) |
| Onde o usuário seleciona o trecho | No campo "Texto" do painel, com o botão "Destacar trecho" |

#### Mock escolhido

```text
+-- Texto ---------------------------------+
| Texto PT (na tela)                       |
| +--------------------------------------+ |
| | Integracao [de 6 dias para 5-10 min] | |  <- selecao
| +--------------------------------------+ |
| [ Destacar trecho ]                      |
+------------------------------------------+

Campo, depois do clique : Integracao ==de 6 dias para 5-10 min==
Pagina                  : trecho sublinhado, na cor do tema
Trecho ja marcado       : o botao vira [ Tirar destaque ]
```

#### Ponto de partida

| Hoje | Consequência |
|---|---|
| O texto é puro do campo até o estado salvo; `applyTxt` cria só nós de texto e `<br>` | Falta formato para marcar um trecho |
| Estilos nomeados valem para o elemento inteiro, e `PROPS` não tem `text-decoration` | Falta estilo por trecho |
| O site bm passa a renderizar `==trecho==` no texto puro (S4.6) | Proposta a decidir na spec: o editor grava essa marca em volta da seleção, sem HTML no estado |

#### Dependências

- S10.4 (registro único de ações e atalhos): a ação nova entra no registro, e as duas leaves mexem em `ve-editor.js`.
- Mock aprovado antes da spec.
