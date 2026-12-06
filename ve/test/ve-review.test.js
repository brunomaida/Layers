import { describe, it, expect, beforeAll } from 'vitest';

let VE, V;
beforeAll(async () => {
  await import('../ve-runtime.js'); await import('../ve-editor.js');
  VE = globalThis.VE; V = VE.review;
});

const S = (o) => VE.norm(structuredClone(o));
const K = '#a', RED = { color: 'red' };
const css = (props, k = K) => ({ els: { b: { [k]: props } } });
const kinds = (rows) => rows.map((r) => `${r.kind}:${r.op}`).sort();
const all = (pub, draft) => V.group(V.diff(pub, draft), pub, draft).flatMap((g) => [g.row, ...g.children]);

describe('VE.review.diff', () => {
  it('diff_SameValuesOtherLabAndOrig_Clean', () => {
    expect(V.diff(S({ ...css(RED), lab: { [K]: 'x' } }), S({ ...css(RED), orig: { ['b|' + K + '|color']: 'blue' } }))).toEqual([]);
  });
  it('diff_CssProp_AddChangeRemove', () => {
    const rows = V.diff(S(css({ color: 'red', width: '1px' })), S(css({ color: 'blue', height: '2px' })));
    expect(kinds(rows)).toEqual(['css:add', 'css:change', 'css:remove']);
    expect(rows.find((r) => r.op === 'change')).toMatchObject({ sel: K, prop: 'color', from: 'red', to: 'blue' });
  });
  it('diff_NullPublished_EveryEntryIsAdd', () => {
    const rows = V.diff(null, S({
      del: { b: { '#h': 1 } }, ord: { b: { '#o': { n: 2, order: [2, 1], disp: '' } } }, mov: { d: { '#m': { to: '#t', i: 0 } } },
      dup: { m: { '#c': [1] } }, txt: { '#x': { t: 'novo' } }, sty: { s1: { n: 'Um', b: { color: 'red' } } }, use: { '#u': ['s1'] },
    }));
    expect(kinds(rows)).toEqual(['copy:add', 'hide:add', 'move:add', 'order:add', 'style-def:add', 'style-name:add', 'style:add', 'text:add']);
  });
  it('diff_OrderItemCountChanged_Change', () => {
    const o = (n) => ({ ord: { b: { '#o': { n, order: [2, 1], disp: '', rotulo: 'r' + n } } } });
    expect(kinds(V.diff(S(o(2)), S(o(3))))).toEqual(['order:change']);
  });
  it('diff_StyleWithoutPropsOrUse_NoRow', () => {
    expect(V.diff(null, S({ sty: { s1: { n: 'Vazio' } } }))).toEqual([]);
  });
  it('diff_FpChangedOnPublishedKey_RefRow', () => {
    const fp = (x) => ({ ...css(RED), fp: { [K]: { s: 'p', x, l: 'pt' } } });
    expect(kinds(V.diff(S(fp('antes')), S(fp('depois'))))).toEqual(['ref:change']);
    expect(kinds(V.diff(null, S(fp('depois'))))).toEqual(['css:add']);
  });
  it('diff_CommonKeysReordered_RuleOrderRow', () => {
    const two = (a, b) => ({ els: { b: { [a]: RED, [b]: RED } } });
    expect(kinds(V.diff(S(two('#a', '#b')), S(two('#b', '#a'))))).toEqual(['rule-order:change']);
  });
});

describe('VE.review nulls and equal entries', () => {
  it('diff_EqualEntriesDistinctObjects_Clean', () => {
    const X = { ...css(RED), del: { b: { '#h': 1 } }, ord: { b: { '#o': { n: 2, order: [2, 1], disp: '' } } }, mov: { d: { '#m': { to: '#t', i: 0 } } },
      dup: { m: { '#c': [1] } }, txt: { '#x': { t: 'a' } }, sty: { s1: { n: 'Um', b: RED } }, use: { [K]: ['s1'] }, fp: { [K]: { s: 'p', x: 'x', l: 'pt' } } };
    expect(V.diff(S(X), S(X))).toEqual([]);
  });
  it('revert_NullPublished_EmptiesDraft', () => {
    const d = S({ ...css(RED), dup: { b: { [K]: [1] } } });
    const r = V.revert(null, d, all(null, d));
    expect(V.diff(null, r.state)).toEqual([]);
    expect(V.diff(S(css(RED)), null)).toHaveLength(1);
  });
});

describe('VE.review.group', () => {
  it('group_CopyAdded_EditsInsideAndMovesIntoItAreChildren', () => {
    const cp = VE.cpKey(K, 1);
    const draft = S({ dup: { b: { [K]: [1] } }, ...css(RED, cp), mov: { b: { '#m': { to: cp, i: 0 } } } });
    const g = V.group(V.diff(null, draft), null, draft);
    expect(g).toHaveLength(1);
    expect(g[0].row.kind).toBe('copy');
    expect(kinds(g[0].children)).toEqual(['css:add', 'move:add']);
  });
  it('group_CopyRemovedWithMoveIntoIt_MoveHomeChild', () => {
    const cp = VE.cpKey(K, 1), mov = { b: { '#m': { to: cp, i: 0 } } };
    const pub = S({ dup: { b: { [K]: [1] } }, mov }), draft = S({ mov });
    const g = V.group(V.diff(pub, draft), pub, draft);
    expect(g[0].children).toMatchObject([{ kind: 'move-home', sel: '#m' }]);
  });
  it('group_StyleAdded_UseAndPropsAreChildren', () => {
    const draft = S({ sty: { s1: { n: 'Um', b: RED } }, use: { [K]: ['s1'] } });
    const g = V.group(V.diff(null, draft), null, draft);
    expect(g).toHaveLength(1);
    expect(g[0].row.kind).toBe('style-name');
    expect(kinds(g[0].children)).toEqual(['style-def:add', 'style:add']);
  });
});

describe('VE.review.revert', () => {
  const PUB = { ...css({ color: 'red', width: '1px' }), del: { b: { '#h': 1 } }, txt: { '#x': { t: 'pub' } }, dup: { b: { '#c': [1] } }, sty: { s1: { n: 'Um', b: RED } }, use: { '#u': ['s1'] } };
  const draftOf = () => {
    const d = S(PUB);
    delete d.els.b[K].color; d.els.b[K].height = '2px'; d.els.b['#z'] = { color: 'blue' };
    delete d.del.b['#h']; d.txt['#x'].t = 'rascunho'; delete d.dup.b['#c']; d.sty.s1.n = 'Dois';
    return d;
  };
  it('revert_EveryRow_CssAndDiffEqualPublished', () => {
    const pub = S(PUB), draft = draftOf(), r = V.revert(pub, draft, all(pub, draft));
    expect(V.diff(pub, r.state)).toEqual([]);
    expect(VE.css(r.state)).toBe(VE.css(pub));
    expect(r.txt).toContain('#x');
  });
  it('revert_ThenEdit_PublishedAndDraftUntouched', () => {
    const pub = S(PUB), draft = draftOf(), before = [JSON.stringify(pub), JSON.stringify(draft)];
    const r = V.revert(pub, draft, all(pub, draft));
    r.state.els.b[K].color = 'green'; r.state.dup.b['#c'].push(9);
    expect([JSON.stringify(pub), JSON.stringify(draft)]).toEqual(before);
  });
  it('revert_CopyRemoved_RestoresEditsInside', () => {
    const cp = VE.cpKey(K, 1), pub = S({ dup: { b: { [K]: [1] } }, ...css(RED, cp), lab: { [cp]: 'c' } }), draft = S({});
    const r = V.revert(pub, draft, all(pub, draft));
    expect(r.state.els.b[cp]).toEqual(RED);
    expect(r.state.lab[cp]).toBe('c');
  });
  it('revert_KeyStillEdited_KeepsItsOwnFp', () => {
    const fp = (x) => ({ [K]: { s: 'p', x, l: 'pt' } });
    const pub = S({ ...css(RED), fp: fp('antes') }), draft = S({ ...css({ color: 'blue' }), fp: fp('depois') });
    const r = V.revert(pub, draft, V.diff(pub, draft).filter((x) => x.kind === 'css'));
    expect(r.state.fp[K].x).toBe('depois');
  });
  it('revert_KeyComesBack_TakesPublishedLabAndFp', () => {
    const pub = S({ ...css(RED), lab: { [K]: 'rótulo' }, fp: { [K]: { s: 'p', x: 't', l: 'pt' } } }), draft = S({});
    const r = V.revert(pub, draft, V.diff(pub, draft));
    expect(r.state.lab[K]).toBe('rótulo');
    expect(r.state.fp[K]).toEqual(pub.fp[K]);
  });
});

describe('VE.review.nextId', () => {
  it('nextId_PublishedCopyRemovedInDraft_NotReused', () => {
    expect(V.nextId(S({}), S({ dup: { d: { [K]: [3] } } }), K)).toBe(4);
    expect(V.nextId(S({ dup: { b: { [K]: [2] } } }), undefined, K)).toBe(3);
  });
});

describe('VE.review.revert one group at a time', () => {
  const rids = (rows) => rows.filter((r) => r.kind !== 'move-home').map((r) => r.rid).sort();
  const sty2 = (order, n1) => Object.fromEntries(order.map((id) => [id, { n: id === 's1' ? n1 : 'Dois', b: { color: id === 's1' ? 'red' : 'blue' } }]));
  const cases = () => {
    const CP = VE.cpKey(K, 1), INNER = CP + ' > div:nth-child(1)';
    return {
    nestedCopy: [{}, { dup: { b: { [K]: [1], [INNER]: [1] } }, els: { b: { [VE.cpKey(INNER, 1)]: RED, '#z': RED } } }],
    removedCopyWithMoveHome: [{ dup: { b: { [K]: [1] } }, mov: { b: { '#m': { to: CP, i: 0 } } } }, { mov: { b: { '#m': { to: CP, i: 0 } } }, els: { b: { '#z': RED } } }],
    moveLeftTheRemovedCopy: [{ dup: { b: { [K]: [1] } }, mov: { b: { '#m': { to: CP, i: 0 } } } }, { mov: { b: { '#m': { to: '#t', i: 1 } } }, els: { b: { '#z': RED } } }],
    cssValueAndRuleOrder: [{ els: { b: { '#a': { color: 'red' }, '#b': { color: 'blue' } } } }, { els: { b: { '#b': { color: 'blue' }, '#a': { color: 'green' } } } }],
    styleRenameAndRuleOrder: [{ sty: sty2(['s1', 's2'], 'Um'), use: { '#u': ['s1', 's2'] } }, { sty: sty2(['s2', 's1'], 'Novo'), use: { '#u': ['s1', 's2'] } }],
    };
  };
  for (const name of ['nestedCopy', 'removedCopyWithMoveHome', 'moveLeftTheRemovedCopy', 'cssValueAndRuleOrder', 'styleRenameAndRuleOrder']) {
    it(`revertGroup_${name}_OnlyThatGroupLeaves`, () => {
      const [p, d] = cases()[name], pub = S(p), draft = S(d), rows = V.diff(pub, draft), groups = V.group(rows, pub, draft);
      expect(groups.length).toBeGreaterThan(1);
      for (const g of groups) {
        const mine = [g.row, ...g.children], others = groups.filter((x) => x !== g).flatMap((x) => [x.row, ...x.children]);
        const left = rids(V.diff(pub, V.revert(pub, draft, mine).state));
        expect(left).toEqual(rids(others));
      }
    });
  }
  it('revertGroup_MoveLeftTheRemovedCopy_MoveIsTheCopysChild', () => {
    const [p, d] = cases().moveLeftTheRemovedCopy, pub = S(p), draft = S(d), CP = VE.cpKey(K, 1);
    const g = V.group(V.diff(pub, draft), pub, draft).find((x) => x.row.kind === 'copy');
    expect(kinds(g.children)).toEqual(['move:change']);
    expect(V.revert(pub, draft, [g.row]).state.mov.b['#m'].to).toBe(CP);
  });
  it('revertRuleOrderOnly_OnlyOrderDiffered_CssEqualsPublished', () => {
    const two = (a, b) => ({ els: { b: { [a]: RED, [b]: RED } } });
    const pub = S(two('#a', '#b')), draft = S(two('#b', '#a')), rows = V.diff(pub, draft);
    expect(kinds(rows)).toEqual(['rule-order:change']);
    const r = V.revert(pub, draft, rows);
    expect(VE.css(r.state)).toBe(VE.css(pub));
    expect(VE.css(draft)).not.toBe(VE.css(pub));
    expect(V.diff(pub, r.state)).toEqual([]);
  });
});
