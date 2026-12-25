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
  expect(c).toMatchObject({ ord: null, scope: 'one', conds: [], important: false, scopedSel: 'body > section:nth-child(1) > i:nth-child(2)' });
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
  expect(c.scopedSel).toBe('body > div > :is(#app p):nth-child(2)');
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
    const l = window.__logic, names = ['matches', 'closest'], own = names.map((k) => Element.prototype[k]); let n = 0;
    names.forEach((k, i) => { Element.prototype[k] = function (...a) { if (l.mockRoot.contains(this)) n++; return own[i].apply(this, a); }; });
    l._grp = null; // as after a scan: no group remembered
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
    const { tried, wrong } = await page.evaluate(() => {
      const l = window.__logic, all = [l.mockRoot, ...l.mockRoot.querySelectorAll('*')], wrong = []; let tried = 0;
      for (const { id } of l.state.nodes) {
        const target = l.targetOf(id, 'color'); if (!target.hit && !target.newSel) continue; // an authored link
        tried++;
        const sel = l.soloSelector(id, target).newSel, rules = LayersCore.parseSheet('', sel + '{}', 0, { soloRoot: l.soloRoot });
        const found = rules.length === 1 ? all.filter((e) => e.matches(rules[0].match)) : [];
        if (found.length !== 1 || found[0] !== l.els[id]) wrong.push([id, sel]);
      }
      return { tried, wrong };
    });
    expect(tried).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  });
}
