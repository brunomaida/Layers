---
title: "S12 — Mesa de luz, cópia do protótipo"
type: reference
solution: Layers
status: active
created: 2026-12-25
---

# S12 — Mesa de luz, cópia do protótipo

Export do canvas privado `https://claude.ai/artifact/TMb683EkXdmuLXLHqCvcLm`, tirado em 2026-12-29 (versão `1798560513-52e6`). O canvas é a versão editável; esta pasta serve para consulta. O pedido está no [text-spec da S12](../../text-specs/2026-12-25-s12-light-table-redesign.md).

- O canvas é a fonte visual da Mesa de luz (`?ui=mesa`). A cópia fica separada de `docs/design/ui-mock/`, que descreve a tela atual, até a S12.12.
- Os boards não abrem sozinhos no navegador: o runtime `./support.js` do tipo Design não é versionado.
- `Main` (Layers) e `Ve` (editor) são os dois protótipos completos. Os demais abrem um deles num estado, ou mostram um detalhe.
- Os quadros `Abertura*` são estados do `Main` (`inicio="calma…"`), aprovados pelo dono em 2026-12-29 (D2 da [spec da S12.4](../../superpowers/specs/2026-12-28-s12-4-light-table-screen-design.md)). Os outros estados ainda mostram a abertura antiga: valem para o conteúdo deles, não para o que fica à vista.
- Os quadros `Pagina*` são estados do `Main` (`inicio="calmaEsconder"`, `calmaEscondidos`, `calmaValor` e `calmaEsqueleto`) e foram aprovados pelo dono em 2026-12-29 (D4 da mesma spec).
- Leitura de pasta, gravação, publicação e respostas do Claude são simuladas.
- Ainda sem desenho: alças na página, aviso de choque, pinos, larguras por layout e as três abas do celular.

## Boards

| Arquivo | Título | Tamanho |
|---|---|---|
| Main.dc.html | Layers | 1440 × 900 |
| Resposta.dc.html | O Claude respondeu | 1440 × 900 |
| Revisao.dc.html | Revisar e gravar | 1440 × 900 |
| SalaEscura.dc.html | Sala escura | 1440 × 900 |
| Ve.dc.html | ve num artefato | 1280 × 760 |
| VeSeparado.dc.html | ve com camadas separadas | 1280 × 760 |
| VeCelular.dc.html | ve no celular | 390 × 844 |
| VeBarra.dc.html | Barra da seleção (componente) | 472 × 214 |
| Caminho.dc.html | Caminho de um pedido | 1496 × 1036 |
| Esqueleto.dc.html | Esqueleto da página | 1440 × 900 |
| VeEstilo.dc.html | ve com a gaveta de estilo | 1280 × 760 |
| VeEsqueleto.dc.html | ve em esqueleto | 1280 × 760 |
| NoAtlas.dc.html | Layers no palco do Atlas | 1440 × 900 |
| Regras.dc.html | Regras e onde são usadas | 1440 × 900 |
| Propriedades.dc.html | Todas as propriedades | 1440 × 900 |
| Projetos.dc.html | Abrir projeto | 1440 × 900 |
| ArquivoMudou.dc.html | O arquivo mudou fora daqui | 1440 × 900 |
| Recusas.dc.html | O que não dá para gravar | 1440 × 900 |
| Voltou.dc.html | Sessão restaurada | 1440 × 900 |
| VeFixo.dc.html | ve com o painel fixo | 1280 × 760 |
| VeEstrutura.dc.html | ve com a gaveta de estrutura | 1280 × 760 |
| VeTextos.dc.html | ve com a lista de textos | 1280 × 760 |
| VeAvisos.dc.html | ve com avisos do rascunho | 1280 × 760 |
| Abertura.dc.html | Abertura calma | 1440 × 900 |
| AberturaPalco.dc.html | O que saiu da vista | 1440 × 900 |
| AberturaAparencia.dc.html | Aparência, seguindo o sistema | 1440 × 900 |
| AberturaVazia.dc.html | Sem projeto | 1440 × 900 |
| AberturaErro.dc.html | Projeto sem layers.json | 1440 × 900 |
| AberturaEscura.dc.html | Abertura calma na Sala escura | 1440 × 900 |
| AberturaCheia.dc.html | Com Pedir ao Claude no lugar | 1440 × 900 |
| AberturaCores.dc.html | Cores dos sete temas | 1440 × 1070 |
| PaginaEsconder.dc.html | Esconder o que cobre | 1440 × 900 |
| PaginaEscondidos.dc.html | Elementos escondidos | 1440 × 900 |
| PaginaValor.dc.html | Busca por valor | 1440 × 900 |
| PaginaEsqueleto.dc.html | Esqueleto com papéis | 1440 × 900 |

## Estados dos quadros da abertura

| Estado | Quadro |
|---|---|
| Normal | `Abertura`, `AberturaEscura`, `AberturaCheia` |
| Empty-zero | `AberturaVazia` |
| Load-error | `AberturaErro` (sem `layers.json`); os outros erros de carga usam o mesmo cartão, com o texto do erro |
| Overlay | `AberturaPalco` (menu ⋯ e câmera), `AberturaAparencia` |
| Loading | n/a: a barra de carga do `Main` não muda |
| Empty-no-results | n/a: a abertura não tem busca |
| Dirty, Saving, Saved | n/a: gravar é da S12.5 |

## Estados dos quadros da página

| Estado | Quadro |
|---|---|
| Normal | `PaginaEscondidos`, `PaginaEsqueleto` |
| Overlay | `PaginaEsconder` (menu do botão direito) |
| Success | `PaginaValor` (6 achados) |
| Empty-no-results | sem quadro: `0 achados` no lugar da contagem e a lista vazia |
| Empty-zero, Load-error, Loading | n/a: são da abertura |
| Dirty, Saving, Saved | n/a: gravar é da S12.5 |

## Checklist

Medido em 2026-12-29 no Chromium, sobre os quadros renderizados. O texto passa de 4,5 nos sete temas com as quatro cores (menor par: 4,66).

| Board | Archetype | Date | Missing |
|---|---|---|---|
| Abertura | Foundations | 2026-12-29 | borda dos botões secundários a 1,5:1 (partial); 200% de zoom (unknown) |
| AberturaPalco | Dropdown menu | 2026-12-29 | — |
| AberturaAparencia | Modal | 2026-12-29 | fundo escurecido no celular (unknown) |
| AberturaVazia | Foundations | 2026-12-29 | borda dos botões secundários a 1,5:1 (partial) |
| AberturaErro | Foundations | 2026-12-29 | tentar de novo só no menu do projeto (partial) |
| PaginaEsconder | Dropdown menu | 2026-12-29 | itens das fatias d, e e S12.7 aparecem no quadro e ficam fora da S12.4c (partial) |
| PaginaEscondidos | Foundations | 2026-12-29 | contraste nos sete temas medido só no app (unknown) |
| PaginaValor | Foundations | 2026-12-29 | sem quadro para 0 achados (partial) |
| PaginaEsqueleto | Foundations | 2026-12-29 | contraste nos sete temas medido só no app (unknown) |
