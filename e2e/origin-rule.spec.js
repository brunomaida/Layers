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

for (const fixture of ['student-dashboard', 'plain-admin', 'axai']) { // traval has only authored links
  test(`Origin_OnlyThis_SelectorMatchesOneNode_${fixture}`, async ({ page }) => {
    await page.goto(`/?layers=fixtures/${fixture}/`);
    await readNodes(page);
    await act(page);
    const { tried, wrong } = await page.evaluate(async () => {
      const l = window.__logic, wrong = []; let tried = 0;
      // the author's page, not the stage: there '&', 'body' and stripped siblings mean what they mean on disk
      const doc = new DOMParser().parseFromString(await l.readText(l.state.project.layouts?.[0]?.mock || l.state.project.man.mock), 'text/html');
      const GONE = 'script, link, iframe, object, embed, base, meta, noscript, template, style';
      const authored = [...doc.body.querySelectorAll('*')].filter((e) => !e.closest(GONE)), stage = [...(l.soloRoot ? [l.mockRoot] : []), ...l.mockRoot.querySelectorAll('*')];
      if (authored.length !== stage.length) throw new Error(`${authored.length} authored, ${stage.length} on the stage`);
      for (const { id } of l.state.nodes) {
        const target = l.targetOf(id, 'color'); if (!target.hit && !target.newSel) continue; // an authored link
        tried++;
        const sel = l.soloSelector(id, target).newSel, found = doc.querySelectorAll(sel);
        const el = l.els[id] === l.mockRoot && !l.soloRoot ? doc.body : authored[stage.indexOf(l.els[id])];
        if (found.length !== 1 || found[0] !== el) wrong.push([id, sel, found.length]);
      }
      return { tried, wrong };
    });
    expect(tried).toBeGreaterThan(0);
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

test('Origin_AskThenAll_KeepsTheRestOfAnotherBlocksChange', async ({ page }) => {
  await project(page, { body: '<p id="x" class="a card b">x</p><p id="y" class="a">y</p><p id="c" class="card b">c</p>', css: '.a{background-color:red} .card.b{color:blue}' });
  const colors = () => page.evaluate(() => ['x', 'y', 'c'].map((id) => window.__logic.mockRoot.querySelector('#' + id).style.backgroundColor));
  const owners = (changes) => page.evaluate((changes) => changes.map((c) => [c.to, c.id === c.ids[0], c.key.startsWith(c.id + '|'), Object.keys(c.fromInline).sort().join() === [...c.ids].sort().join(), c.ids.map((i) => window.__logic.els[i].id).sort().join()]), changes);
  await edit(page, '#x', 'backgroundColor', 'green', 'all');
  await edit(page, '#c', 'backgroundColor', 'blue', 'ask');
  const changes = await decide(page, true);
  expect(await owners(changes)).toEqual([['green', true, true, true, 'y'], ['blue', true, true, true, 'c,x']]);
  expect(await colors()).toEqual(['blue', 'green', 'blue']);
  await call(page, 'l.undo()');
  expect(await colors()).toEqual(['green', 'green', '']);
  await call(page, 'l.redo()');
  expect(await colors()).toEqual(['blue', 'green', 'blue']);
  await call(page, "l.revert(l.state.changes.find((c) => c.to === 'blue'))");
  expect(await colors()).toEqual(['', 'green', '']);
  expect(await call(page, 'l.revert(l.state.changes[0])')).toEqual([]);
  expect(await colors()).toEqual(['', '', '']);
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
