import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { connectFixture, selectLayer, readDisk, listDisk } from './folder-helpers.js';
import { act, open, project } from './ctx-helpers.js';
import { faults } from './fault-helpers.js';

// S12.2 Task 1: writeText never writes over a file it could not read, and Rollback still works when the
// date of the written file could not be read.
const CSS = '.a { color: red; }\n';
const ORIGINAL = fs.readFileSync(path.resolve('fixtures/plain-css/style.css'), 'utf8');
const VALUE = '0 0 0 3px rgb(1, 2, 3)';
const DECL = /box-shadow:\s*0 0 0 3px rgb\(1, 2, 3\)/;

const field = (page) => page.locator('xpath=//*[normalize-space(text())="Sombra"]/ancestor::*[.//input[@type="text"]][1]//input[@type="text"]').first();

const writeText = (page, rel, text) => page.evaluate(([rel, text]) => window.__logic.writeText(rel, text).then(() => 'written', (e) => e.name + ': ' + e.message), [rel, text]);

const writeOutside = (page, rel, text) => page.evaluate(async ([rel, text]) => {
  const w = await (await window.__proj.getFileHandle(rel)).createWritable();
  await w.write(text);
  await w.close();
}, [rel, text]);

const rollback = (page) => page.evaluate(() => window.__logic.rollback(window.__logic.state.history[0]));
const historyLength = (page) => page.evaluate(() => window.__logic.state.history.length);

// Approves one edit with the getFile that reads the date of the replaced style.css failing: the 2nd of
// the two in writeText('style.css') (the 1st is the read before writing).
async function approveWithUnreadDate(page) {
  await open(page, 'plain-css');
  await selectLayer(page, '.card');
  await field(page).click({ clickCount: 3 });
  await page.keyboard.type(VALUE);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  await page.getByText('Ações', { exact: false }).first().click();
  await page.getByText('Aplicar nos arquivos', { exact: false }).first().click();
  await page.getByRole('button', { name: /Gerar rascunho paralelo/ }).click();
  await expect(page.getByRole('button', { name: /Aprovar, substituir e commitar/ })).toBeVisible();
  await act(page);
  await faults(page, null);
  await page.evaluate(() => {
    const l = window.__logic, orig = l.writeText.bind(l);
    l.writeText = async (p, text) => {
      if (p !== 'style.css') return orig(p, text);
      window.__armFaults({ at: 2, only: ['getFile'], mode: 'throw' });
      try { return await orig(p, text); } finally { window.__hit = window.__faultOps[1]; window.__armFaults(null); l.writeText = orig; }
    };
  });
  await page.getByRole('button', { name: /Aprovar, substituir e commitar/ }).click();
  await expect(page.getByText('3 · aprovado e substituído')).toBeVisible();
  expect(await page.evaluate(() => window.__hit), 'the fault hit a read of style.css').toEqual({ op: 'getFile', name: 'style.css' });
  expect(await readDisk(page, 'style.css'), 'the write itself landed, so the failed read came after it').toMatch(DECL);
}

test('WriteText_CurrentFileUnreadable_Refuses', async ({ page }) => {
  await project(page, { body: '<div class="a">A</div>', css: CSS });
  await faults(page, { at: 1, only: ['getFile'], mode: 'throw' });
  const result = await writeText(page, 'style.css', '.a { color: blue; }\n');
  expect(await page.evaluate(() => window.__faultOps[0])).toEqual({ op: 'getFile', name: 'style.css' });
  await faults(page, null);
  expect(result).toBe('NotReadableError: injected');
  expect(await readDisk(page, 'style.css')).toBe(CSS);
  expect(await listDisk(page), 'no .bak, no .tmp').toEqual(['index.html', 'layers.json', 'style.css']);
});

test('WriteText_NewFile_IsCreated', async ({ page }) => {
  await project(page, { body: '<div class="a">A</div>', css: CSS });
  expect(await writeText(page, 'new.css', '.b {}\n')).toBe('written');
  expect(await readDisk(page, 'new.css')).toBe('.b {}\n');
  expect(await listDisk(page), 'no .bak, no .tmp').toEqual(['index.html', 'layers.json', 'new.css', 'style.css']);
});

test('WriteText_ReadFileDeletedOutside_Refuses', async ({ page }) => {
  await project(page, { body: '<div class="a">A</div>', css: CSS });
  await page.evaluate(() => window.__proj.removeEntry('style.css'));
  expect(await writeText(page, 'style.css', '.a {}\n')).toContain('mudou fora do LAYERS');
  expect(await listDisk(page), 'nothing created').toEqual(['index.html', 'layers.json']);
  expect(await writeText(page, 'style.css', '.a {}\n'), 'a second try refuses too').toContain('mudou fora do LAYERS');
  expect(await listDisk(page), 'still not recreated').toEqual(['index.html', 'layers.json']);
});

test('Rollback_MtimeUnreadAfterApprove_ComparesTheText', async ({ page }) => {
  await approveWithUnreadDate(page);
  await rollback(page);
  await expect.poll(() => readDisk(page, 'style.css')).toBe(ORIGINAL);
  expect(await historyLength(page)).toBe(0);
});

test('Rollback_MtimeUnreadAndFileEdited_Refuses', async ({ page }) => {
  await approveWithUnreadDate(page);
  const edited = '.card { color: red; }\n';
  await writeOutside(page, 'style.css', edited);
  await rollback(page);
  expect(await readDisk(page, 'style.css')).toBe(edited);
  expect(await historyLength(page)).toBe(1);
  await expect(page.getByText(/Reverter recusado: style\.css mudou fora do LAYERS/)).toBeVisible();
});

test('MakeDraft_DraftDeletedByHand_WritesItAgainAndApproves', async ({ page }) => {
  await open(page, 'plain-css');
  await selectLayer(page, '.card');
  await field(page).click({ clickCount: 3 });
  await page.keyboard.type(VALUE);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  const openSave = async () => {
    await page.getByText('Ações', { exact: false }).first().click();
    await page.getByText('Aplicar nos arquivos', { exact: false }).first().click();
    await page.getByRole('button', { name: /Gerar rascunho paralelo/ }).click();
  };
  const approve = page.getByRole('button', { name: /Aprovar, substituir e commitar/ });
  await openSave();
  await expect(approve).toBeVisible();
  await page.evaluate(() => window.__proj.removeEntry('style.design-draft.css'));
  await page.getByRole('button', { name: 'Fechar' }).first().click();
  await openSave();
  await expect(approve).toBeVisible();
  expect(await readDisk(page, 'style.design-draft.css'), 'written on the first try').toMatch(DECL);
  await approve.click();
  await expect(page.getByText('3 · aprovado e substituído')).toBeVisible();
  await expect.poll(() => readDisk(page, 'style.css')).toMatch(DECL);
});

test('CheckStale_DateUnreadAfterOwnWrite_NoBannerAndLaterEditIsNoticed', async ({ page }) => {
  await approveWithUnreadDate(page);
  await page.getByRole('button', { name: 'Fechar' }).first().click();
  const check = () => page.evaluate(async () => { await window.__logic.checkStale(); await new Promise((r) => setTimeout(r, 50)); return window.__logic.state.stale; });
  expect(await check(), 'our own write raises no banner').toBeNull();
  await writeOutside(page, 'style.css', '.card { color: red; }\n');
  expect(await check(), 'a later outside edit is noticed').toEqual(['style.css']);
});
