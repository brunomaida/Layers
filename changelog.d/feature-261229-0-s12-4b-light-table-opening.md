---
adr: none
---

### Added
- Na Mesa (`?ui=mesa`): abrir, fechar, recarregar e reanalisar projetos, com histórico e aviso de arquivo mudado. (S12.4b)
- Colunas que recolhem e mudam de largura, Plano e painel da câmera.
- Aparência: sete temas, claro e escuro do sistema, quatro cores de seleção, tamanho do texto, exportar, importar e restaurar.
- Testes de aceite: controles na abertura, contraste de todo texto e janela de 390 px.

### Fixed
- Na Mesa, a confirmação não sai mais da janela em telas estreitas.

### Perf
- measured — órbita no `traval`: tempo da thread principal por movimento do mouse na Mesa é 0,330 do da tela atual (14,01 contra 42,48 ms; limite 1,1).
- measured — quadro da órbita na Mesa é 1,007 do da tela atual, com 414 de 414 planos desenhados.
