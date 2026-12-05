import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const SC = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
let VE;

beforeAll(async () => {
  await import('../ve-runtime.js');   // classic script: publishes globalThis.VE (pure parts in node)
  VE = globalThis.VE;
});

describe('VE.norm', () => {
  it('norm_V2File_ReadsAsV4WithEmptyBags', () => {
    const e = VE.norm({ v: 2, els: { b: { '#a': { color: 'red' } } } });
    expect(e.v).toBe(4);
    expect(e.els.b['#a']).toEqual({ color: 'red' });
    for (const bag of ['pat', 'del', 'ord', 'mov', 'dup']) expect(e[bag]).toEqual({ b: {}, d: {}, m: {} });
  });

  it('norm_InvalidMoveOrCopy_Dropped', () => {
    const e = VE.norm({ mov: { b: { '#x': { to: '#y', i: -1 }, '#z': { to: '#y', i: 0 } } }, dup: { b: { '#k': [], '#j': [2] } } });
    expect(Object.keys(e.mov.b)).toEqual(['#z']);
    expect(Object.keys(e.dup.b)).toEqual(['#j']);
  });

  it('norm_StyleUseOfUnknownStyle_Dropped', () => {
    const e = VE.norm({ sty: { s1: { n: 'Destaque', b: { color: 'red' } } }, use: { '#a': ['s1', 'nope'], '#b': ['nope'] } });
    expect(e.use).toEqual({ '#a': ['s1'] });
  });
});

describe('VE.css', () => {
  it('css_DesktopScope_WrappedInMediaQuery', () => {
    const css = VE.css(VE.norm({ els: { d: { '#a': { 'font-size': '12px' } } } }), SC);
    expect(css).toContain('@media (min-width: 981px)');
    expect(css).toContain('#a{font-size:12px !important}');
  });

  it('css_UnknownProperty_Ignored', () => {
    const css = VE.css(VE.norm({ els: { b: { '#a': { bogus: 'x', color: 'red' } } } }), SC);
    expect(css).not.toContain('bogus');
    expect(css).toContain('color:red');
  });

  it('css_ValueWithBraces_Cleaned', () => {
    const css = VE.css(VE.norm({ els: { b: { '#a': { color: 'red;}body{display:none' } } } }), SC);
    expect(css).not.toMatch(/[{}]\s*body/);
  });
});

describe('bm site state (fixtures/bm-style.v3.json)', () => {
  const state = () => JSON.parse(fs.readFileSync(here('../fixtures/bm-style.v3.json'), 'utf8'));

  it('count_BmSiteState_Is102', () => {
    expect(VE.count(VE.norm(state()))).toBe(102);
  });

  // baseline: the CSS the bm site's `build.py --release` baked on 2026-12-05 from this very file
  it('css_BmSiteState_MatchesReleaseBaseline', () => {
    const css = VE.css(VE.norm(state()), SC);
    expect(css.length).toBe(9671);
    expect(crypto.createHash('sha256').update(css).digest('hex').slice(0, 16)).toBe('877d40e401e3f248');
  });
});
