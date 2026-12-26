import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import * as csstree from 'css-tree';
import { act } from './ctx-helpers.js';
import { readNodes } from './tree-helpers.js';

// S12.1: the rule Layers names for each property is the one Chromium applies on the page opened directly. The oracle
// reads only CSS.getMatchedStylesForNode and its own css-tree numbering of blocks; LayersCore takes no part in it.
const SAMPLE = { 'student-dashboard': 67, axai: 67, 'plain-admin': 66 };
const REMOVED = 'script, link, iframe, object, embed, base, meta, noscript, template, style'; // what the loader drops
const LOGICAL = /(^|-)(inline|block)(-|$)|-(start|end)-(start|end)-radius$/; // the oracle does not map these to physical ones
const stride = (n, k) => Array.from({ length: Math.min(n, k) }, (_, i) => Math.floor((i * n) / Math.min(n, k)));

// Start offset of each style rule's selector -> its position among the style rules of the file, in text order.
function blockTable(text) {
  const table = new Map();
  csstree.walk(csstree.parse(text, { positions: true }), function (node) {
    if (node.type !== 'Rule' || node.prelude.type !== 'SelectorList') return;
    if (this.atrule && /keyframes$|^(font-face|page)$/i.test(this.atrule.name)) return;
    table.set(node.prelude.loc.start.offset, table.size);
  });
  return table;
}
const offsetOf = (text, line, column) => text.split('\n').slice(0, line).reduce((n, l) => n + l.length + 1, 0) + column;

// What Layers says, for the sampled elements of the loaded project.
async function layersSide(page, fixture, k) {
  await page.goto(`/?layers=fixtures/${fixture}/`);
  await readNodes(page);
  await act(page);
  const list = await page.evaluate(() => [...window.__logic.mockRoot.querySelectorAll('*')].map((e) => `${e.localName}.${(e.getAttribute('class') || '')}`));
  const indexes = stride(list.length, k);
  const data = await page.evaluate((idx) => {
    const l = window.__logic, core = window.LayersCore, all = [...l.mockRoot.querySelectorAll('*')];
    // the app's env, taken from a hitsOf call on a detached element: only expand is used, and no stored hits change
    const real = core.matchBlocks; let env = null;
    core.matchBlocks = (origin, facts, e) => { env = e; return real(origin, facts, e); };
    l.hitsOf(document.createElement('i'));
    core.matchBlocks = real;
    const ids = new Map(Object.entries(l.els).map(([id, el]) => [el, id]));
    const token = (w) => (w ? { id: `${w.block.file}#${w.block.ord}@${w.block.bodyEnd}`, sel: w.sel.selector } : { id: 'none', sel: '' });
    const elements = idx.map((i) => {
      const el = all[i], id = ids.get(el), inline = l.authorInline.get(el), hits = l.hitsOf(el); // the hits stored at load, as the UI reads them
      const props = new Set((inline || []).map((d) => d.name));
      hits.filter((h) => h.active).forEach((h) => h.block.props.forEach((p) => env.expand(p.name, p.value).forEach((n) => props.add(n))));
      const answer = (p) => { const r = core.resolveProp(hits, p, env, inline); return r.inline ? { id: 'inline', sel: 'style=""' } : token(r.winner); };
      return {
        props: [...props],
        edit: id !== undefined, // targetOf needs a node of the tree
        winnerOf: Object.fromEntries([...props].map((p) => [p, answer(p)])),
      };
    });
    // the winner the edit path reads, asked for every property either side names; targetOf leaves style="" out
    window.__sheetWinner = (at, p) => token(l.targetOf(ids.get(all[idx[at]]), p).winner);
    const sheets = l.sheets.map((s) => ({ file: s.file, text: s.text }));
    const counts = Object.fromEntries(sheets.map((s) => { let n = 0; while (l.origin.block(s.file, n)) n++; return [s.file, n]; }));
    return { elements, sheets, counts };
  }, indexes);
  return { list, indexes, ...data };
}

// What Chromium says on the project page opened directly, scripts off, same window size.
async function devtoolsSide(browser, viewport, fixture, k) {
  const man = JSON.parse(fs.readFileSync(new URL(`../fixtures/${fixture}/layers.json`, import.meta.url), 'utf8'));
  const context = await browser.newContext({ viewport, javaScriptEnabled: false });
  try {
    await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const headers = new Map();
    cdp.on('CSS.styleSheetAdded', ({ header }) => headers.set(header.styleSheetId, header));
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const base = `/fixtures/${fixture}/`;
    await page.goto(`http://localhost:5180${base}${man.mock}`);
    const list = await page.evaluate((removed) => {
      document.body.querySelectorAll(removed.replace(', style', '')).forEach((e) => e.remove());
      const kids = [...document.body.children].filter((e) => !e.matches('style'));
      const solo = kids.length === 1 && kids[0].tagName !== 'DIALOG' ? kids[0] : null;
      const all = [...document.body.querySelectorAll('*')].filter((e) => !e.matches(removed) && e !== solo);
      all.forEach((e, i) => e.setAttribute('data-devtools', i)); // no fixture rule reads it
      return all.map((e) => `${e.localName}.${(e.getAttribute('class') || '')}`);
    }, REMOVED);
    const indexes = stride(list.length, k);
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const texts = new Map(), tables = new Map();
    const sheetOf = async (id) => {
      if (!texts.has(id)) {
        const header = headers.get(id), file = new URL(header.sourceURL).pathname.slice(base.length);
        expect(header.isInline, `${fixture}: these fixtures have no <style>`).toBe(false);
        const { text } = await cdp.send('CSS.getStyleSheetText', { styleSheetId: id });
        expect(text, `${fixture}: ${file} has @layer`).not.toContain('@layer');
        texts.set(id, { file, text });
        tables.set(file, { table: blockTable(text), text });
      }
      return texts.get(id);
    };
    const matched = [];
    for (const i of indexes) {
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-devtools="${i}"]` });
      const { matchedCSSRules, inlineStyle } = await cdp.send('CSS.getMatchedStylesForNode', { nodeId });
      const rules = [];
      for (const { rule } of matchedCSSRules) { // weakest first
        if (rule.origin !== 'regular') continue;
        expect(rule.layers || [], `${fixture}: @layer`).toHaveLength(0);
        const { file, text } = await sheetOf(rule.styleSheetId);
        const { startLine, startColumn } = rule.selectorList.selectors[0].range;
        const ord = tables.get(file).table.get(offsetOf(text, startLine, startColumn));
        const end = offsetOf(text, rule.style.range.endLine, rule.style.range.endColumn); // the closing brace
        expect(ord, `${fixture}: ${file}:${startLine + 1}:${startColumn} ${rule.selectorList.text} is no block of the file`).not.toBeUndefined();
        rules.push({ id: `${file}#${ord}@${end}`, sel: rule.selectorList.text, decls: rule.style.cssProperties });
      }
      matched.push({ rules, inline: (inlineStyle && inlineStyle.cssProperties) || [] });
    }
    // only what the author wrote counts (it has a range): a shorthand is compared through the longhands the browser expands its name to
    const written = (decls) => decls.filter((d) => d.range && !d.disabled && d.parsedOk !== false);
    const names = [...new Set(matched.flatMap((m) => [...m.rules.flatMap((r) => written(r.decls)), ...written(m.inline)]).map((d) => d.name))];
    const longs = await page.evaluate((all) => {
      const style = document.createElement('i').style;
      return Object.fromEntries(all.map((n) => { style.cssText = ''; style.setProperty(n, 'initial'); return [n, [...style]]; }));
    }, names);
    const logical = [...new Set(Object.entries(longs).flatMap(([name, list]) => [name, ...list]).filter((n) => !n.startsWith('--') && LOGICAL.test(n)))];
    expect(logical, `${fixture}: logical properties`).toEqual([]);
    const claimsOf = (rules, inline) => {
      const claims = {};
      // strength: inline !important > sheet !important > style="" > sheet; a later claim of the same strength wins
      const claim = (decls, id, sel, isInline) => written(decls).forEach((d) => longs[d.name].forEach((p) => {
        const c = claims[p] || (claims[p] = { strength: -1, authors: new Set() });
        const strength = (d.important ? 2 : 0) + (isInline ? 1 : 0);
        c.authors.add(id);
        if (strength >= c.strength) Object.assign(c, { strength, id, sel });
      }));
      rules.forEach((r) => claim(r.decls, r.id, r.sel, false));
      claim(inline, 'inline', 'style=""', true);
      return claims;
    };
    const elements = matched.map(({ rules, inline }) => ({ all: claimsOf(rules, inline), sheets: claimsOf(rules, []) }));
    const counts = Object.fromEntries([...tables].map(([file, t]) => [file, t.table.size]));
    return { list, indexes, elements, texts: [...texts.values()], counts };
  } finally {
    await context.close();
  }
}

test('Origin_200Elements_SameRuleAsDevTools', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const total = { elements: 0, properties: 0, competing: 0, edit: 0 }, diffs = [];
  for (const [fixture, k] of Object.entries(SAMPLE)) {
    const layers = await layersSide(page, fixture, k);
    const oracle = await devtoolsSide(browser, page.viewportSize(), fixture, k);
    expect(layers.list.length, `${fixture}: element count`).toBe(oracle.list.length);
    layers.list.forEach((v, i) => expect(v, `${fixture}: tag.class of element ${i}`).toBe(oracle.list[i]));
    expect(layers.indexes, `${fixture}: sample`).toHaveLength(k);
    for (const { file, text } of oracle.texts) {
      expect(layers.sheets.find((s) => s.file === file)?.text, `${fixture}: ${file} read by both sides`).toBe(text);
      expect(layers.counts[file], `${fixture}: blocks of ${file}`).toBe(oracle.counts[file]);
    }
    const here = { elements: 0, properties: 0, competing: 0, edit: 0 };
    const asked = oracle.elements.map((theirs, at) => [...new Set([...Object.keys(theirs.all), ...layers.elements[at].props])]);
    const edited = await page.evaluate((props) => props.map((list, at) => list && Object.fromEntries(list.map((p) => [p, window.__sheetWinner(at, p)]))),
      asked.map((list, at) => (layers.elements[at].edit ? list : null)));
    layers.elements.forEach((mine, at) => {
      const theirs = oracle.elements[at], index = layers.indexes[at];
      here.elements++;
      if (mine.edit) here.edit++;
      for (const prop of asked[at]) {
        here.properties++;
        if (theirs.all[prop] && [...theirs.all[prop].authors].filter((a) => a !== 'inline').length > 1) here.competing++;
        const check = (path, claim, got = { id: 'none', sel: '' }) => {
          const want = claim || { id: 'none', sel: '' };
          if (want.id !== got.id) diffs.push(`${fixture} element ${index} ${layers.list[index]} ${prop} (${path}): DevTools ${want.id} ${want.sel} / Layers ${got.id} ${got.sel}`);
        };
        check('resolveProp', theirs.all[prop], mine.winnerOf[prop]);
        if (mine.edit) check('targetOf', theirs.sheets[prop], edited[at][prop]);
      }
    });
    console.log(`${fixture}: ${JSON.stringify(here)} of ${layers.list.length} elements`);
    for (const key of Object.keys(total)) total[key] += here[key];
  }
  console.log(`total: ${JSON.stringify(total)}, divergent elements: ${new Set(diffs.map((d) => d.split(' ').slice(0, 3).join(' '))).size}, divergences: ${diffs.length}`);
  expect(total.elements).toBe(200);
  // floors a little under today's figures, so that neither the coverage nor the targetOf path can empty out unnoticed
  expect(total.competing, 'properties with two or more author rules').toBeGreaterThanOrEqual(480);
  expect(total.edit, 'elements compared through targetOf').toBeGreaterThanOrEqual(135);
  expect(diffs, diffs.slice(0, 40).join('\n')).toHaveLength(0);
});
