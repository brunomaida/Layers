import { test, expect } from '@playwright/test';
import { act, edit, project, open, openSeed, SEED_PAGE } from './ctx-helpers.js';
import { connectFixture, listDisk, readDisk } from './folder-helpers.js';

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
  await project(page, { body: '<div id="panel" class="panel" style="display:none"><p>a</p></div><p>b</p>', css: 'body{margin:0}\n.panel{width:400px}', man: PANEL });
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

// Salvar > Gerar and Aprovar go through the proof.
const NO_EFFECT = '.a{padding:1px !important;color:red}';
const TWO = '<p id="a" class="a">a</p><p id="b" class="b">b</p>';
const saved = (page) => page.evaluate(() => {
  const { modal, toast, changes, history } = window.__logic.state;
  return { stage: modal && modal.stage, proof: !!(modal && modal.set && modal.set.proof), log: modal ? modal.log.join('\n') : '', toast: toast && toast.msg, props: changes.map((c) => c.prop), history: history.length };
});
const openSave = (page) => page.evaluate(async () => {
  const l = window.__logic, commit = () => new Promise((r) => l.setState({}, r));
  l.openSave(); await commit();
  for (let i = 0; i < 100 && l.state.modal && l.state.modal.loading; i++) await new Promise((r) => setTimeout(r, 50));
});
const draft = async (page) => { await openSave(page); await page.evaluate(async () => { const l = window.__logic; await l.makeDraft(); await new Promise((r) => l.setState({}, r)); }); return saved(page); };
const approveDraft = async (page) => { await page.evaluate(async () => { const l = window.__logic; await l.approve(); await new Promise((r) => l.setState({}, r)); }); return saved(page); };
const inline = (page, sel, prop) => page.evaluate(([sel, prop]) => window.__logic.mockRoot.querySelector(sel).style[prop], [sel, prop]);
const hosts = (page) => page.evaluate(() => document.querySelectorAll('[data-proof-host]').length);
// Holds the first read of the proof; `gate.go` lets it finish.
const startHeldDraft = (page) => page.evaluate(async () => {
  const l = window.__logic, real = l.readText.bind(l), gate = window.__gate = {};
  l.openSave(); await new Promise((r) => l.setState({}, r));
  const held = new Promise((r) => { gate.go = r; });
  await new Promise((reached) => {
    l.readText = async (...args) => { l.readText = real; reached(); await held; return real(...args); };
    gate.done = l.makeDraft();
  });
});
const releaseDraft = (page) => page.evaluate(async () => { window.__gate.go(); await window.__gate.done; });

test('Draft_NoEffect_WritesNothing', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  const before = await listDisk(page), res = await draft(page);
  expect(res).toMatchObject({ stage: 'plan', proof: false, props: ['paddingTop'], history: 0, toast: 'Nada foi gravado: 1 ajuste(s) sem efeito no arquivo. Os ajustes continuam na lista.' });
  expect(res.log).toContain('✗ style.css:1 padding-top — NO_EFFECT: no arquivo o valor ficaria 1px, não 8px\n    vence: .a { padding: 1px !important } (style.css:1) · o ajuste continua na lista');
  expect(await listDisk(page)).toEqual(before);
  expect(await readDisk(page, 'style.css')).toBe(NO_EFFECT);
  expect(await hosts(page)).toBe(0);
});

test('Draft_ShorthandMissesOneSide_NamesTheSide', async ({ page }) => {
  await project(page, { body: TWO, css: '.x{color:red}\n.a{padding:1px}\np#a{padding-left:3px !important}' });
  await edit(page, '#a', 'color', 'blue', 'one');
  await page.evaluate(() => { const l = window.__logic, c = l.state.changes[0]; l.setState({ changes: [{ ...c, key: '0.0|padding', prop: 'padding', to: '8px', src: 'style.css|.a|2', ord: 1, scopedSel: null, conds: undefined, important: undefined }] }); });
  expect((await draft(page)).log).toContain('✗ style.css:2 padding — NO_EFFECT: no arquivo o valor de padding-left ficaria 3px, não 8px\n    vence: p#a { padding-left: 3px !important } (style.css:3) · o ajuste');
});

test('Draft_AuthorInlineWins_SaysSo', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a" style="color:red">a</p><p>b</p>', css: '.a{padding:1px}' });
  await edit(page, '#a', 'color', 'blue', 'one');
  expect((await draft(page)).log).toContain('NO_EFFECT: no arquivo o valor ficaria rgb(255, 0, 0), não rgb(0, 0, 255)\n    vence: style="" do elemento · o ajuste continua na lista');
});

test('Draft_OtherSheetApprovedBefore_IsReadFromTheDisk', async ({ page }) => {
  await project(page, { body: '<div id="p" class="p"><p id="a" class="a">a</p></div><p>b</p>', css: '.a{padding:1px !important}', man: { styles: ['style.css', 'two.css'] }, files: [['two.css', '.p{width:100px}']] });
  await edit(page, '#p', 'width', '200px', 'one');
  await approve(page);
  expect(await readDisk(page, 'two.css')).toContain('200px');
  await edit(page, '#a', 'paddingLeft', '50%', 'one');
  expect((await draft(page)).log).toContain('no arquivo o valor ficaria 1px, não 100px'); // half of the approved width
});

test('Draft_OneOfTwoRefused_WritesTheGoodOne', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await edit(page, '#a', 'color', 'blue', 'one');
  const res = await draft(page);
  expect(res).toMatchObject({ stage: 'draft', proof: true });
  expect(res.log).toContain('NO_EFFECT');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: ['paddingTop'], history: 1 });
  expect(await readDisk(page, 'style.css')).toBe('.a{padding:1px !important;color: blue}');
  expect(await page.evaluate(() => { const h = window.__logic.state.history[0]; return [h.changes, h.dom].map((l) => l.map((c) => c.prop)); })).toEqual([['color'], ['color']]);
  expect(await inline(page, '#a', 'paddingTop')).toBe('8px');
});

test('Draft_WholeFileRefused_OtherFileIsWrittenAndTheChangeStays', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT, man: { styles: ['style.css', 'two.css'] }, files: [['two.css', '.b{color:red}']] });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await edit(page, '#b', 'color', 'blue', 'one');
  expect((await draft(page)).stage).toBe('draft');
  expect(await listDisk(page)).not.toContain('style.design-draft.css');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: ['paddingTop'], history: 1 });
  expect([await readDisk(page, 'style.css'), await readDisk(page, 'two.css')]).toEqual([NO_EFFECT, '.b{color: blue}']);
});

test('Draft_RefusedThenRevertApproval_KeepsRefusedPreview', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await edit(page, '#a', 'color', 'blue', 'one');
  await draft(page);
  await approveDraft(page);
  await page.evaluate(async () => { const l = window.__logic; await l.rollback(l.state.history[0]); });
  expect(await readDisk(page, 'style.css')).toBe(NO_EFFECT);
  expect([await inline(page, '#a', 'paddingTop'), await inline(page, '#a', 'color')]).toEqual(['8px', '']);
  expect(await saved(page)).toMatchObject({ props: ['paddingTop'], history: 0 });
});

test('Draft_SideEffect_WarnsAndApproves', async ({ page }) => {
  await project(page, { body: '<p id="a" class="card">a</p><p id="b" class="card">b</p><p id="f" class="card featured">f</p>', css: '.card{padding:16px}\n.card.featured{padding-top:0}' });
  await edit(page, '#a', 'padding', '24px', 'all');
  const res = await draft(page);
  expect(res.stage).toBe('draft');
  expect(res.log).toContain('⚠ style.css:1 padding — SIDE_EFFECT: 1 elemento fora do ajuste também muda: p.card.featured');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  expect(await readDisk(page, 'style.css')).toContain('.card{padding: 24px}');
});

test('Draft_FiveSideElements_ShowsThreeAndTheRest', async ({ page }) => {
  const others = ['h2', 'h3', 'h4', 'h5', 'h6'].map((t) => `<${t} class="card featured">x</${t}>`).join('');
  await project(page, { body: '<p id="a" class="card">a</p><p id="b" class="card">b</p>' + others, css: '.card{padding:16px}\n.card.featured{padding-top:0}' });
  await edit(page, '#a', 'padding', '24px', 'all');
  expect((await draft(page)).log).toContain('SIDE_EFFECT: 5 elementos fora do ajuste também mudam: h2.card.featured, h3.card.featured, h4.card.featured +2');
});

test('Draft_InactiveMedia_IsUnproven', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 760 });
  await project(page, { body: TWO, css: '@media (max-width:700px){.a{padding-top:2px}}\n.b{color:red}' });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await page.setViewportSize({ width: 1280, height: 760 });
  await rescan(page);
  const res = await draft(page);
  expect(res.log).toContain('⚠ style.css:1 padding-top — UNPROVEN: a regra está numa @media inativa na largura atual');
  expect(res.log).not.toContain('NO_EFFECT');
  await approveDraft(page);
  expect(await readDisk(page, 'style.css')).toContain('.a{padding-top: 8px}');
});

for (const [name, tag, show, why] of [
  ['Draft_InsideModalDialog_IsUnproven', '<dialog id="d">', 'showModal', 'num diálogo aberto'],
  ['Draft_InsideOpenPopover_IsUnproven', '<div popover id="d">', 'showPopover', 'num popover aberto'],
]) {
  test(name, async ({ page }) => {
    await project(page, { body: `${tag}<p id="a" class="a">a</p></${tag.slice(1).split(/[ >]/)[0]}><p>b</p>`, css: '#d .a{color:green}\n.a{color:red;padding:1px !important}' });
    await page.evaluate((show) => window.__logic.mockRoot.querySelector('#d')[show](), show);
    await rescan(page);
    await edit(page, '#a', 'paddingTop', '8px', 'one'); // it would be refused outside
    const res = await draft(page);
    expect(res.log).toMatch(new RegExp(`⚠ style\\.css:\\d padding-top — UNPROVEN: o elemento está ${why}, que a cópia não reproduz`));
    expect(res.log).not.toContain('NO_EFFECT');
    await approveDraft(page);
    expect(await readDisk(page, 'style.css')).toContain('padding-top: 8px');
  });
}

test('Draft_SheetOutOfTheLayout_IsUnproven', async ({ page }) => {
  await project(page, { body: '<p data-src="app.css|.a|1" id="a">a</p><p>b</p>', css: '.z{color:red}', files: [['app.css', '.a{color:red}']] });
  await edit(page, '#a', 'color', 'blue', 'one');
  const res = await draft(page);
  expect(res.log).toContain('color — UNPROVEN: a folha não faz parte deste layout, e a cópia não a mostra');
  expect(await listDisk(page)).toContain('app.design-draft.css');
});

// A hand-authored mock (fixtures/traval): the elements carry data-src and an inline style, not the classes of the rules, so no copy applies the patched rule.
const link = (src, id, more = '') => `<p id="${id}" data-src="${src}"${more}>${id}</p>`;
const UNREACHED = 'padding-top — UNPROVEN: a regra não alcança o elemento no mock, e a cópia não mostra o efeito';

test('Draft_TravalAuthoredLink_WarnsAndIsWritten', async ({ page }) => {
  await connectFixture(page, 'traval');
  await act(page);
  const [change] = await edit(page, '[data-name=".tile"]', 'paddingTop', '13px', 'all');
  expect(change.src).toBe('src/styles/dashboard.css|.tile|147');
  await openSave(page);
  await page.getByRole('button', { name: /Gerar rascunho paralelo/ }).click();
  const approveButton = page.getByRole('button', { name: /Aprovar, substituir/ });
  await expect(approveButton).toBeVisible();
  const { log } = await saved(page);
  expect(log).toContain('⚠ src/styles/dashboard.css:147 padding-top — UNPROVEN: a regra não alcança 18 de 18 elementos no mock, e a cópia não mostra o efeito neles');
  expect(log).not.toMatch(/NO_EFFECT|SIDE_EFFECT/);
  await approveButton.click();
  await expect.poll(async () => (await saved(page)).stage).toBe('done');
  expect(await saved(page)).toMatchObject({ props: [], history: 1 });
  expect(await readDisk(page, 'src/styles/dashboard.css')).toMatch(/\n\.tile \{[^}]*padding-top: 13px;?\s*\}/);
});

test('Draft_AuthoredLinkOnlyThisOne_WarnsAndIsWritten', async ({ page }) => {
  await project(page, { body: '<div class="g">' + link('style.css|.a|1', 'a') + link('style.css|.a|1', 'b') + '</div><p>c</p>', css: '.a{padding-top:1px}\n.g{color:red}' });
  const [change] = await edit(page, '#a', 'paddingTop', '8px', 'one');
  expect(change).toMatchObject({ ord: null, ids: [expect.any(String)], scopedSel: expect.stringContaining('.a:nth-child(1)') });
  const { log } = await draft(page);
  expect(log).toContain(UNREACHED);
  expect(log).not.toContain('NO_EFFECT');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  expect(await readDisk(page, 'style.css')).toContain(change.scopedSel + ' {\n  padding-top: 8px;');
});

for (const [name, css, more, refusal] of [
  ['Good', '.a{padding-top:1px}', '', null],
  ['BeatenByImportant', '.a{padding:1px !important}', '', 'ficaria 1px, não 8px\n    vence: .a { padding: 1px !important } (style.css:1)'],
  ['BeatenByAuthorInline', '.a{padding-top:1px}', ' style="padding-top:3px"', 'ficaria 3px, não 8px\n    vence: style="" do elemento'],
]) {
  test(`Draft_AuthoredLinkOneTargetMatches${name}_ThatTargetIsProved`, async ({ page }) => {
    await project(page, { body: link('style.css|.a|1', 'a') + link('style.css|.a|1', 'b', ' class="a"' + more) + '<p>c</p>', css });
    const [change] = await edit(page, '#a', 'paddingTop', '8px', 'all');
    expect(change.ids).toHaveLength(2);
    const res = await draft(page);
    expect(res.log).toContain('padding-top — UNPROVEN: a regra não alcança 1 de 2 elementos no mock, e a cópia não mostra o efeito neles');
    if (refusal) expect(res.log).toContain('NO_EFFECT: no arquivo o valor ' + refusal); else expect(res.log).not.toContain('NO_EFFECT');
    expect(res.stage).toBe(refusal ? 'plan' : 'draft');
  });
}

test('Draft_AuthoredLinkToASelectorTheFileLacks_WarnsAndCreatesIt', async ({ page }) => {
  await project(page, { body: link('style.css|.zz|1', 'a', ' class="a"') + '<p>c</p>', css: '.a{padding:1px}' }); // the loader keeps the link: its line opens a rule of the element
  const [change] = await edit(page, '#a', 'paddingTop', '8px', 'one');
  expect(change.src).toBe('style.css|.zz|1');
  const { log } = await draft(page);
  expect(log).toContain(UNREACHED);
  expect(log).not.toContain('NO_EFFECT');
  expect(await readDisk(page, 'style.design-draft.css')).toContain('.zz {\n  padding-top: 8px;');
});

for (const [name, query, line, why] of [
  ['ActiveMedia', 'min-width:1px', 2, 'a regra não alcança o elemento no mock'],
  ['InactiveMedia', 'max-width:1px', 2, 'a regra está numa @media inativa na largura atual'],
  ['InactiveMediaByTheCommentAbove', 'max-width:1px', 1, 'a regra está numa @media inativa na largura atual'],
]) {
  test(`Draft_AuthoredLinkInto${name}_SaysWhy`, async ({ page }) => {
    await project(page, { body: link('style.css|.a|' + (line + 1), 'a') + '<p>c</p>', css: `@media (${query}){\n/* card */\n.a{padding-top:1px}\n}` });
    const [change] = await edit(page, '#a', 'paddingTop', '8px', 'one');
    expect(change.src).toBe('style.css|.a|' + (line + 1));
    const { log } = await draft(page);
    expect(log).toContain('UNPROVEN: ' + why);
    expect(log.match(/UNPROVEN|NO_EFFECT/g)).toHaveLength(1);
  });
}

// One selector the browser does not know drops the whole rule: written there, the edit shows nowhere.
for (const [name, attrs] of [['Unreached', ''], ['WithTheClass', ' class="btn"']]) {
  test(`Draft_AuthoredLinkToARuleTheBrowserDrops${name}_IsRefused`, async ({ page }) => {
    await project(page, { body: link('style.css|.btn|1', 'a', attrs) + '<p>c</p>', css: '.btn, .btn::-moz-focus-inner{padding-top:1px}' });
    const [change] = await edit(page, '#a', 'paddingTop', '8px', 'one');
    expect(change).toMatchObject({ src: 'style.css|.btn|1', ord: null });
    const { log, stage } = await draft(page);
    expect(log).toContain('padding-top — NO_EFFECT: no arquivo o valor ficaria 0px, não 8px');
    expect(log).not.toContain('UNPROVEN');
    expect(stage).toBe('plan');
  });
}

test('Draft_AuthoredLinkToTs_HasNoProofLine', async ({ page }) => {
  await project(page, { body: link('ui.ts|btn|1', 'a') + '<p>c</p>', css: '.a{padding-top:1px}' });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  expect((await draft(page)).log).not.toMatch(/UNPROVEN|NO_EFFECT/);
});

test('Draft_UnprovenBesideProven_NoSideEffectOfTheOther', async ({ page }) => {
  await project(page, { body: '<dialog id="d"><p id="m" class="m">m</p></dialog><p class="m">n</p><p id="b" class="b">b</p>', css: '.m{padding:1px}\n.b{padding:1px}' });
  await page.evaluate(() => window.__logic.mockRoot.querySelector('#d').showModal());
  await rescan(page);
  await edit(page, '#m', 'padding', '8px', 'all');
  await edit(page, '#b', 'padding', '9px', 'one');
  const res = await draft(page);
  expect(res.log).toContain('UNPROVEN');
  expect(res.log).not.toContain('SIDE_EFFECT');
});

test('Draft_TemplateChange_SaysTextOnly', async ({ page }) => {
  await open(page, 'dc-template');
  await act(page);
  const source = await readDisk(page, 'index.html');
  await edit(page, 'h1', 'fontSize', '22px', 'one');
  const res = await draft(page);
  expect(res).toMatchObject({ stage: 'draft' });
  expect(res.log).toContain('· index.html — prova só do texto: o template não é montado de novo');
  await approveDraft(page);
  expect(await readDisk(page, 'index.html')).toBe(source.replace('style="font-size:20px;margin:0"', 'style="font-size:22px;margin:0"'));
});

test('Draft_ProofThrows_WritesNothing', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'color', 'blue', 'one');
  const before = await listDisk(page);
  await page.evaluate(() => { window.__logic.styleFor = () => { throw new Error('forced'); }; });
  const res = await draft(page);
  expect(res).toMatchObject({ stage: 'plan', proof: false, props: ['color'] });
  expect(res.log).toContain('✗ a prova falhou: forced — nada foi gravado');
  expect(await listDisk(page)).toEqual(before);
  expect(await hosts(page)).toBe(0);
  expect(await page.evaluate(() => window.__logic.state.modal.drafting)).toBe(false);
});

test('Draft_ModalClosedWhileProving_WritesNothing', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'color', 'blue', 'one');
  const before = await listDisk(page);
  await startHeldDraft(page);
  await page.evaluate(() => new Promise((r) => window.__logic.setState({ modal: null }, r)));
  await releaseDraft(page);
  expect(await listDisk(page)).toEqual(before);
  expect(await hosts(page)).toBe(0);
  expect(await saved(page)).toMatchObject({ stage: null, props: ['color'] });
});

test('Draft_ReloadWhileProving_WritesNothing', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'color', 'blue', 'one');
  const before = await listDisk(page);
  await startHeldDraft(page);
  await page.evaluate(() => { window.__proofs = 0; const l = window.__logic, real = l.proveLayout.bind(l); l.proveLayout = (...a) => { window.__proofs++; return real(...a); }; return l.loadProject(); });
  await releaseDraft(page);
  expect(await listDisk(page)).toEqual(before);
  expect(await page.evaluate(() => window.__proofs)).toBe(0);
  expect(await hosts(page)).toBe(0);
  expect(await saved(page)).toMatchObject({ proof: false });
  expect((await saved(page)).stage).not.toBe('draft');
});

test('Draft_AllRefusedWithOtherLayout_KeepsItsStoredChanges', async ({ page }) => {
  const layouts = [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'two', name: 'Two', mock: 'two.html' }];
  await project(page, { body: TWO, css: NO_EFFECT, man: { layouts }, files: [['two.html', '<!doctype html><html><body>' + TWO + '</body></html>']] });
  const go = async (id) => { await act(page, 'switchLayout', id); await expect.poll(() => page.evaluate((id) => { const l = window.__logic; return l.state.project.layoutId === id && l.loadedSeq === l.loadSeq; }, id)).toBe(true); };
  const stored = () => page.evaluate(() => JSON.stringify(Object.entries(JSON.parse(localStorage.getItem('layers/v1/pending')).byProject).filter(([k]) => /two$/.test(k)).map(([k, v]) => [k, v.hash, v.changes])));
  await go('two');
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await go('main');
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  const before = await stored(), disk = await listDisk(page);
  expect(before).toContain('paddingTop');
  const res = await draft(page);
  expect(res).toMatchObject({ stage: 'plan', props: ['paddingTop'] });
  expect(res.log).toContain('NO_EFFECT');
  expect(await stored()).toBe(before);
  expect(await listDisk(page)).toEqual(disk);
});

test('Draft_DiscardAfterRefusal_PlanIsWhole', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await edit(page, '#a', 'color', 'blue', 'one');
  await draft(page);
  const plan = () => page.evaluate(() => window.__logic.planChanges().map((c) => c.prop));
  expect(await plan()).toEqual(['color']);
  await page.evaluate(async () => { const l = window.__logic; await l.discardDraft(); await new Promise((r) => l.setState({}, r)); });
  expect(await plan()).toEqual(['paddingTop', 'color']);
  expect(await saved(page)).toMatchObject({ stage: 'plan', proof: false });
  expect(await listDisk(page)).not.toContain('style.design-draft.css');
});

// x and z fail together, z and y too; x alone makes only y fail, so x keeps the values of the first round.
test('Draft_RefusedForAnotherChange_SaysTheValueIsOfAnEarlierPlan', async ({ page }) => {
  await project(page, { body: TWO, css: '.a{color:red;opacity:1;margin-top:0}' });
  for (const [prop, value] of [['color', 'blue'], ['opacity', '0.5'], ['marginTop', '4px']]) await edit(page, '#a', prop, value, 'one');
  await page.evaluate(() => {
    const l = window.__logic, el = l.mockRoot.querySelector('#a'), bad = { 'color,opacity,marginTop': ['color', 'marginTop'], 'color,opacity': ['opacity'], 'opacity,marginTop': ['marginTop'] };
    l.proveLayout = (ctx, list) => (bad[list.map((c) => c.prop).join()] || []).map((p) => { const c = list.find((x) => x.prop === p); return { el, prop: p.replace('T', '-t'), want: 'A', got: 'B', by: ctx.layoutId + '\n' + c.key, near: [] }; });
  });
  const { log } = await draft(page);
  expect(log).toContain('color — NO_EFFECT: no arquivo o valor ficaria B, não A (medido junto de outros ajustes recusados)');
  expect(log).toContain('margin-top — NO_EFFECT: no arquivo o valor ficaria B, não A\n');
});

// S12.2: Aprovar proves again only when a draft differs from the text that Gerar proved.
const writeDisk = (page, path, text) => page.evaluate(async ([path, text]) => { const w = await (await window.__proj.getFileHandle(path)).createWritable(); await w.write(text); await w.close(); }, [path, text]);
const PAD = '.a{color:red;padding-top:1px}';
const TWO_FILES = { man: { styles: ['style.css', 'two.css'] }, files: [['two.css', '.b{margin-top:1px}']] };
const lost = (file, what) => '✗ ' + file + ': o rascunho editado à mão tira o efeito de ' + what + ' — nada foi gravado neste arquivo';
const padded = async (page) => { await project(page, { body: TWO, css: PAD }); await edit(page, '#a', 'paddingTop', '8px', 'one'); await draft(page); };
const twoDrafts = async (page) => {
  await project(page, { body: TWO, css: PAD, ...TWO_FILES });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await edit(page, '#b', 'marginTop', '4px', 'one');
  await draft(page);
};

test('Approve_HandEditHarmless_WritesTheDraft', async ({ page }) => {
  await padded(page);
  const hand = '/* by hand */\n.a{color:red;padding-top: 8px}\n.z{color:blue}';
  await writeDisk(page, 'style.design-draft.css', hand);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [], history: 1 });
  expect(await readDisk(page, 'style.css')).toBe(hand);
  expect(await listDisk(page)).not.toContain('style.design-draft.css');
  expect(await hosts(page)).toBe(0);
});

test('Approve_HandEditKillsAChange_RefusesThatFile', async ({ page }) => {
  await padded(page);
  await writeDisk(page, 'style.design-draft.css', '.a{color:red}');
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'draft', props: ['paddingTop'], history: 0 });
  expect(res.log).toContain(lost('style.css', 'padding-top em .a'));
  expect(res.toast).toContain('Nada foi gravado: style.css (o rascunho editado à mão');
  expect(await readDisk(page, 'style.css')).toBe(PAD);
  expect(await readDisk(page, 'style.design-draft.css')).toBe('.a{color:red}');
  expect(await listDisk(page)).not.toContain('.design-history');
  expect(await hosts(page)).toBe(0);
});

test('Approve_TwoFilesOneKilled_WritesTheOther', async ({ page }) => {
  await twoDrafts(page);
  await writeDisk(page, 'two.design-draft.css', '.b{margin-top:1px}');
  await page.evaluate(() => {
    const l = window.__logic, calls = window.__calls = [], prove = l.proveSet.bind(l), write = l.writeText.bind(l);
    l.proveSet = async (changes, o) => { const r = await prove(changes, o); calls.push('proved ' + changes.map((c) => c.prop).join()); return r; };
    l.writeText = (path, text) => { calls.push('write ' + path.replace(/\.design-history\/.*/, 'history')); return write(path, text); };
  });
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', props: ['marginTop'], history: 1 });
  expect(res.log).toContain(lost('two.css', 'margin-top em .b'));
  expect(await page.evaluate(() => window.__calls)).toEqual(['proved paddingTop,marginTop', 'proved paddingTop', 'write history', 'write style.css']);
  expect([await readDisk(page, 'style.css'), await readDisk(page, 'two.css')]).toEqual(['.a{color:red;padding-top: 8px}', '.b{margin-top:1px}']);
  expect(await page.evaluate(() => { const h = window.__logic.state.history[0]; return [h.changes, h.dom].map((l) => l.map((c) => c.prop)); })).toEqual([['paddingTop'], ['paddingTop']]);
  // reverting the approval drops what it had written and keeps the refused change, once, with its preview
  await page.evaluate(async () => { const l = window.__logic; await l.rollback(l.state.history[0]); await new Promise((r) => l.setState({}, r)); });
  expect(await saved(page)).toMatchObject({ props: ['marginTop'], history: 0 });
  expect(await inline(page, '#b', 'marginTop')).toBe('4px');
});

test('Approve_HandEditMovesOthers_WarnsAndWrites', async ({ page }) => {
  await padded(page);
  const hand = '.a{color:red;padding-top:8px}\n.b{padding-top:9px}';
  await writeDisk(page, 'style.design-draft.css', hand);
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', history: 1 });
  expect(res.log).toContain('⚠ style.css:1 padding-top — SIDE_EFFECT: 1 elemento fora do ajuste também muda: p.b');
  expect(await readDisk(page, 'style.css')).toBe(hand);
});

test('Approve_UntouchedDraft_DoesNotProveAgain', async ({ page }) => {
  await padded(page);
  await page.evaluate(() => { window.__proofs = 0; const l = window.__logic, real = l.proveLayout.bind(l); l.proveLayout = (...a) => { window.__proofs++; return real(...a); }; });
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', history: 1 });
  expect(await page.evaluate(() => window.__proofs)).toBe(0);
});

// Refused together, but the child only fails while the parent's file is out of the edited draft.
test('Approve_EditedParentKilled_UntouchedChildFileIsWritten', async ({ page }) => {
  await project(page, { body: '<div id="p" class="p"><i class="k">a</i></div><p>c</p>', css: '.p{width:200px}', man: TWO_FILES.man, files: [['two.css', '.k{display:block;width:50%}']] });
  await edit(page, '#p', 'width', '300px', 'one');
  await edit(page, '.k', 'width', '40%', 'one');
  await draft(page);
  await writeDisk(page, 'style.design-draft.css', '.p{width:200px}');
  const res = await approveDraft(page);
  expect(res.log).toContain(lost('style.css', 'width em .p'));
  expect(res.log).not.toContain('✗ two.css');
  expect(await readDisk(page, 'two.css')).toContain('40%');
});

test('Approve_EditKillsTheOtherFile_ThatFileIsRefused', async ({ page }) => {
  await twoDrafts(page);
  const hand = '.b{margin-top:4px}\n.a{padding-top:2px !important}';
  await writeDisk(page, 'two.design-draft.css', hand);
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', props: ['paddingTop'], history: 1 });
  expect(res.log).toContain('✗ style.css: a edição à mão em two.css tira o efeito de padding-top em .a — nada foi gravado neste arquivo');
  expect([await readDisk(page, 'style.css'), await readDisk(page, 'two.css')]).toEqual([PAD, hand]);
});

test('Approve_PressedTwiceWhileProving_WritesOnce', async ({ page }) => {
  await padded(page);
  await writeDisk(page, 'style.design-draft.css', '.a{padding-top:8px}');
  await page.evaluate(async () => { const l = window.__logic; await Promise.all([l.approve(), l.approve()]); await new Promise((r) => l.setState({}, r)); });
  expect(await saved(page)).toMatchObject({ stage: 'done', history: 1 });
  expect(await listDisk(page, '.design-history')).toHaveLength(1);
  expect((await saved(page)).log).not.toContain('✗');
});

// The proof reads the sheets out of the plan: the hook acts in the middle of it.
const duringProof = (page, what) => page.evaluate((what) => {
  const l = window.__logic, real = l.readText.bind(l);
  l.readText = async (path, quiet) => {
    if (path === 'two.css') {
      l.readText = real;
      if (what === 'reload') await l.loadProject();
      else { await new Promise((r) => setTimeout(r, 20)); const w = await (await window.__proj.getFileHandle('style.css')).createWritable(); await w.write(what); await w.close(); }
    }
    return real(path, quiet);
  };
}, what);
const killable = async (page) => {
  await project(page, { body: TWO, css: PAD, ...TWO_FILES });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await draft(page);
  await writeDisk(page, 'style.design-draft.css', '.a{padding-top:8px}');
};

test('Approve_ReloadWhileProving_WritesNothing', async ({ page }) => {
  await killable(page);
  await duringProof(page, 'reload');
  const res = await approveDraft(page);
  expect(res).toMatchObject({ history: 0 });
  expect(res.log).toContain('✗ o projeto foi recarregado durante a prova — nada foi gravado');
  expect(await readDisk(page, 'style.css')).toBe(PAD);
  expect(await hosts(page)).toBe(0);
});

test('Approve_FileChangedWhileProving_IsNotOverwritten', async ({ page }) => {
  await killable(page);
  await duringProof(page, '.a{color:green}');
  const res = await approveDraft(page);
  expect(res).toMatchObject({ history: 0, stage: 'draft' });
  expect(res.log).toContain('mudou fora do LAYERS');
  expect(await readDisk(page, 'style.css')).toBe('.a{color:green}');
});

test('Approve_ProofThrows_WritesNothing', async ({ page }) => {
  await padded(page);
  await writeDisk(page, 'style.design-draft.css', '.a{padding-top:8px}');
  await page.evaluate(() => { window.__logic.styleFor = () => { throw new Error('forced'); }; });
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'draft', history: 0 });
  expect(res.log).toContain('✗ a prova falhou: forced — nada foi gravado');
  expect(await readDisk(page, 'style.css')).toBe(PAD);
});

const close = (page) => page.evaluate(() => new Promise((r) => window.__logic.setState({ modal: null }, r)));
const refusedByHand = async (page) => {
  await padded(page);
  await writeDisk(page, 'style.design-draft.css', '.a{color:red}');
  expect((await approveDraft(page)).log).toContain(lost('style.css', 'padding-top em .a'));
};

test('Approve_RefusedThenGerarAgain_KeepsTheHandEdit', async ({ page }) => {
  await refusedByHand(page);
  await close(page);
  const res = await draft(page);
  expect(res.log).toMatch(/style\.design-draft\.css mudou fora do LAYERS/);
  expect(await readDisk(page, 'style.design-draft.css')).toBe('.a{color:red}');
  expect(await readDisk(page, 'style.css')).toBe(PAD);
});

test('Approve_RefusedThenDiscard_RemovesTheDraftOfTheRun', async ({ page }) => {
  await refusedByHand(page);
  await page.evaluate(async () => { const l = window.__logic; await l.discardDraft(); await new Promise((r) => l.setState({}, r)); });
  expect((await saved(page)).log).toContain('· rascunho removido: style.design-draft.css');
  expect(await listDisk(page)).not.toContain('style.design-draft.css');
});

// Both drafts edited; the child's change only fails because of the parent's file.
test('Approve_TwoEditedFilesOneCause_RefusesOnlyTheCause', async ({ page }) => {
  await project(page, { body: '<div id="p" class="p"><i class="k">a</i></div><p>c</p>', css: '.p{width:200px}', man: TWO_FILES.man, files: [['two.css', '.k{display:block;width:50%}']] });
  await edit(page, '#p', 'width', '300px', 'one');
  await edit(page, '.k', 'width', '40%', 'one');
  await draft(page);
  await writeDisk(page, 'style.design-draft.css', '.p{width:200px}');
  const child = '/* by hand */\n.k{display:block;width: 40%}';
  await writeDisk(page, 'two.design-draft.css', child);
  const res = await approveDraft(page);
  expect(res.log).toContain(lost('style.css', 'width em .p'));
  expect(res.log).not.toContain('✗ two.css');
  expect(await readDisk(page, 'two.css')).toBe(child);
  expect(await readDisk(page, 'style.css')).toBe('.p{width:200px}');
});

// One edited draft also kills the change of another edited file.
test('Approve_TwoEditedFilesBothFailing_RefusesTheCauseFirstAndProvesAgain', async ({ page }) => {
  await twoDrafts(page);
  await writeDisk(page, 'style.design-draft.css', '.a{color:red}\n.b{margin-top:2px !important}');
  await writeDisk(page, 'two.design-draft.css', '/* by hand */\n.b{margin-top: 4px}');
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', props: ['paddingTop'], history: 1 });
  expect(res.log).toContain(lost('style.css', 'padding-top em .a'));
  expect(res.log).not.toContain('✗ two.css');
  expect(await readDisk(page, 'two.css')).toBe('/* by hand */\n.b{margin-top: 4px}');
});

// An ordinary change whose target left the rule after the edit: "Usar a página" took a class off, and the rule in the file applies again when it is back.
const flips = (...list) => ({ interactions: [{ key: 'k', label: 'Classe', groups: [{ label: 'g', items: list.map(([selector, name]) => ({ label: name, class: { selector, name } })) }] }] });
// Presses an action of Interagir. scan:false leaves the scan that follows it for later, as when Salvar is pressed at once.
const flip = async (page, name, { scan = true } = {}) => {
  await page.evaluate(async ({ name, scan }) => {
    const l = window.__logic; await new Promise((r) => l.setState({ interSel: 'k' }, r));
    l.renderVals().interGroups.flatMap((g) => g.items).find((i) => i.label === name).go(); if (!scan) clearTimeout(l.scanT);
  }, { name, scan });
  if (scan) await rescan(page);
};
const TAB = { body: '<p id="a" class="tab active">a</p><p>b</p>', css: '.tab{padding-top:1px}\n.tab.active{padding-top:2px}', man: flips(['#a', 'active']) };
const LEFT = 'UNPROVEN: a regra não alcança mais o elemento, e a cópia não mostra o efeito';
const NO_LONGER = (n, of) => `UNPROVEN: a regra não alcança mais ${n} de ${of} elementos, e a cópia não mostra o efeito neles`;

for (const [name, scan] of [['', true], ['BeforeTheScan', false]]) {
  test(`Draft_TargetLostItsClass${name}_WarnsAndIsWritten`, async ({ page }) => {
    await project(page, TAB);
    const [change] = await edit(page, '#a', 'paddingTop', '8px', 'one');
    expect(change).toMatchObject({ src: 'style.css|.tab.active|2', ord: 1, scopedSel: null });
    await flip(page, 'active', { scan });
    expect(await page.evaluate(() => window.__logic.mockRoot.querySelector('#a').className)).toBe('tab');
    const { log } = await draft(page);
    expect(log).toContain('⚠ style.css:2 padding-top — ' + LEFT);
    expect(log).not.toMatch(/NO_EFFECT|SIDE_EFFECT/);
    expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [], history: 1 });
    expect(await readDisk(page, 'style.css')).toBe('.tab{padding-top:1px}\n.tab.active{padding-top: 8px}');
  });
}

const GROUP = { body: ['a', 'b', 'c'].map((id) => `<p id="${id}" class="t on">${id}</p>`).join(''), css: '.t.on{padding-top:1px}\n.hard{padding-top:5px !important}\n#b{color:red !important}', man: flips(['#a', 'on'], ['#c', 'hard']) };
test('Draft_OneOfTheGroupLostItsClass_TheOthersAreProved', async ({ page }) => {
  await project(page, GROUP);
  const [change] = await edit(page, '#b', 'paddingTop', '8px', 'all');
  expect(change.ids).toHaveLength(3);
  await flip(page, 'on');
  await page.evaluate(() => { const l = window.__logic, real = l.proveLayout.bind(l); window.__proved = []; l.proveLayout = (ctx, list, ...a) => { window.__proved.push(list.map((c) => c.ids.map((i) => ctx.els[i].id).join(''))); return real(ctx, list, ...a); }; });
  const { log } = await draft(page);
  expect(await page.evaluate(() => window.__proved)).toEqual([['bc']]);
  expect(log).toContain(NO_LONGER(1, 3));
  expect(log).not.toMatch(/NO_EFFECT|SIDE_EFFECT/);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  expect(await readDisk(page, 'style.css')).toContain('.t.on{padding-top: 8px}');
});

test('Draft_OneOfTheGroupLostItsClassAndAnotherLoses_IsRefused', async ({ page }) => {
  await project(page, GROUP);
  await edit(page, '#b', 'paddingTop', '8px', 'all');
  await flip(page, 'on'); await flip(page, 'hard');
  const res = await draft(page);
  expect(res).toMatchObject({ stage: 'plan', props: ['paddingTop'] });
  expect(res.log).toContain('NO_EFFECT: no arquivo o valor ficaria 5px, não 8px\n    vence: .hard { padding-top: 5px !important }');
  expect(res.log).toContain(NO_LONGER(1, 3));
});

test('Draft_GroupWithALostTargetBesideARefusal_IsKept', async ({ page }) => { // the refusal takes the plan through every round of settleProof
  await project(page, { ...GROUP, css: GROUP.css.replace('.t.on{padding-top:1px}', '.t.on{padding-top:1px;margin:0 !important}') });
  await edit(page, '#b', 'paddingTop', '8px', 'all');
  await page.evaluate(async () => { const l = window.__logic, c = l.state.changes[0]; await new Promise((r) => l.setState({ changes: [c, { ...c, key: c.id + '|marginTop', prop: 'marginTop', to: '7px', ids: [...c.ids], fromInline: {} }] }, r)); });
  await flip(page, 'on');
  const res = await draft(page);
  expect(res.stage).toBe('draft');
  expect(res.log).toContain('margin-top — NO_EFFECT');
  expect(res.log).not.toContain('padding-top — NO_EFFECT');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: ['marginTop'] });
  expect(await readDisk(page, 'style.css')).toContain('padding-top: 8px');
});

for (const [name, rule, wrote] of [['Harmless', '.t.on{padding-top: 8px; color: green}', true], ['KillsTheOthers', '.t.on{padding-top: 1px}', false]]) {
  test(`Approve_HandEdit${name}WithALostTarget_ProvesTheOthers`, async ({ page }) => {
    await project(page, GROUP);
    await edit(page, '#b', 'paddingTop', '8px', 'all');
    await flip(page, 'on');
    await draft(page);
    const text = GROUP.css.replace('.t.on{padding-top:1px}', rule);
    await writeDisk(page, 'style.design-draft.css', text);
    const res = await approveDraft(page);
    expect(await readDisk(page, 'style.css')).toBe(wrote ? text : GROUP.css);
    expect(res).toMatchObject(wrote ? { stage: 'done', props: [] } : { props: ['paddingTop'], history: 0 });
    if (!wrote) expect(res.log).toContain(lost('style.css', 'padding-top em .t.on'));
  });
}

// A selector the plan makes ("Só este", a rule for an element without one) must reach its element: missing it is what the proof is for.
test('Draft_OrdinaryGeneratedSelectorMissesItsElement_IsRefused', async ({ page }) => {
  await project(page, { body: '<div id="g" class="g"><p id="a" class="a">a</p><p class="a">b</p></div><p>c</p>', css: '.g{color:red}\n.a{padding-top:1px}', man: flips(['#g', 'g']) });
  const [change] = await edit(page, '#a', 'paddingTop', '8px', 'one');
  expect(change).toMatchObject({ ord: 1, scopedSel: '.g > .a:nth-child(1)' });
  await flip(page, 'g');
  const res = await draft(page);
  expect(res.stage).toBe('plan');
  expect(res.log).toContain('NO_EFFECT: no arquivo o valor ficaria 1px, não 8px');
  expect(res.log).not.toContain('UNPROVEN');
});

test('Draft_NewRuleMissesItsElement_IsRefused', async ({ page }) => {
  await project(page, { body: '<p id="a">a</p><p>b</p>', css: '.x{color:red}' });
  const [change] = await edit(page, '#a', 'paddingTop', '8px', 'one');
  expect(change).toMatchObject({ ord: null, src: 'style.css|' + change.scopedSel + '|' });
  await page.evaluate(() => { const l = window.__logic, [c] = l.state.changes, sel = 'body > p:nth-of-type(9)'; return new Promise((r) => l.setState({ changes: [{ ...c, src: 'style.css|' + sel + '|', scopedSel: sel }] }, r)); }); // no gesture moves an element
  const res = await draft(page);
  expect(res.stage).toBe('plan');
  expect(res.log).toContain('NO_EFFECT');
  expect(res.log).not.toContain('UNPROVEN');
});

// S12.2: the stored changes of the layouts that are not on the stage are proved on copies of their own page.
const page2 = (body) => ['two.html', `<!doctype html><html><body>${body}</body></html>`];
const go = async (page, id) => { await act(page, 'setState', { modal: null }); await act(page, 'switchLayout', id); await expect.poll(() => page.evaluate((id) => { const l = window.__logic; return !!l.state.project && l.state.project.layoutId === id && l.loadedSeq === l.loadSeq; }, id)).toBe(true); await page.evaluate(() => new Promise((r) => window.__logic.setState({}, r))); };
const LAYOUTS = [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'two', name: 'Two', mock: 'two.html' }];
// Two layouts over style.css; edits = [layout, selector, prop, value, scope][] in that order. Ends on Main.
async function twoLayouts(page, { body = TWO, two = TWO, css, edits, man = {}, files = [] }) {
  const more = '<p class="x">x</p>'; // an only child of <body> would be the root of the page
  await project(page, { body: body + more, css, man: { layouts: LAYOUTS, ...man }, files: [page2(two + more), ...files] });
  let at = 'main';
  for (const [id, sel, prop, value, scope = 'one'] of edits) { if (id !== at) await go(page, at = id); await edit(page, sel, prop, value, scope); }
  if (at !== 'main') await go(page, 'main');
}
const storedOf = (page, id) => page.evaluate((id) => {
  const l = window.__logic, by = JSON.parse(localStorage.getItem('layers/v1/pending') || '{"byProject":{}}').byProject, e = by[l.baseKey + (id === 'main' ? '' : '|' + id)];
  return e ? e.changes.map((c) => [c.prop, c.to, c.src]) : null;
}, id);
const tmpHosts = (page) => page.evaluate(() => document.querySelectorAll('[data-proof-host], [data-lod-host]').length);
const badge = (page) => page.evaluate(() => [window.__logic.badgeText(), { ...window.__logic.state.layoutPend }, { ...window.__logic.state.layoutBadges }]);

test('Proof_OtherLayoutGood_IsWritten', async ({ page }) => {
  await twoLayouts(page, { two: '<p id="z" class="z">z</p>', css: '.a{color:red}\n.z{color:red}', edits: [['two', '#z', 'color', 'blue']] });
  await page.evaluate(() => { const l = window.__logic, real = l.proveLayout.bind(l); window.__proved = []; l.proveLayout = (ctx, list, ...a) => { window.__proved.push([ctx.layoutId, list.map((c) => c.prop).join(), ctx.els[list[0].ids[0]].id]); return real(ctx, list, ...a); }; });
  const res = await draft(page);
  expect(await page.evaluate(() => window.__proved)).toEqual([['two', 'color', 'z']]);
  expect(res.log).not.toMatch(/NO_EFFECT|SIDE_EFFECT|UNPROVEN/);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', history: 1 });
  expect(await readDisk(page, 'style.css')).toBe('.a{color:red}\n.z{color: blue}');
  expect(await storedOf(page, 'two')).toBe(null);
  expect(await tmpHosts(page)).toBe(0);
});

test('Proof_AuthoredLinkInOtherLayout_WarnsWithItsName', async ({ page }) => {
  await twoLayouts(page, { two: link('style.css|.z|2', 'z'), css: '.a{color:red}\n.z{padding-top:1px}', edits: [['two', '#z', 'paddingTop', '8px']] });
  const { log } = await draft(page);
  expect(log).toContain('⚠ style.css:2 padding-top [Two] — UNPROVEN: a regra não alcança o elemento no mock');
  expect(log).not.toContain('NO_EFFECT');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', history: 1 });
  expect(await readDisk(page, 'style.css')).toBe('.a{color:red}\n.z{padding-top: 8px}');
  expect(await storedOf(page, 'two')).toBe(null);
});

test('Proof_ClassOnlyInteragirGaveInOtherLayout_WarnsWithItsName', async ({ page }) => { // the page of Two is mounted again, without what Interagir did there
  const two = '<p id="z" class="z">z</p>', css = '.a{color:red}\n.z.on{padding-top:1px}';
  await project(page, { body: TWO, css, man: { layouts: LAYOUTS, ...flips(['#z', 'on']) }, files: [page2(two + '<p class="x">x</p>')] });
  await go(page, 'two');
  await flip(page, 'on');
  expect((await edit(page, '#z', 'paddingTop', '8px', 'one'))[0]).toMatchObject({ src: 'style.css|.z.on|2', ord: 1 });
  await go(page, 'main');
  expect((await draft(page)).log).toContain('⚠ style.css:2 padding-top [Two] — ' + LEFT);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', history: 1 });
  expect(await readDisk(page, 'style.css')).toContain('.z.on{padding-top: 8px}');
});

test('Proof_OtherLayoutNoEffect_NamesTheLayout', async ({ page }) => {
  await twoLayouts(page, { two: '<p id="z" class="z">z</p>', css: '.a{color:red}\n.z{padding:1px !important}', edits: [['main', '#a', 'color', 'blue'], ['two', '#z', 'paddingTop', '8px']] });
  const res = await draft(page);
  expect(res.log).toContain('✗ style.css:2 padding-top [Two] — NO_EFFECT: no arquivo o valor ficaria 1px, não 8px\n    vence: .z { padding: 1px !important } (style.css:2) · o ajuste continua na lista');
  expect(await readDisk(page, 'style.design-draft.css')).toBe('.a{color: blue}\n.z{padding:1px !important}');
});

test('Proof_SameIdOtherElement_NoFalseRefusal', async ({ page }) => {
  await twoLayouts(page, { two: '<p id="b" class="b">b</p><p id="a" class="a">a</p>', css: '.a{color:red}\n.b{padding:1px}', edits: [['main', '#a', 'color', 'blue'], ['two', '#b', 'paddingTop', '8px'], ['two', '#a', 'color', 'blue']] });
  const res = await draft(page);
  expect(res.log).not.toContain('NO_EFFECT');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  expect(await readDisk(page, 'style.css')).toMatch(/\.a\{color: blue\}\n\.b\{padding:1px;\s*padding-top: 8px;?\s*\}/);
});

const N = '<p id="n" class="n">n</p>';
const ORDER = { body: N, two: N, css: '.n{color:red}', edits: [['main', '#n', 'marginTop', '5px'], ['main', '#n', 'margin', '4px'], ['two', '#n', 'margin', '4px'], ['two', '#n', 'marginTop', '5px']] };
test('Proof_MergeOrderDiffers_IsRefused', async ({ page }) => {
  await twoLayouts(page, ORDER);
  const res = await draft(page);
  expect(res.log).toContain('margin — NO_EFFECT: no arquivo o valor de margin-top ficaria 5px, não 4px');
  expect(res.log.match(/NO_EFFECT/g)).toHaveLength(1);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: ['margin'] });
  expect(await readDisk(page, 'style.css')).toMatch(/^\.n\{color:red;\s*margin-top: 5px;?\s*\}$/);
  expect((await storedOf(page, 'two')).map((c) => c[0])).toEqual(['margin']);
});

test('Proof_SameKeyInTwoLayouts_RefusesOnlyOne', async ({ page }) => {
  await twoLayouts(page, { body: '<p id="a" class="a">a</p>', two: '<p id="b" class="b">b</p>', css: '.a{padding:1px}\n.b{padding:1px !important}', edits: [['main', '#a', 'paddingTop', '8px'], ['two', '#b', 'paddingTop', '9px']] });
  await openSave(page);
  expect(await page.evaluate(() => new Set(window.__logic.state.modal.set.changes.map((c) => c.key)).size)).toBe(1);
  const res = await draft(page);
  expect(res.log).toContain('padding-top [Two] — NO_EFFECT');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  const css = await readDisk(page, 'style.css');
  expect(css).toContain('padding-top: 8px'); expect(css).not.toContain('9px');
  expect((await storedOf(page, 'two')).map((c) => c.slice(0, 2))).toEqual([['paddingTop', '9px']]);
});

test('Proof_RefusedInOneLayout_LeavesTheWholePlan', async ({ page }) => {
  const two = '<p id="b" class="b">b</p><p id="a" class="a" style="padding-top:3px">a</p>';
  await twoLayouts(page, { two, css: '.a{padding-top:1px}\n.b{color:red}', edits: [['main', '#a', 'paddingTop', '8px'], ['two', '#a', 'paddingTop', '8px'], ['two', '#b', 'color', 'blue']] });
  const res = await draft(page);
  expect(res.log).toContain('padding-top [Two] — NO_EFFECT: no arquivo o valor ficaria 3px, não 8px');
  expect(res.log).toContain('vence: style="" do elemento');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: ['paddingTop'] });
  expect(await readDisk(page, 'style.css')).toBe('.a{padding-top:1px}\n.b{color: blue}');
  expect((await storedOf(page, 'two')).map((c) => c.slice(0, 2))).toEqual([['paddingTop', '8px']]);
  expect(await badge(page)).toEqual(['(2)', { two: 1 }, { two: 1 }]);
});

test('Proof_ForeignChangeMovesActive_OneLinePerLayout', async ({ page }) => {
  await twoLayouts(page, { body: TWO + '<p class="b">c</p>', two: '<p id="b" class="b">b</p>', css: '.a{color:red}\n.b{color:red;margin-top:0}', edits: [['main', '#a', 'color', 'blue'], ['two', '#b', 'color', 'green'], ['two', '#b', 'marginTop', '4px']] });
  const res = await draft(page);
  expect(res.log.split('\n').filter((l) => l.includes('SIDE_EFFECT'))).toEqual(['⚠ Main — SIDE_EFFECT: 2 elementos também mudam, por ajustes de outro layout']);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
});

// The parent's width comes from the other layout: the child's own % still gives what its preview promises there.
test('Proof_ForeignParentWidth_ChildIsNotRefused', async ({ page }) => {
  const body = '<div id="p" class="p"><i id="k" class="k">a</i></div><p>c</p>';
  await twoLayouts(page, { body, two: body, css: '.p{width:200px}\n.k{display:block;width:50%}', edits: [['main', '#k', 'width', '40%'], ['two', '#p', 'width', '300px']] });
  const res = await draft(page);
  expect(res.log).not.toContain('NO_EFFECT');
  expect(res.log).toContain('⚠ Main — SIDE_EFFECT: 2 elementos também mudam, por ajustes de outro layout');
  expect(res.log).toContain('⚠ Two — SIDE_EFFECT: 1 elemento também muda, por ajustes de outro layout');
});

test('Proof_ConflictLoser_UsesTheWinnerValue', async ({ page }) => {
  await twoLayouts(page, { css: '.a{padding-top:1px}', edits: [['main', '#a', 'paddingTop', '8px'], ['two', '#a', 'paddingTop', '9px']] });
  const res = await draft(page);
  expect(res.log).toContain('conflito em style.css');
  expect(res.log).not.toContain('NO_EFFECT');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  expect(await readDisk(page, 'style.css')).toBe('.a{padding-top: 8px}');
});

test('Proof_LayoutWithoutChange_IsNotProved', async ({ page }) => {
  await twoLayouts(page, { css: '.a{color:red}', edits: [['main', '#a', 'color', 'blue']] });
  await page.evaluate(() => { const l = window.__logic, real = l.buildMockDom.bind(l); window.__built = 0; l.buildMockDom = (...a) => { window.__built++; return real(...a); }; });
  await draft(page);
  expect(await page.evaluate(() => window.__built)).toBe(0);
});

// The blocks move (a declaration goes into the first one), so the kept change has to follow its block.
const STAYS = { two: '<p id="b" class="b">b</p><p id="z" class="z">z</p>', css: '.a{\n  color:red\n}\n.z{padding:1px !important}', edits: [['main', '#a', 'color', 'blue'], ['main', '#a', 'marginTop', '4px'], ['two', '#z', 'paddingTop', '8px']] };
test('Approve_RefusedInOtherLayout_StaysStored', async ({ page }) => {
  await twoLayouts(page, STAYS);
  expect(await draft(page)).toMatchObject({ stage: 'draft' });
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [], history: 1 });
  expect(await storedOf(page, 'two')).toEqual([['paddingTop', '8px', 'style.css|.z|5']]);
  expect(await badge(page)).toEqual(['(1)', { two: 1 }, { two: 1 }]);
  expect(await page.evaluate(() => window.__logic.undoS.length)).toBe(0);
  await go(page, 'two');
  const res = await saved(page);
  expect(res).toMatchObject({ props: ['paddingTop'] });
  expect(res.toast).toContain('1 ajuste(s) restaurado(s)'); expect(res.toast).not.toContain('mudou');
  expect(await inline(page, '#z', 'paddingTop')).toBe('8px');
  expect(await page.evaluate(() => { const l = window.__logic, c = l.state.changes[0]; return [c.ord, l.origin.block('style.css', c.ord).sels[0].selector, l.origin.block('style.css', c.ord).line]; })).toEqual([1, '.z', 5]);
  // it is proved again, and a step made here survives a round trip
  expect((await draft(page)).log).toContain('NO_EFFECT');
  await page.evaluate(() => new Promise((r) => window.__logic.setState({ modal: null }, r)));
  await edit(page, '#b', 'color', 'blue', 'one');
  await go(page, 'main'); await go(page, 'two');
  expect(await page.evaluate(() => window.__logic.undoS.map((x) => x.layoutId))).toEqual(['two']);
});

// The layout without a suffix in the storage: 'main', stored under the project's base.
test('Approve_RefusedInMain_StaysUnderTheBaseKey', async ({ page }) => {
  await twoLayouts(page, { css: '.a{padding:1px !important;color:red}\n.b{color:red}', edits: [['main', '#a', 'paddingTop', '8px'], ['two', '#b', 'color', 'blue']] });
  await go(page, 'two');
  await draft(page);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  expect((await storedOf(page, 'main')).map((c) => c[0])).toEqual(['paddingTop']);
  await go(page, 'main');
  expect(await saved(page)).toMatchObject({ props: ['paddingTop'] });
});

test('Approve_OtherLayoutChangedAfterThePlan_KeepsTheOldEntryAndSaysSo', async ({ page }) => {
  await twoLayouts(page, STAYS);
  await draft(page);
  const before = await storedOf(page, 'two');
  await writeDisk(page, 'two.html', '<!doctype html><html><body><p>new</p>' + STAYS.two + '</body></html>');
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', history: 1 });
  expect(res.log).toContain('⚠ pendências de Two não regravadas (fonte mudou); podem ser descartadas ao abrir o layout');
  expect(await storedOf(page, 'two')).toEqual(before);
  expect((await badge(page))[1]).toEqual({ two: 1 });
});

test('Approve_StorageFullOnRewrite_SaysSo', async ({ page }) => {
  await twoLayouts(page, STAYS);
  await draft(page);
  await page.evaluate(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'layers/v1/pending') throw new Error('full'); return real.call(this, k, v); }; });
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', history: 1 });
  expect(res.log).toContain('⚠ pendências de Two não regravadas (armazenamento cheio)');
  expect((await badge(page))[1]).toEqual({});
});

test('Draft_OtherLayoutGone_SkipsItAndKeepsItsChanges', async ({ page }) => {
  await twoLayouts(page, { two: '<p id="b" class="b">b</p><p id="a" class="a">a</p>', css: '.a{color:red;margin-top:0}\n.b{color:red}', edits: [['main', '#a', 'color', 'blue'], ['main', '#a', 'marginTop', '4px'], ['two', '#a', 'color', 'blue'], ['two', '#b', 'color', 'green']] });
  await openSave(page);
  await page.evaluate(() => window.__proj.removeEntry('two.html'));
  await page.evaluate(async () => { const l = window.__logic; await l.makeDraft(); await new Promise((r) => l.setState({}, r)); });
  const { log } = await saved(page);
  expect(log).toContain('⚠ 2 pendências de Two não aplicadas (layout indisponível); podem ser descartadas ao abrir o layout se a fonte compartilhada mudou');
  expect(log).toContain('✗ style.css:1 color — não gravado: o ajuste também é de Two (layout indisponível) · continua na lista');
  expect(log.match(/não gravado/g), 'a change that only Two has is in the line above').toHaveLength(1);
  expect(await readDisk(page, 'style.design-draft.css')).toBe('.a{color:red;margin-top: 4px}\n.b{color:red}');
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: ['color'] });
  expect(await storedOf(page, 'two')).toHaveLength(2);
  expect(await tmpHosts(page)).toBe(0);
});

test('Draft_ReloadWhileReadingTheOtherLayout_LeavesNoHost', async ({ page }) => {
  await twoLayouts(page, STAYS);
  await openSave(page);
  const before = await listDisk(page);
  await page.evaluate(async () => {
    const l = window.__logic, real = l.buildMockDom.bind(l);
    l.buildMockDom = async (man, layout, opts) => { const mb = await real(man, layout, opts); if (!(opts && opts.active)) { l.buildMockDom = real; await l.loadProject(); } return mb; };
    await l.makeDraft();
  });
  expect(await listDisk(page)).toEqual(before);
  expect(await tmpHosts(page)).toBe(0);
});

test('Draft_ProofOfTheOtherLayoutThrows_LeavesNoHost', async ({ page }) => {
  await twoLayouts(page, STAYS);
  await page.evaluate(() => { const l = window.__logic, real = l.proveLayout.bind(l); l.proveLayout = (ctx, ...a) => { if (ctx.layoutId === 'two') throw new Error('boom'); return real(ctx, ...a); }; });
  const res = await draft(page);
  expect(res).toMatchObject({ stage: 'plan' });
  expect(res.log).toContain('✗ a prova falhou: boom — nada foi gravado');
  expect(await tmpHosts(page)).toBe(0);
});

test('Draft_MountingTheOtherLayoutThrows_LeavesNoHost', async ({ page }) => {
  await twoLayouts(page, STAYS);
  await openSave(page);
  await page.evaluate(async () => { // every element of another layout is outside the stage's page
    const l = window.__logic, real = l.matchOn; l.matchOn = function (o, el) { if (!l.pageEls().includes(el)) throw new Error('boom'); return real.call(l, o, el); };
    await l.makeDraft();
  });
  expect((await saved(page)).log).toContain('de Two não aplicada (layout indisponível)');
  expect(await tmpHosts(page)).toBe(0);
});

const TWO_SHEETS = { two: '<p id="b" class="b">b</p>', css: PAD, ...TWO_FILES, edits: [['main', '#a', 'paddingTop', '8px'], ['two', '#b', 'marginTop', '4px']] };
test('Approve_HandEditKillsAnotherLayoutsChange_RefusesThatFileAndKeepsIt', async ({ page }) => {
  await twoLayouts(page, { ...TWO_SHEETS, man: TWO_FILES.man });
  await draft(page);
  await writeDisk(page, 'two.design-draft.css', '.b{margin-top:1px}');
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', props: [], history: 1 });
  expect(res.log).toContain(lost('two.css', 'margin-top em .b [Two]'));
  expect([await readDisk(page, 'style.css'), await readDisk(page, 'two.css')]).toEqual(['.a{color:red;padding-top: 8px}', '.b{margin-top:1px}']);
  await go(page, 'two');
  expect(await saved(page)).toMatchObject({ props: ['marginTop'] });
});

test('Approve_HandEditedFileWritten_DropsTheRefusedOfItsBlocksWithNotice', async ({ page }) => {
  await twoLayouts(page, STAYS);
  await draft(page);
  await writeDisk(page, 'style.design-draft.css', '.a{color:blue;margin-top:4px}\n.x{color:red}\n.z{padding:1px !important}');
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', history: 1 });
  expect(res.log).toContain('⚠ 1 pendência de Two retirada: os blocos do CSS gravado mudaram de lugar');
  expect(await storedOf(page, 'two')).toBe(null);
  expect((await badge(page))[1]).toEqual({});
});

test('Approve_FileRefusedInAnEarlierRound_IsNotBlamedLater', async ({ page }) => {
  const abc = '<p id="a" class="a">a</p><p id="b" class="b">b</p><p id="c" class="c">c</p>';
  await project(page, { body: abc, css: '.a{padding-top:1px}', man: { styles: ['style.css', 'two.css', 'three.css'] }, files: [['two.css', '.b{margin-top:1px}'], ['three.css', '.c{color:red}']] });
  await edit(page, '#a', 'paddingTop', '8px', 'one'); await edit(page, '#b', 'marginTop', '4px', 'one'); await edit(page, '#c', 'color', 'blue', 'one');
  await draft(page);
  await writeDisk(page, 'style.design-draft.css', '.a{padding-top:1px}');
  await writeDisk(page, 'three.design-draft.css', '.c{color:blue}\n.b{margin-top:2px !important}');
  const res = await approveDraft(page);
  expect(res.log).toContain(lost('style.css', 'padding-top em .a'));
  expect(res.log).toContain('✗ two.css: a edição à mão em three.css tira o efeito de margin-top em .b');
});

test('Approve_RewriteThrows_TheWrittenFileStillEntersTheHistory', async ({ page }) => {
  await twoLayouts(page, STAYS);
  await draft(page);
  await page.evaluate(() => { window.__logic.readLayout = async () => { throw new Error('boom'); }; });
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', history: 1 });
  expect(res.log).toContain('⚠ pendências de Two não regravadas (boom); podem ser descartadas ao abrir o layout');
  expect(await storedOf(page, 'two')).toHaveLength(1);
});

// Exportar: the target is an OPFS folder outside the project, handed over by a replaced picker.
const exportTo = (page) => page.evaluate(async () => {
  const root = await navigator.storage.getDirectory();
  try { await root.removeEntry('export', { recursive: true }); } catch (e) { /* first run */ }
  window.__exp = await root.getDirectoryHandle('export', { create: true });
  window.showDirectoryPicker = async () => window.__exp;
});
const exported = (page) => page.evaluate(async () => {
  const out = {};
  for await (const [name, h] of window.__exp.entries()) out[name] = await (await h.getFile()).text();
  return out;
});
const runExport = async (page) => {
  await exportTo(page);
  await page.evaluate(async () => { const l = window.__logic; await l.exportFull(); await new Promise((r) => l.setState({}, r)); });
  return saved(page);
};

test('Export_RefusedChange_StaysOutOfFileAndManifest', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await edit(page, '#a', 'color', 'blue', 'one');
  const before = await listDisk(page), res = await runExport(page), out = await exported(page);
  expect(out['style.css']).toBe('.a{padding:1px !important;color: blue}');
  expect(JSON.parse(out['layers-changes.json']).map((c) => c.property)).toEqual(['color']);
  expect(res).toMatchObject({ stage: 'export', props: ['paddingTop', 'color'], history: 0 });
  await expect(page.getByText('versões completas gravadas')).toBeVisible();
  await expect(page.getByText('1 ajuste(s)', { exact: true })).toBeVisible(); // the file list counts what went out
  expect(res.log).toContain('✗ style.css:1 padding-top — NO_EFFECT: no arquivo o valor ficaria 1px, não 8px');
  expect(await listDisk(page)).toEqual(before);
  expect(await readDisk(page, 'style.css')).toBe(NO_EFFECT);
  expect(await inline(page, '#a', 'paddingTop')).toBe('8px');
  expect(await hosts(page)).toBe(0);
});

test('Export_AllRefused_WritesNoSheet', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  const res = await runExport(page);
  expect(await exported(page)).toEqual({});
  expect(res).toMatchObject({ stage: 'export', props: ['paddingTop'], toast: 'Nada foi gravado: 1 ajuste(s) sem efeito no arquivo. Os ajustes continuam na lista.' });
  expect(res.log).toContain('NO_EFFECT');
  expect(res.log).not.toContain('Exportado para a pasta');
  await expect(page.getByText('nada foi gravado', { exact: true })).toBeVisible();
  await expect(page.getByText('versões completas gravadas')).toHaveCount(0);
  await expect(page.getByText('histórico:', { exact: false })).toHaveCount(0);
});

test('Export_RefusedAndOnlyATsLinkLeft_WritesNothing', async ({ page }) => {
  await project(page, { body: TWO + link('ui.ts|btn|1', 'c'), css: NO_EFFECT });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await edit(page, '#c', 'color', 'blue', 'one');
  expect(await draft(page)).toMatchObject({ stage: 'plan', toast: 'Nada foi gravado: 1 ajuste(s) sem efeito no arquivo. Os ajustes continuam na lista.' });
  await act(page, 'setState', { modal: null });
  const res = await runExport(page);
  expect(await exported(page)).toEqual({});
  expect(res).toMatchObject({ stage: 'export', toast: 'Nada foi gravado: 1 ajuste(s) sem efeito no arquivo. Os ajustes continuam na lista.' });
  await expect(page.getByText('nada foi gravado', { exact: true })).toBeVisible();
});

test('Export_OnlyATsLink_StillWritesTheManifest', async ({ page }) => {
  await project(page, { body: TWO + link('ui.ts|btn|1', 'c'), css: NO_EFFECT });
  await edit(page, '#c', 'color', 'blue', 'one');
  await runExport(page);
  const out = await exported(page);
  expect(Object.keys(out)).toEqual(['layers-changes.json']);
  expect(JSON.parse(out['layers-changes.json'])).toEqual([{ file: 'ui.ts', selector: 'btn', line: '1', property: 'color', from: expect.any(String), to: 'blue', elements: 1, scope: 'one' }]);
});

test('Export_FailedSheetAndATsLink_ManifestHasOnlyTheLink', async ({ page }) => {
  await project(page, { body: TWO + link('ui.ts|btn|1', 'c'), css: '.a{color:red}' });
  await edit(page, '#a', 'color', 'blue', 'one');
  await edit(page, '#c', 'color', 'blue', 'one');
  await writeDisk(page, 'style.css', '.a{color:red;margin:0}'); // changed outside: not exported
  const res = await runExport(page), out = await exported(page);
  expect(Object.keys(out)).toEqual(['layers-changes.json']);
  expect(JSON.parse(out['layers-changes.json']).map((c) => c.file)).toEqual(['ui.ts']);
  expect(res).toMatchObject({ stage: 'export', props: ['color', 'color'] });
  expect(res.log).toContain('✗ style.css: ');
});

const toastOf = (page) => page.evaluate(() => window.__logic.state.toast && window.__logic.state.toast.msg);
for (const busy of ['Gerar', 'Aprovar']) {
  test(`Export_While${busy}Runs_IsRefused`, async ({ page }) => {
    await project(page, { body: TWO, css: '.a{color:red}' });
    await edit(page, '#a', 'color', 'blue', 'one');
    await exportTo(page);
    if (busy === 'Gerar') await startHeldDraft(page);
    else {
      await draft(page);
      await page.evaluate(async () => {
        const l = window.__logic, real = l.readText.bind(l), gate = window.__gate = {}, held = new Promise((r) => { gate.go = r; });
        await new Promise((reached) => { l.readText = async (...args) => { l.readText = real; reached(); await held; return real(...args); }; gate.done = l.approve(); });
      });
    }
    await page.evaluate(() => window.__logic.exportFull());
    expect(await toastOf(page)).toBe('O Salvar ainda está gravando — nada foi exportado. Exporte de novo quando ele terminar.');
    await releaseDraft(page);
    expect(await saved(page)).toMatchObject({ stage: busy === 'Gerar' ? 'draft' : 'done' });
    expect(await exported(page)).toEqual({});
  });
}

test('Export_SalvarOpenedMeanwhile_KeepsItsDialogAndTheRunningGerar', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await edit(page, '#a', 'color', 'blue', 'one');
  await exportTo(page);
  await page.evaluate(async () => {
    const l = window.__logic, real = l.readText.bind(l); let go; const held = new Promise((r) => { go = r; });
    await new Promise((reached) => { l.readText = async (...args) => { l.readText = real; reached(); await held; return real(...args); }; window.__export = l.exportFull(); });
    window.__goExport = go;
  });
  await startHeldDraft(page);
  await page.evaluate(async () => { window.__goExport(); await window.__export; await new Promise((r) => window.__logic.setState({}, r)); });
  expect((await saved(page)).stage).toBe('draft');
  expect(await toastOf(page)).toMatch(/^Exportado para a pasta: export · ✗ style\.css:1 padding-top — NO_EFFECT/);
  expect((await exported(page))['style.css']).toContain('color: blue');
  await releaseDraft(page);
  expect(await saved(page)).toMatchObject({ stage: 'draft', proof: true });
  expect(await readDisk(page, 'style.design-draft.css')).toContain('color: blue');
});

test('Export_AllRefusedWithSalvarOpen_OneToastWithTheReasons', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await openSave(page);
  const res = await runExport(page);
  expect(res.stage).toBe('plan');
  expect(res.toast).toMatch(/^Nada foi gravado: 1 ajuste\(s\) sem efeito no arquivo\. Os ajustes continuam na lista\. · ✗ style\.css:1 padding-top — NO_EFFECT: no arquivo o valor ficaria 1px, não 8px/);
});

test('Salvar_WhileGerarRunsOrAfterExportar_KeepsTheDialog', async ({ page }) => {
  await project(page, { body: TWO, css: '.a{color:red}' });
  await edit(page, '#a', 'color', 'blue', 'one');
  await startHeldDraft(page);
  await act(page, 'openSave'); // the button behind the dialog takes the keyboard focus
  await releaseDraft(page);
  expect(await saved(page)).toMatchObject({ stage: 'draft', proof: true });
  await act(page, 'setState', { modal: null });
  await runExport(page);
  await act(page, 'openSave');
  expect((await saved(page)).stage).toBe('export');
});

test('Export_RefusedInOtherLayout_StaysOut', async ({ page }) => {
  await twoLayouts(page, { two: '<p id="z" class="z">z</p>', css: '.a{color:red}\n.z{padding:1px !important}', edits: [['main', '#a', 'color', 'blue'], ['two', '#z', 'paddingTop', '8px']] });
  const res = await runExport(page), out = await exported(page);
  expect(out['style.css']).toBe('.a{color: blue}\n.z{padding:1px !important}');
  expect(JSON.parse(out['layers-changes.json']).map((c) => c.property)).toEqual(['color']);
  expect(res.log).toContain('✗ style.css:2 padding-top [Two] — NO_EFFECT');
  expect(await storedOf(page, 'two')).toHaveLength(1);
  expect(await tmpHosts(page)).toBe(0);
});

test('Export_ReloadWhilePlanningTheLayouts_StopsBeforeTheProof', async ({ page }) => {
  await twoLayouts(page, { two: '<p id="z" class="z">z</p>', css: '.a{color:red}\n.z{color:red}', edits: [['main', '#a', 'color', 'blue'], ['two', '#z', 'color', 'blue']] });
  await page.evaluate(() => {
    const l = window.__logic, plan = l.buildSaveSet.bind(l), probe = l.refreshProbe.bind(l), prove = l.proveSet.bind(l); window.__proofs = 0;
    l.buildSaveSet = async (ids) => { l.refreshProbe = async () => { l.refreshProbe = probe; await l.loadProject(); }; return window.__plan = await plan(ids); };
    l.proveSet = (...args) => { window.__proofs++; return prove(...args); };
  });
  const res = await runExport(page);
  expect(await page.evaluate(() => [window.__plan, window.__proofs])).toEqual([null, 0]);
  expect(await exported(page)).toEqual({});
  expect(res.toast).toBe('O projeto foi recarregado durante a prova — nada foi gravado. Exporte de novo.');
});

test('Export_ProofThrows_WritesNothing', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'color', 'blue', 'one');
  await page.evaluate(() => { window.__logic.styleFor = () => { throw new Error('forced'); }; });
  const res = await runExport(page);
  expect(await exported(page)).toEqual({});
  expect(res.log).toContain('✗ a prova falhou: forced — nada foi gravado');
  await expect(page.getByText('nada foi gravado', { exact: true })).toBeVisible();
  expect(await hosts(page)).toBe(0);
});

test('Export_ReloadWhileProving_WritesNothing', async ({ page }) => {
  await project(page, { body: TWO, css: NO_EFFECT });
  await edit(page, '#a', 'color', 'blue', 'one');
  await exportTo(page);
  await page.evaluate(async () => {
    const l = window.__logic, real = l.readText.bind(l);
    let go; const held = new Promise((r) => { go = r; });
    let done;
    await new Promise((reached) => { l.readText = async (...args) => { l.readText = real; reached(); await held; return real(...args); }; done = l.exportFull(); });
    await l.loadProject(); go(); await done; await new Promise((r) => l.setState({}, r));
  });
  expect(await exported(page)).toEqual({});
  expect((await saved(page)).toast).toBe('O projeto foi recarregado durante a prova — nada foi gravado. Exporte de novo.');
  expect(await hosts(page)).toBe(0);
});

// Exportar needs the connected folder to read the originals: a fixture, a .zip or a public repository has none.
test('Export_NoFolderConnected_AsksForOne', async ({ page }) => {
  await page.goto('/?layers=fixtures/plain-css/');
  await expect.poll(() => page.locator('[data-plane]').count()).toBeGreaterThan(0);
  await act(page);
  await edit(page, '.card', 'color', 'blue', 'one');
  await page.evaluate(async () => { window.__picked = 0; window.showDirectoryPicker = async () => { window.__picked++; }; await window.__logic.exportFull(); await new Promise((r) => window.__logic.setState({}, r)); });
  const res = await saved(page);
  expect(res.stage).toBe(null);
  expect(res.toast).toMatch(/somente leitura|Conecte/);
  expect(await page.evaluate(() => window.__picked)).toBe(0);
});

// S12.16: the page's own <html> and <body>, around L0 or L0 itself, count in the reach and in the proof.
const SHARED = (tag) => `${tag}, .card{background:rgb(1, 1, 1)}`;
const NOT_EDITABLE = 'não gravado: regras de html não são editáveis pelo painel · o ajuste continua na lista';
const ONE_REFUSED = 'Nada foi gravado: 1 ajuste(s) sem efeito no arquivo. Os ajustes continuam na lista.';
// Puts on L0 (and c.ids) a saved change that aimed at block 0 of style.css, as a session from before S12.16 has it.
const savedOnL0 = (page, c) => page.evaluate((c) => {
  const l = window.__logic, ids = c.ids || ['0'], change = { key: '0|' + c.prop, id: '0', layoutId: l.curLayoutId(), name: c.id ? l.state.byId[c.id].name : 'body', ord: 0, from: '', scope: ids.length > 1 ? 'all' : 'one', decided: true, scopedSel: null, ...c, ids, fromInline: Object.fromEntries(ids.map((i) => [i, ''])) };
  l.repaint([], [change]);
  return new Promise((r) => l.setState({ changes: [change] }, r));
}, c);
const OLD_COLOR = { src: 'style.css|html|1', prop: 'color', to: 'rgb(0, 0, 255)' };
const colors = (page) => page.evaluate(() => window.__logic.state.changes.filter((c) => c.prop === 'color').map((c) => [c.src, c.to]));
const l0Color = (page) => page.evaluate(() => window.__logic.mockRoot.style.color);

test('Reach_RuleSharedWithBody_CountsIt', async ({ page }) => {
  await project(page, { body: '<main><p class="card">a</p></main>', css: SHARED('body') });
  const [change] = await edit(page, '.card', 'backgroundColor', 'rgb(2, 2, 2)', 'one');
  expect(await page.evaluate(() => { const l = window.__logic; return [l.reachOf({ ...l.state.changes[0], scopedSel: null }), l.hasSibs(l.state.selId)]; })).toEqual([2, true]);
  expect(change.scopedSel).toBeTruthy();
  expect((await draft(page)).log).not.toMatch(/NO_EFFECT|SIDE_EFFECT|UNPROVEN/);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  const css = await readDisk(page, 'style.css');
  expect(css.startsWith(SHARED('body'))).toBe(true);
  expect(css.slice(SHARED('body').length)).toContain('background-color: rgb(2, 2, 2)');
});

for (const tag of ['body', 'html']) {
  test(`Proof_RuleSharedWithBody_NamesTheSideEffect ${tag}`, async ({ page }) => {
    await project(page, { body: '<main><p class="card">a</p></main>', css: SHARED(tag) });
    await edit(page, '.card', 'backgroundColor', 'rgb(2, 2, 2)', 'all');
    const res = await draft(page);
    expect(res.log).toContain(`⚠ style.css:1 background-color — SIDE_EFFECT: 1 elemento fora do ajuste também muda: ${tag}`);
    expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  });
}

test('Proof_RuleSharedWithHtmlInOtherLayout_NamesTheSideEffect', async ({ page }) => {
  await twoLayouts(page, { two: '<p id="z" class="card">z</p>', css: SHARED('html'), edits: [['two', '#z', 'backgroundColor', 'rgb(2, 2, 2)', 'all']] });
  expect((await draft(page)).log).toContain('⚠ style.css:1 background-color [Two] — SIDE_EFFECT: 1 elemento fora do ajuste também muda: html');
});

test('Proof_SavedHtmlRule_IsRefusedWithReason', async ({ page }) => {
  await openSeed(page, ['color']);
  const before = await listDisk(page), res = await draft(page);
  expect(res).toMatchObject({ stage: 'plan', proof: false, props: ['color'], history: 0, toast: ONE_REFUSED });
  expect(res.log).toContain('✗ style.css:1 color — ' + NOT_EDITABLE);
  expect(res.log).not.toMatch(/NO_EFFECT|UNPROVEN/);
  const approved = await approveDraft(page);
  expect(approved).toMatchObject({ stage: 'plan', props: ['color'], history: 0 });
  expect(approved.toast).toContain('Nada foi gravado: style.css');
  expect(await listDisk(page)).toEqual(before);
  expect(await readDisk(page, 'style.css')).toBe(SEED_PAGE.css);
  expect(await hosts(page)).toBe(0);
});

test('Proof_SavedHtmlStateRule_IsRefusedWithReason', async ({ page }) => {
  await project(page, { body: TWO, css: 'html:hover{color:red}\n.a{top:0}' });
  await savedOnL0(page, { ...OLD_COLOR, src: 'style.css|html:hover|1', states: ['hover'] });
  const res = await draft(page);
  expect(res).toMatchObject({ stage: 'plan', props: ['color'], toast: ONE_REFUSED });
  expect(res.log).toContain(NOT_EDITABLE);
});

test('Proof_SavedHtmlRuleThatReachesAnotherNode_IsStillWritten', async ({ page }) => {
  await project(page, { body: TWO, css: 'html, .a{color:red}' });
  await savedOnL0(page, { ...OLD_COLOR, src: 'style.css|.a|1', ids: ['0', '0.0'] });
  expect((await draft(page)).log).toContain('⚠ style.css:1 color — ' + NO_LONGER(1, 2));
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  expect(await readDisk(page, 'style.css')).toBe('html, .a{color: rgb(0, 0, 255)}');
});

test('Proof_SavedHtmlRuleInOtherLayout_NamesItAndStaysStored', async ({ page }) => {
  await twoLayouts(page, { css: 'html{color:red}\n.a{padding-top:1px}', edits: [['main', '#a', 'paddingTop', '8px']] });
  await go(page, 'two');
  await savedOnL0(page, OLD_COLOR);
  await go(page, 'main');
  expect((await draft(page)).log).toContain('✗ style.css:1 color [Two] — ' + NOT_EDITABLE);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  expect(await readDisk(page, 'style.css')).toBe('html{color:red}\n.a{padding-top: 8px}');
  expect(await storedOf(page, 'two')).toEqual([['color', 'rgb(0, 0, 255)', 'style.css|html|1']]);
});

const OTHERS = 'html{color:red}\nbody{padding: 30px}\n.x{margin: 8px}';
test('Proof_SavedHtmlRule_DoesNotHoldTheOthers Approve', async ({ page }) => {
  await openSeed(page);
  const res = await draft(page);
  expect(res).toMatchObject({ stage: 'draft', proof: true });
  expect(res.log).toContain('✗ style.css:1 color — ' + NOT_EDITABLE);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: ['color'], history: 1 });
  expect(await readDisk(page, 'style.css')).toBe(OTHERS);
  expect(await colors(page)).toEqual([['style.css|html|1', 'rgb(0, 0, 255)']]);
  expect(await draft(page)).toMatchObject({ stage: 'plan', toast: ONE_REFUSED }); // refused again, and it still says why
});

test('Proof_SavedHtmlRule_DoesNotHoldTheOthers HandEditedDraft', async ({ page }) => {
  await openSeed(page);
  await draft(page);
  const hand = '/* by hand */\n' + OTHERS + '\n.z{top:0}';
  await writeDisk(page, 'style.design-draft.css', hand);
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', props: ['color'], history: 1 });
  expect(res.log).not.toContain('a prova falhou');
  expect(await readDisk(page, 'style.css')).toBe(hand);
  expect(await colors(page)).toEqual([['style.css|html|2', 'rgb(0, 0, 255)']]);
  expect((await draft(page)).log).toContain('✗ style.css:2 color — ' + NOT_EDITABLE);
});

// Its place in the file now belongs to another rule, which must not get the value.
test('Proof_SavedHtmlRuleMovedByAHandEdit_LeavesTheList', async ({ page }) => {
  await openSeed(page);
  await draft(page);
  await writeDisk(page, 'style.design-draft.css', '.z{top:0}\n' + OTHERS);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [], history: 1, toast: expect.stringContaining('1 ajuste(s) retirado(s) da prévia') });
});

test('Proof_SavedHtmlRule_DoesNotHoldTheOthers Export', async ({ page }) => {
  await openSeed(page);
  const res = await runExport(page), out = await exported(page);
  expect(out['style.css']).toBe(OTHERS);
  expect(JSON.parse(out['layers-changes.json']).map((c) => c.property)).toEqual(['padding', 'margin']);
  expect(res).toMatchObject({ stage: 'export', props: ['color', 'padding', 'margin'] });
  expect(res.log).toContain('✗ style.css:1 color — ' + NOT_EDITABLE);
  expect(await readDisk(page, 'style.css')).toBe(SEED_PAGE.css);
});

// An edit of a property (kebab-case) on L0, by the field of the panel, the code box of the panel or the one of the rule's row.
const editL0 = (page, by, scope, value, prop = 'color') => page.evaluate(async ({ by, scope, value, prop }) => {
  const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
  await commit({ scope, selId: '0' });
  if (by === 'field') l.applyEdit(prop.replace(/-(.)/g, (_, x) => x.toUpperCase()), value);
  else l.applyCodeText({ key: 'k', ids: ['0'], one: scope === 'one', panel: by === 'panelCode' }, `body { ${prop}: ${value} }`, 'body { }');
  await commit({});
}, { by, scope, value, prop });
const GREEN = 'rgb(0, 128, 0)', BLUE = 'rgb(0, 0, 255)';
for (const by of ['field', 'panelCode', 'rowCode']) for (const scope of ['one', 'all']) {
  test(`Edit_AfterASavedHtmlRule_TargetsTheBody ${by} ${scope}`, async ({ page }) => {
    await openSeed(page);
    expect(await l0Color(page)).toBe(BLUE);
    await editL0(page, by, scope, GREEN);
    expect(await colors(page)).toEqual([['style.css|body|2', GREEN]]);
    expect(await l0Color(page)).toBe(GREEN);
    expect(await page.evaluate(() => window.__logic.state.changes.find((c) => c.prop === 'color').fromInline)).toEqual({ 0: '' }); // not the old preview
    await act(page, 'undo');
    expect(await colors(page)).toEqual([['style.css|html|1', BLUE]]);
    expect(await l0Color(page)).toBe(BLUE);
    await act(page, 'redo');
    expect(await l0Color(page)).toBe(GREEN);
    expect((await draft(page)).log).not.toMatch(/✗|⚠/);
    expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [], history: 1 });
    expect(await readDisk(page, 'style.css')).toMatch(/^html\{color:red\}\nbody\{padding: 30px;\s*color: rgb\(0, 128, 0\);?\s*\}\n\.x\{margin: 8px\}$/);
  });
  // the value on screen is the old preview's, not one the file would give
  test(`Edit_SameValueAsASavedHtmlRule_TargetsTheBody ${by} ${scope}`, async ({ page }) => {
    await openSeed(page, ['color']);
    await editL0(page, by, scope, BLUE);
    expect(await colors(page)).toEqual([['style.css|body|2', BLUE]]);
    await act(page, 'undo');
    expect(await colors(page)).toEqual([['style.css|html|1', BLUE]]);
  });
}

for (const by of ['field', 'panelCode', 'rowCode']) {
  test(`Edit_AfterASavedHtmlRuleRefused_KeepsTheOldOne ${by}`, async ({ page }) => {
    await project(page, { body: '<p class="x">a</p><p>b</p>', css: 'html{color:red}\n@layer a{body, .x{color:green !important}}' });
    await savedOnL0(page, OLD_COLOR);
    await editL0(page, by, 'one', GREEN);
    expect(await page.evaluate(() => window.__logic.state.toast.msg)).toContain('Edição não criada');
    expect(await colors(page)).toEqual([['style.css|html|1', BLUE]]);
    expect(await l0Color(page)).toBe(BLUE);
  });
}

// The old stage also gave L0 to a change of html, .a{}: an edit of L0 takes only L0 out of it, and the edit of .a is still written.
const SHARED_A = { body: TWO, css: 'html, .a{color:red}' }, AS_A = { ...OLD_COLOR, src: 'style.css|.a|1', id: '0.0', ids: ['0', '0.0'] }, AS_HTML = { ...OLD_COLOR, ids: ['0', '0.0'] };
const parts = (page) => page.evaluate(() => window.__logic.state.changes.map((c) => [c.src, c.to, c.id, c.ids.join(), Object.keys(c.fromInline).join()]));
for (const by of ['field', 'panelCode', 'rowCode']) for (const [name, savedAs] of Object.entries({ asItsOwn: AS_A, asHtml: AS_HTML })) {
  test(`Edit_L0AfterASavedRuleOfHtmlAndA_KeepsThePartOfA ${by} ${name}`, async ({ page }) => {
    await project(page, SHARED_A);
    await savedOnL0(page, savedAs);
    const before = await parts(page);
    await editL0(page, by, 'one', GREEN);
    expect(await parts(page)).toEqual([['style.css|.a|1', BLUE, '0.0', '0.0', '0.0'], ['style.css|body|', GREEN, '0', '0', '0']]);
    expect(await page.evaluate(() => { const l = window.__logic; return [l.state.changes[0].name === l.state.byId['0.0'].name, new Set(l.state.changes.map((c) => c.key)).size]; })).toEqual([true, 2]);
    expect([await l0Color(page), await inline(page, '#a', 'color')]).toEqual([GREEN, BLUE]);
    await act(page, 'undo');
    expect(await parts(page)).toEqual(before);
    expect([await l0Color(page), await inline(page, '#a', 'color')]).toEqual([BLUE, BLUE]);
    await act(page, 'redo');
    expect((await draft(page)).log).not.toMatch(/✗|UNPROVEN/);
    expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
    expect(await readDisk(page, 'style.css')).toMatch(/^html, \.a\{color: rgb\(0, 0, 255\)\}\s*body \{\s*color: rgb\(0, 128, 0\);?\s*\}\s*$/);
  });
}

// The question ends in a refusal: L0 goes back into the change, which keeps an edit made meanwhile; one the user removed stays out.
const REFUSED_ONE = { body: '<p id="a" class="a">a</p><p class="x">b</p>', css: 'html, .a{color:red}\n@layer a{body, .x{color:green !important}}' };
test('Decide_RefusedAfterThePartOfAWasRemoved_LeavesItOut', async ({ page }) => {
  await project(page, REFUSED_ONE);
  await savedOnL0(page, AS_HTML);
  await editL0(page, 'field', 'ask', GREEN);
  await page.evaluate(() => { const l = window.__logic; l.revert(l.state.changes[0]); });
  await act(page, 'decide', false);
  expect(await page.evaluate(() => window.__logic.state.toast.msg)).toContain('Edição não criada');
  expect(await parts(page)).toEqual([]);
  expect([await inline(page, '#a', 'color'), await page.evaluate(() => window.__logic.mockRoot.style.color)]).toEqual(['', '']);
});
for (const [name, meanwhile] of [['', null], ['EditedMeanwhile', 'rgb(1, 2, 3)']]) {
  test(`Decide_RefusedAfterASavedRuleOfHtmlAndA_PutsL0Back ${name}`, async ({ page }) => {
    await project(page, REFUSED_ONE);
    await savedOnL0(page, AS_HTML);
    const [[src, was, ...rest]] = await parts(page), to = meanwhile || was;
    await editL0(page, 'field', 'ask', GREEN);
    if (meanwhile) await edit(page, '#a', 'color', meanwhile, 'ask');
    await act(page, 'decide', false);
    expect(await page.evaluate(() => window.__logic.state.toast.msg)).toContain('Edição não criada');
    expect(await parts(page)).toEqual([[src, to, ...rest]]);
    expect([await l0Color(page), await inline(page, '#a', 'color')]).toEqual([to, to]);
  });
}

// padding and padding-top write the same side: an old change of html{} on one may not paint over the edit of the other.
const boxOf = (page) => page.evaluate(() => { const cs = getComputedStyle(window.__logic.mockRoot); return [cs.paddingTop, cs.paddingLeft]; });
for (const by of ['field', 'panelCode']) for (const [oldProp, prop, onPage, told] of [['padding', 'padding-top', ['5px', '0px'], true], ['paddingTop', 'padding', ['5px', '5px'], false]]) {
  test(`Edit_SideOfASavedHtmlShorthand_ShowsWhatTheFileGives ${by} ${prop}`, async ({ page }) => {
    await project(page, { body: TWO, css: 'html{padding:1px}\nbody{color:red}' });
    await savedOnL0(page, { src: 'style.css|html|1', prop: oldProp, to: '30px' });
    await editL0(page, by, 'one', '5px', prop);
    const props = () => page.evaluate(() => window.__logic.state.changes.map((c) => c.prop));
    expect(await props()).toEqual([prop.replace('-t', 'T')]);
    const toast = await page.evaluate(() => (window.__logic.state.toast || { msg: '' }).msg);
    if (told) expect(toast).toBe('Ajuste antigo de html{} retirado por inteiro deste elemento: padding: 30px. Ele não seria gravado aqui. Desfazer o traz de volta.');
    else expect(toast).not.toContain('Ajuste antigo');
    await act(page, 'undo');
    expect(await props()).toEqual([oldProp]);
    await act(page, 'redo');
    await draft(page);
    expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
    expect(await boxOf(page)).toEqual(onPage);
  });
}

test('Edit_AnotherPropertyThanASavedHtmlRule_KeepsIt', async ({ page }) => {
  await project(page, { body: TWO, css: 'html{padding:1px}\nbody{color:red}' });
  await savedOnL0(page, { src: 'style.css|html|1', prop: 'padding', to: '30px' });
  await editL0(page, 'field', 'one', '5px', 'margin-top');
  expect(await page.evaluate(() => window.__logic.state.changes.map((c) => c.prop))).toEqual(['padding', 'marginTop']);
});

// "Só este" of the old stage: the new rule pairs <body> with the selector of html{}, and matches nothing on the page.
const OLD_SOLO = { ...OLD_COLOR, scopedSel: 'body:is(html)' };
const RESET = { body: '<p class="x">a</p><p>b</p>', css: 'html, body, p{color:red}' };
test('Proof_SavedHtmlRuleOfItsOwn_IsRefusedWithReason', async ({ page }) => {
  await project(page, RESET);
  await savedOnL0(page, OLD_SOLO);
  const res = await draft(page);
  expect(res).toMatchObject({ stage: 'plan', props: ['color'], toast: ONE_REFUSED });
  expect(res.log).toContain('✗ style.css:1 color — ' + NOT_EDITABLE);
  expect(res.log).not.toContain('NO_EFFECT');
});

for (const scope of ['one', 'all', 'ask']) {
  test(`Edit_AfterASavedHtmlRuleOfItsOwn_TargetsTheBody ${scope}`, async ({ page }) => {
    await project(page, RESET);
    await savedOnL0(page, OLD_SOLO);
    await editL0(page, 'field', scope, GREEN);
    if (scope === 'ask') await act(page, 'decide', false);
    expect(await colors(page)).toEqual([['style.css|body|1', GREEN]]);
    expect((await draft(page)).log).not.toContain('✗');
    expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [], history: 1 });
    expect(await page.evaluate(() => getComputedStyle(window.__logic.mockRoot).color)).toBe(GREEN);
  });
}

// The block at the same place is another rule: one that also lists html, the same html{} under a condition, or one that only matches <html>.
for (const [name, first] of Object.entries({ OtherList: 'html, body.on{color:green}', OtherCondition: '@media (min-width:1px){html{color:green}}', Root: ':root{--y:1}' })) {
  test(`Proof_SavedHtmlRuleNamesAnotherRuleAfterAHandEdit_LeavesTheList ${name}`, async ({ page }) => {
    await openSeed(page);
    await draft(page);
    await writeDisk(page, 'style.design-draft.css', first + '\n' + OTHERS);
    expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [], history: 1, toast: expect.stringContaining('1 ajuste(s) retirado(s) da prévia') });
  });
}

// A rule of <body> whose class is off now is the element's own, even in a block that also lists html.
const bodyRuleOff = async (page) => {
  await project(page, { ...RESET, html: ' class="on"', bodyAttrs: ' class="on"', css: 'html.on, body.on{color:red}' });
  await editL0(page, 'field', 'all', GREEN);
  expect(await colors(page)).toEqual([['style.css|body.on|1', GREEN]]);
  await page.evaluate(async () => { const l = window.__logic; l.mockRoot.classList.remove('on'); l.hitsStale = true; l.scan(); await new Promise((r) => l.setState({}, r)); });
};
test('Proof_BodyRuleSharedWithHtmlClassOff_IsWrittenUnproven', async ({ page }) => {
  await bodyRuleOff(page);
  const res = await draft(page);
  expect(res.log).toContain('UNPROVEN: a regra não alcança mais o elemento');
  expect(res.log).not.toContain(NOT_EDITABLE);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', props: [] });
  expect(await readDisk(page, 'style.css')).toBe('html.on, body.on{color: rgb(0, 128, 0)}');
});

test('Edit_BodyRuleSharedWithHtmlClassOff_KeepsTheChange', async ({ page }) => {
  await bodyRuleOff(page);
  await editL0(page, 'field', 'all', BLUE);
  expect(await colors(page)).toEqual([['style.css|body.on|1', BLUE]]);
});

test('Decide_RefusedAfterASavedHtmlRule_KeepsTheOldOne', async ({ page }) => {
  await project(page, { body: '<p class="x">a</p><p>b</p>', css: 'html{color:red}\n@layer a{body, .x{color:green !important}}' });
  await savedOnL0(page, OLD_COLOR);
  await editL0(page, 'field', 'ask', GREEN);
  await editL0(page, 'field', 'ask', 'rgb(1, 2, 3)'); // the question is still open
  expect(await page.evaluate(() => !!window.__logic.state.pending)).toBe(true);
  await act(page, 'decide', false);
  expect(await page.evaluate(() => window.__logic.state.toast.msg)).toContain('Edição não criada');
  expect(await colors(page)).toEqual([['style.css|html|1', BLUE]]);
  expect(await l0Color(page)).toBe(BLUE);
});

// A saved change of html{} is never written, so it has no say in what the plan writes: on its block, the valid edits go as if it did not exist,
// and it stays in the list of its own layout, with its preview and the reason. by: Gerar + Aprovar, or Exportar.
const PAIR = 'html, .card{color:red}\n.z{top:0}', CARD = '<p id="a" class="card">a</p>', wrote = (to) => `html, .card{color: ${to}}`;
const sendOut = async (page, by) => {
  if (by === 'Export') return { log: (await runExport(page)).log, css: (await exported(page))['style.css'] };
  const { log } = await draft(page);
  expect(await approveDraft(page)).toMatchObject({ stage: 'done', history: 1 });
  return { log, css: await readDisk(page, 'style.css') };
};
const staysOnL0 = async (page, to) => {
  expect(await colors(page)).toContainEqual(['style.css|html|1', to]);
  expect(await l0Color(page)).toBe(to);
};
for (const by of ['Approve', 'Export']) {
  // the same list of Main, alone in the plan and with a pending change in Two
  for (const two of ['alone', 'withTwo']) for (const last of ['edit', 'saved']) {
    test(`Proof_EditOnTheBlockOfASavedHtmlRule_IsWrittenAndTheOldOneStays ${by} ${two} ${last}Last`, async ({ page }) => {
      await twoLayouts(page, { body: CARD, css: PAIR, two: '<p id="z" class="z">z</p>', edits: two === 'alone' ? [] : [['two', '#z', 'top', '3px', 'all']] });
      await savedOnL0(page, OLD_COLOR);
      await edit(page, '#a', 'color', GREEN, 'all');
      if (last === 'saved') await page.evaluate(() => new Promise((r) => window.__logic.setState((s) => ({ changes: [...s.changes].reverse() }), r)));
      const { log, css } = await sendOut(page, by);
      expect(css.split('\n')[0]).toBe(wrote(GREEN));
      expect(log).toContain('✗ style.css:1 color — ' + NOT_EDITABLE);
      expect(log).not.toMatch(/UNPROVEN|conflito/);
      if (by === 'Approve') expect(await colors(page)).toEqual([['style.css|html|1', BLUE]]);
      await staysOnL0(page, BLUE);
      if (by === 'Export') expect(JSON.parse((await exported(page))['layers-changes.json']).filter((c) => c.property === 'color').map((c) => c.to)).toEqual([GREEN]);
    });
  }

  // equal or not, the value of Main's saved change is not the one that Two gets
  for (const [name, mine] of [['sameValue', BLUE], ['otherValue', GREEN]]) {
    test(`Proof_EditOfAnotherLayoutOnTheBlockOfASavedHtmlRule_IsWritten ${by} ${name}`, async ({ page }) => {
      await twoLayouts(page, { two: '<p id="z" class="card">z</p>', css: PAIR, edits: [['two', '#z', 'color', BLUE, 'all']] });
      await savedOnL0(page, { ...OLD_COLOR, to: mine });
      const { log, css } = await sendOut(page, by);
      expect(css.split('\n')[0]).toBe(wrote(BLUE));
      expect(log).toContain('✗ style.css:1 color — ' + NOT_EDITABLE);
      expect(log).not.toMatch(/UNPROVEN|conflito/);
      await staysOnL0(page, mine);
      if (by === 'Approve') expect(await storedOf(page, 'two')).toBe(null);
    });
  }

  test(`Proof_EditOnTheBlockOfASavedHtmlRuleOfAnotherLayout_IsWritten ${by}`, async ({ page }) => {
    await twoLayouts(page, { body: CARD, css: PAIR, edits: [['main', '#a', 'color', BLUE, 'all']] });
    await go(page, 'two');
    await savedOnL0(page, { ...OLD_COLOR, to: GREEN });
    await go(page, 'main');
    const { log, css } = await sendOut(page, by);
    expect(css.split('\n')[0]).toBe(wrote(BLUE));
    expect(log).toContain('✗ style.css:1 color [Two] — ' + NOT_EDITABLE);
    expect(log).not.toMatch(/UNPROVEN|conflito/);
    expect(await storedOf(page, 'two')).toEqual([['color', GREEN, 'style.css|html|1']]);
    expect(await tmpHosts(page)).toBe(0);
  });

  for (const main of ['none', 'savedHtml']) {
    test(`Proof_ConflictOnTheBlockOfASavedHtmlRule_HasTheSameWinner ${by} ${main}`, async ({ page }) => {
      const z = '<p id="z" class="card">z</p>', [, threePage] = page2(z + '<p class="x">x</p>');
      await twoLayouts(page, { css: PAIR, two: z, man: { layouts: [...LAYOUTS, { id: 'three', name: 'Three', mock: 'three.html' }] }, files: [['three.html', threePage]],
        edits: [['two', '#z', 'color', BLUE, 'all'], ['three', '#z', 'color', GREEN, 'all']] });
      if (main === 'savedHtml') await savedOnL0(page, OLD_COLOR);
      const { log, css } = await sendOut(page, by);
      expect(css.split('\n')[0]).toBe(wrote(GREEN));
      const conflicts = log.split('\n').filter((l) => l.includes('conflito'));
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0]).toContain(`vale Three (${GREEN}); ignorado Two (${BLUE})`);
      if (main === 'savedHtml') { expect(log).toContain('✗ style.css:1 color — ' + NOT_EDITABLE); await staysOnL0(page, BLUE); }
    });
  }
}

test('Proof_SavedHtmlRuleInBothLayouts_EachSaysWhy', async ({ page }) => {
  await twoLayouts(page, { css: PAIR, edits: [] });
  await go(page, 'two');
  await savedOnL0(page, OLD_COLOR);
  await go(page, 'main');
  await savedOnL0(page, { ...OLD_COLOR, to: GREEN });
  const res = await draft(page);
  expect(res).toMatchObject({ stage: 'plan', props: ['color'] });
  for (const tag of ['', ' [Two]']) expect(res.log).toContain(`✗ style.css:1 color${tag} — ` + NOT_EDITABLE);
  expect(res.log).not.toContain('conflito');
  expect(await storedOf(page, 'two')).toEqual([['color', BLUE, 'style.css|html|1']]);
});

// Its html{} change cannot be told apart when the layout cannot be read or mounted, so the whole layout stays out of the plan.
for (const by of ['Approve', 'Export']) for (const how of ['read', 'mounted']) {
  test(`Proof_SavedHtmlRuleOfALayoutThatCannotBe_SkipsTheLayout ${by} ${how}`, async ({ page }) => {
    await twoLayouts(page, { body: CARD, css: PAIR, edits: [['main', '#a', 'color', GREEN, 'all']] });
    await go(page, 'two');
    await savedOnL0(page, OLD_COLOR);
    await go(page, 'main');
    await page.evaluate((how) => {
      const l = window.__logic, [method, real] = how === 'read' ? ['readLayout', l.readLayout.bind(l)] : ['layoutCtx', l.layoutCtx.bind(l)];
      l[method] = (id, ...rest) => { if (id !== 'two') return real(id, ...rest); if (how === 'read') return Promise.resolve(null); throw new Error('boom'); };
    }, how);
    const { log, css } = await sendOut(page, by);
    expect(css.split('\n')[0]).toBe(wrote(GREEN));
    expect(log).toContain('⚠ 1 pendência de Two não aplicada (layout indisponível)');
    expect(log).not.toMatch(/não gravado|conflito/);
    expect(await storedOf(page, 'two')).toEqual([['color', BLUE, 'style.css|html|1']]);
    expect(await tmpHosts(page)).toBe(0);
  });
}

test('Export_ProjectClosedWhileReadingTheLayouts_SaysSo', async ({ page }) => {
  const [, three] = page2(TWO + '<p class="x">x</p>');
  await twoLayouts(page, { css: PAIR, man: { layouts: [...LAYOUTS, { id: 'three', name: 'Three', mock: 'three.html' }] }, files: [['three.html', three]], edits: [] });
  for (const id of ['two', 'three']) { await go(page, id); await savedOnL0(page, OLD_COLOR); }
  await go(page, 'main');
  await exportTo(page);
  const thrown = await page.evaluate(async () => {
    const l = window.__logic, real = l.offTargets.bind(l); // the project goes while the first of the other two is read
    l.offTargets = async (id, list) => { const off = await real(id, list); if (id !== 'main') { l.loadSeq++; l.unloadProject(); await new Promise((r) => l.setState({}, r)); } return off; };
    try { await l.exportFull(); return ''; } catch (e) { return e.message; }
  });
  expect(thrown).toBe('');
  expect(await page.evaluate(() => window.__logic.state.toast.msg)).toBe('O projeto foi recarregado durante a prova — nada foi gravado. Exporte de novo.');
  expect(await exported(page)).toEqual({});
});

// The diff shows what the plan writes, before any proof.
test('Diff_EditOfAnotherLayoutOnTheBlockOfASavedHtmlRule_ShowsTheEdit', async ({ page }) => {
  await twoLayouts(page, { two: '<p id="z" class="card">z</p>', css: PAIR, edits: [['two', '#z', 'color', BLUE, 'all']] });
  await savedOnL0(page, { ...OLD_COLOR, to: GREEN });
  const text = await page.evaluate(async () => { const l = window.__logic; await l.openDiff(); await new Promise((r) => l.setState({}, r)); return l.state.diff.flatMap((f) => f.lines.map((x) => x.text)).join('\n'); });
  expect(text).toContain(wrote(BLUE));
  expect(text).not.toContain(GREEN);
});

// Main writes .a through a draft edited by hand; Two has the saved change of html{}.
const handEditedWithTwo = async (page, hand) => {
  await twoLayouts(page, { css: 'html{color:red}\n.a{padding-top:1px}', edits: [['main', '#a', 'paddingTop', '8px']] });
  await go(page, 'two');
  await savedOnL0(page, OLD_COLOR);
  await go(page, 'main');
  await draft(page);
  await writeDisk(page, 'style.design-draft.css', hand + '\nhtml{color:red}\n.a{padding-top: 8px}');
  const res = await approveDraft(page);
  expect(res).toMatchObject({ stage: 'done', props: [], history: 1 });
  expect(await hosts(page)).toBe(0);
  return res;
};
test('Proof_SavedHtmlRuleInOtherLayoutAfterAHandEdit_StaysStored', async ({ page }) => {
  const res = await handEditedWithTwo(page, '/* by hand */');
  expect(res.log).toContain('✗ style.css:1 color [Two] — ' + NOT_EDITABLE);
  expect(res.log).not.toContain('retirada');
  expect(await storedOf(page, 'two')).toEqual([['color', BLUE, 'style.css|html|2']]);
  await go(page, 'two');
  expect(await colors(page)).toEqual([['style.css|html|2', BLUE]]); // not discarded as of another source
});

test('Proof_SavedHtmlRuleInOtherLayoutNamesAnotherRule_LeavesTheStore', async ({ page }) => {
  const res = await handEditedWithTwo(page, 'html, body.on{color:green}');
  expect(res.log).toContain('1 pendência de Two retirada');
  expect(await storedOf(page, 'two')).toBe(null);
});
