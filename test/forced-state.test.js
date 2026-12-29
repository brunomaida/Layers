import { describe, it, expect } from 'vitest';
import { core } from './setup.js';

const forced = (name, raw = name) => `:is(:${raw}, [data-layers-force~="${name}"])`;
const H = forced('hover');
const css = (s, o) => core.scopeAst(s + '{top:0}', undefined, o).css.replace('{top:0}', '');

describe('ForcedState', () => {
  it.each([
    ['.b:hover', `.b${H}`],
    ['.b:HOVER::before', `.b${forced('hover', 'HOVER')}::before`],
    ['.a:hover > .b', `.a${H} > .b`],
    ['.b:not(:hover)', `.b:not(${H})`],
    ['.p:has(.c:hover) .b', `.p:has(.c${H}) .b`],
    [':root:hover .b', `:host(${H}) .b`],
    ['body:hover', `.__layers-root${H}`],
    [':hover', H],
    ['.a:active:focus', `.a${forced('active')}${forced('focus')}`],
    ['.a:focus-visible, .b:focus-within', `.a${forced('focus-visible')}, .b${forced('focus-within')}`],
    ['.a::before .b:hover', `.a::before .b${H}`],
    [':root:not(:hover)', `:host(:not(${H}))`],
  ])('scopeAst_Estado_%s_GanhaAMarca', (a, b) => expect(css(a)).toBe(b));

  it.each(['.x, .a::before:hover', '.x, .a:first-line:hover', '.a:hover(x)', '.a::-webkit-scrollbar-thumb:hover', '.a::-webkit-scrollbar-thumb:not(:hover)', '[title=":hover"]', '.hover'])(
    'scopeAst_%s_NaoMuda', (s) => expect(css(s)).toBe(s));

  it.each([
    [['hover'], { self: ['hover'], up: ['hover'] }],
    [['focus'], { self: ['focus', 'focus-visible', 'focus-within'], up: ['focus-within'] }],
    [['active'], { self: ['hover', 'active'], up: ['hover', 'active'] }],
    [[], { self: [], up: [] }],
  ])('forceMarks_%s', (a, b) => expect(core.forceMarks(a)).toEqual(b));

  const HOVER_FOCUS = { self: ['hover', 'focus', 'focus-visible', 'focus-within'], up: ['hover', 'focus-within'] };
  it.each([
    [['hover', 'active'], { self: ['hover', 'active'], up: ['hover', 'active'] }],
    [['focus', 'hover'], HOVER_FOCUS],
    [['hover', 'focus'], HOVER_FOCUS],
  ])('forceMarks_Somados_%s', (a, b) => expect(core.forceMarks(a)).toEqual(b));

  it('FORCE_NAMES_Exportados_SaoOsCinco', () => {
    expect(core.FORCE_NAMES).toEqual(['hover', 'active', 'focus', 'focus-visible', 'focus-within']);
  });

  it('scopeAst_TextoEComentario_NaoMudam', () => {
    const src = '.a{content:":hover"} /* a:hover */';
    expect(core.scopeAst(src).css).toBe(src);
  });

  it('parseSheet_Estado_SoOMatchMuda', () => {
    const [r] = core.parseSheet('a.css', '.b:hover{top:0}');
    expect([r.selector, r.full, r.match]).toEqual(['.b:hover', '.b:hover', `.b${H}`]);
    expect(r.spec).toEqual(core.parseSheet('a.css', '.b.c{top:0}')[0].spec);
  });

  it('buildOrigin_PseudoSozinho_FicaNoBaldeGeral', () => {
    expect(core.buildOrigin([{ file: 'a.css', text: ':hover{top:0}', whole: true }]).buckets['*']).toHaveLength(1);
  });

  it.each([
    ['.b:hover{top:0}', 1], ['.x{&:hover{top:0}}', 2], ['.x:hover{& .y{top:0}}', 2],
    ['.a>.b:hover{top:0}', 1], ['.a/*c*/:hover{top:0}', 1], ['.x{&>.y:hover{top:0}}', 2],
  ])('buildOrigin_SoAMarca_%s_SemSegundoParse', (src, rules) => {
    const real = globalThis.csstree;
    const parsed = [];
    globalThis.csstree = { ...real, parse: (text, o) => { if (o && o.context === 'selector') parsed.push(text); return real.parse(text, o); } };
    try {
      core.parseSheet('a.css', src);
      const read = parsed.length;
      parsed.length = 0;
      core.buildOrigin([{ file: 'a.css', text: src, whole: true }]);
      // one parse per nested rule whose resolved selector has no author nodes, none for the mark
      expect(parsed.length - read).toBe(rules - 1);
    } finally { globalThis.csstree = real; }
  });

  it.each([
    ['.x{&:hover{top:0}}', 1], ['.x{& .y:hover{top:0}}', 1], ['.x{&:hover, .z:hover{top:0}}', 2],
    ['.x{.y:hover{top:0}}', 0], ['.x{body &:hover{top:0}}', 0], ['.x{.y{&:hover{top:0}}}', 0], ['.x{.z:hover, &:hover{top:0}}', 0],
    ['.x{/* c */ &:hover{top:0}}', 1], ['.x{&:focus, /* c */ &:hover{top:0}}', 2],
    ['.x{@media screen{&:hover{top:0}}}', 1], ['@media screen{.x{&:hover{top:0}}}', 1],
  ])('scopeAst_Aninhada_%s_MostradoEMatchJuntos', (src, n) => {
    expect(core.scopeAst(src).css.split('data-layers-force').length - 1).toBe(n);
    expect(core.parseSheet('a.css', src).filter((r) => r.match.includes('data-layers-force'))).toHaveLength(n);
  });
});

// Across layouts one declaration of a file is one change, with a state or without.
describe('mergeLayoutChanges_ComEstado', () => {
  const change = (ord, to, extra) => ({ src: 'a.css|.c|' + (ord + 1), ord, prop: 'color', to, key: 'k', ...extra });
  const merge = (cfgOrd) => core.mergeLayoutChanges({ main: [change(0, 'red', { states: ['hover'] })], cfg: [change(cfgOrd, 'blue')] }, 'main', ['main', 'cfg'], () => '.c');

  it('MergeLayoutChanges_EstadoENormalNaMesmaDeclaracao_GeraConflito', () => {
    const out = merge(0);
    expect(out.changes).toHaveLength(1);
    expect(out.conflicts).toHaveLength(1);
  });

  it('MergeLayoutChanges_EstadoENormalEmBlocosDiferentes_SaemAsDuas', () => {
    const out = merge(1);
    expect(out.changes.map((c) => c.states || null)).toEqual([null, ['hover']]);
    expect(out.conflicts).toHaveLength(0);
  });
});

// A change saved with the session: `states` is absent, or the state names it depends on in the order the app writes them.
describe('validPendingChange_ComEstado', () => {
  const change = (extra) => ({ key: 'k', id: '0', ids: ['0'], prop: 'color', to: 'red', src: 'a.css|.c:hover|1', ord: 0, fromInline: { 0: '' }, ...extra });

  it.each([[undefined], [['hover']], [['focus']], [['active']], [['hover', 'focus']], [['hover', 'active']], [['hover', 'focus', 'active']]])(
    'ValidPendingChange_Estados_%j_Aceita', (states) => expect(core.validPendingChange(change(states && { states }))).toBe(true));

  it.each([[[]], ['hover'], [['checked']], [['active', 'hover']], [['hover', 'hover']], [null], [[1]], [{ 0: 'hover', length: 1 }]])(
    'ValidPendingChange_Estados_%j_Recusa', (states) => expect(core.validPendingChange(change({ states }))).toBe(false));
});
