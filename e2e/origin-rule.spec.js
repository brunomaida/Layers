import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { act, open } from './ctx-helpers.js';
import { readDisk, selectLayer } from './folder-helpers.js';

// S12.1: an edit must land in the rule that styles the element. `.eg` gets its corners from `main .subjects > div`
// (L213), whose selector does not start with a class; the old index missed it and `.eg` inherited `.container` (L79).
const ORIGINAL = fs.readFileSync('fixtures/student-dashboard/style.css', 'utf8');
const block = (css, head) => { const at = css.indexOf('\n' + head + '{') + 1; return css.slice(at, css.indexOf('}', at) + 1); };

test('Origin_EgCornersAllEqual_WritesTheRuleThatWinsAndLeavesContainerIntact', async ({ page }) => {
  await open(page, 'student-dashboard');
  await selectLayer(page, '.eg');
  await act(page);
  const change = await page.evaluate(() => {
    const l = window.__logic;
    l.setState({ scope: 'all' });
    return new Promise((res) => setTimeout(() => { l.applyEdit('borderRadius', '5px'); setTimeout(() => res(l.state.changes[0]), 200); }, 200));
  });
  expect.soft(change.src).toBe('style.css|main .subjects > div|213');

  await page.getByText('Ações', { exact: false }).first().click();
  await page.getByText('Aplicar nos arquivos', { exact: false }).first().click();
  await page.getByRole('button', { name: /Gerar rascunho paralelo/ }).click();
  await expect.poll(() => readDisk(page, 'style.design-draft.css')).toContain('5px');
  await page.getByRole('button', { name: /Aprovar, substituir e commitar/ }).click();
  await expect(page.getByText('3 · aprovado e substituído')).toBeVisible();

  const now = await readDisk(page, 'style.css');
  expect.soft(block(now, '.container'), '.container untouched').toBe(block(ORIGINAL, '.container'));
  expect(block(now, 'main .subjects > div')).toMatch(/border-radius:\s*5px/);
});
