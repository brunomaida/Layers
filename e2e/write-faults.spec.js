import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { connectEntries, connectFixture, selectLayer, readDisk, listDisk } from './folder-helpers.js';
import { act, edit, open, project } from './ctx-helpers.js';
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

// Approves one edit with the getFile that reads the date of the replaced style.css failing: the 3rd of
// the three in writeText('style.css') (the 1st is the read before writing, the 2nd the date right before the swap).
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
      window.__armFaults({ at: 3, only: ['getFile'], mode: 'throw' });
      try { return await orig(p, text); } finally { window.__hit = window.__faultOps[2]; window.__armFaults(null); l.writeText = orig; }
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

// S12.2 Task 8: Gerar, Aprovar and Reverter over two sheets, interrupted by a failed disk call or by closing the page.
const OLD = { 'a.css': '.a { padding-top: 1px; }\n', 'b.css': '.b { margin-top: 1px; }\n' };
const FILES = Object.keys(OLD);
const MOCK = '<!doctype html><html><body><p id="a" class="a">a</p><p id="b" class="b">b</p></body></html>';
const MAN = JSON.stringify({ name: 'Faults', viewport: { width: 600, height: 400 }, mock: 'index.html', styles: FILES });
const PHASES = ['Gerar', 'Aprovar', 'Reverter'];

const settle = (page) => page.evaluate(() => new Promise((r) => window.__logic.setState({}, r)));
const openSave = (page) => page.evaluate(async () => {
  const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
  await commit({ modal: null }); l.openSave(); await commit({});
});
// Arms (cfg) and starts the step of a phase in one evaluate, so nothing runs between the two.
const run = (page, phase, cfg = null, wait = true) => page.evaluate(async ({ phase, cfg, wait }) => {
  const l = window.__logic;
  if (cfg) window.__armFaults(cfg);
  const done = phase === 0 ? l.makeDraft() : phase === 1 ? l.approve() : l.rollback(l.state.history[0]);
  if (!wait) return;
  await done; await new Promise((r) => l.setState({}, r));
}, { phase, cfg, wait });

async function setup(page, phase) {
  await connectEntries(page, [['layers.json', MAN], ['index.html', MOCK], ...Object.entries(OLD)]);
  await act(page);
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await edit(page, '#b', 'marginTop', '9px', 'one');
  await openSave(page);
  for (let p = 0; p < phase; p++) await run(page, p);
  await page.evaluate(() => new Promise((r) => window.__logic.setState({ toast: null }, r))); // the load's own toast
  await faults(page, null);
}

const state = (page) => page.evaluate(() => {
  const s = window.__logic.state;
  return { changes: s.changes.map((c) => c.prop).sort(), history: s.history.map((h) => h.files.map((f) => f.path)) };
});
const PROP = { 'a.css': 'paddingTop', 'b.css': 'marginTop' };
const opName = (o) => o.op + ' ' + o.name.replace(/\.\d{6,8}-?\d{4,6}.*$/, '.<stamp>'); // history names carry a time stamp

let plan = null; // { ops: [{ phase, at, op, name }], NEW } from one pass with no fault
async function countOps(browser) {
  if (plan) return plan;
  const context = await browser.newContext(), page = await context.newPage(), ops = [], NEW = {};
  await setup(page, 0);
  for (let phase = 0; phase < 3; phase++) {
    await run(page, phase, { at: 0 });
    (await page.evaluate(() => window.__faultOps)).forEach((o, i) => ops.push({ phase, at: i + 1, ...o }));
    await faults(page, null);
    if (phase === 1) for (const f of FILES) NEW[f] = await readDisk(page, f);
  }
  for (const f of FILES) {
    expect(NEW[f], 'the clean pass changes ' + f).not.toBe(OLD[f]);
    expect(await readDisk(page, f), 'the clean pass reverts ' + f).toBe(OLD[f]);
  }
  await context.close();
  return (plan = { ops, NEW });
}
const spread = (list, n) => Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]);

// The conditions that hold at any interruption; returns which version each file is in.
async function wholeFiles(page, NEW) {
  const hist = [];
  for (const name of await listDisk(page, '.design-history')) hist.push({ name, text: await readDisk(page, '.design-history/' + name) });
  const version = {};
  for (const f of FILES) {
    const text = await readDisk(page, f);
    expect([OLD[f], NEW[f]], f + ' is whole').toContain(text);
    version[f] = text === NEW[f] ? 'new' : 'old';
    if (text === NEW[f]) expect(hist.filter((h) => h.name.startsWith(f + '.')).map((h) => h.text), 'the history has the old ' + f).toContain(OLD[f]);
  }
  expect(await readDisk(page, 'index.html')).toBe(MOCK);
  expect(await readDisk(page, 'layers.json')).toBe(MAN);
  return version;
}

async function throwCase(browser, point, NEW) {
  const context = await browser.newContext(), page = await context.newPage();
  try {
    await setup(page, point.phase);
    await run(page, point.phase, { at: point.at, mode: 'throw' });
    const hit = await page.evaluate((i) => window.__faultOps[i], point.at - 1);
    expect(hit && opName(hit), 'the fault hit the planned call').toBe(opName(point));
    await faults(page, null);
    const version = await wholeFiles(page, NEW), after = await state(page);
    for (const f of FILES) {
      if (point.phase < 2 && version[f] === 'old') expect(after.changes, 'the change of ' + f + ' stays in the list').toContain(PROP[f]);
      if (point.phase === 2 && version[f] === 'new') expect(after.history[0], f + ' can still be reverted').toContain(f);
    }
    // the same action again, with no fault
    if (point.phase === 0) { await run(page, 0); await run(page, 1); }
    else if (point.phase === 1 && after.changes.length) { await openSave(page); await run(page, 0); await run(page, 1); }
    else if (point.phase === 2 && after.history.length) await run(page, 2);
    await settle(page);
    const end = point.phase < 2 ? NEW : OLD;
    for (const f of FILES) expect(await readDisk(page, f), f + ' after the retry').toBe(end[f]);
    return version;
  } finally { await context.close(); }
}

const row = (kind, i, point, version) => console.log(`| ${kind} ${i} | ${PHASES[point.phase]} #${point.at} | ${opName(point)} | a ${version['a.css']}, b ${version['b.css']} |`);

for (let part = 0; part < 5; part++) {
  test(`Faults_50Throws_EveryFileIsWhole ${part + 1}/5`, async ({ browser }) => {
    const { ops, NEW } = await countOps(browser);
    expect(ops.length, 'calls of Gerar, Aprovar and Reverter').toBeGreaterThanOrEqual(50);
    for (const [i, point] of spread(ops, 50).entries()) {
      if (Math.floor(i / 10) !== part) continue;
      await test.step(`${PHASES[point.phase]} #${point.at} ${opName(point)}`, async () => row('throw', i + 1, point, await throwCase(browser, point, NEW)));
    }
  });
}

// The ten closes, as [phase, call]: the writes and the swaps (close, move) of drafts, histories, .bak and originals. By name, not by
// number: the number of reads can vary between runs.
const CLOSE_AT = [
  [0, 'write a.design-draft.css.layers.tmp'], [0, 'move b.design-draft.css.layers.tmp'],
  // the two 'close <file>.css.<stamp>' points are the only guard of "history before the original": keep them
  [1, 'close a.css.<stamp>'], [1, 'write a.css.bak'], [1, 'close a.css.layers.tmp'], [1, 'close b.css.<stamp>'], [1, 'close b.css.layers.tmp'],
  [2, 'write a.css.layers.tmp'], [2, 'move a.css.layers.tmp'], [2, 'move b.css.layers.tmp'],
];

for (let part = 0; part < 2; part++) {
  test(`Faults_10PageCloses_EveryFileIsWhole ${part + 1}/2`, async ({ browser }) => {
    const { ops, NEW } = await countOps(browser);
    const points = CLOSE_AT.map(([phase, call]) => ops.find((o) => o.phase === phase && opName(o) === call));
    expect(points.filter(Boolean), 'every close point is a call of the clean pass').toHaveLength(10);
    for (const [i, point] of points.entries()) {
      if (Math.floor(i / 5) !== part) continue;
      await test.step(`${PHASES[point.phase]} #${point.at} ${opName(point)}`, async () => {
        const context = await browser.newContext(), page = await context.newPage();
        try {
          await setup(page, point.phase);
          await run(page, point.phase, { at: point.at, mode: 'hang' }, false);
          await page.waitForFunction((at) => window.__faultOps.length >= at, point.at);
          expect(opName(await page.evaluate((i) => window.__faultOps[i], point.at - 1))).toBe(opName(point));
          await page.close();
          const next = await context.newPage();
          await next.goto('/lib/layers-core.js'); // same origin, without booting the app
          await next.evaluate(async () => { window.__proj = await (await navigator.storage.getDirectory()).getDirectoryHandle('proj'); });
          row('close', i + 1, point, await wholeFiles(next, NEW));
        } finally { await context.close(); }
      });
    }
  });
}

// Writes b.css with a full disk: every write() from then on fails, the fallback that rewrites the original included.
test('Approve_DiskFullOnTheSecondFile_FirstIsNewSecondIsOldAndStaysInTheList', async ({ browser, page }) => {
  const { NEW } = await countOps(browser);
  await setup(page, 1);
  await page.evaluate(() => {
    const l = window.__logic, orig = l.writeText.bind(l);
    l.writeText = (p, text) => { if (p === 'b.css') window.__armFaults({ at: 1, only: ['write'], sticky: true, error: 'QuotaExceededError' }); return orig(p, text); };
  });
  await run(page, 1);
  await faults(page, null);
  expect(await wholeFiles(page, NEW)).toEqual({ 'a.css': 'new', 'b.css': 'old' });
  expect(await state(page)).toEqual({ changes: ['marginTop'], history: [['a.css']] });
});

test('Faults_OperationThePrototypeLacks_IsNotInstalled', async ({ page }) => {
  await page.goto('/lib/layers-core.js');
  await page.evaluate(() => { delete FileSystemHandle.prototype.move; delete FileSystemFileHandle.prototype.move; });
  await faults(page, null);
  expect(await page.evaluate(() => typeof FileSystemFileHandle.prototype.move)).toBe('undefined');
});

// The modal closed, the project reloaded and the deleted file, around the writes of Aprovar and Reverter.
// Runs `what` once, right before the first call of the app method `method` that matches `arg`.
const before = (page, method, what, arg = null) => page.evaluate(({ method, what, arg }) => {
  const l = window.__logic, orig = l[method];
  const acts = {
    close: () => new Promise((r) => l.setState({ modal: null }, r)),
    reload: async () => { await new Promise((r) => l.setState({ modal: null }, r)); await l.loadProject(); await new Promise((r) => l.setState({}, r)); window.__reloaded = l.state.changes.map((c) => c.prop).sort(); },
    supersede: async () => { await new Promise((r) => l.setState({ modal: null }, r)); l.loadedSeq = ++l.loadSeq; window.__reloaded = l.state.changes.map((c) => c.prop).sort(); }, // another load took over: no gesture gets here while Aprovar writes
  };
  l[method] = async function (...args) {
    if (arg === null || String(args[0]).startsWith(arg)) { l[method] = orig; await acts[what](); }
    return orig.apply(this, args);
  };
}, { method, what, arg });
const after = (page) => page.evaluate(() => {
  const l = window.__logic, s = l.state;
  return { modal: s.modal && s.modal.stage, changes: s.changes.map((c) => c.prop).sort(), history: s.history.map((h) => h.files.map((f) => f.path)), badge: l.badgeText(), toast: s.toast && s.toast.msg };
});
const disk = async (page) => Object.fromEntries(await Promise.all(FILES.map(async (f) => [f, await readDisk(page, f)])));

test('Approve_ModalClosedWhileWriting_RunsToTheEndAsWithItOpen', async ({ browser, page }) => {
  const { NEW } = await countOps(browser);
  await setup(page, 1);
  await before(page, 'writeText', 'close', 'b.css'); // a.css is written by then
  await run(page, 1);
  expect(await disk(page)).toEqual(NEW);
  expect(await after(page)).toEqual({ modal: null, changes: [], history: [FILES], badge: '', toast: null });
});

test('Approve_ModalClosedWhileWritingAndAFileFails_TheToastTells', async ({ page }) => {
  await setup(page, 1);
  await page.evaluate(() => {
    const l = window.__logic, orig = l.writeText;
    l.writeText = async function (p, text) {
      if (p !== 'b.css') return orig.call(this, p, text);
      await new Promise((r) => l.setState({ modal: null }, r));
      throw new Error('disco cheio');
    };
  });
  await run(page, 1);
  expect(await after(page)).toMatchObject({ modal: null, changes: ['marginTop'], history: [['a.css']], toast: '✗ b.css: disco cheio' });
});

test('Approve_ModalClosedBeforeTheFirstWrite_WritesNothing', async ({ page }) => {
  await setup(page, 1);
  await before(page, 'readText', 'close');
  await run(page, 1);
  expect(await disk(page)).toEqual(OLD);
  expect(await listDisk(page, '.design-history')).toEqual([]);
  expect(await after(page)).toMatchObject({ modal: null, changes: ['marginTop', 'paddingTop'], history: [], toast: null });
});

test('Approve_ModalClosedWhileProving_WritesNothing', async ({ page }) => {
  await setup(page, 1);
  await page.evaluate(async () => { // an edit by hand makes Aprovar prove again
    const w = await (await window.__proj.getFileHandle('a.design-draft.css')).createWritable();
    await w.write('.a { padding-top: 8px; color: red; }\n'); await w.close();
  });
  await before(page, 'proveSet', 'close');
  await run(page, 1);
  expect(await disk(page)).toEqual(OLD);
  expect(await listDisk(page, '.design-history')).toEqual([]);
  expect(await after(page)).toMatchObject({ modal: null, changes: ['marginTop', 'paddingTop'], history: [], toast: null });
});

for (const [name, at] of [['BeforeTheFirstWrite', ['readText', 'a.css']], ['AfterTheFirstFile', ['writeText', '.design-history/b.css']]]) {
  test(`Approve_Reload${name}_LeavesTheNewLoadAlone`, async ({ browser, page }) => {
    const { NEW } = await countOps(browser);
    await setup(page, 1);
    const first = name === 'AfterTheFirstFile';
    await before(page, at[0], first ? 'supersede' : 'reload', at[1]);
    await run(page, 1);
    expect(await disk(page)).toEqual({ 'a.css': first ? NEW['a.css'] : OLD['a.css'], 'b.css': OLD['b.css'] });
    const got = await after(page);
    expect(got.history).toEqual([]);
    expect(got.modal).toBe(null);
    expect(got.changes, 'what the new load restored is untouched by the old list').toEqual(await page.evaluate(() => window.__reloaded));
    expect(got.toast).toContain('projeto foi recarregado durante o Aprovar');
    expect(got.changes, 'nothing leaves the list').toEqual(['marginTop', 'paddingTop']);
    if (first) expect(got.toast).toContain('gravado a.css');
  });
}

test('Approve_OtherFolderWhileWriting_NothingGoesIntoIt', async ({ page }) => {
  await setup(page, 1);
  await page.evaluate(async () => {
    const l = window.__logic, root = await navigator.storage.getDirectory(), other = await root.getDirectoryHandle('other', { create: true });
    const w = await (await other.getFileHandle('b.css', { create: true })).createWritable(); await w.write('.other {}\n'); await w.close();
    window.__other = other;
    const orig = l.writeText;
    l.writeText = async function (p, text) { // the folder changes right after the history of b.css
      await orig.call(this, p, text);
      if (p.startsWith('.design-history/b.css')) { l.loadSeq++; await new Promise((r) => l.setState({ dir: other }, r)); }
    };
  });
  await run(page, 1);
  expect(await page.evaluate(async () => { const out = []; for await (const n of window.__other.keys()) out.push(n); return [out, await (await (await window.__other.getFileHandle('b.css')).getFile()).text()]; })).toEqual([['b.css'], '.other {}\n']);
  expect((await after(page)).history).toEqual([]);
});

// Approves with the date of a.css unread, so Reverter has only the text to compare.
async function approveUndated(page) {
  await setup(page, 1);
  await page.evaluate(() => {
    const l = window.__logic, orig = l.writeText;
    l.writeText = async function (p, text) { await orig.call(this, p, text); if (p === 'a.css') delete this.mtimes[p]; };
  });
  await run(page, 1);
  expect(await page.evaluate(() => Object.keys(window.__logic.state.history[0].text))).toEqual(['a.css']);
}

test('Rollback_UndatedFileDeletedOutside_Refuses', async ({ browser, page }) => {
  const { NEW } = await countOps(browser);
  await approveUndated(page);
  await page.evaluate(() => window.__proj.removeEntry('a.css'));
  await run(page, 2);
  expect(await disk(page)).toEqual({ 'a.css': null, 'b.css': NEW['b.css'] });
  expect(await after(page)).toMatchObject({ history: [FILES], toast: expect.stringContaining('Reverter recusado: a.css mudou fora do LAYERS') });
});

test('Rollback_UndatedFileUnreadable_Refuses', async ({ browser, page }) => {
  const { NEW } = await countOps(browser);
  await approveUndated(page);
  await page.evaluate(() => {
    const l = window.__logic, orig = l.readText;
    l.readText = async function (p, quiet) { if (p === 'a.css') throw new DOMException('injected', 'NotReadableError'); return orig.call(this, p, quiet); };
  });
  await run(page, 2);
  expect(await disk(page)).toEqual(NEW);
  expect(await after(page)).toMatchObject({ history: [FILES], toast: 'Reverter recusado: não foi possível ler a.css (injected).' });
});

test('Approve_ReloadWhileRewritingStoredLayouts_LeavesTheNewLoadAlone', async ({ page }) => {
  const layouts = [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'two', name: 'Two', mock: 'two.html' }];
  const body = '<p id="a" class="a">a</p><p id="b" class="b">b</p>';
  await project(page, { body, css: '.a{padding:1px !important}\n.b{color:red}', man: { layouts }, files: [['two.html', `<!doctype html><html><body>${body}</body></html>`]] });
  const go = async (id) => {
    await act(page, 'switchLayout', id);
    await expect.poll(() => page.evaluate((id) => { const l = window.__logic; return !!l.state.project && l.state.project.layoutId === id && l.loadedSeq === l.loadSeq; }, id)).toBe(true);
    await settle(page);
  };
  await go('two');
  await edit(page, '#a', 'paddingTop', '8px', 'one'); // the file cannot show it: it stays stored for Two
  await go('main');
  await edit(page, '#b', 'marginTop', '5px', 'one');
  await openSave(page);
  await expect.poll(() => page.evaluate(() => !window.__logic.state.modal.loading)).toBe(true);
  await run(page, 0);
  await before(page, 'keepRefused', 'reload');
  await run(page, 1);
  expect(await readDisk(page, 'style.css')).toContain('margin-top: 5px');
  const got = await after(page);
  expect(got.history).toEqual([]);
  expect(got.toast).toContain('projeto foi recarregado durante o Aprovar: gravado style.css');
});

// The same Aprovar with the modal open and closed midway, over two layouts so that the badge has something to count.
test('Approve_ModalClosedWhileWriting_ListsHistoryAndBadgeAsWithItOpen', async ({ browser }) => {
  const layouts = [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'two', name: 'Two', mock: 'two.html' }];
  const body = '<p id="a" class="a">a</p><p id="b" class="b">b</p>';
  const approveAcross = async (closed) => {
    const context = await browser.newContext(), page = await context.newPage();
    try {
      await project(page, { body, css: '.a{padding:1px !important}\n.b{color:red}', man: { layouts }, files: [['two.html', `<!doctype html><html><body>${body}</body></html>`]] });
      const go = async (id) => {
        await act(page, 'switchLayout', id);
        await expect.poll(() => page.evaluate((id) => { const l = window.__logic; return !!l.state.project && l.state.project.layoutId === id && l.loadedSeq === l.loadSeq; }, id)).toBe(true);
        await settle(page);
      };
      await go('two');
      await edit(page, '#a', 'paddingTop', '8px', 'one');
      await go('main');
      await edit(page, '#b', 'marginTop', '5px', 'one');
      await openSave(page);
      await expect.poll(() => page.evaluate(() => !window.__logic.state.modal.loading)).toBe(true);
      await run(page, 0);
      if (closed) await before(page, 'writeText', 'close', 'style.css');
      await run(page, 1);
      return await page.evaluate(() => {
        const l = window.__logic, s = l.state;
        return { modal: !!s.modal, changes: s.changes.map((c) => c.prop), history: s.history.map((h) => h.files.map((f) => f.path)), badge: l.badgeText(), pend: { ...s.layoutPend }, badges: { ...s.layoutBadges } };
      });
    } finally { await context.close(); }
  };
  const open = await approveAcross(false), closed = await approveAcross(true);
  expect(open).toMatchObject({ modal: true, badge: '(1)', history: [['style.css']] });
  expect(closed).toEqual({ ...open, modal: false });
});

// What the person does, with the modal closed, after a.css is written and before b.css is.
const meanwhile = (page, what) => page.evaluate((what) => {
  const l = window.__logic, orig = l.writeText, commit = (s) => new Promise((r) => l.setState(s, r));
  l.writeText = async function (p, text) {
    if (p.startsWith('.design-history/b.css')) {
      l.writeText = orig;
      await commit({ modal: null });
      if (what.undo) l.undo();
      else {
        const node = l.state.nodes.find((n) => l.els[n.id] === l.mockRoot.querySelector('#a'));
        await commit({ scope: 'one', selId: node.id });
        l.applyEdit(what.prop, what.value);
      }
      await commit({});
    }
    return orig.call(this, p, text);
  };
}, what);
const listed = (page) => page.evaluate(() => {
  const s = window.__logic.state;
  return { changes: s.changes.map((c) => [c.prop, c.from, c.to]), dom: s.history.map((h) => h.dom.map((c) => [c.prop, c.to]).sort()) };
});
const inline = (page, sel, prop) => page.evaluate(([sel, prop]) => window.__logic.mockRoot.querySelector(sel).style[prop], [sel, prop]);
const APPROVED = [['marginTop', '9px'], ['paddingTop', '8px']];

test('Approve_EditMadeWhileWriting_StaysPendingAndGoesInTheNextSave', async ({ browser, page }) => {
  const { NEW } = await countOps(browser);
  await setup(page, 1);
  await meanwhile(page, { prop: 'paddingBottom', value: '7px' });
  await run(page, 1);
  expect(await disk(page)).toEqual(NEW);
  expect(await listed(page)).toMatchObject({ changes: [['paddingBottom', expect.any(String), '7px']], dom: [APPROVED] });
  expect(await inline(page, '#a', 'paddingBottom')).toBe('7px');
  await openSave(page); await run(page, 0); await run(page, 1);
  expect(await readDisk(page, 'a.css')).toContain('padding-bottom: 7px');
  expect((await listed(page)).changes).toEqual([]);
});

test('Approve_SamePropertyEditedWhileWriting_StaysPendingAndReverterKeepsIt', async ({ browser, page }) => {
  const { NEW } = await countOps(browser);
  await setup(page, 1);
  await meanwhile(page, { prop: 'paddingTop', value: '12px' });
  await run(page, 1);
  expect(await disk(page)).toEqual(NEW);
  expect(await listed(page), 'the pending change starts from what the file has').toEqual({ changes: [['paddingTop', '8px', '12px']], dom: [APPROVED] });
  expect(await inline(page, '#a', 'paddingTop')).toBe('12px');
  await run(page, 2);
  expect(await disk(page)).toEqual(OLD);
  expect((await listed(page)).changes.map((c) => [c[0], c[2]])).toEqual([['paddingTop', '12px']]);
  expect([await inline(page, '#a', 'paddingTop'), await inline(page, '#b', 'marginTop')]).toEqual(['12px', '']);
  await page.evaluate(() => window.__logic.revert(window.__logic.state.changes[0]));
  await settle(page);
  expect(await inline(page, '#a', 'paddingTop'), 'reverting it goes back to the restored file').toBe('');
});

test('Approve_UndoWhileWriting_HistoryAndPreviewFollowTheFiles', async ({ browser, page }) => {
  const { NEW } = await countOps(browser);
  await setup(page, 1);
  await meanwhile(page, { undo: true }); // takes back the edit of #b, whose file is about to be written
  await run(page, 1);
  expect(await disk(page)).toEqual(NEW);
  expect(await listed(page)).toEqual({ changes: [], dom: [APPROVED] });
  expect([await inline(page, '#a', 'paddingTop'), await inline(page, '#b', 'marginTop')]).toEqual(['8px', '9px']);
  await run(page, 2);
  expect(await disk(page)).toEqual(OLD);
  expect([await inline(page, '#a', 'paddingTop'), await inline(page, '#b', 'marginTop')]).toEqual(['', '']);
});

// One rule, two changes that overlap: the shorthand is taken back while b.css is written, the side stays in the list.
test('Approve_ShorthandTakenBackWhileWriting_TheApprovedSideStillShows', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p id="b" class="b">b</p>', css: '.a{color:red}\n.b{color:red}' });
  await edit(page, '#a', 'padding', '4px', 'one');
  await edit(page, '#a', 'paddingTop', '9px', 'one');
  await openSave(page); await run(page, 0);
  await page.evaluate(() => {
    const l = window.__logic, orig = l.writeText;
    l.writeText = async function (p, text) {
      l.writeText = orig; await new Promise((r) => l.setState({ modal: null }, r));
      l.revert(l.state.changes.find((c) => c.prop === 'padding')); await new Promise((r) => l.setState({}, r));
      return orig.call(this, p, text);
    };
  });
  await run(page, 1);
  expect(await readDisk(page, 'style.css')).toMatch(/padding: 4px;\s*padding-top: 9px/);
  expect(await listed(page)).toMatchObject({ changes: [] });
  expect([await inline(page, '#a', 'paddingTop'), await inline(page, '#a', 'paddingLeft')]).toEqual(['9px', '4px']);
});

// The same key and value, made again for another rule: Interagir gave the element a stronger one in between.
test('Approve_SameValueMadeForAnotherRuleWhileWriting_StaysPending', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p id="b" class="b">b</p>', css: '.a{padding-top:1px}\n.a.on{padding-top:2px}', man: { interactions: [{ label: 'On', class: { selector: '#a', name: 'on' } }] } });
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await openSave(page); await run(page, 0);
  await page.evaluate(() => {
    const l = window.__logic, orig = l.writeText, commit = (s) => new Promise((r) => l.setState(s, r));
    l.writeText = async function (p, text) {
      l.writeText = orig; await commit({ modal: null });
      l.revert(l.state.changes[0]); await commit({});
      l.mockRoot.querySelector('#a').classList.add('on'); l.refreshHits(); l.scan(); await commit({});
      await commit({ scope: 'one', selId: l.state.nodes.find((n) => l.els[n.id].id === 'a').id }); l.applyEdit('paddingTop', '8px'); await commit({});
      window.__again = l.state.changes.map((c) => [c.key, c.src]);
      return orig.call(this, p, text);
    };
  });
  await run(page, 1);
  expect(await page.evaluate(() => window.__again)).toEqual([[expect.stringContaining('|paddingTop'), 'style.css|.a.on|2']]);
  expect(await readDisk(page, 'style.css')).toBe('.a{padding-top: 8px}\n.a.on{padding-top:2px}');
  expect((await listed(page)).changes.map((c) => [c[0], c[2]])).toEqual([['paddingTop', '8px']]);
});

test('Approve_GroupTakenBackAndOneEditedWhileWriting_TheOtherShowsTheFile', async ({ page }) => {
  await project(page, { body: '<p id="a" class="a">a</p><p id="b" class="a">b</p><p>c</p>', css: '.a{padding-top:1px}' });
  await edit(page, '#a', 'paddingTop', '8px', 'all');
  await openSave(page); await run(page, 0);
  await page.evaluate(() => {
    const l = window.__logic, orig = l.writeText, commit = (s) => new Promise((r) => l.setState(s, r));
    l.writeText = async function (p, text) {
      l.writeText = orig; await commit({ modal: null });
      l.revert(l.state.changes[0]); await commit({ scope: 'one', selId: l.state.nodes.find((n) => l.els[n.id].id === 'a').id }); l.applyEdit('paddingTop', '12px'); await commit({});
      return orig.call(this, p, text);
    };
  });
  await run(page, 1);
  expect(await readDisk(page, 'style.css')).toBe('.a{padding-top: 8px}');
  expect((await listed(page)).changes.map((c) => c[2])).toEqual(['12px']);
  expect([await inline(page, '#a', 'paddingTop'), await inline(page, '#b', 'paddingTop')]).toEqual(['12px', '8px']);
});

// What replaces the project or the layout is refused while Gerar, Aprovar or Reverter runs: a file not written yet would lose its edit.
const LAYOUTS = [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'two', name: 'Two', mock: 'two.html' }];
const STATES = [{ name: 'um', mock: 'index.html' }, { name: 'dois', mock: 'two.html' }];
async function setupMore(page, man) {
  await connectEntries(page, [['layers.json', JSON.stringify({ ...JSON.parse(MAN), ...man })], ['index.html', MOCK], ['two.html', MOCK], ...Object.entries(OLD)]);
  await act(page);
}
const onLayout = async (page, id) => {
  await act(page, 'switchLayout', id);
  await expect.poll(() => page.evaluate((id) => { const l = window.__logic; return l.state.project.layoutId === id && l.loadedSeq === l.loadSeq; }, id)).toBe(true);
  await settle(page);
};
const editBoth = async (page) => { await edit(page, '#a', 'paddingTop', '8px', 'one'); await edit(page, '#b', 'marginTop', '9px', 'one'); };
// Runs `gesture` with the dialog closed, right before the first write whose path starts with `at`; keeps the toast it gave.
const gestureAt = (page, gesture, at, arg = null) => page.evaluate(({ gesture, at, arg }) => {
  const l = window.__logic, orig = l.writeText, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const zip = async () => { window.showOpenFilePicker = async () => [{ getFile: async () => new File([new Uint8Array([80, 75, 5, 6, ...Array(18).fill(0)])], 'p.zip') }]; await l.pickZip(); };
  const gestures = {
    keyR: () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true })),
    menuReload: () => l.renderVals().reloadItem(),
    layout: () => l.renderVals().layoutChips.find((c) => c.id === arg).pick(),
    state: () => l.switchState('dois'),
    restructure: () => l.restructureProject(),
    reset: () => l.resetUI(),
    pickDir: () => l.pickDir(),
    useDir: () => l.useDir(window.__proj, true),
    zip,
    useRepo: () => l.useRepo({ path: 'https://github.com/o/r' }),
    loadRepo: async () => { window.fetch = async () => ({ status: 200, ok: true, json: async () => ({ default_branch: 'main' }) }); await l.loadRepo({ owner: 'o', repo: 'r' }); },
    undoAcross: () => l.undo(),
    salvar: () => l.openSave(),
    reverter: () => l.rollback(l.state.history[0]),
  };
  window.__got = null;
  l.writeText = async function (p, text) {
    if (window.__got === null && p.startsWith(at)) {
      window.__got = '';
      await new Promise((r) => l.setState({ modal: null, toast: null }, r));
      const seq = l.loadSeq; await gestures[gesture](); await wait(200);
      window.__got = { toast: l.state.toast && l.state.toast.msg, modal: l.state.modal && l.state.modal.stage, loads: l.loadSeq - seq };
    }
    return orig.call(this, p, text);
  };
}, { gesture, at, arg });
const got = (page) => page.evaluate(() => window.__got);
const BUSY = 'O Salvar ainda está gravando — ', THEN = ' quando ele terminar.';

for (const [gesture, tail, man = {}] of [
  ['keyR', 'o projeto não foi recarregado. Recarregue de novo'],
  ['menuReload', 'o projeto não foi recarregado. Recarregue de novo'],
  ['layout', 'o layout não foi trocado. Troque de novo', { layouts: LAYOUTS }],
  ['state', 'o estado não foi trocado. Troque de novo', { states: STATES }],
  ['restructure', 'o projeto não foi reanalisado. Reanalise de novo'],
  ['reset', 'a interface não foi zerada. Zere de novo'],
  ['pickDir', 'o projeto não foi trocado. Escolha de novo'],
  ['useDir', 'o projeto não foi trocado. Escolha de novo'],
  ['zip', 'o projeto não foi trocado. Escolha de novo'],
  ['useRepo', 'o projeto não foi trocado. Escolha de novo'],
  ['loadRepo', 'o projeto não foi trocado. Escolha de novo'],
]) {
  test(`Approve_${gesture}WhileWriting_IsRefusedAndBothFilesAreWritten`, async ({ browser, page }) => {
    const { NEW } = await countOps(browser);
    await setupMore(page, man);
    await editBoth(page); await openSave(page); await run(page, 0);
    await gestureAt(page, gesture, '.design-history/b.css', 'two');
    await run(page, 1);
    expect(await got(page)).toEqual({ toast: BUSY + tail + THEN, modal: null, loads: 0 });
    expect(await disk(page)).toEqual(NEW);
    expect(await after(page)).toMatchObject({ changes: [], history: [FILES] });
  });
}

// The file that is not written keeps its edit, in the list and in what is stored: a switch used to drop it with the old hash.
test('Approve_LayoutChosenWhileWritingAndTheOtherFileFails_TheEditSurvivesALaterSwitch', async ({ page }) => {
  await setupMore(page, { layouts: LAYOUTS });
  await editBoth(page); await openSave(page); await run(page, 0);
  await page.evaluate(() => { const l = window.__logic, orig = l.writeText; l.writeText = async function (p, text) { if (p === 'b.css') throw new Error('disco cheio'); return orig.call(this, p, text); }; });
  await gestureAt(page, 'layout', '.design-history/b.css', 'two');
  await run(page, 1);
  await expect.poll(() => page.evaluate(() => { const l = window.__logic; return l.loadedSeq === l.loadSeq; })).toBe(true);
  await onLayout(page, 'two'); await onLayout(page, 'main');
  expect((await state(page)).changes).toEqual(['marginTop']);
});

test('Approve_UndoOfAnotherLayoutWhileWriting_SaysWhy', async ({ browser, page }) => {
  const { NEW } = await countOps(browser);
  await setupMore(page, { layouts: LAYOUTS });
  await editBoth(page); // the steps of Main are the last ones once Two has none
  await onLayout(page, 'two');
  await openSave(page);
  await expect.poll(() => page.evaluate(() => !window.__logic.state.modal.loading)).toBe(true);
  await run(page, 0);
  await gestureAt(page, 'undoAcross', '.design-history/b.css');
  await run(page, 1);
  expect(await got(page)).toEqual({ toast: BUSY + 'nada foi desfeito. Desfaça de novo' + THEN, modal: null, loads: 0 });
  expect(await disk(page)).toEqual(NEW);
});

for (const gesture of ['reset', 'useDir']) {
  test(`Draft_${gesture}WhileWriting_IsRefused`, async ({ page }) => {
    await setup(page, 0);
    await gestureAt(page, gesture, 'b.design-draft.css');
    await run(page, 0);
    expect(await got(page)).toMatchObject({ toast: expect.stringContaining(BUSY), loads: 0 });
    expect(await state(page)).toEqual({ changes: ['marginTop', 'paddingTop'], history: [] });
  });
}

test('Salvar_ClosedAndOpenedWhileAprovarWrites_IsRefusedAndTheHistoryHasTheOldText', async ({ browser, page }) => {
  const { NEW } = await countOps(browser);
  await setup(page, 1);
  await gestureAt(page, 'salvar', '.design-history/b.css');
  await run(page, 1);
  expect(await got(page)).toEqual({ toast: BUSY + 'o plano não foi aberto. Abra Salvar de novo' + THEN, modal: null, loads: 0 });
  expect(await wholeFiles(page, NEW)).toEqual({ 'a.css': 'new', 'b.css': 'new' });
  expect((await after(page)).history).toEqual([FILES]);
});

test('Salvar_WhileTheProjectLoads_IsRefused', async ({ page }) => {
  await setup(page, 0);
  const res = await page.evaluate(async () => {
    const l = window.__logic; await new Promise((r) => l.setState({ modal: null }, r));
    const load = l.loadProject(); l.openSave(); await new Promise((r) => l.setState({}, r));
    const out = [l.state.modal, l.state.toast && l.state.toast.msg]; await load; return out;
  });
  expect(res).toEqual([null, 'O projeto ainda está carregando — tente de novo em instantes.']);
});

for (const [phase, at] of [[0, 'c.design-draft.css'], [1, '.design-history/c.css']]) {
  test(`Rollback_While${PHASES[phase]}Runs_IsRefused`, async ({ browser, page }) => {
    const { NEW } = await countOps(browser);
    await connectEntries(page, [['layers.json', JSON.stringify({ ...JSON.parse(MAN), styles: [...FILES, 'c.css'] })], ['index.html', MOCK.replace('</body>', '<p id="c" class="c">c</p></body>')], ...Object.entries(OLD), ['c.css', '.c { margin-top: 1px; }\n']]);
    await act(page);
    await editBoth(page); await openSave(page); await run(page, 0); await run(page, 1);
    await edit(page, '#c', 'marginTop', '4px', 'one'); await openSave(page); if (phase) await run(page, 0);
    await gestureAt(page, 'reverter', at);
    await run(page, phase);
    expect((await got(page)).toast).toBe(BUSY + 'nada foi revertido. Reverta de novo' + THEN);
    expect(await disk(page)).toEqual(NEW);
    expect((await after(page)).history).toEqual(phase ? [['c.css'], FILES] : [FILES]);
  });
}

for (const [gesture, tail] of [['salvar', 'o plano não foi aberto. Abra Salvar de novo'], ['keyR', 'o projeto não foi recarregado. Recarregue de novo'], ['reverter', 'nada foi revertido. Reverta de novo']]) {
  test(`Rollback_${gesture}WhileWriting_IsRefusedAndTheNewEditStays`, async ({ page }) => {
    await setup(page, 2);
    await edit(page, '#a', 'paddingBottom', '7px', 'one');
    await gestureAt(page, gesture, 'b.css');
    await run(page, 2);
    expect(await got(page)).toEqual({ toast: 'O Reverter ainda está gravando — ' + tail + THEN, modal: null, loads: 0 });
    expect(await disk(page)).toEqual(OLD);
    expect(await after(page)).toMatchObject({ changes: ['paddingBottom'], history: [] });
  });
}

// The button of the history is behind the dialog and takes the keyboard focus.
test('Rollback_WithADraftWaiting_IsRefusedAndAprovarKeepsBoth', async ({ page }) => {
  await setup(page, 2);
  await edit(page, '#a', 'paddingBottom', '7px', 'one'); await openSave(page); await run(page, 0);
  await run(page, 2);
  expect(await after(page)).toMatchObject({ modal: 'draft', history: [FILES], toast: 'feche o painel aberto antes de reverter' });
  await run(page, 1);
  expect(await readDisk(page, 'a.css')).toMatch(/padding-top: 8px[\s\S]*padding-bottom: 7px/);
});

test('Rollback_DatedFileDeletedOutsideAfterAReload_Refuses', async ({ browser, page }) => {
  const { NEW } = await countOps(browser);
  await setup(page, 2);
  await page.evaluate(async () => { const l = window.__logic; await new Promise((r) => l.setState({ modal: null }, r)); await l.loadProject(); await window.__proj.removeEntry('a.css'); });
  await run(page, 2);
  expect(await disk(page)).toEqual({ 'a.css': null, 'b.css': NEW['b.css'] });
  expect(await after(page)).toMatchObject({ history: [FILES], toast: expect.stringContaining('Reverter recusado: a.css mudou fora do LAYERS') });
});

// The gesture came first and the write started while it waited (picker, request, backup, an open question): asked again before anything is replaced.
for (const [name, tail] of [
  ['pickDir', 'o projeto não foi trocado. Escolha de novo'], ['pickZip', 'o projeto não foi trocado. Escolha de novo'], ['loadRepo', 'o projeto não foi trocado. Escolha de novo'],
  ['doRestructure', 'o projeto não foi reanalisado. Reanalise de novo'], ['confirm', 'nada foi feito. Confirme de novo'],
]) {
  test(`Gesture_WriteStartedDuring${name[0].toUpperCase()}${name.slice(1)}_ProjectStays`, async ({ page }) => {
    await setup(page, 0);
    const res = await page.evaluate(async (name) => {
      const l = window.__logic, start = () => { l.approveBusy = true; }, commit = (s) => new Promise((r) => l.setState(s, r));
      await commit({ modal: null });
      window.showDirectoryPicker = async () => { start(); return window.__proj; };
      window.showOpenFilePicker = async () => { start(); return [{ getFile: async () => new File([new Uint8Array([80, 75, 5, 6, ...Array(18).fill(0)])], 'p.zip') }]; };
      window.fetch = async () => { start(); return { status: 200, ok: true, json: async () => ({}) }; };
      const seq = l.loadSeq;
      if (name === 'confirm') { l.reloadProject(); await commit({}); start(); l.renderVals().confirmYes(); }
      else {
        const backup = l.backupLayout; l.backupLayout = async function () { const out = await backup.call(this); start(); return out; };
        await l[name]({ owner: 'o', repo: 'r' });
      }
      await new Promise((r) => setTimeout(r, 200));
      return { loads: l.loadSeq - seq, toast: l.state.toast && l.state.toast.msg, changes: l.state.changes.length, dir: l.state.dirName };
    }, name);
    expect(res).toEqual({ loads: 0, toast: BUSY + tail + THEN, changes: 2, dir: 'proj' });
  });
}

// S12.2: every approved file keeps its own history copy. The clock is frozen, so both Aprovar share the minute stamp.
const T = '20261227-1000';
const approveNow = async (page) => { await openSave(page); await run(page, 0); await run(page, 1); };
const freeze = (page) => page.clock.setFixedTime(new Date('2026-12-27T10:00:00Z'));

test('Approve_SameBasenameInTwoFolders_EachKeepsItsOwnHistoryAndRollback', async ({ page }) => {
  const files = ['a/style.css', 'b/style.css'];
  const man = JSON.stringify({ name: 'Faults', viewport: { width: 600, height: 400 }, mock: 'index.html', styles: files });
  await freeze(page);
  await connectEntries(page, [['layers.json', man], ['index.html', MOCK], [files[0], OLD['a.css']], [files[1], OLD['b.css']]]);
  await act(page);
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await edit(page, '#b', 'marginTop', '9px', 'one');
  await approveNow(page);
  const hist = await page.evaluate(() => window.__logic.state.history[0].files.map((f) => f.hist));
  expect(hist).toEqual(files.map((f) => '.design-history/' + f + '.' + T));
  expect(await readDisk(page, hist[0])).toBe(OLD['a.css']);
  expect(await readDisk(page, hist[1])).toBe(OLD['b.css']);
  await run(page, 2);
  expect(await readDisk(page, files[0])).toBe(OLD['a.css']);
  expect(await readDisk(page, files[1])).toBe(OLD['b.css']);
});

test('Approve_SameFileTwiceInOneMinute_KeepsBothCopiesAndShowsTheWrittenName', async ({ page }) => {
  await freeze(page);
  await connectEntries(page, [['layers.json', MAN], ['index.html', MOCK], ...Object.entries(OLD)]);
  await act(page);
  await edit(page, '#a', 'paddingTop', '8px', 'one');
  await approveNow(page);
  const first = await readDisk(page, 'a.css');
  await edit(page, '#a', 'paddingTop', '12px', 'one');
  await openSave(page);
  const names = [`.design-history/a.css.${T}`, `.design-history/a.css.${T}-2`];
  await expect(page.getByText('histórico: ' + names[1])).toBeVisible(); // the plan names the copy that will be written
  await run(page, 0);
  await run(page, 1);
  await expect(page.getByText('histórico: ' + names[1])).toBeVisible(); // and so does the done stage
  expect(await page.evaluate(() => window.__logic.state.history.map((h) => h.files[0].hist))).toEqual([names[1], names[0]]);
  expect(await readDisk(page, names[0])).toBe(OLD['a.css']);
  expect(await readDisk(page, names[1])).toBe(first);
  await run(page, 2);
  expect(await readDisk(page, 'a.css'), 'the newest Reverter gives back the first approved text').toBe(first);
  await run(page, 2); // the older entry: the file changed after its approval, so it is refused and nothing is written
  expect(await readDisk(page, 'a.css')).toBe(first);
  expect(await historyLength(page)).toBe(1);
  await expect(page.getByText(/Reverter recusado: a\.css mudou fora do LAYERS/)).toBeVisible();
  expect(await readDisk(page, names[0]), 'its copy is still the original').toBe(OLD['a.css']);
});
