---
title: "S12 — Lista de paridade da Mesa de luz"
type: reference
solution: Layers
status: active
created: 2026-12-29
---

# S12 — Lista de paridade da Mesa de luz

O que a tela nova (`?ui=mesa`) já faz, função por função, do [inventário da S12](text-specs/2026-12-25-s12-light-table-redesign.md). A [spec da S12.4](superpowers/specs/2026-12-28-s12-4-light-table-screen-design.md) define o uso: a S12.12 só troca a tela padrão com todas as linhas `na Mesa`.

- `na Mesa`: a função inteira funciona em `?ui=mesa` e o teste citado a exercita lá.
- `só na atual`: todo o resto, inclusive o que já funciona em parte na Mesa ou não tem teste nela.
- Folha: a que leva a função para a Mesa.
- `test/parity.test.js` confere as 58 linhas e que o teste citado existe em `e2e/mesa.spec.js`.

## Layers

| Função | Grupo | Folha | Teste na tela nova | Situação |
|---|---|---|---|---|
| Abrir pasta, .zip e repositório do GitHub | Projeto e arquivos | S12.4b | `Mesa_AbreProjeto_PastaZipEGithub` | na Mesa |
| Histórico de projetos: fixar, remover, limpar | Projeto e arquivos | S12.4b | `Mesa_Historico_FixaRemoveELimpa` | na Mesa |
| Fechar o projeto | Projeto e arquivos | S12.4b | `Mesa_FechaProjeto_VoltaAoInicio` | na Mesa |
| Criar layers.json quando não existe | Projeto e arquivos | S12.4b | `Mesa_SemLayersJson_CriaPeloBotao` | na Mesa |
| Recarregar do disco (R) e analisar do zero | Projeto e arquivos | S12.4b | `Mesa_RecarregaEAnalisa` | na Mesa |
| Aviso de arquivo mudado fora do Layers | Projeto e arquivos | S12.4b | `Mesa_ArquivoMudou_Avisa` | na Mesa |
| Exportar e importar configuração, restaurar padrões | Projeto e arquivos | S12.4b | `Mesa_Configuracao_ExportaImportaERestaura` | na Mesa |
| Cobertura | Projeto e arquivos | S12.4e | — | só na atual |
| Girar, inclinar, zoom no cursor, mover, enquadrar, recentrar | Câmera e camadas | S12.4b | `Mesa_Gestos_GiraMoveAproxima` | na Mesa |
| Mover no plano da página (Ctrl + arrastar) | Câmera e camadas | S12.4b | `Mesa_CtrlArrastar_MoveNoPlano` | na Mesa |
| Painel de câmera na tela, que se arrasta | Câmera e camadas | S12.4b | `Mesa_Camera_AbreArrastaEFecha` | na Mesa |
| Distância entre camadas | Câmera e camadas | S12.4b | `Mesa_Plano_SeparaEAchata` | na Mesa |
| Perspectiva contínua | Câmera e camadas | S12.4b | `Mesa_Camera_Perspectiva` | na Mesa |
| Separar a partir de um elemento e recolher até ele | Câmera e camadas | S12.4c | `Mesa_SepararDaqui_SoORamo` | na Mesa |
| Mostrar só um nível; realce ao pousar no nível | Câmera e camadas | S12.4c | `Mesa_Nivel_SoloERealce` | na Mesa |
| Força do destaque e opacidade das demais | Câmera e camadas | S12.4c | `Mesa_Foco_DestaqueEOpacidade` | na Mesa |
| Frames com intensidade | Câmera e camadas | S12.4c | `Mesa_Esqueleto_Intensidade` | na Mesa |
| Isolar ramo com dois cliques | Câmera e camadas | S12.4a | `Mesa_Teclas_SoAsQueMostram` | na Mesa |
| Medir | Câmera e camadas | S12.4e | — | só na atual |
| Margem, borda e espaço interno no palco | Câmera e camadas | S12.4e | — | só na atual |
| Ver todos os layouts lado a lado | Layouts e estados | S12.4e | — | só na atual |
| Escolher quais espalhar e a distância | Layouts e estados | S12.4e | — | só na atual |
| Clicar em outro layout para ativá-lo | Layouts e estados | S12.4e | — | só na atual |
| Selo de pendências por layout | Layouts e estados | S12.4e | — | só na atual |
| Ações declaradas em layers.json | Layouts e estados | S12.4e | — | só na atual |
| Clique nativo com Alt | Layouts e estados | S12.4e | — | só na atual |
| Hierarquia, busca, destacar e filtrar | Árvore | S12.4c | `Mesa_Arvore_BuscaDestacaEFiltra` | na Mesa |
| Regras de estilo e onde são usadas | Árvore | S12.4c | `Mesa_Regras_UsosESelecao` | na Mesa |
| Código na própria linha | Árvore | S12.4c | `Mesa_Codigo_NaLinhaAplica` | na Mesa |
| Recolher e abrir tudo | Árvore | S12.4c | `Mesa_Lista_RecolheEAbreTudo` | na Mesa |
| Menu do botão direito | Árvore | S12.4c | `Mesa_MenuDireito_ItensETeclado` | na Mesa |
| Camadas sob o cursor no menu | Árvore | S12.4c | `Mesa_Coberto_AteDoisCliques` | na Mesa |
| Propriedades editáveis | Propriedades | S12.4d | — | só na atual |
| Buscar propriedade, destacar ou filtrar | Propriedades | S12.4d | — | só na atual |
| Filtrar por origem: declarada, herdada, editada | Propriedades | S12.4d | — | só na atual |
| Unidades px, rem, em, %, auto e var() | Propriedades | S12.4d | — | só na atual |
| Alcance: só este e todos iguais | Propriedades | S12.4d | — | só na atual |
| Alcance: perguntar, com lembrar na sessão | Propriedades | S12.4d | — | só na atual |
| Variáveis usadas pela regra | Propriedades | S12.4d | — | só na atual |
| Código da regra editável, com declarações novas | Propriedades | S12.4d | — | só na atual |
| Recolher seções | Propriedades | S12.4d | — | só na atual |
| Lista com valor antigo e novo, reverter, descartar tudo | Ajustes e gravação | S12.5 | — | só na atual |
| Requisição ao Claude | Ajustes e gravação | S12.7 | — | só na atual |
| Pedidos guardados, em Markdown | Ajustes e gravação | S12.7 | — | só na atual |
| Pedido com alvo a confirmar | Ajustes e gravação | S12.7 | — | só na atual |
| Ver diff, aprovar, branch e mensagem do commit | Ajustes e gravação | S12.5 | — | só na atual |
| Rascunho paralelo ao lado do arquivo | Ajustes e gravação | S12.5 | — | só na atual |
| Exportar versões completas | Ajustes e gravação | S12.5 | — | só na atual |
| Pendências restauradas ao reabrir | Ajustes e gravação | S12.5 | — | só na atual |
| Recusas: Tailwind e arquivo mudado | Ajustes e gravação | S12.5 | — | só na atual |
| Desfazer e refazer | Ajustes e gravação | S12.4b | `Mesa_DesfazerERefazer_PorBotao` | na Mesa |
| Temas | Aparência e janela | S12.4b | `Mesa_Temas_UmPorCasoDoSistema` | na Mesa |
| Cor da seleção | Aparência e janela | S12.4b | `Mesa_CorDaSelecao_NoPalcoENosControles` | na Mesa |
| Cores de origem e estilo dos títulos | Aparência e janela | S12.4d | — | só na atual |
| Tamanho do texto | Aparência e janela | S12.4b | `Mesa_TamanhoDoTexto_CresceSemCortar` | na Mesa |
| Recolher colunas | Aparência e janela | S12.4b | `Mesa_Colunas_RecolhemEVoltam` | na Mesa |
| Redimensionar painéis | Aparência e janela | S12.4b | `Mesa_Colunas_LarguraPorArrasteTeclaEDoisCliques` | na Mesa |
| Atalhos | Aparência e janela | S12.4e | — | só na atual |
