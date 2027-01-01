import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { readNodes } from './tree-helpers.js';
import { inflateTraval } from './tree-perf-helpers.js';
import { act, edit, planePoint, open as openFolder } from './ctx-helpers.js';
import { connectFixture, connectZip, listDisk, readDisk } from './folder-helpers.js';
import { alertCard, appDom, card, confirmation, controls, dialog, fromMenu, lowContrast, menu, openMesa, openMesaHere, projectButton, textContrast } from './mesa-helpers.js';

// S12.4a Task 5: the ?ui=mesa key, the new screen's preferences and its fonts.
const DEFAULTS = { theme: 'Mesa de luz', follow: true, light: 'Mesa de luz', dark: 'Sala escura', sel: 'Magenta', size: 1,
  left: 272, right: 296, leftOpen: true, rightOpen: true, persp: 4200, depth: 62, camOpen: false, camX: 14, camY: 16,
  ramp: 'Espectro', list: 'niveis', onlyHits: true, hl: 0, others: 13, bones: 82, boneNames: true, boneFree: true, boneGroups: false };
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

// ---- Task 6: the Light Table root with a flat stage.
const FIXTURE = 'student-dashboard';
const state = (page) => page.evaluate(() => {
  const s = window.__logic.state;
  return { flat: s.flat, yaw: s.yaw, tilt: s.tilt, zoom: s.zoom, panX: s.panX, panY: s.panY, selId: s.selId, explodeFrom: s.explodeFrom, spread: s.spread.on };
});
const set = (page, patch) => page.evaluate((p) => new Promise((done) => window.__logic.setState(p, () => { window.__logic.writeConfig(); done(); })), patch);
const stored = (page) => page.evaluate(() => { window.__logic.writeConfig(); return JSON.parse(localStorage.getItem('layers/v1/session')); });
// console and page errors from now on; the app ships no favicon, and Chromium asks for it only on some loads
function watchErrors(page) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}
// the current screen again, on the folder the tab had connected
async function openAtualHere(page) {
  await page.goto('/');
  await readNodes(page);
  await act(page);
}

for (const fixture of [FIXTURE, 'multi-layout']) {
  test(`Atual_SemUi_DomIgual ${fixture}`, async ({ page }) => {
    const file = `e2e/data/atual-dom-${fixture}.html`;
    expect(fs.existsSync(file), `missing reference ${file}`).toBe(true);
    const want = fs.readFileSync(file, 'utf8').split('\n'), got = (await appDom(page, fixture)).split('\n');
    const at = got.findIndex((line, i) => line !== want[i]);
    expect([at, got[at]], `first different line of ${file}`).toEqual([-1, undefined]);
    expect(got.length).toBe(want.length);
  });
}

test('Mesa_ComUi_SoUmaRaiz', async ({ page }) => {
  const errors = watchErrors(page);
  await openMesa(page, FIXTURE);
  await expect(page.locator('[data-ui="mesa"]')).toHaveCount(1);
  // the app container holds the Light Table and the page host, nothing of the current screen
  const nodes = await page.evaluate(() => [...window.__logic.pageRef.current.parentElement.children].map((el) => el.dataset.ui || (el === window.__logic.pageRef.current ? 'host' : el.outerHTML.slice(0, 80))));
  expect(nodes).toEqual(['mesa', 'host']);
  await expect(page.locator('[data-ui="mesa"] header')).toContainText('Layers');
  await expect(page.locator('[data-ui="mesa"] header')).toContainText(await page.evaluate(() => window.__logic.state.project.name));
  expect(errors).toEqual([]);
});

test('Mesa_Tema_DaMesaDeLuz', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('layers/v1/meta', JSON.stringify({ schema: 1 }));
    localStorage.setItem('layers/v1/ui', JSON.stringify({ theme: 'Dark' }));
  });
  await openMesa(page, FIXTURE);
  const got = await page.evaluate(() => {
    const root = document.querySelector('[data-ui="mesa"]'), vars = document.documentElement.style;
    window.__logic.writeConfig();
    return {
      bg: getComputedStyle(root).backgroundColor, ink: getComputedStyle(root).color, header: getComputedStyle(root.querySelector('header')).backgroundColor,
      sel: vars.getPropertyValue('--sel'), selRgb: vars.getPropertyValue('--selRgb'),
      theme: JSON.parse(localStorage.getItem('layers/v1/ui')).theme,
    };
  });
  expect(got).toEqual({ bg: 'rgb(211, 220, 225)', ink: 'rgb(19, 34, 44)', header: 'rgb(246, 249, 250)', sel: '#C4154A', selRgb: '196,21,74', theme: 'Dark' });
});

test('Mesa_Abertura_SemSessao_Plana', async ({ page }) => {
  await openMesa(page, FIXTURE);
  expect(await state(page)).toMatchObject({ flat: true, yaw: 0, tilt: 0 });
});

test('Mesa_Abertura_Plana', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await act(page);
  const camera = { yaw: 30, tilt: 20, zoom: 1.4, panX: 12, panY: -8, flat: false };
  await set(page, camera);
  await openMesaHere(page);
  expect(await state(page)).toMatchObject({ flat: true, yaw: 0, tilt: 0, zoom: 1, panX: 0, panY: 0 });
  // looking is not moving: the current screen reopens with the camera it stored
  expect((await stored(page)).camera).toEqual(camera);
  await openAtualHere(page);
  expect(await state(page)).toMatchObject(camera);
});

test('Mesa_CameraMovida_VaiParaASessao', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await act(page);
  await set(page, { yaw: 30, tilt: 20, flat: false });
  await openMesaHere(page);
  await page.keyboard.press('q');
  await openAtualHere(page);
  expect(await state(page)).toMatchObject({ flat: true, yaw: -10, tilt: 0 });
});

// with nothing open there is no page to look at, and the project on record still has its view
test('Mesa_SemProjeto_NaoTrocaACameraGuardada', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await act(page);
  const camera = { yaw: 30, tilt: 20, zoom: 1.4, panX: 12, panY: -8, flat: false };
  await set(page, camera);
  await page.evaluate(() => sessionStorage.setItem('__permission', 'prompt'));
  await page.goto('/?ui=mesa');
  await expect(alertCard(page)).toBeVisible();
  await hookLogic(page);
  const box = await stageBox(page), at = { x: box.x + 60, y: box.y + 60 };
  let last = await state(page);
  for (const [name, move] of [
    ['roda', async () => { await page.mouse.move(at.x, at.y); await page.mouse.wheel(0, -200); }],
    ['arraste', () => dragBy(page, at, 80, 30)],
    ['seta', async () => { await part(page, 'stage').focus(); await page.keyboard.press('ArrowRight'); }],
  ]) {
    await move();
    await expect.poll(() => state(page), name).not.toEqual(last);
    last = await state(page);
    expect((await stored(page)).camera, name).toEqual(camera);
  }
  // the current screen gets it back, and writes its own
  await page.evaluate(() => sessionStorage.removeItem('__permission'));
  await openAtualHere(page);
  expect(await state(page)).toMatchObject(camera);
  await set(page, { yaw: 12 });
  expect((await stored(page)).camera).toEqual({ ...camera, yaw: 12 });
});

// back at the opening values the camera was still moved: the last one used is written
const OPENING = { flat: true, yaw: 0, tilt: 0, zoom: 1, panX: 0, panY: 0 };
for (const [name, move] of [
  ['Teclas', async (page) => { await page.keyboard.press('q'); await page.keyboard.press('0'); }],
  ['Arrasto', async (page) => {
    const box = await page.locator('[data-ui="mesa"] [aria-label="Página"]').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 80, box.y + 20);
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.up();
  }],
]) {
  test(`Mesa_CameraDeVoltaAoInicio_VaiParaASessao ${name}`, async ({ page }) => {
    await openFolder(page, FIXTURE);
    await act(page);
    await set(page, { yaw: 30, tilt: 20, zoom: 1.4, panX: 12, panY: -8, flat: false });
    await openMesaHere(page);
    await move(page);
    await expect.poll(async () => await state(page)).toMatchObject(OPENING);
    expect((await stored(page)).camera).toEqual(OPENING);
    await openAtualHere(page);
    expect(await state(page)).toMatchObject(OPENING);
  });
}

test('Mesa_RamoExplodido_NaoAbreNemSePerde', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await act(page);
  await set(page, { flat: true });
  const id = await page.evaluate(() => window.__logic.state.nodes.find((n) => n.depth === 2).id);
  await act(page, 'explodeHere', id);
  await set(page, {});
  await openMesaHere(page);
  expect((await state(page)).explodeFrom).toBe(null);
  expect((await stored(page)).explodeFrom).toBe(id);
  await openAtualHere(page);
  expect((await state(page)).explodeFrom).toBe(id);
});

test('Mesa_LadoALado_NaoAbreNemSePerde', async ({ page }) => {
  await openFolder(page, 'multi-layout');
  await act(page);
  await act(page, 'spreadOn', true, 'all');
  await set(page, {});
  const spread = (await stored(page)).spread;
  expect(spread.on).toBe(true);
  await openMesaHere(page);
  expect(await state(page)).toMatchObject({ spread: false, flat: true });
  expect((await stored(page)).spread).toEqual(spread);
  await openAtualHere(page);
  await expect.poll(async () => (await state(page)).spread).toBe(true);
});

test('Mesa_ValoresDaAtual_NaoCalculados', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const calls = await page.evaluate(async () => {
    const l = window.__logic, real = l.atualVals;
    let n = 0;
    l.atualVals = function () { n++; return real.call(this); };
    await new Promise((done) => l.setState({ hoverId: '0' }, done));
    l.atualVals = real;
    return n;
  });
  expect(calls).toBe(0);
});

test('Mesa_Selecao_PorClique', async ({ page }) => {
  const errors = watchErrors(page);
  await openMesa(page, FIXTURE);
  expect((await state(page)).selId).toBe('0');
  const id = await page.evaluate(() => [...document.querySelectorAll('[data-plane]')].map((el) => el.dataset.plane).find((plane) => {
    const r = document.querySelector(`[data-plane="${plane}"]`).getBoundingClientRect();
    return plane !== '0' && r.width > 40 && r.height > 40;
  }));
  const point = await planePoint(page, id);
  await page.mouse.click(point.x, point.y);
  await expect.poll(async () => (await state(page)).selId).toBe(id);
  await act(page);
  expect(errors).toEqual([]);
});

test('Mesa_Teclas_SoAsQueMostram', async ({ page }) => {
  const errors = watchErrors(page);
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  expect(await edit(page, 'h1, h2, h3', 'color', 'rgb(255, 0, 0)', 'one')).toHaveLength(1);
  const overlays = () => page.evaluate(() => {
    const s = window.__logic.state;
    return { shortcuts: s.shortcuts, rightOpen: s.rightOpen, measure: s.measure, modal: s.modal, ctx: s.ctx, changes: s.changes.length };
  });
  const before = await overlays();
  // registered after the app's handler, so it reads what that one left
  await page.evaluate(() => {
    window.__keys = [];
    window.addEventListener('keydown', (e) => window.__keys.push([e.key, e.defaultPrevented]));
  });
  const filtered = ['?', 'p', 'm', ' '];
  for (const key of filtered) await page.keyboard.press(key === ' ' ? 'Space' : key);
  // the middle of the stage is on the page, so the click lands on a plane
  const box = await page.locator('[data-ui="mesa"] [aria-label="Página"]').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('[data-plane]'), [x, y])).toBe(true);
  await page.mouse.click(x, y, { button: 'right' });
  await expect(elMenu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(elMenu(page)).toHaveCount(0);
  await act(page);
  expect(await overlays()).toEqual(before);
  expect(await page.evaluate(() => window.__keys)).toEqual(filtered.map((key) => [key, false])); // the Escape of the menu stays in it
  await page.keyboard.press('q');
  await expect.poll(async () => (await state(page)).yaw).toBe(-10);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await overlays()).changes).toBe(0);
  // double-click isolates the plane under the pointer, and Escape leaves the isolation
  await page.keyboard.press('0');
  await page.keyboard.press('Escape');
  await act(page);
  await page.mouse.dblclick(x, y);
  const isolated = () => page.evaluate(() => window.__logic.state.isoId);
  await expect.poll(isolated).not.toBe(null);
  await page.keyboard.press('Escape');
  await expect.poll(isolated).toBe(null);
  expect(errors).toEqual([]);
});

test('Mesa_ControlesDaAtual_Inalcancaveis', async ({ page }) => {
  await openMesa(page, FIXTURE);
  // the trigger of the current screen's project menu, which holds "Importar configuração"
  await expect(page.locator('[data-menu="hist"]')).toHaveCount(0);
  await expect(page.getByText('Importar configuração…')).toHaveCount(0);
  const stops = await page.locator('[data-ui="mesa"] :is(button:not(:disabled), input, select, textarea, a[href], [tabindex])').count();
  expect(stops).toBeGreaterThan(0);
  const focused = [];
  for (let i = 0; i <= stops; i++) {
    await page.keyboard.press('Tab');
    // the page host is shared: the mock's own controls stay in the tab order, as on the current screen
    focused.push(await page.evaluate(() => [document.body, window.__logic.pageRef.current].includes(document.activeElement) || !!document.activeElement.closest('[data-ui="mesa"]')));
  }
  expect(focused).toEqual(Array(stops + 1).fill(true));
});

test('Mesa_ErroDeCarga_Aparece', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await page.evaluate(() => window.__proj.removeEntry('layers.json'));
  await page.goto('/?ui=mesa');
  await expect(page.locator('[data-ui="mesa"] [role="alert"]')).toContainText('Pasta sem layers.json legível na raiz.');
  await expect(page.locator('[data-ui="mesa"] [role="alert"]')).toContainText('O loader precisa de um layers.json');
});

test('Mesa_Aviso_Aparece', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await page.evaluate(() => window.__logic.toast('x'));
  await expect(page.locator('[data-ui="mesa"] [role="status"]')).toHaveText('x');
});

test('Mesa_EditaHover_AtualGrava', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  const sel = 'main .subjects > div', value = 'rgb(255, 0, 0) 0px 0px 0px 4px';
  const id = await page.evaluate((sel) => window.__logic.state.nodes.find((n) => window.__logic.els[n.id] === window.__logic.mockRoot.querySelector(sel)).id, sel);
  await act(page, 'select', id);
  await act(page, 'setForce', ['hover']);
  const changes = await edit(page, sel, 'boxShadow', value, 'all');
  expect(changes.map((c) => c.states)).toEqual([['hover']]);
  await set(page, {});
  await openAtualHere(page);
  await expect.poll(() => page.evaluate(() => window.__logic.state.changes.length)).toBe(1);
  const saved = await page.evaluate(async () => {
    const l = window.__logic, commit = (s = {}) => new Promise((r) => l.setState(s, r));
    l.openSave(); await commit();
    await l.makeDraft(); await commit();
    await l.approve(); await commit();
    return { stage: l.state.modal.stage, left: l.state.changes.length };
  });
  expect(saved).toEqual({ stage: 'done', left: 0 });
  const css = await readDisk(page, 'style.css');
  expect(css.match(/main \.subjects > div:hover\{[^}]*\}/)[0]).toContain(value);
});

test('Mesa_ComEmbed_MesmaTela', async ({ page }) => {
  await page.goto(`${MESA}&embed=atlas`);
  await expect(page.locator('[data-ui="mesa"] [data-plane]').first()).toBeAttached();
});

// ---- S12.4b Task 2: header, columns and the system theme.
const part = (page, name) => page.locator(`[data-mesa="${name}"]`);
const width = async (page, name) => (await part(page, name).boundingBox()).width;
const prefs = (page) => page.evaluate(() => { window.__logic.writeConfig(); return JSON.parse(localStorage.getItem('layers/v1/ui')).mesa; });
const scheme = (page) => page.evaluate(() => {
  const s = getComputedStyle(document.documentElement);
  return [s.getPropertyValue('--bg0'), s.colorScheme];
});
const seed = (page, mesa) => page.addInitScript((m) => {
  localStorage.setItem('layers/v1/meta', JSON.stringify({ schema: 1 }));
  localStorage.setItem('layers/v1/ui', JSON.stringify({ mesa: m }));
}, mesa);

test('Mesa_SeguirOSistema_TrocaSemRecarregar', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openMesa(page, FIXTURE);
  await page.evaluate(() => { window.__marker = 1; });
  for (const [colorScheme, bg0] of [['light', '#D3DCE1'], ['dark', '#16212A'], ['light', '#D3DCE1']]) {
    await page.emulateMedia({ colorScheme });
    await expect.poll(() => scheme(page)).toEqual([bg0, colorScheme]);
  }
  expect(await page.evaluate(() => window.__marker)).toBe(1);
});

test('Mesa_SistemaDesligado_FicaNoTema', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await seed(page, { follow: false, theme: 'Linho' });
  await openMesa(page, FIXTURE);
  expect(await scheme(page)).toEqual(['#D9D2C4', 'light']);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(true);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  expect(await scheme(page)).toEqual(['#D9D2C4', 'light']);
});

const COLUMNS = [['left', 272, 'da página'], ['right', 296, 'do elemento']];
const SEPARATORS = ['Largura da coluna da página', 'Largura da coluna do elemento'];

test('Mesa_Colunas_RecolhemEVoltam', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const fit = () => page.evaluate(() => window.__logic.cam().fit);
  for (const [name, open, of] of COLUMNS) {
    const column = part(page, name);
    expect(await width(page, name)).toBe(open);
    const [stage, before] = [await width(page, 'stage'), await fit()];
    const collapse = column.getByRole('button', { name: `Recolher a coluna ${of}` });
    await expect(collapse).toHaveAttribute('aria-expanded', 'true');
    await collapse.click();
    await expect.poll(() => width(page, name)).toBe(46);
    const expand = column.getByRole('button', { name: `Abrir a coluna ${of}` });
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    await expect(expand).toBeFocused();
    await expect.poll(() => width(page, 'stage')).toBe(stage + open - 46);
    await expect.poll(fit).toBeGreaterThan(before);
  }
  await page.reload();
  await part(page, 'stage').locator('[data-plane]').first().waitFor();
  // focus moves only on a click, never on load
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  for (const [name, open, of] of COLUMNS) {
    expect(await width(page, name)).toBe(46);
    await part(page, name).getByRole('button', { name: `Abrir a coluna ${of}` }).click();
    await expect.poll(() => width(page, name)).toBe(open);
    await expect(part(page, name).getByRole('button', { name: `Recolher a coluna ${of}` })).toBeFocused();
  }
});

test('Mesa_Colunas_LarguraPorArrasteTeclaEDoisCliques', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const drag = async (separator, dx) => {
    const box = await separator.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 3 });
    await page.mouse.up();
  };
  // [column, its separator, default width, the direction that widens it]
  for (const [name, label, open, dir] of [['left', 'Largura da coluna da página', 272, 1], ['right', 'Largura da coluna do elemento', 296, -1]]) {
    const separator = page.getByRole('separator', { name: label });
    const [bar, column] = [await separator.boundingBox(), await part(page, name).boundingBox()];
    expect(bar.x).toBeGreaterThanOrEqual(column.x);
    expect(bar.x + bar.width).toBeLessThanOrEqual(column.x + column.width);
    const expectWidth = async (px) => {
      await expect.poll(() => width(page, name)).toBe(px);
      await expect(separator).toHaveAttribute('aria-valuenow', String(px));
      expect((await prefs(page))[name]).toBe(px);
    };
    await drag(separator, 60 * dir);
    await expectWidth(open + 60);
    await separator.focus();
    await page.keyboard.press(dir > 0 ? 'ArrowRight' : 'ArrowLeft');
    await expectWidth(open + 70);
    await page.keyboard.press(dir > 0 ? 'ArrowLeft' : 'ArrowRight');
    await expectWidth(open + 60);
    expect((await state(page)).panX).toBe(0);
    await separator.dblclick();
    await expectWidth(open);
  }
});

test('Mesa_JanelaDe1024_PalcoVisivel', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 760 });
  await seed(page, { left: 520, right: 560 });
  await openMesa(page, FIXTURE);
  expect(await width(page, 'stage')).toBeGreaterThanOrEqual(360);
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('[data-ui="mesa"]').scrollWidth])).toEqual([1024, 1024]);
  expect(await prefs(page)).toMatchObject({ left: 520, right: 560 });
  // on screen 404 and 260: growing the left and shrinking the right have no room
  for (const label of SEPARATORS) {
    await page.getByRole('separator', { name: label }).focus();
    await page.keyboard.press('ArrowRight');
  }
  const box = await page.getByRole('separator', { name: SEPARATORS[0] }).boundingBox();
  await page.mouse.move(box.x + 4, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 64, box.y + 100);
  await page.mouse.up();
  expect(await prefs(page)).toMatchObject({ left: 520, right: 560 });
});

for (const event of ['pointercancel', 'lostpointercapture']) {
  test(`Mesa_Colunas_ArrasteInterrompido_VoltaALargura ${event}`, async ({ page }) => {
    await openMesa(page, FIXTURE);
    const separator = page.getByRole('separator', { name: SEPARATORS[0] });
    const stored = () => page.evaluate(() => window.__logic.state.mesa.left);
    const box = await separator.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y);
    await expect.poll(() => width(page, 'left')).toBe(332);
    expect(await stored()).toBe(272);
    // no primary button: not part of the drag
    await separator.dispatchEvent('pointermove', { pointerId: 1, buttons: 0, clientX: x + 200 });
    expect(await width(page, 'left')).toBe(332);
    await separator.dispatchEvent(event, { pointerId: 1 });
    await expect.poll(() => width(page, 'left')).toBe(272);
    await page.mouse.up();
    expect(await stored()).toBe(272);
  });
}

test('Mesa_Colunas_TrilhoForcado_BotaoAbreOuDesliga', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await openMesa(page, FIXTURE);
  expect([await width(page, 'left'), await width(page, 'right')]).toEqual([220, 46]);
  await part(page, 'right').getByRole('button', { name: 'Abrir a coluna do elemento' }).click();
  await expect.poll(async () => [await width(page, 'left'), await width(page, 'right')]).toEqual([46, 296]);
  expect(await prefs(page)).toMatchObject({ leftOpen: false, rightOpen: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await openMesa(page, FIXTURE);
  for (const [name, , of] of COLUMNS) {
    await expect(part(page, name).getByRole('button', { name: `Abrir a coluna ${of}` })).toBeDisabled();
  }
});

test('Mesa_Layouts_Trocam', async ({ page }) => {
  await openMesa(page, 'multi-layout');
  const { layouts, active } = await page.evaluate(() => ({ layouts: window.__logic.state.project.layouts, active: window.__logic.state.project.layoutId }));
  const tabs = page.locator('[data-ui="mesa"] header nav button');
  await expect(tabs).toHaveText(layouts.map((l) => l.name));
  const at = layouts.findIndex((l) => l.id === active), other = (at + 1) % layouts.length;
  await expect(tabs.nth(at)).toHaveAttribute('aria-pressed', 'true');
  await tabs.nth(other).click();
  await expect.poll(() => page.evaluate(() => window.__logic.state.project.layoutId)).toBe(layouts[other].id);
  await expect(tabs.nth(other)).toHaveAttribute('aria-pressed', 'true');
  await expect(tabs.nth(at)).toHaveAttribute('aria-pressed', 'false');
  await openMesa(page, FIXTURE);
  await expect(page.locator('[data-ui="mesa"] nav')).toHaveCount(0);
});

test('Mesa_DesfazerERefazer_PorBotao', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  const undo = page.getByRole('button', { name: 'Desfazer' }), redo = page.getByRole('button', { name: 'Refazer' });
  const changes = () => page.evaluate(() => window.__logic.state.changes.length);
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  expect(await edit(page, 'h1, h2, h3', 'color', 'rgb(255, 0, 0)', 'one')).toHaveLength(1);
  await undo.click();
  await expect.poll(changes).toBe(0);
  await expect(undo).toBeDisabled();
  await redo.click();
  await expect.poll(changes).toBe(1);
  await expect(redo).toBeDisabled();
  await page.evaluate(() => window.__proj.removeEntry('layers.json'));
  await page.goto('/?ui=mesa');
  await expect(page.locator('[data-ui="mesa"] [role="alert"]')).toBeVisible();
  await expect(undo).toHaveCount(0);
  await expect(redo).toHaveCount(0);
});

// ---- S12.4b Task 3: projects, errors and notices.
const live = (page, key) => page.evaluate((k) => window.__logic.state[k], key);
const inert = (page) => part(page, 'shell').getAttribute('inert');
const writeDisk = (page, rel, text) => page.evaluate(async ({ rel, text }) => {
  await new Promise((r) => setTimeout(r, 60)); // a new mtime
  const parts = rel.split('/'); let d = window.__proj;
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
  const w = await (await d.getFileHandle(parts.at(-1), { create: true })).createWritable();
  await w.write(text); await w.close();
}, { rel, text });
const focusWindow = (page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));
const seedHist = (page, projects, session) => page.addInitScript(({ projects, session }) => {
  if (sessionStorage.getItem('__hist')) return;
  sessionStorage.setItem('__hist', '1');
  localStorage.setItem('layers/v1/meta', JSON.stringify({ schema: 1 }));
  localStorage.setItem('layers/v1/projects', JSON.stringify(projects));
  if (session) localStorage.setItem('layers/v1/session', JSON.stringify(session));
}, { projects, session });
const HIST = [
  { id: 'folder:alfa', kind: 'folder', name: 'alfa', path: 'alfa', last: 3, pinned: false },
  { id: 'zip:beta.zip', kind: 'zip', name: 'beta.zip', path: 'beta.zip', last: 2, pinned: false },
  { id: 'repo:acme/demo', kind: 'repo', name: 'acme/demo', path: 'https://github.com/acme/demo', last: 1, pinned: false },
];
const PAGE = [
  ['layers.json', JSON.stringify({ name: 'Pagina', viewport: { width: 600, height: 400 }, mock: 'index.html', styles: ['style.css'] })],
  ['index.html', '<!doctype html><html><body><div class="a"><p>oi</p></div></body></html>'],
  ['style.css', '.a { color: red; }'],
];

test('Mesa_SemProjeto_MostraComoAbrir', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?ui=mesa');
  await expect(card(page).getByRole('heading', { name: 'Nenhum projeto aberto' })).toBeVisible();
  for (const name of ['Pasta deste computador', 'Arquivo .zip', 'GitHub']) await expect(card(page).getByRole('button', { name })).toBeVisible();
  await expect(card(page).getByText('Últimos projetos')).toHaveCount(0);
  await expect(projectButton(page)).toHaveText('Projetos');
  await expect(part(page, 'left')).toHaveCount(0);
  await expect(part(page, 'right')).toHaveCount(0);
  await expect(page.getByRole('separator')).toHaveCount(0);
  expect(await width(page, 'stage')).toBe(1280);
  await seedHist(page, HIST);
  await page.reload();
  await expect(card(page).getByText('Últimos projetos')).toBeVisible();
  await expect(card(page).locator('[data-row]')).toHaveText([/^alfa/, /^beta\.zip/, /^acme\/demo/]);
  expect(errors).toEqual([]);
});

test('Mesa_CartaoSemProjeto_NaoPiscaNaCarga', async ({ page }) => {
  // every mount of the card counts, even one that never reaches a frame
  await page.addInitScript(() => {
    const CARD = 'section[data-dc-tpl][aria-label="Nenhum projeto aberto"]'; // rendered, not the template in the file
    window.__cards = 0;
    new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.matches(CARD) || n.querySelector(CARD))) window.__cards++;
    }).observe(document, { childList: true, subtree: true });
  });
  const cards = () => page.evaluate(() => window.__cards);
  await openMesa(page, FIXTURE);
  expect(await cards()).toBe(0);
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  expect(await cards()).toBe(0);
  await fromMenu(page, 'Fechar o projeto');
  await expect(card(page)).toBeVisible();
  await page.reload();
  await expect(card(page)).toBeVisible();
  expect(await cards()).toBeGreaterThan(0);
});

test('Mesa_BotoesELinhas_MedidasDosBoards', async ({ page }) => {
  await seedHist(page, HIST);
  await page.goto('/?ui=mesa');
  const height = async (loc) => Math.round((await loc.boundingBox()).height * 10) / 10;
  expect(await height(card(page).getByRole('button', { name: 'GitHub', exact: true }))).toBeCloseTo(39.6, 0);
  expect(await height(card(page).locator('[data-row]').first())).toBeCloseTo(51.8, 0);
  await projectButton(page).click();
  expect(await height(menu(page).getByRole('menuitem').first())).toBeCloseTo(55.8, 0);
  await page.getByRole('menuitem', { name: 'Abrir projeto' }).click();
  for (const [name, px] of [['Fechar', 33.6], ['Abrir', 39.6], ['Limpar os não fixados', 32.2]]) expect(await height(dialog(page).getByRole('button', { name, exact: true })), name).toBeCloseTo(px, 0);
  expect(await height(dialog(page).getByRole('textbox'))).toBeCloseTo(38.4, 0);
  expect(await height(dialog(page).getByRole('button', { name: /^alfa/ }))).toBeCloseTo(49.2, 0);
  await dialog(page).getByRole('button', { name: /^acme\/demo/ }).click();
  expect(await height(confirmation(page).getByRole('button', { name: 'Cancelar' }))).toBeCloseTo(39.6, 0);
});

// The open project is the bold row of the dialog, which stays open.
async function expectCurrent(page, name) {
  await fromMenu(page, 'Abrir projeto');
  const bold = await dialog(page).locator('[data-row] button[title^="Último uso"] > span:first-child').evaluateAll((els) => els.filter((el) => el.style.fontWeight === '700').map((el) => el.textContent));
  expect(bold).toEqual([name]);
}

test('Mesa_AbreDoCartao_FocoVaiAoCabecalho', async ({ page }) => {
  await connectFixture(page, FIXTURE, { ui: 'mesa' }); // leaves the folder in place for the picker
  await fromMenu(page, 'Fechar o projeto');
  await card(page).getByRole('button', { name: 'GitHub', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Pasta deste computador' }).click();
  await expect(projectButton(page)).toHaveText('Student Dashboard');
  await expect(card(page)).toHaveCount(0);
  await expect(projectButton(page)).toBeFocused();
});

test('Mesa_Historico_SoMontaQuandoAparece', async ({ page }) => {
  await seedHist(page, [{ id: 'folder:velho', name: 'velho', path: 'velho', last: 4, pinned: false }, ...HIST]);
  await openMesa(page, FIXTURE);
  const built = () => page.evaluate(() => window.__logic.mesaVals().mesaHist.length);
  expect(await built()).toBe(0);
  await fromMenu(page, 'Abrir projeto');
  expect(await built()).toBe(4);
  await expect(dialog(page).locator('[data-row]').first()).toHaveText(/^velhoPasta, /); // no kind reads as a folder
});

test('Mesa_AbreProjeto_PastaZipEGithub', async ({ page, browser }) => {
  const out = [];
  page.on('request', (r) => { if (/github/.test(new URL(r.url()).host)) out.push(r.url()); });
  const cors = { 'access-control-allow-origin': '*' }, repo = Object.fromEntries(PAGE);
  await page.route('https://api.github.com/**', (r) => r.fulfill({ json: { default_branch: 'main' }, headers: cors }));
  await page.route('https://raw.githubusercontent.com/**', (r) => {
    const body = repo[new URL(r.request().url()).pathname.replace('/acme/demo/main/', '')];
    return r.fulfill({ status: body ? 200 : 404, body: body || '', headers: cors });
  });
  await connectFixture(page, FIXTURE, { ui: 'mesa' });
  await act(page);
  expect(await live(page, 'dirName')).toBe('proj');
  await expect(card(page)).toHaveCount(0);

  // another project, from a separated scene
  await page.keyboard.press('q');
  await set(page, { flat: false, zoom: 2, panX: 30 });
  await fromMenu(page, 'Abrir projeto');
  const field = dialog(page).getByLabel('Repositório público do GitHub');
  await field.fill('acme');
  await dialog(page).getByRole('button', { name: 'Abrir', exact: true }).click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Use github.com/usuario/repo.');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('github.com/acme/demo');
  await field.press('Enter');
  await expect(confirmation(page)).toContainText('api.github.com');
  await confirmation(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirmation(page)).toHaveCount(0);
  await expect(dialog(page)).toBeVisible();
  expect((await live(page, 'hist')).map((h) => h.id)).toEqual(['folder:proj']);
  await field.press('Enter');
  await expect(confirmation(page)).toBeVisible();
  expect(out).toEqual([]);
  await confirmation(page).getByRole('button', { name: 'Carregar' }).click();
  await expect(projectButton(page)).toHaveText('Pagina');
  await expect(dialog(page)).toHaveCount(0);
  expect([...new Set(out.map((u) => new URL(u).host))].sort()).toEqual(['api.github.com', 'raw.githubusercontent.com']);
  expect((await live(page, 'hist'))[0].id).toBe('repo:acme/demo');
  expect(await state(page)).toMatchObject(OPENING);
  await expect(projectButton(page)).toBeFocused();
  await expectCurrent(page, 'acme/demo');

  // a folder, through the dialog
  await dialog(page).getByRole('button', { name: 'Pasta deste computador' }).click();
  await expect(projectButton(page)).toHaveText('Student Dashboard');
  await expect(dialog(page)).toHaveCount(0);
  await expect(projectButton(page)).toBeFocused();
  await expectCurrent(page, 'proj');

  const other = await browser.newPage(); // no last project: the start card is what opens the .zip
  await connectZip(other, PAGE, 'repo-main/', { ui: 'mesa' });
  await expect(projectButton(other)).toHaveText('Pagina');
  await act(other);
  expect(await live(other, 'dirName')).toBe('proj.zip');
  await expectCurrent(other, 'proj.zip');
  await other.close();
});

test('Mesa_Historico_FixaRemoveELimpa', async ({ page }) => {
  await seedHist(page, HIST);
  await page.goto('/?ui=mesa');
  await fromMenu(page, 'Abrir projeto');
  const rows = dialog(page).locator('[data-row]');
  await expect(rows).toHaveText([/^alfa/, /^beta\.zip/, /^acme\/demo/]);
  const pin = dialog(page).getByRole('button', { name: 'Fixar beta.zip' });
  await expect(pin).toHaveAttribute('aria-pressed', 'false');
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect(rows).toHaveText([/^beta\.zip/, /^alfa/, /^acme\/demo/]);
  await dialog(page).getByRole('button', { name: 'Remover alfa da lista' }).click();
  await expect(rows).toHaveText([/^beta\.zip/, /^acme\/demo/]);
  await dialog(page).getByRole('button', { name: 'Limpar os não fixados' }).click();
  await expect(rows).toHaveText([/^beta\.zip/]);
});

test('Mesa_FechaProjeto_VoltaAoInicio', async ({ page }) => {
  await openFolder(page, 'multi-layout');
  await openMesaHere(page);
  const editTitle = (value) => edit(page, '.title', 'color', value, 'one');
  const switchTo = async (name) => {
    await page.locator('[data-ui="mesa"] header nav button', { hasText: name }).click();
    await expect.poll(() => page.evaluate(() => { const l = window.__logic; return l.loadedSeq === l.loadSeq && l.state.project.layouts.find((x) => x.id === l.state.project.layoutId).name; })).toBe(name);
    await act(page);
  };
  const pending = () => page.evaluate(() => ({ changes: window.__logic.state.changes.map((c) => c.to), requests: window.__logic.state.requests.map((r) => r.text) }));
  expect(await editTitle('rgb(1, 2, 3)')).toHaveLength(1);
  await switchTo('Config');
  expect(await editTitle('rgb(4, 5, 6)')).toHaveLength(1);
  await act(page, 'addRequest', '0');
  await act(page, 'setRequestText', 'R1', 'pedido');
  await fromMenu(page, 'Fechar o projeto');
  await expect(card(page)).toBeVisible();
  await expect(confirmation(page)).toHaveCount(0);
  await expect(part(page, 'left')).toHaveCount(0);
  await expect(projectButton(page)).toHaveText('Projetos');
  await expect(projectButton(page)).toBeFocused();
  await page.reload();
  await expect(card(page)).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('[data-plane]')).toHaveCount(0);
  await card(page).locator('[data-row]', { hasText: 'proj' }).click();
  await page.locator('[data-plane]').first().waitFor();
  await readNodes(page);
  await act(page);
  expect(await pending()).toEqual({ changes: ['rgb(4, 5, 6)'], requests: ['pedido'] });
  await switchTo('Main');
  expect(await pending()).toEqual({ changes: ['rgb(1, 2, 3)'], requests: [] });

  await set(page, { codeBuf: { 'style.css|.a|1': 'color: blue' } });
  await fromMenu(page, 'Fechar o projeto');
  await expect(confirmation(page)).toContainText('Há edições que não podem ser guardadas; fechar descarta todas.');
  await confirmation(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(projectButton(page)).toHaveText('Multi layout');
  expect(Object.keys(await live(page, 'codeBuf'))).toHaveLength(1);
  await fromMenu(page, 'Fechar o projeto');
  await confirmation(page).getByRole('button', { name: 'Fechar' }).click();
  await expect(card(page)).toBeVisible();
  expect(await live(page, 'codeBuf')).toEqual({});
});

// what the stored entry cannot hold
for (const [name, lose] of [
  ['CargaIncompleta', (l) => { l.pendingReady = false; }],
  ['ArmazenamentoCheio', (l) => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'layers/v1/pending') throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; l.pendingDirty = true; }],
  ['AcimaDoTeto', (l) => { l.state.requests = Array.from({ length: 201 }, (_, i) => ({ id: 'R' + (i + 1), text: '' })); }],
]) {
  test(`Mesa_FechaProjeto_ConfirmaOQueSePerde ${name}`, async ({ page }) => {
    await openFolder(page, FIXTURE);
    await openMesaHere(page);
    expect(await edit(page, 'h1, h2, h3', 'color', 'rgb(255, 0, 0)', 'one')).toHaveLength(1);
    await page.evaluate(`(${lose})(window.__logic)`);
    await fromMenu(page, 'Fechar o projeto');
    await expect(confirmation(page)).toContainText('Fechar o projeto?');
    await confirmation(page).getByRole('button', { name: 'Cancelar' }).click();
    expect(await live(page, 'changes')).toHaveLength(1);
  });
}

test('Mesa_RecarregaEAnalisa', async ({ page, browser }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  const html = await readDisk(page, 'index.html');
  const extra = () => page.evaluate(() => window.__logic.mockRoot.querySelectorAll('.novo').length);
  await writeDisk(page, 'index.html', html.replace('</body>', '<p class="novo">novo</p></body>'));
  await page.keyboard.press('r');
  await expect.poll(extra).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__logic.state.nodes.length)).toBeGreaterThan(1);
  expect(await edit(page, 'h1, h2, h3', 'color', 'rgb(255, 0, 0)', 'one')).toHaveLength(1);
  await page.keyboard.press('r');
  await expect(confirmation(page)).toContainText('Recarregar projeto?');
  await page.keyboard.press('Escape');
  await expect(confirmation(page)).toHaveCount(0);
  expect(await live(page, 'changes')).toHaveLength(1);
  await fromMenu(page, 'Recarregar do disco');
  await confirmation(page).getByRole('button', { name: 'Recarregar' }).click();
  await expect.poll(async () => (await live(page, 'changes')).length).toBe(0);
  await expect.poll(() => page.evaluate(() => window.__logic.loadedSeq === window.__logic.loadSeq)).toBe(true);

  await fromMenu(page, 'Analisar de novo, do zero');
  await expect(confirmation(page)).toBeVisible();
  expect(await listDisk(page, '.design-history')).toEqual([]);
  await confirmation(page).getByRole('button', { name: 'Reler mesmo assim' }).click();
  await expect.poll(async () => (await listDisk(page, '.design-history')).filter((n) => /^layout-/.test(n)).length).toBe(1);

  // read-only sources have nothing to read again
  for (const source of ['fixture', 'zip']) {
    const other = await browser.newPage();
    if (source === 'zip') await connectZip(other, PAGE, '', { ui: 'mesa' }); else await openMesa(other, FIXTURE);
    await projectButton(other).click();
    await expect(menu(other).getByRole('menuitem')).toHaveText([/^Abrir projeto/, /^Fechar o projeto/, /^Aparência/]);
    await other.close();
  }
});

test('Mesa_SemLayersJson_CriaPeloBotao', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await page.evaluate(() => window.__proj.removeEntry('layers.json'));
  await page.goto('/?ui=mesa');
  const create = alertCard(page).getByRole('button', { name: 'Criar layers.json' });
  await expect(create).toBeVisible();
  expect(await readDisk(page, 'layers.json')).toBe(null);
  await create.click();
  await page.locator('[data-ui="mesa"] [data-plane]').first().waitFor();
  expect(JSON.parse(await readDisk(page, 'layers.json')).mock).toMatch(/\.html$/);
  await expect(alertCard(page)).toHaveCount(0);
});

test('Mesa_ErroDeCarga_TemSaida', async ({ page }) => {
  await openFolder(page, FIXTURE);
  const good = await readDisk(page, 'layers.json');
  await writeDisk(page, 'layers.json', '{ "name": ');
  await page.goto('/?ui=mesa');
  await expect(alertCard(page)).toContainText('layers.json inválido.');
  await expect(alertCard(page)).toContainText('não é um JSON válido');
  await expect(alertCard(page).getByRole('button', { name: 'Fechar aviso' })).toHaveCount(0);
  await alertCard(page).getByRole('button', { name: 'Abrir outro projeto' }).click();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(alertCard(page).getByRole('button', { name: 'Abrir outro projeto' })).toBeFocused();
  await writeDisk(page, 'layers.json', good);
  await alertCard(page).getByRole('button', { name: 'Tentar de novo' }).click();
  await page.locator('[data-ui="mesa"] [data-plane]').first().waitFor();
  await expect(alertCard(page)).toHaveCount(0);
  // over a page that is still open
  await readNodes(page);
  await act(page);
  await set(page, { loadError: { title: 'O mock tem só a raiz.', body: 'x' } });
  await expect(alertCard(page)).toContainText('O mock tem só a raiz.');
  await alertCard(page).getByRole('button', { name: 'Fechar aviso' }).click();
  await expect(alertCard(page)).toHaveCount(0);
  await expect(page.locator('[data-ui="mesa"] [data-plane]').first()).toBeAttached();
  // without a folder there is nothing to try again
  await page.goto('/?layers=fixtures/nao-existe/&ui=mesa');
  await expect(alertCard(page)).toBeVisible();
  await expect(alertCard(page).getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
});

test('Mesa_UltimoProjeto_CitaOMenuDaMesa', async ({ page, context }) => {
  for (const [at, text] of [[1, 'Um .zip não fica guardado: abra o arquivo de novo em Abrir projeto.'], [2, 'Para carregar de novo, abra o menu do projeto, escolha Abrir projeto e clique em acme/demo.']]) {
    const other = await context.newPage();
    await seedHist(other, HIST, { lastProjectId: HIST[at].id });
    await other.goto('/?ui=mesa');
    await expect(alertCard(other)).toContainText(`Último projeto: ${HIST[at].name}.`);
    await expect(alertCard(other)).toContainText(text);
    await other.close();
  }
  await openFolder(page, FIXTURE);
  await page.evaluate(() => sessionStorage.setItem('__permission', 'prompt'));
  await page.goto('/?ui=mesa');
  await expect(alertCard(page)).toContainText('Abra o menu do projeto, escolha Abrir projeto e clique em proj: o navegador só dá acesso à pasta a partir de um clique seu.');
  await expect(card(page)).toHaveCount(0);
  await fromMenu(page, 'Abrir projeto');
  await dialog(page).getByRole('button', { name: /^proj/ }).click();
  await page.locator('[data-ui="mesa"] [data-plane]').first().waitFor();
  await expect(dialog(page)).toHaveCount(0);
  await expect(alertCard(page)).toHaveCount(0);
  await expect(projectButton(page)).toBeFocused();
});

test('Mesa_ArquivoMudou_Avisa', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  const notice = page.locator('[data-ui="mesa"] [role="status"]', { hasText: 'mudaram no disco' });
  const css = await readDisk(page, 'style.css'), html = await readDisk(page, 'index.html');
  await writeDisk(page, 'style.css', css + '\n/* fora */\n');
  await focusWindow(page);
  await expect(notice).toContainText('style.css');
  await expect(notice.getByRole('button', { name: 'Analisar de novo' })).toHaveCount(0);
  await notice.getByRole('button', { name: 'Recarregar' }).click();
  await expect(notice).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__logic.loadedSeq === window.__logic.loadSeq)).toBe(true);
  await writeDisk(page, 'index.html', html + '\n<!-- fora -->\n');
  await focusWindow(page);
  await expect(notice).toContainText('index.html');
  await expect(notice.getByRole('button', { name: 'Analisar de novo' })).toBeVisible();
  await expect(notice.getByRole('button', { name: 'Recarregar' })).toHaveCount(0);
  await notice.getByRole('button', { name: 'Ignorar' }).click();
  await expect(notice).toHaveCount(0);
});

test('Mesa_Dialogo_FocoEEsc', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const id = await page.evaluate(() => window.__logic.state.nodes[3].id);
  await act(page, 'select', id);
  const before = await state(page);
  const focusIn = () => dialog(page).evaluate((el) => el.contains(document.activeElement));
  expect(await inert(page)).toBe(null);
  await fromMenu(page, 'Abrir projeto');
  await expect(dialog(page)).toBeVisible();
  expect(await focusIn()).toBe(true);
  expect(await inert(page)).toBe('');
  for (const key of ['f', 'q', 'ArrowLeft', 'Control+z']) await page.keyboard.press(key);
  await act(page);
  expect(await state(page)).toEqual(before);
  // Tab never reaches the shell or the mock behind the dialog
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('[data-mesa="dlg"]'))).toBe(true);
  }
  await dialog(page).getByRole('textbox').focus();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  expect(await inert(page)).toBe(null);
  await expect(projectButton(page)).toBeFocused();
  expect(await state(page)).toEqual(before);
  await fromMenu(page, 'Abrir projeto');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(projectButton(page)).toBeFocused();
  // Esc closes one layer at a time
  await fromMenu(page, 'Abrir projeto');
  await dialog(page).getByRole('textbox').fill('acme/demo');
  await page.keyboard.press('Enter');
  await expect(confirmation(page).getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(confirmation(page)).toHaveCount(0);
  await expect(dialog(page).getByRole('textbox')).toBeFocused();
  await page.mouse.click(5, 400);
  await expect(dialog(page)).toHaveCount(0);
  // from the card, back to its button
  await page.goto('/?ui=mesa');
  await card(page).getByRole('button', { name: 'GitHub' }).click();
  await expect(dialog(page).getByRole('textbox')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card(page).getByRole('button', { name: 'GitHub' })).toBeFocused();
});

test('Mesa_CampoDoGithub_DescreveSoOErro', async ({ page }) => {
  await page.goto('/?ui=mesa');
  await fromMenu(page, 'Abrir projeto');
  const field = dialog(page).getByRole('textbox');
  await expect(field).not.toHaveAttribute('aria-describedby');
  await field.fill('nada');
  await field.press('Enter');
  await expect(field).toHaveAccessibleDescription('Use github.com/usuario/repo.');
  await field.fill('nada mais');
  await expect(field).not.toHaveAttribute('aria-describedby');
});

test('Mesa_MenuDoProjeto_Teclado', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  const items = menu(page).getByRole('menuitem');
  // hover does not open it
  await projectButton(page).hover();
  await page.waitForTimeout(400);
  await expect(menu(page)).toHaveCount(0);
  await projectButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(items).toHaveText([/^Abrir projeto/, /^Fechar o projeto/, /^Recarregar do disco/, /^Analisar de novo, do zero/, /^Aparência/]);
  await expect(items.nth(0)).toBeFocused();
  for (const at of [1, 2, 3, 4, 0]) { await page.keyboard.press('ArrowDown'); await expect(items.nth(at)).toBeFocused(); }
  await page.keyboard.press('ArrowUp');
  await expect(items.nth(4)).toBeFocused();
  expect(await state(page)).toMatchObject({ panX: 0, panY: 0 });
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(projectButton(page)).toBeFocused();
  await expect(projectButton(page)).toHaveAttribute('aria-expanded', 'false');
  // Tab leaves the menu instead of walking its items
  await page.keyboard.press('Enter');
  await expect(items.nth(0)).toBeFocused();
  await expect(menu(page).locator('[role="menuitem"]:not([tabindex="-1"])')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(menu(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement.getAttribute('aria-label'))).toBe('Recolher a coluna da página');
  await projectButton(page).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Shift+Tab');
  await expect(menu(page)).toHaveCount(0);
  await projectButton(page).click();
  await expect(menu(page)).toBeVisible();
  const box = await part(page, 'stage').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 10);
  await expect(menu(page)).toHaveCount(0);
});

test('Mesa_TrocaDeLayout_Confirma', async ({ page }) => {
  await openMesa(page, 'multi-layout');
  expect(await edit(page, '.title', 'color', 'rgb(1, 2, 3)', 'one')).toHaveLength(1);
  await page.evaluate(() => { window.__logic.pendingReady = false; }); // nothing can be stored
  const layout = () => page.evaluate(() => window.__logic.state.project.layoutId);
  const tab = page.locator('[data-ui="mesa"] header nav button', { hasText: 'Config' });
  await tab.click();
  await expect(confirmation(page)).toContainText('Trocar de layout?');
  await confirmation(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirmation(page)).toHaveCount(0);
  await expect(tab).toBeFocused();
  expect(await layout()).toBe('main');
  expect(await live(page, 'changes')).toHaveLength(1);
  await tab.click();
  await confirmation(page).getByRole('button', { name: 'Trocar' }).click();
  await expect.poll(layout).toBe('config');
});

const appearance = (page) => page.getByRole('dialog', { name: 'Aparência' });
const openAppearance = async (page) => { await fromMenu(page, 'Aparência'); await expect(appearance(page)).toBeVisible(); };
const follow = (page) => appearance(page).getByRole('checkbox', { name: /Seguir o sistema/ });
const group = (page, name) => appearance(page).getByRole('group', { name, exact: true });
const pick = (page, of, name) => group(page, of).getByRole('button', { name, exact: true }).click();
const textSize = (page) => appearance(page).getByRole('slider', { name: 'Tamanho do texto' });
const LIGHT = ['Mesa de luz', 'Linho', 'Papel'], DARK = ['Sala escura', 'Ardósia', 'Cinza quente', 'Grafite'];
const WHEN_LIGHT = 'Quando o sistema está claro', WHEN_DARK = 'Quando o sistema está escuro';

test('Mesa_Temas_UmPorCasoDoSistema', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openMesa(page, FIXTURE);
  await openAppearance(page);
  await expect(follow(page)).toBeFocused();
  await expect(follow(page)).toBeChecked();
  await expect(appearance(page)).toContainText('O sistema está no claro agora, então o tema é Mesa de luz.');
  await expect(group(page, WHEN_LIGHT).getByRole('button')).toHaveText(LIGHT);
  await expect(group(page, WHEN_DARK).getByRole('button')).toHaveText(DARK);
  await pick(page, WHEN_DARK, 'Grafite');
  await expect(group(page, WHEN_DARK).getByRole('button', { name: 'Grafite' })).toHaveAttribute('aria-pressed', 'true');
  await expect(group(page, WHEN_DARK).getByRole('button', { name: 'Sala escura' })).toHaveAttribute('aria-pressed', 'false');
  expect(await scheme(page)).toEqual(['#D3DCE1', 'light']);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => scheme(page)).toEqual(['#1D1F23', 'dark']);
  await expect(appearance(page)).toContainText('O sistema está no escuro agora, então o tema é Grafite.');
  await page.emulateMedia({ colorScheme: 'light' });
  await pick(page, WHEN_LIGHT, 'Linho');
  await follow(page).uncheck();
  await expect(appearance(page)).toContainText('Desligado: o tema fica em Linho, de dia e de noite.');
  await expect(appearance(page).getByRole('group', { name: WHEN_LIGHT })).toHaveCount(0);
  await expect(group(page, 'Tema').getByRole('button')).toHaveText([...LIGHT, ...DARK]);
  await expect(group(page, 'Tema').getByRole('button', { name: 'Linho' })).toHaveAttribute('aria-pressed', 'true');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)).toBe(true);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  expect(await scheme(page)).toEqual(['#D9D2C4', 'light']);
  await expect(appearance(page)).toContainText('Desligado: o tema fica em Linho, de dia e de noite.');
  await page.emulateMedia({ colorScheme: 'light' });
  await pick(page, 'Tema', 'Ardósia');
  expect(await scheme(page)).toEqual(['#1B2430', 'dark']);
  await follow(page).check();
  await expect.poll(() => scheme(page)).toEqual(['#D9D2C4', 'light']);
  expect(await prefs(page)).toMatchObject({ follow: true, light: 'Linho', dark: 'Grafite' });
  await page.keyboard.press('Escape');
  await expect(appearance(page)).toHaveCount(0);
  await expect(projectButton(page)).toBeFocused();
});

test('Mesa_CorDaSelecao_NoPalcoENosControles', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openMesa(page, FIXTURE);
  const id = await page.evaluate(() => window.__logic.state.nodes[3].id);
  await act(page, 'select', id);
  const frame = () => page.locator(`[data-plane="${id}"]`).evaluate((el) => getComputedStyle(el).outlineColor);
  await openAppearance(page);
  await pick(page, 'Cor da seleção', 'Azul');
  await expect.poll(frame).toBe('rgb(11, 92, 194)');
  // the focus ring of a control follows the same color
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => getComputedStyle(document.activeElement).outlineColor)).toBe('rgb(11, 92, 194)');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(frame).toBe('rgb(125, 182, 255)');
});

test('Mesa_TamanhoDoTexto_CresceSemCortar', async ({ page }) => {
  await openMesa(page, 'multi-layout'); // the header has layout tabs
  const clipped = (scope) => page.evaluate((sel) => [...document.querySelectorAll(sel + ' button')].filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent || b.getAttribute('aria-label')), scope);
  const measure = async () => {
    await act(page);
    await page.waitForFunction(() => window.__logic.state.stageH === window.__logic.stageRef.current.clientHeight);
    const got = await page.evaluate(() => {
      const header = document.querySelector('[data-ui="mesa"] header');
      return { header: header.getBoundingClientRect().height, font: parseFloat(getComputedStyle(header.querySelector('nav button')).fontSize), fit: window.__logic.cam().fit };
    });
    return { ...got, clipped: await clipped('[data-mesa="shell"]') };
  };
  const setSize = async (percent) => { await openAppearance(page); await textSize(page).fill(String(percent)); await expect(appearance(page)).toContainText(`${percent}%`); await page.keyboard.press('Escape'); };
  const base = await measure();
  await openAppearance(page);
  expect(await textSize(page).evaluate((el) => [el.min, el.max, el.step, el.value])).toEqual(['80', '130', '5', '100']);
  // an arrow on the slider changes the size and does not reach the camera
  const camera = await state(page);
  await textSize(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await live(page, 'mesa')).size).toBe(1.05);
  await act(page);
  expect(await state(page)).toMatchObject({ panX: camera.panX, panY: camera.panY, yaw: camera.yaw });
  await page.keyboard.press('Escape');
  await expect(appearance(page)).toHaveCount(0);
  await setSize(80);
  expect((await measure()).clipped).toEqual([]);
  await setSize(130);
  const big = await measure();
  expect(big.font / base.font).toBeCloseTo(1.3, 2);
  expect(big.clipped).toEqual([]);
  expect((await prefs(page)).size).toBe(1.3);
  await openAppearance(page);
  expect(await clipped('[data-mesa="dlg"]')).toEqual([]);
  await page.keyboard.press('Escape');
  // the stage at 100% with the height the bigger header takes: the same framing
  await setSize(100);
  const view = page.viewportSize();
  await page.setViewportSize({ width: view.width, height: view.height - Math.round(big.header - base.header) });
  expect((await measure()).fit).toBeCloseTo(big.fit, 5);
});

const STORED = { theme: 'Dark', selectColor: 'Coral', spacing: 90, doFuturo: { a: 1 }, mesa: { follow: false, theme: 'Papel', sel: 'Verde' } };
const FULL = { ...DEFAULTS, ...STORED.mesa };
// what the app saved by itself: no writeConfig here
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('layers/v1/ui')));
const pickers = (page) => page.evaluate(() => {
  window.showSaveFilePicker = async () => ({ name: 'c.json', createWritable: async () => ({ write: async (t) => { window.__saved = t; }, close: async () => {} }) });
  window.showOpenFilePicker = async () => [{ getFile: async () => ({ text: async () => window.__file }) }];
});

test('Mesa_Configuracao_ExportaImportaERestaura', async ({ page }) => {
  await open(page, STORED, MESA);
  await pickers(page);
  await openAppearance(page);
  await expect(appearance(page)).toContainText('Tema, colunas, câmera e projetos fixados, num arquivo só.');
  await appearance(page).getByRole('button', { name: 'Exportar' }).click();
  await expect.poll(() => page.evaluate(() => !!window.__saved)).toBe(true);
  const file = await page.evaluate(() => window.__saved), exported = { ...STORED, mesa: FULL };
  expect(JSON.parse(file).ui).toEqual(exported);
  // the app's own file brings back what was exported
  await pick(page, 'Cor da seleção', 'Azul');
  await expect.poll(() => saved(page)).toEqual({ ...STORED, mesa: { ...FULL, sel: 'Azul' } });
  await page.evaluate((t) => { window.__file = t; }, file);
  await appearance(page).getByRole('button', { name: 'Importar' }).click();
  await expect.poll(() => saved(page)).toEqual(exported);
  // another file: the appearance keys are replaced, so selectColor goes
  await page.evaluate(() => { window.__file = JSON.stringify({ schema: 1, ui: { theme: 'Bright · 1 Papel', mesa: { sel: 'Azul' } }, projects: [{ id: 'folder:importado', kind: 'folder', name: 'importado', path: 'importado', last: 1, pinned: true }] }); });
  await appearance(page).getByRole('button', { name: 'Importar' }).click();
  const imported = { theme: 'Bright · 1 Papel', spacing: 90, doFuturo: { a: 1 } };
  await expect.poll(() => saved(page)).toEqual({ ...imported, mesa: { ...DEFAULTS, sel: 'Azul' } });
  expect(await live(page, 'mesa')).toEqual({ ...DEFAULTS, sel: 'Azul' });
  expect((await live(page, 'hist')).map((h) => h.id)).toContain('folder:importado');
  const hist = await live(page, 'hist');
  await appearance(page).getByRole('button', { name: 'Restaurar padrões' }).click();
  await expect.poll(() => saved(page)).toEqual({ ...imported, mesa: DEFAULTS });
  expect(await live(page, 'mesa')).toEqual(DEFAULTS);
  expect(await live(page, 'persp')).toBe(DEFAULTS.persp);
  expect(await live(page, 'hist')).toEqual(hist);
  await expect(appearance(page)).toBeVisible();
  // the same file on the current screen (the seed is back on this load, so it starts from other values)
  await page.goto(ATUAL);
  await readNodes(page);
  await act(page);
  await pickers(page);
  await write(page, { cfg: {}, spacing: 150, mesa: DEFAULTS });
  await page.evaluate(async (t) => { window.__file = t; await window.__logic.importCfg(); await new Promise((done) => window.__logic.setState({}, done)); }, file);
  expect(await live(page, 'cfg')).toEqual({ theme: 'Dark', selectColor: 'Coral' });
  expect(await live(page, 'spacing')).toBe(90);
  expect(await live(page, 'mesa')).toEqual(FULL);
});

test('Mesa_ImportaDaAtual_GravaSemMexerNaMesa', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openMesa(page, FIXTURE);
  await pickers(page);
  await openAppearance(page);
  await pick(page, 'Cor da seleção', 'Azul'); // not a default, so keeping it means something
  await page.keyboard.press('Escape');
  const mesaNow = async () => ({ spacing: await live(page, 'spacing'), colOpen: await live(page, 'colOpen'), mesa: await live(page, 'mesa'), scheme: await scheme(page) });
  const before = await mesaNow();
  await page.evaluate(() => { window.__file = JSON.stringify({ schema: 1, ui: { theme: 'Dark', spacing: 200, colOpen: false } }); });
  await openAppearance(page);
  await appearance(page).getByRole('button', { name: 'Importar' }).click();
  await expect(page.getByRole('status')).toContainText('Configuração importada');
  await expect.poll(() => saved(page)).toMatchObject({ theme: 'Dark', spacing: 200, colOpen: false, mesa: before.mesa });
  expect(await mesaNow()).toEqual(before);
  await page.goto(ATUAL);
  await readNodes(page);
  await act(page);
  expect(await live(page, 'cfg')).toEqual({ theme: 'Dark' });
  expect(await live(page, 'spacing')).toBe(200);
  expect(await live(page, 'colOpen')).toBe(false);
});

// S12.4b Task 5: the Plano slider, the camera panel and the stage gestures.
const plano = (page) => page.getByRole('slider', { name: 'Separação dos planos' });

test('Mesa_RestauraEImporta_DistanciaDosPlanos', async ({ page }) => {
  await open(page, { spacing: 90 }, MESA);
  await pickers(page);
  const restore = async () => { await openAppearance(page); await appearance(page).getByRole('button', { name: 'Restaurar padrões' }).click(); await page.keyboard.press('Escape'); };
  const importDepth = (depth) => page.evaluate(async (d) => { window.__file = JSON.stringify({ schema: 1, ui: { mesa: { depth: d, persp: 2000 } } }); await window.__logic.importCfg(); }, depth);
  await plano(page).fill('100');
  await restore();
  await expect(plano(page)).toHaveValue('62');
  expect(await view(page)).toMatchObject({ flat: false, spacing: 124 });
  await importDepth(30);
  await expect(plano(page)).toHaveValue('30');
  expect(await view(page)).toMatchObject({ flat: false, spacing: 60 });
  expect(await live(page, 'persp')).toBe(2000);
  // a flat page stays flat, with what it had
  await plano(page).fill('0');
  const flat = await view(page);
  await importDepth(80);
  await expect.poll(async () => (await live(page, 'mesa')).depth).toBe(80);
  expect(await view(page)).toEqual(flat);
  await restore();
  await expect.poll(async () => (await live(page, 'mesa')).depth).toBe(62);
  expect(await view(page)).toEqual(flat);
  expect((await saved(page)).spacing).toBe(90);
});
const camButton = (page) => page.getByRole('button', { name: 'Câmera', exact: true });
const camPanel = (page) => page.getByRole('region', { name: 'Câmera e foco', exact: true });
const camBtn = (page, name) => camPanel(page).getByRole('button', { name, exact: true });
const persp = (page) => camPanel(page).getByRole('slider', { name: 'Perspectiva' });
const view = (page) => page.evaluate(() => {
  const s = window.__logic.state;
  return { flat: s.flat, spacing: s.spacing, yaw: s.yaw, tilt: s.tilt, zoom: s.zoom, panX: s.panX, panY: s.panY, focus: s.focus };
});
const CENTERED = { flat: true, yaw: 0, tilt: 0, zoom: 1, panX: 0, panY: 0, focus: null };
const stageBox = (page) => part(page, 'stage').boundingBox();
// the panel's distance to the stage's left and bottom edges
const panelAt = async (page) => {
  const s = await stageBox(page), p = await camPanel(page).boundingBox();
  return { x: Math.round(p.x - s.x), y: Math.round(s.y + s.height - p.y - p.height) };
};
const dragBy = async (page, from, dx, dy, modifier) => {
  if (modifier) await page.keyboard.down(modifier);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 });
  await page.mouse.up();
  if (modifier) await page.keyboard.up(modifier);
};
const middle = async (locator) => { const b = await locator.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const reopen = async (page) => { await page.locator('[data-ui="mesa"] [data-plane]').first().waitFor(); await readNodes(page); await act(page); };

test('Mesa_Plano_SeparaEAchata', async ({ page }) => {
  await open(page, { spacing: 90, mesa: { depth: 30 } }, MESA);
  await expect(plano(page)).toHaveValue('0');
  const depths = () => page.evaluate(() => new Set([...document.querySelectorAll('[data-plane]')].map((e) => Math.round(new DOMMatrixReadOnly(getComputedStyle(e).transform).m43))).size);
  await plano(page).fill('62');
  expect(await view(page)).toMatchObject({ flat: false, spacing: 124 });
  await expect.poll(depths).toBeGreaterThan(1);
  expect((await prefs(page)).depth).toBe(62);
  expect((await stored(page)).camera).toMatchObject({ flat: false });
  expect((await saved(page)).spacing).toBe(90);
  // moved on the flat page and back: 0 is flat and centred, and keeps the stored depth
  await set(page, { yaw: 32, tilt: 70, zoom: 2, panX: 30, panY: -20 });
  await plano(page).fill('0');
  expect(await view(page)).toMatchObject(CENTERED);
  await expect.poll(depths).toBe(1);
  expect((await prefs(page)).depth).toBe(62);
  expect((await stored(page)).camera).toMatchObject({ flat: true, yaw: 0, panX: 0 });
  expect((await saved(page)).spacing).toBe(90);
  await page.getByRole('button', { name: 'Recolher a coluna da página' }).click();
  await expect(plano(page)).toHaveCount(0);
  // only the Plano moved: the current screen reopens with the Light Table camera
  await openFolder(page, FIXTURE);
  await act(page);
  await set(page, { yaw: 30, tilt: 20, flat: true });
  await openMesaHere(page);
  await plano(page).fill('62');
  await openAtualHere(page);
  expect(await state(page)).toMatchObject({ flat: false, yaw: 0, tilt: 0 });
});

// The branch gets the stored depth: a drag passes by every value and a key by most of them, and none of those on the way to 0 may stay.
const planoAt = async (page, v) => { const b = await plano(page).boundingBox(); return [b.x + 8 + (b.width - 16) * v / 100, b.y + b.height / 2]; };
const grabPlano = async (page, from, to) => {
  await page.mouse.move(...await planoAt(page, from));
  await page.mouse.down();
  await page.mouse.move(...await planoAt(page, to), { steps: 12 });
};
const planoNow = async (page) => +(await plano(page).inputValue());
const branchDepth = async (page) => {
  await choose(page, await idOf(page, 'main'), 'Separar a partir daqui');
  const { spacing } = await view(page);
  await plano(page).fill('0');
  return spacing / 2;
};

for (const [name, toZero] of [
  ['Arraste', async (page) => { await grabPlano(page, await planoNow(page), 0); await page.mouse.up(); }],
  ['Setas', async (page) => { await plano(page).focus(); for (let v = await planoNow(page); v > 0; v--) await page.keyboard.press('ArrowLeft'); }],
]) {
  test(`Mesa_Plano_ZeroPor${name}_GuardaADistancia`, async ({ page }) => {
    await openMesa(page, FIXTURE);
    await grabPlano(page, 0, 40);
    // the planes follow the pointer, and the preference waits for the release
    expect(await view(page)).toMatchObject({ flat: false, spacing: 2 * await planoNow(page) });
    expect((await prefs(page)).depth).toBe(62);
    await page.mouse.up();
    const kept = await planoNow(page);
    expect(Math.abs(kept - 40)).toBeLessThanOrEqual(2);
    expect((await prefs(page)).depth).toBe(kept);
    await toZero(page);
    expect(await view(page)).toMatchObject(CENTERED);
    expect((await prefs(page)).depth).toBe(kept);
    expect(await branchDepth(page)).toBe(kept);
    await page.reload();
    await reopen(page);
    expect(await branchDepth(page)).toBe(kept);
  });
}

test('Mesa_Plano_Setas_GuardamCadaPasso', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await plano(page).fill('40');
  await page.keyboard.press('ArrowLeft');
  expect((await prefs(page)).depth).toBe(39);
  // another visit to the slider starts from what the last one left
  await stage(page).focus();
  await plano(page).focus();
  await page.keyboard.press('Home');
  expect((await prefs(page)).depth).toBe(39);
});

for (const [name, lose] of [
  ['pointercancel', (page) => page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel')))],
  ['blur', (page) => page.evaluate(() => window.dispatchEvent(new Event('blur')))],
  ['coluna recolhida', async (page) => { await act(page, 'setMesa', { leftOpen: false }); await expect(plano(page)).toHaveCount(0); await page.mouse.up(); }],
]) {
  test(`Mesa_Plano_SolturaPerdida_NaoFicaAberta ${name}`, async ({ page }) => {
    await openMesa(page, FIXTURE);
    await grabPlano(page, 0, 40);
    const at = await planoNow(page);
    await lose(page);
    expect((await prefs(page)).depth).toBe(at);
    await page.mouse.up();
    await act(page, 'setMesa', { leftOpen: true });
    await plano(page).focus();
    await page.keyboard.press('ArrowLeft');
    expect((await prefs(page)).depth).toBe(at - 1);
  });
}

test('Mesa_Camera_AbreArrastaEFecha', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await expect(camPanel(page)).toHaveCount(0);
  const s = await stageBox(page), closed = await camButton(page).boundingBox();
  expect([closed.width, closed.height, Math.round(closed.x - s.x), Math.round(s.y + s.height - closed.y - closed.height)]).toEqual([40, 40, 14, 16]);
  await camButton(page).click();
  await expect(camButton(page)).toHaveCount(0);
  await expect(camBtn(page, 'Recolher a câmera')).toBeFocused();
  expect((await camPanel(page).boundingBox()).width).toBe(196);
  expect(await panelAt(page)).toEqual({ x: 14, y: 16 });
  // pointer and wheel on the panel stay off the camera
  const before = await view(page), p = await camPanel(page).boundingBox();
  await dragBy(page, { x: p.x + 3, y: p.y + p.height / 2 }, 60, -30);
  await page.mouse.wheel(0, -300);
  await act(page);
  expect(await view(page)).toEqual(before);
  // an orbit that started on the stage goes on over the panel
  const x = p.x + p.width / 2, y = p.y + p.height / 2;
  await page.mouse.move(p.x + p.width + 60, y);
  await page.mouse.down();
  await page.mouse.move(p.x + p.width + 30, y, { steps: 3 });
  await act(page);
  const yaw = (await view(page)).yaw;
  await page.mouse.move(x, y, { steps: 4 });
  await act(page);
  expect((await view(page)).yaw).toBeLessThan(yaw);
  await page.mouse.up();
  await act(page);
  await set(page, before);
  // the title drags it: a preview, stored on release
  const title = await middle(camPanel(page).getByText('Câmera e foco', { exact: true }));
  await page.mouse.move(title.x, title.y);
  await page.mouse.down();
  await page.mouse.move(title.x + 200, title.y - 100, { steps: 4 });
  await expect.poll(() => panelAt(page)).toEqual({ x: 214, y: 116 });
  expect(await prefs(page)).toMatchObject({ camX: 14, camY: 16 });
  await page.mouse.up();
  await expect.poll(async () => { const m = await prefs(page); return [m.camX, m.camY]; }).toEqual([214, 116]);
  expect(await view(page)).toEqual(before);
  // a cancelled drag goes back and stores nothing
  const held = await middle(camPanel(page).getByText('Câmera e foco', { exact: true }));
  await page.mouse.move(held.x, held.y);
  await page.mouse.down();
  await page.mouse.move(held.x - 80, held.y + 40, { steps: 4 });
  await expect.poll(() => panelAt(page)).toEqual({ x: 134, y: 76 });
  await camPanel(page).getByText('Câmera e foco', { exact: true }).dispatchEvent('pointercancel', { bubbles: true });
  await expect.poll(() => panelAt(page)).toEqual({ x: 214, y: 116 });
  await page.mouse.up();
  expect(await prefs(page)).toMatchObject({ camX: 214, camY: 116 });
  await page.reload();
  await reopen(page);
  expect(await panelAt(page)).toEqual({ x: 214, y: 116 });
  // past the edge it stops inside; a smaller window clamps what is shown, not what is stored
  await dragBy(page, await middle(camPanel(page).getByText('Câmera e foco', { exact: true })), 2000, -2000);
  const far = await prefs(page);
  const inside = async () => {
    const st = await stageBox(page), box = await camPanel(page).boundingBox();
    return box.x >= st.x && box.y >= st.y && box.x + box.width <= st.x + st.width && box.y + box.height <= st.y + st.height;
  };
  expect(await inside()).toBe(true);
  await page.setViewportSize({ width: 700, height: 420 });
  await expect.poll(inside).toBe(true);
  expect(await prefs(page)).toMatchObject({ camX: far.camX, camY: far.camY });
  await camBtn(page, 'Recolher a câmera').click();
  await expect(camPanel(page)).toHaveCount(0);
  await expect(camButton(page)).toBeFocused();
  expect((await prefs(page)).camOpen).toBe(false);
});

// the window listeners of a drag that are still on, without the ones Playwright adds around a click
const watchDragListeners = (page) => page.addInitScript(() => {
  const on = window.__on = { mousemove: new Set(), mouseup: new Set() };
  const { addEventListener: add, removeEventListener: remove } = window;
  window.addEventListener = function (type, fn, ...o) { if (on[type] && !String(fn).includes('_hitTarget')) on[type].add(fn); return add.call(this, type, fn, ...o); };
  window.removeEventListener = function (type, fn, ...o) { if (on[type]) on[type].delete(fn); return remove.call(this, type, fn, ...o); };
});
const dragState = (page) => page.evaluate(() => ({ on: window.__on.mousemove.size + window.__on.mouseup.size, dragging: window.__logic.state.dragging, down: !!window.__logic.down }));
const IDLE = { on: 0, dragging: false, down: false };
const press = async (page, { x, y }) => { await page.mouse.move(x, y); await page.mouse.down(); };

test('Mesa_Arraste_PassaPorCimaDosPaineis', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const s = await stageBox(page), at = { x: s.x + s.width / 2, y: s.y + s.height / 2 };
  const start = await view(page);
  // the first move already lands on the camera button
  const cam = await middle(camButton(page)), from = { x: cam.x + 26, y: cam.y };
  await press(page, from);
  await page.mouse.move(cam.x, cam.y);
  await act(page);
  expect((await view(page)).yaw).toBeCloseTo(-26 * 0.35, 6);
  await page.mouse.up();
  await expect(camPanel(page)).toHaveCount(0);
  // no text gets selected: the browser would drag it on the next press and freeze the gesture
  expect(await page.evaluate(() => getSelection().toString())).toBe('');
  // each gesture goes on across each card on the stage, and ends on a release over it
  const CARDS = [
    ['Aviso de arquivo mudado', { stale: ['style.css'], dir: {} }, page.getByRole('button', { name: 'Ignorar' })],
    ['Erro de carga', { loadError: { title: 'Erro', body: 'Corpo' } }, alertCard(page).getByRole('button', { name: 'Fechar aviso' })],
    ['Toast', { toast: { msg: 'Aviso do teste', kind: 'warn' } }, page.locator('[data-ui="mesa"] [role="status"]', { hasText: 'Aviso do teste' })],
  ];
  const CLEAR = { ...start, stale: null, dir: null, loadError: null, toast: null };
  const moved = { orbit: (v) => v.yaw, pan: (v) => v.panX, plane: (v) => v.focus && v.focus.x };
  for (const [name, patch, target] of CARDS) {
    for (const [mode, key, button] of [['orbit', null, 'left'], ['pan', 'Shift', 'left'], ['plane', 'Control', 'left'], ['pan', null, 'middle']]) {
      const step = `${name} ${mode} ${button}`;
      await set(page, { ...CLEAR, ...patch });
      const over = await middle(target);
      await page.mouse.move(s.x + 20, s.y + 60);
      if (key) await page.keyboard.down(key);
      await page.mouse.down({ button });
      await page.mouse.move(s.x + 30, s.y + 60);
      await act(page);
      const before = moved[mode](await view(page));
      await page.mouse.move(over.x, over.y);
      await act(page);
      const after = await view(page);
      expect(moved[mode](after), step).not.toBe(before);
      await page.mouse.up({ button });
      if (key) await page.keyboard.up(key);
      await page.mouse.move(over.x - 40, over.y);
      await act(page);
      expect(await view(page), `${step}: goes on after the release`).toEqual(after);
      expect(await live(page, 'dragging'), step).toBe(false);
      await expect(target, `${step}: the release clicked it`).toBeVisible();
    }
  }
  // the card buttons take a click again, and so do the planes
  await set(page, { ...CLEAR, ...CARDS[0][1] });
  await press(page, at);
  const notice = await middle(CARDS[0][2]);
  await page.mouse.move(notice.x, notice.y, { steps: 3 });
  await page.mouse.move(at.x + 60, at.y + 20, { steps: 3 });
  await page.mouse.move(at.x + 60, notice.y, { steps: 3 }); // released on the notice text
  await page.mouse.up();
  await CARDS[0][2].click();
  await expect(CARDS[0][2]).toHaveCount(0);
  const id = await page.evaluate(() => { const { nodes } = window.__logic.state; return nodes.find((n) => n.w > 40 && n.h > 15 && !nodes.some((c) => c.parent === n.id)).id; });
  const p = await planePoint(page, id);
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => live(page, 'selId')).toBe(id);
});

test('Mesa_Arraste_TerminaEmQualquerSoltura', async ({ page }) => {
  await watchDragListeners(page);
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  await camButton(page).click();
  const s = await stageBox(page), at = { x: s.x + s.width / 2, y: s.y + s.height / 2 };
  const moves = async (point) => { const was = (await view(page)).yaw; await page.mouse.move(point.x, point.y); await act(page); return (await view(page)).yaw !== was; };
  // over a button of the panel, which is not clicked
  const topo = await middle(camBtn(page, 'Topo'));
  await press(page, at);
  expect(await moves(topo)).toBe(true);
  const held = await view(page);
  await page.mouse.up();
  await act(page);
  expect(await dragState(page)).toEqual(IDLE);
  expect(await view(page)).toEqual(held);
  // outside the window
  await press(page, at);
  expect(await moves({ x: at.x + 40, y: at.y })).toBe(true);
  await page.mouse.move(-20, -20);
  await page.mouse.up();
  expect(await moves({ x: at.x - 40, y: at.y })).toBe(false);
  expect(await dragState(page)).toEqual(IDLE);
  // a release the page never got: the next move has no button down
  await press(page, at);
  expect(await moves({ x: at.x + 40, y: at.y })).toBe(true);
  const lost = await view(page);
  await page.evaluate(() => window.dispatchEvent(new MouseEvent('mousemove', { clientX: 5, clientY: 5, buttons: 0 })));
  await act(page);
  expect(await view(page)).toEqual(lost);
  expect(await dragState(page)).toEqual(IDLE);
  await page.mouse.up();
  // a second press during the drag
  await press(page, at);
  await page.mouse.move(at.x + 20, at.y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(at.x + 40, at.y);
  await page.mouse.up({ button: 'middle' });
  await page.mouse.up();
  await act(page);
  expect(await dragState(page)).toEqual(IDLE);
  // the project closes under it
  await press(page, at);
  expect(await moves({ x: at.x - 40, y: at.y })).toBe(true);
  await page.evaluate(() => window.__logic.closeProject());
  await expect(card(page)).toBeVisible();
  expect(await dragState(page)).toEqual(IDLE);
  await page.mouse.move(at.x + 60, at.y);
  await page.mouse.up();
  expect(await view(page)).toMatchObject({ flat: true, yaw: 0, tilt: 0, panX: 0, panY: 0 });
});

const ANGLES = [['3/4', 0, 30], ['Topo', 32, 0], ['Frente', 32, 70], ['Lado', -53, 0]];

// how far, in px, the planes reach past the stage (<= 0: all inside), once the transitions end
const overflow = async (page) => {
  await page.waitForTimeout(600);
  return page.evaluate(() => {
    const s = document.querySelector('[data-mesa="stage"]').getBoundingClientRect();
    return Math.round(Math.max(...[...document.querySelectorAll('[data-plane]')].map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.height)
      .map((b) => Math.max(s.left - b.left, b.right - s.right, s.top - b.top, b.bottom - s.bottom))));
  });
};

test('Mesa_Camera_AngulosEBotoes', async ({ page }) => {
  await open(page, { mesa: { camOpen: true, depth: 40 } }, MESA);
  const kept = await page.evaluate(() => { const l = window.__logic, id = l.state.nodes[3].id; return new Promise((done) => l.setState({ selId: id, active: 2 }, () => done({ selId: id, active: 2 }))); });
  const pressed = () => camPanel(page).getByRole('group', { name: 'Ângulo' }).getByRole('button').evaluateAll((l) => l.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent));
  expect(await pressed()).toEqual([]);
  for (const [name, yaw, tilt] of ANGLES) {
    await camBtn(page, name).click();
    expect((await camBtn(page, name).boundingBox()).height).toBeCloseTo(30, 0);
    expect(await view(page)).toMatchObject({ flat: false, spacing: 80, yaw, tilt, panX: 0, panY: 0 });
    expect((await view(page)).focus, name).not.toBeNull();
    expect({ selId: await live(page, 'selId'), active: await live(page, 'active') }).toEqual(kept);
    expect(await pressed()).toEqual([name]);
    expect.soft(await overflow(page), `${name}: px outside the stage`).toBeLessThanOrEqual(0);
  }
  // the default depth separates more
  await write(page, { mesa: { ...(await live(page, 'mesa')), depth: 62 } });
  for (const [name] of ANGLES) {
    await camBtn(page, name).click();
    expect.soft(await overflow(page), `${name} at depth 62: px outside the stage`).toBeLessThanOrEqual(0);
  }
  expect((await stored(page)).camera).toMatchObject({ flat: false, yaw: -53 });
  await camBtn(page, '3/4').click();
  const step = async (name, patch) => {
    const was = await view(page);
    await camBtn(page, name).click();
    expect(await view(page), name).toEqual({ ...was, ...patch(was) });
  };
  await step('Girar para a esquerda', (v) => ({ yaw: v.yaw - 10 }));
  expect(await pressed()).toEqual([]);
  await step('Girar para a direita', (v) => ({ yaw: v.yaw + 10 }));
  await step('Deitar mais', (v) => ({ tilt: v.tilt + 8 }));
  await step('Levantar', (v) => ({ tilt: v.tilt - 8 }));
  await step('Mover para a esquerda', (v) => ({ panX: v.panX - 40 }));
  await step('Mover para cima', (v) => ({ panY: v.panY - 40 }));
  await step('Mover para baixo', (v) => ({ panY: v.panY + 40 }));
  await step('Mover para a direita', (v) => ({ panX: v.panX + 40 }));
  await camBtn(page, 'Mover para a esquerda').click();
  await camBtn(page, 'Mover para cima').click();
  for (const [name, f] of [['Afastar', 1 / 1.2], ['Aproximar', 1.2]]) {
    const was = await view(page), { shiftX, shiftY } = await page.evaluate(() => window.__logic.cam());
    await camBtn(page, name).click();
    const now = await view(page);
    expect(now.zoom).toBeCloseTo(was.zoom * f, 6);
    expect(now.panX).toBeCloseTo((shiftX + was.panX) * f - shiftX, 6);
    expect(now.panY).toBeCloseTo((shiftY + was.panY) * f - shiftY, 6);
  }
  // the buttons and the keys land on the same camera
  await act(page, 'select', await page.evaluate(() => window.__logic.state.nodes[3].id));
  const start = await view(page);
  for (const [name, key] of [['Enquadrar a seleção', 'f'], ['Recentrar', '0']]) {
    await set(page, start);
    await camBtn(page, name).click();
    const byButton = await view(page);
    await set(page, start);
    await page.keyboard.press(key);
    await act(page);
    expect(await view(page), name).toEqual(byButton);
    expect(byButton).not.toEqual(start);
  }
  // keys with the focus inside the panel: the slider keeps its arrows, Space presses a button once
  const held = await view(page), px = await live(page, 'persp');
  await persp(page).focus();
  for (const key of ['ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(key);
  await act(page);
  expect(await view(page)).toEqual(held);
  expect(await live(page, 'persp')).not.toBe(px);
  await page.evaluate(() => { const l = window.__logic, real = l.setAngle; window.__angles = []; l.setAngle = (n) => { window.__angles.push(n); real.call(l, n); }; });
  await camBtn(page, 'Topo').focus();
  await page.keyboard.press(' ');
  await act(page);
  expect(await page.evaluate(() => window.__angles)).toEqual(['Topo']);
});

test('Mesa_Camera_Perspectiva', async ({ page }) => {
  await openMesa(page, FIXTURE);
  expect(await live(page, 'persp')).toBe(4200);
  await camButton(page).click();
  await persp(page).fill('100');
  await expect.poll(() => live(page, 'persp')).toBe(900);
  const onStage = () => part(page, 'stage').locator('div[style*="perspective:"]').first().evaluate((e) => e.style.perspective);
  expect(await onStage()).toBe('900px');
  expect((await prefs(page)).persp).toBe(900);
  await page.reload();
  await reopen(page);
  expect(await live(page, 'persp')).toBe(900);
  expect(await onStage()).toBe('900px');
  await expect(persp(page)).toHaveValue('100');
  // an imported preference reaches the stage too
  await pickers(page);
  await page.evaluate(async () => { window.__file = JSON.stringify({ schema: 1, ui: { mesa: { persp: 1500 } } }); await window.__logic.importCfg(); });
  await expect.poll(() => live(page, 'persp')).toBe(1500);
  await expect.poll(onStage).toBe('1500px');
  await page.goto(ATUAL);
  await readNodes(page);
  await act(page);
  expect(await live(page, 'persp')).toBe(1600);
  expect('persp' in await write(page, {})).toBe(false);
});

test('Mesa_Gestos_GiraMoveAproxima', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const s = await stageBox(page), at = { x: s.x + s.width / 2, y: s.y + s.height / 2 };
  await dragBy(page, at, 40, -20);
  await act(page);
  expect(await view(page)).toMatchObject({ yaw: 14, tilt: 7, panX: 0, panY: 0 });
  await dragBy(page, at, 30, 20, 'Shift');
  await act(page);
  expect(await view(page)).toMatchObject({ yaw: 14, tilt: 7, panX: 30, panY: 20 });
  // the wheel keeps the point under the cursor: the corner of a plane stays put
  await page.keyboard.press('0');
  const id = await page.evaluate(() => window.__logic.state.nodes[3].id);
  const corner = async () => { await page.waitForTimeout(600); const b = await page.locator(`[data-plane="${id}"]`).boundingBox(); return { x: b.x, y: b.y }; };
  const before = await corner();
  await page.mouse.move(before.x, before.y);
  await page.mouse.wheel(0, -100);
  await expect.poll(async () => (await view(page)).zoom).toBeCloseTo(1.1, 6);
  const after = await corner();
  expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(2);
  await act(page, 'select', id);
  await page.keyboard.press('f');
  await act(page);
  expect((await view(page)).focus).not.toBeNull();
  await page.keyboard.press('0');
  await act(page);
  expect(await view(page)).toMatchObject({ yaw: 0, tilt: 0, zoom: 1, panX: 0, panY: 0, focus: null });
});

test('Mesa_CtrlArrastar_MoveNoPlano', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await set(page, { flat: false, spacing: 90, tilt: 30 });
  const s = await stageBox(page);
  await dragBy(page, { x: s.x + s.width / 2, y: s.y + s.height / 2 }, 60, 40, 'Control');
  await act(page);
  const got = await view(page);
  expect(got).toMatchObject({ yaw: 0, tilt: 30, panX: 0, panY: 0 });
  expect(got.focus).not.toBeNull();
});

// S12.4b Task 6: acceptance of the opening.
const noToast = (page) => page.waitForFunction(() => !window.__logic || !window.__logic.state.toast);
const commit = (page, patch) => page.evaluate((p) => new Promise((done) => window.__logic.setState(p, done)), patch);
const startMesa = async (page) => {
  await seedHist(page, HIST);
  await page.goto('/?ui=mesa');
  await expect(card(page).locator('[data-row]')).toHaveCount(HIST.length);
};
// with no project there is no plane for act() to start from
const hookLogic = (page) => page.evaluate(() => {
  const el = document.querySelector('[data-mesa="stage"]');
  let f = el[Object.keys(el).find((k) => k.startsWith('__reactFiber'))];
  while (f && !(f.stateNode && f.stateNode.logic)) f = f.return;
  window.__logic = f.stateNode.logic;
});
const askLayoutSwitch = async (page) => {
  await openMesa(page, 'multi-layout');
  await edit(page, '.title', 'color', 'rgb(1, 2, 3)', 'one');
  await page.evaluate(() => { window.__logic.pendingReady = false; }); // nothing can be stored
  await page.locator('[data-ui="mesa"] header nav button', { hasText: 'Config' }).click();
  await expect(confirmation(page)).toBeVisible();
};

test('Mesa_Abertura_Ate50Controles', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMesa(page, FIXTURE);
  const selected = await page.evaluate(() => {
    const l = window.__logic, node = l.state.nodes.find((n) => l.els[n.id] === l.mockRoot.querySelector('.eg'));
    return new Promise((done) => l.setState({ selId: node.id }, () => done(node.id)));
  });
  expect(selected).not.toBe('0');
  await noToast(page);
  const list = await controls(page);
  console.log(`controls at the opening: ${list.length} ${JSON.stringify(list)}`);
  expect(list).toEqual(expect.arrayContaining(['Desfazer', 'Câmera', 'Esqueleto', ...SEPARATORS]));
  expect(list.length).toBeLessThanOrEqual(50);
});

test('Mesa_LinhaDeDados_SoOndeVale', async ({ page }) => {
  // [rows on screen, those outside the layout tabs and the two project lists]
  const rows = () => page.evaluate(() => {
    const all = [...document.querySelectorAll('[data-row]')];
    const allowed = 'nav[aria-label="Layouts do projeto"], section[aria-label="Nenhum projeto aberto"], section[aria-label="Abrir projeto"], aside[data-mesa="left"] [role="list"], [role="menu"][aria-label="Ações do elemento"]';
    return [all.length, all.filter((el) => !el.closest(allowed)).map((el) => el.textContent.trim())];
  });
  await startMesa(page);
  expect(await rows()).toEqual([HIST.length, []]);
  await fromMenu(page, 'Abrir projeto');
  await expect(dialog(page).locator('[data-row]')).toHaveCount(HIST.length);
  expect(await rows()).toEqual([2 * HIST.length, []]);
  await openMesa(page, 'multi-layout');
  const [tabs, outside] = await rows();
  expect(tabs).toBeGreaterThan(1);
  expect(outside).toEqual([]);
  await openOn(page, '0'); // L0 is the <body>, as tall as its two lines: the second one, .box, is at its middle too
  expect(await rows()).toEqual([tabs + 2, []]);
  // in the three lists every button of an element, a level or a rule is in a data row; the action items of the menu are not
  const split = (selector) => page.locator(selector).evaluateAll((els) => ({ inRow: els.filter((el) => el.closest('[data-row]')).length,
    outside: els.filter((el) => !el.closest('[data-row]')).map((el) => el.getAttribute('aria-label') || el.textContent.trim()) }));
  const allInRows = async (list) => {
    const got = await split(`aside[data-mesa="left"] [role="list"][aria-label="${list}"] button`);
    expect(got.outside, list).toEqual([]);
    expect(got.inRow, list).toBeGreaterThan(5);
  };
  await openTall(page);
  await openBtn(page, 3).click();
  await expect(nodeRows(page).first()).toBeVisible();
  await allInRows('Níveis');
  await listMode(page, 'Árvore');
  await allInRows('Árvore de elementos');
  await listMode(page, 'Regras');
  await rowOf(rules(page), (await ruleOfEl(page, 'main .subjects > div')).key).locator('button[aria-expanded]').first().click();
  await expect(rules(page).locator('[data-rule]').first()).toBeVisible();
  await allInRows('Regras de estilo');
  await openOn(page, await idOf(page, '.eg'));
  const menuOf = (role) => split(`[role="menu"][aria-label="Ações do elemento"] [role="${role}"]`);
  const actions = await menuOf('menuitem'), layers = await menuOf('menuitemradio');
  expect(actions.inRow).toBe(0);
  expect(actions.outside.length).toBeGreaterThan(3);
  expect(layers.outside).toEqual([]);
  expect(layers.inRow).toBeGreaterThan(0);
});

// [scene, a text only its own layer shows, how to open it]
const CONTRAST_SCENES = [
  ['Abertura', 'Config', (page) => openMesa(page, 'multi-layout')], // the layout tabs are text too
  ['Menu', 'Volta à tela sem projeto; os pendentes ficam guardados', async (page) => { await openMesa(page, FIXTURE); await projectButton(page).click(); await expect(menu(page)).toBeVisible(); }],
  ['Camera', 'Opacidade das demais', async (page) => { await openMesa(page, FIXTURE); await camButton(page).click(); await expect(camPanel(page)).toBeVisible(); }],
  ['MenuDoElemento', 'Camadas sob o cursor', async (page) => { await openMesa(page, FIXTURE); await openOn(page, await idOf(page, '.eg')); }],
  ['Aparencia', 'Seguir o sistema', async (page) => { await openMesa(page, FIXTURE); await openAppearance(page); }],
  ['NivelAberto', 'h3 “Home”', async (page) => { await openMesa(page, FIXTURE); await openBtn(page, 4).click(); await expect(nodeRows(page).first()).toBeVisible(); await expect(frameLabel(page)).toBeVisible(); }],
  ['ArvoreComAchados', '5 achados', async (page) => {
    await openTall(page);
    await listMode(page, 'Árvore');
    await searchBox(page).fill('Prog');
    await onlyHits(page).uncheck();
    await expect(rowOf(tree(page), '0.1.1.1.0.3')).toBeVisible();
  }],
  ['RegraComCodigo', 'Regra montada a partir da página. Conecte a pasta para ver a do arquivo.', async (page) => {
    await openTall(page);
    await listMode(page, 'Regras');
    await codeBtn(rowOf(rules(page), (await ruleOfEl(page, 'main .subjects > div')).key)).click();
    await expect(codeBox(page)).toBeVisible();
  }],
  // two hidden rows of the tree: one selected, the other found by the search
  ['Escondidos', 'Mostrar tudo', async (page) => {
    await openTall(page);
    await listMode(page, 'Árvore');
    const selected = await idOf(page, 'main .eg h3'), found = '0.1.1.1.1.3';
    for (const id of [selected, found]) await act(page, 'hideEl', id);
    await act(page, 'select', selected);
    await searchBox(page).fill('Prog');
    await onlyHits(page).uncheck();
    await expect(tree(page).getByRole('button', { name: /^Mostrar / })).toHaveCount(2);
    await expect(nameBtn(rowOf(tree(page), selected))).toHaveAttribute('aria-current', 'true');
    expect(await tinted(tree(page))).toContain(found);
  }],
  ['Esqueleto', 'Nomes no nível da seleção', async (page) => {
    await openMesa(page, FIXTURE);
    await act(page, 'select', await idOf(page, '.eg'));
    await bonesOn(page);
    await expect(page.locator('[data-bone-name]').first()).toBeAttached();
  }],
  ['SemProjeto', 'Abra uma pasta, um .zip ou um repositório do GitHub.', async (page) => { await startMesa(page); await hookLogic(page); }],
  ['Confirmacao', 'Trocar de layout?', askLayoutSwitch],
  // the text field, its placeholder and its error are only here
  ['AbrirProjeto', 'Use github.com/usuario/repo.', async (page) => { await startMesa(page); await hookLogic(page); await fromMenu(page, 'Abrir projeto'); await commit(page, { ghErr: true }); }],
  ['Avisos', 'Corpo do erro', async (page) => { await openMesa(page, FIXTURE); await noToast(page); await commit(page, { loadError: { title: 'Erro', body: 'Corpo do erro' }, toast: { msg: 'Aviso', kind: 'warn' } }); }],
];
for (const [scene, own, show] of CONTRAST_SCENES) {
  test(`Mesa_Contraste_TodoTexto ${scene}`, async ({ page }) => {
    test.setTimeout(120_000);
    await show(page);
    if (scene !== 'Avisos') await noToast(page);
    const themes = [...LIGHT, ...DARK], sels = ['Magenta', 'Azul', 'Laranja', 'Verde'];
    const low = [];
    let lowest = { ratio: 99 };
    for (const theme of themes) {
      for (const sel of sels) {
        await page.evaluate((patch) => new Promise((done) => window.__logic.setMesa(patch, done)), { follow: false, theme, sel });
        const texts = await textContrast(page);
        expect(texts.length, `${theme} ${sel}`).toBeGreaterThan(10);
        expect(texts.map((t) => t.text), `${theme} ${sel}`).toContain(own);
        for (const t of texts) {
          if (t.ratio < lowest.ratio) lowest = { ...t, theme, sel };
          if (t.ratio < 4.5) low.push({ theme, sel, ...t });
        }
      }
    }
    console.log(`lowest contrast ${scene}: ${lowest.ratio.toFixed(2)} ${lowest.theme} ${lowest.sel} "${lowest.text}"`);
    expect(low).toEqual([]);
  });
}

// the names of the skeleton are aria-hidden, out of textContrast: each one is measured over its own background
test('Mesa_Contraste_TodoTexto NomesDoEsqueleto', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await act(page, 'select', await idOf(page, '.eg'));
  await bonesOn(page);
  const names = page.locator('[data-bone-name]');
  await expect(names.first()).toBeAttached();
  for (const ramp of await page.evaluate(() => Object.keys(window.LayersCore.LAYER_RAMPS))) {
    await page.evaluate((r) => new Promise((done) => window.__logic.setMesa({ ramp: r }, done)), ramp);
    const got = await names.evaluateAll((els) => els.map((e) => {
      const s = getComputedStyle(e), hex = (css) => '#' + css.match(/\d+/g).slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join('');
      return { ratio: window.LayersCore.contrast(hex(s.color), hex(s.backgroundColor)), alpha: +(s.backgroundColor.match(/[\d.]+/g)[3] ?? 1) };
    }));
    expect(got.length, ramp).toBeGreaterThan(0);
    expect(got.map((g) => g.alpha), ramp).toEqual(got.map(() => 1)); // over its own background only when that one is opaque
    expect(Math.min(...got.map((g) => g.ratio)), ramp).toBeGreaterThanOrEqual(4.5);
  }
});

test('Mesa_Contraste_TodoTexto AcusaSubSobreAMesa', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await noToast(page);
  await page.evaluate(() => new Promise((done) => window.__logic.setMesa({ follow: false, theme: 'Linho' }, done)));
  expect(await lowContrast(page)).toEqual([]);
  // over the page, on the stage; true when nothing paints over the text
  const add = (text, color, under) => page.evaluate((c) => {
    const box = document.createElement('div'), span = document.createElement('span');
    box.style.cssText = `position:absolute;left:0;top:0;z-index:9;background:${c.under}`;
    span.style.color = c.color;
    span.textContent = c.text;
    box.append(span);
    document.querySelector('[data-mesa="stage"]').append(box);
    const b = span.getBoundingClientRect();
    return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === span;
  }, { text, color, under });
  expect(await add('sub sobre a mesa', 'var(--fg3)', 'transparent')).toBe(true);
  expect((await lowContrast(page)).map((t) => t.text)).toEqual(['sub sobre a mesa']);
  // half black over the table (#D9D2C4) is #6D6962, and the ink of the theme does not reach 4.5 there
  expect(await add('tinta sobre véu', 'var(--fg0)', 'rgba(0,0,0,.5)')).toBe(true);
  const veiled = (await lowContrast(page)).find((t) => t.text === 'tinta sobre véu');
  expect(veiled.ratio).toBeCloseTo(await page.evaluate(() => window.LayersCore.contrast('#2B2519', '#6D6962')), 1);
});

test('Mesa_Celular_SemRolagemLateral', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fits = async (step, box) => {
    // no side scroll in the window nor in any box of the Light Table that scrolls
    const wide = await page.evaluate(() => [...new Set([document.documentElement, ...document.querySelectorAll('[data-ui="mesa"], [data-ui="mesa"] :is(aside, section, [role="menu"], [role="alert"])')])]
      .filter((el) => el.scrollWidth > el.clientWidth).map((el) => `${el.tagName} ${el.getAttribute('aria-label')} ${el.scrollWidth}>${el.clientWidth}`));
    expect(wide, step).toEqual([]);
    if (!box) return;
    const b = await box.boundingBox();
    expect(b.x, step).toBeGreaterThanOrEqual(0);
    expect(b.y, step).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, step).toBeLessThanOrEqual(390);
    expect(b.y + b.height, step).toBeLessThanOrEqual(844);
  };
  await startMesa(page);
  await fits('start card', card(page));
  await fromMenu(page, 'Abrir projeto');
  await fits('project dialog', dialog(page));
  await askLayoutSwitch(page);
  await fits('confirmation', confirmation(page));
  await confirmation(page).getByRole('button', { name: 'Cancelar' }).click();
  await fits('project open');
  await projectButton(page).click();
  await fits('menu', menu(page));
  await page.keyboard.press('Escape');
  await openAppearance(page);
  await fits('appearance dialog', appearance(page));
  // the element menu over a project: the two columns are rails and the search is not there
  await openMesa(page, FIXTURE);
  for (const side of ['left', 'right']) expect(await width(page, side), side).toBe(46);
  await expect(searchBox(page)).toHaveCount(0);
  await openOn(page, await idOf(page, '.eg'));
  await fits('element menu', elMenu(page));
  await page.keyboard.press('Escape');
  // two hidden: the notice and the Esqueleto button do not cross
  for (const q of ['main .eg h3', 'header img']) await act(page, 'hideEl', await idOf(page, q));
  await fits('hidden notice', notice(page));
  await page.evaluate(() => new Promise((done) => window.__logic.setMesa({ size: 1.3 }, done)));
  for (const w of [390, 1024]) {
    await page.setViewportSize({ width: w, height: 844 });
    await expect(showAll(page)).toBeVisible();
    await expect.poll(async () => {
      const a = await still(notice(page)), b = await bonesButton(page).boundingBox();
      return a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
    }, { message: `notice and Esqueleto at ${w}` }).toBe(true);
  }
});

// S12.4c Task 2: levels list, level focus and layer colors.
const levels = (page) => part(page, 'left').getByRole('list', { name: 'Níveis' });
const soloBtn = (page, d) => levels(page).getByRole('button', { name: `Mostrar só o nível ${d}`, exact: true });
const levelRow = (page, d) => levels(page).locator('[data-row]').filter({ has: page.getByRole('button', { name: `Mostrar só o nível ${d}`, exact: true }) });
const openBtn = (page, d) => levelRow(page, d).locator('button[aria-expanded]');
const nodeRows = (page) => levels(page).locator('[data-row][data-node] button');
// inline opacity (the computed one is in transition) per plane, with the plane's depth
const planeOps = (page) => page.locator('[data-ui="mesa"] [data-mesa="stage"] [data-plane]')
  .evaluateAll((els) => els.map((e) => ({ d: e.dataset.plane.split('.').length - 1, op: +e.style.opacity })));
const dimmedBy = async (page, base, d, factor) => expect.poll(async () => (await planeOps(page))
  .every((p, i) => Math.abs(p.op - base[i].op * (p.d === d ? 1 : factor)) < 0.001)).toBe(true);
const frameLabel = (page) => part(page, 'stage').getByText(/^L\d+\s+·\s+\d+ elemento/);
const headerAway = (page) => page.mouse.move(5, 5);

test('Mesa_Nivel_SoloERealce', async ({ page }) => {
  await open(page, { layerFocus: false }, MESA);
  await headerAway(page);
  const base = await planeOps(page);
  await openBtn(page, 3).hover();
  expect(await live(page, 'hoverLayer')).toBe(3);
  await dimmedBy(page, base, 3, 0.13);
  await expect(frameLabel(page)).toHaveText(/^L3 /);
  await headerAway(page);
  expect(await live(page, 'hoverLayer')).toBeNull();
  await dimmedBy(page, base, 3, 1);
  await expect(frameLabel(page)).toHaveCount(0);

  await soloBtn(page, 3).click();
  await headerAway(page);
  await expect(soloBtn(page, 3)).toHaveAttribute('aria-pressed', 'true');
  expect(await live(page, 'solo')).toBe(true);
  expect(await live(page, 'active')).toBe(3);
  await dimmedBy(page, base, 3, 0.13);
  await expect(frameLabel(page)).toHaveText(/^L3 /);
  await soloBtn(page, 3).click();
  await headerAway(page);
  await expect(soloBtn(page, 3)).toHaveAttribute('aria-pressed', 'false');
  await dimmedBy(page, base, 3, 1);
  expect((await stored(page)) && (await saved(page)).layerFocus).toBe(false);
});

test('Mesa_Nivel_AbreEListaTodos', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const max = await live(page, 'maxDepth');
  await expect(levels(page).locator('[data-row]')).toHaveCount(max + 1);
  await expect(soloBtn(page, max)).toBeVisible();
  const d = 4;
  const count = +(await openBtn(page, d).locator('span').last().textContent());
  expect(count).toBeGreaterThan(1);
  await openBtn(page, d).click();
  await expect(openBtn(page, d)).toHaveAttribute('aria-expanded', 'true');
  await expect(nodeRows(page)).toHaveCount(count);
  expect((await nodeRows(page).first().boundingBox()).height).toBe(26);
  // a row whose element has children, so the next level says how many are inside
  const at = await page.evaluate((depth) => { const { nodes } = window.__logic.state; return nodes.filter((n) => n.depth === depth).findIndex((n) => nodes.some((k) => k.parent === n.id)); }, d);
  expect(at).toBeGreaterThanOrEqual(0);
  await nodeRows(page).nth(at).click();
  const picked = await page.evaluate(() => { const s = window.__logic.state; return { id: s.selId, depth: s.byId[s.selId].depth }; });
  expect(picked.depth).toBe(d);
  expect(picked.id).toBe(await page.evaluate(({ depth, i }) => window.__logic.state.nodes.filter((n) => n.depth === depth)[i].id, { depth: d, i: at }));
  await expect(nodeRows(page).nth(at)).toHaveAttribute('aria-current', 'true');
  // selection and ancestors by name, the next level by what is inside, the rest by number
  const want = await page.evaluate(() => {
    const { byId, nodes, selId, maxDepth } = window.__logic.state;
    const parts = selId.split('.'), inside = nodes.filter((n) => n.parent === selId).length;
    return Array.from({ length: maxDepth + 1 }, (_, k) => k < parts.length ? byId[parts.slice(0, k + 1).join('.')].name
      : k === parts.length && inside ? `${inside} ${inside === 1 ? 'elemento' : 'elementos'} dentro` : `Nível ${k}`);
  });
  expect(want.some((t) => / dentro$/.test(t))).toBe(true);
  for (let k = 0; k <= max; k++) await expect(openBtn(page, k).locator('span').first()).toHaveText(want[k]);
  // one level open at a time
  await openBtn(page, d - 1).click();
  await expect(openBtn(page, d)).toHaveAttribute('aria-expanded', 'false');
  await openBtn(page, d - 1).click();
  await expect(nodeRows(page)).toHaveCount(0);
});

// the label of the level stands above the one of the selection, and inside the stage with the page at its opening place
for (const [name, viewport] of [['Larga', { width: 1280, height: 760 }], ['Baixa', { width: 1280, height: 420 }]]) {
  test(`Mesa_Nivel_RotuloNaoCobreODaSelecao ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openMesa(page, FIXTURE);
    expect(await live(page, 'selId')).toBe('0');
    await levelRow(page, 0).hover();
    await expect(frameLabel(page)).toBeVisible();
    await still(frameLabel(page));
    const level = await frameLabel(page).boundingBox(), sel = await part(page, 'stage').getByText(/ {2}·\s+L0$/).boundingBox(), box = await stageBox(page);
    expect(level.y + level.height).toBeLessThanOrEqual(sel.y);
    expect(level.y).toBeGreaterThanOrEqual(box.y);
  });
}

test('Mesa_Foco_DestaqueEOpacidade', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('layers/v1/ui')) return;
    localStorage.setItem('layers/v1/meta', JSON.stringify({ schema: 1 }));
    localStorage.setItem('layers/v1/ui', JSON.stringify({ focusStr: 30, othersOp: 70 }));
  });
  await openMesa(page, FIXTURE);
  const base = await planeOps(page);
  const frameAlpha = () => frameLabel(page).evaluate((label) => +getComputedStyle(label.previousElementSibling).borderTopColor.match(/[\d.]+/g)[3]);
  await soloBtn(page, 3).click();
  await camButton(page).click();
  expect(await frameAlpha()).toBeCloseTo(0.28, 2);
  const slider = (name) => camPanel(page).getByRole('slider', { name });
  await slider('Opacidade das demais').fill('60');
  await dimmedBy(page, base, 3, 0.6);
  await slider('Destaque do nível').fill('100');
  await expect.poll(frameAlpha).toBeCloseTo(0.72, 2);
  expect(await prefs(page)).toMatchObject({ others: 60, hl: 100 });
  await openMesa(page, FIXTURE);
  if (!(await camPanel(page).count())) await camButton(page).click();
  await expect(slider('Opacidade das demais')).toHaveValue('60');
  await expect(slider('Destaque do nível')).toHaveValue('100');
  expect(await saved(page)).toMatchObject({ focusStr: 30, othersOp: 70 });
});

test('Mesa_CoresDasCamadas_TresRampas', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const d = 3;
  // the first plane of the level, neither selected nor hovered: [outline style, outline color]
  const outline = () => page.evaluate((depth) => {
    const { nodes, selId } = window.__logic.state;
    const n = nodes.find((x) => x.depth === depth && x.id !== selId);
    const s = document.querySelector(`[data-ui="mesa"] [data-plane="${n.id}"]`).style;
    return s.outlineStyle === 'none' || !s.outlineStyle ? 'none' : s.outlineColor;
  }, d);
  const sample = () => soloBtn(page, d).locator('span').evaluate((e) => getComputedStyle(e).backgroundColor);
  const ramp = (name) => page.evaluate(({ name, depth }) => {
    const hex = window.LayersCore.rampColor(name, depth, window.__logic.state.maxDepth);
    return `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
  }, { name, depth: d });
  const outlines = () => page.locator('[data-ui="mesa"] [data-mesa="stage"] [data-plane]').evaluateAll((els) => els.filter((e) => /solid/.test(e.style.outline)).length);
  expect(await outlines()).toBeLessThanOrEqual(1); // the flat page: at most the selection
  await plano(page).fill('62');
  expect(await outline()).toBe(await ramp('Espectro'));
  expect(await sample()).toBe(await ramp('Espectro'));
  for (const name of ['Azul', 'Alternada']) {
    await openAppearance(page);
    await expect(group(page, 'Cores das camadas').getByRole('button')).toHaveText(['Espectro', 'Azul', 'Alternada']);
    await expect(group(page, 'Cores das camadas').getByRole('button', { name }).locator('span[aria-hidden]')).toHaveCount(4);
    await pick(page, 'Cores das camadas', name);
    await page.keyboard.press('Escape');
    await expect.poll(outline).toBe(await ramp(name));
    expect(await sample()).toBe(await ramp(name));
  }
  // the 0.25 fill only on a plane with nothing of its own to show
  const fills = await page.evaluate(() => {
    const { nodes, selId, maxDepth } = window.__logic.state;
    const own = (n) => n.hasBg || n.onSheet || n.hasBorder || n.svg || n.bgImg !== 'none';
    const at = (n) => document.querySelector(`[data-ui="mesa"] [data-plane="${n.id}"]`).style.backgroundColor;
    const empty = nodes.find((n) => n.id !== selId && !own(n) && !n.text), text = nodes.find((n) => n.id !== selId && !own(n) && n.text);
    const hex = window.LayersCore.rampColor('Alternada', empty.depth, maxDepth);
    return { empty: at(empty), want: `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, 0.25)`, text: at(text) };
  });
  expect(fills.empty).toBe(fills.want);
  expect(fills.text).toBe('transparent');
  await plano(page).fill('0');
  await expect.poll(outlines).toBeLessThanOrEqual(1);
});

test('Mesa_Nivel_ComSelecao_DestacaONivelInteiro', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const d = 3;
  const count = +(await openBtn(page, d).locator('span').last().textContent());
  expect(count).toBeGreaterThan(1);
  await openBtn(page, d).click();
  await nodeRows(page).first().click();
  await headerAway(page);
  await expect.poll(() => live(page, 'hoverLayer')).toBeNull();
  const base = await planeOps(page);
  await openBtn(page, d).hover();
  await dimmedBy(page, base, d, 0.13);
  await expect(frameLabel(page)).toHaveText(new RegExp(`^L${d}\\s+·\\s+${count} elemento`));
});

const leaveToStage = async (page) => { const b = await stageBox(page); await page.mouse.move(b.x + b.width - 5, b.y + 5); };
// inline opacity and screen box of the selected plane, once its transition is over
const selectedPlane = async (page) => {
  const plane = page.locator(`[data-ui="mesa"] [data-plane="${await live(page, 'selId')}"]`);
  let last = '';
  await expect.poll(async () => { const now = JSON.stringify(await plane.boundingBox()), same = now === last; last = now; return same; }, { intervals: [500] }).toBe(true);
  return { op: await plane.evaluate((e) => e.style.opacity), box: await plane.boundingBox() };
};

test('Mesa_Nivel_LinhaSomeSobOPonteiro', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await headerAway(page);
  const base = await planeOps(page);
  await openBtn(page, 5).click();
  await openBtn(page, 1).click();
  await leaveToStage(page);
  await expect.poll(() => live(page, 'hoverLayer')).toBeNull();
  await dimmedBy(page, base, 1, 1);
  // the column collapses by keyboard with the pointer still on a row
  await openBtn(page, 3).hover();
  expect(await live(page, 'hoverLayer')).toBe(3);
  await part(page, 'left').getByRole('button', { name: 'Recolher a coluna da página' }).focus();
  await page.keyboard.press('Enter');
  await expect(levels(page)).toHaveCount(0);
  expect(await live(page, 'hoverLayer')).toBeNull();
  await dimmedBy(page, base, 3, 1);
});

test('Mesa_Nivel_SoloDesligado_VoltaAVista', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await plano(page).fill('62');
  await openBtn(page, 3).click();
  await nodeRows(page).first().click();
  await openBtn(page, 3).click();
  await headerAway(page);
  const before = await selectedPlane(page);
  for (const off of [() => soloBtn(page, 6).click(), () => page.keyboard.press('Escape')]) {
    await soloBtn(page, 6).click();
    expect(await live(page, 'active')).toBe(6);
    await off();
    await headerAway(page);
    expect(await live(page, 'solo')).toBe(false);
    expect(await live(page, 'active')).toBe(3);
    expect(await selectedPlane(page)).toEqual(before);
  }
});

test('Mesa_Nivel_AbrirPorTeclado_MantemOFoco', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await openBtn(page, 5).click();
  await openBtn(page, 1).focus();
  await page.keyboard.press('Enter');
  await expect(openBtn(page, 1)).toHaveAttribute('aria-expanded', 'true');
  await expect(openBtn(page, 1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(openBtn(page, 1)).toHaveAttribute('aria-expanded', 'false');
  await expect(openBtn(page, 1)).toBeFocused();
});

test('Mesa_Planos_AcimaDoNivelAtivo_SemEsmaecer', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await plano(page).fill('62');
  await headerAway(page);
  expect(await live(page, 'selId')).toBe('0');
  const deep = await page.evaluate(() => { const { nodes, maxDepth } = window.__logic.state; const n = nodes.find((k) => k.depth === maxDepth); return { id: n.id, op: n.opacity }; });
  await expect.poll(() => page.locator(`[data-ui="mesa"] [data-plane="${deep.id}"]`).evaluate((e) => +e.style.opacity)).toBe(deep.op);
});

// the planes as drawn: inline opacity and z, both without the transition
const planesDrawn = (page) => page.locator('[data-ui="mesa"] [data-plane]').evaluateAll((els) => Object.fromEntries(els.map((e) => [e.dataset.plane, [+e.style.opacity, new DOMMatrixReadOnly(e.style.transform).m43]])));

test('Mesa_Selecao_CamadasComCorCheia', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const eg = await idOf(page, '.eg'), h1 = await idOf(page, 'header h2');
  for (const depth of ['0', '62']) {
    await plano(page).fill(depth);
    await headerAway(page);
    await act(page, 'select', '0');
    const base = await planesDrawn(page);
    expect(base[h1][1]).toBe(depth === '0' ? 0 : (h1.split('.').length - 1) * 124);
    await act(page, 'select', eg);
    expect(await planesDrawn(page), depth).toEqual(base);
  }
  // Só este nível and the hover of a level or a rule still dim the rest
  const base = await planeOps(page);
  await openBtn(page, 2).hover();
  await dimmedBy(page, base, 2, 0.13);
  await soloBtn(page, 3).click();
  await headerAway(page);
  await dimmedBy(page, base, 3, 0.13);
  await page.keyboard.press('Escape');
  await dimmedBy(page, base, 3, 1);
  await listMode(page, 'Regras');
  const use = await rowOf(rules(page), eg).first().getAttribute('data-rule');
  await nameBtn(rowOf(rules(page), `r:${use}`)).hover();
  await expect.poll(async () => (await planesDrawn(page))[h1][0]).toBeCloseTo(0.13, 3);
  // isolating leaves only the branch
  await act(page, 'isolate', eg);
  expect(Object.keys(await planesDrawn(page)).every((id) => id === eg || id.startsWith(`${eg}.`))).toBe(true);
});

test('Mesa_Nivel_RamoIsolado_SemNiveisVazios', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const depth = await page.evaluate(() => {
    const l = window.__logic, n = l.state.nodes.find((k) => k.depth === 3 && l.state.nodes.some((c) => c.parent === k.id));
    l.isolate(n.id);
    return n.depth;
  });
  const deepest = await page.evaluate(() => Math.max(...window.__logic.state.nodes.filter((n) => n.id === window.__logic.state.isoId || n.id.startsWith(window.__logic.state.isoId + '.')).map((n) => n.depth)));
  await expect(levels(page).locator('[data-row]')).toHaveCount(deepest - depth + 1);
  await expect(soloBtn(page, depth)).toBeVisible();
  await expect(soloBtn(page, depth - 1)).toHaveCount(0);
});

test('Mesa_Coluna_ContagemInteira', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await page.evaluate(() => new Promise((done) => window.__logic.setMesa({ left: 220, size: 1.3 }, done)));
  const count = part(page, 'left').getByText(/^\d+ elementos$/);
  expect(await count.evaluate((e) => { const s = e.closest('span:not(.sc-interp)'); return s.scrollWidth - s.clientWidth; })).toBeLessThanOrEqual(0);
  const title = await part(page, 'left').getByRole('heading', { name: 'Página' }).boundingBox();
  const modes = await part(page, 'left').getByRole('group', { name: 'Modo da lista' }).boundingBox();
  expect(modes.y).toBeGreaterThanOrEqual(title.y + title.height);
});

// S12.4c Task 3: tree, rules, text search and the code on the row.
const listMode = (page, name) => part(page, 'left').getByRole('group', { name: 'Modo da lista' }).getByRole('button', { name, exact: true }).click();
const listBox = (page, name) => part(page, 'left').getByRole('list', { name, exact: true });
const tree = (page) => listBox(page, 'Árvore de elementos');
const rules = (page) => listBox(page, 'Regras de estilo');
const rowOf = (list, id) => list.locator(`[data-node-id="${id}"]`);
const rowIds = (list) => list.locator('[data-node-id]').evaluateAll((els) => els.map((e) => e.dataset.nodeId));
const nameBtn = (row) => row.locator('button[data-name]');
const codeBtn = (row) => row.getByRole('button', { name: /^Código/ });
const codeBox = (page) => part(page, 'left').getByRole('textbox', { name: 'Código da regra, na lista' });
const searchBox = (page) => part(page, 'left').getByRole('searchbox', { name: 'Buscar elemento ou texto' });
const onlyHits = (page) => part(page, 'left').getByRole('checkbox', { name: 'Só os achados' });
const foldAll = (page, name) => part(page, 'left').getByRole('button', { name, exact: true });
const idOf = (page, css) => page.evaluate((q) => { const l = window.__logic, el = l.mockRoot.querySelector(q); return l.state.nodes.find((n) => l.els[n.id] === el).id; }, css);
const noHover = (page) => expect.poll(() => page.evaluate(() => { const s = window.__logic.state; return [s.hoverLayer, s.hoverId, s.hoverIds]; })).toEqual([null, null, null]);
// tall enough for the 136 rows of the fixture to be all mounted
const openTall = async (page) => { await page.setViewportSize({ width: 1280, height: 1300 }); await openMesa(page, FIXTURE); };
const focusInList = (page) => page.evaluate(() => !!document.activeElement.closest('aside[data-mesa="left"] [role="list"]'));
// the rule of an element, as the list keys it, and the elements it reaches
const ruleOfEl = (page, css) => page.evaluate((q) => {
  const l = window.__logic, el = l.mockRoot.querySelector(q), id = l.state.nodes.find((n) => l.els[n.id] === el).id;
  return { key: 'r:' + l.ruleKey(id), uses: l.defaultGroup(id) };
}, css);

test('Mesa_Arvore_BuscaDestacaEFiltra', async ({ page }) => {
  await openTall(page);
  await expect(part(page, 'left').getByRole('group', { name: 'Modo da lista' }).getByRole('button')).toHaveText(['Níveis', 'Árvore', 'Regras']);
  const all = await page.evaluate(() => window.__logic.state.nodes.map((n) => n.id));
  const sorted = (a) => [...a].sort();
  await searchBox(page).fill('Prog'); // part of a name, any case: the five .progress of the page
  const bars = [0, 1, 2, 3, 4].map((i) => `0.1.1.1.${i}.3`);
  await expect(part(page, 'left').getByText('5 achados', { exact: true })).toBeVisible();
  expect(sorted(await rowIds(tree(page)))).toEqual(sorted(['0', '0.1', '0.1.1', '0.1.1.1', ...bars.map((id) => id.slice(0, -2)), ...bars]));
  await expect(foldAll(page, 'Recolher tudo')).toHaveCount(0);
  await expect(onlyHits(page)).toBeChecked();
  await onlyHits(page).uncheck();
  expect(await prefs(page)).toMatchObject({ onlyHits: false, list: 'niveis' });
  await expect(tree(page).locator('[data-node-id]')).toHaveCount(all.length);
  const look = (id) => rowOf(tree(page), id).evaluate((row) => ({ bg: getComputedStyle(row).backgroundColor, weight: getComputedStyle(row.querySelector('button[data-name]')).fontWeight }));
  const sel = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--selRgb').trim().split(',').join(', '));
  expect(await look(bars[0])).toMatchObject({ bg: expect.stringContaining(`rgba(${sel}, `), weight: '700' });
  expect(await look('0.0')).toEqual({ bg: 'rgba(0, 0, 0, 0)', weight: '400' });
  await onlyHits(page).check();
  // a text no element is named after
  await searchBox(page).fill('engineering graph');
  await expect(part(page, 'left').getByText('1 achado', { exact: true })).toBeVisible();
  expect(sorted(await rowIds(tree(page)))).toEqual(['0', '0.1', '0.1.1', '0.1.1.1', '0.1.1.1.0', '0.1.1.1.0.1']);
  await expect(rowOf(tree(page), '0.1.1.1.0.1')).toContainText('Engineering Graphics');
  await searchBox(page).fill('nada disso existe');
  await expect(part(page, 'left').getByText('0 achados', { exact: true })).toBeVisible();
  await expect(tree(page).locator('[data-row]')).toHaveCount(0);
  // Esc clears the text, and on the empty field it goes back to the stage
  await page.keyboard.press('Escape');
  await expect(searchBox(page)).toHaveValue('');
  await expect(searchBox(page)).toBeFocused();
  await expect(levels(page)).toBeVisible();
  await expect(tree(page)).toHaveCount(0);
  expect((await prefs(page)).list).toBe('niveis');
  await page.keyboard.press('Escape');
  await expect(part(page, 'stage')).toBeFocused();
});

// The text as it reads on the page: line breaks of the source count as one space, and an element with children has text of its own.
test('Mesa_Arvore_BuscaLeOTextoDaPagina', async ({ page }) => {
  const finds = async (query, found) => {
    await searchBox(page).fill(query);
    await expect(part(page, 'left').getByText(found.length + (found.length === 1 ? ' achado' : ' achados'), { exact: true })).toBeVisible();
    expect(await tree(page).locator('[data-node-id]').evaluateAll((els) => els.filter((e) => getComputedStyle(e).backgroundColor.endsWith(', 0.16)')).map((e) => e.dataset.nodeId))).toEqual(found);
  };
  await openTall(page);
  await finds('Summer training', ['0.1.2.0.1.0.0']);
  await finds('hey,', ['0.1.0.0.0.1.0']);
  await openMesa(page, 'traval');
  await finds('pavio conta', ['0.1.1.1.2.6.3.0', '0.1.1.1.2.6.3.1', '0.1.1.1.2.6.3.2']);
  await openMesa(page, 'vcard-portfolio');
  const about = await idOf(page, '.about-text p');
  await finds('print media. I enjoy tur', [about]);
  await finds('print  media.   I enjoy tur', [about]);
});

// A branch opened by the search has no arrow: closing it would change nothing on screen.
test('Mesa_Arvore_BuscaNaoMexeNosFechados', async ({ page }) => {
  await openTall(page);
  await listMode(page, 'Árvore');
  const arrow = (id) => rowOf(tree(page), id).locator('button[aria-expanded]').first();
  await expect(arrow('0.1.1.1')).toBeVisible();
  await searchBox(page).fill('engineering graph');
  await expect(arrow('0.1.1.1')).toBeHidden();
  await onlyHits(page).uncheck();
  await expect(arrow('0.1.1.1')).toBeHidden();
  await expect(arrow('0.1.1.1.1')).toBeVisible();
  // a hit whose children are all filtered out has nothing to open either
  await searchBox(page).fill('prog');
  await expect(arrow('0.1.1.1.0.3')).toBeVisible();
  await onlyHits(page).check();
  await expect(arrow('0.1.1.1.0.3')).toBeHidden();
  expect(await live(page, 'treeClosed')).toEqual({});
});

test('Mesa_Arvore_ProfundaMantemONome', async ({ page }) => {
  await page.route('**/student-dashboard/index.html', async (route) => {
    const res = await route.fetch(), html = await res.text();
    await route.fulfill({ response: res, body: html.replace('</main>', '<section>'.repeat(24) + 'fundo' + '</section>'.repeat(24) + '</main>') });
  });
  await openTall(page);
  await listMode(page, 'Árvore');
  const deep = await page.evaluate(() => window.__logic.state.nodes.reduce((a, b) => (b.depth > a.depth ? b : a)));
  expect(deep.depth).toBeGreaterThan(20);
  await searchBox(page).fill('fundo');
  const row = rowOf(tree(page), deep.id), x = (id) => nameBtn(rowOf(tree(page), id)).evaluate((e) => e.getBoundingClientRect().x);
  await expect(nameBtn(row)).toHaveAttribute('title', deep.name);
  // what is left for the name, whatever its length
  const room = () => nameBtn(row).evaluate((b) => b.getBoundingClientRect().width - 12 - 7 - 7 - 6); // sample, gaps and padding
  expect(await room()).toBeGreaterThanOrEqual(60);
  expect(await x('0.1.1')).toBe((await x('0.1')) + 11);
  await page.evaluate(() => new Promise((done) => window.__logic.setMesa({ left: 220 }, done)));
  expect(await room()).toBeGreaterThanOrEqual(60);
});

test('Mesa_Arvore_BuscaAchaDentroDeRamoFechado', async ({ page }) => {
  await openTall(page);
  await listMode(page, 'Árvore');
  await foldAll(page, 'Recolher tudo').click();
  await searchBox(page).fill('engineering graph');
  await onlyHits(page).uncheck();
  const id = await page.evaluate(() => window.__logic.state.nodes.find((n) => /engineering graph/i.test(n.text)).id);
  await expect(rowOf(tree(page), id)).toBeVisible();
});

test('Mesa_Arvore_SelecionaIsolaEPousa', async ({ page }) => {
  await openTall(page);
  await listMode(page, 'Árvore');
  expect((await prefs(page)).list).toBe('arvore');
  const id = await idOf(page, 'main h1'), row = rowOf(tree(page), id);
  await nameBtn(row).hover();
  expect(await live(page, 'hoverId')).toBe(id);
  await nameBtn(row).click();
  expect(await live(page, 'selId')).toBe(id);
  await expect(nameBtn(row)).toHaveAttribute('aria-current', 'true');
  expect((await row.boundingBox()).height).toBe(26);
  // outside the family of the selection only the sample fades
  const fade = (n) => nameBtn(rowOf(tree(page), n)).evaluate((b) => [getComputedStyle(b.querySelector('[data-swatch]')).opacity, getComputedStyle(b).opacity]);
  expect(await fade(id)).toEqual(['1', '1']);
  expect(await fade(id.split('.').slice(0, -1).join('.'))).toEqual(['1', '1']);
  expect(await fade(await idOf(page, 'header'))).toEqual(['0.45', '1']);
  await headerAway(page);
  await noHover(page);
  const deep = await idOf(page, 'main .subjects > div:last-child h3');
  await tree(page).evaluate((e) => { e.scrollTop = 0; });
  const inView = () => page.evaluate((n) => {
    const r = document.querySelector(`aside [data-node-id="${n}"]`); if (!r) return false;
    const a = r.getBoundingClientRect(), b = r.closest('[role="list"]').getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom;
  }, deep);
  expect(await inView()).toBe(false);
  const at = await planePoint(page, deep);
  await page.mouse.click(at.x, at.y);
  expect(await live(page, 'selId')).toBe(deep);
  await expect.poll(inView).toBe(true);
  await nameBtn(rowOf(tree(page), deep)).dblclick();
  expect(await live(page, 'isoId')).toBe(deep);
});

test('Mesa_Regras_UsosESelecao', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await headerAway(page);
  const base = await page.locator('[data-ui="mesa"] [data-plane]').evaluateAll((els) => els.map((e) => [e.dataset.plane, +e.style.opacity]));
  await listMode(page, 'Regras');
  const { key, uses } = await ruleOfEl(page, 'main .subjects > div'), row = rowOf(rules(page), key);
  await expect(row).toContainText('main .subjects > div');
  await expect(row).toContainText(`${uses.length} usos`);
  await nameBtn(row).hover();
  expect(await page.evaluate(() => [...window.__logic.state.hoverIds])).toEqual(uses);
  const dimmed = async (factor) => expect.poll(async () => Object.fromEntries(await page.locator('[data-ui="mesa"] [data-plane]').evaluateAll((els) => els.map((e) => [e.dataset.plane, (+e.style.opacity).toFixed(3)]))))
    .toEqual(Object.fromEntries(base.map(([id, op]) => [id, (op * (uses.includes(id) ? 1 : factor)).toFixed(3)])));
  await dimmed(0.13);
  await headerAway(page);
  await noHover(page);
  await dimmed(1);
  await nameBtn(row).click();
  expect(await live(page, 'selId')).toBe(uses[0]);
  for (const id of uses) await expect(rowOf(rules(page), id)).toHaveCount(1);
  await nameBtn(rowOf(rules(page), uses[2])).click();
  expect(await live(page, 'selId')).toBe(uses[2]);
  await nameBtn(row).click();
  expect(await live(page, 'selId')).toBe(uses[2]);
  await nameBtn(row).dblclick();
  expect(await live(page, 'isoId')).toBe(uses[2]);
  // a rule that also reaches elements listed under another one counts and shows them all
  const wide = await page.evaluate(() => {
    const l = window.__logic, by = {}; l.state.nodes.forEach((n) => { if (n.own) (by[l.ruleKey(n.id)] = by[l.ruleKey(n.id)] || []).push(n.id); });
    const [k, ids] = Object.entries(by).find(([, v]) => l.defaultGroup(v[0]).length > v.length); return { key: 'r:' + k, uses: l.defaultGroup(ids[0]) };
  });
  await expect(rowOf(rules(page), wide.key)).toContainText(`${wide.uses.length} usos`);
  await nameBtn(rowOf(rules(page), wide.key)).hover();
  expect(await page.evaluate(() => [...window.__logic.state.hoverIds])).toEqual(wide.uses);
});

// One element can be listed under several open rules: a click in the list leaves the list where it is, and the stage goes to the element's own rule.
test('Mesa_Regras_ElementoEmVariasRegras', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMesa(page, FIXTURE);
  await listMode(page, 'Regras');
  const { key, uses } = await ruleOfEl(page, 'main .subjects h3'), row = rowOf(rules(page), key), other = uses[2];
  const wide = await page.evaluate(() => { const l = window.__logic; return 'r:' + l._treeAll.find((r) => r.kind === 'rule' && r.rule.selector === 'h3').rule.key; });
  await rowOf(rules(page), wide).locator('button[aria-expanded]').first().click();
  await expect(rowOf(rules(page), uses[0])).toHaveCount(1);
  const scroll = () => rules(page).evaluate((e) => e.scrollTop);
  // the rule on the last whole row, with the copies of its elements out of view above
  const toEdge = () => row.evaluate((e) => { const b = e.closest('[role="list"]'); b.scrollTop += e.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom; });
  const seen = (loc) => loc.evaluate((e) => { const a = e.getBoundingClientRect(), b = e.closest('[role="list"]').getBoundingClientRect(); return a.top >= b.top - 1 && a.bottom <= b.bottom + 1; });
  await toEdge();
  const at = await scroll();
  expect(at).toBeGreaterThan(0);
  await nameBtn(row).dblclick();
  expect(await live(page, 'isoId')).toBe(uses[0]);
  expect(await live(page, 'selId')).toBe(uses[0]);
  expect(await scroll()).toBe(at);
  await act(page, 'setState', { isoId: null, selId: '0' });
  await codeBtn(row).click();
  expect(await live(page, 'selId')).toBe(uses[0]);
  expect(await scroll()).toBe(at);
  await codeBtn(row).click();
  // a use picked under one rule opens no other rule: the rows stay where they are
  await row.locator('button[aria-expanded]').first().click();
  await act(page, 'setState', { selId: '0' });
  const count = await page.evaluate(() => window.__logic._treeAll.length);
  await nameBtn(rowOf(rules(page), other).first()).click();
  expect(await live(page, 'selId')).toBe(other);
  expect(await page.evaluate(() => window.__logic._treeAll.length)).toBe(count);
  // from the stage: the copy under its own rule, though the one under h3 is on screen
  await act(page, 'setState', { selId: '0' });
  await rowOf(rules(page), wide).evaluate((e) => { const b = e.closest('[role="list"]'); b.scrollTop += e.getBoundingClientRect().top - b.getBoundingClientRect().top; });
  const copy = rowOf(rules(page), other);
  await expect.poll(() => seen(copy.first())).toBe(true);
  await act(page, 'resetView');
  const point = await planePoint(page, other);
  await page.mouse.click(point.x, point.y);
  expect(await live(page, 'selId')).toBe(other);
  await expect(copy).toHaveCount(2);
  await expect.poll(() => seen(copy.last())).toBe(true);
});

// A closed branch that is itself a hit opens during the search when it holds another hit.
test('Mesa_Arvore_BuscaAbreAchadoDentroDeAchado', async ({ page }) => {
  await openTall(page);
  await listMode(page, 'Árvore');
  await foldAll(page, 'Recolher tudo').click();
  const closed = await live(page, 'treeClosed');
  await searchBox(page).fill('a');
  const hits = () => page.evaluate(() => window.__logic._treeAll.filter((l) => l.hit === 'hit').length);
  await expect(part(page, 'left').getByText(`${await hits()} achados`, { exact: true })).toBeVisible();
  const total = await page.evaluate(() => window.__logic.state.nodes.filter((n) => window.__logic.mesaHit(n)).length);
  expect(await hits()).toBe(total);
  expect(await live(page, 'treeClosed')).toEqual(closed);
  // the branch opened for its hits has no arrow, as an ancestor
  const parent = await page.evaluate(() => window.__logic._treeAll.find((l) => l.hit === 'hit' && l.kids.some((k) => window.__logic.mesaHit(k)) && window.__logic.state.treeClosed[l.id]).id);
  await expect(rowOf(tree(page), parent).locator('button[aria-expanded]').first()).toBeHidden();
});

// With no folder the code is rebuilt from the page: the field says so, as on the current screen.
test('Mesa_Codigo_SemPasta_ExplicaAReconstrucao', async ({ page }) => {
  await openTall(page);
  await listMode(page, 'Regras');
  const { key } = await ruleOfEl(page, 'main .subjects > div'), why = rules(page).getByText(/^Regra montada a partir da página/);
  await codeBtn(rowOf(rules(page), key)).click();
  await expect(why).toHaveText('Regra montada a partir da página. Conecte a pasta para ver a do arquivo.');
  const color = await page.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--fg3)'; document.querySelector('[data-ui="mesa"]').append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
  expect(await why.evaluate((e) => getComputedStyle(e).color)).toBe(color);
  expect((await why.boundingBox()).y).toBeGreaterThan((await codeBox(page).boundingBox()).y);
  await act(page, 'setForce', ['hover']);
  await expect(why).toHaveCount(0);
  await expect(rules(page).getByText('Volte ao estado Normal para editar esta regra.')).toBeVisible();
});

test('Mesa_Codigo_NaLinhaAplica', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1300 });
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  const id = await idOf(page, 'main .subjects > div'), { key } = await ruleOfEl(page, 'main .subjects > div');
  const changes = () => page.evaluate(() => window.__logic.state.changes.map((c) => [c.prop, c.to, c.ids.length]));
  const button = (name) => part(page, 'left').getByRole('button', { name, exact: true });
  for (const [mode, list, row] of [['Árvore', tree, id], ['Regras', rules, key]]) {
    await listMode(page, mode);
    const open = codeBtn(rowOf(list(page), row));
    await open.click();
    await expect(open).toHaveAttribute('aria-expanded', 'true');
    // right under its row, with the text of the file
    expect(await rowOf(list(page), row).evaluate((e) => !!e.nextElementSibling.querySelector('textarea'))).toBe(true);
    await expect(codeBox(page)).toHaveValue(/^main \.subjects > div\s*\{[^}]*margin-top: 1rem;[^}]*\}/);
    await expect(part(page, 'left').getByText(/^Regra montada/)).toHaveCount(0);
    const text = await codeBox(page).inputValue();
    await codeBox(page).fill(text.replace('margin-top: 1rem', 'margin-top: 3rem'));
    await button('Descartar').click();
    await expect(codeBox(page)).toHaveValue(text);
    expect(await focusInList(page)).toBe(true);
    await expect(button('Aplicar')).toHaveCount(0);
    expect(await changes()).toEqual([]);
    await codeBox(page).fill(text.replace('margin-top: 1rem', 'margin-top: 3rem'));
    if (mode === 'Árvore') await button('Aplicar').click(); else await page.keyboard.press('Control+Enter');
    await expect.poll(changes).toEqual([['marginTop', '3rem', 5]]);
    expect(await focusInList(page)).toBe(true);
    // Esc only leaves the field
    const selected = await live(page, 'selId');
    expect(selected).not.toBe('0');
    await codeBox(page).focus();
    await page.keyboard.press('Escape');
    await expect(codeBox(page)).not.toBeFocused();
    expect(await focusInList(page)).toBe(true);
    expect(await live(page, 'selId')).toBe(selected);
    await part(page, 'shell').getByRole('button', { name: 'Desfazer' }).click();
    await expect.poll(changes).toEqual([]);
  }
  // a forced state: read only, with the reason
  await act(page, 'setForce', ['hover']);
  await expect(codeBox(page)).toHaveAttribute('readonly', '');
  await expect(rules(page).getByText('Volte ao estado Normal para editar esta regra.')).toBeVisible();
  await act(page, 'setForce', []);
  await expect(codeBox(page)).not.toHaveAttribute('readonly', '');
});

test('Mesa_Lista_RecolheEAbreTudo', async ({ page }) => {
  await openTall(page);
  await expect(foldAll(page, 'Recolher tudo')).toHaveCount(0);
  await listMode(page, 'Árvore');
  const want = await page.evaluate(() => { const { nodes } = window.__logic.state; return { all: nodes.length, top: nodes.filter((n) => n.depth < 2).map((n) => n.id) }; });
  await expect(tree(page).locator('[data-node-id]')).toHaveCount(want.all);
  await foldAll(page, 'Recolher tudo').click();
  expect(await rowIds(tree(page))).toEqual(want.top);
  await foldAll(page, 'Abrir tudo').click();
  await expect(tree(page).locator('[data-node-id]')).toHaveCount(want.all);
  await listMode(page, 'Regras');
  // the files start open, their rules closed
  const [closed, open] = await page.evaluate(() => {
    const l = window.__logic, by = {}; l.state.nodes.forEach((n) => { if (n.own) (by[l.ruleKey(n.id)] = by[l.ruleKey(n.id)] || n.id); });
    const ids = Object.values(by); return [1 + ids.length, 1 + ids.reduce((sum, id) => sum + 1 + l.defaultGroup(id).length, 0)];
  });
  const total = () => page.evaluate(() => window.__logic._treeAll.length);
  expect(await total()).toBe(closed);
  await foldAll(page, 'Recolher tudo').click();
  expect(await rowIds(rules(page))).toEqual(['f:style.css']);
  await foldAll(page, 'Abrir tudo').click();
  expect(await total()).toBe(open);
  // the button of the file closes and opens it, from its first click
  await foldAll(page, 'Recolher tudo').click();
  await page.evaluate(() => window.__logic.setState({ elOpen: {} }));
  const file = rules(page).getByRole('button', { name: 'style.css' });
  await expect(file).toHaveAttribute('aria-expanded', 'true');
  await file.click();
  expect(await rowIds(rules(page))).toEqual(['f:style.css']);
  await file.click();
  expect(await total()).toBe(closed);
});

test('Mesa_Lista_1500Nos_MontaPoucasLinhas', async ({ page }) => {
  test.setTimeout(150_000);
  await inflateTraval(page, 1500);
  await openMesa(page, 'traval');
  expect((await live(page, 'nodes')).length).toBeGreaterThan(1000);
  const mounted = (list) => list.locator('[data-row]').count();
  const lastInView = async (list, id) => {
    await list.evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await expect.poll(() => list.evaluate((e, n) => {
      const r = e.querySelector(`[data-node-id="${n}"]`); if (!r) return false;
      const a = r.getBoundingClientRect(), b = e.getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom;
    }, id)).toBe(true);
  };
  await listMode(page, 'Árvore');
  expect(await mounted(tree(page))).toBeLessThan(120);
  await lastInView(tree(page), await page.evaluate(() => { const l = window.__logic; return l._treeAll[l._treeAll.length - 1].id; }));
  expect(await mounted(tree(page))).toBeLessThan(120);
  // the other list starts from its top
  await listMode(page, 'Níveis');
  expect(await levels(page).evaluate((e) => e.scrollTop)).toBe(0);
  const big = await page.evaluate(() => {
    const { nodes, maxDepth } = window.__logic.state, at = (d) => nodes.filter((n) => n.depth === d);
    const d = Array.from({ length: maxDepth + 1 }, (_, k) => k).reduce((a, b) => (at(b).length > at(a).length ? b : a)); return { d, n: at(d).length, last: at(d).at(-1).id };
  });
  expect(big.n).toBeGreaterThan(200);
  await openBtn(page, big.d).click();
  expect(await mounted(levels(page))).toBeLessThan(120);
  await lastInView(levels(page), await page.evaluate(() => { const l = window.__logic; return l._treeAll[l._treeAll.length - 1].id; }));
  expect(await mounted(levels(page))).toBeLessThan(120);
});

// The row under a still pointer leaves the list: no hover of any kind stays behind.
test('Mesa_Lista_LinhaSome_SemRealcePreso', async ({ page }) => {
  await openTall(page);
  await listMode(page, 'Árvore');
  const id = await idOf(page, 'main h1');
  const hovered = async () => { await headerAway(page); await nameBtn(rowOf(tree(page), id)).hover(); expect(await live(page, 'hoverId')).toBe(id); };
  await hovered();
  await searchBox(page).focus();
  await page.keyboard.type('zzzz');
  await noHover(page);
  await page.keyboard.press('Escape');
  await hovered();
  await part(page, 'left').getByRole('button', { name: 'Regras', exact: true }).focus();
  await page.keyboard.press('Enter');
  await noHover(page);
  // a rule, then the column collapses
  const { key } = await ruleOfEl(page, 'main .subjects > div');
  await nameBtn(rowOf(rules(page), key)).hover();
  expect(await page.evaluate(() => window.__logic.state.hoverIds.size)).toBe(5);
  await part(page, 'left').getByRole('button', { name: 'Recolher a coluna da página' }).focus();
  await page.keyboard.press('Enter');
  await noHover(page);
});

// the ids of a hovered row are positions of the page that was read before
test('Mesa_Lista_RecargaComLinhaSobOPonteiro_SemRealceErrado', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  await listMode(page, 'Regras');
  const html = await readDisk(page, 'index.html'), { key, uses } = await ruleOfEl(page, 'main .subjects > div');
  await stage(page).focus();
  await nameBtn(rowOf(rules(page), key)).hover();
  expect(await page.evaluate(() => [...window.__logic.state.hoverIds])).toEqual(uses);
  await writeDisk(page, 'index.html', html.replace('<main>', '<p class="novo">novo</p><main>'));
  await page.keyboard.press('r');
  await expect.poll(() => page.evaluate(() => window.__logic.mockRoot.querySelectorAll('.novo').length)).toBe(1);
  await expect.poll(async () => (await ruleOfEl(page, 'main .subjects > div')).uses).not.toEqual(uses);
  await noHover(page);
});

test('Mesa_Lista_Teclado_FocoNaoCaiNoCorpo', async ({ page }) => {
  await openTall(page);
  await listMode(page, 'Árvore');
  const id = await idOf(page, 'main .subjects'), row = rowOf(tree(page), id), fold = row.locator('button[aria-expanded]').first();
  await fold.focus();
  await page.keyboard.press('Enter');
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await expect(fold).toBeFocused();
  // the rows above it change: the focus follows the row, not its place
  await page.evaluate(() => { const l = window.__logic, h = l.state.nodes.find((n) => l.els[n.id] === l.mockRoot.querySelector('header')); l.setState({ treeClosed: { [h.id]: true } }); });
  await expect(fold).toBeFocused();
  // the row itself leaves
  await page.evaluate(() => window.__logic.setState({ treeClosed: { 0: true } }));
  expect(await focusInList(page)).toBe(true);
});

// S12.4c Task 4: the search also reads the values of colors and lengths.
const valueHits = (page) => page.evaluate(() => [...(window.__logic.state.valHits?.map ?? [])]);
// waits for the scan of the typed text
const searchValue = async (page, q) => {
  await searchBox(page).fill(q);
  await expect.poll(() => page.evaluate(() => window.__logic.state.valHits?.q)).toBe(q);
  return Object.fromEntries(await valueHits(page));
};
const WIDE_2REM = ['0.0.0.0', '0.0.1.0', '0.0.1.1', '0.0.1.2', '0.0.1.3', '0.0.1.4', '0.0.3', '0.1.0.0',
  '0.1.1.1.0', '0.1.1.1.1', '0.1.1.1.2', '0.1.1.1.3', '0.1.1.1.4', '0.1.1.2', '0.1.1.2.2', '0.1.2.0.1', '0.1.2.1'];
const openSized = async (page) => { await page.setViewportSize({ width: 1280, height: 760 }); await openMesa(page, FIXTURE); };

test('Mesa_BuscaPorValor_Comprimento', async ({ page }) => {
  await openSized(page);
  const found = await searchValue(page, '2rem');
  expect(Object.keys(found).sort()).toEqual([...WIDE_2REM].sort());
  await expect(part(page, 'left').getByText('17 achados', { exact: true })).toBeVisible();
  // the rule says var(--card-border-radius): the computed value answers
  const eg = await idOf(page, 'main .subjects .eg');
  expect(found[eg]).toBe('border-radius: 2rem');
  await expect(rowOf(tree(page), eg)).toContainText('border-radius: 2rem');
  expect(Object.keys(await searchValue(page, '26px'))).toEqual(expect.arrayContaining(WIDE_2REM));
});

test('Mesa_BuscaPorValor_Cor', async ({ page }) => {
  await openSized(page);
  const dots = ['0.0.3.0', '0.1.1.1.0.0', '0.1.1.1.4.0'];
  for (const q of ['#7380ec', 'rgb(115, 128, 236)', 'hsl(233.55, 76.1%, 68.82%)']) {
    const found = await searchValue(page, q);
    expect(found, q).toEqual(Object.fromEntries(dots.map((id) => [id, `background-color: ${q}`])));
    await expect(part(page, 'left').getByText('3 achados', { exact: true })).toBeVisible();
  }
  for (const q of ['#73', 'red']) {
    await searchBox(page).fill(q);
    await expect.poll(() => page.evaluate(() => window.__logic.state.valHits), q).toBeNull();
  }
  // shaped as a color, and not one
  const errors = watchErrors(page);
  expect(await searchValue(page, 'rgb()')).toEqual({});
  expect(errors).toEqual([]);
});

// em and % answer only to what is written: a pending edit writes style="", and that is what is read.
test('Mesa_BuscaPorValor_AjustePendente', async ({ page }) => {
  await openSized(page);
  const h1 = await idOf(page, 'main h1');
  expect(Object.keys(await searchValue(page, '0.37em'))).toEqual([]);
  await edit(page, 'main h1', 'letterSpacing', '0.37em', 'one');
  await expect.poll(async () => (await valueHits(page)).map(([id]) => id)).toEqual([h1]);
});

test('Mesa_BuscaPorValor_EsperaEAcompanha', async ({ page }) => {
  const errors = watchErrors(page);
  await openSized(page);
  await page.evaluate(() => {
    const l = window.__logic, real = l.valueScan;
    window.__valueScans = 0;
    l.valueScan = function (...args) { window.__valueScans++; return real.apply(this, args); };
  });
  await searchBox(page).fill('px');
  await page.keyboard.press('Home');
  await page.keyboard.type('1234567890', { delay: 10 });
  await expect.poll(() => page.evaluate(() => window.__logic.state.valHits?.q)).toBe('1234567890px');
  expect(await page.evaluate(() => window.__valueScans)).toBe(1);
  await searchValue(page, '#7380ec');
  const h1 = await idOf(page, 'main h1');
  await edit(page, 'main h1', 'backgroundColor', '#7380ec', 'one');
  await expect.poll(async () => (await valueHits(page)).map(([id]) => id)).toContain(h1);
  // mid-transition the computed value is not there yet: the search reads again when it ends
  const eg = await idOf(page, 'main .subjects .eg');
  await edit(page, 'main .subjects .eg', 'backgroundColor', '#7380ec', 'one');
  await expect.poll(async () => (await valueHits(page)).map(([id]) => id)).toContain(eg);
  const marked = () => page.evaluate(() => { const l = window.__logic; return [...l.state.valHits.map.keys()].map((id) => l.els[id].parentElement.className); });
  const before = await marked();
  const stale = await page.evaluate(async () => {
    const l = window.__logic;
    l.mockRoot.querySelector('main .subjects .eg span').remove();
    await new Promise((done) => { l.scan(); l.setState({}, done); }); // the observer only sees the size of the root
    const n = l.state.byId['0.1.1.1.0.0']; // the h3 has the id of the removed span, until the next scan of the values
    return { name: n.name, hit: l.mesaHit(n), listed: l._treeAll.some((r) => r.id === n.id && r.hit === 'hit'), kept: l._treeAll.filter((r) => r.hit === 'hit').length };
  });
  // the other hits stay listed meanwhile: an emptied list would lose its scroll
  expect(stale).toEqual({ name: 'h3', hit: null, listed: false, kept: before.length - 1 });
  await expect.poll(async () => (await valueHits(page)).length).toBe(before.length - 1);
  expect((await marked()).filter((c) => c === 'eg')).toEqual([]);
  expect(errors).toEqual([]);
});

test('Mesa_BuscaPorValor_RecargaComFocoNaLinha_VaiAoCampo', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  await searchValue(page, '2rem');
  const reload = async () => {
    const root = await page.evaluateHandle(() => window.__logic.mockRoot);
    await page.evaluate(() => { window.__logic.reloadProject(); });
    await page.waitForFunction((r) => window.__logic.mockRoot !== r, root);
    await expect.poll(async () => (await valueHits(page)).length).toBe(17);
    await expect(tree(page).locator('[data-node-id]').first()).toBeVisible();
  };
  // the focus outside the list stays where it is
  await stage(page).focus();
  await reload();
  await expect(stage(page)).toBeFocused();
  await nameBtn(rowOf(tree(page), await idOf(page, 'main .subjects .eg'))).focus();
  await reload();
  await expect(searchBox(page)).toBeFocused();
});

// The pressed button is the list on screen; a search stays in Regras, and only Níveis goes to the tree.
const pressedMode = (page) => part(page, 'left').getByRole('group', { name: 'Modo da lista' }).locator('[aria-pressed="true"]');

test('Mesa_Busca_BotaoMostraALista', async ({ page }) => {
  await openTall(page);
  await searchBox(page).fill('prog');
  await expect(pressedMode(page)).toHaveText('Árvore');
  expect((await prefs(page)).list).toBe('niveis');
  await listMode(page, 'Níveis');
  await expect(searchBox(page)).toHaveValue('');
  await expect(levels(page)).toBeVisible();
  await expect(pressedMode(page)).toHaveText('Níveis');
  await searchBox(page).fill('prog');
  for (const [mode, list] of [['Regras', rules], ['Árvore', tree]]) {
    await listMode(page, mode);
    await expect(searchBox(page)).toHaveValue('prog');
    await expect(list(page)).toBeVisible();
    await expect(pressedMode(page)).toHaveText(mode);
  }
});

// the rows of the list that carry the hit tint
const tinted = (list) => list.locator('[data-node-id]').evaluateAll((els) => els.filter((e) => getComputedStyle(e).backgroundColor.endsWith(', 0.16)')).map((e) => e.dataset.nodeId).sort());

test('Mesa_Regras_Busca', async ({ page }) => {
  await openTall(page);
  await listMode(page, 'Regras');
  const all = await rowIds(rules(page));
  const lines = await page.evaluate(() => window.__logic._treeAll.map((l) => (l.kind === 'file' ? { id: l.id, text: l.file, uses: [] } : { id: l.id, text: l.rule.selector, uses: l.uses })));
  // a file the user closed opens for its hits, and stays closed afterwards
  await nameBtn(rowOf(rules(page), 'f:style.css')).click();
  const closed = await rowIds(rules(page));
  for (const q of ['subjects', '#7380ec']) {
    if (q.startsWith('#')) await searchValue(page, q); else await searchBox(page).fill(q);
    await expect(rules(page)).toBeVisible();
    await expect(tree(page)).toHaveCount(0);
    const want = await page.evaluate(({ lines, q }) => {
      const l = window.__logic, found = new Set(l.state.nodes.filter((n) => l.mesaHit(n)).map((n) => n.id));
      return lines.filter((x) => x.text.includes(q) || x.uses.some((id) => found.has(id))).map((x) => x.id).sort();
    }, { lines, q });
    expect(want.length).toBeGreaterThan(0);
    await expect.poll(() => tinted(rules(page)), q).toEqual(want);
    await expect(part(page, 'left').getByText(`${want.length} ${want.length === 1 ? 'achado' : 'achados'}`, { exact: true })).toBeVisible();
    // only the hits, under their files
    const shown = await rowIds(rules(page));
    expect(shown.filter((id) => !id.startsWith('f:')).sort()).toEqual(want.filter((id) => !id.startsWith('f:')));
    await nameBtn(rowOf(rules(page), 'f:style.css')).click({ force: true }); // held open by the search: the click writes nothing
    await onlyHits(page).uncheck();
    expect(await rowIds(rules(page))).toEqual(all);
    expect(await tinted(rules(page))).toEqual(want);
    await onlyHits(page).check();
    await searchBox(page).fill('');
    await expect.poll(() => rowIds(rules(page))).toEqual(closed);
    await expect(pressedMode(page)).toHaveText('Regras');
  }
  // a file held open by the search shows no arrow; its button says it does nothing
  const file = nameBtn(rowOf(rules(page), 'f:style.css')), arrow = file.locator('span[aria-hidden="true"]');
  await expect(file).not.toHaveAttribute('aria-disabled');
  await expect(arrow).toBeVisible();
  // the uses of an open rule: a found one is marked like a tree row, with the value it was found by
  const found = await searchValue(page, '#7380ec');
  const { key, uses: ids } = await page.evaluate((hits) => {
    const l = window.__logic, { rule, uses } = l._treeAll.filter((x) => x.kind === 'rule').find((x) => x.uses.some((id) => hits.includes(id)) && x.uses.some((id) => !hits.includes(id)));
    return new Promise((done) => l.setState({ elOpen: { ...l.state.elOpen, [rule.key]: true } }, () => done({ key: rule.key, uses })));
  }, Object.keys(found));
  await expect(file).toHaveAttribute('aria-disabled', 'true');
  await expect(arrow).toBeHidden();
  const uses = rules(page).locator(`[data-rule="${key}"]`);
  await expect(uses).toHaveCount(ids.length);
  for (const id of ids) {
    const row = uses.and(page.locator(`[data-node-id="${id}"]`)), hit = !!found[id];
    const name = await page.evaluate((i) => window.__logic.state.byId[i].name, id);
    expect(await row.evaluate((e) => [getComputedStyle(e).backgroundColor.endsWith(', 0.16)'), getComputedStyle(e.querySelector('button')).fontWeight]), id).toEqual([hit, hit ? '700' : '400']);
    if (!hit) continue;
    await expect(nameBtn(row)).toHaveText(name + found[id]);
    await expect(nameBtn(row)).toHaveAttribute('title', `${name} · ${found[id]}`);
  }
});

test('Mesa_BuscaPorValor_PropriedadeLogica', async ({ page }) => {
  await page.route('**/student-dashboard/index.html', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replace('<h1>', '<h1 style="padding-inline:0.37em">') });
  });
  await page.route('**/student-dashboard/style.css', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()) + '\nmain h1{inline-size:23rem}' });
  });
  await openSized(page);
  const h1 = await idOf(page, 'main h1');
  expect(await searchValue(page, '0.37em')).toEqual({ [h1]: 'padding: 0.37em' });
  await expect(nameBtn(rowOf(tree(page), h1))).toHaveAttribute('title', 'h1 · padding: 0.37em');
  expect(await searchValue(page, '23rem')).toEqual({ [h1]: 'width: 23rem' });
});

test('Mesa_Codigo_SemArquivo_FonteNaoCss', async ({ page }) => {
  await openTall(page);
  await openMesa(page, 'traval');
  await listMode(page, 'Regras');
  const key = await page.evaluate(() => window.__logic._treeAll.find((l) => l.kind === 'rule' && !/\.css$/.test(l.rule.file)).id);
  await codeBtn(rowOf(rules(page), key).first()).click();
  await expect(codeBox(page)).toBeVisible();
  await expect(rules(page).getByText('Regra montada a partir da página. Conecte a pasta para ver a do arquivo.')).toBeVisible();
});

// S12.4c Task 5: the right-click menu, the depth of one branch and the keys of the Light Table.
const elMenu = (page) => page.getByRole('menu', { name: 'Ações do elemento' });
const layerRows = (page) => elMenu(page).getByRole('menuitemradio');
const layerOf = (page, id) => elMenu(page).locator(`[data-node-id="${id}"]`);
const elItem = (page, name) => elMenu(page).getByRole('menuitem', { name });
const elItems = (page) => elMenu(page).getByRole('menuitem').evaluateAll((els) => els.map((e) => e.firstElementChild.textContent));
const stage = (page) => part(page, 'stage');
const layersAt = (page, x, y) => page.evaluate(([x, y]) => window.__logic.layersAt(x, y), [x, y]);
// the menu of an element from the keyboard: selected, with the focus on the stage
const openOn = async (page, id) => {
  if (await live(page, 'selId') !== id) await act(page, 'select', id);
  await stage(page).focus();
  await page.keyboard.press('ContextMenu');
  await expect(elMenu(page)).toBeVisible();
};
const choose = async (page, id, name) => { await openOn(page, id); await elItem(page, name).click(); await expect(elMenu(page)).toHaveCount(0); };
const inWindow = async (page) => {
  const b = await elMenu(page).boundingBox(), v = page.viewportSize();
  return b.x >= 8 && b.y >= 8 && b.x + b.width <= v.width - 8 && b.y + b.height <= v.height - 8;
};

// the entrance animations of a project end in more scans, which move the planes and can drop the selection
const planesStill = async (page) => {
  let last = '';
  await expect.poll(async () => { const now = JSON.stringify(await page.locator('[data-plane]').evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width]; }))), same = now === last; last = now; return same; }, { intervals: [1500], timeout: 30_000 }).toBe(true);
};

test('Mesa_Coberto_AteDoisCliques', async ({ page }) => {
  test.setTimeout(180_000);
  for (const fixture of [FIXTURE, 'traval', 'vcard-portfolio']) {
    await openMesa(page, fixture);
    await planesStill(page);
    // the flat page: every element on screen, with its center, and whether the point reaches it and what is in front
    const all = await page.evaluate(() => {
      const l = window.__logic, st = document.querySelector('[data-mesa="stage"]').getBoundingClientRect();
      return l.state.nodes.map((n) => {
        const b = document.querySelector(`[data-plane="${n.id}"]`).getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
        return { id: n.id, x, y, seen: b.width >= 1 && b.height >= 1 && x > st.left && x < st.right && y > st.top && y < st.bottom };
      }).filter((p) => p.seen).map((p) => ({ ...p, at: l.layersAt(p.x, p.y) }));
    });
    expect(all.length, fixture).toBeGreaterThan(50);
    expect(all.filter((p) => !p.at.includes(p.id)).map((p) => p.id), fixture).toEqual([]);
    expect(all.filter((p) => new Set(p.at).size !== p.at.length), fixture).toEqual([]);
    const covered = all.filter((p) => p.at[0] !== p.id);
    expect(covered.length, fixture).toBeGreaterThanOrEqual(10);
    for (let i = 0; i < 10; i++) {
      const p = covered[Math.floor(i * covered.length / 10)];
      await set(page, { selId: '0', active: 0 });
      await page.mouse.click(p.x, p.y, { button: 'right' });
      await layerOf(page, p.id).click();
      expect(await live(page, 'selId'), `${fixture} ${p.id}`).toBe(p.id);
      await page.keyboard.press('Escape');
      await expect(elMenu(page)).toHaveCount(0);
    }
  }
});

test('Mesa_MenuDireito_ItensETeclado', async ({ page }) => {
  const errors = watchErrors(page);
  await openMesa(page, FIXTURE);
  const h1 = await idOf(page, 'main .eg h3'), at = await middle(page.locator(`[data-plane="${h1}"]`)), stack = await layersAt(page, at.x, at.y);
  expect(stack.length).toBeGreaterThan(3);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await expect(elMenu(page)).toBeVisible();
  // the front one is selected, and the layers go from the front to the back with the name and the size of each
  expect(await live(page, 'selId')).toBe(stack[0]);
  expect(await layerRows(page).evaluateAll((els) => els.map((e) => e.dataset.nodeId))).toEqual(stack);
  expect(await layerRows(page).allTextContents()).toEqual(await page.evaluate((ids) => ids.map((id) => { const n = window.__logic.state.byId[id]; return `${n.name}${Math.round(n.w)} × ${Math.round(n.h)}`; }), stack));
  await expect(layerOf(page, stack[0])).toHaveAttribute('aria-checked', 'true');
  await expect(elMenu(page).locator('[aria-checked="true"]')).toHaveCount(1);
  expect(await elItems(page)).toEqual(['Só este ramo', 'Só este nível', 'Esconder', 'Separar a partir daqui', 'Selecionar o pai', 'Ver no esqueleto', 'Código da regra', 'Copiar seletor']);
  await expect(elItem(page, 'Só este ramo')).toHaveText('Só este ramoDuplo clique');
  await expect(elItem(page, 'Selecionar o pai')).toHaveText('Selecionar o paiShift Enter');
  // the keyboard walks every button and none of its keys moves the camera
  const items = elMenu(page).locator('button'), n = await items.count(), cam = await view(page);
  await expect(items.first()).toBeFocused();
  await expect(elMenu(page).locator('button:not([tabindex="-1"])')).toHaveCount(0);
  for (const [key, i] of [['ArrowDown', 1], ['ArrowDown', 2], ['ArrowUp', 1], ['End', n - 1], ['ArrowDown', 0], ['ArrowUp', n - 1], ['Home', 0]]) {
    await page.keyboard.press(key);
    await expect(items.nth(i)).toBeFocused();
  }
  for (const key of ['q', '0', '+']) await page.keyboard.press(key);
  expect(await view(page)).toEqual(cam);
  // a click on its title keeps the arrows in the menu
  await elMenu(page).getByText('Camadas sob o cursor').click();
  await page.keyboard.press('ArrowDown');
  await expect(items.first()).toBeFocused();
  expect(await view(page)).toEqual(cam);
  // the hover of a layer goes with the menu, whatever closes it
  const back = stack[2], byKey = () => page.keyboard.press('Escape');
  for (const [name, close] of [['Esc', byKey], ['fora', async () => { const s = await stageBox(page); await page.mouse.click(s.x + 5, s.y + 5); }], ['item', () => elItem(page, 'Só este nível').press('Enter')], ['varredura', () => page.evaluate(() => { const l = window.__logic; l.mockRoot.replaceChildren(); l.scan(); })]]) {
    if (!(await elMenu(page).count())) await page.mouse.click(at.x, at.y, { button: 'right' });
    await layerOf(page, back).hover();
    await expect.poll(() => live(page, 'hoverId'), name).toBe(back);
    await close();
    await expect(elMenu(page)).toHaveCount(0);
    await expect.poll(() => live(page, 'hoverId'), name).not.toBe(back);
    if (name !== 'Esc') { await set(page, { solo: false }); continue; }
    await expect(stage(page)).toBeFocused();
    expect(await live(page, 'selId')).toBe(stack[0]);
  }
  expect(errors).toEqual([]);
});

// a confirmation can open by itself, after a wait, with the menu on screen
test('Mesa_MenuDireito_AtrasDaConfirmacao', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await openOn(page, await idOf(page, 'main .eg h3'));
  const first = elMenu(page).locator('button').first();
  await expect(first).toBeFocused();
  await expect(elMenu(page)).not.toHaveAttribute('inert');
  await act(page, 'setState', { modal: { stage: 'confirm', log: [], title: 'Reanalisar projeto do 0?', label: 'Reanalisar', text: 'x' } });
  await expect(confirmation(page).getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await expect(elMenu(page)).toHaveAttribute('inert', '');
  // Esc closes the confirmation first, and the focus goes back to the menu
  await page.keyboard.press('Escape');
  await expect(confirmation(page)).toHaveCount(0);
  await expect(first).toBeFocused();
  // and so does its Cancelar, with the mouse
  await act(page, 'setState', { modal: { stage: 'confirm', log: [], title: 'Reanalisar projeto do 0?', label: 'Reanalisar', text: 'x' } });
  await confirmation(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirmation(page)).toHaveCount(0);
  await expect(elMenu(page)).toBeVisible();
  await expect(first).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(elMenu(page)).toHaveCount(0);
  await expect(stage(page)).toBeFocused();
});

// the accepted reload closes the menu: its layers and its element are of the page that left
test('Mesa_MenuDireito_FechaNaRecarga', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  await edit(page, 'main h1', 'color', 'rgb(255, 0, 0)', 'one');
  await openOn(page, await idOf(page, 'main .eg h3'));
  const ask = () => page.evaluate(() => { window.__logic.reloadProject(); });
  await ask();
  await confirmation(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirmation(page)).toHaveCount(0);
  await expect(elMenu(page)).toBeVisible();
  await ask();
  await confirmation(page).getByRole('button', { name: 'Recarregar' }).click();
  await expect.poll(async () => (await live(page, 'changes')).length).toBe(0);
  await expect(elMenu(page)).toHaveCount(0);
  await expect(stage(page)).toBeFocused();
});

test('Mesa_MenuDireito_FicaParaACamada', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const at = await middle(page.locator(`[data-plane="${await idOf(page, 'main .eg h3')}"]`)), stack = await layersAt(page, at.x, at.y);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await layerOf(page, stack[1]).click();
  await expect(elMenu(page)).toBeVisible();
  expect(await live(page, 'selId')).toBe(stack[1]);
  await expect(layerOf(page, stack[1])).toHaveAttribute('aria-checked', 'true');
  await expect(layerOf(page, stack[1])).toBeFocused();
  expect(await layerRows(page).evaluateAll((els) => els.map((e) => e.dataset.nodeId))).toEqual(stack);
  // now it acts on that one
  await elItem(page, 'Selecionar o pai').click();
  expect(await live(page, 'selId')).toBe(stack[1].slice(0, stack[1].lastIndexOf('.')));
  await expect(stage(page)).toBeFocused();
});

const chainOf = (id) => id.split('.').map((_, i, p) => p.slice(0, p.length - i).join('.'));
const layerIds = (page) => layerRows(page).evaluateAll((els) => els.map((e) => e.dataset.nodeId));

test('Mesa_MenuDireito_NaLinha', async ({ page }) => {
  await openTall(page);
  const id = await idOf(page, 'main .eg h3');
  for (const mode of ['Árvore', 'Níveis', 'Regras']) {
    await listMode(page, mode);
    if (mode === 'Níveis') await openBtn(page, id.split('.').length - 1).click();
    const row = part(page, 'left').getByRole('list').locator(`[data-node-id="${id}"]`).first(), name = row.getByRole('button', { name: 'h3' }).first();
    await act(page, 'select', '0');
    await name.click({ button: 'right' });
    await expect(elMenu(page), mode).toBeVisible();
    expect(await live(page, 'selId'), mode).toBe(id);
    expect(await layerIds(page), mode).toEqual(chainOf(id)); // the element up to the root
    await page.keyboard.press('Escape');
    await expect(name, mode).toBeFocused();
    // from the keyboard, beside the row that has the focus
    await act(page, 'select', '0');
    await name.focus();
    await page.keyboard.press('ContextMenu');
    await expect(elMenu(page), mode).toBeVisible();
    expect(await live(page, 'selId'), mode).toBe(id);
    expect(await layerIds(page), mode).toEqual(chainOf(id));
    const r = await row.boundingBox(), m = await elMenu(page).boundingBox();
    expect(m.x, mode).toBeCloseTo(r.x + r.width, 0);
    expect(m.y, mode).toBeCloseTo(Math.min(r.y, page.viewportSize().height - 8 - m.height), 0);
    await page.keyboard.press('Tab');
    await expect(elMenu(page), mode).toHaveCount(0);
    expect(await focusInList(page), mode).toBe(true);
    // an item that acts gives the focus to the stage
    await name.click({ button: 'right' });
    await elItem(page, 'Selecionar o pai').click();
    await expect(stage(page), mode).toBeFocused();
  }
});

test('Mesa_MenuDireito_SelecaoSemPlano', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await act(page, 'isolate', await idOf(page, '.eg'));
  const id = await idOf(page, 'header img');
  await openOn(page, id);
  expect(await layerIds(page)).toEqual(chainOf(id));
  const s = await stageBox(page), m = await elMenu(page).boundingBox();
  expect(m.x).toBeCloseTo(s.x + s.width / 2, 0);
  expect(m.y).toBeCloseTo(Math.min(s.y + s.height / 2, page.viewportSize().height - 8 - m.height), 0);
});

// a right button press, its release and a contextmenu, as Windows sends them at the end of a drag
const rightDrag = (page, id, { x, y }, dx) => page.evaluate(([id, x, y, dx]) => {
  const el = document.querySelector(`[data-plane="${id}"]`), ev = (type, at) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 2, clientX: at, clientY: y }));
  ev('mousedown', x);
  ev('mouseup', x + dx);
  return ev('contextmenu', x + dx);
}, [id, x, y, dx]);

test('Mesa_MenuDireito_NaoAbre', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const s = await stageBox(page), point = { x: s.x + s.width / 2, y: s.y + s.height / 2 }, [id] = await layersAt(page, point.x, point.y);
  // over the page first: the hover it leaves behind is not a target
  await page.mouse.move(point.x, point.y);
  await page.mouse.click(s.x + 5, s.y + 5, { button: 'right' });
  await act(page);
  await expect(elMenu(page)).toHaveCount(0);
  expect(await rightDrag(page, id, point, 10)).toBe(false); // nor the menu of the browser
  await act(page);
  await expect(elMenu(page)).toHaveCount(0);
  await rightDrag(page, id, point, 0);
  await expect(elMenu(page)).toBeVisible();
});

test('Mesa_MenuDireito_ToqueLongo', async ({ page }) => {
  await openMesa(page, FIXTURE);
  await act(page, 'select', await idOf(page, 'main h1'));
  const h3 = await idOf(page, 'main .eg h3'), at = await middle(page.locator(`[data-plane="${h3}"]`)), stack = await layersAt(page, at.x, at.y);
  // a touch sends contextmenu with no button pressed before it
  await page.evaluate(([x, y]) => document.elementFromPoint(x, y).dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'touch', clientX: x, clientY: y })), [at.x, at.y]);
  await expect(elMenu(page)).toBeVisible();
  expect(await live(page, 'selId')).toBe(stack[0]);
  expect(await layerIds(page)).toEqual(stack);
});

test('Mesa_MenuDireito_SolturaForaDoPalco', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const s = await stageBox(page), id = await idOf(page, 'main h1');
  // pressed on the stage and released on the column, where no contextmenu of the stage follows
  await page.evaluate(() => document.querySelector('[data-mesa="stage"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 2, clientX: 700, clientY: 300 })));
  await page.mouse.move(s.x - 60, s.y + 200);
  await page.mouse.down({ button: 'right' });
  await page.mouse.up({ button: 'right' });
  await openOn(page, id); // the key still opens it
  expect(await live(page, 'selId')).toBe(id);
});

test('Mesa_MenuDireito_CabeNaJanela', async ({ page }) => {
  await openMesa(page, FIXTURE);
  for (const size of [page.viewportSize(), { width: 1024, height: 500 }]) {
    await page.setViewportSize(size);
    await act(page);
    await set(page, { zoom: 8 }); // the page covers the whole stage
    await page.waitForTimeout(500);
    const s = await stageBox(page);
    for (const [x, y] of [[s.x + 3, s.y + 3], [s.x + s.width - 3, s.y + 3], [s.x + 3, s.y + s.height - 3], [s.x + s.width - 3, s.y + s.height - 3]]) {
      await page.mouse.click(x, y, { button: 'right' });
      await expect(elMenu(page)).toBeVisible();
      expect(await inWindow(page), `${size.width} ${x} ${y}`).toBe(true);
      await page.keyboard.press('Escape');
    }
  }
  // taller than the window: it scrolls, and the last item is reached
  await page.evaluate(() => new Promise((done) => window.__logic.setMesa({ size: 1.3 }, done)));
  await openOn(page, await idOf(page, 'main .eg h3'));
  expect(await inWindow(page)).toBe(true);
  expect(await elMenu(page).evaluate((e) => [e.scrollHeight > e.clientHeight, e.scrollWidth > e.clientWidth])).toEqual([true, false]);
  await page.keyboard.press('End');
  await expect(elItem(page, 'Copiar seletor')).toBeInViewport({ ratio: 0.95 });
});

test('Mesa_MenuDireito_Acoes', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openTall(page);
  const eg = await idOf(page, '.eg'), h3 = await idOf(page, 'main .eg h3'), depth = eg.split('.').length - 1;
  await choose(page, eg, 'Só este ramo');
  expect(await live(page, 'isoId')).toBe(eg);
  await page.keyboard.press('Escape');
  await choose(page, eg, 'Só este nível');
  expect([await live(page, 'solo'), await live(page, 'active')]).toEqual([true, depth]);
  await set(page, { solo: false });
  await choose(page, eg, 'Selecionar o pai');
  expect(await live(page, 'selId')).toBe(eg.slice(0, eg.lastIndexOf('.')));
  // the rule's selector, or the name of an element without one
  const plain = await page.evaluate(() => window.__logic.state.nodes.find((n) => !n.own && n.depth > 1).id);
  for (const id of [eg, plain]) {
    const want = await page.evaluate((i) => { const n = window.__logic.state.byId[i]; return n.own ? n.src.split('|')[1] : n.name; }, id);
    await choose(page, id, 'Copiar seletor');
    await expect(page.locator('[data-ui="mesa"] [role="status"]')).toHaveText(`Seletor copiado: ${want}`);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(want);
  }
  // no rule, no code; the root has no parent
  await openOn(page, plain);
  await expect(elItem(page, 'Código da regra')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await openOn(page, '0');
  expect(await elItems(page)).not.toContain('Selecionar o pai');
  await page.keyboard.press('Escape');
  // the code opens on the row of the tree, from any list, with a search on and the column collapsed
  await listMode(page, 'Regras');
  await searchBox(page).fill('header');
  await part(page, 'left').getByRole('button', { name: 'Recolher a coluna da página' }).click();
  await set(page, { treeClosed: { [eg]: true } });
  await choose(page, h3, 'Código da regra');
  await expect(searchBox(page)).toHaveValue('');
  await expect(pressedMode(page)).toHaveText('Árvore');
  await expect(rowOf(tree(page), h3)).toBeVisible();
  await expect(codeBox(page)).toHaveCount(1);
  await expect(codeBox(page)).toBeFocused();
  await expect(codeBox(page)).toHaveValue(/\{/);
  await page.keyboard.press('Escape');
  await expect(codeBtn(rowOf(tree(page), h3))).toBeFocused();
});

test('Mesa_MenuDireito_CodigoEmListaLonga', async ({ page }) => {
  await openMesa(page, 'traval');
  const id = await page.evaluate(() => window.__logic.state.nodes.filter((n) => n.own && /\.css\|/.test(n.src)).pop().id);
  await choose(page, id, 'Código da regra');
  await expect(codeBox(page)).toBeFocused();
  await expect(rowOf(tree(page), id)).toBeInViewport();
});

const zOf = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-plane]')].map((e) => [e.dataset.plane, new DOMMatrixReadOnly(getComputedStyle(e).transform).m43])));
const branchBand = (page) => part(page, 'left').getByText(/^A partir de /);

test('Mesa_SepararDaqui_SoORamo', async ({ page }) => {
  await open(page, { spacing: 90, mesa: { depth: 40, camOpen: true } }, MESA);
  const root = await idOf(page, 'main'), deep = await idOf(page, 'main .eg h3'), at = (id) => id.split('.').length - 1, inside = (id) => id === root || id.startsWith(`${root}.`);
  // the branch has the depth, cut at a level, and the rest of the page stays together
  const separated = (step, cut = Infinity) => expect.poll(async () => Object.entries(await zOf(page)).filter(([id, z]) => (inside(id) ? Math.abs(z - (Math.min(at(id), cut) - at(root)) * step) > 0.5 : Math.abs(z) > 8)).map(([id]) => id)).toEqual([]);
  await expect(branchBand(page)).toHaveCount(0);
  await choose(page, root, 'Separar a partir daqui');
  expect(await view(page)).toMatchObject({ flat: true, spacing: 80, yaw: -32, tilt: 30 });
  await separated(80);
  await expect(branchBand(page)).toHaveText('A partir de main');
  await expect(plano(page)).toHaveValue('40');
  const pressed = () => camPanel(page).getByRole('group', { name: 'Ângulo' }).locator('[aria-pressed="true"]').allTextContents();
  expect(await pressed()).toEqual(['3/4']);
  await plano(page).fill('20');
  await separated(40);
  expect((await prefs(page)).depth).toBe(20);
  // the default depth put back by a reset reaches the branch too
  await page.evaluate(() => window.__logic.resetMesa());
  await expect(plano(page)).toHaveValue('62');
  await camButton(page).click();
  await plano(page).fill('20');
  // items by where the element is
  const branchItems = async (id) => { await openOn(page, id); const l = await elItems(page); await page.keyboard.press('Escape'); return l.filter((t) => /Separar|Recolher|Abrir/.test(t)); };
  expect(await branchItems(root)).toEqual(['Separar a página toda']);
  expect(await branchItems(await idOf(page, 'header'))).toEqual(['Separar a partir daqui']);
  const mid = deep.split('.').slice(0, at(root) + 2).join('.');
  expect(await branchItems(mid)).toEqual(['Separar a partir daqui', 'Recolher até aqui']);
  await choose(page, mid, 'Recolher até aqui');
  await separated(40, at(mid));
  for (const id of [mid, deep]) expect(await branchItems(id)).toEqual(['Separar a partir daqui', 'Abrir as camadas daqui']);
  // the cut is of the branch: as deep as it, an element outside only starts another branch
  const out = await idOf(page, 'header img');
  expect([inside(out), at(out) >= at(mid)]).toEqual([false, true]);
  expect(await branchItems(out)).toEqual(['Separar a partir daqui']);
  await choose(page, deep, 'Abrir as camadas daqui');
  await separated(40);
  for (const [name, yaw, tilt] of ANGLES) {
    await camBtn(page, name).click();
    expect(await view(page), name).toMatchObject({ flat: true, spacing: 40, yaw: yaw - 32, tilt });
    expect(await live(page, 'explodeFrom')).toBe(root);
    expect(await pressed()).toEqual([name]);
    expect.soft(await overflow(page), `${name}: px outside the stage`).toBeLessThanOrEqual(0);
  }
  await separated(40);
  // every plane, with the same turn on screen; the focus does not fall with the button
  const turn = () => page.evaluate(() => window.__logic.cam().yawT);
  const was = await turn();
  await part(page, 'left').getByRole('button', { name: 'Página toda' }).click();
  await expect(branchBand(page)).toHaveCount(0);
  await expect(stage(page)).toBeFocused();
  expect(await live(page, 'explodeFrom')).toBe(null);
  expect(await view(page)).toMatchObject({ flat: false, spacing: 40 });
  expect(await turn()).toBe(was);
  await act(page, 'select', '0');
  await expect.poll(async () => Object.entries(await zOf(page)).filter(([id, z]) => Math.abs(z - at(id) * 40) > 0.5)).toEqual([]);
  // from separated planes the turn stays too, and the root of the branch undoes it from the menu
  await choose(page, root, 'Separar a partir daqui');
  expect(await turn()).toBe(was);
  await choose(page, root, 'Separar a página toda');
  expect(await live(page, 'explodeFrom')).toBe(null);
  await choose(page, root, 'Separar a partir daqui');
  await plano(page).fill('0');
  expect(await live(page, 'explodeFrom')).toBe(null);
  expect(await view(page)).toMatchObject(CENTERED);
  await expect(branchBand(page)).toHaveCount(0);
});

test('Mesa_SepararDaqui_CabeNoPalco', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { mesa: { camOpen: true } }, MESA);
  await act(page, 'branchFrom', '0.1');
  for (const depth of [62, 100]) {
    await plano(page).fill(`${depth}`);
    for (const [name] of ANGLES) {
      await camBtn(page, name).click();
      expect(await overflow(page), `${name} at depth ${depth}: px outside the stage`).toBeLessThanOrEqual(0);
    }
  }
});

test('Mesa_SepararDaqui_EnquadraOElemento', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMesa(page, FIXTURE);
  const h3 = await idOf(page, 'main .eg h3'), eg = await idOf(page, '.eg'), plane = (id) => page.locator(`[data-ui="mesa"] [data-plane="${id}"]`);
  await choose(page, await idOf(page, 'main'), 'Separar a partir daqui');
  const start = await view(page);
  const onStage = async (id, name, inside = true) => {
    await page.waitForTimeout(600); // past the transitions
    const s = await stageBox(page), b = await plane(id).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    expect.soft([x > s.x, x < s.x + s.width, y > s.y, y < s.y + s.height], `${name}: center ${Math.round(x)}, ${Math.round(y)}`).toEqual([true, true, true, true]);
    if (inside) expect.soft([b.x >= s.x, b.y >= s.y, b.x + b.width <= s.x + s.width, b.y + b.height <= s.y + s.height], `${name}: ${JSON.stringify(b)}`).toEqual([true, true, true, true]);
    expect(await live(page, 'active'), name).toBe(id.split('.').length - 1);
    await commit(page, { ...start, isoId: null });
    await page.waitForTimeout(600);
  };
  for (const id of [h3, eg]) {
    await choose(page, id, 'Só este ramo');
    expect(await live(page, 'isoId')).toBe(id);
    await onStage(id, `Só este ramo ${id}`);
  }
  await listMode(page, 'Árvore');
  await act(page, 'select', '0');
  await act(page, 'select', h3); // the list scrolls to it
  await nameBtn(rowOf(tree(page), h3)).dblclick();
  expect(await live(page, 'isoId')).toBe(h3);
  await onStage(h3, 'duplo clique na linha');
  const at = await middle(plane(h3)), [front] = await layersAt(page, at.x, at.y);
  await page.mouse.dblclick(at.x, at.y);
  expect(await live(page, 'isoId')).toBe(front);
  await onStage(front, 'duplo clique no plano');
  await act(page, 'select', h3);
  await stage(page).focus();
  await page.keyboard.press('f');
  expect((await view(page)).zoom).toBeGreaterThan(1);
  await onStage(h3, 'Enquadrar');
  // the center key keeps the zoom
  await page.keyboard.press('c');
  expect((await view(page)).zoom).toBe(start.zoom);
  await onStage(h3, 'Centrar');
});

test('Mesa_SepararDaqui_GiraEmVoltaDoEnquadrado', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMesa(page, FIXTURE);
  const h3 = await idOf(page, 'main .eg h3'), root = await idOf(page, 'main'), pivot = async () => (await live(page, 'focus'))?.zb;
  await choose(page, root, 'Separar a partir daqui');
  await choose(page, h3, 'Só este ramo');
  const center = async () => { await page.waitForTimeout(600); return middle(page.locator(`[data-ui="mesa"] [data-plane="${h3}"]`)); };
  const s = await stageBox(page), framed = await view(page), c0 = await center();
  const near = (a, b, px, name) => expect.soft(Math.hypot(a.x - b.x, a.y - b.y), `${name}: ${JSON.stringify([a, b])}`).toBeLessThan(px);
  const onStage = (c, name) => expect.soft([c.x > s.x, c.x < s.x + s.width, c.y > s.y, c.y < s.y + s.height], `${name}: ${JSON.stringify(c)}`).toEqual([true, true, true, true]);
  near(c0, { x: s.x + s.width / 2, y: s.y + s.height / 2 }, 20, 'framed');
  // 20 degrees by the keys, then by the drag
  await stage(page).focus();
  await page.keyboard.press('e');
  await page.keyboard.press('e');
  expect((await view(page)).yaw).toBe(framed.yaw + 20);
  onStage(await center(), 'e, e');
  await commit(page, framed);
  await dragBy(page, { x: s.x + 40, y: s.y + 40 }, 20 / 0.35, 0);
  expect((await view(page)).yaw).toBeCloseTo(framed.yaw + 20, 0);
  onStage(await center(), 'drag');
  // no jump: the wheel over the element, the three pans and another distance of the planes
  await commit(page, framed);
  await page.mouse.move(c0.x, c0.y);
  await page.mouse.wheel(0, 100);
  near(await center(), c0, 10, 'wheel');
  await commit(page, framed);
  await page.keyboard.press('ArrowRight');
  near(await center(), { x: c0.x + 40, y: c0.y }, 10, 'arrow');
  await commit(page, framed);
  await dragBy(page, { x: s.x + 40, y: s.y + 40 }, 30, 0, 'Shift');
  near(await center(), { x: c0.x + 30, y: c0.y }, 10, 'shift + drag');
  await commit(page, framed);
  await dragBy(page, { x: s.x + 40, y: s.y + 40 }, 30, 0, 'Control');
  const moved = await center();
  near(moved, { x: c0.x + 30, y: c0.y }, 20, 'ctrl + drag');
  expect(moved.x).toBeGreaterThan(c0.x + 15);
  await commit(page, framed);
  await plano(page).fill('40');
  near(await center(), c0, 20, 'Plano 40');
  // undone, the branch leaves no depth behind
  expect(await pivot()).toBeGreaterThan(0);
  await part(page, 'left').getByRole('button', { name: 'Página toda' }).click();
  expect(await pivot()).toBeUndefined();
});

test('Mesa_SepararDaqui_AcaoNoRamo_NaoPula', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMesa(page, FIXTURE);
  const [root, subjects, eg, h3, header] = await Promise.all(['main', '.subjects', '.eg', 'main .eg h3', 'header'].map((q) => idOf(page, q)));
  const center = async (id = h3) => { await page.waitForTimeout(600); return middle(page.locator(`[data-ui="mesa"] [data-plane="${id}"]`)); };
  const s = await stageBox(page), gap = (a, b) => Math.round(Math.hypot(a.x - b.x, a.y - b.y));
  const onStage = (c, name) => expect.soft([c.x > s.x, c.x < s.x + s.width, c.y > s.y, c.y < s.y + s.height], `${name}: ${JSON.stringify(c)}`).toEqual([true, true, true, true]);
  const frame = async (from) => { await act(page, 'resetView'); await act(page, 'branchFrom', from); await act(page, 'select', h3); await stage(page).focus(); await page.keyboard.press('f'); return center(); };
  // from the menu, which selects the element it acts on, and with the framed one still selected
  const byMenu = (id, name) => choose(page, id, name);
  for (const [name, go, back] of [
    ['collapse at .eg', () => byMenu(eg, 'Recolher até aqui'), () => byMenu(eg, 'Abrir as camadas daqui')],
    ['collapse at .subjects', () => byMenu(subjects, 'Recolher até aqui'), () => byMenu(h3, 'Abrir as camadas daqui')],
    ['collapse at .subjects, h3 selected', () => act(page, 'collapseHere', subjects), () => byMenu(h3, 'Abrir as camadas daqui')],
    ['branch from .eg', () => byMenu(eg, 'Separar a partir daqui'), () => byMenu(root, 'Separar a partir daqui')],
  ]) {
    const was = await frame(root);
    await go();
    expect.soft(gap(await center(), was), name).toBeLessThan(12);
    await back();
    expect.soft(gap(await center(), was), `${name}, and back`).toBeLessThan(12);
  }
  // isolated, the element acted on has no plane
  const iso = await frame(root);
  await act(page, 'isolate', h3);
  await act(page, 'collapseHere', subjects);
  expect.soft(gap(await center(), iso), 'isolated').toBeLessThan(12);
  await commit(page, { isoId: null });
  // with every plane separated, before the branch and after it
  await act(page, 'resetView');
  await plano(page).fill('62');
  await camBtn(page, '3/4').or(camButton(page)).first().click();
  await camBtn(page, '3/4').click();
  await act(page, 'select', h3);
  await stage(page).focus();
  await page.keyboard.press('f');
  onStage(await center(), 'framed');
  await byMenu(root, 'Separar a partir daqui');
  const inBranch = await center();
  onStage(inBranch, 'branch from the whole page');
  await part(page, 'left').getByRole('button', { name: 'Página toda' }).click();
  onStage(await center(), 'Página toda');
  // with no framed element in play, the selection stays
  await act(page, 'branchFrom', root);
  await camBtn(page, '3/4').click();
  await act(page, 'select', eg);
  const was = await center(eg);
  await act(page, 'branchFrom', eg);
  expect.soft(gap(await center(eg), was), 'selected').toBeLessThan(30);
  // a branch that went away with the page leaves no pivot to the next one
  await frame(root);
  await page.evaluate((q) => { const l = window.__logic; l.mockRoot.querySelector(q).style.display = 'none'; l.scan(); }, 'main');
  await act(page);
  expect(await live(page, 'explodeFrom')).toBe(null);
  await act(page, 'select', header);
  await act(page, 'branchFrom', header);
  expect(await page.evaluate(() => window.__logic.state.focus.zb)).toBe(0);
});

test('Mesa_SepararDaqui_EscERecentrar', async ({ page }) => {
  await open(page, { mesa: { camOpen: true } }, MESA);
  const root = await idOf(page, 'main'), eg = await idOf(page, '.eg'), branch = () => live(page, 'explodeFrom');
  const FIRST = { zoom: 1, panX: 0, panY: 0, focus: null };
  await act(page, 'branchFrom', root);
  // Esc leaves the isolation for the first view of the branch
  await act(page, 'isolate', eg);
  await page.keyboard.press('q');
  await page.keyboard.press('Escape');
  await act(page);
  expect([await live(page, 'isoId'), await branch()]).toEqual([null, root]);
  expect(await view(page)).toMatchObject({ ...FIRST, flat: true, yaw: -32, tilt: 30, spacing: 124 });
  // 0 and Recentrar give back the first view of the whole page, with every plane separated
  for (const [name, go] of [['0', () => page.keyboard.press('0')], ['Recentrar', () => camBtn(page, 'Recentrar').click()]]) {
    await act(page, 'branchFrom', root);
    await go();
    await act(page);
    expect(await branch(), name).toBe(null);
    expect(await view(page), name).toMatchObject({ ...FIRST, flat: false, yaw: 0, tilt: 0, spacing: 124 });
    expect((await stored(page)).camera, name).toMatchObject({ flat: false });
  }
  // with no branch, a flat page stays flat
  await plano(page).fill('0');
  await page.keyboard.press('0');
  expect(await view(page)).toMatchObject(CENTERED);
});

test('Atual_ComRamo_RecentraSemDesfazer', async ({ page }) => {
  await open(page);
  await commit(page, { flat: true });
  await act(page, 'explodeHere', '0.1');
  await commit(page, { yaw: 20, tilt: 10 });
  await page.keyboard.press('0');
  await act(page);
  expect([await live(page, 'explodeFrom'), await live(page, 'flat'), await live(page, 'yaw'), await live(page, 'tilt')]).toEqual(['0.1', true, 0, 0]);
});

test('Mesa_SepararDaqui_FicaNaSessao', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  const root = await idOf(page, 'main'), mid = (await idOf(page, 'main .eg h3')).split('.').slice(0, root.split('.').length + 1).join('.');
  await choose(page, root, 'Separar a partir daqui');
  await choose(page, mid, 'Recolher até aqui');
  const cut = mid.split('.').length - 1;
  expect(await stored(page)).toMatchObject({ explodeFrom: root, collapseAt: cut });
  await openAtualHere(page);
  expect(await state(page)).toMatchObject({ explodeFrom: root, flat: true, yaw: -32, tilt: 30 });
  expect(await live(page, 'collapseAt')).toBe(cut);
  // opening the Light Table keeps it; undone there, it is gone from the session
  await openMesaHere(page);
  expect(await stored(page)).toMatchObject({ explodeFrom: root, collapseAt: cut });
  await plano(page).fill('30');
  await plano(page).fill('0');
  expect((await stored(page)).explodeFrom).toBe(root); // the Plano of the whole page is not a branch action
  await choose(page, root, 'Separar a partir daqui');
  await part(page, 'left').getByRole('button', { name: 'Página toda' }).click();
  expect((await stored(page)).explodeFrom).toBe(null);
});

// what was done in one layout says nothing about the view stored for another
test('Mesa_TrocaDeLayout_DevolveSoOQueNaoMexeuNele', async ({ page }) => {
  await openFolder(page, 'multi-layout');
  await act(page);
  await set(page, { yaw: 30, zoom: 1.4, flat: true, explodeFrom: '0.0', isoId: '0.0' });
  const view = async () => { const { viewLayout, camera, explodeFrom, isoId } = await stored(page); return { viewLayout, camera, explodeFrom, isoId }; };
  const was = await view();
  expect(was).toMatchObject({ viewLayout: 'main', explodeFrom: '0.0', isoId: '0.0' });
  await openMesaHere(page);
  const go = async (id) => {
    await page.evaluate((l) => window.__logic.switchLayout(l), id);
    await page.waitForFunction((l) => window.__logic.curLayoutId() === l && window.__logic.loadedSeq === window.__logic.loadSeq, id);
    await act(page);
  };
  await go('config');
  await act(page, 'branchFrom', '0.0');
  await act(page, 'isolate', '0.0');
  expect(await view()).toMatchObject({ viewLayout: 'config', explodeFrom: '0.0', isoId: '0.0', camera: { yaw: -32, flat: true } });
  await go('main');
  expect(await view()).toEqual(was);
  // and what was done in this one stays, there and back
  await act(page, 'branchFrom', '0');
  const mine = await view();
  expect(mine).toMatchObject({ explodeFrom: '0', isoId: '0.0', camera: { yaw: -32, flat: true } });
  await go('config');
  expect(await view()).toMatchObject({ viewLayout: 'config', explodeFrom: '0.0' });
  await go('main');
  expect(await view()).toEqual(mine);
});

// main was never touched on the Light Table: however the other layout or project is left, its stored view comes back
const LEFT = {
  LayoutQuebrado: async (page) => {
    await page.evaluate(() => window.__logic.switchLayout('broken'));
    await page.waitForFunction(() => window.__logic.state.loadError && !window.__logic.state.project);
  },
  LayoutRemovido_Troca: async (page) => { await dropLayouts(page, 'replay'); await page.evaluate(() => window.__logic.switchLayout('replay')); },
  LayoutRemovido_Recarregar: async (page) => { await dropLayouts(page, 'config'); await page.keyboard.press('r'); },
};
const dropLayouts = async (page, id) => {
  const man = JSON.parse(await page.evaluate(async () => (await (await window.__proj.getFileHandle('layers.json')).getFile()).text()));
  await writeDisk(page, 'layers.json', JSON.stringify({ ...man, layouts: man.layouts.filter((l) => l.id !== id), interactions: [] }));
};
const onLayout = (page, id) => page.waitForFunction((l) => { const g = window.__logic; return !!g.state.project && g.curLayoutId() === l && g.loadedSeq === g.loadSeq && g.state.nodes.length > 1; }, id);
const VIEW = ({ viewLayout, camera, explodeFrom, isoId }) => ({ viewLayout, camera, explodeFrom, isoId });
const seedMain = async (page) => {
  await openFolder(page, 'multi-layout');
  await act(page);
  await set(page, { yaw: 30, zoom: 1.4, flat: true, explodeFrom: '0.0', isoId: '0.0' });
  const was = VIEW(await stored(page));
  expect(was).toMatchObject({ viewLayout: 'main', camera: { yaw: 30, zoom: 1.4 }, explodeFrom: '0.0', isoId: '0.0' });
  await openMesaHere(page);
  return was;
};
for (const [name, leave] of Object.entries(LEFT)) {
  test(`Mesa_VistaGuardada_VoltaDepoisDe${name}`, async ({ page }) => {
    const was = await seedMain(page);
    await page.evaluate(() => window.__logic.switchLayout('config'));
    await onLayout(page, 'config');
    await act(page);
    await act(page, 'branchFrom', '0.0');
    await act(page, 'isolate', '0.0');
    await act(page, 'orbit', 10, 0);
    await leave(page);
    if (name === 'LayoutQuebrado') {
      expect(VIEW(await stored(page))).toEqual(was);
      await page.keyboard.press('r');
    }
    await onLayout(page, 'main');
    await act(page);
    expect(VIEW(await stored(page))).toEqual(was);
  });
}

test('Mesa_VistaGuardada_VoltaDepoisDeOutroProjeto', async ({ page }) => {
  const was = await seedMain(page);
  const project = (name) => page.waitForFunction((n) => { const g = window.__logic; return g.projectId === 'folder:' + n && !!g.state.project && g.state.project.name === (n === 'proj' ? 'Multi layout' : 'Pagina') && g.loadedSeq === g.loadSeq && g.state.nodes.length > 1; }, name);
  await page.evaluate(async (files) => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('outro', { create: true });
    for (const [rel, text] of files) { const w = await (await dir.getFileHandle(rel, { create: true })).createWritable(); await w.write(text); await w.close(); }
    window.__logic.useDir(dir, true);
  }, PAGE);
  await project('outro');
  await act(page);
  await act(page, 'branchFrom', '0.0');
  await page.evaluate(() => window.__logic.useDir(window.__proj, true));
  await project('proj');
  await act(page);
  expect(VIEW(await stored(page))).toEqual(was);
});

// R and another state of the mock keep the marks of the layout; closing the project drops them
test('Mesa_VistaGuardada_RecarregarMantemOQueFoiFeito', async ({ page }) => {
  const was = await seedMain(page);
  await page.keyboard.press('r');
  await act(page);
  await onLayout(page, 'main');
  await act(page);
  expect(VIEW(await stored(page))).toEqual(was);
  await act(page, 'switchState', 'filled');
  await onLayout(page, 'main');
  await act(page);
  expect(await page.evaluate(() => window.__logic.state.project.stateName)).toBe('filled');
  expect(VIEW(await stored(page))).toEqual(was);
  await act(page, 'orbit', 10, 0);
  await page.keyboard.press('r');
  await act(page);
  await onLayout(page, 'main');
  await act(page);
  expect(VIEW(await stored(page))).toMatchObject({ camera: { yaw: 10, zoom: 1 }, explodeFrom: '0.0', isoId: '0.0' });
  await act(page, 'closeProject');
  await page.evaluate(() => window.__logic.useDir(window.__proj, true));
  await onLayout(page, 'main');
  await act(page);
  expect(VIEW(await stored(page))).toEqual(was);
});

test('Mesa_Teclas_Proprias', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const id = await idOf(page, 'main .eg h3'), up = id.slice(0, id.lastIndexOf('.')), selId = () => live(page, 'selId');
  await act(page, 'select', id);
  await stage(page).focus();
  await page.keyboard.press('/');
  await expect(searchBox(page)).toBeFocused();
  await expect(searchBox(page)).toHaveValue('');
  // a field in use writes its own keys
  await page.keyboard.press('/');
  await expect(searchBox(page)).toHaveValue('/');
  await page.keyboard.press('Shift+Enter');
  expect(await selId()).toBe(id);
  await searchBox(page).fill('');
  await stage(page).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Control+Shift+Enter');
  expect(await selId()).toBe(id);
  await page.keyboard.press('Shift+Enter');
  expect(await selId()).toBe(up);
  // on a button it only presses the button
  await soloBtn(page, 2).focus();
  await page.keyboard.press('Shift+Enter');
  expect([await live(page, 'solo'), await live(page, 'active'), await selId()]).toEqual([true, 2, up]);
  await set(page, { solo: false });
  // with a menu or a dialog open, none acts
  await openOn(page, up);
  await page.keyboard.press('/');
  await expect(searchBox(page)).not.toBeFocused();
  await expect(elMenu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await projectButton(page).click();
  await page.keyboard.press('/');
  await expect(searchBox(page)).not.toBeFocused();
  await page.keyboard.press('Escape');
  await openAppearance(page);
  await page.evaluate(() => document.activeElement.blur());
  for (const key of ['/', 'Shift+Enter']) await page.keyboard.press(key);
  expect(await selId()).toBe(up);
  await expect(searchBox(page)).not.toBeFocused();
  await page.keyboard.press('Escape');
  // collapsed, the column opens; with no room for it, nothing happens
  await part(page, 'left').getByRole('button', { name: 'Recolher a coluna da página' }).click();
  await stage(page).focus();
  await page.keyboard.press('/');
  await expect(searchBox(page)).toBeFocused();
  await page.setViewportSize({ width: 420, height: 700 });
  await expect(searchBox(page)).toHaveCount(0);
  await stage(page).focus();
  const kept = await prefs(page);
  await page.keyboard.press('/');
  await act(page);
  expect(await prefs(page)).toEqual(kept);
  await expect(stage(page)).toBeFocused();
});

test('Atual_TeclasDaMesa_NadaFazem', async ({ page }) => {
  await open(page);
  const id = await idOf(page, 'main h1');
  await act(page, 'select', id);
  await page.evaluate(() => {
    document.activeElement.blur();
    window.__keys = [];
    window.addEventListener('keydown', (e) => window.__keys.push(e.defaultPrevented));
  });
  for (const key of ['/', 'Shift+Enter']) await page.keyboard.press(key);
  expect(await live(page, 'selId')).toBe(id);
  expect(await page.evaluate(() => [window.__keys.filter(Boolean).length, document.activeElement === document.body])).toEqual([0, true]);
});

// S12.4c Task 6: hide what covers an element.
const notice = (page) => part(page, 'bar').getByRole('status');
const showAll = (page) => notice(page).getByRole('button', { name: 'Mostrar tudo' });
const within = (id) => (other) => other === id || other.startsWith(`${id}.`);
const drawn = (page) => page.locator('[data-ui="mesa"] [data-plane]').evaluateAll((els) => els.map((e) => e.dataset.plane));
const drawnIn = async (page, id) => (await drawn(page)).filter(within(id));
const parentOf = (id) => id.slice(0, id.lastIndexOf('.'));
const onBody = (page) => page.evaluate(() => document.activeElement === document.body);
// the H key on the selection, from the stage
const pressH = async (page, id) => {
  if (id) await act(page, 'select', id);
  await stage(page).focus();
  await page.keyboard.press('h');
  await act(page);
};
const showButton = (page, id) => rowOf(tree(page), id).getByRole('button', { name: /^Mostrar / });
const still = async (locator) => {
  let last = '', box;
  await expect.poll(async () => { box = await locator.boundingBox(); const now = JSON.stringify(box), same = now === last; last = now; return same; }, { intervals: [500] }).toBe(true);
  return box;
};

test('Mesa_Esconder_TiraORamoDoPalco', async ({ page }) => {
  const errors = watchErrors(page);
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  const eg = await idOf(page, '.eg'), h3 = await idOf(page, 'main .eg h3');
  const project = () => page.evaluate(() => [window.__logic.mockRoot.innerHTML, window.__logic.state.changes.length]);
  const session = async () => { const { selId, ...rest } = await stored(page); return rest; };
  const at = await middle(page.locator(`[data-plane="${h3}"]`));
  const below = (await layersAt(page, at.x, at.y)).find((id) => !within(eg)(id));
  const was = { project: await project(), session: await session(), view: await view(page) };
  const unchanged = async () => {
    expect(await project()).toEqual(was.project);
    expect(await session()).toEqual(was.session);
    expect(await view(page)).toEqual(was.view);
  };
  // from the menu
  expect((await drawnIn(page, eg)).length).toBeGreaterThan(1);
  await choose(page, eg, 'Esconder');
  expect(await drawnIn(page, eg)).toEqual([]);
  expect(await live(page, 'selId')).toBe(parentOf(eg));
  expect((await stored(page)).selId).toBe(parentOf(eg));
  await expect(stage(page)).toBeFocused();
  await unchanged();
  // what was under it takes the click at the same point
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => live(page, 'selId')).toBe(below);
  // from the H key, with the pivot where it was
  await act(page, 'showAll');
  await act(page, 'select', eg);
  const active = await live(page, 'active');
  await pressH(page);
  expect(await drawnIn(page, eg)).toEqual([]);
  expect([await live(page, 'selId'), await live(page, 'active')]).toEqual([parentOf(eg), active]);
  await unchanged();
  // a held key hides only once
  await act(page, 'showAll');
  await act(page, 'select', h3);
  await stage(page).focus();
  await page.keyboard.down('h');
  await page.keyboard.down('h');
  await page.keyboard.up('h');
  await act(page);
  expect([await drawnIn(page, h3), (await drawnIn(page, eg)).length > 0]).toEqual([[], true]);
  // Shift or Caps Lock do not change the letter, as with every other letter key
  await page.keyboard.press('H');
  await expect.poll(() => drawnIn(page, eg)).toEqual([]);
  // with the planes separated, a plane that stays does not move
  await act(page, 'showAll');
  await plano(page).fill('40');
  await act(page, 'select', eg);
  const header = page.locator(`[data-plane="${await idOf(page, 'header')}"]`), box = await still(header);
  await pressH(page);
  expect(await still(header)).toEqual(box);
  // with solo on, the level stays in view
  await act(page, 'showAll');
  await act(page, 'select', h3);
  const depth = h3.split('.').length - 1;
  await set(page, { solo: true, active: depth });
  await pressH(page);
  expect([await live(page, 'solo'), await live(page, 'active')]).toEqual([true, depth]);
  const ops = await planeOps(page);
  expect(ops.filter((p) => p.d === depth).length).toBeGreaterThan(0);
  expect(ops.filter((p) => (p.d === depth) !== p.op > 0.13)).toEqual([]); // 0.13: the level dims the rest
  expect(errors).toEqual([]);
});

test('Mesa_Esconder_MarcaEMostra', async ({ page }) => {
  await openTall(page);
  await listMode(page, 'Árvore');
  const eg = await idOf(page, '.eg'), mth = await idOf(page, '.mth'), h3 = await idOf(page, 'main .eg h3');
  const name = (id) => page.evaluate((i) => window.__logic.state.byId[i].name, id);
  await expect(notice(page)).toHaveCount(0);
  await pressH(page, h3);
  await expect(notice(page)).toContainText('1 elemento escondido');
  expect(await onBody(page)).toBe(false);
  // the parent takes in what was hidden inside it
  await pressH(page, eg);
  await expect(notice(page)).toContainText('1 elemento escondido');
  await expect(showButton(page, h3)).toHaveCount(0);
  await pressH(page, mth);
  await expect(notice(page)).toContainText('2 elementos escondidos');
  // the row of what was hidden: the button, its room in the indent, the faded sample and the name in sub
  await expect(showButton(page, eg)).toHaveAccessibleName(`Mostrar ${await name(eg)}`);
  await expect(rowOf(tree(page), eg)).toHaveAttribute('style', /100% - 164px/);
  await expect(rowOf(tree(page), h3)).toHaveAttribute('style', /100% - 138px/);
  const look = (row) => row.evaluate((r) => {
    const b = r.querySelector('[data-name]') || r.querySelector('button'), swatch = r.querySelector('[data-swatch]'), probe = document.createElement('i');
    probe.style.color = 'var(--fg3)';
    r.append(probe);
    const sub = getComputedStyle(probe).color;
    probe.remove();
    return { sub: getComputedStyle(b).color === sub, swatch: swatch && swatch.style.opacity };
  });
  for (const id of [eg, h3]) expect(await look(rowOf(tree(page), id)), id).toEqual({ sub: true, swatch: '0.6' });
  expect((await look(rowOf(tree(page), parentOf(eg)))).sub).toBe(false);
  // the button brings back only its element; twice in a row, it does not isolate it
  await showButton(page, eg).dblclick();
  await act(page);
  expect(await live(page, 'isoId')).toBe(null);
  await expect(notice(page)).toContainText('1 elemento escondido');
  expect([(await drawnIn(page, eg)).length > 1, await drawnIn(page, mth)]).toEqual([true, []]);
  await expect(nameBtn(rowOf(tree(page), eg))).toBeFocused();
  // with the button focused, H on its element takes the button away
  await act(page, 'select', mth);
  await showButton(page, mth).focus();
  await page.keyboard.press('h');
  await expect(notice(page)).toHaveCount(0);
  expect(await onBody(page)).toBe(false);
  // H can empty the notice under the focus, which then goes to the stage; Esc does not empty it
  await pressH(page, mth);
  await showAll(page).focus();
  await page.keyboard.press('Escape');
  await expect(notice(page)).toBeVisible();
  await act(page, 'select', mth);
  await page.keyboard.press('h');
  await expect(notice(page)).toHaveCount(0);
  await expect(stage(page)).toBeFocused();
  // the other two lists have the mark, and no button
  await pressH(page, h3);
  await listMode(page, 'Níveis');
  await openBtn(page, h3.split('.').length - 1).click();
  const inLevels = levels(page).locator(`[data-node-id="${h3}"]`);
  await act(page, 'select', '0');
  expect((await look(inLevels)).sub).toBe(true);
  await expect(inLevels.getByRole('button')).toHaveCount(1);
  await listMode(page, 'Regras');
  await searchBox(page).fill('h3');
  const use = rules(page).locator(`[data-node-id="${h3}"][data-rule]`).first();
  expect((await look(use)).sub).toBe(true);
  await expect(use.getByRole('button')).toHaveCount(1);
  await searchBox(page).fill('');
  // the notice stays with the column collapsed, and brings everything back
  await listMode(page, 'Árvore');
  await pressH(page, mth);
  await part(page, 'left').getByRole('button', { name: 'Recolher a coluna da página' }).click();
  await expect(notice(page)).toContainText('2 elementos escondidos');
  await showAll(page).click();
  await expect(notice(page)).toHaveCount(0);
  await expect(stage(page)).toBeFocused();
  expect((await drawnIn(page, eg)).length).toBeGreaterThan(1);
  // a double click on it neither moves the camera nor reaches what is under it
  await pressH(page, mth);
  await act(page, 'orbit', 20, 10);
  const was = [await view(page), await live(page, 'selId')];
  await showAll(page).dblclick();
  await act(page);
  await expect(notice(page)).toHaveCount(0);
  expect([await view(page), await live(page, 'selId')]).toEqual(was);
  // from the menu, the focus goes to the stage
  await choose(page, mth, 'Esconder');
  await expect(stage(page)).toBeFocused();
  await choose(page, mth, 'Mostrar');
  await expect(stage(page)).toBeFocused();
  await expect(notice(page)).toHaveCount(0);
});

test('Mesa_Esconder_SelecaoEIsolamento', async ({ page }) => {
  await openTall(page);
  await listMode(page, 'Árvore');
  const main = await idOf(page, 'main'), eg = await idOf(page, '.eg'), h3 = await idOf(page, 'main .eg h3');
  // hiding what holds the selection takes it to the first element in view above
  await act(page, 'select', h3);
  await act(page, 'hideEl', eg);
  expect(await live(page, 'selId')).toBe(parentOf(eg));
  await act(page, 'showAll');
  // the root of the isolation ends it, and so does what holds it, with the camera where it was
  for (const root of [eg, h3]) {
    await act(page, 'isolate', root);
    await act(page, 'select', eg);
    const was = await view(page);
    await pressH(page);
    expect([await live(page, 'isoId'), await live(page, 'selId')], root).toEqual([null, parentOf(eg)]);
    expect(await view(page), root).toEqual(was);
    await act(page, 'showAll');
    await act(page, 'resetView');
  }
  // the root of the page cannot be hidden
  await openOn(page, '0');
  expect((await elItems(page)).filter((t) => /Esconder|Mostrar/.test(t))).toEqual([]);
  await page.keyboard.press('Escape');
  await pressH(page, '0');
  await expect(notice(page)).toHaveCount(0);
  // selecting from the tree does not show; H then does
  await pressH(page, eg);
  await nameBtn(rowOf(tree(page), h3)).click();
  expect(await live(page, 'selId')).toBe(h3);
  expect(await drawnIn(page, eg)).toEqual([]);
  await pressH(page);
  expect((await drawnIn(page, eg)).length).toBeGreaterThan(1);
  await expect(notice(page)).toHaveCount(0);
  // a double click on the row shows and isolates
  await pressH(page, eg);
  await nameBtn(rowOf(tree(page), h3)).dblclick();
  await expect.poll(() => live(page, 'isoId')).toBe(h3);
  expect(await drawn(page)).toContain(h3);
  await expect(notice(page)).toHaveCount(0);
  await act(page, 'isoOff');
  // inside a separated branch nothing else changes; its root, or what holds it, goes back to the flat page
  for (const [root, hidden] of [[eg, eg], [eg, main]]) {
    await act(page, 'branchFrom', root);
    await pressH(page, h3);
    expect(await live(page, 'explodeFrom'), hidden).toBe(root);
    await pressH(page, hidden);
    expect(await live(page, 'explodeFrom'), hidden).toBe(null);
    expect(await view(page), hidden).toMatchObject(CENTERED);
    await expect(branchBand(page)).toHaveCount(0);
    await act(page, 'showAll');
  }
});

test('Mesa_Esconder_SegueOElemento', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const old = await idOf(page, '.cs');
  await pressH(page, old);
  await page.evaluate(() => { const l = window.__logic; l.mockRoot.querySelector('.mth').remove(); l.scan(); });
  await act(page);
  const now = await idOf(page, '.cs');
  expect(now).not.toBe(old);
  expect(await drawnIn(page, now)).toEqual([]);
  expect((await drawnIn(page, old)).length).toBeGreaterThan(1);
  await expect(notice(page)).toContainText('1 elemento escondido');
  // gone from the page, it is no longer counted
  await page.evaluate(() => { const l = window.__logic; l.mockRoot.querySelector('.cs').remove(); l.scan(); });
  await expect(notice(page)).toHaveCount(0);
});

test('Mesa_Esconder_NaoFica', async ({ page }) => {
  await openFolder(page, 'multi-layout');
  await openMesaHere(page);
  const id = '0.0';
  const hidden = async () => {
    await pressH(page, id);
    expect(await drawn(page)).not.toContain(id);
    await expect(notice(page)).toBeVisible();
  };
  const back = async (layout) => {
    await onLayout(page, layout);
    await expect.poll(() => drawn(page), layout).toContain(id);
    await expect(notice(page)).toHaveCount(0);
    await act(page);
  };
  await hidden();
  await act(page, 'switchLayout', 'config');
  await back('config');
  await act(page, 'switchLayout', 'main');
  await back('main');
  await hidden();
  await showAll(page).focus(); // R empties the notice under the focus
  await page.keyboard.press('r');
  await back('main');
  await expect(stage(page)).toBeFocused();
  await hidden();
  await act(page, 'closeProject');
  await page.evaluate(() => window.__logic.useDir(window.__proj, true));
  await back('main');
  await hidden();
  await page.reload();
  await reopen(page);
  await back('main');
  // a change of layout that is cancelled keeps it
  expect(await edit(page, '.title', 'color', 'rgb(1, 2, 3)', 'one')).toHaveLength(1);
  await page.evaluate(() => { window.__logic.pendingReady = false; }); // nothing can be stored
  await hidden();
  const tab = page.locator('[data-ui="mesa"] header nav button', { hasText: 'Config' });
  await tab.click();
  await confirmation(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirmation(page)).toHaveCount(0);
  expect(await drawn(page)).not.toContain(id);
  await expect(notice(page)).toBeVisible();
  await tab.click();
  await confirmation(page).getByRole('button', { name: 'Trocar' }).click();
  await back('config');
});

test('Mesa_Esconder_ForaDasOutrasLeituras', async ({ page }) => {
  await openTall(page);
  const eg = await idOf(page, '.eg'), h3 = await idOf(page, 'main .eg h3'), depth = eg.split('.').length - 1;
  const at = await middle(page.locator(`[data-plane="${h3}"]`)), total = await page.evaluate((d) => window.__logic.state.nodes.filter((n) => n.depth === d).length, depth);
  await pressH(page, eg);
  // not among the layers under the cursor
  expect((await layersAt(page, at.x, at.y)).filter(within(eg))).toEqual([]);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  expect((await layerIds(page)).filter(within(eg))).toEqual([]);
  await page.keyboard.press('Escape');
  // not in the frame of its level, while the list still counts it
  await openBtn(page, depth).hover();
  await expect(stage(page).getByText(`L${depth}  ·  ${total - 1} elemento(s)`)).toBeVisible();
  await expect(openBtn(page, depth)).toContainText(String(total));
  // the search finds it, with its mark
  await listMode(page, 'Árvore');
  await searchBox(page).fill('engineering');
  await expect(rowOf(tree(page), h3)).toBeVisible();
  await expect(rowOf(tree(page), h3).locator('[data-swatch]')).toHaveAttribute('style', /opacity:\s*0\.6/);
  // the menu of its row, or of one inside it, shows it
  for (const id of [eg, h3]) {
    await searchBox(page).fill('');
    await nameBtn(rowOf(tree(page), id)).click({ button: 'right' });
    expect((await elItems(page)).filter((t) => /Esconder|Mostrar/.test(t)), id).toEqual(['Mostrar']);
    await expect(elItem(page, 'Mostrar')).toHaveText('MostrarH');
    await elItem(page, 'Mostrar').click();
    expect((await drawnIn(page, eg)).length, id).toBeGreaterThan(1);
    await expect(notice(page)).toHaveCount(0);
    await pressH(page, eg);
  }
});

// ids are positions: without the first of the sibling cards, the hidden `.cs` takes the id `.mth` had
const shiftToHidden = async (page, then) => {
  await openMesa(page, FIXTURE);
  const mth = await idOf(page, '.mth');
  await pressH(page, await idOf(page, '.cs'));
  await act(page, then, mth);
  const was = await view(page);
  await page.evaluate(() => { const l = window.__logic; l.mockRoot.querySelector('.eg').remove(); l.scan(); });
  await act(page);
  expect(await idOf(page, '.cs')).toBe(mth);
  return was;
};

test('Mesa_Esconder_IsolamentoEmIdDeslocado_Sai', async ({ page }) => {
  const was = await shiftToHidden(page, 'isolate');
  expect(await live(page, 'isoId')).toBe(null);
  expect((await drawn(page)).length).toBeGreaterThan(50);
  expect(await view(page)).toEqual(was);
});

test('Mesa_Esconder_RamoEmIdDeslocado_VoltaAPlana', async ({ page }) => {
  await shiftToHidden(page, 'branchFrom');
  expect(await live(page, 'explodeFrom')).toBe(null);
  expect(await view(page)).toMatchObject(CENTERED);
  await expect(branchBand(page)).toHaveCount(0);
});

test('Mesa_Esconder_SepararDaqui_MostraAntes', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const eg = await idOf(page, '.eg'), h3 = await idOf(page, 'main .eg h3');
  // on what is hidden, and on what is inside it
  for (const id of [eg, h3]) {
    await pressH(page, eg);
    await choose(page, id, 'Separar a partir daqui');
    expect(await live(page, 'explodeFrom'), id).toBe(id);
    expect(await drawn(page), id).toContain(id);
    await expect(notice(page)).toHaveCount(0);
    await act(page, 'branchClear');
  }
});

test('Mesa_Esconder_AvisoDeArquivo_NaoCobre', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  await pressH(page, await idOf(page, '.eg'));
  await set(page, { stale: ['style.css'] });
  const banner = page.locator('[data-ui="mesa"] [role="status"]', { hasText: 'mudaram no disco' });
  // the point in the middle of each button reaches it
  const covered = () => page.evaluate(() => [...document.querySelectorAll('[data-ui="mesa"] [role="status"] button')].filter((el) => {
    const b = el.getBoundingClientRect();
    return !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
  }).map((el) => el.getAttribute('aria-label') || el.textContent));
  for (const width of [390, 640, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 760 });
    await expect(banner).toBeVisible();
    await expect(showAll(page)).toBeVisible();
    expect(await page.locator('[data-ui="mesa"] [role="status"] button').count()).toBe(3);
    await expect.poll(covered, `${width}`).toEqual([]);
  }
  await showAll(page).click();
  await expect(notice(page)).toHaveCount(0);
  await expect(banner).toBeVisible();
});

// the middle of what is in view of a branch of the page, in x
const centreOf = (page, root) => page.evaluate((r) => {
  const s = window.__logic.state, set = s.nodes.filter((m) => (m.id === r || m.id.startsWith(`${r}.`)) && !(s.hidden && s.hidden.all.has(m.id)));
  return (Math.min(...set.map((m) => m.x)) + Math.max(...set.map((m) => m.x + m.w))) / 2;
}, root);

test('Mesa_Esconder_Enquadrar_SoOQueSeVe', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const eg = await idOf(page, '.eg'), right = await idOf(page, '.right'), parent = parentOf(right);
  await set(page, { mesa: { ...(await prefs(page)), camOpen: true } });
  // f, c and the camera button do nothing on a hidden element
  await pressH(page, eg);
  await act(page, 'select', eg);
  await act(page, 'orbit', 10, 10);
  const still_ = await view(page);
  await stage(page).focus();
  for (const key of ['f', 'c']) {
    await page.keyboard.press(key);
    await act(page);
    expect(await view(page), key).toEqual(still_);
  }
  await camBtn(page, 'Enquadrar a seleção').click();
  await act(page);
  expect(await view(page)).toEqual(still_);
  await act(page, 'showAll');
  // what is hidden inside does not count, flat or with a separated branch
  const all = await centreOf(page, parent);
  await pressH(page, right);
  const seen = await centreOf(page, parent);
  expect(Math.abs(seen - all)).toBeGreaterThan(20);
  for (const separated of [false, true]) {
    if (separated) await act(page, 'branchFrom', parent);
    for (const key of ['f', 'c']) {
      await act(page, 'select', parent);
      await stage(page).focus();
      await page.keyboard.press(key);
      await act(page);
      expect((await live(page, 'focus')).x, `${key} ${separated}`).toBeCloseTo(seen, 3);
    }
  }
});

test('Mesa_Esconder_DuploCliqueNoMenu_NaoIsola', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const eg = await idOf(page, '.eg'), mth = await idOf(page, '.mth');
  // every item of the menu closes it with the first click
  for (const [id, name] of [[eg, 'Esconder'], [mth, 'Só este nível']]) {
    await openOn(page, id);
    const was = await view(page);
    await elItem(page, name).dblclick();
    await act(page);
    expect([await live(page, 'isoId'), await view(page)], name).toEqual([null, was]);
    expect(await live(page, 'selId'), name).toBe(id === eg ? parentOf(eg) : mth);
  }
  expect(await drawnIn(page, eg)).toEqual([]);
  expect(await live(page, 'solo')).toBe(true);
});

test('Mesa_Esconder_OutroEstadoECargaQueFalha_MostraTudo', async ({ page }) => {
  await openFolder(page, 'multi-layout');
  await openMesaHere(page);
  const id = '0.0';
  const shown = async () => {
    await onLayout(page, 'main');
    await expect.poll(() => drawn(page)).toContain(id);
    await expect(notice(page)).toHaveCount(0);
    expect(await live(page, 'hidden')).toBe(null);
    await act(page);
  };
  await pressH(page, id);
  await expect(notice(page)).toBeVisible();
  await act(page, 'switchState', 'filled');
  await page.waitForFunction(() => window.__logic.state.project.stateName === 'filled');
  await shown();
  await pressH(page, id);
  await expect(notice(page)).toBeVisible();
  await page.evaluate(() => window.__logic.switchLayout('broken'));
  await page.waitForFunction(() => window.__logic.state.loadError && !window.__logic.state.project);
  expect(await live(page, 'hidden')).toBe(null);
  await page.keyboard.press('r');
  await shown();
});

// S12.4c Task 7: the page skeleton.
const bonesButton = (page) => part(page, 'bar').getByRole('button', { name: 'Esqueleto', exact: true });
const bonesPanel = (page) => part(page, 'left').getByRole('region', { name: 'Esqueleto da página' });
const bonesOption = (page, name) => bonesPanel(page).getByRole('checkbox', { name, exact: true });
const bonesLevel = (page) => bonesPanel(page).getByRole('slider', { name: 'Intensidade do esqueleto' });
const bone = (page, id) => page.locator(`[data-bone="${id}"]`);
const boneName = (page, id) => page.locator(`[data-bone-name="${id}"]`);
const idsOf = (page, attr) => page.locator(`[data-ui="mesa"] [${attr}]`).evaluateAll((els, a) => els.map((e) => e.getAttribute(a)), attr);
const dashed = (page) => page.locator('[data-bone]').evaluateAll((els) => els.filter((e) => getComputedStyle(e).outlineStyle === 'dashed').map((e) => e.dataset.bone));
const bonesOn = async (page) => { await bonesButton(page).click(); await expect(bonesPanel(page)).toBeVisible(); await act(page); };

test('Mesa_Esqueleto_NenhumaCaixaSemNome', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  for (const fixture of [FIXTURE, 'traval', 'vcard-portfolio']) {
    await openMesa(page, fixture);
    expect(await idsOf(page, 'data-bone'), fixture).toEqual([]);
    await bonesOn(page);
    const planes = await idsOf(page, 'data-plane');
    expect(planes.length, fixture).toBeGreaterThan(50);
    expect(await idsOf(page, 'data-bone'), fixture).toEqual(planes);
    const roles = await page.evaluate(() => [...window.__logic.rolesOf()]);
    expect(roles.map(([id]) => id), fixture).toEqual(await page.evaluate(() => window.__logic.state.nodes.map((n) => n.id)));
    expect(roles.filter(([, role]) => !role || /caixa$/.test(role)), fixture).toEqual([]);
    const [only, all] = (await bonesPanel(page).getByText(/^Tracejado só agrupa, contínuo tem estilo próprio\. Nesta página, \d+ de \d+ só agrupam\.$/).textContent()).match(/\d+/g).map(Number);
    expect([only, all], fixture).toEqual([(await dashed(page)).length + (await groupsOnly(page, '0')), planes.length]);
  }
  expect(errors).toEqual([]);
});
// 1 when the selection, whose outline is always continuous, only groups others
const groupsOnly = (page, id) => page.evaluate((i) => (window.__logic.groupsOf().has(i) ? 1 : 0), id);

test('Mesa_Esqueleto_Intensidade', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const eg = await idOf(page, '.eg'), opacity = (attr) => page.locator(`[${attr}="${eg}"]`).evaluate((e) => +getComputedStyle(e).opacity);
  const was = await view(page), before = await page.evaluate(() => { const l = window.__logic; l.writeConfig(); return [localStorage.getItem('layers/v1/session'), l.camMoved, l.isoMoved, l.branchMoved]; });
  const on = async (yes, how) => {
    await expect(bonesButton(page), how).toHaveAttribute('aria-pressed', String(yes));
    await expect(bonesPanel(page), how).toHaveCount(yes ? 1 : 0);
    await expect.poll(async () => (await idsOf(page, 'data-bone')).length > 0, how).toBe(yes);
    expect(await onBody(page), how).toBe(false);
  };
  await expect(bonesButton(page)).toHaveAttribute('aria-pressed', 'false');
  // the button, the key and the menu item, each one both ways
  await bonesButton(page).click();
  await on(true, 'button');
  await bonesButton(page).click();
  await on(false, 'button');
  await stage(page).focus();
  await page.keyboard.press('k');
  await on(true, 'key');
  await page.keyboard.press('K');
  await on(false, 'key');
  await page.keyboard.down('k');
  await page.keyboard.down('k'); // held: only once
  await page.keyboard.up('k');
  await on(true, 'held key');
  await choose(page, '0', 'Sair do esqueleto');
  await on(false, 'menu');
  await openOn(page, '0');
  await expect(elItem(page, 'Ver no esqueleto')).toHaveText('Ver no esqueletoK');
  await elItem(page, 'Ver no esqueleto').click();
  await on(true, 'menu');
  expect(await view(page)).toEqual(was);
  expect(await page.evaluate(() => { const l = window.__logic; l.writeConfig(); return [localStorage.getItem('layers/v1/session'), l.camMoved, l.isoMoved, l.branchMoved]; })).toEqual(before);
  // how much of the page and of the outlines each end shows
  for (const [level, plane, outline] of [['0', 1, 0.25], ['100', 0.04, 1]]) {
    await bonesLevel(page).fill(level);
    await expect.poll(() => opacity('data-plane'), level).toBeCloseTo(plane, 3);
    await expect.poll(() => opacity('data-bone'), level).toBeCloseTo(outline, 3);
    expect((await prefs(page)).bones).toBe(+level);
  }
  await bonesLevel(page).fill('40');
  await bonesOption(page, 'Espaço livre dentro da seleção').uncheck();
  // the strength and the options stay, the skeleton itself does not
  await page.evaluate(() => window.__logic.writeConfig());
  await page.reload();
  await reopen(page);
  await expect(bonesButton(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await idsOf(page, 'data-bone')).toEqual([]);
  await bonesOn(page);
  await expect(bonesLevel(page)).toHaveValue('40');
  await expect(bonesOption(page, 'Espaço livre dentro da seleção')).not.toBeChecked();
  // with the column closed only the button stays
  await part(page, 'left').getByRole('button', { name: 'Recolher a coluna da página' }).click();
  await expect(bonesPanel(page)).toHaveCount(0);
  await expect(bonesButton(page)).toHaveAttribute('aria-pressed', 'true');
});

test('Mesa_Esqueleto_NomesEspacoEGrupos', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMesa(page, FIXTURE);
  const subjects = await idOf(page, '.subjects'), eg = await idOf(page, '.eg');
  await act(page, 'select', subjects);
  await bonesOn(page);
  await bonesLevel(page).fill('0');
  // names: on the level of the selection and on its children, in the color of the level
  const names = await page.evaluate(() => [...document.querySelectorAll('[data-bone-name]')].map((e) => {
    const l = window.__logic, n = l.state.byId[e.dataset.boneName], c = getComputedStyle(e), of = l.state.byId[l.state.selId], rgb = (v) => '#' + v.match(/\d+/g).slice(0, 3).map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase();
    let opacity = 1;
    for (let p = e; p; p = p.parentElement) opacity *= +getComputedStyle(p).opacity;
    const a = e.getBoundingClientRect(), b = document.querySelector(`[data-plane="${n.id}"]`).getBoundingClientRect(), bg = rgb(c.backgroundColor), fg = rgb(c.color);
    return { id: n.id, text: e.textContent, role: l.rolesOf().get(n.id), near: n.depth === of.depth || n.parent === of.id, opacity, bg, fg, level: LayersCore.rampColor('Espectro', n.depth, l.state.maxDepth), ink: LayersCore.inkOn(bg), ratio: LayersCore.contrast(bg, fg),
      hidden: e.getAttribute('aria-hidden'), fits: a.left >= b.left - 1 && a.top >= b.top - 1 && a.right <= b.right + 1 && a.bottom <= b.bottom + 1, size: Math.round(a.height) };
  }));
  expect(names.map((n) => n.id)).toEqual(expect.arrayContaining([eg, await idOf(page, '.announcements')]));
  expect(names.map((n) => n.id)).not.toContain(subjects); // its own label is there
  for (const n of names) {
    expect(n, n.id).toMatchObject({ text: n.role, near: true, opacity: 1, bg: n.level, fg: n.ink, hidden: 'true', fits: true });
    expect(n.ratio, n.id).toBeGreaterThanOrEqual(4.5);
  }
  // the names keep their size on the screen
  const size = names.find((n) => n.id === eg).size;
  await act(page, 'zoomBy', 2);
  await expect.poll(async () => Math.abs((await boneName(page, eg).boundingBox()).height - size)).toBeLessThanOrEqual(2);
  await act(page, 'zoomBy', 0.5);
  // they come after every plane and outline
  expect(await page.evaluate(() => { const all = [...document.querySelectorAll('[data-plane], [data-bone], [data-bone-name]')], first = all.findIndex((e) => e.dataset.boneName); return all.slice(first).every((e) => e.dataset.boneName); })).toBe(true);
  // a level or a rule in focus takes the names of the rest
  await openBtn(page, eg.split('.').length - 1).hover();
  await expect.poll(async () => (await idsOf(page, 'data-bone-name')).every((id) => id.split('.').length === eg.split('.').length)).toBe(true);
  await expect(boneName(page, eg)).toHaveCount(1);
  await headerAway(page);
  await bonesOption(page, 'Nomes no nível da seleção').uncheck();
  await expect(page.locator('[data-bone-name]')).toHaveCount(0);
  // dashed: only groups others
  await expect(bone(page, '0.1.0.0.0.1.0')).toHaveCSS('outline-style', 'solid');
  const groups = await dashed(page);
  expect(groups.length).toBeGreaterThan(10);
  expect(groups).toContain(await idOf(page, '.announcements'));
  // free space: the selection is hatched, but for the boxes of what is in it
  const paint = (id) => bone(page, id).evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundImage.includes('repeating-linear-gradient(135deg'), c.outlineColor, c.backgroundImage.split('linear-gradient(').slice(1).map((g) => g.match(/^rgba?\([^)]*\)/)?.[0]), c.backgroundSize.split(', ')]; });
  const boxes = () => page.evaluate((i) => { const s = window.__logic.state; return s.nodes.filter((n) => n.parent === i && !(s.hidden && s.hidden.all.has(n.id))).map((n) => `${+n.w.toFixed(1)}px ${+n.h.toFixed(1)}px`); }, subjects);
  const [panel, sel] = await page.evaluate(() => ['--bg1', '--sel'].map((k) => { const d = document.createElement('i'); d.style.color = `var(${k})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; }));
  for (const kids of [5, 4]) {
    if (kids === 4) { await pressH(page, eg); await act(page, 'select', subjects); } // a hidden child leaves free space
    const [hatched, edge, colors, sizes] = await paint(subjects), kidBoxes = await boxes();
    expect([hatched, edge, kidBoxes.length]).toEqual([true, sel, kids]);
    expect(colors.slice(0, kids)).toEqual(Array(kids).fill(panel));
    expect(sizes.slice(0, kids)).toEqual(kidBoxes);
  }
  await act(page, 'showAll');
  expect((await paint(eg))[0]).toBe(false);
  expect(await bone(page, eg).evaluate((e) => getComputedStyle(e).backgroundColor), 'an opaque child would cover what its siblings hold').toMatch(/^rgba\(.*, 0\.\d+\)$/);
  await bonesOption(page, 'Espaço livre dentro da seleção').uncheck();
  expect((await paint(subjects))[0]).toBe(false);
  // without the boxes that only group, but for the selection
  const group = await idOf(page, '.announcements');
  await act(page, 'select', group);
  const all = await idsOf(page, 'data-bone');
  await bonesOption(page, 'Esconder caixas que só agrupam').check();
  await expect.poll(() => dashed(page)).toEqual([]);
  expect(await idsOf(page, 'data-bone')).toEqual(all.filter((id) => id === group || ![...groups, subjects].includes(id))); // selected, .subjects had a continuous outline
  expect(await prefs(page)).toMatchObject({ bones: 0, boneNames: false, boneFree: false, boneGroups: true });
});

test('Mesa_Esqueleto_SeguePalco', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const eg = await idOf(page, '.eg'), h3 = await idOf(page, 'main .eg h3'), depth = eg.split('.').length - 1;
  // a double click turns it on and off, and the camera stays
  await act(page, 'orbit', 10, 10);
  const was = await view(page);
  await bonesButton(page).dblclick();
  await act(page);
  expect(await view(page)).toEqual(was);
  expect(await idsOf(page, 'data-bone')).toEqual([]);
  await act(page, 'resetView');
  await bonesOn(page);
  // the click goes through to the plane
  const at = await middle(bone(page, h3));
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => live(page, 'selId')).toBe(h3);
  // isolating, one level only and hiding
  const same = async (step) => { const planes = await idsOf(page, 'data-plane'); expect(await idsOf(page, 'data-bone'), step).toEqual(planes); return planes; };
  await act(page, 'isolate', eg);
  expect((await same('isolated')).every(within(eg))).toBe(true);
  await act(page, 'escape');
  await act(page, 'select', eg);
  await set(page, { solo: true, active: depth });
  const faded = () => page.locator('[data-bone]').evaluateAll((els, d) => els.filter((e) => (e.dataset.bone.split('.').length - 1 === d) !== (+getComputedStyle(e).opacity > 0.13)).map((e) => e.dataset.bone), depth);
  await expect.poll(faded).toEqual([]);
  expect((await idsOf(page, 'data-bone-name')).filter((id) => id.split('.').length - 1 !== depth)).toEqual([]);
  await set(page, { solo: false, active: 0 });
  await pressH(page, eg);
  expect((await same('hidden')).filter(within(eg))).toEqual([]);
  expect((await idsOf(page, 'data-bone-name')).filter(within(eg))).toEqual([]);
  await act(page, 'showAll');
  // while orbiting, each outline shares the group of its plane and is culled with it
  await plano(page).fill('40');
  await act(page, 'zoomBy', 3);
  const planes = await same('separated'), line = () => bone(page, h3).evaluate((e) => getComputedStyle(e).outlineWidth), thick = await line();
  const from = await stageBox(page);
  await press(page, { x: from.x + 200, y: from.y + 200 });
  for (const dx of [20, 60, 120]) {
    await page.mouse.move(from.x + 200 + dx, from.y + 200);
    await page.locator('[data-plane-group]').first().waitFor({ state: 'attached' });
    const drag = await page.evaluate(() => [...document.querySelectorAll('[data-plane]')].map((p) => {
      const b = document.querySelector(`[data-bone="${p.dataset.plane}"]`);
      return { id: p.dataset.plane, ok: !!b && b.parentElement === p.parentElement && p.parentElement.hasAttribute('data-plane-group') && (b.style.display === 'none') === (p.style.display === 'none') && b.previousElementSibling === p, out: p.style.display === 'none' };
    }));
    expect(drag.map((d) => d.id).sort()).toEqual([...planes].sort());
    expect(drag.filter((d) => !d.ok)).toEqual([]);
    if (dx === 120) expect(drag.filter((d) => d.out).length).toBeGreaterThan(0);
    expect(await line()).toBe(thick); // the camera fit changes with the angle, the stroke waits for the end
  }
  await page.mouse.up();
  await act(page);
  await same('after the drag');
});

test('Mesa_Esqueleto_BotaoAoAlcance', async ({ page }) => {
  await openFolder(page, FIXTURE);
  await openMesaHere(page);
  await set(page, { mesa: { ...(await prefs(page)), camOpen: true } });
  const banner = page.locator('[data-ui="mesa"] [role="status"]', { hasText: 'mudaram no disco' });
  const reached = () => bonesButton(page).evaluate((el) => { const b = el.getBoundingClientRect(); return [0.1, 0.5, 0.9].every((k) => [0.1, 0.5, 0.9].every((j) => el.contains(document.elementFromPoint(b.x + b.width * k, b.y + b.height * j)))); });
  const eg = await idOf(page, '.eg');
  for (const hidden of [false, true]) {
    if (hidden) await pressH(page, eg);
    for (const stale of [null, ['style.css']]) {
      await set(page, { stale });
      await expect(banner).toHaveCount(stale ? 1 : 0);
      for (const [width, height] of [[390, 700], [640, 760], [1024, 760], [1280, 480], [1280, 560], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        const step = `${width}x${height} ${stale} ${hidden}`;
        await expect(camPanel(page), step).toBeVisible();
        await expect.poll(reached, step).toBe(true);
        const b = await bonesButton(page).boundingBox(), s = await stageBox(page);
        expect(Math.abs(s.x + s.width - 12 - (b.x + b.width)), step).toBeLessThanOrEqual(1);
      }
    }
  }
});

test('Mesa_Esqueleto_Transparente_SemNome', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openMesa(page, 'vcard-portfolio');
  await onLayout(page, 'main'); // the end of the load selects the root
  await planesStill(page);
  await act(page, 'select', '0.0.0.0.0');
  await bonesOn(page);
  expect(await live(page, 'selId')).toBe('0.0.0.0.0');
  const read = () => page.evaluate(() => [...document.querySelectorAll('[data-bone]')].map((e) => ({ id: e.dataset.bone, opacity: +getComputedStyle(e).opacity, name: !!document.querySelector(`[data-bone-name="${e.dataset.bone}"]`) })));
  const seen = await read(), at = (id) => seen.find((b) => b.id === id);
  for (const id of ['0.1.1.4.0', '0.1.1.4.1']) expect(at(id)).toEqual({ id, opacity: 0, name: false });
  expect(seen.filter((b) => b.name).length).toBeGreaterThan(0);
  expect(seen.filter((b) => b.name && b.opacity === 0)).toEqual([]);
  // each plane has its own opacity: inside a transparent parent the outline shows, and its name with it
  await act(page, 'select', '0.1');
  const child = await page.evaluate(() => { const l = window.__logic, n = l.state.byId[document.querySelector('[data-bone-name]').dataset.boneName]; l.els[n.id].style.opacity = '0'; l.scan(); return l.state.nodes.find((k) => k.parent === n.id && k.opacity > 0 && !k.text && k.w > 150 && k.h > 60).id; });
  await act(page, 'select', child.slice(0, child.lastIndexOf('.')));
  await expect(boneName(page, child)).toHaveCount(1);
  await expect(bone(page, child)).toHaveCSS('opacity', '1');
});

test('Mesa_Esqueleto_CanvasEVideoComTexto_Caixa', async ({ page }) => {
  await openMesa(page, FIXTURE);
  const ids = await page.evaluate(() => {
    const l = window.__logic;
    l.mockRoot.insertAdjacentHTML('beforeend', ['canvas', 'video'].map((t) => `<${t} width="300" height="150" style="display:block;width:300px;height:150px">sem suporte</${t}>`).join(''));
    l.scan();
    return ['canvas', 'video'].map((t) => l.state.nodes.find((n) => n.tag === t && n.text === 'sem suporte').id);
  });
  await act(page, 'select', '0');
  await bonesOn(page);
  for (const [i, name] of ['imagem', 'vídeo'].entries()) {
    const image = await bone(page, ids[i]).evaluate((e) => getComputedStyle(e).backgroundImage);
    expect(image).not.toContain('repeating');
    expect(image.match(/linear-gradient\(to right (top|bottom)/g)).toHaveLength(2);
    await expect(bone(page, ids[i])).toHaveCSS('outline-style', 'solid');
    await expect(boneName(page, ids[i])).toHaveText(name);
  }
});

test('Mesa_Esqueleto_ContornoDaSelecao_QuatroLados', async ({ page }) => {
  await openMesa(page, 'traval');
  await noToast(page);
  await bonesOn(page);
  expect(await live(page, 'selId')).toBe('0'); // a child has the same box
  await headerAway(page);
  await page.waitForTimeout(500);
  // the share of the points of each side that has the selection color within 4 px of the edge
  const box = await bone(page, '0').boundingBox(), shot = (await page.screenshot()).toString('base64');
  const sides = await page.evaluate(async ([b, png]) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (ch) => ch.charCodeAt(0))])), c = new OffscreenCanvas(image.width, image.height).getContext('2d');
    c.drawImage(image, 0, 0);
    const want = getComputedStyle(document.documentElement).getPropertyValue('--sel').trim().match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
    const is = (x, y) => { const p = c.getImageData(Math.round(x), Math.round(y), 1, 1).data; return want.every((v, i) => Math.abs(v - p[i]) < 40); }; // the edge is smoothed
    const share = (at) => { let n = 0; for (let i = 1; i < 40; i++) if ([-4, -3, -2, -1, 0, 1, 2, 3, 4].some((d) => is(...at(i / 40, d)))) n++; return n / 39; };
    return { top: share((k, d) => [b.x + b.width * k, b.y + d]), bottom: share((k, d) => [b.x + b.width * k, b.y + b.height + d]), left: share((k, d) => [b.x + d, b.y + b.height * k]), right: share((k, d) => [b.x + b.width + d, b.y + b.height * k]) };
  }, [box, shot]);
  for (const [side, share] of Object.entries(sides)) expect(share, `${side} ${JSON.stringify(sides)}`).toBeGreaterThan(0.9);
});

test('Mesa_Esqueleto_TrocaDeLayout_Continua', async ({ page }) => {
  await openMesa(page, 'multi-layout');
  await bonesOn(page);
  const main = await idsOf(page, 'data-bone');
  await act(page, 'switchLayout', 'config');
  await onLayout(page, 'config');
  await act(page);
  await expect(bonesButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await idsOf(page, 'data-bone')).length).toBeGreaterThan(0);
  const planes = await idsOf(page, 'data-plane');
  expect(await idsOf(page, 'data-bone')).toEqual(planes);
  expect(planes).not.toEqual(main);
});
