import crypto from 'node:crypto';
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { act, edit, project } from './ctx-helpers.js';
import { faults } from './fault-helpers.js';
import { connectFixture } from './folder-helpers.js';

// S12.2a: what the user did not edit survives a write, byte by byte. Disk content is compared as binary strings
// (one char per byte), never as decoded text: a decoded text hides exactly what these tests look for.
const bin = (text) => Buffer.from(text, 'utf8').toString('latin1');
const BOM = '\xef\xbb\xbf', NOT_UTF8 = 'não está em UTF-8 — nada foi gravado; converta-o para UTF-8 e recarregue o projeto (R)';
const BODY = '<p id="a" class="a">a</p><p id="b" class="b">b</p>';
const RULE = '.a { padding-top: 1px; }\n', BAD = '/* Bot\xe3o */\n' + RULE;
const TWO = { man: { styles: ['style.css', 'b.css'] }, files: [['b.css', '.b { margin-top: 1px; }\n']] };

const put = (page, rel, bytes) => page.evaluate(async ([rel, bytes]) => {
  const w = await (await window.__proj.getFileHandle(rel, { create: true })).createWritable();
  await w.write(Uint8Array.from(bytes, (c) => c.charCodeAt(0)));
  await w.close();
}, [rel, bytes]);
// { path: bytes } of every file in the connected folder, or in the OPFS folder of that name
const disk = (page, name) => page.evaluate(async (name) => {
  const out = {};
  const walk = async (dir, prefix) => {
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'directory') { await walk(h, prefix + name + '/'); continue; }
      out[prefix + name] = Array.from(new Uint8Array(await (await h.getFile()).arrayBuffer()), (b) => String.fromCharCode(b)).join('');
    }
  };
  await walk(name ? await (await navigator.storage.getDirectory()).getDirectoryHandle(name) : window.__proj, '');
  return out;
}, name);
const historyOf = (files, name) => Object.keys(files).filter((p) => p.startsWith('.design-history/' + name + '.')).map((p) => files[p]);
const press = (page) => page.evaluate(async () => { await window.__logic.loadProject(); await new Promise((r) => setTimeout(r, 200)); }); // R
// The project with the given bytes in style.css (and other files), read again from the disk.
async function start(page, files, opts = {}) {
  await project(page, { body: BODY, css: RULE, ...opts });
  for (const [rel, bytes] of Object.entries(files)) await put(page, rel, bytes);
  await press(page);
}
const run = (page, method) => page.evaluate(async (method) => {
  const l = window.__logic, commit = (s) => new Promise((r) => l.setState(s, r));
  if (method === 'makeDraft') { await commit({ modal: null }); l.openSave(); await commit({}); }
  await (method === 'rollback' ? l.rollback(l.state.history[0]) : l[method]()); await commit({});
}, method);
const state = (page) => page.evaluate(() => {
  const s = window.__logic.state;
  return { changes: s.changes.map((c) => c.prop), history: s.history.length, log: s.modal ? s.modal.log.join('\n') : '', toast: s.toast ? s.toast.msg : '' };
});
const editA = (page) => edit(page, '#a', 'paddingTop', '8px', 'one');
const sha = (bytes) => crypto.createHash('sha256').update(Buffer.from(bytes, 'latin1')).digest('hex');

test('Gerar_CssForaDeUtf8_RecusaSemTocarNoArquivo', async ({ page }) => {
  await start(page, { 'style.css': BAD });
  await editA(page);
  const before = await disk(page);
  await run(page, 'makeDraft');
  expect((await state(page)).log).toContain('✗ style.css: style.css ' + NOT_UTF8);
  await run(page, 'approve');
  expect(await disk(page), 'no draft, no .bak, no history, the same bytes').toEqual(before);
  expect(before['style.css']).toBe(BAD);
  expect(await state(page)).toMatchObject({ changes: ['paddingTop'], history: 0 });
});

test('Gerar_UmForaDeUtf8EUmValido_GravaSoOValido', async ({ page }) => {
  await start(page, { 'style.css': BAD }, TWO);
  await editA(page);
  await edit(page, '#b', 'marginTop', '9px', 'one');
  await run(page, 'makeDraft');
  await run(page, 'approve');
  const files = await disk(page);
  expect(files['b.css']).toBe('.b { margin-top: 9px; }\n');
  expect(files['style.css']).toBe(BAD);
  expect(Object.keys(files).filter((p) => p.includes('style.')), 'nothing next to the refused file').toEqual(['style.css']);
  expect(await state(page)).toMatchObject({ changes: ['paddingTop'], history: 1 });
});

test('Gerar_FolhaSemEdicaoForaDeUtf8_NaoImpede', async ({ page }) => {
  await start(page, { 'style.css': BAD }, TWO);
  await edit(page, '#b', 'marginTop', '9px', 'one');
  await run(page, 'makeDraft');
  await run(page, 'approve');
  const files = await disk(page);
  expect(files['b.css']).toBe('.b { margin-top: 9px; }\n');
  expect(files['style.css']).toBe(BAD);
  expect(await state(page)).toMatchObject({ changes: [], history: 1 });
});

test('VerDiff_CssForaDeUtf8_DizOMotivo', async ({ page }) => {
  await start(page, { 'style.css': BAD });
  await editA(page);
  await run(page, 'openDiff');
  expect(await page.evaluate(() => window.__logic.state.diff.map((d) => [d.path, d.note, d.lines.length]))).toEqual([['style.css', '(style.css ' + NOT_UTF8 + ')', 0]]);
});

test('Aprovar_ArquivoViraForaDeUtf8_Recusa', async ({ page }) => {
  // both read as the same text once the lone byte is replaced
  await start(page, { 'style.css': '/* Bot\xef\xbf\xbdo */\n' + RULE });
  await editA(page);
  await run(page, 'makeDraft');
  await put(page, 'style.css', BAD);
  await run(page, 'approve');
  const files = await disk(page);
  expect(files['style.css']).toBe(BAD);
  expect(Object.keys(files).sort()).toEqual(['index.html', 'layers.json', 'style.css', 'style.design-draft.css']);
  expect(await state(page)).toMatchObject({ changes: ['paddingTop'], history: 0 });
  expect((await state(page)).log).toContain('✗ style.css: style.css ' + NOT_UTF8);
});

test('Aprovar_RascunhoForaDeUtf8_Recusa', async ({ page }) => {
  await start(page, {});
  await editA(page);
  await run(page, 'makeDraft');
  const draft = '/* Bot\xe3o */\n.a { padding-top: 8px; }\n';
  await put(page, 'style.design-draft.css', draft);
  await run(page, 'approve');
  const files = await disk(page);
  expect(files['style.css']).toBe(RULE);
  expect(files['style.design-draft.css']).toBe(draft);
  expect(Object.keys(files).sort()).toEqual(['index.html', 'layers.json', 'style.css', 'style.design-draft.css']);
  expect(await state(page)).toMatchObject({ changes: ['paddingTop'], history: 0 });
  expect((await state(page)).log).toContain('✗ style.css: style.design-draft.css ' + NOT_UTF8);
});

test('Aprovar_CssComBom_PreservaOsBytes', async ({ page }) => {
  const old = BOM + bin('/* Botão */\r\n') + '.a { padding-top: 1px; }\r\n', now = old.replace('1px', '8px');
  await start(page, { 'style.css': old });
  await editA(page);
  await run(page, 'makeDraft');
  await run(page, 'approve');
  let files = await disk(page);
  expect(files['style.css']).toBe(now);
  expect(historyOf(files, 'style.css')).toEqual([old]);
  expect(files['style.css.bak']).toBe(old);
  const entry = await page.evaluate(() => window.__logic.writeLog.find((w) => w.path === 'style.css'));
  expect(entry).toMatchObject({ from: old.length, to: now.length, fromHash: sha(old), toHash: sha(now), bak: true });
  await run(page, 'rollback');
  files = await disk(page);
  expect(files['style.css']).toBe(old);
  expect(await state(page)).toMatchObject({ history: 0 });
});

test('Aprovar_CssComDoisBoms_PreservaOsDois', async ({ page }) => {
  const old = BOM + BOM + '.z { color: red; }\n' + RULE; // the second one is part of the first selector
  await start(page, { 'style.css': old });
  await editA(page);
  await run(page, 'makeDraft');
  await run(page, 'approve');
  expect((await disk(page))['style.css']).toBe(old.replace('1px', '8px'));
});

test('Aprovar_BakDoUsuario_NaoSobrescreve', async ({ page }) => {
  await start(page, { 'style.css.bak': 'MY OWN BACKUP' });
  await editA(page);
  await run(page, 'makeDraft');
  await run(page, 'approve');
  let files = await disk(page);
  expect(files['style.css']).toBe('.a { padding-top: 8px; }\n');
  expect(files['style.css.bak']).toBe('MY OWN BACKUP');
  expect(historyOf(files, 'style.css')).toEqual([RULE]);
  expect(Object.keys(files).filter((p) => p.startsWith('style.')).sort(), 'the history has the original: no other copy').toEqual(['style.css', 'style.css.bak']);
  await run(page, 'rollback');
  files = await disk(page);
  expect(files['style.css']).toBe(RULE);
  expect(files['style.css.bak']).toBe('MY OWN BACKUP');
  expect(files['style.css.bak-2'], 'the approved version, which nothing else keeps').toBe('.a { padding-top: 8px; }\n');
});

// The history entry of an earlier Aprovar does not stand for what the file holds now.
test('WriteText_BytesForaDoHistorico_GuardaCopiaNova', async ({ page }) => {
  await start(page, { 'style.css.bak': 'MY OWN BACKUP' });
  await editA(page);
  await run(page, 'makeDraft');
  await run(page, 'approve');
  await put(page, 'style.css', '.a { color: red; }\n');
  await press(page);
  await page.evaluate(() => window.__logic.writeText('style.css', '.a {}\n'));
  const files = await disk(page);
  expect(files).toMatchObject({ 'style.css': '.a {}\n', 'style.css.bak': 'MY OWN BACKUP', 'style.css.bak-2': '.a { color: red; }\n' });
});

test('Reverter_RascunhoEditadoAMao_GuardaOTextoDaMao', async ({ page }) => {
  await start(page, {});
  await editA(page);
  await run(page, 'makeDraft');
  const hand = '/* by hand */\n.a { padding-top: 8px; }\n';
  await put(page, 'style.design-draft.css', hand);
  await run(page, 'approve');
  expect((await disk(page))['style.css']).toBe(hand);
  await run(page, 'rollback');
  expect(await disk(page)).toMatchObject({ 'style.css': RULE, 'style.css.bak': RULE, 'style.css.bak-2': hand });
});

// The template of a dc project (dcSource), written by draftDc and compared again by Aprovar.
const TPL = fs.readFileSync('fixtures/dc-template/index.html', 'latin1'), BAD_TPL = TPL.replace('dc-template fixture', 'Bot\xe3o');
async function startTemplate(page, bytes) {
  await connectFixture(page, 'dc-template');
  await act(page);
  await put(page, 'index.html', bytes);
  await press(page);
  await edit(page, 'h1', 'fontSize', '22px', 'one');
}

test('Gerar_TemplateForaDeUtf8_Recusa', async ({ page }) => {
  await startTemplate(page, BAD_TPL);
  const before = await disk(page);
  expect(before['index.html']).toContain('Bot\xe3o');
  await run(page, 'makeDraft');
  expect((await state(page)).log).toContain('✗ index.html: index.html ' + NOT_UTF8);
  await run(page, 'approve');
  expect(await disk(page)).toEqual(before);
  expect(await state(page)).toMatchObject({ changes: ['fontSize'], history: 0 });
});

test('Aprovar_TemplateViraForaDeUtf8_Recusa', async ({ page }) => {
  await startTemplate(page, BAD_TPL.replace('\xe3', '\xef\xbf\xbd'));
  await run(page, 'makeDraft');
  await put(page, 'index.html', BAD_TPL);
  const before = await disk(page);
  expect(Object.keys(before), 'there is a draft to approve').toContain('index.design-draft.html');
  await run(page, 'approve');
  expect(await disk(page)).toEqual(before);
  expect((await state(page)).log).toContain('✗ index.html: index.html ' + NOT_UTF8);
  expect(await state(page)).toMatchObject({ changes: ['fontSize'], history: 0 });
});

test('Aprovar_TemplateComBom_PreservaOsBytes', async ({ page }) => {
  const old = BOM + TPL, now = old.replace('font-size:20px', 'font-size:22px');
  await startTemplate(page, old);
  await run(page, 'makeDraft');
  await run(page, 'approve');
  const files = await disk(page);
  expect(files['index.html']).toBe(now);
  expect(files['index.html.bak']).toBe(old);
  expect(historyOf(files, 'index.html')).toEqual([old]);
  await run(page, 'rollback');
  expect((await disk(page))['index.html']).toBe(old);
});

test('Aprovar_TmpDoUsuario_NaoSobrescreve', async ({ page }) => {
  await start(page, { 'style.css.tmp': 'MY OWN TMP' });
  await editA(page);
  await run(page, 'makeDraft');
  await run(page, 'approve');
  const files = await disk(page);
  expect(files['style.css']).toBe('.a { padding-top: 8px; }\n');
  expect(files['style.css.tmp']).toBe('MY OWN TMP');
  expect(Object.keys(files).filter((p) => p.endsWith('.layers.tmp')), 'the temporary file is gone').toEqual([]);
});

const REQ = 'layers-requests.md';
const copies = (files) => Object.fromEntries(Object.entries(files).filter(([p]) => p.startsWith(REQ + '.')));
async function startRequests(page, files) {
  await start(page, files);
  await page.evaluate(async () => { const l = window.__logic; await l.addRequest('0'); await new Promise((r) => l.setState({}, r)); });
}

test('GravarPedidos_ComBakAntigo_GuardaCopiaNova', async ({ page }) => {
  await startRequests(page, { [REQ]: 'my notes', [REQ + '.bak']: 'old backup' });
  await run(page, 'exportRequests');
  const files = await disk(page);
  expect(files[REQ]).toContain('R1');
  expect(copies(files)).toEqual({ [REQ + '.bak']: 'old backup', [REQ + '.bak-2']: 'my notes' });
});

test('GravarPedidos_BakComOsMesmosBytes_NaoFazOutro', async ({ page }) => {
  await startRequests(page, { [REQ]: 'my notes', [REQ + '.bak']: 'my notes' });
  await run(page, 'exportRequests');
  await run(page, 'exportRequests');
  const files = await disk(page);
  expect(files[REQ]).toContain('R1');
  expect(copies(files)).toEqual({ [REQ + '.bak']: 'my notes' });
});

test('GravarPedidos_EditadoDuasVezesComR_GuardaAsDuas', async ({ page }) => {
  await startRequests(page, {});
  for (const text of ['first notes', 'second notes']) {
    await put(page, REQ, text);
    await press(page);
    await run(page, 'exportRequests');
    expect((await disk(page))[REQ]).toContain('R1');
  }
  expect(copies(await disk(page))).toEqual({ [REQ + '.bak']: 'first notes', [REQ + '.bak-2']: 'second notes' });
});

// Runs `what` once, right before the first `op` on the file `name`: at that point of the write, whichever method makes the call.
const beforeOp = (page, op, name, what, arg) => page.evaluate(({ op, name, what, arg }) => {
  const l = window.__logic, proto = (op === 'getFileHandle' ? FileSystemDirectoryHandle : FileSystemFileHandle).prototype, orig = proto[op];
  const saveOutside = async ([rel, text]) => { await new Promise((r) => setTimeout(r, 20)); const w = await (await window.__proj.getFileHandle(rel, { create: true })).createWritable(); await w.write(text); await w.close(); };
  const acts = {
    saveOutside,
    saveOutsideAndFail: async (arg) => { await saveOutside(arg); throw new DOMException('injected', 'NoModificationAllowedError'); }, // the call itself never happens
    hold: () => new Promise((r) => { window.__release = r; }),
    holdAndFail: async () => { await acts.hold(); throw new DOMException('injected', 'NoModificationAllowedError'); },
    switchTo: async (dirName) => { l.useDir(await (await navigator.storage.getDirectory()).getDirectoryHandle(dirName)); do await new Promise((r) => setTimeout(r, 50)); while (l.state.dir.name !== dirName || l.loadedSeq !== l.loadSeq || !l.state.project); },
  };
  proto[op] = async function (...args) {
    if ((op === 'getFileHandle' ? args[0] : this.name) === name) { proto[op] = orig; window.__reached = true; await acts[what](arg); }
    return orig.apply(this, args);
  };
}, { op, name, what, arg });

for (const [where, op] of [['DentroDoBak', 'getFileHandle'], ['DepoisDoBak', 'createWritable']]) {
  test('GravarPedidos_TrocaDePasta' + where + '_NaoTocaNaOutra', async ({ page }) => {
    await startRequests(page, { [REQ]: 'notes of A' });
    await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      try { await root.removeEntry('other', { recursive: true }); } catch (e) { /* first run */ }
      const to = await root.getDirectoryHandle('other', { create: true });
      for (const name of ['layers.json', 'index.html', 'style.css', 'layers-requests.md']) {
        const w = await (await to.getFileHandle(name, { create: true })).createWritable();
        await w.write(name === 'layers-requests.md' ? 'notes of B' : await (await window.__proj.getFileHandle(name)).getFile()); await w.close();
      }
    });
    const other = await disk(page, 'other');
    await beforeOp(page, op, REQ + '.bak', 'switchTo', 'other');
    await run(page, 'exportRequests');
    expect(await page.evaluate(() => window.__reached)).toBe(true);
    expect(await disk(page, 'other')).toEqual(other);
    expect(await disk(page)).toMatchObject({ [REQ]: 'notes of A', [REQ + '.bak']: 'notes of A' });
    expect((await state(page)).toast).toContain('a pasta conectada mudou — nada foi gravado');
  });
}

for (const [name, files] of [['Existente', { [REQ]: 'my notes' }], ['Novo', {}]]) {
  test('GravarPedidos_SalvoForaAntesDaTroca_Recusa ' + name, async ({ page }) => {
    await startRequests(page, files);
    await beforeOp(page, 'getFileHandle', REQ + '.layers.tmp', 'saveOutside', [REQ, 'saved outside']);
    await run(page, 'exportRequests');
    expect(await page.evaluate(() => window.__reached)).toBe(true);
    const after = await disk(page);
    expect(after[REQ]).toBe('saved outside');
    expect(Object.keys(after).filter((p) => /layers\.tmp/.test(p)), 'no temporary file left').toEqual([]);
    expect((await state(page)).toast).toContain('mudou fora do LAYERS');
  });
}

// The move fails, and the direct write would go over what was saved outside meanwhile.
test('GravarPedidos_SalvoForaNaTrocaQueFalha_Recusa', async ({ page }) => {
  await startRequests(page, { [REQ]: 'my notes' });
  await beforeOp(page, 'move', REQ + '.layers.tmp', 'saveOutsideAndFail', [REQ, 'saved outside']);
  await run(page, 'exportRequests');
  expect(await page.evaluate(() => window.__reached)).toBe(true);
  const after = await disk(page);
  expect(after[REQ]).toBe('saved outside');
  expect(Object.keys(after).filter((p) => /layers\.tmp/.test(p)), 'no temporary file left').toEqual([]);
  expect((await state(page)).toast).toContain('mudou fora do LAYERS');
});

// The second call starts while the first one is writing, with one more request in the list.
const twice = (page, between) => page.evaluate(async (between) => {
  const l = window.__logic, toast = l.toast.bind(l), toasts = []; l.toast = (msg, kind) => { toasts.push([kind, msg]); toast(msg, kind); };
  const first = l.exportRequests(); while (!window.__release) await new Promise((r) => setTimeout(r, 10));
  if (between === 'add') { await l.addRequest('0'); await new Promise((r) => l.setState({}, r)); }
  const second = l.exportRequests(); await new Promise((r) => setTimeout(r, 300));
  if (between === 'switch') { l.loadProject = () => {}; /* still loading: the list is the old project's */ l.useDir(await (await navigator.storage.getDirectory()).getDirectoryHandle('empty', { create: true })); while (l.state.dir.name !== 'empty') await new Promise((r) => setTimeout(r, 10)); }
  window.__release(); await Promise.all([first, second]); return toasts;
}, between);

test('GravarPedidos_DuasVezesAoMesmoTempo_GravaAListaNova', async ({ page }) => {
  await startRequests(page, {});
  await beforeOp(page, 'createWritable', REQ + '.layers.tmp', 'hold');
  const toasts = await twice(page, 'add');
  expect(toasts.filter(([kind]) => kind !== 'ok')).toEqual([]);
  const written = (await disk(page))[REQ];
  expect(written).toContain('R1');
  expect(written).toContain('R2');
});

test('GravarPedidos_FalhaComOutroNaFila_OSegundoGrava', async ({ page }) => {
  await startRequests(page, { [REQ]: 'my notes' });
  await beforeOp(page, 'createWritable', REQ + '.bak', 'holdAndFail');
  const toasts = await twice(page, 'add');
  expect(toasts.map(([kind]) => kind), 'the first one is refused, the second one writes').toEqual(['warn', 'ok']);
  expect((await disk(page))[REQ]).toContain('R2');
});

test('GravarPedidos_TrocaDePastaComOutroNaFila_NaoGravaNaNova', async ({ page }) => {
  await startRequests(page, {});
  await beforeOp(page, 'createWritable', REQ + '.layers.tmp', 'hold');
  const toasts = await twice(page, 'switch'), refused = ['warn', 'Não foi possível gravar layers-requests.md: a pasta conectada mudou — nada foi gravado'];
  expect(await disk(page, 'empty')).toEqual({});
  expect(toasts, 'one for each call').toEqual([refused, refused]);
});

test('GravarPedidos_FalhaNoTemporario_GravaDiretoSemDeixarSobra', async ({ page }) => {
  await startRequests(page, {});
  await faults(page, { at: 1, only: ['write'], mode: 'throw' });
  await run(page, 'exportRequests');
  expect(await page.evaluate(() => window.__faultOps[0])).toEqual({ op: 'write', name: REQ + '.layers.tmp' });
  await faults(page, null);
  const files = await disk(page);
  expect(files[REQ]).toContain('R1');
  expect(Object.keys(files).sort()).toEqual(['index.html', 'layers-requests.md', 'layers.json', 'style.css']);
});

// The bytes on disk are the last ones this page wrote, but in another folder: here they are the user's.
test('GravarPedidos_MesmosBytesEmOutraPasta_GuardaACopia', async ({ page }) => {
  await startRequests(page, { [REQ]: 'my notes' });
  await run(page, 'exportRequests');
  const written = (await disk(page))[REQ];
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    try { await root.removeEntry('other', { recursive: true }); } catch (e) { /* first run */ }
    const from = window.__proj, to = window.__proj = await root.getDirectoryHandle('other', { create: true });
    for (const name of ['layers.json', 'index.html', 'style.css', 'layers-requests.md']) {
      const w = await (await to.getFileHandle(name, { create: true })).createWritable();
      await w.write(await (await from.getFileHandle(name)).getFile()); await w.close();
    }
    await new Promise((r) => window.__logic.setState({ dir: to, dirName: 'other' }, r));
  });
  await press(page);
  await page.evaluate(async () => { const l = window.__logic; await l.addRequest('0'); await l.addRequest('0'); await new Promise((r) => l.setState({}, r)); });
  await run(page, 'exportRequests');
  const files = await disk(page);
  expect(files[REQ]).not.toBe(written);
  expect(copies(files)).toEqual({ [REQ + '.bak']: written });
});

for (const op of ['createWritable', 'write', 'close']) {
  test('GravarPedidos_FalhaNoBak_NaoGrava ' + op, async ({ page }) => {
    await startRequests(page, { [REQ]: 'my notes' });
    const before = await disk(page);
    await faults(page, { at: 1, only: [op], mode: 'throw', error: 'QuotaExceededError' });
    await run(page, 'exportRequests');
    expect(await page.evaluate(() => window.__faultOps[0])).toEqual({ op, name: REQ + '.bak' });
    await faults(page, null);
    expect(await disk(page), 'the file is the same and no empty .bak is left').toEqual(before);
    expect((await state(page)).toast).toMatch(/^Não foi possível gravar layers-requests\.md: .*\.bak.*injected/);
  });
}

test('GravarPedidos_ForaDeUtf8_Recusa', async ({ page }) => {
  await startRequests(page, { [REQ]: 'Bot\xe3o' });
  const before = await disk(page);
  await run(page, 'exportRequests');
  expect(await disk(page)).toEqual(before);
  expect((await state(page)).toast).toContain(REQ + ' ' + NOT_UTF8);
});

test('CopiaDoLayout_MockForaDeUtf8_CopiaOsBytesDaCarga', async ({ page }) => {
  const html = (body) => `<!doctype html><html><body>${body}</body></html>`;
  const loaded = {
    'layers.json': BOM + JSON.stringify({ name: 'Origin', viewport: { width: 600, height: 400 }, mock: 'index.html', styles: ['style.css'], layouts: [{ id: 'main', name: 'Main', mock: 'index.html' }, { id: 'other', name: 'Other', mock: 'other.html' }] }),
    'index.html': html('<!-- Bot\xe3o -->' + BODY), 'other.html': html('<!-- P\xe1gina --><p>x</p>'),
  };
  await start(page, loaded);
  expect(await page.evaluate(() => window.__logic.state.project.layoutId)).toBe('main');
  await put(page, 'index.html', html('<p class="a">new</p>'));
  await put(page, 'layers.json', loaded['layers.json'].replace('Origin', 'Newer'));
  await run(page, 'doRestructure');
  const files = await disk(page), saved = Object.fromEntries(Object.entries(files).filter(([p]) => p.startsWith('.design-history/')).map(([p, b]) => [p.split('/').slice(2).join('/'), b]));
  expect(saved).toEqual({ 'layers.json': loaded['layers.json'], 'index.html': loaded['index.html'], 'layouts/other/other.html': loaded['other.html'] });
});
