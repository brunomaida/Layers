import { describe, it, expect, beforeAll } from 'vitest';

let VE, T;
beforeAll(async () => {
  await import('../ve-runtime.js'); await import('../ve-editor.js');
  VE = globalThis.VE; T = VE.texts;
});

const el = (o) => ({ attr: 't', near: null, value: 'Vamos falar?', inList: false, chipCls: false, ...o });
const leaf = (v) => ({ leaf: true, v });
const node = (o) => ({ id: '#a', attr: 't', now: { pt: 'Um' }, fp: { s: 'p', l: 'pt', x: 'Um' }, ...o });
const file = (nodes) => ({ format: 've-texts/1', nodes });

describe('VE.texts.kindOf', () => {
  it('KindOf_Button_Btn', () => { expect(T.kindOf(el({ near: 'btn', chipCls: true }))).toBe('btn'); });
  it('KindOf_Link_Link', () => { expect(T.kindOf(el({ near: 'link', inList: true }))).toBe('link'); });
  it('KindOf_Label_Label', () => { expect(T.kindOf(el({ near: 'label' }))).toBe('label'); });
  it('KindOf_Heading_Head', () => { expect(T.kindOf(el({ near: 'head', value: '01' }))).toBe('head'); });
  it('KindOf_ShortListItem_Chip', () => { expect(T.kindOf(el({ inList: true, value: 'x'.repeat(32) }))).toBe('chip'); });
  it('KindOf_ChipClass_Chip', () => { expect(T.kindOf(el({ chipCls: true, value: 'x'.repeat(80) }))).toBe('chip'); });
  it('KindOf_LongListItem_Text', () => { expect(T.kindOf(el({ inList: true, value: 'x'.repeat(33) }))).toBe('text'); });
  it('KindOf_ArrowsDigits_Sym', () => {
    expect(T.kindOf(el({ value: '→ 1/3' }))).toBe('sym');
    expect(T.kindOf(el({ value: '←→↑↓↗↘↙↖›‹»« 0/9' }))).toBe('sym');
    expect(T.kindOf(el({ value: 'Ver →' }))).toBe('text');
    expect(T.kindOf(el({ value: '' }))).toBe('text');
  });
  it('KindOf_Attribute_Attr', () => { expect(T.kindOf(el({ attr: 'aria-label', near: 'btn', chipCls: true }))).toBe('attr'); });
});

describe('VE.texts.fold', () => {
  it('Collapse_SingleChildChain_OnePath', () => {
    const t = { name: 'header.hero', kids: [{ name: 'div.ctas', kids: [leaf(1), leaf(2)] }] };
    expect(T.fold(t)).toEqual({ name: 'header.hero › div.ctas', kids: [leaf(1), leaf(2)] });
    expect(t.kids[0].name).toBe('div.ctas');
    expect(T.fold({ name: 'a', kids: [t] }).name).toBe('a › header.hero › div.ctas');
  });
  it('Collapse_OwnTextOrLeafChild_Kept', () => {
    const own = { name: 'p', own: true, kids: [{ name: 'b', own: true, kids: [leaf(1)] }] };
    expect(T.fold(own)).toEqual(own);
    expect(T.fold({ name: 'div', kids: [leaf(1)] })).toEqual({ name: 'div', kids: [leaf(1)] });
  });
  it('Collapse_EmptyBranch_Dropped', () => {
    const t = { name: 'main', kids: [{ name: 'div.a', kids: [leaf(1)] }, { name: 'div.b', kids: [{ name: 'i', kids: [] }] }] };
    expect(T.fold(t)).toEqual({ name: 'main › div.a', kids: [leaf(1)] });
    expect(T.fold({ name: 'main', own: true, kids: [{ name: 'div', kids: [] }] })).toBeNull();
  });
});

describe('VE.texts.ids', () => {
  it('Id_WithKey_UsesOccurrence', () => {
    const out = T.ids([{ key: 'cta.talk', sel: '#a' }, { key: null, sel: '#b' }, { key: 'cta.talk', sel: '#c' }]);
    expect(out.map((n) => n.id)).toEqual(['t:cta.talk#1', '#b', 't:cta.talk#2']);
    expect(out.map((n) => n.uses)).toEqual([2, null, 2]);
    expect('stable' in out[0]).toBe(false);
  });
  it('Id_WithoutKey_KeyOfUnstable', () => {
    expect(T.ids([{ sel: '#fin > input' }])).toEqual([{ sel: '#fin > input', id: '#fin > input', uses: null, stable: false }]);
  });
  it('Id_VeId_Wins', () => {
    const out = T.ids([{ veId: 'hero-cta', key: 'cta.talk', sel: '#a' }, { key: 'cta.talk', sel: '#c' }]);
    expect(out.map((n) => n.id)).toEqual(['hero-cta', 't:cta.talk#2']);
    expect(out[0].uses).toBe(2);
    expect('stable' in out[0]).toBe(false);
  });
});

describe('VE.texts.merge', () => {
  it('Merge_EditedNode_KeepsBase', () => {
    const prev = file([node({ base: { pt: 'Um' } })]);
    const [edited] = T.merge(prev, [node({ now: { pt: 'Dois' } })]);
    expect(edited).toMatchObject({ base: { pt: 'Um' }, now: { pt: 'Dois' }, st: 'edited' });
    expect(T.merge(prev, [node()])[0].st).toBe('');
    expect(T.merge(prev, [node({ now: { pt: 'Um\n' } })])[0].st).toBe('edited');
    expect(T.merge(null, [node()])[0]).toMatchObject({ base: { pt: 'Um' }, st: '' });
  });
  it('Merge_MatchByFp_WhenIdChanged', () => {
    const fp = (x) => ({ s: 'p', l: 'pt', x });
    const prev = file([node({ id: '#a', base: { pt: 'A0' }, fp: fp('A') }), node({ id: '#b', base: { pt: 'B0' }, fp: fp('B') })]);
    // '#new' looks like '#a', but '#a' is still there: the id match comes first
    const out = T.merge(prev, [node({ id: '#new', fp: fp('A') }), node({ id: '#a', fp: fp('A') }), node({ id: '#moved', fp: fp('B') })]);
    expect(out.map((n) => [n.id, n.base.pt])).toEqual([['#new', 'Um'], ['#a', 'A0'], ['#moved', 'B0']]);
  });
  it('Merge_SameIdOtherAttr_PairsByAttr', () => {
    const prev = file([node({ base: { pt: 'T0' } }), node({ attr: 'title', base: { pt: 'Dica' }, fp: undefined })]);
    const out = T.merge(prev, [node({ attr: 'title', fp: undefined }), node()]);
    expect(out.map((n) => [n.attr, n.base.pt])).toEqual([['title', 'Dica'], ['t', 'T0']]);
  });
  it('Merge_MissingNode_MarkedStale', () => {
    const gone = node({ id: '#gone', base: { pt: 'X' }, now: { pt: 'Y' }, draft: { pt: 'Z' }, fp: { s: 'h2', l: 'pt', x: 'Y' }, st: 'edited' });
    const out = T.merge(file([gone]), [node()]);
    expect(out.map((n) => n.id)).toEqual(['#a', '#gone']);
    expect(out[1]).toEqual({ ...gone, st: 'stale' });
  });
  it('Merge_WrongFormat_Throws', () => {
    for (const prev of [{ format: 've-changes/1', nodes: [] }, { format: 've-texts/1' }, 'x']) {
      expect(() => T.merge(prev, [])).toThrow('prev não é ve-texts/1');
    }
  });
});

describe('VE.texts.merge hardening', () => {
  it('Merge_EmptyFpX_NotPairedByFp', () => {
    const fp = { s: 'input', l: 'pt', x: '' };
    const out = T.merge(file([node({ id: '#old', base: { pt: 'A0' }, fp })]), [node({ id: '#new', fp })]);
    expect(out.map((n) => [n.id, n.base.pt, n.st])).toEqual([['#new', 'Um', ''], ['#old', 'A0', 'stale']]);
  });
  it('Merge_PrevDraft_KeptWhenNewHasNone', () => {
    const prev = file([node({ base: { pt: 'Um' }, draft: { pt: 'Meu' } })]);
    expect(T.merge(prev, [node()])[0].draft).toEqual({ pt: 'Meu' });
    expect(T.merge(prev, [node({ draft: { pt: 'Outro' } })])[0].draft).toEqual({ pt: 'Outro' });
    expect('draft' in T.merge(file([node({ base: { pt: 'Um' } })]), [node()])[0]).toBe(false);
  });
  it('Merge_MalformedPrevNode_Throws', () => {
    const bad = [null, { base: {} }, { id: 7, base: {} }, { id: '#a' }, { id: '#a', base: null }, { id: '#a', base: 'x' }, { id: '#a', base: [] }];
    for (const p of bad) expect(() => T.merge(file([p]), [node()])).toThrow('prev não é ve-texts/1');
  });
});

describe('VE.texts.norm', () => {
  it('Norm_Spaces_MatchesHostSet', () => {
    expect(T.norm(' a \n  b ')).toBe('a b');
    expect(T.norm).toBe(VE.review.normText);
  });
});
