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
