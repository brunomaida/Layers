import { describe, it, expect } from 'vitest';
import { core } from './setup.js';

describe('UiMode', () => {
  it.each([['?ui=mesa', 'mesa'], ['?layers=a/&ui=mesa', 'mesa'], ['?ui=mesa&embed=atlas', 'mesa'], ['?ui=mesa&ui=x', 'mesa'],
    ['', 'atual'], ['?ui=Mesa', 'atual'], ['?ui=', 'atual'], ['?ui=x&ui=mesa', 'atual'], [undefined, 'atual']])(
    'uiMode_%s_%s', (a, b) => expect(core.uiMode(a)).toBe(b));
});

describe('MesaPrefs', () => {
  it.each([[undefined], [null], [[]], ['x'], [{ theme: 'toString', sel: 'constructor' }], [{ follow: 'sim', size: NaN, left: '300', leftOpen: 1, camX: Infinity }],
    [{ light: 'Grafite', dark: 'Papel' }]])('mesaPrefs_Invalido_DevolveOPadrao', (raw) => expect(core.mesaPrefs(raw)).toEqual(core.MESA_DEFAULTS));

  it('mesaPrefs_Padrao_DevolveObjetoNovo', () => {
    const a = core.mesaPrefs({ theme: 'Mesa de luz' });
    expect(a).not.toBe(core.MESA_DEFAULTS);
    expect(core.mesaPrefs(a)).not.toBe(a);
    expect(core.MESA_DEFAULTS).toEqual({ theme: 'Mesa de luz', follow: true, light: 'Mesa de luz', dark: 'Sala escura', sel: 'Magenta', size: 1,
      left: 272, right: 296, leftOpen: true, rightOpen: true, persp: 4200, depth: 62, camOpen: false, camX: 14, camY: 16 });
    expect([core.MESA_DEFAULTS, core.MESA_THEMES, core.MESA_SELS].every(Object.isFrozen)).toBe(true);
  });

  it('mesaPrefs_ForaDaFaixa_Limita', () => expect(core.mesaPrefs({ size: 9, left: 1, right: 9999, persp: 1, depth: 0, camX: -5 }))
    .toMatchObject({ size: 1.3, left: 220, right: 560, persp: 900, depth: 1, camX: 4 }));

  it('mesaPrefs_DaFatiaA_SegueOSistema', () => expect(core.mesaPrefs({ theme: 'Mesa de luz' }).follow).toBe(true));
});

describe('MesaTheme', () => {
  const names = Object.keys(core.MESA_THEMES), sels = Object.keys(core.MESA_SELS);
  it.each(names.flatMap((t) => sels.map((s) => [t, s])))('mesaVars_%s_%s_TextoCom4e5', (theme, sel) => {
    const v = core.mesaVars(core.mesaPrefs({ theme, follow: false, sel }), false);
    const pairs = [['fg0', 'bg0'], ['fg0', 'bg1'], ['fg0', 'bg2'], ['fg3', 'bg1'], ['fg3', 'bg2'], ['sel', 'bg1'], ['sel', 'bg2'], ['onSel', 'sel'], ['bg1', 'fg0']];
    expect(pairs.filter(([a, b]) => core.contrast(v[a], v[b]) < 4.5)).toEqual([]);
  });

  it.each([['#000000', '#FFFFFF', 21], ['#777777', '#FFFFFF', 4.48]])('contrast_%s_%s', (a, b, n) => expect(core.contrast(a, b)).toBeCloseTo(n, 2));

  it.each([[{}, false, 'Mesa de luz'], [{}, true, 'Sala escura'], [{ light: 'Papel', dark: 'Grafite' }, true, 'Grafite'],
    [{ follow: false, theme: 'Linho' }, true, 'Linho']])('mesaTheme_%j_%s', (p, d, t) => expect(core.mesaTheme(core.mesaPrefs(p), d)).toBe(t));
});
