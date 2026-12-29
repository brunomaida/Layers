---
title: "S12 — Mesa de luz, cópia do protótipo"
type: reference
solution: Layers
status: active
created: 2026-12-25
---

# S12 — Mesa de luz, cópia do protótipo

Export do canvas privado `https://claude.ai/artifact/TMb683EkXdmuLXLHqCvcLm`, tirado em 2026-12-25 (versão `1798216034-da70`). O canvas é a versão editável; esta pasta serve para consulta. O pedido está no [text-spec da S12](../../text-specs/2026-12-25-s12-light-table-redesign.md).

- O canvas é a fonte visual da Mesa de luz (`?ui=mesa`). A cópia fica separada de `docs/design/ui-mock/`, que descreve a tela atual, até a S12.12.
- Os boards não abrem sozinhos no navegador: o runtime `./support.js` do tipo Design não é versionado.
- `Main` (Layers) e `Ve` (editor) são os dois protótipos completos. Os demais abrem um deles num estado, ou mostram um detalhe.
- Leitura de pasta, gravação, publicação e respostas do Claude são simuladas.
- Ainda sem desenho: abertura calma, alças na página, aviso de choque, pinos, larguras por layout e as três abas do celular.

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
