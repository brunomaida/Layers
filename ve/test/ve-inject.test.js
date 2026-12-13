import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inject, remove, extractState } from '../tools/ve-inject.mjs';

const TOOL = fileURLToPath(new URL('../tools/ve-inject.mjs', import.meta.url));
const source = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const BOM = String.fromCharCode(0xFEFF), BEGIN = '<!-- ve:begin -->', END = '<!-- ve:end -->';
const PAGE = '<!DOCTYPE html>\n<html lang="pt">\n<head>\n<meta charset="utf-8">\n<title>T</title>\n</head>\n<body>\n<h1 id="t">Olá</h1>\n</body>\n</html>\n';

let VE, dir;
beforeAll(() => { VE = globalThis.VE; dir = mkdtempSync(join(tmpdir(), 've-inject-')); });
afterAll(() => { rmSync(dir, { recursive: true, force: true }); });

const st = (color) => ({ v: 4, els: { b: { '#t': { color } }, d: {}, m: {} } });
const baseOf = (state) => VE.hsh(VE.review.form(state));
const listOf = (from, state, at = '2026-12-08T10:00:00.000Z') => ({ format: 've-changes/1', exportedAt: at, media: {}, changes: [], styles: [], state, base: baseOf(from) });
const put = (html, o = {}) => inject(html, { name: 'page.html', ...o }).html;
const tag = (html, open) => { const i = html.indexOf(open); return i < 0 ? null : html.slice(i + open.length, html.indexOf('</script>', i)); };
const config = (html) => JSON.parse(tag(html, '<script type="application/json" id="ve-config">'));

const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' });
const file = (name, content) => { const p = join(dir, name); writeFileSync(p, typeof content === 'string' || Buffer.isBuffer(content) ? content : JSON.stringify(content)); return p; };
const text = (p) => readFileSync(p, 'utf8');

describe('ve-inject.mjs', () => {
  it('inject_Twice_SameFile', () => {
    const once = put(PAGE, { state: st('red') });
    expect(put(once, { state: st('red') })).toBe(once);
    expect(put(once)).toBe(once);
    const listed = put(PAGE, { state: listOf(null, st('red')), config: { own: '#bar', scopes: { m: '(max-width: 700px)' } } });
    expect(put(listed)).toBe(listed);
    const ids = [...once.slice(once.indexOf(BEGIN)).matchAll(/^<script[^>]*?id="([\w-]+)"/gm)].map((m) => m[1]);
    expect(ids).toEqual(['ve-config', 've-state', 've-src-css', 've-src-js']);
    expect(once.endsWith(`${END}\n</body>\n</html>\n`)).toBe(true);
    expect(once.startsWith(PAGE.slice(0, PAGE.indexOf('</body>')) + BEGIN)).toBe(true);
    expect(put(PAGE)).not.toContain('<script type="application/json" id="ve-state">');
  });
  it('remove_AfterInject_RestoresBytes', () => {
    const page = BOM + PAGE.replace(/\n/g, '\r\n');
    const out = put(page, { state: st('red') });
    expect(out.startsWith(BOM)).toBe(true);
    expect(remove(out)).toBe(page);
    expect(remove(page)).toBe(page);
    const tight = '<meta charset="utf-8"><body><p>a</p></body>';
    expect(remove(put(tight))).toBe(tight);
  });
  it('inject_EditorSource_ByteEqualToFile', () => {
    const out = put(PAGE);
    expect(tag(out, '<script type="text/plain" id="ve-src-js">')).toBe(source('ve-editor.js'));
    expect(tag(out, '<script type="text/plain" id="ve-src-css">')).toBe(source('ve-editor.css'));
    expect(source('ve-editor.js')).toContain('$$');
    expect(out).toContain(`<script>${source('ve-runtime.js')}</script>`);
    expect(out).toContain(`<script>${source('adapters/generic.js')}</script>`);
  });
  it('inject_StateWithScriptCloseAndAccents_RoundTrips', () => {
    const state = { v: 4, txt: { '#t': { t: '</script><!-- ação ' + String.fromCodePoint(0x1F600, 0x2028) + ' $$ $& </body> ' + END } } };
    const out = put(PAGE, { state });
    expect(extractState(out)).toEqual(state);
    const data = tag(out, '<script type="application/json" id="ve-state">');
    expect(/^[\x00-\x3b\x3d-\x7f]+$/.test(data)).toBe(true);   // ASCII and no "<"
    expect(extractState(PAGE)).toBeNull();
    expect(extractState(put(PAGE))).toBeNull();
  });
  it('Inject_StateWithPlaceholderTxt_RoundTrips', () => {
    const state = { v: 4, txt: { '#f > input:nth-child(1)': { placeholder: 'voce@empresa.com' } } };
    expect(extractState(put(PAGE, { state }))).toEqual(state);
  });
  it('Inject_StateWithTx_EmbedsWithoutTx', () => {
    const draft = { ...st('red'), orig: { 'tx|cta.talk|pt': 'Vamos falar?', 'txt|#t|t': 'Olá' }, tx: { 'cta.talk': { s: '#t', v: { pt: 'Rascunho' } } } };
    const clean = { ...st('red'), orig: { 'txt|#t|t': 'Olá' } };
    const before = structuredClone(draft);
    const embedded = (html) => JSON.parse(tag(html, '<script type="application/json" id="ve-state">'));
    for (const given of [draft, { format: 'bm-site-edits/1', css: '', changes: [], state: draft }])
      expect(embedded(put(PAGE, { state: given }))).toEqual(clean);
    expect(draft).toEqual(before);   // the caller's object is not touched
    const legacy = put(PAGE, { state: st('red') }).replace(/(id="ve-state">)[^<]*/, (_, open) => open + JSON.stringify(draft));   // a block that still holds tx
    expect(embedded(legacy)).toEqual(draft);
    expect(embedded(put(legacy))).toEqual(clean);                   // inherited from the input
    expect(embedded(put(PAGE, { prior: legacy }))).toEqual(clean);   // inherited from the output
    expect(embedded(put(legacy, { state: listOf(clean, st('green')) }))).toEqual(st('green'));   // its tx does not age an export
  });
  it('inject_StateRawOrEnveloped_Accepted', () => {
    for (const given of [st('red'), listOf(null, st('red')), { format: 'bm-site-edits/1', css: '', changes: [], state: st('red') }, { v: 2, els: {} }, { v: 3 }])
      expect(extractState(put(PAGE, { state: given }))).toEqual(given.state ?? given);
  });
  it('inject_OtherFormat_Refused', () => {
    for (const given of [{}, [], { v: 5 }, { state: { v: 1 } }, { format: 've-changes/1', changes: [] }, { state: st('red') }, { format: 've-changes/2', state: st('red') }])
      expect(() => put(PAGE, { state: given })).toThrow(/estado VE/);
    for (const from of [{}, st('red'), { format: 've-changes/1' }])
      expect(() => put(PAGE, { state: st('red'), from })).toThrow(/ve-changes\/1/);
    for (const cfg of [[], 'x']) expect(() => put(PAGE, { config: cfg })).toThrow(/config/);
  });
  it('inject_StaleExport_RefusedUnlessForceOrAlreadyEmbedded', () => {
    const page = put(PAGE, { state: st('blue') });
    const stale = listOf(st('red'), st('green'));
    expect(() => put(page, { state: stale })).toThrow(/velha/);
    expect(extractState(put(page, { state: stale, force: true }))).toEqual(st('green'));
    expect(extractState(put(page, { state: listOf(st('red'), st('blue')) }))).toEqual(st('blue'));
    expect(extractState(put(page, { state: listOf(st('blue'), st('green')) }))).toEqual(st('green'));
    const empty = put(PAGE);   // a block without state: the export of such a page has the empty state as base
    expect(extractState(put(empty, { state: listOf(null, st('green')) }))).toEqual(st('green'));
    expect(() => put(empty, { state: stale })).toThrow(/velha/);
    expect(() => put(PAGE, { state: stale })).toThrow(/velha/);   // no block anywhere reads as the empty state too
    expect(extractState(put(PAGE, { state: stale, force: true }))).toEqual(st('green'));
  });
  it('inject_StaleRawStateWithFrom_Refused', () => {
    const page = put(PAGE, { state: st('blue') });
    const from = listOf(st('red'), st('green'));
    expect(() => put(page, { state: st('green'), from })).toThrow(/velha/);
    expect(extractState(put(page, { state: st('green'), from, force: true }))).toEqual(st('green'));
    expect(extractState(put(page, { state: st('green') }))).toEqual(st('green'));
  });
  it('inject_CleanInputOverPrior_ChecksThePriorState', () => {
    const prior = put(PAGE, { state: st('blue') });
    expect(() => put(PAGE, { state: listOf(st('red'), st('green')), prior })).toThrow(/velha/);
    expect(extractState(put(PAGE, { state: listOf(st('blue'), st('green')), prior }))).toEqual(st('green'));
  });
  const copies = (name) => ({   // an old injected copy as input, a newer published page as output
    old: file(`${name}-old.html`, put(PAGE, { state: st('red') })),
    out: file(`${name}-out.html`, put(PAGE, { state: st('blue') })),
    list: file(`${name}-list.json`, listOf(st('red'), st('green'))),
  });
  const refused = (out, ...args) => {
    const before = text(out), r = run(...args);
    expect([args, r.status, r.stdout, text(out)]).toEqual([args, 2, '', before]);
    expect(r.stderr).toMatch(/--remove.*--force/);
  };
  it('cli_OldInjectedInputOverNewerOutput_Exit2', () => {
    const { old, out } = copies('inherited');
    refused(out, old, '-o', out);
    const bare = file('no-state-out.html', put(PAGE));   // a block without state differs too
    refused(bare, old, '-o', bare);
  });
  it('cli_ListBasedOnOldInputOverNewerOutput_Exit2', () => {
    const { old, out, list } = copies('listed');
    refused(out, old, '-o', out, '--state', list);
    refused(out, old, '-o', out, '--state', file('green.json', st('green')), '--from', list);
  });
  it('cli_OldInjectedInputWithForce_Writes', () => {
    const { old, out, list } = copies('forced');
    expect([run(old, '-o', out, '--force').status, extractState(text(out))]).toEqual([0, st('red')]);
    expect([run(old, '-o', out, '--state', list, '--force').status, extractState(text(out))]).toEqual([0, st('green')]);
  });
  it('cli_NothingNewerToRevert_NotRefused', () => {
    const { old, out, list } = copies('free');
    expect([run(old, '-o', old).status, run(old, '-o', old, '--state', list).status, extractState(text(old))]).toEqual([0, 0, st('green')]);   // the output is the input
    expect([run(old, '-o', out, '--state', file('raw-blue.json', st('blue'))).status, extractState(text(out))]).toEqual([0, st('blue')]);   // a raw state without base
    const clean = file('free-clean.html', PAGE);
    expect([run(old, '-o', clean).status, extractState(text(clean))]).toEqual([0, st('green')]);   // an output without a block
  });
  it('inject_From_WritesConsumed', () => {
    const at = '2026-12-08T11:22:33.000Z';
    expect(config(put(PAGE, { state: listOf(null, st('red'), at) })).consumed).toBe(at);
    expect(config(put(PAGE, { state: st('red'), from: listOf(null, st('green'), at) })).consumed).toBe(at);
    expect(config(put(put(PAGE, { state: listOf(null, st('red'), at) }))).consumed).toBe(at);
    expect(config(put(PAGE, { state: st('red') }))).not.toHaveProperty('consumed');
  });
  it('inject_StateWithoutChangesList_ClearsConsumed', () => {
    const page = put(PAGE, { state: listOf(null, st('red')) });
    expect(config(put(page, { state: st('green') }))).not.toHaveProperty('consumed');
    expect(config(put(page, { state: { format: 'bm-site-edits/1', state: st('green') } }))).not.toHaveProperty('consumed');
  });
  it('inject_KeyPrecedence_FlagThenInheritedThenFileName', () => {
    const named = inject(PAGE, { name: 'Meu mock_v2 (ação).html' }).html;
    expect(config(named).key).toBe('Meu-mock-v2-ação');
    expect(config(put(named)).key).toBe('Meu-mock-v2-ação');   // inherited beats the file name
    expect(config(put(named, { key: 'flag' })).key).toBe('flag');
    expect(config(put(PAGE, { prior: named })).key).toBe('Meu-mock-v2-ação');
  });
  it('inject_EmptyKey_Refused', () => {
    expect(() => put(PAGE, { key: '' })).toThrow(/chave/);
    expect(() => inject(PAGE, { name: '___.html' })).toThrow(/chave/);
  });
  it('inject_InheritsStateAndConfigFromInputThenPrior', () => {
    const host = { root: '#page', pages: '#page > section', own: '#bar', models: [['Título', '.t']], scopes: { m: '(max-width: 700px)' } };
    const old = put(PAGE, { state: st('red'), config: { ...host, key: 'ignored', consumed: 'ignored' } });
    expect(config(old)).toEqual({ key: 'page', ...host });
    const mine = put(PAGE, { state: st('blue') });
    const fromInput = inject(old, { name: 'page.html', prior: mine });
    expect([extractState(fromInput.html), config(fromInput.html)]).toEqual([st('red'), { key: 'page', ...host }]);
    expect(fromInput.notes.join('\n')).toMatch(/estado herdado .*entrada/);
    const fromPrior = inject(PAGE, { name: 'page.html', prior: old });
    expect([extractState(fromPrior.html), config(fromPrior.html)]).toEqual([st('red'), { key: 'page', ...host }]);
    expect(fromPrior.notes.join('\n')).toMatch(/estado herdado .*saída/);
    expect(config(put(old, { config: { own: '#other' } }))).toEqual({ key: 'page', own: '#other' });
    expect(inject(old, { name: 'page.html', state: st('green') }).notes).toEqual([]);
  });
  it('inject_NoBody_Refused', () => {
    expect(() => put('<meta charset="utf-8"><h1>a</h1>')).toThrow(/<\/body>/);
  });
  it('inject_BodyCloseInsideScriptString_UsesLastRealClose', () => {
    const page = PAGE.replace('</h1>', '</h1>\n<script>const s = "</body>";</script>');
    const out = put(page);
    expect(out).toContain('const s = "</body>";</script>\n' + BEGIN);
    expect(remove(out)).toBe(page);
  });
  it('inject_BodyCloseInScriptAfterRealClose_UsesRealClose', () => {
    for (const tail of ['<script>var s="</body>"</script>', '<SCRIPT type="x">var s="</body>"</SCRIPT >', '<style>/* </body> */</style>']) {
      const page = PAGE.replace('</body>\n', `</body>\n${tail}\n`);
      const out = put(page);
      expect(out).toContain(`${END}\n</body>\n${tail}`);
      expect(remove(out)).toBe(page);
    }
  });
  it('inject_BodyCloseInCommentAfterRealClose_UsesRealClose', () => {
    for (const tail of ['<!-- old </body> -->', '<!-- <script> </body> -->', '<!-- never closed </body>']) {
      const page = PAGE + tail;
      const out = put(page);
      expect(out).toContain(`${END}\n</body>\n</html>\n${tail}`);
      expect(remove(out)).toBe(page);
    }
    const early = PAGE.replace('<body>', '<body><!--><script-note></script-note>');   // an empty comment and a look-alike tag hide nothing
    expect(put(early)).toContain(`${END}\n</body>`);
  });
  it('inject_UpperCaseBodyWithSpace_Accepted', () => {
    const page = PAGE.replace('</body>', '</BODY >');
    const out = put(page);
    expect(out).toContain(`${END}\n</BODY >`);
    expect(remove(out)).toBe(page);
  });
  it('inject_NoCharset_Refused', () => {
    const bare = PAGE.replace('<meta charset="utf-8">\n', '');
    for (const page of [bare, bare.replace('<title>', '<!-- <meta charset="utf-8"> --><title>'), bare.replace('<title>', '<script>"<meta charset=utf-8>"</script><title>'), bare.replace('<title>', '<meta data-charset="utf-8"><title>')])
      expect(() => put(page)).toThrow(/UTF-8/);
    expect(() => put(BOM + bare)).not.toThrow();
  });
  it('inject_NonUtf8Charset_Refused', () => {
    const meta = (m) => PAGE.replace('<meta charset="utf-8">', m);
    expect(() => put(meta('<meta charset="windows-1252">'))).toThrow(/UTF-8/);
    expect(() => put(meta('<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1">'))).toThrow(/UTF-8/);
    for (const m of ['<META CHARSET=UTF-8>', "<meta charset='utf8'/>", '<meta http-equiv="Content-Type" content="text/html; charset=utf-8">'])
      expect(() => put(meta(m))).not.toThrow();
  });
  it('cli_InvalidUtf8_Exit2', () => {
    const page = file('latin1.html', Buffer.from(PAGE, 'latin1')), out = join(dir, 'latin1-out.html');
    for (const r of [run(page, '-o', out), run(page, '-o', out, '--remove'), run(page, '--extract-state')]) {
      expect([r.status, r.stdout]).toEqual([2, '']);
      expect(r.stderr).toContain('ve-inject:');
    }
    expect(existsSync(out)).toBe(false);
  });
  it('inject_OrphanOrDuplicateMarker_Refused', () => {
    const one = put(PAGE, { state: st('red') });
    for (const page of [PAGE.replace('<body>', '<body>' + BEGIN), PAGE.replace('<body>', '<body>' + END), PAGE.replace('<body>', `<body>${END}${BEGIN}`), one.replace('<body>', '<body>' + BEGIN), one.replace('</html>', `${BEGIN}\n${END}\n</html>`)]) {
      expect(() => put(page)).toThrow(/marcador/);
      expect(() => remove(page)).toThrow(/marcador/);
      expect(() => extractState(page)).toThrow(/marcador/);
      expect(() => put(PAGE, { prior: page })).toThrow(/marcador/);
    }
  });
  it('inject_MarkerPairInPageContent_Refused', () => {
    const inPage = (s) => PAGE.replace('</h1>', `</h1>\n${s}`);
    const head = '<script type="application/json" id="ve-config">{}</script>';
    for (const page of [inPage(`<script>const doc = "${BEGIN} KEEP ME ${END}";</script>`), inPage(`${BEGIN}\n<p>KEEP ME</p>\n${END}`), inPage(`${BEGIN}\n${head} KEEP ME ${END}`)]) {
      for (const call of [() => put(page), () => remove(page), () => extractState(page), () => put(PAGE, { prior: page })])
        expect(call).toThrow(/fora de um bloco ve/);
    }
    const crlf = put(PAGE, { state: st('red') }).replace(/\n/g, '\r\n');   // a whole file converted to CRLF keeps its block
    expect([remove(crlf), extractState(crlf)]).toEqual([PAGE.replace(/\n/g, '\r\n'), st('red')]);
  });
  it('inject_FromWithoutState_Refused', () => {
    const page = put(PAGE, { state: st('red') }), from = listOf(st('red'), st('green'));
    expect(() => put(page, { from })).toThrow(/--state/);
    expect(() => put(page, { from, force: true })).toThrow(/--state/);
    expect(() => put(PAGE, { from, prior: page })).toThrow(/--state/);
    const input = file('from-only.html', page), out = join(dir, 'from-only-out.html');
    const r = run(input, '-o', out, '--from', file('from-only.json', from));
    expect([r.status, r.stdout, existsSync(out), text(input)]).toEqual([2, '', false, page]);
    expect(r.stderr).toContain('--state');
  });
  it('sources_NoScriptCloseNoCommentOpen', () => {
    for (const name of ['ve-runtime.js', 've-editor.js', 've-editor.css', 'adapters/generic.js'])
      expect([name, /<\/script|<!--/i.test(source(name))]).toEqual([name, false]);
  });
  it('cli_InjectExtractRemove_RoundTrips', () => {
    const original = BOM + PAGE.replace(/\n/g, '\r\n'), page = file('Meu Mock.html', original);
    const state = file('state.json', BOM + JSON.stringify(listOf(null, st('red'))));
    const ok = run(page, '-o', page, '--state', state);
    expect([ok.status, ok.stderr, ok.stdout]).toEqual([0, '', '']);
    expect(config(text(page))).toEqual({ key: 'Meu-Mock', consumed: '2026-12-08T10:00:00.000Z' });
    const got = run(page, '--extract-state');
    expect([got.status, JSON.parse(got.stdout)]).toEqual([0, st('red')]);
    const again = run(page, '-o', page);
    expect([again.status, again.stdout]).toEqual([0, '']);
    expect(again.stderr).toMatch(/estado herdado/);
    const clean = join(dir, 'clean.html'), gone = run(page, '-o', clean, '--remove');
    expect([gone.status, gone.stderr]).toEqual([0, '']);
    expect(readFileSync(clean).equals(Buffer.from(original, 'utf8'))).toBe(true);
    expect(run(clean, '--extract-state').stdout).toBe('null\n');
    const cfg = run(clean, '-o', page, '--config', file('cfg.json', { own: '#bar', key: 'x' }), '--key', 'k', '--state', file('raw.json', st('red')), '--from', file('from.json', listOf(null, st('red'), 'A')), '--force');
    expect([cfg.status, config(text(page))]).toEqual([0, { key: 'k', consumed: 'A', own: '#bar' }]);
    expect(cfg.stderr).toMatch(/config.*key/);
  });
  it('cli_Exit2WritesNothing', () => {
    const page = file('ok.html', PAGE), existing = file('existing.html', put(PAGE, { state: st('blue') })), before = text(existing);
    const state = file('red.json', st('red')), stale = file('stale.json', listOf(st('red'), st('green')));
    const names = () => readdirSync(dir).sort();
    const cases = [
      [file('nobody.html', '<meta charset="utf-8">'), '-o', existing],
      [page, '-o', existing, '--state', stale],
      [page, '-o', existing, '--state', file('broken.json', '{"v":')],
      [page, '-o', existing, '--state', file('null.json', 'null')],
      [page, '-o', existing, '--state', join(dir, 'absent.json')],
      [page, '-o', existing, '--from', file('nullfrom.json', 'null')],
      [page, '-o', existing, '--config', file('nullcfg.json', 'null')],
      [page, '-o', existing, '--key', ''],
      [page, '-o', existing, '--nope'],
      [page, '-o', existing, '--remove', '--state', state],
      [page, '-o', existing, '--extract-state'],
      [page, '--extract-state', '--remove'],
      [page, '--remove'],
      [page],
      [page, page, '-o', existing],
      [join(dir, 'absent.html'), '-o', existing],
      [page, '-o', join(dir, 'no-such-dir', 'out.html')],
    ];
    const listing = names();   // the input files exist by now: building the cases wrote them
    for (const args of cases) {
      const r = run(...args);
      expect([args, r.status, r.stdout]).toEqual([args, 2, '']);
      expect(r.stderr).toContain('ve-inject:');
    }
    expect([text(existing), text(page), names()]).toEqual([before, PAGE, listing]);
  });
});
