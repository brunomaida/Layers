import { test, expect } from '@playwright/test';
import { readNodes } from './tree-helpers.js';
import { act, edit, project } from './ctx-helpers.js';

// S12.4a: with no data-layers-force anywhere, the rewritten state selectors style the stage exactly as the author's.
for (const fixture of ['student-dashboard', 'traval', 'vcard-portfolio', 'plain-admin', 'pico-css', 'marketview']) {
  test(`Force_SemMarca_EstiloIgual ${fixture}`, async ({ page }) => {
    await page.goto(`/?layers=fixtures/${fixture}/`);
    await readNodes(page);
    await act(page);
    await page.mouse.move(0, 0);
    const got = await page.evaluate(() => {
      const host = window.__logic.pageRef.current, html = host.shadowRoot.innerHTML;
      const count = (list) => [...list].reduce((n, r) => n + 1 + (r.cssRules ? count(r.cssRules) : 0), 0);
      let swapped = 0;
      // each copy stands alone in the host's place, so both are laid out under the same conditions
      const read = (swap) => {
        const copy = host.cloneNode(false), root = copy.attachShadow({ mode: 'open' });
        root.innerHTML = html;
        if (swap) root.querySelectorAll('style').forEach((s) => {
          s.textContent = s.textContent.replace(/:is\(:([\w-]+), \[data-layers-force~="[\w-]+"\]\)/gi, (_, name) => { swapped++; return ':' + name; });
        });
        // running animations and transitions would read differently on two copies
        const still = document.createElement('style');
        still.textContent = '*, *::before, *::after { animation: none !important; transition: none !important; }';
        root.append(still);
        host.replaceWith(copy);
        const rules = [...root.querySelectorAll('style')].map((s) => (s.sheet ? count(s.sheet.cssRules) : 0));
        const styles = [...root.querySelectorAll('*')].filter((el) => el.localName !== 'style').flatMap((el) => ['', '::before', '::after'].map((pseudo) => {
          const cs = getComputedStyle(el, pseudo || null);
          return { tag: el.localName + pseudo, props: Object.fromEntries([...cs].map((p) => [p, cs.getPropertyValue(p)])) };
        }));
        copy.replaceWith(host);
        return { rules, styles };
      };
      const marked = read(false), plain = read(true), diffs = [];
      marked.styles.forEach((el, i) => Object.keys(el.props).forEach((p) => {
        if (el.props[p] !== plain.styles[i].props[p]) diffs.push([i, el.tag, p, el.props[p], plain.styles[i].props[p]]);
      }));
      return { swapped, rules: [marked.rules, plain.rules], sizes: [marked.styles.length, plain.styles.length], diffs: diffs.slice(0, 5) };
    });
    expect(got.swapped, 'rewritten state selectors').toBeGreaterThan(0);
    expect(got.rules[0]).toEqual(got.rules[1]);
    expect(got.sizes[0]).toBe(got.sizes[1]);
    expect(got.diffs).toEqual([]);
  });
}

// ---- Task 2: the mark on the selected element and the rules of the forced state.
const SHEET = '.c{color:rgb(1,1,1)} .c:hover{color:rgb(2,2,2)} .c:hover .t{color:rgb(3,3,3)} .t:focus-visible{color:rgb(4,4,4)}';
const BODY = '<div class="c"><p class="t">x</p></div><div class="c" id="o">y</div>';

const idOf = (page, sel) => page.evaluate((sel) => {
  const l = window.__logic;
  return l.state.nodes.find((n) => l.els[n.id] === l.mockRoot.querySelector(sel)).id;
}, sel);
const select = async (page, sel) => act(page, 'select', await idOf(page, sel));
async function force(page, sel, states = ['hover']) {
  await select(page, sel);
  await act(page, 'setForce', states);
}
const color = (page, sel) => page.evaluate((s) => getComputedStyle(window.__logic.mockRoot.querySelector(s)).color, sel);
// The forced state and how many nodes of the page, host included, carry the mark.
const marks = (page) => page.evaluate(() => {
  const l = window.__logic, host = l.pageRef.current;
  return { force: l.state.force, marked: [host, ...host.shadowRoot.querySelectorAll('*')].filter((e) => e.hasAttribute('data-layers-force')).length };
});
const released = (page) => expect.poll(() => marks(page)).toEqual({ force: [], marked: 0 });

async function sheet(page, body = BODY, css = SHEET) {
  await project(page, { body, css });
  await readNodes(page);
}

test('Force_HoverNoFilho_LigaOPai', async ({ page }) => {
  await sheet(page);
  await force(page, '.t');
  expect(await color(page, '.t')).toBe('rgb(3, 3, 3)');
  expect(await color(page, '.c')).toBe('rgb(2, 2, 2)');
  expect(await color(page, '#o')).toBe('rgb(1, 1, 1)');
});

test('Force_Foco_LigaFocusVisible', async ({ page }) => {
  await sheet(page);
  await force(page, '.t', ['focus']);
  expect(await color(page, '.t')).toBe('rgb(4, 4, 4)');
});

test('Force_Regras_SeparadasDasNormais', async ({ page }) => {
  await sheet(page);
  await select(page, '.t');
  // hitsOf is read on an emptied cache, so the miss runs while the state is on
  const read = () => page.evaluate(() => {
    const l = window.__logic, t = l.mockRoot.querySelector('.t');
    l.hits.delete(t);
    const miss = l.hitsOf(t).map((h) => h.sel.selector);
    l.refreshHits();
    return { miss, hits: l.hitsOf(t).map((h) => h.sel.selector), src: [...l.mockRoot.querySelectorAll('*')].map((e) => e.getAttribute('data-src')) };
  });
  const before = await read();
  await act(page, 'setForce', ['hover']);
  expect(await read()).toEqual(before);
  expect(await color(page, '.t')).toBe('rgb(3, 3, 3)');
  const state = await page.evaluate(() => {
    const l = window.__logic;
    return l.stateHits(l.mockRoot.querySelector('.t'), ['hover']).map((h) => h.sel.selector);
  });
  expect(state).toEqual(['.c:hover .t']);
  expect((await marks(page)).force).toEqual(['hover']);
});

test('Force_BlocoMisto_NaoERegraDoEstado', async ({ page }) => {
  await sheet(page, '<div class="m">m</div>', '.m, .m:hover{top:0}');
  const got = await page.evaluate(() => {
    const l = window.__logic, m = l.mockRoot.matches('.m') ? l.mockRoot : l.mockRoot.querySelector('.m');
    return [l.allHits(m, ['hover']).length > 0, l.stateHits(m, ['hover'])];
  });
  expect(got).toEqual([true, []]);
});

test('Force_EstadosSomados_UmaEntradaDeCache', async ({ page }) => {
  await sheet(page);
  const same = await page.evaluate(() => {
    const l = window.__logic, t = l.mockRoot.querySelector('.t');
    return l.allHits(t, ['focus', 'hover']) === l.allHits(t, ['hover', 'focus']);
  });
  expect(same).toBe(true);
});

test('Force_ExcecaoNaLeitura_RestauraAsMarcas', async ({ page }) => {
  await sheet(page);
  await force(page, '.t');
  const got = await page.evaluate(() => {
    const l = window.__logic, host = l.pageRef.current;
    const read = () => [host, ...host.shadowRoot.querySelectorAll('*')].map((e) => e.getAttribute('data-layers-force'));
    const before = read(), nodes = l.forced.slice();
    let thrown = '';
    try {
      l.withForce(host, l.mockRoot, l.mockRoot.querySelector('#o'), ['focus'], () => { throw new Error('boom'); });
    } catch (e) { thrown = e.message; }
    return { thrown, before, after: read(), same: l.forced.length === nodes.length && nodes.every((n, i) => l.forced[i] === n) };
  });
  expect(got.thrown).toBe('boom');
  expect(got.after).toEqual(got.before);
  expect(got.same).toBe(true);
});

test('Force_TrocaDeSelecao_Solta', async ({ page }) => {
  await sheet(page);
  await force(page, '.t');
  expect(await marks(page)).toEqual({ force: ['hover'], marked: 4 });
  await select(page, '#o');
  await released(page);
});

test('Force_RecargaELayout_Soltam', async ({ page }) => {
  await page.goto('/?layers=fixtures/multi-layout/');
  await readNodes(page);
  await act(page);
  const first = () => page.evaluate(() => window.__logic.state.nodes.find((n) => n.depth === 1).id);
  const forceFirst = async () => {
    await act(page, 'select', await first());
    await act(page, 'setForce', ['hover']);
    expect((await marks(page)).marked).toBeGreaterThan(0);
  };
  await forceFirst();
  await act(page, 'loadProject');
  await released(page);
  await forceFirst();
  await act(page, 'switchLayout', 'config');
  await expect.poll(() => page.evaluate(() => window.__logic.state.project.layoutId)).toBe('config');
  await released(page);
});

test('Force_RecargaELayout_NaoRepoeAMarca', async ({ page }) => {
  await page.goto('/?layers=fixtures/multi-layout/');
  await readNodes(page);
  await act(page);
  // a record with no old value is the attribute being added: the old mark put back on the shared host
  const readded = async (method, ...args) => {
    await act(page, 'select', await page.evaluate(() => window.__logic.state.nodes.find((n) => n.depth === 1).id));
    await act(page, 'setForce', ['hover']);
    await page.evaluate(() => {
      window.__records = [];
      window.__mo = new MutationObserver((list) => window.__records.push(...list));
      window.__mo.observe(window.__logic.pageRef.current, { attributeFilter: ['data-layers-force'], attributeOldValue: true });
    });
    await act(page, method, ...args);
    await released(page);
    return page.evaluate(() => { window.__mo.disconnect(); return [...window.__records, ...window.__mo.takeRecords()].filter((r) => r.oldValue === null).length; });
  };
  expect(await readded('loadProject')).toBe(0);
  expect(await readded('switchLayout', 'config')).toBe(0);
});

test('Force_Descarga_Solta', async ({ page }) => {
  await sheet(page);
  await force(page, '.t');
  const got = await page.evaluate(() => {
    const l = window.__logic;
    l.unloadProject();
    return [l.pageRef.current.hasAttribute('data-layers-force'), l.forced.length];
  });
  expect(got).toEqual([false, 0]);
  await released(page);
});

test('Force_ElementoSumiu_Solta', async ({ page }) => {
  await sheet(page);
  await force(page, '.t');
  await page.evaluate(() => { const l = window.__logic; l.mockRoot.querySelector('.t').remove(); l.scan(); });
  await released(page);
});

test('Force_IrmaoSumiu_Solta', async ({ page }) => {
  await sheet(page, BODY + '<div class="c">z</div>');
  await force(page, '#o');
  await page.evaluate(() => { const l = window.__logic; l.mockRoot.querySelector('.c').remove(); l.scan(); });
  await released(page);
});

test('Force_SemMarca_NaoEscreveNoDom', async ({ page }) => {
  await sheet(page);
  await page.evaluate(() => {
    const host = window.__logic.pageRef.current, opts = { subtree: true, attributeFilter: ['data-layers-force'] };
    window.__writes = 0;
    window.__mo = new MutationObserver((list) => { window.__writes += list.length; });
    window.__mo.observe(host, opts);
    window.__mo.observe(host.shadowRoot, opts);
  });
  // the mark's own calls and every DOM call that could name it; the wrap with nothing marked makes none
  await page.evaluate(() => {
    const l = window.__logic;
    window.__calls = [];
    ['setAttribute', 'removeAttribute', 'querySelectorAll'].forEach((name) => {
      const real = Element.prototype[name];
      Element.prototype[name] = function (...args) {
        if (String(args[0]).includes('data-layers-force')) window.__calls.push(name);
        return real.apply(this, args);
      };
    });
    ['markForced', 'unmarkForced'].forEach((name) => {
      const real = l[name];
      l[name] = function (...args) { window.__calls.push(name); return real.apply(this, args); };
    });
  });
  // both reads are made to miss, so the unmarked wrap runs
  await page.evaluate(() => { const l = window.__logic; l.hitsStale = true; l.scan(); l.hits.delete(l.mockRoot.querySelector('.t')); });
  await edit(page, '.t', 'color', 'rgb(9, 9, 9)', 'one');
  expect(await page.evaluate(() => window.__calls)).toEqual([]);
  await act(page, 'setForce', []);
  expect(await page.evaluate(() => window.__writes + window.__mo.takeRecords().length)).toBe(0);
});

test('Force_AtributoDoAutor_Removido', async ({ page }) => {
  await sheet(page, '<div class="c" data-layers-force="hover">x</div><p>y</p>');
  expect((await marks(page)).marked).toBe(0);
  expect(await color(page, '.c')).toBe('rgb(1, 1, 1)');
});

test('Force_PlanosMostramOEstado', async ({ page }) => {
  await sheet(page);
  await force(page, '.t');
  const plane = async () => page.evaluate((id) => window.__logic.state.byId[id].color, await idOf(page, '.t'));
  await expect.poll(plane).toBe('rgb(3, 3, 3)');
  await select(page, '#o');
  await expect.poll(plane).toBe('rgb(1, 1, 1)');
});
