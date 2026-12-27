---
adr: updated
---

### Added
- Antes de gravar, Gerar, Aprovar (rascunho editado à mão) e Exportar conferem em duas cópias da página se cada ajuste tem efeito; o que não tem é recusado com o motivo e continua na lista. (S12.2)
- O registro avisa elementos fora do ajuste que também mudam e o que não pôde ser conferido, como a edição de um mock desenhado à mão cuja regra não alcança o elemento.

### Fixed
- Arquivo que não pode ser lido, ou apagado por fora, não é mais sobrescrito às cegas.
  Root-cause: #NA · Regression-test: e2e/write-faults.spec.js::WriteText_ReadFileDeletedOutside_Refuses
- Fechar o modal ou editar durante o Aprovar não quebra a tela nem perde a edição; recarregar, trocar de layout ou de projeto, Salvar e Reverter são recusados com aviso até a gravação terminar.
  Root-cause: #NA · Regression-test: e2e/write-faults.spec.js::Approve_ModalClosedWhileWriting_RunsToTheEndAsWithItOpen
- Exportar e Salvar não substituem mais o diálogo um do outro nem param uma gravação em andamento.
  Root-cause: #NA · Regression-test: e2e/effect-proof.spec.js::Export_SalvarOpenedMeanwhile_KeepsItsDialogAndTheRunningGerar
- Cada arquivo aprovado tem a sua cópia em `.design-history/`: nomes iguais em pastas diferentes, ou dois Aprovar no mesmo minuto, não se sobrescrevem mais.
  Root-cause: #NA · Regression-test: e2e/write-faults.spec.js::Approve_SameBasenameInTwoFolders_EachKeepsItsOwnHistoryAndRollback

### Perf
- measured — prova sem recusa, `plain-admin` (662 elementos): 1ª chamada 251 ms, mediana de 5 154 ms; repetido (1.976 elementos): 581 e 133 ms (orçamento 1.000 ms).
- measured — com 5 recusas, sem orçamento: 987 e 964 ms; 1.246 e 1.193 ms.
