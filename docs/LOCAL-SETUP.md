---
type: guide
solution: Layers
---

# LAYERS — Setup local com visual idêntico

Como rodar o LAYERS na sua máquina e obter **exatamente** o mesmo render que o app
tinha quando era servido pelo host. Ver também
[ARCHITECTURE.md](ARCHITECTURE.md) · [RELEASE-CHECKLIST.md](RELEASE-CHECKLIST.md) ·
[../fonts/README.md](../fonts/README.md)

## Rodar

Duplo clique em `run.bat`, ou na mão:

```
npm install
npm run dev          # http://localhost:5180
```

`run.bat` faz `cd` para a pasta do próprio script, instala as dependências se
faltarem, recusa subir se a 5180 já estiver ocupada e dá `pause` em caso de erro —
senão a janela fecha antes de você ler a mensagem.

Não abrir via `file://`. A File System Access API e `document.fonts` exigem origem HTTP.

**Toolchain:** Node 22.22.2+ ou 24.15.0+ com npm 12+. Verificado em **Node 24.19.0 LTS
(Krypton) + npm 12.0.2**: install limpo, `npm audit` com 0 vulnerabilidades, e o app
renderizando sem erro de console.

O piso vem do npm 12, que exige `^22.22.2 || ^24.15.0 || >=26.0.0`. O Vitest 4 também
não suporta a linha 23 (`^20.0.0 || ^22.0.0 || >=24.0.0`).

**E2E (Playwright):** `npm run test:e2e` roda cinco projetos e precisa do Chrome e do Edge instalados, mais `npx playwright install firefox webkit` uma vez. A porta 5180 é compartilhada entre worktrees (`reuseExistingServer: true`): cada execução pega a trava `/tmp/layers-e2e.lock` com `mkdir` (espera até 60 tentativas, depois desiste), recusa se a 5180 já responde (`curl` diferente de `000`) e remove a trava ao sair (`trap 'rmdir /tmp/layers-e2e.lock' EXIT`). Sessão manual no navegador: segure a trava do início ao fim e pare o dev server antes de soltá-la. Script completo no plano da S5.7, § Global Constraints.

## O que garante o visual idêntico

Todo recurso de runtime está **versionado no repositório**. Nenhuma requisição sai
no carregamento: todas ficam em `localhost:5180`. A única saída de rede é o loader de
repositório público do GitHub (`api.github.com` e `raw.githubusercontent.com`), iniciado
por você.

```
index.html
  ├─ <script src="./vendor/react.production.min.js">      ─┐ carregados ANTES de
  ├─ <script src="./vendor/react-dom.production.min.js">  ─┤ support.js, que então
  ├─ <script src="./support.js">                          ─┘ pula o fetch ao unpkg
  ├─ <link rel="stylesheet" href="./fonts/fonts.css">
  │     └─ 15 .woff2 em fonts/, subsetados por unicode-range
  └─ <link rel="stylesheet" href="./fonts/mesa.css">
        └─ 5 .woff2 em fonts/, baixados só quando a Mesa (?ui=mesa) os usa
```

| Recurso | Onde está | Por que importa |
|---|---|---|
| Inter, JetBrains Mono, Michroma | `fonts/` — 15 `.woff2` + `fonts.css` (48 blocos `@font-face`) | Sem eles o browser cai para Segoe UI e toda a métrica de texto muda |
| Mesa Archivo, Mesa Spline Sans Mono | `fonts/` — 5 `.woff2` + `mesa.css` (16 blocos `@font-face`) | Fontes da tela `?ui=mesa`; sem eles a Mesa cai para as fontes do sistema |
| React 18.3.1 + ReactDOM UMD | `vendor/` — 2 `.js` | Sem eles o app não abre offline nem se o unpkg cair |
| Versões de dev | `package-lock.json` | `npm install` reproduz o mesmo Vite/Vitest |

### Por que `support.js` não foi editado

O `CLAUDE.md` proíbe editar `support.js` (é gerado). Não foi preciso: o runtime já
tem o escape certo.

```js
// support.js:1839
function loadReactUmd() {
  const w = window;
  if (w.React && w.ReactDOM) return Promise.resolve();   // ← curto-circuito
  ...
}
```

Basta que as tags `<script>` locais venham **antes** de `support.js` no `<head>`.
Quando `loadReactUmd()` roda, os globais já existem e nenhum fetch ao unpkg acontece.

Os arquivos em `vendor/` foram validados contra os hashes **SRI que o próprio
`support.js` declara** (`REACT_SRI`, `REACT_DOM_SRI`) — prova de que a cópia local é
byte-idêntica ao que o app carregava do CDN.

### Babel não é necessário

`support.js` também declara `BABEL_URL`, mas `ensureBabel()` só é chamado para
`x-import` com `kind === "jsx"`. O `index.html` não tem nenhum `x-import`, então o
Babel **nunca é baixado**. Confirmado em runtime: `window.Babel === undefined`.

### Fontes: por que não baixar do site do autor

O Google não serve uma fonte estática por peso — serve **15 arquivos variáveis
subsetados por `unicode-range`**, e o mesmo arquivo cobre 400–700 de uma família. Um
`.woff2` de rsms.me ou do site da JetBrains é outro build, com hinting e métricas
diferentes. Os arquivos aqui são espelhos byte-a-byte do que o `fonts.gstatic.com`
entrega. Detalhes em [../fonts/README.md](../fonts/README.md).

## Defaults visuais reais

Sem `localStorage`, valem os `LayersCore.APPEARANCE_DEFAULTS` (`lib/layers-core.js`) — **não** os
literais do `:root` no `<style>`, que são apenas placeholders antes do `applyTheme()` rodar. O menu
Aparência grava por cima (`layers/v1/ui`).

| Chave | Default | Variável resolvida |
|---|---|---|
| `theme` | Gray · 1 Grafite | `--bg0: #2a2e34` |
| `accent` | 5 · Cinza médio | `--acc: #8b96a3` |
| `selectColor` | Coral | `--sel: #f08c6c` |
| `originColors` | Mono · cor de seleção | — |
| `panelHeader` | B · Faixas rotuladas | — |
| `sliderScale` | 85 | `--sliderS: 0.85` |
| `fontScale` | 1 | `--fs: 1` |
| `bmAlpha` | 15 | — |

A tela `?ui=mesa` não usa essa tabela. As fontes dela (Archivo e Spline Sans Mono) vêm de `fonts/mesa.css`, que o mesmo `scripts/vendor-assets.py` gera, com os nomes `Mesa Archivo` e `Mesa Spline Sans Mono`. As preferências dela ficam na chave `mesa` de `layers/v1/ui`, com os padrões de `LayersCore.MESA_DEFAULTS`:

| Chave | Default |
|---|---|
| `theme` · `follow` | Mesa de luz · `true` (segue o sistema) |
| `light` · `dark` | Mesa de luz · Sala escura |
| `sel` · `size` | Magenta · 1 |
| `left` · `right` | 272 · 296 px |
| `leftOpen` · `rightOpen` | `true` · `true` |
| `persp` · `depth` | 4200 · 62 |
| `camOpen` · `camX` · `camY` | `false` · 14 · 16 |
| `ramp` · `list` | Espectro · `niveis` |
| `onlyHits` | `true` |
| `hl` · `others` | 0 · 13 |
| `bones` | 82 |
| `boneNames` · `boneFree` · `boneGroups` | `true` · `true` · `false` |

Para voltar a eles sem tocar na tela atual, use Restaurar padrões no diálogo Aparência da Mesa.

Se o seu render estiver diferente, o motivo mais provável é preferência salva no
browser. Limpe e recarregue:

```js
['meta', 'ui', 'projects', 'session', 'pending'].forEach(k => localStorage.removeItem('layers/v1/' + k));
['layers-cfg', 'layers-hist', 'layers-inter-size',
 'traval-layer-editor-cfg', 'traval-layer-editor-hist', 'traval-layer-editor-inter-size']
  .forEach(k => localStorage.removeItem(k));
sessionStorage.removeItem('layers/v1/tab');
```

As chaves antigas continuam no navegador até a v2.26 e são lidas uma vez, na migração para
`layers/v1/*` — por isso apagar só as de `layers/v1` **não** devolve os defaults: a migração
roda de novo e traz o tema antigo de volta. O mapa completo das chaves está em
[ARCHITECTURE.md](ARCHITECTURE.md) § Persistência.

## Verificação manual da gravação dc

O Playwright grava numa pasta OPFS (mesmo `createWritable`/`getFileHandle`), mas não abre o seletor nativo
de pasta, que exige gesto. A confirmação em disco real é manual e roda uma vez por release
([RELEASE-CHECKLIST.md](RELEASE-CHECKLIST.md) § B):

1. Copie `fixtures/dc-template/` para uma pasta fora do repositório e rode `git init && git add -A && git commit -m base` nela.
2. No Layers, aberto no Chrome ou Edge (`npm run dev`, porta 5180), Projetos → Conectar pasta e escolha essa pasta; a árvore mostra `.card` com `h1`, `p`, `button` e `span`.
3. Selecione o `h1` (origem `tpl:3`), mude Tamanho de 20 para 22 e abra Ações → Aplicar nos arquivos → Gerar rascunho paralelo → Aprovar, substituir e commitar.
4. Na pasta, `git diff` deve mostrar uma linha só em `index.html`: `font-size:20px` virou `font-size:22px` dentro do `style=""` do `h1`. Devem existir `index.html.bak` e uma entrada em `.design-history/`, e nenhum `index.design-draft.html`.
5. Recarregue o projeto, selecione o `button`, mude Padding e gere o rascunho: o log recusa com `VALUE_HAS_BINDING` e `git status` fica igual ao do passo 4. Marque o item no checklist.

## Verificação manual em disco real

O E2E grava em OPFS no Chromium; disco real é conferido à mão, no Windows e no macOS, em Chrome e Edge
([RELEASE-CHECKLIST.md](RELEASE-CHECKLIST.md) § B). Com `fixtures/plain-css/` copiada para fora do repositório
(`git init && git add -A && git commit -m base`) e conectada, edite em cada passo uma propriedade cuja origem seja `style.css`:

1. **BOM e `.bak` alheio.** Salve `style.css` como UTF-8 com BOM, crie `style.css.bak` e `style.css.tmp` com um texto seu e reconecte. Depois de Gerar e Aprovar, o BOM continua, os seus dois arquivos não mudam, a versão anterior está em `.design-history/` e não sobra `style.css.layers.tmp`. Reverter: `style.css` volta byte a byte, com o BOM, e não aparece nenhum `style.css.bak-2`.
2. **UTF-8.** Salve `style.css` como Windows-1252 com um `ã` num comentário e recarregue (`R`) antes de editar. Gerar recusa o arquivo com o motivo, e os bytes não mudam.
3. **Exportar.** Crie uma subpasta `out/` no projeto. Com um ajuste pendente, escolha a pasta do projeto e depois `out/`: as duas são recusadas e nada é gravado no projeto. Uma pasta fora do projeto recebe os arquivos.
4. **Fundo inerte.** Com o plano de Salvar aberto, Tab não alcança a página atrás do diálogo, e Esc o fecha.

## Hooks do git

- Branch protection no GitHub está inativa; a guarda é local: `.githooks/pre-push` recusa o push cujo destino é `master` (lê o ref de destino que o git passa no stdin, então `git push origin HEAD:master` também é recusado e apagar uma branch remota estando em `master` é permitido; não impede commits). `develop` aceita push depois do merge local, mas a exclusão da branch remota continua recusada; o hook não barra push forçado em `develop`.
- Este ambiente tem `core.hooksPath` global (`~/.git-hooks`), que vence o `.git/hooks/` do repositório. `bash scripts/install-hooks.sh` aponta `core.hooksPath` para `.githooks/`.
- `.githooks/pre-push` delega ao hook global antes das guardas locais (o gate de `changelog.d` continua valendo) e também recusa referências externas (Google Fonts/unpkg) e alteração de `support.js`.
- O hook é versionado: em uma branch que ainda não tem `.githooks/`, o git não roda hook nenhum, nem o global.

## Reinicie o dev server depois de mexer em `vite.config.js`

O Vite carrega os plugins **uma vez, na partida**. Um server que já estava no ar quando o
`vite.config.js` mudou (ou que subiu antes de o arquivo existir) segue sem o middleware
`layers-fixtures-raw`, e o sintoma é silencioso:

- `.css` de fixture volta como `text/javascript` (wrapper de HMR) — o parser lê o wrapper, e a
  resolução de origem em modo fixture para de funcionar;
- arquivo de fixture ausente volta como o `index.html` do editor, com 200, em vez de 404 — e o
  loader renderiza o LAYERS dentro do LAYERS no lugar do estado vazio "mock não encontrado".

Como conferir, com o server no ar:

```bash
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" \
  http://localhost:5180/fixtures/traval/src/styles/layout.css
# esperado: 200 text/css   ·   se vier text/javascript, reinicie o server
```

Custou meia medição do spike da fatia 5 — ver
[superpowers/reports/2026-09-13-spike-superficies-latentes.md](superpowers/reports/2026-09-13-spike-superficies-latentes.md) §9.

## Verificar que está tudo local

Com o dev server no ar, abra o DevTools → Network e recarregue. **Nenhuma requisição
pode sair de `localhost:5180` no carregamento.** Se aparecer `fonts.googleapis.com`, `fonts.gstatic.com`
ou `unpkg.com`, o `index.html` regrediu para as tags de CDN.

Checagem rápida no console:

```js
await document.fonts.ready;
({ inter:  document.fonts.check("400 13px Inter"),
   mono:   document.fonts.check("500 11px 'JetBrains Mono'"),
   michroma: document.fonts.check("400 15.6px Michroma"),
   react:  window.React?.version,
   babel:  !!window.Babel })
// esperado: inter/mono/michroma true, react "18.3.1", babel false
```

## Regenerar os recursos versionados

Só ao atualizar uma versão fixada:

```
python scripts/vendor-assets.py
```

O script baixa as fontes, reescreve `fonts/fonts.css` com os caminhos locais
(preservando os `unicode-range`) e revalida os UMD do React contra o SRI — abortando
se o CDN mudar os bytes. Revise o diff: um `.woff2` alterado pode mudar a
renderização.

## O que ainda difere do host

Honestamente, dois pontos fora do controle do repositório:

- **Viewport.** O export `.dc.html` rodava num artboard de tamanho fixo; standalone o
  app é `100vw`/`100vh`. Ajuste a janela se quiser comparar pixel a pixel.
- **Rasterização de fonte.** Sub-pixel antialiasing depende de SO e escala de tela.
  Mesmos arquivos, mesmas métricas, desenho final ligeiramente diferente entre
  máquinas.

Fora isso, o render é o mesmo.

## Problemas conhecidos

**`npm install` falha com `Cannot read properties of null (reading 'edgesOut')`**

Sintoma de npm antigo — o 10.9.2 quebra em `arborist#loadPeerSet` ao resolver o grafo
de peers do Vitest 4.x. Não é problema das versões declaradas, que resolvem normalmente.

Cheque `node -v` e `npm -v` antes de qualquer outra coisa. Se estiver abaixo do piso
acima, atualize em vez de contornar com `--legacy-peer-deps`, que só mascara:

```
winget install OpenJS.NodeJS.LTS   # Node 24 LTS; pede UAC
npm i -g npm@latest
```

Resolvido nesta máquina em 2026-09-12 (Node 22.14.0 + npm 10.9.2 → Node 24.19.0 +
npm 12.0.2).
