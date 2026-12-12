import { test, expect } from '@playwright/test';

const head = (page, id) => page.locator(`#edx [data-sec="${id}"] > summary`);

async function openOnTitle(page) {
  await page.goto('/fixtures/host.html?owner');
  await page.click('#ve-open');
  await page.click('.title');
  await page.evaluate(() => { document.querySelector('#edx [data-sec="pr"]').open = true; });   // open by default: a click would close it
}

async function height(page, id) {
  await expect(head(page, id)).toBeVisible();
  return (await head(page, id).boundingBox()).height;
}

test('headers_Section_36pxFont14Weight600', async ({ page }) => {
  await openOnTitle(page);
  const ly = head(page, 'ly');
  expect(await height(page, 'ly')).toBe(36);
  await expect(ly).toHaveCSS('font-size', '14px');
  await expect(ly).toHaveCSS('font-weight', '600');
  await expect(ly).toHaveCSS('box-shadow', /inset/);
  await ly.click();
  await expect(ly).toHaveCSS('box-shadow', 'none');
});

test('headers_Subsection_30px', async ({ page }) => {
  await openOnTitle(page);
  expect(await height(page, 'tx')).toBe(30);
});

test('headers_ThirdLevel_26px', async ({ page }) => {
  await openOnTitle(page);
  expect(await height(page, 'pg0')).toBe(26);
  await expect(head(page, 'pg0')).toHaveCSS('font-size', '11.5px');
});

test('headers_CounterPill_UsesInk2', async ({ page }) => {
  await openOnTitle(page);
  await expect(page.locator('#edx-ly-n')).toHaveCSS('color', 'rgb(196, 200, 210)');
});

test('headers_StyleCard_30px', async ({ page }) => {
  await openOnTitle(page);
  await page.click('#edx [data-sec="el"] [data-x="synew"]');
  const card = page.locator('#edx-sy .sy > summary');
  await expect(card).toBeVisible();
  expect((await card.boundingBox()).height).toBe(30);   // the approved proposal draws the style cards at the new subsection size
});

// An input with a placeholder, added by the test: the host page has none.
async function addInput(page, parent) {
  await page.evaluate((sel) => {
    const i = Object.assign(document.createElement('input'), { id: 'ph' });
    i.setAttribute('placeholder', 'velho');
    document.querySelector(sel).appendChild(i);
  }, parent);
}

// Both run in one evaluate: no animation frame (the runtime's observer) can re-apply between the steps.
const applyThenRestore = (page) => page.evaluate(() => {
  const i = document.getElementById('ph');
  VE.apply({ v: 4, txt: { '#ph': { placeholder: 'novo' } } });
  const applied = i.getAttribute('placeholder');
  VE.rt.restoreTxt('#ph');
  return { applied, restored: i.getAttribute('placeholder') };
});

test('Apply_TxtPlaceholder_SetsAttribute', async ({ page }) => {
  await page.goto('/fixtures/host.html');
  await addInput(page, 'body');
  expect((await applyThenRestore(page)).applied).toBe('novo');
});

test('RestoreTxt_Placeholder_BackToOriginal', async ({ page }) => {
  await page.goto('/fixtures/host.html');
  await addInput(page, 'body');
  expect(await applyThenRestore(page)).toEqual({ applied: 'novo', restored: 'velho' });
});

test('Inspector_Placeholder_ShowsAndEditsAttribute', async ({ page }) => {
  await page.goto('/fixtures/host.html?owner');
  await addInput(page, '#intro');
  await page.click('#ve-open');
  await page.click('#ph');
  const field = page.locator('#edx-ta-placeholder');
  await expect(field).toHaveValue('velho');
  await field.fill('novo');
  await expect(page.locator('#ph')).toHaveAttribute('placeholder', 'novo');
});
