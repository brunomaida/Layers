---
adr: updated
---

### Fixed
- Arquivo que não é UTF-8 é recusado antes de qualquer gravação, e o BOM se mantém no arquivo, no histórico, no Reverter e no Exportar. (S12.2a)
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::Gerar_CssForaDeUtf8_RecusaSemTocarNoArquivo
- Um `.bak` ou `.tmp` do usuário não é mais sobrescrito: uma cópia nova vai para o primeiro `.bak-N` livre e o temporário é `<arquivo>.layers.tmp`. Aprovar e reverter em várias sessões não acumula cópias (`Reverter_EmVariasSessoes_NaoAcumulaBak`).
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::Aprovar_BakDoUsuario_NaoSobrescreve
- A gravação fica na pasta em que começou e recusa o arquivo mudado por fora durante ela; "Gravar pedidos" grava um de cada vez.
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::GravarPedidos_DuasVezesAoMesmoTempo_GravaAListaNova
- O Aprovar aprova só o que o plano listou; o que foi editado depois fica pendente.
  Root-cause: #NA · Regression-test: e2e/apply-flow.spec.js::Approve_EditMadeAfterThePlan_StaysPending
- Com um diálogo aberto, a página atrás dele fica inerte; ao fechar, o foco volta, e o Esc fecha primeiro o diálogo.
  Root-cause: #NA · Regression-test: e2e/apply-flow.spec.js::Salvar_DialogoAberto_FundoForaDoTeclado
- O Exportar recusa o projeto como destino, e o manifesto não lista o que foi recusado.
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::Exportar_NaPastaDoProjeto_Recusa
- Um rascunho salvo à mão durante o Aprovar, ou depois de fechar o diálogo no meio do Gerar, não é mais apagado; o Gerar seguinte guarda uma cópia antes de substituí-lo.
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::Aprovar_RascunhoSalvoDuranteAProva_FicaComAviso
- Uma gravação que falha não deixa mais um arquivo novo vazio, nem no histórico nem em `layers-requests.md`.
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::Aprovar_DiscoCheio_NaoDeixaHistoricoVazio

### Perf
- estimated — o Aprovar lê cada rascunho mais uma vez antes de removê-lo; não medido.
- estimated — abrir ou fechar um diálogo refaz uma vez o estilo da página atrás dele (`inert`); o tempo não foi medido.
- estimated — com vários `.bak-N`, cada gravação que precisa de cópia lê os existentes até achar os mesmos bytes ou um nome livre; não medido.
- estimated — os bytes da última leitura de cada arquivo do projeto ficam em memória até a próxima carga; o consumo não foi medido.
