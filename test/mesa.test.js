import { describe, it, expect } from 'vitest';
import { core } from './setup.js';

describe('UiMode', () => {
  it.each([['?ui=mesa', 'mesa'], ['?layers=a/&ui=mesa', 'mesa'], ['?ui=mesa&embed=atlas', 'mesa'], ['?ui=mesa&ui=x', 'mesa'],
    ['', 'atual'], ['?ui=Mesa', 'atual'], ['?ui=', 'atual'], ['?ui=x&ui=mesa', 'atual'], [undefined, 'atual']])(
    'uiMode_%s_%s', (a, b) => expect(core.uiMode(a)).toBe(b));
});

describe('MesaPrefs', () => {
  it.each([[undefined], [null], [[]], ['x'], [{ theme: 'toString', sel: 'constructor' }], [{ follow: 'sim', size: NaN, left: '300', leftOpen: 1, camX: Infinity }],
    [{ light: 'Grafite', dark: 'Papel' }], [{ theme: ['Linho'], sel: ['Azul'], light: [['Papel']] }],
    [{ ramp: 'toString' }], [{ list: 'constructor' }], [{ ramp: 'Mesa de luz', list: 'Papel' }]])('mesaPrefs_Invalido_DevolveOPadrao_%j', (raw) => expect(core.mesaPrefs(raw)).toEqual(core.MESA_DEFAULTS));

  it('mesaPrefs_Padrao_DevolveObjetoNovo', () => {
    const a = core.mesaPrefs({ theme: 'Mesa de luz' });
    expect(a).not.toBe(core.MESA_DEFAULTS);
    expect(core.mesaPrefs(a)).not.toBe(a);
    expect(core.MESA_DEFAULTS).toEqual({ theme: 'Mesa de luz', follow: true, light: 'Mesa de luz', dark: 'Sala escura', sel: 'Magenta', size: 1,
      left: 272, right: 296, leftOpen: true, rightOpen: true, persp: 4200, depth: 62, camOpen: false, camX: 14, camY: 16,
      ramp: 'Espectro', list: 'niveis', onlyHits: true, hl: 0, others: 13, bones: 82, boneNames: true, boneFree: true, boneGroups: false });
    expect([core.MESA_DEFAULTS, core.MESA_THEMES, core.MESA_SELS].every(Object.isFrozen)).toBe(true);
  });

  it('mesaPrefs_ForaDaFaixa_Limita', () => expect(core.mesaPrefs({ size: 9, left: 1, right: 9999, persp: 1, depth: 0, camX: -5, hl: -1, others: 0, bones: -1 }))
    .toMatchObject({ size: 1.3, left: 220, right: 560, persp: 900, depth: 1, camX: 4, hl: 0, others: 2, bones: 0 }));

  it('mesaPrefs_AlemDaOutraPonta_Limita', () => expect(core.mesaPrefs({ size: 0, left: 9999, right: 1, persp: 1e9, depth: 999, camX: 1e9, camY: -1, hl: 999, others: 999, bones: 999 }))
    .toMatchObject({ size: 0.8, left: 520, right: 260, persp: 20000, depth: 100, camX: 4000, camY: 4, hl: 100, others: 100, bones: 100 }));

  it('mesaPrefs_Valido_Mantem', () => {
    const kept = { ramp: 'Azul', list: 'regras', onlyHits: false, hl: 40, others: 50, bones: 10, boneNames: false, boneFree: false, boneGroups: true };
    expect(core.mesaPrefs(kept)).toMatchObject(kept);
  });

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

describe('MesaRamps', () => {
  it.each(Object.keys(core.LAYER_RAMPS).flatMap((r) => [7, 10, 15].map((max) => [r, max])))('rampColor_%s_Max%i_TextoCom4e5', (ramp, max) => {
    for (let d = 0; d <= max; d++) {
      const c = core.rampColor(ramp, d, max);
      expect(c).toMatch(/^#[0-9A-F]{6}$/);
      expect(core.contrast(c, core.inkOn(c))).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('rampColor_Meio_Interpola', () => expect(core.rampColor('Espectro', 1, 14)).toBe('#2B4490'));
  it('rampColor_Pontas_NoPrimeiroENoUltimo', () => {
    expect([core.rampColor('Espectro', 0, 10), core.rampColor('Espectro', 10, 10)]).toEqual(['#2A3580', '#ECB430']);
    expect(core.rampColor('Alternada', 8, 10)).toBe('#2A3580');
  });
});

describe('MesaValues', () => {
  it.each([
    ['#7380ec', { kind: 'color', css: '#7380ec' }], ['rgb(1, 2, 3)', { kind: 'color', css: 'rgb(1, 2, 3)' }],
    ['2rem', { kind: 'len', n: 2, unit: 'rem' }], ['-0.5EM', { kind: 'len', n: -0.5, unit: 'em' }],
    ['rgba(1, 2, 3, 0.5)', { kind: 'color', css: 'rgba(1, 2, 3, 0.5)' }], ['hsl(0 50% 50%)', { kind: 'color', css: 'hsl(0 50% 50%)' }],
    ['oklch(0.7 0.1 200)', { kind: 'color', css: 'oklch(0.7 0.1 200)' }], ['  2px  ', { kind: 'len', n: 2, unit: 'px' }],
    ['12', null], ['0px', null], ['red', null], ['#73', null], ['rgb(1,', null], ['main', null],
  ])('valueQuery_%s', (text, expected) => { expect(core.valueQuery(text)).toEqual(expected); });
  const probe = (o) => ({ computed: {}, written: () => null, hasText: false, rootPx: 13, rgba: (css) => (css.match(/[\d.]+/g) || []).map(Number), ...o });
  it('valueProps_RemCalculado_PelaRaizDoApp', () => {
    const p = probe({ computed: { 'border-top-left-radius': '26px', width: '26px' } });
    expect(core.valueProps(core.valueQuery('2rem'), p)).toEqual(['border-top-left-radius']);
  });
  it('valueProps_Escrito_AchaLargura', () => {
    const p = probe({ computed: { width: '26px' }, written: (k) => (k === 'width' ? '2.0rem' : null) });
    expect(core.valueProps(core.valueQuery('2rem'), p)).toEqual(['width']);
  });
  it('valueProps_Herdada_SoComTexto', () => {
    const computed = { 'font-size': '26px' };
    expect(core.valueProps(core.valueQuery('26px'), probe({ computed }))).toEqual([]);
    expect(core.valueProps(core.valueQuery('26px'), probe({ computed, hasText: true }))).toEqual(['font-size']);
  });
  // rgba() here reads the numbers as written, so the query and the computed value compare channel by channel
  const RED = 'rgba(10, 20, 30, 255)';
  it.each([
    ['CorDentroDe1_Casa', RED, { computed: { 'background-color': 'rgba(11, 19, 31, 254)' } }, ['background-color']],
    ['CorCom2DeDiferenca_NaoCasa', RED, { computed: { 'background-color': 'rgba(12, 20, 30, 255)' } }, []],
    ['AlfaZero_NuncaCasa', 'rgba(0, 0, 0, 0)', { computed: { 'background-color': 'rgba(0, 0, 0, 0)' } }, []],
    ['BordaSemLargura_NaoCasa', RED, { computed: { 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-color': RED, 'border-top-width': '0px' } }, []],
    ['BordaCom1px_Casa', RED, { computed: { 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-color': RED, 'border-top-width': '1px' } }, ['border-top-color']],
    ['Px_AchaLarguraEAltura', '26px', { computed: { width: '26px', height: '26px' } }, ['width', 'height']],
    ['Em_SoOEscrito', '2em', { computed: { 'padding-top': '26px', 'padding-left': '2em' }, written: (k) => (k === 'margin-top' ? '2em' : null) }, ['margin-top']],
    ['Porcento_SoOEscrito', '50%', { computed: { 'padding-top': '50%', width: '50px' }, written: (k) => (k === 'width' ? '50%' : null) }, ['width']],
    ['EscritoEmOutraUnidade_NaoCasa', '2rem', { written: (k) => (k === 'width' ? '2em' : null) }, []],
  ])('valueProps_%s', (_, text, o, expected) => { expect(core.valueProps(core.valueQuery(text), probe(o))).toEqual(expected); });
  it.each([
    [['padding-left'], 'padding-left'], [['border-top-left-radius'], 'border-radius'], [['border-top-color'], 'border-color'], [['row-gap'], 'gap'],
  ])('valueLabel_%j_%s', (props, name) => { expect(core.valueLabel(props, '2px')).toBe(`${name}: 2px`); });
  it('valueLabel_QuatroLados_ViraUmNome', () => {
    expect(core.valueLabel(['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap'], '2rem')).toBe('padding: 2rem e mais 1');
  });
});

describe('MesaRoles', () => {
  const box = (o) => ({ role: '', label: '', tag: 'div', name: 'div', text: '', w: 10, h: 10, painted: false, kids: [], ...o });
  it.each([
    [{ role: 'button', tag: 'div' }, 'botão'], [{ label: 'Fechar' }, 'Fechar'], [{ tag: 'nav' }, 'navegação'],
    [{ kids: [box({}), box({}), box({})] }, 'lista de 3'], [{ text: 'oi' }, 'texto'], [{ name: '.eg' }, '.eg'],
    [{ kids: [box({}), box({ tag: 'p' })] }, 'grupo de 2'], [{ kids: [box({ tag: 'img' })] }, 'envolve imagem'],
    [{ role: 'tab', label: 'Aba' }, 'Aba'], [{ role: 'tab' }, 'tab'], [{ label: 'abcdefghijklmnopqrstuvwxyz1234' }, 'abcdefghijklmnopqrstuvwx'],
    [{ tag: 'li', role: 'presentation' }, 'item'], [{ tag: 'li', role: 'none' }, 'item'], [{ tag: 'nav', label: '   ' }, 'navegação'],
    [{ h: 1 }, 'linha'], [{ painted: true }, 'forma'], [{}, 'caixa'],
  ])('roleOf_%o_%s', (o, expected) => { expect(core.roleOf(box(o))).toBe(expected); });
});
