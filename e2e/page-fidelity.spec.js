import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { act, edit, project } from './ctx-helpers.js';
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
  const man = readJson(manifest), base = man.base ? man.base + '/' : '';
  return LayersCore.projectLayouts(man).flatMap((layout, i) => (layout.states.length ? layout.states : [null]).map((state, j) => {
    const mock = base + (state || layout).mock;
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
  const l = scope === 'stage' ? window.__logic : null, root = l && l.mockRoot, sh = l && root.getRootNode();
  const html = l ? sh.querySelector('html') : document.documentElement;
  const inside = (e) => [...e.querySelectorAll('*')];
  const body = html && [...html.children].find((e) => e.localName === 'body');
  // Task 3 removes this branch: without a <html> on the stage, several children hang from a <div> of the loader, which the page does not have
  const els = html ? [html, body, ...inside(body)] : l.soloRoot ? [root, ...inside(root)] : inside(root);
  const at = l ? sh.host.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY };
  // first, so no transition or animation is in the values; the shadow root's are not in the document's list
  [...document.getAnimations(), ...(l ? sh.getAnimations() : [])].forEach((a) => a.cancel());
  const valuesOf = (cs) => Object.fromEntries([...cs].filter((p) => !p.startsWith('--')).map((p) => [p, cs.getPropertyValue(p)]));
  return els.flatMap((e) => {
    const r = e.getBoundingClientRect();
    const own = { tag: e.localName, values: valuesOf(getComputedStyle(e)), box: e.getClientRects().length ? [r.left - at.left, r.top - at.top, r.width, r.height] : null };
    const pseudo = ['::before', '::after'].map((name) => [name, getComputedStyle(e, name)]).filter(([, cs]) => !['none', 'normal'].includes(cs.content));
    return [own, ...pseudo.map(([name, cs]) => ({ tag: e.localName + name, values: valuesOf(cs), box: null }))];
  });
}, scope);

// How many values and boxes differ between two readAll lists, with the first ones spelled out.
function compare(stage, real) {
  const has = (tag) => stage.some((e) => e.tag === tag);
  const pages = has('html') ? real : real.filter((e) => !/^(html|body)(::|$)/.test(e.tag)); // Task 3 removes this branch too
  expect(stage.map((e) => e.tag)).toEqual(pages.map((e) => e.tag));
  const diff = { values: 0, boxes: 0, first: [] };
  const note = (kind, i, what, a, b) => { diff[kind]++; if (diff.first.length < 20) diff.first.push(`#${i} <${pages[i].tag}> ${what}: stage ${a} | page ${b}`); };
  stage.forEach((s, i) => {
    const p = pages[i];
    for (const name of new Set([...Object.keys(s.values), ...Object.keys(p.values)])) {
      if (p.tag === 'html' && (name === 'display' || name === 'view-transition-name')) continue; // the stage's base, and what only a document root has
      if (s.values[name] !== p.values[name]) note('values', i, name, s.values[name], p.values[name]);
    }
    const same = s.box && p.box ? s.box.every((v, k) => Math.abs(v - p.box[k]) <= 0.05) : s.box === p.box;
    if (!same) note('boxes', i, 'box', s.box, p.box);
  });
  return diff;
}

// fixme until the real <html> and <body> are on the stage (S12.16 Task 3): every case fails today
each(test.fixme, 'Stage_EveryFixture_MatchesTheRealPage', async (page, c) => {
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
