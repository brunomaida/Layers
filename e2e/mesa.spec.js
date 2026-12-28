import { test, expect } from '@playwright/test';
import { readNodes } from './tree-helpers.js';
import { act } from './ctx-helpers.js';

// S12.4a Task 5: the ?ui=mesa key, the new screen's preferences and its fonts.
const DEFAULTS = { theme: 'Mesa de luz' };
const ATUAL = '/?layers=fixtures/student-dashboard/';
const MESA = `${ATUAL}&ui=mesa`;

// a project is loaded because act() reaches the component instance through the stage
async function open(page, ui, url = ATUAL) {
  if (ui) await page.addInitScript((u) => {
    localStorage.setItem('layers/v1/meta', JSON.stringify({ schema: 1 }));
    localStorage.setItem('layers/v1/ui', JSON.stringify(u));
  }, ui);
  await page.goto(url);
  await readNodes(page);
  await act(page);
}

const write = (page, patch) => page.evaluate((p) => new Promise((done) => window.__logic.setState(p, () => {
  window.__logic.writeConfig();
  done(JSON.parse(localStorage.getItem('layers/v1/ui')));
})), patch);

test('Mesa_Preferencias_SobrevivemATelaAtual', async ({ page }) => {
  await open(page, { mesa: DEFAULTS, spacing: 90 });
  const ui = await write(page, { spacing: 120 });
  expect(ui.mesa).toEqual(DEFAULTS);
  expect(ui.spacing).toBe(120);
});

for (const [name, mesa] of [['Null', null], ['Lista', []]]) {
  for (const url of [ATUAL, MESA]) {
    test(`Mesa_PreferenciaCorrompida_NaoDerruba ${name} ${url}`, async ({ page }) => {
      const errors = [];
      // the app ships no favicon, and Chromium asks for it only on some loads
      page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(m.text()); });
      page.on('pageerror', (e) => errors.push(e.message));
      await open(page, { mesa, spacing: 120 }, url);
      expect(await page.evaluate(() => window.__logic.state.mesa)).toEqual(DEFAULTS);
      const ui = await write(page, {});
      expect(ui.mesa).toEqual(DEFAULTS);
      expect(ui.spacing).toBe(120);
      expect(errors).toEqual([]);
    });
  }
}

test('Mesa_NaoMexeNaTelaAtual', async ({ page }) => {
  // navR above the import range (a wide monitor) and a key this version does not know must survive too
  const seeded = { theme: 'Dark', colOpen: true, spacing: 90, navR: 2400, doFuturo: { a: 1 }, mesa: { theme: 'x' } };
  await open(page, seeded, MESA);
  const ui = await write(page, { cfg: { theme: 'Light' }, colOpen: false, spacing: 150, mesa: DEFAULTS });
  expect(ui).toEqual({ ...seeded, mesa: DEFAULTS });
});

for (const [name, url] of [['Atual', ATUAL], ['Mesa', MESA]]) {
  test(`Mesa_ExportaEImporta ${name}`, async ({ page }) => {
    await open(page, null, url);
    const got = await page.evaluate(async () => {
      const logic = window.__logic;
      let text = '';
      window.showSaveFilePicker = async () => ({ name: 'c.json', createWritable: async () => ({ write: async (t) => { text = t; }, close: async () => {} }) });
      logic.state.mesa = { theme: 'toString', extra: 1 };
      await logic.exportCfg();
      return { exported: JSON.parse(text).ui.mesa, bad: [null, [], { theme: 3 }].map((mesa) => logic.sanitizeUi({ mesa }).mesa), absent: 'mesa' in logic.sanitizeUi({}) };
    });
    expect(got.exported).toEqual(DEFAULTS);
    expect(got.bad).toEqual([DEFAULTS, DEFAULTS, DEFAULTS]);
    expect(got.absent).toBe(false);
    const imported = await page.evaluate(async () => {
      const logic = window.__logic, file = JSON.stringify({ schema: 1, ui: { mesa: { theme: 3, extra: 1 } } });
      window.showOpenFilePicker = async () => [{ getFile: async () => ({ text: async () => file }) }];
      logic.state.mesa = { theme: 'antes' };
      await logic.importCfg();
      await new Promise((done) => logic.setState({}, done));
      return logic.state.mesa;
    });
    expect(imported).toEqual(DEFAULTS);
  });
}

for (const [name, url] of [['Atual', ATUAL], ['Mesa', MESA]]) {
  test(`Mesa_Fontes_SemRedeExterna ${name}`, async ({ page }) => {
    const urls = [];
    page.on('request', (r) => urls.push(r.url()));
    await open(page, null, url);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState('networkidle');
    expect(urls.filter((u) => /^https?:/.test(u) && new URL(u).host !== 'localhost:5180')).toEqual([]);
    expect(urls.some((u) => u.endsWith('/fonts/mesa.css')), 'mesa.css linked').toBe(true);
    // only the current screen must stay without the new faces: the Light Table uses them
    if (name === 'Atual') expect(urls.filter((u) => /\/(archivo|splinesansmono)-[0-9a-f]+\.woff2$/.test(u))).toEqual([]);
  });
}

test('Mesa_Fontes_CarregamDoRepositorio', async ({ page }) => {
  await open(page, null, MESA);
  const loaded = await page.evaluate(async () => [
    (await document.fonts.load("500 14px 'Mesa Archivo'")).length,
    (await document.fonts.load("500 11px 'Mesa Spline Sans Mono'")).length,
  ]);
  expect(loaded.every((n) => n > 0)).toBe(true);
});

// the mock's stylesheet as served, plus rules that name the public families
const PUBLIC_NAMES = "*{font-family:'Archivo' !important}h2,h3{font-family:'Spline Sans Mono' !important}";

for (const [name, url] of [['Atual', ATUAL], ['Mesa', MESA]]) {
  test(`Mesa_Fontes_NomePublicoNoMock_NaoBaixaAsDaMesa ${name}`, async ({ page }) => {
    let extra = '', faces = [];
    page.on('request', (r) => { if (/\/fonts\/[^/]+\.woff2$/.test(r.url())) faces.push(r.url().split('/').pop()); });
    await page.route('**/fixtures/student-dashboard/style.css', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()) + extra });
    });
    const requested = async () => {
      faces = [];
      await open(page, null, url);
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      return [...new Set(faces)].sort();
    };
    // compared with the same screen without the rules: the Light Table's own faces are not the mock's
    const base = await requested();
    extra = PUBLIC_NAMES;
    const named = await requested();
    const used = await page.evaluate(() => [...window.__logic.pageRef.current.shadowRoot.querySelectorAll('h2, h3')].map((el) => getComputedStyle(el).fontFamily));
    expect(used.join(), 'the mock names the family').toContain('Spline Sans Mono');
    expect(named.filter((f) => !base.includes(f))).toEqual([]);
    const loaded = await page.evaluate(async () => (await document.fonts.load("500 14px 'Mesa Archivo'")).length);
    expect(loaded, 'the private name loads').toBeGreaterThan(0);
  });
}
