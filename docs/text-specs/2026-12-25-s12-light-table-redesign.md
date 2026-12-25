---
title: "S12 — Mesa de luz: nova interface do Layers e do ve"
type: text-spec
solution: "Layers"
created: 2026-12-25
level: macro
---

# Text spec — S12 Mesa de luz (Layers e ve)

## Pedido original, trechos literais

```text
Se tivesse que recriar visualmente o app layers, apenas conhecendo suas funcionalidades [...], como faria seu design e interação, conectando as edições com claude a partir da interface - além de incluir layers/ve (verifique repo layers no GH), que é usado para acoplar a artefatos e designs html para rápida edição e visualização local. Conecte criatividade com funcionalidade, sem deixar simplicidade de lado.

Precisamos fazer que todas as notas da proposta sejam melhores e quando isso acontece, por que a atual é melhor, pensar num jeito de trazer a funcionalidade como é, principalmente em VE, que é o editor acoplavel de layers. Outro ponto é poder visualizar o esqueleto de elementos da página, se necessário. [...] E veja também, quão fácil ele é integrável em atlas (repo GH), que está sendo ajustado agora e integra layers nele.

Sim, não podemos deixar nada de fora na proposta nova - na comparação de funcionalidades/interface.

Antes de seguir, veja como podemos ter a maior nota em todos quesitos.

Posso usar este documento final como nova spec para aprimoramento da interface e funcionalidades de layers(+Ve)? Como integro isso com o repo atual de layers no GH para iniciar as modificações numa folha macro nova?
```

O resto deste arquivo resume o desenho feito a partir desses pedidos. Notas, alvos e limites de teste são sugestões do Claude: o dono confirma na spec.

## Referências

| O que | Onde | Vale como |
|---|---|---|
| Protótipo navegável, 23 boards | `https://claude.ai/artifact/TMb683EkXdmuLXLHqCvcLm` (privado do dono); cópia de 25/12/2026 em [docs/design/s12-light-table](../design/s12-light-table/README.md) | Fonte visual da S12; o canvas é a versão editável |
| Comparação, notas, inventário e decisões | `https://claude.ai/artifact/3Kupf9JtsVLEQ8Htyp1ue6` | Justificativa |
| Modo embutido no Atlas | [text-spec de 19/10](2026-10-19-atlas-embed-mode.md) | Contrato da S12.3 |
| Base medida | `develop` em `bce8604` | Ponto de partida do inventário |

O protótipo simula leitura de pasta, gravação, publicação e respostas do Claude. Ele mostra tela e comportamento, não arquitetura.

## Objetivo

- Trocar a interface do Layers e do ve pela Mesa de luz **sem perder nenhuma função** do inventário abaixo.
- Mostrar, durante o ajuste, qual regra muda, qual variável entra, quem mais muda e a linha que será gravada.
- Pedir uma mudança ao Claude a partir do elemento e receber a resposta como proposta revisável.

## Folhas meso

As linhas estão no [roadmap](../roadmap.md) como `registered`. Nenhuma decisão da seção de conflitos foi tomada ainda.

| Id | Título | Critérios | Depende de | Mock |
|---|---|---|---|---|
| S12.1 | Regra de origem certa | Saber qual regra manda | — | Nenhum |
| S12.2 | Prova de efeito antes de gravar | Gravar com segurança | S12.1 | Só o aviso de recusa |
| S12.3 | Layers embutido no Atlas | Dentro do Atlas | — | Já aprovado no Atlas |
| S12.4 | Tela nova do Layers | Abrir e entender a tela; Navegar em 3D; Isolar nível ou ramo; Achar um elemento; Medir, atalhos e cobertura; Temas e aparência; Usar a página e trocar estados; Hierarquia e leitura; Esqueleto da página; Projetos e arquivos | S12.1 | Completar: abertura calma |
| S12.5 | Pilha de mudanças e revisão | Acompanhar as mudanças; Revisar antes de gravar | S12.2, S12.4 | Completar: choque, contraste, corte |
| S12.6 | Alças na página | Ajustar valores; ve: Ajustar estilo | S12.1, S12.2, S12.4 | Desenhar |
| S12.7 | Pedido ao Claude e resposta | Pedir ao Claude; ve: Pedir ao Claude na página | S12.5, S12.8 | Completar: pinos |
| S12.8 | ve com barra e gavetas | ve: Selecionar e se localizar; ve: Editar textos; ve: Mudar a estrutura; ve: Ver camadas em 3D; ve: Comparar com o original; ve: Revisar o rascunho; ve: Desfazer e refazer; ve: Espaço livre da página; ve: Hierarquia e leitura; ve: Esqueleto da página | — | Completar |
| S12.9 | Publicar pelo ve | ve: Publicar | S12.8 | Existe |
| S12.10 | Vários layouts e larguras | Comparar vários layouts; ve: Largura de tela | S12.4, S12.8 | Desenhar |
| S12.11 | Celular | Celular; ve: Celular | S12.5, S12.8 | Desenhar: três abas |
| S12.12 | Paridade e troca da tela padrão | Todos | todas | Nenhum |

### Escopo de cada uma

- **S12.1:** o índice de regras passa a considerar todo seletor que casa com o elemento, e não só os que começam por uma classe dele. Caso que precisa passar: em `student-dashboard`, editar os cantos de `.eg` com "Todos iguais" grava em `main .subjects > div`, e não em `.container`.
- **S12.2:** aplicar o patch numa cópia em memória, reler e confirmar que o valor calculado mudou como previsto. Sem efeito, a gravação é recusada com motivo.
- **S12.3:** o text-spec de 19/10, como está; ele ainda não tem folha no roadmap. Serve à tela atual e à nova. Embutido, o Layers não grava: o critério "Dentro do Atlas" só fecha depois da S12.7, quando a sessão ao lado aplica a mudança.
- **S12.4:** a tela nova entra atrás de uma chave, com a atual como padrão. Abre plana, com até 50 controles à vista, contando as alças. Níveis, Árvore e Regras no mesmo lugar, mais o esqueleto.
- **S12.5:** mudanças em grupos que ligam e desligam, aviso quando dois grupos mexem no mesmo valor, contraste e texto cortado como lista em Revisar.
- **S12.6:** alças de espaço, distância e cantos; etiqueta com valor editável; ímã nas variáveis; contagem de quem mais muda. Um arraste é um gesto só, com prévia, Esc e um único desfazer. Com a página inclinada, tocar na alça endireita e soltar devolve o ângulo.
- **S12.7:** o pedido sai com elemento, regra, arquivo e linha. A resposta volta como `ve-changes/1` e entra na pilha, nunca direto no arquivo.
- **S12.8:** barra junto da seleção, gavetas Texto, Estilo e Estrutura, painel fixo opcional, esqueleto e 3D da página inteira.
- **S12.9:** adaptador que publica, com volta à versão anterior.
- **S12.10:** cada layout na própria largura e o mesmo elemento aceso em todos.
- **S12.11:** três abas embaixo e alvos de 44 px.
- **S12.12:** rodar régua e inventário na tela nova, trocar o padrão e só depois remover a antiga.

## Conflitos com regras do repositório

Cada linha precisa de decisão do dono antes da folha citada. A recomendação é do Claude.

| Regra atual | Conflito | Folha | Recomendação |
|---|---|---|---|
| Visual congelado (`CLAUDE.md`) | A S12 troca cores, tipografia e painéis | S12.4 | Abrir exceção só para a tela atrás da chave; a atual continua congelada |
| Trabalho em VE mexe só em `ve/`; sem código comum (ADR de 05/12) | As alças pedem a mesma conta no app e no ve | S12.6 | Um arquivo puro, copiado para os dois, com teste de igualdade byte a byte. Nenhum carrega o outro |
| Edição do ve só em desktop, 1440 px ou mais (`ve/CLAUDE.md`) | A régua pede uso no celular | S12.11 | No celular, só ver, pedir, revisar e publicar. Se a regra ficar como está, tirar o ve desta folha; o 3D do ve no celular (S12.8) sai junto |
| Projeto-alvo nunca em iframe (ADR de 18/09) | O `@media` responde à janela, não à página | S12.10 | Não mexer no ADR agora; aceitar 92 como alvo |
| Sem rede além do GitHub (`CLAUDE.md`) | Pedido ao Claude pela interface | S12.7 | Não chamar API. O pedido vai pela sessão do Claude Code ou pela área de transferência, e a resposta chega por arquivo na pasta conectada |
| Gravar no fonte do mock passa pelo Claude Code (ADR de 07/12) | Nenhum, se mantida | S12.8, S12.9 | Manter `ve-changes/1` e `aplicar-no-fonte.md` |
| Canvas do mock é o `YAjnzs8CsEDpSbwpn5CCuJ` (`layers-ui-mock`) | A S12 nasceu em outro canvas | S12.4 | O canvas novo vira a fonte da S12; o antigo descreve a tela atual até a troca |
| `sessions.html` do Atlas não permite iframe | Layers no palco das sessões | S12.3 | Decidir no repositório do Atlas; não bloqueia o teatro atual |

## Régua

Cada critério vale até 95 pelo que a tela faz. Os 5 finais só entram se a prova passar no app construído. "Hoje" e "protótipo" são estimativas do Claude.

| Folha | Critério | Hoje | Protótipo | Alvo | O que falta | Prova |
|---|---|---|---|---|---|---|
| S12.1 | Saber qual regra manda | 45 | 85 | 95 | Ler todas as regras que casam com o elemento e riscar as que perderam, com o motivo. | A mesma regra que o DevTools aponta, em 200 elementos de três projetos. |
| S12.2 | Gravar com segurança | 86 | 92 | 95 | Aplicar numa cópia e confirmar o efeito antes de tocar no arquivo. | Interromper a gravação 50 vezes sem perder uma linha. |
| S12.3 | Dentro do Atlas | 20 | 84 | 95 | Liberar o Layers no palco das sessões e aceitar a mensagem nova da ponte. | Abrir, pedir e gravar sem sair do Atlas, em teste automático. |
| S12.4 | Abrir e entender a tela | 45 | 87 | 95 | Abrir plana e legível, com 49 controles à vista em vez de 73. Separar é um gesto, não o ponto de partida. | Três pessoas que nunca usaram gravam a primeira mudança em até 60 segundos. |
| S12.4 | Navegar em 3D | 84 | 90 | 95 | Manter a vista fluida em projeto grande. O repositório mediu cerca de 47 quadros por segundo com 1.407 planos. | 50 quadros por segundo com 1.500 planos, a meta que o repositório já usa. |
| S12.4 | Isolar nível ou ramo | 78 | 90 | 95 | Esconder um elemento que cobre os outros. O protótipo só isola. | Chegar a qualquer elemento coberto em até dois cliques. |
| S12.4 | Achar um elemento | 88 | 92 | 95 | Buscar por valor. No teste, 2rem e #7380ec deram zero achados. | Dez buscas reais do dono, com dez acertos. |
| S12.4 | Medir, atalhos e cobertura | 90 | 93 | 95 | Medir entre dois elementos quaisquer, e não só a partir do selecionado. | Medida igual à do navegador em 100 pares. |
| S12.4 | Temas e aparência | 80 | 87 | 95 | Seguir o claro e o escuro do sistema, e avisar se a cor escolhida ficar ilegível. | Contraste de 4,5 ou mais em todo texto, nos sete temas. |
| S12.4 | Usar a página e trocar estados | 80 | 88 | 95 | Forçar hover, foco e clique no elemento escolhido, para ajustar esses estados. | Editar um :hover e gravar na regra certa, em três projetos. |
| S12.4 | Hierarquia e leitura | 50 | 84 | 92 | A abertura mais calma. O que sai da vista continua numa tecla, num menu ou ao pousar o cursor. | Até 50 controles na abertura, contando as alças. |
| S12.4 | Esqueleto da página | 58 | 92 | 95 | Dizer o papel de cada caixa: título, lista, botão. | Nenhuma caixa sem nome em três projetos. |
| S12.4 | Projetos e arquivos | 82 | 87 | 95 | Abrir, vigiar e recarregar arquivos de verdade. No protótipo é simulado. | Os testes de ponta a ponta de hoje passam na tela nova. |
| S12.5 | Acompanhar as mudanças | 66 | 93 | 95 | Avisar quando dois grupos mudam o mesmo valor. No teste, o ajuste manual cobriu o do Claude sem aviso. | Todo choque entre grupos aparece antes de gravar, em 30 casos. |
| S12.5 | Revisar antes de gravar | 74 | 92 | 95 | Contraste e texto cortado na lista de Revisar. | Prévia e página gravada iguais, em 50 mudanças. |
| S12.6 | Ajustar valores | 84 | 90 | 95 | Alças, etiqueta e ímã na página. | Valor gravado igual ao mostrado, nas 78 propriedades. |
| S12.6 | ve: Ajustar estilo | 90 | 93 | 95 | Alças com ímã nas variáveis da página. | Valor exportado igual ao mostrado, nas 51 propriedades. |
| S12.7 | Pedir ao Claude | 40 | 92 | 95 | Pinos na página, com pedido e resposta de verdade. Hoje a resposta é simulada. | 18 de 20 pedidos reais chegam prontos para revisar. |
| S12.7 | ve: Pedir ao Claude na página | 10 | 92 | 95 | Pinos na página, com pedido e resposta de verdade. | 18 de 20 pedidos reais chegam prontos para revisar. |
| S12.8 | ve: Selecionar e se localizar | 86 | 91 | 95 | Dar alvo próprio aos elementos que se cobrem. A auditoria achou 10 alvos apertados no computador. | Escolher qualquer elemento com até dois cliques. |
| S12.8 | ve: Editar textos | 88 | 92 | 95 | Avisar quando o texto não cabe, nos dois idiomas. O protótipo não avisa. | Nenhum texto cortado, em dois idiomas e três larguras. |
| S12.8 | ve: Mudar a estrutura | 92 | 94 | 95 | Avisar quando a ordem na tela fica diferente da ordem do teclado. | Tab segue a ordem da tela depois de 30 mudanças. |
| S12.8 | ve: Ver camadas em 3D | 64 | 90 | 95 | Recolher os painéis no celular. Hoje só 16% da vista 3D fica livre. | 50 quadros por segundo na maior página do dono. |
| S12.8 | ve: Comparar com o original | 45 | 86 | 95 | Segurar uma tecla para ver o antes só do elemento escolhido. | Ir e voltar 20 vezes sem mudar nada no rascunho. |
| S12.8 | ve: Revisar o rascunho | 88 | 93 | 95 | Contraste e texto cortado na lista do rascunho. | Prévia e página publicada iguais, em 50 mudanças. |
| S12.8 | ve: Desfazer e refazer | 90 | 93 | 95 | Dizer no botão o que vai ser desfeito. | 200 passos ao acaso, desfeitos até o começo, sem sobra. |
| S12.8 | ve: Espaço livre da página | 62 | 86 | 95 | Mostrar as sugestões de pedido só ao tocar no campo, e a barra perde uma linha. | A barra nunca cobre o que está sendo editado. |
| S12.8 | ve: Hierarquia e leitura | 62 | 83 | 91 | Guardar Fixar e as sugestões até serem úteis, e trocar a barra pelas alças durante o ajuste. | Até 32 controles na abertura, contando as alças. |
| S12.8 | ve: Esqueleto da página | 8 | 90 | 95 | Dizer o papel de cada caixa: título, lista, botão. | Nenhuma caixa sem nome em três páginas. |
| S12.9 | ve: Publicar | 55 | 88 | 95 | Construir o adaptador que publica, com volta à versão anterior. | Publicar e voltar 20 vezes, com o mesmo arquivo no fim. |
| S12.10 | Comparar vários layouts | 60 | 85 | 92 | Cada layout na sua largura e o mesmo elemento aceso em todos. | Quatro layouts abertos a 50 quadros por segundo. |
| S12.10 | ve: Largura de tela | 82 | 88 | 92 | Largura livre, arrastando a borda. O @media responde à janela, então a página precisa de um quadro próprio. | Mesmo resultado que o navegador em cinco larguras. |
| S12.11 | Celular | 12 | 74 | 88 | Três abas embaixo no lugar de uma tela de 1.971 px. Hoje 22 dos 24 controles têm menos de 44 px. | Pedir, revisar e gravar com um polegar, num celular de verdade. |
| S12.11 | ve: Celular | 60 | 82 | 90 | Alvos de 44 px. Hoje 13 dos 20 controles são menores. | Editar, revisar e publicar com um polegar, num celular de verdade. |

## Inventário: nada pode sumir

Levantado no código em `bce8604`. A S12.12 só fecha com todos os itens conferidos na tela nova. "Simulado" quer dizer que o protótipo mostra a tela, mas não o efeito.

### Layers (58 funções)

- **Projeto e arquivos:** Abrir pasta, .zip e repositório do GitHub (simulado); Histórico de projetos: fixar, remover, limpar; Fechar o projeto; Criar layers.json quando não existe (simulado); Recarregar do disco (R) e analisar do zero (simulado); Aviso de arquivo mudado fora do Layers (simulado); Exportar e importar configuração, restaurar padrões; Cobertura.
- **Câmera e camadas:** Girar, inclinar, zoom no cursor, mover, enquadrar, recentrar; Mover no plano da página (Ctrl + arrastar); Painel de câmera na tela, que se arrasta; Distância entre camadas; Perspectiva contínua; Separar a partir de um elemento e recolher até ele; Mostrar só um nível; realce ao pousar no nível; Força do destaque e opacidade das demais; Frames com intensidade; Isolar ramo com dois cliques; Medir; Margem, borda e espaço interno no palco.
- **Layouts e estados:** Ver todos os layouts lado a lado; Escolher quais espalhar e a distância; Clicar em outro layout para ativá-lo; Selo de pendências por layout; Ações declaradas em layers.json; Clique nativo com Alt.
- **Árvore:** Hierarquia, busca, destacar e filtrar; Regras de estilo e onde são usadas; Código na própria linha; Recolher e abrir tudo; Menu do botão direito; Camadas sob o cursor no menu.
- **Propriedades:** Propriedades editáveis; Buscar propriedade, destacar ou filtrar; Filtrar por origem: declarada, herdada, editada; Unidades px, rem, em, %, auto e var(); Alcance: só este e todos iguais; Alcance: perguntar, com lembrar na sessão; Variáveis usadas pela regra; Código da regra editável, com declarações novas; Recolher seções.
- **Ajustes e gravação:** Lista com valor antigo e novo, reverter, descartar tudo; Requisição ao Claude (simulado); Pedidos guardados, em Markdown; Pedido com alvo a confirmar; Ver diff, aprovar, branch e mensagem do commit (simulado); Rascunho paralelo ao lado do arquivo (simulado); Exportar versões completas; Pendências restauradas ao reabrir (simulado); Recusas: Tailwind e arquivo mudado (simulado); Desfazer e refazer.
- **Aparência e janela:** Temas; Cor da seleção; Cores de origem e estilo dos títulos; Tamanho do texto; Recolher colunas; Redimensionar painéis; Atalhos.

### ve (42 funções)

- **Painel e alcance:** Desfazer, refazer, fechar; Vale para: todas, computador, celular; Aplicar a: selecionados e iguais; Aplicar a: perguntar; Painel fixo, de um lado ou do outro, com largura; Atalhos de seleção, ordem e edição.
- **Selecionar:** Clique, caminho, somar, limpar, teclado; Camadas sob o cursor, no botão direito; Busca na árvore e olho; Recolher a árvore e mudar o tamanho; Marca de item editado ou oculto; Navegar por etapas.
- **Alças na página:** Colunas, arrastando a divisória; Largura e altura, arrastando; Mover livre, com ímã, e voltar ao lugar; Arrastar para outro bloco; Posição no bloco pai, alinhar e espaçar; Régua de tamanho.
- **Textos:** Só textos, dois idiomas, aria-label, title, realce; Editar na própria linha da árvore (F2); Filtrar por tipo e por sem tradução; alt e placeholder; Texto do site usado em vários lugares.
- **Estilo:** Propriedades editáveis; Só definidas, busca, passos de 1 e 10; Lados separados de margem, borda e espaço; Unidades, auto e var(); Guardar e aplicar estilo com nome; Editar, tirar e apagar estilo com nome.
- **Estrutura:** Ordem, duplicar, remover, restaurar; Copiar, recortar, colar, mudar de bloco; Colunas, linhas e colunas iguais.
- **3D:** Girar, zoom, distância, câmeras, isolar; Destacar um nível; Passar para a próxima etapa.
- **Rascunho:** Revisar, marcar, tirar item, descartar; Marcar todas, novas e alteradas em grupos; A página mudou depois do ajuste (simulado); Alvo que sumiu, rascunho em outra aba, itens já no fonte (simulado); Exportar mudanças e textos; Exportar e importar o JSON completo; Publicar (simulado).

## Execução

**Etapa 1, só documentos, na branch `docs/261225-0-s12-light-table-redesign`:**

1. Conferir se `develop` mudou desde `bce8604` e listar o que ficou desatualizado aqui.
2. Perguntar ao dono, de uma vez, as decisões da seção "Conflitos com regras do repositório".
3. Escrever a spec geral em `docs/superpowers/specs/`, com tier Architect: arquitetura, contratos entre folhas, ordem, chave da tela nova e critérios de aceite. Vira ADR só o que o dono decidir.
4. Passar a spec pelo `adversarial-reviewer`, corrigir e levar ao dono para aprovação.
5. Seguir o `branch-lifecycle` até o menu de merge.

**Etapa 2, depois do merge:** começar pela S12.1 em branch própria, com o teste que reproduz o erro primeiro. Ao fechar, parar e propor a próxima folha.

**Limites da execução:**

- Dúvida sobre uma função do inventário vira pergunta ao dono, nunca corte.
- Notas, alvos e limites de teste só viram gate depois de confirmados pelo dono.
- Folha com tela nova só vira código com o mock aprovado. Os boards vêm do canvas atualizado; a cópia no repo é de 25/12/2026.
- S8, S11 e o repositório do Atlas ficam como estão.

## Limites que continuam valendo

- `index.html` e `support.js` seguem sendo o app inteiro, sem bundler; nenhuma dependência nova de execução.
- Gravação só por `writeInto`/`writeText` e só na pasta conectada.
- Estado do ve v2, v3 e v4 abre sem migração, e a baseline do site bm não muda.
- Meta de 50 quadros por segundo abaixo de 1.500 planos. O caso 700 + 700 mede cerca de 47 hoje.

## Fora de escopo

- Arrastar camada no eixo Z, menu radial, lupa, rabisco, voz e linhas do tempo.
- Para uma folha futura: variações lado a lado, estados do componente em grade e cortina antes e depois.
- Trilha MCP (S8). A S12.7 não depende dela.
