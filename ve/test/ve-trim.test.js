import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOL = fileURLToPath(new URL('../tools/ve-trim.mjs', import.meta.url));
const BM = fileURLToPath(new URL('../fixtures/bm-style.v3.json', import.meta.url));
const MEDIA = 'd=(min-width: 861px),m=(max-width: 860px)';

let VE, dir;
beforeAll(async () => {
  await import('../ve-runtime.js'); await import('../ve-editor.js'); VE = globalThis.VE;
  dir = mkdtempSync(join(tmpdir(), 've-trim-'));
});
afterAll(() => { rmSync(dir, { recursive: true, force: true }); });

const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' });
const file = (name, content) => { const p = join(dir, name); writeFileSync(p, typeof content === 'string' ? content : JSON.stringify(content)); return p; };
const listOf = (style) => { const r = run('--list', style, '--media', MEDIA); expect([r.status, r.stderr]).toEqual([0, '']); return JSON.parse(r.stdout); };
const refused = (r) => { expect([r.status, r.stdout]).toEqual([2, '']); expect(r.stderr).not.toBe(''); };

const published = () => ({ v: 4,
  els: { b: { '#a': { color: 'red' }, [VE.cpKey('#c', 1)]: { color: 'blue' } } }, pat: { d: { 'p.x': { 'font-size': '14px' } } },
  del: { m: { '#d': 1 } }, ord: { b: { '#l': { n: 3, order: [3, 1, 2], orig: ['x', 'y', 'z'] } } },
  mov: { b: { '#g': { to: '#h', i: 0 } } }, dup: { b: { '#c': [1] } }, txt: { '#t': { t: 'Título é novo' } },
  sty: { zz: { n: 'Destaque', b: { 'margin-top': '9px' }, d: {}, m: {} } }, use: { '#e': ['zz'], '#f': ['zz'] } });

describe('ve-trim.mjs', () => {
  it('cli_ListThenTrim_EmptiesState', () => {
    const style = file('all.json', published()), applied = file('all-list.json', listOf(style));
    const r = run(style, applied);
    expect([r.status, r.stderr]).toEqual([0, '']);
    expect(VE.review.entries(JSON.parse(r.stdout)).size).toBe(0);
    expect(JSON.parse(readFileSync(style, 'utf8'))).toEqual(published());
  });
  it('cli_ChangedValue_Exit1KeptOnStderr', () => {
    const style = file('chg.json', published()), applied = file('chg-list.json', listOf(style));
    const next = published(); next.els.b['#a'].color = 'green'; file('chg.json', next);
    const r = run(style, applied);
    expect(r.status).toBe(1);
    expect(r.stderr).toBe(`changed ${JSON.stringify(['css', 'b', '#a', 'color', ''])}\n`);
    expect([...VE.review.entries(JSON.parse(r.stdout)).values()]).toEqual(['green']);
  });
  it('cli_ListWithoutMedia_Exit2', () => {
    const style = file('nomedia.json', published());
    refused(run('--list', style));
    refused(run('--list', style, '--media', 'm=(max-width: 860px)'));
  });
  it('cli_BadFormat_Exit2', () => {
    const style = file('bad.json', published()), list = listOf(style), applied = file('bad-list.json', list);
    refused(run(style, file('other.json', { ...list, format: 've-changes/2' })));
    refused(run(style, file('broken.json', '{"format":')));
    refused(run(style, join(dir, 'absent.json')));
    refused(run(style));
    refused(run(style, applied, 'extra'));
    refused(run(applied, style));   // swapped arguments
  });
  it('cli_ListMedia_UsesTheQueries', () => {
    const list = listOf(file('media.json', published()));
    expect(list.media).toEqual({ b: '', d: '(min-width: 861px)', m: '(max-width: 860px)' });
    expect(list.changes.find((c) => c.kind === 'hide').media).toBe('(max-width: 860px)');
  });
  it('cli_NotAState_Exit2NoEmptyLayer', () => {
    const applied = file('none.json', { format: 've-changes/1', changes: [] });
    for (const [i, s] of [{}, [], null, { v: 5, els: {} }].entries()) refused(run(file(`notstate${i}.json`, s), applied));
    refused(run('--list', file('notstate.json', {}), '--media', MEDIA));
  });
  it('cli_MalformedChanges_Exit2NotKept', () => {
    const style = file('mal.json', published());
    refused(run(style, file('nochanges.json', { format: 've-changes/1' })));
    refused(run(style, file('nullchange.json', { format: 've-changes/1', changes: [null] })));
  });
  it('cli_NothingApplied_BmLayerSameCss', () => {
    const r = run(BM, file('empty.json', String.fromCharCode(0xFEFF) + '{"format":"ve-changes/1","changes":[]}'));   // BOM, as Windows editors write it
    expect([r.status, r.stderr]).toEqual([0, '']);
    const out = JSON.parse(r.stdout), input = JSON.parse(readFileSync(BM, 'utf8'));
    expect(VE.review.form(out)).toBe(VE.review.form(input));
    expect(VE.css(out)).toBe(VE.css(VE.norm(input)));
  });
  it('Trim_SiteTextRows_IgnoredNotKept', () => {
    const row = { rid: JSON.stringify(['site-text', 'b', 'cta.talk', 'pt', '']), kind: 'site-text', op: 'change', scope: 'b', sel: '#a', prop: 'text', key: 'cta.talk', lang: 'pt', val: 'Vamos conversar?' };
    const { state, kept } = VE.review.trim(published(), { changes: [row] });
    expect(kept).toEqual([]);
    expect(VE.review.form(state)).toBe(VE.review.form(published()));
  });
  it('List_PublishedState_NoSiteText', () => {
    const out = listOf(file('withtx.json', { ...published(), tx: { 'cta.talk': { s: '#a', v: { pt: 'Vamos conversar?' } } } }));
    expect(out.changes.length).toBeGreaterThan(0);
    expect(out.changes.filter((c) => c.kind === 'site-text')).toEqual([]);
  });
});
