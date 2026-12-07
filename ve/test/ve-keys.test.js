import { describe, it, expect, beforeAll } from 'vitest';

let K;
beforeAll(async () => {
  await import('../ve-runtime.js'); await import('../ve-editor.js');
  K = globalThis.VE.keys;
});

const ev = (key, mods) => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });
const ctx = (...flags) => Object.fromEntries(flags.map((f) => [f, true]));
const id = (e, c) => K.resolve(e, c)?.id ?? null;
const CTRL = { ctrlKey: true }, META = { metaKey: true }, ALT = { altKey: true }, SHIFT = { shiftKey: true };

describe('VE.keys.resolve', () => {
  it('resolve_EscStack_X3First', () => {
    const esc = ev('Escape');
    expect(id(esc, ctx('x3', 'rvAsk', 'confirm', 'sel'))).toBe('x3Close');
    expect(id(esc, ctx('rvAsk', 'confirm', 'sel'))).toBe('reviewNo');
    expect(id(esc, ctx('confirm', 'sel'))).toBe('removeNo');
    expect(id(esc, ctx('sel'))).toBe('deselect');
  });
  it('resolve_Guards_AskBeforeTyping', () => {
    expect(id(ev('Escape'), ctx('asking', 'typing'))).toBe('askCancel');
    expect(id(ev('Delete'), ctx('typing', 'sel'))).toBeNull();
    expect(id(ev('Delete'), ctx('menu', 'sel'))).toBeNull();
  });
  it('resolve_Drag_OnlyEsc', () => {
    expect(id(ev('Escape'), ctx('drag'))).toBe('dragCancel');
    expect(id(ev('Delete'), ctx('drag', 'sel'))).toBeNull();
    expect(id(ev('PageDown'), ctx('drag'))).toBeNull();
  });
  it('resolve_AltArrowIn3d_Orders', () => {
    expect(id(ev('ArrowUp', ALT), ctx('x3', 'sel'))).toBe('orderUp');
    expect(id(ev('ArrowRight', ALT), ctx('x3', 'sel'))).toBe('orderDown');
  });
  it('resolve_ArrowIn3dFromPanel_Nudges', () => {
    expect(id(ev('ArrowUp'), ctx('x3', 'inOwn', 'sel'))).toBe('nudge');
    expect(id(ev('ArrowUp'), ctx('x3', 'inOwn', 'noNudge', 'sel'))).toBeNull();
    expect(id(ev('ArrowUp'), ctx('x3', 'sel'))).toBe('x3Turn');
  });
  it('resolve_CtrlVNothingCopied_Null', () => {
    expect(id(ev('v', CTRL), ctx('sel'))).toBeNull();
    expect(id(ev('v', CTRL), ctx('sel', 'clip'))).toBe('paste');
    expect(id(ev('v', META), ctx('sel', 'clip'))).toBe('paste');
  });
  it('resolve_ModifiedEnterTab_Null', () => {
    for (const e of [ev('Enter', CTRL), ev('Enter', ALT), ev('Enter', { ...CTRL, ...SHIFT }), ev('Tab', CTRL)]) expect(id(e, ctx('sel'))).toBeNull();
  });
  it('resolve_KeptQuirks_SameAsBefore', () => {
    const cs = { ...CTRL, ...SHIFT };
    expect(['D', 'C', 'X'].map((k) => id(ev(k, cs), ctx('sel')))).toEqual(['dup', 'copy', 'cut']);
    expect(id(ev('Delete', CTRL), ctx('sel'))).toBe('remove');
    expect(id(ev('Backspace', ALT), ctx('sel'))).toBe('remove');
    expect(id(ev('Escape', SHIFT), ctx('sel'))).toBe('deselect');
    expect(id(ev('ArrowUp', { ...CTRL, ...ALT }), ctx('sel'))).toBe('orderUp');
    expect(id(ev('V', cs), ctx('sel', 'clip'))).toBe('paste');
    expect(id(ev('z', { ...CTRL, ...ALT }), ctx())).toBe('undo');
    expect(id(ev('y', { ...CTRL, ...ALT }), ctx())).toBe('redo');
    expect(id(ev('L', SHIFT), ctx())).toBeNull();
    expect(id(ev('L', SHIFT), ctx('x3'))).toBe('x3Close');
  });
  it('resolve_NoKey_Null', () => {
    const all = ctx('asking', 'typing', 'menu', 'drag', 'x3', 'inOwn', 'noNudge', 'sel', 'clip', 'rvAsk', 'confirm');
    for (const c of [ctx(), ctx('drag'), ctx('x3', 'sel', 'clip'), all]) expect(id(ev(undefined), c)).toBeNull();
  });
  it('resolve_PlainLIn3d_Closes', () => {
    expect(id(ev('l'), ctx('x3'))).toBe('x3Close');
  });
  it('resolve_CtrlShiftZ_Redo', () => {
    expect(id(ev('Z', { ...CTRL, ...SHIFT }), ctx())).toBe('redo');
  });
  it('resolve_WalkKeysFromPanel_Null', () => {
    expect(id(ev('Enter'), ctx('inOwn', 'sel'))).toBeNull();
    expect(id(ev('Tab'), ctx('inOwn', 'sel'))).toBeNull();
  });
  it('resolve_ExtraModifier_Null', () => {
    expect(id(ev('d', { ...CTRL, ...ALT }), ctx('sel'))).toBeNull();
    expect(id(ev('ArrowUp', CTRL), ctx('sel'))).toBeNull();
    expect(id(ev('/', CTRL), ctx())).toBeNull();
  });
  it('resolve_AltArrowLeft_OrderUp', () => {
    expect(id(ev('ArrowLeft', ALT), ctx('sel'))).toBe('orderUp');
  });
  it('resolve_ArrowsIn3dAndNudge_CarryArg', () => {
    const args = (c) => ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].map((k) => K.resolve(ev(k), c).arg);
    expect(args(ctx('x3'))).toEqual([[0, -8], [0, 8], [8, 0], [-8, 0]]);
    expect(args(ctx('sel'))).toEqual([[-1, 0], [1, 0], [0, -1], [0, 1]]);
  });
});

describe('VE.keys.hint', () => {
  const NAMES = { Esc: 'Escape', '↑': 'ArrowUp', '↓': 'ArrowDown' };
  const parse = (hint) => {
    const parts = hint.split('+'), key = parts.pop();
    return ev(NAMES[key] ?? key, { ctrlKey: parts.includes('Ctrl'), altKey: parts.includes('Alt'), shiftKey: parts.includes('Shift') });
  };
  it('hint_OnePerId_ResolvesToItself', () => {
    const hinted = K.BIND.filter((b) => b.hint);
    expect(hinted.length).toBeGreaterThan(0);
    expect(new Set(hinted.map((b) => b.id)).size).toBe(hinted.length);
    for (const b of hinted) expect(id(parse(b.hint), ctx(...(b.need ?? [])))).toBe(b.id);
  });
  it('hint_Values_AsShownToday', () => {
    expect(['redo', 'undo', 'remove', 'orderUp', 'x3Close'].map((i) => K.hint(i))).toEqual(['Ctrl+Y', 'Ctrl+Z', 'Delete', 'Alt+↑', 'Esc']);
  });
});
