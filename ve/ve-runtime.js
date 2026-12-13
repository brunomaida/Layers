/*! ve-runtime.js · VE runtime: lays a saved visual-edit state on the page (one stylesheet, moved and copied elements, texts).
 * No UI, no dependency. Every visitor runs only this; the editor (ve-editor.js) loads for the owner on demand.
 *
 *   VE.apply(state, { scopes: { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' }, css: true })
 *                                  idempotent: run it again after the host re-renders (a language change, a rebuilt part)
 *   host = VE.around(host, after?) a function that re-renders page parts runs on the page's own structure, the edits laid after
 *   VE.css(state, scopes)          the stylesheet alone, pure: node uses it to bake a release
 *   VE.norm(state) · VE.count(state) · VE.state() · VE.rt (the engine, for ve-editor.js)
 *   VE.isCp(key) · VE.cpKey(key, id)   a copy's key ([data-ccm-d="<hsh>-<id>"]) and its test (a key inside a copy too); pure, used by ve-editor.js's VE.review
 *
 * State v4 (ve-state.schema.json): { v, els, pat, del, ord, mov, dup: { b|d|m: { key: ... } }, txt, orig, lab, sty, use, fp };
 * v2 and v3 files read as they are. Keys: tag:nth-child paths anchored at the nearest [data-ve-id] or unique id.
 * A draft may also hold tx: { id: { s: selector, v: { lang: text } } }, site texts waiting for approval (only the editor writes and
 * previews them; apply and css ignore them; never in a published state).
 *
 * Plug / release (build.py): python3 build.py               runtime + adapter inline, editor as ve/ files (EDITOR = True)
 *                            python3 build.py --no-editor   runtime only: the page renders style.json, no editor
 *                            python3 build.py --release     dist/index.html: CSS baked, state inline, no editor, no style.json
 */
(function (g) {
  'use strict';
  const VE = g.VE = g.VE || {};
  const SCS = ['b', 'd', 'm'], PFX = ':root:not(#_e) ', NX = ':not([data-ccm-x])';
  const MQ0 = { d: '(min-width: 981px)', m: '(max-width: 980px)' };
  const BAGS = ['els', 'pat', 'del', 'ord', 'mov', 'dup'];
  const newState = () => ({ v: 4, els: { b: {}, d: {}, m: {} }, pat: { b: {}, d: {}, m: {} }, del: { b: {}, d: {}, m: {} }, ord: { b: {}, d: {}, m: {} }, mov: { b: {}, d: {}, m: {} }, dup: { b: {}, d: {}, m: {} }, txt: {}, orig: {}, lab: {}, sty: {}, use: {}, fp: {} });
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const okMov = (m) => m && typeof m.to === 'string' && Number.isInteger(m.i) && m.i >= 0;
  const okDup = (a) => Array.isArray(a) && a.length && a.every((n) => Number.isInteger(n) && n > 0);
  function norm(o) {   // v2 files read as they are (no mov, no dup); v3 too (no sty, no use)
    const e = newState(); if (!isObj(o)) return e;
    for (const b of ['els', 'pat', 'del', 'ord']) for (const sc of SCS) if (o[b] && isObj(o[b][sc])) e[b][sc] = o[b][sc];
    for (const [b, ok] of [['mov', okMov], ['dup', okDup]]) for (const sc of SCS) if (o[b] && isObj(o[b][sc])) for (const k in o[b][sc]) if (ok(o[b][sc][k])) e[b][sc][k] = o[b][sc][k];
    for (const b of ['txt', 'orig', 'lab', 'fp']) if (isObj(o[b])) e[b] = o[b];
    if (isObj(o.sty)) for (const id in o.sty) { const s = o.sty[id]; if (isObj(s) && typeof s.n === 'string') e.sty[id] = { n: s.n, b: isObj(s.b) ? s.b : {}, d: isObj(s.d) ? s.d : {}, m: isObj(s.m) ? s.m : {} }; }
    if (isObj(o.use)) for (const k in o.use) { const a = Array.isArray(o.use[k]) ? o.use[k].filter((id) => id in e.sty) : []; if (a.length) e.use[k] = a; }
    if (isObj(o.tx)) { const tx = normTx(o.tx); if (Object.keys(tx).length) e.tx = tx; }   // last key, and only with a valid entry: a state without it keeps the same form
    return e;
  }
  function normTx(o) {   // draft site texts: id -> { s: selector, v: { lang: text } }
    const tx = {};
    for (const id in o) {
      const x = o[id]; if (!isObj(x) || typeof x.s !== 'string' || !isObj(x.v)) continue;
      const v = Object.fromEntries(Object.entries(x.v).filter(([, t]) => typeof t === 'string'));
      if (Object.keys(v).length) tx[id] = { s: x.s, v };
    }
    return tx;
  }
  function count(e) {   // one per property, hidden element, order, move, copy set, text attribute, draft site text, style use and style value
    let n = 0;
    for (const sc of SCS) {
      for (const b of ['els', 'pat']) for (const k in e[b][sc]) n += Object.keys(e[b][sc][k]).length;
      for (const b of ['del', 'ord', 'mov', 'dup']) n += Object.keys(e[b][sc]).length;
      for (const id in e.sty) n += Object.keys(e.sty[id][sc]).length;
    }
    for (const k in e.txt) n += Object.keys(e.txt[k]).length;
    for (const k in e.use) n += e.use[k].length;
    for (const id in e.tx) n += Object.keys(e.tx[id].v).length;
    return n;
  }
  // the properties the editor writes: nothing else reaches the stylesheet
  const PROPS = new Set(['margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'gap',
    'border-width', 'border-style', 'border-color', 'border-radius', 'color', 'background-color', 'fill', 'stroke', 'font-size', 'font-weight', 'font-family',
    'letter-spacing', 'line-height', 'text-align', 'text-transform', 'white-space', 'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height',
    'display', 'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'grid-template-columns', 'grid-template-rows', 'flex-basis', 'flex-grow', 'flex-shrink',
    'opacity', 'box-shadow', 'visibility', 'translate', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'align-self', 'justify-self']);
  const clean = (v) => String(v).replace(/[;{}<>]/g, '').trim();
  const hsh = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
  const isCp = (k) => k.startsWith('[data-ccm-d=');   // a copy's key and a key inside it
  const cpKey = (k, id) => `[data-ccm-d="${hsh(k)}-${id}"]`;
  const hasStruct = (e) => SCS.some((sc) => Object.keys(e.mov[sc]).length || Object.keys(e.dup[sc]).length);
  const rwk = (k, rw) => (rw ? k.replace(/:nth-child\((\d+)\)/g, `:nth-child($1 of ${NX})`) : k);
  function alts(k, e, rw) {   // the key as written, and under each moved ancestor (any scope) by that ancestor's anchor
    const out = [rwk(k, rw)];
    for (const sc of SCS) for (const s in e.mov[sc]) if (s.includes(' > ') && k.startsWith(s) && (k.length === s.length || k.startsWith(' > ', s.length))) {
      const a = `[data-ccm-m="${hsh(s)}"]${rwk(k.slice(s.length), rw)}`; if (!out.includes(a)) out.push(a);
    }
    return out;
  }
  function css(e, scopes) {   // without structure or styles the output is the v2 one, byte for byte
    const MQ = Object.assign({}, MQ0, scopes || {}), RW = hasStruct(e);
    let out = '';
    const S = (k) => alts(k, e, RW).map((a) => PFX + a).join(','), nc = (n) => (RW ? `:nth-child(${n} of ${NX})` : `:nth-child(${n})`), last = RW ? `:nth-last-child(1 of ${NX})` : ':last-child';
    for (const sc of SCS) {
      let s = '';
      const decl = (o) => Object.keys(o || {}).filter((p) => PROPS.has(p)).map((p) => `${p}:${clean(o[p])} !important`).join(';');
      const rule = (k, o) => { const d = decl(o); if (d) s += `${S(k)}{${d}}\n`; };
      for (const id in e.sty) { const ks = Object.keys(e.use).filter((k) => e.use[k].includes(id)), d = decl(e.sty[id][sc]); if (ks.length && d) s += `${ks.map(S).join(',')}{${d}}\n`; }   // named styles first: the element's own edits win
      for (const k in e.pat[sc]) rule(k, e.pat[sc][k]);
      for (const k in e.els[sc]) rule(k, e.els[sc][k]);
      for (const k in e.del[sc]) s += `${S(k)}{display:none !important}\n`;
      for (const k in e.ord[sc]) { const o = e.ord[sc][k], qs = alts(k, e, RW).map((a) => `${PFX}${a}:has(> ${nc(o.n)}${last})`); if (o.disp) s += `${qs.join(',')}{${o.disp}}\n`; o.order.forEach((n, i) => { s += `${qs.map((q) => `${q} > ${nc(n)}`).join(',')}{order:${i} !important}\n`; }); }
      if (s) out += sc === 'b' || !MQ[sc] ? s : `@media ${MQ[sc]} {\n${s}}\n`;
    }
    return out;
  }
  Object.assign(VE, { newState, norm, count, css, PROPS, SCS, hsh, clean, isCp, cpKey });
  if (typeof document === 'undefined') return;   // node: the release bake needs css() alone

  // ---------- the engine on the page ----------
  const R = VE.rt = { e: newState(), gen: 0, RW: false, MQ: MQ0, css: true, AP: new Map(), CPM: new Map(), ORIG: new WeakMap(), hooks: [], PFX, NX };
  let PH = matchMedia(MQ0.m), sheet = null;
  const SVGNS = 'http://www.w3.org/2000/svg', STATE = /^(is-|s-)|^(active|on|in|open|sel|hl|rv|live)$/;
  const isSvg = (e) => e.namespaceURI === SVGNS;
  const tagOf = (e) => (isSvg(e) && /[A-Z]/.test(e.localName) ? '*' : e.localName);
  const cls = (e) => [...e.classList].filter((c) => !STATE.test(c));
  const kidsOf = (p) => [...p.children].filter((c) => !c.hasAttribute('data-ccm-x'));   // the editor's own nodes (a moved element, a copy) are not counted: no other key shifts
  const uniq = (d, q) => { try { return d.querySelectorAll(q).length === 1; } catch (e) { return false; } };
  function keyOf(el) {   // tag:nth-child path anchored at the nearest copy, moved element, [data-ve-id] or unique id
    const d = el.ownerDocument, seg = [];
    for (let e = el; e && e !== d.body && e !== d.documentElement; e = e.parentElement) {
      const ca = e.getAttribute('data-ccm-d'); if (ca) { seg.unshift(`[data-ccm-d="${ca}"]`); return seg.join(' > '); }
      if (e.hasAttribute('data-ccm-m')) for (const [k, r] of R.AP) if (r.el === e) { seg.unshift(k); return seg.join(' > '); }   // a moved element keeps its source key
      const vi = e.getAttribute('data-ve-id'); if (vi && /^[\w-]+$/.test(vi) && uniq(d, `[data-ve-id="${vi}"]`)) { seg.unshift(`[data-ve-id="${vi}"]`); return seg.join(' > '); }
      if (e.id && /^[A-Za-z][\w-]*$/.test(e.id) && uniq(d, '#' + e.id)) { seg.unshift('#' + e.id); return seg.join(' > '); }
      const p = e.parentElement; if (!p) return '';
      seg.unshift(`${tagOf(e)}:nth-child(${kidsOf(p).indexOf(e) + 1})`);
    }
    seg.unshift('body'); return seg.join(' > ');
  }
  const find = (k) => { for (const a of alts(k, R.e, R.RW)) { try { const el = document.querySelector(a); if (el) return el; } catch (e) { /* not a selector */ } } return null; };
  function applyCss() {
    R.RW = hasStruct(R.e); R.gen++;
    if (!R.css) return;
    if (!sheet) { sheet = document.createElement('style'); sheet.id = 'ccm-ed'; document.head.appendChild(sheet); }
    const s = css(R.e, R.MQ); if (sheet.textContent !== s) sheet.textContent = s;
  }
  // texts: an element's own text node, or its lines (text and <br>), and its attributes; the originals kept to restore
  const TXA = ['t', 'aria-label', 'title', 'alt', 'placeholder'];
  const ownText = (el) => [...el.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim()) || null;
  function txMode(el) {
    const ks = [...el.childNodes].filter((n) => n.nodeType !== 8);
    if (ks.length && ks.every((n) => n.nodeType === 3 || n.nodeName === 'BR') && ks.some((n) => n.nodeType === 3 && n.nodeValue.trim())) return 'lines';
    return ownText(el) ? 'own' : null;
  }
  const linesOf = (nodes) => nodes.filter((n) => n.nodeType !== 8).map((n) => (n.nodeType === 3 ? n.nodeValue.replace(/\s+/g, ' ') : '\n')).join('').split('\n').map((s) => s.trim()).join('\n');
  function textOf(el) { const m = txMode(el); return m === 'lines' ? linesOf([...el.childNodes]) : m === 'own' ? ownText(el).nodeValue.trim() : ''; }
  function origText(el) { const m = R.ORIG.get(el); if (m && 't' in m) return m.m === 'lines' ? linesOf(m.t) : String(m.t).trim(); return textOf(el); }
  function putText(el, mem, v) {
    if (mem.m === 'own') {
      const n = mem.n && mem.n.parentNode === el ? mem.n : ownText(el); if (!n) return;
      const w = (/^\s/.test(mem.t) ? ' ' : '') + v.replace(/\s*\n\s*/g, ' ') + (/\s$/.test(mem.t) ? ' ' : ''); if (n.nodeValue !== w) n.nodeValue = w; mem.n = n; return;
    }
    if (txMode(el) === 'lines' && linesOf([...el.childNodes]) === v) return;
    const out = []; v.split('\n').forEach((s, i) => { if (i) out.push(document.createElement('br')); if (s) out.push(document.createTextNode(s)); });
    el.replaceChildren(...out);
  }
  function applyTxt() {
    const E = R.e;
    for (const k in E.txt) {
      const el = find(k); if (!el) continue;
      const o = E.txt[k], mem = R.ORIG.get(el) || {};
      for (const a of TXA) {
        if (o[a] == null) continue;
        if (a === 't') {
          if (!('t' in mem)) { const m = txMode(el); if (!m) continue; mem.m = m; if (m === 'lines') mem.t = [...el.childNodes].map((n) => n.cloneNode(true)); else { mem.n = ownText(el); mem.t = mem.n.nodeValue; } }
          putText(el, mem, String(o.t));
        } else { if (!(a in mem)) mem[a] = el.getAttribute(a); if (el.getAttribute(a) !== o[a]) el.setAttribute(a, o[a]); }
      }
      R.ORIG.set(el, mem);
    }
  }
  function restoreTxt(k) {
    const el = find(k), mem = el && R.ORIG.get(el); if (!mem) return;
    for (const a in mem) {
      if (a === 'm' || a === 'n') continue;
      if (a === 't') { if (mem.m === 'own') { const n = mem.n && mem.n.parentNode === el ? mem.n : ownText(el); if (n) n.nodeValue = mem.t; } else el.replaceChildren(...mem.t.map((n) => n.cloneNode(true))); }
      else if (mem[a] == null) el.removeAttribute(a); else el.setAttribute(a, mem[a]);
    }
    R.ORIG.delete(el);
  }
  const restoreAllTxt = (keys) => (keys || Object.keys(R.e.txt)).forEach(restoreTxt);

  // structure: moves (a hidden placeholder keeps the source slot) and copies, for the current width
  const cur = () => (PH.matches ? 'm' : 'd');
  function cpSrc(k) {   // a copy's key: its original's key, the scope that holds it and its id
    const m = /^\[data-ccm-d="([a-z0-9]+)-(\d+)"\]$/.exec(k); if (!m) return null;
    for (const sc of SCS) for (const s in R.e.dup[sc]) if (hsh(s) === m[1] && R.e.dup[sc][s].includes(+m[2])) return { k: s, sc, id: +m[2] };
    return null;
  }
  const nextCounted = (n) => { let x = n.nextElementSibling; while (x && x.hasAttribute('data-ccm-x')) x = x.nextElementSibling; return x; };
  function unMove(r) {
    if (r.ph.isConnected) r.ph.replaceWith(r.el); else r.el.remove();   // the source rendered again: this one is stale
    r.el.removeAttribute('data-ccm-m'); if (!r.cp) r.el.removeAttribute('data-ccm-x');
  }
  function doMove(k, m) {
    const t = find(m.to); let r = R.AP.get(k);
    if (!r) {
      const el = find(k); if (!el || !t || el === t || el.contains(t) || el.hasAttribute('data-ccm-m')) return;
      const ph = document.createElement('ccm-ph'), cp = el.hasAttribute('data-ccm-x'); ph.hidden = true; if (cp) ph.setAttribute('data-ccm-x', '');
      el.before(ph); el.setAttribute('data-ccm-x', ''); el.setAttribute('data-ccm-m', hsh(k)); R.AP.set(k, r = { el, ph, cp });
    }
    if (!t || r.el.contains(t)) return;
    const ref = kidsOf(t)[m.i] || null;
    if (r.el.parentElement !== t || nextCounted(r.el) !== ref) t.insertBefore(r.el, ref);
  }
  function mkCopy(src, a) {   // no ids, no text bindings: its text is its own (edited by element), the original's at each render
    const n = src.cloneNode(true);
    n.querySelectorAll('ccm-ph').forEach((p) => p.remove());
    [n, ...n.querySelectorAll('*')].forEach((x) => ['id', 'data-e', 'data-t', 'data-ve-id', 'contenteditable', 'data-ccm-m', 'data-ccm-x', 'data-ccm-d', 'aria-current'].forEach((at) => x.removeAttribute(at)));
    ['top', 'left', 'right', 'bottom', 'inset', 'order', 'translate', 'grid-area', 'grid-row', 'grid-column'].forEach((p) => n.style.removeProperty(p));   // the page's own placement of the original stays with it
    n.setAttribute('data-ccm-x', ''); n.setAttribute('data-ccm-d', a); return n;
  }
  function doDup(k, ids) {
    const src = find(k); if (!src) return; let prev = src;
    ids.forEach((id) => {
      const a = `${hsh(k)}-${id}`; let n = R.CPM.get(a);
      if (n && !n.isConnected) n = null;
      if (n && n.hasAttribute('data-ccm-m')) return;   // a copy moved elsewhere stays there
      if (!n) { n = mkCopy(src, a); R.CPM.set(a, n); }
      if (prev.nextElementSibling !== n) prev.after(n);
      prev = n;
    });
  }
  function applyDom() {   // idempotent: only what differs from the wanted structure is touched
    const E = R.e, AP = R.AP, CPM = R.CPM;
    if (!R.RW && !AP.size && !CPM.size) return;
    const c = cur(), mv = Object.assign({}, E.mov.b, E.mov[c]), dw = {};
    ['b', c].forEach((sc) => { for (const k in E.dup[sc]) dw[k] = (dw[k] || []).concat(E.dup[sc][k]); });
    for (const [k, r] of AP) if (!(k in mv) || !r.ph.isConnected) { unMove(r); AP.delete(k); }
    const keep = new Set(); for (const k in dw) dw[k].forEach((id) => keep.add(`${hsh(k)}-${id}`));
    for (const [a, n] of CPM) if (!keep.has(a) || !n.isConnected) { for (const [k, r] of AP) if (r.el === n) { r.ph.remove(); AP.delete(k); } n.remove(); CPM.delete(a); }
    const ks = Object.keys(mv);
    ks.filter((k) => !isCp(k)).forEach((k) => doMove(k, mv[k]));
    for (const k in dw) doDup(k, dw[k]);
    ks.filter(isCp).forEach((k) => doMove(k, mv[k]));
  }
  function unDom() { for (const r of R.AP.values()) unMove(r); R.AP.clear(); for (const n of R.CPM.values()) n.remove(); R.CPM.clear(); }
  function applyAll() { applyCss(); applyDom(); applyTxt(); }
  const ph = document.createElement('style'); ph.textContent = 'ccm-ph{display:none!important}'; document.head.appendChild(ph);
  // the page renders parts again (language, a stage, a drawer): texts and structure follow; the editor's hooks after
  let moRaf = 0;
  const busy = () => Object.keys(R.e.txt).length || R.RW || R.AP.size || R.CPM.size;
  new MutationObserver(() => { if (!busy() && !R.hooks.length) return; cancelAnimationFrame(moRaf); moRaf = requestAnimationFrame(() => { applyDom(); applyTxt(); R.hooks.forEach((h) => h('dom')); }); }).observe(document.body, { childList: true, subtree: true });   // the editor's overlay lives under <html>: its redraws stay out
  const onMq = () => { if (R.RW || R.AP.size || R.CPM.size) { applyDom(); applyTxt(); R.hooks.forEach((h) => h('mq')); } };
  PH.addEventListener('change', onMq);
  Object.assign(R, { keyOf, find, alts: (k, e) => alts(k, e || R.e, R.RW), kidsOf, cls, isSvg, tagOf, cur, isCp, cpKey, cpSrc, nextCounted, txMode, textOf, origText, ownText, restoreTxt, restoreAllTxt,
    applyCss, applyDom, applyTxt, applyAll, unDom, sheet: () => sheet, set(e) { R.e = e; } });

  VE.apply = function (state, opts) {   // the state, normalised; the same state again only lays the structure and texts again
    if (opts) {
      if (opts.scopes) { R.MQ = Object.assign({}, MQ0, opts.scopes); if (PH.media !== R.MQ.m && R.MQ.m) { PH.removeEventListener('change', onMq); PH = matchMedia(R.MQ.m); PH.addEventListener('change', onMq); } }
      if ('css' in opts) R.css = opts.css !== false;
    }
    if (state !== undefined && state !== R.e) { restoreAllTxt(); R.e = norm(state); }
    applyAll(); return R;
  };
  VE.around = (fn, after) => function () {   // the page renders on its own structure; the edits are laid again right after
    const s = R.AP.size || R.CPM.size; if (s) unDom();
    const out = fn.apply(this, arguments);
    if (s || R.RW) applyDom();
    if (after) after();
    return out;
  };
  VE.state = () => R.e;
  const c0 = VE.count; VE.count = (e) => c0(e || R.e);
})(typeof window !== 'undefined' ? window : globalThis);
