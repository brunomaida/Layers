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
  it('split_RuleOrderOneOfTwoMarked_NoOrderRow', () => {
    const p = S({ v: 4, els: { b: { '#a': { color: 'red' }, '#b': { color: 'red' } } } });
    const d = S({ v: 4, els: { b: { '#b': { color: 'blue' }, '#a': { color: 'green' } } } });
    expect(V.diff(p, d).map((r) => r.kind)).toContain('rule-order');
    const r = V.split(p, d, [parents(p, d)[0].rid]);
    expect([r.m, r.k, r.lost, r.leaked]).toEqual([2, 1, [], []]);
    expect(r.rows.map((x) => x.kind)).toEqual(['css']);
  });
});

describe('VE.review.split, unmarked texts stay private', () => {
  const NEW = 'Segredo-novo';
  const fp = (x, s = 'p') => ({ s, x, l: 'pt' });
  const offText = (p, d, prop = 'text') => parents(p, d).filter((r) => r.kind === 'text' && r.prop === prop).map((r) => r.rid);
  const hidden = (p, d, off) => {
    const before = V.form(d), r = V.split(p, d, off);
    expect(JSON.stringify(r.state)).not.toContain('Segredo');
    expect([r.lost, r.leaked]).toEqual([[], []]);
    expect(parents(r.state, d).map((x) => x.rid).sort()).toEqual([...off].sort());   // no extra ref row to mark
    expect(V.form(d)).toBe(before);
    return r;
  };
  it('split_UnmarkedTextSameKey_NotInState', () => {
    const d = S({ v: 4, els: { b: { '#k': { color: 'red' } } }, txt: { '#k': { t: NEW } }, orig: { 'txt|#k|t': 'Antes' }, lab: { '#k': 'p · Antes' }, fp: { '#k': fp(NEW) } });
    const r = hidden(null, d, offText(null, d));
    expect([r.k, r.m]).toEqual([1, 2]); expect(r.state.fp['#k']).toEqual({ s: 'p', l: 'pt' }); expect(r.state.lab['#k']).toBe('p · ');
  });
  it('split_UnmarkedAriaLabel_NotInState', () => {
    const d = S({ v: 4, els: { b: { '#k': { color: 'red' } } }, txt: { '#k': { 'aria-label': NEW } }, lab: { '#k': 'button.x · ' + NEW }, fp: { '#k': fp(NEW, 'button.x') } });
    expect(hidden(null, d, offText(null, d, 'aria-label')).state.lab['#k']).toBe('button.x · ');
  });
  const around = () => {   // the unmarked text quoted by an ancestor, an order, a move target, a copy and a refreshed reference
    const cpk = VE.cpKey('#wrap', 1);
    const pub = S({ v: 4, els: { b: { '#old': { color: 'red' }, '#man': { color: 'red' } } }, lab: { '#old': 'p · Publico', '#man': 'p · Publico' }, fp: { '#old': fp('Publico'), '#man': fp('Publico') } });
    const d = S({ v: 4, els: { b: { '#old': { color: 'red' }, '#man': { color: 'red' }, '#wrap': { color: 'blue' }, [cpk]: { color: 'green' } } },
      dup: { b: { '#wrap': [1] } }, ord: { b: { '#list': { n: 2, order: [2, 1], orig: [1, 2], rotulo: 'ul · ' + NEW } } }, mov: { b: { '#m': { to: '#dest', i: 0 } } },
      txt: { '#k': { t: NEW, title: 'Dica' }, [cpk]: { t: 'Copia' } }, orig: { ['txt|' + cpk + '|t']: NEW },
      lab: { '#old': 'p · Publico', '#man': 'p · ' + NEW, '#wrap': 'div.w · ' + NEW, '#dest': 'div · ' + NEW, '#k': 'p · Antes', [cpk]: 'div.w · ' + NEW },
      fp: { '#old': fp('Publico'), '#man': fp(NEW), '#wrap': fp('abc ' + NEW, 'div.w'), '#dest': fp(NEW, 'div'), '#k': fp(NEW), [cpk]: fp(NEW, 'div.w') } });
    return [pub, d];
  };
  it('split_UnmarkedTextQuotedElsewhere_NotInState', () => {
    const [p, d] = around(), r = hidden(p, d, offText(p, d));
    expect([r.state.lab['#old'], r.state.fp['#old']]).toEqual(['p · Publico', fp('Publico')]);   // already public: kept
  });
  it('split_EverySubsetWithQuotedText_NoLossNoExtraRow', () => {
    const [p, d] = around(), groups = V.group(V.diff(p, d), p, d).filter((g) => g.row.kind !== 'rule-order');
    expect(groups.map((g) => g.row.kind)).toContain('ref');
    const [body] = offText(p, d);
    for (let bits = 0; bits < 2 ** groups.length; bits++) {
      const off = groups.filter((g, i) => !(bits & (1 << i))).map((g) => g.row.rid);
      if (off.includes(body)) hidden(p, d, off);
      else expect([bits, V.split(p, d, off).lost, V.split(p, d, off).leaked]).toEqual([bits, [], []]);
    }
  });
  it('diff_PublishedFingerprintWithoutText_RefOnlyForOtherElement', () => {
    const st = (f) => S({ v: 4, els: { b: { '#k': { color: 'red' } } }, fp: { '#k': f } });
    expect(V.diff(st({ s: 'p', l: 'pt' }), st(fp('x')))).toEqual([]);
    expect(V.diff(st({ s: 'div', l: 'pt' }), st(fp('x'))).map((r) => r.kind)).toEqual(['ref']);
  });
  it('rebaseAndTrim_OrderLabelWithheld_SameOrder', () => {
    const o = (rotulo) => S({ v: 4, ord: { b: { '#l': { n: 2, order: [2, 1], orig: [1, 2], rotulo } } } });
    const id = eid('order', 'b', '#l', 'order', '');
    expect(V.rebase(o('ul · '), VE.newState(), o('ul · Um Dois'))).toEqual({ gone: [id], clash: [], onlyLost: true });
    expect(V.rebase(o('ul · '), o('ul · Um Dois'), o('ul · ')).onlyLost).toBe(true);
    expect(V.trim(o('ul · Um Dois'), listAll(o('ul · '))).kept).toEqual([]);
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
  it('list_Removals_NoValKeepsMoveLabelsAndIds', () => {
    const before = S({ v: 4, els: { b: { '#a': { color: 'red' }, '#n': { color: 'red' } } }, mov: { b: { '#m': { to: '#x', i: 2 } } },
      lab: { '#a': 'Capa' }, sty: { s: { n: 'S', b: { color: 'red' }, d: {}, m: {} } }, use: { '#e': ['s'] } });
    const l = all(before, VE.newState()), of = (kind, sel) => l.changes.find((x) => x.kind === kind && (!sel || x.sel === sel));
    expect(l.changes.every((x) => x.op === 'remove' && !('val' in x))).toBe(true);
    expect(of('move')).toMatchObject({ target: '#x', index: 2 });
    expect([of('css', '#a').label, of('css', '#n').label]).toEqual(['Capa', '#n']);
    expect([of('style-def').label, of('style-name').label]).toEqual(['estilo S', 'estilo S']);
    expect([of('style-def').id, of('style-name').id, of('style').id]).toEqual(['s', 's', 's']);
    expect(l.styles.s.n).toBe('S');
  });
});

const listAll = (d) => V.list(null, d, V.diff(null, d), MQ);
const only = (d, pick) => ({ ...listAll(d), changes: listAll(d).changes.filter(pick) });
const eid = (...a) => JSON.stringify(a);
const nested = () => {   // a copy of #c, and inside it a copy of its child, each with its own edit
  const outer = VE.cpKey('#c', 1), child = outer + ' > p:nth-child(1)', inner = VE.cpKey(child, 1);
  const d = S({ v: 4, dup: { b: { '#c': [1], [child]: [1] } }, els: { b: { [inner]: { color: 'red' } } }, lab: { [inner]: 'in' } });
  return { d, outer, child, inner };
};

describe('VE.review.entries', () => {
  it('entries_EveryDiffRid_SameString', () => {
    const [, d] = mixed(); d.pat.d['p.x'] = { color: 'red' }; d.mov.m['#m'] = { to: '#x', i: 0 }; d.txt['#t'].title = 'dica';
    const E = V.entries(d), rows = V.diff(null, d).filter((r) => !['copy', 'style-name', 'ref', 'rule-order'].includes(r.kind));
    expect(rows.filter((r) => !E.has(r.rid))).toEqual([]);
    expect(E.size).toBe(rows.length + 1); expect(E.get(eid('copy', 'b', '#c', 'cópias', 1))).toBe(true);
  });
});

describe('VE.review.trim', () => {
  it('trim_WholeList_EmptiesState', () => {
    const [, d] = mixed(), r = V.trim(d, listAll(d));
    expect(r.kept).toEqual([]); expect(V.entries(r.state).size).toBe(0);
  });
  it('trim_MoveChangedSameLabel_Kept', () => {
    const a = S({ v: 4, mov: { b: { '#m': { to: '#x', i: 0 } } }, lab: { '#x': 'Coluna', '#y': 'Coluna' } });
    const b = S({ v: 4, mov: { b: { '#m': { to: '#y', i: 0 } } }, lab: { '#x': 'Coluna', '#y': 'Coluna' } });
    expect(V.trim(b, listAll(a)).kept.map((k) => k.why)).toEqual(['changed']);
  });
  it('trim_OlderCopyNotExported_Survives', () => {
    const pub = S({ v: 4, dup: { b: { '#c': [1] } } }), next = S({ v: 4, dup: { b: { '#c': [1, 2] } } });
    const r = V.trim(next, V.list(pub, next, V.diff(pub, next), MQ));
    expect(r.state.dup.b['#c']).toEqual([1]);
  });
  it('trim_CopyWithChildNotApplied_Kept', () => {
    const d = S({ v: 4, dup: { b: { '#c': [1] } }, els: { b: { [VE.cpKey('#c', 1)]: { color: 'red' } } } });
    const r = V.trim(d, only(d, (x) => x.kind === 'copy'));
    expect(r.state.dup.b['#c']).toEqual([1]); expect(r.kept[0].why).toBe('partial');
  });
  it('trim_ChildOfCopyThatStays_Kept', () => {
    const k = VE.cpKey('#c', 1), pub = S({ v: 4, dup: { b: { '#c': [1] } } });
    const next = S({ v: 4, dup: { b: { '#c': [1] } }, els: { b: { [k]: { color: 'red' } } } });
    const r = V.trim(next, V.list(pub, next, V.diff(pub, next), MQ));
    expect(r.state.els.b[k]).toEqual({ color: 'red' }); expect(r.kept).toEqual([{ rid: eid('css', 'b', k, 'color', ''), why: 'partial' }]);
  });
  it('trim_NestedCopyEditNotApplied_BothCopiesKept', () => {
    const { d, child, inner } = nested();
    const r = V.trim(d, only(d, (x) => x.kind === 'copy'));
    expect(r.state.dup.b).toEqual({ '#c': [1], [child]: [1] }); expect(r.state.els.b[inner]).toEqual({ color: 'red' });
    expect(r.kept.map((k) => k.why)).toEqual(['partial', 'partial']);
  });
  const styled = () => S({ v: 4, sty: { s: { n: 'S', b: { color: 'red', margin: '2px' }, d: {}, m: {} } }, use: { '#a': ['s'], '#b': ['s'] } });
  it('trim_RefusedStyleProp_UseKept', () => {
    const r = V.trim(styled(), only(styled(), (x) => x.prop !== 'margin'));
    expect(r.state.use).toEqual({ '#a': ['s'], '#b': ['s'] }); expect(r.state.sty.s.b).toEqual({ color: 'red', margin: '2px' });
  });
  it('trim_PropWithOtherUse_UseLeavesPropStays', () => {
    const r = V.trim(styled(), only(styled(), (x) => x.sel !== '#b'));
    expect(r.state.use).toEqual({ '#b': ['s'] }); expect(r.state.sty.s.b).toEqual({ color: 'red', margin: '2px' });
  });
  it('trim_NotInState_Missing', () => {
    const [, d] = mixed(); d.dup.b['#c'].push(2);
    const { kept } = V.trim(VE.newState(), listAll(d));
    expect(kept.length).toBe(V.entries(d).size); expect(kept.every((k) => k.why === 'missing')).toBe(true);
  });
});

describe('VE.review.drop', () => {
  it('drop_Copy_TakesMovesIntoItAndLeftovers', () => {
    const k = VE.cpKey('#c', 1), d = S({ v: 4, dup: { b: { '#c': [1] } }, mov: { b: { '#e': { to: k, i: 0 } } }, lab: { [k]: 'x' } });
    const out = V.drop(d, [eid('copy', 'b', '#c', 'cópias', 1)]);
    expect(out.mov.b).toEqual({}); expect(out.lab[k]).toBeUndefined(); expect(V.nextId(out, null, '#c')).toBe(1);
  });
  it('drop_NestedCopy_GoesWithTheOuter', () => {
    const { d, inner } = nested(), was = V.form(d);
    d.orig['b|' + inner + '|color'] = 'blue';
    const out = V.drop(d, [eid('copy', 'b', '#c', 'cópias', 1)]);
    expect([out.dup.b, out.els.b, out.lab, out.orig]).toEqual([{}, {}, {}, {}]);
    delete d.orig['b|' + inner + '|color']; expect(V.form(d)).toBe(was);
  });
  it('drop_LastUseAndProp_OnlyTouchedStyleLeaves', () => {
    const empty = { n: 'E', b: {}, d: {}, m: {} };
    const d = S({ v: 4, sty: { s: { n: 'S', b: { color: 'red' }, d: {}, m: {} }, e: empty }, use: { '#a': ['s'] } });
    const out = V.drop(d, [eid('style', 'b', '#a', 'estilo', 's'), eid('style-def', 'b', 's', 'color', '')]);
    expect(out.sty).toEqual({ e: empty }); expect(out.use).toEqual({});
  });
});

describe('VE.review.rebase', () => {
  const rebase = (b, p, d) => {   // every case: drop(gone) takes all of gone and nothing of clash
    const r = V.rebase(b, p, d), left = V.entries(V.drop(d, r.gone));
    expect(r.clash.filter((x) => !left.has(x))).toEqual([]); expect(r.gone.filter((x) => left.has(x))).toEqual([]);
    return r;
  };
  const base = () => S({ v: 4, els: { b: { '#a': { color: 'red' }, '#b': { color: 'red' } } } });
  const pub = () => S({ v: 4, els: { b: { '#b': { color: 'red' } } } });
  const A = () => eid('css', 'b', '#a', 'color', '');
  it('rebase_Trimmed_Gone', () => expect(rebase(base(), pub(), base())).toEqual({ gone: [A()], clash: [], onlyLost: true }));
  it('rebase_ChangedAfter_Clash', () => {
    const d = base(); d.els.b['#a'].color = 'blue';
    expect(rebase(base(), pub(), d)).toEqual({ gone: [], clash: [A()], onlyLost: true });
  });
  it('rebase_RemovedByOwner_Nothing', () => expect(rebase(base(), pub(), pub())).toEqual({ gone: [], clash: [], onlyLost: true }));
  it('rebase_PublishedAlsoChanged_NotOnlyLost', () => {
    const p = pub(); p.els.b['#b'].color = 'blue';
    expect(rebase(base(), p, base()).onlyLost).toBe(false);
  });
  const st = (color, use) => S({ v: 4, sty: { s: { n: 'S', b: { color }, d: {}, m: {} } }, use });
  const DEF = () => eid('style-def', 'b', 's', 'color', ''), USE = () => eid('style', 'b', '#a', 'estilo', 's');
  it('rebase_TrimmedStyleGotNewUse_ValueClash', () => {
    const d = st('red', { '#a': ['s'], '#b': ['s'] }), r = rebase(st('red', { '#a': ['s'] }), VE.newState(), d);
    expect(r).toEqual({ gone: [USE()], clash: [DEF()], onlyLost: true });
    const out = V.drop(d, r.gone);
    expect([out.use, out.sty.s.b]).toEqual([{ '#b': ['s'] }, { color: 'red' }]);
  });
  it('rebase_TrimmedStyleValueChanged_UseClash', () => {
    const r = rebase(st('red', { '#a': ['s'] }), VE.newState(), st('blue', { '#a': ['s'] }));
    expect(r).toEqual({ gone: [], clash: [DEF(), USE()], onlyLost: true });
  });
  it('rebase_NewEditInsideTrimmedCopy_CopyClash', () => {
    const k = VE.cpKey('#c', 1), copied = () => S({ v: 4, dup: { b: { '#c': [1] } }, els: { b: { [k]: { color: 'red' } } } });
    const d = copied(); d.mov.b['#e'] = { to: k, i: 0 };
    expect(rebase(copied(), VE.newState(), d)).toEqual({ gone: [], clash: [eid('copy', 'b', '#c', 'cópias', 1)], onlyLost: true });
  });
  it('rebase_UntouchedTrimmedCopy_AllGone', () => {
    const { d } = nested();
    const r = rebase(d, VE.newState(), d);
    expect(r.gone.sort()).toEqual([...V.entries(d).keys()].sort()); expect(r.clash).toEqual([]);
  });
  const sty = (color) => ({ n: 'S', b: { color }, d: {}, m: {} });
  const COPY = () => eid('copy', 'b', '#c', 'cópias', 1), use = (k, id) => eid('style', 'b', k, 'estilo', id);
  it('rebase_StyleChangedUsedInsideTrimmedCopy_CopyClash', () => {
    const k = VE.cpKey('#c', 1);
    for (const more of [[], ['#a']]) {   // the style used inside the copy only, then on #a too
      const st1 = (color) => S({ v: 4, dup: { b: { '#c': [1] } }, sty: { s: sty(color) }, use: Object.fromEntries([k, ...more].map((x) => [x, ['s']])) });
      const r = rebase(st1('red'), VE.newState(), st1('blue'));
      expect(r.gone).toEqual([]);
      expect(r.clash.sort()).toEqual([COPY(), DEF(), ...[k, ...more].map((x) => use(x, 's'))].sort());
    }
  });
  it('rebase_OtherStyleInsideClashedCopy_ValueClash', () => {
    const k = VE.cpKey('#c', 1);
    const st2 = (color) => S({ v: 4, dup: { b: { '#c': [1] } }, sty: { s: sty(color), t: sty('green') }, use: { [k]: ['s', 't'] } });
    const r = rebase(st2('red'), VE.newState(), st2('blue'));
    expect(r.gone).toEqual([]); expect(r.clash).toContain(eid('style-def', 'b', 't', 'color', ''));
  });
  it('rebase_StyleRenamedOutside_NotOnlyLost', () => {
    const b = st('red', { '#a': ['s'] }), renamed = st('red', { '#a': ['s'] }), added = st('red', { '#a': ['s'] });
    renamed.sty.s.n = 'Outro'; added.sty.t = { n: 'T', b: {}, d: {}, m: {} };
    expect([rebase(b, renamed, b).onlyLost, rebase(b, added, b).onlyLost]).toEqual([false, false]);
  });
});
