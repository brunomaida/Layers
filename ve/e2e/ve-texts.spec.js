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
