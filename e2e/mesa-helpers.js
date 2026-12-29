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
