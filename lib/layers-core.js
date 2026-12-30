// LAYERS core — logica pura, sem DOM, sem React.
//
// Existe por dois motivos: o gate de commit (Vitest) precisa alcancar o miolo do loader sem
// subir um navegador, e o index.html precisa continuar sendo interface. Script classico, sem
// export: define globalThis.LayersCore e e carregado por <script> antes do support.js.
//
// Depende de csstree (vendor/csstree.js) para tudo que le CSS. O parser substituiu quatro
// varreduras por expressao regular; o que elas nao viam esta anotado em cada funcao.
(function (root) {
  'use strict';

  // resolvido a cada uso, nao na carga: no navegador vem de vendor/csstree.js (global csstree)
  // e no Vitest o setup instala o mesmo global — nenhum dos dois depende da ordem de carga.
  function cst() {
    var c = root.csstree;
    if (!c) throw new Error('csstree ausente: carregue vendor/csstree.js antes de lib/layers-core.js');
    return c;
  }

  // ---------------------------------------------------------------- caminhos

  // Rejeita, nunca normaliza: '..' aqui e sempre tentativa de sair da pasta conectada, e o
  // vetor real e uma entrada de .zip. joinPath (index.html) continua colapsando '..' porque
  // ali o caminho e relativo ao manifesto e resolver e o comportamento certo.
  function safePath(p) {
    var s = String(p == null ? '' : p).replace(/\\/g, '/');
    if (!s) return null;
    if (s.charAt(0) === '/') return null;
    if (/^[a-zA-Z]:/.test(s)) return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return null;
    var parts = s.split('/');
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (seg === '' || seg === '.' || seg === '..') return null;
    }
    return parts.join('/');
  }

  // 'script', 'remote' or null for a URL attribute of a project page. The URL parser drops some control
  // characters and reads '\' as '/'; this drops all of them and spaces too, stricter on purpose.
  function unsafeAddress(value) {
    var s = String(value == null ? '' : value).replace(/[\u0000-\u0020]+/g, '').replace(/\\/g, '/');
    if (/^(?:javascript|vbscript):/i.test(s)) return 'script';
    return /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(s) ? 'remote' : null;
  }

  // The one collapse shared by the loader (joinPath, index.html) and the coverage model (fullPath):
  // splits on '/', drops '' and '.', and lets '..' pop (above the root it collapses, never escapes).
  // Pure: '\' stays an ordinary character here; callers that accept Windows paths convert it first.
  function normalizePath(p) {
    var out = [], parts = String(p == null ? '' : p).split('/');
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (seg === '..') out.pop();
      else if (seg && seg !== '.') out.push(seg);
    }
    return out.join('/');
  }

  // ---------------------------------------------------------------- leitura de CSS

  var PARSE_OPTS = { positions: true, parseValue: false, parseAtrulePrelude: false };

  // 'at' adds a context and/or the position of a slice inside its file (offset, line)
  function parse(text, at) {
    var opts = PARSE_OPTS;
    if (at) {
      opts = {};
      [PARSE_OPTS, at].forEach(function (src) { Object.keys(src).forEach(function (k) { opts[k] = src[k]; }); });
    }
    return cst().parse(text, opts);
  }

  // Splits a block body by tokens (CSS Syntax): csstree reads much of nested CSS as bogus
  // declarations or Raw. brace is the item's top-level '{', or -1.
  function splitBody(text, start, end) {
    var T = cst().tokenTypes;
    var closers = {};
    closers[T.LeftCurlyBracket] = T.RightCurlyBracket;
    closers[T.LeftSquareBracket] = T.RightSquareBracket;
    closers[T.LeftParenthesis] = closers[T.Function] = T.RightParenthesis;
    var items = [], item = null, stack = [];
    cst().tokenize(text.slice(start, end), function (type, s, e) {
      if (!item) {
        if (type === T.WhiteSpace || type === T.Comment || type === T.Semicolon) return;
        item = { start: start + s, end: end, brace: -1, atName: '', nameEnd: 0, custom: text.substr(start + s, 2) === '--' };
        if (type === T.AtKeyword) { item.atName = text.slice(start + s + 1, start + e); item.nameEnd = start + e; }
      }
      var done = false;
      if (closers[type] !== undefined) {
        if (type === T.LeftCurlyBracket && !stack.length && !item.custom) item.brace = start + s;
        stack.push(closers[type]);
      } else if (type === stack[stack.length - 1]) {
        stack.pop();
        done = !stack.length && type === T.RightCurlyBracket && item.brace >= 0;
      } else if (type === T.Semicolon && !stack.length) done = true;
      if (done) { item.end = type === T.Semicolon ? start + s : start + e; item.closed = true; items.push(item); item = null; }
    });
    if (item) items.push(item);
    return items;
  }

  // Um registro por seletor declarado, na ordem do texto. offsStart/offsEnd delimitam a regra
  // inteira no texto original (usado por ruleText e pelo patch); bodyStart/bodyEnd delimitam o
  // interior do bloco. media/layer trazem o contexto; nested marca regra aninhada dentro de outra.
  // Cascade facts: ord numbers the block, full is the selector with its parent resolved, match is
  // full scoped to the shadow root, spec comes from full, conds/layerKey/props describe the block.
  function parseSheet(file, text, lineOffset, opts) {
    return readSheet(file, text, lineOffset, opts).rules;
  }

  // Layers in order of first appearance, including those only declared by '@layer a, b;'.
  function layerNames(text, file) {
    return readSheet(file, text, 0).layers;
  }

  // One walk for rules and layers, so the anonymous 'file#N' names cannot diverge.
  // count carries ord and the anonymous-layer number across sheets of one file.
  // Parallel to rules: bare is match without the mark, parts the selector's AST nodes when bare is the author's text.
  // media: the media attribute of the sheet's link or style, a condition over every rule of it.
  function readSheet(file, text, lineOffset, opts, count, media) {
    var off = lineOffset || 0;
    var solo = !!(opts && opts.soloRoot);
    var out = [], parts = [], bare = [], layers = [], layerParent = Object.create(null);
    count = count || { ord: 0, anon: 0 };
    var ast;
    try { ast = parse(text); } catch (e) { return { rules: out, parts: parts, bare: bare, layers: layers, layerParent: layerParent }; }

    function addLayer(parent, name) {
      var key = parent;
      name.split('.').forEach(function (part) {
        var above = key;
        key = key ? key + '.' + part : part;
        if (layers.indexOf(key) < 0) { layers.push(key); layerParent[key] = above; }
      });
      return key;
    }

    function lineAt(from, fromLine, to) {
      return fromLine + (text.slice(from, to).match(/\r\n|[\n\r\f]/g) || []).length;
    }

    // block: { open, end } offsets of '{' and past '}'
    function innerEnd(block) {
      // at EOF the last '}' may belong to a nested rule of an unclosed block
      var closed = text.charAt(block.end - 1) === '}' && (block.end < text.length || !!splitBody(text, block.open, block.end)[0].closed);
      return closed ? block.end - 1 : block.end;
    }

    // Declarations and nested statements of a block inside a style rule.
    // at: the statement that owns the block; lines count from its start, prelude included
    function readBody(block, at) {
      var decls = [], nested = [];
      splitBody(text, block.open + 1, innerEnd(block)).forEach(function (it) {
        var pos = { offset: it.start, line: lineAt(at.start, at.line, it.start) };
        if (it.atName || it.brace >= 0) { it.line = pos.line; nested.push(it); return; }
        pos.context = 'declaration';
        try { decls.push(parse(text.slice(it.start, it.end), pos)); } catch (e) { /* invalid declaration: dropped, as in the browser */ }
      });
      return { decls: decls, nested: nested };
    }

    function walkNested(items, ctx) {
      items.forEach(function (it) {
        var block = it.brace >= 0 ? { open: it.brace, end: it.end } : null;
        var preludeEnd = block ? it.brace : it.end;
        if (it.atName) {
          atrule(it.atName, text.slice(it.nameEnd, preludeEnd).trim(), block, it, ctx);
          return;
        }
        var selectors;
        try { selectors = parse(text.slice(it.start, preludeEnd), { context: 'selectorList', offset: it.start, line: it.line }); }
        catch (e) { return; }
        rule(selectors, it, block, null, ctx);
      });
    }

    // at: { start, end, line } of the whole statement
    function atrule(rawName, prelude, block, at, ctx, children) {
      var name = rawName.toLowerCase();
      if (/keyframes$|^(font-face|page)$/.test(name)) return;
      var next = { media: ctx.media, layer: ctx.layer, layerKey: ctx.layerKey, conds: ctx.conds, parents: ctx.parents };
      if (name === 'layer') {
        if (!block) {
          prelude.split(',').forEach(function (n) { if (n.trim()) addLayer(ctx.layerKey, n.trim()); });
          return;
        }
        next.layer = [ctx.layer, prelude].filter(Boolean).join('.');
        if (prelude) next.layerKey = addLayer(ctx.layerKey, prelude);
        else {
          next.layerKey = (ctx.layerKey ? ctx.layerKey + '.' : '') + (file || '') + '#' + (++count.anon);
          layers.push(next.layerKey);
          layerParent[next.layerKey] = ctx.layerKey;
        }
      } else {
        if (name === 'media') next.media = [ctx.media, prelude].filter(Boolean).join(' and ');
        var kind = name === 'media' || name === 'supports' ? name : 'other';
        next.conds = ctx.conds.concat({ kind: kind, text: kind === 'other' ? ('@' + name + ' ' + prelude).trim() : prelude });
      }
      if (!block) return;
      if (!ctx.parents) { walk(children, next); return; }
      // bare declarations of an at-rule nested in a style rule apply to the parent's selectors
      var body = readBody(block, at);
      at.inRule = true;
      if (body.decls.length) emit(next.parents, at, block, body.decls, next);
      walkNested(body.nested, next);
    }

    // One record per selector of a block; all share the block's ord.
    function emit(selectors, at, block, declNodes, ctx) {
      var decls = [], props = [], declAt = [];
      declNodes.forEach(function (d) {
        var prop = String(d.property);
        decls.push(prop.toLowerCase());
        declAt.push(d.loc.start.offset);
        props.push({
          name: prop.slice(0, 2) === '--' ? prop : prop.toLowerCase(),
          value: d.value && typeof d.value.value === 'string' ? d.value.value.trim() : '',
          important: d.important === true || /^important$/i.test(d.important) // '!ie' hacks come as strings
        });
      });
      var blockOrd = count.ord++;
      selectors.forEach(function (sel) {
        parts.push(sel.parts);
        bare.push(sel.bare);
        out.push({
          file: file,
          selector: sel.selector,
          line: at.line + off,
          offsStart: at.start,
          offsEnd: at.end,
          bodyStart: block.open + 1,
          bodyEnd: innerEnd(block),
          decls: decls,
          media: ctx.media,
          layer: ctx.layer,
          nested: sel.nested || at.inRule === true,
          simple: /^\.[\w-]+(:[\w-]+(\([^)]*\))?)*$/.test(sel.selector),
          ord: blockOrd,
          match: sel.match,
          full: sel.full,
          spec: sel.spec,
          conds: ctx.conds,
          layerKey: ctx.layerKey,
          props: props,
          declAt: declAt
        });
      });
    }

    // Offsets of the selectors csstree visits in the whole sheet: the only ones scopeAst rewrites.
    var visited = null;
    function shown(offset) {
      if (!visited) {
        visited = Object.create(null);
        cst().walk(ast, { visit: 'Selector', enter: function (n) { if (n.loc) visited[n.loc.start.offset] = true; } });
      }
      return visited[offset] === true;
    }

    function readSelectors(list, parents) {
      var out = [];
      list.children.forEach(function (sel) {
        // texto do autor, nao csstree.generate: generate normaliza espacos em volta de
        // combinadores ('a > b' vira 'a>b') e o seletor e usado como chave em toda a UI.
        var s = text.slice(sel.loc.start.offset, sel.loc.end.offset).trim();
        if (!s) return;
        var full = s, spec;
        var nodes = sel.children.toArray();
        var force = !parents || (FORCE_HINT.test(s) && shown(sel.loc.start.offset));
        var scoped = scopeSelector(nodes, text, '__layers-root', solo, force);
        var match = scoped || s;
        // whether anything but the mark changes is asked of the structure: a rewrite re-serializes the text
        var plain = force && FORCE_HINT.test(s) ? scopeSelector(nodes, text, '__layers-root', solo, false) : scoped;
        var untouched = plain === null && (!parents || parents.every(function (p) { return p.bare === p.full; }));
        if (parents) {
          full = resolveNesting(full, parents.map(function (p) { return p.full; }));
          match = resolveNesting(match, parents.map(function (p) { return p.match; }));
          spec = specificity(full);
        } else spec = nodeSpecificity(sel); // top level reuses the sheet AST: no second parse
        var unmarked = untouched ? full : unforce(match);
        out.push({ selector: s, full: full, match: match, bare: unmarked, spec: spec, nested: !!parents, parts: unmarked === s ? nodes : null });
      });
      return out;
    }

    // astDecls: csstree's declarations, only for a flat block it parsed itself
    function rule(list, at, block, astDecls, ctx) {
      var selectors = readSelectors(list, ctx.parents);
      if (!selectors.length) return;
      var body = astDecls ? { decls: astDecls, nested: [] } : readBody(block, at);
      emit(selectors, at, block, body.decls, ctx);
      walkNested(body.nested, { media: ctx.media, layer: ctx.layer, layerKey: ctx.layerKey, conds: ctx.conds, parents: selectors });
    }

    // csstree nodes: the top level and the group rules outside any style rule
    function walk(children, ctx) {
      children.forEach(function (child) {
        var loc = child.loc;
        var at = { start: loc.start.offset, end: loc.end.offset, line: loc.start.line };
        var block = child.block ? { open: child.block.loc.start.offset, end: child.block.loc.end.offset } : null;
        if (child.type === 'Atrule') {
          var prelude = child.prelude && child.prelude.loc
            ? text.slice(child.prelude.loc.start.offset, child.prelude.loc.end.offset).trim()
            : '';
          atrule(child.name || '', prelude, block, at, ctx, block && child.block.children);
        } else if (child.type === 'Rule' && child.prelude && child.prelude.type === 'SelectorList') {
          // without a '{' inside there is no nesting, and csstree's declarations are reliable
          var flat = text.slice(block.open + 1, innerEnd(block)).indexOf('{') < 0;
          var decls = null;
          if (flat) {
            decls = [];
            child.block.children.forEach(function (d) { if (d.type === 'Declaration') decls.push(d); });
          }
          rule(child.prelude, at, block, decls, ctx);
        }
      });
    }

    walk(ast.children, { media: media || '', layer: '', layerKey: '', conds: media ? [{ kind: 'media', text: media, sheet: true }] : [], parents: null });
    return { rules: out, parts: parts, bare: bare, layers: layers, layerParent: layerParent };
  }

  // '&' becomes ':is(parent)'; without '&' (including '> p') the parent is prefixed.
  function resolveNesting(selector, parents) {
    var is = ':is(' + parents.join(', ') + ')';
    var at = [];
    try {
      cst().walk(parse(selector, { context: 'selector' }), {
        visit: 'NestingSelector',
        enter: function (n) { at.push(n.loc.start.offset); }
      });
    } catch (e) { /* unparsable selector: treated as having no '&' */ }
    if (!at.length) return is + ' ' + selector;
    at.sort(function (a, b) { return b - a; });
    at.forEach(function (i) { selector = selector.slice(0, i) + is + selector.slice(i + 1); });
    return selector;
  }

  // [a, b, c] per Selectors 4, for one selector (not a list).
  function specificity(selector) {
    try { return nodeSpecificity(parse(selector, { context: 'selector' })); } catch (e) { return [0, 0, 0]; }
  }

  function nodeSpecificity(node) {
    var sum = [0, 0, 0];
    var add = function (s) { sum[0] += s[0]; sum[1] += s[1]; sum[2] += s[2]; };
    if (!node.children) return sum;
    node.children.forEach(function (part) {
      if (part.type === 'IdSelector') sum[0]++;
      else if (part.type === 'ClassSelector' || part.type === 'AttributeSelector') sum[1]++;
      else if (part.type === 'TypeSelector') { if (!/(^|\|)\*$/.test(part.name)) sum[2]++; }
      else if (part.type === 'PseudoElementSelector') sum[2]++;
      else if (part.type === 'PseudoClassSelector') {
        var name = String(part.name).toLowerCase();
        var arg = part.children && part.children.first;
        if (name === 'where') return;
        if (LEGACY_PSEUDO_ELEMENT.test(name)) { sum[2]++; return; }
        if (name === 'is' || name === 'not' || name === 'has') { add(listSpecificity(arg)); return; }
        sum[1]++;
        if (arg && arg.type === 'Nth') add(listSpecificity(arg.selector));
        else if (arg && arg.type === 'Selector') add(nodeSpecificity(arg)); // :host(x)
      }
    });
    return sum;
  }

  // specificity of the strongest selector in the list
  function listSpecificity(list) {
    var max = [0, 0, 0];
    if (!list || list.type !== 'SelectorList') return max;
    list.children.forEach(function (sel) {
      var s = nodeSpecificity(sel);
      if (compareSpec(s, max) > 0) max = s;
    });
    return max;
  }

  function compareSpec(a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; }

  // ---------------------------------------------------------------- origin: which rule wins

  function selectorParts(selector) {
    try { return parse(selector, { context: 'selector' }).children.toArray(); } catch (e) { return []; }
  }

  // Bucket of a selector by its last compound: '#id', '.class', 'tag' or '*' (tested on every element).
  function bucketKey(parts) {
    var id = '', cls = '', tag = '';
    for (var i = parts.length - 1; i >= 0 && parts[i].type !== 'Combinator'; i--) {
      if (parts[i].type === 'IdSelector') id = '#' + cst().ident.decode(parts[i].name);
      else if (parts[i].type === 'ClassSelector') cls = '.' + cst().ident.decode(parts[i].name);
      else if (parts[i].type === 'TypeSelector') tag = cst().ident.decode(parts[i].name.split('|').pop()).toLowerCase();
    }
    return id || cls || tag || '*';
  }

  // Ends in a bare '*' reached by descent or only through other '*': '*', 'body *', '* + *', not '.card > *'.
  function isUniversal(parts) {
    for (var i = parts.length - 1; i >= 0; i -= 2) {
      if (parts[i].type !== 'TypeSelector' || !/(^|\|)\*$/.test(parts[i].name)) return false;
      var before = parts[i - 1];
      if (!before) return true;
      if (before.type !== 'Combinator') return false;
      if (before.name === ' ') return true;
    }
    return false;
  }

  // Is the subject the page itself (html, body, :root)? For :is()/:where(), when every argument is.
  function targetsPage(parts) {
    for (var i = parts.length - 1; i >= 0 && parts[i].type !== 'Combinator'; i--) {
      var part = parts[i], name = String(part.name).toLowerCase(), list = part.children && part.children.first;
      if (part.type === 'TypeSelector' && (name === 'html' || name === 'body')) return true;
      if (part.type !== 'PseudoClassSelector') continue;
      if (name === 'root') return true;
      if ((name === 'is' || name === 'where') && list && list.children && list.children.toArray().every(function (s) { return targetsPage(s.children.toArray()); })) return true;
    }
    return false;
  }

  // Sheets in cascade order; several sheets may share a file (the <style> blocks of a mock, numbered in
  // sequence). A 'whole' sheet is its entire file: linked twice, each copy numbers from zero.
  // A block is one '{ }' with its selectors; block.rank grows with the strength of its layer.
  function buildOrigin(sheets, opts) {
    var byFile = Object.create(null), counts = Object.create(null), bySrc = Object.create(null);
    var buckets = Object.create(null), sublayers = Object.create(null), seen = Object.create(null), rank = Object.create(null);
    var all = [], last = Object.create(null);
    sheets.forEach(function (s, sheetAt) {
      if (!s.media || !(s.file in last)) last[s.file] = sheetAt;
      var blocks = byFile[s.file] || (byFile[s.file] = []);
      var count = counts[s.file] || (counts[s.file] = { ord: 0, anon: 0 });
      var again = !!s.whole && blocks.length > 0;
      if (s.whole) count.ord = 0;
      var sheet = readSheet(s.file, s.text, s.lineOffset, opts, count, s.media);
      sheet.layers.forEach(function (key) {
        if (seen[key]) return;
        seen[key] = true;
        var parent = sheet.layerParent[key];
        (sublayers[parent] || (sublayers[parent] = [])).push(key);
      });
      sheet.rules.forEach(function (r, i) {
        var block = blocks[r.ord];
        if (!block) {
          block = blocks[r.ord] = {
            file: r.file, ord: r.ord, line: r.line, sels: [], conds: r.conds, layerKey: r.layerKey, props: r.props,
            declAt: r.declAt, bodyEnd: r.bodyEnd, nested: r.nested, sheet: sheetAt, rank: 0, valid: null, longs: []
          };
          all.push(block);
        }
        // the same file pasted again: one block, at the strength of its later copy; a later copy with a media does not outrank one that always applies
        if (again) {
          var own = r.conds.filter(function (c) { return !c.sheet; }), was = block.conds.filter(function (c) { return c.sheet; })[0];
          if (block.sheet === sheetAt || (s.media && !was)) return;
          block.sheet = sheetAt; block.layerKey = r.layerKey;
          block.conds = s.media ? [{ kind: 'media', text: was.text + ', ' + s.media, sheet: true }].concat(own) : own;
          return;
        }
        var bare = sheet.bare[i]; // the mark never changes the bucket, so it costs no second parse
        var parts = sheet.parts[i] || selectorParts(bare);
        var fullParts = r.full === bare ? parts : selectorParts(r.full);
        var sel = {
          selector: r.selector, match: r.match, full: r.full, spec: r.spec,
          universal: isUniversal(fullParts), page: targetsPage(fullParts)
        };
        block.sels.push(sel);
        var key = bucketKey(parts);
        (buckets[key] || (buckets[key] = [])).push({ block: block, sel: sel });
        var src = r.file + '|' + r.selector + '|' + r.line;
        if (!bySrc[src]) bySrc[src] = block;
      });
    });
    // sublayers rank below the direct rules of their layer; '' is the unlayered CSS, the strongest
    var next = 0;
    (function rankLayer(key) {
      (sublayers[key] || []).forEach(rankLayer);
      rank[key] = next++;
    })('');
    all.forEach(function (b) { b.rank = rank[b.layerKey]; });
    return {
      buckets: buckets,
      block: function (file, ord) { return (byFile[file] && byFile[file][ord]) || null; },
      find: function (src) { return bySrc[src] || null; },
      blocks: function (file) { return byFile[file] || []; },
      // where a rule appended to the file stands: { sheet, rank }, or null for a file that is not here
      end: function (file) { return file in last ? { sheet: last[file], rank: rank[''] } : null; }
    };
  }

  // How many leading blocks of a file are the same rule in both origins.
  function commonBlocks(before, after, file) {
    var id = function (b) { return JSON.stringify([b.sels.map(function (s) { return s.full; }), b.conds, b.layerKey]); };
    var n = 0, a, b;
    while ((a = before.block(file, n)) && (b = after.block(file, n)) && id(a) === id(b)) n++;
    return n;
  }

  // Blocks that match one element, weakest first for normal declarations; inactive ones included.
  // Ties follow the end of the body, where a new declaration goes: a nested block closes before its parent.
  // facts.notPage: an element that carries the rewritten html/body rules without being the page.
  // env = { matches(sel), active(cond), expand(name, value) -> longhands, [] if invalid, valid(sel) }
  function matchBlocks(origin, facts, env) {
    var hits = [];
    var keys = ['*', String(facts.tag).toLowerCase()].concat(facts.classes.map(function (c) { return '.' + c; }));
    if (facts.id) keys.push('#' + facts.id);
    keys.forEach(function (key) {
      (origin.buckets[key] || []).forEach(function (c) {
        var block = c.block, sel = c.sel;
        // one refused selector drops the whole block, so the list is tested as a whole
        if (block.valid === null) block.valid = env.valid(block.sels.map(function (s) { return s.match; }).join(', '));
        if (!block.valid || (facts.notPage && sel.page) || !env.matches(sel.match)) return;
        for (var i = 0; i < hits.length && hits[i].block !== block; i++);
        var hit = hits[i];
        if (!hit) {
          var active = block.conds.every(function (cond) { return cond.kind !== 'other' && env.active(cond); });
          hits.push({ block: block, sel: sel, spec: sel.spec, active: active, universal: sel.universal });
          return;
        }
        if (compareSpec(sel.spec, hit.spec) > 0) { hit.sel = sel; hit.spec = sel.spec; }
        hit.universal = hit.universal && sel.universal;
      });
    });
    return hits.sort(function (a, b) {
      return a.block.rank - b.block.rank || compareSpec(a.spec, b.spec) || a.block.sheet - b.block.sheet || a.block.bodyEnd - b.block.bodyEnd;
    });
  }

  function overlaps(a, b) { return a.some(function (x) { return b.indexOf(x) >= 0; }); }

  // Declarations as one claim on the longhands, or null when none sets them; at is an index into decls.
  // Important only if the important ones cover every longhand: one side alone does not hold a shorthand.
  function claimIn(decls, longs, expandAt) {
    var last = -1, lastImportant = -1, covered = [];
    decls.forEach(function (d, i) {
      var set = expandAt(d, i);
      if (!overlaps(set, longs)) return;
      last = i;
      if (d.important) { lastImportant = i; covered = covered.concat(set); }
    });
    if (last < 0) return null;
    var important = longs.every(function (l) { return covered.indexOf(l) >= 0; });
    return { important: important, at: important ? lastImportant : last };
  }

  // The claim of a hit's block, with at as a source offset, or null.
  function claimOf(hit, longs, env) {
    var block = hit.block;
    var claim = claimIn(block.props, longs, function (p, i) { return block.longs[i] || (block.longs[i] = env.expand(p.name, p.value)); });
    return claim && { hit: hit, important: claim.important, at: block.declAt[claim.at] };
  }

  // First criterion that separates two claims; gap > 0 when a is the stronger.
  function compareClaims(a, b) {
    var x = a.hit.block, y = b.hit.block, gap;
    if ((gap = a.hit.active - b.hit.active)) return { gap: gap, reason: 'media' };
    if ((gap = a.important - b.important)) return { gap: gap, reason: 'importante' };
    if ((gap = x.rank - y.rank)) return { gap: a.important ? -gap : gap, reason: 'camada' };
    if ((gap = compareSpec(a.hit.spec, b.hit.spec))) return { gap: gap, reason: 'especificidade' };
    return { gap: x.sheet - y.sheet || a.at - b.at, reason: 'ordem' };
  }

  // Does the author's style="" beat the claim (or null) on these longhands?
  function inlineBeats(inline, longs, env, claim) {
    var own = claimIn(inline || [], longs, function (d) { return env.expand(d.name, d.value); });
    return !!own && (own.important || !(claim && claim.important));
  }

  // 'initial' is valid for every property, so it expands a shorthand without a real value.
  function longsOf(prop, env) { return env.expand(prop, 'initial'); }

  // For a shorthand split among several rules the strongest one wins: written there, sides held by an !important elsewhere stay.
  // losers go from strongest to weakest, the inactive ones last; winner is null when style="" wins, important is the winner's.
  function resolveProp(hits, prop, env, inline) {
    var longs = longsOf(prop, env);
    var claims = hits.map(function (h) { return claimOf(h, longs, env); }).filter(Boolean);
    claims.sort(function (a, b) { return compareClaims(b, a).gap; });
    var top = claims[0] && claims[0].hit.active ? claims[0] : null;
    var byInline = inlineBeats(inline, longs, env, top);
    if (byInline) top = null;
    var losers = claims.filter(function (c) { return c !== top; }).map(function (c) {
      var reason = !c.hit.active ? 'media' : byInline ? 'inline' : compareClaims(top, c).reason;
      return { hit: c.hit, reason: reason };
    });
    return { winner: top && top.hit, important: !!top && top.important, inline: byInline, losers: losers };
  }

  // Would the block win if it declared prop? An existing declaration keeps its place and importance;
  // a new one is normal and goes to the end of the block. The block never competes with itself.
  function wouldWin(hits, block, prop, env, inline) {
    var longs = longsOf(prop, env);
    var own = hits.filter(function (h) { return h.block === block; })[0];
    if (!own || !own.active || !longs.length) return false;
    var claim = claimOf(own, longs, env);
    var declared = block.props.some(function (p) { return p.name === prop; });
    if (!claim || !(claim.important || declared)) claim = { hit: own, important: false, at: block.bodyEnd };
    if (inlineBeats(inline, longs, env, claim)) return false;
    return hits.every(function (h) {
      var other = h !== own && claimOf(h, longs, env);
      return !other || compareClaims(claim, other).gap > 0;
    });
  }

  // Where patchCssAll leaves the declaration of each edit, in writing order: { block, at, important, first }.
  // edits = editOf() + file. A rule still to be created gets a stand-in block (born, spec) at the end of its file.
  // null: an author's link, which names no rule of these sheets.
  function editPlaces(origin, edits) {
    var born = Object.create(null), places = Object.create(null);
    return edits.map(function (e, i) {
      var end = origin.end(e.file), conds = e.conds || [], block, key = e.file + '#';
      if (!end) return null;
      if (!e.create) block = origin.block(e.file, e.ord);
      else {
        block = origin.blocks(e.file).filter(function (b) {
          return b && !b.nested && !b.layerKey && b.sels.length === 1 && b.sels[0].selector === e.selector && condsId(b.conds) === condsId(conds);
        }).pop();
        if (!block) {
          key += condsId(conds) + e.selector;
          block = born[key] || (born[key] = {
            born: i + 1, spec: specificity(e.selector), conds: conds, props: [], declAt: [], bodyEnd: Number.MAX_VALUE, sheet: end.sheet, rank: end.rank
          });
        }
      }
      if (!block) return null;
      key += (block.born ? '' : block.ord) + '|' + e.prop;
      var place = places[key];
      if (!place) {
        place = places[key] = { block: block, at: block.bodyEnd, important: false, first: i + 1 };
        block.props.forEach(function (p, j) { if (p.name === e.prop) { place.at = block.declAt[j]; place.important = p.important; place.first = 0; } });
      }
      if (e.create && e.important) place.important = true;
      return place;
    });
  }

  // Order in which the edits that cover one element win there, weakest first: indexes of places, sorted.
  // A link stands above the normal declarations of the sheets, as the style="" it may name does.
  function editOrder(hits, places, indexes, active) {
    var claims = indexes.map(function (i) {
      var place = places[i], block = place && place.block;
      var hit = block && (block.born ? { block: block, spec: block.spec, active: block.conds.every(active) } : hits.filter(function (h) { return h.block === block; })[0]);
      var level = !place ? 3 : !hit ? 0 : !hit.active ? 1 : place.important ? 4 : 2;
      return { i: i, level: level, first: place ? place.first : 0, hit: hit, important: !!place && place.important, at: place ? place.at : 0 };
    });
    return claims.sort(function (a, b) {
      if (a.level !== b.level || !a.hit) return a.level - b.level || a.i - b.i;
      return compareClaims(a, b).gap || (a.hit.block.born || 0) - (b.hit.block.born || 0) || a.first - b.first || a.i - b.i;
    }).map(function (c) { return c.i; });
  }

  // The strongest active rule aimed at the element; with prop, the strongest that would win it.
  // file limits the choice to the sheets it matches; the others still compete.
  function ownRule(hits, prop, env, file) {
    for (var i = hits.length - 1; i >= 0; i--) {
      var h = hits[i];
      if (h.active && !h.universal && (!file || file.test(h.block.file)) && (prop === undefined || wouldWin(hits, h.block, prop, env))) return h;
    }
    return null;
  }

  // Indice classe -> primeira regra que a abre. Mantem a regra de desempate do indice antigo
  // (um seletor simples vence um composto) e passa a enxergar @media, @layer e nesting, que a
  // varredura por contagem de chaves descartava.
  function buildIndex(sheets) {
    var byClass = {}, byKey = {}, all = [];
    sheets.forEach(function (s) {
      var rules = s.rules || parseSheet(s.file, s.text, s.lineOffset);
      rules.forEach(function (r) {
        all.push(r);
        var key = r.file + '|' + r.selector;
        if (byKey[key] === undefined) byKey[key] = r;
        var m = /^\.([\w-]+)/.exec(r.selector);
        if (!m) return;
        var k = '.' + m[1];
        if (!byClass[k] || (r.simple && !byClass[k].simple)) byClass[k] = r;
      });
    });
    return { byClass: byClass, byKey: byKey, rules: all };
  }

  // Indice --custom-property -> { value, file, line, selector, root }. Prefere a declaracao em
  // :root/:host/html/body/.__layers-root sobre uma escopada, mesmo que a escopada venha depois.
  function varIndex(sheets) {
    var idx = {};
    sheets.forEach(function (s) {
      var off = s.lineOffset || 0;
      var ast; try { ast = parse(s.text); } catch (e) { return; }
      (function walk(node) {
        var children = node.block ? node.block.children : node.children;
        if (!children) return;
        children.forEach(function (child) {
          if (child.type === 'Atrule') { if (child.block) walk(child); return; }
          if (child.type !== 'Rule' || !child.block) return;
          var prelude = child.prelude;
          var selText = prelude && prelude.loc ? s.text.slice(prelude.loc.start.offset, prelude.loc.end.offset).trim() : '';
          var root = /^(:root|:host|html|body|\.__layers-root)\b/.test(selText);
          child.block.children.forEach(function (d) {
            if (d.type !== 'Declaration' || d.property.slice(0, 2) !== '--') return;
            var name = d.property;
            var value = d.value && typeof d.value.value === 'string' ? d.value.value.trim() : '';
            var line = d.loc.start.line + off;
            if (!idx[name] || (root && !idx[name].root)) idx[name] = { value: value, file: s.file, line: line, selector: selText, root: root };
          });
          walk(child);
        });
      })(ast);
    });
    return idx;
  }

  // The record an edit names, by ord, then line (both only if it lists the selector), then the base rule over @media.
  function targetRule(rules, selector, ord, line) {
    var same = rules.filter(function (r) { return r.selector === selector; });
    var list = same.filter(function (r) { return r.ord === ord; });
    if (!list.length) list = same.filter(function (r) { return r.line === line; });
    if (!list.length) list = same;
    return list.filter(function (r) { return !r.media; })[0] || list[0] || null;
  }

  function findRule(text, selector, file, ord) {
    var rules = parseSheet(file || '', text, 0);
    var named = rules.filter(function (r) { return r.ord === ord && r.selector === selector; })[0];
    if (named) return named;
    for (var i = 0; i < rules.length; i++) if (rules[i].selector === selector) return rules[i];
    return null;
  }

  // Trecho exato da regra, delimitado pelo AST. A versao por regex parava no primeiro '}',
  // entao qualquer regra contendo um bloco aninhado voltava cortada.
  function ruleText(text, selector, file, ord) {
    var r = findRule(text, selector, file, ord);
    return r ? text.slice(r.offsStart, r.offsEnd) : null;
  }

  // Propriedades declaradas na regra, para o chip "declarada" do painel de origem.
  function declaredIn(text, selector, file, ord) {
    var r = findRule(text, selector, file, ord);
    return r ? new Set(r.props.map(function (p) { return p.name; })) : null;
  }

  // ---------------------------------------------------------------- escrita de CSS

  // Troca o valor de uma declaracao existente por recorte de bytes no intervalo da propria
  // declaracao, entao indentacao, comentarios e ordem ficam como o autor escreveu. Regra
  // ausente vira append no fim do arquivo; propriedade ausente entra no fim do bloco,
  // repetindo a indentacao da ultima declaracao.
  function patchCssAt(text, selector, prop, value, file) {
    return patchCssAll(text, [{ selector: selector, prop: prop, value: value }], file);
  }

  // edit = { selector, prop, value, ord?, line?, conds?, important?, create? }; conds and important need create.
  function patchCssAll(text, edits, file) {
    var rules = parseSheet(file || '', text, 0);
    // targets come from the original text; writes only add inside blocks or at the end, so ord holds
    var ords = edits.map(function (e) {
      var r = !e.create && targetRule(rules, e.selector, e.ord, e.line);
      return r ? r.ord : null;
    });
    edits.forEach(function (e, i) { text = writeEdit(text, e, ords[i], file); });
    return text;
  }

  // The sheet's own media is not in its text: it does not tell two rules of the file apart.
  function condsId(conds) { return JSON.stringify(conds.filter(function (c) { return !c.sheet; }).map(function (c) { return [c.kind, c.text]; })); }

  // A rule a new edit may share: alone in a top-level unlayered block, same selector and conditions; the last one wins.
  function reusableRule(rules, selector, conds) {
    var want = condsId(conds);
    return rules.filter(function (r) {
      return r.selector === selector && !r.nested && !r.layerKey && condsId(r.conds) === want &&
        rules.filter(function (o) { return o.ord === r.ord; }).length === 1;
    }).pop() || null;
  }

  // What an open file still lacks, so that a rule appended after it starts at the top level.
  function closing(text) {
    var T = cst().tokenTypes;
    var closers = {}, chars = {};
    closers[T.LeftCurlyBracket] = T.RightCurlyBracket;
    closers[T.LeftSquareBracket] = T.RightSquareBracket;
    closers[T.LeftParenthesis] = closers[T.Function] = T.RightParenthesis;
    chars[T.RightCurlyBracket] = '}';
    chars[T.RightSquareBracket] = ']';
    chars[T.RightParenthesis] = ')';
    // tail closes an unfinished token; end is what the open top-level statement needs without a block
    var stack = [], tail = '', end = '';
    var escaped = function (s) { return /\\*$/.exec(s)[0].length % 2 === 1; };
    cst().tokenize(text, function (type, s, e) {
      var token = text.slice(s, e);
      var closedBy = function (mark) { return token.slice(-mark.length) === mark && !escaped(token.slice(0, -mark.length)); };
      if (type === T.Comment) { if (token.length < 4 || token.slice(-2) !== '*/') tail = '*/'; return; }
      if (type === T.WhiteSpace || type === T.CDO || type === T.CDC) return;
      if (e === text.length && type === T.String && (token.length < 2 || !closedBy(token.charAt(0)))) tail = token.charAt(0);
      if (e === text.length && (type === T.Url || type === T.BadUrl) && !closedBy(')')) tail = ')';
      if (!stack.length && !end) end = type === T.AtKeyword ? ';' : '{}';
      if (closers[type] !== undefined) stack.push(closers[type]);
      else if (type === stack[stack.length - 1]) {
        stack.pop();
        if (!stack.length && type === T.RightCurlyBracket) end = '';
      } else if (type === T.Semicolon && !stack.length && end === ';') end = '';
    });
    if (stack[0] === T.RightCurlyBracket) end = '';
    var out = tail + stack.reverse().map(function (t) { return chars[t]; }).join('') + end;
    // a final backslash would escape the first closing character
    return out && escaped(text) ? '\n' + out : out;
  }

  function newRule(selector, declaration, conds) {
    var open = '', close = '', indent = '';
    conds.forEach(function (c) {
      open += indent + '@' + c.kind + ' ' + c.text + ' {\n';
      close = indent + '}\n' + close;
      indent += '  ';
    });
    return open + indent + selector + ' {\n' + indent + '  ' + declaration + ';\n' + indent + '}\n' + close;
  }

  // The last declaration of prop in the rule's own block, or null; end leaves trailing space and comments out.
  function declarationIn(text, rule, prop) {
    var want = String(prop);
    if (want.slice(0, 2) !== '--') want = want.toLowerCase(); // custom names are case-sensitive
    var at = -1;
    rule.props.forEach(function (p, i) { if (p.name === want) at = rule.declAt[i]; });
    if (at < 0) return null;
    var item = splitBody(text, rule.bodyStart, rule.bodyEnd).filter(function (it) { return it.start <= at && at < it.end; })[0];
    var slice = text.slice(at, item.end);
    var node = parse(slice, { context: 'declaration' });
    var T = cst().tokenTypes, length = 0;
    cst().tokenize(slice.slice(0, node.loc.end.offset), function (type, s, e) {
      if (type !== T.WhiteSpace && type !== T.Comment) length = e;
    });
    return { start: at, end: at + length, important: node.important };
  }

  // Does the change write into the block src names (by ord), rather than under another selector?
  function intoBlock(c, sel, own) { return typeof c.ord === 'number' && (c.scope === 'all' || sel === own); }

  // The patchCssAll edit of a change written under 'selector'. create: the change made that rule, so it
  // only shares one with the same conditions; an authored link (no ord) names a rule of the file.
  function editOf(c, selector, prop) {
    var src = String(c.src), a = src.indexOf('|'), b = src.lastIndexOf('|');
    var own = src.slice(a + 1, b > a ? b : src.length);
    var create = selector !== own || (typeof c.ord !== 'number' && c.scopedSel === selector);
    var edit = { selector: selector, prop: prop, value: c.to, ord: c.ord, line: b > a ? +src.slice(b + 1) : undefined, create: create };
    if (create) { edit.conds = c.conds; edit.important = c.important; }
    return edit;
  }

  // Writes one edit; ord is null when its rule did not exist in the original text.
  function writeEdit(text, edit, ord, file) {
    var rules = parseSheet(file || '', text, 0);
    var conds = (edit.create && edit.conds) || [];
    var asked = !!(edit.create && edit.important);
    var target = ord === null ? reusableRule(rules, edit.selector, conds) : targetRule(rules, edit.selector, ord);
    var declaration = edit.prop + ': ' + edit.value;
    if (!target) {
      var head = text.replace(/\s*$/, '');
      return head + closing(head) + '\n\n' + newRule(edit.selector, declaration + (asked ? ' !important' : ''), conds);
    }
    // a file that ends inside the target: close it first, or the write lands outside the block
    var open = target.bodyEnd === text.length ? closing(text) : '';
    if (open) {
      text += open;
      target = targetRule(parseSheet(file || '', text, 0), edit.selector, target.ord, target.line);
    }
    var hit = declarationIn(text, target, edit.prop);
    if (hit) {
      var important = hit.important || asked ? ' !important' : '';
      return text.slice(0, hit.start) + declaration + important + text.slice(hit.end);
    }
    var body = text.slice(target.bodyStart, target.bodyEnd);
    var trimmed = body.replace(/\s*$/, '');
    var indentMatch = /\n([ \t]+)[^\n]*$/.exec(trimmed);
    var indent = indentMatch ? indentMatch[1] : '  ';
    var tailWs = /\s*$/.exec(body)[0];
    var insertAt = target.bodyStart + body.length - tailWs.length;
    var needsSemi = /\S/.test(trimmed) && !/;$/.test(trimmed);
    return text.slice(0, insertAt) + (needsSemi ? ';' : '') + '\n' + indent + declaration + (asked ? ' !important' : '') + ';' + text.slice(insertAt);
  }

  // ---------------------------------------------------------------- escopo para shadow root

  var FORCE_NAMES = ['hover', 'active', 'focus', 'focus-visible', 'focus-within'];
  var FORCE_HINT = /:(hover|active|focus)/i;
  var FORCED = /:is\(:([a-z-]+), \[data-layers-force~="[a-z-]+"\]\)/gi;
  var LEGACY_PSEUDO_ELEMENT = /^(before|after|first-line|first-letter)$/; // one-colon syntax

  // ':hover' -> ':is(:hover, [data-layers-force~="hover"])'; null when the part takes no mark.
  function forceArg(part) {
    if (part.type !== 'PseudoClassSelector' || part.children) return null;
    var name = String(part.name).toLowerCase();
    return FORCE_NAMES.indexOf(name) < 0 ? null : ':is(:' + part.name + ', [data-layers-force~="' + name + '"])';
  }

  function unforce(selector) { return selector.replace(FORCED, ':$1'); }

  // Forced states -> the names marked on the element and on its ancestors, as a browser would match them.
  var FORCE_SETS = {
    hover: { self: ['hover'], up: ['hover'] },
    focus: { self: ['focus', 'focus-visible', 'focus-within'], up: ['focus-within'] },
    active: { self: ['hover', 'active'], up: ['hover', 'active'] }
  };
  function forceMarks(states) {
    var pick = function (side) {
      return FORCE_NAMES.filter(function (name) { return states.some(function (s) { return FORCE_SETS[s][side].indexOf(name) >= 0; }); });
    };
    return { self: pick('self'), up: pick('up') };
  }

  function isPseudoElement(part) {
    return part.type === 'PseudoElementSelector' ||
      (part.type === 'PseudoClassSelector' && LEGACY_PSEUDO_ELEMENT.test(String(part.name).toLowerCase()));
  }

  // Rewrites one selector for the shadow root from its AST parts; null when nothing changes.
  // Shared by the displayed CSS (scopeAst) and parseSheet's match. soloRoot: the loader created no
  // wrapper, so 'body > X' is X itself as the root. force: state pseudo-classes also take the mark.
  function scopeSelector(parts, text, cls, soloRoot, force) {
    var out = [], changed = false, first = true, mark = false, start = 0;
    var isType = function (i, name) { return !!parts[i] && parts[i].type === 'TypeSelector' && parts[i].name === name; };
    var isComb = function (i) { return !!parts[i] && parts[i].type === 'Combinator'; };
    var isRootAt = function (i) { return !!parts[i] && parts[i].type === 'PseudoClassSelector' && String(parts[i].name).toLowerCase() === 'root' && !parts[i].children; };
    if (soloRoot) {
      var b = (isType(0, 'html') || isRootAt(0)) && isComb(1) && isType(2, 'body') ? 2 : 0;
      if (isType(b, 'body') && isComb(b + 1) && parts[b + 1].name === '>') { start = b + 2; mark = changed = true; first = false; }
    }
    // S2.22c: :root/html seguidos de atributo, classe ou pseudo no mesmo composto casam o host: :host([attr]) (":host[attr]" nunca casa)
    var hostTail = function (i) {
      var j = i + 1;
      while (j < parts.length && parts[j].loc && /^(AttributeSelector|ClassSelector|PseudoClassSelector)$/.test(parts[j].type)) j++;
      // :has() dentro de :host() olha os filhos do host (nao existem no shadow): o composto com :has fica como estava
      for (var h = i + 1; h < j; h++) if (parts[h].type === 'PseudoClassSelector' && String(parts[h].name).toLowerCase() === 'has') return i + 1;
      return j;
    };
    var canForce = force; // off after a pseudo-element, until the next combinator
    for (var pi = start; pi < parts.length; pi++) { var part = parts[pi];
      // the root class goes into compound X, before any pseudo
      if (mark && /^(Combinator|PseudoClassSelector|PseudoElementSelector)$/.test(part.type)) { out.push('.' + cls); mark = false; }
      var isRoot = isRootAt(pi);
      var isHtml = part.type === 'TypeSelector' && part.name === 'html';
      if (isRoot || isHtml) {
        var end = hostTail(pi);
        if (end > pi + 1) { out.push(':host(' + dropRootNames(parts.slice(pi + 1, end), text, canForce) + ')'); changed = true; first = false; pi = end - 1; continue; }
      }
      if (isRoot) {
        out.push(':host'); changed = true; first = false; continue;
      }
      if (part.type === 'TypeSelector' && (part.name === 'html' || part.name === 'body')) {
        out.push('.' + cls); changed = true; first = false; continue;
      }
      // o combinador descendente tem name ' ': emitir ' ' + name + ' ' daria tres espacos
      if (part.type === 'Combinator') { out.push(/\S/.test(part.name) ? ' ' + part.name + ' ' : ' '); first = false; canForce = force; continue; }
      var marks = canForce;
      if (isPseudoElement(part)) canForce = false;
      var forced = marks && forceArg(part);
      if (forced) { out.push(forced); changed = true; first = false; continue; }
      if (!part.loc) { out.push(cst().generate(part)); first = false; continue; }
      var raw = text.slice(part.loc.start.offset, part.loc.end.offset);
      var scoped = scopeArgs(part, text, cls, soloRoot, marks);
      if (scoped !== raw) { out.push(scoped); changed = true; first = false; continue; }
      // :where keeps the zero specificity of the author's '*'
      if (first && raw === '*') { out.push(':where(.' + cls + ', .' + cls + ' *)'); changed = true; first = false; continue; }
      out.push(raw); first = false;
    }
    if (mark) out.push('.' + cls);
    return changed ? out.join('') : null;
  }

  // Inside :host() the subject already is the root: 'html'/':root' leave the argument compounds.
  function dropRootName(part, text, force) {
    return (force && forceArg(part)) || rewriteArgs(part, text, function (sel) {
      var nodes = sel.children.toArray();
      if (nodes.some(function (n) { return n.type === 'Combinator'; })) return null;
      var kept = nodes.filter(function (n) {
        if (n.type === 'TypeSelector') return n.name !== 'html';
        return !(n.type === 'PseudoClassSelector' && String(n.name).toLowerCase() === 'root');
      });
      return dropRootNames(kept, text, force) || '*';
    });
  }

  // The parts of one compound through dropRootName; nothing after a pseudo-element takes the mark.
  function dropRootNames(parts, text, force) {
    return parts.map(function (p) {
      var out = dropRootName(p, text, force);
      if (isPseudoElement(p)) force = false;
      return out;
    }).join('');
  }

  // Applies scopeSelector to the selector arguments of :is, :not, :has, :nth-child(of) and the like.
  function scopeArgs(part, text, cls, soloRoot, force) {
    return rewriteArgs(part, text, function (sel) { return scopeSelector(sel.children.toArray(), text, cls, soloRoot, force); });
  }

  // The part's source text with each selector argument replaced by rewrite(sel), unless null.
  function rewriteArgs(part, text, rewrite) {
    var inner = [];
    var collect = function (node) {
      if (!node) return;
      if (node.type === 'Selector') inner.push(node);
      else if (node.type === 'SelectorList') node.children.forEach(collect);
      else if (node.type === 'Nth') collect(node.selector);
    };
    if (part.children) part.children.forEach(collect);
    var base = part.loc.start.offset;
    var raw = text.slice(base, part.loc.end.offset);
    for (var i = inner.length - 1; i >= 0; i--) {
      var s = rewrite(inner[i]);
      if (s !== null) raw = raw.slice(0, inner[i].loc.start.offset - base) + s + raw.slice(inner[i].loc.end.offset - base);
    }
    return raw;
  }

  // Reescreve seletores no AST, nao no texto. As quatro substituicoes por regex que isto
  // substitui acertavam ':root' dentro de string, 'html' dentro de seletor de atributo e
  // 'body' dentro de comentario. @font-face sai daqui: dentro de shadow root nao carrega
  // fonte, entao volta separado para o chamador reinjetar no documento.
  function scopeAst(text, rootClass, opts) {
    var cls = rootClass || '__layers-root';
    var ast;
    try { ast = parse(text); } catch (e) { return { css: text, faces: [] }; }

    var faces = [];
    var edits = [];

    cst().walk(ast, {
      visit: 'Atrule',
      enter: function (node) {
        if (String(node.name).toLowerCase() !== 'font-face' || !node.loc) return;
        faces.push(text.slice(node.loc.start.offset, node.loc.end.offset));
        edits.push({ start: node.loc.start.offset, end: node.loc.end.offset, text: '', drop: true });
      }
    });

    var dropped = faces.length ? edits.slice() : [];
    var inDropped = function (off) {
      for (var i = 0; i < dropped.length; i++) if (off >= dropped[i].start && off < dropped[i].end) return true;
      return false;
    };

    var covered = 0; // selectors inside an outer one are rewritten by it
    cst().walk(ast, {
      visit: 'Selector',
      enter: function (sel) {
        if (!sel.loc || sel.loc.start.offset < covered || inDropped(sel.loc.start.offset)) return;
        covered = sel.loc.end.offset;
        var scoped = scopeSelector(sel.children.toArray(), text, cls, !!(opts && opts.soloRoot), true);
        if (scoped !== null) edits.push({ start: sel.loc.start.offset, end: sel.loc.end.offset, text: scoped });
      }
    });

    // aplica de tras para frente para os offsets seguirem validos; edicao contida numa ja
    // aplicada (seletor dentro de @font-face removido) nao existe, mas a guarda fica
    edits.sort(function (a, b) { return b.start - a.start; });
    var css = text, last = Infinity;
    edits.forEach(function (e) {
      if (e.end > last) return;
      css = css.slice(0, e.start) + e.text + css.slice(e.end);
      last = e.start;
    });
    return { css: css, faces: faces };
  }

  // ---------------------------------------------------------------- heuristicas

  // Folha de utilitarios (Tailwind e afins): editar a regra de uma classe utilitaria muda todo
  // o projeto, entao o loader marca e desabilita Aplicar com motivo, em vez de fingir que deu.
  function isUtilitySheet(text) {
    // @tailwind so aparece no fonte de uma folha gerada por framework, entao basta por si.
    // '@layer utilities' NAO basta: uma folha autoral pode declarar a camada com duas regras,
    // e marcar o projeto por causa disso desabilitaria Aplicar sem motivo.
    if (/@tailwind\b/.test(text)) return true;
    var rules = parseSheet('', text, 0);
    if (rules.length < 800) return false;
    var single = 0;
    for (var i = 0; i < rules.length; i++) if (/^\.[^\s,>+~]+$/.test(rules[i].selector)) single++;
    return single > 800;
  }

  // ---------------------------------------------------------------- manifesto derivado

  // Regex sobre HTML por necessidade, nao atalho: sem jsdom no projeto (Vitest roda ambiente
  // node, sem DOMParser), e um Document ja parseado violaria o "sem DOM" deste modulo. Porta a
  // heuristica de tools/layers-derive.js — nao o fallback cego de styles (ate 8 .css
  // arbitrarios): seguro num diagnostico CLI que so imprime, perigoso gravado como manifesto
  // autoritativo.
  var stripHtml = function (html) {
    return html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '');
  };

  function matchLinks(text) {
    var re = /<link[^>]+rel=["']?stylesheet["']?[^>]*>/gi;
    var hrefRe = /href=["']([^"']+)["']/i;
    var out = [], m;
    while ((m = re.exec(text))) {
      var hm = hrefRe.exec(m[0]);
      if (hm) out.push(hm[1]);
    }
    return out;
  }

  function describeHtml(path, text) {
    var noComment = text.replace(/<!--[\s\S]*?-->/g, '');
    var bodyM = /<body[^>]*>([\s\S]*)<\/body>/i.exec(text);
    var body = stripHtml(bodyM ? bodyM[1] : text);
    var tags = body.match(/<([a-z][a-z0-9-]*)\b/gi) || [];
    var links = matchLinks(noComment);
    var inlineStyle = /<style[\s\S]*?<\/style>/i.test(noComment);
    var shell = tags.length <= 3 && /<div[^>]+id=["']?(app|root|main)["']?[^>]*>\s*<\/div>/i.test(body);
    return { path: path, elementos: tags.length, links: links, inlineStyle: inlineStyle, shell: shell };
  }

  function dirnamePosix(p) {
    var i = p.lastIndexOf('/');
    return i < 0 ? '' : p.slice(0, i);
  }

  // Resolve 'href' relativo a 'dir', ambos ja caminhos relativos a raiz do projeto. null se
  // '..' tentar sair da raiz — esse caminho nunca existira na lista de arquivos coletada.
  function resolvePosix(dir, rel) {
    // href absoluto ('/css/app.css') nao e relativo ao mock — path.resolve(dir, '/x') do node
    // (a fonte portada) ignora 'dir' e resolve a partir da raiz do disco, que nunca bate com um
    // caminho de projeto; aqui e mais simples e mais seguro so recusar
    if (rel.charAt(0) === '/') return null;
    var stack = dir ? dir.split('/') : [];
    var parts = rel.split('/');
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (seg === '' || seg === '.') continue;
      if (seg === '..') { if (!stack.length) return null; stack.pop(); }
      else stack.push(seg);
    }
    return stack.join('/');
  }

  // files: [{ path, kind: 'html'|'css', text }], caminhos POSIX relativos a raiz da pasta.
  // Nao existe fs aqui: "o css existe" vira checagem contra a propria lista recebida.
  function deriveManifest(files) {
    var list = files || [];
    var htmlCands = [], cssSet = {};
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      var p = safePath(f.path);
      if (!p) continue;
      if (f.kind === 'html') htmlCands.push(describeHtml(p, f.text || ''));
      else if (f.kind === 'css') cssSet[p] = true;
    }

    var cands = [];
    for (i = 0; i < htmlCands.length; i++) if (htmlCands[i].elementos > 0 || htmlCands[i].shell) cands.push(htmlCands[i]);
    cands.sort(function (a, b) { return (b.elementos - a.elementos) || (a.path.length - b.path.length); });
    var best = cands[0] || null;
    if (!best) return { classification: 'nenhum HTML com corpo', base: '', mock: null, styles: [] };

    var dir = dirnamePosix(best.path);
    // 'base' existe pro caso Axai: a interface mora numa subpasta e os hrefs do HTML sao
    // relativos a ela. 'layers' e a raiz do projeto contam como "sem base" — mock guarda o
    // caminho completo dos dois jeitos.
    var base = (dir === '' || dir === 'layers') ? '' : dir;
    var mock = base ? best.path.slice(base.length + 1) : best.path;

    var styles = [], seen = {};
    for (i = 0; i < best.links.length; i++) {
      var href = best.links[i];
      if (/^(https?:)?\/\//i.test(href) || /^data:/i.test(href)) continue;
      href = href.split('?')[0];
      var resolved = resolvePosix(dir, href);
      if (!resolved || !cssSet[resolved]) continue;
      var rel = !base ? resolved : (resolved.indexOf(base + '/') === 0 ? resolved.slice(base.length + 1) : null);
      if (rel === null || seen[rel]) continue;
      seen[rel] = true;
      styles.push(rel);
    }

    var classification = best.shell ? 'shell de app (precisa de snapshot)'
      : (best.inlineStyle && !styles.length) ? 'HTML único com <style> inline'
      : 'HTML estático';

    return { classification: classification, base: base, mock: mock, styles: styles };
  }

  // Decisao pura de quando tentar auto-criar layers.json: so ausencia real (NotFoundError) numa
  // pasta local gravavel. Fixture HTTP/.zip/GitHub lancam Error generico (read-only, nunca
  // devem escrever); TypeMismatchError/NotAllowedError sao outras causas que nao "ausente".
  function shouldAutoCreate(err, hasDir) {
    return !!(hasDir && err && err.name === 'NotFoundError');
  }

  // Origem TS/JS: o trecho e so referencia; o ajuste fica registrado e o patch e manual.
  function isManualSource(file) {
    return typeof file === 'string' && /\.[cm]?[jt]sx?$/i.test(file);
  }

  // S2.20: um data-src escrito a mao ("arquivo|seletor|linha") so vale enquanto a folha carregada
  // ainda mostra o seletor naquela linha. 'external' = arquivo fora das folhas (patch manual, ex. .ts).
  function checkOrigin(src, files, classes, id) {
    var m = /^([^|]*)\|([\s\S]*)\|(\d+)$/.exec(src || '');
    if (!m) return 'ok';
    var text = files[m[1]];
    if (typeof text !== 'string') return 'external';
    if (/^tpl:/.test(m[2])) return 'ok';
    var lines = text.split(/\r?\n/), at = Number(m[3]) - 1, prelude = '', i;
    if (at < 0 || at >= lines.length) return 'stale';
    // prelude = da linha ate o primeiro '{': uma lista de seletores comeca antes do seletor do no
    for (i = at; i < lines.length; i++) { prelude += lines[i] + '\n'; if (lines[i].indexOf('{') >= 0) break; }
    var has = function (tok) {
      var k = -1, c;
      while ((k = prelude.indexOf(tok, k + 1)) >= 0) { c = prelude.charAt(k + tok.length); if (!c || !/[A-Za-z0-9_-]/.test(c)) return true; }
      return false;
    };
    if (has(m[2])) return 'ok';
    for (i = 0; i < (classes || []).length; i++) if (has('.' + classes[i])) return 'ok';
    return id && has('#' + id) ? 'ok' : 'stale';
  }

  // Paths cujo mtime mudou ou sumiu desde o snapshot; path ausente de current = indeterminado.
  function staleFiles(seen, current) {
    return Object.keys(seen).filter(function (p) {
      const c = current[p];
      // 'missing' ja visto (e ignorado) nao volta a acusar; reaparecer com outro valor acusa
      return (c === 'missing' && seen[p] !== 'missing') || (typeof c === 'number' && c !== seen[p]);
    });
  }

  // Depois de "Ignorar": aceita os mtimes atuais e mantem vigiados os arquivos ausentes (marcados
  // 'missing'), para que um salvamento atomico (apaga + renomeia) volte a ser notado.
  // `seen` = o watch como estava quando `current` foi lido: um path que uma gravacao propria moveu
  // desde entao (watch[p] !== seen[p]) nao volta ao valor antigo e acusaria um banner falso.
  function dismissWatch(watch, current, seen) {
    const out = Object.assign({}, watch);
    Object.keys(current || {}).forEach(function (p) {
      if (seen && watch[p] !== seen[p]) return;
      if (typeof current[p] === 'number' || current[p] === 'missing') out[p] = current[p];
    });
    return out;
  }

  // S2.22e: acao `attr` de `interactions`. Normaliza {selector, name, value, off}; so `data-*` e
  // `aria-*` (nunca `on*`, `style`, `class`, `href`). `value`/`off` aceitam string, numero ou boolean
  // (ate 200 caracteres); sem `off`, desligar remove o atributo. Entrada invalida devolve null.
  var ATTR_NAME_RE = /^(?:data|aria)-[a-z0-9_.:-]+$/;
  function attrText(v) {
    if ((typeof v === 'number' && isFinite(v)) || typeof v === 'boolean') v = String(v);
    return typeof v === 'string' && v.length <= 200 ? v : null;
  }
  function attrAction(a) {
    if (!a || typeof a !== 'object' || typeof a.selector !== 'string' || !a.selector) return null;
    var name = typeof a.name === 'string' ? a.name.toLowerCase() : '';
    var value = attrText(a.value);
    var off = a.off === undefined ? null : attrText(a.off);
    if (!ATTR_NAME_RE.test(name) || value === null || (a.off !== undefined && off === null)) return null;
    return { selector: a.selector, name: name, value: value, off: off };
  }
  function attrIsOn(el, at) { return el.getAttribute(at.name) === at.value; }
  function attrToggle(el, at) {
    if (attrIsOn(el, at)) { if (at.off === null) el.removeAttribute(at.name); else el.setAttribute(at.name, at.off); }
    else el.setAttribute(at.name, at.value);
  }

  // S2.12: seletores de `interactions` que nao casam nada no mock. `count(sel)` devolve quantos
  // elementos o seletor acha; um seletor invalido (lanca) conta como sem alvo. O rotulo e
  // "Item" para a superficie (`show`) ou "Item > Chip" para a acao de um chip.
  function deadInteractions(items, count) {
    var out = [];
    var dead = function (sel) { try { return !count(sel); } catch (e) { return true; } };
    (Array.isArray(items) ? items : []).forEach(function (it) {
      if (!it || typeof it !== 'object' || it.sep !== undefined) return;
      var label = it.label || it.key || '';
      if (it.show && dead(it.show)) out.push({ label: label, sel: it.show });
      (Array.isArray(it.groups) ? it.groups : []).forEach(function (g) {
        (Array.isArray(g && g.items) ? g.items : []).forEach(function (a) {
          if (!a) return;
          var name = label + ' › ' + (a.label || '');
          ['on', 'toggle', 'show', 'hide', 'click'].forEach(function (k) {
            if (typeof a[k] === 'string' && a[k] && dead(a[k])) out.push({ label: name, sel: a[k] });
          });
          var cls = typeof a.class === 'string' ? a.class : a.class && a.class.selector;
          if (cls && dead(cls)) out.push({ label: name, sel: cls });
          var at = attrAction(a.attr);
          if (at && dead(at.selector)) out.push({ label: name, sel: at.selector });
        });
      });
    });
    return out;
  }

  // Paths cujo mtime atual difere do que a aprovacao deixou (`written`): alguem mexeu no arquivo
  // fora do LAYERS depois dela. Path sem registro ou ausente de `current` nao conta.
  function movedSince(written, current) {
    return Object.keys(written || {}).filter(function (p) {
      return typeof current[p] === 'number' && current[p] !== written[p];
    });
  }

  // Caixa do banner de "arquivos mudaram": entre a coluna esquerda e o painel direito, centrada na
  // janela quando cabe, nunca menor que 240px. Devolve { left, width } em px.
  function staleBannerBox(vw, colPx, rightPx) {
    const lo = colPx + 12, hi = vw - rightPx - 12;
    const width = Math.max(240, Math.min(520, hi - lo, vw - 32));
    const center = Math.min(hi - width / 2, Math.max(vw / 2, lo + width / 2));
    return { left: Math.max(8, Math.round(center - width / 2)), width: width };
  }

  // S2.21: arquivos TS/JS citados em data-src ("arquivo|seletor|linha") ou em root.src. O arquivo
  // fica no espaco de caminhos das folhas (raiz da pasta, base ja aplicada): nao junte base de novo.
  // Fora `known` (mock, layers.json, folhas, dcFile) e entradas tpl:; unicos, no maximo `cap`.
  // S2.22d: `extra` = caminhos ja expandidos de layers.json › watch; entram depois dos citados, com as mesmas regras e o mesmo teto.
  function citedSources(srcs, known, cap, extra) {
    var max = cap || 50, skip = {}, seen = {}, out = [];
    (known || []).forEach(function (p) { skip[p] = true; });
    var add = function (file) {
      if (out.length >= max || !isManualSource(file) || skip[file] || seen[file]) return;
      seen[file] = true; out.push(file);
    };
    (Array.isArray(srcs) ? srcs : []).forEach(function (s) {
      if (typeof s !== 'string') return;
      var m = /^([^|]*)\|([\s\S]*)\|\d+$/.exec(s);
      if (!m || /^tpl:/.test(m[2])) return;
      add(m[1]);
    });
    (Array.isArray(extra) ? extra : []).forEach(add);
    return out;
  }

  // S2.22d: layers.json › watch = globs de fontes TS/JS (relativos a raiz da pasta, `*` nao cruza `/`, `**` cruza, `?` um caractere).
  // Entrada que nao e string, vazia, com `\`, `/` inicial ou segmento `..` sai; no maximo 20.
  function watchGlobs(man) {
    var list = man && Array.isArray(man.watch) ? man.watch : [], out = [];
    list.forEach(function (g) {
      if (out.length >= 20 || typeof g !== 'string' || !g || g.length > 200 || /\\/.test(g) || g.charAt(0) === '/' || g.split('/').indexOf('..') >= 0) return;
      // cada corrida de `*` ou `?` conta como um curinga: mais de 8 faz o backtracking do regex crescer rapido
      if ((g.replace(/\*+/g, '*').match(/[*?]/g) || []).length > 8) return;
      out.push(g);
    });
    return out;
  }

  function globToRe(g) {
    var re = '', i = 0;
    while (i < g.length) {
      var c = g.charAt(i);
      if (c === '*') {
        var j = i; while (g.charAt(j) === '*') j++;
        // `**` so e recursivo como segmento inteiro (src/**/x, src/**); em outro lugar e um `*` (nao cruza `/`, como globDirMayMatch assume)
        var whole = j - i === 2 && (i === 0 || g.charAt(i - 1) === '/') && (j === g.length || g.charAt(j) === '/');
        if (whole) { if (j === g.length) { re += '.*'; i = j; } else { re += '(?:.*/)?'; i = j + 1; } }
        else { re += '[^/]*'; i = j; }
      } else if (c === '?') { re += '[^/]'; i++; }
      else { re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&'); i++; }
    }
    return new RegExp('^' + re + '$');
  }

  // S2.22d: glob compilado uma vez (a varredura chama match/dirMayMatch por entrada). match(path): casa o arquivo;
  // dirMayMatch(dirPath): o glob pode casar algum arquivo dentro de dirPath (ou abaixo), usado para podar a varredura.
  function compileGlob(glob) {
    var g = String(glob), gs = g.split('/'), full = globToRe(g);
    var segRe = gs.map(function (seg) { return seg === '**' ? null : globToRe(seg); });
    return {
      match: function (path) { return typeof path === 'string' && full.test(path); },
      dirMayMatch: function (dirPath) {
        if (!dirPath) return true;
        var ds = String(dirPath).split('/');
        for (var i = 0; i < ds.length; i++) {
          if (gs[i] === '**') return true;
          if (i >= gs.length - 1 || !segRe[i].test(ds[i])) return false;
        }
        return true;
      }
    };
  }

  function globMatch(glob, path) {
    return typeof glob === 'string' && compileGlob(glob).match(path);
  }

  function globDirMayMatch(glob, dirPath) {
    return compileGlob(glob).dirMayMatch(dirPath);
  }

  // S2.21: fontes cujo mtime e maior que o do mock: a UI mostrada e mais velha que o codigo que a gera.
  // `ack` (S2.21b) = {path: mtime} ja reconhecido na sessao (x ou Reanalisar): so volta a acusar se a
  // fonte for editada de novo.
  function layoutDrift(mockMtime, srcMtimes, ack) {
    if (typeof mockMtime !== 'number') return [];
    return Object.keys(srcMtimes || {}).filter(function (p) {
      return typeof srcMtimes[p] === 'number' && srcMtimes[p] > mockMtime && !(ack && ack[p] === srcMtimes[p]);
    });
  }

  // S2.21: 'layout' quando algum arquivo mudado e estrutural (mock, layers.json, fonte citada);
  // 'style' quando so mudou folha CSS (o Recarregar comum basta).
  function staleKind(list, structural) {
    var set = {};
    (structural || []).forEach(function (p) { set[p] = true; });
    return (list || []).some(function (p) { return set[p]; }) ? 'layout' : 'style';
  }

  // S2.22b: estados do mock declarados em layers.json (states:[{name, mock}]); entrada invalida sai, nome repetido fica com o primeiro.
  function projectStates(man) {
    var seen = Object.create(null), out = [];
    var list = man && Array.isArray(man.states) ? man.states : [];
    list.forEach(function (s) {
      if (!s || typeof s.name !== 'string' || !s.name || typeof s.mock !== 'string' || !s.mock || seen[s.name]) return;
      seen[s.name] = true; out.push({ name: s.name, mock: s.mock });
    });
    return out;
  }

  // S2.22b: estado pedido, senao o primeiro; sem estados, null (o loader usa "mock").
  function pickState(states, wanted) {
    var list = states || [];
    for (var i = 0; i < list.length; i++) if (list[i].name === wanted) return list[i];
    return list.length ? list[0] : null;
  }

  // S9.1a: layouts declarados em layers.json (layouts:[{id, name, mock, states}]); sem nenhum valido, `main` implicito da raiz.
  var LAYOUT_ID = /^[A-Za-z0-9_-]{1,40}$/;

  function projectLayouts(man) {
    var seen = Object.create(null), out = [];
    var list = man && Array.isArray(man.layouts) ? man.layouts : [];
    list.forEach(function (l) {
      if (!l || typeof l.id !== 'string' || !LAYOUT_ID.test(l.id) || seen[l.id.toLowerCase()] || typeof l.mock !== 'string' || !l.mock) return;
      seen[l.id.toLowerCase()] = true; // case-insensitive: ids name backup folders, which collide on case-insensitive disks
      out.push({ id: l.id, name: typeof l.name === 'string' && l.name ? l.name : l.id, mock: l.mock, states: projectStates(l) });
    });
    if (out.length) return out;
    return [{ id: 'main', name: (man && man.name) || 'main', mock: man && typeof man.mock === 'string' ? man.mock : null, states: projectStates(man) }];
  }

  // S9.1a: layout pedido, senao o primeiro; lista vazia, null.
  function pickLayout(list, wanted) {
    var l = Array.isArray(list) ? list : [];
    for (var i = 0; i < l.length; i++) if (l[i] && l[i].id === wanted) return l[i];
    return l.length ? l[0] : null;
  }

  // S9.1a: `main` (ou id vazio) mantem a chave de hoje; outros layouts ganham o sufixo `|id`.
  function layoutPendingKey(base, id) {
    if (base === null || base === undefined) return null;
    return !id || id === 'main' ? base : base + '|' + id;
  }

  function stateMapKey(base, id) {
    var b = base || '-';
    return !id || id === 'main' ? b : b + '|' + id;
  }

  // S9.1a: [{item, index}] com o indice ORIGINAL; sem `layout` vale para todos, string so para o layout dele.
  function interactionsFor(list, layoutId) {
    var out = [];
    if (!Array.isArray(list)) return out;
    list.forEach(function (it, index) {
      if (!it || typeof it !== 'object') return;
      if (it.layout !== undefined && (typeof it.layout !== 'string' || it.layout !== layoutId)) return;
      out.push({ item: it, index: index });
    });
    return out;
  }

  // S9.1a: junta os pedidos de todos os layouts na ordem de `order`, com `activeReqs` no lugar do ativo; devolve copia.
  function mergeLayoutRequests(order, activeId, activeReqs, othersById) {
    var ids = Array.isArray(order) ? order.filter(function (id, i) { return order.indexOf(id) === i; }) : [], others = othersById && typeof othersById === 'object' ? othersById : Object.create(null);
    var extra = Object.keys(others);
    if (typeof activeId === 'string' && extra.indexOf(activeId) < 0) extra.push(activeId);
    extra.filter(function (k) { return ids.indexOf(k) < 0; }).sort().forEach(function (k) { ids.push(k); });
    var out = [];
    ids.forEach(function (id) {
      var reqs = id === activeId ? activeReqs : others[id];
      if (!Array.isArray(reqs)) return;
      reqs.forEach(function (r) {
        if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.id !== 'string') return;
        var c = Object.assign({}, r);
        if (Array.isArray(r.texts)) c.texts = r.texts.slice();
        out.push(c);
      });
    });
    return out;
  }

  // S2.22a: true se a origem do bloco do snapshot (URL ou id Vite) termina numa folha de sheetPaths.
  function snapshotOriginCovered(origin, sheetPaths) {
    if (!origin) return false;
    var p = String(origin).replace(/\\/g, '/');
    try { p = new URL(p).pathname; } catch (e) { /* nao e URL: usa cru */ }
    p = p.replace(/[?#].*$/, '');
    try { p = decodeURIComponent(p); } catch (e) { /* mantem cru */ }
    return (sheetPaths || []).some(function (s) {
      return p === s || p.slice(-(s.length + 1)) === '/' + s;
    });
  }

  // S2.22c: atributos do <html> do snapshot que podem ir ao host do shadow root. Allowlist: data-* (menos os do proprio
  // Layers), lang, dir e class (so [\w\s-]); do style so declaracoes de variavel (--x: valor). S2.22f: valor por allowlist
  // (ver safeVarValue); nome data-* so [a-z0-9_.-].
  var VAR_FUNCS = {};
  ('var calc min max clamp abs sign round mod rem hypot sin cos tan rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix light-dark env ' +
    'linear-gradient radial-gradient conic-gradient cubic-bezier steps repeat minmax fit-content translate translatex translatey translate3d rotate rotatex rotatey rotatez ' +
    'scale scalex scaley scale3d skew skewx skewy blur brightness contrast drop-shadow grayscale hue-rotate invert opacity saturate sepia').split(' ')
    .forEach(function (f) { VAR_FUNCS[f] = true; });
  // tamanho limitado: o scan de funcoes abaixo e quadratico numa corrida longa de letras sem `(`
  function safeVarValue(val) {
    if (val.length > 2000 || !/^[#\w\s.,%()+\-*\/"']+$/.test(val) || /\/\*|\*\//.test(val)) return false;
    if ((val.match(/"/g) || []).length % 2 || (val.match(/'/g) || []).length % 2) return false;
    var fns = val.match(/[a-z][a-z0-9-]*\(/gi) || [];
    return fns.every(function (f) { return Object.prototype.hasOwnProperty.call(VAR_FUNCS, f.slice(0, -1).toLowerCase()); });
  }
  function hostAttrsFromHtml(attrs) {
    var out = { attrs: [], vars: [] };
    (attrs || []).forEach(function (a) {
      var n = String(a.name).toLowerCase(), v = String(a.value);
      if (n === 'style') {
        v.split(';').forEach(function (d) {
          var k = d.indexOf(':'); if (k < 0) return;
          var name = d.slice(0, k).trim(), val = d.slice(k + 1).trim();
          if (!/^--[\w-]+$/.test(name) || !val || !safeVarValue(val)) return;
          out.vars.push({ name: name, value: val });
        });
        return;
      }
      if (n === 'class') { if (/^[\w\s-]+$/.test(v) && v.trim()) out.attrs.push({ name: n, value: v }); return; }
      if (n === 'lang' || n === 'dir' || (/^data-[a-z0-9_.-]+$/.test(n) && n !== 'data-src' && n !== 'data-name' && !/^data-layers-/.test(n))) out.attrs.push({ name: n, value: v });
    });
    return out;
  }

  // S2.22f: comentario `<!-- snapshot LAYERS · <url> · <data> · viewport WxH -->` nos primeiros 4000 caracteres; a captura vai ate o `-->`.
  // O marcador tem de COMECAR nos primeiros 4000 caracteres; o `-->` e procurado sem janela (URL de captura longa nao desfaz o snapshot).
  function snapshotCapture(html) {
    var m = typeof html === 'string' ? /<!--\s*snapshot LAYERS\s*(?:·\s*)?/.exec(html.slice(0, 4000)) : null;
    if (!m) return { snapshot: false, capture: '' };
    var from = m.index + m[0].length, end = html.indexOf('-->', from);
    return { snapshot: true, capture: end < 0 ? '' : html.slice(from, end).trim() };
  }

  // S2.22a: snapshot antigo (blob unico, nenhum bloco com origem) com regras reais pode mascarar as folhas: devolve todas.
  function maskedSheets(snapMock, blocks, sheetPaths) {
    if (!snapMock || !blocks || !blocks.length) return [];
    if (blocks.some(function (b) { return b.origin; })) return [];
    var hasRules = blocks.some(function (b) { return String(b.text || '').replace(/\/\*[\s\S]*?\*\//g, '').trim(); });
    return hasRules ? (sheetPaths || []).slice() : [];
  }

  // S2.22a: aviso de interacao morta entra antes dos avisos de URL remota; sem eles, vai ao fim.
  function placeDeadWarning(warn, text) {
    for (var i = 0; i < warn.length; i++) {
      if (/^(URL remota removida|url\(\) remota neutralizada)/.test(warn[i])) { warn.splice(i, 0, text); return; }
    }
    warn.push(text);
  }

  // S2.21: destino do backup do layout anterior; o mock aninhado vira so o basename.
  // S9.1a: com `layoutId` (mock de outro layout) o arquivo vai para layouts/<id>/, pois dois layouts podem ter mocks de mesmo basename.
  function layoutBackupPaths(stamp, mockPath, layoutId) {
    var dir = '.design-history/layout-' + stamp, name = String(mockPath).replace(/^.*\//, '');
    return { dir: dir, manifest: dir + '/layers.json', mock: dir + '/' + (layoutId ? 'layouts/' + layoutId + '/' : '') + name };
  }

  // Culling de planos no palco 3D: replica a transformacao do mundo de scene() (translate3d(-f),
  // rotateY, rotateX, scale 2D, translate, perspectiva) e devolve um teste por plano. true = os 4
  // cantos caem do mesmo lado fora do palco ampliado por `margin`; canto atras do olho nunca corta.
  // `zs` (default 1) escala z separadamente de x/y (`S`): o mundo do overview e scale(zoom) scale3d(fit), logo S = fit * zoom e zs = fit.
  function viewCuller(v) {
    var a = v.yaw * Math.PI / 180, b = v.tilt * Math.PI / 180;
    var ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    var hw = v.stageW / 2 + v.margin, hh = v.stageH / 2 + v.margin;
    var ox = -v.pageW / 2 - v.fx, oy = -v.pageH / 2 - v.fy, zs = v.zs == null ? 1 : v.zs; // perspective sees zs * z
    return function (x, y, w, h, z) {
      var z1 = z - v.fz, l = 0, r = 0, t = 0, d = 0;
      for (var i = 0; i < 4; i++) {
        var x1 = ox + x + (i & 1 ? w : 0), y1 = oy + y + (i & 2 ? h : 0);
        var x2 = x1 * ca + z1 * sa, z2 = -x1 * sa + z1 * ca;
        var y3 = y1 * cb - z2 * sb, z3 = y1 * sb + z2 * cb;
        var q = v.persp - z3 * zs;
        if (q <= 0) return false;
        var k = v.persp / q, sx = (v.S * x2 + v.tx) * k, sy = (v.S * y3 + v.ty) * k;
        if (sx < -hw) l++; else if (sx > hw) r++;
        if (sy < -hh) t++; else if (sy > hh) d++;
      }
      return l === 4 || r === 4 || t === 4 || d === 4;
    };
  }

  // S9.1c: overview camera of the Espalhar. The world is scale(zoom) scale3d(fit,fit,fit) (x/y scale fit * zoom, z only fit): zoom magnifies and
  // never moves the camera closer, so perspective sees fit * z whatever the zoom. Returns the largest fit for which the perspective-projected box of
  // the footprint (x +-foot/2, y +-pageH/2, z 0..zm) fits the stage with the same padding as the single page fit (1.18 * width + 80 * fit,
  // height + 200 * fit); tx/ty = pre-projection shifts that center it (tilt makes the vertical range asymmetric).
  // Eye-plane bound: frame()/pan move the pivot onto the active page (or anywhere on the footprint), so a corner can sit up to twice as far from it;
  // fit * z3 is capped at persp / 2 (w >= 0.5) for the worst pivot (x and y at the footprint edges, z at either end). The cap limits fit only, never zoom.
  function overviewFit(o) {
    var a = o.yaw * Math.PI / 180, b = o.tilt * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    var P = o.persp, cs = [], zWorst = 0, i, j;
    for (i = 0; i < 8; i++) {
      var x1 = (i & 1 ? 1 : -1) * o.foot / 2, y1 = (i & 2 ? 1 : -1) * o.pageH / 2, z1 = i & 4 ? o.zm : 0;
      var x2 = x1 * ca + z1 * sa, z2 = -x1 * sa + z1 * ca;
      cs.push([x2, y1 * cb - z2 * sb, y1 * sb + z2 * cb]);
      for (j = 0; j < 8; j++) { // corner relative to a pivot at the footprint x/y edge and z end
        var rx = x1 - (j & 1 ? 1 : -1) * o.foot / 2, ry = y1 - (j & 2 ? 1 : -1) * o.pageH / 2, rz = z1 - (j & 4 ? o.zm : 0);
        var zr = (-rx * sa + rz * ca) * cb + ry * sb;
        if (zr > zWorst) zWorst = zr;
      }
    }
    function ext(S, tx, ty) { // projected extents with the pivot at the footprint center; kx/ky = mean perspective factor at the extreme corners
      var lo = Infinity, hi = -Infinity, t = Infinity, d = -Infinity, klo = 1, khi = 1, kt = 1, kd = 1;
      for (var m = 0; m < 8; m++) {
        var c = cs[m], k = P / (P - S * c[2]), sx = (S * c[0] + tx) * k, sy = (S * c[1] + ty) * k;
        if (sx < lo) { lo = sx; klo = k; } if (sx > hi) { hi = sx; khi = k; }
        if (sy < t) { t = sy; kt = k; } if (sy > d) { d = sy; kd = k; }
      }
      return { lo: lo, hi: hi, t: t, d: d, w: hi - lo, h: d - t, kx: (klo + khi) / 2, ky: (kt + kd) / 2 };
    }
    var lo = 0, hi = zWorst > 0 ? Math.min(50, P / 2 / zWorst) : 50;
    for (i = 0; i < 50; i++) {
      var mid = (lo + hi) / 2, e = ext(mid, 0, 0);
      if (e.w * 1.18 + 80 * mid <= o.stageW && e.h + 200 * mid <= o.stageH) lo = mid; else hi = mid;
    }
    var fit = lo, tx = 0, ty = 0;
    if (fit > 0) for (i = 0; i < 4; i++) { var f = ext(fit, tx, ty); tx -= (f.hi + f.lo) / 2 / f.kx; ty -= (f.d + f.t) / 2 / f.ky; }
    return { fit: fit, tx: tx, ty: ty };
  }

  // S4.9: planos de mesmo translateZ (arredondado a 0,01) viram um grupo; grupos por z crescente, ids na ordem de entrada.
  function groupPlanesByZ(items) {
    var byZ = new Map();
    for (var i = 0; i < items.length; i++) {
      var z = Math.round(items[i].z * 100) / 100 + 0, g = byZ.get(z);
      if (!g) byZ.set(z, g = { z: z, ids: [] });
      g.ids.push(items[i].id);
    }
    return Array.from(byZ.values()).sort(function (a, b) { return a.z - b.z; });
  }

  // S3.5: z (in spacing units) of a plane in an exploded branch; depths past collapseAt share its plane.
  function branchZ(depth, rootDepth, collapseAt, spacing) {
    return (Math.min(depth, collapseAt == null ? Infinity : collapseAt) - rootDepth) * spacing;
  }

  // S3.5: true when id is root or one of its descendants (id prefix).
  function inBranchOf(id, root) {
    return id === root || id.indexOf(root + '.') === 0;
  }

  // S3.5: id of the ancestor of id at depth d (id prefix of d+1 segments); id itself when d is at or past its depth.
  function ancestorAt(id, d) {
    return id.split('.').slice(0, d + 1).join('.');
  }

  // S3.5: ids of the exploded branch (root + descendants), or null when no node has the root id; byId is unused (kept for the contract).
  function branchOf(nodes, byId, explodeFrom) {
    if (!explodeFrom) return null;
    var out = new Set(), found = false;
    for (var i = 0; i < nodes.length; i++) {
      var id = nodes[i].id;
      if (id === explodeFrom) found = true;
      if (inBranchOf(id, explodeFrom)) out.add(id);
    }
    return found ? out : null;
  }

  // S3.5: model of the stage context menu. layers[].count = nodes at depth d; inBranch (descendant rows) = those under the selection.
  function ctxMenuModel(o) {
    var nodes = o.nodes, selId = o.selId, sel = null, max = 0, i;
    for (i = 0; i < nodes.length; i++) {
      if (nodes[i].id === selId) sel = nodes[i];
      if (nodes[i].depth > max) max = nodes[i].depth;
    }
    if (!sel) return null;
    var total = [], inBranch = [], d;
    for (d = 0; d <= max; d++) { total.push(0); inBranch.push(0); }
    for (i = 0; i < nodes.length; i++) {
      total[nodes[i].depth]++;
      if (nodes[i].id !== selId && inBranchOf(nodes[i].id, selId)) inBranch[nodes[i].depth]++;
    }
    var layers = [];
    for (d = 0; d <= max; d++) {
      var kind = d < sel.depth ? 'ancestor' : d === sel.depth ? 'selected' : inBranch[d] ? 'descendant' : 'outside';
      var layer = { d: d, kind: kind, count: total[d] };
      if (kind === 'descendant') layer.inBranch = inBranch[d];
      layers.push(layer);
    }
    var from = o.explodeFrom, inside = !!from && inBranchOf(selId, from), items = [];
    if (o.flat && !inside) items.push({ id: 'explode', label: 'Explodir daqui', hint: 'só o ramo' });
    if (o.flat && inside && !(o.collapseAt != null && sel.depth >= o.collapseAt)) items.push({ id: 'collapse', label: 'Recolher até aqui', hint: 'L' + (sel.depth + 1) + '+ → L' + sel.depth });
    items.push({ id: 'request', label: 'Requisição', hint: '→ Ajustes' });
    return { header: { name: sel.name, depth: sel.depth }, layers: layers, items: items };
  }

  // Row window for the layer tree (S4.10). rows[i] = measured height of row i, or null/undefined for
  // rowH. Returns the slice [start, end) with overscan and the spacer heights; with `reveal`, the
  // scrollTop that brings that row inside the view with a rowH margin (null when already inside).
  function treeWindow(o) {
    var rows = o.rows, n = rows.length, rowH = o.rowH, ov = o.overscan || 0;
    var off = new Array(n + 1); off[0] = 0;
    for (var i = 0; i < n; i++) off[i + 1] = off[i] + (rows[i] == null ? rowH : rows[i]);
    var total = off[n], viewH = Math.max(0, o.viewH);
    var top = Math.min(Math.max(0, o.scrollTop), Math.max(0, total - viewH));
    var a = 0; while (a < n && off[a + 1] <= top) a++;
    var b = a; while (b < n && off[b] < top + viewH) b++;
    var start = Math.max(0, a - ov), end = Math.min(n, b + ov), scrollTo = null;
    if (o.reveal != null && o.reveal >= 0 && o.reveal < n) {
      var r0 = off[o.reveal], r1 = off[o.reveal + 1];
      if (r0 < top + rowH) scrollTo = Math.max(0, r0 - rowH);
      else if (r1 > top + viewH - rowH) scrollTo = r1 - (viewH - rowH);
      if (scrollTo === top) scrollTo = null; // row 0 at the top: nothing to move
    }
    return { start: start, end: end, top: off[start], bottom: total - off[end], total: total, scrollTo: scrollTo };
  }

  // Stable slots for the layer tree (S4.11): one list slot per row, so a row never changes slot (the
  // runtime keys list items by index). Mounted ranges = o.win plus, when `keep` (the focused row) is
  // set, [keep - overscan, keep + 1 + overscan) so Tab and Shift+Tab can go on; the rest is empty, with one gap { at, h } per
  // empty run (`at` = first index of the run, h = its height).
  function treeSlots(o) {
    var n = o.n, rowH = o.rowH, rows = o.rows, ranges = [], gaps = [], a = o.win.start, b = o.win.end;
    if (o.keep != null && o.keep >= 0 && o.keep < n) {
      var ks = Math.max(0, o.keep - (o.overscan || 0)), ke = Math.min(n, o.keep + 1 + (o.overscan || 0));
      if (ks > b) ranges = [[a, b], [ks, ke]];
      else if (ke < a) ranges = [[ks, ke], [a, b]];
      else ranges = [[Math.min(a, ks), Math.max(b, ke)]];
    } else ranges = [[a, b]];
    ranges = ranges.filter(function (r) { return r[1] > r[0]; });
    var at = 0, i, h;
    for (var r = 0; r <= ranges.length; r++) {
      var to = r < ranges.length ? ranges[r][0] : n;
      if (to > at) { h = 0; for (i = at; i < to; i++) h += rows[i] == null ? rowH : rows[i]; gaps.push({ at: at, h: h }); }
      if (r < ranges.length) at = ranges[r][1];
    }
    return { ranges: ranges, gaps: gaps };
  }

  // S3.2: one menu pattern (hover opens, click pins, outside/Escape/item close); pure: cur { menu, pin, pending } -> { menu, pin, timer } or null (ignore, keep pending timer).
  var MENU_TIMING = { openDelay: 0, closeGrace: 260 };
  function menuStep(cur, ev, timing) {
    var t = timing || MENU_TIMING, open = cur.menu || null, pin = !!cur.pin;
    var shut = { menu: null, pin: false, timer: null };
    if ((ev.type === 'enter' || ev.type === 'leave') && ev.pointer === 'touch') return null;
    if (ev.type === 'enter') {
      if (ev.buttons) return null;
      if (open === ev.key) return { menu: open, pin: pin, timer: null };
      if (open && pin) return null;
      if (open || !(t.openDelay > 0)) return { menu: ev.key, pin: false, timer: null };
      return { menu: null, pin: false, timer: { kind: 'open', key: ev.key, ms: t.openDelay } };
    }
    if (ev.type === 'leave') {
      if (open === ev.key && !pin) return { menu: open, pin: false, timer: { kind: 'close', key: open, ms: t.closeGrace } };
      if (open) return null;
      return cur.pending === ev.key ? shut : null;
    }
    if (ev.type === 'timer') {
      if (ev.kind === 'open') return open ? null : { menu: ev.key, pin: false, timer: null };
      return open === ev.key && !pin ? shut : null;
    }
    if (ev.type === 'click') return open === ev.key && pin ? shut : { menu: ev.key, pin: true, timer: null };
    if (ev.type === 'inside') return open === ev.key && !pin ? { menu: open, pin: true, timer: null } : null;
    if (ev.type === 'close') return open || cur.pending ? shut : null;
    return null;
  }

  // S3.3: single action registry; scope global = onKey plain keys, ctrl = Ctrl/Cmd branch, local = field handlers, none = no key
  var ACTIONS = [
    { id: 'panLeft', label: 'Pan para a esquerda', keys: ['ArrowLeft'], hint: '←', scope: 'global' },
    { id: 'panRight', label: 'Pan para a direita', keys: ['ArrowRight'], hint: '→', scope: 'global' },
    { id: 'panUp', label: 'Pan para cima', keys: ['ArrowUp'], hint: '↑', scope: 'global' },
    { id: 'panDown', label: 'Pan para baixo', keys: ['ArrowDown'], hint: '↓', scope: 'global' },
    { id: 'layerUp', label: 'Próxima camada', keys: ['PageUp'], hint: 'PgUp', scope: 'global' },
    { id: 'layerDown', label: 'Camada anterior', keys: ['PageDown'], hint: 'PgDn', scope: 'global' },
    { id: 'orbitLeft', label: 'Girar à esquerda', keys: ['q'], hint: 'Q', scope: 'global' },
    { id: 'orbitRight', label: 'Girar à direita', keys: ['e'], hint: 'E', scope: 'global' },
    { id: 'tiltUp', label: 'Inclinar para cima', keys: ['w'], hint: 'W', scope: 'global' },
    { id: 'tiltDown', label: 'Inclinar para baixo', keys: ['s'], hint: 'S', scope: 'global' },
    { id: 'zoomIn', label: 'Zoom +', keys: ['+', '='], hint: '+', scope: 'global' },
    { id: 'zoomOut', label: 'Zoom −', keys: ['-'], hint: '−', scope: 'global' },
    { id: 'measure', label: 'Medidas', keys: ['m'], hint: 'M', scope: 'global' },
    { id: 'frame', label: 'Enquadrar seleção: centralizar + zoom', keys: ['f'], hint: 'F', scope: 'global' },
    { id: 'center', label: 'Centralizar seleção sem mudar o zoom', keys: ['c'], hint: 'C', scope: 'global' },
    { id: 'resetView', label: 'Recentrar câmera', keys: ['0'], hint: '0', scope: 'global' },
    { id: 'reload', label: 'Relê do disco os arquivos do projeto', keys: ['r'], hint: 'R', scope: 'global' },
    { id: 'shortcuts', label: 'Atalhos de teclado e mouse', keys: ['?'], hint: '?', scope: 'global' },
    { id: 'rightPanel', label: 'Recolher / expandir o painel de propriedades', keys: ['p'], hint: 'P', scope: 'global' },
    { id: 'escape', label: 'Fechar painel · sair do isolamento · limpar seleção', keys: ['Escape'], hint: 'Esc', scope: 'global' },
    { id: 'undo', label: 'Desfazer', keys: ['z'], hint: 'Ctrl+Z', scope: 'ctrl' },
    { id: 'redo', label: 'Refazer', keys: ['y'], hint: 'Ctrl+Shift+Z · Ctrl+Y', scope: 'ctrl' },
    { id: 'codeApply', label: 'Aplicar', keys: [], hint: 'Ctrl+Enter', scope: 'local' },
    { id: 'fieldEnter', label: 'Confirmar', keys: [], hint: 'Enter', scope: 'local' },
    { id: 'fieldClear', label: 'Limpar', keys: [], hint: 'Esc', scope: 'local' },
    { id: 'toggleNode', label: 'Recolher / expandir', keys: [], scope: 'none' },
    { id: 'isolate', label: 'Isolar o ramo da seleção', keys: [], scope: 'none' }
  ];

  var SHORTCUTS = [
    ['Câmera', [['scroll','zoom no ponto do cursor'],['arrastar','orbitar (giro + inclinação)'],['shift + arrastar · botão do meio','pan na tela'],['ctrl + arrastar','pan no plano da página'],['← → ↑ ↓','pan · com shift: no plano'],['Q / E','girar'],['W / S','inclinar'],['+ / −','zoom'],['=','zoom + (a mesma tecla do +, sem shift)'],['F','enquadrar a seleção'],['C','centralizar sem mudar o zoom'],['0','recentrar a câmera']]],
    ['Seleção', [['clique','selecionar elemento'],['duplo clique','isolar o ramo + enquadrar'],['alt + clique · ⚡ Interagir','disparar o clique nativo do elemento no mock (checkbox, radio, details)'],['duplo clique no fundo','sair do isolamento · recentrar'],['↑ Pai','subir para o elemento pai'],['Esc','fechar painel, lista ou menu aberto · sair do isolamento · sair da camada solo · limpar seleção']]],
    ['Camadas', [['PgUp / PgDn','camada ativa acima / abaixo'],['chip L0…Ln · clique','mostrar só essa camada'],['chip L0…Ln · hover','foco: frame da camada + atenuação das demais'],['Todas','voltar a mostrar todas'],['Explodido / Plano · Distância','espaçamento entre camadas'],['Frames · Intensidade','wireframe dos contêineres sem fundo/borda'],['Foco de camada · Destaque · Demais','liga o foco por hover/clique nos chips; Destaque = intensidade da camada em foco, Demais = opacidade das outras'],['chip · hover com seleção ativa','foca só os elementos da camada dentro do ramo selecionado/isolado']]],
    ['Árvore de camadas', [['hover','destaca o frame do elemento no palco'],['clique','selecionar'],['clique no palco','seleciona e rola a árvore até o elemento'],['{ } · ⊟ (barra da aba)','recolher todos os códigos abertos · recolher todas as linhas (só recolhem)'],['{ } na linha','abrir / fechar o código daquele elemento ou regra (padrão: oculto)'],['⌕ Buscar camada · Destacar / Filtrar','destaca ou mostra só as camadas cujo nome contém o texto (Esc limpa)'],['Hierarquia / Elementos','árvore do DOM · definições de estilo (arquivo › regra) sem repetição, com usos e código'],['{ } (Hierarquia)','mostra o código do elemento selecionado logo abaixo dele; Aplicar respeita "Aplicar em"'],['Elementos · regra ▾','lista os usos + textarea com o código; ctrl+Enter ou Aplicar grava em todos os usos'],['duplo clique','isolar o ramo'],['▾ / ▸','expandir / recolher o nó']]],
    ['Propriedades', [['● ● ● (cores de origem)','declarada na regra · herdada de regra acima · editada na sessão — paleta em Aparência › Cores de origem'],['chips declarada / herdada / editada','filtram as propriedades por origem (combináveis)'],['⌕ Buscar propriedade · Destacar / Filtrar','por nome, propriedade CSS ou título da seção'],['⊟ / ⊞','recolher / expandir todas as seções'],['P · » / «','recolher / expandir o painel de propriedades'],['Enter','aplicar o valor do campo'],['Esc (no campo de texto)','descartar a edição e sair do campo'],['Aplicar em','alcance: perguntar · só este · todos iguais'],['▾ título do grupo','recolher / expandir o grupo']]],
    ['Edição', [['Ctrl + Z','desfazer o último ajuste (propriedade ou código)'],['Ctrl + Shift + Z · Ctrl + Y','refazer']]],
    ['Geral', [['?','abrir / fechar este painel'],['M','ligar / desligar as medidas no palco'],['R','recarregar o projeto do disco (pasta local)'],['⚡ Interagir','superfícies e ações definidas pelo projeto em layers.json › interactions'],['Ações ▾','ver diff · aplicar nos arquivos · exportar']]],
  ];

  var KEY_TO_ID = {}, BY_ID = {}, TIP = {};
  ACTIONS.forEach(function (a) {
    BY_ID[a.id] = a;
    TIP[a.id] = a.label + (a.hint ? ' (' + a.hint + ')' : '');
    if (a.scope === 'global') a.keys.forEach(function (k) { KEY_TO_ID[k] = a.id; });
  });
  var hasOwn = Object.prototype.hasOwnProperty;
  // Same resolution as the old onKey map: exact key first, then lowercase (Shift+Q still rotates); null when no global action matches.
  function keyAction(key) {
    if (hasOwn.call(KEY_TO_ID, key)) return KEY_TO_ID[key];
    var low = String(key).toLowerCase();
    return hasOwn.call(KEY_TO_ID, low) ? KEY_TO_ID[low] : null;
  }
  // "Label (hint)" for the native title; `label` replaces the registry label; unknown id -> ''.
  function tooltip(id, label) {
    if (!hasOwn.call(BY_ID, id)) return '';
    if (label == null) return TIP[id];
    var a = BY_ID[id];
    return label + (a.hint ? ' (' + a.hint + ')' : '');
  }

  // Ha edicao nao salva (changes pendentes ou buffer de codigo)?
  function hasUnsaved(changes, codeBuf) {
    return (changes || []).length > 0 || Object.keys(codeBuf || {}).length > 0;
  }

  // The key itself, or with the first free suffix when a change of the list has it.
  function uniqueKey(changes, key) {
    var free = key, n = 1, taken = function (c) { return c.key === free; };
    while (changes.some(taken)) free = key + '|' + (++n);
    return free;
  }

  // Inline style writes that take the change list `cur` to `target`: [{ id, prop, value }].
  // Restored values come first, so restoring a shorthand does not wipe a side that `target` sets.
  // order(id, changes): the changes that cover a node, the one that must show last; without it, list order.
  function inlineDelta(cur, target, order) {
    var out = [], seen = {}, set = [], over = Object.create(null);
    (target || []).forEach(function (c) {
      c.ids.forEach(function (id) { seen[id + '|' + c.prop] = 1; (over[id] || (over[id] = [])).push(c); });
    });
    Object.keys(over).forEach(function (id) {
      (order ? order(id, over[id]) : over[id]).forEach(function (c) { set.push({ id: id, prop: c.prop, value: c.to }); });
    });
    (cur || []).forEach(function (c) {
      c.ids.forEach(function (id) { if (!seen[id + '|' + c.prop]) out.push({ id: id, prop: c.prop, value: c.fromInline[id] || '' }); });
    });
    return out.concat(set);
  }

  // New stack with `snap` on top, oldest entries dropped past `cap`; never mutates `stack`.
  function pushSnapshot(stack, snap, cap) {
    var next = (stack || []).concat([snap]);
    return next.length > cap ? next.slice(next.length - cap) : next;
  }

  // Recorta o mapa de mtimes so aos paths vigiados (ignora artefatos fora de `paths`).
  // Line diff as pure data: common prefix/suffix trimmed, 3 lines of context, kind '-' | '+' | ' '.
  function lineDiff(a, b) {
    var A = a.split('\n'), B = b.split('\n'), p = 0, q = 0, i, out = [], ctx = 3;
    while (p < A.length && p < B.length && A[p] === B[p]) p++;
    while (q < A.length - p && q < B.length - p && A[A.length - 1 - q] === B[B.length - 1 - q]) q++;
    var push = function (no, text, kind) { out.push({ no: String(no), text: text, kind: kind }); };
    for (i = Math.max(0, p - ctx); i < p; i++) push(i + 1, A[i], ' ');
    for (i = p; i < A.length - q; i++) push(i + 1, A[i], '-');
    for (i = p; i < B.length - q; i++) push(i + 1, B[i], '+');
    for (i = A.length - q; i < Math.min(A.length, A.length - q + ctx); i++) push(i + 1, A[i], ' ');
    if (!out.some(function (l) { return l.kind !== ' '; })) push('', '(sem alterações)', ' ');
    return out;
  }

  function pickWatched(mtimes, paths) {
    const out = {};
    (paths || []).forEach(function (p) {
      if (p && Object.prototype.hasOwnProperty.call(mtimes, p)) out[p] = mtimes[p];
    });
    return out;
  }

  // ---------------------------------------------------------------- .zip

  // Leitor de zip pelo diretorio central, ~80 linhas e nenhuma dependencia nova: o navegador
  // ja descomprime deflate. So le o que o loader precisa; nao escreve zip nenhum.
  //
  // Toda entrada passa por safePath ANTES de entrar no Map. Um .zip com '../../evil.css' e o
  // vetor real de travessia aqui — a pasta conectada pelo picker nao deixa sair, um arquivo
  // que o usuario baixou deixa.
  var ZIP = { EOCD: 0x06054b50, CEN: 0x02014b50, LOC: 0x04034b50 };

  function findEocd(view, len) {
    // o comentario final do zip tem no maximo 64 KB; procurar de tras para frente e o normal
    var max = Math.min(len, 0xffff + 22);
    for (var i = 22; i <= max; i++) {
      var at = len - i;
      if (view.getUint32(at, true) === ZIP.EOCD) return at;
    }
    return -1;
  }

  async function inflateRaw(bytes) {
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function openZip(buffer) {
    var bytes = new Uint8Array(buffer);
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var eocd = findEocd(view, bytes.length);
    if (eocd < 0) throw new Error('nao parece um .zip (fim do diretorio central nao encontrado)');

    var count = view.getUint16(eocd + 10, true);
    var cenAt = view.getUint32(eocd + 16, true);
    if (cenAt === 0xffffffff || count === 0xffff) throw new Error('zip64 nao suportado — descompacte e conecte a pasta');

    var files = new Map();
    var skipped = [];
    var utf8 = new TextDecoder();
    var p = cenAt;

    for (var i = 0; i < count; i++) {
      if (view.getUint32(p, true) !== ZIP.CEN) throw new Error('diretorio central corrompido na entrada ' + i);
      var method = view.getUint16(p + 10, true);
      var compSize = view.getUint32(p + 20, true);
      var nameLen = view.getUint16(p + 28, true);
      var extraLen = view.getUint16(p + 30, true);
      var commentLen = view.getUint16(p + 32, true);
      var locAt = view.getUint32(p + 42, true);
      var rawName = utf8.decode(bytes.subarray(p + 46, p + 46 + nameLen));
      p += 46 + nameLen + extraLen + commentLen;

      if (rawName.charAt(rawName.length - 1) === '/') continue; // diretorio
      var name = safePath(rawName);
      if (!name) { skipped.push(rawName); continue; }

      if (view.getUint32(locAt, true) !== ZIP.LOC) { skipped.push(rawName); continue; }
      var locName = view.getUint16(locAt + 26, true);
      var locExtra = view.getUint16(locAt + 28, true);
      var dataAt = locAt + 30 + locName + locExtra;
      var raw = bytes.subarray(dataAt, dataAt + compSize);

      if (method === 0) files.set(name, raw.slice());
      else if (method === 8) files.set(name, await inflateRaw(raw));
      else skipped.push(rawName);
    }

    return { files: files, skipped: skipped };
  }

  // A raiz do projeto dentro do zip nem sempre e a raiz do arquivo: baixar um repositorio do
  // GitHub embrulha tudo em '<repo>-<ref>/'. Se houver exatamente uma pasta no topo e o
  // layers.json estiver dentro dela, essa pasta e a raiz.
  function zipRoot(files) {
    if (files.has('layers.json')) return '';
    var tops = new Set();
    files.forEach(function (_, k) {
      var i = k.indexOf('/');
      tops.add(i < 0 ? '' : k.slice(0, i));
    });
    if (tops.size !== 1) return '';
    var only = tops.values().next().value;
    return only && files.has(only + '/layers.json') ? only + '/' : '';
  }

  // ------------------------------------------------------- persistencia (layers/v1)

  // Quatro chaves (a quinta, `pending`, veio na S2.14) com prefixo de versao no lugar das tres soltas da v2.24. Separadas por
  // ciclo de vida, nao por comodidade: 'ui' e preferencia de interface, 'projects' e o
  // historico, 'session' e o que a aba estava fazendo. Nenhuma delas guarda conteudo de
  // arquivo nem handle de pasta (F:68) — handle mora no IndexedDB.
  var LS = {
    meta: 'layers/v1/meta',
    ui: 'layers/v1/ui',
    projects: 'layers/v1/projects',
    session: 'layers/v1/session',
    pending: 'layers/v1/pending'
  };
  var LS_OLD = ['layers-cfg', 'layers-hist', 'layers-inter-size'];
  var CFG_KEYS = ['theme', 'selectColor', 'originColors', 'panelHeader', 'fontScale'];
  // Single source of the appearance defaults: the Aparência menu (layers/v1/ui) overrides them (S3.4).
  var APPEARANCE_DEFAULTS = Object.freeze({
    theme: 'Gray · 1 Grafite', accent: '5 · Cinza médio', selectColor: 'Coral', originColors: 'Mono · cor de seleção',
    panelHeader: 'B · Faixas rotuladas', sliderScale: 85, fontScale: 1, bmAlpha: 15
  });
  var SCHEMA = 1;

  function getJson(storage, key, fallback) {
    try {
      var raw = storage.getItem(key);
      if (raw === null || raw === undefined) return fallback;
      var v = JSON.parse(raw);
      return v === null || v === undefined ? fallback : v;
    } catch (e) { return fallback; }
  }

  function setJson(storage, key, value) {
    try { storage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  function emptySession() {
    return { lastProjectId: null, selId: '0', isoId: null, camera: null };
  }

  function readConfig(storage) {
    var session = getJson(storage, LS.session, null);
    var out = {
      ui: getJson(storage, LS.ui, {}),
      projects: getJson(storage, LS.projects, []),
      session: session && typeof session === 'object' ? session : emptySession()
    };
    if (!out.ui || typeof out.ui !== 'object' || out.ui instanceof Array) out.ui = {};
    if (!(out.projects instanceof Array)) out.projects = [];
    // null e valor legitimo de lastProjectId ('nenhum projeto'); ausente nao e.
    if (!('lastProjectId' in out.session)) out.session.lastProjectId = null;
    return out;
  }

  // Uma escrita por rajada: quem chama e o persistSoon do index.html, com trailing de 400 ms.
  function writeConfig(storage, cfg, migratedFrom) {
    var ok = setJson(storage, LS.ui, cfg.ui || {});
    ok = setJson(storage, LS.projects, cfg.projects || []) && ok;
    ok = setJson(storage, LS.session, cfg.session || emptySession()) && ok;
    var meta = { schema: SCHEMA, savedAt: new Date().toISOString() };
    // migratedFrom e registro historico: uma gravacao comum nao pode apaga-lo
    var prev = getJson(storage, LS.meta, null);
    var from = migratedFrom || (prev && prev.migratedFrom);
    if (from) meta.migratedFrom = from;
    return setJson(storage, LS.meta, meta) && ok;
  }

  // ------------------------------------------------- ajustes pendentes (S2.14)

  // Teto de changes e de requests por projeto e vida da entrada; changes acima do teto nao sao gravadas (nem truncadas), requests sao truncadas.
  var PENDING_CAP = 200;
  var PENDING_V = 2;
  var PENDING_TTL = 30 * 24 * 60 * 60 * 1000;

  // cyrb53: hash nao criptografico de 53 bits sobre unidades UTF-16, devolvido em base 36.
  function hash53(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }

  // Hash das fontes que o loader leu. Cada parte entra com marca de tipo e comprimento, entao
  // ['ab','c'] e ['a','bc'] divergem e null (dc ausente) difere de '' (dc vazio).
  function sourceHash(parts) {
    var s = '';
    (parts || []).forEach(function (p) {
      s += p === null || p === undefined ? 'n;' : 's' + String(p).length + ':' + p + ';';
    });
    return hash53(s);
  }

  // ------------------------------------------------- write log (S6.2)

  // Bumped when a layers-export.log column changes meaning or position.
  var WRITE_LOG_VERSION = 2;

  // SHA-256 of the bytes, or of a text's UTF-8 bytes (lowercase hex, same as sha256sum on the written file), and their count.
  // The count never depends on crypto: if the digest is unavailable or rejects, sha256 is null.
  async function contentHash(data) {
    var bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    try {
      var buf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
      return { sha256: Array.from(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join(''), bytes: bytes.length };
    } catch (e) { return { sha256: null, bytes: bytes.length }; }
  }

  // Control chars, Unicode line breaks and runs of 2+ spaces (the column separator) print as \xNN / \uNNNN,
  // so a path can never forge or split a log line; ordinary paths pass unchanged.
  function escapeLogPath(p) {
    var esc = function (c) { var n = c.charCodeAt(0); return n < 256 ? '\\x' + (n < 16 ? '0' : '') + n.toString(16) : '\\u' + n.toString(16).padStart(4, '0'); };
    return String(p).replace(/[\x00-\x1F\x7F\x85\u2028\u2029]/g, esc).replace(/ {2,}/g, function (m) { return m.replace(/ /g, '\\x20'); });
  }

  // layers-export.log text: versioned header, then one line per writeText entry; null prints '-'.
  function writeLogText(entries) {
    var v = function (x) { return x == null ? '-' : x; };
    var lines = ['# layers-export.log v' + WRITE_LOG_VERSION + ' — at  path  from -> to bytes (UTF-8)  sha256 before -> after  [.bak guardado]'];
    (entries || []).forEach(function (w) {
      lines.push([w.at, escapeLogPath(w.path), v(w.from) + ' -> ' + v(w.to) + ' bytes', 'sha256 ' + v(w.fromHash) + ' -> ' + v(w.toHash), w.bak ? '.bak guardado' : ''].filter(Boolean).join('  '));
    });
    return lines.join('\n') + '\n';
  }

  function pendingStr(v) { return typeof v === 'string'; }

  // A saved new-rule selector is written verbatim into a sheet: exactly one selector, all of it understood.
  function validSelector(text) {
    if (typeof text !== 'string' || /[{};]|\/\*/.test(text)) return false;
    var bad = false, ast;
    try { ast = cst().parse(text, { context: 'selectorList', onParseError: function () { bad = true; } }); } catch (e) { return false; }
    if (bad || ast.children.size !== 1) return false;
    cst().walk(ast, function (node) { if (node.type === 'Raw') bad = true; });
    return !bad;
  }

  // Only a '.css' change writes its selector into a sheet; a link into another source is just recorded.
  function storableSelector(src, selector) {
    return /\.css$/.test(String(src).split('|')[0]) ? validSelector(selector) : typeof selector === 'string';
  }

  function validCond(c) {
    return !!c && (c.kind === 'media' || c.kind === 'supports') && typeof c.text === 'string' && !/[{};]/.test(c.text);
  }

  // The states a change needs: each once, in the order the app writes them.
  function validStates(list) {
    var names = ['hover', 'focus', 'active'];
    return list instanceof Array && list.length > 0 && list.every(function (s, i) { return names.indexOf(s) > (i ? names.indexOf(list[i - 1]) : -1); });
  }

  // Registro persistido e dado de fora: forma errada derruba a entrada inteira, nunca chega ao loader.
  function validPendingChange(c) {
    if (!c || typeof c !== 'object') return false;
    if (!pendingStr(c.key) || !pendingStr(c.id) || !pendingStr(c.prop) || !pendingStr(c.to)) return false;
    // so nome de propriedade de estilo: cssText, length, parentRule e indices numericos nao sao escrita valida em el.style
    if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(c.prop) || c.prop === 'cssText' || c.prop === 'length' || c.prop === 'parentRule') return false;
    if (!(c.ids instanceof Array) || !c.ids.length || !c.ids.every(pendingStr)) return false;
    if (c.ord !== undefined && c.ord !== null && !(Number.isInteger(c.ord) && c.ord >= 0)) return false;
    if (c.important !== undefined && typeof c.important !== 'boolean') return false;
    if (c.states !== undefined && !validStates(c.states)) return false;
    if (c.conds !== undefined && !(c.conds instanceof Array && c.conds.every(validCond))) return false;
    if (c.scopedSel !== undefined && c.scopedSel !== null && !storableSelector(c.src, c.scopedSel)) return false;
    return !!c.fromInline && typeof c.fromInline === 'object' && !(c.fromInline instanceof Array);
  }

  // Manual request: 6 required fields plus optional anchors; a present optional field must have its type.
  var REQUEST_OPTIONAL = { nodeId: 'string', srcHash: 'string', name: 'string', depth: 'number', alvo: 'string', caixa: 'string', estilos: 'string', uses: 'number', confirm: 'boolean' };
  function validRequest(r) {
    if (!r || typeof r !== 'object' || r instanceof Array) return false;
    if (!pendingStr(r.id) || !pendingStr(r.layoutId) || !pendingStr(r.nodeKey) || !pendingStr(r.path) || !pendingStr(r.text)) return false;
    if (typeof r.createdAt !== 'number') return false;
    for (var k in REQUEST_OPTIONAL) {
      if (r[k] !== undefined && typeof r[k] !== REQUEST_OPTIONAL[k]) return false;
    }
    if (r.texts !== undefined && !(r.texts instanceof Array && r.texts.every(pendingStr))) return false;
    return r.pendente === undefined || r.pendente === null || pendingStr(r.pendente);
  }

  function pendingMap(storage) {
    var all = getJson(storage, LS.pending, null);
    var by = all && all.schema === SCHEMA && all.byProject;
    return by && typeof by === 'object' && !(by instanceof Array) ? by : {};
  }

  function getPending(storage, key) {
    var e = pendingMap(storage)[key];
    if (!e || typeof e !== 'object' || typeof e.hash !== 'string' || typeof e.savedAt !== 'number') return null;
    // changes and requests are validated independently: an invalid request is dropped alone; entries from older versions have no `requests`
    var requests = e.requests instanceof Array ? e.requests.filter(validRequest) : [];
    var list = e.changes instanceof Array ? e.changes : null, outdated = 0;
    // before v2 a change named its rule by the old origin, which may be the wrong one: its CSS edits go, unchecked
    if (list && e.v !== PENDING_V) {
      list = list.filter(function (c) { return !/\.css$/.test(String(c && c.src).split('|')[0]); });
      outdated = e.changes.length - list.length;
    }
    var changes = list && list.every(validPendingChange) ? list : null;
    if (!changes) {
      if (!requests.length && !outdated) return null; // nothing usable left: old behaviour
      changes = []; // invalid changes are discarded, the valid requests survive
    }
    var out = { savedAt: e.savedAt, hash: e.hash, changes: changes, requests: requests };
    if (outdated) out.outdated = outdated;
    return out;
  }

  // entry === null remove a entrada do projeto; outras chaves e a expiracao passam pelo mesmo
  // read-modify-write, entao nenhuma escrita de uma aba apaga o projeto de outra.
  function setPending(storage, key, entry, now) {
    var by = pendingMap(storage), next = {};
    Object.keys(by).forEach(function (k) {
      var e = by[k];
      if (k !== key && e && typeof e.savedAt === 'number' && now - e.savedAt <= PENDING_TTL) next[k] = e;
    });
    var requests = entry && entry.requests ? entry.requests.slice(0, PENDING_CAP) : [];
    // changes over the cap are not stored (see PENDING_CAP), but requests still are
    var changes = entry && entry.changes.length <= PENDING_CAP ? entry.changes : [];
    // an open question may hold a selector that could not be restored: it must not take the other changes with it
    changes = changes.filter(function (c) { return c.decided !== false || !c.scopedSel || storableSelector(c.src, c.scopedSel); });
    if (entry && (changes.length || requests.length)) {
      next[key] = { v: PENDING_V, savedAt: now, hash: entry.hash, changes: changes, requests: requests };
    }
    if (!Object.keys(next).length) {
      try { storage.removeItem(LS.pending); return true; } catch (e) { return false; }
    }
    if (setJson(storage, LS.pending, { schema: SCHEMA, byProject: next })) return true;
    // gravacao falhou (cota): a entrada antiga continuaria valida e ressuscitaria ajuste ja desfeito
    try { storage.removeItem(LS.pending); } catch (e) { /* sem remocao possivel: nada mais a fazer */ }
    return false;
  }

  // S9.1a: `<base>|*` = entradas dos layouts irmaos de `base`; a de `base` exato so entra com `includeBase`.
  // Mesmo read-modify-write de setPending; so grava se algo mudou. `now` omitido = sem poda por TTL.
  function layoutEntries(storage, base, now, includeBase, onSibling, keepOnFail) {
    if (typeof base !== 'string' || !base) return true;
    var by = pendingMap(storage), next = {}, changed = false, prefix = base + '|';
    Object.keys(by).forEach(function (k) {
      var e = by[k];
      if (typeof now === 'number' && !(e && typeof e.savedAt === 'number' && now - e.savedAt <= PENDING_TTL)) { changed = true; return; }
      if (k.indexOf(prefix) === 0 || (includeBase && k === base)) {
        var r = onSibling(e);
        if (r !== e) changed = true;
        if (r) next[k] = r;
      } else next[k] = e;
    });
    if (!changed) return true;
    if (!Object.keys(next).length) {
      try { storage.removeItem(LS.pending); return true; } catch (e) { return false; }
    }
    if (setJson(storage, LS.pending, { schema: SCHEMA, byProject: next })) return true;
    if (keepOnFail) return false; // a touch only renews: the old entries stay valid, dropping the store would lose them
    try { storage.removeItem(LS.pending); } catch (e) { /* sem remocao possivel: nada mais a fazer */ }
    return false;
  }

  // S9.1a (ruling h): renova savedAt dos irmaos de `base` (e de `base` exato com `includeBase`, layout `main` declarado).
  // false = `now` invalid or the write failed (the stored entries are left as they were).
  function touchLayoutEntries(storage, base, now, includeBase) {
    if (typeof now !== 'number' || !isFinite(now)) return false;
    return layoutEntries(storage, base, now, !!includeBase, function (e) {
      return e && typeof e === 'object' ? Object.assign({}, e, { savedAt: now }) : e;
    }, true);
  }

  // S9.1a: remove os irmaos de `base` ("Zerar interface"); a de `base` exato so com `includeBase`; sem poda (o proximo setPending poda).
  function clearLayoutEntries(storage, base, includeBase) {
    return layoutEntries(storage, base, undefined, !!includeBase, function () { return null; });
  }

  // Hash igual: tudo volta, na ordem, ja decidido (a pergunta de escopo nao e persistida).
  // Hash diferente: nada volta, `dropped` conta o que se perdeu e `confirm` pede confirmacao do alvo.
  // Requests voltam sempre (copia por registro, `texts` tambem copiado); so as changes dependem do hash.
  // Request com `srcHash` (hash do estado em que nasceu) tem `confirm` derivado: so se o hash atual difere, sem marca pegajosa.
  function restorePlan(entry, hash) {
    if (!entry) return { keep: [], dropped: 0, requests: [], confirm: false };
    var requests = (entry.requests instanceof Array ? entry.requests : []).filter(function (r) { return r && typeof r === 'object'; }).map(function (r) {
      var c = Object.assign({}, r);
      if (c.texts instanceof Array) c.texts = c.texts.slice();
      if (typeof c.srcHash === 'string') { if (c.srcHash === hash) delete c.confirm; else c.confirm = true; }
      return c;
    });
    if (entry.hash !== hash) return { keep: [], dropped: entry.changes.length, requests: requests, confirm: true };
    var keep = []; // sessions stored before the keys were unique may repeat one
    entry.changes.forEach(function (c) {
      keep.push(Object.assign({}, c, { key: uniqueKey(keep, c.key), ids: c.ids.slice(), fromInline: Object.assign({}, c.fromInline), decided: true }));
    });
    return {
      keep: keep,
      dropped: 0,
      requests: requests,
      confirm: false
    };
  }

  function mdLine(v) { return String(v).replace(/[\r\n\u2028\u2029]+/g, ' '); }
  function mdStr(v) { return v == null ? '' : mdLine(v); }

  // Request fallback name: last path segment, else the id.
  function requestName(r) {
    var name = mdStr(r.name).trim();
    if (name) return name;
    var seg = typeof r.path === 'string' ? mdLine(r.path.split('>').pop()).trim() : '';
    return seg || mdStr(r.id);
  }

  // Copy-ready Markdown of the manual requests; user text never opens a heading, fence or list at column 0.
  function requestsMarkdown(o) {
    var reqs = (o && o.requests instanceof Array ? o.requests : []).filter(function (r) {
      return r && typeof r === 'object' && !(r instanceof Array);
    });
    if (!reqs.length) return '';
    var multi = o.layouts > 1;
    var out = [
      '## Requisições Manuais · ' + mdStr(o.project) + ' · ' + reqs.length,
      '<!-- Layers ' + mdStr(o.version) + ' · ' + mdStr(o.stamp) + ' · mock ' + mdStr(o.mock) + (multi ? ' · ' + o.layouts + ' layouts' : '') + ' -->'
    ];
    reqs.forEach(function (r) {
      var texts = r.texts instanceof Array ? r.texts.filter(function (t) { return typeof t === 'string' && t; }) : [];
      var line = function (label, v) { var t = mdStr(v); if (t) out.push('- ' + label + ': ' + t); };
      out.push('');
      out.push('### ' + mdStr(r.id) + ' · ' + requestName(r) + (typeof r.depth === 'number' && isFinite(r.depth) ? ' (L' + r.depth + ')' : '') +
        (typeof r.uses === 'number' && isFinite(r.uses) && r.uses > 1 ? ' ×' + r.uses : '') + (multi ? ' · layout: ' + mdStr(r.layoutId) : ''));
      if (o.confirm || r.confirm === true) out.push('- status: alvo a confirmar');
      line('alvo', r.alvo);
      line('caminho', r.path);
      if (texts.length) out.push('- texto: ' + texts.map(function (t) { return '“' + mdLine(t) + '”'; }).join(', '));
      line('caixa', r.caixa);
      line('estilos', r.estilos);
      line('ajuste pendente', r.pendente);
      out.push('- pedido: ' + (r.text == null ? '' : String(r.text)).replace(/[\r\n]+$/, '').split(/\r\n|\r|\n/).join('\n    '));
    });
    return out.join('\n');
  }

  // Segunda etapa da escada que a v2.24 comecou ('traval-layer-editor-*' -> 'layers-*'): as
  // tres chaves antigas viram as quatro de layers/v1 e **nao sao apagadas** — removidas na
  // v2.26, com uma linha no CHANGELOG. A presenca de layers/v1/meta e o que torna idempotente.
  function migrateConfig(storage) {
    var meta = getJson(storage, LS.meta, null);
    if (meta && meta.schema === SCHEMA) return readConfig(storage);

    var old = getJson(storage, 'layers-cfg', {});
    var ui = {};
    for (var i = 0; i < CFG_KEYS.length; i++) {
      var k = CFG_KEYS[i];
      if (old && old[k] !== undefined) ui[k] = old[k];
    }
    var inter = getJson(storage, 'layers-inter-size', null);
    if (inter && inter.w) ui.interSize = { w: inter.w, h: inter.h || 0, split: inter.split || 210 };

    var hist = getJson(storage, 'layers-hist', []);
    var cfg = {
      ui: ui,
      projects: hist instanceof Array ? hist : [],
      session: emptySession()
    };
    writeConfig(storage, cfg, LS_OLD);
    return cfg;
  }

  // Arquivo de export/import: so o que o import consome. Sessao fica fora (camera e ultimo
  // projeto sao da aba, nao do arquivo) e handle de pasta tambem — FileSystemHandle nao e
  // serializavel, e por isso o import avisa que pasta local precisa ser reconectada.
  function exportConfig(cfg) {
    return {
      schema: SCHEMA,
      exportedAt: new Date().toISOString(),
      ui: cfg.ui || {},
      projects: cfg.projects || []
    };
  }

  // 'ui' substitui; 'projects' faz merge por id preservando o pinned local (fixar e decisao
  // desta maquina, nao do arquivo); 'session' nunca entra — a aba que importa continua na
  // sua propria sessao.
  function importConfig(file, current) {
    if (!file || typeof file !== 'object') throw new Error('arquivo de configuracao ilegivel');
    if (file.schema !== SCHEMA) throw new Error('schema ' + file.schema + ' nao suportado (esperado ' + SCHEMA + ')');
    var ui = file.ui && typeof file.ui === 'object' ? file.ui : (current.ui || {});
    var projects = (current.projects || []).slice();
    if (file.projects instanceof Array) {
      file.projects.forEach(function (p) {
        if (!p || !p.id) return;
        var at = -1;
        for (var i = 0; i < projects.length; i++) if (projects[i].id === p.id) { at = i; break; }
        if (at < 0) projects.push(p);
        else projects[at] = assign({}, p, { pinned: projects[at].pinned, last: Math.max(p.last || 0, projects[at].last || 0) });
      });
    }
    return { ui: ui, projects: projects, session: current.session || emptySession() };
  }

  // ---------------------------------------------------------------- template dc (<x-dc>)

  // Codigos de recusa estaveis: a UI deriva texto e snippet deles, testes conferem o codigo.
  var DC_CODES = Object.freeze({
    VALUE_HAS_BINDING: 'VALUE_HAS_BINDING',
    MAP_MISALIGNED: 'MAP_MISALIGNED',
    SOURCE_CHANGED: 'SOURCE_CHANGED',
    SOURCE_NOT_CSS: 'SOURCE_NOT_CSS',
    HELMET_PLACEHOLDER: 'HELMET_PLACEHOLDER',
    SNAPSHOT_STYLE: 'SNAPSHOT_STYLE',
    TPL_FANOUT: 'TPL_FANOUT',
    NO_INLINE_STYLE: 'NO_INLINE_STYLE',
    PROP_NOT_INLINE: 'PROP_NOT_INLINE',
    VALUE_UNSAFE: 'VALUE_UNSAFE'
  });

  var DC_RAW_TEXT = { script: 1, style: 1, xmp: 1, iframe: 1, noembed: 1, noframes: 1, textarea: 1, title: 1 };
  // o parser de fragmento ignora estas tags de abertura, entao o runtime nao as carimba
  var DC_NOT_ELEMENTS = { html: 1, head: 1, body: 1 };
  // <constructor> ou <tostring> sao elementos validos (HTMLUnknownElement): a busca ignora Object.prototype
  function dcHas(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // O runtime carimba data-dc-tpl="N" em cada elemento do template em ordem de documento
  // (support.js compileTemplate). Aqui o tokenizador conta start tags na mesma ordem, direto no
  // texto do arquivo, e guarda onde esta o valor de style="" de cada uma (offsets no arquivo
  // inteiro). O conteudo de <template> nao e carimbado, entao o tokenizador o pula.
  function mapDcTemplate(text) {
    var open = /<x-dc(?:\s[^>]*)?>/.exec(text);
    if (!open) return [];
    var end = text.lastIndexOf('</x-dc>');
    if (end === -1 || end < open.index) return [];
    var out = [];
    var linePos = 0;
    var lineNo = 1;
    var i = open.index + open[0].length;
    while (i < end) {
      var lt = text.indexOf('<', i);
      if (lt === -1 || lt >= end) break;
      if (text.substr(lt, 4) === '<!--') {
        var ce = text.indexOf('-->', lt + 4);
        i = ce === -1 ? end : ce + 3;
        continue;
      }
      var c = text.charAt(lt + 1);
      if (c === '/' || c === '!' || c === '?') {
        var gt = text.indexOf('>', lt + 2);
        i = gt === -1 ? end : gt + 1;
        continue;
      }
      if (!/[A-Za-z]/.test(c)) { i = lt + 1; continue; }
      var j = lt + 1;
      while (j < end && !/[\s\/>]/.test(text.charAt(j))) j++;
      var tag = text.slice(lt + 1, j).toLowerCase();
      var styleRange = null;
      for (;;) {
        while (j < end && /[\s\/]/.test(text.charAt(j))) j++;
        if (j >= end) break;
        if (text.charAt(j) === '>') { j++; break; }
        var ns = j;
        while (j < end && !/[\s=\/>]/.test(text.charAt(j))) j++;
        if (j === ns) { j++; continue; }
        var name = text.slice(ns, j).toLowerCase();
        while (j < end && /\s/.test(text.charAt(j))) j++;
        if (text.charAt(j) !== '=') continue;
        j++;
        while (j < end && /\s/.test(text.charAt(j))) j++;
        var q = text.charAt(j);
        if (q === '"' || q === "'") {
          var qe = text.indexOf(q, j + 1);
          if (qe === -1 || qe >= end) { j = end; break; }
          if (name === 'style' && !styleRange) styleRange = [j + 1, qe];
          j = qe + 1;
        } else {
          while (j < end && !/[\s>]/.test(text.charAt(j))) j++;
        }
      }
      if (dcHas(DC_NOT_ELEMENTS, tag)) { i = j; continue; }
      for (var nl = text.indexOf('\n', linePos); nl !== -1 && nl < lt; nl = text.indexOf('\n', linePos)) { lineNo++; linePos = nl + 1; }
      out.push({ tplId: out.length, tag: tag, line: lineNo, styleRange: styleRange });
      i = j;
      if (dcHas(DC_RAW_TEXT, tag)) {
        var closeRe = new RegExp('</' + tag + '[\\s/>]', 'ig');
        closeRe.lastIndex = j;
        var cm = closeRe.exec(text);
        i = cm && cm.index < end ? cm.index : end;
      } else if (tag === 'template') {
        // o conteudo de <template> mora em .content e o runtime nao o carimba: pula ate o fechamento
        var tplRe = /<(\/?)template[\s\/>]/ig;
        tplRe.lastIndex = j;
        var depth = 1;
        i = end;
        for (var tm = tplRe.exec(text); tm && tm.index < end; tm = tplRe.exec(text)) {
          depth += tm[1] ? -1 : 1;
          if (!depth) { i = tm.index; break; }
        }
      }
    }
    return out;
  }

  // Declaracoes do style="": divide em ';' fora de parenteses, aspas e {{ }}.
  function dcDecls(text, range) {
    var decls = [];
    var depth = 0;
    var quote = '';
    var bind = false;
    var from = range[0];
    for (var k = range[0]; k <= range[1]; k++) {
      var ch = k < range[1] ? text.charAt(k) : ';';
      if (quote) { if (ch === quote) quote = ''; continue; }
      if (bind) { if (ch === '}' && text.charAt(k + 1) === '}') { bind = false; k++; } continue; }
      if (ch === '"' || ch === "'") { quote = ch; continue; }
      if (ch === '{' && text.charAt(k + 1) === '{') { bind = true; k++; continue; }
      if (ch === '(') { depth++; continue; }
      if (ch === ')') { if (depth > 0) depth--; continue; }
      if (ch !== ';' || depth > 0) continue;
      var seg = text.slice(from, k);
      var colon = seg.indexOf(':');
      if (colon !== -1) {
        var vs = from + colon + 1;
        while (vs < k && /\s/.test(text.charAt(vs))) vs++;
        var ve = k;
        while (ve > vs && /\s/.test(text.charAt(ve - 1))) ve--;
        var raw = text.slice(vs, ve);
        var imp = /\s*!important\s*$/i.exec(raw);
        decls.push({
          prop: seg.slice(0, colon).trim().toLowerCase(),
          valStart: vs,
          valEnd: imp ? vs + imp.index : ve,
          value: (imp ? raw.slice(0, imp.index) : raw).trim(),
          binding: /\{\{|\}\}/.test(raw)
        });
      }
      from = k + 1;
    }
    return decls;
  }

  // Ultima declaracao da propriedade vence, como no CSS.
  function dcFindDecl(text, range, prop) {
    var want = String(prop).toLowerCase();
    var decls = dcDecls(text, range);
    for (var i = decls.length - 1; i >= 0; i--) if (decls[i].prop === want) return decls[i];
    return null;
  }

  // Todas as declaracoes do style="" (nome em minusculas, valor sem !important), para conferir o
  // fonte contra o render sem expor os offsets internos.
  function styleDecls(text, range) {
    if (!range) return [];
    return dcDecls(text, range).map(function (d) { return { prop: d.prop, value: d.value, binding: d.binding }; });
  }

  function styleDeclAt(text, range, prop) {
    if (!range) return null;
    var d = dcFindDecl(text, range, prop);
    return d ? { value: d.value, binding: d.binding } : null;
  }

  function dcNorm(v) { return String(v).trim().replace(/\s+/g, ' ').toLowerCase(); }

  function dcRefuse(code, detail) { return { ok: false, code: code, detail: detail || {} }; }

  // Troca so o valor da declaracao dentro do style="": ordem, separadores, espacos e !important
  // ficam como o autor escreveu. Recusa em vez de adivinhar quando o texto nao e o esperado.
  function patchAttrAt(text, range, prop, from, to) {
    if (!range) return dcRefuse(DC_CODES.NO_INLINE_STYLE);
    var d = dcFindDecl(text, range, prop);
    if (!d) return dcRefuse(DC_CODES.SOURCE_CHANGED, { prop: prop, reason: 'missing' });
    if (d.binding) return dcRefuse(DC_CODES.VALUE_HAS_BINDING, { prop: prop, value: d.value });
    if (dcNorm(d.value) !== dcNorm(from)) {
      return dcRefuse(DC_CODES.SOURCE_CHANGED, { prop: prop, expected: from, found: d.value });
    }
    var quote = text.charAt(range[0] - 1);
    if (typeof to !== 'string' || !to.trim() || to.indexOf(quote) !== -1 || /[;&\r\n]|\{\{|\}\}/.test(to)) {
      return dcRefuse(DC_CODES.VALUE_UNSAFE, { prop: prop, value: to });
    }
    return { ok: true, text: text.slice(0, d.valStart) + to + text.slice(d.valEnd) };
  }

  function dcSameTags(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i].tag !== b[i].tag) return false;
    return true;
  }

  // Aplica varias edicoes { tplId, prop, to } no texto atual do arquivo. Duas guardas: o template
  // tem de ter a mesma sequencia de tags de quando o projeto foi carregado (senao os tplId
  // apontam para outro elemento) e o valor no fonte tem de ser o que o load viu. Recusa por
  // item; o resto e aplicado. Offsets sao recalculados a cada patch porque o texto muda.
  function patchDc(loadText, freshText, list) {
    var loaded = mapDcTemplate(loadText);
    var text = freshText;
    var refused = [];
    var applied = 0;
    if (!dcSameTags(loaded, mapDcTemplate(freshText))) {
      return {
        text: freshText,
        applied: 0,
        refused: list.map(function (it) { return { item: it, code: DC_CODES.MAP_MISALIGNED, detail: { reason: 'template changed' } }; })
      };
    }
    list.forEach(function (it) {
      var le = loaded[it.tplId];
      if (!le) { refused.push({ item: it, code: DC_CODES.MAP_MISALIGNED, detail: { tplId: it.tplId } }); return; }
      if (!le.styleRange) { refused.push({ item: it, code: DC_CODES.NO_INLINE_STYLE, detail: {} }); return; }
      var seen = styleDeclAt(loadText, le.styleRange, it.prop);
      if (!seen) { refused.push({ item: it, code: DC_CODES.PROP_NOT_INLINE, detail: { prop: it.prop } }); return; }
      var r = patchAttrAt(text, mapDcTemplate(text)[it.tplId].styleRange, it.prop, seen.value, it.to);
      if (!r.ok) { refused.push({ item: it, code: r.code, detail: r.detail }); return; }
      text = r.text;
      applied++;
    });
    return { text: text, applied: applied, refused: refused };
  }

  // seen = [{ tplId, tag }] lido do mock. Qualquer tag que nao bata com o mapa invalida o mapa
  // inteiro: um deslocamento de indice grava no elemento errado, entao nao se grava nenhum.
  function checkDcMap(map, seen) {
    var bad = [];
    for (var i = 0; i < seen.length; i++) {
      var e = map[seen[i].tplId];
      var found = String(seen[i].tag).toLowerCase();
      if (!e || e.tag !== found) bad.push({ tplId: seen[i].tplId, expected: e ? e.tag : null, found: found });
    }
    return bad.length ? dcRefuse(DC_CODES.MAP_MISALIGNED, { bad: bad }) : { ok: true };
  }

  function assign(target) {
    for (var i = 1; i < arguments.length; i++) {
      var src = arguments[i];
      if (!src) continue;
      for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) target[k] = src[k];
    }
    return target;
  }

  // ---------------------------------------------------------------- projeto por pasta (?project, aberto pelo Atlas)

  // Pasta absoluta (Windows C:\ ou C:/, POSIX /). Relativa nao: o middleware nao tem base para resolver.
  function isAbsDir(d) { return /^(?:[A-Za-z]:[\\/]|\/(?![\\/]))/.test(String(d || '')); }

  // ?project=<pasta absoluta> -> base same-origin servida pelo vite (/@project/<enc>/); a pasta vai num segmento so.
  function projectBase(search) {
    var d = new URLSearchParams(search || '').get('project');
    return d && isAbsDir(d) ? '/@project/' + encodeURIComponent(d) + '/' : null;
  }

  // '/@project/<enc dir>/<segmentos>' -> { dir, rel } ou null. Cada segmento e decodificado e rel passa por safePath
  // (recusa '..', '.', vazio, absoluto, esquema): o middleware so junta dir + rel depois disto.
  function projectRequest(url) {
    var m = /^\/@project\/([^/]+)\/(.+)$/.exec(String(url || '').split('?')[0]);
    if (!m) return null;
    var dir, rel;
    try { dir = decodeURIComponent(m[1]); rel = m[2].split('/').map(decodeURIComponent).join('/'); } catch (e) { return null; }
    if (!isAbsDir(dir)) return null;
    var ok = safePath(rel);
    return ok ? { dir: dir, rel: ok } : null;
  }

  // ---------------------------------------------------------------- cobertura (S9.1b)

  var COVERAGE = {
    MONO_MIN: 0.85,
    GAIN_MIN: 0.15,
    PLANES_MAX: 1500,
    SHARED_MIN: 0.6,
    SCRIPT_FILES_MAX: 200,
    SCRIPT_BYTES_MAX: 262144
  };

  var COVERAGE_SKIP_DIRS = {
    docs: 1, test: 1, tests: 1, testing: 1, e2e: 1, fixtures: 1, bench: 1, tools: 1,
    vendor: 1, node_modules: 1, '.design-history': 1
  };
  COVERAGE.SKIP_DIRS = Object.keys(COVERAGE_SKIP_DIRS);

  // Files that belong to the app under analysis: no docs/tests/vendor/board files; with a base, only below it.
  function coverageScope(path, base) {
    var p = String(path || '').replace(/\\/g, '/');
    var b = String(base || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (b && p.indexOf(b + '/') !== 0) return false;
    var segs = (b ? p.slice(b.length + 1) : p).toLowerCase().split('/');
    if (/\.dc\.html$/.test(segs[segs.length - 1])) return false;
    for (var i = 0; i < segs.length; i++) if (COVERAGE_SKIP_DIRS.hasOwnProperty(segs[i])) return false;
    return true;
  }

  var DISPLAY_NONE_RE = /(?:^|;)\s*display\s*:\s*none\s*(?:!\s*important\s*)?(?:;|$)/i;

  // Top-level rules whose body has display:none and whose selector is exactly '#id' or '.cls'.
  function cssHiddenSelectors(cssTexts) {
    var out = [], seen = {};
    for (var t = 0; t < (cssTexts || []).length; t++) {
      var css = String(cssTexts[t] || '').replace(/\/\*[\s\S]*?\*\//g, '');
      var pre = 0, i = 0, n = css.length;
      while (i < n) {
        var ch = css.charAt(i);
        if (ch === ';') { pre = i + 1; i++; continue; }
        if (ch !== '{') { i++; continue; }
        var depth = 1, j = i + 1;
        while (j < n && depth > 0) {
          var c = css.charAt(j);
          if (c === '{') depth++; else if (c === '}') depth--;
          j++;
        }
        var prelude = css.slice(pre, i).trim();
        if (prelude.charAt(0) !== '@' && DISPLAY_NONE_RE.test(css.slice(i + 1, j - 1))) {
          var sels = prelude.split(',');
          for (var s = 0; s < sels.length; s++) {
            var sel = sels[s].trim();
            if (/^[#.][A-Za-z_][\w-]*$/.test(sel) && !seen[sel]) { seen[sel] = true; out.push(sel); }
          }
        }
        pre = i = j;
      }
    }
    return out;
  }

  var VOID_TAGS = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, source: 1, track: 1, wbr: 1 };

  function parseAttrs(raw) {
    var attrs = {}, re = /([^\s=\/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g, m;
    while ((m = re.exec(raw))) {
      var v = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
      attrs[m[1].toLowerCase()] = v;
    }
    return attrs;
  }

  // One linear pass: drops comments, <script>, <style> and nested <template> in document order; unterminated ones drop the rest.
  function stripMarkup(src) {
    var out = '', pos = 0, i = 0, n = src.length;
    var openRe = /<(script|style|template)(?=[\s\/>])/iy;
    var closeRe = { script: /<\/script(?=[\s\/>])/gi, style: /<\/style(?=[\s\/>])/gi };
    var tplRe = /<(\/?)template(?=[\s\/>])/gi;
    while (i < n) {
      var lt = src.indexOf('<', i);
      if (lt < 0) break;
      var end = -1, m;
      if (src.substr(lt, 4) === '<!--') {
        end = src.indexOf('-->', lt + 4);
        end = end < 0 ? n : end + 3;
      } else {
        openRe.lastIndex = lt;
        m = openRe.exec(src);
        if (m) {
          var name = m[1].toLowerCase(), at = lt + m[0].length, found = null;
          if (name === 'template') {
            var depth = 1;
            tplRe.lastIndex = at;
            while (depth > 0 && (found = tplRe.exec(src))) depth += found[1] ? -1 : 1;
            if (depth > 0) found = null;
          } else {
            closeRe[name].lastIndex = at;
            found = closeRe[name].exec(src);
          }
          if (found) {
            var gt = src.indexOf('>', found.index + found[0].length);
            end = gt < 0 ? n : gt + 1;
          } else end = n;
        }
      }
      if (end < 0) { i = lt + 1; continue; }
      out += src.slice(pos, lt);
      pos = i = end;
    }
    return out + src.slice(pos);
  }

  // Regex tokenizer (no DOM, like describeHtml): tags of <body>, ancestor-inherited hidden state, regions partition.
  function htmlRegions(text, hiddenSels) {
    var src = stripMarkup(String(text || ''));
    var bodyM = /<body(?=[\s\/>])/i.exec(src);
    var bodyEnd = bodyM ? src.indexOf('>', bodyM.index) : -1;
    if (bodyEnd >= 0) {
      src = src.slice(bodyEnd + 1);
      var endM = /<\/body\s*>/i.exec(src);
      if (endM) src = src.slice(0, endM.index);
    }
    var hid = {};
    for (var h = 0; h < (hiddenSels || []).length; h++) hid[hiddenSels[h]] = true;

    var re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'<])*)>/g;
    var stack = [], open = Object.create(null), regions = [], tokens = {}, seenSel = {}, m; // open: per-tag count of elements on the stack
    var nodes = 0, visibleNodes = 0, rootEl = 0;

    while ((m = re.exec(src))) {
      var tag = m[2].toLowerCase();
      if (m[1]) {
        if (open[tag]) {
          for (var k = stack.length - 1; k >= 0; k--) {
            if (stack[k].tag === tag) {
              for (var j = stack.length - 1; j >= k; j--) open[stack[j].tag]--;
              stack.length = k;
              break;
            }
          }
        }
        continue;
      }
      var raw = m[3], attrs = parseAttrs(raw);
      var parent = stack.length ? stack[stack.length - 1] : null;
      var classes = (attrs['class'] || '').split(/\s+/).filter(Boolean);
      var own = attrs.hasOwnProperty('hidden')
        || DISPLAY_NONE_RE.test(attrs.style || '')
        || (tag === 'dialog' && !attrs.hasOwnProperty('open'));
      if (!own && hiddenSels && hiddenSels.length) {
        if (attrs.id && hid['#' + attrs.id]) own = true;
        for (var c = 0; !own && c < classes.length; c++) if (hid['.' + classes[c]]) own = true;
      }
      var hidden = own || (parent ? parent.hidden : false);

      var base = attrs.id ? tag + '#' + attrs.id : classes.length ? tag + '.' + classes.join('.') : '';
      var isTabpanel = (attrs.role || '').toLowerCase() === 'tabpanel';
      var kind = null;
      if (isTabpanel) kind = 'aba';
      else if (tag === 'dialog' || (attrs['aria-modal'] || '').toLowerCase() === 'true' || classes.indexOf('modal') >= 0) kind = 'diálogo';
      else if (own && base) kind = 'painel';

      // Regions without id/class still need a stable sel.
      var key = base || (kind === 'aba' ? tag + '[role=tabpanel]' : tag === 'dialog' ? 'dialog' : kind ? tag + '[aria-modal]' : '');
      if (key) tokens[key] = tokens.hasOwnProperty(key) ? (tokens[key] && hidden) : hidden;

      var region = parent ? parent.region : null;
      if (kind) {
        seenSel[key] = (seenSel[key] || 0) + 1;
        region = { sel: seenSel[key] > 1 ? key + '~' + seenSel[key] : key, kind: kind, el: 0, hidden: hidden };
        regions.push(region);
      }

      nodes++;
      if (!hidden) visibleNodes++;
      if (region) region.el++; else rootEl++;
      if (!VOID_TAGS.hasOwnProperty(tag) && !/\/\s*$/.test(raw)) { stack.push({ tag: tag, region: region, hidden: hidden }); open[tag] = (open[tag] || 0) + 1; }
    }
    return { nodes: nodes, visibleNodes: visibleNodes, rootEl: rootEl, tokens: tokens, regions: regions };
  }

  // Low-confidence markers of dynamic UI in script files: tabs, dialogs and '#/route' screens.
  function scanScriptMarkers(path, text) {
    var t = String(text || ''), out = [];
    if (/role\s*=\s*\\?["']tab\\?["']/i.test(t)) out.push({ key: path + ':aba', kind: 'aba', name: 'abas', el: null, lowConf: true, marker: 'tab' });
    if (/<dialog\b|aria-modal/i.test(t)) out.push({ key: path + ':dialog', kind: 'diálogo', name: 'diálogo', el: null, lowConf: true, marker: 'dialog' });
    var re = /#\/([A-Za-z][\w-]{0,30})/g, seen = Object.create(null), m;
    while ((m = re.exec(t))) {
      if (seen[m[1]]) continue;
      seen[m[1]] = true;
      out.push({ key: path + ':route:' + m[1], kind: 'tela', name: m[1], el: null, lowConf: true, marker: '#/' + m[1] });
    }
    return out;
  }

  function trimSlashes(s) { return String(s || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''); }

  // Token set with its key array computed once.
  function tokenSet(tokens) { return { map: tokens, keys: Object.keys(tokens) }; }

  // Share of the smaller token set found in the other one; 0 when either is empty.
  function tokenOverlap(a, b) {
    var min = Math.min(a.keys.length, b.keys.length);
    if (!min) return 0;
    var common = 0;
    for (var i = 0; i < a.keys.length; i++) if (hasOwn.call(b.map, a.keys[i])) common++;
    return common / min;
  }

  // True when layers.json declares at least one valid layout (otherwise projectLayouts yields the implicit main).
  function hasLayouts(man) {
    return !!man && Array.isArray(man.layouts) && man.layouts.some(function (l) {
      return l && typeof l.id === 'string' && LAYOUT_ID.test(l.id) && typeof l.mock === 'string' && l.mock;
    });
  }

  function layoutMocks(layout) {
    if (layout.states.length) return layout.states.map(function (s) { return s.mock; });
    return layout.mock ? [layout.mock] : [];
  }

  var MARKER_RE = { tab: /role\s*=\s*\\?["']tab\\?["']/i, dialog: /<dialog\b|aria-modal/i };

  // Coverage model: regions detected in the app files vs what each mock model (mono/states/multi) shows.
  function coverageModel(input) {
    var inp = input || {}, man = inp.man || {}, mocks = inp.mocks || {}, given = inp.planes || {};
    var base = trimSlashes(man.base);
    var scoped = (Array.isArray(inp.files) ? inp.files : []).filter(function (f) {
      return f && typeof f.path === 'string' && coverageScope(f.path, man.base || '');
    }).sort(function (a, b) { return (a.path.length - b.path.length) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0); });
    function ofKind(k) { return scoped.filter(function (f) { return f.kind === k; }); }
    function text(f) { return typeof f.text === 'string' ? f.text : ''; }
    // resolvePosix refuses a leading '/' and '..' above the root; the loader (joinPath) collapses them, so fall back to the same collapse
    function fullPath(mock) { var r = resolvePosix(base, mock); return r === null ? normalizePath((base ? base + '/' : '') + mock) : (r || mock); }
    function relPath(p) { return base && p.indexOf(base + '/') === 0 ? p.slice(base.length + 1) : p; }

    var hiddenSels = cssHiddenSelectors(ofKind('css').map(text));
    var det = [], kept = [], sharedStates = [], shell = false;
    var postings = Object.create(null); // token -> indexes of the kept screens that hold it (merge lookup without scanning every kept screen)
    function firstOverlapping(set) {
      var counts = new Map(), best = -1, i, j, list;
      for (i = 0; i < set.keys.length; i++) {
        list = postings[set.keys[i]];
        if (list) for (j = 0; j < list.length; j++) counts.set(list[j], (counts.get(list[j]) || 0) + 1);
      }
      counts.forEach(function (common, idx) {
        if (common / Math.min(set.keys.length, kept[idx].set.keys.length) >= COVERAGE.SHARED_MIN && (best < 0 || idx < best)) best = idx;
      });
      return best < 0 ? null : kept[best];
    }

    ofKind('html').forEach(function (f) {
      var t = text(f), info = htmlRegions(t, hiddenSels);
      if (describeHtml(f.path, t).shell) { shell = true; return; }
      var set = tokenSet(info.tokens), owner = firstOverlapping(set);
      if (owner) sharedStates.push([owner.path, f.path]);
      else {
        owner = { path: f.path, set: set, sels: Object.create(null) };
        for (var ki = 0; ki < set.keys.length; ki++) (postings[set.keys[ki]] || (postings[set.keys[ki]] = [])).push(kept.length);
        kept.push(owner);
        det.push({ key: f.path, kind: 'tela', name: f.path, el: info.rootEl, lowConf: false, type: 'tela', path: f.path, set: set });
      }
      // Sub-regions of a merged screen attach to the kept one, deduplicated by sel.
      info.regions.forEach(function (r) {
        if (owner.sels[r.sel]) return;
        owner.sels[r.sel] = true;
        det.push({ key: owner.path + '#' + r.sel, kind: r.kind, name: r.sel, el: r.el, lowConf: false, type: 'sub', sel: r.sel.replace(/~\d+$/, '') });
      });
    });

    var scanned = 0;
    // SCRIPT_BYTES_MAX is compared as characters here; Task 4 enforces the real byte cap when reading files.
    ofKind('script').forEach(function (f) {
      if (scanned >= COVERAGE.SCRIPT_FILES_MAX || text(f).length > COVERAGE.SCRIPT_BYTES_MAX) return;
      scanned++;
      scanScriptMarkers(f.path, text(f)).forEach(function (r) {
        det.push({ key: r.key, kind: r.kind, name: r.name, el: null, lowConf: true, type: 'marker', marker: r.marker });
      });
    });

    var texts = Object.create(null), infos = Object.create(null), unreadable = [];
    function readable(name) {
      if (name in texts) return true;
      if (hasOwn.call(mocks, name) && typeof mocks[name] === 'string') { texts[name] = mocks[name]; return true; }
      if (unreadable.indexOf(name) < 0) unreadable.push(name);
      return false;
    }
    function infoOf(name) {
      if (!infos[name]) {
        infos[name] = htmlRegions(texts[name], hiddenSels);
        infos[name].set = tokenSet(infos[name].tokens);
      }
      return infos[name];
    }
    function isVisible(d, name) {
      var info = infoOf(name);
      if (d.type === 'tela') return fullPath(name) === d.path || tokenOverlap(info.set, d.set) >= COVERAGE.SHARED_MIN;
      if (d.type === 'sub') return hasOwn.call(info.tokens, d.sel) && info.tokens[d.sel] === false;
      var t = texts[name];
      return d.marker.charAt(0) === '#' ? t.indexOf(d.marker) >= 0 : MARKER_RE[d.marker].test(t);
    }

    function build(names) {
      var ok = [], okSet = new Set();
      names.forEach(function (n) { if (readable(n) && !okSet.has(n)) { okSet.add(n); ok.push(n); } });
      var visible = [], regEl = 0, visEl = 0, paths = new Set(ok.map(fullPath)), markerSeen = Object.create(null);
      function anyVisible(d) { return ok.some(function (n) { return isVisible(d, n); }); }
      det.forEach(function (d) {
        // same-path screens and repeated markers are settled by lookup; only the rest compares token sets
        var seen = d.type === 'tela' && paths.has(d.path) ? true
          : d.type === 'marker' ? (d.marker in markerSeen ? markerSeen[d.marker] : (markerSeen[d.marker] = anyVisible(d)))
          : anyVisible(d);
        if (seen) visible.push(d.key);
        if (d.el !== null) { regEl += d.el; if (seen) visEl += d.el; }
      });
      var planes = {}, maxPlanes = 0;
      ok.forEach(function (n) {
        planes[n] = typeof given[n] === 'number' ? given[n] : infoOf(n).visibleNodes;
        if (planes[n] > maxPlanes) maxPlanes = planes[n];
      });
      return {
        mocks: ok, visible: visible, cobReg: det.length ? visible.length / det.length : null,
        cobEl: regEl ? visEl / regEl : null, planes: planes, maxPlanes: maxPlanes
      };
    }

    var layouts = projectLayouts(man), main = layouts[0];
    var stateMocks = layoutMocks(main);
    var mono = build(stateMocks.slice(0, 1));
    var monoStates = build(stateMocks);
    var multiNames;
    if (hasLayouts(man)) {
      multiNames = [];
      layouts.forEach(function (l) { multiNames = multiNames.concat(layoutMocks(l)); });
    } else {
      multiNames = stateMocks.slice();
      var shownKeys = new Set(monoStates.visible), byPath = new Map();
      scoped.forEach(function (x) { if (!byPath.has(x.path)) byPath.set(x.path, x); });
      det.forEach(function (d) {
        if (d.type !== 'tela' || shownKeys.has(d.key)) return;
        var rel = relPath(d.path);
        if (unreadable.indexOf(rel) >= 0) return;
        if (!(hasOwn.call(mocks, rel) && typeof mocks[rel] === 'string')) {
          texts[rel] = text(byPath.get(d.path));
        }
        multiNames.push(rel);
      });
    }
    var multi = build(multiNames);

    var estimates = {};
    [mono, monoStates, multi].forEach(function (m) {
      m.mocks.forEach(function (n) { estimates[n] = infoOf(n).visibleNodes; });
    });

    var lowConf = shell || det.some(function (d) { return d.lowConf; });
    return {
      regions: det.map(function (d) { return { key: d.key, kind: d.kind, name: d.name, el: d.el, lowConf: d.lowConf }; }),
      models: { mono: mono, monoStates: monoStates, multi: multi },
      sharedStates: sharedStates, unreadable: unreadable, estimates: estimates,
      confidence: inp.partial ? 'parcial' : lowConf ? 'baixa' : 'ok'
    };
  }

  // Verdict rules 0..4 from the model; gainPp = multi minus best single-layout coverage, in percentage points.
  function coverageVerdict(model) {
    var m = model.models, eps = 1e-9;
    var reg = function (x) { return x.cobReg === null ? 0 : x.cobReg; };
    var bestModel = reg(m.monoStates) > reg(m.mono) ? m.monoStates : m.mono;
    var best = reg(bestModel), gainPp = (reg(m.multi) - best) * 100;
    if (!model.regions.length) return { verdict: 'Indeterminado', rule: 0, split: false, gainPp: 0 };
    if (best + eps >= COVERAGE.MONO_MIN) {
      if (bestModel.maxPlanes <= COVERAGE.PLANES_MAX) return { verdict: 'Monovisual', rule: 2, split: false, gainPp: gainPp };
      return { verdict: 'Múltiplos layouts', rule: 4, split: true, gainPp: gainPp };
    }
    if (reg(m.multi) - best + eps >= COVERAGE.GAIN_MIN) return { verdict: 'Múltiplos layouts', rule: 3, split: false, gainPp: gainPp };
    return { verdict: 'Monovisual (layouts não ajudam)', rule: 3, split: false, gainPp: gainPp };
  }

  // Mock the implicit main must declare: the root mock, else the first state's (a layout without mock is rejected by projectLayouts).
  function implicitMainMock(man, main) {
    if (hasLayouts(man)) return null;
    return main.mock || (main.states.length ? main.states[0].mock : null);
  }

  // Layouts to declare: implicit main first, then one per screen that no mono-states mock shows.
  function suggestLayouts(model, man, files) {
    var base = trimSlashes(man && man.base), layouts = projectLayouts(man || {}), out = [], used = Object.create(null), declared = Object.create(null);
    layouts.forEach(function (l) {
      used[l.id.toLowerCase()] = true;
      layoutMocks(l).concat(l.mock ? [l.mock] : []).forEach(function (m) { declared[m] = true; });
    });
    // every declared id counts as taken, valid or not: the snippet pastes invalid entries raw and the user may fix them later
    if (man && Array.isArray(man.layouts)) man.layouts.forEach(function (l) {
      if (l && typeof l.id === 'string' && LAYOUT_ID.test(l.id)) used[l.id.toLowerCase()] = true;
    });
    var implicitMock = implicitMainMock(man, layouts[0]);
    if (!hasLayouts(man) && implicitMock) out.push({ id: 'main', name: layouts[0].name, mock: implicitMock });
    var shown = new Set(hasLayouts(man) ? model.models.multi.visible : model.models.monoStates.visible);
    model.regions.forEach(function (r) {
      if (r.kind !== 'tela' || r.el === null || shown.has(r.key)) return;
      var mock = base && r.key.indexOf(base + '/') === 0 ? r.key.slice(base.length + 1) : r.key;
      if (declared[mock]) return;
      var stem = mock.slice(mock.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '');
      var slug = stem.replace(/[^A-Za-z0-9_-]/g, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'layout';
      var id = slug;
      for (var n = 2; used[id.toLowerCase()]; n++) {
        var sfx = '-' + n;
        id = slug.slice(0, 40 - sfx.length).replace(/-+$/, '') + sfx;
      }
      used[id.toLowerCase()] = true;
      out.push({ id: id, name: stem || mock, mock: mock });
    });
    return out;
  }

  // Layouts block that is safe to paste into layers.json (the paste replaces the whole array): the declared layouts first,
  // then the suggested ones. `added` = suggested entries that declare a mock no current layout has, so the implicit `main` alone adds nothing.
  function layoutsSnippet(man, suggestion) {
    var layouts = projectLayouts(man || {}), known = Object.create(null), sug = Array.isArray(suggestion) ? suggestion : [];
    layouts.forEach(function (l) { layoutMocks(l).concat(l.mock ? [l.mock] : []).forEach(function (m) { known[m] = true; }); });
    var declared = hasLayouts(man) ? man.layouts : [], main = layouts[0], mainMock = implicitMainMock(man, main);
    var out = declared.concat(sug.map(function (l, i) {
      // an implicit main takes over the top-level states, which the layouts array would otherwise hide
      return !declared.length && i === 0 && l.id === 'main' && l.mock === mainMock && main.states.length ? Object.assign({}, l, { states: main.states }) : l;
    }));
    return { layouts: out, added: sug.filter(function (l) { return !known[l.mock]; }).length };
  }

  // ---------------------------------------------------------------- espalhar layouts (S9.1c)

  // Layout ids to show on the stage, in layers.json order; unknown ids drop, the active one always enters, 'all' = every layout.
  function spreadPicked(layouts, mode, picked, activeId) {
    var list = Array.isArray(layouts) ? layouts : [], want = Object.create(null), out = [];
    (Array.isArray(picked) ? picked : []).forEach(function (id) { want[id] = true; });
    list.forEach(function (l) {
      if (l && (mode === 'all' || want[l.id] || l.id === activeId)) out.push(l.id);
    });
    return out;
  }

  // X offset of each page: i * (pageW + gap), gap = dist (0-100, clamped) mapped linearly to 0-1 x pageW.
  function spreadOffsets(count, pageW, dist) {
    var d = Math.max(0, Math.min(100, Number(dist) || 0)), w = isFinite(pageW) && pageW > 0 ? pageW : 0, step = Math.min(w + w * d / 100, Number.MAX_VALUE), out = [];
    // overflow saturates at MAX_VALUE so the result never holds Infinity or NaN (0 * Infinity)
    for (var i = 0; i < count; i++) out.push(Math.min(i * step, Number.MAX_VALUE));
    return out;
  }

  // Shallow slice for LOD pages: nodes with depth <= maxDepth, same objects (ids kept), input untouched.
  function lodNodes(nodes, maxDepth) {
    var out = [];
    if (!Array.isArray(nodes) || !(maxDepth >= 0)) return out;
    for (var i = 0; i < nodes.length; i++) if (nodes[i] && nodes[i].depth <= maxDepth) out.push(nodes[i]);
    return out;
  }

  // Active plane count + every frozen layout's count; the caller warns when it exceeds COVERAGE.PLANES_MAX.
  function spreadPlaneTotal(activeCount, frozen) {
    var total = Number(activeCount) || 0, list = Array.isArray(frozen) ? frozen : [];
    for (var i = 0; i < list.length; i++) total += list[i] && Number(list[i].count) || 0;
    return total;
  }

  // Session payload for `spread`: a normalized copy (every field kept, cam included) while Espalhar is on with 2+ layouts, otherwise null (no key written).
  function spreadSessionEntry(spread, layoutCount) {
    if (!spread || !spread.on || !(layoutCount >= 2)) return null;
    var out = Object.assign({}, spread);
    out.on = true;
    out.mode = spread.mode === 'all' ? 'all' : 'pick';
    out.picked = Array.isArray(spread.picked) ? spread.picked.slice() : [];
    out.dist = Math.max(0, Math.min(100, Number(spread.dist) || 0));
    if (spread.cam && typeof spread.cam === 'object') out.cam = Object.assign({}, spread.cam);
    return out;
  }

  // ---------------------------------------------------------------- edicao entre layouts (S9.1d)

  // Identity of a shared-use group: same source, tag and leaf-ness (leaf = no children).
  function useKey(src, tag, leaf) {
    return String(src) + '|' + String(tag) + '|' + (leaf ? 1 : 0);
  }

  // Nodes sharing src + tag + leaf-ness (the app's grouping of an authored link); a node without src never counts.
  function countUses(nodes, src, tag, leaf) {
    if (!Array.isArray(nodes) || !src) return 0;
    var n = 0;
    for (var i = 0; i < nodes.length; i++) {
      var m = nodes[i];
      if (m && m.src === src && m.tag === tag && ((m.kids > 0) === !leaf)) n++;
    }
    return n;
  }

  // Where an undo step runs: 'here' (active or legacy step), 'switch' (another live layout), 'drop' (layout gone).
  function undoStepApplies(step, activeId, layoutIds) {
    if (!step) return 'drop';
    if (!step.layoutId || step.layoutId === activeId) return 'here';
    return Array.isArray(layoutIds) && layoutIds.indexOf(step.layoutId) >= 0 ? 'switch' : 'drop';
  }

  // Layout ids behind the stale paths (strings or {path}), unique, in order of first appearance.
  function staleLayouts(paths, stale) {
    var out = [];
    if (!paths || typeof paths !== 'object' || !Array.isArray(stale)) return out;
    var seen = Object.create(null);
    for (var i = 0; i < stale.length; i++) {
      var p = stale[i] && typeof stale[i] === 'object' ? stale[i].path : stale[i];
      var ids = typeof p === 'string' && Object.prototype.hasOwnProperty.call(paths, p) ? paths[p] : null;
      if (!Array.isArray(ids)) continue;
      for (var j = 0; j < ids.length; j++) if (!seen[ids[j]]) { seen[ids[j]] = true; out.push(ids[j]); }
    }
    return out;
  }

  // Draw mode per frozen layout: 'full' only for full entries while the plane total stays within max, else 'lod'.
  function spreadDrawPlan(activeCount, entries, max) {
    var list = Array.isArray(entries) ? entries : [], out = Object.create(null);
    var cap = typeof max === 'number' && isFinite(max) ? max : COVERAGE.PLANES_MAX;
    var fits = spreadPlaneTotal(activeCount, list) <= cap;
    for (var i = 0; i < list.length; i++) if (list[i]) out[list[i].id] = fits && list[i].full === true ? 'full' : 'lod';
    return out;
  }

  // Union of every layout's edits keyed by block (file#ord) or file|selector|conds, plus prop; the active layout wins, then the later one in `order`.
  // change.layoutId stamps are expected to equal their pending bucket id; conflicts compare one final `to` per origin layout.
  function mergeLayoutChanges(byLayout, activeId, order, patchSelFn) {
    var res = { changes: [], conflicts: [] };
    if (!byLayout || typeof byLayout !== 'object') return res;
    var ids = [], seenId = Object.create(null), i;
    var add = function (id) { if (!seenId[id] && id !== activeId) { seenId[id] = true; ids.push(id); } };
    (Array.isArray(order) ? order : []).forEach(function (id) { if (Array.isArray(byLayout[id])) add(id); });
    Object.keys(byLayout).forEach(function (id) { if (Array.isArray(byLayout[id])) add(id); });
    if (Array.isArray(byLayout[activeId])) ids.push(activeId);
    var groups = Object.create(null), keys = [];
    for (i = 0; i < ids.length; i++) {
      var list = byLayout[ids[i]];
      for (var j = 0; j < list.length; j++) {
        var c = list[j];
        if (!c) continue;
        // the selector sits between the first and the last '|' of src and may hold '|' itself
        var src = String(c.src), a = src.indexOf('|'), b = src.lastIndexOf('|');
        var file = a < 0 ? src : src.slice(0, a), own = a < 0 ? undefined : src.slice(a + 1, b > a ? b : src.length), sel = patchSelFn(c, ids[i]);
        // a change that writes into its block is that block's; a new selector is its own rule
        var inBlock = intoBlock(c, sel, own);
        // a new rule is identified by its conditions too
        var conds = c.conds && c.conds.length ? '|' + condsId(c.conds) : '';
        var key = (inBlock ? file + '#' + c.ord : file + '|' + sel + conds) + '|' + c.prop;
        var g = groups[key];
        if (!g) { g = groups[key] = { key: key, file: file, sel: sel, prop: c.prop, win: null, origins: [], parts: [], to: Object.create(null) }; keys.push(key); }
        var origin = c.layoutId || ids[i];
        g.win = { change: c, layoutId: origin };
        if (!(origin in g.to)) g.origins.push(origin);
        g.to[origin] = c.to;
        g.parts.push({ layoutId: ids[i], key: c.key }); // the bucket that stores it, whatever its stamp
      }
    }
    keys.forEach(function (key) {
      var g = groups[key], losers = [];
      var out = Object.assign({}, g.win.change);
      out.layoutId = g.win.layoutId;
      out.layouts = g.origins.slice();
      out.parts = g.parts;
      res.changes.push(out);
      g.origins.forEach(function (o) { if (o !== g.win.layoutId && g.to[o] !== g.win.change.to) losers.push({ layoutId: o, to: g.to[o] }); });
      if (losers.length) res.conflicts.push({ key: key, file: g.file, sel: g.sel, prop: g.prop, winner: { layoutId: g.win.layoutId, to: g.win.change.to }, losers: losers });
    });
    return res;
  }

  // A wrong value on a change's own target fails it; one only near a change is a side effect of the first that writes the property.
  function judgeProof(diffs) {
    var failed = Object.create(null), side = Object.create(null);
    diffs.forEach(function (d) {
      if (d.by != null) (failed[d.by] || (failed[d.by] = [])).push({ el: d.el, prop: d.prop, want: d.want, got: d.got });
      else if (d.near.length) (side[d.near[0]] || (side[d.near[0]] = [])).push({ el: d.el, prop: d.prop });
    });
    return { failed: failed, side: side };
  }

  // Drops the failing changes until the plan passes, then retries each one alone until none returns. `judge` is expensive: no plan is judged twice.
  function settleProof(keys, judge) {
    var on = keys.map(function () { return true; }), seen = Object.create(null), refused = Object.create(null), out = [];
    var has = Object.prototype.hasOwnProperty;
    var plan = function () { return keys.filter(function (k, i) { return on[i]; }); };
    function round() {
      // signature by position: keys carry user text
      var sig = on.map(Number).join(''), list = plan();
      var res = seen[sig] || (seen[sig] = list.length ? judge(list) : { failed: {}, side: {} }), bad = [];
      for (var i = 0; i < keys.length; i++) if (on[i] && has.call(res.failed, keys[i])) bad.push(i);
      return { res: res, bad: bad };
    }
    var drop = function (i) { on[i] = false; refused[keys[i]] = now.res.failed[keys[i]]; out.push(i); };
    var now = round();
    while (now.bad.length) { now.bad.forEach(drop); now = round(); }
    var side = now.res.side, back = true;
    var retry = function (i) {
      if (on[i]) return;
      on[i] = true;
      var next = round();
      if (!next.bad.length) { delete refused[keys[i]]; side = next.res.side; back = true; return; }
      on[i] = false;
      // the message shows the value seen against the plan in force
      if (has.call(next.res.failed, keys[i])) refused[keys[i]] = next.res.failed[keys[i]];
    };
    out.sort(function (a, b) { return a - b; });
    // one that returns can be what another needed
    while (back) { back = false; out.forEach(retry); }
    return { kept: plan(), refused: refused, side: side };
  }

  // ---------------------------------------------------------------- Light Table (?ui=mesa)

  // `c` is [table, panel, field, ink, secondary, line]; each selection color is [on light, on dark].
  var MESA_THEMES = Object.freeze({
    'Mesa de luz': { dark: false, c: ['#D3DCE1', '#F6F9FA', '#E4EBEE', '#13222C', '#465864', '#C5D0D6'] },
    'Linho': { dark: false, c: ['#D9D2C4', '#FBF9F4', '#EDE8DC', '#2B2519', '#655C4B', '#D2C9B6'] },
    'Papel': { dark: false, c: ['#DADADA', '#FFFFFF', '#EEEEEE', '#1B1B1B', '#555555', '#CFCFCF'] },
    'Sala escura': { dark: true, c: ['#16212A', '#212E37', '#2E3D47', '#ECF2F4', '#A9B8C0', '#3C4D58'] },
    'Ardósia': { dark: true, c: ['#1B2430', '#263241', '#344255', '#EDF1F6', '#ABB8C8', '#42526A'] },
    'Cinza quente': { dark: true, c: ['#221F1C', '#302C28', '#403B36', '#F3EFEA', '#B9B0A6', '#504A43'] },
    'Grafite': { dark: true, c: ['#1D1F23', '#2A2D32', '#383C42', '#EEF0F2', '#AEB4BB', '#464B52'] }
  });
  var MESA_SELS = Object.freeze({
    'Magenta': ['#C4154A', '#FF8CA9'],
    'Azul': ['#0B5CC2', '#7DB6FF'],
    'Laranja': ['#AC4800', '#FFA25C'],
    'Verde': ['#0E763C', '#6FDC9A']
  });
  var MESA_DEFAULTS = Object.freeze({ theme: 'Mesa de luz', follow: true, light: 'Mesa de luz', dark: 'Sala escura', sel: 'Magenta', size: 1,
    left: 272, right: 296, leftOpen: true, rightOpen: true, persp: 4200, depth: 62, camOpen: false, camX: 14, camY: 16,
    ramp: 'Espectro', list: 'niveis', onlyHits: true, hl: 0, others: 13, bones: 82, boneNames: true, boneFree: true, boneGroups: false });
  var MESA_RANGES = { size: [0.8, 1.3], left: [220, 520], right: [260, 560], persp: [900, 20000], depth: [1, 100], camX: [4, 4000], camY: [4, 4000],
    hl: [0, 100], others: [2, 100], bones: [0, 100] };
  var MESA_LISTS = Object.freeze({ niveis: true, arvore: true, regras: true });

  // The first `ui` parameter decides, as URLSearchParams.get does; only the exact value opens the new screen.
  function uiMode(search) { return new URLSearchParams(search || '').get('ui') === 'mesa' ? 'mesa' : 'atual'; }

  // Stored and imported preferences: known keys with an accepted value, the default for the rest, always a new object.
  function mesaPrefs(raw) {
    var src = raw || {}, out = {};
    Object.keys(MESA_DEFAULTS).forEach(function (k) {
      var v = src[k], def = MESA_DEFAULTS[k], range = MESA_RANGES[k], ok;
      if (range) { out[k] = typeof v === 'number' && isFinite(v) ? Math.min(range[1], Math.max(range[0], v)) : def; return; }
      if (typeof def === 'boolean') ok = typeof v === 'boolean';
      else if (k === 'sel') ok = typeof v === 'string' && dcHas(MESA_SELS, v);
      else if (k === 'ramp') ok = typeof v === 'string' && dcHas(LAYER_RAMPS, v);
      else if (k === 'list') ok = typeof v === 'string' && dcHas(MESA_LISTS, v);
      else ok = typeof v === 'string' && dcHas(MESA_THEMES, v) && (k === 'theme' || MESA_THEMES[v].dark === (k === 'dark'));
      out[k] = ok ? v : def;
    });
    return out;
  }

  // The theme on screen: the fixed one, or the light/dark pick that matches the system.
  function mesaTheme(prefs, sysDark) { return prefs.follow ? (sysDark ? prefs.dark : prefs.light) : prefs.theme; }

  function hexChannels(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }

  // WCAG relative luminance and contrast ratio of two '#RRGGBB' colors.
  function luminance(hex) {
    var c = hexChannels(hex).map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(hexA, hexB) {
    var a = luminance(hexA), b = luminance(hexB);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  // Layer colors, from level 0 to level 7.
  var LAYER_RAMPS = Object.freeze({
    'Espectro': Object.freeze(['#2A3580', '#2B529F', '#2776B4', '#1F93AB', '#2BA486', '#6DB458', '#B7BB3E', '#ECB430']),
    'Azul': Object.freeze(['#152A52', '#1D3D74', '#285497', '#386DB4', '#5187C8', '#70A2D7', '#93BCE4', '#B8D6F0']),
    'Alternada': Object.freeze(['#2A3580', '#B4541F', '#1F7F95', '#8A3F7E', '#2B8F5B', '#A88512', '#2776B4', '#7A4A2A'])
  });

  // Past the eight stops, the ordered ramps interpolate and the alternating one repeats.
  function rampColor(ramp, depth, maxDepth) {
    var stops = LAYER_RAMPS[ramp], last = stops.length - 1;
    if (maxDepth <= last) return stops[depth];
    if (ramp === 'Alternada') return stops[depth % stops.length];
    var p = depth * last / maxDepth, i = Math.floor(p);
    if (i >= last) return stops[last];
    var a = hexChannels(stops[i]), b = hexChannels(stops[i + 1]);
    return '#' + a.map(function (v, k) { return ('0' + Math.round(v + (b[k] - v) * (p - i)).toString(16)).slice(-2); }).join('').toUpperCase();
  }

  // Black or white text on `hex`, whichever contrasts more.
  function inkOn(hex) { return contrast(hex, '#000000') >= contrast(hex, '#FFFFFF') ? '#000000' : '#FFFFFF'; }

  // ---- search by value

  var VALUE_PROPS = Object.freeze(('color font-size line-height letter-spacing background-color border-top-color ' +
    'padding-top padding-right padding-bottom padding-left margin-top margin-right margin-bottom margin-left ' +
    'border-top-left-radius row-gap width height').split(' '));
  var VALUE_COLORS = Object.freeze({ 'color': true, 'background-color': true, 'border-top-color': true });
  var VALUE_INHERITED = Object.freeze({ 'color': true, 'font-size': true, 'line-height': true, 'letter-spacing': true });
  var VALUE_NAMES = Object.freeze({ 'border-top-left-radius': 'border-radius', 'border-top-color': 'border-color', 'row-gap': 'gap' });

  // What the search box holds: a color, a non-zero length, or neither (null).
  function valueQuery(text) {
    var s = String(text || '').trim();
    if (/^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgba?|hsla?|oklch)\(.*\))$/i.test(s)) return { kind: 'color', css: s };
    var m = /^([+-]?(\d+(\.\d+)?|\.\d+))(px|rem|em|%)$/i.exec(s);
    return m && Number(m[1]) !== 0 ? { kind: 'len', n: Number(m[1]), unit: m[4].toLowerCase() } : null;
  }

  function sameColor(a, b) {
    return !!a && !!b && a[3] !== 0 && a.every(function (v, i) { return Math.abs(v - b[i]) <= 1; });
  }

  // The properties of one element that hold the value of `query`, in VALUE_PROPS order.
  function valueProps(query, probe) {
    var computed = probe.computed, want = query.kind === 'color' ? probe.rgba(query.css) : null;
    var isPx = function (prop, n) {
      var c = valueQuery(computed[prop]);
      return !!c && c.unit === 'px' && Math.abs(c.n - n) <= 0.01;
    };
    return VALUE_PROPS.filter(function (prop) {
      if (dcHas(VALUE_INHERITED, prop) && !probe.hasText) return false;
      if (query.kind === 'color') {
        if (!dcHas(VALUE_COLORS, prop) || (prop === 'border-top-color' && !(parseFloat(computed['border-top-width']) > 0))) return false;
        return sameColor(probe.rgba(computed[prop]), want);
      }
      if (query.unit === 'px') return isPx(prop, query.n);
      var written = valueQuery(probe.written(prop));
      if (written && written.unit === query.unit && written.n === query.n) return true;
      return query.unit === 'rem' && prop !== 'width' && prop !== 'height' && isPx(prop, query.n * probe.rootPx);
    });
  }

  // `<property>: <typed text>`, folding the four sides into their shorthand.
  function valueLabel(props, text) {
    var box = function (p) { var m = /^(padding|margin)-/.exec(p); return m && m[1]; };
    var names = props.map(function (p) {
      var group = box(p);
      if (group && props.filter(function (q) { return box(q) === group; }).length > 1) return group;
      return dcHas(VALUE_NAMES, p) ? VALUE_NAMES[p] : p;
    }).filter(function (name, i, all) { return all.indexOf(name) === i; });
    return names[0] + ': ' + text + (names.length > 1 ? ' e mais ' + (names.length - 1) : '');
  }

  // ---- skeleton roles

  // { 'a b': 'x' } -> { a: 'x', b: 'x' }
  function wordMap(groups) {
    var out = {};
    Object.keys(groups).forEach(function (keys) { keys.split(' ').forEach(function (k) { out[k] = groups[keys]; }); });
    return Object.freeze(out);
  }
  var ARIA_ROLES = wordMap({
    'button': 'botão', 'link': 'link', 'img': 'imagem', 'heading': 'título', 'list': 'lista', 'listitem': 'item', 'navigation': 'navegação',
    'banner': 'cabeçalho', 'contentinfo': 'rodapé', 'main': 'conteúdo principal', 'complementary': 'lateral', 'form search': 'formulário',
    'textbox searchbox combobox checkbox radio slider': 'campo', 'table grid': 'tabela', 'row': 'linha da tabela',
    'cell gridcell columnheader': 'célula', 'dialog': 'diálogo', 'separator': 'linha'
  });
  var TAG_ROLES = wordMap({
    'h1 h2 h3 h4 h5 h6': 'título', 'ul ol dl': 'lista', 'li dt dd': 'item', 'button': 'botão', 'a': 'link', 'img svg canvas': 'imagem',
    'video': 'vídeo', 'iframe': 'página embutida', 'input select textarea': 'campo', 'label': 'rótulo', 'table': 'tabela',
    'thead tbody tfoot': 'parte da tabela', 'tr': 'linha da tabela', 'th td': 'célula', 'nav': 'navegação', 'header': 'cabeçalho',
    'footer': 'rodapé', 'main': 'conteúdo principal', 'form': 'formulário', 'fieldset': 'grupo de campos', 'aside': 'lateral',
    'section': 'seção', 'article': 'artigo', 'dialog': 'diálogo', 'p': 'texto', 'pre code': 'código', 'figure': 'figura',
    'figcaption': 'legenda', 'hr': 'linha'
  });

  // What an element is, in a few words: ARIA, then tag, then what its children and box say.
  function roleOf(f) {
    var role = f.role === 'none' || f.role === 'presentation' ? '' : f.role, label = (f.label || '').trim();
    if (dcHas(ARIA_ROLES, role)) return ARIA_ROLES[role];
    if (label || role) return label ? label.slice(0, 24) : role;
    if (dcHas(TAG_ROLES, f.tag)) return TAG_ROLES[f.tag];
    var kids = f.kids, n = kids.length;
    if (n >= 3 && kids.every(function (k) { return k.tag === kids[0].tag && k.name === kids[0].name; })) return 'lista de ' + n;
    if (!n && f.text) return 'texto';
    if (f.name && f.name !== f.tag) return f.name;
    if (n) return n > 1 ? 'grupo de ' + n : 'envolve ' + roleOf(kids[0]);
    if (Math.min(f.w, f.h) <= 2) return 'linha';
    return f.painted ? 'forma' : 'caixa';
  }

  // CSS variables of the Light Table, named without `--`.
  function mesaVars(prefs, sysDark) {
    var t = MESA_THEMES[mesaTheme(prefs, sysDark)], c = t.c, dark = t.dark, sel = MESA_SELS[prefs.sel][dark ? 1 : 0];
    var ok = dark ? '#26c281' : '#2f8f5f', err = dark ? '#ef5350' : '#c24a45';
    var rgb = function (hex) { return hexChannels(hex).join(','); };
    return {
      scheme: dark ? 'dark' : 'light', bg0: c[0], bg1: c[1], bg2: c[2], fg0: c[3], fg1: c[3], fg2: c[4], fg3: c[4], line1: c[5],
      acc: sel, sel: sel, selHover: sel, onSel: dark ? '#16212A' : '#FFFFFF', hlFg: c[3], bg1Rgb: rgb(c[1]), selRgb: rgb(sel),
      fs: String(prefs.size), shadow2: dark ? 'rgba(0,0,0,.45)' : 'rgba(19,34,44,.24)', ok: ok, err: err, okRgb: rgb(ok), errRgb: rgb(err)
    };
  }

  // The Plano slider (0..100): 0 lays the page flat, above it the planes are v * 2 px apart.
  function planeDepth(v) { return { flat: v === 0, spacing: 2 * Math.max(1, v) }; }
  // The Perspectiva slider (0..100) on a log scale: more of it brings the camera from 20000 px to 900 px.
  function perspOf(v) { return Math.round(900 * Math.pow(20000 / 900, (100 - v) / 100)); }
  function perspAt(px) { return Math.round(100 - 100 * Math.log(px / 900) / Math.log(20000 / 900)); }

  // Column widths in px for a window `vw` wide: the stage keeps 360 while it can; a collapsed column is a 46 px rail.
  function mesaCols(prefs, vw) {
    var left = prefs.leftOpen ? prefs.left : 46, right = prefs.rightOpen ? prefs.right : 46;
    var over = function () { return left + right + 360 - vw; };
    if (over() > 0 && prefs.rightOpen) right = Math.max(MESA_RANGES.right[0], right - over());
    if (over() > 0 && prefs.leftOpen) left = Math.max(MESA_RANGES.left[0], left - over());
    if (over() > 0) right = 46;
    if (over() > 0) left = 46;
    return { left: left, right: right };
  }

  var api = {
    safePath: safePath,
    unsafeAddress: unsafeAddress,
    normalizePath: normalizePath,
    projectBase: projectBase,
    projectRequest: projectRequest,
    openZip: openZip,
    zipRoot: zipRoot,
    parseSheet: parseSheet,
    layerNames: layerNames,
    specificity: specificity,
    compareSpec: compareSpec,
    buildIndex: buildIndex,
    buildOrigin: buildOrigin,
    commonBlocks: commonBlocks,
    matchBlocks: matchBlocks,
    resolveProp: resolveProp,
    wouldWin: wouldWin,
    ownRule: ownRule,
    editPlaces: editPlaces,
    editOrder: editOrder,
    varIndex: varIndex,
    findRule: findRule,
    ruleText: ruleText,
    declaredIn: declaredIn,
    patchCssAt: patchCssAt,
    patchCssAll: patchCssAll,
    DC_CODES: DC_CODES,
    mapDcTemplate: mapDcTemplate,
    styleDeclAt: styleDeclAt,
    styleDecls: styleDecls,
    patchAttrAt: patchAttrAt,
    checkDcMap: checkDcMap,
    patchDc: patchDc,
    scopeAst: scopeAst,
    FORCE_NAMES: FORCE_NAMES,
    forceMarks: forceMarks,
    isUtilitySheet: isUtilitySheet,
    deriveManifest: deriveManifest,
    shouldAutoCreate: shouldAutoCreate,
    checkOrigin: checkOrigin,
    isManualSource: isManualSource,
    staleFiles: staleFiles,
    hasUnsaved: hasUnsaved,
    sourceHash: sourceHash,
    contentHash: contentHash,
    writeLogText: writeLogText,
    WRITE_LOG_VERSION: WRITE_LOG_VERSION,
    restorePlan: restorePlan,
    requestsMarkdown: requestsMarkdown,
    getPending: getPending,
    setPending: setPending,
    PENDING_CAP: PENDING_CAP,
    validRequest: validRequest,
    uniqueKey: uniqueKey,
    validPendingChange: validPendingChange,
    validSelector: validSelector,
    editOf: editOf,
    inlineDelta: inlineDelta,
    pushSnapshot: pushSnapshot,
    lineDiff: lineDiff,
    pickWatched: pickWatched,
    dismissWatch: dismissWatch,
    staleBannerBox: staleBannerBox,
    citedSources: citedSources,
    watchGlobs: watchGlobs,
    compileGlob: compileGlob,
    globMatch: globMatch,
    globDirMayMatch: globDirMayMatch,
    layoutDrift: layoutDrift,
    staleKind: staleKind,
    projectStates: projectStates,
    pickState: pickState,
    projectLayouts: projectLayouts,
    pickLayout: pickLayout,
    layoutPendingKey: layoutPendingKey,
    stateMapKey: stateMapKey,
    interactionsFor: interactionsFor,
    mergeLayoutRequests: mergeLayoutRequests,
    touchLayoutEntries: touchLayoutEntries,
    clearLayoutEntries: clearLayoutEntries,
    snapshotOriginCovered: snapshotOriginCovered,
    hostAttrsFromHtml: hostAttrsFromHtml,
    snapshotCapture: snapshotCapture,
    maskedSheets: maskedSheets,
    placeDeadWarning: placeDeadWarning,
    layoutBackupPaths: layoutBackupPaths,
    viewCuller: viewCuller,
    overviewFit: overviewFit,
    groupPlanesByZ: groupPlanesByZ,
    branchZ: branchZ,
    inBranchOf: inBranchOf,
    ancestorAt: ancestorAt,
    branchOf: branchOf,
    ctxMenuModel: ctxMenuModel,
    treeWindow: treeWindow,
    treeSlots: treeSlots,
    movedSince: movedSince,
    deadInteractions: deadInteractions,
    attrAction: attrAction,
    attrIsOn: attrIsOn,
    attrToggle: attrToggle,
    MENU_TIMING: MENU_TIMING,
    menuStep: menuStep,
    ACTIONS: ACTIONS,
    SHORTCUTS: SHORTCUTS,
    keyAction: keyAction,
    tooltip: tooltip,
    CFG_KEYS: CFG_KEYS,
    APPEARANCE_DEFAULTS: APPEARANCE_DEFAULTS,
    readConfig: readConfig,
    writeConfig: writeConfig,
    migrateConfig: migrateConfig,
    exportConfig: exportConfig,
    importConfig: importConfig,
    COVERAGE: COVERAGE,
    coverageScope: coverageScope,
    cssHiddenSelectors: cssHiddenSelectors,
    htmlRegions: htmlRegions,
    scanScriptMarkers: scanScriptMarkers,
    coverageModel: coverageModel,
    coverageVerdict: coverageVerdict,
    suggestLayouts: suggestLayouts,
    layoutsSnippet: layoutsSnippet,
    spreadPicked: spreadPicked,
    spreadOffsets: spreadOffsets,
    lodNodes: lodNodes,
    spreadPlaneTotal: spreadPlaneTotal,
    spreadSessionEntry: spreadSessionEntry,
    useKey: useKey,
    countUses: countUses,
    undoStepApplies: undoStepApplies,
    staleLayouts: staleLayouts,
    spreadDrawPlan: spreadDrawPlan,
    mergeLayoutChanges: mergeLayoutChanges,
    judgeProof: judgeProof,
    settleProof: settleProof,
    MESA_THEMES: MESA_THEMES,
    MESA_SELS: MESA_SELS,
    MESA_RANGES: MESA_RANGES,
    MESA_DEFAULTS: MESA_DEFAULTS,
    uiMode: uiMode,
    mesaPrefs: mesaPrefs,
    mesaTheme: mesaTheme,
    mesaVars: mesaVars,
    mesaCols: mesaCols,
    planeDepth: planeDepth,
    perspOf: perspOf,
    perspAt: perspAt,
    contrast: contrast,
    LAYER_RAMPS: LAYER_RAMPS,
    rampColor: rampColor,
    inkOn: inkOn,
    VALUE_PROPS: VALUE_PROPS,
    valueQuery: valueQuery,
    valueProps: valueProps,
    valueLabel: valueLabel,
    roleOf: roleOf
  };

  root.LayersCore = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
