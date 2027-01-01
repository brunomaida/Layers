import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { act, edit, project } from './ctx-helpers.js';
import { connectEntries } from './folder-helpers.js';
import { readNodes } from './tree-helpers.js';
import '../lib/layers-core.js'; // classic script: publishes globalThis.LayersCore

// S12.16: the stage measured against the same page opened as a real document in the same browser.
// layer-ids.json, sheet-order.json and pending-before-s12-16.json hold what the app produced BEFORE the real <html>/<body> reached
// the stage (the app of a6e47ad). RECORD_BEFORE_S12_16=1 adds what is missing (a new fixture) and never replaces what is there.
const RECORD = process.env.RECORD_BEFORE_S12_16 === '1';
const IDS = new URL('./__snapshots__/layer-ids.json', import.meta.url);
const SHEETS = new URL('./__snapshots__/sheet-order.json', import.meta.url);
const SEED = new URL('./data/pending-before-s12-16.json', import.meta.url);
const readJson = (url) => JSON.parse(fs.readFileSync(url, 'utf8'));
const stored = (url) => (fs.existsSync(url) ? readJson(url) : {});
// { key: [row, ...] } with one row per line; an entry already in the file stays as it is.
function addRows(url, key, rows) {
  const all = stored(url);
  if (Object.hasOwn(all, key)) return;
  all[key] = rows;
  const lines = (list) => list.map((row) => '    ' + JSON.stringify(row)).join(',\n');
  fs.writeFileSync(url, '{\n' + Object.keys(all).sort().map((k) => `  ${JSON.stringify(k)}: [\n${lines(all[k])}\n  ]`).join(',\n') + '\n}\n');
}

// One case per layout and mock state of every folder of fixtures/; the first of a folder carries the folder's name alone.
// skip: why the case opens nothing. It shows as a skipped test, and Cases_… fails if a recorded case becomes one.
const CASES = fs.readdirSync(new URL('../fixtures/', import.meta.url)).flatMap((fixture) => {
  const dir = new URL(`../fixtures/${fixture}/`, import.meta.url), manifest = new URL('layers.json', dir);
  if (!fs.existsSync(manifest)) return [{ key: fixture, skip: 'no layers.json' }];
  const man = readJson(manifest), base = man.base ? String(man.base).replace(/^\/+|\/+$/g, '') + '/' : ''; // as mockPathOf of the app
  return LayersCore.projectLayouts(man).flatMap((layout, i) => (layout.states.length ? layout.states : [null]).map((state, j) => {
    const mock = LayersCore.normalizePath(base + (state ? state.mock : layout.mock || 'layers/mock.html'));
    return {
      key: i || j ? `${fixture} ${layout.id}${state ? '/' + state.name : ''}` : fixture,
      fixture, layout: layout.id, state: state && state.name,
      skip: fs.existsSync(new URL(mock, dir)) ? null : `no ${mock}`,
    };
  }));
});
// One test per case, or a skipped one that says why.
const each = (declare, name, body) => CASES.forEach((c) => (c.skip ? test.skip(`${name} ${c.key} (${c.skip})`, () => {}) : declare(`${name} ${c.key}`, ({ page }) => body(page, c))));

test('Cases_EveryRecordedOne_StillOpens', () => {
  const open = CASES.filter((c) => !c.skip).map((c) => c.key).sort();
  expect(Object.keys(readJson(IDS)).sort()).toEqual(open);
  expect(Object.keys(readJson(SHEETS)).sort()).toEqual(open);
});

// Opens the fixture on the layout and state of the case, switching as the editor does.
async function openCase(page, { fixture, layout, state }) {
  await page.goto(`/?layers=fixtures/${fixture}/`);
  await readNodes(page);
  await act(page);
  const shows = (key, want) => page.waitForFunction(({ key, want }) => { const l = window.__logic; return l.loadedSeq === l.loadSeq && l.state.project && l.state.project[key] === want; }, { key, want });
  for (const [method, key, want] of [['switchLayout', 'layoutId', layout], ['switchState', 'stateName', state]]) {
    await act(page, method, want); // does nothing when the case is already there
    await shows(key, want);
  }
  await readNodes(page);
}

// Waits for every image of the stage or of a real page: a pending one has no box yet, and a lazy one off screen never loads.
const imagesDone = (page) => page.waitForFunction(() => {
  const root = window.__logic ? window.__logic.mockRoot.getRootNode() : document;
  return [...root.querySelectorAll('img')].map((i) => { i.loading = 'eager'; return i.complete; }).every(Boolean);
});

// [[id, depth, name], ...] of a fresh scan.
async function layerIds(page, c) {
  await openCase(page, c);
  await imagesDone(page);
  await act(page, 'scan');
  return page.evaluate(() => window.__logic.state.nodes.map((n) => [n.id, n.depth, n.name]));
}

each(test, 'Tree_EveryFixture_KeepsIdsDepthsAndNames', async (page, c) => {
  const ids = await layerIds(page, c);
  expect(ids.length).toBeGreaterThan(0);
  if (RECORD && !Object.hasOwn(stored(IDS), c.key)) {
    for (let i = 0; i < 2; i++) expect(await layerIds(page, c)).toEqual(ids);
    addRows(IDS, c.key, ids);
  }
  expect(ids).toEqual(readJson(IDS)[c.key]);
});

// realPage takes its css from the loader's own list, so a sheet lost or moved there would be wrong on both sides.
each(test, 'Sheets_EveryFixture_KeepFileMediaAndOrder', async (page, c) => {
  await openCase(page, c);
  const order = await page.evaluate(() => window.__logic.sheets.map((s) => [s.file, s.media, s.whole ? 'file' : `block after line ${s.lineOffset}`]));
  if (RECORD) addRows(SHEETS, c.key, order);
  expect(order).toEqual(readJson(SHEETS)[c.key]);
});

// Fonts and images are blocked by path and not by request type: the app reads a font with fetch and serves it as blob:.
const BLOCKED = /\.(woff2?|ttf|otf|eot|png|jpe?g|gif|svg|webp|avif|bmp|ico)$/i;
async function isolate(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route((url) => BLOCKED.test(url.pathname) || url.hostname !== 'localhost', (route) => route.abort());
}

// Sets the app up to be read by readAll against `tab`, the realPage of the same project. isolate(page) comes before the load.
async function readyStage(page, tab) {
  await page.setViewportSize(tab.viewportSize());
  // isolates rem, out of scope: it follows the editor root (13px), and here the root size of the project's own page
  const rootSize = await tab.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  await page.addStyleTag({ content: `html{font-size:${rootSize}!important}` });
  await imagesDone(page);
  await act(page, 'scan');
}

// Opens the mounted project as a real page in a new tab of pageW x pageH, from the mock and the sheets of `l` (a handle of window.__logic).
async function realPage(page, l) {
  const src = await l.evaluate(async (l) => ({
    html: await l.readText(l.loaded.mockPath, true),
    sheets: l.sheets.map(({ text, media }) => ({ text, media })),
    faces: [...document.fonts].map((f) => `@font-face{font-family:${f.family};font-style:${f.style};font-weight:${f.weight};font-stretch:${f.stretch};unicode-range:${f.unicodeRange};src:url(/unreachable.woff2)}`).join('\n'),
    width: l.state.pageW, height: l.state.pageH,
  }));
  const tab = await page.context().newPage();
  await isolate(tab);
  await tab.setViewportSize({ width: src.width, height: src.height });
  // same folder as the app, so relative addresses resolve alike; the policy stops on* handlers of the mock
  await tab.route('**/__real-page', (route) => route.fulfill({
    contentType: 'text/html', headers: { 'Content-Security-Policy': "script-src 'none'" }, body: '<!doctype html><title>real page</title>',
  }));
  await tab.goto(new URL('/__real-page', page.url()).href);
  await tab.evaluate(({ html, sheets, faces }) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    // the loader takes the address out of a link to another site, and an <a> with no href is no link: no :any-link, no pointer
    doc.querySelectorAll('a[href]').forEach((e) => { if (/^([a-z][a-z0-9+.-]*:)?\/\//i.test(e.getAttribute('href'))) e.removeAttribute('href'); });
    if (doc.compatMode !== document.compatMode) throw new Error('the mock has no doctype: this page would not be in its quirks mode');
    // what the loader removes, so :first-child and * + * count alike; the color-scheme meta stays because the page obeys it
    doc.querySelectorAll('script, link, iframe, object, embed, base, meta:not([name="color-scheme" i]), noscript, template, style').forEach((e) => e.remove());
    // the app's faces, out of reach: a family installed in the system would otherwise be used here only
    for (const { text, media } of [{ text: faces, media: '' }, ...sheets]) {
      const style = doc.createElement('style');
      style.textContent = text; if (media) style.media = media;
      doc.head.appendChild(style);
    }
    document.documentElement.replaceWith(document.adoptNode(doc.documentElement));
  }, src);
  await imagesDone(tab);
  return tab;
}

// Every computed property and the box of each element and of its generated ::before and ::after, in document order. scope: 'stage' (the app) or 'page' (a realPage tab).
// Boxes are relative to the host; null = no box at all, and a pseudo-element, whose box cannot be read.
const readAll = (page, scope) => page.evaluate((scope) => {
  const sh = scope === 'stage' ? window.__logic.mockRoot.getRootNode() : null;
  const html = sh ? sh.querySelector('html') : document.documentElement, body = html.querySelector('body');
  const els = [html, body, ...body.querySelectorAll('*')];
  const at = sh ? sh.host.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY };
  // first, so no transition or animation is in the values; the shadow root's are not in the document's list
  [...document.getAnimations(), ...(sh ? sh.getAnimations() : [])].forEach((a) => a.cancel());
  const valuesOf = (cs) => Object.fromEntries([...cs].filter((p) => !p.startsWith('--')).map((p) => [p, cs.getPropertyValue(p)]));
  return els.flatMap((e) => {
    const r = e.getBoundingClientRect();
    const own = { tag: e.localName, values: valuesOf(getComputedStyle(e)), box: e.getClientRects().length ? [r.left - at.left, r.top - at.top, r.width, r.height] : null };
    const pseudo = ['::before', '::after'].map((name) => [name, getComputedStyle(e, name)]).filter(([, cs]) => !['none', 'normal'].includes(cs.content));
    return [own, ...pseudo.map(([name, cs]) => ({ tag: e.localName + name, values: valuesOf(cs), box: null }))];
  });
}, scope);

// How many values and boxes differ between two readAll lists, with the first ones spelled out.
function compare(stage, real, except = []) {
  expect(stage[0].tag).toBe('html');
  expect(stage.map((e) => e.tag)).toEqual(real.map((e) => e.tag));
  const diff = { values: 0, boxes: 0, first: [] };
  const note = (kind, i, what, a, b) => { diff[kind]++; if (diff.first.length < 20) diff.first.push(`#${i} <${real[i].tag}> ${what}: stage ${a} | page ${b}`); };
  stage.forEach((s, i) => {
    const p = real[i];
    for (const name of new Set([...Object.keys(s.values), ...Object.keys(p.values)])) {
      if (except.includes(name)) continue;
      if (p.tag === 'html' && (name === 'display' || name === 'view-transition-name')) continue; // the stage's base, and what only a document root has
      if (s.values[name] !== p.values[name]) note('values', i, name, s.values[name], p.values[name]);
    }
    const same = s.box && p.box ? s.box.every((v, k) => Math.abs(v - p.box[k]) <= 0.05) : s.box === p.box;
    if (!same) note('boxes', i, 'box', s.box, p.box);
  });
  return diff;
}

each(test, 'Stage_EveryFixture_MatchesTheRealPage', async (page, c) => {
  await isolate(page);
  await openCase(page, c);
  const l = await page.evaluateHandle(() => window.__logic), tab = await realPage(page, l);
  await readyStage(page, tab);
  const diff = compare(await readAll(page, 'stage'), await readAll(tab, 'page'));
  expect.soft(diff.values, diff.first.join('\n')).toBe(0);
  expect.soft(diff.boxes, diff.first.join('\n')).toBe(0);
});

// The page of pending-before-s12-16.json. The project key and srcHash come from these exact texts and from the layers.json and the
// HTML that project() wraps around them (ctx-helpers.js): never change either, or the seed no longer belongs to this page.
const SEED_PAGE = { body: '<p class="x">a</p><p>b</p>', css: 'html{color:red}\nbody{padding:20px}\n.x{margin:4px}' };
const seedTargets = (seed) => Object.values(seed.byProject)[0].changes.map((c) => [c.prop, c.ids.join(), (c.src || '').split('|')[1]]);
const SEED_TARGETS = [['color', '0', 'html'], ['padding', '0', 'body'], ['margin', '0.0', '.x']];

test('Pending_BeforeTheRealBody_IsRecorded', async ({ page }) => {
  test.skip(!RECORD || fs.existsSync(SEED), 'recorded before S12.16: no later code edits html{} from L0, and a recorded seed is never replaced');
  await project(page, SEED_PAGE);
  for (const [prop, value] of [['color', 'rgb(0, 0, 255)'], ['padding', '30px']]) {
    await page.evaluate(async ({ prop, value }) => { // edit() looks inside L0, never at it
      const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
      await commit({ scope: 'one', selId: '0' });
      l.applyEdit(prop, value);
      await commit({});
    }, { prop, value });
  }
  await edit(page, '.x', 'margin', '8px', 'one');
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('layers/v1/pending') || '{"byProject":{"":{"changes":[]}}}'));
  await expect.poll(async () => seedTargets(await saved())).toEqual(SEED_TARGETS);
  fs.writeFileSync(SEED, JSON.stringify(await saved(), null, 2) + '\n');
});

test('Pending_Seed_HoldsTheThreeTargetsOfItsPage', async ({ page }) => {
  const seed = readJson(SEED);
  expect(seedTargets(seed)).toEqual(SEED_TARGETS);
  await project(page, SEED_PAGE);
  expect(await page.evaluate(() => [window.__logic.pendingKey, window.__logic.pendingHash])).toEqual(Object.entries(seed.byProject).map(([key, entry]) => [key, entry.hash])[0]);
});

// ---- The real <html> and <body> on the stage. project() works once per load, so every case is a test of its own.
// The page built by project() on the stage and as a real page, everything computed compared.
// except: properties whose computed value may differ, for the reason the caller gives.
async function expectLikeThePage(page, opts, except = []) {
  await isolate(page);
  await project(page, opts);
  const l = await page.evaluateHandle(() => window.__logic), tab = await realPage(page, l);
  await readyStage(page, tab);
  const diff = compare(await readAll(page, 'stage'), await readAll(tab, 'page'), except);
  expect.soft(diff.values, diff.first.join('\n')).toBe(0);
  expect.soft(diff.boxes, diff.first.join('\n')).toBe(0);
}
// Of the first stage element that matches sel: a computed property, and whether block `ord` of style.css is among its rules.
const onStage = (page, sel, prop, ord = 0) => page.evaluate(({ sel, prop, ord }) => {
  const l = window.__logic, el = l.mockRoot.getRootNode().querySelector(sel);
  return el && { value: getComputedStyle(el)[prop], hit: l.hitsOf(el).some((h) => h.block === l.origin.block('style.css', ord)) };
}, { sel, prop, ord });
const nodesOf = (page, of = (n) => n.id) => page.evaluate((of) => window.__logic.state.nodes.map(new Function('n', `return (${of})(n)`)), String(of));
const ONE = 'OnlyChild', MANY = 'SeveralChildren';
const RED = 'rgb(255, 0, 0)';

for (const [kids, rest] of [[ONE, ''], [MANY, '<p>b</p>']]) {
  test(`Edit_HtmlBodyRuleWins_TargetsIt ${kids}`, async ({ page }) => {
    await project(page, { body: `<main><p class="x">a</p></main>${rest}`, css: 'html body .x{color:red}\nmain .x{color:blue}' });
    expect(await onStage(page, '.x', 'color')).toEqual({ value: RED, hit: true });
    const [change] = await edit(page, '.x', 'color', 'rgb(0, 128, 0)', 'all');
    expect(change.src).toBe('style.css|html body .x|1');
  });
}

test('Stage_BodyClassAndPadding_StayOnBody', async ({ page }) => {
  await expectLikeThePage(page, {
    body: '<div class="app"><div class="x">a</div></div>', bodyAttrs: ' class="dark"',
    css: 'body.dark .x{border:3px solid}\nbody{padding:20px;background:rgb(1, 2, 3)}\n.app{background:rgb(4, 5, 6)}',
  });
  expect(await onStage(page, '.x', 'borderTopWidth')).toEqual({ value: '3px', hit: true });
  expect((await nodesOf(page, (n) => [n.x, n.y, n.bg]))[0]).toEqual([28, 28, 'rgb(4, 5, 6)']);
});

for (const [css, sel, prop, value, attrs = {}] of [
  [':root[data-theme=dark]{color:red}', 'html', 'color', RED, { html: ' data-theme="dark"' }],
  ['html.dark .x{color:red}', '.x', 'color', RED, { html: ' class="dark"' }],
  ['html:has(.x){color:red}', 'html', 'color', RED],
  ['* + *{margin-top:7px}', 'body', 'marginTop', '7px'],
  ['body:not(:first-child){color:red}', 'body', 'color', RED],
  ['.card{html.dark &{color:red}}', '.card', 'color', RED, { html: ' class="dark"' }],
  ['.card{:root.dark &{color:red}}', '.card', 'color', RED, { html: ' class="dark"' }],
  ['.card{@media all{:root.dark &{color:red}}}', '.card', 'color', RED, { html: ' class="dark"' }],
  ['body{> div{color:red}}', 'body > div', 'color', RED],
  [':host,:root{font-size:120%}', 'html', 'fontSize', '19.2px'],
]) {
  test(`Stage_PageSelectors_MatchTheRealPage ${css}`, async ({ page }) => {
    await expectLikeThePage(page, { body: '<div class="card"><p class="x">a</p><p>b</p></div>', css, ...attrs });
    const nested = css.indexOf('{') !== css.lastIndexOf('{') ? 1 : 0; // the outer rule, block 0, is empty
    expect(await onStage(page, sel, prop, nested)).toEqual({ value, hit: true });
  });
}

for (const css of ['@scope (:root){.x{color:red}}', '@scope (.card) to (:root.dark :scope .y){p{color:red}}', '.card{@scope (:root.dark &){.x{color:red}}}']) {
  test(`Stage_ScopeAtRule_MatchesTheRealPage ${css}`, async ({ page }) => {
    await expectLikeThePage(page, { body: '<div class="card"><p class="x">a</p><p class="y">b</p></div>', css, html: ' class="dark"' });
    expect([(await onStage(page, '.x', 'color')).value, (await onStage(page, '.y', 'color')).value]).toEqual([RED, 'rgb(0, 0, 0)']);
  });
}

for (const [kids, rest] of [[ONE, ''], [MANY, '<p>b</p>']]) {
  test(`Stage_BodyAttributes_AreFiltered ${kids}`, async ({ page }) => {
    const bodyAttrs = ' onload="v_load" onclick="v_click" background="http://v-background.test/a.png" data-layers-x="v-layers" data-src="v-src" data-name="v-name" style="background:url(http://v-style.test/b.png)"';
    await project(page, { body: `<p>a</p>${rest}`, css: 'p{color:red}', bodyAttrs });
    const got = await page.evaluate(() => {
      const root = window.__logic.mockRoot, sh = root.getRootNode(), L0 = root.localName !== 'p';
      const names = [...sh.querySelectorAll('body'), ...(L0 ? [root] : [])].flatMap((e) => e.getAttributeNames());
      return { left: names.filter((n) => ['onload', 'onclick', 'background', 'data-layers-x', 'data-src'].includes(n) || (n === 'data-name' && !L0)), name: L0 ? root.dataset.name : null, html: sh.innerHTML };
    });
    expect(got.left).toEqual([]);
    expect(got.name).toBe(rest ? 'body' : null);
    for (const value of bodyAttrs.match(/v[-_]\w+/g)) expect(got.html).not.toContain(value);
  });
}

for (const [name, css, bodyAttrs] of [
  ['fixed', 'p{position:fixed}'], ['absolute', 'p{position:absolute}'], ['float', 'p{float:left}'],
  ['hidden', '', ' hidden'], ['display:none', '', ' style="display:none"'],
]) {
  test(`Scan_BodyWithoutHeight_KeepsItsChildren ${name}`, async ({ page }) => {
    await project(page, { body: '<p>a</p><p>b</p>', css, bodyAttrs });
    expect(await nodesOf(page)).toEqual(['0', '0.0', '0.1']);
    const finite = await page.evaluate(() => { const l = window.__logic; l.frame('0', true); const s = l.state; return [s.zoom, s.panX, s.panY].every(Number.isFinite); });
    expect(finite, 'the camera framed on L0').toBe(true);
  });
}

for (const display of ['none', 'contents']) {
  test(`Scan_BodyWithoutBox_StartsAtThePage display:${display}`, async ({ page }) => {
    await project(page, { body: '<p>a</p><p>b</p>', css: `body{display:${display}}`, ...layoutsOf({ main: ['', '<p>a</p><p>b</p>'], two: ['', '<p>a</p><p>b</p>'] }) });
    const box = (n) => [n.id, n.x, n.y, n.w, n.h];
    expect((await nodesOf(page, box))[0]).toEqual(['0', 0, 0, 0, 0]);
    const other = await page.evaluate(async () => { // another layout is scanned on an offscreen host
      const l = window.__logic, ctx = l.layoutCtx('two', await l.readLayout('two')), { nodes } = l.scanRoot(ctx.host, ctx.root);
      ctx.dispose(); return nodes.map((n) => [n.id, n.x, n.y, n.w, n.h]);
    });
    expect(other).toEqual(await nodesOf(page, box));
  });
}

test('Force_HoverOnRootAndBody_ReachesTheGroup', async ({ page }) => {
  const css = 'body:hover .x{color:rgb(1, 1, 1)}\n:root:hover .x{background-color:rgb(2, 2, 2)}';
  await project(page, { body: '<div><p class="x">a</p><p class="x">b</p></div>', css });
  await page.evaluate(() => new Promise((done) => window.__logic.setState({ selId: '0.0' }, done)));
  await act(page, 'setForce', ['hover']);
  expect(await onStage(page, '.x', 'color')).toMatchObject({ value: 'rgb(1, 1, 1)' });
  expect(await onStage(page, '.x', 'backgroundColor')).toMatchObject({ value: 'rgb(2, 2, 2)' });
  await edit(page, '.x', 'color', 'rgb(3, 3, 3)', 'all');
  const changes = await edit(page, '.x', 'backgroundColor', 'rgb(4, 4, 4)', 'all');
  expect(changes.map((c) => [c.src, c.ids, c.states])).toEqual([
    ['style.css|body:hover .x|1', ['0.0', '0.1'], ['hover']], ['style.css|:root:hover .x|2', ['0.0', '0.1'], ['hover']],
  ]);
  const proof = await page.evaluate(async () => {
    const l = window.__logic, { kept, refused, notes } = await l.proveSet(l.state.changes, { live: () => true });
    return { kept: kept.map((c) => c.prop), refused: refused.length, notes: notes.map((n) => n.code) };
  });
  expect(proof).toEqual({ kept: ['color', 'backgroundColor'], refused: 0, notes: [] });
});

test('Pending_SavedBefore_Reopens', async ({ page }) => {
  const seed = readJson(SEED);
  await page.addInitScript((text) => { if (!localStorage.getItem('layers/v1/pending')) localStorage.setItem('layers/v1/pending', text); }, JSON.stringify(seed));
  await project(page, SEED_PAGE);
  const back = await page.evaluate(() => window.__logic.state.changes.map((c) => [c.prop, c.ids.join(), c.src.split('|')[1]]));
  expect(back).toEqual(SEED_TARGETS);
});

// The meta goes in the <head>, where project() has no option for it.
const withMeta = (content, css) => ({
  body: '', css,
  files: [['index.html', `<!doctype html><html><head><meta name="color-scheme" content="${content}"></head><body><p class="x">a</p><button>b</button></body></html>`]],
});
for (const [content, scheme, color] of [['dark', 'dark', 'rgb(255, 255, 255)'], ['x;}', 'normal', 'rgb(0, 0, 0)'], ['dark /*', 'dark', 'rgb(255, 255, 255)'], ['var(--x)', 'normal', 'rgb(0, 0, 0)']]) {
  test(`Stage_ColorSchemeMeta_IsHonoured ${content}`, async ({ page }) => {
    // on a page the meta changes what is painted but color-scheme still computes to normal; the stage has only the property
    await expectLikeThePage(page, withMeta(content, '.x{padding:3px}'), scheme === 'normal' ? [] : ['color-scheme']);
    expect(await page.evaluate(() => getComputedStyle(window.__logic.pageEl).colorScheme)).toBe(scheme);
    expect(await onStage(page, '.x', 'color')).toMatchObject({ value: color });
    expect(await onStage(page, '.x', 'paddingTop')).toEqual({ value: '3px', hit: true }); // the sheet after the base still applies
  });
}

test('Rules_BodyKey_NamesTheRootOrigin', async ({ page }) => {
  await project(page, { body: '<p>a</p><p>b</p>', css: 'p{color:red}', man: { rules: { body: 'src/app.tsx|Page|3' } } });
  expect((await nodesOf(page, (n) => n.src))[0]).toBe('src/app.tsx|Page|3');
});

// A project of several layouts: { id: [attributes of <html>, body] }.
const layoutsOf = (pages) => ({
  man: { layouts: Object.keys(pages).map((id) => ({ id, name: id, mock: id + '.html' })) },
  files: Object.entries(pages).map(([id, [html, body]]) => [id + '.html', `<!doctype html><html${html}><body>${body}</body></html>`]),
});

for (const [name, other, uses] of [['BodyOnly', '<section>z</section>', '1 uso'], ['BodyAndOnlyChild', '<div class="card">z</div>', '2 usos'], ['BodyIsTheRoot', '<p>y</p><p>z</p>', '1 uso']]) {
  test(`Probe_RuleSharedWithBody_CountsTheOtherLayout ${name}`, async ({ page }) => {
    const pages = layoutsOf({ main: ['', '<main><p class="card">a</p><p class="card">b</p></main>'], two: ['', other] });
    await project(page, { body: '', css: 'body, .card{color:red}', ...pages });
    await page.evaluate(() => new Promise((done) => window.__logic.setState({ selId: '0.0', scope: 'all' }, done)));
    await act(page, 'wantProbe');
    await expect(page.getByText(`também afeta two (${uses})`, { exact: true }).first()).toBeVisible();
  });
}

test('Layout_Switch_DropsTheOtherPageAttributes', async ({ page }) => {
  await project(page, { body: '', css: 'html.dark .x{color:red}', ...layoutsOf({ main: [' class="dark"', '<p class="x">a</p>'], two: ['', '<p class="x">b</p>'] }) });
  expect(await onStage(page, '.x', 'color')).toMatchObject({ value: RED });
  await act(page, 'switchLayout', 'two');
  await page.waitForFunction(() => { const l = window.__logic; return l.loadedSeq === l.loadSeq && l.state.project.layoutId === 'two'; });
  expect((await onStage(page, '.x', 'color')).value).not.toBe(RED);
  const dark = await page.evaluate(() => { const sh = window.__logic.mockRoot.getRootNode(); return [sh.host, ...sh.querySelectorAll('*')].filter((e) => e.classList.contains('dark')).length; });
  expect(dark).toBe(0);
});

test('Stage_FormWithClosestField_Mounts', async ({ page }) => {
  await project(page, { body: '<form class="x"><input name="closest"></form>', css: '.x{color:red}' });
  expect(await nodesOf(page, (n) => n.tag)).toEqual(['form', 'input']);
  expect(await onStage(page, '.x', 'color')).toEqual({ value: RED, hit: true });
  await edit(page, 'input', 'color', 'rgb(1, 2, 3)', 'one');
  const proof = await page.evaluate(async () => { const l = window.__logic, { kept, refused } = await l.proveSet(l.state.changes, { live: () => true }); return [kept.length, refused.length]; });
  expect(proof).toEqual([1, 0]);
});

// A field named after a member shadows it on its <form>: each climb from an element must still end.
for (const [css, rest] of [['p{color:red}', ''], ['.x{color:red}', ''], ['input{color:red}', '<p>b</p>']]) {
  test(`Stage_FormWithParentElementField_Opens ${css}${rest}`, async ({ page }) => {
    await project(page, { body: `<form class="x"><input name="parentElement"></form>${rest}`, css });
    expect(await nodesOf(page, (n) => n.tag)).toEqual(rest ? ['body', 'form', 'input', 'p'] : ['form', 'input']);
    const changes = await edit(page, 'input', 'color', 'rgb(1, 2, 3)', 'one');
    expect(changes.map((c) => [c.prop, c.to])).toEqual([['color', 'rgb(1, 2, 3)']]);
    const proof = await page.evaluate(async () => { const l = window.__logic, { kept, refused } = await l.proveSet(l.state.changes, { live: () => true }); return [kept.length, refused.length]; });
    expect(proof).toEqual([1, 0]);
  });
}

for (const [kids, rest] of [[ONE, ''], [MANY, '<p>b</p>']]) {
  test(`Interactions_BodyAndHtml_ToggleOnTheStage ${kids}`, async ({ page }) => {
    const chip = (label, selector, name) => ({ label, class: { selector, name } });
    const items = [chip('No corpo', 'body', 'x'), chip('Na raiz', 'html', 'h'), chip('Sem alvo', ':root', 'r')];
    await project(page, { body: `<div><p class="y">a</p></div>${rest}`, css: 'body.x .y{color:red}\nhtml.h .y{left:5px}', man: { interactions: [{ key: 'pg', label: 'Página', groups: [{ label: 'Classe', items }] }] } });
    const dead = await page.evaluate(() => window.__logic.state.project.warn.find((w) => w.includes('sem alvo no mock')));
    expect(dead).toContain('1 seletor(es) de interactions sem alvo no mock: Página › Sem alvo → :root');
    await page.getByText('Interagir', { exact: false }).first().click();
    await page.getByText('Página', { exact: true }).click();
    for (const [label, prop, value, ord] of [['No corpo', 'color', RED, 0], ['Na raiz', 'left', '5px', 1]]) {
      expect((await onStage(page, '.y', prop, ord)).hit).toBe(false);
      await page.getByText(label, { exact: true }).click();
      await expect.poll(() => onStage(page, '.y', prop, ord)).toEqual({ value, hit: true });
    }
    await page.getByText('No corpo', { exact: true }).click();
    await expect.poll(async () => (await onStage(page, '.y', 'color')).hit).toBe(false);
  });
}

// G13: what the page does not declare must not come from the editor's theme.
const PLAIN = { body: '<p class="x">a</p><p>b</p>', css: '.x{margin:4px}' };
const THEMES = {
  atual: [['setCfg', 'theme', 'Dark'], ['setCfg', 'theme', 'Bright · 1 Papel']],
  mesa: [['setMesa', { follow: false, theme: 'Sala escura' }], ['setMesa', { follow: false, theme: 'Papel' }]],
};
for (const [ui, themes] of Object.entries(THEMES)) {
  test(`Theme_Change_KeepsThePageColors ${ui}`, async ({ page }) => {
    await connectEntries(page, [
      ['layers.json', JSON.stringify({ name: 'Plain', viewport: { width: 600, height: 400 }, mock: 'index.html', styles: ['style.css'] })],
      ['index.html', `<!doctype html><html><body>${PLAIN.body}</body></html>`], ['style.css', PLAIN.css],
    ], { ui });
    await act(page);
    const seen = [], editor = [];
    for (const theme of themes) {
      await act(page, ...theme);
      await act(page, 'scan');
      seen.push(await nodesOf(page, (n) => [n.id, n.color, n.bg]));
      editor.push(await page.evaluate(() => getComputedStyle(document.body).color));
    }
    expect(editor[0], 'the editor itself changed color').not.toBe(editor[1]);
    expect(seen[1]).toEqual(seen[0]);
    expect(seen[0].map((n) => n[1])).toEqual(Array(3).fill('rgb(0, 0, 0)'));
  });
}

test('Value_InlineOnBody_IsSearched', async ({ page }) => {
  await connectEntries(page, [
    ['layers.json', JSON.stringify({ name: 'Plain', viewport: { width: 600, height: 400 }, mock: 'index.html' })],
    ['index.html', '<!doctype html><html><body style="padding:1.5rem"><p>a</p><p>b</p></body></html>'],
  ], { ui: 'mesa' });
  await page.locator('[data-mesa="left"]').getByRole('searchbox', { name: 'Buscar elemento ou texto' }).fill('1.5rem');
  await act(page);
  await expect.poll(() => page.evaluate(() => [...(window.__logic.state.valHits?.map ?? [])])).toEqual([['0', 'padding: 1.5rem']]);
});
