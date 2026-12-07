import { describe, it, expect, beforeAll } from 'vitest';

let VE, V;
beforeAll(async () => { await import('../ve-runtime.js'); await import('../ve-editor.js'); VE = globalThis.VE; V = VE.review; });
const S = (o) => VE.norm(structuredClone(o));
const MQ = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
const parents = (p, d) => V.group(V.diff(p, d), p, d).map((g) => g.row).filter((r) => r.kind !== 'rule-order');
const ids = (rows) => rows.filter((r) => r.kind !== 'move-home').map((r) => r.rid).sort();

const mixed = () => {
  const pub = S({ v: 4, els: { b: { '#a': { color: 'red' }, '#b': { width: '1px' } } } });
  const draft = S({ v: 4, els: { b: { '#a': { color: 'green' }, [VE.cpKey('#c', 1)]: { color: 'blue' } } },
    del: { m: { '#d': 1 } }, dup: { b: { '#c': [1] } }, txt: { '#t': { t: 'novo' } },
    ord: { b: { '#l': { n: 3, order: [3, 1, 2], orig: ['x', 'y', 'z'] } } },
    sty: { zz: { n: 'Destaque', b: { 'margin-top': '9px' }, d: {}, m: {} } }, use: { '#e': ['zz'], '#f': ['zz'] } });
  return [pub, draft];
};

describe('VE.review.split', () => {
  it('split_NothingOff_StateIsDraft', () => {
    const [p, d] = mixed(), r = V.split(p, d, []);
    expect(V.form(r.state)).toBe(V.form(d)); expect(r.k).toBe(r.m); expect([r.lost, r.leaked]).toEqual([[], []]);
  });
  it('split_EverySubset_PublishesOnlyMarked', () => {
    const [p, d] = mixed(), groups = V.group(V.diff(p, d), p, d).filter((g) => g.row.kind !== 'rule-order');
    for (let bits = 0; bits < 2 ** groups.length; bits++) {
      const off = groups.filter((g, i) => !(bits & (1 << i))), r = V.split(p, d, off.map((g) => g.row.rid));
      expect([bits, r.lost, r.leaked]).toEqual([bits, [], []]);
      expect(ids(V.diff(r.state, d).filter((x) => x.kind !== 'rule-order'))).toEqual(ids(off.flatMap((g) => [g.row, ...g.children])));
    }
  });
  it('split_OffGroup_NoDeclarationInCss', () => {
    const [p, d] = mixed(), name = parents(p, d).find((r) => r.kind === 'style-name');
    expect(VE.css(d)).toContain('margin-top:9px');
    expect(VE.css(V.split(p, d, [name.rid]).state)).not.toContain('margin-top:9px');
  });
  it('split_PubNull_EverySubset', () => {
    const [, d] = mixed(), groups = V.group(V.diff(null, d), null, d).filter((g) => g.row.kind !== 'rule-order');
    for (let bits = 0; bits < 2 ** groups.length; bits++) {
      const r = V.split(null, d, groups.filter((g, i) => !(bits & (1 << i))).map((g) => g.row.rid));
      expect([bits, r.lost, r.leaked]).toEqual([bits, [], []]);
    }
  });
  it('split_RuleOrderPartial_NoLeak', () => {
    const p = S({ v: 4, els: { b: { '#a': { color: 'red' }, '#b': { color: 'red' } } } });
    const d = S({ v: 4, els: { b: { '#b': { color: 'red' }, '#a': { color: 'green' } } } });
    expect(V.diff(p, d).map((r) => r.kind)).toContain('rule-order');
    const off = parents(p, d)[0].rid, r = V.split(p, d, [off]);
    expect([r.m, r.k, r.leaked]).toEqual([1, 0, []]); expect(r.rows).toEqual([]);
  });
  it('split_CopyUsesUnmarkedStyle_Lost', () => {
    const d = S({ v: 4, dup: { b: { '#c': [1] } }, sty: { t: { n: 'T', b: { color: 'blue' }, d: {}, m: {} } }, use: { [VE.cpKey('#c', 1)]: ['t'] } });
    const copy = parents(null, d).find((r) => r.kind === 'copy'), style = parents(null, d).find((r) => r.kind === 'style-name');
    expect(copy).toBeTruthy(); expect(V.split(null, d, [style.rid]).lost.map((r) => r.kind)).toContain('style');
  });
});

describe('VE.review.list', () => {
  const all = (p, d) => V.list(p, d, V.diff(p, d), MQ);
  it('list_Copy_CarriesIdsAndCpKey', () => {
    const [p, d] = mixed(), c = all(p, d).changes.find((x) => x.kind === 'copy');
    expect(c.added).toEqual([{ id: 1, cpKey: VE.cpKey('#c', 1) }]); expect(c.removed).toEqual([]);
  });
  it('list_ValAndStyles_Raw', () => {
    const [p, d] = mixed(), l = all(p, d);
    expect(l.format).toBe('ve-changes/1'); expect(l.media.m).toBe(MQ.m);
    expect(l.changes.find((x) => x.kind === 'order').val.order).toEqual([3, 1, 2]);
    expect(l.styles.zz.n).toBe('Destaque');
    expect(l.changes.some((x) => x.kind === 'ref' || x.kind === 'rule-order')).toBe(false);
  });
});
