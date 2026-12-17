import { test, expect } from '@playwright/test';

// Page selection reaches the layer tree (fixtures/sync.html).
const LY = '#edx [data-sec="ly"]';
const row = (page) => page.locator('#edx-tree .lt-r.is-sel');

async function open(page, query = '') {
  await page.goto('/fixtures/sync.html' + query);
  await page.evaluate(() => window.ve.toggle(true));
  await expect(page.locator('#edx')).toBeVisible();
}
const select = (page, css) => page.evaluate((s) => window.ve.select(document.querySelector(s)), css);
const scrollPanel = (page, y) => page.locator('#edx-body').evaluate((n, v) => { n.scrollTop = v; return n.scrollTop; }, y);
const panelTop = (page) => page.locator('#edx-body').evaluate((n) => n.scrollTop);
async function closeSection(page) {   // the toggle event is async: wait until the editor has taken it
  await page.locator(LY).evaluate((d) => new Promise((done) => { d.addEventListener('toggle', () => setTimeout(done), { once: true }); d.open = false; }));
}

test('Selecao_ElementoComum_LinhaVisivelNoPainel', async ({ page }) => {
  await open(page);
  await page.click('#p1');
  await expect(row(page)).toContainText('p#p1');
  await expect(row(page)).toBeInViewport();
});

test('Selecao_PainelRoladoNoInspetor_VoltaParaALinha', async ({ page }) => {
  await open(page);
  await select(page, '#p2');   // the inspector exists, so the panel can scroll past the tree
  expect(await scrollPanel(page, 1e6)).toBeGreaterThan(0);
  await expect(row(page)).not.toBeInViewport();
  await page.click('#p1');
  await expect(row(page)).toContainText('p#p1');
  await expect(row(page)).toBeInViewport({ ratio: 0.9 });
});

test('Selecao_SecaoCamadasFechada_Abre', async ({ page }) => {
  await open(page);
  await closeSection(page);
  await page.click('#p1');
  await expect(page.locator(LY)).toHaveJSProperty('open', true);
  await expect(row(page)).toContainText('p#p1');
  await expect(row(page)).toBeInViewport();
});

test('Selecao_InternoDeSvg_MarcaOSvg', async ({ page }) => {
  await open(page);
  await select(page, '#ico path');
  await expect(row(page)).toContainText('svg#ico');
  await expect(row(page)).toBeInViewport();
});

test('Selecao_DentroDeWhole_MarcaOContainer', async ({ page }) => {
  await open(page);
  await select(page, '.mini span');
  await expect(row(page)).toContainText('div.mini');
  await expect(row(page)).toBeInViewport();
});

test('Selecao_ForaDasEtapas_AbreOGrupo', async ({ page }) => {
  await open(page);
  await page.click('body > header b');
  await expect(row(page)).toContainText('Marca');
  await expect(row(page)).toBeInViewport();
});

test('Selecao_Filho420DaLista_TemLinha', async ({ page }) => {
  await open(page);
  await select(page, '#long li:nth-child(420)');
  await expect(row(page)).toHaveCount(1);
  await expect(row(page)).toContainText('item 420');
  await expect(row(page)).toBeInViewport();
  await expect(page.locator('#edx-tree .lt-more')).toHaveText('+ 49');
});

test('Selecao_ComBuscaAtiva_FixaNoTopo', async ({ page }) => {
  await open(page);
  await page.fill('#edx-q', 'alfa');
  const found = await page.locator('#edx-ly-n').textContent();
  await page.click('#p2');
  await expect(page.locator('#edx-tree .lt-r').first()).toHaveClass(/is-sel/);
  await expect(page.locator('#edx-tree .lt-r').first()).toContainText('p#p2');
  await expect(row(page)).toBeInViewport();
  await expect(page.locator('#edx-ly-n')).toHaveText(found);   // the pinned row is not a find
});

test('Busca_EnterComSelecaoFixa_SelecionaOPrimeiroAchado', async ({ page }) => {
  await open(page);
  await select(page, '#p2');
  await page.fill('#edx-q', 'alfa dois');
  await page.press('#edx-q', 'Enter');
  await expect(row(page)).toContainText('alfa dois');
});

test('Selecao_PorTecla_NaoRolaOPainel', async ({ page }) => {
  await open(page);
  await page.click('#p1');
  const y = await scrollPanel(page, 200);
  expect(y).toBeGreaterThan(0);
  await page.keyboard.press('Tab');
  await expect(row(page)).toContainText('p#p2');
  expect(await panelTop(page)).toBe(y);
});

test('Selecao_PorTecla_SecaoFechada_ContinuaFechada', async ({ page }) => {
  await open(page);
  await page.click('#p1');
  await closeSection(page);
  await page.keyboard.press('Tab');
  await expect(page.locator('#edx-el-n')).toContainText('p ·');
  await expect(page.locator(LY)).toHaveJSProperty('open', false);
});

test('Selecao_PeloClique_NaoTiraOFocoDaPagina', async ({ page }) => {
  await open(page);
  await page.click('#p1');
  await expect(row(page)).toContainText('p#p1');
  expect(await page.evaluate(() => !!document.activeElement.closest('#edx'))).toBe(false);
});

test('Selecao_MesmoElementoDepoisDeRecolher_VoltaALinha', async ({ page }) => {
  await open(page);
  await page.click('#p1');
  await page.click('#edx [data-x="lycol"]');
  await expect(row(page)).toHaveCount(0);
  await page.click('#p1');
  await expect(row(page)).toContainText('p#p1');
  await expect(row(page)).toBeInViewport();
});

test('Selecao_Varios_SegueOUltimoClicado', async ({ page }) => {
  await open(page);
  await page.click('#p1');
  await page.click('#long li:nth-child(300)', { modifiers: ['Shift'] });
  await expect(row(page)).toHaveCount(2);
  await expect(row(page).filter({ hasText: 'item 300' })).toBeInViewport();
});

test('Arvore_DuploCliqueNaLinhaSelecionada_AindaRecolhe', async ({ page }) => {
  await open(page);
  await page.click('#p1');
  const list = page.locator('#edx-tree .lt-r', { hasText: 'ul#alfas' });
  await list.click();
  await expect(list).toHaveAttribute('aria-expanded', 'false');
  await page.waitForTimeout(600);   // apart from the first click: two single clicks, then a double one
  await list.dblclick();
  await expect(list).toHaveAttribute('aria-expanded', 'true');
});

test('Selecao_SoTextos_PainelRolado_VoltaParaALinha', async ({ page }) => {
  await open(page);
  await page.click('#edx [data-x="tx"]');
  await select(page, '#p2');
  const line = page.locator('#edx-tree .lt-r.is-sel');
  expect(await scrollPanel(page, 1e6)).toBeGreaterThan(0);
  await expect(line).not.toBeInViewport();
  await page.click('#p1');
  await expect(line).toContainText('Primeiro');
  await expect(line).toBeInViewport();
});

test('Selecao_SoTextos_SecaoFechada_AbreNaLinha', async ({ page }) => {
  await open(page);
  await page.click('#edx [data-x="tx"]');
  await closeSection(page);
  await page.click('#p1');
  await expect(page.locator(LY)).toHaveJSProperty('open', true);
  await expect(page.locator('#edx-tree .lt-r.is-sel')).toBeInViewport();
});

test('SoTextos_DesligarComSecaoFechada_ContinuaFechada', async ({ page }) => {
  await open(page);
  await page.click('#p1');
  await page.click('#edx [data-x="tx"]');
  await closeSection(page);
  await page.click('#edx [data-x="tx"]');   // in the summary: not a page pick, the section stays as the owner left it
  await expect(page.locator('#edx [data-x="tx"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator(LY)).toHaveJSProperty('open', false);
});

// Tree row to page (pageNav.show in the fixture; ?parts adds a part engine).
const line = (page, name) => page.locator('#edx-tree .lt-r', { hasText: name });
const note = (page) => page.locator('#edx-st');
function watch(page) { const errors = []; page.on('pageerror', (e) => errors.push(e.message)); return errors; }

test('Linha_ElementoOculto_ShowAbreEMostra', async ({ page }) => {
  await open(page);
  await expect(line(page, 'div#slide').locator('.lt-off')).toHaveText('oculto');
  await line(page, 'div#slide').click();
  await expect(page.locator('#slide')).toBeVisible();
  await expect(page.locator('#slide')).toBeInViewport();
  await expect(line(page, 'div#slide').locator('.lt-off')).toHaveCount(0);
  await expect(note(page)).not.toContainText('Oculto');
});

test('Linha_ShowDevolveFalse_AvisaQuemEsconde', async ({ page }) => {
  await open(page);
  await line(page, 'div#never').click();
  await expect(note(page)).toContainText('Oculto na página por div#never');
});

test('Linha_SelecaoSeguinte_LimpaOAviso', async ({ page }) => {
  await open(page);
  for (const next of [() => line(page, 'p#p1').click(), () => page.click('#p2')]) {   // a row, then a page click
    await line(page, 'div#never').click();
    await expect(note(page)).toContainText('Oculto na página por div#never');
    await next();
    await expect(note(page)).not.toContainText('Oculto');
  }
});

test('Linha_OcultoPorAncestral_NomeiaOAncestral', async ({ page }) => {
  await open(page);
  await select(page, '#deep');
  await expect(note(page)).toContainText('Oculto na página por div.gal-a');
});

test('Linha_ShowNuncaResolve_RolaEmAte2s', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await line(page, 'div#hang').click();
  // waitForFunction checks every frame; a locator assertion polls too coarsely to time a 2 s cap
  await page.waitForFunction(() => document.querySelector('#edx-st').textContent.includes('Oculto na página por div#hang'), null, { timeout: 2500 });
  expect(errors).toEqual([]);
});

test('Linha_ShowRejeita_SemErroNaoTratado', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await line(page, 'div#rej').click();
  await expect(note(page)).toContainText('Oculto na página por div#rej');
  expect(errors).toEqual([]);
});

test('Linha_OcultaNaEtapaAtual_TemMarcador', async ({ page }) => {
  await open(page, '?parts');
  await expect(line(page, 'div#never').locator('.lt-off')).toHaveAttribute('title', 'Oculto na página');
  await expect(line(page, 'p#p1').locator('.lt-off')).toHaveCount(0);
  await line(page, 'Dois').locator('[data-lt="tog"]').click();
  await expect(line(page, 'div#far')).toHaveCount(1);   // hidden like the others, but its part is not the current one
  await expect(line(page, 'div#far').locator('.lt-off')).toHaveCount(0);
  await expect(line(page, 'p#p3').locator('.lt-off')).toHaveCount(0);
  await expect(line(page, 'Dois').locator('.lt-off')).toHaveCount(0);
});

test('Linha_VisibilidadeEOpacidade_ContamComoOculto', async ({ page }) => {
  await open(page);
  await expect(line(page, 'div#veil').locator('.lt-off')).toHaveCount(1);
  await expect(line(page, 'div#ghost').locator('.lt-off')).toHaveCount(1);
  await expect(line(page, 'div#flat').locator('.lt-off')).toHaveCount(0);   // no box of its own, its content is on screen
});

test('Linha_ShowTrocaOElemento_RolaAteONovo', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await line(page, 'div#swap').click();
  await expect(page.locator('#swap')).toBeInViewport();
  await expect(line(page, 'div#swap').locator('.lt-off')).toHaveCount(0);
  await line(page, 'p#p1').click();
  await line(page, 'div#swap').click();   // the row holds the new element
  await expect(line(page, 'div#swap')).toHaveClass(/is-sel/);
  expect(errors).toEqual([]);
});

test('Linha_ShowTrocaOElemento_FocoFicaNaLinha', async ({ page }) => {
  await open(page);
  await line(page, 'div#swap').press('Enter');
  await expect(page.locator('#swap')).toBeInViewport();
  await expect(line(page, 'div#swap').locator('.lt-off')).toHaveCount(0);
  await expect(line(page, 'div#swap')).toBeFocused();
});

test('Linha_ShowTrocaOContainer_MantemALinhaAberta', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {   // a host that redraws the whole group when it opens it
    const g = document.querySelector('.gal-a'), c = g.cloneNode(true); c.style.display = 'block';
    window.redraw = () => g.replaceWith(c);
  });
  await line(page, 'div.gal-a').locator('[data-lt="tog"]').click();
  await line(page, 'p#deep').click();
  await expect(page.locator('#deep')).toBeVisible();
  await expect(line(page, 'p#deep')).toHaveClass(/is-sel/);
  await expect(line(page, 'p#deep').locator('.lt-off')).toHaveCount(0);
});

test('Linha_CliqueNaPaginaDuranteShow_NaoVoltaAoAnterior', async ({ page }) => {
  await open(page);
  await line(page, 'div#late').click();
  await page.click('#p1');
  await expect(page.locator('#late')).toBeVisible();
  await page.waitForTimeout(400);   // past the pending reveal and any smooth scroll it would start
  await expect(page.locator('#p1')).toBeInViewport();
  await expect(page.locator('#late')).not.toBeInViewport();
});

test('Linha_CaminhoDuranteShow_NaoVoltaAoAnterior', async ({ page }) => {
  await open(page);
  await line(page, 'div#late').click();
  await page.click('#edx-crumb [data-x="crumb"][data-n="1"]');   // the parent, from the path: a pick without a jump
  await expect(row(page)).toContainText('section#one');
  await expect(page.locator('#late')).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.locator('#late')).not.toBeInViewport();
});

test('Linha_DesmarcarDuranteShow_SemAvisoAtrasado', async ({ page }) => {
  await open(page);
  await line(page, 'div#hang').click();
  await page.click('#edx [data-x="none"]');
  await page.waitForTimeout(2300);   // past the 2 s cap
  await expect(row(page)).toHaveCount(0);
  await expect(note(page)).not.toContainText('Oculto');
});

test('Linha_OutraEtapa_TrocaEMostra', async ({ page }) => {
  await open(page, '?parts');
  await line(page, 'Dois').locator('[data-lt="tog"]').click();
  await line(page, 'p#p3').click();
  await expect(page.locator('#p3')).toBeInViewport();
});

test('Menu_CamadasSobOCursor_AbreNaLinha', async ({ page }) => {
  await open(page);
  await closeSection(page);
  await page.click('#p1', { button: 'right' });
  await expect(page.locator(LY)).toHaveJSProperty('open', true);
  await expect(row(page)).toContainText('p#p1');
  await expect(row(page)).toBeInViewport();
  await expect(page.locator('#edx-cm')).toBeVisible();   // the jump must not close the menu
});

test('Menu_CamadasNoJaSelecionado_AbreNaLinha', async ({ page }) => {
  await open(page);
  await select(page, '#alfas');
  await closeSection(page);
  await page.click('#alfas li:first-child', { button: 'right' });   // the selection is on the way: it keeps
  await expect(page.locator(LY)).toHaveJSProperty('open', true);
  await expect(row(page)).toContainText('ul#alfas');
  await expect(row(page)).toBeInViewport();
  await expect(page.locator('#edx-cm')).toBeVisible();
});

// A host without pageNav.show (?noshow): the page may show the element only once the editor's scroll gets there.
const settled = (page) => page.waitForTimeout(1900);   // past the 1.5 s cap on the scroll wait, and its two frames

for (const [name, id, pick] of [
  ['Viewport', 'fade', (page) => line(page, 'div#fade').click()],
  ['RoladorInterno', 'boxfade', (page) => select(page, '#boxfade')],
]) {
  test(`Linha_SemShow_ApareceAoRolarNo${name}_SemAvisoNemMarcador`, async ({ page }) => {
    await open(page, '?noshow');
    await pick(page);
    await expect(page.locator('#' + id)).toHaveCSS('opacity', '1');
    await expect(page.locator('#' + id)).toBeInViewport();
    await settled(page);
    await expect(line(page, 'div#' + id)).toHaveClass(/is-sel/);
    await expect(line(page, 'div#' + id).locator('.lt-off')).toHaveCount(0);
    await expect(note(page)).not.toContainText('Oculto');
  });
}

test('Linha_SemShow_ContinuaOculto_AvisaQuandoARolagemAssenta', async ({ page }) => {
  await open(page, '?noshow');
  await page.evaluate(() => {
    addEventListener('scrollend', () => { window.ended = performance.now(); });
    new MutationObserver(() => { if (!window.warned && document.querySelector('#edx-st').textContent.startsWith('Oculto na')) window.warned = performance.now(); }).observe(document.querySelector('#edx-st'), { childList: true, characterData: true, subtree: true });
  });
  await line(page, 'div#dim').click();
  await expect(note(page)).toContainText('Oculto na página por div#dim');
  await expect(line(page, 'div#dim').locator('.lt-off')).toHaveCount(1);
  const [ended, warned] = await page.evaluate(() => [window.ended, window.warned]);
  expect(warned - ended).toBeGreaterThanOrEqual(0);   // judged after the scroll, not as it starts
  expect(warned - ended).toBeLessThan(300);   // by its end, not by the cap
});

test('Linha_SemShow_DisplayNone_AvisaNaHora', async ({ page }) => {
  await open(page, '?noshow');
  await line(page, 'div#never').click();
  await page.waitForFunction(() => document.querySelector('#edx-st').textContent.includes('Oculto na página por div#never'), null, { timeout: 700 });
});

test('Linha_SemShow_SoTextos_ContinuaOculto_Avisa', async ({ page }) => {   // the click writes its own status first
  await open(page, '?noshow');
  await page.click('#edx [data-x="tx"]');
  await line(page, 'nunca aparece').click();
  await expect(note(page)).toContainText('Oculto na página por div#dim');
});

// clicks the row of `first`, then `then` while the scroll it started is still running
const during = (page, first, then) => page.evaluate(async ([a, b]) => {
  const rows = () => [...document.querySelectorAll('#edx-tree .lt-r')], find = (t) => rows().find((r) => r.textContent.includes(t));
  find(a).click();
  await new Promise((done) => setTimeout(done, 80));
  const r = find(b.row);
  (b.part ? r.querySelector(b.part) : r).click();
}, [first, then]);

test('Linha_SemShow_StatusEscritoNaEspera_NaoEhCoberto', async ({ page }) => {
  await open(page, '?noshow');
  await during(page, 'div#dim', { row: 'p#p1', part: '[data-lt="eye"]' });
  await expect(note(page)).toContainText('Oculto (');
  await settled(page);
  await expect(note(page)).not.toContainText('Oculto na página');
});

test('Linha_SemShow_OutraLinhaNaEspera_SemAvisoDaAnterior', async ({ page }) => {
  await open(page, '?noshow');
  await during(page, 'div#dim', { row: 'p#p1' });
  await settled(page);
  await expect(row(page)).toContainText('p#p1');
  await expect(note(page)).not.toContainText('Oculto');
});

test('Linha_ColarDuranteShow_NaoVoltaAoAnterior', async ({ page }) => {   // a paste sets the selection without a pick
  await open(page);
  await page.evaluate(() => {   // the slow element inside a list below the fold: a list takes the paste
    const ul = document.createElement('ul'); ul.id = 'tail'; ul.innerHTML = '<li>cauda</li>';
    ul.append(document.getElementById('late')); document.getElementById('one').append(ul);
  });
  await select(page, '#tail li');
  await expect(row(page)).toContainText('cauda');
  await page.keyboard.press('Control+c');
  await page.evaluate(() => scrollTo(0, 0));
  await line(page, 'div#late').click();
  await page.waitForTimeout(100);   // into the 600 ms show
  await page.keyboard.press('Control+v');
  await expect(note(page)).toContainText('Colado em ul');
  await expect(page.locator('#late')).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.locator('#late')).not.toBeInViewport();
});

// Deep rows: what follows the name is fixed width, so past some indent it no longer fits the panel.
const deepPage = (page) => page.evaluate(() => {   // a hidden element 15 levels down, with text, an attribute and children
  let h = `<p id="leaf" title="dica" style="display:none">texto do fundo ${'<span>um</span>'.repeat(120)}</p>`;   // a three-digit count
  for (let i = 0; i < 14; i++) h = `<div class="nivel">${h}</div>`;
  document.getElementById('one').insertAdjacentHTML('afterbegin', h);
});
const reachable = (part) => part.evaluate((n) => {   // both ends on screen once the tree scrolls to it, not clipped by its row
  n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const r = n.getBoundingClientRect();
  return [r.left + 2, r.right - 2].every((x) => n.contains(document.elementFromPoint(x, r.y + r.height / 2)));
});

for (const [mode, parts] of [['Camadas', ['.lt-off', 'em', '.lt-e', '[data-lt="eye"]']], ['SoTextos', ['.lt-off', 'em:not(.edx-txm em)', '.edx-txs', '[data-lt="edit"]']]]) {
  test(`Arvore_LinhaFunda_${mode}_MarcadorContagemEControleAlcancaveis`, async ({ page }) => {
    await open(page);
    await deepPage(page);
    if (mode === 'SoTextos') await page.click('#edx [data-x="tx"]');
    await select(page, '#leaf');
    const deep = page.locator('#edx-tree .lt-r.is-sel').first();   // text mode: its attribute row is marked too
    await expect(deep).toContainText('p#leaf');
    if (mode === 'Camadas') await deep.locator('[data-lt="eye"]').evaluate((b) => b.click());   // an edit adds the draft dot
    for (const part of parts) expect(await reachable(deep.locator(part)), part).toBe(true);
  });
}

test('Arvore_NomesLongos_SemRolagemLateral', async ({ page }) => {   // the name and the text shrink: only what cannot shrink widens a row
  await open(page);
  await page.evaluate(() => { document.getElementById('p1').className = 'um-nome-de-classe-muito-comprido-que-nao-cabe-de-jeito-nenhum-na-largura-do-painel'; document.getElementById('p2').textContent = 'texto corrido '.repeat(30); });
  for (const tx of [false, true]) {
    if (tx) await page.click('#edx [data-x="tx"]');
    await select(page, '#p2');
    await expect(row(page)).toContainText('p#p2');
    expect(await page.locator('#edx-tree').evaluate((t) => t.scrollWidth - t.clientWidth)).toBeLessThanOrEqual(0);
  }
});

// A row skipped by content-visibility must not keep the tree as wide as when it was last drawn.
const sideways = (page) => page.locator('#edx-tree').evaluate((t) => t.scrollWidth - t.clientWidth);
const treeWidth = (page) => page.locator('#edx-tree').evaluate((t) => t.clientWidth);
const scrollThrough = (page) => page.locator('#edx-tree').evaluate(async (t) => {   // every row drawn once at this width, then back to the top
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  for (let y = 0; y < t.scrollHeight; y += t.clientHeight / 2) { t.scrollTop = y; await frame(); await frame(); }
  t.scrollTop = 0; await frame(); await frame();
});
async function drawnThrough(page) {   // a long stage, drawn through
  await open(page);
  await page.evaluate(() => document.getElementById('p2').insertAdjacentHTML('afterend', '<p>mais um</p>'.repeat(150)));
  await select(page, '#p1');
  await expect(row(page)).toContainText('p#p1');
  await scrollThrough(page);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
}

const treeTop = (page) => page.locator('#edx-tree').evaluate((t) => t.scrollTop);
async function dragGrip(page, dx) {
  const g = await page.locator('#edx .edx-grip').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 4 });
  await page.mouse.up();
}

test('Arvore_PainelEstreitadoPelaAlca_SemRolagemLateral', async ({ page }) => {
  await drawnThrough(page);
  await page.locator('#edx-tree').evaluate((t) => new Promise((done) => { t.scrollTop = 1200; requestAnimationFrame(() => requestAnimationFrame(done)); }));
  const was = await treeWidth(page), top = await treeTop(page);
  await dragGrip(page, 40);
  expect(await treeWidth(page)).toBe(was - 40);
  await expect.poll(() => sideways(page)).toBeLessThanOrEqual(0);
  expect(await treeTop(page)).toBe(top);
});

test('Arvore_JanelaEstreitada_SemRolagemLateral', async ({ page }) => {   // up to 900px wide the panel is a sheet, as wide as the window
  await page.setViewportSize({ width: 800, height: 900 });
  await drawnThrough(page);
  const was = await treeWidth(page);
  await page.setViewportSize({ width: 600, height: 900 });
  await expect.poll(() => treeWidth(page)).toBeLessThan(was);
  await expect.poll(() => sideways(page)).toBeLessThanOrEqual(0);
});

test('Arvore_PainelEstreitadoComCampoAberto_CampoFica', async ({ page }) => {
  await drawnThrough(page);
  await page.click('#edx [data-x="tx"]');
  await line(page, 'Primeiro par').dblclick();
  const field = page.locator('#edx-tree .edx-txed textarea, #edx-tree .edx-txed input').first();
  await scrollThrough(page);
  await field.fill('digitado');
  await dragGrip(page, 40);
  await expect.poll(() => sideways(page)).toBeLessThanOrEqual(0);
  await expect(field).toHaveValue('digitado');
  await expect(field).toBeFocused();
});
