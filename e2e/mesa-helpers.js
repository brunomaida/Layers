import { readNodes } from './tree-helpers.js';
import { act } from './ctx-helpers.js';

// The Light Table on a fixture, with the component on window.__logic.
export const openMesa = (page, fixture) => openMesaHere(page, `/?layers=fixtures/${fixture}/&ui=mesa`);

// With no fixture: the Light Table on the folder the tab had connected.
export async function openMesaHere(page, url = '/?ui=mesa') {
  await page.goto(url);
  await page.locator('[data-ui="mesa"] [data-plane]').first().waitFor();
  await readNodes(page);
  await act(page);
}

// The project menu, its dialogs and the cards on the stage.
export const projectButton = (page) => page.locator('[data-ui="mesa"] header button[aria-haspopup="menu"]');
export const menu = (page) => page.getByRole('menu', { name: 'Projeto' });
export const dialog = (page) => page.getByRole('dialog', { name: 'Abrir projeto' });
export const confirmation = (page) => page.getByRole('alertdialog');
export const card = (page) => page.getByRole('region', { name: 'Nenhum projeto aberto' });
export const alertCard = (page) => page.locator('[data-mesa="shell"] [role="alert"]');
export const fromMenu = async (page, name) => { await projectButton(page).click(); await page.getByRole('menuitem', { name }).click(); };

// One label per control on screen, by the counting rule of the S12.4 spec; project data rows ([data-row]) stay out.
export const controls = (page) => page.evaluate(() => {
  const SELECTOR = ['button', 'input', 'select', 'textarea', 'a[href]', '[tabindex="0"]',
    ...['button', 'slider', 'separator', 'checkbox', 'tab', 'menuitem'].map((r) => `[role="${r}"]`)].join(',');
  return [...document.querySelectorAll(SELECTOR)].filter((el) => {
    if (el.closest('[data-row]')) return false;
    const b = el.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    if (b.width < 2 || b.height < 2 || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
    const hit = document.elementFromPoint(x, y);
    return !!hit && (el.contains(hit) || hit.contains(el));
  }).map((el) => el.getAttribute('aria-label') || el.textContent.trim() || el.getAttribute('title') || el.tagName.toLowerCase());
});

// Every text of the Light Table with its contrast over the backgrounds of its ancestors; placeholders included.
// Out: the project on the stage ([data-plane]), disabled controls and what is aria-hidden.
export const textContrast = (page) => page.evaluate(() => {
  const root = document.querySelector('[data-ui="mesa"]');
  const rgba = (css) => { const [r, g, b, a = 1] = css.match(/[\d.]+/g).map(Number); return [r, g, b, a]; };
  const over = ([r, g, b, a], under) => [r, g, b].map((v, i) => v * a + under[i] * (1 - a));
  const background = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) break;
    }
    return layers.reduceRight((under, c) => over(c, under), [255, 255, 255]);
  };
  const luminance = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const out = [];
  const measure = (el, text, color) => {
    if (el.closest('[data-plane], :disabled, [aria-hidden="true"]')) return;
    const under = background(el);
    const [lo, hi] = [luminance(over(rgba(color), under)), luminance(under)].sort((a, b) => a - b);
    out.push({ text, ratio: (hi + 0.05) / (lo + 0.05) });
  };
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(n);
    if (n.data.trim() && range.getClientRects().length) measure(n.parentElement, n.data.trim(), getComputedStyle(n.parentElement).color);
  }
  for (const el of root.querySelectorAll('input[type="text"], input[type="search"], textarea')) {
    if (el.value) measure(el, el.value, getComputedStyle(el).color);
    else if (el.placeholder) measure(el, el.placeholder, getComputedStyle(el, '::placeholder').color);
  }
  return out;
});

export const lowContrast = async (page) => (await textContrast(page)).filter((t) => t.ratio < 4.5);

// outerHTML of the app without the page host, data-dc-tpl and the scp classes, once two reads in a row agree.
export async function appDom(page, fixture) {
  await page.goto(`/?layers=fixtures/${fixture}/`);
  await readNodes(page);
  await act(page);
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await page.waitForFunction(() => !window.__logic.state.toast);
  const read = () => page.evaluate(() => {
    const host = window.__logic.pageRef.current;
    const app = host.parentElement.cloneNode(true);
    app.children[[...host.parentElement.children].indexOf(host)].remove();
    [app, ...app.querySelectorAll('*')].forEach((el) => {
      el.removeAttribute('data-dc-tpl');
      [...el.classList].filter((c) => c.startsWith('scp')).forEach((c) => el.classList.remove(c));
      if (el.getAttribute('class') === '') el.removeAttribute('class');
    });
    return app.outerHTML.replace(/></g, '>\n<') + '\n';
  });
  let last = await read();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(600);
    const next = await read();
    if (next === last) return next;
    last = next;
  }
  throw new Error(`the DOM of ${fixture} did not settle`);
}
