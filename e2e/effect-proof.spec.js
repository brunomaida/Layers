import { test, expect } from '@playwright/test';
import { act, edit, project } from './ctx-helpers.js';

// S12.2: two offscreen copies of the page, one with the preview over the sheets of the disk, the other with the patched
// sheets, compared through getComputedStyle.

// Runs the proof of the changes in the session. Elements come back as their selector (#id or .class).
// seen: what getComputedStyle gave, per copy, for the `watch` properties of the elements that match `of`.
const prove = (page, { of = null, watch = [] } = {}) => page.evaluate(async ({ of, watch }) => {
  const l = window.__logic, before = {}, after = {}, seen = [], real = window.getComputedStyle, list = l.state.changes;
  for (const f of l.filesOf(list)) { before[f.path] = await l.readText(f.path); after[f.path] = l.patched(before[f.path], f.list, f.path); }
  window.getComputedStyle = (el, ...rest) => {
    const cs = real(el, ...rest), host = el.getRootNode().host;
    if (of && host && host.hasAttribute('data-proof-host') && el.matches(of)) {
      const at = [...document.querySelectorAll('[data-proof-host]')].indexOf(host);
      seen[at] = Object.fromEntries(watch.map((p) => [p, cs.getPropertyValue(p)]));
    }
    return cs;
  };
  try {
    const diffs = l.proveLayout(l.activeCtx(), list, before, after);
    const name = (e) => (e.id ? '#' + e.id : '.' + [...e.classList].join('.'));
    return { keys: list.map((c) => l.curLayoutId() + '\n' + c.key), after, seen, diffs: diffs.map((d) => ({ ...d, el: l.mockRoot.contains(d.el) ? name(d.el) : 'not on the stage' })) };
  } finally { window.getComputedStyle = real; }
}, { of, watch });
const approve = (page) => page.evaluate(async () => {
  const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
  l.openSave(); await commit({}); await l.makeDraft(); await commit({}); await l.approve(); await commit({ modal: null });
});
const rescan = (page) => page.evaluate(async () => { const l = window.__logic; clearTimeout(l.scanT); l.scan(); await new Promise((r) => l.setState({}, r)); });
const togglePanel = async (page) => { await page.evaluate(() => window.__logic.renderVals().interLeft.find((i) => i.label === 'Painel').eye()); await rescan(page); };
const PANEL = { interactions: [{ label: 'Painel', show: '#panel' }] };

test('Proof_ImportantInTheSameRule_TargetDiffers', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p>b</p>', css: '.a{padding:1px !important}' });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  const { diffs, keys } = await prove(page);
  expect(diffs).toEqual([{ el: '#a', prop: 'padding-top', want: '8px', got: '1px', by: keys[0], near: [] }]);
});

test('Proof_PercentChildren_NoDiff', async ({ page }) => {
  await project(page, { body: '<div id="p" class="p"><i class="k">a</i><i class="k">b</i></div><p>c</p>', css: '.p{width:200px}\n.k{display:block;width:50%}' });
  await edit(page, '#p', 'width', '300px', 'one');
  const { diffs, seen } = await prove(page, { of: '.k', watch: ['width'] });
  expect(seen).toEqual([{ width: '150px' }, { width: '150px' }]);
  expect(diffs).toEqual([]);
});

test('Proof_SecondEditAfterApprove_NoDiff', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p>b</p>', css: '.a{padding-top:1px}' });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await approve(page);
  expect(await page.evaluate(() => window.__logic.state.changes)).toEqual([]);
  await edit(page, '#a', 'paddingTop', '9px', 'one');
  const { diffs, after } = await prove(page);
  expect(after['style.css']).toContain('padding-top: 9px');
  expect(diffs).toEqual([]);
});

test('Proof_ApprovedValue_IsReadFromTheFile', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p>b</p>', css: '.a{padding-top:1px}' });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await approve(page);
  await edit(page, '#a', 'color', 'rgb(1, 2, 3)', 'one');
  await page.evaluate(async () => { const h = await window.__proj.getFileHandle('style.css'), w = await h.createWritable(); await w.write('.a{padding-top:5px}'); await w.close(); });
  const { seen } = await prove(page, { of: '#a', watch: ['padding-top'] });
  expect(seen).toEqual([{ 'padding-top': '5px' }, { 'padding-top': '5px' }]); // the stage still holds 8px inline
});

test('Proof_AuthorInlineWins_TargetDiffers', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a" style="color:red">a</p><p>b</p>', css: '.a{padding:1px}' });
  await edit(page, '#a', 'color', 'blue', 'one');
  const { diffs, keys } = await prove(page);
  expect(diffs).toEqual([{ el: '#a', prop: 'color', want: 'rgb(0, 0, 255)', got: 'rgb(255, 0, 0)', by: keys[0], near: [] }]);
});

test('Proof_AuthorVarShorthand_Restored', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a" style="padding:var(--p)">a</p><p>b</p>', css: '.a{--p:3px;color:red}' });
  await edit(page, '#a', 'paddingLeft', '9px', 'one');
  await page.evaluate(async () => { const l = window.__logic; l.revert(l.state.changes[0]); await new Promise((r) => l.setState({}, r)); });
  await edit(page, '#a', 'color', 'blue', 'one');
  const { diffs, seen } = await prove(page, { of: '#a', watch: ['padding-left', 'padding-top'] });
  expect(seen).toEqual([{ 'padding-left': '3px', 'padding-top': '3px' }, { 'padding-left': '3px', 'padding-top': '3px' }]);
  expect(diffs).toEqual([]);
});

test('Proof_TransitionEdited_NoDiff', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p>b</p>', css: '.a{transition:opacity 1s}' });
  await edit(page, '#a', 'transition', 'color 2s', 'one');
  const { diffs, seen } = await prove(page, { of: '#a', watch: ['transition-property', 'transition-duration'] });
  expect(seen).toEqual(Array(2).fill({ 'transition-property': 'color', 'transition-duration': '2s' }));
  expect(diffs).toEqual([]);
});

test('Proof_RunningAnimation_NoDiff', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p>b</p>', css: '@keyframes f{from{opacity:.1}to{opacity:.9}}\n.a{opacity:1;animation:f 100s infinite}' });
  await edit(page, '#a', 'opacity', '0.5', 'one');
  const { diffs, seen } = await prove(page, { of: '#a', watch: ['opacity'] });
  expect(seen).toEqual([{ opacity: '0.5' }, { opacity: '0.5' }]);
  expect(diffs).toEqual([]);
});

test('Proof_StartingStyleTransition_NoDiff', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p>b</p>', css: '.a{opacity:1;transition:opacity 100s}\n@starting-style{.a{opacity:0}}' });
  await edit(page, '#a', 'opacity', '0.5', 'one');
  const { diffs, seen } = await prove(page, { of: '#a', watch: ['opacity'] });
  expect(seen).toEqual([{ opacity: '0.5' }, { opacity: '0.5' }]);
  expect(diffs).toEqual([]);
});

// The parent's animation, once cancelled, changes the inherited color, and that starts the child's transition.
test('Proof_TransitionStartedByTheCancel_ReadsTheCascade', async ({ page }) => {
  await project(page, { body: '<div class="p"><p id="a" class="a">a</p></div><p>b</p>', css: '@keyframes f{from{color:red}to{color:blue}}\n.p{color:green;animation:f 100s infinite}\n.a{padding:1px;transition:color 100s}' });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  const { seen } = await prove(page, { of: '#a', watch: ['color'] });
  expect(seen).toEqual([{ color: 'rgb(0, 128, 0)' }, { color: 'rgb(0, 128, 0)' }]);
});

test('Proof_InteractOpenedPanel_KeepsItOpen', async ({ page }) => {
  await project(page, { body: '<div id="panel" class="panel"><p id="a" class="a">a</p></div><p>b</p>', css: '.panel{display:none;width:400px}\n.a{width:10%}', man: PANEL });
  await togglePanel(page);
  await edit(page, '#a', 'width', '50%', 'one');
  const { diffs, seen } = await prove(page, { of: '#a', watch: ['width'] });
  expect(seen).toEqual([{ width: '200px' }, { width: '200px' }]);
  expect(diffs).toEqual([]);
});

test('Proof_InteractAndPreviewOnOneElement_KeepsItOpen', async ({ page }) => {
  await project(page, { body: '<div id="panel" class="panel" style="display:none"><p>a</p></div><p>b</p>', css: '.panel{width:400px}', man: PANEL });
  await togglePanel(page);
  await edit(page, '#panel', 'width', '50%', 'one');
  const { diffs, seen } = await prove(page, { of: '#panel', watch: ['width'] });
  expect(seen).toEqual([{ width: '300px' }, { width: '300px' }]);
  expect(diffs).toEqual([]);
});

test('Proof_TargetInPanelClosedAgain_NoDiff', async ({ page }) => {
  await project(page, { body: '<div id="panel" class="panel"><p id="a" class="a">a</p></div><p>b</p>', css: '.panel{display:none}\n.a{color:red}', man: PANEL });
  await togglePanel(page);
  await edit(page, '#a', 'color', 'blue', 'one');
  await togglePanel(page); // out of the node tree, still a target
  expect(await page.evaluate(() => { const l = window.__logic; return l.state.changes[0].id in l.els; })).toBe(false);
  expect((await prove(page)).diffs).toEqual([]);
});

test('Proof_SharedShorthand_OtherElementDiffers', async ({ page }) => {
  await project(page, { body: '<p id="a" class="card">a</p><p id="b" class="card">b</p><p id="f" class="card featured">f</p>', css: '.card{padding:16px}\n.card.featured{padding-top:0}' });
  await edit(page, '#a', 'padding', '24px', 'all');
  const { diffs, keys } = await prove(page);
  const side = (prop) => ({ el: '#f', prop, want: '16px', got: '24px', by: null, near: [keys[0]] });
  expect(diffs).toEqual(expect.arrayContaining([side('padding-right'), side('padding-bottom'), side('padding-left')]));
  expect(diffs).toHaveLength(3);
});

test('Proof_ZeroSizeMember_NoDiff', async ({ page }) => {
  await project(page, { body: '<p id="a" class="card">a</p><p id="b" class="card">b</p><div style="display:none"><div id="h" class="card"><i id="i">h</i></div></div>', css: '.card{padding:16px;color:red}' });
  await edit(page, '#a', 'padding', '24px', 'all');
  await edit(page, '#a', 'color', 'blue', 'all'); // #i inherits it from the hidden member
  const { diffs, seen } = await prove(page, { of: '#h', watch: ['padding-left'] });
  expect(seen).toEqual([{ 'padding-left': '16px' }, { 'padding-left': '24px' }]);
  expect(diffs).toEqual([]);
});

test('Proof_ShorthandAndOneSide_EachDiffGoesToItsWinner', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a" style="padding:1px">a</p><p>b</p>', css: '.a{color:red}' });
  await edit(page, '#a', 'padding', '4px', 'one');
  await edit(page, '#a', 'paddingTop', '9px', 'one');
  const { diffs } = await prove(page);
  expect(diffs.map((d) => [d.prop, d.want, d.got, d.by.split('|')[1], d.near.length])).toEqual([
    ['padding-top', '9px', '1px', 'paddingTop', 0], ['padding-right', '4px', '1px', 'padding', 0],
    ['padding-bottom', '4px', '1px', 'padding', 0], ['padding-left', '4px', '1px', 'padding', 0],
  ]);
});

test('Proof_FieldState_KeptInTheCopies', async ({ page }) => {
  const fields = '<input type="checkbox" id="c"><b id="a">a</b><select id="s"><option value="1">1</option><option id="o" value="2">2</option></select><p>b</p>';
  await project(page, { body: fields, css: '#a{color:red}\n#c:indeterminate + #a{margin-left:7px}\n#o:checked{margin-left:7px}' });
  await page.evaluate(() => { const r = window.__logic.mockRoot; r.querySelector('#c').indeterminate = true; r.querySelector('#s').selectedIndex = 1; });
  await edit(page, '#a', 'color', 'blue', 'one');
  for (const of of ['#a', '#o']) expect((await prove(page, { of, watch: ['margin-left'] })).seen).toEqual([{ 'margin-left': '7px' }, { 'margin-left': '7px' }]);
});

test('Proof_Always_LeavesNoHost', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p>b</p>', css: '.a{padding-top:1px}' });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await rescan(page);
  const res = await page.evaluate(() => {
    const l = window.__logic, stage = () => l.pageRef.current.outerHTML + l.pageRef.current.shadowRoot.innerHTML, count = () => document.querySelectorAll('[data-proof-host]').length;
    const before = stage(), kids = document.body.childElementCount, ctx = l.activeCtx(), texts = { 'style.css': '.a{padding-top:1px}' };
    l.proveLayout(ctx, l.state.changes, texts, texts);
    const done = count(); let error = null, calls = 0, mounted = null;
    try { l.proveLayout({ ...ctx, styleFor: (t) => { if (++calls === 2) { mounted = count(); throw new Error('forced'); } return ctx.styleFor(t); } }, l.state.changes, texts, texts); } catch (e) { error = e.message; }
    return { done, error, mounted, left: count(), kids: document.body.childElementCount - kids, same: stage() === before };
  });
  expect(res).toEqual({ done: 0, error: 'forced', mounted: 1, left: 0, kids: 0, same: true });
});

test('StyleFor_LoadTexts_SameCssAsTheMock', async ({ page }) => {
  await project(page, { body: '<style>.a{color:red}</style><p class="a">a</p><p>b</p>', css: 'body .a{padding:1px}', man: { styles: ['style.css', 'two.css'] }, files: [['two.css', '.a{margin:0}']] });
  const res = await page.evaluate(() => {
    const l = window.__logic, mounted = l.pageRef.current.shadowRoot.querySelector('style').textContent;
    return { mounted, none: l.styleFor({}), same: l.styleFor({ 'style.css': 'body .a{padding:1px}', 'two.css': '.a{margin:0}' }), other: l.styleFor({ 'style.css': 'body .a{padding:2px}' }) };
  });
  expect(res.none).toBe(res.mounted);
  expect(res.same).toBe(res.mounted);
  expect(res.other).toBe(res.mounted.replace('padding:1px', 'padding:2px'));
  expect(res.other).not.toBe(res.mounted);
});
