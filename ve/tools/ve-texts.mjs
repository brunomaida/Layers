// Captures a page's texts as ve-texts/1 through the editor mounted in it: the JSON and text-report.md beside it.
//   node ve/tools/ve-texts.mjs <url> [--open "#ve-open"] [--prev ve-texts.json] -o ve-texts.json
// Exit: 0 both files written, 2 nothing written (the reason on stderr). Guide: ../docs/text-capture.md
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

const USAGE = 'uso: ve-texts.mjs <url> [--open "#ve-open"] [--prev ve-texts.json] -o ve-texts.json';
const BLOCKED = 'Editor bloqueado pela página';   // what adapters/generic.js writes on its button
const readJson = (path) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path)));   // drops a BOM, refuses other encodings

function readArgs(argv) {
  const options = { open: { type: 'string', default: '#ve-open' }, prev: { type: 'string' }, out: { type: 'string', short: 'o' } };
  const { values, positionals } = parseArgs({ args: argv, options, allowPositionals: true });
  if (positionals.length !== 1 || !values.out) throw new Error(USAGE);
  let prev = null;
  if (values.prev) {
    prev = readJson(values.prev);
    if (prev?.format !== 've-texts/1') throw new Error('prev não é ve-texts/1');   // before the browser starts; merge checks the nodes
  }
  return { url: positionals[0], open: values.open, prev, out: values.out };
}

async function capture({ url, open, prev }) {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url);
    let state;
    try {
      await page.click(open, { timeout: 15000 });
      state = await (await page.waitForFunction(([sel, blocked]) => (window.VE?.ed ? 'open' : document.querySelector(sel)?.textContent === blocked && 'blocked'),
        [open, BLOCKED], { timeout: 15000 })).jsonValue();
    } catch (e) { throw new Error(`o editor não abriu (${open}): ${e.message.split('\n')[0]}`); }
    if (state === 'blocked') throw new Error(BLOCKED);
    return await page.evaluate((p) => window.VE.ed.capture({ prev: p }), prev);
  } finally { await browser.close(); }
}

function writeBoth(out, json, report) {   // a failed report write leaves -o as it was
  const before = existsSync(out) ? readFileSync(out) : null;
  writeFileSync(out, json);
  try { writeFileSync(join(dirname(out), 'text-report.md'), report); }
  catch (e) { if (before === null) rmSync(out); else writeFileSync(out, before); throw e; }
}

try {
  const args = readArgs(process.argv.slice(2));
  const { file, report } = await capture(args);
  if (!file.parts.length) throw new Error('a página não tem etapas');
  writeBoth(args.out, JSON.stringify(file, null, 2) + '\n', report + '\n');
} catch (e) {
  process.stderr.write(`ve-texts: ${e.message.split('\n')[0]}\n`);
  process.exitCode = 2;
}
