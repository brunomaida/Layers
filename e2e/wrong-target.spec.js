import { test, expect } from '@playwright/test';
import { act, edit, project, open as openFolder } from './ctx-helpers.js';
import { readNodes } from './tree-helpers.js';
import { openMesaHere } from './mesa-helpers.js';

// S12.15: an edit is written to the rule the browser applies, and reaches only the elements the preview showed.

const style = (page, sel, prop) => page.evaluate(({ sel, prop }) => getComputedStyle(window.__logic.mockRoot.querySelector(sel))[prop], { sel, prop });
const patched = (page, path) => page.evaluate(async (path) => { const l = window.__logic, f = l.filesOf(l.state.changes).find((x) => x.path === path); return f ? l.patched(await l.readText(path), f.list, path) : null; }, path);
const pending = (page) => page.evaluate(() => window.__logic.state.pending);
const decide = (page, all) => page.evaluate((all) => new Promise((done) => { window.__logic.decide(all); window.__logic.setState({}, done); }), all);

// ---- "Só este": the shared rule is left alone whenever it matches anything else
const CARDS = { body: '<div id="a" class="card">a</div><div id="b" class="card featured">b</div>', css: '.card{padding:16px}\n.card.featured{padding-top:0}\n' };
const HIDDEN = { body: '<div id="a" class="card">a</div><div hidden><div id="b" class="card">b</div></div>', css: '.card{color:red}\n' };

for (const [name, page0, prop, value] of [['OtherWins', CARDS, 'padding', '4px'], ['OtherHidden', HIDDEN, 'color', 'blue']]) {
  test(`SoEste_${name}_SharedRuleUntouched`, async ({ page }) => {
    await project(page, page0);
    const [c] = await edit(page, '#a', prop, value, 'one');
    expect(c.scopedSel, 'a rule of its own').toBeTruthy();
    const css = await patched(page, 'style.css');
    expect(css.startsWith(page0.css.trimEnd()), 'the shared rule keeps its text').toBe(true);
    expect(css).toContain(c.scopedSel);
  });

  test(`Perguntar_${name}_Asks`, async ({ page }) => {
    await project(page, page0);
    await edit(page, '#a', prop, value, 'ask');
    expect(await pending(page)).toMatchObject({ count: 2 });
    await decide(page, true);
    expect(await patched(page, 'style.css')).toContain(`.card{${prop}: ${value}}`);
  });
}

test('SoEste_RuleOfOneElement_WritesInPlace', async ({ page }) => {
  await project(page, { body: '<p id="a" class="x">a</p><p>b</p>', css: '.x{color:red}\n' });
  const [c] = await edit(page, '#a', 'color', 'blue', 'one');
  expect(c.scopedSel).toBeFalsy();
  expect(await patched(page, 'style.css')).toBe('.x{color: blue}\n');
});

test('BotoesEAviso_ContamOElementoEscondido', async ({ page }) => {
  await project(page, HIDDEN);
  await edit(page, '#a', 'color', 'blue', 'one');
  const vals = await page.evaluate(() => { const v = window.__logic.renderVals(); return { hasSibs: v.hasSibs, warn: v.changes[0].warnTitle }; });
  expect(vals.hasSibs).toBe(true);
  expect(vals.warn).toContain('compartilhada por 2 elementos');
});

// ---- the media attribute and alternate sheets
const HEAD = (links) => `<!doctype html><html><head>${links}</head><body><p id="a" class="x">a</p><p>b</p></body></html>`;
const withHead = (page, links, files) => project(page, { body: '', css: '', man: { mock: 'page.html', styles: [] }, files: [['page.html', HEAD(links)], ...files] });
const A = ['a.css', '.x{color:red}\n'], B = ['b.css', '.x{color:rgb(0, 0, 255)}\n'], LINK_A = '<link rel="stylesheet" href="a.css">';

for (const [name, link] of [
  ['Print', '<link rel="stylesheet" media="print" href="b.css">'],
  ['OtherWidth', '<link rel="stylesheet" media="(max-width: 10px)" href="b.css">'],
  ['Alternate', '<link rel="alternate stylesheet" title="t" href="b.css">'],
  ['Disabled', '<link rel="stylesheet" disabled href="b.css">'],
  ['InvalidQuery', '<link rel="stylesheet" media="}{" href="b.css">'],
  ['PrintStyle', '<style media="print">.x{color:rgb(0, 0, 255)}</style>'],
]) {
  test(`Folha_${name}_NeverWins`, async ({ page }) => {
    await withHead(page, LINK_A + link, [A, B]);
    expect(await style(page, '#a', 'color')).toBe('rgb(255, 0, 0)');
    const [c] = await edit(page, '#a', 'color', 'green', 'one');
    expect(c.src.split('|')[0]).toBe('a.css');
  });
}

for (const [name, link] of [
  ['Screen', '<link rel="stylesheet" media="screen, print" href="b.css">'],
  ['AppliedOnLoad', '<link rel="stylesheet" media="print" onload="this.onload=null;this.media=\'all\'" href="b.css">'],
  ['Empty', '<link rel="stylesheet" media=" " href="b.css">'],
  ['TwiceOnePrint', '<link rel="stylesheet" href="b.css"><link rel="stylesheet" media="print" href="b.css">'],
]) {
  test(`Folha_${name}_Wins`, async ({ page }) => {
    await withHead(page, LINK_A + link, [A, B]);
    expect(await style(page, '#a', 'color')).toBe('rgb(0, 0, 255)');
    const [c] = await edit(page, '#a', 'color', 'green', 'one');
    expect(c.src.split('|')[0]).toBe('b.css');
    expect(await patched(page, 'b.css')).toBe('.x{color: green}\n');
  });
}

test('Folha_PrintCopyAfterAnother_DoesNotRaiseTheFirst', async ({ page }) => {
  await withHead(page, '<link rel="stylesheet" href="b.css">' + LINK_A + '<link rel="stylesheet" media="print" href="b.css">', [A, B]);
  expect(await style(page, '#a', 'color')).toBe('rgb(255, 0, 0)');
  expect((await edit(page, '#a', 'color', 'green', 'one'))[0].src.split('|')[0]).toBe('a.css');
});

test('RegraNova_NeverGoesToASheetThatIsOff', async ({ page }) => {
  await withHead(page, LINK_A + '<link rel="stylesheet" media="print" href="b.css">', [A, B]);
  expect((await edit(page, 'p:not(.x)', 'color', 'green', 'one'))[0].src.split('|')[0]).toBe('a.css');
});

test('RegraNova_OnlySheetsThatAreOff_Refuses', async ({ page }) => {
  await withHead(page, '<link rel="stylesheet" media="print" href="b.css">', [B]);
  expect(await edit(page, 'p:not(.x)', 'color', 'green', 'one')).toEqual([]);
});

test('Folha_PrintListedInStyles_KeepsItsMedia', async ({ page }) => {
  await project(page, { body: '', css: '', man: { mock: 'page.html', styles: ['b.css'] }, files: [['page.html', HEAD(LINK_A + '<link rel="stylesheet" media="print" href="b.css">')], A, B] });
  expect(await style(page, '#a', 'color')).toBe('rgb(255, 0, 0)');
});

test('SoEste_SheetWithMedia_NewRuleNotWrappedAgain', async ({ page }) => {
  await withHead(page, '<link rel="stylesheet" media="screen" href="b.css"><style>.y{margin:0}</style>', [A, ['b.css', '.x, .z{color:rgb(0, 0, 255)}\n']]);
  await page.evaluate(() => window.__logic.mockRoot.querySelectorAll('p')[1].classList.add('z'));
  await page.evaluate(() => { const l = window.__logic; l.refreshHits(); l.scan(); });
  const [c] = await edit(page, '#a', 'color', 'green', 'one');
  expect(c.scopedSel).toBeTruthy();
  const css = await patched(page, 'b.css');
  expect(css).toContain(c.scopedSel);
  expect(css).not.toContain('@media');
});

test('Folha_SheetWithMedia_StaysOffWithNewText', async ({ page }) => {
  await withHead(page, LINK_A + '<link rel="stylesheet" media="print" href="b.css">', [A, B]);
  const text = await page.evaluate(() => window.__logic.styleFor({ 'b.css': '.x{color:lime}' }));
  expect(text).toMatch(/@media print\{\s*\.x\{color:lime\}\s*\}/);
});

test('SoEste_StateRuleOfHiddenElement_Untouched', async ({ page }) => {
  await project(page, { ...HIDDEN, css: '.card{margin:0}\n.card:hover{color:red}\n' });
  const node = await page.evaluate(async () => { const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r)); await commit({ scope: 'one', selId: l.state.nodes.find((n) => l.els[n.id].id === 'a').id }); l.setForce(['hover']); await commit({}); l.applyEdit('color', 'blue'); await commit({}); return l.state.changes[0]; });
  expect(node.states).toEqual(['hover']);
  expect(node.scopedSel).toBeTruthy();
  expect(await patched(page, 'style.css')).toContain('.card:hover{color:red}');
});

test('Abertura_SemProjeto_SemErro', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /TypeError/.test(m.text())) errors.push(m.text()); });
  await page.goto('/');
  await page.waitForTimeout(1000);
  expect(errors).toEqual([]);
});

// ---- the Light Table opens flat and whole, and gives back what it did not change
const set = (page, patch) => page.evaluate((p) => new Promise((done) => window.__logic.setState(p, () => { window.__logic.writeConfig(); done(); })), patch);
const stored = (page) => page.evaluate(() => { window.__logic.writeConfig(); return JSON.parse(localStorage.getItem('layers/v1/session')); });
const isoOf = (page) => page.evaluate(() => window.__logic.state.isoId);
const openAtual = async (page) => { await page.goto('/'); await readNodes(page); await act(page); };

test('Mesa_IsoladoNaAtual_AbreInteiraEDevolve', async ({ page }) => {
  await openFolder(page, 'student-dashboard');
  await act(page, 'isolate', '0.0');
  await set(page, {});
  await openMesaHere(page);
  expect(await isoOf(page)).toBeNull();
  expect((await stored(page)).isoId).toBe('0.0');
  await openAtual(page);
  expect(await isoOf(page)).toBe('0.0');
});

test('Mesa_IsoladoNela_ReabreInteira', async ({ page }) => {
  await openFolder(page, 'student-dashboard');
  await openMesaHere(page);
  await act(page, 'isolate', '0.0');
  await set(page, {});
  await openMesaHere(page);
  expect(await isoOf(page)).toBeNull();
});

test('Mesa_TrocaDeLayout_NaoLevaACameraDoOutro', async ({ page }) => {
  await openFolder(page, 'multi-layout');
  await act(page);
  await set(page, { yaw: 30, zoom: 1.4, flat: false, explodeFrom: '0.0', isoId: '0.0' });
  expect((await stored(page)).viewLayout).toBe('main');
  await openMesaHere(page);
  await page.evaluate(() => window.__logic.switchLayout('config'));
  await page.waitForFunction(() => window.__logic.curLayoutId() === 'config' && window.__logic.loadedSeq === window.__logic.loadSeq);
  const s = await stored(page);
  expect(s.viewLayout).toBe('config');
  expect(s.camera).toBeUndefined();
  expect(s.explodeFrom || null).toBeNull();
  expect(s.isoId).toBeNull();
});

test('Mesa_SemPermissaoDaPasta_DevolveASessaoInteira', async ({ page }) => {
  await openFolder(page, 'multi-layout');
  await act(page);
  await set(page, { yaw: 30, zoom: 1.4, flat: false, explodeFrom: '0.0', isoId: '0.0' });
  const before = await stored(page);
  await page.evaluate(() => sessionStorage.setItem('__permission', 'prompt'));
  await page.goto('/?ui=mesa');
  await page.getByText('Último projeto').first().waitFor();
  await page.goto('about:blank');
  await page.goto('/ve/');
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('layers/v1/session')));
  for (const k of ['camera', 'explodeFrom', 'isoId', 'viewLayout']) expect(after[k], k).toEqual(before[k]);
});
