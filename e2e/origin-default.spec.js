import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { act } from './ctx-helpers.js';
import { connectEntries, readDisk, selectLayer } from './folder-helpers.js';
import { readNodes } from './tree-helpers.js';

// S12.1: on load every element gets its strongest own rule. The base file holds name and src of each node on `develop`.
const BASE = JSON.parse(fs.readFileSync(new URL('./data/origin-develop.json', import.meta.url), 'utf8'));

async function loaded(page, fixture) {
  await page.goto(`/?layers=fixtures/${fixture}/`);
  await readNodes(page);
  await act(page);
  // a broken or late image changes no layout box of the root, so nothing rescans by itself
  await page.evaluate(async () => {
    await Promise.all([...window.__logic.mockRoot.querySelectorAll('img')].map((i) => i.complete || new Promise((r) => { i.onload = i.onerror = r; })));
    window.__logic.scan();
  });
  await expect.poll(() => page.evaluate(() => window.__logic.state.nodes.length)).toBe(Object.keys(BASE[fixture]).length);
}
const nodesById = (page, at) => page.evaluate((i) => Object.fromEntries(window.__logic.state.nodes.map((n) => [n.id, [n.name, n.src][i]])), at);
const baseById = (fixture, at) => Object.fromEntries(Object.entries(BASE[fixture]).map(([id, v]) => [id, v[at]]));
const srcOf = (page, selector) => page.evaluate((sel) => {
  const l = window.__logic;
  return l.state.nodes.find((n) => Element.prototype.matches.call(l.els[n.id], sel)).src;
}, selector);

// A folder project built in the test: one mock, one sheet, optionally more layouts.
async function project(page, { body, css, man = {}, files = [] }) {
  await connectEntries(page, [
    ['layers.json', JSON.stringify({ name: 'Origin', viewport: { width: 600, height: 400 }, mock: 'index.html', styles: ['style.css'], ...man })],
    ['index.html', `<!doctype html><html><body>${body}</body></html>`],
    ['style.css', css],
    ...files,
  ]);
  await act(page);
}

test('Origem_StudentDashboard_EgApontaARegraDosCartoes', async ({ page }) => {
  await loaded(page, 'student-dashboard');
  expect(await srcOf(page, 'main .subjects > div.eg')).toBe('style.css|main .subjects > div|213');
});

test('Origem_NomesDaArvore_NaoMudam', async ({ page }) => {
  for (const fixture of Object.keys(BASE)) {
    await loaded(page, fixture);
    expect(await nodesById(page, 0), fixture).toEqual(baseById(fixture, 0));
  }
});

test('Origem_Traval_DataSrcAutoralNaoMuda', async ({ page }) => {
  await loaded(page, 'traval');
  expect(await nodesById(page, 1)).toEqual(baseById('traval', 1));
});

test('Origem_Raiz_NaoRecebeRegra', async ({ page }) => {
  await loaded(page, 'student-dashboard');
  expect((await nodesById(page, 1))['0']).toBe(BASE['student-dashboard']['0'][1]);
});

test('Origem_Container_AvisaNaCarga', async ({ page }) => {
  await project(page, { body: '<div class="a">a</div><div class="b">b</div>', css: '@container (min-width: 1px) { .a { color: red } }' });
  await expect(page.getByText(/@container/).first()).toBeVisible();
});

for (const [name, css] of [['Scope', '@scope (.a) { p { color: red } }'], ['StartingStyle', '.a { color: red; @starting-style { opacity: 0 } }']]) {
  test(`Origem_${name}_AvisaNaCarga`, async ({ page }) => {
    await project(page, { body: '<div class="a"><p>a</p></div><div>b</div>', css });
    expect(await page.evaluate(() => window.__logic.state.project.warn.filter((w) => w.includes('@container')))).toHaveLength(1);
  });
}

test('Origem_Derivada_LevaMarcaERecalcula', async ({ page }) => {
  await project(page, { body: '<div id="app"><p>a</p><b data-src="app.ts|x|1">b</b><i>i</i></div>', css: '#app p { color: red }\nb { color: blue }' });
  const read = () => page.evaluate(() => [...window.__logic.mockRoot.children].map((e) => [e.localName, e.dataset.src || null, e.hasAttribute('data-layers-derived')]));
  // one child of <body>: it is the root, and '#app p' still applies to the preview
  const expected = [['p', 'style.css|#app p|1', true], ['b', 'app.ts|x|1', false], ['i', null, false]];
  expect(await read()).toEqual(expected);
  // another index: the derived one is recomputed (cleared here), the authored one stays
  await page.evaluate(() => window.__logic.assignOrigins(window.__logic.mockRoot, LayersCore.buildOrigin([{ file: 'style.css', text: '#app i { color: red }' }], { soloRoot: true })));
  expect(await read()).toEqual([['p', null, false], ['b', 'app.ts|x|1', false], ['i', 'style.css|#app i|1', true]]);
});

test('Origem_FolhaNoLugarDoBlocoDeSnapshot_SegueAOrdemColada', async ({ page }) => {
  await page.goto('/?layers=fixtures/snap-origin-order/');
  await readNodes(page);
  await act(page);
  // css/theme.css takes the place of its snapshot block, after the kept reset block: its '.box' wins
  expect(await page.evaluate(() => window.__logic.sheets.map((s) => s.file))).toEqual(['layers/mock.html', 'css/theme.css']);
  expect(await srcOf(page, '.box')).toBe('css/theme.css|.box|1');
  expect(await srcOf(page, '.keep')).toBe('layers/mock.html|.keep|3');
});

test('Origem_VariosBlocosStyle_ApontamALinhaDoMock', async ({ page }) => {
  await project(page, { body: '\n<style>\n.a { color: red }\n</style>\n\n<style>\n.b { color: blue }\n</style>\n<p class="a">a</p><p class="b">b</p>', css: '' });
  expect(await srcOf(page, '.a')).toBe('index.html|.a|3');
  expect(await srcOf(page, '.b')).toBe('index.html|.b|7');
});

test('Origem_BodyComUmFilho_SeletorComBodyCasaNaPrevia', async ({ page }) => {
  await project(page, { body: '<div id="app"><p>a</p></div>', css: 'body > div > p { color: rgb(1, 2, 3) }' });
  expect(await srcOf(page, 'p')).toBe('style.css|body > div > p|1');
  expect(await page.evaluate(() => getComputedStyle(window.__logic.mockRoot.querySelector('p')).color)).toBe('rgb(1, 2, 3)');
});

test('Origem_LonghandLogico_VenceOAtalhoFisicoMaisFraco', async ({ page }) => {
  await project(page, { body: '<div class="box a">a</div><div>b</div>', css: '.box.a { padding-inline: 8px }\n.box { padding: 2px }' });
  const winner = await page.evaluate(() => {
    const l = window.__logic, el = l.mockRoot.querySelector('.a'), match = LayersCore.matchBlocks;
    let env, facts;
    LayersCore.matchBlocks = (o, f, e) => { if (f.classes.includes('a')) { facts = f; env = e; } return match(o, f, e); };
    l.assignOrigins(l.mockRoot, l.origin);
    LayersCore.matchBlocks = match;
    return LayersCore.resolveProp(match(l.origin, facts, env), 'padding-left', env).winner.sel.selector;
  });
  expect(winner).toBe('.box.a');
});

test('Origem_Sonda_ContaARegraDerivada', async ({ page }) => {
  await project(page, {
    body: '<main><p>a</p></main><i>i</i>',
    css: 'main p { color: red }',
    man: { mock: undefined, layouts: [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'other', name: 'Other', mock: 'other.html' }] },
    files: [['other.html', '<!doctype html><html><body><main><p>a</p><p>b</p></main><i>i</i></body></html>']],
  });
  const uses = await page.evaluate(async () => {
    await window.__logic.ensureProbe();
    return [...window.__logic.layoutProbe.get('other').uses];
  });
  expect(uses.filter(([k]) => k.includes('style.css|main p|1')).map(([, n]) => n)).toEqual([2]);
});

test('Origem_SeletorComBarra_GravaNaRegraInteira', async ({ page }) => {
  const css = 'p[lang|="en"] { color: red }\ni { color: blue }\n';
  await project(page, { body: '<p lang="en-US">a</p><i>i</i>', css });
  expect(await srcOf(page, 'p')).toBe('style.css|p[lang|="en"]|1');
  await selectLayer(page, 'p');
  await page.evaluate(() => window.__logic.applyEdit('boxShadow', '0 0 0 1px red'));
  await expect.poll(() => page.evaluate(() => window.__logic.state.changes.length)).toBe(1);
  await page.getByText('Ações', { exact: false }).first().click();
  await page.getByText('Aplicar nos arquivos', { exact: false }).first().click();
  await page.getByRole('button', { name: /Gerar rascunho paralelo/ }).click();
  await expect.poll(() => readDisk(page, 'style.design-draft.css')).toContain('box-shadow');
  expect(await readDisk(page, 'style.design-draft.css')).toMatch(/^p\[lang\|="en"\] \{ color: red;\s*box-shadow: 0 0 0 1px red;\s*\}\ni \{ color: blue \}\n$/);
});

test('Origem_ControleChamadoId_NaoEscondeOIdDoForm', async ({ page }) => {
  await project(page, { body: '<form id="frm"><input name="id"></form><p>a</p>', css: '#frm { color: red }' });
  expect(await srcOf(page, 'form')).toBe('style.css|#frm|1');
});

test('Origem_ControleChamadoMatches_NaoDerrubaARegra', async ({ page }) => {
  await project(page, { body: '<form class="i"><input name="matches"></form><p class="i">a</p>', css: '.i { color: red }' });
  expect(await srcOf(page, 'p')).toBe('style.css|.i|1');
  expect(await srcOf(page, 'form')).toBe('style.css|.i|1');
});

test('Origem_ClasseComEspacoInseparavel_CasaComARegra', async ({ page }) => {
  await project(page, { body: '<p class="a\u00a0b">a</p><p>b</p>', css: '.a\u00a0b { color: red }' });
  expect(await srcOf(page, 'p')).toBe('style.css|.a\u00a0b|1');
});

test('Origem_DataSrcObsoletoComQuebraDeLinha_EDescartado', async ({ page }) => {
  await project(page, { body: '<p class="k" data-src="style.css|.a\n.b|1">a</p><p>b</p>', css: '.x { color: red }\n.k { color: red }' });
  expect(await srcOf(page, 'p')).toBe('style.css|.k|2');
});

// 'all' sets every property but direction and unicode-bidi.
test('Origem_DeclaracaoAll_CompetePorPropriedade', async ({ page }) => {
  await project(page, { body: '<p class="a b">a</p><p>b</p>', css: '.a.b { all: initial }\n.a { color: red; background-position: 0 0; direction: rtl }' });
  const winners = await page.evaluate(() => {
    const l = window.__logic, el = l.mockRoot.querySelector('.a'), match = LayersCore.matchBlocks;
    let env, hits;
    LayersCore.matchBlocks = (o, f, e) => { const h = match(o, f, e); if (f.classes.includes('a')) { hits = h; env = e; } return h; };
    l.assignOrigins(l.mockRoot, l.origin);
    LayersCore.matchBlocks = match;
    return ['color', 'background-position', 'direction'].map((p) => LayersCore.resolveProp(hits, p, env).winner.sel.selector);
  });
  expect(winners).toEqual(['.a.b', '.a.b', '.a']);
});

test('Origem_RetratoDoEspalhar_NaoMontaOIndice', async ({ page }) => {
  await project(page, {
    body: '<p>a</p><p>b</p>', css: 'p { color: red }',
    man: { mock: undefined, layouts: [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'other', name: 'Other', mock: 'other.html' }] },
    files: [['other.html', '<!doctype html><html><body><p>a</p><p>b</p></body></html>']],
  });
  const calls = await page.evaluate(async () => {
    const l = window.__logic, build = LayersCore.buildOrigin, man = l.state.project.man; let n = 0;
    LayersCore.buildOrigin = (...a) => { n++; return build(...a); };
    const lod = await l.lodSnapshot(man, man.layouts[1], 600, 400, () => true), afterLod = n;
    await l.ensureProbe();
    LayersCore.buildOrigin = build;
    return [lod.nodes.length > 1, afterLod, n];
  });
  expect(calls).toEqual([true, 0, 1]);
});

// The DOM members the origin code reads, each shadowed by a form control of that name.
test('Origem_ControlesComNomeDeMembroDoDom_NaoQuebramARegra', async ({ page }) => {
  const controls = ['localName', 'getAttribute', 'setAttribute', 'hasAttribute', 'removeAttribute'].map((n) => `<input name="${n}">`).join('');
  await project(page, { body: `<form class="f">${controls}</form><p>a</p>`, css: 'form.f { color: red }' });
  expect(await srcOf(page, '.f')).toBe('style.css|form.f|1');
});

test('Origem_Condicoes_SoARegraAtivaVence', async ({ page }) => {
  const css = [
    '.m { color: red }', '@media (max-width: 1px) { div.m { color: blue } }',
    '.n { color: red }', '@media (min-width: 1px) { div.n { color: blue } }',
    '.s { color: red }', '@supports (display: grid) { div.s { color: blue } }',
    '.t { color: red }', '@supports (display: nope) { div.t { color: blue } }',
  ].join('\n');
  await project(page, { body: ['m', 'n', 's', 't'].map((c) => `<div class="${c}">${c}</div>`).join(''), css });
  const got = [];
  for (const c of ['.m', '.n', '.s', '.t']) got.push(await srcOf(page, c));
  expect(got).toEqual(['style.css|.m|1', 'style.css|div.n|4', 'style.css|div.s|6', 'style.css|.t|7']);
});
