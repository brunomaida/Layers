import { test, expect } from '@playwright/test';
import { readNodes } from './tree-helpers.js';
import { act, edit, project } from './ctx-helpers.js';
import { connectEntries, fixtureFiles, readDisk } from './folder-helpers.js';

// S12.4a: with no data-layers-force anywhere, the rewritten state selectors style the stage exactly as the author's.
for (const fixture of ['student-dashboard', 'traval', 'vcard-portfolio', 'plain-admin', 'pico-css', 'marketview']) {
  test(`Force_SemMarca_EstiloIgual ${fixture}`, async ({ page }) => {
    await page.goto(`/?layers=fixtures/${fixture}/`);
    await readNodes(page);
    await act(page);
    await page.mouse.move(0, 0);
    const got = await page.evaluate(() => {
      const host = window.__logic.pageRef.current;
      const count = (list) => [...list].reduce((n, r) => n + 1 + (r.cssRules ? count(r.cssRules) : 0), 0);
      let swapped = 0;
      // each copy stands alone in the host's place, so both are laid out under the same conditions
      const read = (swap) => {
        const copy = host.cloneNode(false), root = copy.attachShadow({ mode: 'open' });
        root.append(...[...host.shadowRoot.children].map((e) => e.cloneNode(true))); // innerHTML would drop <html> and <body>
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
// The forced state and how many nodes of the page carry the mark.
const marks = (page) => page.evaluate(() => {
  const l = window.__logic;
  return { force: l.state.force, marked: l.pageRef.current.parentElement.querySelectorAll('[data-layers-force]').length + l.pageRef.current.shadowRoot.querySelectorAll('[data-layers-force]').length };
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
    const l = window.__logic;
    const read = () => [...l.pageRef.current.shadowRoot.querySelectorAll('*')].map((e) => e.getAttribute('data-layers-force'));
    const before = read(), nodes = l.forced.slice();
    let thrown = '';
    try {
      l.withForce(l.mockRoot.querySelector('#o'), ['focus'], () => { throw new Error('boom'); });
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
  // a record with no old value is the attribute being added: the old mark put back, on the page that leaves or on the one that comes
  const readded = async (method, ...args) => {
    await act(page, 'select', await page.evaluate(() => window.__logic.state.nodes.find((n) => n.depth === 1).id));
    await act(page, 'setForce', ['hover']);
    await page.evaluate(() => {
      window.__records = [];
      window.__mo = new MutationObserver((list) => window.__records.push(...list));
      const host = window.__logic.pageRef.current, opts = { subtree: true, attributeFilter: ['data-layers-force'], attributeOldValue: true };
      [host, host.shadowRoot, window.__logic.pageEl].forEach((n) => window.__mo.observe(n, opts));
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
    const l = window.__logic, gone = l.pageEl;
    l.unloadProject();
    return [[gone, ...gone.querySelectorAll('*')].filter((e) => e.hasAttribute('data-layers-force')).length, l.forced.length];
  });
  expect(got).toEqual([0, 0]);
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

// ---- Task 3: which rule an edit writes to while a state is forced, and what the preview shows.
const FIXED = 'Volte ao estado Normal para editar esta regra.';
const pick = (changes) => changes.map((c) => ({ src: c.src.split('|')[1], states: c.states, to: c.to, ids: c.ids.length }));
const session = (page) => page.evaluate(() => {
  const l = window.__logic;
  return { changes: l.state.changes, toast: l.state.toast && l.state.toast.msg, steps: (l.undoS || []).length };
});
const inline = (page, sel, prop = 'color') => page.evaluate(({ sel, prop }) => window.__logic.mockRoot.querySelector(sel).style[prop], { sel, prop });
const release = (page) => act(page, 'setForce', []);
// The code box of the element's rule, applied with one declaration.
const code = (page, sel, decl, one = false) => page.evaluate(async ({ sel, decl, one }) => {
  const l = window.__logic, id = l.state.nodes.find((n) => l.els[n.id] === l.mockRoot.querySelector(sel)).id;
  l.applyCodeText({ key: 'k', ids: [id], one }, `.c { ${decl} }`, '.c { }');
  await new Promise((r) => l.setState({}, r));
}, { sel, decl, one });

test('ForceEdit_Hover_MiraARegraDoEstado', async ({ page }) => {
  await sheet(page);
  await force(page, '.t');
  const changes = await edit(page, '.t', 'color', 'rgb(9, 9, 9)', 'one');
  expect(pick(changes)).toEqual([{ src: '.c:hover .t', states: ['hover'], to: 'rgb(9, 9, 9)', ids: 1 }]);
  expect(await color(page, '.t')).toBe('rgb(9, 9, 9)');
});

test('ForceEdit_SemRegraDeclarando_UsaADoEstado', async ({ page }) => {
  await sheet(page);
  await force(page, '.c');
  const changes = await edit(page, '.c', 'paddingTop', '5px', 'all');
  expect(pick(changes)).toEqual([{ src: '.c:hover', states: ['hover'], to: '5px', ids: 2 }]);
});

test('ForceEdit_CliqueNumaRegraDeHover_GuardaHover', async ({ page }) => {
  await sheet(page);
  await force(page, '.c', ['active']);
  const changes = await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'all');
  expect(changes.map((c) => c.states)).toEqual([['hover']]);
});

test('ForceEdit_EstadosQueSoLigamJuntos_GuardaOsDoisEmOrdem', async ({ page }) => {
  await sheet(page, '<div class="c">x</div><p>y</p>', '.c{color:rgb(1,1,1)} .c:hover:focus{color:rgb(2,2,2)}');
  await force(page, '.c', ['focus', 'hover']);
  const changes = await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'one');
  expect(changes.map((c) => c.states)).toEqual([['hover', 'focus']]);
});

test('ForceEdit_LinkDoAutorECodigo_Recusam', async ({ page }) => {
  await sheet(page, BODY + '<p class="c" id="a" data-src="app.ts|.c|1">z</p>');
  await force(page, '#a');
  await edit(page, '#a', 'color', 'rgb(9, 9, 9)', 'one');
  expect(await session(page)).toMatchObject({ changes: [], toast: FIXED });
  await force(page, '.c');
  await page.evaluate(() => window.__logic.setState({ toast: null }));
  await code(page, '.c', 'color: rgb(9, 9, 9);');
  expect(await session(page)).toMatchObject({ changes: [], toast: FIXED });
  expect(await inline(page, '.c')).toBe('');
});

test('ForceEdit_ArrasteComClique_UmaMudanca', async ({ page }) => {
  await sheet(page);
  await force(page, '.c', ['active']);
  for (const v of ['rgb(10, 0, 0)', 'rgb(11, 0, 0)', 'rgb(12, 0, 0)']) await edit(page, '.c', 'color', v, 'one');
  const got = await session(page);
  expect([got.changes.length, got.changes[0].states, got.changes[0].to, got.steps]).toEqual([1, ['hover'], 'rgb(12, 0, 0)', 1]);
});

test('ForceEdit_IgualQuePerde_FicaFora', async ({ page }) => {
  await sheet(page, BODY + '<div class="c" id="p">z</div>', SHEET + ' #p.c:hover{color:rgb(5,5,5)}');
  await force(page, '.c');
  const changes = await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'all');
  expect(changes[0].ids).toHaveLength(2);
});

test('ForcePreview_NormalSobHover_MostraAoAutor', async ({ page }) => {
  await sheet(page);
  await select(page, '.c');
  await edit(page, '.c', 'color', 'rgb(7, 7, 7)', 'all');
  await act(page, 'setForce', ['hover']);
  expect([await color(page, '.c'), await color(page, '#o')]).toEqual(['rgb(2, 2, 2)', 'rgb(7, 7, 7)']);
  await release(page);
  expect(await color(page, '.c')).toBe('rgb(7, 7, 7)');
});

test('ForcePreview_SoEsteQueVenceOEstado_MostraAPendente', async ({ page }) => {
  await sheet(page);
  await select(page, '#o');
  const changes = await edit(page, '#o', 'color', 'rgb(7, 7, 7)', 'one');
  expect(changes[0].scopedSel).toContain(':is(.c)');
  await act(page, 'setForce', ['hover']);
  expect(await color(page, '#o')).toBe('rgb(7, 7, 7)');
});

test('ForcePreview_RegraQueDeixaDeCasar_Esconde', async ({ page }) => {
  await sheet(page, '<div class="a">x</div><div class="a">y</div>', '.a:not(:hover){color:rgb(1,1,1)}');
  await select(page, '.a');
  await edit(page, '.a', 'color', 'rgb(7, 7, 7)', 'all');
  await act(page, 'setForce', ['hover']);
  expect(await inline(page, '.a')).toBe('');
  await release(page);
  expect(await inline(page, '.a')).toBe('rgb(7, 7, 7)');
});

test('ForcePreview_SoEsteQueDeixaDeCasar_Esconde', async ({ page }) => {
  await sheet(page, '<div class="a">x</div><div class="a">y</div>', '.a:not(:hover){color:rgb(1,1,1)}');
  await select(page, '.a');
  await edit(page, '.a', 'color', 'rgb(7, 7, 7)', 'one');
  await act(page, 'setForce', ['hover']);
  expect(await inline(page, '.a')).toBe('');
});

test('ForcePreview_MesmaPropriedade_EstadoPintadoPorUltimo', async ({ page }) => {
  await sheet(page);
  await select(page, '.c');
  await edit(page, '.c', 'paddingTop', '3px', 'all');
  await act(page, 'setForce', ['hover']);
  await edit(page, '.c', 'paddingTop', '9px', 'all');
  expect([await inline(page, '.c', 'paddingTop'), await inline(page, '#o', 'paddingTop')]).toEqual(['9px', '3px']);
});

test('ForceEdit_SemRegraDoEstado_Recusa', async ({ page }) => {
  await sheet(page);
  await force(page, '#o', ['focus']);
  await edit(page, '#o', 'color', 'rgb(9, 9, 9)', 'one');
  expect(await session(page)).toMatchObject({ changes: [], toast: 'Nenhuma regra de foco neste elemento. Crie a regra no código para editar este estado.' });
});

test('ForceEdit_NormalEHover_SaoDois', async ({ page }) => {
  await sheet(page);
  await select(page, '.c');
  // one evaluate, so every edit falls inside the 600 ms of an undo burst
  const got = await page.evaluate(async () => {
    const l = window.__logic, commit = (s = {}) => new Promise((r) => l.setState(s, r));
    const set = async (states) => { l.setForce(states); await commit(); };
    const type = async (v) => { l.applyEdit('color', v); await commit(); };
    await commit({ scope: 'one' });
    await type('rgb(7, 7, 7)'); await set(['hover']); await type('rgb(8, 8, 8)');
    const first = [l.state.changes.length, l.undoS.length];
    await type('rgb(8, 8, 9)'); await set([]); await type('rgb(7, 7, 8)');
    return { first, after: l.state.changes.map((c) => [c.states || null, c.to]) };
  });
  expect(got.first).toEqual([2, 2]);
  expect(got.after.sort((a, b) => String(a[1]).localeCompare(b[1]))).toEqual([[null, 'rgb(7, 7, 8)'], [['hover'], 'rgb(8, 8, 9)']]);
});

test('ForceEdit_Soltar_VoltaAoNormal', async ({ page }) => {
  await sheet(page);
  await force(page, '.c');
  await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'one');
  expect(await inline(page, '.c')).toBe('rgb(9, 9, 9)');
  await release(page);
  expect(await inline(page, '.c')).toBe('');
  expect((await session(page)).changes).toHaveLength(1);
  await act(page, 'setForce', ['hover']);
  expect(await inline(page, '.c')).toBe('rgb(9, 9, 9)');
});

test('ForceEdit_DesfazerERefazer_ComEstadoSolto', async ({ page }) => {
  await sheet(page);
  await select(page, '.c');
  await edit(page, '.c', 'paddingTop', '5px', 'one');
  await act(page, 'setForce', ['hover']);
  await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'one');
  await release(page);
  const read = async () => { const s = await session(page); return [s.changes.length, s.toast, await inline(page, '.c')]; };
  await act(page, 'undo');
  expect(await read()).toEqual([1, 'Desfeito: color', '']);
  await act(page, 'redo');
  expect(await read()).toEqual([2, 'Refeito: color', '']);
  expect(await inline(page, '.c', 'paddingTop')).toBe('5px');
});

test('ForceEdit_TodosIguais_ContaOsDois', async ({ page }) => {
  await sheet(page);
  await force(page, '.c');
  const changes = await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'all');
  expect(changes[0].ids).toHaveLength(2);
  expect([await inline(page, '.c'), await inline(page, '#o')]).toEqual(['rgb(9, 9, 9)', '']);
});

test('ForceEdit_PerguntaTodos_PreservaANormal', async ({ page }) => {
  await sheet(page);
  await select(page, '.c');
  await edit(page, '.c', 'color', 'rgb(7, 7, 7)', 'one');
  await act(page, 'setForce', ['hover']);
  await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'ask');
  await act(page, 'decide', true);
  expect(pick((await session(page)).changes)).toEqual([
    { src: '.c', states: undefined, to: 'rgb(7, 7, 7)', ids: 1 }, { src: '.c:hover', states: ['hover'], to: 'rgb(9, 9, 9)', ids: 2 },
  ]);
});

test('ForceEdit_CodigoSemEstado_NaoReusaADoEstado', async ({ page }) => {
  await sheet(page);
  await force(page, '.c');
  await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'one');
  await release(page);
  await code(page, '.c', 'color: rgb(7, 7, 7);', true);
  expect((await session(page)).changes.map((c) => [c.states || null, c.to])).toEqual([[['hover'], 'rgb(9, 9, 9)'], [null, 'rgb(7, 7, 7)']]);
});

test('ForceEdit_PerguntaSoEste_JulgaPeloEstadoDaMudanca', async ({ page }) => {
  // the normal rule's selector cannot be saved in a new rule, which refuses "Só este"; the state rule's can
  await sheet(page, '<div class="c" data-k="a;b">x</div><div class="c" data-k="a;b">y</div>', '.c[data-k="a;b"]{color:rgb(1,1,1)} .c:hover{color:rgb(2,2,2)}');
  await force(page, '.c');
  await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'ask');
  expect(await page.evaluate(() => !!window.__logic.state.pending)).toBe(true);
  await release(page);
  await act(page, 'decide', false);
  expect(pick((await session(page)).changes)).toEqual([{ src: '.c:hover', states: ['hover'], to: 'rgb(9, 9, 9)', ids: 1 }]);
});

test('ForceEdit_FolhaRelida_ReagrupaPeloEstado', async ({ page }) => {
  await sheet(page);
  await force(page, '.c');
  await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'all');
  await page.evaluate((css) => window.__logic.refreshOrigin({ 'style.css': css }), `${SHEET} .z{top:0}`);
  await act(page);
  expect((await session(page)).changes.map((c) => [c.states, c.ids.length])).toEqual([[['hover'], 2]]);
});

test('ForceEdit_NegacaoEmOutroElemento_ContaOsDois', async ({ page }) => {
  await sheet(page, '<i class="s"></i><div class="c">a</div><i class="s"></i><div class="c" id="o">b</div>', '.s:not(:hover) + .c:hover{color:rgb(2,2,2)}');
  await force(page, '.c');
  const changes = await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'all');
  expect(changes[0].ids).toHaveLength(2);
});

test('ForceEdit_NovaLeitura_NaoRemarcaAPagina', async ({ page }) => {
  await sheet(page);
  await force(page, '.c');
  await edit(page, '.c', 'color', 'rgb(9, 9, 9)', 'all');
  await release(page);
  const got = await page.evaluate(async () => {
    const l = window.__logic, real = Element.prototype.setAttribute, commit = () => new Promise((r) => l.setState({}, r));
    let writes = 0;
    Element.prototype.setAttribute = function (...args) { if (args[0] === 'data-layers-force') writes++; return real.apply(this, args); };
    l.scan(); await commit();
    const group = l.changeGroup(l.state.changes[0]).length;
    Element.prototype.setAttribute = real;
    return { writes, group };
  });
  expect(got).toEqual({ writes: 0, group: 2 });
});

test('ForceEdit_SoEste_CarregaOEstado', async ({ page }) => {
  await sheet(page, `<section class="w">${BODY}</section><p>p</p>`, SHEET + ' .w{margin:0}');
  await force(page, '#o');
  const changes = await edit(page, '#o', 'color', 'rgb(9, 9, 9)', 'one');
  expect(changes[0].scopedSel).toContain(':is(.c:hover)');
  const got = await page.evaluate((sel) => {
    const l = window.__logic, root = l.mockRoot, o = root.querySelector('#o'), all = [...root.querySelectorAll('*')];
    const [rule] = window.LayersCore.parseSheet('', sel + ' {}', 0);
    const hit = () => all.filter((e) => e.matches(rule.match)).map((e) => e.id);
    const id = l.state.selId;
    return {
      short: all.filter((e) => e.matches(l.scopedSelector(id))).map((e) => e.id),
      plain: l.withForce(null, [], hit),
      forced: hit(),
    };
  }, changes[0].scopedSel);
  // the short selector reaches only #o too, so it was passed over for not carrying the state
  expect(got).toEqual({ short: ['o'], plain: [], forced: ['o'] });
});

// ---- Task 4: what the proof lets into the file, and what the stage shows after a save.
// Salvar > Gerar, and then Aprovar.
const draft = (page) => page.evaluate(async () => {
  const l = window.__logic, commit = (s = {}) => new Promise((r) => l.setState(s, r));
  l.openSave(); await commit();
  for (let i = 0; i < 100 && l.state.modal && l.state.modal.loading; i++) await new Promise((r) => setTimeout(r, 50));
  await l.makeDraft(); await commit();
  return l.state.modal.log.join('\n');
});
const approve = (page) => page.evaluate(async () => {
  const l = window.__logic, commit = (s = {}) => new Promise((r) => l.setState(s, r));
  await l.approve(); await commit();
  const log = l.state.modal.log.join('\n'), stage = l.state.modal.stage;
  await commit({ modal: null });
  return { log, stage, left: l.state.changes.length };
});
async function save(page) {
  const log = await draft(page), res = await approve(page);
  expect(log + res.log).not.toMatch(/NO_EFFECT|SIDE_EFFECT|UNPROVEN/);
  expect(res).toMatchObject({ stage: 'done', left: 0 });
}
const rollback = (page) => page.evaluate(async () => { const l = window.__logic; await l.rollback(l.state.history[0]); await new Promise((r) => l.setState({}, r)); });
const css = (page) => readDisk(page, 'style.css');
const styleText = (page) => page.evaluate(() => window.__logic.pageRef.current.shadowRoot.querySelector('style').textContent);
const loaded = (page, id) => expect.poll(() => page.evaluate((id) => { const l = window.__logic; return !!l.state.project && l.state.project.layoutId === id && l.loadedSeq === l.loadSeq; }, id)).toBe(true);
// An edit made in the states given, on the first element that matches sel; the state is released after it.
async function stateEdit(page, sel, prop, value, { states = ['hover'], scope = 'all' } = {}) {
  await force(page, sel, states);
  await edit(page, sel, prop, value, scope);
  await release(page);
}

test('ForceProof_HoverValido_Grava', async ({ page }) => {
  await sheet(page);
  await stateEdit(page, '.c', 'color', 'rgb(9, 9, 9)');
  await save(page);
  expect(await css(page)).toBe(SHEET.replace('.c:hover{color:rgb(2,2,2)}', '.c:hover{color: rgb(9, 9, 9)}'));
});

test('ForceProof_HoverPerdeParaImportant_Recusa', async ({ page }) => {
  const text = '.c{color:red !important} .c:hover{color:blue}';
  await sheet(page, BODY, text);
  await stateEdit(page, '.c', 'color', 'green');
  const log = await draft(page);
  expect(log).toContain('NO_EFFECT: no arquivo o valor ficaria rgb(255, 0, 0), não rgb(0, 128, 0)\n    vence: .c { color: red !important } (style.css:1)');
  expect((await session(page)).changes).toHaveLength(1);
  expect(await css(page)).toBe(text);
});

// The change is put together by hand: the app would have aimed at the stronger rule.
const losingHover = (page) => page.evaluate(async () => {
  const l = window.__logic, id = l.state.nodes.find((n) => l.els[n.id].matches('.c')).id;
  const change = { key: 'k', id, layoutId: l.curLayoutId(), ids: [id], name: '.c', src: 'style.css|.c:hover|1', ord: 1, prop: 'color', from: '', to: 'rgb(9, 9, 9)', fromInline: { [id]: '' }, scope: 'all', decided: true, scopedSel: null, states: ['hover'] };
  await new Promise((r) => l.setState({ changes: [change] }, r));
});
test('ForceProof_HoverPerdeParaHover_Recusa', async ({ page }) => {
  const text = '.c{color:red} .c:hover{color:blue} .c.c:hover{color:green}';
  await sheet(page, BODY, text);
  await losingHover(page);
  expect(await draft(page)).toContain('NO_EFFECT: no arquivo o valor ficaria rgb(0, 128, 0), não rgb(9, 9, 9)\n    vence: .c.c:hover { color: green } (style.css:1)');
  expect(await css(page)).toBe(text);
});

test('ForceProof_CliquePerdeParaHoverPendente_Recusa', async ({ page }) => {
  // a click also hovers, so the later :hover rule beats :active
  await sheet(page, BODY, '.c:active{color:red} .c:hover{color:blue}');
  await stateEdit(page, '.c', 'color', 'rgb(8, 8, 8)');
  await page.evaluate(async () => {
    const l = window.__logic, [hover] = l.state.changes, active = { ...hover, key: 'k', src: 'style.css|.c:active|1', ord: 0, to: 'rgb(9, 9, 9)', states: ['active'] };
    await new Promise((r) => l.setState({ changes: [hover, active] }, r));
  });
  expect(await draft(page)).toContain('NO_EFFECT: no arquivo o valor ficaria rgb(8, 8, 8), não rgb(9, 9, 9)\n    vence: .c:hover { color: rgb(8, 8, 8) } (style.css:1)');
  expect(await approve(page)).toMatchObject({ stage: 'done', left: 1 });
  expect(await css(page)).toBe('.c:active{color:red} .c:hover{color: rgb(8, 8, 8)}');
});

// Each saved text is checked through the stage: with the state on, off, and after the save is taken back.
const HOVER_NEW = 'rgb(9, 9, 9)', NEW = 'rgb(7, 7, 7)';
const shownIn = async (page, states) => { await select(page, '.c'); await act(page, 'setForce', states); return color(page, '.c'); };

test('ForceProof_DepoisDeGravar_PalcoMostraOArquivo solto', async ({ page }) => {
  await sheet(page);
  await stateEdit(page, '.c', 'color', HOVER_NEW);
  await save(page);
  expect([await shownIn(page, ['hover']), await inline(page, '.c')]).toEqual([HOVER_NEW, '']);
  await rollback(page);
  expect(await css(page)).toBe(SHEET);
  expect([await color(page, '.c'), await inline(page, '.c')]).toEqual(['rgb(2, 2, 2)', '']);
  expect(await shownIn(page, [])).toBe('rgb(1, 1, 1)');
});

test('ForceProof_DepoisDeGravar_PalcoMostraOArquivo ligado', async ({ page }) => {
  await sheet(page);
  await force(page, '.c');
  await edit(page, '.c', 'color', HOVER_NEW, 'all');
  await save(page);
  expect([await color(page, '.c'), await inline(page, '.c')]).toEqual([HOVER_NEW, '']);
  expect(await shownIn(page, [])).toBe('rgb(1, 1, 1)');
  expect(await shownIn(page, ['hover'])).toBe(HOVER_NEW);
  await rollback(page);
  expect(await color(page, '.c')).toBe('rgb(2, 2, 2)');
});

test('ForceProof_DepoisDeGravar_PalcoMostraOArquivo normal', async ({ page }) => {
  await sheet(page);
  await select(page, '.c');
  await edit(page, '.c', 'color', NEW, 'all');
  await save(page);
  expect(await inline(page, '.c')).toBe(NEW); // no state forced yet: the stage of today
  expect(await shownIn(page, ['hover'])).toBe('rgb(2, 2, 2)');
  expect(await shownIn(page, [])).toBe(NEW);
  await rollback(page);
  expect(await shownIn(page, [])).toBe('rgb(1, 1, 1)');
  expect(await shownIn(page, ['hover'])).toBe('rgb(2, 2, 2)');
});

test('ForceProof_DepoisDeGravar_PalcoMostraOArquivo pendente', async ({ page }) => {
  await sheet(page);
  await select(page, '.c');
  await edit(page, '.c', 'color', NEW, 'all');
  await save(page);
  await edit(page, '.c', 'color', 'rgb(5, 5, 5)', 'all');
  await page.evaluate(() => { window.__logic.lastEdit = null; }); // two undo steps
  await edit(page, '.c', 'color', 'rgb(6, 6, 6)', 'all');
  await shownIn(page, ['hover']);
  expect(await shownIn(page, [])).toBe('rgb(6, 6, 6)');
  await page.evaluate(async () => { const l = window.__logic; l.revert(l.state.changes[0]); await new Promise((r) => l.setState({}, r)); });
  expect([await color(page, '.c'), await inline(page, '.c')]).toEqual([NEW, '']);
  // the undo steps start from the file too
  await act(page, 'undo');
  expect(await color(page, '.c')).toBe('rgb(6, 6, 6)');
  await act(page, 'undo');
  expect(await color(page, '.c')).toBe('rgb(5, 5, 5)');
  await act(page, 'undo');
  expect([await color(page, '.c'), await inline(page, '.c')]).toEqual([NEW, '']);
});

test('ForceProof_DuasGravacoes_DesfazerUmaMostraAOutra', async ({ page }) => {
  await sheet(page);
  await select(page, '.c');
  await edit(page, '.c', 'color', NEW, 'all');
  await save(page);
  await edit(page, '.c', 'color', 'rgb(6, 6, 6)', 'all');
  await save(page);
  await shownIn(page, ['hover']);
  expect(await shownIn(page, [])).toBe('rgb(6, 6, 6)');
  await rollback(page);
  expect([await color(page, '.c'), await inline(page, '.c')]).toEqual([NEW, '']);
});

test('ForceProof_DesfazerAMaisAntiga_NaoVoltaOValorDela', async ({ page }) => {
  await project(page, { body: BODY, css: SHEET, man: { styles: ['style.css', 'other.css'] }, files: [['other.css', '#o{padding:1px}']] });
  await readNodes(page);
  await edit(page, '.c', 'color', NEW, 'all');
  await save(page);
  await code(page, '#o', 'color: rgb(6, 6, 6);');
  expect((await session(page)).changes.map((c) => [c.src, Object.values(c.fromInline)])).toEqual([['other.css|#o|1', [NEW]]]);
  await save(page);
  await shownIn(page, ['hover']);
  await release(page);
  await page.evaluate(async () => { const l = window.__logic; await l.rollback(l.state.history[1]); await new Promise((r) => l.setState({}, r)); });
  expect([await inline(page, '#o'), await color(page, '#o'), await color(page, '.c')]).toEqual(['', 'rgb(6, 6, 6)', 'rgb(1, 1, 1)']);
});

test('ForceProof_LinkParaTs_FicaNoPalco', async ({ page }) => {
  // the first change is only recorded, no file has it; the second is written
  await sheet(page, BODY + '<p id="a" data-src="app.ts|.a|1">z</p>', SHEET + ' #a{margin:0}');
  await edit(page, '#a', 'color', NEW, 'one');
  await edit(page, '.c', 'color', NEW, 'all');
  await draft(page);
  await approve(page);
  await shownIn(page, ['hover']);
  expect([await inline(page, '#a'), await inline(page, '.c')]).toEqual([NEW, '']);
});

test('ForceProof_SemEstado_GravacaoComoHoje', async ({ page }) => {
  await sheet(page);
  const before = await styleText(page);
  await edit(page, '.c', 'color', NEW, 'all');
  await save(page);
  expect([await styleText(page) === before, await inline(page, '.c')]).toEqual([true, NEW]);
  await rollback(page);
  expect([await styleText(page) === before, await inline(page, '.c')]).toEqual([true, '']);
});

const THREE = '.c{color:rgb(1,1,1)} .c:hover{color:rgb(2,2,2)} .c:focus{color:rgb(3,3,3)}';
test('ForceProof_NormalHoverEFoco_OsTresGravam', async ({ page }) => {
  await sheet(page, BODY, THREE);
  await edit(page, '.c', 'color', NEW, 'all');
  await stateEdit(page, '.c', 'color', 'rgb(8, 8, 8)');
  await stateEdit(page, '.c', 'color', HOVER_NEW, { states: ['focus'] });
  await save(page);
  expect(await css(page)).toBe(`.c{color: ${NEW}} .c:hover{color: rgb(8, 8, 8)} .c:focus{color: ${HOVER_NEW}}`);
});

test('ForceProof_NormalQueOHoverEsconde_NaoRecusa', async ({ page }) => {
  // the hover round compares only what the hover changes write: the normal color of #o loses to #o:hover there, as it should
  await sheet(page, BODY, '#o{color:rgb(1,1,1)} #o:hover{color:rgb(2,2,2)} .c:hover{padding:1px} .c:not(#o):hover{color:rgb(3,3,3)}');
  await edit(page, '#o', 'color', NEW, 'one');
  await stateEdit(page, '.c', 'paddingTop', '9px');
  await stateEdit(page, '.c:not(#o)', 'color', HOVER_NEW);
  await save(page);
});

test('ForceProof_RegraDoVizinhoMarcado_NaoRecusa', async ({ page }) => {
  // the pointer is over one element at a time: `.c:hover + .c` never styles the one that is hovered
  await sheet(page, '<div class="c">x</div><div class="c">y</div><div class="c">z</div>', '.c:hover{color:rgb(2,2,2)} .c:hover + .c{color:rgb(3,3,3)}');
  await stateEdit(page, '.c', 'color', HOVER_NEW);
  expect((await session(page)).changes[0].ids).toHaveLength(3);
  await save(page);
});

test('ForceProof_RegraDeListaMudaONormal_Avisa', async ({ page }) => {
  await sheet(page, BODY + '<p class="d">z</p>', '.c{color:rgb(1,1,1)} .c:hover, .d{color:rgb(2,2,2)}');
  await stateEdit(page, '.c', 'color', HOVER_NEW);
  const log = await draft(page);
  expect(log).toContain('SIDE_EFFECT: 1 elemento fora do ajuste também muda: p.d');
  expect(log).not.toContain('NO_EFFECT');
});

for (const [name, states] of [['solto', []], ['ligado', ['hover']], ['foco', ['focus']]]) {
  test(`ForceProof_EstadoSoltoOuLigado_MesmoResultado ${name}`, async ({ page }) => {
    await sheet(page, BODY, '.c:not(:hover){color:rgb(1,1,1)} .c:hover{color:rgb(2,2,2)}');
    await edit(page, '.c', 'color', NEW, 'all');
    await stateEdit(page, '.c', 'color', HOVER_NEW);
    await act(page, 'setForce', states);
    await save(page);
    expect(await css(page)).toBe(`.c:not(:hover){color: ${NEW}} .c:hover{color: ${HOVER_NEW}}`);
  });
}

test('ForceProof_CopiasSemRestos', async ({ page }) => {
  await sheet(page);
  await stateEdit(page, '.t', 'color', HOVER_NEW);
  await act(page, 'setForce', ['focus']);
  const before = await page.evaluate(() => {
    const l = window.__logic, real = l.twinCopies.bind(l), host = l.pageRef.current;
    window.__stage = () => [...host.shadowRoot.querySelectorAll('*')].map((e) => e.getAttribute('data-layers-force'));
    window.__rounds = [];
    l.twinCopies = (ctx, sides, use) => real(ctx, sides, (live, ...copies) => {
      window.__rounds.push(copies.map((els) => [els[0].getRootNode().host, ...els].map((e) => e.getAttribute('data-layers-force')).filter(Boolean)));
      return use(live, ...copies);
    });
    return window.__stage();
  });
  await draft(page);
  const got = await page.evaluate(() => ({ stage: window.__stage(), rounds: window.__rounds, hosts: document.querySelectorAll('[data-proof-host]').length }));
  expect(got).toEqual({ stage: before, rounds: [[[], []], Array(2).fill(Array(4).fill('hover'))], hosts: 0 });
});

test('ForceProof_DepoisDeGravar_GrupoIntacto', async ({ page }) => {
  await project(page, { body: BODY, css: SHEET, man: { styles: ['style.css', 'other.css'] }, files: [['other.css', '.t{padding:1px}']] });
  await readNodes(page);
  await edit(page, '.t', 'paddingTop', '5px', 'one');
  await draft(page);
  // the edit comes while the file is written, with the panel already closed
  await page.evaluate(async () => {
    const l = window.__logic, real = l.writeText, commit = (s = {}) => new Promise((r) => l.setState(s, r));
    l.writeText = async (...args) => {
      l.writeText = real;
      await commit({ modal: null, scope: 'all', selId: l.state.nodes.find((n) => l.els[n.id].matches('.c')).id });
      l.setForce(['hover']); await commit(); l.applyEdit('color', 'rgb(9, 9, 9)'); await commit(); l.setForce([]); await commit();
      return l.writeText(...args);
    };
    await l.approve(); await commit();
  });
  expect((await session(page)).changes.map((c) => [c.states, c.ids.length])).toEqual([[['hover'], 2]]);
  expect([await readDisk(page, 'other.css'), await css(page)]).toEqual(['.t{padding:1px;\n  padding-top: 5px;}', SHEET]);
  expect(await inline(page, '.t', 'paddingTop')).toBe(''); // a state was forced while it was being saved
});

const twoLayouts = (page, text) => project(page, {
  body: BODY, css: text, man: { layouts: [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'two', name: 'Two', mock: 'two.html' }] },
  files: [['two.html', `<!doctype html><html><body><p style="color:red">a</p>${BODY}<div class="c" style="margin:1px">z</div></body></html>`]],
});
const go = async (page, id) => { await act(page, 'switchLayout', id); await loaded(page, id); await act(page); };

test('ForceProof_OutroLayout_Prova', async ({ page }) => {
  await twoLayouts(page, SHEET);
  await go(page, 'two');
  await stateEdit(page, '.c', 'color', HOVER_NEW);
  await go(page, 'main');
  await save(page);
  expect(await css(page)).toBe(SHEET.replace('.c:hover{color:rgb(2,2,2)}', `.c:hover{color: ${HOVER_NEW}}`));
});

test('ForceProof_OutroLayoutPerde_Recusa', async ({ page }) => {
  const text = '.c{color:red !important} .c:hover{color:blue}';
  await twoLayouts(page, text);
  await go(page, 'two');
  await stateEdit(page, '.c', 'color', HOVER_NEW);
  await go(page, 'main');
  expect(await draft(page)).toContain('color [Two] — NO_EFFECT');
  expect(await css(page)).toBe(text);
});

test('ForceProof_MesmaDeclaracaoNormalAquiEHoverLa_DizQuemVenceLa', async ({ page }) => {
  // one declaration of the file, so one merged change; it is of a state only in the other layout, and that is where it loses
  await twoLayouts(page, '.c{color:red} .c:hover, #o{color:blue} .c.c:hover{color:green}');
  await go(page, 'two');
  await losingHover(page);
  await go(page, 'main');
  await edit(page, '#o', 'color', NEW, 'one');
  const log = await draft(page);
  expect(log).toContain('color [Two] — NO_EFFECT');
  expect(log).toContain('vence: .c.c:hover { color: green }');
});

test('ForceProof_GravarEmAEForcarEmB_NaoTocaB', async ({ page }) => {
  await twoLayouts(page, SHEET);
  await edit(page, '.c', 'color', NEW, 'all');
  await save(page);
  await go(page, 'two');
  const styles = () => page.evaluate(() => [...window.__logic.mockRoot.querySelectorAll('*')].map((e) => e.getAttribute('style')));
  const before = await styles();
  await force(page, '.c');
  expect(await styles()).toEqual(before);
});

test('ForcePending_Recarga_VoltaInvisivel', async ({ page }) => {
  await sheet(page);
  await stateEdit(page, '.c', 'color', HOVER_NEW);
  const seq = await page.evaluate(() => { const l = window.__logic; l.writeConfig(); return l.loadSeq; });
  await act(page, 'loadProject');
  await expect.poll(() => page.evaluate((seq) => { const l = window.__logic; return l.loadedSeq > seq && l.loadedSeq === l.loadSeq; }, seq)).toBe(true);
  expect(pick((await session(page)).changes)).toEqual([{ src: '.c:hover', states: ['hover'], to: HOVER_NEW, ids: 2 }]);
  expect([await color(page, '.c'), await inline(page, '.c')]).toEqual(['rgb(1, 1, 1)', '']);
  await save(page);
  expect(await css(page)).toContain(`.c:hover{color: ${HOVER_NEW}}`);
});

// The mock of traval is a drawing with links and no classes, so it gets one element of the app: no other one is in a :hover rule.
const withButton = (files) => files.map(([f, text]) => [f, f === 'layers/mock.html' ? text.replace('</body>', '<button class="btn">x</button></body>') : text]);
for (const [fixture, file, sel, prop, value, rule] of [
  ['student-dashboard', 'style.css', '.right .leaves .teacher', 'boxShadow', 'rgb(9, 9, 9) 0px 0px 3px 0px', '.right .leaves .teacher:hover'],
  ['traval', 'src/styles/components.css', '.btn', 'color', HOVER_NEW, '.btn:hover'],
  ['vcard-portfolio', 'assets/css/style.css', '.navbar-link:not(.active)', 'color', HOVER_NEW, '.navbar-link:hover'],
]) {
  test(`ForceReal_TresProjetos ${fixture}`, async ({ page }) => {
    await connectEntries(page, fixture === 'traval' ? withButton(fixtureFiles(fixture)) : fixtureFiles(fixture));
    await act(page);
    await stateEdit(page, sel, prop, value);
    const { changes } = await session(page);
    expect(changes.map((c) => [c.src.split('|')[0], c.src.split('|')[1], c.states])).toEqual([[file, expect.stringContaining(rule), ['hover']]]);
    const log = await draft(page), res = await approve(page);
    expect(log).not.toMatch(/NO_EFFECT|UNPROVEN/);
    expect(res).toMatchObject({ stage: 'done', left: 0 });
    const was = fixtureFiles(fixture).find(([f]) => f === file)[1].split('\n'), now = (await readDisk(page, file)).split('\n');
    expect(now).toHaveLength(was.length);
    const moved = now.flatMap((l, i) => (l === was[i] ? [] : [i])), line = +changes[0].src.split('|')[2];
    expect(moved).toHaveLength(1);
    expect(moved[0]).toBeGreaterThanOrEqual(line - 1); // inside the rule, which starts at `line`
    expect(moved[0] - (line - 1)).toBeLessThanOrEqual(3);
    expect(now[moved[0]]).toContain(value);
  });
}
