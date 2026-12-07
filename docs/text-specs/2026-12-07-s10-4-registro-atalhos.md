---
title: "S10.4 — Registro único de ações e atalhos"
type: text-spec
solution: Layers
created: 2026-12-07
level: meso
---

### Text spec — Registro único de ações e atalhos no editor do `ve/`

Pedido original, literal, e as respostas que o fecharam.

```text
planejar spec/plan S10.4 (revisado com opus)
Siga com escopo, já revisou ou opus?
```

#### Respostas

| Pergunta | Escolha |
|---|---|
| O que muda para quem usa o editor | Nada: aceito o escopo proposto (reorganização do código) |
| O que entra | Registro único em `ve-editor.js` com o contexto de cada ação; o `keydown` global passa a lê-lo; painel "Atalhos" e dicas tiram as teclas do registro |
| O que fica fora | Teclas configuráveis; handlers locais dos menus, árvore e campos |
| Testes | Vitest no registro; E2E nas teclas hoje sem cobertura |
