---
adr: none
---

### Added
- Na Mesa (`?ui=mesa`): abrir, fechar, recarregar e reanalisar projetos, com histórico e aviso de arquivo mudado. (S12.4b)
- Colunas que recolhem e mudam de largura, Plano e painel da câmera.
- Aparência: sete temas, claro e escuro do sistema, quatro cores de seleção, tamanho do texto, exportar, importar e restaurar.
- Testes de aceite: controles na abertura, contraste de todo texto e janela de 390 px.

### Perf
- measured — órbita no `traval`: tempo da thread principal por movimento do mouse na Mesa é 0,321 do da tela atual (12,11 contra 37,76 ms; limite 1,1).
