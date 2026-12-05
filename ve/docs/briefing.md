---
type: guide
solution: Layers
---

# Briefing: primeira sessão do layers-ve

Abra o Claude Code com o diretório de trabalho em `C:\Development\Layers\ve` e cole:

> `ve/` é o subprojeto layers-ve: o editor visual embutível. Os arquivos estão no disco e ainda não foram commitados. Leia `ve/CLAUDE.md`, `ve/README.md` e `ve/docs/` antes de agir.
>
> Siga o meu processo completo: claude-config `develop`, `branch-lifecycle` em cada transição, leaf do roadmap reservada antes da branch, spec e plano com o roteamento de modelos, e fragmento de changelog com `### Perf`. Neste primeiro ciclo:
> 1. **ADR.** Leve `ve/docs/adr-draft.md` para `docs/architecture-decisions.md` pelo processo.
> 2. **Roadmap.** Crie a fase de VE no `docs/roadmap.md` com as leaves:
>    - importar `ve/` (este ciclo);
>    - unificar a lógica compartilhada com `lib/layers-core.js`;
>    - revisão antes de publicar (diff, rascunho, aprovar);
>    - registro único de ações e atalhos;
>    - ponte para gravar no CSS de origem.
> 3. **Branch e commit.** Na branch da leaf de importação, commite `ve/` como está e acrescente ao `CLAUDE.md` da raiz só a linha que a ADR decidir.
> 4. **Gates.** Valide nesta ordem:
>    - `npm test` (a raiz, intacta);
>    - `npx vitest run --config ve/vitest.config.js` (8 testes);
>    - `npx playwright test --config ve/playwright.config.js` (2 testes).
>
> Não altere nada fora de `ve/` além da ADR, do roadmap, do fragmento de changelog e dessa linha no `CLAUDE.md`.
