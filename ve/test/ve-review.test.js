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

// ---- draft site texts: the site-text kind ----
const TX = (v) => ({ tx: { 'cta.talk': { s: '#a', v } }, orig: { 'tx|cta.talk|pt': 'Vamos falar?' } });
const NEW = 'Vamos conversar?';
const RID = (lang, id = 'cta.talk') => JSON.stringify(['site-text', 'b', id, lang, '']);
const RULES = { els: { b: { '#a': { color: 'red' }, '#b': { color: 'blue' } } } };
const SWAPPED = { els: { b: { '#b': { color: 'blue' }, '#a': { color: 'green' } } } };   // one value changed and the rules in another order
const draftWith = (rules, tx) => S({ ...rules, ...tx });
const noTx = (state) => [state.tx, Object.keys(state.orig).filter((k) => k.startsWith('tx|'))];

describe('VE.review site-text diff and group', () => {
  it('NormText_SpacesAndNull_Collapsed', () => {
    expect([V.normText('  a \n  b\t '), V.normText(null), V.normText(undefined), V.normText(3)]).toEqual(['a b', '', '', '3']);
  });
  it('Diff_SiteTextWithSite_FromIsDurable', () => {
    const rows = V.diff(S({}), S(TX({ pt: NEW })), { 'cta.talk': { pt: 'Falar' } });
    expect(rows).toEqual([{ rid: RID('pt'), kind: 'site-text', op: 'change', scope: 'b', sel: '#a', prop: 'text', id: 'cta.talk', key: 'cta.talk', lang: 'pt', from: 'Falar', to: NEW }]);
  });
  it('Diff_SiteTextWithoutSiteOrKey_FromIsOrigKeyNull', () => {
    expect(V.diff(null, S(TX({ pt: NEW })))[0].from).toBe('Vamos falar?');
    expect(V.diff(null, S({ tx: { '@#a': { s: '#a', v: { en: 'Hi' } } } }))).toMatchObject([{ id: '@#a', key: null, lang: 'en', from: '', to: 'Hi' }]);
  });
  it('Diff_SiteTextEqualToSite_NoRow', () => {
    expect(V.diff(S({}), S(TX({ pt: 'Vamos  conversar? ' })), { 'cta.talk': { pt: NEW } })).toEqual([]);
  });
  it('Diff_PubWithTx_Ignored', () => {
    expect(V.diff(S(TX({ pt: 'x' })), S({}))).toEqual([]);
  });
  it('Diff_TxtPlaceholder_TextRow', () => {
    const rows = V.diff(null, S({ txt: { '#i': { placeholder: 'voce@empresa.com' } } }));
    expect(rows).toMatchObject([{ kind: 'text', op: 'add', sel: '#i', prop: 'placeholder', to: 'voce@empresa.com' }]);
  });
  it('Summary_SiteText_OneLinePerLang', () => {
    const out = V.summary(S({ tx: { 'cta.talk': { s: '#a', v: { pt: NEW, en: 'Talk' } }, '@#b': { s: '#b', v: { pt: 'Oi' } } }, orig: { 'tx|cta.talk|pt': 'Vamos falar?' } }), {});
    const line = (id, sel, lang, name, from, to) => ({ kind: 'site-text', scope: 'b', media: '', sel, id, lang, label: 'Texto do site · ' + name + ' · ' + lang.toUpperCase(), prop: 'text', from, to });
    expect(out).toEqual([
      line('cta.talk', '#a', 'pt', 'cta.talk', 'Vamos falar?', NEW),
      line('cta.talk', '#a', 'en', 'cta.talk', '', 'Talk'),
      line('@#b', '#b', 'pt', '#b', '', 'Oi'),
    ]);
  });
  it('Group_SiteTextUnderCopy_StaysRoot', () => {
    const draft = S({ dup: { b: { '#c': [1] } }, tx: { 'cta.talk': { s: VE.cpKey('#c', 1) + ' > a', v: { pt: NEW } } } });
    const g = V.group(V.diff(null, draft), null, draft);
    expect(g.map((x) => [x.row.kind, x.children.length])).toEqual([['copy', 0], ['site-text', 0]]);
  });
});

describe('VE.review site-text revert and split', () => {
  const off = [RID('pt')];
  it('Revert_SiteText_RemovesDraftEntry', () => {
    const draft = S(TX({ pt: NEW })), before = JSON.stringify(draft), r = V.revert(null, draft, V.diff(null, draft));
    expect(noTx(r.state)).toEqual([undefined, []]);
    expect(JSON.stringify(draft)).toBe(before);
  });
  it('Revert_OneLang_OtherStays', () => {
    const draft = S({ tx: { 'cta.talk': { s: '#a', v: { pt: NEW, en: 'Talk' } } }, orig: { 'tx|cta.talk|pt': 'Vamos falar?', 'tx|cta.talk|en': 'Chat' } });
    const r = V.revert(null, draft, V.diff(null, draft).filter((x) => x.lang === 'pt'));
    expect(r.state.tx).toEqual({ 'cta.talk': { s: '#a', v: { en: 'Talk' } } });
    expect(r.state.orig).toEqual({ 'tx|cta.talk|en': 'Chat' });
  });
  it('Split_MarkedSiteText_InTextsNotInState', () => {
    const r = V.split(S({}), draftWith(css(RED, '#z'), TX({ pt: NEW })), [V.diff(null, S(css(RED, '#z')))[0].rid], { 'cta.talk': { pt: 'Falar' } });
    expect(noTx(r.state)).toEqual([undefined, []]);
    expect(r.texts).toEqual([{ rid: RID('pt'), kind: 'site-text', op: 'change', scope: 'b', sel: '#a', prop: 'text', id: 'cta.talk', key: 'cta.talk', lang: 'pt', from: 'Falar', to: NEW }]);
    expect([r.rows, r.lost, r.leaked, r.k, r.m]).toEqual([[], [], [], 1, 2]);
  });
  it('Split_UnmarkedSiteText_StaysInDraft', () => {
    const draft = draftWith(css(RED), TX({ pt: NEW })), before = JSON.stringify(draft), r = V.split(S({}), draft, off);
    expect(noTx(r.state)).toEqual([undefined, []]);
    expect([r.texts, r.lost, r.leaked, r.k, r.m]).toEqual([[], [], [], 1, 2]);
    expect(kinds(r.rows)).toEqual(['css:add']);
    expect(JSON.stringify(draft)).toBe(before);
  });
  it('Split_AllMarked_StateHasNoTx', () => {
    const draft = draftWith(css(RED), TX({ pt: NEW })), before = JSON.stringify(draft), r = V.split(S({}), draft, []);
    expect(noTx(r.state)).toEqual([undefined, []]);
    expect([r.texts.length, r.lost, r.leaked, r.k, r.m]).toEqual([1, [], [], 2, 2]);
    expect(JSON.stringify(draft)).toBe(before);
  });
  it('Split_SiteTextEqualToSite_StillStripped', () => {
    const r = V.split(S({}), S(TX({ pt: NEW })), [], { 'cta.talk': { pt: NEW } });
    expect(noTx(r.state)).toEqual([undefined, []]);
    expect([r.texts, r.k, r.m]).toEqual([[], 0, 0]);
  });
  it('Split_UnmarkedSiteTextOnly_RuleOrderGoes', () => {
    const pub = S(RULES), r = V.split(pub, draftWith(SWAPPED, TX({ pt: NEW })), off);
    expect([r.k, r.m]).toEqual([1, 2]);
    expect(kinds(V.diff(pub, r.state))).toEqual(['css:change', 'rule-order:change']);
    expect([r.lost, r.leaked]).toEqual([[], []]);
  });
  it('Split_UnmarkedCssWithMarkedSiteText_RuleOrderStays', () => {
    const pub = S(RULES), draft = draftWith(SWAPPED, TX({ pt: NEW })), css0 = V.diff(pub, draft).filter((x) => x.kind === 'css').map((x) => x.rid);
    const r = V.split(pub, draft, css0);
    expect(V.diff(pub, r.state)).toEqual([]);
    expect([r.texts.length, r.lost, r.leaked]).toEqual([1, [], []]);
  });
});

describe('VE.review site-text export, entries and rebase', () => {
  it('List_SiteText_HasKeyLangVal', () => {
    const pub = S({}), r = V.split(pub, S(TX({ pt: NEW })), []);
    const out = V.list(pub, r.state, [...r.rows, ...r.texts], {});
    expect(out.changes).toEqual([{ rid: RID('pt'), kind: 'site-text', op: 'change', scope: 'b', media: '', sel: '#a', label: 'texto do site · cta.talk', prop: 'text', from: 'Vamos falar?', to: NEW, val: NEW, key: 'cta.talk', lang: 'pt' }]);
    expect(V.listed(r.texts)).toBe(true);
  });
  it('List_SiteTextWithoutKey_LabelUsesSelector', () => {
    const d = S({ tx: { '@#a': { s: '#a', v: { pt: NEW } } } });
    expect(V.list(null, d, V.diff(null, d), {}).changes).toMatchObject([{ label: 'texto do site · #a', key: null, lang: 'pt' }]);
  });
  it('Entries_SiteText_OnePerLang', () => {
    expect([...V.entries(TX({ pt: NEW, en: 'Talk' }))]).toEqual([[RID('pt'), NEW], [RID('en'), 'Talk']]);
  });
  it('Entries_SiteTextEid_EqualsDiffRid', () => {
    const d = S(TX({ pt: NEW, en: 'Talk' }));
    expect([...V.entries(d).keys()]).toEqual(V.diff(null, d).map((r) => r.rid));
  });
  it('Drop_LastLang_RemovesEntry', () => {
    const d = S(TX({ pt: NEW, en: 'Talk' })), before = JSON.stringify(d);
    const one = V.drop(d, [RID('pt')]);
    expect(one.tx).toEqual({ 'cta.talk': { s: '#a', v: { en: 'Talk' } } });
    expect(noTx(one)[1]).toEqual([]);
    const none = V.drop(d, [RID('pt'), RID('en')]);
    expect('tx' in none).toBe(false);
    expect(noTx(none)).toEqual([undefined, []]);
    expect(JSON.stringify(d)).toBe(before);
  });
  it('Rebase_DraftTx_NeverGoneOrClash', () => {
    const { gone, clash } = V.rebase(S(css(RED)), S({}), draftWith(css(RED), TX({ pt: NEW })));
    expect([gone.filter((x) => x.includes('site-text')), clash.filter((x) => x.includes('site-text'))]).toEqual([[], []]);
    const empty = V.rebase(S({}), S({}), S(TX({ pt: NEW })));
    expect([empty.gone, empty.clash]).toEqual([[], []]);
  });
});
