import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const ADAPTER = read('../adapters/example.js');
const HOST = read('../fixtures/host.html');

test('adapterPath_RenamedCopy_OpensEditor', async ({ page }) => {
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.route('**/fixtures/host.html*', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: HOST.replace('example.js', 'outro-nome.js') }));
  await page.route('**/adapters/outro-nome.js', (r) => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: ADAPTER }));
  await page.goto('/fixtures/host.html?owner');
  await page.click('#ve-open');
  await expect(page.locator('#edx')).toBeVisible();
  expect(errs).toEqual([]);
});

test('adapterPath_InlinePaste_DoesNotThrow', async ({ page }) => {
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  const body = '<!DOCTYPE html><meta charset="utf-8"><button type="button" id="ve-open" hidden>Editar</button><script src="../ve-runtime.js"></script>';
  await page.route('**/fixtures/inline.html*', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body }));
  await page.goto('/fixtures/inline.html?owner');
  await page.addScriptTag({ content: ADAPTER });
  expect(await page.evaluate(() => typeof window.veExample)).toBe('object');
  expect(errs).toEqual([]);
});
