import fs from 'node:fs';
import { expect } from '@playwright/test';
import { readNodes } from './tree-helpers.js';
import { connectEntries, connectFixture } from './folder-helpers.js';

// Shared by context-menu.spec.js and request.spec.js: the connected-folder harness (axai in OPFS, session restored on
// reload), the `act` fiber reader and the real right-click helpers. Moved verbatim out of context-menu.spec.js (S3.5 Task 6).

// The component instance is the `logic` of the StreamableComponent fiber behind the stage (support.js runtime): the only
// place in this spec that reaches into it. Used for state reads (`window.__logic.state`) and `loadProject`, not as a menu
// substitute. Calls `method(...args)` when given, and returns the branch keys of the state (read once the render settles).
export async function act(page, method, ...args) {
  await page.evaluate(({ method, args }) => {
    const el = document.querySelector('[data-plane]');
    let f = el[Object.keys(el).find((k) => k.startsWith('__reactFiber'))];
    while (f && !(f.stateNode && f.stateNode.logic && f.stateNode.logic.explodeHere)) f = f.return;
    window.__logic = f.stateNode.logic;
    if (method) window.__logic[method](...args);
  }, { method, args });
  await page.waitForTimeout(150);
  return page.evaluate(() => ({ explodeFrom: window.__logic.state.explodeFrom, collapseAt: window.__logic.state.collapseAt }));
}

// A folder project built in the test: one mock, one sheet, optionally more layouts.
// html and bodyAttrs: attributes of the <html> and <body> tags, leading space included. ui: the screen it opens on, 'atual' or 'mesa'.
// The defaults' exact texts are in the hash of data/pending-before-s12-16.json: with no new option given, they must not change.
export async function project(page, { body, css, html = '', bodyAttrs = '', man = {}, files = [], ui }) {
  await connectEntries(page, [
    ['layers.json', JSON.stringify({ name: 'Origin', viewport: { width: 600, height: 400 }, mock: 'index.html', styles: ['style.css'], ...man })],
    ['index.html', `<!doctype html><html${html}><body${bodyAttrs}>${body}</body></html>`],
    ['style.css', css],
    ...files,
  ], { ui });
  await act(page);
}

// The page of data/pending-before-s12-16.json, the pending changes that the app saved before S12.16: html{color} and body{padding} from L0, .x{margin}.
// The project key and srcHash come from these exact texts and from what project() wraps around them: never change either, or the seed no longer belongs to this page.
export const SEED_PAGE = { body: '<p class="x">a</p><p>b</p>', css: 'html{color:red}\nbody{padding:20px}\n.x{margin:4px}' };
export const readSeed = () => JSON.parse(fs.readFileSync(new URL('./data/pending-before-s12-16.json', import.meta.url), 'utf8'));
// Opens that page with its saved changes, or only those of the properties in `props`.
export async function openSeed(page, props = null) {
  const seed = readSeed(), entry = Object.values(seed.byProject)[0];
  if (props) entry.changes = entry.changes.filter((c) => props.includes(c.prop));
  await page.addInitScript((text) => { if (!localStorage.getItem('layers/v1/pending')) localStorage.setItem('layers/v1/pending', text); }, JSON.stringify(seed));
  await project(page, SEED_PAGE);
  await expect.poll(() => page.evaluate(() => window.__logic.state.changes.length)).toBe(entry.changes.length);
}

// Edits prop of the first element that matches sel; returns the changes left in the session.
export const edit = (page, sel, prop, value, scope) => page.evaluate(async ({ sel, prop, value, scope }) => {
  const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
  const node = l.state.nodes.find((n) => l.els[n.id] === l.mockRoot.querySelector(sel));
  await commit({ scope, selId: node.id });
  l.applyEdit(prop, value);
  await commit({});
  return l.state.changes;
}, { sel, prop, value, scope });

// On the next load, patches layers/v1/session (camera merged). A plain localStorage write would be
// overwritten by the pagehide drain of the page being left; sessionStorage survives the reload.
export async function open(page, fixture = 'axai') {
  await page.addInitScript(() => {
    try {
      const raw = sessionStorage.getItem('__seedSession');
      if (!raw) return;
      sessionStorage.removeItem('__seedSession');
      const cur = JSON.parse(localStorage.getItem('layers/v1/session') || '{}'); const p = JSON.parse(raw);
      localStorage.setItem('layers/v1/session', JSON.stringify({ ...cur, ...p, camera: { ...cur.camera, ...p.camera } }));
    } catch (e) { /* no storage */ }
  });
  // Chromium crashes the page when an OPFS directory handle is read back from IndexedDB, which restoreSession does
  // for a connected folder. Stand-in: IndexedDB keeps a placeholder and the 'h' store reads the proj folder from OPFS.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put; const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.put = function (v, k) { return this.name === 'h' ? put.call(this, { stub: 1 }, k) : put.apply(this, arguments); };
    IDBObjectStore.prototype.get = function () {
      if (this.name !== 'h') return get.apply(this, arguments);
      const req = { result: undefined, error: null };
      Object.defineProperty(req, 'onsuccess', { set(f) { navigator.storage.getDirectory().then((r) => r.getDirectoryHandle('proj')).then((h) => { h.queryPermission = async () => sessionStorage.getItem('__permission') || 'granted'; window.__proj = h; req.result = h; f(); }); } });
      return req;
    };
  });
  await connectFixture(page, fixture);
}

export async function reloadWith(page, patch) {
  if (patch) await page.evaluate((p) => sessionStorage.setItem('__seedSession', JSON.stringify(p)), patch);
  await page.reload();
  await readNodes(page);
}

export const toggle = (page) => page.getByRole('button', { name: /Explodido/ });
export async function goFlat(page) {
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('title', /Vista plana/);
}

// Every trigger is a REAL right-click (page.mouse at a point that hits the plane, or
// locator.click({button:'right'}) on a tree row): 3D transforms make the plane's centre unreliable, so `planePoint`
// scans the plane's box for a point whose topmost element is that very plane. The fiber helper `act` is only used here
// to read state (`stateOf`).
export const panel = (page) => page.getByRole('menu', { name: /Camadas/ });
export const sub = (page) => page.getByRole('menu', { name: /Ações/ });
export const item = (page, name) => sub(page).getByRole('menuitem', { name });
export const layerRow = (page, d) => panel(page).locator(`[data-ctx-d="${d}"]`);
export const stateOf = async (page, key) => { await act(page); return page.evaluate((k) => window.__logic.state[k], key); };

// Polls until the point is the same on two reads 120ms apart: right after goFlat or an explode the planes are still easing
// (transform .35s), so an early point can end up on a neighbour plane by the time the click lands.
export async function planePoint(page, id) {
  let p = null;
  await expect.poll(async () => {
    const prev = p;
    p = await page.evaluate((id) => {
      const el = document.querySelector(`[data-plane="${id}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const fr = [0.5, 0.25, 0.75, 0.1, 0.9, 0.4, 0.6];
      for (const fy of fr) for (const fx of fr) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        const t = document.elementFromPoint(x, y), q = t && t.closest('[data-plane]');
        if (q && q.dataset.plane === id) return { x, y };
      }
      return null;
    }, id);
    await page.waitForTimeout(120);
    return p !== null && prev !== null && Math.abs(p.x - prev.x) < 0.5 && Math.abs(p.y - prev.y) < 0.5;
  }, { message: `visible point on plane ${id}`, timeout: 8000 }).toBe(true);
  return p;
}
export async function rightClick(page, id) {
  const { x, y } = await planePoint(page, id);
  await page.mouse.click(x, y, { button: 'right' });
}
