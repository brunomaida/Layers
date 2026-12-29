import { describe, it, expect } from 'vitest';
import { core } from './setup.js';

describe('UiMode', () => {
  it.each([['?ui=mesa', 'mesa'], ['?layers=a/&ui=mesa', 'mesa'], ['?ui=mesa&embed=atlas', 'mesa'], ['?ui=mesa&ui=x', 'mesa'],
    ['', 'atual'], ['?ui=Mesa', 'atual'], ['?ui=', 'atual'], ['?ui=x&ui=mesa', 'atual'], [undefined, 'atual']])(
    'uiMode_%s_%s', (a, b) => expect(core.uiMode(a)).toBe(b));
});

describe('MesaPrefs', () => {
  it.each([[undefined], [null], [[]], ['x'], [{ theme: 'toString', sel: 'constructor' }], [{ follow: 'sim', size: NaN, left: '300', leftOpen: 1, camX: Infinity }],
    [{ light: 'Grafite', dark: 'Papel' }], [{ theme: ['Linho'], sel: ['Azul'], light: [['Papel']] }]])('mesaPrefs_Invalido_DevolveOPadrao_%j', (raw) => expect(core.mesaPrefs(raw)).toEqual(core.MESA_DEFAULTS));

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

  it('mesaPrefs_AlemDaOutraPonta_Limita', () => expect(core.mesaPrefs({ size: 0, left: 9999, right: 1, persp: 1e9, depth: 999, camX: 1e9, camY: -1 }))
    .toMatchObject({ size: 0.8, left: 520, right: 260, persp: 20000, depth: 100, camX: 4000, camY: 4 }));

  it('mesaPrefs_DaFatiaA_SegueOSistema', () => expect(core.mesaPrefs({ theme: 'Mesa de luz' }).follow).toBe(true));
});

describe('MesaTheme', () => {
  const names = Object.keys(core.MESA_THEMES), sels = Object.keys(core.MESA_SELS);
  it.each(names.flatMap((t) => sels.map((s) => [t, s])))('mesaVars_%s_%s_TextoCom4e5', (theme, sel) => {
    const v = core.mesaVars(core.mesaPrefs({ theme, follow: false, sel }), false);
    const pairs = [['fg0', 'bg0'], ['fg0', 'bg1'], ['fg0', 'bg2'], ['fg3', 'bg1'], ['fg3', 'bg2'], ['sel', 'bg1'], ['sel', 'bg2'], ['onSel', 'sel'], ['bg1', 'fg0']];
    expect(pairs.filter(([a, b]) => core.contrast(v[a], v[b]) < 4.5)).toEqual([]);
  });

  it('mesaVars_Padrao_ClaroEEscuro', () => {
    expect(core.mesaVars(core.mesaPrefs({}), false)).toEqual({
      scheme: 'light', bg0: '#D3DCE1', bg1: '#F6F9FA', bg2: '#E4EBEE', fg0: '#13222C', fg1: '#13222C', fg2: '#465864', fg3: '#465864', line1: '#C5D0D6',
      acc: '#C4154A', sel: '#C4154A', selHover: '#C4154A', onSel: '#FFFFFF', hlFg: '#13222C', bg1Rgb: '246,249,250', selRgb: '196,21,74',
      fs: '1', shadow2: 'rgba(19,34,44,.24)', ok: '#2f8f5f', err: '#c24a45', okRgb: '47,143,95', errRgb: '194,74,69'
    });
    expect(core.mesaVars(core.mesaPrefs({}), true)).toEqual({
      scheme: 'dark', bg0: '#16212A', bg1: '#212E37', bg2: '#2E3D47', fg0: '#ECF2F4', fg1: '#ECF2F4', fg2: '#A9B8C0', fg3: '#A9B8C0', line1: '#3C4D58',
      acc: '#FF8CA9', sel: '#FF8CA9', selHover: '#FF8CA9', onSel: '#16212A', hlFg: '#ECF2F4', bg1Rgb: '33,46,55', selRgb: '255,140,169',
      fs: '1', shadow2: 'rgba(0,0,0,.45)', ok: '#26c281', err: '#ef5350', okRgb: '38,194,129', errRgb: '239,83,80'
    });
  });

  it.each([['#000000', '#FFFFFF', 21], ['#777777', '#FFFFFF', 4.48]])('contrast_%s_%s', (a, b, n) => expect(core.contrast(a, b)).toBeCloseTo(n, 2));

  it.each([[{}, false, 'Mesa de luz'], [{}, true, 'Sala escura'], [{ light: 'Papel', dark: 'Grafite' }, true, 'Grafite'],
    [{ follow: false, theme: 'Linho' }, true, 'Linho']])('mesaTheme_%j_%s', (p, d, t) => expect(core.mesaTheme(core.mesaPrefs(p), d)).toBe(t));
});

describe('MesaCols', () => {
  it.each([
    [{}, 1440, { left: 272, right: 296 }], [{ leftOpen: false }, 1440, { left: 46, right: 296 }],
    [{ left: 520, right: 560 }, 1440, { left: 520, right: 560 }], [{ leftOpen: false, rightOpen: false }, 390, { left: 46, right: 46 }],
  ])('mesaCols_%j_%i', (p, vw, out) => expect(core.mesaCols(core.mesaPrefs(p), vw)).toEqual(out));

  it('mesaCols_JanelaEstreita_PalcoFicaCom360', () => {
    const c = core.mesaCols(core.mesaPrefs({ left: 520, right: 560 }), 1024);
    expect(1024 - c.left - c.right).toBeGreaterThanOrEqual(360);
    expect(Math.min(c.left, c.right)).toBeGreaterThanOrEqual(220);
  });

  // shrink the right to 260, then the left to 220, then collapse the right, then the left
  it.each([[840, { left: 220, right: 260 }], [800, { left: 220, right: 46 }], [500, { left: 46, right: 46 }]])(
    'mesaCols_SemLugar_NaOrdem_%i', (vw, out) => expect(core.mesaCols(core.mesaPrefs({}), vw)).toEqual(out));
});

describe('MesaCamera', () => {
  it.each([[0, { flat: true, spacing: 2 }], [1, { flat: false, spacing: 2 }], [62, { flat: false, spacing: 124 }], [100, { flat: false, spacing: 200 }]])(
    'planeDepth_%i', (v, out) => expect(core.planeDepth(v)).toEqual(out));
  it.each([[0, 20000], [100, 900]])('perspOf_%i', (v, px) => expect(core.perspOf(v)).toBe(px));
  it('perspAt_IdaEVolta', () => { for (let v = 0; v <= 100; v++) expect(core.perspAt(core.perspOf(v))).toBe(v); });
});
