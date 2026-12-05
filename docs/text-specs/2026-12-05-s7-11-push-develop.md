---
title: "S7.11 — Push de develop liberado no pre-push"
type: text-spec
solution: Layers
created: 2026-12-05
level: micro
---

# Text spec — Push de `develop` liberado no `pre-push`

Pedido original, literal, na sequência da recusa do push da S10.1.

```text
Por que esse hook do repo recusa? Todos os outros repos eu faço isso (merge local + push remoto)

Mude antes então o claude.md e siga em paralelo para realizar como pedi.
```

## Interpretação

- O hook é quem recusa: mudar só o `CLAUDE.md` não destrava. Mudam o hook e os docs que o descrevem.
- Só `develop` é liberado. `master` continua protegido.
- Sem spec nem plano separados: mudança de poucas linhas num hook e na sua documentação.
