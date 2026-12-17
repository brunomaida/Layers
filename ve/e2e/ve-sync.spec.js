import { test, expect } from '@playwright/test';

// Page selection reaches the layer tree (fixtures/sync.html).
const LY = '#edx [data-sec="ly"]';
const row = (page) => page.locator('#edx-tree .lt-r.is-sel');

async function open(page) {
  await page.goto('/fixtures/sync.html');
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
  const line = page.locator('#edx-txl .lt-r.is-sel');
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
  await expect(page.locator('#edx-txl .lt-r.is-sel')).toBeInViewport();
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
