---
adr: none
---

### Fixed
- "Só este" cria uma regra própria sempre que a regra atual casa com outro elemento, mesmo escondido ou onde outra regra vence. Antes, ele alterava a regra comum. A pergunta de alcance e os botões "Aplicar em" seguem o mesmo critério. (S12.15)
- O atributo `media` de `<link>` e `<style>` vale na prévia, na escolha da regra e no lugar de uma regra nova, e folhas `alternate` ou `disabled` ficam de fora. Antes, uma folha de impressão podia receber a edição feita na tela. (S12.15)
- A Mesa de luz abre com a página inteira, sem o isolamento da sessão anterior, e devolve o isolamento guardado à tela atual. (S12.15)
- Trocar de layout na Mesa de luz não grava mais no novo layout a câmera e a separação do anterior. (S12.15)

### Perf
- estimated — a contagem de alcance lê as regras de cada elemento da página uma vez por varredura, em cache; elementos fora da tela passam a contar.
