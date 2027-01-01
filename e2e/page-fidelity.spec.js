import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { act, edit, project } from './ctx-helpers.js';
import { readNodes } from './tree-helpers.js';

// S12.16: the stage measured against the same page opened as a real document in the same browser.
// layer-ids.json and pending-before-s12-16.json hold what the app produced BEFORE the real <html>/<body> reached the stage
// (recorded on a6e47ad). RECORD_BEFORE_S12_16=1 writes both; later code cannot produce them, so never run it again over them.
const RECORD = process.env.RECORD_BEFORE_S12_16 === '1';
const IDS = new URL('./__snapshots__/layer-ids.json', import.meta.url);
const SEED = new URL('./data/pending-before-s12-16.json', import.meta.url);
const readJson = (url) => JSON.parse(fs.readFileSync(url, 'utf8'));
const writeJson = (url, text) => fs.writeFileSync(url, text + '\n');

// Folders of fixtures/ that open no project, with the reason; every other folder is measured, a new one included.
const NOT_OPEN = {
  results: 'its mock is not in the folder yet: the loader answers "Mock não encontrado"',
  zip: 'holds evil.zip only, for the .zip reader: no layers.json',
};
const FIXTURES = fs.readdirSync(new URL('../fixtures/', import.meta.url)).filter((name) => !Object.hasOwn(NOT_OPEN, name));

async function openFixture(page, fixture) {
  await page.goto(`/?layers=fixtures/${fixture}/`);
  await readNodes(page);
  await act(page);
}

// Waits for every image of the stage or of a real page: a pending one has no box yet, and a lazy one off screen never loads.
const imagesDone = (page) => page.waitForFunction(() => {
  const root = window.__logic ? window.__logic.mockRoot.getRootNode() : document;
  return [...root.querySelectorAll('img')].map((i) => { i.loading = 'eager'; return i.complete; }).every(Boolean);
});

// [[id, depth, name], ...] of a fresh scan.
async function layerIds(page, fixture) {
  await openFixture(page, fixture);
  await imagesDone(page);
  await act(page, 'scan');
  return page.evaluate(() => window.__logic.state.nodes.map((n) => [n.id, n.depth, n.name]));
}

for (const fixture of FIXTURES) {
  test(`Tree_EveryFixture_KeepsIdsDepthsAndNames ${fixture}`, async ({ page }) => {
    const ids = await layerIds(page, fixture);
    expect(ids.length).toBeGreaterThan(0);
    if (RECORD) {
      for (let i = 0; i < 2; i++) expect(await layerIds(page, fixture)).toEqual(ids);
      const all = { ...(fs.existsSync(IDS) ? readJson(IDS) : {}), [fixture]: ids };
      const rows = (list) => list.map((n) => '    ' + JSON.stringify(n)).join(',\n');
      writeJson(IDS, '{\n' + Object.keys(all).sort().map((f) => `  ${JSON.stringify(f)}: [\n${rows(all[f])}\n  ]`).join(',\n') + '\n}');
    }
    expect(ids).toEqual(readJson(IDS)[fixture]);
  });
}

// Fonts and images are blocked by path and not by request type: the app reads a font with fetch and serves it as blob:.
const BLOCKED = /\.(woff2?|ttf|otf|eot|png|jpe?g|gif|svg|webp|avif|bmp|ico)$/i;
async function isolate(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route((url) => BLOCKED.test(url.pathname) || url.hostname !== 'localhost', (route) => route.abort());
}

// Sets the app up to be read by readAll; returns the app's component, the `l` of realPage. isolate(page) comes before the load.
async function readyStage(page) {
  const l = await page.evaluateHandle(() => window.__logic);
  const [width, height] = await l.evaluate((l) => [l.state.pageW, l.state.pageH]);
  await page.setViewportSize({ width, height });
  // isolates rem, out of scope: the editor root is 13px
  await page.addStyleTag({ content: 'html{font-size:16px!important}' });
  await imagesDone(page);
  await act(page, 'scan');
  return l;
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

// Every computed property and the box of each element, in document order. scope: 'stage' (the app) or 'page' (a realPage tab).
// html and body come first when the scope has them. Boxes are relative to the host; null = no box at all.
const readAll = (page, scope) => page.evaluate((scope) => {
  const l = scope === 'stage' ? window.__logic : null, root = l && l.mockRoot, sh = l && root.getRootNode();
  const html = l ? sh.querySelector('html') : document.documentElement;
  const inside = (e) => [...e.querySelectorAll('*')];
  const body = html && [...html.children].find((e) => e.localName === 'body');
  // without a <html> on the stage, several children hang from a <div> of the loader, which the page does not have
  const els = html ? [html, body, ...inside(body)] : l.soloRoot ? [root, ...inside(root)] : inside(root);
  const at = l ? sh.host.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY };
  // first, so no transition or animation is in the values; the shadow root's are not in the document's list
  [...document.getAnimations(), ...(l ? sh.getAnimations() : [])].forEach((a) => a.cancel());
  return els.map((e) => {
    const cs = getComputedStyle(e), values = {}, r = e.getBoundingClientRect();
    for (const p of cs) if (!/^--|-origin$|^animation|^transition/.test(p)) values[p] = cs.getPropertyValue(p);
    return { tag: e.localName, values, box: e.getClientRects().length ? [r.left - at.left, r.top - at.top, r.width, r.height] : null };
  });
}, scope);

// How many values and boxes differ between two readAll lists, with the first ones spelled out.
function compare(stage, real) {
  const pages = stage[0].tag === 'html' ? real : real.slice(2);
  expect(stage.map((e) => e.tag)).toEqual(pages.map((e) => e.tag));
  const body = real[1].values, overflow = body['overflow-x'] !== 'visible' || body['overflow-y'] !== 'visible';
  const margin = ['top', 'right', 'bottom', 'left'].some((k) => body['margin-' + k] !== '0px');
  const diff = { values: 0, boxes: 0, first: [] };
  const note = (kind, i, what, a, b) => { diff[kind]++; if (diff.first.length < 20) diff.first.push(`#${i} <${pages[i].tag}> ${what}: stage ${a} | page ${b}`); };
  stage.forEach((s, i) => {
    const p = pages[i], isBody = p === real[1], top = isBody || p === real[0];
    for (const name of new Set([...Object.keys(s.values), ...Object.keys(p.values)])) {
      if (top && (name === 'display' || name === 'view-transition-name')) continue;
      if (s.values[name] !== p.values[name]) note('values', i, name, s.values[name], p.values[name]);
    }
    if (isBody && overflow) return; // the stage has no window to take the overflow of the <body>
    const from = !top && overflow && margin ? 2 : 0; // and its margin then moves what is inside: sizes only
    const same = s.box && p.box ? s.box.every((v, k) => k < from || Math.abs(v - p.box[k]) <= 0.05) : s.box === p.box;
    if (!same) note('boxes', i, 'box', s.box, p.box);
  });
  return diff;
}

const CAP = { 'student-dashboard': 822, 'pico-css': 2301 }; // ceilings: lower them to the numbers measured in Task 3; boxes not compared
for (const fixture of FIXTURES) {
  // fixme until the real <html> and <body> are on the stage (S12.16 Task 3): all 31 fail today
  test.fixme(`Stage_EveryFixture_MatchesTheRealPage ${fixture}`, async ({ page }) => {
    await isolate(page);
    await openFixture(page, fixture);
    const l = await readyStage(page), tab = await realPage(page, l);
    const diff = compare(await readAll(page, 'stage'), await readAll(tab, 'page'));
    if (CAP[fixture]) console.log(`${fixture}: ${diff.values} values, ${diff.boxes} boxes`); // what to lower the ceiling to
    expect.soft(diff.values, diff.first.join('\n')).toBeLessThanOrEqual(CAP[fixture] || 0);
    if (!CAP[fixture]) expect.soft(diff.boxes, diff.first.join('\n')).toBe(0);
  });
}

// The page of pending-before-s12-16.json: the project key and srcHash come from these exact texts, so never change them.
const SEED_PAGE = { body: '<p class="x">a</p><p>b</p>', css: 'html{color:red}\nbody{padding:20px}\n.x{margin:4px}' };
const seedTargets = (stored) => Object.values(stored.byProject)[0].changes.map((c) => [c.prop, c.ids.join(), (c.src || '').split('|')[1]]);
const SEED_TARGETS = [['color', '0', 'html'], ['padding', '0', 'body'], ['margin', '0.0', '.x']];

test('Pending_BeforeTheRealBody_IsRecorded', async ({ page }) => {
  test.skip(!RECORD, 'recorded before S12.16: no later code edits html{} from L0');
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
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('layers/v1/pending') || '{"byProject":{"":{"changes":[]}}}'));
  await expect.poll(async () => seedTargets(await stored())).toEqual(SEED_TARGETS);
  writeJson(SEED, JSON.stringify(await stored(), null, 2));
});

test('Pending_Seed_HoldsTheThreeTargets', () => {
  expect(seedTargets(readJson(SEED))).toEqual(SEED_TARGETS);
});
