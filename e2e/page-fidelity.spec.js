import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { act, edit, openSeed, project, readSeed, SEED_PAGE } from './ctx-helpers.js';
import { connectEntries, readDisk, SCREENS } from './folder-helpers.js';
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
  const seed = readSeed();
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

// The verdict of the proof on a list of changes.
const provedBy = (page, changes) => page.evaluate(async (changes) => {
  const { kept, refused, notes } = await window.__logic.proveSet(changes, { live: () => true });
  return { kept: kept.length, refused: refused.map((r) => r.diffs.map((d) => d.prop)), notes: notes.map((n) => n.code) };
}, changes);

for (const [kids, rest] of [[ONE, ''], [MANY, '<p>b</p>']]) {
  test(`Edit_BodyAttributesRuleWins_TargetsItAndIsProven ${kids}`, async ({ page }) => {
    await project(page, { body: `<main><p class="x">a</p></main>${rest}`, bodyAttrs: ' id="home" class="dark" data-theme="night"', css: '#home.dark[data-theme=night] .x{color:red}\nmain .x{color:blue}' });
    expect(await onStage(page, '.x', 'color')).toEqual({ value: RED, hit: true });
    const changes = await edit(page, '.x', 'color', 'rgb(0, 128, 0)', 'all');
    expect(changes.map((c) => c.src)).toEqual(['style.css|#home.dark[data-theme=night] .x|1']);
    expect(await provedBy(page, changes)).toEqual({ kept: 1, refused: [], notes: [] });
  });
}

for (const tag of ['body', 'html']) {
  test(`Proof_StateRuleOfThePageTag_HasTheStrengthOfATag ${tag}`, async ({ page }) => {
    await project(page, { body: '<main class="app"><p class="x">a</p></main>', css: `.app .x:hover{color:red}\n${tag} .x:hover{color:blue}` });
    await page.evaluate(() => new Promise((done) => window.__logic.setState({ selId: '0.0' }, done)));
    await act(page, 'setForce', ['hover']);
    expect(await onStage(page, '.x', 'color')).toMatchObject({ value: RED });
    const changes = await edit(page, '.x', 'color', 'rgb(0, 128, 0)', 'all');
    expect(changes.map((c) => c.src)).toEqual(['style.css|.app .x:hover|1']);
    expect(await provedBy(page, changes)).toEqual({ kept: 1, refused: [], notes: [] });
    // the same change on the rule that loses on a real page
    expect(await provedBy(page, changes.map((c) => ({ ...c, src: `style.css|${tag} .x:hover|2`, ord: 1 })))).toEqual({ kept: 0, refused: [['color']], notes: [] });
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
    const bodyAttrs = ' onload="v_load" onclick="v_click" background="http://v-background.test/a.png" data-layers-x="v-layers" data-src="v-src" data-name="v-name" style="background:url(http://v-style.test/b.png);mask-image:image-set(&quot;http://v-set.test/c.png&quot; 1x)"';
    await project(page, { body: `<p>a</p>${rest}`, css: 'p{color:red}', bodyAttrs, html: ' style="list-style-image:-webkit-image-set(\'//v-html.test/d.png\' 1x)"' });
    const got = await page.evaluate(() => {
      const root = window.__logic.mockRoot, sh = root.getRootNode(), L0 = root.localName !== 'p';
      const names = [...sh.querySelectorAll('body'), ...(L0 ? [root] : [])].flatMap((e) => e.getAttributeNames());
      return { left: names.filter((n) => ['onload', 'onclick', 'background', 'data-layers-x', 'data-src'].includes(n) || (n === 'data-name' && !L0)), name: L0 ? root.dataset.name : null, html: sh.innerHTML };
    });
    expect(got.left).toEqual([]);
    expect(got.name).toBe(rest ? 'body' : null);
    for (const value of [...bodyAttrs.match(/v[-_]\w+/g), 'v-html']) expect(got.html).not.toContain(value);
  });
}

// A string is an address inside image-set(), and only there.
for (const [css, kept] of [
  ['p{background-image:image-set("http://v-far.test/a.png" 1x, "near.png" 2x)}', ['"near.png"']],
  ["p{background-image:-webkit-image-set('//v-far.test/a.png' 1x, url(near.png) 2x)}", ['url(near.png)']],
  ['p{background-image:IMAGE-SET(linear-gradient(rgb(0, 0, 0), red) 1x, "https://v-far.test/a.png" type("image/png") 2x)}', ['rgb(0, 0, 0)', 'type("image/png")']],
  ['p{background-image:image-set("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\'/%3E" 1x)}p::after{content:"http://text.test"}', ['www.w3.org', '"http://text.test"']],
  ['p{background-image:image-set(url(data:,a\\)b) 1x, "http://v-far.test/a.png" 2x)}p::after{content:")("}', ['data:,a', '")("']],
  // what only looks like a string or a url() ends where the browser ends it, or the filter loses its place
  ['b{--x:\\"}p{background-image:image-set("http://v-far.test/a.png" 1x, "near.png" 2x)}', ['--x:\\"', '"near.png"']],
  ['b{--x:my-url(a ")")}p{background-image:image-set("http://v-far.test/a.png" 1x, "near.png" 2x)}', ['my-url(a ")")', '"near.png"']],
  ['b{color:"a\n}p{background-image:image-set("http://v-far.test/a.png" 1x, "near.png" 2x)}', ['"near.png"']],
  ['p::after{content:"a\\\r\nb"}p{background-image:image-set("http://v-far.test/a.png" 1x, "near.png" 2x)}', ['"near.png"']],
]) {
  test(`Stage_RemoteStringInImageSet_IsDropped ${css}`, async ({ page }) => {
    await project(page, { body: '<p>a</p><p>b</p>', css });
    const text = await page.evaluate(() => window.__logic.mockRoot.getRootNode().querySelector(':host > style').textContent);
    expect(text).not.toContain('v-far');
    for (const part of kept) expect(text).toContain(part);
  });
}

// The browser closes by itself what the end of the sheet leaves open: the address would be live.
for (const end of ['"https://v-far.test/a.png', "'https://v-far.test/a.png", '"https://v-far.test/a.png"', 'url(https://v-far.test/a.png', 'url("https://v-far.test/a.png', 'url( \'https://v-far.test/a.png']) {
  test(`Stage_RemoteAddressInImageSetLeftOpen_AsksForNothing ${end}`, async ({ page }) => {
    const asked = [];
    page.on('request', (r) => { if (r.url().includes('v-far')) asked.push(r.url()); }); // also sees one that the CSP then blocks
    await project(page, { body: '<p>a</p><p>b</p>', css: 'p{background-image:image-set(' + end });
    await expect.poll(() => page.evaluate(() => getComputedStyle(window.__logic.mockRoot.querySelector('p')).backgroundImage)).toBe('image-set(url("about:blank") 1dppx)');
    await page.waitForTimeout(300);
    expect(asked).toEqual([]);
  });
}

// 200 KB of what never closes. The load takes about 2 s; with a filter that reads to the end again from each opening, 10 s.
for (const before of ['', 'p{background-image:image-set(']) for (const open of ['url(', '"\\', "'\\", '/*']) {
  test(`Stage_LongSheetOfUnclosedTokens_LoadsInTime ${before}${open}`, async ({ page }) => {
    const start = Date.now();
    await project(page, { body: '<p>a</p><p>b</p>', css: before + open.repeat(2e5 / open.length) });
    expect(Date.now() - start).toBeLessThan(5000);
  });
}

// In the document of a window this name shadows the member; the loader reads a parsed one, which in Chromium has no named elements.
for (const name of ['head', 'documentElement', 'body']) {
  test(`Stage_FormNamedAsADocumentMember_Mounts ${name}`, async ({ page }) => {
    await project(page, { body: `<div class="x"><form name="${name}"><p>a</p></form></div><p>b</p>`, css: 'p{color:red}', bodyAttrs: ' data-src="v-src"' });
    expect(await nodesOf(page, (n) => n.tag)).toEqual(['body', 'div', 'form', 'p', 'p']);
    const marks = await page.evaluate(() => { const sh = window.__logic.mockRoot.getRootNode(); return [[...sh.querySelectorAll('[data-layers-page]')].map((e) => e.localName), sh.querySelector('head').childNodes.length, sh.querySelector('body').hasAttribute('data-src')]; });
    expect(marks).toEqual([['html'], 0, false]);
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
  await openSeed(page);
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

// ---- The sheet: the page's own background, drawn behind every layer. project() opens a page of 600 x 400.
const CANVAS = { light: 'rgb(255, 255, 255)', dark: 'rgb(18, 18, 18)' }, CLEAR = 'rgba(0, 0, 0, 0)', NO_FILL = ['transparent', CLEAR];
const SMALL = '<div class="x"><p class="y">a</p></div>', SMALL_CSS = '.x{width:200px;height:80px;margin:0}.y{margin:0}', TWO_KIDS = '<div class="x"><p class="y">a</p></div><p>b</p>';
// What is drawn now: the sheet, its place and the plane of L0. null = no sheet.
const sheetOf = (page) => page.evaluate(() => {
  const e = document.querySelector('[data-page-sheet]'); if (!e) return null;
  const z = (el) => parseFloat(/translateZ\((-?[\d.]+)px\)/.exec(el.style.transform)[1]), of = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
  const plane = document.querySelector('[data-plane="0"]'), group = plane.closest('[data-plane-group]'), c = getComputedStyle(e), p = getComputedStyle(plane);
  return {
    size: [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight], box: of(e), stage: of(window.__logic.stageRef.current), z: z(e), opacity: +e.style.opacity, events: c.pointerEvents, color: c.backgroundColor, image: c.backgroundImage, outline: c.outlineStyle, shadow: c.boxShadow,
    first: e.parentElement.firstElementChild === e, isPlane: e.matches('[data-plane]') || !!e.closest('[data-plane]'), groups: document.querySelectorAll('[data-plane-group]').length,
    plane: { z: z(group || plane), opacity: +plane.style.opacity, color: p.backgroundColor, image: p.backgroundImage, outline: p.outlineStyle },
  };
});
// The colors of a strip of the screen, one [r, g, b] per pixel.
const pixels = async (page, clip) => {
  const png = (await page.screenshot({ clip, animations: 'disabled' })).toString('base64');
  return page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' })), ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const d = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    return Array.from({ length: d.length / 4 }, (_, i) => [...d.slice(i * 4, i * 4 + 3)]);
  }, png);
};
const settledView = (page) => page.waitForTimeout(450); // the planes ease over .35s
// Seen from the front, the color at a point of the page that no layer covers.
async function pagePixel(page, x = 300, y = 300) {
  await act(page, 'setState', { flat: true, yaw: 0, tilt: 0 });
  await page.mouse.move(0, 0);
  await settledView(page);
  const { box: [l, t, r, b], size: [, , w, h] } = await sheetOf(page);
  return (await pixels(page, { x: Math.round(l + (r - l) * x / w), y: Math.round(t + (b - t) * y / h), width: 1, height: 1 }))[0];
}
const near = (got, want, by = 2) => expect(Math.max(...got.map((v, i) => Math.abs(v - want[i]))), `${got} against ${want}`).toBeLessThanOrEqual(by);
const rgbOf = (css) => css.match(/\d+/g).slice(0, 3).map(Number);
const pageState = (page) => page.evaluate(() => window.__logic.state.page);

for (const [name, { css = '', html, meta, body = SMALL }, bg, canvas, l0 = null] of [
  ['Body', { css: 'body{background:rgb(10, 120, 30)}' }, 'rgb(10, 120, 30)', CANVAS.light],
  ['Html', { css: 'html{background:rgb(10, 120, 30)}body{background:rgb(200, 0, 90)}', body: TWO_KIDS }, 'rgb(10, 120, 30)', CANVAS.light, 'rgb(200, 0, 90)'],
  ['None', {}, CLEAR, CANVAS.light],
  ['NoneSeveralChildren', { body: TWO_KIDS }, CLEAR, CANVAS.light],
  ['NoneDark', { css: 'html{color-scheme:dark}' }, CLEAR, CANVAS.dark],
  ['NoneDarkMeta', { meta: 'dark' }, CLEAR, CANVAS.dark],
]) {
  test(`Sheet_Background_FollowsThePage ${name}`, async ({ page }) => {
    const opts = { body, css: SMALL_CSS + css };
    await project(page, meta ? { ...opts, files: [['index.html', `<!doctype html><html><head><meta name="color-scheme" content="${meta}"></head><body>${body}</body></html>`]] } : opts);
    expect(await pageState(page)).toEqual({ canvas, bg, bgImg: 'none' });
    expect(await sheetOf(page)).toMatchObject({ color: bg === CLEAR ? canvas : bg, image: 'none' });
    near(await pagePixel(page), rgbOf(bg === CLEAR ? canvas : bg), 1);
    if (canvas === CANVAS.dark) expect((await onStage(page, '.y', 'color')).value).toBe('rgb(255, 255, 255)');
    if (l0) expect((await sheetOf(page)).plane.color).toBe(l0);
  });
}

const HALF_IMAGE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Crect width='100%25' height='100%25' fill='%2300f' fill-opacity='.5'/%3E%3C/svg%3E")`;
for (const [name, css, want] of [
  ['Color', 'body{background:rgba(255,0,0,.5)}', [255, 127, 127]], ['ColorDark', 'html{color-scheme:dark}body{background:rgba(255,0,0,.5)}', [137, 9, 9]],
  ['HtmlColor', 'html{background:rgba(255,0,0,.5)}', [255, 127, 127]],
  ['Image', `body{background-image:${HALF_IMAGE}}`, [127, 127, 255]], ['ImageDark', `html{color-scheme:dark}body{background-image:${HALF_IMAGE}}`, [9, 9, 137]],
  ['ImageOverColor', `body{background:${HALF_IMAGE} rgba(255,0,0,.5)}`, [127, 64, 191]],
]) {
  test(`Sheet_TranslucentBackground_BlendsWithCanvas ${name}`, async ({ page }) => {
    await isolate(page);
    await project(page, { body: SMALL, css: SMALL_CSS + css });
    const tab = await realPage(page, await page.evaluateHandle(() => window.__logic)), [real] = await pixels(tab, { x: 300, y: 300, width: 1, height: 1 });
    near(real, want);
    await page.bringToFront();
    near(await pagePixel(page), real);
  });
}

for (const [name, ui, view] of [['atual', 'atual', null], ['mesa', 'mesa', null], ['mesaBranch', 'mesa', ['branchFrom', '0.0']], ['mesaBranchOfTheRoot', 'mesa', ['branchFrom', '0']]]) {
  test(`Frame_RootSmallerThanThePage_FitsThePage ${name}`, async ({ page }) => {
    await project(page, { body: SMALL, css: SMALL_CSS, ui });
    if (view) await act(page, ...view);
    await act(page, 'frame', '0');
    await settledView(page);
    const { box, stage } = await sheetOf(page);
    for (const i of [0, 1]) { expect(box[i]).toBeGreaterThanOrEqual(stage[i]); expect(box[i + 2]).toBeLessThanOrEqual(stage[i + 2]); }
  });
}

for (const [ui] of SCREENS) {
  test(`Sheet_FlatView_KeepsTheLevelFrame ${ui}`, async ({ page }) => {
    await project(page, { body: SMALL, css: 'body{margin:0}.x{width:600px;height:400px}.y{margin:0;position:relative;left:320px;top:200px;width:100px;height:40px}', ui });
    await act(page, 'setState', { flat: true, yaw: 0, tilt: 0, hoverLayer: null });
    await page.mouse.move(0, 0);
    await settledView(page);
    // the frame is 10 px outside its level: its left side, halfway down
    const { box: [l, t, r, b] } = await sheetOf(page), at = [l + (r - l) * 310 / 600, t + (b - t) * 220 / 400], strip = { x: Math.round(at[0]) - 4, y: Math.round(at[1]), width: 8, height: 1 };
    expect(new Set((await pixels(page, strip)).map(String))).toEqual(new Set(['255,255,255']));
    await act(page, 'setState', { hoverLayer: 1 });
    await settledView(page);
    const frame = await page.evaluate(() => [...document.querySelector('[data-page-sheet]').parentElement.children].filter((e) => e.style.transform === 'translateZ(-1px)').length);
    expect(frame).toBe(1);
    expect((await sheetOf(page)).z).toBeLessThan(-1);
    const seen = await pixels(page, strip), line = Math.max(...seen.flatMap((c) => c.map((v, i) => Math.abs(v - seen[0][i]))));
    expect(line, seen.join(' ')).toBeGreaterThan(20);
  });

  test(`Sheet_OnStage_CoversThePageAndIsInert ${ui}`, async ({ page }) => {
    await project(page, { body: SMALL, css: SMALL_CSS, ui });
    const ids = await nodesOf(page), inert = { size: [0, 0, 600, 400], events: 'none', isPlane: false, first: true, z: -1.5, outline: 'none', shadow: 'none' };
    for (const flat of [true, false]) {
      await act(page, 'setState', { flat });
      expect(await sheetOf(page), `flat ${flat}`).toMatchObject(inert);
    }
    expect(ids).toEqual(['0', '0.0']);
    expect(await page.evaluate(() => [...document.querySelectorAll('[data-plane]')].map((e) => e.dataset.plane))).toEqual(ids);
    await pagePixel(page);
    const { box: [l, t, r, b] } = await sheetOf(page);
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('[data-page-sheet], [data-plane]'), [(l + r) / 2, t + (b - t) * .75])).toBe(false);
    await act(page, 'isolate', '0.0');
    expect(await sheetOf(page)).toBe(null);
    await act(page, 'isolate', '0');
    expect(await sheetOf(page)).toMatchObject(inert);
    await act(page, 'unloadProject');
    expect([await sheetOf(page), await pageState(page)]).toEqual([null, null]);
  });
}

test('Sheet_BodyIsL0_PaintsOnce', async ({ page }) => {
  await project(page, { body: TWO_KIDS, css: `${SMALL_CSS}body{margin:0;height:400px;background:${HALF_IMAGE} rgba(255,0,0,.5)}` });
  expect(await pageState(page)).toMatchObject({ bg: 'rgba(255, 0, 0, 0.5)', bgImg: expect.stringContaining('svg') });
  expect((await nodesOf(page, (n) => [n.hasBg, n.bgImg, n.onSheet]))[0]).toEqual([false, 'none', true]);
  expect((await sheetOf(page)).plane).toMatchObject({ color: CLEAR, image: 'none' });
  near(await pagePixel(page), [127, 64, 191]); // the plane of L0 is over this point
});

test('Sheet_AfterASave_ShowsTheNewBackground', async ({ page }) => {
  const css = 'body{background:red}', GREEN = 'rgb(0, 128, 0)', BLUE = 'rgb(0, 0, 255)';
  await project(page, { body: TWO_KIDS, css });
  const save = (value) => page.evaluate(async (value) => {
    const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
    await commit({ selId: '0', scope: 'one' }); l.applyEdit('backgroundColor', value); await commit({});
    l.openSave(); await commit({}); await l.makeDraft(); await commit({}); await l.approve(); await commit({ modal: null });
  }, value);
  for (const value of [GREEN, BLUE]) { // the second edit starts from a body{} already written
    await save(value);
    expect(await readDisk(page, 'style.css')).toContain(value);
    await expect.poll(async () => (await pageState(page)).bg).toBe(value);
    near(await pagePixel(page), rgbOf(value), 1);
  }
  await act(page, 'loadProject');
  await expect.poll(async () => (await pageState(page))?.bg).toBe(BLUE);
  near(await pagePixel(page), rgbOf(BLUE), 1);
});

test('Sheet_ViewModes_FollowThePlaneOfTheRoot', async ({ page }) => {
  await project(page, { body: TWO_KIDS, css: `${SMALL_CSS}body{background:red;opacity:.5}`, ui: 'mesa' });
  await act(page, 'select', '0.0.0');
  const view = { flat: false, hoverLayer: null, solo: false, bones: false };
  const modes = [['flat', { flat: true }, 1], ['exploded', {}, 1], ['levelOfTheRoot', { hoverLayer: 0 }, 1], ['otherLevel', { hoverLayer: 1 }, .13], ['onlyOneLevel', { solo: true, active: 1 }, .13], ['bones', { bones: true }, .04]];
  await act(page, 'setMesa', { bones: 100 });
  for (const [name, patch, opacity] of modes) {
    await act(page, 'setState', { ...view, ...patch });
    const s = await sheetOf(page);
    expect(s, name).toMatchObject({ z: s.plane.z - 1.5, color: 'rgb(255, 0, 0)', outline: 'none', shadow: 'none', events: 'none' });
    expect(s.opacity, name).toBeCloseTo(opacity, 4);
    expect(s.plane.opacity, name).toBeCloseTo(opacity / 2, 4); // the element's own opacity is not the page's
  }
  await act(page, 'setState', view);
  await act(page, 'hideEl', '0.0');
  expect((await sheetOf(page)).opacity).toBe(1);
  await act(page, 'showAll');
  for (const id of ['0.0', '0']) {
    await act(page, 'branchFrom', id);
    const s = await sheetOf(page);
    expect([s.z - s.plane.z, s.opacity], `branch of ${id}`).toEqual([-1.5, 1]);
    await act(page, 'branchClear');
  }
  await act(page, 'isolate', '0.0');
  expect(await sheetOf(page)).toBe(null);
  await act(page, 'isolate', '0');
  expect(await sheetOf(page)).toMatchObject({ z: -1.5, opacity: 1 });
  const { stage: [l, t, , b] } = await sheetOf(page);
  await page.mouse.move(l + 60, (t + b) / 2);
  await page.mouse.down();
  for (const dx of [20, 60]) await page.mouse.move(l + 60 + dx, (t + b) / 2);
  await page.locator('[data-plane-group]').first().waitFor({ state: 'attached' });
  const drag = await sheetOf(page);
  expect(drag).toMatchObject({ first: true, z: drag.plane.z - 1.5, opacity: 1, size: [0, 0, 600, 400] });
  expect(drag.groups).toBeGreaterThan(0);
  await page.mouse.up();
});

test('Sheet_OnlyOneLevelWithNoFocus_FadesWithTheRoot', async ({ page }) => {
  await project(page, { body: TWO_KIDS, css: 'body{background:red;opacity:.5}' });
  await act(page, 'setState', { flat: false, layerFocus: false, solo: true, active: 1, selId: '0.0' });
  expect(await sheetOf(page)).toMatchObject({ opacity: .08, plane: { opacity: .08 } });
});

for (const [name, css, own] of [['Body', 'body{background:red}', true], ['BodyImage', `body{background:${HALF_IMAGE}}`, true], ['Html', 'html{background:red}', true], ['None', '', false]]) {
  test(`Sheet_BodyIsL0_StillCountsAsPainted ${name}`, async ({ page }) => {
    await project(page, { body: TWO_KIDS, css, ui: 'mesa' });
    await act(page, 'select', '0.0');
    await act(page, 'setState', { flat: false });
    const fill = (await sheetOf(page)).plane.color;
    if (own) expect(NO_FILL).toContain(fill); else expect(fill).toMatch(/, 0\.25\)$/);
    expect(await page.evaluate(() => window.__logic.groupsOf().has('0'))).toBe(!own);
  });

  test(`Sheet_BodyIsL0_HasNoWireOfABox ${name}`, async ({ page }) => {
    await project(page, { body: TWO_KIDS, css });
    await act(page, 'select', '0.0');
    await act(page, 'setState', { flat: false, hoverId: null });
    expect((await sheetOf(page)).plane.outline).toBe(own ? 'none' : 'solid');
  });
}

// Its body is a <frameset>, which no rule or search for a <body> tag finds.
test('Sheet_FramesetPage_Opens', async ({ page }) => {
  await connectEntries(page, [
    ['layers.json', JSON.stringify({ name: 'Frames', viewport: { width: 600, height: 400 }, mock: 'index.html' })],
    ['index.html', '<!doctype html><html><frameset cols="50%,50%"><frame name="a"><frame name="b"></frameset></html>'],
  ], { settle: false }); // the helper that waits for the tree looks for a <body>
  await page.locator('[data-plane]').first().waitFor();
  await act(page);
  expect(await nodesOf(page, (n) => n.tag)).toEqual(['frameset', 'frame', 'frame']);
  expect((await pageState(page)).canvas).toBe(CANVAS.light);
});

// A page taller or wider than the layout's window: its background goes as far as its root.
for (const [name, body, css, size, at, want] of [
  ['BodyIsL0', TWO_KIDS, 'body{margin:0;height:737px;background:rgb(20, 20, 20)}', [600, 737], [300, 700], [20, 20, 20]],
  ['OnlyChildUnderHtml', SMALL, 'html{background:rgb(10, 120, 30)}body{margin:0}.x{height:737px}', [600, 737], [300, 700], [10, 120, 30]],
  ['Wide', TWO_KIDS, 'body{margin:0;width:900px;height:300px;background:rgb(20, 20, 20)}', [900, 400], [800, 350], [20, 20, 20]],
  ['NoBackground', TWO_KIDS, 'body{margin:0;height:737px}', [600, 737], [300, 700], [255, 255, 255]],
]) {
  test(`Sheet_RootLargerThanThePage_IsCovered ${name}`, async ({ page }) => {
    await project(page, { body, css: SMALL_CSS + css });
    await act(page, 'frame', '0');
    near(await pagePixel(page, ...at), want);
    expect((await sheetOf(page)).size).toEqual([0, 0, ...size]);
  });
}

for (const [name, ui, view] of [['atual', 'atual', null], ['mesa', 'mesa', null], ['mesaBranch', 'mesa', ['branchFrom', '0.0']]]) {
  test(`Frame_RootLargerThanThePage_FitsTheSheet ${name}`, async ({ page }) => {
    await project(page, { body: TWO_KIDS, css: `${SMALL_CSS}body{margin:0;width:900px;height:1500px}`, ui });
    if (view) await act(page, ...view);
    await act(page, 'frame', '0');
    await settledView(page);
    const { box, stage, size } = await sheetOf(page);
    expect(size).toEqual([0, 0, 900, 1500]);
    for (const i of [0, 1]) { expect(box[i]).toBeGreaterThanOrEqual(stage[i]); expect(box[i + 2]).toBeLessThanOrEqual(stage[i + 2]); }
  });
}

test('Sheet_PicoCss_ReachesTheEndOfThePage', async ({ page }) => {
  await page.goto('/?layers=fixtures/pico-css/');
  await readNodes(page);
  await act(page);
  const [bottom, pageH] = await page.evaluate(() => { const { nodes: [n], pageH } = window.__logic.state; return [n.y + n.h, pageH]; });
  expect(bottom).toBeGreaterThan(pageH);
  expect((await sheetOf(page)).size[3]).toBe(Math.round(bottom));
});

// The same points of the real page and of the stage. Every point is outside .x, the only layer with a place of its own.
const FAINT_GREEN = 'linear-gradient(rgba(0,255,0,.5),rgba(0,255,0,.5))';
for (const [name, css, want, body = SMALL] of [
  ['BodyOverHtml', 'html{background:#00f}body{background:#f00;margin:0;height:300px}', [[300, 200, [255, 0, 0]], [300, 350, [0, 0, 255]]]],
  ['BodyOverHtmlWithMargin', 'html{background:#00f}body{background:#f00;margin:50px;height:300px}', [[300, 200, [255, 0, 0]], [300, 25, [0, 0, 255]], [300, 375, [0, 0, 255]]]],
  ['TranslucentBodyOverHtml', 'html{background:#00f}body{background:rgba(255,0,0,.5);margin:0;height:300px}', [[300, 200, [127, 0, 127]]]],
  ['ImageOfBodyOverHtml', `html{background:#00f}body{background:${FAINT_GREEN} #f00;margin:0;height:300px}`, [[300, 200, [127, 127, 0]], [300, 350, [0, 0, 255]]]],
  ['InvisibleBodyOverHtml', 'html{background:#00f}body{background:#f00;visibility:hidden;margin:0;height:300px}', [[300, 200, [0, 0, 255]]]],
  ['TextClipBodyOverHtml', 'html{background:#00f}body{background:#f00;background-clip:text;margin:0;height:300px}', [[300, 200, [0, 0, 255]]]],
  ['InvisibleBodyAlone', 'body{background:#f00;visibility:hidden;margin:0;height:300px}', [[300, 200, [255, 0, 0]]]],
  ['ClearHtml', 'html{background:rgba(255,255,255,0)}body{background:red}', [[300, 300, [255, 0, 0]]]],
  ['ClearHtmlOklch', 'html{background:oklch(0.5 0.1 20 / 0)}body{background:red}', [[300, 300, [255, 0, 0]]]],
  ['ClearHtmlNone', 'html{background:oklch(0.5 0.1 20 / none)}body{background:red}', [[300, 300, [255, 0, 0]]]],
  ['ClearBodyOklch', 'body{background:oklch(0.5 0.1 20 / 0)}', [[300, 300, [255, 255, 255]]]],
  ['ContentsBody', 'body{display:contents;background:red}', [[300, 300, [255, 255, 255]]]],
  ['ContentsBodyIsL0', 'body{display:contents;background:red}', [[300, 300, [255, 255, 255]]], TWO_KIDS],
  ['ContentsBodyOverHtml', 'html{background:#00f}body{display:contents;background:red}', [[300, 300, [0, 0, 255]]]],
  ['HiddenBodyIsL0', 'body{display:none;background:red}', [[300, 300, [255, 255, 255]]], TWO_KIDS],
  ['TextClip', 'body{background:linear-gradient(#00f,#00f);background-clip:text}', [[300, 300, [0, 0, 255]]]],
  ['TextClipIsL0', 'body{background:linear-gradient(#00f,#00f);background-clip:text}', [[300, 300, [0, 0, 255]]], TWO_KIDS],
]) {
  test(`Sheet_Background_IsThatOfTheRealPage ${name}`, async ({ page }) => {
    await isolate(page);
    await project(page, { body, css: SMALL_CSS + css });
    const tab = await realPage(page, await page.evaluateHandle(() => window.__logic)), real = [];
    for (const [x, y, color] of want) { const [seen] = await pixels(tab, { x, y, width: 1, height: 1 }); near(seen, color); real.push(seen); }
    await page.bringToFront();
    for (const [i, [x, y]] of want.entries()) near(await pagePixel(page, x, y), real[i]);
  });
}

test('Sheet_BodyOverHtml_IsInertAndNotInTheTree', async ({ page }) => {
  await project(page, { body: SMALL, css: `${SMALL_CSS}html{background:#00f}body{background:#f00;margin:50px;height:300px}` });
  const seen = await pagePixel(page, 300, 200);
  near(seen, [255, 0, 0]);
  expect(await nodesOf(page)).toEqual(['0', '0.0']);
  const { box: [l, t, r, b] } = await sheetOf(page);
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('[data-page-sheet], [data-plane]'), [(l + r) / 2, (t + b) / 2])).toBe(false);
});

test('Scan_ClearColorInAnySpace_IsNoBackground', async ({ page }) => {
  await project(page, { body: '<p>a</p><p>b</p><p>c</p><p>d</p>', css: 'p{background:rgba(255,0,0,0)}p+p{background:oklch(0.5 0.1 20 / 0)}p+p+p{background:oklch(0.5 0.1 20 / .5)}p+p+p+p{background:rgba(255,0,0,.1)}' });
  expect((await nodesOf(page, (n) => n.hasBg)).slice(1)).toEqual([false, false, true, true]);
});

// Across each edge of the sheet, seen from the front, every pixel is between the color of the page and that of the stage.
// over: how far outside them one may be on the current screen; 2 on Mesa. Layers of a mixed background are drawn one by one: where each covers half a pixel, a quarter of the lowest one shows.
test.describe('two device pixels per pixel', () => {
  test.use({ deviceScaleFactor: 2 });
  const DARK = '#121212', SHADE = 'linear-gradient(#121212,#1a1a1a)', INSET = 'margin:50px;height:250px', WHOLE = 'margin:0;height:400px';
  const custom = (css) => (page, ui) => project(page, { body: SMALL, css: SMALL_CSS + css, ui });
  for (const [name, load, inside, over] of [
    ['vcard-portfolio', async (page, ui) => { await page.goto(`/?layers=fixtures/vcard-portfolio/${ui === 'mesa' ? '&ui=mesa' : ''}`); await readNodes(page); await act(page); }, 18, 2],
    ['bodyOverHtml', custom(`html{background:#fff}body{background:${DARK};${WHOLE}}`), 18, 2],
    ['whiteBodyInsideDarkHtml', custom(`html{background:${DARK}}body{background:#fff;${INSET}}`), 18, 2],
    ['darkBodyInsideWhiteHtml', custom(`html{background:#fff}body{background:${DARK};${INSET}}`), 255, 2],
    ['gradient', custom(`body{background:${SHADE}}`), 22, 64],
    ['gradientBodyOverHtml', custom(`html{background:#fff}body{background:${SHADE};${WHOLE}}`), 22, 64],
    ['translucent', custom('body{background:rgba(0,0,0,.95)}'), 13, 64],
  ]) for (const [ui] of SCREENS) {
    test(`Sheet_Edge_HasNoLineOfAnotherColor ${name} ${ui}`, async ({ page }) => {
      await load(page, ui);
      await act(page, 'setState', { flat: true, yaw: 0, tilt: 0, rightOpen: false, colOpen: false });
      await act(page, 'frame', '0');
      await page.mouse.move(0, 0);
      await page.waitForFunction(() => !window.__logic.state.toast); // it would cover the bottom edge
      const limit = ui === 'mesa' ? 2 : over, fit = await page.evaluate(() => window.__logic.state.zoom), bad = [];
      for (const k of [1, .97, .93, .89, .85, .81, .76, .7]) { // where the edge falls in a device pixel changes with the size
        await act(page, 'setState', { zoom: fit * k });
        await settledView(page);
        const { box: [l, t, r, b] } = await sheetOf(page), x = Math.round(l + (r - l) * .6), y = Math.round(t + (b - t) * .55);
        for (const [edge, clip, first] of [
          ['right', { x: Math.round(r) - 4, y, width: 8, height: 1 }, true], ['bottom', { x, y: Math.round(b) - 4, width: 1, height: 8 }, true],
          ['left', { x: Math.round(l) - 4, y, width: 8, height: 1 }, false], ['top', { x, y: Math.round(t) - 4, width: 1, height: 8 }, false],
        ]) {
          const line = await pixels(page, clip), ends = [line[0], line.at(-1)];
          near(ends[first ? 0 : 1], [inside, inside, inside], 6);
          const off = Math.max(...line.flatMap((c) => c.map((v, i) => Math.max(v - Math.max(ends[0][i], ends[1][i]), Math.min(ends[0][i], ends[1][i]) - v))));
          if (off > limit) bad.push(`${edge} at ${k}: ${off}`);
        }
      }
      expect(bad).toEqual([]);
    });
  }
});
