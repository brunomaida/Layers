import { describe, it, expect, beforeAll } from 'vitest';

let mark;
beforeAll(async () => {
  await import('../ve-runtime.js'); await import('../ve-editor.js');
  mark = globalThis.VE.mark;
});

const on = (v, phrase) => { const a = v.indexOf(phrase); return mark(v, a, a + phrase.length); };
const add = (value, start, end) => ({ op: 'add', value, start, end });
const rem = (value, start, end) => ({ op: 'remove', value, start, end });
const shown = (v) => v.replace(/==([^=\s](?:[^=]*[^=\s])?)==/g, '$1');

describe('VE.mark', () => {
  it('mark_Phrase_Wraps', () => expect(on('a de 6 dias b', 'de 6 dias')).toEqual(add('a ==de 6 dias== b', 4, 13)));
  it('mark_SpacesAtEnds_StayOutside', () => expect(on('a dias b', ' dias ')).toEqual(add('a ==dias== b', 4, 8)));
  it('mark_WholeTextAndNewline_Wraps', () => { expect(mark('ab', 0, 2)).toEqual(add('==ab==', 2, 4)); expect(mark('a\nb', 0, 3)).toEqual(add('==a\nb==', 2, 5)); });
  it('mark_NbspAndTabAtEnds_StayOutside', () => { const nb = String.fromCharCode(160); expect(mark(nb + 'a' + String.fromCharCode(9), 0, 3)).toEqual(add(nb + '==a==' + String.fromCharCode(9), 3, 4)); });
  it('mark_EmojiBefore_IndicesHold', () => expect(on('😀 alvo', 'alvo')).toEqual(add('😀 ==alvo==', 5, 9)));
  it('mark_InsideOrOnMarks_Removes', () => {
    for (const p of ['b', '==abc==', '==', 'abc']) expect(on('x ==abc== y', p)).toEqual(rem('x abc y', 2, 5));
  });
  it('mark_TwoMarks_RemovesTheOneSelected', () => expect(mark('==a== ==b==', 2, 3)).toEqual(rem('a ==b==', 0, 1)));
  it('mark_StraySignsAroundMark_RemoveRefused', () => {
    expect(on('if a==b then ==c== d==e', 'c')).toBeNull();
    expect(mark('====a====', 4, 5)).toBeNull();
  });
  it('mark_EmptyCaretOrSpaces_Null',() => { expect(mark('==abc==', 3, 3)).toBeNull(); expect(mark('a   b', 1, 4)).toBeNull(); expect(mark('', 0, 0)).toBeNull(); });
  it('mark_EqualsInsideCrossingOrContaining_Null', () => {
    expect(on('a=b', 'a=b')).toBeNull();
    expect(on('==abc== def', 'c== d')).toBeNull();
    expect(on('x ==abc== y', 'x ==abc== y')).toBeNull();
  });
  it('mark_NextToMarkOrStraySign_Wraps', () => {
    expect(on('==a==b', 'b')).toEqual(add('==a====b==', 7, 8));
    expect(on('a=b', 'b')).toEqual(add('a===b==', 4, 5));
    expect(on('a==b c', 'c')).toEqual(add('a==b ==c==', 7, 8));
  });
  it('mark_AllShortTexts_VisibleTextKeptAndReversible', () => {
    let all = [''], q = [''];
    for (let n = 1; n <= 8; n++) { q = q.flatMap((s) => ['a', ' ', '='].map((c) => s + c)); all.push(...q); }
    const bad = [];
    for (const v of all) for (let a = 0; a <= v.length; a++) for (let b = a; b <= v.length; b++) {
      const r = mark(v, a, b); if (!r) continue;
      const back = mark(r.value, r.start, r.end);
      if (shown(r.value) !== shown(v) || !back || back.op === r.op || back.value !== v) bad.push([v, a, b]);
    }
    expect(bad).toEqual([]);
  });
});
