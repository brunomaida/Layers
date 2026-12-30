import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import { core } from './setup.js';

const fixture = (p) => fs.readFileSync(new URL('../fixtures/' + p, import.meta.url), 'utf8');

describe('SafePath', () => {
  it('DotDot_Rejeita', () => {
    expect(core.safePath('../../evil.css')).toBeNull();
    expect(core.safePath('src/../../evil.css')).toBeNull();
    expect(core.safePath('a/./b.css')).toBeNull();
  });

  it('Absoluto_Rejeita', () => {
    expect(core.safePath('/etc/passwd')).toBeNull();
    expect(core.safePath('C:/Windows/system.ini')).toBeNull();
    expect(core.safePath('C:\\Windows\\system.ini')).toBeNull();
  });

  it('EsquemaUrl_Rejeita', () => {
    expect(core.safePath('http://evil.test/x.css')).toBeNull();
    expect(core.safePath('file:///etc/passwd')).toBeNull();
    expect(core.safePath('javascript:alert(1)')).toBeNull();
  });

  it('Backslash_Normaliza', () => {
    expect(core.safePath('src\\styles\\layout.css')).toBe('src/styles/layout.css');
  });

  it('CaminhoValido_Devolve', () => {
    expect(core.safePath('layers/mock.html')).toBe('layers/mock.html');
    expect(core.safePath('')).toBeNull();
    expect(core.safePath(null)).toBeNull();
  });
});

describe('NormalizePath', () => {
  it('LeadingSlash_DropsIt', () => {
    expect(core.normalizePath('/x')).toBe('x');
    expect(core.normalizePath('//a//b/')).toBe('a/b');
  });

  it('DotSegments_Collapse', () => {
    expect(core.normalizePath('./a/./b')).toBe('a/b');
    expect(core.normalizePath('a/b/../c')).toBe('a/c');
  });

  it('DotDotAboveRoot_CollapsesAndNeverEscapes', () => {
    expect(core.normalizePath('../x')).toBe('x');
    expect(core.normalizePath('a/../../b')).toBe('b');
    expect(core.normalizePath('..')).toBe('');
  });

  it('Backslash_IsNotASeparator', () => {
    expect(core.normalizePath('a\\b/c')).toBe('a\\b/c');
    expect(core.normalizePath('..\\x')).toBe('..\\x');
  });

  it('NullOrEmpty_ReturnsEmpty', () => {
    expect(core.normalizePath(null)).toBe('');
    expect(core.normalizePath('')).toBe('');
  });
});

describe('ParseSheet', () => {
  const css = [
    '/* comentario',
    '   com } chave e varias linhas */',
    '.a { color: red; }',
    '',
    '@media (min-width: 700px) {',
    '  .a { color: blue; }',
    '  .b { margin: 0 }',
    '}',
    '',
    '@layer utilities {',
    '  .c { padding: 1px; }',
    '}',
    '',
    '.d {',
    '  color: green;',
    '  .e { color: teal; }',
    '}'
  ].join('\n');

  it('RegraTopLevel_ArquivoSeletorLinha', () => {
    const r = core.findRule(css, '.a');
    expect(r.line).toBe(3);
    expect(r.media).toBe('');
    expect(r.decls).toEqual(['color']);
  });

  it('ComentarioAntes_NaoDeslocaALinha', () => {
    // o comentario de duas linhas contem '}' — a varredura por contagem de chaves
    // dependia de zerar comentarios antes de contar; o parser nao precisa disso
    expect(core.findRule(css, '.a').line).toBe(3);
  });

  it('DentroDeMedia_RegistraConditionText', () => {
    const rules = core.parseSheet('x.css', css, 0).filter((r) => r.selector === '.b');
    expect(rules).toHaveLength(1);
    expect(rules[0].media).toBe('(min-width: 700px)');
    expect(rules[0].line).toBe(7);
  });

  it('Layer_NaoPerdeARegra', () => {
    const r = core.parseSheet('x.css', css, 0).find((x) => x.selector === '.c');
    expect(r).toBeTruthy();
    expect(r.layer).toBe('utilities');
    expect(r.line).toBe(11);
  });

  it('Nesting_MarcaNested', () => {
    const r = core.parseSheet('x.css', css, 0).find((x) => x.selector === '.e');
    expect(r).toBeTruthy();
    expect(r.nested).toBe(true);
    expect(core.findRule(css, '.d').nested).toBe(false);
  });

  it('LineOffset_SomaNaLinha', () => {
    // bloco <style> dentro de um .html: a linha tem de ser absoluta no arquivo
    expect(core.parseSheet('page.html', css, 40).find((r) => r.selector === '.a').line).toBe(43);
  });

  it('SeletorMantemOEspacamentoDoAutor', () => {
    const r = core.findRule('.x > .y { color: red }', '.x > .y');
    expect(r).toBeTruthy();
    expect(r.selector).toBe('.x > .y');
  });
});

describe('BuildIndex', () => {
  it('Traval_ReproduzOIndiceAnterior', () => {
    const sheets = ['tokens', 'layout', 'components', 'dashboard'].map((n) => ({
      file: 'src/styles/' + n + '.css',
      text: fixture('traval/src/styles/' + n + '.css')
    }));
    const idx = core.buildIndex(sheets);
    // 128 classes era exatamente o que o indice por contagem de chaves produzia
    expect(Object.keys(idx.byClass)).toHaveLength(128);
    expect(idx.byClass['.toolbar']).toMatchObject({ file: 'src/styles/layout.css', selector: '.toolbar', line: 8 });
  });

  it('SeletorSimples_VenceComposto', () => {
    const idx = core.buildIndex([{ file: 'a.css', text: '.k .deep { color: red }\n.k { color: blue }' }]);
    expect(idx.byClass['.k'].selector).toBe('.k');
  });
});

describe('PatchCssAt', () => {
  it('PropExistente_PreservaFormatacao', () => {
    const src = '.a {\n    color:   red;   /* nota */\n    margin: 0;\n}\n';
    const out = core.patchCssAt(src, '.a', 'color', 'blue');
    expect(out).toBe('.a {\n    color: blue;   /* nota */\n    margin: 0;\n}\n');
  });

  it('Important_Mantem', () => {
    const src = '.a { color: red !important; }';
    expect(core.patchCssAt(src, '.a', 'color', 'blue')).toBe('.a { color: blue !important; }');
  });

  it('Shorthand_NaoDuplicaLonghand', () => {
    const src = '.a {\n  padding: 4px;\n}\n';
    const out = core.patchCssAt(src, '.a', 'padding', '8px');
    expect(out).toBe('.a {\n  padding: 8px;\n}\n');
    expect(out).not.toMatch(/padding-top/);
  });

  it('PropAusente_EntraNoFimDoBloco', () => {
    const src = '.a {\n  color: red;\n}\n';
    expect(core.patchCssAt(src, '.a', 'margin', '0')).toBe('.a {\n  color: red;\n  margin: 0;\n}\n');
  });

  it('RegraInexistente_Append', () => {
    const src = '.a { color: red; }\n';
    const out = core.patchCssAt(src, '.zz', 'color', 'blue');
    expect(out).toBe('.a { color: red; }\n\n.zz {\n  color: blue;\n}\n');
  });

  it('DentroDeMedia_AcertaOBloco', () => {
    const src = '.a { color: red; }\n@media (min-width: 700px) {\n  .a { color: green; }\n}\n';
    const out = core.patchCssAt(src, '.a', 'color', 'blue');
    // a regra base muda, a de dentro do @media nao
    expect(out).toBe('.a { color: blue; }\n@media (min-width: 700px) {\n  .a { color: green; }\n}\n');
  });

  it('RoundTrip_SemMudancaDevolveOMesmoTexto', () => {
    const src = fixture('traval/src/styles/layout.css');
    const r = core.findRule(src, '.toolbar');
    expect(r).toBeTruthy();
    const prop = r.decls[0];
    const value = /([\w-]+)\s*:\s*([^;]+);/.exec(src.slice(r.bodyStart, r.bodyEnd))[2].trim();
    expect(core.patchCssAt(src, '.toolbar', prop, value)).toBe(src);
  });
});

describe('PatchCssAll', () => {
  const MIN = 'h1{top:0}h1{left:0}@media (min-width:1px){h1{top:2px}}';
  const NESTED = '.a { a:hover { color: red } color: blue }';
  const INNER = '.a { top: 0; @media print { top: 1px } }';

  it('patchCssAll_MesmaLinha_AcertaPeloOrd', () => {
    expect(core.patchCssAll(MIN, [{ selector: 'h1', prop: 'top', value: '9px', ord: 2 }], '')).toBe(MIN.replace('top:2px', 'top: 9px'));
  });

  it('patchCssAll_DuasEdicoes_AlvosDoTextoOriginal', () => {
    const css = '.a { top: 0; }\n.a { top: 1px; }\n';
    const out = core.patchCssAll(css, [{ selector: '.a', prop: 'color', value: 'red', ord: 0 }, { selector: '.a', prop: 'top', value: '9px', ord: 1 }], '');
    expect(core.parseSheet('', out).map((r) => r.decls)).toEqual([['top', 'color'], ['top']]);
    expect(out).toContain('.a { top: 9px; }');
  });

  it('patchCssAll_DuasEdicoesPorLinha_AlvosDoTextoOriginal', () => {
    const css = '.a { left: 0; }\n.a { top: 1px; }\n.a { top: 2px; }\n';
    const out = core.patchCssAll(css, [{ selector: '.a', prop: 'color', value: 'red', line: 1 }, { selector: '.a', prop: 'top', value: '9px', line: 3 }], '');
    expect(core.parseSheet('', out).map((r) => r.props.map((p) => p.value))).toEqual([['0', 'red'], ['1px'], ['9px']]);
  });

  it('patchCssAll_SemOrd_UsaALinhaEDepoisAEscolhaDeHoje', () => {
    const css = '.a { top: 0; }\n.a { top: 1px; }\n';
    expect(core.patchCssAll(css, [{ selector: '.a', prop: 'top', value: '9px', line: 2 }], '')).toBe(css.replace('1px', '9px'));
    expect(core.patchCssAll(css, [{ selector: '.a', prop: 'top', value: '9px', line: 99 }], '')).toBe(core.patchCssAt(css, '.a', 'top', '9px', ''));
  });

  it('patchCssAll_OrdDeOutroSeletor_CriaRegraNova', () => {
    const out = core.patchCssAll('.a{top:0}', [{ selector: '.p > .a:nth-child(2)', prop: 'top', value: '9px', ord: 0 }], '');
    expect(core.parseSheet('', out).map((r) => [r.selector, r.props[0].value])).toEqual([['.a', '0'], ['.p > .a:nth-child(2)', '9px']]);
  });

  it('patchCssAll_RegraNova_UmaSoComCondicoes', () => {
    const conds = [{ kind: 'media', text: '(min-width: 1px)' }];
    const out = core.patchCssAll('.a { top: 0 }\n', [{ selector: '.n', prop: 'top', value: '1px', conds, important: true, create: true }, { selector: '.n', prop: 'left', value: '2px', conds, create: true }], '');
    const n = core.parseSheet('', out).filter((r) => r.selector === '.n');
    expect(n.length).toBe(1);
    expect(n[0].conds).toEqual(conds);
    expect(n[0].props).toEqual([{ name: 'top', value: '1px', important: true }, { name: 'left', value: '2px', important: false }]);
  });

  it('patchCssAll_CondicoesAninhadas_GravaDeForaParaDentro', () => {
    const conds = [{ kind: 'supports', text: '(display: grid)' }, { kind: 'media', text: 'print' }];
    const out = core.patchCssAll('.a{top:0}', [{ selector: '.n', prop: 'top', value: '1px', conds, create: true }], '');
    expect(out).toBe('.a{top:0}\n\n@supports (display: grid) {\n  @media print {\n    .n {\n      top: 1px;\n    }\n  }\n}\n');
  });

  it('patchCssAll_RegraNova_NaoReusaOutraCondicao', () => {
    const css = '@media print { .n { top: 0 } }\n';
    const out = core.patchCssAll(css, [{ selector: '.n', prop: 'top', value: '1px', conds: [], create: true }], '');
    expect(core.parseSheet('', out).map((r) => [r.conds.length, r.props[0].value])).toEqual([[1, '0'], [0, '1px']]);
  });

  it('patchCssAll_RegraNova_NaoReusaAninhadaNemEmCamada', () => {
    const css = '.p { .n { top: 0 } }\n@layer x { .n { top: 0 } }\n';
    const out = core.patchCssAll(css, [{ selector: '.n', prop: 'top', value: '1px', create: true }], '');
    expect(out).toBe('.p { .n { top: 0 } }\n@layer x { .n { top: 0 } }\n\n.n {\n  top: 1px;\n}\n');
  });

  it('patchCssAll_RegraNova_NaoReusaListaDeSeletores', () => {
    const out = core.patchCssAll('.n, .m { top: 0 }', [{ selector: '.n', prop: 'top', value: '9px', create: true }], '');
    expect(out).toBe('.n, .m { top: 0 }\n\n.n {\n  top: 9px;\n}\n');
  });

  it('patchCssAll_RegraExistenteComImportantPedido_Acrescenta', () => {
    const out = core.patchCssAll('.n { top: 0 }', [{ selector: '.n', prop: 'top', value: '1px', important: true, create: true }], '');
    expect(out).toBe('.n { top: 1px !important }');
  });

  it('patchCssAll_ListaDeSeletores_GravaNoCorpoCompartilhado', () => {
    const css = '.x, .y { top: 0 }';
    expect(core.patchCssAll(css, [{ selector: '.y', prop: 'top', value: '9px', ord: 0 }], '')).toBe('.x, .y { top: 9px }');
    expect(core.patchCssAll(css, [{ selector: '.z > .y', prop: 'top', value: '9px', ord: 0 }], '')).toBe(css + '\n\n.z > .y {\n  top: 9px;\n}\n');
  });

  it('patchCssAll_DeclaracaoDepoisDeRegraAninhada_Substitui', () => {
    const out = core.patchCssAll(NESTED, [{ selector: '.a', prop: 'color', value: 'green', ord: 0 }], '');
    expect(out).toBe('.a { a:hover { color: red } color: green }');
  });

  it('patchCssAll_MediaAninhadoNaRegra_GravaNoBlocoDoOrd', () => {
    expect(core.patchCssAll(INNER, [{ selector: '.a', prop: 'top', value: '9px', ord: 1 }], '')).toBe(INNER.replace('top: 1px', 'top: 9px'));
    expect(core.patchCssAll(INNER, [{ selector: '.a', prop: 'left', value: '9px', ord: 1 }], '')).toBe('.a { top: 0; @media print { top: 1px;\n  left: 9px; } }');
    expect(core.patchCssAll(INNER, [{ selector: '.a', prop: 'top', value: '9px', ord: 0 }], '')).toBe(INNER.replace('top: 0', 'top: 9px'));
  });

  it('patchCssAll_MesmaPropriedadeDuasVezes_UmaDeclaracao', () => {
    const edit = (value) => ({ selector: '.a', prop: 'top', value, ord: 0 });
    expect(core.patchCssAll('.a {\n  left: 0;\n}', [edit('1px'), edit('2px')], '')).toBe('.a {\n  left: 0;\n  top: 2px;\n}');
  });

  it('patchCssAll_UltimaDeclaracaoSemPontoEVirgula_PreservaEspacoEComentario', () => {
    const css = '.a {\r\n  color: red /* nota */\r\n}';
    expect(core.patchCssAt(css, '.a', 'color', 'blue')).toBe(css.replace('red', 'blue'));
  });

  it.each([
    ['BlocoAberto', '.a{top:0'],
    ['BlocosAninhados', '@media print { .a{top:0'],
    ['ComentarioAberto', '.a{top:0}\n/* x'],
    ['ComentarioAbertoNoBloco', '.a{top:0; /* x'],
    ['StringAberta', '.a{top:0; content:"x'],
    ['StringComBarraNoFim', '.a{top:0; content:"x\\'],
    ['ParenteseAberto', '.a{top:0; width:calc((1px'],
    ['ColcheteAberto', '.a{top:0}\n[data-x'],
    ['UrlAberta', '.a{top:0; background:url(x.png'],
    ['ImportSemPontoEVirgula', '.a{top:0}\n@import "a.css"'],
    ['ImportComUrlAberta', '.a{top:0}\n@import url(a.css'],
    ['SeletorSemBloco', '.a{top:0}\nfoo'],
    ['PontoEVirgulaSolto', '.a{top:0};'],
  ])('patchCssAll_ArquivoNaoFechado_RegraNovaNoTopo_%s', (_, css) => {
    const out = core.patchCssAll(css, [{ selector: '.n', prop: 'left', value: '1px', create: true }], '');
    const rules = core.parseSheet('', out);
    const n = rules.filter((r) => r.selector === '.n');
    expect(n.map((r) => [r.nested, r.conds.length, r.props.map((p) => p.value)])).toEqual([[false, 0, ['1px']]]);
    const a = rules.filter((r) => r.selector === '.a');
    expect(a.map((r) => r.props[0].value)).toEqual(['0']);
    expect(out.startsWith(css)).toBe(true);
    expect(core.patchCssAll(out, [{ selector: '.n', prop: 'left', value: '2px', create: true }], '')).toBe(out.replace('left: 1px', 'left: 2px'));
  });

  it('patchCssAll_ImportSemPontoEVirgula_FechaComPontoEVirgula', () => {
    expect(core.patchCssAt('@import "a.css"\n', '.n', 'top', '0')).toBe('@import "a.css";\n\n.n {\n  top: 0;\n}\n');
  });

  it.each([
    ['ComentarioNoFim', '.a{top:0}\n/* x */'],
    ['AtRuleComBloco', '@media print { .a{top:0} }'],
    ['ImportEString', '@import "a.css";\n.a{content:"}"}'],
  ])('patchCssAll_ArquivoFechado_SoAcrescenta_%s', (_, css) => {
    expect(core.patchCssAt(css, '.n', 'top', '0')).toBe(css + '\n\n.n {\n  top: 0;\n}\n');
  });

  it('patchCssAll_PropriedadeCustom_CasaMaiusculasExatas', () => {
    const css = '.a{--Foo:1;--foo:2;--FOO:3}';
    expect(core.patchCssAt(css, '.a', '--foo', '9')).toBe('.a{--Foo:1;--foo: 9;--FOO:3}');
    expect(core.patchCssAt(css, '.a', '--fOO', '9')).toBe('.a{--Foo:1;--foo:2;--FOO:3;\n  --fOO: 9;}');
    expect(core.patchCssAt('.a{Color:red}', '.a', 'color', 'blue')).toBe('.a{color: blue}');
  });

  it('patchCssAll_CrlfSemQuebraFinal_PreservaORestante', () => {
    const css = '/* a */\r\n.a {\r\n  top: 0;\r\n}\r\n.b { left: 0 }';
    const out = core.patchCssAll(css, [{ selector: '.a', prop: 'top', value: '9px', ord: 0 }, { selector: '.b', prop: 'left', value: '2px', ord: 1 }], '');
    expect(out).toBe(css.replace('top: 0', 'top: 9px').replace('left: 0', 'left: 2px'));
  });
});

describe('RuleText', () => {
  it('RegraComBlocoAninhado_NaoCorta', () => {
    const src = '.d {\n  color: green;\n  .e { color: teal; }\n}\n';
    // a versao por regex parava no primeiro '}' e devolvia a regra pela metade
    expect(core.ruleText(src, '.d')).toBe('.d {\n  color: green;\n  .e { color: teal; }\n}');
  });

  it('RegraAusente_Null', () => {
    expect(core.ruleText('.a { color: red }', '.zz')).toBeNull();
  });
});

describe('DeclaredIn', () => {
  it('PropriedadeCustom_MantemMaiusculas', () => {
    expect([...core.declaredIn('.a { --Foo: 1; Color: red }', '.a')]).toEqual(['--Foo', 'color']);
  });

  it('ComOrd_LeOBlocoIndicado_ESemSeletorIgualIgnora', () => {
    const src = '.a { color: red }\n.a { top: 0 }\n.b { left: 0 }';
    expect([...core.declaredIn(src, '.a', '', 1)]).toEqual(['top']);
    expect([...core.declaredIn(src, '.a', '', 2)]).toEqual(['color']);
    expect(core.ruleText(src, '.a', '', 1)).toBe('.a { top: 0 }');
    expect(core.ruleText(src, '.a', '', 2)).toBe('.a { color: red }');
  });

  it('ComentarioNoBloco_NaoViraPropriedade', () => {
    const set = core.declaredIn('.a {\n  /* margin: 0; */\n  color: red;\n}', '.a');
    expect([...set]).toEqual(['color']);
  });

  it('RegraAusente_Null', () => {
    expect(core.declaredIn('.a { color: red }', '.zz')).toBeNull();
  });
});

describe('ScopeAst', () => {
  it('RootViraHost', () => {
    expect(core.scopeAst(':root { --a: 1px; }').css).toBe(':host { --a: 1px; }');
  });

  it('HtmlBodyViramRaiz', () => {
    expect(core.scopeAst('html, body { margin: 0 }').css).toBe('.__layers-root, .__layers-root { margin: 0 }');
    expect(core.scopeAst('body .card { color: red }').css).toBe('.__layers-root .card { color: red }');
  });

  it('UniversalViraDescendente', () => {
    expect(core.scopeAst('* { box-sizing: border-box }').css)
      .toBe(':where(.__layers-root, .__layers-root *) { box-sizing: border-box }');
  });

  it('RootDentroDeString_NaoReescreve', () => {
    // a substituicao por regex trocava isto e quebrava o content
    const src = '.a::before { content: ":root html body"; }';
    expect(core.scopeAst(src).css).toBe(src);
  });

  it('SeletorDeAtributo_NaoReescreve', () => {
    const src = '[data-x="body"] { color: red }';
    expect(core.scopeAst(src).css).toBe(src);
  });

  it('ComentarioComBody_NaoReescreve', () => {
    const src = '/* body e html aqui sao texto */\n.a { color: red }';
    expect(core.scopeAst(src).css).toBe(src);
  });

  it('FontFace_ExtraiNaoEscopa', () => {
    const src = "@font-face { font-family: 'X'; src: url(x.woff2); }\n.a { color: red }";
    const out = core.scopeAst(src);
    expect(out.faces).toHaveLength(1);
    expect(out.faces[0]).toContain('font-family');
    expect(out.css).not.toContain('@font-face');
    expect(out.css).toContain('.a { color: red }');
  });

  it('Keyframes_NaoViraRaiz', () => {
    const src = '@keyframes spin { from { opacity: 0 } to { opacity: 1 } }';
    expect(core.scopeAst(src).css).toBe(src);
  });

  it('ScopeAst_RootComAtributo_EmiteHostFuncional', () => {
    const out = core.scopeAst(":root[data-theme='light'] .a { x: 1 }").css;
    expect(out).toContain(":host([data-theme='light']) .a");
    expect(out).not.toContain(':host[');
  });

  it('ScopeAst_HtmlComAtributoEClasse_EmiteHostFuncional', () => {
    expect(core.scopeAst('html[data-theme=dark] .b { x: 1 }').css).toContain(':host([data-theme=dark]) .b');
    expect(core.scopeAst(':root.dark { x: 1 }').css).toContain(':host(.dark)');
  });

  it('ScopeAst_RootEHtmlSimples_MantemEscopoAtual', () => {
    expect(core.scopeAst(':root { --c: red }').css).toBe(':host { --c: red }');
    expect(core.scopeAst('html { x: 1 }').css).toBe('.__layers-root { x: 1 }');
    expect(core.scopeAst('html .x { x: 1 }').css).toBe('.__layers-root .x { x: 1 }');
  });

  it('ScopeAst_RootComHas_MantemEscopoAntigo', () => {
    expect(core.scopeAst(':root:has(.m) .a { x: 1 }').css).toContain(':host:has(.m) .a');
    expect(core.scopeAst('html:has(dialog[open]) { overflow: hidden }').css).toContain('.__layers-root:has(dialog[open])');
    expect(core.scopeAst('html:has(.m)[data-theme=x] { x: 1 }').css).not.toContain(':host(');
  });

  it('Axai_ProduzCssValido', () => {
    const out = core.scopeAst(fixture('axai/wwwroot/painel.css'));
    expect(out.css).toContain(':host');
    expect(out.css).not.toContain(':root');
    // escopar nao pode perder regra
    const before = core.parseSheet('a', fixture('axai/wwwroot/painel.css'), 0).length;
    const after = core.parseSheet('a', out.css, 0).length;
    expect(after).toBeGreaterThanOrEqual(before);
    expect(after - before).toBeLessThanOrEqual(2);
  });
});

describe('CascadeFacts', () => {
  it('specificity_PelaNorma', () => {
    expect(core.specificity('main .subjects > div')).toEqual([0, 1, 2]);
    expect(core.specificity('#a:is(.b, #c) :where(.d)')).toEqual([2, 0, 0]);
    expect(core.specificity('a:not(.x, .y.z)::before')).toEqual([0, 2, 2]);
    expect(core.specificity('li:nth-child(2n of .on)')).toEqual([0, 2, 1]);
    expect(core.specificity('*')).toEqual([0, 0, 0]);
  });

  it('specificity_PseudoElementoLegadoEUniversalComNamespace_ContamPelaNorma', () => {
    expect(core.specificity('.i:before')).toEqual([0, 1, 1]);
    expect(core.specificity('svg|* *|*')).toEqual([0, 0, 0]);
    expect(core.specificity('a:has(> #x) :host(.b)')).toEqual([1, 2, 1]);
  });

  it('parseSheet_Aninhada_NaOrdemDoTextoEComPai', () => {
    const r = core.parseSheet('a.css', '.nav, .bar {\n  color: red;\n  &:hover { color: blue }\n  .link { color: green }\n}');
    expect(r.map((x) => x.full)).toEqual(['.nav', '.bar', ':is(.nav, .bar):hover', ':is(.nav, .bar) .link']);
    expect(r.map((x) => x.ord)).toEqual([0, 0, 1, 2]);
    expect(r[3].spec).toEqual([0, 2, 0]);
  });

  it('parseSheet_AninhadaEmTexto_OffsetsELinhaAbsolutos', () => {
    const src = '.a {\n  .b {\n    > i { top: 0 }\n  }\n}\n.c { top: 0 }';
    const r = core.parseSheet('a.css', src, 10);
    expect(r.map((x) => x.selector)).toEqual(['.a', '.b', '> i', '.c']);
    expect(r.map((x) => x.full)).toEqual(['.a', ':is(.a) .b', ':is(:is(.a) .b) > i', '.c']);
    expect(r.map((x) => x.ord)).toEqual([0, 1, 2, 3]);
    expect(r.map((x) => x.line)).toEqual([11, 12, 13, 16]);
    expect(src.slice(r[2].offsStart, r[2].offsEnd)).toBe('> i { top: 0 }');
    expect(src.slice(r[2].bodyStart, r[2].bodyEnd)).toBe(' top: 0 ');
  });

  it('parseSheet_PaiBody_MatchDaFilhaEscopado', () => {
    const r = core.parseSheet('a.css', 'body { .x { top: 0 } html.d & { top: 1px } }');
    expect(r[1].match).toBe(':is(.__layers-root) .x');
    expect(r[1].full).toBe(':is(body) .x');
    expect(r[2].match).toBe(':host(.d) :is(.__layers-root)');
  });

  it('parseSheet_CondicoesECamada_FicamSeparadas', () => {
    const [r] = core.parseSheet('a.css', '@layer ui { @supports (gap: 1px) { @media (min-width: 1px), print { .a { gap: 1px !important } } } }');
    expect(r.conds).toEqual([{ kind: 'supports', text: '(gap: 1px)' }, { kind: 'media', text: '(min-width: 1px), print' }]);
    expect(r.layerKey).toBe('ui');
    expect(r.props).toEqual([{ name: 'gap', value: '1px', important: true }]);
  });

  it('parseSheet_Props_NomeEImportantNormalizados', () => {
    const [r] = core.parseSheet('a.css', '.a { --Gap:  2px ; COLOR: red !IMPORTANT }');
    expect(r.props).toEqual([{ name: '--Gap', value: '2px', important: false }, { name: 'color', value: 'red', important: true }]);
    expect(core.parseSheet('a.css', '.a { x: 1 !ie }')[0].props[0].important).toBe(false);
  });

  it('parseSheet_KeyframesEContainer', () => {
    expect(core.parseSheet('a.css', '@keyframes k { from { top: 0 } 50% { top: 1px } }')).toEqual([]);
    expect(core.parseSheet('a.css', '@-webkit-keyframes k { from { top: 0 } } @font-face { src: url(x) } @page :first { margin: 0 }')).toEqual([]);
    expect(core.parseSheet('a.css', '@container (width > 1px) { .a { top: 0 } }')[0].conds[0].kind).toBe('other');
  });

  it('parseSheet_BodyEAsterisco_MatchEscopado', () => {
    const r = core.parseSheet('a.css', 'body .x { top: 0 } *, *::before { margin: 0 } * + * { top: 0 }');
    expect(r.map((x) => x.match)).toEqual(['.__layers-root .x', ':where(.__layers-root, .__layers-root *)', ':where(.__layers-root, .__layers-root *)::before', ':where(.__layers-root, .__layers-root *) + *']);
    expect(r[0].spec).toEqual([0, 1, 1]);
    expect(r[1].spec).toEqual([0, 0, 0]);
  });

  it('parseSheet_RegraAninhadaDepoisDaChave_NaoViraProp', () => {
    const r = core.parseSheet('a.css', '.nav{ a:hover{color:red} .c{top:0} }');
    expect(r.map((x) => x.full)).toEqual(['.nav', ':is(.nav) a:hover', ':is(.nav) .c']);
    expect(r[0].props).toEqual([]);
    expect(r[0].decls).toEqual([]);
    expect(r[1].props).toEqual([{ name: 'color', value: 'red', important: false }]);
  });

  it('parseSheet_DeclaracaoDepoisDeRegraAninhada_FicaNoPai', () => {
    const r = core.parseSheet('a.css', '.nav{ .c{top:0} left:0 }');
    expect(r.map((x) => x.full)).toEqual(['.nav', ':is(.nav) .c']);
    expect(r[0].props).toEqual([{ name: 'left', value: '0', important: false }]);
    expect(r[1].props.map((d) => d.name)).toEqual(['top']);
  });

  it('parseSheet_AtRuleAninhadaComDeclaracao_GanhaRegistroProprio', () => {
    const src = 'body {\n  .c { top: 0 }\n  @media print {\n    color: red;\n    .d { top: 0 }\n  }\n}';
    const r = core.parseSheet('a.css', src);
    expect(r.map((x) => x.selector)).toEqual(['body', '.c', 'body', '.d']);
    expect(r.map((x) => x.ord)).toEqual([0, 1, 2, 3]);
    const at = r[2];
    expect([at.full, at.match, at.spec, at.line]).toEqual(['body', '.__layers-root', [0, 0, 1], 3]);
    expect(at.conds).toEqual([{ kind: 'media', text: 'print' }]);
    expect(at.media).toBe('print');
    expect(at.props).toEqual([{ name: 'color', value: 'red', important: false }]);
    expect(src.slice(at.offsStart, at.offsEnd).startsWith('@media print {')).toBe(true);
    expect(src.slice(at.bodyStart, at.bodyEnd).trim()).toBe('color: red;\n    .d { top: 0 }');
    expect(r[3].conds).toEqual(at.conds);
  });

  it('parseSheet_AtRuleAninhadaSoComRegras_SemRegistroProprio', () => {
    expect(core.parseSheet('a.css', '.nav{ @media print { .c { top: 0 } } @supports (gap: 1px) { } }').map((x) => x.full)).toEqual(['.nav', ':is(.nav) .c']);
  });

  it('parseSheet_CorpoComStringsComentariosUrlEscapes_SeparaSoNoNivelDoBloco', () => {
    const src = '.a{ /* { ; } */ content: "};{"; b: url(x}{;y); --j: { k: ";" } ; c: d\\{e; div[x="{;"]:hover { top: 0 } f: 1 !important; @media print { g: "}" } h: 2 }\n.z{ top: 0 }';
    const r = core.parseSheet('a.css', src);
    expect(r.map((x) => x.selector)).toEqual(['.a', 'div[x="{;"]:hover', '.a', '.z']);
    expect(r[0].decls).toEqual(['content', 'b', '--j', 'c', 'f', 'h']);
    expect(r[0].props[0].value).toBe('"};{"');
    expect(r[0].props[2].value).toBe('{ k: ";" }');
    expect(r[0].props[4]).toEqual({ name: 'f', value: '1', important: true });
    expect(r[2].decls).toEqual(['g']);
  });

  it('parseSheet_BlocoSemFechar_MantemOValorInteiro', () => {
    expect(core.parseSheet('a.css', '.a{ .b { x: 1 } color: red').map((x) => x.props.map((d) => d.value))).toEqual([['red'], ['1']]);
  });

  it('parseSheet_ArgumentoDeSeletor_MatchIgualAoCssExibido', () => {
    const cases = [
      [':is(body, .a) .x', ':is(.__layers-root, .a) .x'],
      [':where(html) .x', ':where(.__layers-root) .x'],
      ['body .x:not(body *)', '.__layers-root .x:not(.__layers-root *)'],
      ['li:nth-child(2 of body > .y)', 'li:nth-child(2 of .__layers-root > .y)'],
      ['a:has(> .b):not(:is(html .c))', 'a:has(> .b):not(:is(.__layers-root .c))']
    ];
    for (const [author, scoped] of cases) {
      expect(core.scopeAst(author + '{top:0}').css).toBe(scoped + '{top:0}');
      expect(core.parseSheet('a.css', author + '{top:0}')[0].match).toBe(scoped);
    }
  });

  it('parseSheet_ArgumentoComBodyESoloRoot_CasaComARaiz', () => {
    const opts = { soloRoot: true };
    expect(core.scopeAst(':is(body > div) p{top:0}', undefined, opts).css).toBe(':is(div.__layers-root) p{top:0}');
    expect(core.parseSheet('a.css', ':is(body > div) p{top:0}', 0, opts)[0].match).toBe(':is(div.__layers-root) p');
  });

  it('parseSheet_PreludioMultilinha_LinhaDaAninhadaContaDoInicio', () => {
    const lines = (src) => core.parseSheet('a.css', src).map((x) => [x.selector, x.line]);
    expect(lines('.a,\n.b {\n  .c { top: 0 }\n}')).toEqual([['.a', 1], ['.b', 1], ['.c', 3]]);
    expect(lines('.a {\n  .b,\n  .c {\n    & i { top: 0 }\n  }\n}')).toEqual([['.a', 1], ['.b', 2], ['.c', 2], ['& i', 4]]);
    expect(lines('.a {\n  @media (min-width: 1px)\n    and (max-width: 9px) {\n    & i { top: 0 }\n  }\n}')).toEqual([['.a', 1], ['& i', 4]]);
  });

  it('parseSheet_DeclAt_OffsetAbsolutoDeCadaDeclaracao', () => {
    const src = '.a{ @media (min-width:1px){color:red} color:blue }';
    const [parent, media] = core.parseSheet('a.css', src, 40);
    expect(parent.declAt).toEqual([src.indexOf('color:blue')]);
    expect(media.declAt).toEqual([src.indexOf('color:red')]);
    expect(parent.declAt[0]).toBeGreaterThan(media.declAt[0]);
    const flat = '.z{}\n.b, .c {\n  top: 0;\n  left: 0\n}';
    expect(core.parseSheet('a.css', flat).slice(1).map((x) => x.declAt)).toEqual([[flat.indexOf('top'), flat.indexOf('left')], [flat.indexOf('top'), flat.indexOf('left')]]);
  });

  it('parseSheet_BlocoSemFechar_BodyEndNoFimDoTexto', () => {
    const body = (src) => core.parseSheet('a.css', src).map((x) => src.slice(x.bodyStart, x.bodyEnd));
    expect(body('.a{ color:red')).toEqual([' color:red']);
    expect(body('.a{ .b{x:1}')).toEqual([' .b{x:1}', 'x:1']);
    expect(body('@media print { .a{ top:0 } .b{ left:0')).toEqual([' top:0 ', ' left:0']);
    expect(body('.a{ content:"}"')).toEqual([' content:"}"']);
  });

  it('scopeAst_ArgumentoDentroDeHost_NaoRepeteHtml', () => {
    const cases = [
      ['html:not(html.dark) .x', ':host(:not(.dark)) .x'],
      [':root:not(:root.dark, .b) .x', ':host(:not(.dark, .b)) .x'],
      ['html:not(html) .x', ':host(:not(*)) .x'],
      ['html.a:is(:not(html[data-t])) .x', ':host(.a:is(:not([data-t]))) .x']
    ];
    for (const [author, scoped] of cases) {
      expect(core.scopeAst(author + '{top:0}').css).toBe(scoped + '{top:0}');
      expect(core.parseSheet('a.css', author + '{top:0}')[0].match).toBe(scoped);
    }
  });

  it('layerNames_DeclaracaoVemAntes', () => {
    expect(core.layerNames('@layer x, y;\n@layer y { @layer z { .a { top: 0 } } }\n@layer { .b { top: 0 } }', 'a.css')).toEqual(['x', 'y', 'y.z', 'a.css#1']);
  });

  it('layerNames_PontilhadaEAnonima_BatemComLayerKey', () => {
    const src = '@layer p.q { .a { top: 0 } } @layer { @layer r { .b { top: 0 } } }';
    expect(core.layerNames(src, 'a.css')).toEqual(['p', 'p.q', 'a.css#1', 'a.css#1.r']);
    expect(core.parseSheet('a.css', src).map((x) => x.layerKey)).toEqual(['p.q', 'a.css#1.r']);
  });

  it('scopeAst_BodyComFilhoUnico_CasaComARaiz', () => {
    const opts = { soloRoot: true };
    expect(core.scopeAst('body > div > p{top:0}', undefined, opts).css).toBe('div.__layers-root > p{top:0}');
    expect(core.parseSheet('a.css', 'html > body > #app .x{top:0}', 0, opts)[0].match).toBe('#app.__layers-root .x');
    expect(core.scopeAst('body > div > p{top:0}').css).toBe('.__layers-root > div > p{top:0}');
  });

  it('scopeAst_SoloRoot_ClasseAntesDoPseudoESoComFilhoDireto', () => {
    const css = (s) => core.scopeAst(s, undefined, { soloRoot: true }).css;
    expect(css('body > div:hover::before{top:0}')).toBe('div.__layers-root:is(:hover, [data-layers-force~="hover"])::before{top:0}');
    expect(css('body > *{top:0}')).toBe('*.__layers-root{top:0}');
    expect(css('body .x{top:0}')).toBe('.__layers-root .x{top:0}');
    expect(css('html[data-t=d] > body > .x{top:0}')).toBe(':host([data-t=d]) > .__layers-root > .x{top:0}');
  });

  it('scopeAst_Asterisco_NaoGanhaForca', () => {
    expect(core.scopeAst('*{margin:0}').css).toBe(':where(.__layers-root, .__layers-root *){margin:0}');
  });
});

describe('OriginRule', () => {
  const LONG = { 'border-radius': ['tl', 'tr', 'br', 'bl'], 'border-top-left-radius': ['tl'], padding: ['pt', 'pr', 'pb', 'pl'], 'padding-top': ['pt'] };
  const env = (hits, off = []) => ({ matches: (s) => hits.includes(s), active: (c) => c.kind !== 'other' && !off.includes(c.text), expand: (n) => LONG[n] || [n], valid: (s) => !s.includes(':-moz') });
  const hitsOf = (css, e) => core.matchBlocks(core.buildOrigin([{ file: 'a.css', text: css }]), { id: '', classes: ['a', 'b'], tag: 'div' }, e);
  const run = (css, hits, prop, off, inline) => { const e = env(hits, off); return core.resolveProp(hitsOf(css, e), prop, e, inline); };
  const name = (h) => h && h.sel.selector;

  it('resolveProp_SeletorQueNaoComecaPorClasse_Vence', () => {
    const r = run('.a{color:red}\nmain div{color:blue}\nmain .s > div{color:green}', ['.a', 'main div', 'main .s > div'], 'color');
    expect(name(r.winner)).toBe('main .s > div');
    expect(r.losers.map((l) => [name(l.hit), l.reason])).toEqual([['.a', 'especificidade'], ['main div', 'especificidade']]);
  });

  it('resolveProp_Precedencia_Motivos', () => {
    const inl = (important) => [{ name: 'top', value: '2px', important }];
    expect(run('.a{top:0!important}\n.a.b{top:1px}', ['.a', '.a.b'], 'top').losers[0].reason).toBe('importante');
    expect(run('.a{top:0}\n.b{top:1px}', ['.a', '.b'], 'top').losers[0].reason).toBe('ordem');
    const m = run('.a{top:0}\n@media print{.a.b{top:1px}}', ['.a', '.a.b'], 'top', ['print']);
    expect([name(m.winner), m.losers[0].reason]).toEqual(['.a', 'media']);
    expect(run('.a{top:0}', ['.a'], 'top', [], inl(false))).toMatchObject({ winner: null, inline: true, losers: [{ reason: 'inline' }] });
    expect(name(run('.a{top:0!important}', ['.a'], 'top', [], inl(false)).winner)).toBe('.a');
    expect(run('.a{top:0!important}', ['.a'], 'top', [], inl(true)).winner).toBe(null);
  });

  it('resolveProp_Camadas_ImportanteInverteEAninhadaPerde', () => {
    const css = '@layer x, y;\n@layer y{.a{top:1px;left:1px!important}}\n@layer x{.a.b{top:2px;left:2px!important}}\n';
    expect(name(run(css, ['.a', '.a.b'], 'top').winner)).toBe('.a');
    expect(name(run(css, ['.a', '.a.b'], 'left').winner)).toBe('.a.b');
    expect(name(run(css + '.b{top:3px}', ['.a', '.a.b', '.b'], 'top').winner)).toBe('.b');
    expect(name(run('@layer p{.a{top:0} @layer q{.a.b{top:1px}}}', ['.a', '.a.b'], 'top').winner)).toBe('.a');
  });

  it('resolveProp_AtalhoELonga_SeEncontram', () => {
    const css = '.a{padding:1px}\n.a.b{padding-top:2px}';
    expect(name(run(css, ['.a', '.a.b'], 'padding-top').winner)).toBe('.a.b');
    expect(name(run(css, ['.a', '.a.b'], 'padding').winner)).toBe('.a.b');
  });

  it('matchBlocks_ListaComSeletorInvalido_CaiInteira', () => {
    expect(name(run('.a{top:0}\n.a.b, .z:-moz-x{top:1px}', ['.a', '.a.b'], 'top').winner)).toBe('.a');
  });

  it('matchBlocks_ListaDeSeletores_UmBlocoComOMaisForte', () => {
    const h = hitsOf('.a, .a.b{top:0}', env(['.a', '.a.b']));
    expect(h.length).toBe(1);
    expect(h[0].spec).toEqual([0, 2, 0]);
  });

  it('ownRule_UniversalInativaECamada', () => {
    const U = ':where(.__layers-root, .__layers-root *)', e = env([U, '.a', '.a.b'], ['print']);
    expect(name(core.ownRule(hitsOf('*{top:0}\n.a{left:0}\n@media print{.a.b{top:1px}}', e)))).toBe('.a');
    expect(core.ownRule(hitsOf('*{top:0}', e))).toBe(null);
    const layered = hitsOf('@layer l{.a{left:0}}\n*{top:0}\n', e);
    expect(name(core.ownRule(layered))).toBe('.a');
    expect(core.ownRule(layered, 'top', e)).toBe(null);
  });

  it('ownRule_ComFiltroDeArquivo_EscolheNoArquivoMasTodosCompetem', () => {
    const e = env(['.a', '.a.b']);
    const hits = (css, mock) => core.matchBlocks(core.buildOrigin([{ file: 'a.css', text: css }, { file: 'm.html', text: mock }]), { id: '', classes: ['a', 'b'], tag: 'div' }, e);
    const h = hits('.a{left:0}', '.a.b{top:0}');
    expect(name(core.ownRule(h, undefined, null, /\.css$/))).toBe('.a');
    expect(name(core.ownRule(h, 'left', e, /\.css$/))).toBe('.a');
    expect(core.ownRule(h, 'top', e, /\.css$/)).toBe(null); // the mock's rule still wins top
    expect(core.ownRule(hits('.z{left:0}', '.a.b{top:0}'), undefined, null, /\.css$/)).toBe(null);
  });

  // edits [ord or selector of a rule to create, prop, options] in writing order; returns them weakest first on an element .a.b
  const order = (css, edits, matched = ['.a', '.a.b'], off = []) => {
    const e = env(matched, off), origin = core.buildOrigin([{ file: 'a.css', text: css }]);
    const hits = core.matchBlocks(origin, { id: '', classes: ['a', 'b'], tag: 'div' }, e);
    const list = edits.map(([at, prop, extra]) => ({ file: 'a.css', prop, ...(typeof at === 'number' ? { ord: at } : { create: true, selector: at }), ...extra }));
    return core.editOrder(hits, core.editPlaces(origin, list), list.map((x, i) => i), e.active);
  };

  it('editOrder_Especificidade_VenceAOrdemDaLista', () => {
    expect(order('.a{top:0}\n.a.b{left:0}', [[1, 'color'], [0, 'color']])).toEqual([1, 0]);
    expect(order('.a{top:0}\n.a{left:0}', [[1, 'color'], [0, 'color']])).toEqual([1, 0]);
  });
  it('editOrder_LayerEImportant_SeguemACascata', () => {
    expect(order('@layer l{.a.b{top:0}}\n.a{left:0}', [[1, 'color'], [0, 'color']])).toEqual([1, 0]);
    expect(order('.a{color:red !important}\n.a.b{left:0}', [[0, 'color'], [1, 'color']])).toEqual([1, 0]);
  });
  it('editOrder_BlocoInativoOuQueNaoCasa_FicaAbaixo', () => {
    expect(order('@media print{.a.b{top:0}}\n.a{left:0}', [[0, 'color'], [1, 'color']], undefined, ['print'])).toEqual([0, 1]);
    expect(order('.z.z{top:0}\n.a{left:0}', [[0, 'color'], [1, 'color']])).toEqual([0, 1]);
  });
  it('editOrder_MesmoBloco_DeclaradaFicaNoLugarEAsNovasNaOrdemDeEscrita', () => {
    expect(order('.a{left:0}', [[0, 'margin'], [0, 'margin-top']])).toEqual([0, 1]);
    expect(order('.a{left:0}', [[0, 'margin-top'], [0, 'margin']])).toEqual([0, 1]);
    expect(order('.a{margin-top:0;left:0}', [[0, 'margin'], [0, 'margin-top']])).toEqual([1, 0]);
  });
  it('editOrder_RegraCriada_FicaNoFimDoArquivoComASuaEspecificidade', () => {
    expect(order('.a{left:0}', [['.b', 'color'], [0, 'color']])).toEqual([1, 0]);
    expect(order('.a.b{left:0}', [['.b', 'color'], [0, 'color']])).toEqual([0, 1]);
    expect(order('.z{left:0}', [['.a', 'color'], ['.b', 'top'], ['.a', 'color']])).toEqual([0, 2, 1]);
    expect(order('.a.b{left:0}', [['.b', 'color', { important: true }], [0, 'color']])).toEqual([1, 0]);
  });
  it('editPlaces_RegraIgualNoArquivo_ReusaOBloco', () => {
    const origin = core.buildOrigin([{ file: 'a.css', text: '.a{color:red}\n.a{top:0}\n.c{top:0}' }]);
    const [reused, link, unknown] = core.editPlaces(origin, [{ file: 'a.css', create: true, selector: '.a', prop: 'color' }, { file: 'src/a.ts', prop: 'color' }, { file: 'a.css', prop: 'color' }]);
    expect([reused.block.ord, link, unknown]).toEqual([1, null, null]);
  });
  it('editOrder_LinkDoAutor_FicaAcimaDasRegrasNormais', () => {
    expect(order('.a{left:0}\n.a.b{top:0 !important}', [[0, 'color', { file: 'src/a.ts' }], [0, 'color'], [1, 'top']])).toEqual([1, 0, 2]);
  });

  it('buildOrigin_DoisStylesNoMesmoArquivo_OrdContinua', () => {
    const o = core.buildOrigin([{ file: 'm.html', text: '.a{top:0}' }, { file: 'm.html', text: '.b{top:0}', lineOffset: 9 }]);
    expect(o.block('m.html', 1).sels[0].selector).toBe('.b');
  });

  it('commonBlocks_ContaOComecoIgual', () => {
    const o = (text) => core.buildOrigin([{ file: 'a.css', text }]);
    const n = (a, b) => core.commonBlocks(o(a), o(b), 'a.css');
    expect(n('.a{top:0}', '.a{top:0;left:0}.b{top:0}')).toBe(1);
    expect(n('.a{top:0}', '.b{top:0}.a{top:0}')).toBe(0);
    expect(n('.a{top:0}.n{top:0}', '.a{top:0}')).toBe(1);
    expect(n('.k{top:0}.k{top:1px}', '.k{top:0}@media print{.k{top:1px}}')).toBe(1);
  });

  it('buildOrigin_Universal_PeloFinalDoSeletor', () => {
    const u = (s) => core.buildOrigin([{ file: 'a.css', text: s + '{top:0}' }]).block('a.css', 0).sels[0].universal;
    expect(['*', 'body *', '.app *', '* + *', '.card > *', '.x'].map(u)).toEqual([true, true, true, true, false, false]);
  });

  it('resolveProp_EmpateNaMesmaFolha_DecideOLugarDaDeclaracao', () => {
    const r = run('.a{ @media (min-width:1px){color:red} color:blue }', ['.a'], 'color');
    expect(r.winner.block.ord).toBe(0);
    expect(r.losers.map((l) => [l.hit.block.ord, l.reason])).toEqual([[1, 'ordem']]);
  });

  it('resolveProp_EmpateEntreFolhas_AFolhaVemAntesDoLugar', () => {
    const e = env(['.a']);
    const o = core.buildOrigin([{ file: 'x.css', text: '/* a long comment first */ .a{top:0}' }, { file: 'y.css', text: '.a{top:1px}' }]);
    expect(core.resolveProp(core.matchBlocks(o, { id: '', classes: ['a'], tag: 'div' }, e), 'top', e).winner.block.file).toBe('y.css');
  });

  it('resolveProp_PerdedorasDeCadaMotivo_DaMaisForteParaAMaisFraca', () => {
    const css = '.a{top:0!important}\n@media print{.a.b{top:9px!important}}\n@layer l{.a.b{top:1px}}\n.b{top:2px}\n.a.b{top:3px}\n.b{top:4px}';
    const r = run(css, ['.a', '.b', '.a.b'], 'top', ['print']);
    expect(r.winner.block.ord).toBe(0);
    expect(r.losers.map((l) => [l.hit.block.ord, l.reason])).toEqual([[4, 'importante'], [5, 'importante'], [3, 'importante'], [2, 'importante'], [1, 'media']]);
    expect(run('@layer l{.a.b{top:1px}}\n.b{top:2px}', ['.b', '.a.b'], 'top').losers[0].reason).toBe('camada');
  });

  it('resolveProp_ImportanteNoMesmoBloco_VenceADeclaracaoSeguinte', () => {
    expect(run('.a{top:0!important;top:1px}\n.a.b{top:2px}', ['.a', '.a.b'], 'top').winner.block.ord).toBe(0);
  });

  it('resolveProp_InlineEmLonga_VenceOAtalho', () => {
    const inline = [{ name: 'padding-top', value: '1px', important: false }];
    expect(run('.a{padding:0}', ['.a'], 'padding', [], inline)).toMatchObject({ winner: null, inline: true });
    expect(run('.a{padding:0}', ['.a'], 'left', [], inline)).toEqual({ winner: null, important: false, inline: false, losers: [] });
  });

  it('resolveProp_DeclaracaoInvalidaOuSoInativa_NaoVence', () => {
    const e = { ...env(['.a', '.a.b']), expand: (n, v) => v === 'bogus' ? [] : [n] };
    expect(name(core.resolveProp(hitsOf('.a{top:0}\n.a.b{top:bogus}', e), 'top', e).winner)).toBe('.a');
    expect(run('@container (width > 1px){.a{top:0}}', ['.a'], 'top')).toMatchObject({ winner: null, inline: false, losers: [{ reason: 'media' }] });
  });

  it('wouldWin_ImportanteInlineEAtalho', () => {
    const e = env(['.a', '.b', '.a.b'], ['print']);
    const wins = (css, ord, prop, inline) => { const h = hitsOf(css, e); return core.wouldWin(h, h.find((x) => x.block.ord === ord).block, prop, e, inline); };
    const inl = (important) => [{ name: 'top', value: '2px', important }];
    expect(wins('.a{left:0}\n.b{top:0}', 0, 'top')).toBe(false);
    expect(wins('.a.b{left:0}\n.b{top:0}', 0, 'top')).toBe(true);
    expect(wins('.a.b{left:0}\n.b{top:0!important}', 0, 'top')).toBe(false);
    expect(wins('.a{top:0!important}\n.a.b{top:0}', 0, 'top', inl(false))).toBe(true);
    expect(wins('.a{top:0!important}', 0, 'top', inl(true))).toBe(false);
    expect(wins('.a{left:0}', 0, 'top', inl(false))).toBe(false);
    expect(wins('@media print{.a{top:0}}', 0, 'top')).toBe(false);
    // a new declaration goes to the end of the block; an existing one is edited in place
    const nested = '.a{padding:0; @media (min-width:1px){padding-top:1px} }';
    expect(wins(nested, 0, 'padding-top')).toBe(true);
    expect(wins(nested, 0, 'padding')).toBe(false);
  });

  it('wouldWin_VencedoraAtual_SempreVenceria', () => {
    const css = '.a{padding:1px!important}\n.a.b{padding-top:2px}', e = env(['.a', '.a.b']), h = hitsOf(css, e);
    expect(core.wouldWin(h, core.resolveProp(h, 'padding-top', e).winner.block, 'padding-top', e)).toBe(true);
  });

  const SIDES = { margin: ['mt', 'mr', 'mb', 'ml'], 'margin-top': ['mt'], 'margin-right': ['mr'], 'margin-bottom': ['mb'], 'margin-left': ['ml'] };
  const sided = (hits) => ({ ...env(hits), expand: (n) => SIDES[n] || [n] });

  it('resolveProp_LongaImportanteSozinha_NaoVenceOAtalho', () => {
    const e = sided(['.a', '.a.b']), css = '.a{margin-bottom:8px!important}\n.a.b{margin:4px}', h = hitsOf(css, e);
    const r = core.resolveProp(h, 'margin', e);
    expect([name(r.winner), r.losers[0].reason]).toEqual(['.a.b', 'especificidade']);
    expect(h.map((x) => core.wouldWin(h, x.block, 'margin', e))).toEqual([false, true]);
    expect(name(core.resolveProp(h, 'margin-bottom', e).winner)).toBe('.a');
    const alone = hitsOf('.a{margin-bottom:8px!important}', e);
    expect(name(core.resolveProp(alone, 'margin', e).winner)).toBe('.a');
    expect(core.wouldWin(alone, alone[0].block, 'margin', e)).toBe(true);
  });

  it('matchBlocks_FilhoUnicoDoBody_IgnoraAsRegrasDaPagina', () => {
    const css = 'body{top:0}\n:root{top:0}\n:is(html, body){top:0}\nbody .a{top:0}\nbody, .b{top:0}\n*{top:0}';
    const blocks = (facts) => core.matchBlocks(core.buildOrigin([{ file: 'a.css', text: css }], { soloRoot: true }), { id: '', classes: ['a', 'b', '__layers-root'], tag: 'div', ...facts }, { ...env([]), matches: () => true }).map((h) => h.block.ord + ' ' + h.sel.selector).sort();
    expect(blocks({ notPage: true })).toEqual(['3 body .a', '4 .b', '5 *']);
    expect(blocks({})).toContain('0 body');
  });

  it('resolveProp_VencedoraImportante_DizQueE', () => {
    const e = env(['.a', '.b']);
    expect(core.resolveProp(hitsOf('.a{top:0 !important}\n.b{top:1px}', e), 'top', e).important).toBe(true);
    expect(core.resolveProp(hitsOf('.a{margin-top:0 !important;margin:1px}', e), 'margin', e).important).toBe(false);
    expect(core.resolveProp(hitsOf('.a{left:0}', e), 'top', e).important).toBe(false);
  });

  it('resolveProp_LongasImportantesCobremOAtalho_Vencem', () => {
    const e = sided(['.a', '.a.b']), all = 'margin-top:1px!important;margin-right:1px!important;margin-bottom:1px!important';
    const at = (decls) => { const h = hitsOf('.a{' + decls + '}\n.a.b{margin:4px}', e); return [name(core.resolveProp(h, 'margin', e).winner), core.wouldWin(h, h[0].block, 'margin', e)]; };
    expect(at(all + ';margin-left:1px!important')).toEqual(['.a', true]);
    expect(at(all + ';margin-left:1px')).toEqual(['.a.b', false]);
    expect(at('margin:1px!important;margin-left:2px')).toEqual(['.a', true]);
  });

  it('resolveProp_InlineComLongaImportante_NaoVenceOAtalhoImportante', () => {
    const e = sided(['.a']), h = hitsOf('.a{margin:0!important}', e), inline = [{ name: 'margin-bottom', value: '8px', important: true }];
    expect(name(core.resolveProp(h, 'margin', e, inline).winner)).toBe('.a');
    expect(core.wouldWin(h, h[0].block, 'margin', e, inline)).toBe(true);
    expect(core.resolveProp(h, 'margin-bottom', e, inline).inline).toBe(true);
  });

  it('ownRule_BlocoAninhadoNaPropriaRegra_EmpateFicaComODeFora', () => {
    const e = env(['.a']), h = hitsOf('.a{left:0; @media (min-width:1px){top:0}}', e);
    expect(core.ownRule(h).block.ord).toBe(0);
    expect(core.ownRule(h, 'width', e).block.ord).toBe(0);
    expect(core.ownRule(hitsOf('.a{left:0}\n.a{top:0}', e)).block.ord).toBe(1);
  });

  it('buildOrigin_CamadasAnonimasNoMesmoArquivo_NomesDiferentes', () => {
    const css = '@layer m{.a{left:0}} @layer{.a{top:0}}', e = env(['.a']);
    const o = core.buildOrigin([{ file: 'm.html', text: css }, { file: 'm.html', text: css }]);
    expect([0, 1, 2, 3].map((i) => o.block('m.html', i).layerKey)).toEqual(['m', 'm.html#1', 'm', 'm.html#2']);
    const h = core.matchBlocks(o, { id: '', classes: ['a'], tag: 'div' }, e);
    // 'm.html#1' is not a child of layer 'm', and 'm' keeps its first position
    expect(h.map((x) => x.block.ord)).toEqual([0, 2, 1, 3]);
    expect(core.resolveProp(h, 'top', e).winner.block.ord).toBe(3);
  });

  it('buildOrigin_OrdemDasCamadas_ValeEntreFolhas', () => {
    const o = core.buildOrigin([{ file: 'o.css', text: '@layer x, y;' }, { file: 'y.css', text: '@layer y{.a{top:0}}' }, { file: 'x.css', text: '@layer x{.a{top:1px}}' }]);
    const e = env(['.a']);
    expect(core.resolveProp(core.matchBlocks(o, { id: '', classes: ['a'], tag: 'div' }, e), 'top', e).winner.block.file).toBe('y.css');
  });

  it('buildOrigin_Find_PrimeiroBlocoDaOrigem', () => {
    const o = core.buildOrigin([{ file: 'a.css', text: '.n, .a{top:0}.a{left:0}', lineOffset: 4 }]);
    expect(o.find('a.css|.a|5').ord).toBe(0);
    expect([o.find('a.css|.a|1'), o.block('a.css', 2), o.block('z.css', 0), o.block('a.css', null)]).toEqual([null, null, null, null]);
  });

  it('buildOrigin_SoloRoot_ChegaAoMatch', () => {
    const o = core.buildOrigin([{ file: 'a.css', text: 'body > .x{top:0}' }], { soloRoot: true });
    expect(o.block('a.css', 0).sels[0]).toMatchObject({ match: '.x.__layers-root', full: 'body > .x' });
  });

  it('matchBlocks_Baldes_SoTestaOsDoElementoEValidaUmaVezPorBloco', () => {
    const css = '#i .q{top:0}\n.q #i{top:0}\n.sm\\:x{top:0}\nDIV:hover{top:0}\np{top:0}\n[x]{top:0}\n.constructor{top:0}\n.sm\\:x, div{left:0}\n:is(.p){top:0}';
    const seen = [], checked = [];
    const e = { ...env([]), matches: (s) => { seen.push(s); return true; }, valid: (s) => { checked.push(s); return true; } };
    const o = core.buildOrigin([{ file: 'a.css', text: css }]), facts = { id: 'i', classes: ['sm:x'], tag: 'div' };
    const h = core.matchBlocks(o, facts, e);
    expect([...seen].sort()).toEqual(['.q #i', '.sm\\:x', '.sm\\:x', ':is(.p)', 'DIV:is(:hover, [data-layers-force~="hover"])', '[x]', 'div'].sort());
    expect(h.length).toBe(6);
    core.matchBlocks(o, facts, e);
    expect(checked.length).toBe(6);
    expect(checked).toContain('.sm\\:x, div');
  });

  it('matchBlocks_Universal_SoSeTodosOsQueCasamForem', () => {
    const css = '*, .a{top:0}', U = ':where(.__layers-root, .__layers-root *)';
    expect(hitsOf(css, env([U])).map((h) => h.universal)).toEqual([true]);
    expect(hitsOf(css, env([U, '.a'])).map((h) => h.universal)).toEqual([false]);
  });

  it('commonBlocks_AninhadaECamada_ComparaOPaiEACamada', () => {
    const o = (text) => core.buildOrigin([{ file: 'a.css', text }]);
    expect(core.commonBlocks(o('.a{.x{top:0}}'), o('.a{}.x{top:0}'), 'a.css')).toBe(1);
    expect(core.commonBlocks(o('@layer p{.a{}}'), o('@layer q{.a{}}'), 'a.css')).toBe(0);
    expect(core.commonBlocks(o('.a{}'), o('.a{}'), 'b.css')).toBe(0);
  });
});

describe('HostAttrsFromHtml', () => {
  const at = (name, value) => ({ name, value });

  it('HostAttrsFromHtml_AllowlistDeAtributos_MantemDataLangDir', () => {
    const r = core.hostAttrsFromHtml([at('data-theme', 'light'), at('lang', 'pt-BR'), at('dir', 'ltr'), at('class', 'dark x-1'),
      at('onclick', 'a()'), at('data-src', 'y'), at('data-layers-frozen', 'z'), at('id', 'i')]);
    expect(r.attrs).toEqual([at('data-theme', 'light'), at('lang', 'pt-BR'), at('dir', 'ltr'), at('class', 'dark x-1')]);
    expect(r.vars).toEqual([]);
  });

  it('HostAttrsFromHtml_StyleComUrlOuExpression_DescartaADeclaracao', () => {
    const r = core.hostAttrsFromHtml([at('style', '--a:#fff;--b:url(http://x/y);--c: expression(1);color:red')]);
    expect(r.vars).toEqual([at('--a', '#fff')]);
    expect(r.attrs).toEqual([]);
  });

  it('HostAttrsFromHtml_ValorQueFechaOuAbreBloco_DescartaADeclaracao', () => {
    const r = core.hostAttrsFromHtml([at('style', '--a:red}body{display:none;--b:1 !important;--c:<x;--ok:#000')]);
    expect(r.vars).toEqual([at('--ok', '#000')]);
  });

  it('HostAttrsFromHtml_ClassComCaractereFora_DescartaOAtributo', () => {
    expect(core.hostAttrsFromHtml([at('class', 'a"b')]).attrs).toEqual([]);
    expect(core.hostAttrsFromHtml([at('class', 'a<b')]).attrs).toEqual([]);
  });

  it('HostAttrsFromHtml_SemAtributos_DevolveListasVazias', () => {
    expect(core.hostAttrsFromHtml([])).toEqual({ attrs: [], vars: [] });
    expect(core.hostAttrsFromHtml(undefined)).toEqual({ attrs: [], vars: [] });
  });
});

describe('IsUtilitySheet', () => {
  it('DiretivaTailwind_Marca', () => {
    expect(core.isUtilitySheet('@tailwind base;\n@tailwind utilities;')).toBe(true);
  });

  it('FolhaDeUtilitarios_Marca', () => {
    expect(core.isUtilitySheet(fixture('tailwind/utilities.css'))).toBe(true);
  });

  it('LayerUtilitiesAutoral_NaoMarca', () => {
    // uma folha autoral pode declarar a camada com duas regras; marcar por causa disso
    // desabilitaria Aplicar sem motivo
    expect(core.isUtilitySheet('@layer utilities { .p-1 { padding: 1px } }')).toBe(false);
    expect(core.isUtilitySheet(fixture('nested-oklch/style.css'))).toBe(false);
  });

  it('FolhaAutoral_NaoMarca', () => {
    expect(core.isUtilitySheet(fixture('traval/src/styles/components.css'))).toBe(false);
    expect(core.isUtilitySheet(fixture('axai/wwwroot/painel.css'))).toBe(false);
    expect(core.isUtilitySheet(fixture('plain-css/style.css'))).toBe(false);
  });
});

describe('OpenZip', () => {
  const evil = () => {
    const b = fs.readFileSync(new URL('../fixtures/zip/evil.zip', import.meta.url));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  };

  it('EntradaComTravessia_Rejeita', async () => {
    const { files, skipped } = await core.openZip(evil());
    // o vetor real: um .zip que o usuario baixou pode trazer caminhos que saem da pasta
    expect(skipped).toContain('../../evil.css');
    expect(skipped).toContain('/abs.css');
    expect(skipped).toContain('C:\\win.css');
    expect([...files.keys()]).not.toContain('../../evil.css');
  });

  it('DeflateRaw_Descomprime', async () => {
    const { files } = await core.openZip(evil());
    expect([...files.keys()].sort()).toEqual(['index.html', 'layers.json', 'ok/nested.css', 'style.css']);
    expect(new TextDecoder().decode(files.get('style.css'))).toContain('.box { padding: 20px;');
    expect(JSON.parse(new TextDecoder().decode(files.get('layers.json'))).name).toBe('Zip de teste');
  });

  it('NaoEhZip_Erro', async () => {
    await expect(core.openZip(new TextEncoder().encode('isto nao e um zip').buffer)).rejects.toThrow(/nao parece um \.zip/);
  });
});

describe('ZipRoot', () => {
  it('ManifestoNaRaiz_SemPrefixo', () => {
    expect(core.zipRoot(new Map([['layers.json', 1], ['index.html', 1]]))).toBe('');
  });

  it('PastaUnicaNoTopo_ViraRaiz', () => {
    // baixar um repositorio do GitHub embrulha tudo em '<repo>-<ref>/'
    const m = new Map([['Layers-develop/layers.json', 1], ['Layers-develop/index.html', 1]]);
    expect(core.zipRoot(m)).toBe('Layers-develop/');
  });

  it('VariasPastasNoTopo_SemPrefixo', () => {
    const m = new Map([['a/layers.json', 1], ['b/x.css', 1]]);
    expect(core.zipRoot(m)).toBe('');
  });

  it('PastaUnicaSemManifesto_SemPrefixo', () => {
    expect(core.zipRoot(new Map([['so-css/x.css', 1]]))).toBe('');
  });
});

// Storage de mentira: os mesmos 4 metodos que o localStorage expoe, o suficiente para
// migrateConfig/readConfig/writeConfig rodarem sem DOM.
const fakeStorage = (seed) => {
  const m = new Map(Object.entries(seed || {}));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    keys: () => [...m.keys()],
    raw: m,
  };
};

describe('MigrateConfig', () => {
  it('TresChavesAtuais_ProduzLayersV1', () => {
    const s = fakeStorage({
      'layers-cfg': JSON.stringify({ theme: 'Bright · 1 Papel', fontScale: 1.2, lixo: 1 }),
      'layers-hist': JSON.stringify([{ id: 'folder:Traval', kind: 'folder', name: 'Traval', pinned: true }]),
      'layers-inter-size': JSON.stringify({ w: 620, h: 300, split: 240 }),
    });
    const cfg = core.migrateConfig(s);

    expect(cfg.ui.theme).toBe('Bright · 1 Papel');
    expect(cfg.ui.fontScale).toBe(1.2);
    expect(cfg.ui.lixo).toBeUndefined();
    expect(cfg.ui.interSize).toEqual({ w: 620, h: 300, split: 240 });
    expect(cfg.projects).toHaveLength(1);
    expect(cfg.projects[0].id).toBe('folder:Traval');
    expect(cfg.session.lastProjectId).toBeNull();

    expect(JSON.parse(s.getItem('layers/v1/meta')).schema).toBe(1);
    expect(JSON.parse(s.getItem('layers/v1/ui')).theme).toBe('Bright · 1 Papel');
    expect(JSON.parse(s.getItem('layers/v1/projects'))).toHaveLength(1);
  });

  it('ChavesAntigas_NaoSaoApagadas', () => {
    // removidas na v2.26 com uma linha no CHANGELOG, nao aqui: um downgrade do index.html
    // ainda precisa encontrar o que era dele.
    const s = fakeStorage({ 'layers-cfg': JSON.stringify({ theme: 'Dark' }) });
    core.migrateConfig(s);
    expect(s.getItem('layers-cfg')).toBe(JSON.stringify({ theme: 'Dark' }));
    expect(JSON.parse(s.getItem('layers/v1/meta')).migratedFrom).toContain('layers-cfg');
  });

  it('MigrateConfig_LogoGradAntigo_NaoMigra', () => {
    const s = fakeStorage({ 'layers-cfg': JSON.stringify({ theme: 'Dark', logoGrad: 'x' }) });
    expect(core.migrateConfig(s).ui).toEqual({ theme: 'Dark' });
  });

  it('JaMigrado_NaoRefaz', () => {
    const s = fakeStorage({
      'layers/v1/meta': JSON.stringify({ schema: 1, savedAt: 1 }),
      'layers/v1/ui': JSON.stringify({ theme: 'Dark' }),
      'layers-cfg': JSON.stringify({ theme: 'Bright · 1 Papel' }),
    });
    const cfg = core.migrateConfig(s);
    expect(cfg.ui.theme).toBe('Dark');
    expect(JSON.parse(s.getItem('layers/v1/meta')).savedAt).toBe(1);
  });

  it('StorageVazio_ProduzConfigVazia', () => {
    const s = fakeStorage();
    const cfg = core.migrateConfig(s);
    expect(cfg.ui).toEqual({});
    expect(cfg.projects).toEqual([]);
    expect(cfg.session.lastProjectId).toBeNull();
  });

  it('StorageQueLanca_NaoQuebra', () => {
    const s = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('bloqueado'); } };
    expect(() => core.migrateConfig(s)).not.toThrow();
    expect(core.migrateConfig(s).projects).toEqual([]);
  });
});

describe('WriteConfig', () => {
  it('LastProjectIdNull_Persiste', () => {
    // null e valor legitimo: significa 'nenhum projeto', e reabrir vazio e o esperado.
    const s = fakeStorage();
    core.writeConfig(s, { ui: { theme: 'Dark' }, projects: [], session: { lastProjectId: null, selId: '3', isoId: null } });
    const back = core.readConfig(s);
    expect(back.session.lastProjectId).toBeNull();
    expect('lastProjectId' in back.session).toBe(true);
    expect(back.session.selId).toBe('3');
  });

  it('RoundTrip_PreservaUiProjectsSession', () => {
    const s = fakeStorage();
    const cfg = {
      ui: { theme: 'Gray · 1 Grafite', wireAlpha: 35, interSize: { w: 580, h: 0, split: 210 } },
      projects: [{ id: 'zip:x.zip', kind: 'zip', name: 'x.zip', pinned: false }],
      session: { lastProjectId: 'zip:x.zip', selId: '0', isoId: null, camera: { yaw: 12, tilt: -4, zoom: 1.5, panX: 3, panY: 0, flat: true } },
    };
    core.writeConfig(s, cfg);
    expect(core.readConfig(s)).toEqual(cfg);
  });

  it('DepoisDaMigracao_PreservaMigratedFrom', () => {
    // a primeira gravacao comum vem 400 ms depois da migracao: nao pode apagar o registro
    const s = fakeStorage({ 'layers-cfg': JSON.stringify({ theme: 'Dark' }) });
    const cfg = core.migrateConfig(s);
    core.writeConfig(s, cfg);
    expect(JSON.parse(s.getItem('layers/v1/meta')).migratedFrom).toContain('layers-cfg');
  });

  it('JsonCorrompido_CaiParaVazio', () => {
    const s = fakeStorage({ 'layers/v1/ui': '{nao é json', 'layers/v1/projects': 'null' });
    const back = core.readConfig(s);
    expect(back.ui).toEqual({});
    expect(back.projects).toEqual([]);
  });
});

describe('ExportConfig', () => {
  it('SchemaEData_NoArquivo', () => {
    const blob = core.exportConfig({ ui: { theme: 'Dark' }, projects: [], session: { lastProjectId: null } });
    expect(blob.schema).toBe(1);
    expect(typeof blob.exportedAt).toBe('string');
    expect(blob.ui.theme).toBe('Dark');
  });

  it('SessaoFicaDeFora_DoArquivo', () => {
    // o import descarta sessao por contrato; exportar camera e ultimo projeto seria dado morto
    const blob = core.exportConfig({ ui: {}, projects: [], session: { lastProjectId: 'folder:X' } });
    expect('session' in blob).toBe(false);
  });

  it('SessaoDoArquivo_Ignorada', () => {
    const atual = { ui: {}, projects: [], session: { lastProjectId: 'folder:Traval', selId: '7' } };
    const out = core.importConfig({ schema: 1, ui: {}, session: { lastProjectId: 'folder:Outro', selId: '1' } }, atual);
    expect(out.session).toEqual(atual.session);
  });

  it('UiNaoObjeto_MantemALocal', () => {
    const atual = { ui: { theme: 'Dark' }, projects: [], session: {} };
    expect(core.importConfig({ schema: 1, ui: 'nao é objeto' }, atual).ui).toEqual({ theme: 'Dark' });
  });

  it('SchemaErrado_Recusa', () => {
    expect(() => core.importConfig({ schema: 2 }, { ui: {}, projects: [] })).toThrow();
    expect(() => core.importConfig(null, { ui: {}, projects: [] })).toThrow();
  });

  it('MergePorId_PreservaPinned', () => {
    const atual = { ui: { theme: 'Dark' }, projects: [{ id: 'folder:Traval', kind: 'folder', name: 'Traval', pinned: true, last: 9 }], session: {} };
    const arquivo = { schema: 1, ui: { theme: 'Bright · 1 Papel' }, projects: [{ id: 'folder:Traval', kind: 'folder', name: 'Traval', pinned: false, last: 1 }, { id: 'zip:novo.zip', kind: 'zip', name: 'novo.zip' }] };
    const out = core.importConfig(arquivo, atual);
    expect(out.ui.theme).toBe('Bright · 1 Papel');
    expect(out.projects.find(p => p.id === 'folder:Traval').pinned).toBe(true);
    expect(out.projects.find(p => p.id === 'zip:novo.zip')).toBeTruthy();
  });

  it('SemProjects_MantemOsAtuais', () => {
    const atual = { ui: {}, projects: [{ id: 'folder:A', name: 'A' }], session: {} };
    const out = core.importConfig({ schema: 1, ui: { theme: 'Dark' } }, atual);
    expect(out.projects).toHaveLength(1);
  });
});

describe('DeriveManifest', () => {
  it('LinkExterno_UsaComoStyles', () => {
    const files = [
      { path: 'index.html', kind: 'html', text: '<html><head><link rel="stylesheet" href="styles.css"></head><body><div>a</div><div>b</div></body></html>' },
      { path: 'styles.css', kind: 'css', text: 'body{}' }
    ];
    const out = core.deriveManifest(files);
    expect(out.mock).toBe('index.html');
    expect(out.base).toBe('');
    expect(out.styles).toEqual(['styles.css']);
    expect(out.classification).toBe('HTML estático');
  });

  it('StyleInlineSemCssExterno_StylesVazio', () => {
    const files = [
      { path: 'index.html', kind: 'html', text: '<html><head><style>.a{color:red}</style></head><body><div>a</div><div>b</div></body></html>' }
    ];
    const out = core.deriveManifest(files);
    expect(out.mock).toBe('index.html');
    expect(out.styles).toEqual([]);
    expect(out.classification).toBe('HTML único com <style> inline');
  });

  it('MultiplosHtml_VenceMaisElementos', () => {
    const files = [
      { path: 'a.html', kind: 'html', text: '<body><div>a</div></body>' },
      { path: 'sub/b.html', kind: 'html', text: '<body><div>a</div><div>b</div><div>c</div></body>' }
    ];
    const out = core.deriveManifest(files);
    expect(out.mock).toBe('b.html');
    expect(out.base).toBe('sub');
  });

  it('MultiplosHtml_EmpateDesempataPorCaminhoCurto', () => {
    const files = [
      { path: 'sub/longo.html', kind: 'html', text: '<body><div>a</div><div>b</div></body>' },
      { path: 'a.html', kind: 'html', text: '<body><div>a</div><div>b</div></body>' }
    ];
    const out = core.deriveManifest(files);
    expect(out.mock).toBe('a.html');
    expect(out.base).toBe('');
  });

  it('NenhumHtml_MockNulo', () => {
    const files = [{ path: 'style.css', kind: 'css', text: 'body{}' }];
    const out = core.deriveManifest(files);
    expect(out.mock).toBeNull();
    expect(out.styles).toEqual([]);
    expect(out.classification).toBe('nenhum HTML com corpo');
  });

  it('CssReferenciadoAusente_Filtrado', () => {
    const files = [
      { path: 'index.html', kind: 'html', text: '<html><head><link rel="stylesheet" href="missing.css"></head><body><div>a</div></body></html>' }
    ];
    const out = core.deriveManifest(files);
    expect(out.styles).toEqual([]);
  });

  it('MockEmSubpasta_DerivaBase', () => {
    const files = [
      { path: 'src/ui/shell.html', kind: 'html', text: '<html><head><link rel="stylesheet" href="layout.css"></head><body><div>a</div></body></html>' },
      { path: 'src/ui/layout.css', kind: 'css', text: 'body{}' }
    ];
    const out = core.deriveManifest(files);
    expect(out.base).toBe('src/ui');
    expect(out.mock).toBe('shell.html');
    expect(out.styles).toEqual(['layout.css']);
  });

  it('PastaLayers_BaseVaziaMockCompleto', () => {
    const files = [
      { path: 'layers/mock.html', kind: 'html', text: '<html><head><link rel="stylesheet" href="mock.css"></head><body><div>a</div></body></html>' },
      { path: 'layers/mock.css', kind: 'css', text: 'body{}' }
    ];
    const out = core.deriveManifest(files);
    expect(out.base).toBe('');
    expect(out.mock).toBe('layers/mock.html');
    expect(out.styles).toEqual(['layers/mock.css']);
  });

  it('HrefExternoOuDataOuQuery_Filtrado', () => {
    const files = [
      { path: 'index.html', kind: 'html', text: '<html><head>' +
        '<link rel="stylesheet" href="https://cdn.example/x.css">' +
        '<link rel="stylesheet" href="//cdn.example/y.css">' +
        '<link rel="stylesheet" href="data:text/css;base64,AAAA">' +
        '<link rel="stylesheet" href="local.css?v=2">' +
        '</head><body><div>a</div></body></html>' },
      { path: 'local.css', kind: 'css', text: 'body{}' }
    ];
    const out = core.deriveManifest(files);
    expect(out.styles).toEqual(['local.css']);
  });

  it('HrefForaDoBase_Descartado', () => {
    const files = [
      { path: 'src/ui/shell.html', kind: 'html', text: '<html><head><link rel="stylesheet" href="../../shared.css"></head><body><div>a</div></body></html>' },
      { path: 'shared.css', kind: 'css', text: 'body{}' }
    ];
    const out = core.deriveManifest(files);
    expect(out.base).toBe('src/ui');
    expect(out.styles).toEqual([]);
  });

  it('HrefAbsoluto_Recusado', () => {
    const files = [
      { path: 'index.html', kind: 'html', text: '<html><head><link rel="stylesheet" href="/shared.css"></head><body><div>a</div></body></html>' },
      { path: 'shared.css', kind: 'css', text: 'body{}' }
    ];
    const out = core.deriveManifest(files);
    expect(out.styles).toEqual([]);
  });

  it('CorpoShell_Classifica', () => {
    const files = [
      { path: 'index.html', kind: 'html', text: '<html><body><div id="app"></div></body></html>' }
    ];
    const out = core.deriveManifest(files);
    expect(out.classification).toBe('shell de app (precisa de snapshot)');
    expect(out.mock).toBe('index.html');
  });
});

describe('ShouldAutoCreate', () => {
  it('NotFoundComPasta_True', () => {
    expect(core.shouldAutoCreate({ name: 'NotFoundError' }, true)).toBe(true);
  });

  it('NotFoundSemPasta_False', () => {
    expect(core.shouldAutoCreate({ name: 'NotFoundError' }, false)).toBe(false);
  });

  it('TypeMismatch_False', () => {
    expect(core.shouldAutoCreate({ name: 'TypeMismatchError' }, true)).toBe(false);
  });

  it('NotAllowed_False', () => {
    expect(core.shouldAutoCreate({ name: 'NotAllowedError' }, true)).toBe(false);
  });

  it('ErroGenericoOrigemReadOnly_False', () => {
    expect(core.shouldAutoCreate(new Error('404 layers.json'), true)).toBe(false);
  });

  it('ErroNulo_False', () => {
    expect(core.shouldAutoCreate(null, true)).toBe(false);
  });
});

describe('StaleFiles', () => {
  it('StaleFiles_SemMudanca_RetornaVazio', () => {
    expect(core.staleFiles({ 'a.css': 1, 'b.css': 2 }, { 'a.css': 1, 'b.css': 2 })).toEqual([]);
  });

  it('StaleFiles_MtimeDiferente_RetornaPath', () => {
    expect(core.staleFiles({ 'a.css': 1, 'b.css': 2 }, { 'a.css': 1, 'b.css': 3 })).toEqual(['b.css']);
  });

  it('StaleFiles_Missing_RetornaPath', () => {
    expect(core.staleFiles({ 'a.css': 1 }, { 'a.css': 'missing' })).toEqual(['a.css']);
  });

  it('StaleFiles_Indeterminado_Ignora', () => {
    expect(core.staleFiles({ 'a.css': 1 }, {})).toEqual([]);
  });

  it('StaleFiles_CurrentComExtra_Ignora', () => {
    expect(core.staleFiles({ 'a.css': 1 }, { 'a.css': 1, 'novo.css': 9 })).toEqual([]);
  });
});

describe('HasUnsaved', () => {
  it('HasUnsaved_SoCodeBuf_RetornaTrue', () => {
    expect(core.hasUnsaved([], { 'a.css': 'x' })).toBe(true);
  });

  it('HasUnsaved_BufSemChanges_RetornaFalse', () => {
    expect(core.hasUnsaved([], {})).toBe(false);
  });

  it('HasUnsaved_SoChanges_RetornaTrue', () => {
    expect(core.hasUnsaved([{ id: 1 }], {})).toBe(true);
  });
});

describe('PickWatched', () => {
  it('PickWatched_ArtefatosDesignDraft_Excluidos', () => {
    const mtimes = { 'a.css': 1, '.design-draft.css': 2, '.design-history/x': 3 };
    expect(core.pickWatched(mtimes, ['a.css'])).toEqual({ 'a.css': 1 });
  });

  it('PickWatched_PathAusenteNoMapa_Ignora', () => {
    expect(core.pickWatched({ 'a.css': 1 }, ['a.css', 'b.css', undefined, null])).toEqual({ 'a.css': 1 });
  });
});

// Template dc: o runtime carimba data-dc-tpl="N" em cada elemento em ordem de documento.
// O mapper tem de contar igual, so olhando o texto, para achar o style="" de cada elemento.
const dcSrc = (body) => '<!doctype html><html><head></head>\n<x-dc>\n' + body + '\n</x-dc>\n<script>var a = "<b>" < 1;</script>';
const tagsOf = (map) => map.map((e) => e.tag);

describe('MapDcTemplate', () => {
  it('TemplateSimples_IndicesETagsEmOrdem', () => {
    const map = core.mapDcTemplate(dcSrc('<div class="a" style="padding:8px">\n <span>oi</span>\n <input type="text">\n</div>'));
    expect(tagsOf(map)).toEqual(['div', 'span', 'input']);
    expect(map.map((e) => e.tplId)).toEqual([0, 1, 2]);
  });

  it('SemBlocoDc_RetornaVazio', () => {
    expect(core.mapDcTemplate('<html><body><div style="a:b"></div></body></html>')).toEqual([]);
  });

  it('ScriptDepoisDoBloco_NaoEntraNoMapa', () => {
    const map = core.mapDcTemplate(dcSrc('<div></div>'));
    expect(tagsOf(map)).toEqual(['div']);
  });

  it('AtributoComGtEmAspas_NaoQuebraTokenizacao', () => {
    const map = core.mapDcTemplate(dcSrc('<div title="a > b" style="margin:1px"><p style="{{ x > y }}">t</p></div>'));
    expect(tagsOf(map)).toEqual(['div', 'p']);
  });

  it('ComentarioStyleETextarea_NaoContamContagem', () => {
    const map = core.mapDcTemplate(dcSrc(
      '<!-- <div> --><helmet><style>.a > b { color: red }\n<i>x</i></style></helmet>' +
      '<textarea value="{{ v }}"><b>cru</b></textarea><section></section>'));
    expect(tagsOf(map)).toEqual(['helmet', 'style', 'textarea', 'section']);
  });

  it('SvgAutoFechado_ContaComoElemento', () => {
    const map = core.mapDcTemplate(dcSrc('<svg viewBox="0 0 1 1"><path d="M0 0"/><circle r="1"/></svg><b></b>'));
    expect(tagsOf(map)).toEqual(['svg', 'path', 'circle', 'b']);
  });

  it('AtributoNaoQuotado_NaoQuebraTokenizacao', () => {
    const map = core.mapDcTemplate(dcSrc('<div id=a class=b style="x:1"><i></i></div>'));
    expect(tagsOf(map)).toEqual(['div', 'i']);
  });

  it('TemplateAninhado_NaoContaElementosDoConteudo', () => {
    // o runtime so carimba childNodes; o conteudo de <template> mora em .content e fica sem carimbo
    const src = dcSrc('<div><template><span style="color:red">h</span></template><span style="color:blue">v</span></div>');
    const map = core.mapDcTemplate(src);
    expect(tagsOf(map)).toEqual(['div', 'template', 'span']);
    expect(src.slice(map[2].styleRange[0], map[2].styleRange[1])).toBe('color:blue');
  });

  it('TemplatesAninhadosEntreSi_ContaSoAExterna', () => {
    const map = core.mapDcTemplate(dcSrc('<template><template><i></i></template><b></b></template><u></u>'));
    expect(tagsOf(map)).toEqual(['template', 'u']);
  });

  it('TagComNomeDeObjectPrototype_ContaComoElemento', () => {
    const map = core.mapDcTemplate(dcSrc('<div><constructor></constructor><tostring></tostring></div>'));
    expect(tagsOf(map)).toEqual(['div', 'constructor', 'tostring']);
  });

  it('HtmlHeadBodyDentroDoBloco_NaoContam', () => {
    const map = core.mapDcTemplate(dcSrc('<body><div></div></body>'));
    expect(tagsOf(map)).toEqual(['div']);
  });

  it('StyleRange_ApontaParaOValorEntreAspas', () => {
    const src = dcSrc('<div style="padding:8px;color:red"></div><p style=\'margin:0\'></p><b></b>');
    const [d, p, b] = core.mapDcTemplate(src);
    expect(src.slice(d.styleRange[0], d.styleRange[1])).toBe('padding:8px;color:red');
    expect(src.slice(p.styleRange[0], p.styleRange[1])).toBe('margin:0');
    expect(b.styleRange).toBeNull();
  });

  it('Line_ContaLinhasDoArquivoInteiro', () => {
    const map = core.mapDcTemplate(dcSrc(['<div>', ' <span></span>', '', ' <b></b></div>'].join('\n')));
    // dcSrc abre o bloco na linha 2: doctype na 1, <x-dc> na 2, primeiro filho na 3
    expect(map.map((e) => e.line)).toEqual([3, 4, 6]);
  });

  it('Entrada_SoCamposConsumidos_StyleAindaDetectado', () => {
    const [d] = core.mapDcTemplate(dcSrc('<div CLASS="a" data-X="1" STYLE="a:b"></div>'));
    expect(Object.keys(d).sort()).toEqual(['line', 'styleRange', 'tag', 'tplId']);
    expect(d.styleRange).not.toBeNull();
  });
});

describe('StyleDecls', () => {
  it('Declaracoes_RetornaPropValorEBinding', () => {
    const s = dcSrc('<div style="color:red; Padding : 8px ;margin:{{ m }}px"></div>');
    const out = core.styleDecls(s, core.mapDcTemplate(s)[0].styleRange);
    expect(out).toEqual([
      { prop: 'color', value: 'red', binding: false },
      { prop: 'padding', value: '8px', binding: false },
      { prop: 'margin', value: '{{ m }}px', binding: true }
    ]);
  });

  it('SemRange_RetornaListaVazia', () => {
    expect(core.styleDecls('<div></div>', null)).toEqual([]);
  });
});

describe('StyleDeclAt', () => {
  const at = (attr) => { const s = dcSrc('<div style="' + attr + '"></div>'); return [s, core.mapDcTemplate(s)[0].styleRange]; };

  it('PropExistente_RetornaValorSemEspacos', () => {
    const [s, r] = at('color:red; padding : 8px ;margin:0');
    expect(core.styleDeclAt(s, r, 'padding')).toEqual({ value: '8px', binding: false });
  });

  it('PropAusente_RetornaNulo', () => {
    const [s, r] = at('color:red');
    expect(core.styleDeclAt(s, r, 'padding')).toBeNull();
  });

  it('PropComBinding_MarcaBinding', () => {
    const [s, r] = at('padding:{{ p }}px;color:red');
    expect(core.styleDeclAt(s, r, 'padding').binding).toBe(true);
  });

  it('PontoEVirgulaDentroDeUrl_NaoDivideDeclaracao', () => {
    const [s, r] = at('background:url(data:image/png;base64,AAA);color:red');
    expect(core.styleDeclAt(s, r, 'color').value).toBe('red');
  });
});

describe('PatchAttrAt', () => {
  const at = (attr, q) => { const s = dcSrc('<div style=' + (q || '"') + attr + (q || '"') + '></div>'); return [s, core.mapDcTemplate(s)[0].styleRange]; };

  it('StyleExistente_PreservaOrdemEEspacos', () => {
    const [s, r] = at('color:red; padding : 8px ;margin:0');
    const out = core.patchAttrAt(s, r, 'padding', '8px', '12px');
    expect(out.ok).toBe(true);
    expect(out.text).toBe(s.replace('padding : 8px ;', 'padding : 12px ;'));
  });

  it('ValorDivergente_RecusaSemAlterarTexto', () => {
    const [s, r] = at('padding:8px');
    const out = core.patchAttrAt(s, r, 'padding', '9px', '12px');
    expect(out.ok).toBe(false);
    expect(out.code).toBe('SOURCE_CHANGED');
    expect(out.text).toBeUndefined();
  });

  it('PropAusente_RecusaSourceChanged', () => {
    const [s, r] = at('color:red');
    expect(core.patchAttrAt(s, r, 'padding', '8px', '12px').code).toBe('SOURCE_CHANGED');
  });

  it('ValorComBinding_RecusaValueHasBinding', () => {
    const [s, r] = at('padding:{{ p }}px');
    const out = core.patchAttrAt(s, r, 'padding', '{{ p }}px', '12px');
    expect(out.ok).toBe(false);
    expect(out.code).toBe('VALUE_HAS_BINDING');
  });

  it('SemStyleAttr_RecusaNoInlineStyle', () => {
    const out = core.patchAttrAt('<div></div>', null, 'padding', '8px', '12px');
    expect(out.code).toBe('NO_INLINE_STYLE');
  });

  it('ImportantPreservado', () => {
    const [s, r] = at('padding:8px !important');
    expect(core.patchAttrAt(s, r, 'padding', '8px', '12px').text).toContain('padding:12px !important');
  });

  it('NovoValorComAspasDoAtributo_RecusaValueUnsafe', () => {
    const [s, r] = at('font-family:Geist');
    expect(core.patchAttrAt(s, r, 'font-family', 'Geist', '"Geist Mono"').code).toBe('VALUE_UNSAFE');
  });

  it('NovoValorComPontoEVirgulaOuBinding_RecusaValueUnsafe', () => {
    const [s, r] = at('padding:8px');
    expect(core.patchAttrAt(s, r, 'padding', '8px', '1px;color:red').code).toBe('VALUE_UNSAFE');
    expect(core.patchAttrAt(s, r, 'padding', '8px', '{{ x }}').code).toBe('VALUE_UNSAFE');
  });

  it('AspasSimples_AceitaValorComAspasDuplas', () => {
    const [s, r] = at('font-family:Geist', "'");
    expect(core.patchAttrAt(s, r, 'font-family', 'Geist', '"Geist Mono"').text).toContain('font-family:"Geist Mono"');
  });

  it('DcCodes_EnumCongelado', () => {
    expect(Object.isFrozen(core.DC_CODES)).toBe(true);
    const codes = ['VALUE_HAS_BINDING', 'MAP_MISALIGNED', 'SOURCE_CHANGED', 'SOURCE_NOT_CSS', 'HELMET_PLACEHOLDER',
      'SNAPSHOT_STYLE', 'TPL_FANOUT', 'NO_INLINE_STYLE', 'PROP_NOT_INLINE', 'VALUE_UNSAFE'];
    expect(Object.keys(core.DC_CODES).sort()).toEqual([...codes].sort());
    for (const c of codes) expect(core.DC_CODES[c]).toBe(c);
  });
});

describe('CheckDcMap', () => {
  const map = () => core.mapDcTemplate(dcSrc('<div><span></span><input></div>'));

  it('TagsBatem_Ok', () => {
    const out = core.checkDcMap(map(), [{ tplId: 0, tag: 'DIV' }, { tplId: 2, tag: 'input' }]);
    expect(out.ok).toBe(true);
  });

  it('TagDivergente_RetornaMapaDesalinhado', () => {
    const out = core.checkDcMap(map(), [{ tplId: 1, tag: 'div' }]);
    expect(out.ok).toBe(false);
    expect(out.code).toBe('MAP_MISALIGNED');
    expect(out.detail.bad).toEqual([{ tplId: 1, expected: 'span', found: 'div' }]);
  });

  it('TplIdForaDoMapa_RetornaMapaDesalinhado', () => {
    const out = core.checkDcMap(map(), [{ tplId: 9, tag: 'div' }]);
    expect(out.code).toBe('MAP_MISALIGNED');
  });
});

describe('PatchDc', () => {
  const tpl = '<div style="padding:8px;color:red"><span style="margin:0">a</span><i style="width:{{ w }}px"></i><b></b></div>';
  const item = (tplId, prop, to) => ({ tplId, prop, to });

  it('EdicaoValida_AplicaEContaAplicadas', () => {
    const src = dcSrc(tpl);
    const out = core.patchDc(src, src, [item(0, 'padding', '12px')]);
    expect(out.applied).toBe(1);
    expect(out.refused).toEqual([]);
    expect(out.text).toBe(src.replace('padding:8px', 'padding:12px'));
  });

  it('DuasEdicoesNoMesmoElemento_RemapeiaOffsets', () => {
    const src = dcSrc(tpl);
    const out = core.patchDc(src, src, [item(0, 'padding', '12px 16px'), item(0, 'color', 'blue'), item(1, 'margin', '4px')]);
    expect(out.applied).toBe(3);
    expect(out.text).toBe(src.replace('padding:8px;color:red', 'padding:12px 16px;color:blue').replace('margin:0', 'margin:4px'));
  });

  it('TemplateReestruturado_RecusaMapMisaligned', () => {
    const loaded = dcSrc(tpl);
    const fresh = dcSrc('<section>' + tpl + '</section>');
    const out = core.patchDc(loaded, fresh, [item(0, 'padding', '12px')]);
    expect(out.applied).toBe(0);
    expect(out.text).toBe(fresh);
    expect(out.refused[0].code).toBe('MAP_MISALIGNED');
  });

  it('ValorMudouDesdeOLoad_RecusaSourceChanged', () => {
    const loaded = dcSrc(tpl);
    const fresh = loaded.replace('padding:8px', 'padding:9px');
    const out = core.patchDc(loaded, fresh, [item(0, 'padding', '12px')]);
    expect(out.refused[0].code).toBe('SOURCE_CHANGED');
    expect(out.text).toBe(fresh);
  });

  it('PropForaDoStyle_RecusaPropNotInline', () => {
    const src = dcSrc(tpl);
    expect(core.patchDc(src, src, [item(0, 'gap', '4px')]).refused[0].code).toBe('PROP_NOT_INLINE');
  });

  it('ElementoSemStyle_RecusaNoInlineStyle', () => {
    const src = dcSrc(tpl);
    expect(core.patchDc(src, src, [item(3, 'padding', '4px')]).refused[0].code).toBe('NO_INLINE_STYLE');
  });

  it('ValorComBinding_RecusaValueHasBinding', () => {
    const src = dcSrc(tpl);
    expect(core.patchDc(src, src, [item(2, 'width', '10px')]).refused[0].code).toBe('VALUE_HAS_BINDING');
  });

  it('TplIdForaDoMapa_RecusaMapMisaligned', () => {
    const src = dcSrc(tpl);
    expect(core.patchDc(src, src, [item(99, 'padding', '1px')]).refused[0].code).toBe('MAP_MISALIGNED');
  });

  it('TemplateAninhado_EditaOElementoVisivelENaoOEscondido', () => {
    // regressao: o mapa contava o span de dentro do <template>, o runtime nao, e o patch caia no errado
    const src = dcSrc('<div><template><span style="color:red">h</span></template><span style="color:blue">v</span></div>');
    const out = core.patchDc(src, src, [item(2, 'color', 'green')]);
    expect(out.applied).toBe(1);
    expect(out.text).toBe(src.replace('color:blue', 'color:green'));
  });

  it('RecusaParcial_AplicaAsOutrasEDevolveOItemRecusado', () => {
    const src = dcSrc(tpl);
    const out = core.patchDc(src, src, [item(2, 'width', '10px'), item(0, 'padding', '12px')]);
    expect(out.applied).toBe(1);
    expect(out.refused).toHaveLength(1);
    expect(out.refused[0].item.tplId).toBe(2);
    expect(out.text).toContain('padding:12px');
  });
});

describe('ProjectBase', () => {
  it('DirAbsoluto_DevolveRotaCodificada', () => {
    expect(core.projectBase('?project=' + encodeURIComponent('C:\\Development\\Atlas'))).toBe('/@project/C%3A%5CDevelopment%5CAtlas/');
    expect(core.projectBase('?project=%2Fhome%2Fme%2Fapp')).toBe('/@project/%2Fhome%2Fme%2Fapp/');
  });

  it('SemParametroOuRelativo_DevolveNull', () => {
    expect(core.projectBase('')).toBeNull();
    expect(core.projectBase('?project=relativo/pasta')).toBeNull();
  });
});

describe('ProjectRequest', () => {
  it('RotaValida_DevolveDirERel', () => {
    expect(core.projectRequest('/@project/C%3A%5CDevelopment%5CAtlas/web/css/tokens%20x.css?v=1'))
      .toEqual({ dir: 'C:\\Development\\Atlas', rel: 'web/css/tokens x.css' });
  });

  it('Traversal_Rejeita', () => {
    expect(core.projectRequest('/@project/C%3A%5CA/../secret')).toBeNull();
    expect(core.projectRequest('/@project/C%3A%5CA/web/%2e%2e/%2e%2e/secret')).toBeNull();
    expect(core.projectRequest('/@project/C%3A%5CA/web/..%5C..%5Csecret')).toBeNull();
    expect(core.projectRequest('/@project/C%3A%5CA/C%3A%2Fx')).toBeNull();
  });

  it('DirRelativoOuMalformado_Rejeita', () => {
    expect(core.projectRequest('/@project/relativo/x.css')).toBeNull();
    expect(core.projectRequest('/@project/%E0%A4%A/x.css')).toBeNull();
    expect(core.projectRequest('/@project/C%3A%5CA/')).toBeNull();
    expect(core.projectRequest('/fixtures/x.css')).toBeNull();
  });

  it('DirUnc_Rejeita', () => {
    expect(core.projectRequest('/@project/%2F%2Fh%2Fs/x')).toBeNull();
    expect(core.projectRequest('/@project/' + encodeURIComponent('\\\\h\\s') + '/x')).toBeNull();
    expect(core.projectBase('?project=' + encodeURIComponent('//h/s'))).toBeNull();
  });
});

describe('DismissWatch', () => {
  it('Dismiss_NumericMtime_AcceptsNewValue', () => {
    expect(core.dismissWatch({ 'a.css': 1, 'b.css': 2 }, { 'a.css': 1, 'b.css': 9 })).toEqual({ 'a.css': 1, 'b.css': 9 });
  });

  it('Dismiss_MissingFile_StaysWatchedAsMissing', () => {
    expect(core.dismissWatch({ 'a.css': 1 }, { 'a.css': 'missing' })).toEqual({ 'a.css': 'missing' });
  });

  it('Dismiss_PathNotInCurrent_KeepsPreviousValue', () => {
    expect(core.dismissWatch({ 'a.css': 1, 'b.css': 2 }, { 'a.css': 5 })).toEqual({ 'a.css': 5, 'b.css': 2 });
  });

  it('Dismiss_DoesNotMutateInput', () => {
    const w = { 'a.css': 1 };
    core.dismissWatch(w, { 'a.css': 7 });
    expect(w).toEqual({ 'a.css': 1 });
  });
});

describe('StaleFilesAfterMissingDismiss', () => {
  it('StaleFiles_StillMissingAfterDismiss_IsQuiet', () => {
    expect(core.staleFiles({ 'a.css': 'missing' }, { 'a.css': 'missing' })).toEqual([]);
  });

  it('StaleFiles_ReappearsAfterMissingDismiss_IsStale', () => {
    expect(core.staleFiles({ 'a.css': 'missing' }, { 'a.css': 123 })).toEqual(['a.css']);
  });
});

describe('LineDiff', () => {
  const lines = (n, from = 1) => Array.from({ length: n }, (_, i) => 'l' + (from + i)).join('\n');
  const kinds = (d) => d.map((l) => l.kind).join('');

  it('MudancaNoMeio_ContextoDeTresLinhas', () => {
    const a = lines(12);
    const b = a.replace('l6', 'L6');
    const d = core.lineDiff(a, b);
    expect(kinds(d)).toBe('   -+   ');
    expect(d.map((l) => l.no)).toEqual(['3', '4', '5', '6', '6', '7', '8', '9']);
    expect(d[3]).toEqual({ no: '6', text: 'l6', kind: '-' });
    expect(d[4]).toEqual({ no: '6', text: 'L6', kind: '+' });
  });

  it('MudancaNaPrimeiraLinha_SemContextoAntes', () => {
    const d = core.lineDiff(lines(6), lines(6).replace('l1', 'L1'));
    expect(kinds(d)).toBe('-+   ');
    expect(d[0].no).toBe('1');
  });

  it('MudancaNaUltimaLinha_SemContextoDepois', () => {
    const d = core.lineDiff(lines(6), lines(6).replace('l6', 'L6'));
    expect(kinds(d)).toBe('   -+');
  });

  it('Identicos_RetornaLinhaSemAlteracoes', () => {
    const d = core.lineDiff(lines(5), lines(5));
    expect(kinds(d)).toBe('    ');
    expect(d[d.length - 1]).toEqual({ no: '', text: '(sem alterações)', kind: ' ' });
  });

  it('ArquivoNovo_TodasLinhasAdicionadas', () => {
    const d = core.lineDiff('', 'a\nb');
    expect(d.filter((l) => l.kind === '+').map((l) => l.text)).toEqual(['a', 'b']);
    expect(d.some((l) => l.kind === '-' && l.text !== '')).toBe(false);
  });

  it('LinhaRemovida_ApenasMenos', () => {
    const d = core.lineDiff('a\nb\nc', 'a\nc');
    expect(kinds(d)).toBe(' - ');
    expect(d[1]).toEqual({ no: '2', text: 'b', kind: '-' });
  });
});

describe('CheckOrigin', () => {
  const css = [
    '.a {',
    '  color: red;',
    '}',
    '',
    '.h2,',
    '.h3,',
    '.h4 {',
    '  margin: 0;',
    '}',
    '.card-title { color: blue; }',
  ].join('\n');
  const files = { 'a.css': css, 'page.html': '<style>\n.in { x: 1 }\n</style>' };

  it('SelectorNaLinha_Ok', () => {
    expect(core.checkOrigin('a.css|.a|1', files, ['a'], '')).toBe('ok');
  });

  it('ListaDeSeletoresComecandoAntes_Ok', () => {
    expect(core.checkOrigin('a.css|.h4|5', files, ['h4'], '')).toBe('ok');
  });

  it('LinhaDeOutraRegra_Stale', () => {
    expect(core.checkOrigin('a.css|.a|5', files, ['a'], '')).toBe('stale');
  });

  it('LinhaForaDoArquivo_Stale', () => {
    expect(core.checkOrigin('a.css|.a|99', files, ['a'], '')).toBe('stale');
  });

  it('PrefixoDeOutraClasse_Stale', () => {
    expect(core.checkOrigin('a.css|.card|10', files, ['card'], '')).toBe('stale');
  });

  it('ClasseDoNoNaLinha_Ok', () => {
    expect(core.checkOrigin('a.css|.old-name|1', files, ['a'], '')).toBe('ok');
  });

  it('ArquivoNaoCarregado_External', () => {
    expect(core.checkOrigin('src/ui/shell.ts|.shell|3', files, ['shell'], '')).toBe('external');
  });

  it('StyleEmbutidoNoHtml_UsaLinhaAbsoluta', () => {
    expect(core.checkOrigin('page.html|.in|2', files, ['in'], '')).toBe('ok');
    expect(core.checkOrigin('page.html|.in|3', files, ['in'], '')).toBe('stale');
  });

  it('TemplateDc_Ok', () => {
    expect(core.checkOrigin('index.html|tpl:3|7', { 'index.html': 'x' }, [], '')).toBe('ok');
  });

  it('SemFormatoArquivoSeletorLinha_Ok', () => {
    expect(core.checkOrigin('qualquer coisa', files, [], '')).toBe('ok');
  });
});

describe('IsManualSource', () => {
  it('ExtensoesTsJs_True', () => {
    for (const f of ['src/ui/shell.ts', 'App.tsx', 'a.js', 'b.jsx', 'c.mjs', 'd.cjs', 'e.mts', 'f.cts', 'types.d.ts']) {
      expect(core.isManualSource(f), f).toBe(true);
    }
  });

  it('ExtensaoMaiuscula_True', () => {
    expect(core.isManualSource('App.TSX')).toBe(true);
  });

  it('CssHtmlScss_False', () => {
    for (const f of ['a.css', 'index.html', 'a.scss', 'page.htm']) {
      expect(core.isManualSource(f), f).toBe(false);
    }
  });

  it('PastaComExtensaoTs_False', () => {
    expect(core.isManualSource('a.ts/style.css')).toBe(false);
  });

  it('VazioNuloIndefinido_FalseSemLancar', () => {
    expect(core.isManualSource('')).toBe(false);
    expect(core.isManualSource(null)).toBe(false);
    expect(core.isManualSource(undefined)).toBe(false);
  });
});

describe('DismissWatchSeen', () => {
  it('Dismiss_OwnWriteBetweenCheckAndDismiss_KeepsWrittenValue', () => {
    // checkStale saw a.css at 1 and found 5 on disk; our own write then moved watch[a.css] to 6
    const seen = { 'a.css': 1 };
    const watch = { 'a.css': 6 };
    expect(core.dismissWatch(watch, { 'a.css': 5 }, seen)).toEqual({ 'a.css': 6 });
  });

  it('Dismiss_UnchangedSinceCheck_AcceptsNewValue', () => {
    expect(core.dismissWatch({ 'a.css': 1, 'b.css': 2 }, { 'a.css': 5, 'b.css': 9 }, { 'a.css': 1, 'b.css': 2 })).toEqual({ 'a.css': 5, 'b.css': 9 });
  });

  it('Dismiss_WithoutSeen_KeepsPreviousBehavior', () => {
    expect(core.dismissWatch({ 'a.css': 1 }, { 'a.css': 5 })).toEqual({ 'a.css': 5 });
  });
});

describe('StaleBannerBox', () => {
  const clear = (b, vw, col, right) => b.left >= col && b.left + b.width <= vw - right;

  it('Viewport1024PainelAberto_NaoCobreColunaNemPainelDireito', () => {
    const b = core.staleBannerBox(1024, 384, 340);
    expect(clear(b, 1024, 384, 340)).toBe(true);
    expect(b.width).toBeGreaterThanOrEqual(240);
  });

  it('Viewport1280_UsaLarguraMaxima', () => {
    const b = core.staleBannerBox(1280, 384, 340);
    expect(b.width).toBe(520);
    expect(clear(b, 1280, 384, 340)).toBe(true);
  });

  it('PainelDireitoFechado_CentralizaNaJanela', () => {
    const b = core.staleBannerBox(1600, 30, 30);
    expect(b.left + b.width / 2).toBe(800);
  });

  it('JanelaEstreita_MantemLarguraMinimaDentroDaJanela', () => {
    const b = core.staleBannerBox(600, 384, 340);
    expect(b.width).toBe(240);
    expect(b.left).toBeGreaterThanOrEqual(0);
    expect(b.left + b.width).toBeLessThanOrEqual(600);
  });
});

describe('ViewCuller', () => {
  const base = { pageW: 1000, pageH: 600, stageW: 800, stageH: 600, persp: 1600, S: 1, yaw: 0, tilt: 0, tx: 0, ty: 0, fx: 0, fy: 0, fz: 0, margin: 0 };
  const cull = (o) => core.viewCuller({ ...base, ...o });

  it('PlanoNoCentro_NaoCorta', () => {
    expect(cull({})(450, 250, 100, 100, 0)).toBe(false);
  });

  it('PlanoInteiroADireita_Corta', () => {
    expect(cull({})(950, 250, 50, 50, 0)).toBe(true);
  });

  it('MargemCobreBorda_NaoCorta', () => {
    expect(cull({ margin: 120 })(950, 250, 50, 50, 0)).toBe(false);
  });

  it('PlanoAtravessaOPalco_NaoCorta', () => {
    expect(cull({})(-1000, 250, 3000, 50, 0)).toBe(false);
  });

  it('ZoomEmpurraParaFora_Corta', () => {
    expect(cull({})(700, 250, 50, 50, 0)).toBe(false);
    expect(cull({ S: 4 })(700, 250, 50, 50, 0)).toBe(true);
  });

  it('PanParaEsquerda_Corta', () => {
    expect(cull({ tx: -500 })(450, 250, 100, 100, 0)).toBe(true);
  });

  it('PerspectivaAmpliaPlanoProximo_Corta', () => {
    expect(cull({})(800, 250, 50, 50, 0)).toBe(false);
    expect(cull({})(800, 250, 50, 50, 800)).toBe(true);
  });

  it('CantoAtrasDoOlho_NaoCorta', () => {
    expect(cull({})(950, 250, 50, 50, 2000)).toBe(false);
  });

  it('Yaw90_ProfundidadeViraX', () => {
    // rotateY(90deg): x' = z, so a plane at the page centre pushed to z = 1000 lands right of the stage
    expect(cull({ yaw: 90 })(450, 250, 100, 100, 0)).toBe(false);
    expect(cull({ yaw: 90, persp: 100000 })(450, 250, 100, 100, 1000)).toBe(true);
  });

  it('Yaw90_PanCompensaX_NaoCorta', () => {
    // sign check: x' = +1000 and tx = -1000 bring it back to the centre; x' = -z would give -2000 (culled)
    expect(cull({ yaw: 90, persp: 100000, tx: -1000 })(450, 250, 100, 100, 1000)).toBe(false);
  });

  it('Tilt90_ProfundidadeViraY', () => {
    // rotateX(90deg): y' = -z, so z = 1000 lands above the stage
    expect(cull({ tilt: 90, persp: 100000 })(450, 250, 100, 100, 1000)).toBe(true);
  });

  it('Tilt90_PanCompensaY_NaoCorta', () => {
    // sign check: y' = -1000 and ty = +1000 bring it back to the centre; y' = +z would give +2000 (culled)
    expect(cull({ tilt: 90, persp: 100000, ty: 1000 })(450, 250, 100, 100, 1000)).toBe(false);
  });

  it('YawTiltCombinados_OrdemRotateXRotateY', () => {
    // corners (231.2,-506) (354.1,-551.2) (237.7,-396.3) (364.6,-438.2); reversed rotation order: max y -326.8, kept at 60
    expect(cull({ yaw: -32, tilt: 20, margin: 60 })(900, 50, 100, 100, 300)).toBe(true);
    expect(cull({ yaw: -32, tilt: 20, margin: 110 })(900, 50, 100, 100, 300)).toBe(false);
  });

  it('FocoDesloca_Corta', () => {
    expect(cull({ fx: 900 })(450, 250, 100, 100, 0)).toBe(true);
  });
});

describe('TreeWindow', () => {
  const rows = (n, h) => Array(n).fill(h);

  it('TreeWindow_ScrollNoMeio_DevolveFaixaComOverscan', () => {
    expect(core.treeWindow({ scrollTop: 440, viewH: 220, rowH: 22, rows: rows(100, null), overscan: 5 }))
      .toEqual({ start: 15, end: 35, top: 330, bottom: 1430, total: 2200, scrollTo: null });
  });

  it('TreeWindow_LinhaDeCodigoAltura_SomaOffsets', () => {
    const r = [null, null, 200, ...rows(20, null)];
    expect(core.treeWindow({ scrollTop: 0, viewH: 100, rowH: 22, rows: r, overscan: 0 }))
      .toEqual({ start: 0, end: 3, top: 0, bottom: 440, total: 684, scrollTo: null });
    expect(core.treeWindow({ scrollTop: 250, viewH: 100, rowH: 22, rows: r, overscan: 0 }))
      .toEqual({ start: 3, end: 8, top: 244, bottom: 330, total: 684, scrollTo: null });
  });

  it('TreeWindow_ListaCurta_NaoCorta', () => {
    const w = { start: 0, end: 5, top: 0, bottom: 0, total: 110, scrollTo: null };
    expect(core.treeWindow({ scrollTop: 0, viewH: 400, rowH: 22, rows: rows(5, null), overscan: 10 })).toEqual(w);
    // stale scrollTop after Filtrar shrank the list
    expect(core.treeWindow({ scrollTop: 900, viewH: 400, rowH: 22, rows: rows(5, null), overscan: 10 })).toEqual(w);
  });

  it('TreeWindow_IndiceDoSelecionado_ReveladoNoTopoOuBase', () => {
    const at = (reveal) => core.treeWindow({ scrollTop: 440, viewH: 220, rowH: 22, rows: rows(100, null), overscan: 0, reveal }).scrollTo;
    expect(at(50)).toBe(924); // below: bottom edge lands rowH above the view bottom
    expect(at(5)).toBe(88); // above: top edge lands rowH below the view top
    expect(at(25)).toBeNull(); // inside the padded view
  });

  it('TreeWindow_RevelarLinhaZero_NaoMoveDoTopo', () => {
    const at = (scrollTop, reveal) => core.treeWindow({ scrollTop, viewH: 220, rowH: 22, rows: rows(100, null), overscan: 0, reveal }).scrollTo;
    expect(at(0, 0)).toBeNull(); // already at the top: the 4 px padding must stay visible
    expect(at(-50, 0)).toBeNull(); // negative scrollTop clamps to 0
    expect(at(300, 0)).toBe(0); // far below: the top edge lands at 0
  });

  it('TreeWindow_ListaVazia_JanelaVazia', () => {
    expect(core.treeWindow({ scrollTop: 0, viewH: 220, rowH: 22, rows: [], overscan: 10, reveal: 0 }))
      .toEqual({ start: 0, end: 0, top: 0, bottom: 0, total: 0, scrollTo: null });
  });
});

describe('TreeSlots', () => {
  const rows = (n, h) => Array(n).fill(h);
  const slots = (o) => core.treeSlots({ n: 100, win: { start: 40, end: 60 }, rowH: 22, rows: rows(100, null), overscan: 10, ...o });

  it('TreeSlots_SemFoco_FaixaDaJanelaEDoisTrechosVazios', () => {
    expect(slots({ keep: null })).toEqual({ ranges: [[40, 60]], gaps: [{ at: 0, h: 880 }, { at: 60, h: 880 }] });
  });

  it('TreeSlots_FocoDentroDaFaixa_FaixaEstendidaAteFocoMaisSobra', () => {
    expect(slots({ keep: 55 })).toEqual({ ranges: [[40, 66]], gaps: [{ at: 0, h: 880 }, { at: 66, h: 748 }] });
  });

  it('TreeSlots_FocoAbaixoDaJanela_DuasFaixasEUmTrechoVazioNoMeio', () => {
    expect(slots({ keep: 80 })).toEqual({ ranges: [[40, 60], [70, 91]], gaps: [{ at: 0, h: 880 }, { at: 60, h: 220 }, { at: 91, h: 198 }] });
  });

  it('TreeSlots_FocoAcimaDaJanela_FaixaDoFocoPrimeira', () => {
    expect(slots({ keep: 5 })).toEqual({ ranges: [[0, 16], [40, 60]], gaps: [{ at: 16, h: 528 }, { at: 60, h: 880 }] });
  });

  it('TreeSlots_FocoNoFimDaLista_SobraCortadaEmN', () => {
    expect(slots({ keep: 99 })).toEqual({ ranges: [[40, 60], [89, 100]], gaps: [{ at: 0, h: 880 }, { at: 60, h: 638 }] });
  });

  it('TreeSlots_FocoColadoNaJanela_FaixasFundidas', () => {
    expect(slots({ keep: 60 })).toEqual({ ranges: [[40, 71]], gaps: [{ at: 0, h: 880 }, { at: 71, h: 638 }] });
  });

  it('TreeSlots_AlturasMedidas_GapSomaAlturasReais', () => {
    const r = rows(100, null); r[10] = 200; r[70] = 150;
    expect(slots({ keep: null, rows: r }).gaps).toEqual([{ at: 0, h: 1058 }, { at: 60, h: 1008 }]);
  });

  it('TreeSlots_JanelaNaPonta_SemTrechoVazioDoLado', () => {
    expect(slots({ keep: null, win: { start: 0, end: 20 } })).toEqual({ ranges: [[0, 20]], gaps: [{ at: 20, h: 1760 }] });
  });

  it('TreeSlots_ListaVazia_SemFaixasNemTrechos', () => {
    expect(core.treeSlots({ n: 0, win: { start: 0, end: 0 }, keep: null, rowH: 22, rows: [], overscan: 10 })).toEqual({ ranges: [], gaps: [] });
  });
});

describe('MovedSince', () => {
  it('Rollback_ExternalChangeAfterApprove_ListsPath', () => {
    expect(core.movedSince({ 'a.css': 10, 'b.css': 20 }, { 'a.css': 10, 'b.css': 25 })).toEqual(['b.css']);
  });

  it('Rollback_NothingMoved_Empty', () => {
    expect(core.movedSince({ 'a.css': 10 }, { 'a.css': 10 })).toEqual([]);
  });

  it('Rollback_FileUnreadableOrNotRecorded_IsNotMoved', () => {
    expect(core.movedSince({ 'a.css': 10 }, {})).toEqual([]);
    expect(core.movedSince(undefined, { 'a.css': 5 })).toEqual([]);
  });
});

describe('DeadInteractions', () => {
  const alive = new Set(['.panel', '#menu', '.btn']);
  const count = (sel) => (alive.has(sel) ? 1 : 0);

  it('SuperficieSemAlvo_ListaComRotuloDoItem', () => {
    const items = [{ key: 'p', label: 'Painel', show: '.gone' }];
    expect(core.deadInteractions(items, count)).toEqual([{ label: 'Painel', sel: '.gone' }]);
  });

  it('ChipsComSeletoresMortos_ListaCadaUm', () => {
    const items = [{
      label: 'Menu',
      groups: [{ label: 'Estado', items: [
        { label: 'Abrir', toggle: '#menu' },
        { label: 'Fechar', hide: '.nope' },
        { label: 'Marcar', class: { selector: '.nada', name: 'on' } },
        { label: 'Clicar', click: '.btn' },
      ] }],
    }];
    expect(core.deadInteractions(items, count)).toEqual([
      { label: 'Menu › Fechar', sel: '.nope' },
      { label: 'Menu › Marcar', sel: '.nada' },
    ]);
  });

  it('ClassComoString_UsaOSeletor', () => {
    const items = [{ label: 'X', groups: [{ items: [{ label: 'Ativar', class: '.ghost' }] }] }];
    expect(core.deadInteractions(items, count)).toEqual([{ label: 'X › Ativar', sel: '.ghost' }]);
  });

  it('SeletorRepetido_AparecePorItem', () => {
    const items = [{ label: 'A', show: '.x' }, { label: 'B', show: '.x' }];
    expect(core.deadInteractions(items, count).map((d) => d.label)).toEqual(['A', 'B']);
  });

  it('SeparadorEManifestoVazio_SemAvisos', () => {
    expect(core.deadInteractions([{ sep: 'Superfícies' }], count)).toEqual([]);
    expect(core.deadInteractions(undefined, count)).toEqual([]);
  });

  it('ContadorQueLanca_ContaComoMorto', () => {
    const boom = () => { throw new Error('invalid selector'); };
    expect(core.deadInteractions([{ label: 'A', show: '::bad(' }], boom)).toEqual([{ label: 'A', sel: '::bad(' }]);
  });
});

const ch = (prop, to, fromInline) => ({ key: 'k|' + prop, prop, to, ids: Object.keys(fromInline), fromInline });

describe('ChangeKeys', () => {
  it('UniqueKey_ChaveOcupada_GanhaSufixoLivre', () => {
    expect(core.uniqueKey([], '0.1|color')).toBe('0.1|color');
    expect(core.uniqueKey([{ key: '0.1|color' }, { key: '0.1|color|2' }], '0.1|color')).toBe('0.1|color|3');
  });

  it('RestorePlan_ChaveRepetida_SegundaGanhaChaveNova', () => {
    const changes = [ch('color', 'red', { a: '' }), ch('color', 'blue', { a: '' }), ch('top', '0', { a: '' })];
    expect(core.restorePlan({ hash: 'h', changes }, 'h').keep.map((c) => [c.key, c.to])).toEqual([['k|color', 'red'], ['k|color|2', 'blue'], ['k|top', '0']]);
  });
});

describe('InlineDelta', () => {
  it('TargetComValor_EscreveTo', () => {
    const target = [ch('color', 'red', { a: 'blue' })];
    expect(core.inlineDelta([], target)).toEqual([{ id: 'a', prop: 'color', value: 'red' }]);
  });

  it('SoNoCur_RestauraFromInline', () => {
    const cur = [ch('color', 'red', { a: 'blue' })];
    expect(core.inlineDelta(cur, [])).toEqual([{ id: 'a', prop: 'color', value: 'blue' }]);
  });

  it('SoNoCurSemInlineOriginal_LimpaOValor', () => {
    const cur = [ch('color', 'red', { a: undefined })];
    expect(core.inlineDelta(cur, [])).toEqual([{ id: 'a', prop: 'color', value: '' }]);
  });

  it('EscopoAll_RestauraTodosOsIds', () => {
    const cur = [ch('color', 'red', { a: '1', b: '', c: '3' })];
    expect(core.inlineDelta(cur, [])).toEqual([
      { id: 'a', prop: 'color', value: '1' },
      { id: 'b', prop: 'color', value: '' },
      { id: 'c', prop: 'color', value: '3' },
    ]);
  });

  it('ValorDiferente_PrevaleceOTarget', () => {
    const cur = [ch('color', 'red', { a: 'blue' })];
    const target = [ch('color', 'green', { a: 'blue' })];
    expect(core.inlineDelta(cur, target)).toEqual([{ id: 'a', prop: 'color', value: 'green' }]);
  });

  it('LadoDeUmAtalhoQueFica_EscritoDepoisDaRestauracao', () => {
    const margin = ch('margin', '7px', { a: '' }), top = ch('marginTop', '9px', { a: '' });
    expect(core.inlineDelta([margin, top], [top]).map((d) => d.prop)).toEqual(['margin', 'marginTop']);
  });

  it('ComOrdem_AVencedoraDoNoPorUltimo', () => {
    const strong = { ids: ['a'], prop: 'color', to: 'red', fromInline: { a: '' } }, weak = { ids: ['a', 'b'], prop: 'color', to: 'blue', fromInline: { a: '', b: '' } };
    const sets = core.inlineDelta([], [strong, weak], (id, over) => [weak, strong].filter((c) => over.includes(c)));
    expect(sets.map((d) => [d.id, d.value])).toEqual([['a', 'blue'], ['a', 'red'], ['b', 'blue']]);
  });

  it('AmbosVazios_SemEscrita', () => {
    expect(core.inlineDelta([], [])).toEqual([]);
    expect(core.inlineDelta(null, undefined)).toEqual([]);
  });
});

describe('PushSnapshot', () => {
  it('AcimaDoCap_DescartaMaisAntigo', () => {
    expect(core.pushSnapshot([1, 2, 3], 4, 3)).toEqual([2, 3, 4]);
  });

  it('AbaixoDoCap_AcrescentaSemMutarAOriginal', () => {
    const stack = [1, 2];
    expect(core.pushSnapshot(stack, 3, 5)).toEqual([1, 2, 3]);
    expect(stack).toEqual([1, 2]);
    expect(core.pushSnapshot(undefined, 1, 5)).toEqual([1]);
  });
});

const pendingChange = (o) => ({ key: '0.1|color', id: '0.1', ids: ['0.1'], name: '.a', src: 'a.css|.a|3', prop: 'color', from: 'red', fromInline: { '0.1': '' }, to: 'blue', scope: 'one', decided: false, scopedSel: null, ...o });
const pendingRequest = (o) => ({ id: 'r1', layoutId: 'L1', nodeKey: '0.1', path: 'body>div', text: 'make it bigger', createdAt: 1000, ...o });
const memStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; };
const DAY = 24 * 60 * 60 * 1000;

describe('SourceHash', () => {
  it('MesmasPartes_MesmoHash', () => {
    expect(core.sourceHash(['a', 'b'])).toBe(core.sourceHash(['a', 'b']));
  });

  it('PartesTrocadasDeFronteira_HashDiferente', () => {
    expect(core.sourceHash(['ab', 'c'])).not.toBe(core.sourceHash(['a', 'bc']));
  });

  it('DcNuloVsVazio_HashDiferente', () => {
    expect(core.sourceHash(['x', null])).not.toBe(core.sourceHash(['x', '']));
  });

  it('ManMudou_HashDiferente', () => {
    const a = core.sourceHash([JSON.stringify({ rules: { a: 1 } }), 'mock.html', '<p>']);
    const b = core.sourceHash([JSON.stringify({ rules: { a: 2 } }), 'mock.html', '<p>']);
    expect(a).not.toBe(b);
  });
});

describe('ContentHash', () => {
  it('Vazio_VetorSha256', async () => {
    expect(await core.contentHash('')).toEqual({ sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', bytes: 0 });
  });

  it('Abc_VetorSha256', async () => {
    expect(await core.contentHash('abc')).toEqual({ sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', bytes: 3 });
  });

  it('DigestRejeita_HashNuloEBytesMantidos', async () => {
    const spy = vi.spyOn(globalThis.crypto.subtle, 'digest').mockRejectedValue(new Error('no digest'));
    try {
      expect(await core.contentHash('ç')).toEqual({ sha256: null, bytes: 2 });
    } finally { spy.mockRestore(); }
  });

  it('NaoAscii_HashEBytesUtf8', async () => {
    expect(await core.contentHash('ç')).toEqual({ sha256: '8bfa829b8119a6f39b91fd8decec63830b556e4d88a9da29334d7b0558829f2d', bytes: 2 });
  });

  it('Bytes_HashDosBytesComoEstao', async () => {
    expect(await core.contentHash(new Uint8Array([0xc3, 0xa7]))).toEqual(await core.contentHash('ç'));
    expect(await core.contentHash(new Uint8Array([0xe3]))).toEqual({ sha256: '457e4854863e7efaa03266ad781822ecce69df31a511786118c10771a87e69f2', bytes: 1 });
  });
});

describe('WriteLogText', () => {
  const H0 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const H1 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const entry = (o) => ({ at: '2026-10-14T12:00:00.000Z', path: 'style.css', from: 0, to: 3, fromHash: H0, toHash: H1, bak: false, ...o });

  it('Cabecalho_PrimeiraLinhaComVersao', () => {
    expect(core.writeLogText([entry({})]).split('\n')[0]).toMatch(/^# layers-export\.log v2 /);
    expect(core.WRITE_LOG_VERSION).toBe(2);
  });

  it('Entrada_LinhaComTamanhosEHashes', () => {
    expect(core.writeLogText([entry({})]).split('\n')[1]).toBe('2026-10-14T12:00:00.000Z  style.css  0 -> 3 bytes  sha256 ' + H0 + ' -> ' + H1);
  });

  it('ComBak_SufixoBakGuardado', () => {
    expect(core.writeLogText([entry({ bak: true })]).split('\n')[1]).toMatch(/ -> [0-9a-f]{64}  \.bak guardado$/);
  });

  it('HashNulo_TracoNoLugarDoHashMantemTamanho', () => {
    expect(core.writeLogText([entry({ fromHash: null, toHash: null })]).split('\n')[1]).toBe('2026-10-14T12:00:00.000Z  style.css  0 -> 3 bytes  sha256 - -> -');
  });

  it('TamanhoNulo_TracoNoLugarDoTamanho', () => {
    expect(core.writeLogText([entry({ from: null, to: null })]).split('\n')[1]).toMatch(/^2026-10-14T12:00:00\.000Z {2}style\.css {2}- -> - bytes {2}sha256 /);
  });

  it('PathComQuebraDeLinha_UmaLinhaPorEntrada', () => {
    const text = core.writeLogText([entry({ path: 'a\n2026-10-14T00:00:00.000Z  forged.css\t\x00b' }), entry({ path: 'x  y' })]);
    const lines = text.trimEnd().split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain(String.raw`  a\x0a2026-10-14T00:00:00.000Z\x20\x20forged.css\x09\x00b  `);
    expect(lines[2]).toContain(String.raw`  x\x20\x20y  `);
    expect(text).not.toMatch(/[\x09\x00]/);
  });

  it('PathComum_ImpressoSemAlteracao', () => {
    expect(core.writeLogText([entry({ path: 'css/ação café.css' })]).split('\n')[1]).toContain('  css/ação café.css  ');
  });

  it('VariasEntradas_UmaLinhaPorEntradaETerminaComNovaLinha', () => {
    const text = core.writeLogText([entry({}), entry({ path: 'b.css' })]);
    expect(text.endsWith('\n')).toBe(true);
    expect(text.trimEnd().split('\n')).toHaveLength(3);
  });
});

describe('RestorePlan', () => {
  it('HashIgual_RestauraTudoDecidedTrue', () => {
    const entry = { savedAt: 1, hash: 'h', changes: [pendingChange({}), pendingChange({ key: '0.2|color', id: '0.2', ids: ['0.2'] })] };
    const plan = core.restorePlan(entry, 'h');
    expect(plan.dropped).toBe(0);
    expect(plan.keep.map((c) => c.decided)).toEqual([true, true]);
    expect(plan.keep[0]).not.toBe(entry.changes[0]);
  });

  it('HashIgual_PreservaOrdem', () => {
    const entry = { savedAt: 1, hash: 'h', changes: [pendingChange({ key: 'b|x', prop: 'x' }), pendingChange({ key: 'a|x', prop: 'x' })] };
    expect(core.restorePlan(entry, 'h').keep.map((c) => c.key)).toEqual(['b|x', 'a|x']);
  });

  it('HashDiferente_DescartaTudo', () => {
    const entry = { savedAt: 1, hash: 'h', changes: [pendingChange({}), pendingChange({ key: 'k2' })] };
    expect(core.restorePlan(entry, 'outro')).toEqual({ keep: [], dropped: 2, requests: [], confirm: true });
  });

  it('EntryNula_VazioSemDescarte', () => {
    expect(core.restorePlan(null, 'h')).toEqual({ keep: [], dropped: 0, requests: [], confirm: false });
  });

  it('HashDiferente_MantemRequestsComConfirm', () => {
    const entry = { savedAt: 1, hash: 'h', changes: [pendingChange({})], requests: [pendingRequest({ texts: ['a'] }), pendingRequest({ id: 'r2' })] };
    const plan = core.restorePlan(entry, 'outro');
    expect(plan.keep).toEqual([]);
    expect(plan.dropped).toBe(1);
    expect(plan.confirm).toBe(true);
    expect(plan.requests.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(plan.requests[0]).not.toBe(entry.requests[0]);
    expect(plan.requests[0].texts).toEqual(['a']);
    expect(plan.requests[0].texts).not.toBe(entry.requests[0].texts);
  });

  it('HashIgual_ConfirmFalse', () => {
    const entry = { savedAt: 1, hash: 'h', changes: [pendingChange({})], requests: [pendingRequest({ texts: ['a'] })] };
    const plan = core.restorePlan(entry, 'h');
    expect(plan.confirm).toBe(false);
    expect(plan.dropped).toBe(0);
    expect(plan.keep).toHaveLength(1);
    expect(plan.requests).toEqual(entry.requests);
    expect(plan.requests[0]).not.toBe(entry.requests[0]);
    expect(plan.requests[0].texts).toEqual(['a']);
    expect(plan.requests[0].texts).not.toBe(entry.requests[0].texts);
  });

  it('RequestsNaoArrayOuElementoInvalido_Ignora', () => {
    const base = { savedAt: 1, hash: 'h', changes: [pendingChange({})] };
    expect(core.restorePlan({ ...base, requests: 'x' }, 'h').requests).toEqual([]);
    expect(core.restorePlan({ ...base, requests: [null, 'x', pendingRequest({})] }, 'outro').requests).toEqual([pendingRequest({})]);
  });

  it('SrcHashIgual_LimpaConfirmPegajoso', () => {
    const entry = { savedAt: 1, hash: 'B', changes: [pendingChange({})], requests: [pendingRequest({ srcHash: 'A', confirm: true })] };
    const plan = core.restorePlan(entry, 'A');
    expect(plan.requests[0].confirm).toBeUndefined();
    expect(plan.requests[0].srcHash).toBe('A');
  });

  it('SrcHashDiferente_MarcaConfirmMesmoComEntryHashIgual', () => {
    const entry = { savedAt: 1, hash: 'B', changes: [pendingChange({})], requests: [pendingRequest({ srcHash: 'A' }), pendingRequest({ id: 'r2', srcHash: 'B' })] };
    const plan = core.restorePlan(entry, 'B');
    expect(plan.requests.map((r) => r.confirm)).toEqual([true, undefined]);
  });

  it('SemSrcHash_MantemConfirmDoRegistro', () => {
    const entry = { savedAt: 1, hash: 'h', changes: [pendingChange({})], requests: [pendingRequest({ confirm: true })] };
    expect(core.restorePlan(entry, 'h').requests[0].confirm).toBe(true);
  });

  it('EntradaSemRequests_RequestsVazio', () => {
    const entry = { savedAt: 1, hash: 'h', changes: [pendingChange({})] };
    expect(core.restorePlan(entry, 'h').requests).toEqual([]);
    expect(core.restorePlan(entry, 'outro').requests).toEqual([]);
  });
});

describe('ValidRequest', () => {
  it('CamposObrigatorios_Valida', () => {
    expect(core.validRequest(pendingRequest({}))).toBe(true);
  });

  it('CampoObrigatorioAusenteOuTipoErrado_Rejeita', () => {
    ['id', 'layoutId', 'nodeKey', 'path', 'text', 'createdAt'].forEach((k) => {
      expect(core.validRequest(pendingRequest({ [k]: undefined }))).toBe(false);
      expect(core.validRequest(pendingRequest({ [k]: k === 'createdAt' ? '1' : 1 }))).toBe(false);
    });
  });

  it('AncorasOpcionaisValidas_Aceita', () => {
    expect(core.validRequest(pendingRequest({ nodeId: '0.1.2', name: 'n', depth: 2, alvo: 'a', caixa: 'c', estilos: 'e', uses: 3, texts: ['x'], pendente: 'p', confirm: true, srcHash: 'h1' }))).toBe(true);
    expect(core.validRequest(pendingRequest({ pendente: null }))).toBe(true);
  });

  it('AncoraOpcionalTipoErrado_Rejeita', () => {
    const bad = { nodeId: 1, name: 1, depth: '2', alvo: 1, caixa: 1, estilos: 1, uses: '3', texts: 'x', pendente: 1, confirm: 'true', srcHash: 1 };
    Object.keys(bad).forEach((k) => {
      expect(core.validRequest(pendingRequest({ [k]: bad[k] }))).toBe(false);
    });
    expect(core.validRequest(pendingRequest({ texts: ['x', 1] }))).toBe(false);
  });

  it('ChaveExtraDesconhecida_Ignora', () => {
    expect(core.validRequest(pendingRequest({ extra: 1 }))).toBe(true);
  });

  it('ArrayOuNaoObjeto_Rejeita', () => {
    [null, undefined, 'x', 1, true, [], [pendingRequest({})]].forEach((v) => {
      expect(core.validRequest(v)).toBe(false);
    });
  });
});

describe('SetPending / GetPending', () => {
  it('RoundTrip_DevolveEntrada', () => {
    const st = memStorage();
    core.setPending(st, 'fx:a', { hash: 'h', changes: [pendingChange({})] }, 1000);
    const e = core.getPending(st, 'fx:a');
    expect(e.hash).toBe('h');
    expect(e.savedAt).toBe(1000);
    expect(e.changes).toHaveLength(1);
  });

  it('EntryNull_RemoveSoDoProjeto', () => {
    const st = memStorage();
    core.setPending(st, 'fx:a', { hash: 'h', changes: [pendingChange({})] }, 1000);
    core.setPending(st, 'fx:b', { hash: 'h', changes: [pendingChange({})] }, 1000);
    core.setPending(st, 'fx:a', null, 2000);
    expect(core.getPending(st, 'fx:a')).toBeNull();
    expect(core.getPending(st, 'fx:b')).not.toBeNull();
  });

  it('OutraChave_Preserva', () => {
    const st = memStorage();
    core.setPending(st, 'fx:a', { hash: 'h1', changes: [pendingChange({})] }, 1000);
    core.setPending(st, 'fx:b', { hash: 'h2', changes: [pendingChange({})] }, 1000);
    expect(core.getPending(st, 'fx:a').hash).toBe('h1');
  });

  it('AcimaDoTeto_RemoveEntrada', () => {
    const st = memStorage();
    const many = Array.from({ length: core.PENDING_CAP + 1 }, (_, i) => pendingChange({ key: 'k' + i }));
    core.setPending(st, 'fx:a', { hash: 'h', changes: [pendingChange({})] }, 1000);
    core.setPending(st, 'fx:a', { hash: 'h', changes: many }, 2000);
    expect(core.getPending(st, 'fx:a')).toBeNull();
  });

  it('Expirada_Remove', () => {
    const st = memStorage();
    core.setPending(st, 'fx:old', { hash: 'h', changes: [pendingChange({})] }, 0);
    core.setPending(st, 'fx:new', { hash: 'h', changes: [pendingChange({})] }, 31 * DAY);
    expect(core.getPending(st, 'fx:old')).toBeNull();
    expect(core.getPending(st, 'fx:new')).not.toBeNull();
  });

  it('GravacaoFalha_NaoDeixaEntradaAntigaRessuscitar', () => {
    const m = new Map(); let full = false;
    const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (full) throw new Error('quota'); m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
    core.setPending(st, 'fx:a', { hash: 'h', changes: [pendingChange({})] }, 1000);
    full = true;
    expect(core.setPending(st, 'fx:a', { hash: 'h', changes: [pendingChange({ to: 'green' })] }, 2000)).toBe(false);
    expect(core.getPending(st, 'fx:a')).toBeNull();
  });

  it('JsonCorrompido_DevolveNull', () => {
    const st = memStorage();
    st.setItem('layers/v1/pending', '{nao e json');
    expect(core.getPending(st, 'fx:a')).toBeNull();
  });

  it('ChangeSemIds_DevolveNull', () => {
    const st = memStorage(); // v: 2: validation applies to what a current version saved
    st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { 'fx:a': { v: 2, savedAt: 1, hash: 'h', changes: [pendingChange({ ids: 'nao-array' })] } } }));
    expect(core.getPending(st, 'fx:a')).toBeNull();
  });

  it('PropSomenteLeitura_DevolveNull', () => {
    const st = memStorage(); // v: 2: validation applies to what a current version saved
    ['length', 'parentRule', '0'].forEach((prop) => {
      st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { 'fx:a': { v: 2, savedAt: 1, hash: 'h', changes: [pendingChange({ prop })] } } }));
      expect(core.getPending(st, 'fx:a')).toBeNull();
    });
  });

  it('PropCssText_DevolveNull', () => {
    const st = memStorage(); // v: 2: validation applies to what a current version saved
    st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { 'fx:a': { v: 2, savedAt: 1, hash: 'h', changes: [pendingChange({ prop: 'cssText' })] } } }));
    expect(core.getPending(st, 'fx:a')).toBeNull();
  });

  it('SemRequests_LeComoVazio', () => {
    const st = memStorage(); // v: 2 since S12.1: an entry without it loses its CSS changes
    st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { 'fx:a': { v: 2, savedAt: 1, hash: 'h', changes: [pendingChange({})] } } }));
    const e = core.getPending(st, 'fx:a');
    expect(e.requests).toEqual([]);
    expect(e.changes).toHaveLength(1);
  });

  it('RequestInvalida_DescartaSoRequests', () => {
    const st = memStorage(); // v: 2 since S12.1: an entry without it loses its CSS changes
    const reqs = [pendingRequest({}), pendingRequest({ id: 5 }), null, 'x', [], pendingRequest({ id: 'r3', depth: 'x' }), pendingRequest({ id: 'r4' })];
    st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { 'fx:a': { v: 2, savedAt: 1, hash: 'h', changes: [pendingChange({})], requests: reqs } } }));
    const e = core.getPending(st, 'fx:a');
    expect(e.requests.map((r) => r.id)).toEqual(['r1', 'r4']);
    expect(e.changes).toHaveLength(1);
  });

  it('RequestsNaoArray_LeComoVazio', () => {
    const st = memStorage();
    st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { 'fx:a': { savedAt: 1, hash: 'h', changes: [pendingChange({})], requests: 'x' } } }));
    expect(core.getPending(st, 'fx:a').requests).toEqual([]);
  });

  it('GetPending_ChangeInvalida_MantemRequests', () => {
    const st = memStorage();
    st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { 'fx:a': { savedAt: 7, hash: 'h', changes: [pendingChange({ ids: 'x' })], requests: [pendingRequest({}), pendingRequest({ id: 5 })] } } }));
    const e = core.getPending(st, 'fx:a');
    expect(e.changes).toEqual([]);
    expect(e.requests.map((r) => r.id)).toEqual(['r1']);
    expect(e.hash).toBe('h');
    expect(e.savedAt).toBe(7);
  });

  it('GetPending_ChangeInvalidaSemRequestsValidas_Null', () => {
    const st = memStorage(); // v: 2: validation applies to what a current version saved
    st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { 'fx:a': { v: 2, savedAt: 1, hash: 'h', changes: [pendingChange({ ids: 'x' })], requests: [pendingRequest({ id: 5 })] } } }));
    expect(core.getPending(st, 'fx:a')).toBeNull();
  });

  it('GetPending_EnvelopeInvalido_Null', () => {
    const st = memStorage();
    const bad = [{ savedAt: 1, changes: [], requests: [pendingRequest({})] }, { savedAt: 1, hash: 5, changes: [], requests: [pendingRequest({})] }, { savedAt: '1', hash: 'h', changes: [], requests: [pendingRequest({})] }, { hash: 'h', changes: [], requests: [pendingRequest({})] }, 'x'];
    bad.forEach((e) => {
      st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { 'fx:a': e } }));
      expect(core.getPending(st, 'fx:a')).toBeNull();
    });
  });

  it('RoundTripRequests_PreservaAncoras', () => {
    const st = memStorage();
    const r = pendingRequest({ name: 'n', texts: ['a'], pendente: null });
    core.setPending(st, 'fx:a', { hash: 'h', changes: [], requests: [r] }, 1000);
    expect(core.getPending(st, 'fx:a').requests).toEqual([r]);
  });

  it('SoRequests_NaoApaga', () => {
    const st = memStorage();
    expect(core.setPending(st, 'fx:a', { hash: 'h', changes: [], requests: [pendingRequest({})] }, 1000)).toBe(true);
    const e = core.getPending(st, 'fx:a');
    expect(e.changes).toEqual([]);
    expect(e.requests).toHaveLength(1);
  });

  it('SemChangesNemRequests_NaoGrava', () => {
    const st = memStorage();
    core.setPending(st, 'fx:a', { hash: 'h', changes: [pendingChange({})] }, 1000);
    core.setPending(st, 'fx:a', { hash: 'h', changes: [], requests: [] }, 2000);
    expect(core.getPending(st, 'fx:a')).toBeNull();
  });

  it('SemCampoRequests_TrataComoVazio', () => {
    const st = memStorage();
    core.setPending(st, 'fx:a', { hash: 'h', changes: [pendingChange({})] }, 1000);
    expect(core.getPending(st, 'fx:a').requests).toEqual([]);
  });

  it('Teto200Changes_NaoDerrubaRequests', () => {
    const st = memStorage();
    const many = Array.from({ length: core.PENDING_CAP + 1 }, (_, i) => pendingChange({ key: 'k' + i }));
    core.setPending(st, 'fx:a', { hash: 'h', changes: many, requests: [pendingRequest({})] }, 1000);
    const e = core.getPending(st, 'fx:a');
    expect(e.changes).toEqual([]);
    expect(e.requests).toHaveLength(1);
  });

  it('RequestsAcimaDoTeto_TruncaNas200Primeiras', () => {
    const st = memStorage();
    const many = Array.from({ length: core.PENDING_CAP + 5 }, (_, i) => pendingRequest({ id: 'r' + i }));
    core.setPending(st, 'fx:a', { hash: 'h', changes: [], requests: many }, 1000);
    const e = core.getPending(st, 'fx:a');
    expect(e.requests).toHaveLength(core.PENDING_CAP);
    expect(e.requests[0].id).toBe('r0');
    expect(e.requests[core.PENDING_CAP - 1].id).toBe('r' + (core.PENDING_CAP - 1));
  });

  it('EntryNullComRequests_RemoveEntrada', () => {
    const st = memStorage();
    core.setPending(st, 'fx:a', { hash: 'h', changes: [], requests: [pendingRequest({})] }, 1000);
    core.setPending(st, 'fx:a', null, 2000);
    expect(core.getPending(st, 'fx:a')).toBeNull();
  });

  it('OutroProjetoSoComRequests_Preserva', () => {
    const st = memStorage();
    core.setPending(st, 'fx:a', { hash: 'h', changes: [], requests: [pendingRequest({})] }, 1000);
    core.setPending(st, 'fx:b', { hash: 'h', changes: [pendingChange({})] }, 2000);
    expect(core.getPending(st, 'fx:a').requests).toHaveLength(1);
  });
});

describe('MenuStep', () => {
  const step = (menu, pin, ev, t, pending = null) => core.menuStep({ menu, pin, pending }, ev, t);
  const enter = (key, extra) => ({ type: 'enter', key, pointer: 'mouse', buttons: 0, ...extra });
  const leave = (key, extra) => ({ type: 'leave', key, pointer: 'mouse', ...extra });
  const DELAY = { openDelay: 120, closeGrace: 260 };
  const SHUT = { menu: null, pin: false, timer: null };

  it('Timing_Default_ZeroOpenDelayAnd260Grace', () => {
    expect(core.MENU_TIMING).toEqual({ openDelay: 0, closeGrace: 260 });
  });

  it('Enter_NothingOpen_OpensUnpinnedNow', () => {
    expect(step(null, false, enter('apar'))).toEqual({ menu: 'apar', pin: false, timer: null });
  });

  it('Enter_NothingOpenWithDelay_SchedulesOpen', () => {
    expect(step(null, false, enter('apar'), DELAY)).toEqual({ menu: null, pin: false, timer: { kind: 'open', key: 'apar', ms: 120 } });
  });

  it('EnterLeave_Touch_Ignored', () => {
    expect(step(null, false, enter('hist', { pointer: 'touch' }))).toBeNull();
    expect(step('hist', false, leave('hist', { pointer: 'touch' }))).toBeNull();
  });

  it('Enter_ButtonPressed_Ignored', () => {
    expect(step(null, false, enter('inter', { buttons: 1 }))).toBeNull();
  });

  it('Enter_SameMenuOpen_CancelsCloseTimer', () => {
    expect(step('inter', false, enter('inter'))).toEqual({ menu: 'inter', pin: false, timer: null });
  });

  it('Enter_OtherUnpinnedOpen_SwitchesNowEvenWithDelay', () => {
    expect(step('apar', false, enter('inter'), DELAY)).toEqual({ menu: 'inter', pin: false, timer: null });
  });

  it('Enter_OtherPinnedOpen_Ignored', () => {
    expect(step('apar', true, enter('inter'))).toBeNull();
  });

  it('Leave_UnpinnedOpen_SchedulesCloseGrace', () => {
    expect(step('acoes', false, leave('acoes'))).toEqual({ menu: 'acoes', pin: false, timer: { kind: 'close', key: 'acoes', ms: 260 } });
  });

  it('Leave_Pinned_Ignored', () => {
    expect(step('acoes', true, leave('acoes'))).toBeNull();
  });

  it('Leave_OtherMenuOpen_Ignored', () => {
    expect(step('apar', false, leave('inter'))).toBeNull();
  });

  it('Leave_NothingOpenPendingSameKey_CancelsPendingOpen', () => {
    expect(step(null, false, leave('hist'), DELAY, 'hist')).toEqual(SHUT);
  });

  it('Leave_NothingOpenNoOrOtherPending_Ignored', () => {
    expect(step(null, false, leave('hist'))).toBeNull();
    expect(step(null, false, leave('hist'), DELAY, 'apar')).toBeNull();
  });

  it('TimerOpen_NothingOpen_OpensUnpinned', () => {
    expect(step(null, false, { type: 'timer', kind: 'open', key: 'hist' })).toEqual({ menu: 'hist', pin: false, timer: null });
  });

  it('TimerOpen_SomethingOpen_Ignored', () => {
    expect(step('apar', true, { type: 'timer', kind: 'open', key: 'hist' })).toBeNull();
  });

  it('TimerClose_StillUnpinned_Closes', () => {
    expect(step('inter', false, { type: 'timer', kind: 'close', key: 'inter' })).toEqual(SHUT);
  });

  it('TimerClose_PinnedMeanwhile_Ignored', () => {
    expect(step('inter', true, { type: 'timer', kind: 'close', key: 'inter' })).toBeNull();
  });

  it('TimerClose_OtherMenuNow_Ignored', () => {
    expect(step('apar', false, { type: 'timer', kind: 'close', key: 'inter' })).toBeNull();
  });

  it('Click_Closed_OpensPinned', () => {
    expect(step(null, false, { type: 'click', key: 'hist' })).toEqual({ menu: 'hist', pin: true, timer: null });
  });

  it('Click_UnpinnedOpen_Pins', () => {
    expect(step('hist', false, { type: 'click', key: 'hist' })).toEqual({ menu: 'hist', pin: true, timer: null });
  });

  it('Click_Pinned_Closes', () => {
    expect(step('hist', true, { type: 'click', key: 'hist' })).toEqual(SHUT);
  });

  it('Click_OtherPinned_SwitchesPinned', () => {
    expect(step('apar', true, { type: 'click', key: 'acoes' })).toEqual({ menu: 'acoes', pin: true, timer: null });
  });

  it('Inside_Unpinned_Pins', () => {
    expect(step('inter', false, { type: 'inside', key: 'inter' })).toEqual({ menu: 'inter', pin: true, timer: null });
  });

  it('Inside_PinnedOrOther_Ignored', () => {
    expect(step('inter', true, { type: 'inside', key: 'inter' })).toBeNull();
    expect(step('apar', false, { type: 'inside', key: 'inter' })).toBeNull();
  });

  it('Close_OpenOrPending_ClosesEvenWhenPinned', () => {
    expect(step('apar', true, { type: 'close' })).toEqual(SHUT);
    expect(step(null, false, { type: 'close' }, DELAY, 'hist')).toEqual(SHUT);
  });

  it('Close_NothingOpen_Ignored', () => {
    expect(step(null, false, { type: 'close' })).toBeNull();
  });
});

describe('HostAttrsFromHtmlAllowlist', () => {
  const at = (name, value) => ({ name, value });
  const vars = (style) => core.hostAttrsFromHtml([at('style', style)]).vars.map((v) => v.name);

  it('HostAttrsFromHtml_ValorFora_DaAllowlist', () => {
    expect(vars('--c:image-set("http://e/x.png" 1x)')).toEqual([]);
    expect(vars('--a:/*;--b:1')).toEqual(['--b']);
    expect(vars('--d:"a')).toEqual([]);
    expect(vars("--d:'a")).toEqual([]);
    expect(vars('--e:foo(1)')).toEqual([]);
    expect(vars('--f:paint(x)')).toEqual([]);
  });

  it('HostAttrsFromHtml_ValorLegitimo_Fica', () => {
    const style = '--a:#fff;--b:rgb(1 2 3 / 50%);--c:calc(1px + 2px);--d:var(--x);--e:"Inter", sans-serif;--f:0 1px 2px rgba(0,0,0,.2);--g:1.5rem;--h:linear-gradient(90deg, #000, #fff)';
    expect(vars(style)).toEqual(['--a', '--b', '--c', '--d', '--e', '--f', '--g', '--h']);
  });

  it('HostAttrsFromHtml_NomeDataInvalido_Sai', () => {
    const r = core.hostAttrsFromHtml([at('data-a<b', '1'), at('data-x"y', '1'), at('data-theme', 'light'), at('data-bs-theme', 'dark')]);
    expect(r.attrs.map((a) => a.name)).toEqual(['data-theme', 'data-bs-theme']);
  });
});

describe('SnapshotCaptureLongUrl', () => {
  it('SnapshotCapture_UrlAcimaDe4000_AindaEhSnapshotComCapturaInteira', () => {
    const url = 'http://localhost:5173/gallery.html#/' + 'y'.repeat(5000);
    const r = core.snapshotCapture('<!doctype html>\n<!-- snapshot LAYERS · ' + url + ' · 2026-10-16T00:00:00.000Z · viewport 600×300 -->\n<html></html>');
    expect(r.snapshot).toBe(true);
    expect(r.capture).toBe(url + ' · 2026-10-16T00:00:00.000Z · viewport 600×300');
  });

  it('SnapshotCapture_ComentarioSemFechar_EhSnapshotSemCaptura', () => {
    expect(core.snapshotCapture('<!-- snapshot LAYERS · sem fim\n<html></html>')).toEqual({ snapshot: true, capture: '' });
  });
});

describe('HostAttrsFromHtmlHardening', () => {
  const at = (name, value) => ({ name, value });
  const vars = (style) => core.hostAttrsFromHtml([at('style', style)]).vars.map((v) => v.name);

  it('HostAttrsFromHtml_ValorHostilGigante_RecusaRapido', () => {
    const t0 = performance.now();
    expect(vars('--a:' + 'a'.repeat(100000))).toEqual([]);
    expect(vars('--a:' + 'a'.repeat(3000))).toEqual([]);
    expect(performance.now() - t0).toBeLessThan(200);
    expect(vars('--a:' + 'a'.repeat(1999))).toEqual(['--a']);
  });

  it('HostAttrsFromHtml_FuncoesModernasLegitimas_Ficam', () => {
    const ok = ['light-dark(#fff, #000)', 'env(safe-area-inset-top)', 'translate(1px, 2px)', 'blur(4px)', 'drop-shadow(0 0 2px #000)', 'steps(4, end)', 'repeat(2, 1fr)', 'minmax(0, 1fr)', 'rotate(45deg)', 'scale(1.2)'];
    ok.forEach((v, i) => expect(vars('--v' + i + ':' + v), v).toEqual(['--v' + i]));
    expect(vars('--x:url(a)')).toEqual([]);
    expect(vars('--x:image-set(a)')).toEqual([]);
  });
});

describe('SnapshotCapture', () => {
  it('SnapshotCapture_UrlLonga_DevolveCapturaInteira', () => {
    const url = 'http://localhost:5173/gallery.html#/' + 'x'.repeat(1500);
    const html = '<!doctype html>\n<!-- snapshot LAYERS · ' + url + ' · 2026-10-16T00:00:00.000Z · viewport 600×300 -->\n<html></html>';
    const r = core.snapshotCapture(html);
    expect(r.snapshot).toBe(true);
    expect(r.capture).toBe(url + ' · 2026-10-16T00:00:00.000Z · viewport 600×300');
  });

  it('SnapshotCapture_SemComentarioOuAlemDoTopo_NaoEhSnapshot', () => {
    expect(core.snapshotCapture('<!doctype html><html></html>')).toEqual({ snapshot: false, capture: '' });
    expect(core.snapshotCapture('x'.repeat(4100) + '<!-- snapshot LAYERS · u -->')).toEqual({ snapshot: false, capture: '' });
    expect(core.snapshotCapture(undefined)).toEqual({ snapshot: false, capture: '' });
  });
});

describe('WatchGlobs', () => {
  it('WatchGlobs_EntradasInvalidas_SaemEValidasFicam', () => {
    expect(core.watchGlobs({ watch: ['src/**/*.ts', '', 7, '../x', 'a/../b', '/abs', 'a\\b', null] })).toEqual(['src/**/*.ts']);
    expect(core.watchGlobs({})).toEqual([]);
    expect(core.watchGlobs({ watch: 'x' })).toEqual([]);
    expect(core.watchGlobs(undefined)).toEqual([]);
    const many = Array.from({ length: 25 }, (_, i) => 'src/f' + i + '.ts');
    expect(core.watchGlobs({ watch: many })).toEqual(many.slice(0, 20));
  });
});

describe('GlobMatch', () => {
  it('GlobMatch_AsteriscoNaoCruzaBarra', () => {
    expect(core.globMatch('src/*.ts', 'src/a.ts')).toBe(true);
    expect(core.globMatch('src/*.ts', 'src/ui/a.ts')).toBe(false);
  });

  it('GlobMatch_DoubleStarCruzaZeroOuMaisPastas', () => {
    expect(core.globMatch('src/**/*.ts', 'src/a.ts')).toBe(true);
    expect(core.globMatch('src/**/*.ts', 'src/ui/x/a.ts')).toBe(true);
    expect(core.globMatch('**/*.ts', 'a.ts')).toBe(true);
    expect(core.globMatch('**/*.ts', 'src/a.ts')).toBe(true);
    expect(core.globMatch('src/**', 'src/ui/a.ts')).toBe(true);
    expect(core.globMatch('src/**/*.ts', 'lib/a.ts')).toBe(false);
  });

  it('GlobMatch_PontoEMaisSaoLiterais', () => {
    expect(core.globMatch('src/a.b+c.ts', 'src/a.b+c.ts')).toBe(true);
    expect(core.globMatch('src/a.b+c.ts', 'src/aXb+c.ts')).toBe(false);
    expect(core.globMatch('src/?.ts', 'src/a.ts')).toBe(true);
    expect(core.globMatch('src/?.ts', 'src//.ts')).toBe(false);
  });
});

describe('WatchGlobsLimits', () => {
  it('WatchGlobs_GlobLongoOuComMuitosCuringas_Sai', () => {
    expect(core.watchGlobs({ watch: ['a/' + 'b'.repeat(200) + '.ts'] })).toEqual([]);
    expect(core.watchGlobs({ watch: ['a/'.repeat(100) + 'x.ts'] })).toEqual([]);
    expect(core.watchGlobs({ watch: ['*a*a*a*a*a*a*a*a*b.ts'] })).toEqual([]);
    expect(core.watchGlobs({ watch: ['**a**a**a**a**a**a**a**a**a**b'] })).toEqual([]);
    expect(core.watchGlobs({ watch: ['*a*a*a*a*a*a*a*b.ts'] })).toEqual(['*a*a*a*a*a*a*a*b.ts']);
    expect(core.watchGlobs({ watch: ['src/**/**/**/*.ts'] })).toEqual(['src/**/**/**/*.ts']);
  });
});

describe('CompileGlob', () => {
  it('CompileGlob_MesmoResultadoQueGlobMatchEGlobDirMayMatch', () => {
    const globs = ['src/**/*.ts', 'src/a**/x.ts', 'src/*/x.ts', 'src/ui/*.ts', '**/*.ts', 'src/a?c/**', 'a/**/b/**/c.ts'];
    const paths = ['src/a.ts', 'src/ab/cd/x.ts', 'src/q/x.ts', 'src/ui/o.ts', 'x/y/z.ts', 'src/abc/d/e.ts', 'a/q/b/r/c.ts'];
    const dirs = ['', 'src', 'src/ui', 'src/ab', 'docs', 'a/q/b', 'src/a/b/c'];
    for (const g of globs) {
      const c = core.compileGlob(g);
      for (const p of paths) expect(c.match(p), g + ' ' + p).toBe(core.globMatch(g, p));
      for (const d of dirs) expect(c.dirMayMatch(d), g + ' dir ' + d).toBe(core.globDirMayMatch(g, d));
    }
  });

  it('CompileGlob_UsaORegexJaCompilado_NaoRecompila', () => {
    const c = core.compileGlob('src/**/*.ts');
    const t0 = performance.now();
    for (let i = 0; i < 20000; i++) { c.match('src/ui/f' + (i % 50) + '.ts'); c.dirMayMatch('src/ui'); }
    expect(performance.now() - t0).toBeLessThan(500);
  });
});

describe('GlobConsistency', () => {
  it('GlobMatch_DoubleStarDentroDeSegmento_ViraAsterisco', () => {
    expect(core.globMatch('src/a**/x.ts', 'src/ab/cd/x.ts')).toBe(false);
    expect(core.globMatch('src/**.ts', 'src/a/b.ts')).toBe(false);
    expect(core.globMatch('src/a**b/x.ts', 'src/aXXb/x.ts')).toBe(true);
    expect(core.globMatch('src/**/x.ts', 'src/a/b/x.ts')).toBe(true);
  });

  it('GlobDirMayMatch_QuemCasaArquivo_NaoPodaNenhumAncestral', () => {
    const globs = ['src/**/*.ts', 'src/a**/x.ts', 'src/**.ts', 'src/*/x.ts', 'src/ui/*.ts', '**/*.ts', 'src/a?c/**', 'a/**/b/**/c.ts'];
    const paths = ['src/a.ts', 'src/ab/cd/x.ts', 'src/a/b.ts', 'src/q/x.ts', 'src/ui/o.ts', 'x/y/z.ts', 'src/abc/d/e.ts', 'a/q/b/r/c.ts', 'a/b/c.ts'];
    for (const g of globs) for (const f of paths) {
      if (!core.globMatch(g, f)) continue;
      const segs = f.split('/').slice(0, -1);
      for (let n = 0; n <= segs.length; n++) expect(core.globDirMayMatch(g, segs.slice(0, n).join('/')), g + ' vs dir of ' + f).toBe(true);
    }
  });
});

describe('GlobDirMayMatch', () => {
  it('GlobDirMayMatch_PodaPastasForaDoGlob', () => {
    for (const d of ['', 'src', 'src/ui']) expect(core.globDirMayMatch('src/ui/*.ts', d)).toBe(true);
    for (const d of ['src/ui/x', 'docs', 'lib']) expect(core.globDirMayMatch('src/ui/*.ts', d)).toBe(false);
    expect(core.globDirMayMatch('src/**/*.ts', 'src/a/b/c')).toBe(true);
    expect(core.globDirMayMatch('src/**/*.ts', 'docs')).toBe(false);
  });
});

describe('CitedSources', () => {
  const known = ['layers.json', 'layers/mock.html', 'src/a.css'];

  it('DataSrcComTs_DevolveArquivoUnicoNaRaiz', () => {
    const out = core.citedSources(['src/ui/shell.ts|.shell|3', 'src/ui/shell.ts|.x|9', 'src/ui/tab.ts|.t|1'], known);
    expect(out).toEqual(['src/ui/shell.ts', 'src/ui/tab.ts']);
  });

  it('CitedSources_ExtrasDepoisDosCitadosRespeitamCapEConhecidos', () => {
    expect(core.citedSources(['a.ts|.x|1'], ['known.ts'], 3, ['a.ts', 'b.ts', 'known.ts', 'c.ts', 'd.ts', 'x.css'])).toEqual(['a.ts', 'b.ts', 'c.ts']);
  });

  it('FolhaCssEMock_FicamForaPorNaoSeremFonteManual', () => {
    expect(core.citedSources(['src/a.css|.a|1', 'layers/mock.html|.b|2'], known)).toEqual([]);
  });

  it('ArquivoJaConhecido_NaoRepete', () => {
    expect(core.citedSources(['src/known.ts|.a|1'], ['src/known.ts'])).toEqual([]);
  });

  it('SeletorTpl_Ignorado', () => {
    expect(core.citedSources(['index.html|tpl:3|10', 'src/x.ts|tpl:3|10'], known)).toEqual([]);
  });

  it('ValorSemFormatoOuVazio_Ignorado', () => {
    expect(core.citedSources([undefined, '', 'sem-pipes.ts', null, 7], known)).toEqual([]);
    expect(core.citedSources(undefined, known)).toEqual([]);
  });

  it('AcimaDoTeto_CortaNoCap', () => {
    const srcs = Array.from({ length: 80 }, (_, i) => 'src/f' + i + '.ts|.a|1');
    expect(core.citedSources(srcs, known, 50)).toHaveLength(50);
    expect(core.citedSources(srcs, known)).toHaveLength(50);
  });
});

describe('LayoutDrift', () => {
  it('FonteMaisNovaQueOMock_Acusa', () => {
    expect(core.layoutDrift(100, { 'src/a.ts': 150, 'src/b.ts': 50 })).toEqual(['src/a.ts']);
  });

  it('MtimeIgualAoDoMock_NaoAcusa', () => {
    expect(core.layoutDrift(100, { 'src/a.ts': 100 })).toEqual([]);
  });

  it('MissingOuNaoNumerico_NuncaConta', () => {
    expect(core.layoutDrift(100, { 'src/a.ts': 'missing', 'src/b.ts': undefined, 'src/c.ts': null })).toEqual([]);
  });

  it('MtimeJaReconhecido_NaoAcusaDeNovo', () => {
    expect(core.layoutDrift(100, { 'src/a.ts': 150 }, { 'src/a.ts': 150 })).toEqual([]);
  });

  it('FonteEditadaDepoisDoReconhecimento_VoltaAAcusar', () => {
    expect(core.layoutDrift(100, { 'src/a.ts': 200, 'src/b.ts': 150 }, { 'src/a.ts': 150, 'src/b.ts': 150 })).toEqual(['src/a.ts']);
  });

  it('MockSemMtime_DevolveVazio', () => {
    expect(core.layoutDrift(undefined, { 'src/a.ts': 999 })).toEqual([]);
    expect(core.layoutDrift('missing', { 'src/a.ts': 999 })).toEqual([]);
    expect(core.layoutDrift(100, undefined)).toEqual([]);
  });
});

describe('StaleKind', () => {
  const structural = ['layers.json', 'layers/mock.html', 'src/ui/shell.ts'];

  it('SoFolhaCss_EhStyle', () => {
    expect(core.staleKind(['src/styles/layout.css'], structural)).toBe('style');
  });

  it('MockNaLista_EhLayout', () => {
    expect(core.staleKind(['src/styles/layout.css', 'layers/mock.html'], structural)).toBe('layout');
  });

  it('FonteCitadaOuManifesto_EhLayout', () => {
    expect(core.staleKind(['src/ui/shell.ts'], structural)).toBe('layout');
    expect(core.staleKind(['layers.json'], structural)).toBe('layout');
  });

  it('ListaVaziaOuSemEstrutural_EhStyle', () => {
    expect(core.staleKind([], structural)).toBe('style');
    expect(core.staleKind(['a.css'], undefined)).toBe('style');
  });
});

describe('LayoutBackupPaths', () => {
  it('MockAninhado_UsaSoOBasenameSobODiretorioDoCarimbo', () => {
    expect(core.layoutBackupPaths('20261016-130000', 'app/layers/mock.html')).toEqual({
      dir: '.design-history/layout-20261016-130000',
      manifest: '.design-history/layout-20261016-130000/layers.json',
      mock: '.design-history/layout-20261016-130000/mock.html'
    });
  });

  it('MockNaRaiz_MantemONome', () => {
    expect(core.layoutBackupPaths('s', 'mock.html').mock).toBe('.design-history/layout-s/mock.html');
  });

  it('MocksDeMesmoBasenameEmLayoutsDistintos_NaoColidem', () => {
    const a = core.layoutBackupPaths('s', 'app/index.html');
    const b = core.layoutBackupPaths('s', 'admin/index.html', 'admin');
    const c = core.layoutBackupPaths('s', 'shop/index.html', 'shop');
    expect(b.mock).toBe('.design-history/layout-s/layouts/admin/index.html');
    expect(new Set([a.mock, b.mock, c.mock]).size).toBe(3);
    expect(b.dir).toBe(a.dir);
    expect(b.manifest).toBe(a.manifest);
  });
});

describe('SnapshotOriginCovered', () => {
  it('UrlAbsolutaComQuery_Casa', () => {
    expect(core.snapshotOriginCovered('http://localhost:5173/src/styles/layout.css?t=1', ['src/styles/layout.css'])).toBe(true);
  });
  it('IdViteWindowsComBarraInvertida_Casa', () => {
    expect(core.snapshotOriginCovered('C:\\Dev\\WAVE\\src\\styles\\layout.css', ['src/styles/layout.css'])).toBe(true);
  });
  it('SufixoSemFronteira_NaoCasa', () => {
    expect(core.snapshotOriginCovered('/a/xlayout.css', ['layout.css'])).toBe(false);
  });
  it('CaminhoDiferenteMesmoBasename_NaoCasa', () => {
    expect(core.snapshotOriginCovered('/a/src/styles/layout.css', ['other/layout.css'])).toBe(false);
  });
  it('OrigemVaziaOuNula_NaoCasa', () => {
    expect(core.snapshotOriginCovered('', ['a.css'])).toBe(false);
    expect(core.snapshotOriginCovered(null, ['a.css'])).toBe(false);
  });
  it('OrigemUndefined_NaoCasa', () => {
    expect(core.snapshotOriginCovered(undefined, ['a.css'])).toBe(false);
  });
  it('PercentInvalido_NaoLancaECasaPeloTextoCru', () => {
    expect(() => core.snapshotOriginCovered('/a/100%.css', ['100%.css'])).not.toThrow();
    expect(core.snapshotOriginCovered('/a/100%.css', ['100%.css'])).toBe(true);
  });
  it('OrigemComHash_Casa', () => {
    expect(core.snapshotOriginCovered('/a/x.css#frag', ['x.css'])).toBe(true);
  });
  it('FolhaDuplicadaNaLista_Casa', () => {
    expect(core.snapshotOriginCovered('/a/x.css', ['x.css', 'x.css'])).toBe(true);
  });
});

describe('MaskedSheets', () => {
  it('SnapshotMisto_BlocoSemOrigemEOutroComOrigem_DevolveVazio', () => {
    expect(core.maskedSheets(true, [{ origin: 'x', text: '.a{}' }, { origin: null, text: '.b{}' }], ['a.css'])).toEqual([]);
  });
  it('TodosComOrigem_DevolveVazio', () => {
    expect(core.maskedSheets(true, [{ origin: 'x', text: '.a{}' }, { origin: 'y', text: '.b{}' }], ['a.css'])).toEqual([]);
  });
  it('NaoSnapshot_DevolveVazio', () => {
    expect(core.maskedSheets(false, [{ origin: null, text: '.a{color:red}' }], ['a.css'])).toEqual([]);
  });
  it('BlobLegadoComRegras_DevolveAsFolhas', () => {
    expect(core.maskedSheets(true, [{ origin: null, text: '.a{color:red}' }], ['a.css'])).toEqual(['a.css']);
  });
  it('ComentarioPuroSemOrigem_DevolveVazio', () => {
    expect(core.maskedSheets(true, [{ origin: null, text: '/* NÃO LIDO */' }], ['a.css'])).toEqual([]);
  });
  it('BlobLegadoMaisComentarioPuro_DevolveAsFolhas', () => {
    expect(core.maskedSheets(true, [{ origin: null, text: '.a{color:red}' }, { origin: null, text: '/* NÃO LIDO */' }], ['a.css'])).toEqual(['a.css']);
  });
  it('TextoNuloOuIndefinido_ContaComoVazioSemLancar', () => {
    expect(core.maskedSheets(true, [{ origin: null, text: null }, { origin: null }], ['a.css'])).toEqual([]);
  });
  it('OrigemVazia_ContaComoSemOrigem', () => {
    expect(core.maskedSheets(true, [{ origin: '', text: '.a{color:red}' }], ['a.css'])).toEqual(['a.css']);
  });
  it('FolhasDuplicadas_DevolveCopiaDaLista', () => {
    expect(core.maskedSheets(true, [{ origin: null, text: '.a{color:red}' }], ['a.css', 'a.css'])).toEqual(['a.css', 'a.css']);
  });
  it('SnapshotSemBlocos_DevolveVazio', () => {
    expect(core.maskedSheets(true, [], ['a.css'])).toEqual([]);
  });
});

describe('PlaceDeadWarning', () => {
  it('ExisteAvisoDeUrlRemota_InsereAntes', () => {
    const warn = ['URL remota removida: href="//x"', 'outro'];
    core.placeDeadWarning(warn, 'dead');
    expect(warn).toEqual(['dead', 'URL remota removida: href="//x"', 'outro']);
  });
  it('ExisteAvisoDeUrlRemotaNeutralizada_InsereAntes', () => {
    const warn = ['css não encontrado: a.css', 'url() remota neutralizada no CSS: //x'];
    core.placeDeadWarning(warn, 'dead');
    expect(warn).toEqual(['css não encontrado: a.css', 'dead', 'url() remota neutralizada no CSS: //x']);
  });
  it('SemAvisoDeUrlRemota_Acrescenta', () => {
    const warn = ['a', 'b'];
    core.placeDeadWarning(warn, 'dead');
    expect(warn[warn.length - 1]).toBe('dead');
  });
  it('AvisoDeCssNaoEncontrado_ContinuaPrimeiro', () => {
    const warn = ['css não encontrado: a.css', 'URL remota removida: x'];
    core.placeDeadWarning(warn, 'dead');
    expect(warn.indexOf('dead')).toBe(1);
  });
});

describe('ProjectStates', () => {
  it('SemStates_DevolveVazio', () => {
    expect(core.projectStates({ mock: 'a.html' })).toEqual([]);
    expect(core.projectStates(null)).toEqual([]);
  });
  it('StatesForaDeArray_DevolveVazio', () => {
    expect(core.projectStates({ states: { name: 'a', mock: 'a.html' } })).toEqual([]);
    expect(core.projectStates({ states: 'a' })).toEqual([]);
  });
  it('EntradasInvalidas_Descarta', () => {
    const man = { states: [null, 'x', { name: '', mock: 'a.html' }, { name: 'a' }, { name: 'b', mock: 3 }, { name: 'ok', mock: 'ok.html', extra: 1 }] };
    expect(core.projectStates(man)).toEqual([{ name: 'ok', mock: 'ok.html' }]);
  });
  it('NomeIgualAPropriedadeDoPrototipo_Mantem', () => {
    const man = { states: [{ name: 'constructor', mock: 'c.html' }, { name: 'toString', mock: 't.html' }] };
    expect(core.projectStates(man).map((s) => s.name)).toEqual(['constructor', 'toString']);
  });
  it('NomeRepetido_MantemOPrimeiro', () => {
    const man = { states: [{ name: 'a', mock: '1.html' }, { name: 'a', mock: '2.html' }, { name: 'b', mock: '3.html' }] };
    expect(core.projectStates(man)).toEqual([{ name: 'a', mock: '1.html' }, { name: 'b', mock: '3.html' }]);
  });
});

describe('PickState', () => {
  const list = [{ name: 'empty', mock: 'e.html' }, { name: 'csv', mock: 'c.html' }];
  it('NomeExistente_DevolveEsseEstado', () => {
    expect(core.pickState(list, 'csv')).toBe(list[1]);
  });
  it('NomeInexistenteOuNulo_DevolveOPrimeiro', () => {
    expect(core.pickState(list, 'gone')).toBe(list[0]);
    expect(core.pickState(list, null)).toBe(list[0]);
  });
  it('ListaVazia_DevolveNulo', () => {
    expect(core.pickState([], 'csv')).toBeNull();
  });
});

describe('AttrAction', () => {
  const fake = (attrs) => ({
    getAttribute: (n) => (n in attrs ? attrs[n] : null),
    setAttribute: (n, v) => { attrs[n] = String(v); },
    removeAttribute: (n) => { delete attrs[n]; },
  });

  it('DataEAria_Normaliza', () => {
    expect(core.attrAction({ selector: '.dock', name: 'data-dock', value: 'left' }))
      .toEqual({ selector: '.dock', name: 'data-dock', value: 'left', off: null });
    expect(core.attrAction({ selector: '#b', name: 'ARIA-Expanded', value: true, off: false }))
      .toEqual({ selector: '#b', name: 'aria-expanded', value: 'true', off: 'false' });
    expect(core.attrAction({ selector: '#b', name: 'data-n', value: 3 }).value).toBe('3');
  });

  it('NomeForaDeDataAria_Rejeita', () => {
    ['onclick', 'style', 'class', 'href', 'data-', 'aria-', 'data-a b', 'xdata-a', 'data-<x>', '', undefined, 7]
      .forEach((name) => expect(core.attrAction({ selector: '.a', name, value: 'x' })).toBeNull());
  });

  it('EntradaMalformada_Rejeita', () => {
    expect(core.attrAction(undefined)).toBeNull();
    expect(core.attrAction('data-x')).toBeNull();
    expect(core.attrAction({ name: 'data-x', value: 'v' })).toBeNull();
    expect(core.attrAction({ selector: '', name: 'data-x', value: 'v' })).toBeNull();
    expect(core.attrAction({ selector: '.a', name: 'data-x' })).toBeNull();
    expect(core.attrAction({ selector: '.a', name: 'data-x', value: {} })).toBeNull();
    expect(core.attrAction({ selector: '.a', name: 'data-x', value: 'x'.repeat(201) })).toBeNull();
    expect(core.attrAction({ selector: '.a', name: 'data-x', value: 'v', off: {} })).toBeNull();
    expect(core.attrAction({ selector: '.a', name: 'data-x', value: 'x'.repeat(200) })).not.toBeNull();
  });

  it('ToggleSemOff_AlternaEntreValorEAusente', () => {
    const at = core.attrAction({ selector: '.a', name: 'data-collapsed', value: 'true' });
    const attrs = {}; const el = fake(attrs);
    expect(core.attrIsOn(el, at)).toBe(false);
    core.attrToggle(el, at);
    expect(attrs).toEqual({ 'data-collapsed': 'true' });
    expect(core.attrIsOn(el, at)).toBe(true);
    core.attrToggle(el, at);
    expect(attrs).toEqual({});
  });

  it('ToggleComOff_AlternaEntreDoisValores', () => {
    const at = core.attrAction({ selector: '.a', name: 'aria-expanded', value: 'true', off: 'false' });
    const attrs = { 'aria-expanded': 'false' }; const el = fake(attrs);
    core.attrToggle(el, at);
    expect(attrs['aria-expanded']).toBe('true');
    core.attrToggle(el, at);
    expect(attrs['aria-expanded']).toBe('false');
  });

  it('ToggleComOutroValor_SubstituiPeloValor', () => {
    const at = core.attrAction({ selector: '.a', name: 'data-dock', value: 'left' });
    const attrs = { 'data-dock': 'right' }; const el = fake(attrs);
    core.attrToggle(el, at);
    expect(attrs['data-dock']).toBe('left');
  });

  it('DeadInteractions_AttrSemAlvo_ListaOSeletor', () => {
    const alive = new Set(['.dock']); const count = (sel) => (alive.has(sel) ? 1 : 0);
    const items = [{ label: 'Dock', groups: [{ items: [
      { label: 'Esq', attr: { selector: '.dock', name: 'data-dock', value: 'left' } },
      { label: 'Dir', attr: { selector: '.nada', name: 'data-dock', value: 'right' } },
      { label: 'Ruim', attr: { selector: '.nada2', name: 'onclick', value: 'x' } },
    ] }] }];
    expect(core.deadInteractions(items, count)).toEqual([{ label: 'Dock › Dir', sel: '.nada' }]);
  });
});

describe('AppearanceDefaults', () => {
  it('AppearanceDefaults_Valores_IguaisAosDataPropsAntigos', () => {
    expect(core.APPEARANCE_DEFAULTS).toEqual({
      theme: 'Gray · 1 Grafite', accent: '5 · Cinza médio', selectColor: 'Coral', originColors: 'Mono · cor de seleção',
      panelHeader: 'B · Faixas rotuladas', sliderScale: 85, fontScale: 1, bmAlpha: 15,
    });
  });

  it('AppearanceDefaults_CfgKeys_TodaChaveTemDefault', () => {
    expect(core.CFG_KEYS).not.toContain('logoGrad');
    for (const k of core.CFG_KEYS) expect(core.APPEARANCE_DEFAULTS).toHaveProperty(k);
  });

  it('AppearanceDefaults_Objeto_Congelado', () => {
    expect(core.APPEARANCE_DEFAULTS).toBeTypeOf('object');
    expect(Object.isFrozen(core.APPEARANCE_DEFAULTS)).toBe(true);
  });
});

describe('Tooltip', () => {
  it('AcaoComAtalho_RetornaAcaoEAtalho', () => {
    expect(core.tooltip('orbitLeft')).toBe('Girar à esquerda (Q)');
    expect(core.tooltip('panUp')).toBe('Pan para cima (↑)');
    expect(core.tooltip('zoomIn')).toBe('Zoom + (+)');
    expect(core.tooltip('rightPanel', 'Recolher o painel de propriedades')).toBe('Recolher o painel de propriedades (P)');
    expect(core.tooltip('codeApply')).toBe('Aplicar (Ctrl+Enter)');
    expect(core.tooltip('escape', 'Fechar')).toBe('Fechar (Esc)');
    expect(core.tooltip('measure', 'Medidas ligadas')).toBe('Medidas ligadas (M)');
  });

  it('AcaoSemAtalho_RetornaSoAcao', () => {
    expect(core.tooltip('toggleNode')).toBe('Recolher / expandir');
    expect(core.tooltip('isolate')).toBe('Isolar o ramo da seleção');
    expect(core.tooltip('nope')).toBe('');
    expect(core.tooltip('nope', 'X')).toBe('');
  });
});

describe('Shortcuts', () => {
  it('Registro_SemTeclaDuplicada', () => {
    const ids = core.ACTIONS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const scope of ['global', 'ctrl']) {
      const keys = core.ACTIONS.filter((a) => a.scope === scope).flatMap((a) => a.keys.map((k) => k.toLowerCase()));
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('Registro_SemTeclaSemDescricao', () => {
    expect(core.SHORTCUTS).toHaveLength(7);
    for (const [group, rows] of core.SHORTCUTS) {
      expect(group).toBeTypeOf('string');
      for (const row of rows) {
        expect(row).toHaveLength(2);
        for (const cell of row) {
          expect(cell).toBeTypeOf('string');
          expect(cell.length).toBeGreaterThan(0);
          expect(cell).not.toContain('|');
        }
      }
    }
    for (const a of core.ACTIONS) {
      expect(a.label, a.id).toBeTruthy();
      if (a.scope === 'none') { expect(a.keys, a.id).toEqual([]); expect(a.hint, a.id).toBeUndefined(); }
      else expect(a.hint, a.id).toBeTruthy();
      if (a.scope === 'global' || a.scope === 'ctrl') expect(a.keys.length, a.id).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('KeyAction', () => {
  it('TeclaGlobal_ResolveId', () => {
    for (const a of core.ACTIONS.filter((x) => x.scope === 'global')) {
      for (const k of a.keys) {
        expect(core.keyAction(k), k).toBe(a.id);
        if (k.length === 1) expect(core.keyAction(k.toUpperCase()), k.toUpperCase()).toBe(a.id);
      }
    }
    for (const k of ['x', 'Enter', 'z', 'constructor']) expect(core.keyAction(k), k).toBeNull();
  });
});

describe('GroupPlanesByZ', () => {
  it('MesmoZ_UmGrupoNaOrdemDeEntrada', () => {
    const g = core.groupPlanesByZ([{ id: '0.2', z: 90 }, { id: '0.1', z: 90 }, { id: '0.3', z: 90 }]);
    expect(g).toEqual([{ z: 90, ids: ['0.2', '0.1', '0.3'] }]);
  });

  it('ZDiferente_GruposOrdenadosPorZ', () => {
    const g = core.groupPlanesByZ([{ id: 'a', z: 180 }, { id: 'b', z: 0 }, { id: 'c', z: 90 }, { id: 'd', z: 0 }, { id: 'e', z: -0.5 }]);
    expect(g).toEqual([{ z: -0.5, ids: ['e'] }, { z: 0, ids: ['b', 'd'] }, { z: 90, ids: ['c'] }, { z: 180, ids: ['a'] }]);
  });

  it('ZProximo_ArredondaA001', () => {
    const g = core.groupPlanesByZ([{ id: 'a', z: 90.001 }, { id: 'b', z: 89.996 }, { id: 'c', z: 90.02 }]);
    expect(g).toEqual([{ z: 90, ids: ['a', 'b'] }, { z: 90.02, ids: ['c'] }]);
  });

  it('ZNegativoQuaseZero_NaoViraMenosZero', () => {
    const g = core.groupPlanesByZ([{ id: 'a', z: -0.001 }, { id: 'b', z: 0 }]);
    expect(g).toHaveLength(1);
    expect(Object.is(g[0].z, 0)).toBe(true);
    expect(g[0].ids).toEqual(['a', 'b']);
  });

  it('ListaVazia_SemGrupos', () => {
    expect(core.groupPlanesByZ([])).toEqual([]);
  });
});

describe('KeyMap', () => {
  it('TeclaComHandler_EstaNoPainel', () => {
    const token = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', PageUp: 'PgUp', PageDown: 'PgDn', Escape: 'Esc', '-': '−' };
    const cells = core.SHORTCUTS.flatMap(([, rows]) => rows.map(([keys]) => keys));
    const panel = new Set(cells.filter((c) => !c.includes('(')).flatMap((c) => c.split(' ').map((t) => t.toLowerCase())));
    const handled = core.ACTIONS.filter((a) => a.scope === 'global' || a.scope === 'ctrl').flatMap((a) => a.keys);
    const missing = handled.filter((k) => !panel.has((token[k] || k).toLowerCase()));
    expect(missing, 'teclas tratadas ausentes do painel: ' + missing.join(' ')).toEqual([]);
    expect(cells).toContain('Esc');
  });
});

describe('BranchZ', () => {
  it('SemCollapse_ProfundidadeRelativaARaiz', () => {
    expect(core.branchZ(5, 3, null, 10)).toBe(20);
    expect(core.branchZ(3, 3, null, 10)).toBe(0);
  });

  it('BranchZ_CollapseAt_ClampaProfundidade', () => {
    expect(core.branchZ(7, 3, 5, 10)).toBe(20);
    expect(core.branchZ(4, 3, 5, 10)).toBe(10);
    expect(core.branchZ(5, 3, 5, 10)).toBe(20);
  });

  it('CollapseAtZero_NaoEhTratadoComoAusente', () => {
    expect(core.branchZ(4, 0, 0, 10)).toBe(0);
  });
});

describe('BranchOf', () => {
  const nodes = [
    { id: '0', depth: 0 }, { id: '0.0', depth: 1 }, { id: '0.0.0', depth: 2 },
    { id: '0.1', depth: 1 }, { id: '0.10', depth: 1 }
  ];
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

  it('Raiz_IncluiRaizEDescendentesPorPrefixo', () => {
    expect([...core.branchOf(nodes, byId, '0.0')].sort()).toEqual(['0.0', '0.0.0']);
  });

  it('PrefixoNumerico_NaoVazaParaIrmaos', () => {
    expect([...core.branchOf(nodes, byId, '0.1')]).toEqual(['0.1']);
  });

  it('ByIdObjetoSimples_NaoLanca', () => {
    expect([...core.branchOf(nodes, {}, '0.1')]).toEqual(['0.1']);
  });

  it('BranchOf_RaizInexistente_Null', () => {
    expect(core.branchOf(nodes, byId, '9.9')).toBeNull();
    expect(core.branchOf(nodes, byId, null)).toBeNull();
    expect(core.branchOf(nodes, byId, '')).toBeNull();
  });
});

describe('InBranchOf', () => {
  it('RaizEDescendentes_PorPrefixoComPonto', () => {
    expect(core.inBranchOf('0.1', '0.1')).toBe(true);
    expect(core.inBranchOf('0.1.2', '0.1')).toBe(true);
    expect(core.inBranchOf('0.10', '0.1')).toBe(false);
  });
});

describe('AncestorAt', () => {
  it('AncestorAt_DepthInside_ReturnsPrefix', () => {
    expect(core.ancestorAt('0.2.1.4', 0)).toBe('0');
    expect(core.ancestorAt('0.2.1.4', 2)).toBe('0.2.1');
  });
  it('AncestorAt_OwnDepth_ReturnsSameId', () => {
    expect(core.ancestorAt('0.2.1.4', 3)).toBe('0.2.1.4');
  });
  it('AncestorAt_PastDepth_ReturnsSameId', () => {
    expect(core.ancestorAt('0.2', 9)).toBe('0.2');
  });
});

describe('CtxMenuModel', () => {
  const nodes = [
    { id: '0', depth: 0, name: '.shell' },
    { id: '0.0', depth: 1, name: '.workspace' },
    { id: '0.0.0', depth: 2, name: '.stage' },
    { id: '0.0.0.0', depth: 3, name: '.toolbar' },
    { id: '0.0.0.0.0', depth: 4, name: '.chip-a' },
    { id: '0.0.0.0.1', depth: 4, name: '.chip-b' },
    { id: '0.0.0.0.0.0', depth: 5, name: '.label' },
    { id: '0.0.1', depth: 2, name: '.side' },
    { id: '0.0.1.0', depth: 3, name: '.side-item' }
  ];
  const ids = (m) => m.items.map((i) => i.id);

  it('Flat_SemRamo_OferecaExplodirERequisicao', () => {
    const m = core.ctxMenuModel({ nodes, selId: '0.0.0.0', flat: true, explodeFrom: null, collapseAt: null });
    expect(ids(m)).toEqual(['explode', 'request']);
    expect(m.items[0]).toEqual({ id: 'explode', label: 'Explodir daqui', hint: 'só o ramo' });
    expect(m.items[1]).toEqual({ id: 'request', label: 'Requisição', hint: '→ Ajustes' });
    expect(m.header).toEqual({ name: '.toolbar', depth: 3 });
  });

  it('Explodido_DockOn_SemExplodir', () => {
    const m = core.ctxMenuModel({ nodes, selId: '0.0.0.0', flat: false, explodeFrom: null, collapseAt: null });
    expect(ids(m)).toEqual(['request']);
    const inBranch = core.ctxMenuModel({ nodes, selId: '0.0.0.0.0', flat: false, explodeFrom: '0.0.0.0', collapseAt: null });
    expect(ids(inBranch)).toEqual(['request']);
  });

  it('NoDoRamo_OferecaRecolherERequisicao', () => {
    const m = core.ctxMenuModel({ nodes, selId: '0.0.0.0.0', flat: true, explodeFrom: '0.0.0.0', collapseAt: null });
    expect(ids(m)).toEqual(['collapse', 'request']);
    expect(m.items[0]).toEqual({ id: 'collapse', label: 'Recolher até aqui', hint: 'L5+ → L4' });
  });

  it('RaizDoRamo_RecolherDesfazExplodir', () => {
    const m = core.ctxMenuModel({ nodes, selId: '0.0.0.0', flat: true, explodeFrom: '0.0.0.0', collapseAt: null });
    expect(ids(m)).toEqual(['collapse', 'request']);
    expect(m.items[0].hint).toBe('L4+ → L3');
  });

  it('FueraDoRamo_NaoOfereceRecolher', () => {
    const m = core.ctxMenuModel({ nodes, selId: '0.0.1.0', flat: true, explodeFrom: '0.0.0.0', collapseAt: null });
    expect(ids(m)).toEqual(['explode', 'request']);
  });

  it('LayersKinds_AncestorSelectedDescendantOutside', () => {
    const m = core.ctxMenuModel({ nodes, selId: '0.0.0.0', flat: true, explodeFrom: null, collapseAt: null });
    expect(m.layers).toEqual([
      { d: 0, kind: 'ancestor', count: 1 }, { d: 1, kind: 'ancestor', count: 1 },
      { d: 2, kind: 'ancestor', count: 2 }, { d: 3, kind: 'selected', count: 2 },
      { d: 4, kind: 'descendant', count: 2, inBranch: 2 }, { d: 5, kind: 'descendant', count: 1, inBranch: 1 }
    ]);
    const o = core.ctxMenuModel({ nodes, selId: '0.0.1', flat: true, explodeFrom: null, collapseAt: null });
    expect(o.layers.map((l) => [l.d, l.kind, l.count, l.inBranch])).toEqual([
      [0, 'ancestor', 1, undefined], [1, 'ancestor', 1, undefined], [2, 'selected', 2, undefined],
      [3, 'descendant', 2, 1], [4, 'outside', 2, undefined], [5, 'outside', 1, undefined]
    ]);
  });

  it('GhostPlane_DeeperThanCollapseAt_NoCollapseItem', () => {
    const m = core.ctxMenuModel({ nodes, selId: '0.0.0.0.0.0', flat: true, explodeFrom: '0.0.0.0', collapseAt: 4 });
    expect(ids(m)).toEqual(['request']);
    const at = core.ctxMenuModel({ nodes, selId: '0.0.0.0.0', flat: true, explodeFrom: '0.0.0.0', collapseAt: 4 });
    expect(ids(at)).toEqual(['request']); // already the collapse plane: collapsing there would do nothing
    const above = core.ctxMenuModel({ nodes, selId: '0.0.0.0', flat: true, explodeFrom: '0.0.0.0', collapseAt: 4 });
    expect(ids(above)).toEqual(['collapse', 'request']);
  });

  it('DepthsSemDescendentes_Outside', () => {
    const m = core.ctxMenuModel({ nodes, selId: '0.0.1', flat: true, explodeFrom: null, collapseAt: null });
    expect(m.layers.map((l) => [l.d, l.kind])).toEqual([
      [0, 'ancestor'], [1, 'ancestor'], [2, 'selected'], [3, 'descendant'], [4, 'outside'], [5, 'outside']
    ]);
  });

  it('SelecaoInexistente_Null', () => {
    expect(core.ctxMenuModel({ nodes, selId: 'x', flat: true, explodeFrom: null, collapseAt: null })).toBeNull();
  });
});

describe('RequestsMarkdown', () => {
  const base = { project: 'Traval', version: '0.25', stamp: '17/10/2026 14:32', mock: 'layers/mock.html', layouts: 1, confirm: false };
  const r1 = {
    id: 'R1', layoutId: 'main', nodeKey: 'k1', path: '.shell > .workspace > .chart-stage > .studies-toolbar',
    text: 'Agrupar TF e Visual à esquerda e levar os chips para a direita.', createdAt: 1,
    name: '.studies-toolbar', depth: 3, uses: 1,
    alvo: 'src/ui/studies.css › .studies-toolbar · L41', caixa: '612×28 px · 1 uso',
    estilos: 'display:flex; gap:6px; padding:4px 12px; background:#353a41'
  };
  const r3 = {
    id: 'R3', layoutId: 'main', nodeKey: 'k3', path: '… > .studies-toolbar > .studies-toolbar-chips > .chip:nth-of-type(1–4)',
    text: 'O chip ativo precisa de contraste maior.', createdAt: 3, name: '.chip.studies-toolbar-chip', depth: 5, uses: 4,
    alvo: 'src/ui/studies.css › .studies-toolbar-chip · L88', caixa: '64×22 px',
    texts: ['EMA 9', 'RSI', 'VWAP', '+'], estilos: 'background:#3f454d; border-radius:3px', pendente: 'border-radius 3px → 999px'
  };
  const lines = (s) => s.split('\n');

  it('RequestsMarkdown_UmaRequest_FormatoDoBoard', () => {
    expect(core.requestsMarkdown({ ...base, requests: [r1] })).toBe([
      '## Requisições Manuais · Traval · 1',
      '<!-- Layers 0.25 · 17/10/2026 14:32 · mock layers/mock.html -->',
      '',
      '### R1 · .studies-toolbar (L3)',
      '- alvo: src/ui/studies.css › .studies-toolbar · L41',
      '- caminho: .shell > .workspace > .chart-stage > .studies-toolbar',
      '- caixa: 612×28 px · 1 uso',
      '- estilos: display:flex; gap:6px; padding:4px 12px; background:#353a41',
      '- pedido: Agrupar TF e Visual à esquerda e levar os chips para a direita.'
    ].join('\n'));
  });

  it('RequestsMarkdown_ConfirmPorRequest_SoAMarcadaRecebeStatus', () => {
    const out = core.requestsMarkdown({ ...base, requests: [{ ...r1, confirm: true }, r3] });
    expect(out.match(/- status: alvo a confirmar/g)).toHaveLength(1);
    expect(out.indexOf('- status: alvo a confirmar')).toBeLessThan(out.indexOf('### R3'));
    expect(core.requestsMarkdown({ ...base, requests: [{ ...r1, confirm: false }] })).not.toContain('status:');
  });

  it('RequestsMarkdown_ConfirmGlobal_MarcaTodas', () => {
    const out = core.requestsMarkdown({ ...base, confirm: true, requests: [r1, r3] });
    expect(out.match(/- status: alvo a confirmar/g)).toHaveLength(2);
  });

  it('RequestsMarkdown_VariosUsos_MarcaXN', () => {
    const out = core.requestsMarkdown({ ...base, requests: [r1, r3] });
    expect(out).toContain('### R3 · .chip.studies-toolbar-chip (L5) ×4\n');
    expect(out).toContain('### R1 · .studies-toolbar (L3)\n');
    expect(out).toContain('\n\n### R3 ');
    expect(out.startsWith('## Requisições Manuais · Traval · 2\n')).toBe(true);
  });

  it('RequestsMarkdown_BlocoR3_TextosEPendente_Ordem', () => {
    const out = core.requestsMarkdown({ ...base, requests: [r3] });
    expect(lines(out).slice(3)).toEqual([
      '### R3 · .chip.studies-toolbar-chip (L5) ×4',
      '- alvo: src/ui/studies.css › .studies-toolbar-chip · L88',
      '- caminho: … > .studies-toolbar > .studies-toolbar-chips > .chip:nth-of-type(1–4)',
      '- texto: “EMA 9”, “RSI”, “VWAP”, “+”',
      '- caixa: 64×22 px',
      '- estilos: background:#3f454d; border-radius:3px',
      '- ajuste pendente: border-radius 3px → 999px',
      '- pedido: O chip ativo precisa de contraste maior.'
    ]);
  });

  it('RequestsMarkdown_TextoComCercaECrases_NaoQuebra', () => {
    const text = 'Usar `a | b` e "aspas"\n```css\n.x { color: red }\n```\n# titulo\n- item\n\nfim';
    const out = core.requestsMarkdown({ ...base, requests: [{ ...r1, text }] });
    lines(out).forEach((l) => {
      expect(/^(#|```|- )/.test(l)).toBe(l.startsWith('## ') || l.startsWith('### ') || /^- (alvo|caminho|caixa|estilos|pedido): /.test(l));
    });
    expect(out).toContain('- pedido: Usar `a | b` e "aspas"\n    ```css\n    .x { color: red }\n    ```\n    # titulo\n    - item\n    \n    fim');
  });

  it('RequestsMarkdown_PedidoMultilinha_IndentaContinuacao', () => {
    const out = core.requestsMarkdown({ ...base, requests: [{ ...r1, text: 'a\r\nb\rc' }] });
    expect(out.endsWith('- pedido: a\n    b\n    c')).toBe(true);
  });

  it('RequestsMarkdown_TextoLongo_NaoTrunca', () => {
    const text = 'x'.repeat(10240);
    const out = core.requestsMarkdown({ ...base, requests: [{ ...r1, text }] });
    expect(out.endsWith('- pedido: ' + text)).toBe(true);
  });

  it('RequestsMarkdown_NomeComQuebraDeLinha_Colapsa', () => {
    const out = core.requestsMarkdown({ ...base, requests: [{ ...r1, name: 'span\n# x\r\nfim', alvo: 'a\nb' }] });
    expect(lines(out)[3]).toBe('### R1 · span # x fim (L3)');
    expect(out).toContain('\n- alvo: a b\n');
  });

  it('RequestsMarkdown_SemNome_UsaUltimoSegmentoDoCaminho', () => {
    const { name: _n, ...noName } = r1;
    expect(lines(core.requestsMarkdown({ ...base, requests: [noName] }))[3]).toBe('### R1 · .studies-toolbar (L3)');
    const bare = { id: 'R9', layoutId: 'm', nodeKey: 'k', path: '', text: 't', createdAt: 1 };
    const out = core.requestsMarkdown({ ...base, requests: [bare] });
    expect(lines(out).slice(3)).toEqual(['### R9 · R9', '- pedido: t']);
  });

  it('RequestsMarkdown_SemEstilos_OmiteLinha', () => {
    const { estilos: _e, ...noStyle } = r1;
    const out = core.requestsMarkdown({ ...base, requests: [noStyle, { ...r3, id: 'R2', estilos: '', pendente: null, texts: [] }] });
    expect(out).not.toContain('- estilos:');
    expect(out).not.toContain('- ajuste pendente:');
    expect(out).not.toContain('- texto:');
  });

  it('RequestsMarkdown_MultiLayout_IncluiLayout', () => {
    const out = core.requestsMarkdown({ ...base, layouts: 3, requests: [r1, { ...r3, layoutId: 'Tela principal' }] });
    expect(lines(out)[1]).toBe('<!-- Layers 0.25 · 17/10/2026 14:32 · mock layers/mock.html · 3 layouts -->');
    expect(out).toContain('### R1 · .studies-toolbar (L3) · layout: main\n');
    expect(out).toContain('### R3 · .chip.studies-toolbar-chip (L5) ×4 · layout: Tela principal\n');
  });

  it('RequestsMarkdown_Confirm_MarcaAlvoAConfirmar', () => {
    const out = core.requestsMarkdown({ ...base, confirm: true, requests: [r1, r3] });
    const ls = lines(out);
    ls.forEach((l, i) => {
      if (l.startsWith('### ')) expect(ls[i + 1]).toBe('- status: alvo a confirmar');
    });
    expect(out.match(/- status: alvo a confirmar/g)).toHaveLength(2);
    expect(core.requestsMarkdown({ ...base, requests: [r1] })).not.toContain('status:');
  });

  it('RequestsMarkdown_CamposInvalidos_NaoLancaNemImprimeUndefined', () => {
    const bad = [
      { id: 'R1', layoutId: 'm', nodeKey: 'k', path: 'a > b', text: 'x', createdAt: 1, depth: NaN, uses: 0, texts: 'abc' },
      { id: 'R2', layoutId: 'm', nodeKey: 'k', path: 'a > b', text: 'y', createdAt: 1, depth: Infinity, uses: Infinity, texts: [null, 1, '', 'ok'] },
      { layoutId: 'm', nodeKey: 'k', path: 'a', createdAt: 1 },
      null, undefined, 7, []
    ];
    let out;
    expect(() => { out = core.requestsMarkdown({ layouts: 3, requests: bad }); }).not.toThrow();
    expect(out).not.toMatch(/undefined|NaN|null|Infinity/);
    expect(out.split('\n')[0]).toBe('## Requisições Manuais ·  · 3');
    expect(out).toContain('- texto: “ok”');
    expect(out).not.toContain('abc');
    expect(out).toContain('### R1 · b · layout: m');
    expect(out.endsWith('- pedido: ')).toBe(true);
    expect(core.requestsMarkdown({ ...base, requests: [null, {}] }).startsWith('## Requisições Manuais · Traval · 1')).toBe(true);
    expect(core.requestsMarkdown({ ...base, requests: [null, 3] })).toBe('');
  });

  it('RequestsMarkdown_PedidoComQuebraFinal_SemLinhaSoDeEspacos', () => {
    const out = core.requestsMarkdown({ ...base, requests: [{ ...r1, text: 'x\n' }] });
    expect(lines(out).pop()).toBe('- pedido: x');
  });

  it('RequestsMarkdown_Lista_Vazia_String_Vazia', () => {
    expect(core.requestsMarkdown({ ...base, requests: [] })).toBe('');
    expect(core.requestsMarkdown({ ...base })).toBe('');
  });
});

describe('ProjectLayouts', () => {
  it('SemLayouts_MainImplicitoIdenticoAoDeHoje', () => {
    const man = { name: 'Traval', mock: 'mock.html', states: [{ name: 'a', mock: 'a.html' }, { name: '', mock: 'x' }] };
    expect(core.projectLayouts(man)).toEqual([{ id: 'main', name: 'Traval', mock: 'mock.html', states: core.projectStates(man) }]);
  });

  it('SemLayoutsSemNomeNemMock_MainComMockNulo', () => {
    expect(core.projectLayouts({})).toEqual([{ id: 'main', name: 'main', mock: null, states: [] }]);
    expect(core.projectLayouts(null)).toEqual([{ id: 'main', name: 'main', mock: null, states: [] }]);
    expect(core.projectLayouts({ mock: 3 })[0].mock).toBeNull();
  });

  it('IdsInvalidosERepetidos_InvalidaSaiPrimeiroFica', () => {
    const out = core.projectLayouts({ layouts: [
      { id: 'a b', mock: 'x.html' }, { id: 'a|b', mock: 'x.html' }, { id: '', mock: 'x.html' }, { id: 'ok', mock: '' },
      { id: 'x'.repeat(41), mock: 'x.html' }, null, 'str', { id: 'dup', name: 'Primeiro', mock: 'p.html' },
      { id: 'dup', name: 'Segundo', mock: 's.html' }, { id: 'A_b-1', mock: 'z.html' }] });
    expect(out.map((l) => l.id)).toEqual(['dup', 'A_b-1']);
    expect(out[0].name).toBe('Primeiro');
    expect(out[1].name).toBe('A_b-1');
  });

  it('IdsQueDiferemSoNaCaixa_SaoDuplicadosPrimeiroFica', () => {
    const out = core.projectLayouts({ layouts: [{ id: 'Admin', name: 'Um', mock: 'a.html' }, { id: 'admin', name: 'Dois', mock: 'b.html' }, { id: 'ADMIN', mock: 'c.html' }, { id: 'shop', mock: 's.html' }] });
    expect(out.map((l) => l.id)).toEqual(['Admin', 'shop']);
  });

  it('NomeNaoStringOuVazio_CaiNoId', () => {
    const out = core.projectLayouts({ layouts: [{ id: 'a', name: '', mock: 'a.html' }, { id: 'b', name: 7, mock: 'b.html' }, { id: 'c', name: 'Cee', mock: 'c.html' }] });
    expect(out.map((l) => l.name)).toEqual(['a', 'b', 'Cee']);
  });

  it('PrimeiroDuplicadoInvalido_SegundoValidoVence', () => {
    const out = core.projectLayouts({ layouts: [{ id: 'd', name: 'Ruim', mock: '' }, { id: 'd', name: 'Bom', mock: 'd.html' }] });
    expect(out).toEqual([{ id: 'd', name: 'Bom', mock: 'd.html', states: [] }]);
  });

  it('StatesPorLayout_ViaProjectStates', () => {
    const out = core.projectLayouts({ layouts: [{ id: 'a', mock: 'a.html', states: [{ name: 's1', mock: 's1.html' }, { name: 's1', mock: 'dup.html' }, { name: 'bad' }] }, { id: 'b', mock: 'b.html' }] });
    expect(out[0].states).toEqual([{ name: 's1', mock: 's1.html' }]);
    expect(out[1].states).toEqual([]);
  });

  it('LayoutsValido_IgnoraMockEStatesDaRaiz', () => {
    const out = core.projectLayouts({ name: 'P', mock: 'root.html', states: [{ name: 'r', mock: 'r.html' }], layouts: [{ id: 'a', mock: 'a.html' }] });
    expect(out).toEqual([{ id: 'a', name: 'a', mock: 'a.html', states: [] }]);
  });

  it('LayoutsSemNenhumaValida_CaiNoMainImplicito', () => {
    const out = core.projectLayouts({ name: 'P', mock: 'root.html', layouts: [{ id: 'bad id', mock: 'a.html' }, {}] });
    expect(out).toEqual([{ id: 'main', name: 'P', mock: 'root.html', states: [] }]);
    expect(core.projectLayouts({ mock: 'r.html', layouts: 'x' })[0].mock).toBe('r.html');
  });
});

describe('PickLayout', () => {
  const list = [{ id: 'a' }, { id: 'b' }];
  it('Pedido_Devolve', () => { expect(core.pickLayout(list, 'b')).toBe(list[1]); });
  it('Desconhecido_PrimeiroDaLista', () => { expect(core.pickLayout(list, 'zz')).toBe(list[0]); });
  it('ListaVazia_Nulo', () => { expect(core.pickLayout([], 'a')).toBeNull(); expect(core.pickLayout(null, 'a')).toBeNull(); });
});

describe('LayoutKeys', () => {
  it('Main_ChavesIguaisAsAntigas', () => {
    expect(core.layoutPendingKey('fx:a', 'main')).toBe('fx:a');
    expect(core.layoutPendingKey('fx:a', '')).toBe('fx:a');
    expect(core.layoutPendingKey('fx:a')).toBe('fx:a');
    expect(core.stateMapKey('fx:a', 'main')).toBe('fx:a');
    expect(core.stateMapKey(null, 'main')).toBe('-');
    expect(core.stateMapKey(undefined)).toBe('-');
  });

  it('OutroLayout_ConcatenaComPipe', () => {
    expect(core.layoutPendingKey('fx:a', 'mobile')).toBe('fx:a|mobile');
    expect(core.stateMapKey('fx:a', 'mobile')).toBe('fx:a|mobile');
    expect(core.stateMapKey(null, 'mobile')).toBe('-|mobile');
  });

  it('BaseNula_PendingKeyNula', () => {
    expect(core.layoutPendingKey(null, 'mobile')).toBeNull();
    expect(core.layoutPendingKey(undefined, 'main')).toBeNull();
  });
});

describe('InteractionsFor', () => {
  it('SemLayoutNaInteracao_ValeParaTodos', () => {
    const list = [{ key: 'a' }, { key: 'b', layout: 'm' }, { sep: 'x' }, { key: 'c', layout: 'd' }];
    expect(core.interactionsFor(list, 'm')).toEqual([{ item: list[0], index: 0 }, { item: list[1], index: 1 }, { item: list[2], index: 2 }]);
    expect(core.interactionsFor(list, 'd').map((r) => r.index)).toEqual([0, 2, 3]);
  });

  it('IndiceOriginalPreservado_MesmoComDescartes', () => {
    const list = [null, { key: 'a', layout: 'x' }, 'str', { key: 'b', layout: 5 }, { key: 'c' }];
    expect(core.interactionsFor(list, 'y').map((r) => r.index)).toEqual([4]);
    expect(core.interactionsFor(list, 'x').map((r) => r.index)).toEqual([1, 4]);
  });

  it('SeparadorComLayout_SegueARegraDoLayout', () => {
    const list = [{ sep: 'Geral' }, { sep: 'So mobile', layout: 'mobile' }];
    expect(core.interactionsFor(list, 'main').map((r) => r.index)).toEqual([0]);
    expect(core.interactionsFor(list, 'mobile').map((r) => r.index)).toEqual([0, 1]);
  });

  it('NaoArray_Vazio', () => {
    expect(core.interactionsFor(undefined, 'main')).toEqual([]);
    expect(core.interactionsFor({}, 'main')).toEqual([]);
  });
});

describe('MergeLayoutRequests', () => {
  const r = (id, extra) => ({ id, ...extra });

  it('SegueAOrdemComAtivoNoLugar', () => {
    const out = core.mergeLayoutRequests(['a', 'b', 'c'], 'b', [r('b1')], { a: [r('a1'), r('a2')], b: [r('velho')], c: [r('c1')] });
    expect(out.map((x) => x.id)).toEqual(['a1', 'a2', 'b1', 'c1']);
  });

  it('IdFaltandoOuInvalido_Descarta', () => {
    const out = core.mergeLayoutRequests(['a'], 'a', [r('ok'), { id: 3 }, {}, null, 'x', [r('z')]], {});
    expect(out.map((x) => x.id)).toEqual(['ok']);
  });

  it('IdsForaDeOrder_AnexadosOrdenadosPorId', () => {
    const out = core.mergeLayoutRequests(['a'], 'a', [r('a1')], { z: [r('z1')], m: [r('m1')], a: [r('ignorado')] });
    expect(out.map((x) => x.id)).toEqual(['a1', 'm1', 'z1']);
  });

  it('AtivoForaDeOrder_NaoPerdePedidos', () => {
    const out = core.mergeLayoutRequests(['a'], 'n', [r('n1')], { a: [r('a1')] });
    expect(out.map((x) => x.id)).toEqual(['a1', 'n1']);
  });

  it('Copia_NaoCompartilhaRegistroNemTexts', () => {
    const src = r('a1', { texts: ['t'] });
    const out = core.mergeLayoutRequests(['a'], 'a', [src], {});
    expect(out[0]).not.toBe(src);
    expect(out[0]).toEqual(src);
    expect(out[0].texts).not.toBe(src.texts);
  });

  it('OrderComIdRepetido_NaoDuplicaPedidos', () => {
    const out = core.mergeLayoutRequests(['a', 'b', 'a'], 'a', [r('a1')], { b: [r('b1')] });
    expect(out.map((x) => x.id)).toEqual(['a1', 'b1']);
  });

  it('IdsComNomeDePrototype_NaoVazamMembrosDoObject', () => {
    const none = core.mergeLayoutRequests(['constructor', '__proto__', 'toString', 'a'], 'a', [r('a1')], {});
    expect(none.map((x) => x.id)).toEqual(['a1']);
    const others = Object.create(null); others.constructor = [r('c1')]; others.__proto__ = [r('p1')];
    expect(core.mergeLayoutRequests(['constructor', '__proto__', 'a'], 'a', [r('a1')], others).map((x) => x.id)).toEqual(['c1', 'p1', 'a1']);
    expect(core.mergeLayoutRequests(['constructor'], 'constructor', [r('c1')], undefined).map((x) => x.id)).toEqual(['c1']);
  });

  it('EntradasAusentes_Vazio', () => {
    expect(core.mergeLayoutRequests(['a', 'b'], 'a', undefined, undefined)).toEqual([]);
    expect(core.mergeLayoutRequests(undefined, 'a', [r('a1')], { b: [r('b1')] }).map((x) => x.id)).toEqual(['a1', 'b1']);
  });
});

describe('TouchLayoutEntries / ClearLayoutEntries', () => {
  const put = (st, key, at) => core.setPending(st, key, { hash: 'h', changes: [pendingChange({})] }, at);
  const seed = (st, key, at) => {
    const all = JSON.parse(st.getItem('layers/v1/pending') || '{"schema":1,"byProject":{}}');
    all.byProject[key] = { savedAt: at, hash: 'h', changes: [pendingChange({})], requests: [] };
    st.setItem('layers/v1/pending', JSON.stringify(all));
  };

  it('Touch_RenovaSoIrmasEIrmaSobreviveAoTTL', () => {
    const st = memStorage();
    seed(st, 'fx:a', 0); seed(st, 'fx:a|mobile', 0); seed(st, 'fx:b|mobile', 0);
    expect(core.touchLayoutEntries(st, 'fx:a', 20 * DAY)).toBe(true);
    expect(core.getPending(st, 'fx:a|mobile').savedAt).toBe(20 * DAY);
    expect(core.getPending(st, 'fx:a').savedAt).toBe(0);
    expect(core.getPending(st, 'fx:b|mobile').savedAt).toBe(0);
    put(st, 'fx:c', 40 * DAY);
    expect(core.getPending(st, 'fx:a|mobile')).not.toBeNull();
    expect(core.getPending(st, 'fx:a')).toBeNull();
    expect(core.getPending(st, 'fx:b|mobile')).toBeNull();
  });

  it('Touch_NaoRessuscitaExpirada', () => {
    const st = memStorage();
    seed(st, 'fx:a|mobile', 0); seed(st, 'fx:a|tablet', 25 * DAY);
    core.touchLayoutEntries(st, 'fx:a', 31 * DAY);
    expect(core.getPending(st, 'fx:a|mobile')).toBeNull();
    expect(core.getPending(st, 'fx:a|tablet').savedAt).toBe(31 * DAY);
  });

  it('Touch_IncludeBase_RenovaTambemABaseExataEPreservaOutrosProjetos', () => {
    const st = memStorage();
    seed(st, 'fx:a', 0); seed(st, 'fx:a|mobile', 0); seed(st, 'fx:b', 0); seed(st, 'fx:old', -40 * DAY);
    expect(core.touchLayoutEntries(st, 'fx:a', 20 * DAY, true)).toBe(true);
    expect(core.getPending(st, 'fx:a').savedAt).toBe(20 * DAY);
    expect(core.getPending(st, 'fx:a|mobile').savedAt).toBe(20 * DAY);
    expect(core.getPending(st, 'fx:b').savedAt).toBe(0);
    expect(core.getPending(st, 'fx:old')).toBeNull();
  });

  it('Touch_IncludeBase_BaseExpiradaNaoRessuscita', () => {
    const st = memStorage();
    seed(st, 'fx:a', 0); seed(st, 'fx:a|mobile', 25 * DAY);
    core.touchLayoutEntries(st, 'fx:a', 31 * DAY, true);
    expect(core.getPending(st, 'fx:a')).toBeNull();
    expect(core.getPending(st, 'fx:a|mobile').savedAt).toBe(31 * DAY);
  });

  it('Touch_NowNaoNumero_RetornaFalseSemGravar', () => {
    const st = memStorage();
    seed(st, 'fx:a|mobile', 5);
    const before = st.getItem('layers/v1/pending');
    [undefined, null, '1000', NaN].forEach((now) => {
      expect(core.touchLayoutEntries(st, 'fx:a', now)).toBe(false);
    });
    expect(st.getItem('layers/v1/pending')).toBe(before);
  });

  it('TouchEClear_BaseNulaOuVazia_NoOpRetornaTrue', () => {
    const st = memStorage();
    seed(st, 'fx:a|mobile', 5);
    const before = st.getItem('layers/v1/pending');
    [null, undefined, ''].forEach((base) => {
      expect(core.touchLayoutEntries(st, base, 1000, true)).toBe(true);
      expect(core.clearLayoutEntries(st, base)).toBe(true);
    });
    expect(st.getItem('layers/v1/pending')).toBe(before);
    const empty = memStorage();
    core.touchLayoutEntries(empty, null, 1000);
    core.clearLayoutEntries(empty, undefined);
    expect(empty.getItem('layers/v1/pending')).toBeNull();
  });

  it('Touch_BaseNula_NaoPodaEntradaExpiradaNemGrava', () => {
    const st = memStorage();
    seed(st, 'fx:a|mobile', 0);
    const before = st.getItem('layers/v1/pending');
    expect(core.touchLayoutEntries(st, null, 31 * DAY, true)).toBe(true);
    expect(st.getItem('layers/v1/pending')).toBe(before);
  });

  it('Touch_GravacaoFalha_RetornaFalseEMantemAsEntradasIntactas', () => {
    const m = new Map(); let full = false;
    const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (full) throw new Error('quota'); m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
    seed(st, 'fx:a|mobile', 5); seed(st, 'fx:b', 5);
    const before = st.getItem('layers/v1/pending');
    full = true;
    expect(core.touchLayoutEntries(st, 'fx:a', 1000)).toBe(false);
    expect(st.getItem('layers/v1/pending')).toBe(before);
  });

  it('Clear_GravacaoFalha_RemoveAChaveERetornaFalse', () => {
    const throwing = () => {
      const m = new Map(); let full = false;
      const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (full) throw new Error('quota'); m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
      seed(st, 'fx:a|mobile', 0); seed(st, 'fx:a|tablet', 0); seed(st, 'fx:b', 0);
      full = true;
      return st;
    };
    const c = throwing();
    expect(core.clearLayoutEntries(c, 'fx:a')).toBe(false);
    expect(c.getItem('layers/v1/pending')).toBeNull();
  });

  it('Touch_SemEntradas_NaoCriaNada', () => {
    const st = memStorage();
    expect(core.touchLayoutEntries(st, 'fx:a', 1000)).toBe(true);
    expect(st.getItem('layers/v1/pending')).toBeNull();
  });

  it('Clear_RemoveSoIrmasPreservaBaseEOutrosProjetos', () => {
    const st = memStorage();
    put(st, 'fx:a', 1000); put(st, 'fx:a|mobile', 1000); put(st, 'fx:a|tablet', 1000);
    put(st, 'fx:ab|mobile', 1000); put(st, 'fx:b', 1000);
    expect(core.clearLayoutEntries(st, 'fx:a')).toBe(true);
    expect(core.getPending(st, 'fx:a|mobile')).toBeNull();
    expect(core.getPending(st, 'fx:a|tablet')).toBeNull();
    expect(core.getPending(st, 'fx:a')).not.toBeNull();
    expect(core.getPending(st, 'fx:ab|mobile')).not.toBeNull();
    expect(core.getPending(st, 'fx:b')).not.toBeNull();
  });

  it('Clear_IncludeBase_RemoveBaseEIrmasPoupaOutrosProjetos', () => {
    const st = memStorage();
    put(st, 'fx:a', 1000); put(st, 'fx:a|mobile', 1000); put(st, 'fx:ab|mobile', 1000); put(st, 'fx:b', 1000);
    expect(core.clearLayoutEntries(st, 'fx:a', true)).toBe(true);
    expect(core.getPending(st, 'fx:a')).toBeNull();
    expect(core.getPending(st, 'fx:a|mobile')).toBeNull();
    expect(core.getPending(st, 'fx:ab|mobile')).not.toBeNull();
    expect(core.getPending(st, 'fx:b')).not.toBeNull();
  });

  it('Clear_NadaRestante_RemoveAChaveDoStorage', () => {
    const st = memStorage();
    put(st, 'fx:a|mobile', 1000);
    core.clearLayoutEntries(st, 'fx:a');
    expect(st.getItem('layers/v1/pending')).toBeNull();
  });
});

describe('HtmlRegions', () => {
  const pick = (r, sel) => r.regions.find((x) => x.sel === sel);

  it('TabpanelEDialog_ClassificaRegioes', () => {
    const html = '<body><div role="tablist"><button role="tab">A</button></div>'
      + '<div id="p1" role="tabpanel"><span>x</span></div>'
      + '<div id="p2" role="tabpanel" hidden><b>y</b><i>z</i></div>'
      + '<dialog id="dlg"><p>q</p></dialog></body>';
    const r = core.htmlRegions(html);
    expect(r.nodes).toBe(9);
    expect(r.visibleNodes).toBe(4);
    expect(r.rootEl).toBe(2);
    expect(pick(r, 'div#p1')).toMatchObject({ kind: 'aba', hidden: false, el: 2 });
    expect(pick(r, 'div#p2')).toMatchObject({ kind: 'aba', hidden: true, el: 3 });
    expect(pick(r, 'dialog#dlg')).toMatchObject({ kind: 'diálogo', hidden: true, el: 2 });
    expect(r.tokens['div#p1']).toBe(false);
    expect(r.tokens['div#p2']).toBe(true);
  });

  it('ScriptStyleComentarioTemplate_NaoContam', () => {
    const r = core.htmlRegions('<body><!-- <dialog id="x"> --><script>var s=\'<dialog id="y">\'</script>'
      + '<style>.a{}</style><template><dialog id="t"></dialog></template><p>ok</p></body>');
    expect(r.regions).toEqual([]);
    expect(r.nodes).toBe(1);
  });

  it('TagNaoFechadaEFechamentoSolto_NaoLancaEContaRegiao', () => {
    let r;
    expect(() => { r = core.htmlRegions('<body></span><div id="a"><p>x<div hidden id="b"><span>'); }).not.toThrow();
    expect(r.nodes).toBe(4);
    expect(r.regions).toHaveLength(1);
    expect(r.regions[0]).toMatchObject({ sel: 'div#b', kind: 'painel', hidden: true, el: 2 });
  });

  it('OcultoPorCss_PainelOculto', () => {
    const r = core.htmlRegions('<body><div id="empty"><p>x</p></div></body>', ['#empty']);
    expect(r.regions).toHaveLength(1);
    expect(r.regions[0]).toMatchObject({ sel: 'div#empty', kind: 'painel', hidden: true, el: 2 });
  });

  it('DisplayNoneInline_PainelOculto', () => {
    const r = core.htmlRegions('<body><div class="box a" style="color:red; display: none"><i>1</i></div></body>');
    expect(r.regions).toHaveLength(1);
    expect(r.regions[0]).toMatchObject({ sel: 'div.box.a', kind: 'painel', hidden: true });
  });

  it('DialogComOpen_Visivel', () => {
    const r = core.htmlRegions('<body><dialog open id="d"><p>x</p></dialog></body>');
    expect(r.regions[0]).toMatchObject({ sel: 'dialog#d', kind: 'diálogo', hidden: false });
  });

  it('AncestralOculto_FilhoHerdaOculto', () => {
    const r = core.htmlRegions('<body><div id="p" hidden><dialog open id="d"></dialog></div></body>');
    expect(pick(r, 'dialog#d').hidden).toBe(true);
    expect(pick(r, 'div#p')).toMatchObject({ hidden: true, el: 1 });
  });

  it('ClasseRepetida_GanhaOrdinal', () => {
    const r = core.htmlRegions('<body><div class="row" hidden></div><div class="row" hidden></div></body>');
    expect(r.regions.map((x) => x.sel)).toEqual(['div.row', 'div.row~2']);
  });

  it('TokenRepetido_VisivelSeAlgumaInstanciaVisivel', () => {
    const r = core.htmlRegions('<body><div class="row" hidden></div><div class="row"></div></body>');
    expect(r.tokens['div.row']).toBe(false);
  });
});

describe('CssHiddenSelectors', () => {
  it('RegrasDeTopoComDisplayNone_ListaIdEClasse', () => {
    const css = '#empty{display:none}.modal,.dlg { display : none !important }.x{color:red}'
      + 'a:hover{display:none}@media print{.p{display:none}}';
    expect(core.cssHiddenSelectors([css])).toEqual(['#empty', '.modal', '.dlg']);
  });

  it('Duplicata_Unica', () => {
    expect(core.cssHiddenSelectors(['.a{display:none}', '.a{display:none}.b{display:none}'])).toEqual(['.a', '.b']);
  });
});

describe('ScanScriptMarkers', () => {
  it('AbaDialogRotas_ChavesBaixaConfianca', () => {
    const text = 'render(\'<button role="tab">\'); open(\'<dialog>\'); href(\'#/config\'); href(\'#/replay\'); href(\'#/config\');';
    const out = core.scanScriptMarkers('src/ui.ts', text);
    expect(out.map((x) => x.key)).toEqual(['src/ui.ts:aba', 'src/ui.ts:dialog', 'src/ui.ts:route:config', 'src/ui.ts:route:replay']);
    expect(out.every((x) => x.lowConf === true && x.el === null)).toBe(true);
    expect(out.map((x) => x.kind)).toEqual(['aba', 'diálogo', 'tela', 'tela']);
    expect(out.map((x) => x.marker)).toEqual(['tab', 'dialog', '#/config', '#/replay']);
  });

  it('SemMarcadores_Vazio', () => {
    expect(core.scanScriptMarkers('a.js', 'var x = 1; role="tabpanel"')).toEqual([]);
  });
});

describe('CoverageScope', () => {
  it('ArquivosDeApp_Dentro', () => {
    expect(core.coverageScope('src/index.html', '')).toBe(true);
    expect(core.coverageScope('layers/mock.html', '')).toBe(true);
  });

  it('PastasEArquivosAuxiliares_Fora', () => {
    ['docs/superpowers/reports/a.html', 'test/x.html', 'tests/x.html', 'e2e/x.html', 'fixtures/x/y.html',
      'bench/a.html', 'tools/a.html', 'vendor/a.html', 'node_modules/a.html', '.design-history/a.html',
      'boards/S.dc.html'].forEach((p) => expect(core.coverageScope(p, '')).toBe(false));
  });

  it('BaseNaoVazia_ExigePrefixo', () => {
    expect(core.coverageScope('app/index.html', 'app')).toBe(true);
    expect(core.coverageScope('other/index.html', 'app')).toBe(false);
  });
});

describe('HtmlRegionsHardening', () => {
  const pick = (r, sel) => r.regions.find((x) => x.sel === sel);

  it('DialogFechadoComFilhos_SoDialogViraRegiao', () => {
    const r = core.htmlRegions('<body><dialog id="dlg"><p class="msg">q</p><button class="ok"></button></dialog></body>');
    expect(r.regions).toHaveLength(1);
    expect(r.regions[0]).toMatchObject({ sel: 'dialog#dlg', kind: 'diálogo', hidden: true, el: 3 });
    expect(r.visibleNodes).toBe(0);
    expect(r.tokens['p.msg']).toBe(true);
  });

  it('ClasseRepetidaSoContaRegioes_OrdinalIgnoraInstanciaVisivel', () => {
    const r = core.htmlRegions('<body><div class="row"></div><div class="row" hidden></div><div class="row" hidden></div></body>');
    expect(r.regions.map((x) => x.sel)).toEqual(['div.row', 'div.row~2']);
  });

  it('TabpanelSemIdClasse_SelPorRole', () => {
    const r = core.htmlRegions('<body><div role="tabpanel"><b>x</b></div><section role="tabpanel" hidden></section></body>');
    expect(r.regions.map((x) => x.sel)).toEqual(['div[role=tabpanel]', 'section[role=tabpanel]']);
    expect(r.tokens['div[role=tabpanel]']).toBe(false);
    expect(r.tokens['section[role=tabpanel]']).toBe(true);
  });

  it('DialogSemId_SelDialogETokenVisivelVence', () => {
    const r = core.htmlRegions('<body><dialog></dialog><dialog open></dialog></body>');
    expect(r.regions.map((x) => x.sel)).toEqual(['dialog', 'dialog~2']);
    expect(r.tokens.dialog).toBe(false);
  });

  it('AriaModalSemIdClasse_SelAriaModal', () => {
    const r = core.htmlRegions('<body><div aria-modal="true"><p>x</p></div></body>');
    expect(r.regions[0]).toMatchObject({ sel: 'div[aria-modal]', kind: 'diálogo', hidden: false, el: 2 });
    expect(r.tokens['div[aria-modal]']).toBe(false);
  });

  it('AriaModalTrue_Dialogo', () => {
    const r = core.htmlRegions('<body><div id="m" aria-modal="true"></div></body>');
    expect(r.regions[0]).toMatchObject({ sel: 'div#m', kind: 'diálogo', hidden: false });
  });

  it('ClasseModal_Dialogo', () => {
    const r = core.htmlRegions('<body><div class="box modal"></div></body>');
    expect(r.regions[0]).toMatchObject({ sel: 'div.box.modal', kind: 'diálogo' });
  });

  it('ClasseEmHiddenSels_OcultaElementoComClasse', () => {
    const r = core.htmlRegions('<body><div class="fold"><p>x</p></div></body>', ['.fold']);
    expect(r.regions[0]).toMatchObject({ sel: 'div.fold', kind: 'painel', hidden: true, el: 2 });
  });

  it('ElementoVoidNaRegiao_NaoAbrePilha', () => {
    const r = core.htmlRegions('<body><div id="p" hidden><br><img src="a.png"><span></span></div><p>x</p></body>');
    expect(r.regions[0]).toMatchObject({ sel: 'div#p', el: 4 });
    expect(r.rootEl).toBe(1);
  });

  it('TagsEmMaiuscula_Normalizadas', () => {
    const r = core.htmlRegions('<BODY><DIV ID="a" HIDDEN><P>x</P></DIV></BODY>');
    expect(r.nodes).toBe(2);
    expect(r.regions[0]).toMatchObject({ sel: 'div#a', kind: 'painel', hidden: true, el: 2 });
  });

  it('ValorDeAtributoComMaiorQue_NaoQuebraTag', () => {
    const r = core.htmlRegions('<body><div title="a>b" id="x" hidden><p>q</p></div></body>');
    expect(r.nodes).toBe(2);
    expect(r.regions[0]).toMatchObject({ sel: 'div#x', kind: 'painel', el: 2 });
  });

  it('SemBody_DisplayNoneInline', () => {
    const r = core.htmlRegions('<div class="box a" style="color:red; display: none"><i>1</i></div>');
    expect(r.regions[0]).toMatchObject({ sel: 'div.box.a', kind: 'painel', hidden: true, el: 2 });
  });

  it('SemBody_AncestralOculto', () => {
    const r = core.htmlRegions('<div id="p" hidden><dialog open id="d"></dialog></div>');
    expect(pick(r, 'dialog#d').hidden).toBe(true);
    expect(pick(r, 'div#p')).toMatchObject({ hidden: true, el: 1 });
  });

  it('ScriptComAbreComentario_NaoEngoleOResto', () => {
    const r = core.htmlRegions('<body><script>var x=\'<!--\'</script><div id="p" hidden><p>x</p></div></body>');
    expect(r.regions[0]).toMatchObject({ sel: 'div#p', el: 2 });
  });

  it('TemplateAninhado_RemovidoPorInteiro', () => {
    const r = core.htmlRegions('<body><template><template><p>a</p></template><p>b</p></template><p>ok</p></body>');
    expect(r.nodes).toBe(1);
  });

  it('CustomElementTemplateCard_NaoEhTemplate', () => {
    const r = core.htmlRegions('<body><template-card id="c"><p>x</p></template-card></body>');
    expect(r.nodes).toBe(2);
    expect(r.tokens['template-card#c']).toBe(false);
  });

  it.each([
    ['AbreTagRepetido', () => '<a'.repeat(100000)],
    ['ScriptRepetido', () => '<script'.repeat(30000)],
    ['ComentarioRepetido', () => '<!--'.repeat(50000)]
  ])('Patologico_%s_RapidoESemExcecao', (_n, make) => {
    const text = make();
    const t0 = performance.now();
    expect(() => core.htmlRegions(text)).not.toThrow();
    expect(performance.now() - t0).toBeLessThan(500);
  });

  it('FechamentoSemAbertura_LinearEmTempo', () => {
    const text = '<body>' + '<div>'.repeat(80000) + '</span>'.repeat(80000) + '</body>';
    const t0 = performance.now();
    const r = core.htmlRegions(text);
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(r.nodes).toBe(80000);
  });

  it('FechamentoSemAbertura_SaidaIgualASemOtimizacao', () => {
    const run = (t) => { const r = core.htmlRegions(t); return { nodes: r.nodes, visibleNodes: r.visibleNodes, rootEl: r.rootEl, tokens: r.tokens, regions: r.regions }; };
    expect(run('<body><div><p>a</span><i>b</i></p></div></body>')).toEqual({ nodes: 3, visibleNodes: 3, rootEl: 3, tokens: {}, regions: [] });
    expect(run('<body><div id="a"><span></div><p hidden>x</p></body>')).toEqual({ nodes: 3, visibleNodes: 2, rootEl: 3, tokens: { 'div#a': false }, regions: [] });
    expect(run('<body><div hidden><b><i></b><u>q</u></i></div><section>y</section></body>')).toEqual({ nodes: 5, visibleNodes: 1, rootEl: 5, tokens: {}, regions: [] });
    expect(run('<body><div><div hidden></span></div><dialog id="d"><p></div></p></dialog></body>')).toEqual({
      nodes: 4, visibleNodes: 1, rootEl: 2, tokens: { 'dialog#d': true }, regions: [{ sel: 'dialog#d', kind: 'diálogo', el: 2, hidden: true }]
    });
  });
});

describe('ScanScriptMarkersHardening', () => {
  it('RotaConstructor_NaoColideComPrototipo', () => {
    const out = core.scanScriptMarkers('a.js', 'go("#/constructor"); go("#/constructor");');
    expect(out.map((x) => x.key)).toEqual(['a.js:route:constructor']);
  });
});

describe('CoverageScopeBase', () => {
  it('BaseIgualASegmentoExcluido_Dentro', () => {
    expect(core.coverageScope('docs/index.html', 'docs')).toBe(true);
    expect(core.coverageScope('docs/tests/a.html', 'docs')).toBe(false);
  });

  it('BaseComBarraInicial_Normalizada', () => {
    expect(core.coverageScope('web/index.html', '/web')).toBe(true);
    expect(core.coverageScope('web/index.html', '/web/')).toBe(true);
  });
});

const COV_MAIN = '<body><div id="app"><p>a</p></div><div id="empty" hidden><p>b</p></div></body>';
const COV_CONFIG = '<body><section id="cfg"><h1>c</h1><p>d</p></section></body>';
const COV_REPLAY = '<body><main class="replay"><p>e</p></main></body>';
const covFiles = () => [
  { path: 'main.html', kind: 'html', text: COV_MAIN },
  { path: 'config.html', kind: 'html', text: COV_CONFIG },
  { path: 'replay.html', kind: 'html', text: COV_REPLAY },
  { path: 'docs/x.html', kind: 'html', text: '<body><p>z</p></body>' }
];

describe('CoverageModel', () => {
  it('SemLayouts_MonoVsCandidatas', () => {
    const m = core.coverageModel({ man: { name: 'App', mock: 'main.html' }, files: covFiles(), mocks: { 'main.html': COV_MAIN } });
    expect(m.regions.map((r) => r.key).sort()).toEqual(['config.html', 'main.html', 'main.html#div#empty', 'replay.html']);
    expect(m.models.mono.cobReg).toBeCloseTo(0.25, 5);
    expect(m.models.mono.cobEl).toBeCloseTo(2 / 9, 5);
    expect(m.models.multi.cobReg).toBeCloseTo(0.75, 5);
    expect(m.models.multi.cobEl).toBeCloseTo(7 / 9, 5);
    expect(m.confidence).toBe('ok');
  });

  it('ComStates_MonoStatesSomaOutroMock', () => {
    const man = { name: 'App', mock: 'main.html', states: [{ name: 'base', mock: 'main.html' }, { name: 'aberto', mock: 'main.open.html' }] };
    const mocks = { 'main.html': COV_MAIN, 'main.open.html': COV_MAIN.replace(' hidden', '') };
    const m = core.coverageModel({ man, files: covFiles(), mocks });
    expect(m.models.mono.cobReg).toBeCloseTo(0.25, 5);
    expect(m.models.monoStates.cobReg).toBeCloseTo(0.5, 5);
  });

  it('TelasComTokensIguais_FundemEmSharedStates', () => {
    const body = '<body><div id="x"><p class="y">q</p></div></body>';
    const files = [{ path: 'b.html', kind: 'html', text: body }, { path: 'a.html', kind: 'html', text: body }];
    const m = core.coverageModel({ man: { mock: 'a.html' }, files, mocks: { 'a.html': body } });
    expect(m.regions.filter((r) => r.kind === 'tela').map((r) => r.key)).toEqual(['a.html']);
    expect(m.sharedStates).toEqual([['a.html', 'b.html']]);
  });

  it('MuitosPlanos_PlanosInformadosGanhamDaEstimativa', () => {
    const files = [{ path: 'main.html', kind: 'html', text: COV_CONFIG }];
    const m = core.coverageModel({ man: { mock: 'main.html' }, files, mocks: { 'main.html': COV_CONFIG }, planes: { 'main.html': 1600 } });
    expect(m.models.mono.planes['main.html']).toBe(1600);
    expect(m.models.mono.maxPlanes).toBe(1600);
    expect(m.estimates['main.html']).toBe(3);
  });

  it('SemPlanos_UsaVisibleNodes', () => {
    const m = core.coverageModel({ man: { mock: 'main.html' }, files: covFiles(), mocks: { 'main.html': COV_MAIN } });
    expect(m.models.mono.planes['main.html']).toBe(2);
    expect(m.models.mono.maxPlanes).toBe(2);
  });

  it('Vazio_IndeterminadoSemNaN', () => {
    const m = core.coverageModel({ man: {}, files: [], mocks: {} });
    for (const k of ['mono', 'monoStates', 'multi']) {
      expect(m.models[k].cobReg).toBeNull();
      expect(m.models[k].cobEl).toBeNull();
    }
    expect(m.regions).toEqual([]);
  });

  it('MockAusente_AvisaESegue', () => {
    const man = { layouts: [{ id: 'a', mock: 'a.html' }, { id: 'b', mock: 'gone.html' }] };
    const files = [{ path: 'a.html', kind: 'html', text: COV_CONFIG }];
    let m;
    expect(() => { m = core.coverageModel({ man, files, mocks: { 'a.html': COV_CONFIG } }); }).not.toThrow();
    expect(m.unreadable).toEqual(['gone.html']);
    expect(m.models.multi.mocks).toEqual(['a.html']);
    expect(m.models.multi.cobReg).toBe(1);
  });

  it('Shell_ConfiancaBaixa', () => {
    const shell = '<body><div id="root"></div></body>';
    const m = core.coverageModel({ man: { mock: 'index.html' }, files: [{ path: 'index.html', kind: 'html', text: shell }], mocks: { 'index.html': shell } });
    expect(m.confidence).toBe('baixa');
    expect(m.regions).toEqual([]);
  });

  it('Parcial_ConfiancaParcial', () => {
    const m = core.coverageModel({ man: { mock: 'main.html' }, files: covFiles(), mocks: { 'main.html': COV_MAIN }, partial: true });
    expect(m.confidence).toBe('parcial');
  });

  it('MarcadorDeScript_RegiaoBaixaConfiancaVisivelPeloTextoDoMock', () => {
    const files = [
      { path: 'main.html', kind: 'html', text: COV_CONFIG },
      { path: 'app.js', kind: 'script', text: 'go("#/settings"); el.innerHTML = \'<div role="tab">\';' }
    ];
    const m = core.coverageModel({ man: { mock: 'main.html' }, files, mocks: { 'main.html': COV_CONFIG.replace('<p>d', '<a href="#/settings"></a><p>d') } });
    const markers = m.regions.filter((r) => r.lowConf);
    expect(markers.map((r) => r.key).sort()).toEqual(['app.js:aba', 'app.js:route:settings']);
    expect(m.models.mono.cobReg).toBeCloseTo(2 / 3, 5);
    expect(m.models.mono.cobEl).toBe(1);
    expect(m.confidence).toBe('baixa');
  });

  it('ComBase_JuntaBaseAoCaminhoDoMock', () => {
    const files = [
      { path: 'app/main.html', kind: 'html', text: COV_MAIN },
      { path: 'app/config.html', kind: 'html', text: COV_CONFIG },
      { path: 'other/z.html', kind: 'html', text: COV_REPLAY }
    ];
    const m = core.coverageModel({ man: { mock: 'main.html', base: 'app' }, files, mocks: { 'main.html': COV_MAIN } });
    expect(m.regions.map((r) => r.key).sort()).toEqual(['app/config.html', 'app/main.html', 'app/main.html#div#empty']);
    expect(m.models.mono.cobReg).toBeCloseTo(1 / 3, 5);
    expect(m.models.multi.mocks).toEqual(['main.html', 'config.html']);
  });

  // The mock text shares no tokens with the file, so the screen is visible only through the path match (fullPath).
  const PATH_FILE = '<body><div id="app"><p>a</p></div></body>';
  const PATH_MOCK = '<body><section class="zzz"><ul class="qqq"><li>x</li></ul></section></body>';

  it('FullPath_LeadingSlashOrDotDot_MatchesTheLoaderCollapse', () => {
    const cases = [
      { man: { mock: '/index.html' }, path: 'index.html' },
      { man: { mock: '../index.html' }, path: 'index.html' },
      { man: { mock: '/index.html', base: 'app' }, path: 'app/index.html' }
    ];
    cases.forEach(({ man, path }) => {
      const m = core.coverageModel({ man, files: [{ path, kind: 'html', text: PATH_FILE }], mocks: { [man.mock]: PATH_MOCK } });
      expect(m.regions.map((r) => r.key)).toEqual([path]);
      expect(m.models.mono.visible).toEqual([path]);
    });
  });

  // Regression guard (green on the old code too): fails if fullPath stops resolving against base, e.g. returns the raw mock instead of `r` (a normalizePath-only fullPath is equivalent here).
  it('FullPath_PlainRelativeMock_StillResolvesAgainstBase', () => {
    const m = core.coverageModel({ man: { mock: 'sub/../index.html', base: 'app' }, files: [{ path: 'app/index.html', kind: 'html', text: PATH_FILE }], mocks: { 'sub/../index.html': PATH_MOCK } });
    expect(m.models.mono.visible).toEqual(['app/index.html']);
  });

  it('SubRegiaoComOrdinal_BuscaTokenSemSufixo', () => {
    const html = '<body><div class="row" hidden><p>a</p></div><div class="row" hidden><p>b</p></div></body>';
    const shown = html.replace(/ hidden/g, '');
    const files = [{ path: 'main.html', kind: 'html', text: html }];
    const m = core.coverageModel({ man: { mock: 'main.html' }, files, mocks: { 'main.html': shown } });
    expect(m.regions.map((r) => r.key)).toEqual(['main.html', 'main.html#div.row', 'main.html#div.row~2']);
    expect(m.models.mono.cobReg).toBe(1);
  });

  it('CssOcultaPainel_RegiaoDetectada', () => {
    const files = [
      { path: 'main.html', kind: 'html', text: '<body><div id="a"><p>x</p></div></body>' },
      { path: 'a.css', kind: 'css', text: '#a { display: none }' }
    ];
    const m = core.coverageModel({ man: { mock: 'main.html' }, files, mocks: { 'main.html': '<body><div id="a"><p>x</p></div></body>' } });
    expect(m.regions.map((r) => r.key)).toContain('main.html#div#a');
  });
});

describe('CoverageModelMerge', () => {
  it('FusaoMantemCaminhoMaisCurtoEPaineisDoOutro', () => {
    const sparse = '<body><div id="app"><p>a</p></div></body>';
    const zeta = '<body><div id="app"><p>a</p></div><div id="p1" hidden><i>1</i></div><div id="p2" hidden><i>2</i></div><div id="p3" hidden><i>3</i></div></body>';
    const files = [{ path: 'zeta.html', kind: 'html', text: zeta }, { path: 'a.html', kind: 'html', text: sparse }];
    const m = core.coverageModel({ man: { mock: 'a.html' }, files, mocks: { 'a.html': sparse } });
    expect(m.sharedStates).toEqual([['a.html', 'zeta.html']]);
    expect(m.regions.map((r) => r.key)).toEqual(['a.html', 'a.html#div#p1', 'a.html#div#p2', 'a.html#div#p3']);
    expect(m.models.mono.cobReg).toBeCloseTo(0.25, 5);
    expect(core.coverageVerdict(m).verdict).not.toBe('Monovisual');
  });

  it('FusaoDeduplicaPaineisPorSel', () => {
    const a = '<body><div id="app"><p>a</p></div><div id="p1" hidden><i>1</i></div></body>';
    const b = '<body><div id="app"><p>a</p></div><div id="p1" hidden><i>1</i></div><div id="p2" hidden><i>2</i></div></body>';
    const files = [{ path: 'a.html', kind: 'html', text: a }, { path: 'b.html', kind: 'html', text: b }];
    const m = core.coverageModel({ man: { mock: 'a.html' }, files, mocks: { 'a.html': a } });
    expect(m.regions.map((r) => r.key)).toEqual(['a.html', 'a.html#div#p1', 'a.html#div#p2']);
  });

  it('FusaoCaminhoMaisCurto_IndexVence', () => {
    const body = '<body><div id="x"><p class="y">q</p></div></body>';
    const files = [{ path: 'about/index.html', kind: 'html', text: body }, { path: 'index.html', kind: 'html', text: body }];
    const m = core.coverageModel({ man: { mock: 'index.html' }, files, mocks: { 'index.html': body } });
    expect(m.regions.map((r) => r.key)).toEqual(['index.html']);
    expect(m.sharedStates).toEqual([['index.html', 'about/index.html']]);
  });

  it('MockRaizIlegivel_NaoResgatadoPeloTextoDoArquivo', () => {
    const m = core.coverageModel({ man: { mock: 'main.html' }, files: covFiles(), mocks: {} });
    expect(m.unreadable).toEqual(['main.html']);
    expect(m.models.multi.mocks).toEqual(['config.html', 'replay.html']);
    expect(m.models.multi.mocks).not.toContain('main.html');
  });
});

describe('CoverageModelScale', () => {
  it('TresMilTelasDistintas_ModeloEmTempoLimitado', () => {
    const mock = '<body><div id="m"><p>m</p></div></body>';
    const files = [{ path: 'main.html', kind: 'html', text: mock }];
    for (let i = 0; i < 3000; i++) files.push({ path: 'screens/s' + i + '.html', kind: 'html', text: '<body><div id="s' + i + '" class="c' + i + '"><p class="p' + i + '">x</p><span class="q' + i + '"></span><b id="b' + i + '"></b></div></body>' });
    const man = { mock: 'main.html' };
    const t0 = performance.now();
    const m = core.coverageModel({ man, files, mocks: { 'main.html': mock } });
    const out = core.suggestLayouts(m, man, files);
    expect(performance.now() - t0).toBeLessThan(1000); // quadratic scans took 2 s here, lookups take well under 100 ms
    expect(m.regions).toHaveLength(3001);
    expect(m.models.multi.cobReg).toBe(1);
    expect(out).toHaveLength(3001);
  });
});

describe('CoverageVerdict', () => {
  const model = (man, files, mocks, extra) => core.coverageModel({ man, files, mocks, ...extra });

  it('SemLayouts_MonoVsCandidatas', () => {
    const v = core.coverageVerdict(model({ name: 'App', mock: 'main.html' }, covFiles(), { 'main.html': COV_MAIN }));
    expect(v.verdict).toBe('Múltiplos layouts');
    expect(v.rule).toBe(3);
    expect(v.split).toBe(false);
    expect(v.gainPp).toBeCloseTo(50, 5);
  });

  it('MonoAlto_Monovisual', () => {
    const files = [{ path: 'main.html', kind: 'html', text: COV_CONFIG }];
    const v = core.coverageVerdict(model({ mock: 'main.html' }, files, { 'main.html': COV_CONFIG }));
    expect(v).toMatchObject({ verdict: 'Monovisual', rule: 2, split: false });
  });

  it('MuitosPlanos_Regra4Divide', () => {
    const files = [{ path: 'main.html', kind: 'html', text: COV_CONFIG }];
    const v = core.coverageVerdict(model({ mock: 'main.html' }, files, { 'main.html': COV_CONFIG }, { planes: { 'main.html': 1600 } }));
    expect(v).toMatchObject({ verdict: 'Múltiplos layouts', rule: 4, split: true });
  });

  it('Vazio_IndeterminadoSemNaN', () => {
    const v = core.coverageVerdict(model({}, [], {}));
    expect(v).toMatchObject({ verdict: 'Indeterminado', rule: 0, split: false });
    expect(Number.isNaN(v.gainPp)).toBe(false);
  });

  it('GanhoPequeno_LayoutsNaoAjudam', () => {
    const man = { layouts: [{ id: 'a', mock: 'a.html' }, { id: 'b', mock: 'b.html' }] };
    const files = [
      { path: 'a.html', kind: 'html', text: COV_CONFIG },
      { path: 'c.html', kind: 'html', text: COV_REPLAY }
    ];
    const v = core.coverageVerdict(model(man, files, { 'a.html': COV_CONFIG, 'b.html': COV_CONFIG }));
    expect(v).toMatchObject({ verdict: 'Monovisual (layouts não ajudam)', rule: 3, split: false });
    expect(v.gainPp).toBeCloseTo(0, 5);
  });

  describe('Limites', () => {
    const built = (best, multi, maxPlanes) => ({
      regions: [{}],
      models: {
        mono: { cobReg: best, maxPlanes }, monoStates: { cobReg: best, maxPlanes }, multi: { cobReg: multi, maxPlanes: 0 }
      }
    });

    it('MelhorExatamente085_Monovisual', () => {
      expect(core.coverageVerdict(built(0.85, 0.85, 10))).toMatchObject({ verdict: 'Monovisual', rule: 2 });
    });

    it('PlanosExatamente1500_Monovisual', () => {
      expect(core.coverageVerdict(built(1, 1, 1500))).toMatchObject({ rule: 2, split: false });
    });

    it('Planos1501_Regra4', () => {
      expect(core.coverageVerdict(built(1, 1, 1501))).toMatchObject({ rule: 4, split: true });
    });

    it('GanhoExatamente015_MultiplosLayouts', () => {
      expect(0.7 - 0.55).toBeLessThan(0.15);
      expect(core.coverageVerdict(built(0.55, 0.7, 10))).toMatchObject({ verdict: 'Múltiplos layouts', rule: 3 });
    });

    it('GanhoAbaixoDe015_LayoutsNaoAjudam', () => {
      expect(core.coverageVerdict(built(0.56, 0.7, 10))).toMatchObject({ rule: 3, verdict: 'Monovisual (layouts não ajudam)' });
    });
  });
});

describe('LayoutsSnippet', () => {
  const snip = (man, files, mocks) => core.layoutsSnippet(man, core.suggestLayouts(core.coverageModel({ man, files, mocks }), man, files));

  it('DoisDeclaradosEUmaTelaFaltando_TrechoTrazOsTres', () => {
    const man = { layouts: [{ id: 'main', name: 'Main', mock: 'main.html', states: [{ name: 'a', mock: 'main.html' }] }, { id: 'config', mock: 'config.html' }] };
    const s = snip(man, covFiles(), { 'main.html': COV_MAIN, 'config.html': COV_CONFIG });
    expect(s.layouts.map((l) => l.id)).toEqual(['main', 'config', 'replay']);
    expect(s.layouts[0]).toBe(man.layouts[0]); // declared entries keep their own fields
    expect(s.added).toBe(1);
  });

  it('SemLayoutsENenhumaTela_SoMainImplicitoNaoAdicionaNada', () => {
    const files = [{ path: 'main.html', kind: 'html', text: COV_MAIN }];
    const s = snip({ name: 'App', mock: 'main.html' }, files, { 'main.html': COV_MAIN });
    expect(s.layouts).toEqual([{ id: 'main', name: 'App', mock: 'main.html' }]);
    expect(s.added).toBe(0);
  });

  it('SemLayoutsComTelas_MainMaisSugeridas', () => {
    const s = snip({ name: 'App', mock: 'main.html' }, covFiles(), { 'main.html': COV_MAIN });
    expect(s.layouts.map((l) => l.id)).toEqual(['main', 'config', 'replay']);
    expect(s.added).toBe(2);
  });

  it('SemLayoutsComStates_MainImplicitoLevaOsStates', () => {
    const man = { name: 'App', mock: 'main.html', states: [{ name: 'base', mock: 'main.html' }, { name: 'aberto', mock: 'main.open.html' }] };
    const s = snip(man, covFiles(), { 'main.html': COV_MAIN, 'main.open.html': COV_MAIN });
    expect(s.layouts[0]).toEqual({ id: 'main', name: 'App', mock: 'main.html', states: man.states });
    expect(s.layouts.slice(1).every((l) => !l.states)).toBe(true);
  });

  it('SoStatesSemMockNoTopo_MainImplicitoLevaMockEStatesEPreservaAoColar', () => {
    const man = { name: 'App', states: [{ name: 's1', mock: 'a.html' }, { name: 's2', mock: 'b.html' }] };
    const files = [
      { path: 'a.html', kind: 'html', text: COV_MAIN },
      { path: 'b.html', kind: 'html', text: COV_CONFIG },
      { path: 'other.html', kind: 'html', text: COV_REPLAY }
    ];
    const s = snip(man, files, { 'a.html': COV_MAIN, 'b.html': COV_CONFIG });
    expect(s.layouts.map((l) => l.id)).toEqual(['main', 'other']);
    expect(s.layouts[0]).toEqual({ id: 'main', name: 'App', mock: 'a.html', states: man.states });
    expect(s.added).toBe(1);
    const pasted = core.projectLayouts({ layouts: s.layouts });
    expect(pasted.map((l) => l.id)).toEqual(['main', 'other']);
    expect(pasted[0].states.map((x) => x.mock)).toEqual(['a.html', 'b.html']);
  });
});

describe('SuggestLayouts', () => {
  const run = (man, files, mocks) => core.suggestLayouts(core.coverageModel({ man, files, mocks }), man, files);

  it('IdDeclaradoInvalidoComMockVazio_SugestaoNaoReusaOId', () => {
    const man = { name: 'App', mock: 'main.html', layouts: [{ id: 'other', mock: '' }] };
    const files = [
      { path: 'main.html', kind: 'html', text: COV_MAIN },
      { path: 'other.html', kind: 'html', text: COV_CONFIG }
    ];
    const out = run(man, files, { 'main.html': COV_MAIN });
    expect(out.map((l) => l.id)).toEqual(['main', 'other-2']);
  });

  it('SemLayouts_MainEDuasTelas', () => {
    const man = { name: 'App', mock: 'main.html' };
    const out = run(man, covFiles(), { 'main.html': COV_MAIN });
    expect(out).toEqual([
      { id: 'main', name: 'App', mock: 'main.html' },
      { id: 'config', name: 'config', mock: 'config.html' },
      { id: 'replay', name: 'replay', mock: 'replay.html' }
    ]);
  });

  it('IdsColidemEInvalidos', () => {
    const files = [
      { path: 'main.html', kind: 'html', text: COV_MAIN },
      { path: 'a/config.html', kind: 'html', text: COV_CONFIG },
      { path: 'b/config.html', kind: 'html', text: COV_REPLAY },
      { path: 'My Page!.html', kind: 'html', text: '<body><nav id="n"><a>q</a></nav></body>' }
    ];
    const out = run({ name: 'App', mock: 'main.html' }, files, { 'main.html': COV_MAIN });
    expect(out.map((l) => l.id)).toEqual(['main', 'My-Page', 'config', 'config-2']);
    expect(out[1]).toMatchObject({ name: 'My Page!', mock: 'My Page!.html' });
  });

  it('ComBase_MockRelativoABase', () => {
    const files = [
      { path: 'app/index.html', kind: 'html', text: COV_MAIN },
      { path: 'app/x.html', kind: 'html', text: COV_CONFIG }
    ];
    const out = run({ name: 'App', mock: 'index.html', base: 'app' }, files, { 'index.html': COV_MAIN });
    expect(out).toEqual([
      { id: 'main', name: 'App', mock: 'index.html' },
      { id: 'x', name: 'x', mock: 'x.html' }
    ]);
  });

  it('ComLayoutsDeclarados_SemMainEIgnoraJaDeclaradas', () => {
    const man = { layouts: [{ id: 'config', mock: 'config.html' }] };
    const out = run(man, covFiles(), { 'config.html': COV_CONFIG });
    expect(out.map((l) => l.mock)).toEqual(['main.html', 'replay.html']);
    expect(out.map((l) => l.id)).toEqual(['main', 'replay']);
  });

  it('TresColisoes_SufixosNaoEmpilham', () => {
    const files = [
      { path: 'main.html', kind: 'html', text: COV_MAIN },
      { path: 'a/config.html', kind: 'html', text: COV_CONFIG },
      { path: 'b/config.html', kind: 'html', text: COV_REPLAY },
      { path: 'c/config.html', kind: 'html', text: '<body><nav id="n"><a>q</a></nav></body>' }
    ];
    const out = run({ mock: 'main.html' }, files, { 'main.html': COV_MAIN });
    expect(out.map((l) => l.id)).toEqual(['main', 'config', 'config-2', 'config-3']);
  });

  it('Slug45Colidindo_TotalAte40SemEmpilhar', () => {
    const slug = 'y'.repeat(45);
    const bodies = [COV_CONFIG, COV_REPLAY, '<body><nav id="n"><a>q</a></nav></body>'];
    const files = [{ path: 'main.html', kind: 'html', text: COV_MAIN }]
      .concat(['a', 'b', 'c'].map((d, i) => ({ path: d + '/' + slug + '.html', kind: 'html', text: bodies[i] })));
    const ids = run({ mock: 'main.html' }, files, { 'main.html': COV_MAIN }).map((l) => l.id).slice(1);
    expect(ids).toEqual(['y'.repeat(40), 'y'.repeat(38) + '-2', 'y'.repeat(38) + '-3']);
  });

  it('LayoutDeclaradoCobreTelaPorTokens_NaoSugere', () => {
    const man = { layouts: [{ id: 'main', mock: 'main.html' }, { id: 'cfg', mock: 'mocks/cfg-mock.html' }] };
    const out = run(man, covFiles(), { 'main.html': COV_MAIN, 'mocks/cfg-mock.html': COV_CONFIG.replace('<p>d', '<p>other') });
    expect(out.map((l) => l.mock)).toEqual(['replay.html']);
  });

  it('IdLongo_Trunca40ESufixoCabe', () => {
    const long = 'x'.repeat(60);
    const files = [
      { path: 'main.html', kind: 'html', text: COV_MAIN },
      { path: long + '.html', kind: 'html', text: COV_CONFIG },
      { path: 'sub/' + long + '.html', kind: 'html', text: COV_REPLAY }
    ];
    const out = run({ mock: 'main.html' }, files, { 'main.html': COV_MAIN });
    expect(out[1].id).toHaveLength(40);
    expect(out[2].id).toHaveLength(40);
    expect(out[2].id.endsWith('-2')).toBe(true);
  });
});

describe('SpreadPicked', () => {
  const layouts = [{ id: 'main' }, { id: 'cfg' }, { id: 'replay' }, { id: 'about' }];

  it('SpreadPicked_ModoAll_RetornaTodosNaOrdemDoLayersJson', () => {
    expect(core.spreadPicked(layouts, 'all', [], 'cfg')).toEqual(['main', 'cfg', 'replay', 'about']);
  });

  it('SpreadPicked_ModoPickDesordenado_SegueOrdemDoLayersJson', () => {
    expect(core.spreadPicked(layouts, 'pick', ['about', 'cfg'], 'main')).toEqual(['main', 'cfg', 'about']);
  });

  it('SpreadPicked_AtivoForaDoPick_SempreIncluido', () => {
    expect(core.spreadPicked(layouts, 'pick', ['about'], 'replay')).toEqual(['replay', 'about']);
  });

  it('SpreadPicked_IdInexistenteEDuplicado_Descartados', () => {
    expect(core.spreadPicked(layouts, 'pick', ['ghost', 'cfg', 'cfg'], 'main')).toEqual(['main', 'cfg']);
  });

  it('SpreadPicked_AtivoInexistente_RetornaApenasPickedValidos', () => {
    expect(core.spreadPicked(layouts, 'pick', ['cfg', 'ghost'], 'ghost')).toEqual(['cfg']);
  });

  it('SpreadPicked_EntradasInvalidas_NaoLanca', () => {
    expect(core.spreadPicked(null, 'pick', null, 'main')).toEqual([]);
    expect(core.spreadPicked(layouts, 'pick', undefined, 'main')).toEqual(['main']);
  });
});

describe('SpreadOffsets', () => {
  it('SpreadOffsets_DistZero_PaginasEncostadas', () => {
    expect(core.spreadOffsets(3, 1000, 0)).toEqual([0, 1000, 2000]);
  });

  it('SpreadOffsets_Dist100_GapIgualALargura', () => {
    expect(core.spreadOffsets(3, 1000, 100)).toEqual([0, 2000, 4000]);
  });

  it('SpreadOffsets_Dist50_GapLinearMetadeDaLargura', () => {
    expect(core.spreadOffsets(3, 800, 50)).toEqual([0, 1200, 2400]);
  });

  it('SpreadOffsets_DistForaDoIntervalo_Clampada', () => {
    expect(core.spreadOffsets(2, 1000, -20)).toEqual([0, 1000]);
    expect(core.spreadOffsets(2, 1000, 250)).toEqual([0, 2000]);
  });

  it('SpreadOffsets_CountZeroOuUm_PrimeiroNaOrigem', () => {
    expect(core.spreadOffsets(0, 1000, 40)).toEqual([]);
    expect(core.spreadOffsets(1, 1000, 40)).toEqual([0]);
  });

  it('SpreadOffsets_LarguraInvalida_ResultadoFinito', () => {
    expect(core.spreadOffsets(2, NaN, 50)).toEqual([0, 0]);
    expect(core.spreadOffsets(2, -5, 50)).toEqual([0, 0]);
    expect(core.spreadOffsets(2, Infinity, 50)).toEqual([0, 0]);
  });

  it('SpreadOffsets_LarguraEnorme_NaoTransbordaParaInfinity', () => {
    const out = core.spreadOffsets(2, 1e308, 100);
    expect(out).toHaveLength(2);
    expect(out.every(Number.isFinite)).toBe(true);
  });

  it('SpreadOffsets_DistNaNOuString_NaNViraZeroStringNumericaVale', () => {
    expect(core.spreadOffsets(2, 1000, NaN)).toEqual([0, 1000]);
    expect(core.spreadOffsets(2, 1000, '50')).toEqual([0, 1500]);
  });
});

describe('LodNodes', () => {
  const nodes = [
    { id: 'a', depth: 0 }, { id: 'b', depth: 1 }, { id: 'c', depth: 2 }, { id: 'd', depth: 1 }, { id: 'e', depth: 3 }
  ];

  it('LodNodes_MaxDepth1_CortaProfundidadePreservandoIds', () => {
    expect(core.lodNodes(nodes, 1).map((n) => n.id)).toEqual(['a', 'b', 'd']);
  });

  it('LodNodes_MaxDepth0_SoRaizes', () => {
    expect(core.lodNodes(nodes, 0).map((n) => n.id)).toEqual(['a']);
  });

  it('LodNodes_MaxDepthNegativo_RetornaVazio', () => {
    expect(core.lodNodes(nodes, -1)).toEqual([]);
  });

  it('LodNodes_Entrada_NaoMutada', () => {
    const snap = JSON.stringify(nodes);
    const out = core.lodNodes(nodes, 1);
    expect(out).not.toBe(nodes);
    expect(JSON.stringify(nodes)).toBe(snap);
  });

  it('LodNodes_Resultado_MesmasReferenciasDosNos', () => {
    const out = core.lodNodes(nodes, 1);
    expect(out[0]).toBe(nodes[0]);
    expect(out[1]).toBe(nodes[1]);
    expect(out[2]).toBe(nodes[3]);
  });

  it('LodNodes_EntradaInvalida_RetornaVazio', () => {
    expect(core.lodNodes(null, 1)).toEqual([]);
  });
});

describe('SpreadPlaneTotal', () => {
  it('SpreadPlaneTotal_AtivoMaisCongelados_Soma', () => {
    expect(core.spreadPlaneTotal(100, [{ count: 40 }, { count: 60 }])).toBe(200);
  });

  it('SpreadPlaneTotal_SemCongelados_SoAtivo', () => {
    expect(core.spreadPlaneTotal(12, [])).toBe(12);
  });

  it('SpreadPlaneTotal_Exatamente1500_NaoAvisa', () => {
    expect(core.spreadPlaneTotal(1000, [{ count: 500 }]) > core.COVERAGE.PLANES_MAX).toBe(false);
  });

  it('SpreadPlaneTotal_1501_Avisa', () => {
    expect(core.spreadPlaneTotal(1000, [{ count: 501 }]) > core.COVERAGE.PLANES_MAX).toBe(true);
  });

  it('SpreadPlaneTotal_ContagemInvalida_Ignorada', () => {
    expect(core.spreadPlaneTotal(5, [{ count: NaN }, {}, null, { count: 3 }])).toBe(8);
  });
});

describe('SpreadSessionEntry', () => {
  const on = { on: true, mode: 'pick', picked: ['cfg'], dist: 30 };

  it('SpreadSessionEntry_EspalharLigadoCom2Layouts_RetornaSpread', () => {
    expect(core.spreadSessionEntry(on, 2)).toEqual(on);
  });

  it('SpreadSessionEntry_EspalharDesligado_Null', () => {
    expect(core.spreadSessionEntry({ on: false, mode: 'all', picked: [], dist: 30 }, 3)).toBeNull();
  });

  it('SpreadSessionEntry_1Layout_Null', () => {
    expect(core.spreadSessionEntry(on, 1)).toBeNull();
  });

  it('SpreadSessionEntry_SpreadAusente_Null', () => {
    expect(core.spreadSessionEntry(null, 3)).toBeNull();
    expect(core.spreadSessionEntry(undefined, 3)).toBeNull();
  });

  it('SpreadSessionEntry_Retorno_NaoCompartilhaPicked', () => {
    const out = core.spreadSessionEntry(on, 2);
    expect(out.picked).not.toBe(on.picked);
  });

  it('SpreadSessionEntry_ConCam_PreservaCam', () => {
    const withCam = { on: true, mode: 'all', picked: [], dist: 10, cam: { x: 5, y: -3, z: 0.5 } };
    const out = core.spreadSessionEntry(withCam, 2);
    expect(out.cam).toEqual({ x: 5, y: -3, z: 0.5 });
    expect(out.cam).not.toBe(withCam.cam);
  });

  it('SpreadSessionEntry_ModoDesconhecido_ViraPick', () => {
    expect(core.spreadSessionEntry({ on: true, mode: 'bogus', picked: [], dist: 0 }, 2).mode).toBe('pick');
    expect(core.spreadSessionEntry({ on: true, picked: [], dist: 0 }, 2).mode).toBe('pick');
    expect(core.spreadSessionEntry({ on: true, mode: 'all', picked: [], dist: 0 }, 2).mode).toBe('all');
  });

  it('SpreadSessionEntry_Dist_ClampadaENaNViraZero', () => {
    expect(core.spreadSessionEntry({ on: true, mode: 'all', dist: 250 }, 2).dist).toBe(100);
    expect(core.spreadSessionEntry({ on: true, mode: 'all', dist: -4 }, 2).dist).toBe(0);
    expect(core.spreadSessionEntry({ on: true, mode: 'all', dist: NaN }, 2).dist).toBe(0);
  });

  it('SpreadSessionEntry_ContagemInvalida_Null', () => {
    expect(core.spreadSessionEntry(on, NaN)).toBeNull();
    expect(core.spreadSessionEntry(on, undefined)).toBeNull();
  });
});

describe('UseKey', () => {
  it('UseKey_Folha_FormataSrcTagEUm', () => {
    expect(core.useKey('a.css', 'div', true)).toBe('a.css|div|1');
  });

  it('UseKey_NaoFolha_FormataSrcTagEZero', () => {
    expect(core.useKey('a.css', 'div', false)).toBe('a.css|div|0');
    expect(core.useKey('a.css', 'div')).toBe('a.css|div|0');
  });
});

describe('CountUses', () => {
  const nodes = [
    { src: 'a.css', tag: 'li', kids: 0 },
    { src: 'a.css', tag: 'li', kids: 0 },
    { src: 'a.css', tag: 'li', kids: 2 },
    { src: 'a.css', tag: 'ul', kids: 0 },
    { src: 'b.css', tag: 'li', kids: 0 },
    { tag: 'li', kids: 0 },
    null
  ];

  it('CountUses_SrcTagEFolha_ContaSoOsIguais', () => {
    expect(core.countUses(nodes, 'a.css', 'li', true)).toBe(2);
  });

  it('CountUses_NaoFolha_ContaSoNosComFilhos', () => {
    expect(core.countUses(nodes, 'a.css', 'li', false)).toBe(1);
  });

  it('CountUses_NoSemSrc_NuncaContado', () => {
    expect(core.countUses(nodes, undefined, 'li', true)).toBe(0);
    expect(core.countUses(nodes, '', 'li', true)).toBe(0);
  });

  it('CountUses_NoSemOwn_Contado', () => {
    expect(core.countUses([{ src: 'a.css', tag: 'li', kids: 0, own: false }], 'a.css', 'li', true)).toBe(1);
  });

  it('CountUses_EntradaNaoArray_Zero', () => {
    expect(core.countUses(null, 'a.css', 'li', true)).toBe(0);
    expect(core.countUses({}, 'a.css', 'li', true)).toBe(0);
  });
});

describe('UndoStepApplies', () => {
  const ids = ['main', 'cfg'];

  it('UndoStepApplies_PassoDoAtivo_Here', () => {
    expect(core.undoStepApplies({ layoutId: 'main' }, 'main', ids)).toBe('here');
  });

  it('UndoStepApplies_PassoDeOutroLayoutExistente_Switch', () => {
    expect(core.undoStepApplies({ layoutId: 'cfg' }, 'main', ids)).toBe('switch');
  });

  it('UndoStepApplies_PassoDeLayoutRemovido_Drop', () => {
    expect(core.undoStepApplies({ layoutId: 'ghost' }, 'main', ids)).toBe('drop');
    expect(core.undoStepApplies({ layoutId: 'cfg' }, 'main', null)).toBe('drop');
  });

  it('UndoStepApplies_PassoLegadoSemLayoutId_Here', () => {
    expect(core.undoStepApplies({}, 'main', ids)).toBe('here');
    expect(core.undoStepApplies({ layoutId: '' }, 'main', ids)).toBe('here');
    expect(core.undoStepApplies({ layoutId: null }, 'main', ids)).toBe('here');
  });

  it('UndoStepApplies_PassoAusente_Drop', () => {
    expect(core.undoStepApplies(null, 'main', ids)).toBe('drop');
    expect(core.undoStepApplies(undefined, 'main', ids)).toBe('drop');
  });
});

describe('StaleLayouts', () => {
  const paths = { 'a.css': ['main', 'cfg'], 'b.css': ['cfg', 'about'], 'c.html': ['replay'] };

  it('StaleLayouts_PathsEmString_LayoutsNaOrdemDeAparicaoSemRepetir', () => {
    expect(core.staleLayouts(paths, ['b.css', 'a.css'])).toEqual(['cfg', 'about', 'main']);
  });

  it('StaleLayouts_PathsEmObjetoPath_MesmoResultado', () => {
    expect(core.staleLayouts(paths, [{ path: 'b.css' }, { path: 'a.css' }])).toEqual(['cfg', 'about', 'main']);
  });

  it('StaleLayouts_PathSemMapeamento_Ignorado', () => {
    expect(core.staleLayouts(paths, ['ghost.css', 'c.html', null])).toEqual(['replay']);
  });

  it('StaleLayouts_EntradasInvalidas_Vazio', () => {
    expect(core.staleLayouts(null, ['a.css'])).toEqual([]);
    expect(core.staleLayouts(paths, null)).toEqual([]);
    expect(core.staleLayouts([], ['a.css'])).toEqual([]);
    expect(core.staleLayouts(paths, {})).toEqual([]);
  });
});

describe('SpreadDrawPlan', () => {
  it('SpreadDrawPlan_Exatamente1500_MantemCheia', () => {
    const out = core.spreadDrawPlan(1000, [{ id: 'cfg', count: 500, full: true }]);
    expect(out).toEqual({ cfg: 'full' });
  });

  it('SpreadDrawPlan_1501_RebaixaSoACheia', () => {
    const out = core.spreadDrawPlan(1000, [{ id: 'cfg', count: 501, full: true }, { id: 'about', count: 0, full: false }]);
    expect(out.cfg).toBe('lod');
    expect(out.about).toBe('lod');
  });

  it('SpreadDrawPlan_Rasa_SemprePermaneceLod', () => {
    const out = core.spreadDrawPlan(10, [{ id: 'cfg', count: 5, full: false }, { id: 'about', count: 5, full: true }]);
    expect(out).toEqual({ cfg: 'lod', about: 'full' });
  });

  it('SpreadDrawPlan_ContagemDoAtivo_EntraNoTotal', () => {
    const e = [{ id: 'cfg', count: 2, full: true }];
    expect(core.spreadDrawPlan(1499, e).cfg).toBe('lod');
    expect(core.spreadDrawPlan(1498, e).cfg).toBe('full');
  });

  it('SpreadDrawPlan_MaxAusenteOuInvalido_UsaPlanesMax', () => {
    const e = [{ id: 'cfg', count: 501, full: true }];
    expect(core.spreadDrawPlan(1000, e).cfg).toBe('lod');
    expect(core.spreadDrawPlan(1000, e, NaN).cfg).toBe('lod');
    expect(core.spreadDrawPlan(1000, [{ id: 'cfg', count: 500, full: true }], undefined).cfg).toBe('full');
  });

  it('SpreadDrawPlan_MaxExplicito_Respeitado', () => {
    expect(core.spreadDrawPlan(10, [{ id: 'cfg', count: 5, full: true }], 14).cfg).toBe('lod');
    expect(core.spreadDrawPlan(10, [{ id: 'cfg', count: 5, full: true }], 15).cfg).toBe('full');
  });

  it('SpreadDrawPlan_EntradaInvalida_ObjetoVazio', () => {
    expect(Object.keys(core.spreadDrawPlan(5, null))).toEqual([]);
  });
});

describe('MergeLayoutChanges', () => {
  // patched selector differs from c.sel, so a key built from c.sel instead of patchSelFn would show
  const sel = (c) => 'p' + c.sel;
  const ch = (src, s, prop, to, extra) => Object.assign({ src: src, sel: s, prop: prop, to: to }, extra);
  const order = ['main', 'cfg', 'about'];

  it('MergeLayoutChanges_AtivoVence_ValorEOrigemDoAtivo', () => {
    const by = { cfg: [ch('a.css|2', '.x', 'color', 'blue')], main: [ch('a.css|1', '.x', 'color', 'red')], about: [ch('a.css', '.x', 'color', 'green')] };
    const out = core.mergeLayoutChanges(by, 'main', order, sel);
    expect(out.changes).toHaveLength(1);
    expect(out.changes[0].to).toBe('red');
    expect(out.changes[0].layoutId).toBe('main');
  });

  it('MergeLayoutChanges_AtivoForaDoManifesto_AindaVenceTodos', () => {
    const by = { ghost: [ch('a.css', '.x', 'color', 'blue')], zzz: [ch('a.css', '.x', 'color', 'green')], main: [ch('a.css', '.x', 'color', 'red')] };
    const out = core.mergeLayoutChanges(by, 'ghost', order, sel);
    expect(out.changes[0].to).toBe('blue');
    expect(out.changes[0].layoutId).toBe('ghost');
  });

  it('MergeLayoutChanges_EntreNaoAtivos_VenceOUltimoDoManifesto', () => {
    const by = { about: [ch('a.css', '.x', 'color', 'green')], main: [ch('a.css', '.x', 'color', 'red')] };
    const out = core.mergeLayoutChanges(by, 'cfg', order, sel);
    expect(out.changes).toHaveLength(1);
    expect(out.changes[0].to).toBe('green');
    expect(out.changes[0].layoutId).toBe('about');
  });

  it('MergeLayoutChanges_Conflito_ReportaVencedorEPerdedores', () => {
    const by = { main: [ch('a.css', '.x', 'color', 'red')], cfg: [ch('a.css', '.x', 'color', 'blue')], about: [ch('a.css', '.x', 'color', 'red')] };
    const out = core.mergeLayoutChanges(by, 'cfg', order, sel);
    expect(out.conflicts).toEqual([{
      key: 'a.css|p.x|color', file: 'a.css', sel: 'p.x', prop: 'color',
      winner: { layoutId: 'cfg', to: 'blue' },
      losers: [{ layoutId: 'main', to: 'red' }, { layoutId: 'about', to: 'red' }]
    }]);
  });

  it('MergeLayoutChanges_MesmoLayoutDoisTo_SobrescreveSemConflito', () => {
    const by = { main: [ch('a.css', '.x', 'color', 'red'), ch('a.css', '.x', 'color', 'blue')] };
    const out = core.mergeLayoutChanges(by, 'main', order, sel);
    expect(out.changes).toHaveLength(1);
    expect(out.changes[0].to).toBe('blue');
    expect(out.conflicts).toEqual([]);
  });

  it('MergeLayoutChanges_DuplicataNoMesmoLayoutMaisOutroLayout_ConflitoSoEntreLayouts', () => {
    const by = { main: [ch('a.css', '.x', 'color', 'red'), ch('a.css', '.x', 'color', 'blue')], cfg: [ch('a.css', '.x', 'color', 'green')] };
    const out = core.mergeLayoutChanges(by, 'main', order, sel);
    expect(out.conflicts).toHaveLength(1);
    expect(out.conflicts[0].winner).toEqual({ layoutId: 'main', to: 'blue' });
    expect(out.conflicts[0].losers).toEqual([{ layoutId: 'cfg', to: 'green' }]);
  });

  it('MergeLayoutChanges_ValorSubstituidoNoMesmoLayout_NaoCompara', () => {
    const by = { cfg: [ch('a.css', '.x', 'color', 'green'), ch('a.css', '.x', 'color', 'blue')], main: [ch('a.css', '.x', 'color', 'blue')] };
    expect(core.mergeLayoutChanges(by, 'main', order, sel).conflicts).toEqual([]);
  });

  it('MergeLayoutChanges_DoisValoresNoMesmoLayout_UmPerdedorComValorFinal', () => {
    const by = { cfg: [ch('a.css', '.x', 'color', 'red'), ch('a.css', '.x', 'color', 'green')], main: [ch('a.css', '.x', 'color', 'blue')] };
    const out = core.mergeLayoutChanges(by, 'main', order, sel);
    expect(out.conflicts).toHaveLength(1);
    expect(out.conflicts[0].losers).toEqual([{ layoutId: 'cfg', to: 'green' }]);
  });

  it('MergeLayoutChanges_LayoutIdProprio_UsadoEmLayoutsEPerdedores', () => {
    const by = { main: [ch('a.css', '.x', 'color', 'red')], cfg: [ch('a.css', '.x', 'color', 'blue', { layoutId: 'orig' })] };
    const out = core.mergeLayoutChanges(by, 'main', order, sel);
    expect(out.changes[0].layouts).toEqual(['orig', 'main']);
    expect(out.conflicts[0].losers).toEqual([{ layoutId: 'orig', to: 'blue' }]);
  });

  it('MergeLayoutChanges_PatchSelFn_DefineSelKeyEConflito', () => {
    const fn = () => '.z';
    const by = { main: [ch('a.css', '.x', 'color', 'red')], cfg: [ch('a.css', '.y', 'color', 'blue')] };
    const out = core.mergeLayoutChanges(by, 'cfg', order, fn);
    expect(out.changes).toHaveLength(1);
    expect(out.conflicts[0].key).toBe('a.css|.z|color');
    expect(out.conflicts[0].sel).toBe('.z');
  });

  it('MergeLayoutChanges_SelsDiferentesMesmoRetornoDoPatchSelFn_Deduplica', () => {
    const by = { main: [ch('a.css', '.x', 'color', 'red'), ch('a.css', '.y', 'color', 'red')] };
    const out = core.mergeLayoutChanges(by, 'main', order, () => '.z');
    expect(out.changes).toHaveLength(1);
  });

  it('MergeLayoutChanges_MesmaChaveEMesmoTo_DeduplicaSemConflito', () => {
    const by = { main: [ch('a.css', '.x', 'color', 'red')], cfg: [ch('a.css', '.x', 'color', 'red')] };
    const out = core.mergeLayoutChanges(by, 'main', order, sel);
    expect(out.changes).toHaveLength(1);
    expect(out.conflicts).toEqual([]);
  });

  it('MergeLayoutChanges_Layouts_ListaTodosOsContribuintes', () => {
    const by = { main: [ch('a.css', '.x', 'color', 'red')], cfg: [ch('a.css', '.x', 'color', 'red')], about: [ch('a.css', '.y', 'color', 'red')] };
    const out = core.mergeLayoutChanges(by, 'main', order, sel);
    const x = out.changes.filter((c) => c.sel === '.x')[0];
    expect(x.layouts).toEqual(['cfg', 'main']);
    expect(out.changes.filter((c) => c.sel === '.y')[0].layouts).toEqual(['about']);
  });

  it('MergeLayoutChanges_ChaveUsaArquivoSemSufixoDeSrc_EPropDiferenteNaoColide', () => {
    const by = { main: [ch('a.css|1', '.x', 'color', 'red'), ch('a.css|2', '.x', 'margin', '1px')], cfg: [ch('a.css|9', '.x', 'color', 'blue')] };
    const out = core.mergeLayoutChanges(by, 'main', order, sel);
    expect(out.changes).toHaveLength(2);
    expect(out.conflicts.map((c) => c.key)).toEqual(['a.css|p.x|color']);
  });

  it('MergeLayoutChanges_PosicaoDoPrimeiroVisto_Mantida', () => {
    const by = { main: [ch('a.css', '.x', 'color', 'red'), ch('a.css', '.y', 'color', 'red')], cfg: [ch('a.css', '.x', 'color', 'blue')] };
    const out = core.mergeLayoutChanges(by, 'cfg', order, sel);
    expect(out.changes.map((c) => c.sel)).toEqual(['.x', '.y']);
    expect(out.changes[0].to).toBe('blue');
  });

  it('MergeLayoutChanges_PatchSelFn_RecebeIdDoLayoutDoBalde', () => {
    const seen = [];
    const by = { main: [ch('a.css', '.x', 'color', 'red')], cfg: [ch('a.css', '.y', 'color', 'red', { layoutId: 'orig' })], about: [ch('a.css', '.w', 'color', 'red')] };
    core.mergeLayoutChanges(by, 'about', order, (c, id) => { seen.push(c.sel + '@' + id); return c.sel; });
    expect(seen).toEqual(['.x@main', '.y@cfg', '.w@about']);
  });

  it('MergeLayoutChanges_LayoutIdPropriaDaMudanca_Preservado', () => {
    const by = { main: [ch('a.css', '.x', 'color', 'red', { layoutId: 'orig' })] };
    expect(core.mergeLayoutChanges(by, 'main', order, sel).changes[0].layoutId).toBe('orig');
  });

  it('MergeLayoutChanges_IdForaDaOrdem_VaiDepoisPorInsercao', () => {
    const by = { zzz: [ch('a.css', '.x', 'color', 'red')], yyy: [ch('a.css', '.x', 'color', 'blue')] };
    const out = core.mergeLayoutChanges(by, 'main', order, sel);
    expect(out.changes[0].to).toBe('blue');
    expect(out.changes[0].layouts).toEqual(['zzz', 'yyy']);
  });

  it('MergeLayoutChanges_Entradas_NaoMutadas', () => {
    const by = { main: [ch('a.css', '.x', 'color', 'red')], cfg: [ch('a.css', '.x', 'color', 'blue')] };
    const snap = JSON.stringify(by);
    const out = core.mergeLayoutChanges(by, 'cfg', order, sel);
    expect(JSON.stringify(by)).toBe(snap);
    expect(out.changes[0]).not.toBe(by.cfg[0]);
  });

  it('mergeLayoutChanges_MesmoSeletorBlocosDiferentes_NaoJunta', () => {
    const c = (layoutId, ord, to) => ({ layoutId, src: 'a.css|h1|1', ord, prop: 'top', to, scope: 'all' });
    const r = core.mergeLayoutChanges({ m: [c('m', 0, '1px')], k: [c('k', 2, '2px')] }, 'm', ['m', 'k'], () => 'h1');
    expect([r.changes.length, r.conflicts.length]).toEqual([2, 0]);
  });

  it('mergeLayoutChanges_OrdComSeletorNovo_JuntaPeloSeletor', () => {
    const c = (ord, to) => ({ src: 'a.css|h1|1', ord, prop: 'top', to });
    const r = core.mergeLayoutChanges({ m: [c(0, '1px')], k: [c(2, '2px')] }, 'm', ['m', 'k'], () => '.p > h1');
    expect(r.conflicts.map((x) => x.key)).toEqual(['a.css|.p > h1|top']);
  });

  it('mergeLayoutChanges_RegraNovaCondicoesDiferentes_NaoJunta', () => {
    const c = (conds, to) => ({ src: 'a.css|h1|1', ord: 0, prop: 'top', to, conds });
    const m = (a, b) => core.mergeLayoutChanges({ m: [c(a, '1px')], k: [c(b, '2px')] }, 'm', ['m', 'k'], () => '.p > h1');
    const print = [{ kind: 'media', text: 'print' }], screen = [{ kind: 'media', text: 'screen' }];
    expect([m(print, screen).changes.length, m(print, []).changes.length]).toEqual([2, 2]);
    expect([m(print, [{ kind: 'media', text: 'print' }]).changes.length, m([], []).changes.length]).toEqual([1, 1]);
    expect(m(print, print).conflicts.length).toBe(1);
    expect(m(undefined, undefined).conflicts[0].key).toBe('a.css|.p > h1|top');
  });

  it('MergeLayoutChanges_EntradasVaziasOuInvalidas_SemMudancas', () => {
    expect(core.mergeLayoutChanges({}, 'main', order, sel)).toEqual({ changes: [], conflicts: [] });
    expect(core.mergeLayoutChanges(null, 'main', order, sel)).toEqual({ changes: [], conflicts: [] });
    expect(core.mergeLayoutChanges({ main: 'x', cfg: [null] }, 'main', order, sel)).toEqual({ changes: [], conflicts: [] });
  });
});

describe('OverviewFit', () => {
  // independent projection of the footprint box with scale3d(S,S,S) under perspective, as the browser does it (pivot = footprint center)
  const project = (o, S, tx, ty = 0) => {
    const a = o.yaw * Math.PI / 180, b = o.tilt * Math.PI / 180; let l = Infinity, r = -Infinity, t = Infinity, d = -Infinity, zmax = -Infinity;
    for (const xs of [-1, 1]) for (const ys of [-1, 1]) for (const z of [0, o.zm]) {
      const x1 = xs * o.foot / 2, y1 = ys * o.pageH / 2, x2 = x1 * Math.cos(a) + z * Math.sin(a), z2 = -x1 * Math.sin(a) + z * Math.cos(a);
      const y3 = y1 * Math.cos(b) - z2 * Math.sin(b), z3 = y1 * Math.sin(b) + z2 * Math.cos(b), k = o.persp / (o.persp - S * z3);
      l = Math.min(l, (S * x2 + tx) * k); r = Math.max(r, (S * x2 + tx) * k); t = Math.min(t, (S * y3 + ty) * k); d = Math.max(d, (S * y3 + ty) * k); zmax = Math.max(zmax, S * z3);
    }
    return { l, r, t, d, zmax };
  };
  // largest z3 (towards the eye) of any footprint corner when the camera pivot sits anywhere on the footprint: x and y at its edges, z at either end
  const worstZ3 = (o) => {
    const a = o.yaw * Math.PI / 180, b = o.tilt * Math.PI / 180; let zmax = -Infinity;
    for (const xs of [-1, 1]) for (const ys of [-1, 1]) for (const z of [0, o.zm]) for (const px of [-1, 1]) for (const py of [-1, 1]) for (const pz of [0, o.zm]) {
      const x1 = xs * o.foot / 2 - px * o.foot / 2, y1 = ys * o.pageH / 2 - py * o.pageH / 2, z1 = z - pz;
      const z2 = -x1 * Math.sin(a) + z1 * Math.cos(a);
      zmax = Math.max(zmax, y1 * Math.sin(b) + z2 * Math.cos(b));
    }
    return zmax;
  };
  const four = { foot: 4 * 1280 + 3 * 384, pageH: 760, zm: 0, yaw: -32, tilt: 0, persp: 1600, stageW: 940, stageH: 560 };

  it('OverviewFit_QuatroPaginasYawPadrao_NaoColapsa', () => {
    const { fit } = core.overviewFit(four);
    expect(fit).toBeGreaterThan(0.1); // the 2D-scale camera gave ~0.07 here and ~3e-4 once orbited
  });

  it('OverviewFit_YawZero_SemPerspectivaNoPlano_UsaLarguraDoPalco', () => {
    const o = { ...four, yaw: 0 }, r = core.overviewFit(o);
    expect(r.fit).toBeCloseTo(Math.min(o.stageW / (o.foot * 1.18 + 80), o.stageH / (o.pageH + 200)), 6);
    expect(r.tx).toBeCloseTo(0, 6);
    expect(r.ty).toBeCloseTo(0, 6);
  });

  it('OverviewFit_OrbitaMais15Menos15_FitSaudavelEDentroDoPalco', () => {
    [-47, -32, -17, 0, 25].forEach(yaw => [30, 100].forEach(dist => {
      const o = { ...four, yaw, foot: 4 * 1280 + 3 * 1280 * dist / 100, zm: 360 }, r = core.overviewFit(o), p = project(o, r.fit, r.tx, r.ty);
      expect(r.fit, 'yaw ' + yaw + ' dist ' + dist).toBeGreaterThan(0.04);
      expect(p.zmax).toBeLessThanOrEqual(o.persp / 2 + 1e-6);
      expect(p.r - p.l).toBeLessThanOrEqual(o.stageW / 1.18);
      expect(p.d - p.t).toBeLessThanOrEqual(o.stageH);
      expect(Math.abs(p.l + p.r)).toBeLessThan(2); // centered
      expect(Math.abs(p.t + p.d)).toBeLessThan(2);
    }));
  });

  it('OverviewFit_PivoNoExtremoDoFootprint_NenhumCantoCruzaOPlanoDoOlho', () => {
    // frame() moves the pivot to the active page, so corner |z| can double: S * z3 must stay <= persp / 2 for any pivot on the footprint
    [{ N: 4, dist: 30, zm: 360 }, { N: 4, dist: 100, zm: 360 }, { N: 8, dist: 30, zm: 720 }, { N: 8, dist: 100, zm: 720 }, { N: 4, dist: 100, zm: 720, big: 1 }].forEach(c => [-47, -32, -15, 0, 15].forEach(yaw => [0, 30, -45].forEach(tilt => {
      const o = { ...four, yaw, tilt, zm: c.zm, foot: c.N * 1280 + (c.N - 1) * 1280 * c.dist / 100, ...(c.big ? { stageW: 40000, stageH: 20000 } : {}) }, r = core.overviewFit(o);
      expect(r.fit * worstZ3(o), JSON.stringify({ ...c, yaw, tilt })).toBeLessThanOrEqual(o.persp / 2 + 1e-6);
    })));
  });

  it('OverviewFit_PaginasRetratoComTilt_CentralizaVerticalmente', () => {
    // tilt makes the projected y range asymmetric: without ty the top edge lost 59-65px at tilt 30-70
    [30, 45, 70].forEach(tilt => {
      const o = { foot: 3 * 390 + 2 * 117, pageH: 844, zm: 720, yaw: -32, tilt, persp: 1600, stageW: 940, stageH: 724 }, r = core.overviewFit(o), p = project(o, r.fit, r.tx, r.ty);
      expect(Math.abs(r.ty), 'tilt ' + tilt).toBeGreaterThan(1);
      expect(p.t).toBeGreaterThanOrEqual(-o.stageH / 2 - 1e-6);
      expect(p.d).toBeLessThanOrEqual(o.stageH / 2 + 1e-6);
      expect(Math.abs(p.t + p.d)).toBeLessThan(2);
    });
  });

  it('OverviewFit_MaisLayoutsOuMaisDistancia_NuncaAumentaOFit', () => {
    const f = (o) => core.overviewFit({ ...four, ...o }).fit;
    expect(f({ foot: 6000 })).toBeLessThanOrEqual(f({ foot: 4000 }));
    expect(f({ foot: 9000 })).toBeLessThan(f({ foot: 6000 }));
  });

  it('OverviewFit_PalcoMinusculo_NaoDaNaNNemNegativo', () => {
    const r = core.overviewFit({ ...four, stageW: 10, stageH: 10 });
    expect(Number.isFinite(r.fit) && r.fit >= 0).toBe(true);
    expect(Number.isFinite(r.tx)).toBe(true);
    expect(Number.isFinite(r.ty)).toBe(true);
  });
});

describe('ViewCuller zs (z scale)', () => {
  const base = { pageW: 1000, pageH: 600, stageW: 800, stageH: 600, persp: 1600, S: 0.5, yaw: 0, tilt: 0, tx: 0, ty: 0, fx: 0, fy: 0, fz: 0, margin: 0 };

  it('Zs_ZEscaladoPorZs_CortaPlanoForaDoPalco', () => {
    // z = 2000 sits behind the camera plane at z scale 1, but zs * z = 1000: k = 2.67 pushes the plane off the stage
    expect(core.viewCuller(base)(950, 250, 50, 50, 2000)).toBe(false);
    expect(core.viewCuller({ ...base, zs: 0.5 })(950, 250, 50, 50, 2000)).toBe(true);
  });

  it('Zs_DiferenteDeS_ZUsaZsEXYUsaS', () => {
    // overview world = scale(zoom) scale3d(fit): S = fit * zoom scales x/y, zs = fit scales z; zoom must not move the plane towards the eye
    expect(core.viewCuller({ ...base, S: 2, zs: 0.2 })(950, 250, 50, 50, 1000)).toBe(true); // zs * z = 200: in front of the eye, off the stage
    expect(core.viewCuller({ ...base, S: 2, zs: 2 })(950, 250, 50, 50, 1000)).toBe(false); // zs * z = 2000: behind the eye never culls
  });

  it('Zs_Ausente_MantemMatematicaAnterior', () => {
    // S != 1 and z != 0 so ignoring the flag changes the answer: with zs absent z keeps full size (k = 2.67, off the stage); zs = S shrinks it (k = 1.45, on stage)
    expect(core.viewCuller(base)(950, 250, 50, 50, 1000)).toBe(true);
    expect(core.viewCuller({ ...base, zs: 0.5 })(950, 250, 50, 50, 1000)).toBe(false);
  });
});

// data-src is 'file|selector|line' and the selector may hold '|' itself ([lang|=en])
describe('PipeInSelector', () => {
  const src = 'a.css|p[lang|="en"]|1';

  it('CheckOrigin_SeletorComBarra_LeArquivoESeletorInteiros', () => {
    expect(core.checkOrigin(src, { 'a.css': 'p[lang|="en"] { color: red }' }, [], '')).toBe('ok');
    expect(core.checkOrigin(src, { 'a.css': '.a {}\np[lang|="en"] { color: red }' }, [], '')).toBe('stale');
  });

  it('CitedSources_SeletorComBarra_DevolveSoOArquivo', () => {
    expect(core.citedSources(['src/a.ts|p[lang|="en"]|1'], [])).toEqual(['src/a.ts']);
  });

  it('CheckOrigin_SeletorComQuebraDeLinha_LeArquivoESeletorInteiros', () => {
    expect(core.checkOrigin('a.css|.a\n.b|1', { 'a.css': '.x {}\n.a\n.b { color: red }' }, [], '')).toBe('stale');
    expect(core.checkOrigin('a.css|.a\n.b|2', { 'a.css': '.x {}\n.a\n.b { color: red }' }, [], '')).toBe('ok');
  });

  it('CitedSources_SeletorComQuebraDeLinha_DevolveOArquivo', () => {
    expect(core.citedSources(['src/a.ts|.a\n.b|1'], [])).toEqual(['src/a.ts']);
  });

  it('MergeLayoutChanges_SeletorComBarra_UneNoMesmoBloco', () => {
    const change = (to) => ({ src, ord: 0, scope: 'one', prop: 'color', to });
    const out = core.mergeLayoutChanges({ other: [change('blue')], main: [{ ...change('red'), scope: 'all' }] }, 'main', ['main', 'other'], () => 'p[lang|="en"]');
    expect(out.changes).toHaveLength(1);
    expect(out.conflicts[0].key).toBe('a.css#0|color');
  });
});

describe('S12.1 gravação por bloco', () => {
  it('validPendingChange_CamposNovosInvalidos_Derruba', () => {
    const bad = [
      { ord: -1 }, { ord: 1.5 }, { ord: '0' }, { important: 'true' },
      { conds: 'screen' }, { conds: [null] }, { conds: [{ kind: 'other', text: '@container x' }] },
      { conds: [{ kind: 'media', text: 'screen}' }] }, { conds: [{ kind: 'media', text: 'screen;' }] }, { conds: [{ kind: 'supports', text: '{' }] }, { conds: [{ kind: 'media' }] },
      { scopedSel: 1 }, { scopedSel: '.a {' }, { scopedSel: '.a}' }, { scopedSel: '.a;' }, { scopedSel: '.a, .b' }, { scopedSel: '.a /* x' },
      { scopedSel: '.a\\' }, { scopedSel: '' }, { scopedSel: '.a .' }, { scopedSel: '.a:-moz-x(1)' },
    ];
    bad.forEach((o) => expect(core.validPendingChange(pendingChange(o)), JSON.stringify(o)).toBe(false));
  });

  it('validPendingChange_CamposNovosValidos_Aceita', () => {
    const good = [
      {}, { ord: 0, important: false, conds: [], scopedSel: null }, { ord: null },
      { important: true, conds: [{ kind: 'media', text: '(min-width: 1px)' }, { kind: 'supports', text: '(display: grid)' }] },
      { scopedSel: '.md\\:flex' }, { scopedSel: 'body > div:nth-of-type(1):is(.a, .b p)' }, { scopedSel: '.\\31 a > b:nth-child(2)' },
    ];
    good.forEach((o) => expect(core.validPendingChange(pendingChange(o)), JSON.stringify(o)).toBe(true));
  });

  it('validPendingChange_FonteQueNaoECss_AceitaOSeletorDaLigacao', () => {
    // never written to a sheet: a '.ts' link names whatever the author's map says
    expect(core.validPendingChange(pendingChange({ src: 'a.ts|candles|1', scopedSel: 'pane 0 candles > candles:nth-child(1)' }))).toBe(true);
    expect(core.validPendingChange(pendingChange({ src: 'a.ts|candles|1', scopedSel: 1 }))).toBe(false);
  });

  it('getPending_EntradaSemVersao_TiraAsMudancasEmCssEConta', () => {
    const st = memStorage(), ts = pendingChange({ key: 't', src: 'a.ts|.a|1' });
    const request = pendingRequest({});
    const entry = { savedAt: 1, hash: 'h', changes: [pendingChange({}), ts], requests: [request] };
    st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { p: entry } }));
    expect(core.getPending(st, 'p')).toEqual({ savedAt: 1, hash: 'h', changes: [ts], requests: [request], outdated: 1 });
    core.setPending(st, 'p', { hash: 'h', changes: [ts], requests: [] }, 2);
    expect(JSON.parse(st.getItem('layers/v1/pending')).byProject.p.v).toBe(2);
    expect(core.getPending(st, 'p').outdated).toBeUndefined();
  });

  it('getPending_SemVersaoComSeletorRecusadoEmCss_TiraAntesDeValidar', () => {
    const st = memStorage(), ts = pendingChange({ key: 't', src: 'a.ts|.a|1' }), request = pendingRequest({});
    const entry = { savedAt: 1, hash: 'h', changes: [pendingChange({ scopedSel: '.a, .b > .x:nth-child(2)' }), ts], requests: [request] };
    st.setItem('layers/v1/pending', JSON.stringify({ schema: 1, byProject: { p: entry } }));
    expect(core.getPending(st, 'p')).toEqual({ savedAt: 1, hash: 'h', changes: [ts], requests: [request], outdated: 1 });
  });

  it('setPending_PerguntaAbertaComSeletorRecusado_NaoDerrubaAsOutras', () => {
    const st = memStorage(), open = pendingChange({ key: 'o', decided: false, scopedSel: 'p:is([x="a;b"])' });
    core.setPending(st, 'p', { hash: 'h', changes: [pendingChange({}), open], requests: [] }, 1);
    expect(core.getPending(st, 'p').changes.map((c) => c.key)).toEqual(['0.1|color']);
  });

  it('getPending_VersaoAtual_MantemAsMudancasEmCss', () => {
    const st = memStorage();
    core.setPending(st, 'p', { hash: 'h', changes: [pendingChange({})], requests: [] }, 1);
    expect(core.getPending(st, 'p').changes).toHaveLength(1);
  });

  it('buildOrigin_FolhaColadaDuasVezes_NumeraCadaCopiaDoZero', () => {
    const text = '.k{top:0}\n.k{top:1px}', sheet = { file: 'a.css', text, whole: true };
    const o = core.buildOrigin([sheet, { file: 'b.css', text: '.k{top:2px}', whole: true }, sheet]);
    expect(o.block('a.css', 2)).toBe(null);
    const hits = core.matchBlocks(o, { id: '', classes: ['k'], tag: 'div' }, { matches: () => true, active: () => true, expand: (n) => [n], valid: () => true });
    // the later copy wins over b.css, as in the browser
    expect(hits.map((h) => h.block.file + '#' + h.block.ord)).toEqual(['b.css#0', 'a.css#0', 'a.css#1']);
  });

  it('patchCssAll_ArquivoTerminaNoMeioDoBloco_FechaAntesDeInserir', () => {
    expect(core.patchCssAll('.a{top:0}\n.k{\n  color: red;\n', [{ selector: '.k', prop: 'margin', value: '1px', ord: 1 }]))
      .toBe('.a{top:0}\n.k{\n  color: red;\n  margin: 1px;\n}');
    expect(core.patchCssAll('.k{top:0}\n@media print{.k{left:0', [{ selector: '.k', prop: 'color', value: 'red', ord: 1 }]))
      .toBe('.k{top:0}\n@media print{.k{left:0;\n  color: red;}}');
  });

  it('patchCssAll_ArquivoTerminaNoMeioDoValor_FechaAntesDeTrocar', () => {
    expect(core.patchCssAll('.k{color:red /* x', [{ selector: '.k', prop: 'color', value: 'blue', ord: 0 }])).toBe('.k{color: blue /* x*/}');
    expect(core.patchCssAll('.k{width:calc(1px', [{ selector: '.k', prop: 'top', value: '0', ord: 0 }])).toBe('.k{width:calc(1px);\n  top: 0;}');
  });

  it('editOf_BlocoLigacaoERegraNova_MarcaSoAsNovas', () => {
    const c = { src: 'a.css|.k|7', ord: 2, scope: 'one', to: 'red', scopedSel: null };
    expect(core.editOf(c, '.k', 'color')).toEqual({ selector: '.k', prop: 'color', value: 'red', ord: 2, line: 7, create: false });
    const conds = [{ kind: 'media', text: 'screen' }];
    expect(core.editOf({ ...c, scopedSel: 'p > .k', conds, important: true }, 'p > .k', 'color'))
      .toEqual({ selector: 'p > .k', prop: 'color', value: 'red', ord: 2, line: 7, create: true, conds, important: true });
    // a node without an own rule: the new selector is also the one in src
    expect(core.editOf({ src: 'a.css|p > b|', ord: null, scope: 'one', to: 'red', scopedSel: 'p > b' }, 'p > b', 'color').create).toBe(true);
    // an authored link names a rule that exists
    expect(core.editOf({ src: 'a.css|.t|1', ord: null, scope: 'all', to: 'red' }, '.t', 'color').create).toBe(false);
  });
});

describe('EffectProof', () => {
  it('judgeProof_AlvoEVizinho_SeparaFalhaDeEfeito', () => {
    const r = core.judgeProof([
      { el: 1, prop: 'padding-top', want: '8px', got: '1px', by: 'a', near: ['a'] },
      { el: 2, prop: 'padding-top', want: '0px', got: '8px', by: null, near: ['a', 'b'] },
      { el: 3, prop: 'color', want: 'red', got: 'blue', by: null, near: [] },
    ]);
    expect(r.failed).toEqual({ a: [{ el: 1, prop: 'padding-top', want: '8px', got: '1px' }] });
    expect(r.side).toEqual({ a: [{ el: 2, prop: 'padding-top' }] });
  });

  it('judgeProof_ChaveProto_ViraEntradaPropria', () => {
    const r = core.judgeProof([{ el: 1, prop: 'top', want: '1px', got: '0px', by: '__proto__', near: [] }]);
    expect(Object.keys(r.failed)).toEqual(['__proto__']);
  });

  it('settleProof_FalhaPorTabela_SoORuimSai', () => {
    const judge = (ks) => ({ failed: ks.includes('pai') ? { pai: [1], ...(ks.includes('filho') ? { filho: [1] } : {}) } : {}, side: {} });
    const r = core.settleProof(['pai', 'filho', 'x'], judge);
    expect(r.kept).toEqual(['filho', 'x']);
    expect(Object.keys(r.refused)).toEqual(['pai']);
  });

  it('settleProof_UmaFalha_DuasRodadas', () => {
    let n = 0;
    core.settleProof(['a', 'b'], (ks) => { n++; return { failed: ks.includes('a') ? { a: [1] } : {}, side: {} }; });
    expect(n).toBe(2);
  });

  it('settleProof_FalhaNovaNaSegundaRodada_TambemSai', () => {
    const seen = [];
    const judge = (ks) => { seen.push(ks.join()); return { failed: ks.includes('a') ? { a: [1] } : ks.includes('b') ? { b: [1] } : {}, side: {} }; };
    const r = core.settleProof(['a', 'b', 'c'], judge);
    expect(r.kept).toEqual(['c']);
    expect(Object.keys(r.refused).sort()).toEqual(['a', 'b']);
    // the same plan is never mounted twice
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('settleProof_NadaSobra_PlanoVazio', () => {
    const r = core.settleProof(['a'], (ks) => ({ failed: ks.length ? { a: [1] } : {}, side: {} }));
    expect(r.kept).toEqual([]);
    expect(r.side).toEqual({});
  });

  it('settleProof_VoltaSemFalha_LevaOSideDoPlanoFinal', () => {
    const judge = (ks) => ({ failed: ks.includes('pai') && ks.includes('filho') ? { pai: [1], filho: [1] } : ks.includes('pai') ? { pai: [1] } : {}, side: { plano: [ks.join()] } });
    const r = core.settleProof(['pai', 'filho'], judge);
    expect(r.kept).toEqual(['filho']);
    expect(r.side).toEqual({ plano: ['filho'] });
  });

  it('settleProof_PassaComOPlanoFinal_Volta', () => {
    // i is a child with a % width, j its parent's width: i passes only once j is back
    const table = { '': '', i: 'i', j: '', k: 'k', ij: '', ik: 'ik', jk: 'j', ijk: 'jk' };
    const judge = (ks) => ({ failed: Object.fromEntries([...table[ks.join('')]].map((k) => [k, [1]])), side: {} });
    const r = core.settleProof(['i', 'j', 'k'], judge);
    expect(r.kept).toEqual(['i', 'j']);
    expect(Object.keys(r.refused)).toEqual(['k']);
  });

  it('settleProof_QualquerJuizDeTresChaves_RecusadaFalhaSobreAsMantidas', () => {
    const keys = ['a', 'b', 'c'];
    // one verdict per non-empty plan (bit mask), each a subset of that plan: 4096 judges
    const subsets = (mask) => [0, 1, 2, 3, 4, 5, 6, 7].filter((f) => (f & mask) === f);
    let tables = [[0]];
    for (let mask = 1; mask < 8; mask++) tables = tables.flatMap((t) => subsets(mask).map((f) => [...t, f]));
    const bad = tables.filter((table) => {
      const judge = (ks) => {
        const f = table[ks.reduce((m, k) => m | (1 << keys.indexOf(k)), 0)];
        return { failed: Object.fromEntries(keys.filter((k, i) => f & (1 << i)).map((k) => [k, [1]])), side: {} };
      };
      const r = core.settleProof(keys, judge), passes = (ks) => !ks.length || !Object.keys(judge(ks).failed).length;
      return !passes(r.kept) || Object.keys(r.refused).length + r.kept.length !== 3
        || Object.keys(r.refused).some((k) => passes(keys.filter((x) => x === k || r.kept.includes(x))));
    });
    expect(tables.length).toBe(4096);
    expect(bad).toEqual([]);
  });

  it('settleProof_RetornoFalha_GuardaODiffDoPlanoEmVigor', () => {
    const judge = (ks) => ({ failed: Object.fromEntries(ks.map((k) => [k, [ks.join()]])), side: {} });
    expect(core.settleProof(['a', 'c'], judge).refused).toEqual({ a: ['a'], c: ['c'] });
  });

  it('settleProof_FalhaForaDoPlano_IgnoraETermina', () => {
    let n = 0;
    const r = core.settleProof(['a'], () => { n++; return { failed: { fantasma: [1] }, side: {} }; });
    expect(r.kept).toEqual(['a']);
    expect(r.refused).toEqual({});
    expect(n).toBe(1);
  });

  it('settleProof_PlanoVazio_NaoChamaOJuiz', () => {
    const sizes = [];
    const judge = (ks) => { sizes.push(ks.length); return { failed: Object.fromEntries(ks.map((k) => [k, [1]])), side: {} }; };
    core.settleProof(['a', 'b'], judge);
    core.settleProof([], judge);
    expect(sizes).toEqual([2, 1, 1]);
  });

  it('mergeLayoutChanges_MesmaRegra_GuardaAsPartes', () => {
    const c = (layoutId, key) => ({ key, layoutId, src: 'a.css|.a|1', ord: 0, prop: 'top', to: '1px', scope: 'all', ids: ['0.0'] });
    const r = core.mergeLayoutChanges({ m: [c('m', 'k1')], n: [c('n', 'k2')] }, 'm', ['m', 'n'], () => '.a');
    expect(r.changes[0].parts).toEqual([{ layoutId: 'n', key: 'k2' }, { layoutId: 'm', key: 'k1' }]);
  });

  it('mergeLayoutChanges_CarimboDeOutroLayout_ParteApontaParaOBalde', () => {
    const r = core.mergeLayoutChanges({ n: [{ key: 'k2', layoutId: 'orig', src: 'a.css|.a|1', ord: 0, prop: 'top', to: '1px' }] }, 'm', ['m', 'n'], () => '.a');
    expect(r.changes[0].parts).toEqual([{ layoutId: 'n', key: 'k2' }]);
  });
});

describe('buildOrigin media of the sheet', () => {
  it('every rule of the sheet carries the condition, before its own', () => {
    const origin = core.buildOrigin([{ file: 'p.css', text: '.a{color:red}\n@media (min-width:1px){.b{color:red}}', whole: true, media: 'print' }]);
    expect(origin.block('p.css', 0).conds).toEqual([{ kind: 'media', text: 'print', sheet: true }]);
    expect(origin.block('p.css', 1).conds.map((c) => c.text)).toEqual(['print', '(min-width:1px)']);
  });
  it('the same file again: a copy with media never outranks one without, and one without drops the condition', () => {
    const b = { file: 'b.css', text: '.x{color:red}', whole: true }, a = { file: 'a.css', text: '.x{color:red}', whole: true };
    const late = core.buildOrigin([b, a, { ...b, media: 'print' }]).block('b.css', 0), always = core.buildOrigin([{ ...b, media: 'print' }, a, b]).block('b.css', 0);
    expect([late.sheet, late.conds]).toEqual([0, []]);
    expect([always.sheet, always.conds]).toEqual([2, []]);
    expect(core.buildOrigin([{ ...b, media: 'print' }, { ...b, media: 'screen' }]).block('b.css', 0).conds.map((c) => c.text)).toEqual(['print, screen']);
  });
  it('a rule of a sheet with media is the one a new edit shares', () => {
    const origin = core.buildOrigin([{ file: 'b.css', text: '.x{color:red}', whole: true, media: 'screen' }]);
    expect(core.editPlaces(origin, [{ file: 'b.css', create: true, selector: '.x', prop: 'margin', conds: [] }])[0].block).toBe(origin.block('b.css', 0));
  });
  it('no media, no condition', () => {
    expect(core.buildOrigin([{ file: 'p.css', text: '.a{color:red}', whole: true, media: '' }]).block('p.css', 0).conds).toEqual([]);
  });
});

describe('unsafeAddress', () => {
  it('EsquemaDeScript_Recusa', () => {
    for (const v of ['javascript:x()', ' JavaScript:x()', 'java\nscript:x()', 'java\tscript:x()', 'java\r\nscript :x()', '\u0001 javascript:x()', 'vbscript:x']) {
      expect(core.unsafeAddress(v), JSON.stringify(v)).toBe('script');
    }
  });

  it('EnderecoRemoto_Recusa', () => {
    for (const v of ['http://a.test/x', '//a.test/x', 'ht\ntps://a.test/x', '/\n/a.test/x', '\\\\a.test/x', 'https:\\\\a.test']) {
      expect(core.unsafeAddress(v), JSON.stringify(v)).toBe('remote');
    }
  });

  it('EnderecoLocal_Aceita', () => {
    for (const v of ['', '#top', 'img/a.png', '/x', 'data:image/png;base64,AA', 'blob:abc', 'mailto:a@b.c', 'notes/javascript: guide.html']) {
      expect(core.unsafeAddress(v), JSON.stringify(v)).toBeNull();
    }
  });
});
