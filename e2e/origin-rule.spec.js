import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { act, open, project } from './ctx-helpers.js';
import { readDisk, selectLayer } from './folder-helpers.js';
import { readNodes } from './tree-helpers.js';

// S12.1: an edit must land in the rule that styles the element. `.eg` gets its corners from `main .subjects > div`
// (L213), whose selector does not start with a class; the old index missed it and `.eg` inherited `.container` (L79).
const ORIGINAL = fs.readFileSync('fixtures/student-dashboard/style.css', 'utf8');
const block = (css, head) => { const at = css.indexOf('\n' + head + '{') + 1; return css.slice(at, css.indexOf('}', at) + 1); };

test('Origin_EgCornersAllEqual_WritesTheRuleThatWinsAndLeavesContainerIntact', async ({ page }) => {
  await open(page, 'student-dashboard');
  await selectLayer(page, '.eg');
  await act(page);
  const change = await page.evaluate(() => {
    const l = window.__logic;
    l.setState({ scope: 'all' });
    return new Promise((res) => setTimeout(() => { l.applyEdit('borderRadius', '5px'); setTimeout(() => res(l.state.changes[0]), 200); }, 200));
  });
  expect.soft(change.src).toBe('style.css|main .subjects > div|213');

  await page.getByText('Ações', { exact: false }).first().click();
  await page.getByText('Aplicar nos arquivos', { exact: false }).first().click();
  await page.getByRole('button', { name: /Gerar rascunho paralelo/ }).click();
  await expect.poll(() => readDisk(page, 'style.design-draft.css')).toContain('5px');
  await page.getByRole('button', { name: /Aprovar, substituir e commitar/ }).click();
  await expect(page.getByText('3 · aprovado e substituído')).toBeVisible();

  const now = await readDisk(page, 'style.css');
  expect.soft(block(now, '.container'), '.container untouched').toBe(block(ORIGINAL, '.container'));
  expect(block(now, 'main .subjects > div')).toMatch(/border-radius:\s*5px/);
});

// ---- Task 5: target and group per property. Expected nodes come from the browser (querySelectorAll on the mock), not from the app.
async function student(page) {
  await page.goto('/?layers=fixtures/student-dashboard/');
  await readNodes(page);
  await act(page);
}

// Edits prop of the first element that matches sel; returns the changes left in the session.
const edit = (page, sel, prop, value, scope) => page.evaluate(async ({ sel, prop, value, scope }) => {
  const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
  const node = l.state.nodes.find((n) => l.els[n.id] === l.mockRoot.querySelector(sel));
  await commit({ scope, selId: node.id });
  l.applyEdit(prop, value);
  await commit({});
  return l.state.changes;
}, { sel, prop, value, scope });
const decide = (page, all) => page.evaluate(async (all) => { const l = window.__logic; l.decide(all); await new Promise((r) => l.setState({}, r)); return l.state.changes; }, all);
// Indexes, in document order, of the elements a CSS selector matches and of those whose inline style has the value.
const matching = (page, sel) => page.evaluate((sel) => [...window.__logic.mockRoot.querySelectorAll('*')].flatMap((e, i) => (e.matches(sel) ? [i] : [])), sel);
const painted = (page, prop, value) => page.evaluate(({ prop, value }) => [...window.__logic.mockRoot.querySelectorAll('*')].flatMap((e, i) => (e.style[prop] === value ? [i] : [])), { prop, value });
// The elements the written selector of the first change matches, and its specificity against the block's selector.
const written = (page) => page.evaluate(() => {
  const l = window.__logic, c = l.state.changes[0], sel = l.patchSel(c), wrapped = l.mockRoot.style.minHeight === '100%';
  const rule = LayersCore.parseSheet('', sel + '{}', 0, { soloRoot: !wrapped })[0];
  return { sel, spec: rule.spec, nodes: [...l.mockRoot.querySelectorAll('*')].flatMap((e, i) => (e.matches(rule.match) ? [i] : [])) };
});
const lineOf = (page, c) => page.evaluate(({ file, ord }) => window.__logic.origin.block(file, ord).line, { file: c.src.split('|')[0], ord: c.ord });

test('Origin_PropertyFromAnotherRule_ChangePointsAtIt', async ({ page }) => {
  await student(page);
  await edit(page, '.mth span', 'backgroundColor', 'rgb(1, 2, 3)', 'all');
  const [bg, size] = await edit(page, '.mth span', 'fontSize', '9px', 'all');
  expect(bg.src).toBe('style.css|main .subjects > div.mth span|231');
  expect(await lineOf(page, bg)).toBe(231);
  expect(size.src).toBe('style.css|main .subjects > div span|224');
  expect(await lineOf(page, size)).toBe(224);
});

test('Origin_SelectorList_PreviewReachesTheWholeBlock', async ({ page }) => {
  await student(page);
  await edit(page, '.mth span', 'backgroundColor', 'rgb(1, 2, 3)', 'all');
  const expected = await matching(page, 'main .subjects > div.mth span, main .subjects > div.cg span');
  expect(expected).toHaveLength(2);
  expect(await painted(page, 'backgroundColor', 'rgb(1, 2, 3)')).toEqual(expected);
});

test('Origin_AllEqual_SkipsNodesAnotherRuleWins', async ({ page }) => {
  await student(page);
  await edit(page, '.eg span', 'backgroundColor', 'rgb(1, 2, 3)', 'all');
  const expected = await matching(page, 'main .subjects > div span:not(.mth *, .cg *, .cs *)');
  expect(expected.length).toBeGreaterThan(1);
  expect(await painted(page, 'backgroundColor', 'rgb(1, 2, 3)')).toEqual(expected);
});

test('Origin_AskThenAll_SameGroupAsTheQuestion', async ({ page }) => {
  await student(page);
  await edit(page, '.eg', 'borderRadius', '5px', 'ask');
  const asked = await page.evaluate(() => window.__logic.state.pending);
  expect(asked).toMatchObject({ count: (await matching(page, 'main .subjects > div')).length, selector: 'main .subjects > div' });
  const [c] = await decide(page, true);
  expect(c.ids).toHaveLength(asked.count);
  expect(c.scope).toBe('all');
});

test('Origin_AskThenOne_WritesOneNode', async ({ page }) => {
  await student(page);
  await edit(page, '.eg', 'borderRadius', '5px', 'ask');
  await decide(page, false);
  const eg = await matching(page, 'main .subjects > .eg');
  expect(eg).toHaveLength(1);
  expect(await painted(page, 'borderRadius', '5px')).toEqual(eg);
  const w = await written(page);
  expect(w.nodes).toEqual(eg);
  expect(w.spec[1] * 100 + w.spec[2], w.sel).toBeGreaterThanOrEqual(102); // main .subjects > div is (0,1,2)
});

test('Origin_ForgivingIsList_StaysValid', async ({ page }) => {
  await project(page, { body: '<p class="a">a</p><p>b</p>', css: ':is(.a, :-moz-x) { color: rgb(1, 2, 3) }\np { color: rgb(4, 5, 6) }' });
  expect(await page.evaluate(() => getComputedStyle(window.__logic.mockRoot.querySelector('.a')).color)).toBe('rgb(1, 2, 3)');
  const [c] = await edit(page, '.a', 'color', 'red', 'one');
  expect(c).toMatchObject({ src: 'style.css|:is(.a, :-moz-x)|1', ord: 0 });
});

const LAYERED = { body: '<p class="a">a</p><p class="a">b</p>', css: '@layer x { .a { color: red !important } }' };

test('Origin_OnlyThisAgainstLayeredImportant_IsRefused', async ({ page }) => {
  await project(page, LAYERED);
  expect(await edit(page, '.a', 'color', 'blue', 'one')).toEqual([]);
  expect(await painted(page, 'color', 'blue')).toEqual([]);
  await expect(page.getByText(/!important dentro de uma @layer/)).toBeVisible();
});

test('Origin_AskThenOneAgainstLayeredImportant_DropsTheChange', async ({ page }) => {
  await project(page, LAYERED);
  expect(await edit(page, '.a', 'color', 'blue', 'ask')).toHaveLength(1);
  expect(await decide(page, false)).toEqual([]);
  expect(await painted(page, 'color', 'blue')).toEqual([]);
  await expect(page.getByText(/!important dentro de uma @layer/)).toBeVisible();
});

test('Origin_UniversalWinner_WritesTheOwnRule', async ({ page }) => {
  await student(page);
  const [c] = await edit(page, '.eg', 'textDecorationLine', 'underline', 'all');
  expect(c.src).toBe('style.css|main .subjects > div|213');
});

test('Origin_NoOwnRule_CreatesRuleForThatNodeOnly', async ({ page }) => {
  const css = '* { margin: 0 }\n.box { color: red }\n';
  await project(page, { body: '<section class="box"><i>x</i><i>y</i></section><p>b</p>', css });
  const [c] = await edit(page, 'i + i', 'color', 'blue', 'all');
  expect(c).toMatchObject({ ord: null, scope: 'one', conds: [], important: false, scopedSel: 'body > section:nth-of-type(1) > i:nth-of-type(2)' });
  const second = await matching(page, 'i + i');
  expect(await painted(page, 'color', 'blue')).toEqual(second);
  expect((await written(page)).nodes).toEqual(second);
  // the ancestor's rule stays as it is, the new one goes after it
  expect(await page.evaluate((css) => window.__logic.patched(css, window.__logic.state.changes), css)).toBe(css + '\n' + c.scopedSel + ' {\n  color: blue;\n}\n');
});

test('Origin_NoOwnRuleAndNoSheet_IsRefused', async ({ page }) => {
  await project(page, { body: '<p>a</p><p>b</p>', css: '', man: { styles: [] } });
  expect(await edit(page, 'p', 'color', 'blue', 'one')).toEqual([]);
  await expect(page.getByText(/nenhuma folha \.css/)).toBeVisible();
});

test('Origin_InlineAuthored_StaysOutOfTheGroup', async ({ page }) => {
  await project(page, { body: '<p class="k" style="margin-top: 3px">a</p><p class="k">b</p><p class="k">c</p>', css: '.k { color: red }' });
  const [c] = await edit(page, '.k + .k', 'margin', '7px', 'all');
  expect(c.ids).toHaveLength(2);
  expect(await painted(page, 'marginLeft', '7px')).toEqual(await matching(page, '.k:not([style*="3px"])'));
  // a second edit after the preview counts the same nodes: the preview is not the author's style
  expect(await page.evaluate(() => window.__logic.changeGroup(window.__logic.state.changes[0]).length)).toBe(2);
});

test('Origin_AuthoredMock_KeepsTodaysGrouping', async ({ page }) => {
  const base = JSON.parse(fs.readFileSync(new URL('./data/origin-develop.json', import.meta.url), 'utf8')).traval; // id -> [name, src, group size on develop]
  await page.goto('/?layers=fixtures/traval/');
  await readNodes(page);
  await act(page);
  await expect.poll(() => page.evaluate(() => window.__logic.state.nodes.length)).toBe(Object.keys(base).length);
  const sizes = await page.evaluate(() => Object.fromEntries(window.__logic.state.nodes.map((n) => [n.id, window.__logic.defaultGroup(n.id).length])));
  expect(sizes).toEqual(Object.fromEntries(Object.entries(base).map(([id, v]) => [id, v[2]])));
});

test('Origin_CodePanel_EachPropertyGoesToItsRule', async ({ page }) => {
  await student(page);
  const changes = await page.evaluate(async () => {
    const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
    await commit({ scope: 'all', selId: l.state.nodes.find((n) => l.els[n.id] === l.mockRoot.querySelector('.mth span')).id });
    l.renderVals().pcSet({ target: { value: 'x {\n  background-color: rgb(1, 2, 3);\n  font-size: 9px;\n}' } });
    await commit({});
    l.renderVals().pcApply();
    await commit({});
    return l.state.changes;
  });
  expect(changes.map((c) => [c.prop, c.src.split('|')[1], c.ids.length])).toEqual([
    ['backgroundColor', 'main .subjects > div.mth span', (await matching(page, 'main .subjects > div:is(.mth, .cg) span')).length],
    ['fontSize', 'main .subjects > div span', (await matching(page, 'main .subjects > div span')).length],
  ]);
  expect(changes[0].ord).not.toBe(changes[1].ord);
});

test('Origin_ElementsTab_KeepsTheShownRuleAndPreviewsWhereItWins', async ({ page }) => {
  await project(page, { body: '<b class="k">a</b><b class="k">b</b><b class="k w">c</b>', css: '.k { color: red }\n.k.w { color: blue }' });
  const [c] = await page.evaluate(async () => {
    const l = window.__logic, id = l.state.nodes.find((n) => n.src === 'style.css|.k|1').id;
    l.applyCodeText({ key: 'style.css|.k', file: 'style.css', selector: '.k', line: '1', src: 'style.css|.k|1', ids: [id], name: 'k' }, '.k { color: green; margin: 1px }', '.k { color: red }');
    await new Promise((r) => l.setState({}, r));
    return l.state.changes;
  });
  expect(c).toMatchObject({ prop: 'color', src: 'style.css|.k|1', ord: 0, scope: 'all' });
  expect(await painted(page, 'color', 'green')).toEqual(await matching(page, '.k:not(.w)'));
  expect(await painted(page, 'marginTop', '1px')).toEqual(await matching(page, '.k'));
});

test('Origin_OnlyThis_RepeatsConditionsAndImportance', async ({ page }) => {
  await project(page, { body: '<p class="k">a</p><p class="k">b</p>', css: '@media (min-width: 1px) { .k { color: red !important } }' });
  const [c] = await edit(page, '.k', 'color', 'blue', 'one');
  expect(c).toMatchObject({ ord: 0, conds: [{ kind: 'media', text: '(min-width: 1px)' }], important: true });
  expect((await written(page)).nodes).toEqual([0]);
});

test('Origin_OnlyThis_StrongerThanAnIdRule', async ({ page }) => {
  await project(page, { body: '<div id="app"><p>a</p><p>b</p></div>', css: '#app p { color: red }' });
  const [c] = await edit(page, 'p + p', 'color', 'blue', 'one');
  expect(c.scopedSel).toBe('body > div > p:nth-of-type(2):is(#app p)');
  expect((await written(page)).nodes).toEqual([1]);
});

test('Origin_MediaQueryFlips_RuleFollowsTheWindow', async ({ page }) => {
  await project(page, { body: '<p class="k">a</p><p>b</p>', css: '.k { color: red }\n@media (max-width: 1000px) { p.k { color: blue } }' });
  const src = () => page.evaluate(() => window.__logic.state.nodes.find((n) => n.tag === 'p').src);
  expect(await src()).toBe('style.css|.k|1');
  await page.setViewportSize({ width: 900, height: 700 });
  await expect.poll(src).toBe('style.css|p.k|2');
  expect((await edit(page, '.k', 'color', 'green', 'one'))[0].ord).toBe(1);
});

test('Origin_Render_TestsNoSelector', async ({ page }) => {
  await student(page);
  await edit(page, '.eg', 'borderRadius', '5px', 'all');
  const calls = await page.evaluate(async () => {
    const l = window.__logic; l.refreshHits(); // as after an @media flip: nothing remembered but the hits
    const names = ['matches', 'closest'], own = names.map((k) => Element.prototype[k]); let n = 0;
    names.forEach((k, i) => { Element.prototype[k] = function (...a) { if (l.mockRoot.contains(this)) n++; return own[i].apply(this, a); }; });
    l.renderVals();
    names.forEach((k, i) => { Element.prototype[k] = own[i]; });
    return n;
  });
  expect(calls).toBe(0);
});

for (const fixture of ['student-dashboard', 'plain-admin', 'axai', 'traval']) { // traval has only authored links
  test(`Origin_OnlyThis_SelectorMatchesOneNode_${fixture}`, async ({ page }) => {
    await page.goto(`/?layers=fixtures/${fixture}/`);
    await readNodes(page);
    await act(page);
    const { tried, wrong, links, refusedLinks } = await page.evaluate(async () => {
      const l = window.__logic, wrong = [], refusedLinks = []; let tried = 0, links = 0;
      // the author's page, not the stage: there '&', 'body' and stripped siblings mean what they mean on disk
      const doc = new DOMParser().parseFromString(await l.readText(l.state.project.layouts?.[0]?.mock || l.state.project.man.mock), 'text/html');
      const GONE = 'script, link, iframe, object, embed, base, meta, noscript, template, style';
      const authored = [...doc.body.querySelectorAll('*')].filter((e) => !e.closest(GONE)), stage = [...(l.soloRoot ? [l.mockRoot] : []), ...l.mockRoot.querySelectorAll('*')];
      if (authored.length !== stage.length) throw new Error(`${authored.length} authored, ${stage.length} on the stage`);
      for (const { id } of l.state.nodes) {
        const target = l.targetOf(id, 'color');
        if (!target.hit && !target.newSel) { // an authored link: its selector names a source file, so only the restore check applies
          links++; const own = l.soloSelector(id, target).newSel;
          if (own !== null && !LayersCore.validPendingChange({ key: id, id, prop: 'color', to: 'red', ids: [id], fromInline: {}, scopedSel: own })) refusedLinks.push([id, own]);
          continue;
        }
        tried++;
        const sel = l.soloSelector(id, target).newSel, found = doc.querySelectorAll(sel);
        // S12.1: a saved session keeps the selector; a refused one would drop every stored change of the layout
        if (!LayersCore.validPendingChange({ key: id, id, prop: 'color', to: 'red', ids: [id], fromInline: {}, scopedSel: sel })) wrong.push([id, sel, 'refused on restore']);
        const el = l.els[id] === l.mockRoot && !l.soloRoot ? doc.body : authored[stage.indexOf(l.els[id])];
        if (found.length !== 1 || found[0] !== el) wrong.push([id, sel, found.length]);
      }
      return { tried, wrong, links, refusedLinks };
    });
    expect(tried + links).toBeGreaterThan(0);
    expect(refusedLinks).toEqual([]);
    expect(wrong).toEqual([]);
  });
}

// ---- Fix round 1
// The ids a selector matches on the author's page, as a rule on disk would.
const onPage = (page, body, sel) => page.evaluate(({ body, sel }) => [...new DOMParser().parseFromString(`<!doctype html><html><body>${body}</body></html>`, 'text/html').querySelectorAll(sel)].map((e) => e.id || e.localName), { body, sel });
const patchSel = (page) => page.evaluate(() => window.__logic.patchSel(window.__logic.state.changes[0]));
// Calls a method of the app and waits for the commit; returns the changes left.
const call = (page, fn, arg) => page.evaluate(async ({ fn, arg }) => { const l = window.__logic; new Function('l', 'arg', fn)(l, arg); await new Promise((r) => l.setState({}, r)); return l.state.changes; }, { fn, arg });
const style = (page, id, prop) => page.evaluate(({ id, prop }) => window.__logic.mockRoot.querySelector('#' + id).style[prop], { id, prop });

test('Origin_OnlyThisThenWindowWidens_StillWritesTheOneNodeRule', async ({ page }) => {
  await project(page, { body: '<div class="w"><p class="k">a</p><p class="k">b</p></div><p>c</p>', css: '.w{top:0} @media (max-width:1000px){.k{color:blue}} .k{background:gold}' });
  const ord = () => page.evaluate(() => { const l = window.__logic; return l.targetOf(l.state.nodes.find((n) => l.els[n.id].className === 'k').id, 'color').ord; });
  await page.setViewportSize({ width: 900, height: 700 });
  await expect.poll(ord).toBe(1);
  await edit(page, '.k', 'color', 'green', 'one');
  expect(await patchSel(page)).toBe('.w > .k:nth-child(1)');
  await page.setViewportSize({ width: 1280, height: 700 });
  await expect.poll(ord).toBe(2);
  expect(await patchSel(page)).toBe('.w > .k:nth-child(1)');
});

test('Origin_CodePanelAll_ChangeBelongsToTheSelectedNode', async ({ page }) => {
  await project(page, { body: '<p id="a" class="k">a</p><p id="b" class="k">b</p>', css: '.k{color:red}' });
  await edit(page, '#a', 'color', 'green', 'one');
  const changes = await page.evaluate(async () => {
    const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
    await commit({ scope: 'all', selId: l.state.nodes.find((n) => l.els[n.id].id === 'b').id });
    l.renderVals().pcSet({ target: { value: '.k {\n  color: blue;\n}' } });
    await commit({});
    l.renderVals().pcApply();
    await commit({});
    return l.state.changes;
  });
  expect(new Set(changes.map((c) => c.key)).size).toBe(2);
  expect(await call(page, "l.revert(l.state.changes.find((c) => c.to === 'blue'))")).toMatchObject([{ to: 'green' }]);
  expect([await style(page, 'a', 'color'), await style(page, 'b', 'color')]).toEqual(['green', '']);
});

test('Origin_OnlyThisOnANestedRule_WritesALiveSelector', async ({ page }) => {
  const body = '<div class="nav"><a id="a" class="lk on">a</a><a id="b" class="lk on">b</a></div><p>c</p>';
  await project(page, { body, css: '.nav{top:0} .lk{color:red; &.on{background-color:gold}}' });
  const [c] = await edit(page, '#a', 'backgroundColor', 'blue', 'one');
  expect(await onPage(page, body, c.scopedSel), c.scopedSel).toEqual(['a']);
});

test('Origin_SingleChildRoot_BodyRuleIsNotItsOwn', async ({ page }) => {
  const body = '<div id="r"><p>a</p><p>b</p></div>';
  await project(page, { body, css: 'body, p {margin:0}' });
  const [c] = await page.evaluate(async () => { const l = window.__logic; await new Promise((r) => l.setState({ scope: 'one', selId: '0' }, r)); l.applyEdit('margin', '7px'); await new Promise((r) => l.setState({}, r)); return l.state.changes; });
  expect(await onPage(page, body, await patchSel(page)), c.scopedSel).toEqual(['r']);
});

for (const [name, css, src] of [
  ['BodyRule', 'body{background-color:white} .shell{padding:4px}', 'style.css|.shell|1'],
  ['RootAndHtmlRules', '.shell{padding:4px} :root{background-color:white} html{background-color:white} html > body.x{background-color:white} :is(html, body){background-color:white}', 'style.css|.shell|1'],
  ['ListWithTheRoot', '.shell{padding:4px} body, .shell{background-color:white}', 'style.css|.shell|1'],
]) {
  test(`Origin_SingleChildRoot_${name}_WritesTheRootsOwnRule`, async ({ page }) => {
    await project(page, { body: '<div class="shell"><p>a</p></div>', css });
    const [target, c] = await page.evaluate(async () => { const l = window.__logic; await new Promise((r) => l.setState({ scope: 'all', selId: '0' }, r)); l.applyEdit('backgroundColor', 'gold'); await new Promise((r) => l.setState({}, r)); return [l.origin.block('style.css', l.state.changes[0].ord).sels.map((s) => s.selector), l.state.changes[0]]; });
    expect(c.src).toBe(src);
    expect(target).toEqual(name === 'ListWithTheRoot' ? ['body', '.shell'] : ['.shell']);
  });
}

test('Origin_WrapperRoot_KeepsTheBodyRule', async ({ page }) => {
  await project(page, { body: '<p>a</p><p>b</p>', css: 'body{background-color:white}' });
  expect(await page.evaluate(() => window.__logic.targetOf('0', 'backgroundColor').src)).toBe('style.css|body|1');
});

test('Origin_ScopeRow_ShowsWhenAnyOwnRuleIsShared', async ({ page }) => {
  await student(page);
  const row = (id) => page.evaluate(async (id) => {
    const l = window.__logic; let probes = 0; l.multiLayout = () => true; l.wantProbe = () => { probes++; };
    await new Promise((r) => l.setState({ scope: 'all' }, r)); l.select(id); await new Promise((r) => l.setState({}, r));
    delete l.multiLayout; delete l.wantProbe; const v = l.renderVals();
    return { hasSibs: v.hasSibs, labels: v.scopeOpts.map((o) => o.label), probes, group: l.defaultGroup(id).length };
  }, id);
  expect(await row('0.1.1.2.0.1')).toEqual({ hasSibs: true, labels: ['Perguntar', 'Só este', 'Todos iguais'], probes: 1, group: 1 });
  await expect(page.getByText('Todos iguais', { exact: true })).toBeVisible();
  await page.evaluate(() => window.__logic.applyEdit('fontSize', '9px'));
  expect((await painted(page, 'fontSize', '9px')).length).toBeGreaterThan(1);
});

test('Origin_ScopeRow_HiddenWhenOnlyUniversalRulesAreShared', async ({ page }) => {
  await project(page, { body: '<p class="one">a</p><i>b</i>', css: '* { margin: 0 } .one { color: red }' });
  expect(await page.evaluate(async () => { const l = window.__logic; await new Promise((r) => l.setState({ selId: '0.0' }, r)); return l.renderVals().hasSibs; })).toBe(false);
});

test('Origin_FullPath_IgnoresTheTagsTheLoaderStrips', async ({ page }) => {
  const body = '<noscript>x</noscript><p id="p1">1</p><script>0</script><p id="p2">2</p><div><script>0</script><i id="i1">a</i><noscript>x</noscript><b id="b1">b</b><i id="i2">c</i></div>';
  await project(page, { body, css: '*{margin:0}' });
  for (const id of ['p1', 'p2', 'i1', 'b1', 'i2']) {
    const changes = await edit(page, '#' + id, 'margin', '7px', 'one'), sel = changes[changes.length - 1].scopedSel;
    expect(await onPage(page, body, sel), sel).toEqual([id]);
  }
});

test('Origin_FullPathWithTheWinner_IgnoresTheTagsTheLoaderStrips', async ({ page }) => {
  const body = '<div><noscript>x</noscript><p id="p1" class="x">1</p><p id="p2" class="x">2</p></div><p>3</p>';
  await project(page, { body, css: '#none, div .x{margin:0}' });
  const sel = await page.evaluate(() => { const l = window.__logic; l.scopedSelector = () => null; const id = l.state.nodes.find((n) => l.els[n.id].id === 'p2').id; const s = l.soloSelector(id, l.targetOf(id, 'margin')).newSel; delete l.scopedSelector; return s; });
  expect(sel).toBe('body > div:nth-of-type(1) > p:nth-of-type(2):is(div .x)');
  expect(await onPage(page, body, sel)).toEqual(['p2']);
});

// The scan stops at <svg>, so its children have no node: the path builder is asked directly.
test('Origin_FullPathInSvg_KeepsTheCaseOfTheNames', async ({ page }) => {
  const body = '<p>a</p><svg width="9" height="9"><style>a{}</style><linearGradient id="g1"></linearGradient><script>0</script><clipPath id="c1"></clipPath><linearGradient id="g2"></linearGradient></svg>';
  await project(page, { body, css: '*{margin:0}' });
  const sels = await page.evaluate(() => { const l = window.__logic; return ['g1', 'c1', 'g2'].map((id) => { l.els.probe = l.mockRoot.querySelector('#' + id); const s = l.soloSelector('probe', { src: '', hit: null, newSel: null, winner: null, important: false }).newSel; delete l.els.probe; return s; }); });
  expect(await Promise.all(sels.map((s) => onPage(page, body, s))), sels.join(' ; ')).toEqual([['g1'], ['c1'], ['g2']]);
});

// ---- Fix round 2: overlapping changes. After every step each change has its own key and the author's inline
// values, and each node's inline style is the author's with the changes that cover it applied, the one that wins in the file last
// (final review F2; it was the last of the list). The file has the last word, except where the author's style="" beats every sheet.
async function honest(page, body, prop, step) {
  const wrong = await page.evaluate(({ body, prop }) => {
    const l = window.__logic, css = prop.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), wrong = [];
    const doc = new DOMParser().parseFromString(`<body>${body}</body>`, 'text/html'), want = document.createElement('i').style;
    const read = (style) => style[prop] + (style.getPropertyPriority(css) ? ' !important' : '');
    const all = (style) => [...style].map((p) => `${p}:${style.getPropertyValue(p)} ${style.getPropertyPriority(p)}`).sort().join('; ');
    const keys = l.state.changes.map((c) => c.key);
    if (new Set(keys).size !== keys.length) wrong.push('keys ' + keys.join(' '));
    for (const [id, el] of Object.entries(l.els)) {
      if (!el.id) continue;
      const author = read(doc.getElementById(el.id).style), over = l.state.changes.filter((c) => c.prop === prop && c.ids.includes(id));
      want.cssText = doc.getElementById(el.id).style.cssText;
      l.fileOrder(l.state.changes)(id, l.state.changes.filter((c) => c.ids.includes(id))).forEach((c) => { want[c.prop] = c.to; });
      if (all(want) !== all(el.style)) wrong.push(`${el.id} shows '${all(el.style)}', the changes give '${all(want)}'`);
      over.forEach((c) => { if ((c.fromInline[id] || '') !== author) wrong.push(`${c.key} keeps '${c.fromInline[id]}' for ${el.id}, author '${author}'`); });
    }
    return wrong;
  }, { body, prop });
  expect(wrong, step).toEqual([]);
  if (!body.includes('style=')) await sameAsFile(page, body, step);
}
const shown = (page, ids, prop) => page.evaluate(({ ids, prop }) => ids.map((id) => window.__logic.mockRoot.querySelector('#' + id).style[prop]), { ids, prop });
const revertTo = (page, to) => call(page, 'l.revert(l.state.changes.find((c) => c.to === arg))', to);
async function panelAll(page, sel, css, scope = 'all') {
  await page.evaluate(async ({ sel, css, scope }) => {
    const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
    await commit({ scope, selId: l.state.nodes.find((n) => l.els[n.id] === l.mockRoot.querySelector(sel)).id });
    l.renderVals().pcSet({ target: { value: `x {\n  ${css};\n}` } });
    await commit({});
    l.renderVals().pcApply();
    await commit({});
  }, { sel, css, scope });
}

const [V1, V2, V3] = ['rgb(1, 1, 1)', 'rgb(2, 2, 2)', 'rgb(3, 3, 3)'];
const CARDS = '.a{background-color:red} .card.b{color:blue}', KS = '.k{color:red}';
const cards = (x = '', y = '') => `<p id="x" class="a card b"${x}>x</p><p id="y" class="a"${y}>y</p><p id="c" class="card b">c</p>`;
const ks = (a) => `<p id="a" class="k" style="${a}">a</p><p id="b" class="k">b</p><p>z</p>`;
const KI = '<p id="a" class="k">a</p><p id="b" class="k">b</p><i id="i">i</i>', KICSS = '.k{background-color:red;margin:0} i{color:red}';
const HARD = ' style="background-color: pink !important"';
// steps: [selector, value, scope, property when not the sequence's]; 'panel' = the code panel in "Todos iguais", 'ask' = answered "all"
const ASK = ['#c', V3, 'ask'];
const SEQUENCES = [
  ['YOneXAll', cards(), CARDS, 'backgroundColor', [['#y', V1, 'one'], ['#x', V2, 'all'], ASK]],
  ['YOneXAll_AuthorImportantOnY', cards('', HARD), CARDS, 'backgroundColor', [['#y', V1, 'one'], ['#x', V2, 'all'], ASK]],
  ['XOneYAll', cards(), CARDS, 'backgroundColor', [['#x', V1, 'one'], ['#y', V2, 'all'], ASK]],
  ['XOneYAll_AuthorImportantOnX', cards(HARD), CARDS, 'backgroundColor', [['#x', V1, 'one'], ['#y', V2, 'all'], ASK]],
  ['XAll', cards(), CARDS, 'backgroundColor', [['#x', V1, 'all'], ASK]],
  ['PanelOnTheSameNode', ks(''), KS, 'color', [['#b', V1, 'one'], ['#b', V2, 'panel']]],
  ['PanelOnTheOtherNode', ks('color: pink'), KS, 'color', [['#a', V1, 'one'], ['#b', V2, 'panel']]],
  ['PanelOnTheSameNode_AuthorImportant', ks('color: pink !important'), KS, 'color', [['#a', V1, 'one'], ['#a', V2, 'panel']]],
  ['TwoAll', ks('color: pink'), KS, 'color', [['#b', V1, 'all'], ['#a', V2, 'all']]],
  ['EditedAgainUnderAnother', KI, KICSS, 'backgroundColor', [['#a', V1, 'one'], ['#b', V2, 'all'], ['#a', V3, 'one'], ['#i', V1, 'one', 'color']]],
  ['SameValueAgainUnderAnother', KI, KICSS.replace('margin:0', 'left:0'), 'marginTop', [['#a', '1px', 'all'], ['#b', '2px', 'all', 'margin'], ['#a', '1px', 'all'], ['#i', V1, 'one', 'color']]], // one block: the last written shows
  ['SideShorthandSide', KI, KICSS, 'marginTop', [['#a', '1px', 'one'], ['#a', '2px', 'one', 'margin'], ['#a', '3px', 'one'], ['#i', V1, 'one', 'color']]],
  ['PanelAgainUnderAnother', KI, KICSS, 'marginTop', [['#b', '1px', 'panel'], ['#a', '2px', 'one', 'margin'], ['#b', '3px', 'panel'], ['#i', V1, 'one', 'color']]],
  ['PanelReusesAChangeWithMoreNodes', ks('').replace('id="b" class="k"', 'id="b" class="k" style="background-color: pink"'), '.k{background-color:red}', 'backgroundColor', [['#b', V1, 'all'], ['#a', V2, 'panel']]],
  ['EditReusesAChangeWithMoreNodes', ks('').replace('id="b" class="k"', 'id="b" class="k" style="background-color: pink"'), '.k{background-color:red}', 'backgroundColor', [['#b', V1, 'all'], ['#a', V2, 'all']]],
  ['TwoAll_AuthorImportant', ks('color: pink !important'), KS, 'color', [['#b', V1, 'all'], ['#a', V2, 'all']]],
];
for (const [name, body, css, prop, steps] of SEQUENCES) {
  test(`Origin_Overlap_${name}_EveryNodeIsCoveredOrTheAuthors`, async ({ page }) => {
    await project(page, { body, css });
    const kebab = prop.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), check = (step) => honest(page, body, prop, step), states = [];
    for (const [sel, value, scope, other] of steps) {
      if (scope === 'panel') await panelAll(page, sel, `${kebab}: ${value}`); else await edit(page, sel, other || prop, value, scope);
      if (scope === 'ask') await decide(page, true);
      await check(`${sel} ${scope}`);
      states.push(await shown(page, ['x', 'y', 'c', 'a', 'b'].filter((id) => body.includes(`id="${id}"`)), prop));
    }
    const ids = ['x', 'y', 'c', 'a', 'b'].filter((id) => body.includes(`id="${id}"`)), n = await page.evaluate(() => window.__logic.state.changes.length);
    expect(n).toBeGreaterThan(0);
    for (let i = steps.length - 1; i >= 0; i--) { await call(page, 'l.undo()'); await check(`undo to ${i}`); if (i) expect(await shown(page, ids, prop), `undo to ${i}`).toEqual(states[i - 1]); }
    expect(await page.evaluate(() => window.__logic.state.changes)).toEqual([]);
    for (let i = 0; i < steps.length; i++) { await call(page, 'l.redo()'); await check(`redo ${i}`); expect(await shown(page, ids, prop), `redo ${i}`).toEqual(states[i]); }
    for (let first = 0; first < n; first++) { // each change goes first once, then the rest; undo brings all back
      for (let left = n; left > 0; left--) {
        expect(await call(page, 'l.revert(l.state.changes[Math.min(arg, l.state.changes.length - 1)])', first)).toHaveLength(left - 1);
        await check(`revert from ${first}, ${left - 1} left`);
      }
      for (let left = n; left > 0; left--) { await call(page, 'l.undo()'); await check(`undo of a revert from ${first}`); }
      expect(await shown(page, ids, prop)).toEqual(states[states.length - 1]);
    }
    await page.evaluate(() => window.__logic.renderVals().cancelAll());
    await check('cancel all');
  });
}

test('Origin_Overlap_XAll_RevertOfTheAnswerShowsTheOtherChange', async ({ page }) => {
  await project(page, { body: cards(), css: CARDS });
  await edit(page, '#x', 'backgroundColor', V1, 'all');
  await edit(page, '#c', 'backgroundColor', V2, 'ask');
  const changes = await decide(page, true);
  expect(changes.map((c) => [c.to, c.ids.length])).toEqual([[V1, 2], [V2, 2]]); // the first change stays whole
  expect(await shown(page, ['x', 'y', 'c'], 'backgroundColor')).toEqual([V2, V1, V2]);
  await revertTo(page, V2);
  expect(await shown(page, ['x', 'y', 'c'], 'backgroundColor')).toEqual([V1, V1, '']);
});

test('Origin_Overlap_AskThenAll_AbsorbsAChangeOfItsOwnGroup', async ({ page }) => {
  const body = ks('');
  await project(page, { body, css: KS });
  await edit(page, '#a', 'color', V1, 'one');
  await edit(page, '#b', 'color', V2, 'ask');
  expect((await decide(page, true)).map((c) => [c.to, c.ids.length])).toEqual([[V2, 2]]);
  await honest(page, body, 'color', 'absorbed');
});

// ---- Fix round 4: the values each node must show after each step, then back and forth through the history.
const K3 = KI.replace('<i ', '<p id="c" class="k">c</p><i '), BG = 'backgroundColor';
async function history(page, states) {
  const check = async (i, step) => { await honest(page, K3, BG, step); expect(await shown(page, ['a', 'b', 'c'], BG), step).toEqual(states[i]); };
  await check(states.length - 1, 'last step');
  for (let i = states.length - 2; i >= 0; i--) { await call(page, 'l.undo()'); await check(i, `undo to ${i}`); }
  for (let i = 1; i < states.length; i++) { await call(page, 'l.redo()'); await check(i, `redo to ${i}`); }
}

for (const [scope, last] of [['all', [V2, V3, V3]], ['one', [V3, V1, V1]], ['ask', [V3, V1, V1]]]) {
  test(`Origin_Overlap_AllThenPanelOne_EditedInScope_${scope}`, async ({ page }) => {
    await project(page, { body: K3, css: KICSS });
    await edit(page, '#a', BG, V1, 'all');
    await panelAll(page, '#a', `background-color: ${V2}`, 'one');
    await honest(page, K3, BG, 'panel');
    expect(await shown(page, ['a', 'b', 'c'], BG)).toEqual([V2, V1, V1]);
    await edit(page, '#a', BG, V3, scope);
    await history(page, [['', '', ''], [V1, V1, V1], [V2, V1, V1], last]);
  });
}

for (const via of ['edit', 'panel']) {
  test(`Origin_Overlap_OpenQuestionThenAllBy_${via}_AnsweredAllShowsTheAnswer`, async ({ page }) => {
    await project(page, { body: K3, css: KICSS });
    await edit(page, '#a', BG, V1, 'ask');
    if (via === 'edit') await edit(page, '#b', BG, V2, 'all'); else await panelAll(page, '#b', `background-color: ${V2}`);
    await honest(page, K3, BG, 'question still open');
    expect((await decide(page, true)).map((c) => [c.to, c.ids.length])).toEqual([[V1, 3]]);
    await history(page, [['', '', ''], [V1, '', ''], [V1, V1, V1]]);
  });
}

for (const first of ['7px', '9px']) {
  test(`Origin_Overlap_ShorthandAndItsSide_Revert${first}First`, async ({ page }) => {
    const sides = async () => [...(await shown(page, ['a'], 'margin')), ...(await shown(page, ['a'], 'marginTop'))];
    await project(page, { body: '<p id="a" class="k">a</p><p>z</p>', css: '.k{margin:0}' });
    await edit(page, '#a', 'margin', '7px', 'one');
    await edit(page, '#a', 'marginTop', '9px', 'one');
    await revertTo(page, first);
    expect(await sides()).toEqual(first === '7px' ? ['', '9px'] : ['7px', '7px']);
    await call(page, 'l.revert(l.state.changes[0])');
    expect(await sides()).toEqual(['', '']);
  });
}

test('Origin_Rollback_ThenRevertOfALaterEdit_ShowsTheAuthors', async ({ page }) => {
  const body = ks('color: pink !important');
  await project(page, { body, css: KS });
  await edit(page, '#a', 'color', V1, 'one');
  await page.evaluate(async () => { // the entry approve() leaves in the history
    const l = window.__logic, dom = l.state.changes;
    await new Promise((r) => l.setState({ changes: [], history: [{ ts: 't', branch: 'b', changes: dom, dom, files: [], layoutId: l.curLayoutId() }] }, r)); l.resetUndo();
  });
  await edit(page, '#a', 'color', V2, 'one');
  await page.evaluate(async () => { const l = window.__logic; await l.rollback(l.state.history[0]); await new Promise((r) => l.setState({}, r)); });
  await honest(page, body, 'color', 'rollback');
  expect(await shown(page, ['a'], 'color')).toEqual([V2]);
  await call(page, 'l.undo()');
  await honest(page, body, 'color', 'undo');
  await call(page, 'l.redo()');
  await call(page, 'l.revert(l.state.changes[0])');
  await honest(page, body, 'color', 'revert');
});

test('Origin_StoredSessionWithADuplicateKey_RestoresBothChanges', async ({ page }) => {
  await page.addInitScript(() => { // an older session: one key for two changes, a preview kept as the original value
    if (!sessionStorage.getItem('__old')) return;
    sessionStorage.removeItem('__old');
    const all = JSON.parse(localStorage.getItem('layers/v1/pending'));
    const [one, both] = Object.values(all.byProject)[0].changes;
    both.key = one.key; both.fromInline[one.id] = one.to;
    localStorage.setItem('layers/v1/pending', JSON.stringify(all));
  });
  await student(page);
  await edit(page, '.eg', 'borderRadius', '5px', 'one');
  await edit(page, '.mth', 'borderRadius', '6px', 'all');
  await expect.poll(() => page.evaluate(() => { const p = JSON.parse(localStorage.getItem('layers/v1/pending')); return p ? Object.values(p.byProject)[0].changes.length : 0; })).toBe(2);
  await page.evaluate(() => sessionStorage.setItem('__old', '1'));
  await page.reload();
  await readNodes(page);
  await act(page);
  const keys = await page.evaluate(() => window.__logic.state.changes.map((c) => c.key));
  expect(keys).toHaveLength(2);
  expect(new Set(keys).size).toBe(2);
  const eg = await matching(page, '.eg');
  expect(await revertTo(page, '6px')).toMatchObject([{ to: '5px', key: keys[0] }]);
  expect(await painted(page, 'borderRadius', '6px')).toEqual([]);
  expect(await painted(page, 'borderRadius', '5px')).toEqual(eg);
  expect(await call(page, 'l.revert(l.state.changes[0])')).toEqual([]);
  expect(await painted(page, 'borderRadius', '5px')).toEqual([]);
});

test('Origin_Overlap_UndecidedEditExtendedUnderAnother_ShowsOnTop', async ({ page }) => {
  await project(page, { body: KI, css: KICSS });
  await edit(page, '#a', 'backgroundColor', V1, 'ask');
  await edit(page, '#b', 'backgroundColor', V2, 'one');
  const changes = await edit(page, '#a', 'backgroundColor', V3, 'all');
  expect(changes.map((c) => [c.to, c.ids.length])).toEqual([[V2, 1], [V3, 2]]);
  await honest(page, KI, 'backgroundColor', 'extended');
});

test('Origin_EditAgain_KeepsItsPlaceWhenNothingOverlaps', async ({ page }) => {
  await project(page, { body: KI, css: KICSS });
  await edit(page, '#a', 'color', V1, 'one');
  await edit(page, '#b', 'color', V2, 'one');
  await edit(page, '#b', 'fontSize', '9px', 'one');
  expect((await edit(page, '#a', 'color', V3, 'one')).map((c) => c.to)).toEqual([V3, V2, '9px']);
  // the same value again is no edit, even with a later change on the node: no move, no undo step
  const depth = await page.evaluate(() => window.__logic.undoS.length);
  expect((await edit(page, '#b', 'color', V2, 'one')).map((c) => c.to)).toEqual([V3, V2, '9px']);
  expect(await page.evaluate(() => window.__logic.undoS.length)).toBe(depth);
});

for (const [name, prop, from, to, between, order] of [
  ['UnrelatedPropertyOfTheNode_KeepsItsPlace', 'color', V1, V2, ['#a', 'fontSize', '9px', 'one'], [V2, '9px']],
  ['SameProperty_Moves', 'color', V1, V2, ['#b', 'color', V3, 'all'], [V3, V2]],
  ['SideUnderItsShorthand_Moves', 'marginTop', '1px', '3px', ['#a', 'margin', '2px', 'one'], ['2px', '3px']],
  ['ShorthandUnderItsSide_Moves', 'margin', '1px', '3px', ['#a', 'marginTop', '2px', 'one'], ['2px', '3px']],
]) {
  test(`Origin_EditAgain_${name}`, async ({ page }) => {
    await project(page, { body: KI, css: KICSS });
    await edit(page, '#a', prop, from, 'one');
    await edit(page, ...between);
    expect((await edit(page, '#a', prop, to, 'one')).map((c) => c.to)).toEqual(order);
    await honest(page, KI, prop, 'edited again');
  });
}

test('Origin_UndecidedAnsweredAll_KeepsItsPlaceWhenNothingOverlaps', async ({ page }) => {
  await project(page, { body: KI, css: KICSS });
  await edit(page, '#a', 'backgroundColor', V1, 'ask');
  await edit(page, '#i', 'color', V2, 'one');
  await decide(page, true);
  expect(await page.evaluate(() => window.__logic.state.changes.map((c) => [c.to, c.ids.length]))).toEqual([[V1, 2], [V2, 1]]);
});

test('Origin_TypingBurstUnderAnother_IsOneUndoStep', async ({ page }) => {
  await project(page, { body: KI, css: KICSS });
  await edit(page, '#a', 'backgroundColor', V1, 'one');
  const before = await edit(page, '#b', 'backgroundColor', V2, 'all');
  await page.evaluate(async () => { // three values in one go: no 600 ms gap whatever the machine
    const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
    await commit({ scope: 'one', selId: l.state.nodes.find((n) => l.els[n.id].id === 'a').id });
    for (const v of ['rgb(4, 4, 4)', 'rgb(5, 5, 5)', 'rgb(6, 6, 6)']) { l.applyEdit('backgroundColor', v); await commit({}); }
  });
  await honest(page, KI, 'backgroundColor', 'typed');
  expect(await shown(page, ['a', 'b'], 'backgroundColor')).toEqual(['rgb(6, 6, 6)', V2]);
  expect(await call(page, 'l.undo()')).toEqual(before);
  await honest(page, KI, 'backgroundColor', 'undo');
  await call(page, 'l.redo()');
  await honest(page, KI, 'backgroundColor', 'redo');
  expect(await shown(page, ['a', 'b'], 'backgroundColor')).toEqual(['rgb(6, 6, 6)', V2]);
});

// ---- Task 6: what reaches the disk. `.k` in three blocks: base, repeated (stronger selector, so a property nobody declares lands there first) and @media.
const DUP = '.k.k {\n  color: rgb(1, 1, 1);\n}\n.k {\n  margin-top: 1px;\n}\n.k {\n  padding-top: 1px;\n}\n@media (min-width: 1px) {\n  .k {\n    padding-left: 1px;\n  }\n}\n';
const MIN = '.k{color:rgb(1, 1, 1)}.k{margin-top:1px}@media (min-width: 1px){.k{padding-left:1px}}\n';
const THREE = '<p id="a" class="k">a</p><p id="b" class="k">b</p><p id="c" class="k">c</p>';
const dup = (page, css = DUP) => project(page, { body: THREE, css });
const disk = (page) => readDisk(page, 'style.css');
const settle = async (page) => { await expect.poll(() => page.evaluate(() => window.__logic.pendingReady)).toBe(true); await page.evaluate(() => new Promise((r) => window.__logic.setState({}, r))); };
// Salvar, draft and approve; `hand` rewrites the draft in between, as a person would.
async function approve(page, hand) {
  await page.evaluate(async () => { const l = window.__logic; l.openSave(); await new Promise((r) => l.setState({}, r)); await l.makeDraft(); await new Promise((r) => l.setState({}, r)); });
  if (hand) await page.evaluate(async (hand) => { const d = window.__proj, h = await d.getFileHandle('style.design-draft.css'), w = await h.createWritable(); await w.write(hand + await (await h.getFile()).text()); await w.close(); }, hand);
  await page.evaluate(async () => { const l = window.__logic; await l.approve(); await new Promise((r) => l.setState({ modal: null }, r)); });
  await settle(page);
}
const rollback = async (page) => { await page.evaluate(() => window.__logic.rollback(window.__logic.state.history[0])); await settle(page); };
const reloadProject = async (page) => {
  await page.evaluate(() => window.__logic.writeConfig()); // drains the pending entry
  const seq = await page.evaluate(() => window.__logic.loadSeq);
  await page.evaluate(() => window.__logic.doReload());
  await expect.poll(() => page.evaluate((seq) => window.__logic.loadedSeq > seq && window.__logic.state.nodes.length > 1, seq)).toBe(true);
  await page.evaluate(() => new Promise((r) => window.__logic.setState({}, r)));
};
const PROPS = ['color', 'marginTop', 'paddingTop', 'paddingLeft', 'opacity'];
const computed = (page) => page.evaluate((props) => [...window.__logic.mockRoot.querySelectorAll('*')].map((e) => props.map((p) => getComputedStyle(e)[p])), PROPS);
const stored = (page) => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('layers/v1/pending') || '{"byProject":{}}').byProject).flatMap((e) => e.changes));

test('Origin_ActiveMedia_WritesInsideTheBlock', async ({ page }) => {
  await dup(page);
  await edit(page, '#a', 'paddingLeft', '9px', 'all');
  await approve(page);
  expect(await disk(page)).toBe(DUP.replace('padding-left: 1px', 'padding-left: 9px'));
});

test('Origin_Minified_WritesTheWinningBlock', async ({ page }) => {
  await dup(page, MIN);
  await edit(page, '#a', 'marginTop', '9px', 'all');
  await approve(page);
  expect(await disk(page)).toBe(MIN.replace('margin-top:1px', 'margin-top: 9px'));
});

// A property nobody declares, approved into the first `.k` block that would win it, then one that another block wins.
const FIRST = DUP.replace('  color: rgb(1, 1, 1);\n', '  color: rgb(1, 1, 1);\n  opacity: 0.5;\n');
const SECOND = FIRST.replace('padding-top: 1px', 'padding-top: 9px');
async function approvedFirst(page) {
  await dup(page);
  await edit(page, '#a', 'opacity', '0.5', 'all');
  await approve(page);
  expect(await disk(page)).toBe(FIRST);
}

test('Origin_SecondEditAfterApprove_LandsInTheRightBlock', async ({ page }) => {
  await approvedFirst(page);
  const [c] = await edit(page, '#a', 'paddingTop', '9px', 'all');
  expect(c).toMatchObject({ src: 'style.css|.k|8', ord: 2 }); // the written line moved the block: the origin was read again
  await approve(page);
  expect(await disk(page)).toBe(SECOND);
});

test('Origin_SecondEditOfTheSameProperty_StartsFromTheApprovedValue', async ({ page }) => {
  await approvedFirst(page);
  const [c] = await edit(page, '#a', 'opacity', '0.25', 'all');
  expect(c).toMatchObject({ ord: 0, from: '0.5' });
  expect(Object.values(c.fromInline)).toEqual(['0.5', '0.5', '0.5']);
  expect(await call(page, 'l.undo()')).toEqual([]);
  expect(await style(page, 'a', 'opacity')).toBe('0.5');
});

test('Origin_RollbackThenEdit_LandsInTheRightBlock', async ({ page }) => {
  await approvedFirst(page);
  await rollback(page);
  expect(await disk(page)).toBe(DUP);
  const [c] = await edit(page, '#a', 'paddingTop', '9px', 'all');
  expect(c).toMatchObject({ src: 'style.css|.k|7', ord: 2 });
  await approve(page);
  expect(await disk(page)).toBe(DUP.replace('padding-top: 1px', 'padding-top: 9px'));
});

test('Origin_UndoAfterApprove_KeepsTheBlock', async ({ page }) => {
  await approvedFirst(page);
  await edit(page, '#a', 'paddingTop', '9px', 'all');
  expect(await call(page, 'l.undo()')).toEqual([]);
  expect((await call(page, 'l.redo()')).map((c) => c.ord)).toEqual([2]);
  await approve(page);
  expect(await disk(page)).toBe(SECOND);
});

test('Origin_PreviewEqualsFile', async ({ page }) => {
  await dup(page);
  const before = await computed(page);
  await edit(page, '#a', 'color', 'rgb(2, 2, 2)', 'all');
  await edit(page, '#b', 'paddingLeft', '9px', 'one');
  await edit(page, '#c', 'marginTop', '7px', 'all');
  const preview = await computed(page);
  expect(preview).not.toEqual(before);
  await approve(page);
  await reloadProject(page);
  expect(await page.evaluate(() => window.__logic.state.changes)).toEqual([]);
  expect(await computed(page)).toEqual(preview);
});

test('Origin_OnlyThisInMedia_KeepsTheCondition', async ({ page }) => {
  await dup(page);
  const [c] = await edit(page, '#b', 'paddingLeft', '9px', 'one');
  await approve(page);
  expect(await disk(page)).toBe(DUP + '\n@media (min-width: 1px) {\n  ' + c.scopedSel + ' {\n    padding-left: 9px;\n  }\n}\n');
});

for (const scope of ['one', 'ask']) {
  test(`Origin_OnlyThis_ReloadedFileChangesOneNode_${scope}`, async ({ page }) => {
    await dup(page);
    const before = await computed(page);
    await edit(page, '#b', 'marginTop', '9px', scope);
    if (scope === 'ask') await decide(page, false);
    const [c] = await page.evaluate(() => window.__logic.state.changes);
    await approve(page);
    expect(await disk(page)).toBe(DUP + '\n' + c.scopedSel + ' {\n  margin-top: 9px;\n}\n');
    await reloadProject(page);
    const after = await computed(page);
    expect(after.map((v) => v[1])).toEqual([before[0][1], '9px', before[2][1]]);
  });
}

test('Origin_OnlyThisFromOtherLayout_WritesOneNode', async ({ page }) => {
  const man = { layouts: [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'b', name: 'B', mock: 'b.html' }] };
  await project(page, { body: THREE, css: DUP, man, files: [['b.html', `<!doctype html><html><body>${THREE}</body></html>`]] });
  const to = async (id) => { const seq = await page.evaluate(() => window.__logic.loadSeq); await page.evaluate((id) => window.__logic.switchLayout(id), id); await expect.poll(() => page.evaluate((seq) => window.__logic.loadedSeq > seq && window.__logic.state.nodes.length > 1, seq)).toBe(true); await page.evaluate(() => new Promise((r) => window.__logic.setState({}, r))); };
  await to('b');
  const [c] = await edit(page, '#b', 'paddingLeft', '9px', 'one');
  await to('main');
  await page.evaluate(() => window.__logic.openSave());
  await expect.poll(() => page.evaluate(() => { const m = window.__logic.state.modal; return !!m && !m.loading; })).toBe(true);
  await page.evaluate(async () => { const l = window.__logic; await l.makeDraft(); await l.approve(); await new Promise((r) => l.setState({ modal: null }, r)); });
  await expect.poll(() => disk(page)).toBe(DUP + '\n@media (min-width: 1px) {\n  ' + c.scopedSel + ' {\n    padding-left: 9px;\n  }\n}\n');
  await to('b');
  expect((await computed(page)).map((v) => v[3])).toEqual(['1px', '9px', '1px']);
});

test('Pending_OnlyThisAndNoOwnRule_SurviveReload', async ({ page }) => {
  await project(page, { body: THREE + '<b id="d">d</b>', css: DUP });
  await edit(page, '#b', 'paddingLeft', '9px', 'one');
  const before = await edit(page, '#d', 'color', 'blue', 'all');
  expect(before.map((c) => c.scopedSel !== null)).toEqual([true, true]);
  await reloadProject(page);
  const pick = (list) => list.map((c) => [c.src, c.ord, c.scopedSel, c.conds, c.important, c.ids, c.to]);
  expect(pick(await page.evaluate(() => window.__logic.state.changes))).toEqual(pick(before));
  expect([await style(page, 'b', 'paddingLeft'), await style(page, 'd', 'color'), await style(page, 'a', 'paddingLeft')]).toEqual(['9px', 'blue', '']);
  await approve(page);
  expect(await disk(page)).toBe(DUP + '\n@media (min-width: 1px) {\n  ' + before[0].scopedSel + ' {\n    padding-left: 9px;\n  }\n}\n\n' + before[1].scopedSel + ' {\n  color: blue;\n}\n');
});

test('Origin_OnlyThisSingleBodyChild_SurvivesReload', async ({ page }) => {
  const body = '<div id="app"><p id="a">a</p><p id="b">b</p></div>', css = 'p {\n  color: rgb(1, 2, 3);\n}\n';
  await project(page, { body, css });
  const [c] = await edit(page, '#b', 'color', 'rgb(4, 5, 6)', 'one');
  const colors = () => page.evaluate(() => ['a', 'b'].map((id) => getComputedStyle(window.__logic.mockRoot.querySelector('#' + id)).color));
  const preview = await colors();
  await approve(page);
  const file = await disk(page);
  expect(file).toBe(css + '\n' + c.scopedSel + ' {\n  color: rgb(4, 5, 6);\n}\n');
  await reloadProject(page);
  expect(await colors()).toEqual(preview);
  const plain = await page.context().newPage();
  await plain.setContent(`<!doctype html><html><head><style>${file}</style></head><body>${body}</body></html>`);
  expect(await plain.evaluate(() => ['a', 'b'].map((id) => getComputedStyle(document.getElementById(id)).color))).toEqual(preview);
});

test('Origin_HandEditedDraft_RemapsBlocks', async ({ page }) => {
  await dup(page);
  await edit(page, '#a', 'marginTop', '9px', 'all');
  await approve(page, '.n {\n  top: 0;\n}\n');
  const written = '.n {\n  top: 0;\n}\n' + DUP.replace('margin-top: 1px', 'margin-top: 9px');
  expect(await disk(page)).toBe(written);
  const [c] = await edit(page, '#a', 'paddingTop', '8px', 'all');
  expect(c.ord).toBe(3);
  await approve(page);
  expect(await disk(page)).toBe(written.replace('padding-top: 1px', 'padding-top: 8px'));
});

test('Origin_RollbackOfCreatedRule_DropsItsSteps', async ({ page }) => {
  await dup(page);
  await edit(page, '#b', 'marginTop', '9px', 'one');
  await approve(page);
  const [c] = await edit(page, '#b', 'marginTop', '5px', 'one');
  expect(c.ord).toBe(4); // the rule just created
  await edit(page, '#a', 'color', 'blue', 'all');
  await call(page, 'l.undo()');
  await rollback(page);
  expect(await disk(page)).toBe(DUP);
  expect(await page.evaluate(() => window.__logic.state.changes)).toEqual([]);
  await expect(page.getByText(/1 ajuste\(s\) retirado\(s\) da prévia/)).toBeVisible();
  expect(await style(page, 'b', 'marginTop')).toBe('');
  expect(await page.evaluate(() => [...window.__logic.undoS, ...window.__logic.redoS].flatMap((s) => s.changes).filter((c) => c.ord === 4))).toEqual([]);
  await call(page, 'l.redo()');
  expect((await page.evaluate(() => window.__logic.state.changes)).filter((c) => c.ord === 4)).toEqual([]);
  await expect.poll(() => stored(page).then((l) => l.filter((c) => c.ord === 4))).toEqual([]);
});

test('Origin_MinifiedElementsTab_OneGroupPerBlock', async ({ page }) => {
  await project(page, { body: '<p class="k">a</p><section class="a"><p class="k">b</p></section>', css: '.k{color:red}.a{.k{color:blue}}' });
  await page.evaluate(() => window.__logic.renderVals().tabElems());
  await page.evaluate(async () => { const l = window.__logic, rows = () => l.renderVals().elemRows; rows().find((r) => r.nodeId === 'f:style.css').toggle({ stopPropagation() {} }); await new Promise((r) => l.setState({}, r)); });
  const rows = await page.evaluate(() => window.__logic.renderVals().elemRows.filter((r) => r.kind === 'REGRA' && r.name.startsWith('.k')).map((r) => [r.nodeId, r.countLabel]));
  expect(rows).toEqual([['r:style.css#0', '×1'], ['r:style.css#2', '×1']]);
});

test('Origin_StylesheetLinkedTwice_NumbersEachCopy', async ({ page }) => {
  await project(page, { body: THREE, css: DUP, man: { styles: ['style.css', 'style.css'] } });
  const [c] = await edit(page, '#a', 'marginTop', '9px', 'all');
  expect(c.ord).toBe(1);
  await approve(page);
  expect(await disk(page)).toBe(DUP.replace('margin-top: 1px', 'margin-top: 9px'));
});

test('Origin_OnlyThisInsideAContainerQuery_IsRefused', async ({ page }) => {
  await project(page, { body: '<p class="a" data-src="style.css|.a|1">a</p><p class="a">b</p>', css: '@container (min-width: 1px) { .a { color: red } }' });
  // the Elements tab writes to the rule on screen, here one a new rule cannot repeat (it would be written as '@other …')
  const out = await page.evaluate(() => { const l = window.__logic, id = l.state.nodes.find((n) => n.src === 'style.css|.a|1').id; return l.soloSelector(id, { hit: l.shownRule(l.els[id]).hit, winner: null }).refuse; });
  expect(out).toMatch(/condição que uma regra nova não repete/);
});

test('Origin_PanelAfterApproveAndRollback_StillReadsTheDeclaredProperties', async ({ page }) => {
  await dup(page);
  const declared = () => page.evaluate(() => { const l = window.__logic, id = l.state.selId; return ['color', 'marginTop', 'paddingTop'].map((p) => l.originOf(id, p)); });
  const read = () => expect.poll(() => page.evaluate(() => Object.keys(window.__logic.state.cssRules).length && Object.keys(window.__logic.state.fileText).length)).toBeGreaterThan(0);
  await page.evaluate(async () => { const l = window.__logic; l.select(l.state.nodes.find((n) => l.els[n.id].id === 'a').id); await new Promise((r) => l.setState({}, r)); });
  await read();
  const before = await declared(); // the rule shown for the node is `.k.k`, which declares color alone
  expect(before).toEqual(['declared', 'default', 'default']);
  await page.evaluate(async () => { const l = window.__logic; l.setState({ scope: 'all' }); await new Promise((r) => l.setState({}, r)); l.applyEdit('marginTop', '9px'); });
  await approve(page);
  await read();
  expect(await declared()).toEqual(before);
  await rollback(page);
  await read();
  expect(await declared()).toEqual(before);
});

test('Origin_OnlyThisWithASelectorThatCannotBeSaved_IsRefused', async ({ page }) => {
  await project(page, { body: '<p class="a" data-x="a;b">a</p><p class="a" data-x="a;b">b</p>', css: '[data-x="a;b"] { color: red }' });
  expect(await edit(page, '.a', 'color', 'blue', 'one')).toEqual([]);
  expect(await painted(page, 'color', 'blue')).toEqual([]);
  await expect(page.getByText(/não pode ser salvo na sessão/)).toBeVisible();
  expect(await edit(page, '.a', 'color', 'blue', 'ask')).toHaveLength(1);
  expect(await decide(page, false)).toEqual([]);
  expect(await edit(page, '.a', 'color', 'blue', 'all')).toHaveLength(1); // the shared rule keeps its own selector
});

// ---- Task 6 fix round 1: a sheet that changed outside Layers is not patched; a hand-edited draft keeps no block.
const TWO = '<p id="a" class="k">a</p><p id="b" class="k">b</p>';
const MOVABLE = '@media (min-width: 1px) {\n  .k {\n    padding-left: 1px;\n  }\n}\n.k {\n  margin-top: 1px;\n}\n';
const OUTSIDE = '.q {\n  top: 0;\n}\n' + MOVABLE;
const REFUSED = /não confere com o texto lido na carga/;
const movable = (page) => project(page, { body: TWO, css: MOVABLE });
const put = (page, name, text) => page.evaluate(async ({ name, text }) => { const w = await (await window.__proj.getFileHandle(name)).createWritable(); await w.write(text); await w.close(); window.dispatchEvent(new Event('focus')); }, { name, text });
const save = (page) => page.evaluate(async () => { const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r)); l.openSave(); await commit({}); await l.makeDraft(); await commit({}); });
const finish = (page) => page.evaluate(async () => { const l = window.__logic; await l.approve(); await new Promise((r) => l.setState({}, r)); });
const logOf = (page) => page.evaluate(() => (window.__logic.state.modal || { log: [] }).log.join('\n'));
const changesOf = (page) => page.evaluate(() => window.__logic.state.changes.length);

async function refusedSave(page) {
  await save(page);
  expect(await logOf(page)).toMatch(REFUSED);
  await finish(page);
  expect(await disk(page)).toBe(OUTSIDE);
  expect(await readDisk(page, 'style.design-draft.css')).toBeNull();
  expect(await changesOf(page)).toBe(1);
}

test('Origin_OutsideEditBeforeDraft_WritesNothing', async ({ page }) => {
  await movable(page);
  await edit(page, '#a', 'marginTop', '9px', 'all');
  await put(page, 'style.css', OUTSIDE);
  await refusedSave(page);
});

test('Origin_OutsideEditBetweenUndoAndRedo_WritesNothing', async ({ page }) => {
  await movable(page);
  await edit(page, '#a', 'marginTop', '9px', 'all');
  await call(page, 'l.undo()');
  await put(page, 'style.css', OUTSIDE);
  await call(page, 'l.redo()');
  await refusedSave(page);
});

test('Origin_OutsideEditBetweenDraftAndApprove_WritesNothing', async ({ page }) => {
  await movable(page);
  await edit(page, '#a', 'marginTop', '9px', 'all');
  await save(page);
  expect(await readDisk(page, 'style.design-draft.css')).toBe(MOVABLE.replace('margin-top: 1px', 'margin-top: 9px'));
  await put(page, 'style.css', OUTSIDE);
  await finish(page);
  expect(await logOf(page)).toMatch(REFUSED);
  expect(await disk(page)).toBe(OUTSIDE);
  expect(await changesOf(page)).toBe(1);
});

test('Origin_OutsideEdit_DiffAndExportSkipTheFile', async ({ page }) => {
  await movable(page);
  await edit(page, '#a', 'marginTop', '9px', 'all');
  await put(page, 'style.css', OUTSIDE);
  const diff = await page.evaluate(async () => { const l = window.__logic; await l.openDiff(); await new Promise((r) => l.setState({}, r)); return l.state.diff; });
  expect(diff).toEqual([{ path: 'style.css', note: expect.stringMatching(REFUSED), lines: [] }]);
  await page.evaluate(async () => { window.__exp = await (await navigator.storage.getDirectory()).getDirectoryHandle('outside-export', { create: true }); window.showDirectoryPicker = async () => window.__exp; await window.__logic.exportFull(); await new Promise((r) => window.__logic.setState({}, r)); });
  expect(await logOf(page)).toMatch(REFUSED);
  expect(await page.evaluate(async () => { try { await window.__exp.getFileHandle('style.css'); return true; } catch (e) { return false; } })).toBe(false);
  expect(await disk(page)).toBe(OUTSIDE);
});

test('Origin_OutsideEditAfterTheProbe_OtherLayoutChangeIsNotWritten', async ({ page }) => {
  const man = { layouts: [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'b', name: 'B', mock: 'b.html' }] };
  await project(page, { body: TWO, css: MOVABLE, man, files: [['b.html', `<!doctype html><html><body>${TWO}</body></html>`]] });
  const to = async (id) => { const seq = await page.evaluate(() => window.__logic.loadSeq); await page.evaluate((id) => window.__logic.switchLayout(id), id); await expect.poll(() => page.evaluate((seq) => window.__logic.loadedSeq > seq && window.__logic.state.nodes.length > 1, seq)).toBe(true); await page.evaluate(() => new Promise((r) => window.__logic.setState({}, r))); };
  await to('b');
  await edit(page, '#a', 'marginTop', '9px', 'all');
  await to('main');
  await page.evaluate(() => window.__logic.openSave());
  await expect.poll(() => page.evaluate(() => { const m = window.__logic.state.modal; return !!m && !m.loading; })).toBe(true);
  await put(page, 'style.css', OUTSIDE);
  await page.evaluate(async () => { const l = window.__logic; await l.makeDraft(); await new Promise((r) => l.setState({}, r)); });
  expect(await logOf(page)).toMatch(REFUSED);
  await finish(page);
  expect(await disk(page)).toBe(OUTSIDE);
});

// No waits between the writes: what Layers wrote itself is never an outside edit.
for (const [name, styles] of [['', ['style.css']], ['AfterAnIncompleteLoad', ['style.css', 'nope.css']]]) {
  test(`Origin_SecondSaveAfterOwnWrite${name}_IsNotRefused`, async ({ page }) => {
    await project(page, { body: TWO, css: MOVABLE, man: { styles } });
    const round = async (prop) => { await edit(page, '#a', prop, '9px', 'all'); await save(page); await finish(page); expect(await logOf(page)).not.toMatch(REFUSED); await page.evaluate(() => new Promise((r) => window.__logic.setState({ modal: null }, r))); };
    await round('marginTop');
    await round('paddingLeft');
    const both = MOVABLE.replace('margin-top: 1px', 'margin-top: 9px').replace('padding-left: 1px', 'padding-left: 9px');
    expect(await disk(page)).toBe(both);
    await page.evaluate(async () => { const l = window.__logic; await l.rollback(l.state.history[0]); await new Promise((r) => l.setState({}, r)); });
    await round('paddingLeft');
    expect(await disk(page)).toBe(both);
  });
}

for (const [name, breakIt] of [
  // the reread that follows the first approval fails, so neither the hashes nor the origin moved on
  ['RereadFails', async (page) => {
    await edit(page, '#a', 'paddingLeft', '9px', 'all');
    await save(page);
    await page.evaluate(() => { const l = window.__logic, read = l.readText, write = l.writeText; let written = false;
      l.writeText = async (p, t) => { await write.call(l, p, t); if (p === 'style.css') written = true; };
      l.readText = async (p, q) => { if (written && p === 'style.css') { l.readText = read; l.writeText = write; throw new Error('boom'); } return read.call(l, p, q); }; });
    await finish(page);
    await page.evaluate(() => new Promise((r) => window.__logic.setState({ modal: null }, r)));
  }],
  ['NoHashSpec', (page) => page.evaluate(() => { window.__logic.hashSpec = null; })],
]) {
  test(`Origin_${name}_SaveIsRefusedWithMessage`, async ({ page }) => {
    await movable(page);
    await breakIt(page);
    const before = await disk(page);
    await edit(page, '#a', 'marginTop', '9px', 'all');
    await save(page);
    expect(await logOf(page)).toMatch(REFUSED);
    await finish(page);
    expect(await disk(page)).toBe(before);
  });
}

// I1: the draft gains a block equal to its neighbour, so every later `.k` moves one ord without looking different.
const SAME = '.k {\n  margin-top: 1px;\n}\n.k {\n  padding-top: 1px;\n}\n@media (min-width: 1px) {\n  .k {\n    padding-left: 1px;\n  }\n}\n';
const HAND = '.k {\n  color: red;\n}\n';
const HANDED = HAND + SAME.replace('padding-left: 1px', 'padding-left: 9px');

test('Origin_HandInsertedTwinBlock_RollbackDropsTheLaterEdit', async ({ page }) => {
  await project(page, { body: TWO, css: SAME });
  await edit(page, '#a', 'paddingLeft', '9px', 'all');
  await approve(page, HAND);
  expect(await disk(page)).toBe(HANDED);
  const [c] = await edit(page, '#a', 'marginTop', '9px', 'all');
  expect(c.ord).toBe(1);
  await rollback(page);
  expect(await changesOf(page)).toBe(0);
  await expect(page.getByText(/1 ajuste\(s\) retirado\(s\) da prévia/)).toBeVisible();
  expect(await call(page, 'l.openSave()')).toEqual([]);
  expect(await page.evaluate(() => window.__logic.state.modal)).toBeNull(); // nothing left to save
  expect(await disk(page)).toBe(SAME);
});

test('Origin_HandInsertedTwinBlock_DropsTheRedoStep', async ({ page }) => {
  const man = { layouts: [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'b', name: 'B', mock: 'b.html' }] };
  await project(page, { body: TWO, css: SAME, man, files: [['b.html', `<!doctype html><html><body>${TWO}</body></html>`]] });
  const to = async (id) => { const seq = await page.evaluate(() => window.__logic.loadSeq); await page.evaluate((id) => window.__logic.switchLayout(id), id); await expect.poll(() => page.evaluate((seq) => window.__logic.loadedSeq > seq && window.__logic.state.nodes.length > 1, seq)).toBe(true); await page.evaluate(() => new Promise((r) => window.__logic.setState({}, r))); };
  await to('b');
  await edit(page, '#a', 'paddingLeft', '9px', 'all');
  await to('main');
  await edit(page, '#a', 'paddingTop', '9px', 'all');
  await call(page, 'l.undo()');
  await page.evaluate(() => window.__logic.openSave());
  await expect.poll(() => page.evaluate(() => { const m = window.__logic.state.modal; return !!m && !m.loading; })).toBe(true);
  await page.evaluate(async (hand) => { const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r)); await l.makeDraft(); const h = await window.__proj.getFileHandle('style.design-draft.css'), text = await (await h.getFile()).text(), w = await h.createWritable(); await w.write(hand + text); await w.close(); await l.approve(); await commit({ modal: null }); }, HAND);
  await settle(page);
  expect(await call(page, 'l.redo()')).toEqual([]);
  expect(await call(page, 'l.openSave()')).toEqual([]); // main has nothing: B's change was written by the approval
  expect(await page.evaluate(() => window.__logic.state.modal)).toBeNull();
  expect(await disk(page)).toBe(HANDED);
});

test('Origin_HandInsertedTwinBlock_RollbackAfterReloadDropsTheRestoredEdit', async ({ page }) => {
  await project(page, { body: TWO, css: SAME });
  await edit(page, '#a', 'paddingLeft', '9px', 'all');
  await approve(page, HAND);
  const [c] = await edit(page, '#a', 'marginTop', '9px', 'all');
  expect(c.ord).toBe(1);
  await reloadProject(page);
  expect(await page.evaluate(() => window.__logic.state.changes.map((x) => x.ord))).toEqual([1]);
  await rollback(page);
  expect(await changesOf(page)).toBe(0);
  await expect(page.getByText(/1 ajuste\(s\) retirado\(s\) da prévia/)).toBeVisible();
  expect(await disk(page)).toBe(SAME);
});

// ---- Final review F1: an edit nobody declares goes to a .css, never to the mock's own <style>.
const MOCK_STYLE = '<style>main .card{display:block}</style>';
const MOCKED = `${MOCK_STYLE}<main><p id="a" class="card">a</p><p id="b" class="card">b</p></main><p id="z">z</p>`;
const srcOf = (page, id) => page.evaluate((id) => { const l = window.__logic; return l.state.nodes.find((n) => l.els[n.id].id === id).src; }, id);

test('Origin_MockStyleOwnRule_EditGoesToTheCssRule', async ({ page }) => {
  await project(page, { body: MOCKED, css: '.card{padding:4px}\n' });
  expect(await srcOf(page, 'a')).toBe('style.css|.card|1');
  const [c] = await edit(page, '#a', 'color', V1, 'all');
  expect(c.src).toBe('style.css|.card|1');
  expect(c.ids).toHaveLength(2);
  await approve(page);
  expect(await disk(page)).toBe(`.card{padding:4px;\n  color: ${V1};}\n`);
  expect(await changesOf(page)).toBe(0);
});

test('Origin_MockStyleDeclaresTheProperty_StaysTheTarget', async ({ page }) => {
  await project(page, { body: MOCKED, css: '.card{padding:4px}\n' });
  expect((await edit(page, '#a', 'display', 'flex', 'all'))[0].src).toBe('index.html|main .card|1');
});

test('Origin_OnlyAMockStyleRule_CreatesARuleInTheCss', async ({ page }) => {
  await project(page, { body: MOCKED, css: '.other{padding:4px}\n' });
  expect(await srcOf(page, 'a')).toBe('index.html|main .card|1'); // the only own rule there is to show
  const [c] = await edit(page, '#a', 'color', V1, 'all');
  expect(c).toMatchObject({ ord: null, scope: 'one' });
  await approve(page);
  expect(await disk(page)).toBe(`.other{padding:4px}\n\n${c.scopedSel} {\n  color: ${V1};\n}\n`);
  expect(await changesOf(page)).toBe(0);
});

test('Origin_MockStyleWithoutAnyCss_KeepsTheMockRule', async ({ page }) => {
  await project(page, { body: MOCKED, css: '', man: { styles: [] } });
  expect(await srcOf(page, 'a')).toBe('index.html|main .card|1');
  expect((await edit(page, '#a', 'color', V1, 'all'))[0].src).toBe('index.html|main .card|1');
});

test('Origin_ImportantUniversalOverAMockRule_WritesTheCssRule', async ({ page }) => {
  await project(page, { body: MOCKED, css: '*{color:red !important}\n.card{padding:4px}\n' });
  expect((await edit(page, '#a', 'color', V1, 'all'))[0].src).toBe('style.css|.card|2');
});

// ---- Final review F3: an approve reports only what it wrote.
const modalOf = (page) => page.evaluate(() => { const l = window.__logic, m = l.state.modal; return { stage: m && m.stage, log: m ? m.log.join('\n') : '', history: l.state.history.length, undo: l.undoS.length, changes: l.state.changes.map((c) => c.src.split('|')[0]) }; });
const TWO_FILES = { css: '.k{color:red}\n', man: { styles: ['style.css', 'two.css'] }, files: [['two.css', '.m{color:red}\n']] };
const KM = '<p id="a" class="k">a</p><p id="b" class="m">b</p>';

test('Approve_NothingWritten_StaysOnTheDraftWithAWarning', async ({ page }) => {
  await movable(page);
  await edit(page, '#a', 'marginTop', '9px', 'all');
  await save(page);
  await put(page, 'style.css', OUTSIDE);
  await finish(page);
  expect(await modalOf(page)).toMatchObject({ stage: 'draft', log: expect.not.stringContaining('git add'), history: 0, undo: 1, changes: ['style.css'] });
  await expect(page.getByText(/^Nada foi gravado: style\.css \(o arquivo não confere/)).toBeVisible();
  expect(await disk(page)).toBe(OUTSIDE);
});

test('Approve_OneOfTwoFilesWritten_CommitBlockListsOnlyThatFile', async ({ page }) => {
  await project(page, { body: KM, ...TWO_FILES });
  await edit(page, '#a', 'color', 'blue', 'all');
  await edit(page, '#b', 'color', 'blue', 'all');
  await save(page);
  await page.evaluate(() => window.__proj.removeEntry('two.design-draft.css'));
  await finish(page);
  const m = await modalOf(page);
  expect(m).toMatchObject({ stage: 'done', history: 1, changes: ['two.css'] });
  expect(m.log).toContain('\ngit add style.css .design-history\n');
  expect(await disk(page)).toBe('.k{color: blue}\n');
});

test('Approve_ChangeAimedAtTheMock_StaysInTheList', async ({ page }) => {
  await project(page, { body: MOCKED, css: '.card{padding:4px}\n' });
  await edit(page, '#a', 'display', 'flex', 'all');
  await edit(page, '#a', 'color', V1, 'all');
  await save(page);
  await finish(page);
  const m = await modalOf(page);
  expect(m).toMatchObject({ stage: 'done', history: 1, changes: ['index.html'] });
  expect(m.log).toContain('\ngit add style.css .design-history\n');
  expect(await shown(page, ['a', 'b'], 'display')).toEqual(['flex', 'flex']);
});

test('Approve_OnlyAMockChange_WritesNothingAndSaysSo', async ({ page }) => {
  await project(page, { body: MOCKED, css: '.card{padding:4px}\n' });
  await edit(page, '#a', 'display', 'flex', 'all');
  await save(page);
  await finish(page);
  expect(await modalOf(page)).toMatchObject({ stage: 'draft', history: 0, undo: 1, changes: ['index.html'] });
  await expect(page.getByText(/^Nada foi gravado: index\.html \(/)).toBeVisible();
});

const LINKED = '<p id="a" class="k">a</p><p id="t" data-src="src/a.ts|Title|3">t</p>';
test('Approve_TsLinks_LeaveTheListOnlyWithAWriteOrAlone', async ({ page }) => {
  await project(page, { body: LINKED, css: '.k{color:red}\n' });
  await edit(page, '#t', 'color', 'blue', 'all');
  await save(page);
  await finish(page);
  expect(await modalOf(page)).toMatchObject({ stage: 'done', history: 1, changes: [] });
  await page.evaluate(() => new Promise((r) => window.__logic.setState({ modal: null }, r)));
  await edit(page, '#t', 'color', 'green', 'all');
  await edit(page, '#a', 'color', 'blue', 'all');
  await save(page);
  await page.evaluate(() => window.__proj.removeEntry('style.design-draft.css'));
  await finish(page);
  expect(await modalOf(page)).toMatchObject({ stage: 'draft', history: 1, changes: ['src/a.ts', 'style.css'] });
  await page.evaluate(() => window.__logic.discardDraft()); // forgets the draft deleted above
  await page.evaluate(() => new Promise((r) => window.__logic.setState({ modal: null }, r)));
  await save(page);
  await finish(page);
  expect(await modalOf(page)).toMatchObject({ stage: 'done', history: 2, changes: [] });
});

// ---- Final review F4: a rollback that could not write says so and stays available.
const failWrite = (page, name) => page.evaluate((name) => { const l = window.__logic; window.__write = window.__write || l.writeText; l.writeText = async (p, t) => { if (p === name) throw new Error('disco cheio'); return window.__write.call(l, p, t); }; }, name);

test('Rollback_WriteFails_KeepsTheEntryAndTheApprovedValue', async ({ page }) => {
  await dup(page);
  await edit(page, '#a', 'marginTop', '9px', 'all');
  await approve(page);
  const written = await disk(page);
  await failWrite(page, 'style.css');
  await rollback(page);
  expect(await page.evaluate(() => window.__logic.state.history.length)).toBe(1);
  expect(await style(page, 'a', 'marginTop')).toBe('9px');
  await expect(page.getByText(/^Reverter não gravou style\.css \(disco cheio\)/)).toBeVisible();
  expect(await disk(page)).toBe(written);
  await page.evaluate(() => { window.__logic.writeText = window.__write; });
  await rollback(page);
  expect(await page.evaluate(() => window.__logic.state.history.length)).toBe(0);
  expect(await style(page, 'a', 'marginTop')).toBe('');
  expect(await disk(page)).toBe(DUP);
});

test('Rollback_OneOfTwoWritesFails_RestoresTheOtherAndCanBeTriedAgain', async ({ page }) => {
  await project(page, { body: KM, ...TWO_FILES });
  await edit(page, '#a', 'color', 'blue', 'all');
  await edit(page, '#b', 'color', 'blue', 'all');
  await approve(page);
  await failWrite(page, 'two.css');
  await rollback(page);
  await expect(page.getByText(/^Reverter não gravou two\.css \(disco cheio\).*Restaurado: style\.css/)).toBeVisible();
  expect([await style(page, 'a', 'color'), await style(page, 'b', 'color')]).toEqual(['', 'blue']);
  expect([await disk(page), await readDisk(page, 'two.css')]).toEqual([TWO_FILES.css, '.m{color: blue}\n']);
  expect(await page.evaluate(() => window.__logic.state.history.map((h) => h.files.map((f) => f.path)))).toEqual([['two.css']]);
  await page.evaluate(() => { window.__logic.writeText = window.__write; });
  await rollback(page);
  expect(await readDisk(page, 'two.css')).toBe('.m{color:red}\n');
  expect(await style(page, 'b', 'color')).toBe('');
  expect(await page.evaluate(() => window.__logic.state.history.length)).toBe(0);
});

// ---- Final review F5: the code notes count the nodes the edit paints, not those with an equal src.
test('Origin_CodeNotes_CountTheGroupOfTheBlock', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p id="b" class="b">b</p><p id="c" class="b">c</p>', css: '.a, .b{color:red}' });
  const notes = () => page.evaluate(async () => {
    const l = window.__logic, id = l.state.nodes.find((n) => l.els[n.id].id === 'a').id;
    await new Promise((r) => l.setState({ scope: 'all', selId: id, treeTab: 'hier', hierCode: { [id]: true } }, r));
    const v = l.renderVals(); return [v.treeRows.find((r) => r.isCode).note, v.pcNote].map((t) => +/vale para os (\d+) elemento/.exec(t)[1]);
  });
  expect(await notes()).toEqual([3, 3]);
  await edit(page, '#a', 'color', V1, 'all');
  expect(await painted(page, 'color', V1)).toHaveLength(3);
});

// ---- Final review F2: with several pending changes on a node, the preview shows the one that wins in the file.
// The page is built again from the sheets with every change written, in a frame as wide as the window (@media), and
// each element with an id is compared by computed style. `honest` replays the list, so it cannot see a wrong order.
const LONGS = ['color', 'backgroundColor', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'paddingTop', 'paddingLeft'];
async function sameAsFile(page, body, step, props = LONGS) {
  const wrong = await page.evaluate(({ body, props }) => {
    const l = window.__logic, plan = l.filesOf(l.state.changes);
    const css = l.sheets.map((s) => { const f = plan.find((x) => x.path === s.file); return f && /\.css$/.test(s.file) ? l.patched(s.text, f.list, s.file) : s.text; });
    const frame = document.createElement('iframe'); frame.style.cssText = `position:fixed;left:-9999px;border:0;width:${innerWidth}px;height:${innerHeight}px`; document.body.appendChild(frame);
    const doc = frame.contentDocument; doc.open(); doc.write(`<!doctype html><html><head>${css.map((t) => `<style>${t}</style>`).join('')}</head><body>${body.replace(/<style>.*?<\/style>/g, '')}</body></html>`); doc.close();
    const host = getComputedStyle(l.pageRef.current); doc.documentElement.style.cssText = `color:${host.color};font:${host.font}`; // what the page inherits from the app around it
    const read = (el, win) => props.map((p) => `${p}: ${win.getComputedStyle(el)[p]}`), wrong = [];
    for (const el of l.mockRoot.querySelectorAll('[id]')) {
      const shown = read(el, window), file = read(doc.getElementById(el.id), frame.contentWindow);
      shown.forEach((v, i) => { if (v !== file[i]) wrong.push(`#${el.id} shows ${v}, the file gives ${file[i]}`); });
    }
    frame.remove(); return wrong;
  }, { body, props });
  expect(wrong, step).toEqual([]);
}

const FEATURED = '.card{padding:4px}\n.card.featured{margin:2px}\n';
const DECK = '<p id="f" class="card featured">f</p><p id="b" class="card">b</p><p id="c" class="card">c</p>';
const BOTH = '<p id="b" class="card">b</p><p id="n" class="card on">n</p><p id="o" class="on">o</p>', ONON = '.on.on{margin:1px}\n.card{padding:1px}\n';
// steps: [selector, property, value, scope]; want: the values of the property on the ids, from the CSS rules by hand
for (const [name, body, css, ids, prop, steps, want] of [
  ['StrongerRuleFirst', DECK, FEATURED, ['f', 'b', 'c'], 'color', [['#f', V1, 'all'], ['#b', V2, 'all']], [V1, V2, V2]],
  ['WeakerRuleFirst', DECK, FEATURED, ['f', 'b', 'c'], 'color', [['#b', V2, 'all'], ['#f', V1, 'all']], [V1, V1, V1]], // .card is what .featured shows by then
  ['TwoBlocksShareANode', BOTH, ONON, ['b', 'n', 'o'], 'color', [['#n', V1, 'all'], ['#b', V2, 'all']], [V2, V1, V1]],
  ['TwoBlocksShareANode_OtherOrder', BOTH, ONON, ['b', 'n', 'o'], 'color', [['#b', V2, 'all'], ['#o', V1, 'all']], [V2, V1, V1]],
  ['OnlyThisThenAll', DECK, '.card{color:red}\n', ['f', 'b', 'c'], 'color', [['#f', V1, 'one'], ['#b', V2, 'all']], [V1, V2, V2]],
  ['SideOfTheStrongerThenShorthand', DECK, FEATURED.replace('margin:2px', 'left:0'), ['f', 'b', 'c'], 'marginTop', [['#f', '7px', 'all'], ['#b', '9px', 'all', 'margin']], ['7px', '9px', '9px']],
  ['LayerAndSpecificity', DECK, '@layer x{.card.featured{color:red}}\n.card{margin:0}\n', ['f', 'b', 'c'], 'color', [['#f', V1, 'all'], ['#b', V2, 'all']], null],
]) {
  test(`Origin_FileOrder_${name}_PreviewIsTheFile`, async ({ page }) => {
    await project(page, { body, css });
    const check = (step) => sameAsFile(page, body, step), states = [];
    await check('loaded');
    for (const [sel, value, scope, other] of steps) { await edit(page, sel, other || prop, value, scope); await check(`${sel} ${value}`); states.push(await shown(page, ids, prop)); }
    if (want) expect(states[states.length - 1]).toEqual(want);
    const n = await changesOf(page);
    for (let i = steps.length - 1; i >= 0; i--) { await call(page, 'l.undo()'); await check(`undo to ${i}`); if (i) expect(await shown(page, ids, prop)).toEqual(states[i - 1]); }
    for (let i = 0; i < steps.length; i++) { await call(page, 'l.redo()'); await check(`redo ${i}`); expect(await shown(page, ids, prop)).toEqual(states[i]); }
    for (let i = 0; i < n; i++) { await call(page, 'l.revert(l.state.changes[arg])', i); await check(`revert ${i}`); await call(page, 'l.undo()'); await check(`undo of revert ${i}`); }
    await reloadProject(page);
    expect(await changesOf(page)).toBe(n);
    await check('reload with pending');
    expect(await shown(page, ids, prop)).toEqual(states[states.length - 1]);
    const preview = await computed(page);
    await approve(page);
    await reloadProject(page);
    expect([await changesOf(page), await computed(page)]).toEqual([0, preview]);
    await check('approved and reloaded');
  });
}

test('Origin_FileOrder_RevertOfTheStronger_ShowsTheWeakerThere', async ({ page }) => {
  await project(page, { body: DECK, css: FEATURED });
  await edit(page, '#f', 'color', V1, 'all');
  await edit(page, '#b', 'color', V2, 'all');
  await revertTo(page, V1);
  expect(await shown(page, ['f', 'b', 'c'], 'color')).toEqual([V2, V2, V2]);
  await approve(page);
  expect(await disk(page)).toBe(`.card{padding:4px;\n  color: ${V2};}\n.card.featured{margin:2px}\n`);
});

test('Origin_FileOrder_BothApproved_TheFileOnDiskGivesThePreview', async ({ page }) => {
  await project(page, { body: DECK, css: FEATURED });
  await edit(page, '#f', 'color', V1, 'all');
  await edit(page, '#b', 'color', V2, 'all');
  await approve(page);
  const file = await disk(page);
  expect(file).toBe(`.card{padding:4px;\n  color: ${V2};}\n.card.featured{margin:2px;\n  color: ${V1};}\n`);
  const plain = await page.context().newPage();
  await plain.setContent(`<!doctype html><style>${file}</style>${DECK}`);
  const inFile = await plain.evaluate(() => ['f', 'b', 'c'].map((id) => getComputedStyle(document.getElementById(id)).color));
  expect(await shown(page, ['f', 'b', 'c'], 'color')).toEqual(inFile);
});

test('Origin_FileOrder_RollbackOfTheStronger_GivesTheNodeBackToTheWeaker', async ({ page }) => {
  await project(page, { body: DECK, css: FEATURED });
  await edit(page, '#f', 'color', V1, 'all');
  await approve(page);
  const [c] = await edit(page, '#b', 'color', V2, 'all');
  expect(c.ids).toHaveLength(2); // the approved rule holds #f
  await sameAsFile(page, DECK, 'edited after the approval');
  await rollback(page);
  expect(await disk(page)).toBe(FEATURED);
  await sameAsFile(page, DECK, 'rolled back');
  expect(await shown(page, ['f', 'b', 'c'], 'color')).toEqual([V2, V2, V2]);
  await call(page, 'l.undo()'); await sameAsFile(page, DECK, 'undo');
  await call(page, 'l.redo()'); await sameAsFile(page, DECK, 'redo');
  expect(await shown(page, ['f', 'b', 'c'], 'color')).toEqual([V2, V2, V2]);
});

test('Origin_FileOrder_StrongerFileApprovedAlone_StaysOverTheChangeLeft', async ({ page }) => {
  await project(page, { body: DECK, css: '.card{padding:4px}\n', man: { styles: ['style.css', 'two.css'] }, files: [['two.css', '.card.featured{margin:2px}\n']] });
  await edit(page, '#f', 'color', V1, 'all');
  await edit(page, '#b', 'color', V2, 'all');
  await save(page);
  await page.evaluate(() => window.__proj.removeEntry('style.design-draft.css'));
  await finish(page);
  await settle(page);
  await page.evaluate(() => new Promise((r) => window.__logic.setState({ modal: null }, r)));
  expect(await changesOf(page)).toBe(1);
  await sameAsFile(page, DECK, 'two.css approved');
  await call(page, 'l.revert(l.state.changes[0])');
  await sameAsFile(page, DECK, 'the other reverted');
  expect(await shown(page, ['f', 'b', 'c'], 'color')).toEqual([V1, '', '']);
  await call(page, 'l.undo()');
  await rollback(page);
  await sameAsFile(page, DECK, 'two.css rolled back');
  expect(await shown(page, ['f', 'b', 'c'], 'color')).toEqual([V2, V2, V2]);
});

test('Origin_FileOrder_EditInAll_WritesTheChangeTheNodeShows', async ({ page }) => {
  await project(page, { body: DECK, css: FEATURED });
  await edit(page, '#f', 'color', V1, 'all');
  await edit(page, '#b', 'color', V2, 'all');
  await edit(page, '#f', 'color', V3, 'all');
  expect(await shown(page, ['f', 'b', 'c'], 'color')).toEqual([V3, V2, V2]);
  await sameAsFile(page, DECK, 'edited again');
});

test('Origin_FileOrder_MediaFlips_TheOtherChangeShows', async ({ page }) => {
  await project(page, { body: DECK, css: '.card{padding:4px}\n@media (min-width: 900px){.card.featured{margin:2px}}\n' });
  await edit(page, '#f', 'color', V1, 'all');
  await edit(page, '#b', 'color', V2, 'all');
  expect(await shown(page, ['f', 'b', 'c'], 'color')).toEqual([V1, V2, V2]);
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: 800, height });
  await expect.poll(() => shown(page, ['f'], 'color')).toEqual([V2]);
  await settle(page);
  await sameAsFile(page, DECK, 'narrow window');
  await page.setViewportSize({ width, height });
  await expect.poll(() => shown(page, ['f'], 'color')).toEqual([V1]);
  await sameAsFile(page, DECK, 'wide window');
});

test('Origin_FileOrder_LayoutSwitchAndBack_KeepsThePreviewOfTheFile', async ({ page }) => {
  await project(page, { body: DECK, css: FEATURED, man: { layouts: [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'other', name: 'Other', mock: 'other.html' }] }, files: [['other.html', `<!doctype html><html><body>${DECK}</body></html>`]] });
  await edit(page, '#f', 'color', V1, 'all');
  await edit(page, '#b', 'color', V2, 'all');
  const main = await page.evaluate(() => window.__logic.curLayoutId());
  const go = async (id) => { await page.evaluate((id) => window.__logic.switchLayout(id), id); await expect.poll(() => page.evaluate(() => { const l = window.__logic; return l.loadedSeq === l.loadSeq && l.curLayoutId(); })).toBe(id); await settle(page); };
  await go('other');
  expect(await changesOf(page)).toBe(0);
  await go(main);
  expect(await changesOf(page)).toBe(2);
  expect(await shown(page, ['f', 'b', 'c'], 'color')).toEqual([V1, V2, V2]);
  await sameAsFile(page, DECK, 'back');
  await go('other');
  await call(page, 'l.undo()'); // the step belongs to the main layout: the undo goes back there
  await expect.poll(() => page.evaluate(() => { const l = window.__logic; return !l.undoBusy && l.curLayoutId(); })).toBe(main);
  await settle(page);
  expect(await shown(page, ['f', 'b', 'c'], 'color')).toEqual([V1, '', '']);
  await sameAsFile(page, DECK, 'undo from the other layout');
});

// ---- Final review, residual fix: a repainted shorthand gives back the sides that a third change set.
const BORDER = ['borderTopColor', 'borderLeftColor', 'borderTopWidth', 'borderLeftWidth', 'borderTopStyle'];
for (const [name, props, steps] of [
  ['Padding', undefined, [['padding', '10px'], ['paddingLeft', '20px'], ['paddingTop', '5px']]],
  ['Margin', undefined, [['margin', '10px'], ['marginLeft', '20px'], ['marginTop', '5px']]],
  ['Border', BORDER, [['border', '2px solid red'], ['borderColor', 'blue'], ['borderWidth', '7px']]],
]) {
  for (const scope of ['all', 'one']) {
    test(`Origin_FileOrder_${name}WithTwoSides_InScope_${scope}`, async ({ page }) => {
      await project(page, { body: DECK, css: '.card{color:red}\n' });
      const read = () => page.evaluate((props) => props.map((p) => getComputedStyle(window.__logic.mockRoot.querySelector('#b'))[p]), props || LONGS), states = [await read()];
      const check = async (step) => sameAsFile(page, DECK, step, props);
      for (const [prop, value] of steps) { await edit(page, '#b', prop, value, scope); await check(`${prop} ${value}`); states.push(await read()); }
      expect(await changesOf(page)).toBe(3);
      for (let i = 2; i >= 0; i--) { await call(page, 'l.undo()'); await check(`undo to ${i}`); expect(await read()).toEqual(states[i]); }
      for (let i = 1; i <= 3; i++) { await call(page, 'l.redo()'); await check(`redo to ${i}`); expect(await read()).toEqual(states[i]); }
      await call(page, 'l.revert(l.state.changes[1])'); // the middle change
      expect(await changesOf(page)).toBe(2);
      await check('middle change reverted');
      await call(page, 'l.undo()');
      await check('undo of the revert');
      expect(await read()).toEqual(states[3]);
    });
  }
}
