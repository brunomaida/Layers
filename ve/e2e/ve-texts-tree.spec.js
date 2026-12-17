import { test, expect } from '@playwright/test';

// "Só textos" drawn on the layer tree (fixtures/texts.html; sync.html for the page-to-row cases).
const LY = '#edx [data-sec="ly"]', TREE = '#edx-tree', ROWS = TREE + ' .lt-r', TEXTS = ROWS + '[data-tn]';
const named = (page, name) => page.locator(`${ROWS}:has(> b:text-is("${name}"))`);
const valued = (page, text) => page.locator(TEXTS).filter({ hasText: text });
const picked = (page) => page.locator(ROWS + '.is-sel');
const toggle = (page) => page.click('#edx [data-x="tx"]');
const fold = (page, name) => named(page, name).locator('[data-lt="tog"]').click();
const select = (page, css) => page.evaluate((s) => (window.veTexts || window.ve).select(document.querySelector(s)), css);
const openNames = (page) => page.locator(ROWS + '[aria-expanded="true"] > b').allTextContents();
function watch(page) { const errors = []; page.on('pageerror', (e) => errors.push(e.message)); return errors; }

async function open(page, query = '') {
  await page.goto('/fixtures/texts.html?owner' + query);
  await page.click('#ve-open');
  await expect(page.locator('#edx')).toBeVisible();
}
async function openText(page, query) { await open(page, query); await toggle(page); }
async function openSync(page) {
  await page.goto('/fixtures/sync.html');
  await page.evaluate(() => window.ve.toggle(true));
  await expect(page.locator('#edx')).toBeVisible();
  await toggle(page);
}
async function closeSection(page) {
  await page.locator(LY).evaluate((d) => new Promise((done) => { d.addEventListener('toggle', () => setTimeout(done), { once: true }); d.open = false; }));
}

test('SoTextos_Ligar_AbreAEtapaAtualAteOsTextos', async ({ page }) => {
  await openText(page);
  await expect(page.locator(TREE)).toBeVisible();
  await expect(page.locator('#edx-txl')).toHaveCount(0);   // the old list is gone
  await expect(page.locator(ROWS + '.is-tx')).toHaveCount(4);   // the four texts of section#hero
  await expect(page.locator(TEXTS)).toHaveCount(4);
  await expect(page.locator(ROWS + '.is-tx .edx-txv')).toHaveText(['Bem-vindo', 'Vamos falar?', 'Vamos falar?', 'Começar']);
  await expect(named(page, 'section#list')).toHaveAttribute('aria-expanded', 'false');
  await expect(named(page, 'section#form')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator(TREE + ' .lt-g')).toHaveCount(0);   // flat rows in text mode
});

test('SoTextos_LinhaComTexto_CianoComSeloELapisSemChip', async ({ page }) => {
  await openText(page);
  const h1 = named(page, 'h1');
  await expect(h1.locator('b')).toHaveCSS('color', 'rgb(46, 230, 214)');
  await expect(h1.locator('.edx-txs')).toHaveText('site');
  await expect(h1.locator('[data-lt="edit"]')).toHaveCount(1);
  await expect(h1.locator('[data-lt="eye"]')).toHaveCount(0);
  await expect(h1.locator('.edx-txk')).toHaveCount(0);
  await expect(named(page, 'a.btn').locator('.edx-txm em')).toHaveText('×3');
  await expect(named(page, 'header.hero').locator('[data-lt="eye"]')).toHaveCount(1);
});

test('SoTextos_MudarDeEtapa_AbreANovaEFechaAAutoAberta', async ({ page }) => {
  await openText(page, '&parts');
  await expect(page.locator(TEXTS)).toHaveCount(4);
  await fold(page, 'section#list');   // by hand
  await expect(named(page, 'section#list')).toHaveAttribute('aria-expanded', 'true');
  await page.evaluate(() => window.veGo(2));
  await expect(named(page, 'section#form')).toHaveAttribute('aria-expanded', 'true');
  await expect(named(page, 'section#hero')).toHaveAttribute('aria-expanded', 'false');
  await expect(named(page, 'section#list')).toHaveAttribute('aria-expanded', 'true');
  for (const v of ['E-mail', 'voce@empresa.com', '✉', 'Enviar', 'sem nome acessível', 'Logo']) await expect(valued(page, v)).toHaveCount(1);
});

test('SoTextos_MudarDeEtapa_MantemOCaminhoDoSelecionado', async ({ page }) => {
  await openText(page, '&parts');
  await select(page, '#hero nav > a');
  await page.evaluate(() => window.veGo(2));
  await expect(named(page, 'section#form')).toHaveAttribute('aria-expanded', 'true');
  await expect(named(page, 'nav')).toHaveAttribute('aria-expanded', 'true');
  await expect(picked(page)).toContainText('Vamos falar?');
});

test('SoTextos_LinhaSemTexto_Apagada', async ({ page }) => {
  await openText(page);
  const header = named(page, 'header.hero');
  await expect(header).toHaveClass(/is-dim/);
  await expect(header.locator('b')).toHaveCSS('opacity', '0.32');
  await expect(named(page, 'h1').locator('b')).toHaveCSS('opacity', '1');
  await expect(named(page, 'section#hero').locator('b')).toHaveCSS('opacity', '1');   // a part row is never dimmed
  await header.click();
  await expect(header).toHaveClass(/is-sel/);
});

test('SoTextos_Fechada_MostraContagem', async ({ page }) => {
  await openText(page);
  await expect(named(page, 'section#form').locator('> em')).toHaveText('6 textos');
  await expect(named(page, 'section#hero').locator('> em')).toHaveText('4');   // a part row shows its total
  await expect(named(page, 'Fora das etapas').locator('> em')).toHaveText('1 texto');
  await fold(page, 'nav');
  await expect(named(page, 'nav').locator('> em')).toHaveText('1 texto');
  await fold(page, 'header.hero');
  await expect(named(page, 'header.hero').locator('> em')).toHaveText('4 textos');
});

test('SoTextos_Atributo_LinhaFilhaComChip', async ({ page }) => {
  await openText(page, '&parts');
  await page.evaluate(() => window.veGo(2));
  await expect(page.locator(TEXTS)).toHaveCount(6);   // every text of section#form: the kinds switched off are dim, not absent
  const input = named(page, 'input#em'), attr = valued(page, 'voce@empresa.com');
  await expect(attr.locator('.edx-txk.is-attr')).toHaveText('PH');
  await expect(input).not.toContainText('voce@empresa.com');
  await expect(input).toHaveAttribute('aria-expanded', 'true');
  expect(Number(await attr.getAttribute('aria-level'))).toBe(Number(await input.getAttribute('aria-level')) + 1);
  await attr.click();
  await expect(input).toHaveClass(/is-sel/);
  await expect(attr).toBeFocused();   // the row clicked keeps the focus
  await expect(attr).toHaveClass(/is-sel/);
  await expect(picked(page)).toHaveCount(2);   // the element's row and its attribute's, nothing else
  await attr.press('ArrowLeft');   // to its element, which stays open
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute('aria-expanded', 'true');
});

test('SoTextos_TipoDesligado_ApagaSemSumir', async ({ page }) => {
  await openText(page);
  const link = named(page, 'a').first();
  await expect(link).toHaveClass(/is-tx/);
  await page.click('#edx [data-x="txtypes"]');
  await page.click('#edx [data-x="txf"][data-v="link"]');
  await expect(link).toHaveClass(/is-dim/);
  await expect(link).not.toHaveClass(/is-tx/);
  await expect(link).toHaveAttribute('data-tn', /\d+/);
  await select(page, '#hero nav > a');
  await expect(link).toHaveClass(/is-tx/);   // the selected one is always lit
});

test('SoTextos_SemTraducao_ApagaQuemTemTraducao', async ({ page }) => {
  await openText(page);
  await page.click('#edx-txm');
  await expect(named(page, 'h1')).toHaveClass(/is-dim/);
  await expect(named(page, 'h1')).toContainText('Welcome');   // the list moves to the other language
  await expect(valued(page, 'sem EN')).toHaveClass(/is-tx/);
});

test('SoTextos_Busca_ResultadosPlanos', async ({ page }) => {
  await openText(page);
  await page.fill('#edx-txq', 'falar');
  await expect(page.locator(ROWS)).toHaveCount(3);
  await expect(page.locator(TEXTS)).toHaveCount(3);
  await expect(page.locator(ROWS + ' small').first()).toHaveText('section#hero · header.hero › nav › a');
  await expect(page.locator('#edx-ly-n')).toHaveText('3 achados');
  await page.press('#edx-txq', 'Enter');
  await expect(picked(page)).toContainText('Vamos falar?');
  await page.fill('#edx-txq', 'nada disso');
  await expect(page.locator(ROWS)).toHaveCount(1);   // the selection alone stays, on top
  await expect(page.locator(ROWS)).toHaveClass(/is-sel/);
  await expect(page.locator(TREE)).toContainText('Nada encontrado.');
});

test('SoTextos_BuscaComSelecao_FixaNoTopoEEnterPegaOPrimeiroAchado', async ({ page }) => {
  await openText(page);
  await select(page, '#list .chips li:nth-child(2)');
  await page.fill('#edx-txq', 'falar');
  await expect(page.locator(ROWS).first()).toHaveClass(/is-sel/);
  await expect(page.locator(ROWS).first()).toContainText('Seguro');
  await expect(page.locator('#edx-ly-n')).toHaveText('3 achados');   // the pinned row is not a find
  await page.press('#edx-txq', 'Enter');
  await expect(picked(page)).toContainText('Vamos falar?');
});

test('SoTextos_Conteiner_ContornaOPrimeiroTexto', async ({ page }) => {
  await openText(page);
  await select(page, '#hero div.ctas');
  await expect(picked(page)).toContainText('div.ctas');
  await expect(page.locator(ROWS + '.is-first')).toHaveAttribute('data-tn', /\d+/);
  await expect(page.locator(ROWS + '.is-first')).toContainText('a.btn');
  await select(page, '#form form');   // in a closed part: opened down to the first text
  await expect(picked(page)).toContainText('form#f');
  await expect(page.locator(ROWS + '.is-first')).toContainText('E-mail');
  await expect(page.locator(ROWS + '.is-first')).toBeInViewport();
});

test('SoTextos_DuploCliqueNoConteinerFechado_FicaAberto', async ({ page }) => {
  await openText(page);
  const list = named(page, 'section#list');
  await list.dblclick();   // the first click opens it down to its first text
  await expect(list).toHaveAttribute('aria-expanded', 'true');
  await page.waitForTimeout(600);   // apart from the pair above
  await list.dblclick();
  await expect(list).toHaveAttribute('aria-expanded', 'false');
});

test('SoTextos_HostTrocaOElementoFocado_FocoFicaNaArvore', async ({ page }) => {
  await openText(page);
  await named(page, 'h1').press(' ');   // Enter opens the editor on a text row
  const drawn = await named(page, 'h1').elementHandle();
  await page.evaluate(() => { const h = document.querySelector('#hero h1'); h.replaceWith(h.cloneNode(true)); window.veRender(); });
  await page.waitForFunction((row) => !row.isConnected, drawn);   // the tree was drawn anew
  await expect(named(page, 'h1')).toHaveClass(/is-tx/);
  expect(await page.evaluate(() => !!document.activeElement.closest('#edx-tree'))).toBe(true);
});

test('SoTextos_AlcaDeAltura_MudaAArvore', async ({ page }) => {
  await openText(page);
  const height = () => page.locator(TREE).evaluate((n) => n.offsetHeight), before = await height();
  await page.locator('#edx .edx-vgrip').press('ArrowDown');
  expect(await height()).toBe(before + 10);
});

test('SoTextos_Desligar_MantemAbertos', async ({ page }) => {
  await openText(page);
  await fold(page, 'section#list');
  await expect(named(page, 'section#list')).toHaveAttribute('aria-expanded', 'true');
  const before = await openNames(page);
  expect(before).toContain('nav');
  await toggle(page);
  await expect(page.locator(ROWS + '.is-tx, ' + ROWS + '.is-dim')).toHaveCount(0);
  expect(await openNames(page)).toEqual(before);
  await expect(page.locator('#edx-q')).toBeVisible();
});

test('SoTextos_Recolher_FechaTudo', async ({ page }) => {
  await openText(page);
  await expect(page.locator(TEXTS)).not.toHaveCount(0);
  await page.click('#edx [data-x="txcol"]');
  await expect(page.locator(TEXTS)).toHaveCount(0);
  await page.evaluate(() => window.veRender());
  await page.waitForTimeout(100);   // past the read that follows the render
  await expect(page.locator(TEXTS)).toHaveCount(0);   // what the owner closed stays closed
});

test('SoTextos_ElementoNovo_GanhaLinhaEmCor', async ({ page }) => {
  await openText(page);
  await page.evaluate(() => {
    const add = (box, text) => box.appendChild(Object.assign(document.createElement('button'), { textContent: text }));
    add(document.querySelector('#hero .ctas'), 'Novo');
    add(document.querySelector('#hero header').appendChild(document.createElement('div')), 'Fundo');   // a branch the mode never saw
    window.veRender();
  });
  await expect(valued(page, 'Novo')).toHaveClass(/is-tx/);
  await expect(valued(page, 'Fundo')).toHaveClass(/is-tx/);
});

test('SoTextos_ElementoRerenderizado_CliqueNaoQuebra', async ({ page }) => {
  const errors = watch(page);
  await openText(page);
  await page.evaluate(() => { const h = document.querySelector('#hero header'); h.replaceWith(h.cloneNode(true)); });
  await named(page, 'h1').click();   // the row still holds the old element
  await expect(named(page, 'h1')).toHaveCount(1);
  await named(page, 'h1').click();   // drawn anew: the new one
  await expect(named(page, 'h1')).toHaveClass(/is-sel/);
  expect(errors).toEqual([]);
});

test('SoTextos_Ligar_NaoRolaOPainel', async ({ page }) => {
  await openText(page);
  await toggle(page);
  await select(page, '#hero h1');
  await spyRowScroll(page);
  await toggle(page);
  await expect(picked(page)).toBeInViewport();
  expect(await rowScrolls(page)).toBe(0);
});

test('SoTextos_AbrirCamadasAMao_NaoRolaOPainel', async ({ page }) => {
  await openText(page);
  await select(page, '#hero h1');
  await closeSection(page);
  await spyRowScroll(page);
  await page.locator(LY + ' > summary').click({ position: { x: 20, y: 18 } });
  await expect(picked(page)).toBeVisible();
  await page.waitForTimeout(100);
  expect(await rowScrolls(page)).toBe(0);
  await closeSection(page);
  await page.click('#hero h1');   // a page pick still brings the panel to the row
  await expect(picked(page)).toBeInViewport();
  expect(await rowScrolls(page)).toBeGreaterThan(0);
});

// counts the times the tree's rows are replaced
const spyDraws = (page) => page.evaluate(() => {
  window.treeDraws = 0;
  if (window.treeSpy) window.treeSpy.disconnect();   // one observer, however often the test starts counting
  window.treeSpy = new MutationObserver((list) => { window.treeDraws += list.length; });
  window.treeSpy.observe(document.getElementById('edx-tree'), { childList: true });
});
const draws = (page) => page.evaluate(() => window.treeDraws);

test('SoTextos_Olho_UmDesenho', async ({ page }) => {
  await openText(page);
  await spyDraws(page);
  await named(page, 'header.hero').locator('[data-lt="eye"]').click();
  await expect(page.locator('#hero header')).toBeHidden();
  await page.waitForTimeout(300);   // past the read that follows the change
  expect(await draws(page)).toBe(1);
});

test('SoTextos_DigitarNoInspetor_UmDesenhoDepoisDaLeitura', async ({ page }) => {
  await openText(page);
  await page.evaluate(() => { document.querySelector('#edx [data-sec="el"]').open = true; });
  for (const [css, value] of [['#list .chips li:nth-child(1)', 'Veloz'], ['#hero h1', 'Titulo']]) {   // a free text, then a site text with a preview
    await select(page, css);
    await page.waitForTimeout(300);
    await spyDraws(page);
    const during = await page.evaluate(async (v) => {
      const t = document.getElementById('edx-t0');
      for (let i = 1; i <= 8; i++) { t.value = v + '!'.repeat(i); t.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); }
      return window.treeDraws;
    }, value);
    expect(during).toBe(0);
    await expect(valued(page, value + '!!!!!!!!')).toHaveCount(1);
    await page.waitForTimeout(300);
    expect(await draws(page)).toBe(1);
  }
});

test('SoTextos_CliqueNaPaginaDepoisDoDuploClique_NaoTomaOFoco', async ({ page }) => {
  await openText(page);
  await named(page, 'section#list').dblclick();
  await expect(named(page, 'section#list')).toHaveAttribute('aria-expanded', 'true');
  await page.click('#hero h1');
  await expect(picked(page)).toContainText('h1');
  expect(await page.evaluate(() => !!document.activeElement.closest('#edx'))).toBe(false);
});

// a click on the selected row draws nothing; the next draw (after the typing pause, or on the keystroke) must leave the field alone
for (const [name, field] of [['Inspetor', 'edx-t0'], ['Busca', 'edx-txq']]) {
  test(`SoTextos_Campo${name}DepoisDeCliqueNaLinhaSelecionada_FicaComOFoco`, async ({ page }) => {
    await openText(page);
    await page.evaluate(() => { document.querySelector('#edx [data-sec="el"]').open = true; });
    const h1 = named(page, 'h1');
    await h1.click();
    await page.waitForTimeout(600);   // apart from the next one: two single clicks
    await h1.click();
    await page.locator('#' + field).focus();
    await page.keyboard.type('Ve');
    await page.waitForTimeout(400);   // past the pause and its read
    expect(await page.evaluate(() => document.activeElement.id)).toBe(field);
  });
}

// counts the calls that scroll the panel to a tree row (the tree's own scroll is a scrollTop write)
const spyRowScroll = (page) => page.evaluate(() => {
  window.rowScrolls = 0;
  const real = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (o) { if (this.matches('#edx-tree .lt-r')) window.rowScrolls++; return real.call(this, o); };
});
const rowScrolls = (page) => page.evaluate(() => window.rowScrolls);

// ---------- page to row with the toggle on: any element, text or not ----------
test('SoTextos_Selecao_InternoDeSvg_MarcaOSvg', async ({ page }) => {
  await openSync(page);
  await select(page, '#ico path');
  await expect(picked(page)).toContainText('svg#ico');
  await expect(picked(page)).toBeInViewport();
});

test('SoTextos_Selecao_SemTexto_LinhaNoPainel', async ({ page }) => {
  await openSync(page);
  await select(page, '#p2');
  await page.locator('#edx-body').evaluate((n) => { n.scrollTop = 1e6; });
  await expect(picked(page)).not.toBeInViewport();
  await page.click('#ico');
  await expect(picked(page)).toContainText('svg#ico');
  await expect(picked(page)).toHaveClass(/is-dim/);
  await expect(picked(page)).toBeInViewport();
});

test('SoTextos_Selecao_ForaDasEtapas_AbreOGrupo', async ({ page }) => {
  await openSync(page);
  await page.click('body > header b');
  await expect(picked(page)).toContainText('Marca');
  await expect(picked(page)).toHaveAttribute('data-tn', /\d+/);
  await expect(picked(page)).toBeInViewport();
});

test('SoTextos_Selecao_ComBuscaAtiva_FixaNoTopo', async ({ page }) => {
  await openSync(page);
  await page.fill('#edx-txq', 'alfa');
  for (const [css, name] of [['#p2', 'p#p2'], ['#ico', 'svg#ico']]) {
    await page.click(css);
    await expect(page.locator(ROWS).first()).toContainText(name);
    await expect(picked(page)).toHaveCount(1);
    await expect(picked(page)).toBeInViewport();
  }
});

test('SoTextos_Selecao_Varios_SegueOUltimoClicado', async ({ page }) => {
  await openSync(page);
  await page.click('#p1');
  await page.click('#long li:nth-child(300)', { modifiers: ['Shift'] });
  await expect(picked(page)).toHaveCount(2);
  await expect(picked(page).filter({ hasText: 'item 300' })).toBeInViewport();
});

// ---------- the inline editor, inside the tree ----------
const ED = TREE + ' .edx-txed', FIELD = ED + ' :is(input, textarea)';
const field = (page) => page.locator(FIELD);
const draft = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ve.texts.draft')));
// a draw with a field open writes around it: one 'afterend' per draw
const spyPuts = (page) => page.evaluate(() => {
    window.treeWrites = 0;
    const put = Element.prototype.insertAdjacentHTML;
    Element.prototype.insertAdjacentHTML = function (where, html) { if (where === 'afterend' && this.classList.contains('edx-txed')) window.treeWrites++; return put.call(this, where, html); };
});
const openChip = async (page, n) => { await openText(page); await select(page, `#list .chips li:nth-child(${n})`); };
const pencil = async (page, text) => { const row = valued(page, text).first(); await row.hover(); await row.locator('[data-lt="edit"]').click(); };

test('Editor_Lapis_AbreCamposNaArvore', async ({ page }) => {
  await openText(page);
  await pencil(page, 'Bem-vindo');
  await expect(field(page)).toHaveCount(2);   // one field per language of the host
  await expect(page.locator(ED + ' .edx-lang')).toHaveText(['PT', 'EN']);
  await expect(field(page).first()).toBeFocused();
  const head = page.locator(ED + ' .is-ed');
  await expect(head.locator('> b')).toHaveText('h1');
  await expect(head.locator('.lt-l')).toHaveText('L2');
  await expect(head.locator('.edx-txk')).toHaveCount(0);   // a text row has no type chip
  await expect(valued(page, 'Bem-vindo')).toHaveCount(0);   // the field stands where the row was
});

test('Editor_DuploCliqueEnterF2_Abrem', async ({ page }) => {
  await openText(page);
  const row = () => valued(page, 'Começar');
  for (const open of [() => row().dblclick(), () => row().press('Enter'), () => row().press('F2')]) {
    await open();
    await expect(field(page).first()).toBeFocused();
    await expect(field(page).first()).toHaveValue('Começar');
    await page.keyboard.press('Escape');
    await expect(page.locator(ED)).toHaveCount(0);
    await expect(row()).toBeFocused();
    await page.waitForTimeout(600);   // apart from the next double click
  }
});

test('Editor_EnterNoConteiner_EditaOPrimeiroTexto', async ({ page }) => {
  await openText(page);
  await named(page, 'div.ctas').click();
  await expect(named(page, 'div.ctas')).toHaveClass(/is-sel/);
  await page.keyboard.press('Enter');
  await expect(page.locator('#edx-tv0')).toBeFocused();
  await expect(page.locator('#edx-tv0')).toHaveValue('Vamos falar?');
});

test('Editor_HostRerenderiza_CampoEValorFicam', async ({ page }) => {
  await openChip(page, 2);
  await pencil(page, 'Seguro');
  await field(page).fill('Digitado');
  await field(page).evaluate((i) => { i.dataset.probe = '1'; i.setSelectionRange(2, 2); });
  await spyPuts(page);
  await page.evaluate(() => { document.querySelector('.chips').prepend(Object.assign(document.createElement('li'), { textContent: 'Antes' })); window.veRender(); });
  await expect(valued(page, 'Antes')).toHaveCount(1);
  await expect(field(page)).toHaveValue('Digitado');
  await expect(field(page)).toHaveAttribute('data-probe', '1');   // the same node: focus, caret and native undo stay
  await expect(field(page)).toBeFocused();
  expect(await field(page).evaluate((i) => i.selectionStart)).toBe(2);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.treeWrites)).toBe(1);   // one render, one draw
});

test('Editor_OutraSelecao_NaoGravaEMantemOCampo', async ({ page }) => {
  await openChip(page, 1);
  await pencil(page, 'Rápido');
  await field(page).fill('Veloz');
  await field(page).evaluate((i) => { i.dataset.probe = '1'; });
  await named(page, 'h1').click();
  await expect(named(page, 'h1')).toHaveClass(/is-sel/);
  await expect(field(page)).toHaveValue('Veloz');
  await expect(field(page)).toHaveAttribute('data-probe', '1');
  await expect(page.locator('.chips li').first()).toHaveText('Rápido');
  expect((await draft(page))?.txt ?? {}).toEqual({});
});

test('Editor_Tab_PassaAoProximoAbrindoRamo', async ({ page }) => {
  await openText(page);
  await expect(named(page, 'section#list')).toHaveAttribute('aria-expanded', 'false');
  await pencil(page, 'Começar');
  await field(page).nth(1).press('Tab');   // past the last field: the next text, in a closed branch
  await expect(field(page)).toHaveValue('Rápido');
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toBeInViewport();
  await expect(named(page, 'section#list')).toHaveAttribute('aria-expanded', 'true');
});

test('Editor_TabParaOAtributoDoMesmoElemento_Abre', async ({ page }) => {   // same selection while the read is still a frame away
  await openText(page, '&parts');
  await page.evaluate(() => { window.veGo(2); document.querySelector('#f label').title = 'Dica'; window.veRender(); });
  await page.click('#edx [data-x="txtypes"]');
  await page.click('#edx [data-x="txf"][data-v="attr"]');
  await pencil(page, 'E-mail');
  await field(page).fill('Correio');
  await page.keyboard.press('Tab');
  await expect(field(page)).toHaveValue('Dica');
  await expect(field(page)).toBeFocused();
  await expect(page.locator(ED + ' .edx-txk.is-attr')).toHaveText('TITLE');
  await expect(valued(page, 'Correio')).toHaveCount(1);
});

test('Editor_RamoFechadoEFocoNoOk_CampoFica', async ({ page }) => {
  await openChip(page, 1);
  await pencil(page, 'Rápido');
  await field(page).fill('Veloz');
  await fold(page, 'ul.chips');
  await expect(valued(page, 'Seguro')).toHaveCount(0);
  await expect(field(page)).toHaveValue('Veloz');
  await page.locator(ED + ' [data-x="txok"]').focus();
  await page.evaluate(() => window.veRender());
  await page.waitForTimeout(100);
  await expect(page.locator(ED + ' [data-x="txok"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator(ED)).toHaveCount(0);
  await expect(page.locator('.chips li').first()).toHaveText('Veloz');
});

test('SoTextos_SemNenhumTexto_DizOQueVarreuEOfereceOcultos', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.getElementById('page').innerHTML = '<section id="a"><button type="button" class="ic"></button><button type="button" class="ic"></button></section>';
    document.getElementById('foot').remove();
  });
  await toggle(page);
  await expect(page.locator(TREE)).toContainText('Nenhum texto nesta página.');
  await expect(page.locator(TREE)).toContainText('A varredura passou por 1 etapa e 3 elementos.');
  await expect(page.locator(TREE)).toContainText('2 botões ou links sem texto nem aria-label.');
  await page.click('#edx [data-x="txhid"]');
  await expect(page.locator(TREE)).not.toContainText('Nenhum texto nesta página.');
  await expect(page.locator(ROWS + '.is-tx[data-tn]')).toHaveCount(2);
});

test('SoTextos_TiposDesligados_OfereceTodos', async ({ page }) => {
  await openText(page);
  await page.click('#edx [data-x="txtypes"]');
  for (const k of ['btn', 'link', 'chip', 'label', 'head']) await page.click(`#edx [data-x="txf"][data-v="${k}"]`);
  await expect(page.locator(TREE)).toContainText('Nada com a busca e os filtros atuais.');
  await expect(page.locator(TREE)).toContainText('17 textos apagados pelos filtros de tipo.');
  await select(page, '#hero h1');   // lit by the selection: nothing to apologize for
  await expect(named(page, 'h1')).toHaveClass(/is-tx/);
  await expect(page.locator(TREE + ' .edx-txe')).toHaveCount(0);
  await select(page, '#hero');   // a container: no row of its own is lit, the message is back
  await page.click('#edx [data-x="txall"]');
  await expect(page.locator(TREE + ' .edx-txe')).toHaveCount(0);
  await expect(page.locator(ROWS + '.is-tx[data-tn]')).toHaveCount(4);
});

test('SoTextos_TabNaBusca_ChegaNaLista', async ({ page }) => {
  await openText(page);
  await page.focus('#edx-txq');
  let inTree = false;
  for (let i = 0; i < 12 && !inTree; i++) { await page.keyboard.press('Tab'); inTree = await page.evaluate(() => !!document.activeElement.closest('#edx-tree .lt-r')); }
  expect(inTree).toBe(true);
});

test('SoTextos_AtributoOculto_LinhaFilhaLevaOMarcador', async ({ page }) => {
  await openText(page, '&parts');
  await page.evaluate(() => { window.veGo(2); window.veRender(); });
  await page.evaluate(() => { document.getElementById('em').style.display = 'none'; window.veRender(); });
  const attr = valued(page, 'voce@empresa.com');
  await expect(attr.locator('.lt-off')).toHaveText('oculto');
  await select(page, '#em');
  await expect(attr).toHaveClass(/is-sel/);
  await expect(attr).toHaveAttribute('aria-selected', 'true');
});

// Enter in a search field picks the first match and hands the focus to its row: the arrows walk the tree from there
test('Camadas_EnterNaBusca_FocaAPrimeiraLinhaAchada', async ({ page }) => {
  await open(page);
  await page.fill('#edx-q', 'chips');
  await page.press('#edx-q', 'Enter');
  await expect(named(page, 'ul.chips')).toBeFocused();
});

test('SoTextos_EnterNaBusca_FocaAPrimeiraLinhaAchada', async ({ page }) => {
  await openText(page);
  await select(page, '#list .chips li:nth-child(2)');   // pinned on top: not the first match
  await page.fill('#edx-txq', 'falar');
  await page.press('#edx-txq', 'Enter');
  await expect(valued(page, 'Vamos falar?').first()).toBeFocused();
});

test('Editor_ConteinerComOCampoNoPrimeiroTexto_UmDesenho', async ({ page }) => {
  await openText(page);
  await pencil(page, 'Bem-vindo');
  await page.waitForTimeout(300);
  await spyPuts(page);
  await select(page, '#hero header');
  await expect(page.locator(ED + ' .is-ed')).toHaveClass(/is-first/);
  expect(await page.evaluate(() => window.treeWrites)).toBe(1);
});

test('Editor_TabEShiftTab_MesmaSequencia', async ({ page }) => {   // the filtered-out title of the edited label is no stop either way
  await openText(page, '&parts');
  await page.evaluate(() => { window.veGo(2); document.querySelector('#f label').title = 'Dica'; window.veRender(); });
  await pencil(page, 'E-mail');
  const step = async (key, value) => { await page.keyboard.press(key); await expect(field(page).first()).toBeFocused(); await expect(field(page).first()).toHaveValue(value); };
  await step('Tab', '\u2709');
  await step('Tab', 'Vamos falar?');
  await page.keyboard.press('Shift+Tab');   // a site text: from its first field, the row before
  await expect(field(page)).toHaveValue('\u2709');
  await step('Shift+Tab', 'E-mail');
});

test('Editor_TabComLeituraPendente_EnxergaOElementoNovo', async ({ page }) => {
  await openChip(page, 1);
  await pencil(page, 'R\u00e1pido');
  await field(page).evaluate((i) => {   // the render and the Tab in one task: the read it asked for is still a frame away
    document.querySelector('.chips li').after(Object.assign(document.createElement('li'), { textContent: 'Novo' }));
    window.veRender();
    i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  });
  await expect(field(page)).toHaveValue('Novo');
});

test('Editor_TextoRemovidoForaDasEtapas_EscFocaQuemTomouOLugar', async ({ page }) => {
  await openText(page);
  await page.evaluate(() => { document.getElementById('foot').insertAdjacentHTML('beforeend', '<a href="#hero">Outro</a>'); window.veRender(); });
  await select(page, '#foot > a');
  const foot = valued(page, 'Vamos falar?').last();
  await foot.hover();
  await foot.locator('[data-lt="edit"]').click();
  await expect(field(page)).toHaveCount(2);
  await select(page, '#foot > a:nth-child(2)');
  await page.evaluate(() => { document.querySelector('#foot > a').remove(); window.veRender(); });
  await expect(valued(page, 'Outro')).toHaveCount(1);
  await field(page).first().press('Escape');
  await expect(valued(page, 'Outro')).toBeFocused();
});
