---
adr: updated
---

### Fixed
- Arquivo que não é UTF-8 é recusado antes de qualquer gravação, e o BOM se mantém no arquivo, no histórico, no Reverter e no Exportar. (S12.2a)
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::Gerar_CssForaDeUtf8_RecusaSemTocarNoArquivo
- Um `.bak` ou `.tmp` do usuário não é mais sobrescrito: uma cópia nova vai para o primeiro `.bak-N` livre e o temporário é `<arquivo>.layers.tmp`.
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::Aprovar_BakDoUsuario_NaoSobrescreve
- A gravação fica na pasta em que começou e recusa o arquivo mudado por fora durante ela; "Gravar pedidos" grava um de cada vez.
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::GravarPedidos_DuasVezesAoMesmoTempo_GravaAListaNova
- O Aprovar aprova só o que o plano listou; o que foi editado depois fica pendente.
  Root-cause: #NA · Regression-test: e2e/apply-flow.spec.js::Approve_EditMadeAfterThePlan_StaysPending
- Com um diálogo aberto, a página atrás dele fica inerte; ao fechar, o foco volta, e o Esc fecha primeiro o diálogo.
  Root-cause: #NA · Regression-test: e2e/apply-flow.spec.js::Salvar_DialogoAberto_FundoForaDoTeclado
- O Exportar recusa o projeto como destino, e o manifesto não lista o que foi recusado.
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::Exportar_NaPastaDoProjeto_Recusa
- Um rascunho salvo à mão durante o Aprovar, ou depois de fechar o diálogo no meio do Gerar, não é mais apagado.
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::Aprovar_RascunhoSalvoDuranteAProva_FicaComAviso
- Uma gravação que falha não deixa mais um arquivo novo vazio.
  Root-cause: #NA · Regression-test: e2e/write-bytes.spec.js::Aprovar_DiscoCheio_NaoDeixaHistoricoVazio

### Perf
- estimated — nada foi medido: uma leitura a mais por rascunho no Aprovar, a leitura dos `.bak-N` já existentes, um novo estilo da página ao abrir um diálogo e os bytes dos arquivos em memória até a próxima carga.
