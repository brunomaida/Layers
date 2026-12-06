import { test, expect } from '@playwright/test';

const SAVED = JSON.stringify({ v: 4, els: { b: { '#intro > h1:nth-child(1)': { color: 'rgb(255, 0, 0)' } } } });
const seed = (page) => page.addInitScript((s) => localStorage.setItem('ve.example', s), SAVED);

test('visitor_SavedState_AppliedWithoutEditorFiles', async ({ page }) => {
  const errs = [], ve = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('request', (r) => { if (/ve-editor\.(js|css)/.test(r.url())) ve.push(r.url()); });
  await seed(page);
  await page.goto('/fixtures/host.html');
  await expect(page.locator('.title')).toHaveCSS('color', 'rgb(255, 0, 0)');
  await expect(page.locator('#ve-open')).toBeHidden();
  expect(ve).toEqual([]);
  expect(errs).toEqual([]);
});

test('owner_OpenEditor_PanelAndLayerMenu', async ({ page }) => {
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await seed(page);
  await page.goto('/fixtures/host.html?owner');
  await page.click('#ve-open');
  await expect(page.locator('#edx')).toBeVisible();
  await expect(page.locator('.title')).toHaveCSS('color', 'rgb(255, 0, 0)');
  await page.locator('.card').nth(1).click({ button: 'right' });
  const menu = page.locator('#edx-cm');
  await expect(menu).toBeVisible();
  expect(await menu.locator('[role="menuitem"], [role="menuitemradio"], button').count()).toBeGreaterThan(2);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  expect(errs).toEqual([]);
});

const GREEN = JSON.stringify({ v: 4, els: { b: { '#intro > h1:nth-child(1)': { color: 'rgb(0, 128, 0)' } } } });

test('visitor_DraftStored_NotApplied', async ({ page }) => {
  await seed(page);
  await page.addInitScript((s) => localStorage.setItem('ve.example.draft', s), GREEN);
  await page.goto('/fixtures/host.html');
  await expect(page.locator('.title')).toHaveCSS('color', 'rgb(255, 0, 0)');
  await page.goto('/fixtures/host.html?owner');
  await expect(page.locator('.title')).toHaveCSS('color', 'rgb(0, 128, 0)');
});

test('owner_CorruptDraft_OpensWithPublished', async ({ page }) => {
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await seed(page);
  await page.addInitScript(() => localStorage.setItem('ve.example.draft', '{x'));
  await page.goto('/fixtures/host.html?owner');
  await page.click('#ve-open');
  await expect(page.locator('#edx')).toBeVisible();
  await expect(page.locator('.title')).toHaveCSS('color', 'rgb(255, 0, 0)');
  await expect(page.locator('#edx-draft-s')).toHaveText('Publicado · sem rascunho');
  await page.click('#edx-rv-t');   // a rejecting load() would read as "outra aba" here: a corrupt draft must read as none
  await expect(page.locator('#edx-rv-msg')).not.toContainText('outra aba');
  expect(errs).toEqual([]);
});
