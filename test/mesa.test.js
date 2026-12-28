import { describe, it, expect } from 'vitest';
import { core } from './setup.js';

describe('UiMode', () => {
  it.each([['?ui=mesa', 'mesa'], ['?layers=a/&ui=mesa', 'mesa'], ['?ui=mesa&embed=atlas', 'mesa'], ['?ui=mesa&ui=x', 'mesa'],
    ['', 'atual'], ['?ui=Mesa', 'atual'], ['?ui=', 'atual'], ['?ui=x&ui=mesa', 'atual'], [undefined, 'atual']])(
    'uiMode_%s_%s', (a, b) => expect(core.uiMode(a)).toBe(b));
});

describe('MesaPrefs', () => {
  it.each([[undefined], [null], [[]], ['x'], [{}], [{ theme: 'toString' }], [{ theme: 3, extra: 1 }]])(
    'mesaPrefs_Invalido_DevolveOPadrao', (raw) => expect(core.mesaPrefs(raw)).toEqual({ theme: 'Mesa de luz' }));

  it('mesaPrefs_Padrao_DevolveObjetoNovo', () => {
    const a = core.mesaPrefs({ theme: 'Mesa de luz' });
    expect(a).not.toBe(core.MESA_DEFAULTS);
    expect(core.mesaPrefs(a)).not.toBe(a);
    expect(core.MESA_DEFAULTS).toEqual({ theme: 'Mesa de luz' });
    expect(Object.isFrozen(core.MESA_DEFAULTS) && Object.isFrozen(core.MESA_THEMES)).toBe(true);
    expect(core.MESA_THEMES).toEqual(['Mesa de luz']);
  });
});
