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
    const [rule] = window.LayersCore.parseSheet('', sel + ' {}', 0, { soloRoot: l.soloRoot });
    const hit = () => all.filter((e) => e.matches(rule.match)).map((e) => e.id);
    const id = l.state.selId;
    return {
      short: all.filter((e) => e.matches(l.scopedSelector(id))).map((e) => e.id),
      plain: l.withForce(null, null, null, [], hit),
      forced: hit(),
    };
  }, changes[0].scopedSel);
  // the short selector reaches only #o too, so it was passed over for not carrying the state
  expect(got).toEqual({ short: ['o'], plain: [], forced: ['o'] });
});
