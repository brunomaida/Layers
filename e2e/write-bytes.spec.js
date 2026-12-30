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
  expect(Object.keys(files).filter((p) => p.startsWith('style.')).sort(), 'the approved version is what this page wrote: no copy').toEqual(['style.css', 'style.css.bak']);
  expect(await page.evaluate(() => window.__logic.writeLog.filter((w) => w.path === 'style.css').map((w) => w.bak)), 'the user\'s .bak is not claimed as a copy').toEqual([false, false]);
});

test('Reverter_EmVariasSessoes_NaoAcumulaBak', async ({ page }) => {
  await start(page, {});
  for (const value of ['8px', '9px', '10px']) {
    await page.evaluate(() => { const l = window.__logic; l.baks = {}; l.histCopied = {}; }); // what a new page starts with
    await press(page);
    await edit(page, '#a', 'paddingTop', value, 'one');
    await run(page, 'makeDraft');
    await run(page, 'approve');
    expect((await disk(page))['style.css']).toContain(value);
    await run(page, 'rollback');
  }
  const files = await disk(page);
  expect(Object.fromEntries(Object.entries(files).filter(([p]) => p.startsWith('style.')))).toEqual({ 'style.css': RULE, 'style.css.bak': RULE });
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

// The draft saved once more by hand: what Aprovar put in the original is not what the draft holds any more.
const DRAFT = 'style.design-draft.css', LATE = '/* saved late */\n.a { padding-top: 8px; }\n';
// Runs `then` once, right after the first call of a method of the app whose first argument passes `at`.
const afterCall = (page, method, at, draft) => page.evaluate(({ method, at, draft }) => {
  const l = window.__logic, orig = l[method];
  l[method] = async function (...args) {
    const out = await orig.apply(this, args);
    if (at && args[0] !== at) return out;
    l[method] = orig;
    const w = await (await window.__proj.getFileHandle(draft.path)).createWritable(); await w.write(draft.text); await w.close();
    if (draft.close) await new Promise((r) => l.setState({ modal: null }, r));
    return out;
  };
}, { method, at, draft });
// The next Gerar replaces a draft that was kept, with a copy of it first.
async function gerarKeepsACopy(page) {
  await edit(page, '#a', 'marginTop', '3px', 'one');
  await run(page, 'makeDraft');
  const files = await disk(page);
  expect((await state(page)).log).toContain('✓ rascunho gravado: ' + DRAFT);
  expect(files[DRAFT]).toContain('margin-top: 3px');
  expect(Object.keys(files).filter((p) => p.startsWith(DRAFT + '.')).map((p) => files[p])).toEqual([LATE]);
}

for (const [when, method, at] of [['DuranteAProva', 'proveSet', null], ['DepoisDeGravarOOriginal', 'writeText', 'style.css']]) {
  test('Aprovar_RascunhoSalvo' + when + '_FicaComAviso', async ({ page }) => {
    await start(page, {});
    await editA(page);
    await run(page, 'makeDraft');
    const hand = '/* by hand */\n.a { padding-top: 8px; }\n';
    if (!at) await put(page, DRAFT, hand); // only a draft edited by hand is proved again
    await afterCall(page, method, at, { path: DRAFT, text: LATE });
    await run(page, 'approve');
    const files = await disk(page), now = await state(page);
    expect(files['style.css'], 'what Aprovar read').toBe(at ? '.a { padding-top: 8px; }\n' : hand);
    expect(files[DRAFT], 'the late save is in no other file').toBe(LATE);
    expect(now).toMatchObject({ changes: [], history: 1 });
    expect(now.log).toContain('⚠ ' + DRAFT + ' mantido: mudou durante o Aprovar');
    await gerarKeepsACopy(page);
  });
}

// Closing the dialog takes back the drafts of that Gerar, but not one saved by hand since.
test('Gerar_FechadoComRascunhoSalvoNoMeio_FicaSoORascunhoDaMao', async ({ page }) => {
  await start(page, {}, TWO);
  await editA(page);
  await edit(page, '#b', 'marginTop', '7px', 'one');
  await afterCall(page, 'writeText', 'b.design-draft.css', { path: DRAFT, text: LATE, close: true });
  await run(page, 'makeDraft');
  const files = await disk(page), now = await state(page);
  expect(files[DRAFT]).toBe(LATE);
  expect(Object.keys(files), 'the untouched one goes, as before').not.toContain('b.design-draft.css');
  expect(now).toMatchObject({ changes: ['paddingTop', 'marginTop'], history: 0 });
  expect(now.toast).toBe(DRAFT + ' mantido: mudou depois do Gerar.');
  await gerarKeepsACopy(page);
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

// No write lands from here on, as on a full disk. held: like Chromium, which now and then keeps an aborted file locked for an instant, each removal fails once.
async function diskFull(page, held) {
  await faults(page, { at: 1, mode: 'throw', only: ['write'], sticky: true });
  if (held) await page.evaluate(() => {
    const proto = FileSystemDirectoryHandle.prototype, orig = proto.removeEntry, seen = new Set();
    proto.removeEntry = function (name) { if (seen.has(name)) return orig.call(this, name); seen.add(name); return Promise.reject(new DOMException('held', 'NoModificationAllowedError')); };
  });
}
for (const held of [false, true]) {
  const name = held ? ' ArquivoPreso' : '';
  test('GravarPedidos_DiscoCheio_NaoDeixaArquivoVazio' + name, async ({ page }) => {
    await startRequests(page, {});
    const before = await disk(page);
    await diskFull(page, held);
    await run(page, 'exportRequests');
    await faults(page, null);
    expect(await disk(page)).toEqual(before);
    expect((await state(page)).toast).toContain('injected');
  });
  test('Aprovar_DiscoCheio_NaoDeixaHistoricoVazio' + name, async ({ page }) => {
    await start(page, {});
    await editA(page);
    await run(page, 'makeDraft');
    const before = await disk(page);
    await diskFull(page, held);
    await run(page, 'approve');
    await run(page, 'approve');
    await faults(page, null);
    expect(await disk(page)).toEqual(before);
    expect(await state(page)).toMatchObject({ changes: ['paddingTop'], history: 0 });
  });
}

// Another program has the new empty file open: `tries` removals fail, and it saves its text and closes during the last of them.
async function savedWhileHeld(page, name, tries) {
  await diskFull(page);
  await page.evaluate(([name, tries]) => {
    const proto = FileSystemDirectoryHandle.prototype, orig = proto.removeEntry; let n = 0;
    proto.removeEntry = async function (entry, ...rest) {
      if (entry !== name || ++n > tries) return orig.call(this, entry, ...rest);
      if (n === tries) { window.__armFaults(null); const w = await (await this.getFileHandle(name)).createWritable(); await w.write('saved outside'); await w.close(); window.__reached = true; }
      throw new DOMException('held', 'NoModificationAllowedError');
    };
  }, [name, tries]);
}
test('GravarPedidos_DiscoCheioESalvoForaEntreTentativas_FicaOTexto', async ({ page }) => {
  await startRequests(page, {});
  await savedWhileHeld(page, REQ, 3);
  await run(page, 'exportRequests');
  expect(await page.evaluate(() => window.__reached)).toBe(true);
  expect((await disk(page))[REQ]).toBe('saved outside');
});
test('Gerar_DiscoCheioESalvoForaEntreTentativas_FicaOTexto', async ({ page }) => {
  await start(page, {});
  await editA(page);
  await savedWhileHeld(page, DRAFT, 8); // the 6 tries of writeText, then the ones of dropDraft
  await run(page, 'makeDraft');
  expect(await page.evaluate(() => window.__reached)).toBe(true);
  expect((await disk(page))[DRAFT]).toBe('saved outside');
});

test('GravarPedidos_DiscoCheioComArquivoVazioDoUsuario_Fica', async ({ page }) => {
  await startRequests(page, { [REQ]: '' });
  const before = await disk(page);
  await diskFull(page);
  await run(page, 'exportRequests');
  await faults(page, null);
  expect(before[REQ]).toBe('');
  expect(await disk(page)).toEqual(before);
});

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

// Exportar. `to` is the path of the destination from the OPFS root, where the project is proj/ (or up/<name>, see startUp).
const PICK_OUTSIDE = 'Escolha uma pasta fora do projeto: exportar nela sobrescreveria os originais sem cópia.';
const exportTo = (page, to) => page.evaluate(async (to) => {
  let dir = await navigator.storage.getDirectory();
  for (const name of to.split('/')) dir = await dir.getDirectoryHandle(name, { create: true });
  window.showDirectoryPicker = async () => dir;
  await window.__logic.exportFull(); await new Promise((r) => window.__logic.setState({}, r));
}, to);
const dropDir = (page, name) => page.evaluate(async (name) => { try { await (await navigator.storage.getDirectory()).removeEntry(name, { recursive: true }); } catch (e) { /* first run */ } }, name);
// The project of `files` copied to up/<name> and connected there.
async function startUp(page, name, opts) {
  await start(page, {}, opts);
  await dropDir(page, 'up');
  await page.evaluate(async (name) => {
    const l = window.__logic, copy = async (from, to) => {
      for await (const [n, h] of from.entries()) {
        if (h.kind === 'directory') { await copy(h, await to.getDirectoryHandle(n, { create: true })); continue; }
        const w = await (await to.getFileHandle(n, { create: true })).createWritable(); await w.write(await h.getFile()); await w.close();
      }
    };
    const to = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('up', { create: true })).getDirectoryHandle(name, { create: true });
    await copy(window.__proj, to); window.__proj = to; l.useDir(to);
    do await new Promise((r) => setTimeout(r, 50)); while (l.state.dir !== to || l.loadedSeq !== l.loadSeq || !l.state.project);
  }, name);
}
const manifestOf = (files) => JSON.parse(files['layers-changes.json']).map((c) => [c.file, c.property, c.to]);

for (const [where, to] of [['NaPastaDoProjeto', 'proj'], ['NumaSubpastaDoProjeto', 'proj/sub']]) {
  test('Exportar_' + where + '_Recusa', async ({ page }) => {
    await start(page, {});
    await editA(page);
    const before = await disk(page);
    await exportTo(page, to);
    expect(await disk(page), 'no file of the project changes, no manifest').toEqual(before);
    expect(await state(page)).toMatchObject({ changes: ['paddingTop'], toast: PICK_OUTSIDE });
  });
}

// the project folder is css/ and also holds a css/style.css: from the folder above, that path is the project's own style.css
for (const [label, name, sub] of [['css', 'css', 'css'], ['CSS', 'CSS', 'css'], ['NFD', 'e\u0301', '\u00e9'], ['NFC', '\u00e9', 'e\u0301']]) {
  test('Exportar_NaPastaAcima_RecusaSeCairNoProjeto ' + label, async ({ page }) => {
    await startUp(page, name, { man: { styles: ['style.css', sub + '/style.css'] }, files: [[sub + '/style.css', '.b { margin-top: 1px; }\n']] });
    await edit(page, '#b', 'marginTop', '9px', 'one');
    const before = await disk(page, 'up');
    await exportTo(page, 'up');
    expect(await disk(page, 'up')).toEqual(before);
    expect(await state(page)).toMatchObject({ changes: ['marginTop'], toast: PICK_OUTSIDE });
  });
}

// cs/ is only the start of the name css/
for (const [name, file] of [['proj', 'style.css'], ['cs', 'css/style.css']]) {
  test('Exportar_NaPastaAcima_SemColisao_Exporta ' + name, async ({ page }) => {
    await startUp(page, name, { man: { styles: [file] }, files: [[file, RULE]] });
    await editA(page);
    const before = await disk(page, 'up');
    await exportTo(page, 'up');
    const { [file]: copy, 'layers-changes.json': manifest, ...rest } = await disk(page, 'up');
    expect(copy).toBe(RULE.replace('1px', '8px'));
    expect(manifestOf({ 'layers-changes.json': manifest })).toEqual([[file, 'padding-top', '8px']]);
    expect(rest, 'the project is as it was').toEqual(before);
  });
}

test('Exportar_CssComBom_MantemOBom', async ({ page }) => {
  const old = BOM + bin('/* Botão */\r\n') + '.a { padding-top: 1px; }\r\n';
  await start(page, { 'style.css': old });
  await editA(page);
  await dropDir(page, 'export');
  await exportTo(page, 'export');
  expect((await disk(page, 'export'))['style.css']).toBe(old.replace('1px', '8px'));
  expect((await disk(page))['style.css']).toBe(old);
});

test('Exportar_TemplateComBom_MantemOBom', async ({ page }) => {
  await startTemplate(page, BOM + TPL);
  await dropDir(page, 'export');
  await exportTo(page, 'export');
  const files = await disk(page, 'export');
  expect(files['index.html']).toBe((BOM + TPL).replace('font-size:20px', 'font-size:22px'));
  expect(manifestOf(files)).toEqual([['index.html', 'font-size', '22px']]);
});

test('Exportar_ForaDeUtf8_NaoExporta', async ({ page }) => {
  await start(page, { 'style.css': BAD }, TWO);
  await editA(page);
  await edit(page, '#b', 'marginTop', '9px', 'one');
  await dropDir(page, 'export');
  await exportTo(page, 'export');
  const files = await disk(page, 'export');
  expect(Object.keys(files).sort()).toEqual(['b.css', 'layers-changes.json']);
  expect(files['b.css']).toBe('.b { margin-top: 9px; }\n');
  expect(manifestOf(files)).toEqual([['b.css', 'margin-top', '9px']]);
  expect((await state(page)).log).toContain('✗ style.css: style.css ' + NOT_UTF8);
  await expect(page.getByText('1 ajuste(s)', { exact: true })).toBeVisible(); // the dialog counts what went out
  expect((await state(page)).changes).toEqual(['paddingTop', 'marginTop']);
});

for (const [name, open, bytes, path] of [
  ['Css', async (page) => { await start(page, {}); await editA(page); }, BAD, 'style.css'],
  ['Template', (page) => startTemplate(page, BAD_TPL.replace('\xe3', '\xef\xbf\xbd')), BAD_TPL, 'index.html'],
]) {
  test('Exportar_SoForaDeUtf8_NaoGravaNada ' + name, async ({ page }) => {
    await open(page);
    await run(page, 'makeDraft'); // an entry for layers-export.log
    await page.evaluate(() => new Promise((r) => window.__logic.setState({ modal: null }, r)));
    await put(page, path, bytes);
    await dropDir(page, 'export');
    await exportTo(page, 'export');
    expect(await disk(page, 'export'), 'no manifest and no log either').toEqual({});
    await expect(page.getByText('nada foi gravado', { exact: true })).toBeVisible();
    const { log, toast, changes } = await state(page);
    expect(log).toContain('✗ ' + path + ': ' + path + ' ' + NOT_UTF8);
    expect(log).not.toContain('Exportado para a pasta');
    expect(toast).toBe('Nada foi gravado: nenhum arquivo pôde ser exportado. Os ajustes continuam na lista.');
    expect(changes).toHaveLength(1);
  });
}

// A copy of the project in the OPFS folder other/, as window.__other.
const copyProject = async (page) => {
  await dropDir(page, 'other');
  await page.evaluate(async () => {
    window.__other = await (await navigator.storage.getDirectory()).getDirectoryHandle('other', { create: true });
    for (const name of ['layers.json', 'index.html', 'style.css']) {
      const w = await (await window.__other.getFileHandle(name, { create: true })).createWritable(); await w.write(await (await window.__proj.getFileHandle(name)).getFile()); await w.close();
    }
  });
};
// the project is the one of the click: another folder connected while the picker is open is not exported, nor written.
// SoAPasta: the folder is already the other one and its load has not started, so only the folder tells.
for (const only of ['', ' SoAPasta']) {
  test('Exportar_TrocaDePastaComOSeletorAberto_NaoGrava' + only, async ({ page }) => {
    await start(page, {});
    await editA(page);
    await dropDir(page, 'export');
    await copyProject(page);
    await page.evaluate(async (only) => {
      const l = window.__logic, target = await (await navigator.storage.getDirectory()).getDirectoryHandle('export', { create: true }), edits = l.state.changes, seq = l.loadSeq;
      if (only) l.loadProject = () => {};
      window.showDirectoryPicker = async () => {
        l.useDir(window.__other); do await new Promise((r) => setTimeout(r, 50)); while (l.state.dir !== window.__other || l.loadedSeq !== l.loadSeq || !l.state.project);
        l.setState({ changes: edits }); return target;
      };
      await l.exportFull(); await new Promise((r) => l.setState({}, r));
      window.__sameLoad = l.loadSeq === seq;
    }, only);
    expect(await page.evaluate(() => window.__sameLoad)).toBe(!!only);
    expect(await disk(page, 'export')).toEqual({});
    expect((await state(page)).toast).toBe('O projeto foi recarregado enquanto a pasta era escolhida — nada foi gravado. Exporte de novo.');
  });
}

// the template is read after the proof, the last read before the first write
test('Exportar_RecarregaAoLerOTemplate_NaoGrava', async ({ page }) => {
  await startTemplate(page, TPL);
  await dropDir(page, 'export');
  await page.evaluate(() => { const l = window.__logic, real = l.readText.bind(l); l.readText = async (...args) => { l.readText = real; await l.loadProject(); return real(...args); }; });
  await exportTo(page, 'export');
  expect(await disk(page, 'export')).toEqual({});
  expect((await state(page)).toast).toBe('O projeto foi recarregado durante a prova — nada foi gravado. Exporte de novo.');
});

const NOTHING = 'Nada foi gravado: nenhum arquivo pôde ser exportado. Os ajustes continuam na lista.';
const PADDING = '✗ index.html:9 padding — VALUE_HAS_BINDING: o valor no fonte usa {{ }}';
test('Exportar_TemplateComEdicaoRecusada_FicaForaDoManifesto', async ({ page }) => {
  await startTemplate(page, TPL);
  await edit(page, 'button', 'padding', '9px', 'one');
  await dropDir(page, 'export');
  await exportTo(page, 'export');
  const files = await disk(page, 'export'), { log, changes } = await state(page);
  expect(files['index.html']).toBe(TPL.replace('font-size:20px', 'font-size:22px'));
  expect(manifestOf(files)).toEqual([['index.html', 'font-size', '22px']]);
  expect(log).toContain('✓ index.html (1/2)');
  expect(log).toContain(PADDING);
  await expect(page.getByText('1 ajuste(s)', { exact: true })).toBeVisible();
  expect(changes).toEqual(['fontSize', 'padding']);
});

test('Exportar_TemplateTodoRecusado_NaoGravaNadaEDizOMotivo', async ({ page }) => {
  await connectFixture(page, 'dc-template');
  await act(page);
  await edit(page, 'button', 'padding', '9px', 'one');
  await dropDir(page, 'export');
  await exportTo(page, 'export');
  expect(await disk(page, 'export')).toEqual({});
  expect(await state(page)).toMatchObject({ log: expect.stringContaining(PADDING), toast: NOTHING, changes: ['padding'] });
});

const LINK = '<p id="c" data-src="ui.ts|btn|1">c</p>';
for (const [name, sels] of [['FolhaELigacaoTs', ['#a', '#c']], ['SoLigacaoTs', ['#c']]]) {
  test('Exportar_TodaGravacaoFalha_NaoDizQueExportou ' + name, async ({ page }) => {
    await start(page, {}, { body: BODY + LINK });
    for (const sel of sels) await edit(page, sel, 'color', 'blue', 'one');
    await dropDir(page, 'export');
    await faults(page, { at: 1, sticky: true, mode: 'throw', only: ['createWritable'] });
    await exportTo(page, 'export');
    await faults(page, null);
    expect(await disk(page, 'export')).toEqual({});
    const { log, toast } = await state(page);
    expect(log).toContain('✗ manifesto: injected');
    expect(log).not.toContain('Exportado para a pasta');
    expect(toast).toBe(NOTHING);
    await expect(page.getByText('nada foi gravado', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.__logic.writeBusy('x')), 'a project can be connected again').toBe(false);
  });
}

for (const op of ['createWritable', 'write', 'close']) {
  for (const old of [null, 'an older export']) {
    test('Exportar_FalhaNaGravacao_' + (old ? 'MantemOAntigo ' : 'NaoDeixaArquivoVazio ') + op, async ({ page }) => {
      await start(page, {}, TWO);
      await editA(page);
      await edit(page, '#b', 'marginTop', '9px', 'one');
      await dropDir(page, 'export');
      if (old) await page.evaluate(async (old) => { const w = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('export', { create: true })).getFileHandle('style.css', { create: true })).createWritable(); await w.write(old); await w.close(); }, old);
      await faults(page, { at: 1, mode: 'throw', only: [op] });
      await exportTo(page, 'export');
      await faults(page, null);
      const { 'layers-changes.json': manifest, ...rest } = await disk(page, 'export');
      expect(rest).toEqual({ ...(old && { 'style.css': old }), 'b.css': '.b { margin-top: 9px; }\n' });
      expect(manifestOf({ 'layers-changes.json': manifest })).toEqual([['b.css', 'margin-top', '9px']]);
      expect((await state(page)).log).toContain('✗ style.css: injected');
    });
  }
}

test('CriarLayersJson_FalhaNaGravacao_NaoDeixaArquivoVazio', async ({ page }) => {
  await start(page, {});
  await page.evaluate(() => window.__proj.removeEntry('layers.json'));
  const before = await disk(page);
  await faults(page, { at: 1, mode: 'throw', only: ['write'] });
  expect(await page.evaluate(() => window.__logic.autoCreateLayersJson())).toEqual({ ok: false, reason: 'injected' });
  await faults(page, null);
  expect(await disk(page)).toEqual(before);
});

test('Exportar_OutroProjetoDuranteAGravacao_RecusaATroca', async ({ page }) => {
  await start(page, {});
  await editA(page);
  await dropDir(page, 'export');
  await copyProject(page);
  const other = await disk(page, 'other');
  await beforeOp(page, 'createWritable', 'style.css', 'hold');
  const done = exportTo(page, 'export');
  await expect.poll(() => page.evaluate(() => !!window.__release)).toBe(true);
  expect(await page.evaluate(async () => { const l = window.__logic; l.useDir(window.__other); await new Promise((r) => l.setState({}, r)); return [l.state.dir === window.__proj, l.state.toast && l.state.toast.msg]; }))
    .toEqual([true, 'O Exportar ainda está gravando — o projeto não foi trocado. Escolha de novo quando ele terminar.']);
  await page.evaluate(() => window.__release());
  await done;
  expect(Object.keys(await disk(page, 'export')).sort()).toEqual(['layers-changes.json', 'style.css']);
  expect((await state(page)).log).toContain('Exportado para a pasta: export');
  expect(await disk(page, 'other')).toEqual(other);
  await page.evaluate(() => window.__logic.useDir(window.__other));
  await expect.poll(() => page.evaluate(() => window.__logic.state.dir === window.__other)).toBe(true);
});

for (const [name, method] of [['OMesmo', 'isSameEntry'], ['Dentro', 'resolve']]) {
  test('Exportar_PastaNaoConferida_NaoGrava ' + name, async ({ page }) => {
    await start(page, {});
    await editA(page);
    await dropDir(page, 'export');
    await page.evaluate((method) => { window.__logic.state.dir[method] = async () => { throw new DOMException('injected', 'NotReadableError'); }; }, method);
    await exportTo(page, 'export');
    expect(await disk(page, 'export')).toEqual({});
    expect(await state(page)).toMatchObject({ changes: ['paddingTop'], toast: 'Não foi possível conferir se a pasta escolhida fica fora do projeto (injected) — nada foi gravado. Exporte de novo.' });
  });
}

test('Exportar_ComCargaEmAndamento_NaoAbreOSeletor', async ({ page }) => {
  await start(page, {});
  await editA(page);
  expect(await page.evaluate(async () => {
    const l = window.__logic, toasts = [], real = l.toast.bind(l); let picked = 0;
    l.toast = (msg, kind) => { toasts.push(msg); real(msg, kind); }; window.showDirectoryPicker = async () => { picked++; throw new DOMException('closed', 'AbortError'); };
    const load = l.loadProject(); await l.exportFull(); const out = [picked, toasts[0]]; await load; return out;
  })).toEqual([0, 'O projeto ainda está carregando — tente de novo em instantes.']);
});

// only the manifest or the log would land in the project
for (const name of ['layers-changes.json', 'layers-export.log']) {
  test('Exportar_NaPastaAcima_RecusaPeloNomeDe ' + name, async ({ page }) => {
    await startUp(page, name);
    await editA(page);
    const before = await disk(page, 'up');
    await exportTo(page, 'up');
    expect(await disk(page, 'up')).toEqual(before);
    expect((await state(page)).toast).toBe(PICK_OUTSIDE);
  });
}

// both pass the check of the click; the second gets to its writes while the first is held in its own
test('Exportar_DuasAoMesmoTempo_ASegundaNaoGrava', async ({ page }) => {
  await start(page, {});
  await editA(page);
  await dropDir(page, 'export');
  await beforeOp(page, 'createWritable', 'style.css', 'hold');
  await page.evaluate(async () => {
    const l = window.__logic, target = await (await navigator.storage.getDirectory()).getDirectoryHandle('export', { create: true }), waiting = new Promise((r) => { window.__pick = () => r(target); });
    window.showDirectoryPicker = () => waiting; window.__second = l.exportFull();
    window.showDirectoryPicker = async () => target; window.__first = l.exportFull();
  });
  await expect.poll(() => page.evaluate(() => !!window.__release)).toBe(true);
  await page.evaluate(async () => { window.__pick(); await window.__second; await new Promise((r) => window.__logic.setState({}, r)); });
  const refused = 'O Exportar ainda está gravando — nada foi exportado. Exporte de novo quando ele terminar.';
  expect((await state(page)).toast).toBe(refused);
  expect((await disk(page, 'export'))['layers-changes.json'], 'the second wrote nothing').toBe(undefined);
  expect(await page.evaluate(() => window.__logic.writeBusy('x')), 'the first still holds the lock').toBe(true);
  await page.evaluate(async () => { window.__release(); await window.__first; await new Promise((r) => window.__logic.setState({}, r)); });
  const files = await disk(page, 'export');
  expect(files['style.css']).toBe(RULE.replace('1px', '8px'));
  expect(manifestOf(files)).toEqual([['style.css', 'padding-top', '8px']]);
  expect((await state(page)).log).toContain('Exportado para a pasta: export');
  expect(await page.evaluate(() => window.__logic.writeBusy('x')), 'and releases it').toBe(false);
});
