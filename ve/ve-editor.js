/*! ve-editor.js · VE editor: the owner's visual editor UI on top of ve-runtime.js. Select any element and change its box,
 * colours, type, size, layout, position, order and structure, for every width, desktop only or phone only; a layer tree of
 * the page by part, an exploded 3D view of its layers, on-canvas controls (toolbar, + and − on grids, lists, rows and tables),
 * named styles, undo and redo, a change list, export, import. Loaded on demand: visitors never run it. No dependency.
 *
 * Drop in ve-runtime.js (inline, every visitor), then for the owner load ve-editor.css + ve-editor.js and call:
 *
 *   const ed = VE.mount({
 *     root: '#page',                       // the editable area: moves, copies and order stay inside it (default body)
 *     pages: '#page > section',            // optional: the page's parts, the roots of the layer tree (default: root's children)
 *     pageNav: { current: () => 0, go: (i) => {}, label: (i) => 'Intro', inner: '.inner' },   // optional: a part engine
 *     // pageNav.show, optional: (el) => true | false | Promise opens what hides el (slide, tab, menu, non-modal dialog); false = it
 *     // cannot. Asked on every pick in the tree: do nothing when el is on screen, never change the saved state or the element order
 *     scopes: { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' },   // "both", "desktop only", "phone only"
 *     own: '#my-toolbar',                  // the host's own UI: never selectable
 *     models: [['Title', 'h2'], ...],      // the page's text styles: right-click menu, toolbar, the Modelos list
 *     tokens: () => ['--accent'],          // colour tokens tried first when a picked colour equals a theme value
 *     text: { get: (el, lang) => string | null, set: (el, value, lang) => {}, langs: () => ['pt', 'en'], note: '', marks: (el) => boolean,
 *             key: (el) => string | null, preview: (el, value | null, lang) => {} },
 *                                          // optional: texts bound to a translation table (get null = not bound)
 *                                          // get: the durable value only, never a preview or a pending write
 *                                          // set: without review on each edit; with review only on "Aprovar e publicar", before
 *                                          // publish, once per language of each marked entry, value normalized (VE.review.normText:
 *                                          // runs of spaces as one, trimmed), the form the host stores. Export-only never calls it
 *                                          // key, optional: the table key or null (one draft entry per key, "used in N", stable ids);
 *                                          // without it ids come from keyOf and each element has its own entry
 *                                          // preview, optional: shows a draft value on the owner's page without writing it (null
 *                                          // removes it); get never sees it and host re-renders keep it. Without it the page
 *                                          // shows the published value and the text list ("Só textos") says so
 *                                          // marks, optional: true = the page renders ==phrase== in this bound text ("Destacar trecho").
 *                                          // The click also calls marks and get on ancestors: both must accept any element (false / null
 *                                          // where there is no text); an inner and an outer element reporting the same text are one text
 *     store: { load: () => Promise<state|null>, save: (state) => Promise,   // the state to edit; keep it at once (without review: publish it)
 *              published: () => Promise<state|null>, publish: (state) => Promise | false,   // optional, both or none: see "Draft and publish"
 *              consumed: () => string | null | Promise },   // optional, export-only (publish: false)
 *     canEdit: () => Promise<boolean>,     // asked when the editor opens
 *     onRender: (cb) => {},                // optional: call cb after the host re-renders (the panel follows)
 *     onToggle: (on) => {}, onState: () => {}, onLayout: () => {},   // optional: opened/closed; count changed; panel resized
 *     lang: () => 'pt', legacyLang: 'pt',   // optional: the page's language now; the one older edits (no fingerprint) were made in
 *     whole: '.demo', structures: '.timeline', snap: 'section, header, footer', fonts: [...], uiKey: 've' });   // optional
 *
 *   ed.toggle(on?) → Promise (still on when an open text field cannot be written) · ed.on() · ed.count() · ed.json() · ed.css() · ed.refresh() · ed.select(el)
 *   ed.capture({ prev }) → Promise<{ file, report }>: the page's texts as "ve-texts/1" and a Markdown report, panel open or
 *     closed, without changing anything. prev = an earlier file (marks "edited" and "stale"). now = the published values;
 *     drafts go only in "Exportar textos" (in "Revisar"). Rejects when the published version cannot be read
 *   VE.ed: the object the last VE.mount returned, for the console and tools/ve-texts.mjs (guide in docs/text-capture.md)
 *
 * Right-click lists the layers under the pointer (L0 its part … Ln); Shift + right-click opens the position controls. Edits whose
 * element is gone or changed are flagged ("N a confirmar") from each key's fingerprint (fp), never dropped on their own.
 *
 * The host makes room for the panel with what the editor puts on <html>: .is-edx while open, .edx-left when docked left,
 * --edx-l / --edx-r (the panel's room on each side; 0 on phones, where it is a bottom sheet). A page in normal flow can add:
 *   html.is-edx body { margin-left: var(--edx-l); margin-right: var(--edx-r); }
 *
 * Draft and publish: with BOTH store.published and store.publish the edits stay a draft in this browser and "Revisar" lists what differs
 * from the published state; without them load/save work as before (save publishes). publish: false (that value, with published) turns on
 * the same review in export-only mode (below). With them the host must guarantee:
 *   load()      the draft kept by save, re-read on every call (a new object); null = none; rejects when it cannot be read. Required for the draft to come back
 *   save(state) keeps the draft only; never publishes
 *   published() what the visitors see; null = never published; rejects (never null) when unreadable or corrupt
 *   publish(s)  resolves only once the state and the texts passed to text.set before it are live (durable); rejects only after withdrawing a pending send
 * Visitors must never be given the draft (the page applies the draft for the owner, the published state for everyone else).
 * publish(s) may receive a partial state: the published one plus the changes marked in "Revisar". The stored draft stays whole.
 * Site texts wait in the draft (state.tx) and never reach a published state. Once publish resolves or rejects, the editor re-reads
 * text.get: what the host now holds leaves the draft, the rest stays there as unconfirmed.
 * Export-only (publish: false): the page cannot publish. "Aprovar e publicar" is gone and "Exportar" is the main action; its list also has
 * state (the published one plus the marked changes) and base (VE.hsh(VE.review.form(published))). "Importar do texto" refuses a list.
 *   consumed()  the exportedAt of the list the page was built from; null = none (a rejection counts as null)
 * When it names an export of this browser, that state becomes the draft's base; an unknown one warns while there is a draft.
 * Interface keys in localStorage, none in the v4 state:
 *   <uiKey>.draftBase  hash of the published state the draft came from
 *   <uiKey>.base       that state itself, valid only while its hash is draftBase: it shows what left the published layer
 *   <uiKey>.off        rids of the unmarked parent rows (everything starts marked)
 *   <uiKey>.sent       export-only: [{ at, state }] of the last 5 exports
 *   <uiKey>.seen       export-only: the consumed() value already dealt with
 * "Exportar" in "Revisar" writes a "ve-changes/1" list; docs/aplicar-no-fonte.md takes it to the source and trims the layer
 * (tools/ve-trim.mjs).
 * A plain HTML page gets all of this from tools/ve-inject.mjs (adapters/generic.js, export-only): guide in docs/embutir.md.
 *
 * VE.review (pure, no DOM; defined before the editor mounts, so Vitest can load it):
 *   diff(pub, draft, site) → rows {op: add|change|remove, kind, scope, sel, ...}; pub null = empty state; lab, orig and the like never count
 *     (fp does, as a "ref" row; a published fp without x matches by signature and language)
 *     site, optional = { id: { lang: text } }: what the host holds, normalized. One "site-text" row {id, key, lang, from, to} per language
 *     of draft.tx that differs from it (from = site, else the draft's orig); pub.tx never counts
 *   normText(value) → the form a site text is compared in: runs of spaces as one, trimmed; null = ''
 *   group(rows, pub, draft) → [{ row, children }]: rows under a created or removed copy or style follow their parent; a site text never does
 *   revert(pub, draft, rows) → { state, txt }: the draft with those rows back at the published value (deep copies; the DOM is untouched)
 *   nextId(draft, pub, key) → the next copy id of key: 1 + the biggest in the draft and in pub, so an id never comes back
 *   form(state) → JSON.stringify(VE.norm(state)): the one comparison form (queue, hash)
 *   summary(state, mq) → the readable change list (labels and display only, never compared)
 *   keysOf(state) → Set of every element key the state edits
 *   split(pub, draft, off, site) → { state, rows, lost, leaked, k, m, texts }: what publishing only the marked groups sends; off = rids
 *     of the unmarked parent rows; state never has tx; rows = diff(pub, state); texts = the marked "site-text" rows, for text.set
 *     k of m groups marked; the rule order goes only when every group but the site texts is marked
 *     lost = marked rows that would not go, leaked = unmarked rows that would (site texts aside): with either one the editor refuses to publish
 *     with a text unmarked, what is not already public goes without page snippets (fp.x, lab, an order's rotulo, a copy's txt orig)
 *   list(pub, next, rows, mq) → { format: 've-changes/1', exportedAt, media, changes, styles }: the export of rows with the raw
 *     values of next; pub = the published state from before; ref, rule-order and move-home rows have nothing to apply and stay out
 *   listed(rows) → whether list() would have any change
 *   entries(state) → Map of eid → value, the leaves of a state; an eid is the rid of diff, except that a copy has one per id
 *   drop(state, eids) → a new state without those entries; a copy takes everything inside it, a style left empty goes too
 *   trim(state, applied) → { state, kept: [{ rid, why: 'missing' | 'changed' | 'partial' }] }: without what a ve-changes/1 list
 *     says is in the source; a copy leaves whole, a style use only with all its values and a value only with all its uses
 *   rebase(base, pub, draft) → { gone, clash, onlyLost }: eids that left base → pub and the draft still has, as they were (gone)
 *     or edited since (clash); onlyLost = pub has no new or changed entry and no new or renamed style
 *
 * VE.keys (pure, no DOM; defined before the editor mounts, so Vitest can load it):
 *   BIND → the ordered table [{ id, key, ctrl, alt, shift, need, not, arg, hint }]; ctrl = Ctrl or Meta; a modifier left out is not checked
 *     key = e.key lowercased ('escape', 'arrowup'); the table is read-only: hints are computed once
 *   resolve(e, ctx) → the entry a keydown means, or null: the asking, typing, menu and drag guards first, then the first match in BIND
 *     ctx = { asking, typing, menu, drag, x3, inOwn, noNudge, sel, clip, rvAsk, confirm }, all booleans
 *   hint(id) → the key name shown in the UI hints ('Ctrl+D', 'Esc'); undefined when the action has none
 *
 * VE.mark (pure, no DOM; defined before the editor mounts, so Vitest can load it):
 *   mark(value, start, end) → null | { op: 'add'|'remove', value, start, end }: wraps the selection in ==phrase==, or removes the mark
 *     that holds it; value = the new text, start and end = the phrase in it, without the ==
 *     a mark is /==([^=\s](?:[^=]*[^=\s])?)==/g, the contract with the host that renders it
 *     null: nothing selected but spaces; outside a mark (its == count as inside): a selection with = in it, cutting a mark or
 *     containing one; a removal that would form another mark from stray = signs
 *
 * VE.texts (pure, no DOM; defined before the editor mounts, so Vitest can load it):
 *   norm = VE.review.normText
 *   kindOf({ attr, near, value, inList, chipCls }) → 'btn'|'link'|'chip'|'label'|'head'|'text'|'sym'|'attr'
 *     attr other than 't' = 'attr'; then near ('btn'|'link'|'label'|'head'|null, read by the caller from the element or an
 *     ancestor); then 'chip' for chipCls, or inList with up to 32 characters; 'sym' = only arrows, digits, / and spaces
 *   fold(tree) → tree | null; tree = { name, own?, kids: [tree | { leaf: true, ... }] }: a node without own text and with a
 *     single non-leaf child joins it ('a › b'); a branch without a leaf goes; the input is not changed
 *   ids(nodes) → copies of the nodes { veId, key, sel }, in document order, with id and uses: id = veId, else 't:key#n'
 *     (n = occurrence of the key, from 1), else sel with stable: false; uses = nodes with the same key, null without key
 *   merge(prev, nodes) → the nodes { id, attr, now: { lang: text }, fp } with base and st, matched to prev (a ve-texts/1
 *     or null) by id, then by fp (s, l and a non-empty x), always with the same attr: base = prev's, else now; a draft the
 *     node lacks stays from prev; st 'edited' when a language of now differs from base, else ''. Unmatched prev nodes
 *     follow as st 'stale'. Another prev format, or a prev node without a string id and an object base, throws
 *   extract(ctx) → { parts: [{ i, label, sel }], nodes, tree }: the page's texts, read from the DOM (needs VE.rt at call time)
 *     ctx = { parts, outer: Element[], label(i), skip(el) → leave el and its subtree out, keyOf, text: A.text | null,
 *     langs: string[] ([null] without langs()), lang: the page's now, notree: RegExp over tag names }
 *     node = { id, stable?, sel, part (-1 outside the parts), path, tag, kind, attr, src: 'site'|'livre', key, uses, el, empty? }
 *     tree[i] = fold of parts[i] (null without texts), tree[parts.length] = the outer one; a leaf is { leaf: true, n: node index }
 *
 * Plug, unplug and release: see ve-runtime.js and build.py.
 */
(function (g) {
  'use strict';
  const VE = g.VE; if (!VE) return;

  // ---------- VE.review: the published state against the draft, pure (no DOM): the diff, its groups and the revert ----------
  VE.review = (() => {
    const SCS = VE.SCS, has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
    const eq = (a, b) => a === b || (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x, i) => eq(x, b[i]))
      : isObj(a) && isObj(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => has(b, k) && eq(a[k], b[k])));
    const cl = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
    const bare = (v) => (isObj(v) && v.order ? { ...v, rotulo: '' } : v), alike = (a, b) => eq(bare(a), bare(b));   // an order's label is no value
    const sameFp = (a, b) => eq(a, b) || (!!b && b.x === undefined && a.s === b.s && a.l === b.l);   // a published fp without x had its text withheld
    const form = (x) => JSON.stringify(VE.norm(x));
    const keys = (a, b) => { const o = Object.keys(a || {}); for (const k of Object.keys(b || {})) if (!a || !has(a, k)) o.push(k); return o; };
    const get = (o, k) => (o && has(o, k) ? o[k] : undefined);
    const nm = (e, id) => (e.sty[id] || {}).n || id;
    const mvTx = (e, m) => (m ? `${e.lab[m.to] || m.to} · posição ${m.i + 1}` : '');
    const fpTx = (f) => (f ? f.s + (f.x ? ' · ' + String(f.x).slice(0, 30) : '') : '');
    const usedIds = (e) => { const s = new Set(); for (const k in e.use) e.use[k].forEach((id) => s.add(id)); return s; };
    const counted = (e, u, id) => has(e.sty, id) && (u.has(id) || SCS.some((sc) => Object.keys(e.sty[id][sc] || {}).length > 0));
    const eidOf = (kind, scope, sel, prop, id = '') => JSON.stringify([kind, scope, sel, prop, id]);
    const normText = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();   // the one form a site text is compared in
    const tableKey = (id) => (id[0] === '@' ? null : id);   // a tx entry id: the host's table key, or '@' + the element key
    function cutTx(D, id, lang) {   // one language of a draft site text and its original; an emptied entry and bag go too
      delete D.orig['tx|' + id + '|' + lang];
      const v = D.tx?.[id]?.v; if (!v) return;
      delete v[lang];
      if (!Object.keys(v).length) delete D.tx[id];
      if (!Object.keys(D.tx).length) delete D.tx;
    }

    // ---- the readable change list: labels and display only, never compared ----
    function summary(e, mq) {
      const out = [];
      for (const sc of SCS) {
        for (const [bag, kind] of [['els', 'css'], ['pat', 'css-todos-iguais']]) for (const k in e[bag][sc]) for (const p in e[bag][sc][k]) out.push({ kind, scope: sc, media: mq[sc] || '', sel: k, label: e.lab[k] || '', prop: p, from: e.orig[sc + '|' + k + '|' + p] ?? '', to: e[bag][sc][k][p] });
        for (const k in e.del[sc]) out.push({ kind: 'hide', scope: sc, media: mq[sc] || '', sel: k, label: e.lab[k] || '', prop: 'display', from: '', to: 'none' });
        for (const k in e.ord[sc]) { const o = e.ord[sc][k]; out.push({ kind: 'order', scope: sc, media: mq[sc] || '', sel: k, label: o.rotulo || '', prop: 'order', from: (o.orig || []).join(','), to: o.order.join(',') }); }
        for (const k in e.mov[sc]) { const m = e.mov[sc][k]; out.push({ kind: 'move', scope: sc, media: mq[sc] || '', sel: k, label: e.lab[k] || '', prop: 'bloco', from: '', to: `${e.lab[m.to] || m.to} · posição ${m.i + 1}`, target: m.to, index: m.i }); }
        for (const k in e.dup[sc]) out.push({ kind: 'copy', scope: sc, media: mq[sc] || '', sel: k, label: e.lab[k] || '', prop: 'cópias', from: '0', to: String(e.dup[sc][k].length), ids: e.dup[sc][k].slice() });
        for (const id in e.sty) for (const p in e.sty[id][sc]) out.push({ kind: 'style-def', scope: sc, media: mq[sc] || '', sel: id, label: 'estilo ' + e.sty[id].n, prop: p, from: '', to: e.sty[id][sc][p] });
      }
      for (const k in e.txt) for (const a in e.txt[k]) out.push({ kind: 'text', scope: 'b', media: '', sel: k, label: e.lab[k] || '', prop: a === 't' ? 'text' : a, from: e.orig['txt|' + k + '|' + a] ?? '', to: e.txt[k][a] });
      for (const k in e.use) e.use[k].forEach((id) => out.push({ kind: 'style', scope: 'b', media: '', sel: k, label: e.lab[k] || '', prop: 'estilo', from: '', to: (e.sty[id] || {}).n || id, id }));
      for (const id in e.tx) for (const lang in e.tx[id].v) out.push({ kind: 'site-text', scope: 'b', media: '', sel: e.tx[id].s, id, lang, label: 'Texto do site · ' + (tableKey(id) || e.tx[id].s) + (lang === 'null' ? '' : ' · ' + lang.toUpperCase()), prop: 'text', from: e.orig['tx|' + id + '|' + lang] ?? '', to: e.tx[id].v[lang] });
      return out;
    }
    function keysOf(e) {   // every element key the state edits
      const out = new Set();
      for (const sc of SCS) { for (const b of ['els', 'del', 'dup', 'ord']) for (const k in e[b][sc]) out.add(k); for (const k in e.mov[sc]) { out.add(k); out.add(e.mov[sc][k].to); } }
      for (const k in e.txt) out.add(k); for (const k in e.use) out.add(k);
      return out;
    }

    // ---- diff: one row per entry that differs (published a, draft b) ----
    const opOf = (a, b) => (a === undefined ? 'add' : b === undefined ? 'remove' : 'change');
    const each = (pa, da, same, fn) => {   // the keys of both sides; fn gets the ones that differ
      for (const k of keys(da, pa)) { const a = get(pa, k), b = get(da, k); if (a === undefined || b === undefined || !same(a, b)) fn(k, a, b, opOf(a, b)); }
    };
    const allKeys = (o) => Object.keys(o).filter((k) => Object.keys(o[k]).length);
    const sameOrder = (a, b) => { const x = a.filter((k) => b.includes(k)), y = b.filter((k) => a.includes(k)); return x.every((k, i) => k === y[i]); };
    function ruleOrder(P, D) {   // the common keys, or the properties of a common key, in another order
      const u = [usedIds(P), usedIds(D)], both = Object.keys(D.sty).filter((id) => counted(P, u[0], id) && counted(D, u[1], id));
      if (!sameOrder(Object.keys(P.sty).filter((id) => both.includes(id)), Object.keys(D.sty).filter((id) => both.includes(id)))) return true;
      for (const sc of SCS) {
        for (const bag of ['els', 'pat']) {
          if (!sameOrder(allKeys(P[bag][sc]), allKeys(D[bag][sc]))) return true;
          for (const k in D[bag][sc]) if (has(P[bag][sc], k) && !sameOrder(Object.keys(P[bag][sc][k]), Object.keys(D[bag][sc][k]))) return true;
        }
        for (const id of both) if (!sameOrder(Object.keys(P.sty[id][sc] || {}), Object.keys(D.sty[id][sc] || {}))) return true;
      }
      return false;
    }
    function diff(pub, draft, site) {
      const P = pub || VE.newState(), D = draft || VE.newState(), out = [];
      const add = (kind, op, scope, sel, prop, from, to, x) => out.push({ rid: JSON.stringify([kind, scope, sel, prop, (x && x.id) || '']), kind, op, scope, sel, prop, ...x, from, to });
      for (const sc of SCS) {
        for (const [bag, kind] of [['els', 'css'], ['pat', 'css-todos-iguais']]) {
          each(P[bag][sc], D[bag][sc], () => false, (k) => each(get(P[bag][sc], k), get(D[bag][sc], k), eq, (p, a, b, op) => add(kind, op, sc, k, p, a ?? D.orig[sc + '|' + k + '|' + p] ?? P.orig[sc + '|' + k + '|' + p] ?? '', b ?? '')));
        }
        each(P.del[sc], D.del[sc], () => true, (k, a, b, op) => add('hide', op, sc, k, 'display', a === undefined ? '' : 'none', b === undefined ? '' : 'none'));
        each(P.ord[sc], D.ord[sc], (a, b) => a.n === b.n && eq(a.order, b.order) && (a.disp || '') === (b.disp || ''),
          (k, a, b, op) => add('order', op, sc, k, 'order', (a ? a.order : (b.orig || [])).join(','), b ? b.order.join(',') : ''));
        each(P.mov[sc], D.mov[sc], (a, b) => a.to === b.to && a.i === b.i, (k, a, b, op) => add('move', op, sc, k, 'bloco', mvTx(P, a), mvTx(D, b), { target: (b || a).to }));
        each(P.dup[sc], D.dup[sc], eq, (k, a, b, op) => add('copy', op, sc, k, 'cópias', a ? String(a.length) : '', b ? String(b.length) : ''));
        each(P.sty, D.sty, () => false, (id) => each(get(get(P.sty, id), sc), get(get(D.sty, id), sc), eq, (p, a, b, op) => add('style-def', op, sc, id, p, a ?? '', b ?? '')));
      }
      each(P.txt, D.txt, () => false, (k) => each(get(P.txt, k), get(D.txt, k), eq, (a, x, y, op) => add('text', op, 'b', k, a === 't' ? 'text' : a, x ?? D.orig['txt|' + k + '|' + a] ?? P.orig['txt|' + k + '|' + a] ?? '', y ?? '')));
      for (const id in D.tx) for (const lang in D.tx[id].v) {   // draft site texts against what the host holds (site); P.tx never counts
        const to = D.tx[id].v[lang], from = site?.[id]?.[lang] ?? D.orig['tx|' + id + '|' + lang] ?? '';
        if (normText(to) !== normText(from)) out.push({ rid: eidOf('site-text', 'b', id, lang), kind: 'site-text', op: 'change', scope: 'b', sel: D.tx[id].s, prop: 'text', id, key: tableKey(id), lang, from, to });
      }
      each(P.use, D.use, () => false, (k) => {
        const pa = P.use[k] || [], da = D.use[k] || [];
        for (const id of new Set([...da, ...pa])) if (pa.includes(id) !== da.includes(id)) add('style', da.includes(id) ? 'add' : 'remove', 'b', k, 'estilo', pa.includes(id) ? nm(P, id) : '', da.includes(id) ? nm(D, id) : '', { id });
      });
      const up = usedIds(P), ud = usedIds(D);
      for (const id of new Set([...Object.keys(D.sty), ...Object.keys(P.sty)])) {
        const cp = counted(P, up, id), cd = counted(D, ud, id);
        if ((cp || cd) && !(cp && cd && P.sty[id].n === D.sty[id].n)) add('style-name', cp ? (cd ? 'change' : 'remove') : 'add', 'b', id, 'nome', cp ? P.sty[id].n : '', cd ? D.sty[id].n : '');
      }
      const kp = keysOf(P);
      for (const k of keysOf(D)) if (kp.has(k) && D.fp[k] !== undefined && !sameFp(D.fp[k], P.fp[k])) add('ref', 'change', 'b', k, 'fp', fpTx(P.fp[k]), fpTx(D.fp[k]));
      if (ruleOrder(P, D)) add('rule-order', 'change', 'b', '', '', '', '');
      return out;
    }

    // ---- group: edits inside a copy, and the parts of a style, follow their parent row ----
    const under = (pf) => (k) => k === pf || k.startsWith(pf + ' > ');
    const copyIds = (P, D, r) => { const a = get(P.dup[r.scope], r.sel) || [], b = get(D.dup[r.scope], r.sel) || []; return [a.filter((i) => !b.includes(i)), b.filter((i) => !a.includes(i))]; };   // [taken out, added]
    const movesInto = (P, D, u) => {   // the moves, in either state, whose target sits under the copy: group and revert share it
      const out = new Set();
      for (const sc of SCS) for (const k of keys(D.mov[sc], P.mov[sc])) if (u((get(D.mov[sc], k) || { to: '' }).to) || u((get(P.mov[sc], k) || { to: '' }).to)) out.add(sc + k);
      return out;
    };
    function group(rows, pub, draft) {
      const P = pub || VE.newState(), D = draft || VE.newState(), parent = new Map(), kids = new Map();
      const give = (root, r) => {   // r joins root with the rows it had already gathered
        const sub = kids.get(r) || []; kids.delete(r); parent.set(r, root); sub.forEach((x) => parent.set(x, root));
        kids.set(root, [...(kids.get(root) || []), r, ...sub]);
      };
      const copies = rows.filter((r) => r.kind === 'copy').sort((a, b) => a.sel.length - b.sel.length);
      for (const c of copies) {
        const root = parent.get(c) || c, [gone, made] = copyIds(P, D, c), homes = new Set();
        for (const id of [...gone, ...made]) {
          const u = under(VE.cpKey(c.sel, id)), into = movesInto(P, D, u);
          for (const r of rows) if (r !== c && !parent.has(r) && r.kind !== 'site-text' && (u(r.sel) || (r.kind === 'move' && into.has(r.scope + r.sel)))) give(root, r);   // a site text is no edit of the copy
          if (!gone.includes(id)) continue;
          for (const sc of SCS) for (const k in D.mov[sc]) {
            const m = D.mov[sc][k];
            if (u(m.to) && !rows.some((r) => r.kind === 'move' && r.scope === sc && r.sel === k) && !homes.has(sc + k)) { homes.add(sc + k); give(root, { rid: JSON.stringify(['move-home', sc, k, 'bloco', '']), kind: 'move-home', op: 'change', scope: sc, sel: k, prop: 'bloco', target: m.to, from: mvTx(D, m), to: '' }); }
          }
        }
      }
      for (const s of rows.filter((r) => r.kind === 'style-name' && r.op !== 'change')) for (const r of rows) if (!parent.has(r) && ((r.kind === 'style' && r.id === s.sel) || (r.kind === 'style-def' && r.sel === s.sel))) give(s, r);
      return rows.filter((r) => !parent.has(r)).map((r) => ({ row: r, children: kids.get(r) || [] }));
    }

    // ---- revert: a deep copy of the draft with the chosen rows back at the published value; never touches either input ----
    const at = (o, p) => p.reduce((x, k) => (x == null ? undefined : x[k]), o);
    const reorder = (dv, pv) => { if (!isObj(pv)) return dv; const o = {}; for (const k of Object.keys(pv)) if (has(dv, k)) o[k] = dv[k]; for (const k of Object.keys(dv)) if (!has(o, k)) o[k] = dv[k]; return o; };
    function revert(pub, draft, rows) {
      const P = pub || VE.newState(), before = draft || VE.newState(), D = cl(before), T = new Set();
      const kBefore = keysOf(before), pf = (r) => (r.kind === 'css' ? 'els' : 'pat');
      const touch = (p) => { if (p.length) T.add(JSON.stringify(p)); };   // only an object whose key set changed is rebuilt in published order
      const put = (o, p, k, v) => { if (!has(o, k)) touch(p); o[k] = v; };
      const drop = (o, p, k) => { if (has(o, k)) { touch(p); delete o[k]; } };
      const sync = (p) => {   // the entry at p takes the published value, or goes
        const pv = at(P, p), last = p[p.length - 1], up = p.slice(0, -1);
        if (pv !== undefined) { let o = D; up.forEach((k, i) => { if (!isObj(o[k])) put(o, up.slice(0, i), k, {}); o = o[k]; }); put(o, up, last, cl(pv)); }
        else { const par = at(D, up); if (isObj(par)) drop(par, up, last); }
      };
      const prune = (p) => { const o = at(D, p); if (isObj(o) && !Object.keys(o).length) drop(at(D, p.slice(0, -1)), p.slice(0, -1), p[p.length - 1]); };
      const revertCopy = (r) => {
        const [gone, made] = copyIds(P, D, r), todo = [...gone, ...made].map((id) => VE.cpKey(r.sel, id)), seen = new Set();
        while (todo.length) {   // a copy inside the copy goes or comes back with it
          const pfx = todo.pop(); if (seen.has(pfx)) continue; seen.add(pfx);
          const u = under(pfx), into = movesInto(P, D, u), uo = (o) => { const s = o.slice(o.indexOf('|') + 1); return s.startsWith(pfx + '|') || s.startsWith(pfx + ' > '); };
          const swap = (bag, sc, test) => {   // what sits under the copy goes; the published one comes back
            const d = sc ? D[bag][sc] : D[bag], p = sc ? P[bag][sc] : P[bag], at0 = sc ? [bag, sc] : [bag];
            for (const k of Object.keys(d)) if (test(k)) { if (has(p, k)) d[k] = cl(p[k]); else drop(d, at0, k); }
            for (const k of Object.keys(p)) if (test(k)) put(d, at0, k, cl(p[k]));
          };
          for (const sc of SCS) for (const e of [D, P]) for (const k of Object.keys(e.dup[sc])) if (u(k)) e.dup[sc][k].forEach((id) => todo.push(VE.cpKey(k, id)));
          for (const sc of SCS) {
            for (const bag of ['els', 'del', 'ord', 'mov', 'dup']) swap(bag, sc, u);
            for (const x of into) if (x[0] === sc) { const k = x.slice(1); if (has(P.mov[sc], k)) put(D.mov[sc], ['mov', sc], k, cl(P.mov[sc][k])); else drop(D.mov[sc], ['mov', sc], k); }   // moves into the copy follow the published
          }
          for (const bag of ['txt', 'use', 'lab', 'fp']) swap(bag, null, u);
          swap('orig', null, uo);
        }
        sync(['dup', r.scope, r.sel]);
      };
      const styleOf = (id) => { if (!D.sty[id] && P.sty[id]) put(D.sty, ['sty'], id, { n: P.sty[id].n, b: {}, d: {}, m: {} }); return D.sty[id]; };
      let ordered = false;
      const one = (r) => {
        switch (r.kind) {
          case 'css': case 'css-todos-iguais': sync([pf(r), r.scope, r.sel, r.prop]); prune([pf(r), r.scope, r.sel]); break;
          case 'hide': sync(['del', r.scope, r.sel]); break;
          case 'order': sync(['ord', r.scope, r.sel]); break;
          case 'move': sync(['mov', r.scope, r.sel]); break;
          case 'text': { const a = r.prop === 'text' ? 't' : r.prop; sync(['txt', r.sel, a]); prune(['txt', r.sel]); break; }
          case 'style': {
            const want = (P.use[r.sel] || []).includes(r.id), arr = (D.use[r.sel] || []).filter((x) => x !== r.id);
            if (want) arr.push(r.id);
            if (arr.length) put(D.use, ['use'], r.sel, arr); else drop(D.use, ['use'], r.sel);
            break;
          }
          case 'style-def': if (styleOf(r.sel)) { sync(['sty', r.sel, r.scope, r.prop]); } break;
          case 'style-name':
            if (r.op === 'add') {
              if (P.sty[r.sel]) D.sty[r.sel] = cl(P.sty[r.sel]); else drop(D.sty, ['sty'], r.sel);
              for (const k of Object.keys(D.use)) { const a = D.use[k].filter((x) => x !== r.sel); if (a.length) D.use[k] = a; else drop(D.use, ['use'], k); }
            } else if (r.op === 'remove') {
              put(D.sty, ['sty'], r.sel, cl(P.sty[r.sel]));
              for (const k in P.use) if (P.use[k].includes(r.sel) && !(D.use[k] || []).includes(r.sel)) put(D.use, ['use'], k, [...(D.use[k] || []), r.sel]);
            } else if (styleOf(r.sel)) D.sty[r.sel].n = P.sty[r.sel].n;
            break;
          case 'ref': sync(['fp', r.sel]); sync(['lab', r.sel]); break;
          case 'site-text': cutTx(D, r.id, r.lang); break;   // the published value is the host's: nothing to copy back
          case 'rule-order': ordered = true; break;
          default: break;   // move-home: the copy comes back with its own row
        }
      };
      rows.filter((r) => r.kind === 'copy').forEach(revertCopy);
      rows.filter((r) => r.kind !== 'copy').forEach(one);
      const kp = keysOf(P);
      for (const k of keysOf(D)) {   // a key that comes back takes its published label, fingerprint and originals; one still edited keeps its own
        if (kBefore.has(k) || !kp.has(k)) continue;
        for (const bag of ['lab', 'fp']) if (has(P[bag], k)) D[bag][k] = cl(P[bag][k]);
        for (const o of Object.keys(P.orig)) if ([...SCS.map((sc) => `${sc}|${k}|`), `txt|${k}|`].some((x) => o.startsWith(x))) D.orig[o] = cl(P.orig[o]);
      }
      if (ordered) for (const sc of SCS) {
        for (const bag of ['els', 'pat']) { touch([bag, sc]); for (const k of Object.keys(D[bag][sc])) touch([bag, sc, k]); }
        touch(['sty']); for (const id of Object.keys(D.sty)) touch(['sty', id, sc]);   // rule-order: every rule list back in published order
      }
      for (const p of [...T].map((x) => JSON.parse(x)).sort((a, b) => b.length - a.length)) { const v = at(D, p); if (isObj(v)) at(D, p.slice(0, -1))[p[p.length - 1]] = reorder(v, at(P, p)); }
      const state = VE.norm(D);
      return { state, txt: Object.keys(before.txt).filter((k) => !eq(before.txt[k], state.txt[k])) };
    }

    // 1 + the biggest id of a copy of key, in any scope of the draft and of the published state: an id never comes back
    function nextId(draft, pub, key) {
      let m = 0;
      for (const e of [draft, pub]) if (e && e.dup) for (const sc of SCS) for (const n of get(e.dup[sc], key) || []) if (n > m) m = n;
      return m + 1;
    }

    // ---- mute: a page snippet may quote an unmarked text (an ancestor, a copy), so only what is already public keeps its words ----
    const noText = (t) => { const s = String(t || ''), i = s.indexOf(' · '); return i < 0 ? '' : s.slice(0, i + 3); };   // labOf without the snippet
    function mute(pub, S) {
      const P = pub || VE.newState();
      for (const k in S.fp) if (!eq(S.fp[k], get(P.fp, k))) { const { x, ...f } = S.fp[k]; S.fp[k] = f; }
      for (const k in S.lab) if (S.lab[k] !== get(P.lab, k)) { const t = noText(S.lab[k]); if (t) S.lab[k] = t; else delete S.lab[k]; }
      for (const sc of SCS) for (const k in S.ord[sc]) { const o = S.ord[sc][k], was = get(P.ord[sc], k); if (o.rotulo && o.rotulo !== (was && was.rotulo)) o.rotulo = noText(o.rotulo); }
      for (const o in S.orig) if (o.startsWith('txt|[data-ccm-d=') && S.orig[o] !== get(P.orig, o)) delete S.orig[o];   // a copy's original is cloned from the page
      return S;
    }

    // ---- split: what publishing only the marked groups sends; off = rids of the unmarked parent rows ----
    const withKids = (groups) => groups.flatMap((g) => [g.row, ...g.children]);
    const without = (a, b) => { const s = new Set(b.map((r) => r.rid)); return a.filter((r) => !s.has(r.rid)); };
    function split(pub, draft, off, site) {
      const no = new Set(off), all = diff(pub, draft, site), order = all.filter((r) => r.kind === 'rule-order');
      const groups = group(all, pub, draft).filter((g) => g.row.kind !== 'rule-order');
      const on = groups.filter((g) => !no.has(g.row.rid)), m = groups.length, k = on.length;
      const orderGoes = groups.every((g) => g.row.kind === 'site-text' || !no.has(g.row.rid));   // a site text holds no rule
      const left = [...withKids(groups.filter((g) => no.has(g.row.rid))), ...(orderGoes ? [] : order)];
      let state = k < m ? revert(pub, draft, left).state : VE.norm(cl(draft || VE.newState()));   // norm alone shares the bags
      if (left.some((r) => r.kind === 'text')) state = mute(pub, state);
      delete state.tx;   // a site text reaches the host by text.set, never inside the published state
      for (const o in state.orig) if (o.startsWith('tx|')) delete state.orig[o];
      const texts = on.filter((g) => g.row.kind === 'site-text').map((g) => g.row);
      const rows = diff(pub, state), marked = [...withKids(on).filter((r) => r.kind !== 'move-home' && r.kind !== 'site-text'), ...(orderGoes ? order : [])];
      return { state, rows, lost: without(marked, rows), leaked: without(rows, marked), k, m, texts };
    }

    // ---- list: the ve-changes/1 export of rows, with the raw values of next (the state that has them) ----
    const NOTHING = new Set(['ref', 'rule-order', 'move-home']);   // nothing to apply in a source
    const listed = (rows) => rows.some((r) => !NOTHING.has(r.kind));   // whether list() would have any change
    const rawOf = (N, r) => {
      switch (r.kind) {
        case 'css': return N.els[r.scope][r.sel][r.prop];
        case 'css-todos-iguais': return N.pat[r.scope][r.sel][r.prop];
        case 'hide': return 1;
        case 'order': return cl(N.ord[r.scope][r.sel]);
        case 'move': return cl(N.mov[r.scope][r.sel]);
        case 'copy': return cl(N.dup[r.scope][r.sel]);
        case 'text': return N.txt[r.sel][r.prop === 'text' ? 't' : r.prop];
        case 'style': return true;
        case 'style-def': return N.sty[r.sel][r.scope][r.prop];
        case 'style-name': return N.sty[r.sel].n;
        case 'site-text': return r.to;   // N has no tx: the row carries the value
        default: return undefined;
      }
    };
    function list(pub, next, rows, mq) {   // pub must be the published state from before the publish
      const P = pub || VE.newState(), N = next || VE.newState(), media = {}, styles = {};
      for (const sc of SCS) media[sc] = mq[sc] || '';
      const item = (r) => {
        const { rid, kind, op, scope, sel, prop, from, to } = r, ofStyle = kind === 'style-def' || kind === 'style-name';
        const label = kind === 'site-text' ? 'texto do site · ' + (r.key || sel) : ofStyle ? 'estilo ' + ((N.sty[sel] || P.sty[sel] || {}).n || sel) : N.lab[sel] || P.lab[sel] || sel;
        const out = { rid, kind, op, scope, media: media[scope], sel, label, prop, from, to };
        if (op !== 'remove') out.val = rawOf(N, r);
        if (kind === 'site-text') Object.assign(out, { key: r.key, lang: r.lang });
        if (kind === 'move') Object.assign(out, { target: r.target, index: (get(N.mov[scope], sel) || get(P.mov[scope], sel)).i });
        if (kind === 'copy') {
          const [gone, made] = copyIds(P, N, r), ref = (id) => ({ id, cpKey: VE.cpKey(sel, id) });
          Object.assign(out, { added: made.map(ref), removed: gone.map(ref) });
        }
        if (kind === 'style' || ofStyle) {
          out.id = ofStyle ? sel : r.id;
          const def = get(N.sty, out.id) || get(P.sty, out.id);
          if (def) styles[out.id] = cl(def);
        }
        return out;
      };
      const changes = rows.filter((r) => !NOTHING.has(r.kind)).map(item);
      return { format: 've-changes/1', exportedAt: new Date().toISOString(), media, changes, styles };
    }

    // ---- entries: the leaves of a state; an eid is the rid of diff, except that a copy has one per id ----
    function entries(state) {
      const E = VE.norm(state), out = new Map(), put = (v, ...a) => out.set(eidOf(...a), v);
      for (const sc of SCS) {
        for (const [bag, kind] of [['els', 'css'], ['pat', 'css-todos-iguais']]) for (const k in E[bag][sc]) for (const p in E[bag][sc][k]) put(E[bag][sc][k][p], kind, sc, k, p);
        for (const k in E.del[sc]) put(1, 'hide', sc, k, 'display');
        for (const k in E.ord[sc]) put(E.ord[sc][k], 'order', sc, k, 'order');
        for (const k in E.mov[sc]) put(E.mov[sc][k], 'move', sc, k, 'bloco');
        for (const k in E.dup[sc]) for (const id of E.dup[sc][k]) put(true, 'copy', sc, k, 'cópias', id);
        for (const id in E.sty) for (const p in E.sty[id][sc]) put(E.sty[id][sc][p], 'style-def', sc, id, p);
      }
      for (const k in E.txt) for (const a in E.txt[k]) put(E.txt[k][a], 'text', 'b', k, a === 't' ? 'text' : a);
      for (const k in E.use) for (const id of E.use[k]) put(true, 'style', 'b', k, 'estilo', id);
      for (const id in E.tx) for (const lang in E.tx[id].v) put(E.tx[id].v[lang], 'site-text', 'b', id, lang);
      return out;
    }
    const insideCopy = (E, sel, id) => {   // the test for a key of the copy or of a copy made inside it (its key has another hash)
      const pfx = [VE.cpKey(sel, id)];
      for (let i = 0; i < pfx.length; i++) {
        const u = under(pfx[i]);
        for (const sc of SCS) for (const k in E.dup[sc]) if (u(k)) for (const n of E.dup[sc][k]) { const c = VE.cpKey(k, n); if (!pfx.includes(c)) pfx.push(c); }
      }
      return (k) => pfx.some((p) => under(p)(k));
    };
    const heldBy = (E, all, sel, id) => {   // the eids of all that leave with the copy: its keys and the moves into it
      const u = insideCopy(E, sel, id), into = movesInto(E, E, u);
      return [...all.keys()].filter((x) => {
        const [kind, sc, k] = JSON.parse(x);
        return kind !== 'style-def' && kind !== 'css-todos-iguais' && (u(k) || (kind === 'move' && into.has(sc + k)));
      });
    };

    const byStyle = (all) => {   // style id → the eids of its values (defs) and of its uses
      const defs = new Map(), uses = new Map(), file = (m, id, x) => { if (!m.has(id)) m.set(id, []); m.get(id).push(x); };
      for (const x of all.keys()) { const [kind, , sel, , id] = JSON.parse(x); if (kind === 'style-def') file(defs, sel, x); else if (kind === 'style') file(uses, id, x); }
      return { defs, uses };
    };

    // ---- drop: a new state without those entries; a copy takes everything inside it ----
    function dropCopy(D, sc, sel, id, touched) {
      const ids = D.dup[sc][sel] || []; if (!ids.includes(id)) return;
      const u = insideCopy(D, sel, id), into = movesInto(D, D, u), rest = ids.filter((n) => n !== id);
      if (rest.length) D.dup[sc][sel] = rest; else delete D.dup[sc][sel];
      for (const x of into) delete D.mov[x[0]][x.slice(1)];
      for (const bag of ['els', 'del', 'ord', 'mov', 'dup']) for (const s of SCS) for (const k in D[bag][s]) if (u(k)) delete D[bag][s][k];
      for (const k in D.use) if (u(k)) { D.use[k].forEach((n) => touched.add(n)); delete D.use[k]; }
      for (const bag of ['txt', 'lab', 'fp']) for (const k in D[bag]) if (u(k)) delete D[bag][k];
      for (const o in D.orig) if (u(o.split('|')[1] || '')) delete D.orig[o];   // no leftover for nextId's next copy
    }
    function drop(state, eids) {
      const D = VE.norm(cl(state)), touched = new Set();
      const cut = (o, k, p) => { if (!o[k]) return; delete o[k][p]; if (!Object.keys(o[k]).length) delete o[k]; };
      for (const x of eids) {
        const [kind, sc, k, prop, id] = JSON.parse(x);
        switch (kind) {
          case 'css': cut(D.els[sc], k, prop); break;
          case 'css-todos-iguais': cut(D.pat[sc], k, prop); break;
          case 'hide': delete D.del[sc][k]; break;
          case 'order': delete D.ord[sc][k]; break;
          case 'move': delete D.mov[sc][k]; break;
          case 'copy': dropCopy(D, sc, k, id, touched); break;
          case 'text': cut(D.txt, k, prop === 'text' ? 't' : prop); break;
          case 'style': {
            if (!(D.use[k] || []).includes(id)) break;
            const rest = D.use[k].filter((n) => n !== id); touched.add(id);
            if (rest.length) D.use[k] = rest; else delete D.use[k];
            break;
          }
          case 'style-def': if (D.sty[k] && has(D.sty[k][sc], prop)) { delete D.sty[k][sc][prop]; touched.add(k); } break;
          case 'site-text': cutTx(D, k, prop); break;   // here the eid holds the entry id and the language
          default: break;
        }
      }
      const used = usedIds(D);
      for (const id of touched) if (!counted(D, used, id)) delete D.sty[id];   // only a style this drop left with no use and no value
      return D;
    }

    // ---- trim: the state without what a ve-changes/1 list says is in the source; when in doubt the entry stays ----
    function trim(state, applied) {
      const E = VE.norm(state), all = entries(E), want = [];
      for (const c of applied.changes) {
        if (c.op === 'remove' || c.kind === 'style-name' || c.kind === 'site-text') continue;   // a site text is never in a published layer
        if (c.kind === 'copy') for (const { id } of c.added) want.push([eidOf('copy', c.scope, c.sel, 'cópias', id), true]);
        else want.push([c.rid, c.kind === 'style' ? true : c.val]);
      }
      const match = new Set(want.filter(([x, v]) => all.has(x) && alike(all.get(x), v)).map(([x]) => x)), out = new Set(match);
      const parsed = [...all.keys()].map((x) => [x, ...JSON.parse(x)]), { defs, uses } = byStyle(all);
      for (const [id, xs] of uses) if (!(defs.get(id) || []).every((d) => match.has(d))) xs.forEach((x) => out.delete(x));   // a use needs the whole style applied
      const copies = parsed.filter((p) => p[1] === 'copy').map(([x, , , sel, , id]) => [x, heldBy(E, all, sel, id)]);
      let n;
      do {
        n = out.size;
        for (const [x, inside] of copies) if (!out.has(x) || !inside.every((y) => out.has(y))) { out.delete(x); inside.forEach((y) => out.delete(y)); }   // all of a copy, or nothing in it
        for (const [id, xs] of defs) if (!(uses.get(id) || []).every((u) => out.has(u))) xs.forEach((x) => out.delete(x));   // a value stays while a use stays
      } while (out.size < n);
      const kept = want.filter(([x]) => !out.has(x)).map(([x, v]) => ({ rid: x, why: !all.has(x) ? 'missing' : !alike(all.get(x), v) ? 'changed' : 'partial' }));
      return { state: drop(E, out), kept };
    }

    // ---- rebase: what left the published state and the draft still has: as it was (gone) or edited since (clash) ----
    function rebase(base, pub, draft) {
      const BS = VE.norm(base), DS = VE.norm(draft), B = entries(BS), P = entries(pub), D = entries(DS);
      const gone = [], clash = [], held = new Set(), same = (x) => D.has(x) && alike(B.get(x), D.get(x));
      for (const x of B.keys()) {
        if (P.has(x) || !D.has(x)) continue;
        const [kind, , sel, , id] = JSON.parse(x);
        let ok = same(x);
        if (kind === 'copy') {   // a copy is as it was only when everything inside it is
          const was = heldBy(BS, B, sel, id), is = heldBy(DS, D, sel, id);
          ok = was.length === is.length && was.every(same);
          if (!ok) [...was, ...is].forEach((y) => held.add(y));
        }
        (ok ? gone : clash).push(x);
      }
      const out = new Set(gone.filter((x) => !held.has(x))), { defs, uses } = byStyle(D);
      const move = (x) => { if (out.delete(x)) clash.push(x); };
      for (const [id, xs] of uses) if (!(defs.get(id) || []).every(same)) xs.forEach(move);   // a use leaves only with the style as it was
      const copies = [...out].map((x) => [x, ...JSON.parse(x)]).filter((p) => p[1] === 'copy').map(([x, , , sel, , id]) => [x, heldBy(DS, D, sel, id)]);
      let n;
      do {
        n = out.size;
        for (const [id, xs] of defs) if (!(uses.get(id) || []).every((u) => out.has(u))) xs.forEach(move);   // a value stays while a use stays
        for (const [x, inside] of copies) if (out.has(x) && inside.some((y) => clash.includes(y))) { move(x); inside.forEach((y) => out.delete(y)); }   // dropping it would take a clash
      } while (out.size < n);
      const PS = VE.norm(pub), named = Object.keys(PS.sty).every((id) => has(BS.sty, id) && BS.sty[id].n === PS.sty[id].n);   // a name is no entry
      return { gone: [...out], clash, onlyLost: named && [...P].every(([x, v]) => B.has(x) && alike(B.get(x), v)) };
    }
    return { summary, keysOf, form, normText, diff, group, revert, nextId, split, list, listed, entries, drop, trim, rebase };
  })();

  // ---------- VE.keys: which action a keydown means. Pure: ordered table, first match wins ----------
  VE.keys = (() => {
    const K = (id, key, o) => ({ id, key, ...o });
    const PLAIN = { ctrl: false, alt: false };   // ctrl = Ctrl or Meta; a modifier left out is not checked
    const ASK = K('askCancel', 'escape', { need: ['asking'], hint: 'Esc' });
    const DRAG = K('dragCancel', 'escape', { need: ['drag'], hint: 'Esc' });
    const turn = (key, arg) => K('x3Turn', key, { ...PLAIN, need: ['x3'], not: ['inOwn'], arg });
    const walk = (id, key, shift, hint) => K(id, key, { ...PLAIN, shift, need: ['sel'], not: ['inOwn'], hint });
    const clipKey = (id, key, need, hint) => K(id, key, { ctrl: true, alt: false, need, hint });
    const order = (id, key, hint) => K(id, key, { alt: true, need: ['sel'], hint });
    const nudge = (key, arg) => K('nudge', key, { ctrl: false, need: ['sel'], not: ['noNudge'], arg });
    const BIND = [
      ASK, DRAG,
      K('x3Close', 'escape', { need: ['x3'], hint: 'Esc' }),
      K('x3Close', 'l', { ...PLAIN, need: ['x3'] }),
      turn('arrowleft', [0, -8]), turn('arrowright', [0, 8]), turn('arrowup', [8, 0]), turn('arrowdown', [-8, 0]),
      K('x3Open', 'l', { ...PLAIN, shift: false, hint: 'L' }),
      K('search', '/', { ...PLAIN, hint: '/' }),
      walk('child', 'enter', false, 'Enter'), walk('parent', 'enter', true, 'Shift+Enter'),
      walk('next', 'tab', false, 'Tab'), walk('prev', 'tab', true, 'Shift+Tab'),
      clipKey('dup', 'd', ['sel'], 'Ctrl+D'), clipKey('cut', 'x', ['sel'], 'Ctrl+X'),
      clipKey('copy', 'c', ['sel'], 'Ctrl+C'), clipKey('paste', 'v', ['sel', 'clip'], 'Ctrl+V'),
      order('orderUp', 'arrowup', 'Alt+↑'), order('orderUp', 'arrowleft'),
      order('orderDown', 'arrowdown', 'Alt+↓'), order('orderDown', 'arrowright'),
      order('orderHome', 'home', 'Alt+Home'), order('orderEnd', 'end', 'Alt+End'),
      nudge('arrowup', [0, -1]), nudge('arrowdown', [0, 1]), nudge('arrowleft', [-1, 0]), nudge('arrowright', [1, 0]),
      K('reviewNo', 'escape', { need: ['rvAsk'] }),
      K('removeNo', 'escape', { need: ['confirm'] }),
      K('deselect', 'escape', { need: ['sel'], hint: 'Esc' }),
      K('remove', 'delete', { need: ['sel'], hint: 'Delete' }), K('remove', 'backspace', { need: ['sel'] }),
      K('redo', 'z', { ctrl: true, shift: true }),
      K('undo', 'z', { ctrl: true, shift: false, hint: 'Ctrl+Z' }),
      K('redo', 'y', { ctrl: true, hint: 'Ctrl+Y' }),
    ];
    const mod = (want, got) => want === undefined || want === !!got;
    function resolve(e, c) {
      const k = (e.key || '').toLowerCase();   // autofill sends keydown without key
      if (c.asking && k === 'escape') return ASK;
      if (c.typing || c.menu) return null;
      if (c.drag) return k === 'escape' ? DRAG : null;   // other keys pass: PageUp/PageDown change the stage mid-drag
      for (const b of BIND) {
        if (b.key !== k || !mod(b.ctrl, e.ctrlKey || e.metaKey) || !mod(b.alt, e.altKey) || !mod(b.shift, e.shiftKey)) continue;
        if ((b.need && !b.need.every((f) => c[f])) || (b.not && b.not.some((f) => c[f]))) continue;
        return b;
      }
      return null;
    }
    const HINT = Object.fromEntries(BIND.filter((b) => b.hint).map((b) => [b.id, b.hint]));
    return { BIND, resolve, hint: (id) => HINT[id] };
  })();

  // ---------- VE.mark: wrap or unwrap ==phrase== around a selection of a bound text, pure; the host renders the mark ----------
  VE.mark = (value, start, end) => {
    const marks = (v) => [...v.matchAll(/==([^=\s](?:[^=]*[^=\s])?)==/g)];
    while (start < end && /\s/.test(value[start])) start++;
    while (end > start && /\s/.test(value[end - 1])) end--;
    if (start >= end) return null;
    const was = marks(value), m = was.find((x) => start >= x.index && end <= x.index + x[0].length);
    if (m) {
      const next = value.slice(0, m.index) + m[1] + value.slice(m.index + m[0].length), now = marks(next), kept = was.filter((x) => x !== m);   // valid only if every other mark survives, shifted past the 4 removed signs
      return now.length === kept.length && now.every((x, i) => x[0] === kept[i][0] && x.index === kept[i].index - (kept[i].index > m.index ? 4 : 0)) ? { op: 'remove', value: next, start: m.index, end: m.index + m[1].length } : null;
    }
    const next = value.slice(0, start) + '==' + value.slice(start, end) + '==' + value.slice(end), now = marks(next);   // valid only if the page would render exactly one mark more, over the selection
    return now.length === was.length + 1 && now.some((x) => x.index === start && x.index + x[0].length === end + 4) ? { op: 'add', value: next, start: start + 2, end: end + 2 } : null;
  };

  // ---------- VE.texts: kind, tree, ids and previous capture of the page's texts, pure (no DOM) ----------
  VE.texts = (() => {
    const norm = VE.review.normText, SYM = /^[←→↑↓↗↘↙↖›‹»«\d\/\s]+$/;
    function kindOf({ attr, near, value, inList, chipCls }) {
      if (attr !== 't') return 'attr';
      if (near) return near;
      if (chipCls || (inList && value.length <= 32)) return 'chip';
      return SYM.test(value) ? 'sym' : 'text';
    }
    function fold(t) {
      const kids = t.kids.map((k) => (k.leaf ? k : fold(k))).filter(Boolean);
      if (!kids.length) return null;
      if (!t.own && kids.length === 1 && !kids[0].leaf) return { ...kids[0], name: t.name + ' › ' + kids[0].name };
      return { ...t, kids };
    }
    function ids(nodes) {
      const uses = new Map(), seen = new Map();
      for (const n of nodes) if (n.key) uses.set(n.key, (uses.get(n.key) || 0) + 1);
      return nodes.map((n) => {
        const nth = n.key ? (seen.get(n.key) || 0) + 1 : 0;   // a veId node takes an occurrence too: adding one renumbers nothing
        if (nth) seen.set(n.key, nth);
        const out = { ...n, id: n.veId || (nth ? 't:' + n.key + '#' + nth : n.sel), uses: nth ? uses.get(n.key) : null };
        if (!n.veId && !nth) out.stable = false;
        return out;
      });
    }
    // the texts of one element share its veId or selector, so attr is part of both matches
    const byId = (p, n) => p.id === n.id && p.attr === n.attr;
    const byFp = (p, n) => !!p.fp && !!n.fp && !!n.fp.x && p.attr === n.attr && p.fp.s === n.fp.s && p.fp.l === n.fp.l && p.fp.x === n.fp.x;   // an empty x says nothing
    const isNode = (p) => typeof p?.id === 'string' && !!p.base && typeof p.base === 'object' && !Array.isArray(p.base);
    function merge(prev, nodes) {
      if (prev != null && (prev.format !== 've-texts/1' || !Array.isArray(prev.nodes) || !prev.nodes.every(isNode))) throw new Error('prev não é ve-texts/1');
      const left = new Set(prev?.nodes), pair = new Map();
      for (const same of [byId, byFp]) {   // every id match before any fp match
        for (const n of nodes) {
          if (pair.has(n)) continue;
          for (const p of left) if (same(p, n)) { pair.set(n, p); left.delete(p); break; }
        }
      }
      const out = nodes.map((n) => {
        const was = pair.get(n), base = was ? was.base : { ...n.now };
        return { ...n, ...(was?.draft && !n.draft && { draft: was.draft }), base, st: Object.keys(n.now).some((l) => n.now[l] !== base[l]) ? 'edited' : '' };
      });
      for (const p of left) out.push({ ...p, st: 'stale' });
      return out;
    }
    const ATTRS = ['aria-label', 'title', 'alt', 'placeholder'], CHIP = /^(chip|tag|pill|badge)$/;
    const nearOf = (el) => {
      const t = el.localName, role = el.getAttribute('role');
      if (t === 'button' || role === 'button' || el.classList.contains('btn') || el.classList.contains('button')) return 'btn';
      if (t === 'a' && el.hasAttribute('href')) return 'link';
      if (t === 'label' || t === 'legend' || t === 'dt') return 'label';
      return /^h[1-6]$/.test(t) || role === 'heading' ? 'head' : null;
    };
    const isItem = (el) => !!el && (el.localName === 'li' || el.getAttribute('role') === 'listitem');
    function inList(el) {   // a list item, or the only element of one, with a sibling item
      const it = isItem(el) ? el : isItem(el.parentElement) && el.parentElement.children.length === 1 ? el.parentElement : null;
      return !!it && (isItem(it.previousElementSibling) || isItem(it.nextElementSibling));
    }
    function extract(ctx) {
      const R = VE.rt, T = ctx.text, nodes = [];
      const tagFor = (el) => { const c = R.cls(el)[0]; return el.localName + (el.id ? '#' + el.id : '') + (c ? '.' + c : ''); };
      // keyOf walks and counts siblings: only an anchored element asks it, the others extend their parent's key
      const keyIn = (el, parentKey, i) => (el.id || el.hasAttribute('data-ve-id') || el.hasAttribute('data-ccm-d') || el.hasAttribute('data-ccm-m') || el.hasAttribute('data-ccm-x')
        ? ctx.keyOf(el) : parentKey + ' > ' + R.tagOf(el) + ':nth-child(' + i + ')');
      // → what el holds: its own leaves and the branches of its children; bound = the site values of the ancestors
      function walk(el, sel, part, near, bound) {
        const own = [], below = [], svg = R.isSvg(el), tag = el.localName, here = (!svg && nearOf(el)) || near;
        const add = (attr, src, value, more) => {
          const kind = kindOf({ attr, near: here, value, inList: attr === 't' && inList(el), chipCls: attr === 't' && [...el.classList].some((c) => CHIP.test(c)) });
          own.push({ leaf: true, n: nodes.length });
          nodes.push({ veId: el.getAttribute('data-ve-id'), key: null, sel, part, path: '', tag: tagFor(el), kind, attr, src, el, ...more });
        };
        let site = null;
        if (T && !svg) { const v = ctx.langs.map((l) => T.get(el, l)); if (v.some((x) => x != null)) site = JSON.stringify(v); }
        if (site !== null) { if (!bound.includes(site)) add('t', 'site', R.textOf(el) || el.textContent.trim(), { key: T.key?.(el) ?? null }); }   // else an ancestor is this text
        else if (!svg && tag !== 'textarea' && R.txMode(el)) add('t', 'livre', R.textOf(el));   // a textarea's text is its value
        const unnamed = (tag === 'button' || tag === 'a') && site === null && !el.getAttribute('aria-label') && !el.textContent.trim();
        for (const a of ATTRS) {
          const v = el.getAttribute(a), empty = unnamed && a === 'aria-label';
          if (v != null || empty) add(a, 'livre', v || '', empty ? { empty: true } : null);
        }
        if (!svg) {
          const inner = site === null ? bound : bound.concat(site);
          let i = 0;
          for (const c of el.children) {
            if (!c.hasAttribute('data-ccm-x')) i++;   // the editor's own nodes are not counted, as in keyOf
            if (ctx.notree.test(c.localName) || ctx.skip(c)) continue;
            below.push(...branch(c, keyIn(c, sel, i), part, here, inner));
          }
        }
        return [own, below];
      }
      // an element with texts under it is a branch; one with only its own gives them to its parent
      function branch(el, sel, part, near, bound) {
        const [own, below] = walk(el, sel, part, near, bound);
        return below.length ? [{ name: tagFor(el), own: own.length > 0, kids: own.concat(below) }] : own;
      }
      const paths = (kids, pre) => { for (const k of kids) if (k.leaf) nodes[k.n].path = pre; else paths(k.kids, pre ? pre + ' › ' + k.name : k.name); };
      const root = (name, kids) => { paths(kids, ''); return kids.length ? fold({ name, own: true, kids }) : null; };
      const above = (el) => { for (let a = el.parentElement; a; a = a.parentElement) { const n = nearOf(a); if (n) return n; } return null; };
      const top = (el) => !ctx.notree.test(el.localName) && !ctx.skip(el);
      const parts = [], tree = ctx.parts.map((el, i) => {
        const part = { i, label: ctx.label(i), sel: ctx.keyOf(el) };
        parts.push(part);
        return root(part.label, top(el) ? walk(el, part.sel, i, above(el), []).flat() : []);
      });
      tree.push(root('', ctx.outer.filter(top).flatMap((el) => branch(el, ctx.keyOf(el), -1, above(el), []))));
      return { parts, nodes: ids(nodes).map(({ veId, ...n }) => n), tree };   // veId only feeds the id
    }
    return { norm, kindOf, fold, ids, merge, extract };
  })();

  if (!VE.rt) return;
  VE.mount = function (A) {
    A = A || {};
    const R = VE.rt, D = document, H = D.documentElement;
    const keyHint = VE.keys.hint;
    const RM_ITEM = `Remover este item (${keyHint('undo')} desfaz)`;
    const $ = (s, r = D) => r.querySelector(s);
    const $$ = (s, r = D) => [...r.querySelectorAll(s)];
    const hx = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const SCS = VE.SCS, SCN = { b: 'Ambos', d: 'Só desktop', m: 'Só celular' };
    if (A.scopes) VE.apply(undefined, { scopes: A.scopes });
    const MQ = { d: R.MQ.d, m: R.MQ.m };
    const ROOT = () => (typeof A.root === 'string' ? D.querySelector(A.root) : A.root) || D.body;
    const PN = A.pageNav || {}, WHOLE = A.whole || '', STRS = A.structures || '';
    const stList = () => (A.pages ? $$(A.pages) : [...ROOT().children]).filter(Boolean);
    const stCur = () => (PN.current ? PN.current() : 0);
    const OWN = '#edx, #edx-cm, #edx-cms, #ccm-ov, #edx-3d' + (A.own ? ', ' + A.own : '');
    const UK = A.uiKey || 've';
    const { keyOf, kidsOf, cls, isSvg, tagOf, isCp, cpKey, cpSrc, nextCounted, txMode, textOf, origText } = R;
    const find = (f, k) => R.find(k);
    let E = R.e;
    const noTx = (e) => {   // without review the state never holds draft site texts: store.save publishes it
      if (REV) return e;
      delete e.tx; for (const o in e.orig) if (o.startsWith('tx|')) delete e.orig[o];
      return e;
    };
    const setE = (x) => { E = noTx(x); R.set(E); };
    const sheetUI = () => matchMedia('(max-width: 900px)').matches;   // the panel as a bottom sheet

    let on = false, sel = [], scope = 'b', many = 'one', addMode = false, drag = null, ready = null;
    let hist = [], hi = -1, lastCommit = 0;
    // the page itself is the one "frame" of the mock's engine; its kind follows the window
    const F = { get kind() { return R.cur(); }, doc: D, win: window, ready: true, k: 1, hov: null, ov: null, bx: null };
    const FR = [F];
    const UI = Object.assign({ w: 340, side: 'r', h: 0, pf: 'def', tx: false, lh: 0, sec: {} }, (() => { try { return JSON.parse(localStorage.getItem(UK + '.ui')) || {}; } catch (e) { return {}; } })());
    const uiSave = () => { try { localStorage.setItem(UK + '.ui', JSON.stringify(UI)); } catch (e) { /* memory only */ } };
    if (UI.tab === 'tx') { UI.tx = true; UI.sec.ly = true; }   // the former "Textos" tab is now the toggle in Camadas
    delete UI.tab; uiSave();

    // ---------- element names ----------
    const cesc = (c) => (window.CSS && CSS.escape ? CSS.escape(c) : c);
    const sig = (e) => tagOf(e) + cls(e).map((c) => '.' + cesc(c)).join('');
    function patOf(el) {   // "Todos iguais": same tag and classes (state classes ignored)
      let q = sig(el), e = el, k = 0;
      while (!cls(e).length && e.parentElement && e.parentElement !== D.body && k < 3) { e = e.parentElement; q = sig(e) + ' > ' + q; k++; }
      return q;
    }
    let modelSel = null;   // a text model chosen in the panel: "Todos iguais" then means every element of that model
    const patKey = (el) => modelSel || patOf(el);
    const snip = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('alt') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const pubSnip = (el) => (txDirty(el) ? '' : snip(el));   // what fp.x and lab may carry: never a draft site text
    const labOf = (el) => { const c = cls(el).slice(0, 3); return el.localName + (c.length ? '.' + c.join('.') : '') + ' · ' + pubSnip(el); };
    const els = (f) => (f ? sel.map((k) => find(f, k)).filter(Boolean) : []);
    const refF = () => (els(F).length ? F : null);
    const cs = (f, el) => getComputedStyle(el);
    const shown = (e) => !!e.getClientRects().length;
    const short = (el) => { const c = cls(el)[0]; return el.localName + (c ? '.' + c : ''); };
    const inWhole = (el) => !!(WHOLE && el.parentElement && el.parentElement.closest(WHOLE));
    const stIdx = (el) => stList().findIndex((s) => s === el || s.contains(el));
    const lvOf = (el) => { const st = stList()[stIdx(el)]; let n = 0; for (let a = el; a && a !== st && a !== D.body; a = a.parentElement) n++; return n; };   // L0 = its part
    let ask = null, askQ = [];   // "Perguntar": the answer for this selection ({ s, v: 'one' | 'all' }) and the edits waiting for it
    const eff = () => (many !== 'ask' ? many : ask && ask.s === sel.join('|') ? ask.v : null);   // the apply mode in force: null = not answered yet
    const bagOf = (el) => (eff() === 'all' ? E.pat[scope][patKey(el)] : E.els[scope][sel[0]]) || {};
    const patEls = (q) => { try { return $$(q).filter((e) => !e.closest(OWN)); } catch (e) { return []; } };
    function usesOf(list) { const s0 = stList()[stCur()], m = s0 ? list.filter((e) => s0.contains(e)).length : list.length; return { n: list.length, m, k: list.length - m }; }   // Layers' countUses, by part
    const affTxt = (u) => `afeta ${u.n} ${u.n === 1 ? 'elemento' : 'elementos'} (${u.m} nesta etapa, ${u.k} em outras)`;

    // ---------- property table ----------
    const FONTS = A.fonts || ['', 'system-ui, sans-serif', 'Georgia, serif', 'ui-monospace, monospace'];
    const PG = [
      ['Espaçamento', [['margin-top', 'Margem ↑'], ['margin-right', 'Margem →'], ['margin-bottom', 'Margem ↓'], ['margin-left', 'Margem ←'], ['padding-top', 'Padding ↑'], ['padding-right', 'Padding →'], ['padding-bottom', 'Padding ↓'], ['padding-left', 'Padding ←'], ['gap', 'Espaço entre itens (gap)']]],
      ['Borda', [['border-width', 'Espessura'], ['border-style', 'Estilo', ['', 'none', 'solid', 'dashed', 'dotted', 'double']], ['border-color', 'Cor', 'c'], ['border-radius', 'Cantos']]],
      ['Cores', [['color', 'Texto', 'c'], ['background-color', 'Fundo', 'c'], ['fill', 'Preenchimento (SVG)', 'c'], ['stroke', 'Traço (SVG)', 'c']]],
      ['Tipografia', [['font-size', 'Tamanho'], ['font-weight', 'Peso', ['', '300', '400', '500', '600', '700', '800']], ['font-family', 'Fonte', FONTS], ['letter-spacing', 'Espaço entre letras'], ['line-height', 'Entrelinha'], ['text-align', 'Alinhamento', ['', 'left', 'center', 'right', 'justify']], ['text-transform', 'Caixa', ['', 'none', 'uppercase', 'lowercase', 'capitalize']], ['white-space', 'Quebra de linha', ['', 'normal', 'nowrap']]]],
      ['Tamanho', [['width', 'Largura'], ['height', 'Altura'], ['min-width', 'Largura mín.'], ['max-width', 'Largura máx.'], ['min-height', 'Altura mín.'], ['max-height', 'Altura máx.']]],
      ['Layout', [['display', 'Exibição', ['', 'block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'contents']], ['flex-direction', 'Direção', ['', 'row', 'column', 'row-reverse', 'column-reverse']], ['flex-wrap', 'Quebra', ['', 'nowrap', 'wrap']], ['justify-content', 'Distribuir', ['', 'flex-start', 'center', 'flex-end', 'space-between', 'space-around']], ['align-items', 'Alinhar itens', ['', 'stretch', 'flex-start', 'center', 'flex-end', 'baseline']], ['grid-template-columns', 'Colunas (grid)'], ['grid-template-rows', 'Linhas (grid)'], ['flex-basis', 'Base (flex)'], ['flex-grow', 'Crescer (flex)'], ['flex-shrink', 'Encolher (flex)']]],
      ['Efeitos', [['opacity', 'Opacidade'], ['box-shadow', 'Sombra'], ['visibility', 'Visibilidade', ['', 'visible', 'hidden']], ['translate', 'Deslocamento (x y)']]],
    ];
    const SIDES = { margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'], padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'] };
    const BSIDES = ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'];
    const PROPS = VE.PROPS;
    const RNG = { gap: [0, 64, 1], 'border-width': [0, 12, 1], 'border-radius': [0, 48, 1], 'font-size': [8, 120, 1], 'letter-spacing': [-2, 10, 0.1], 'line-height': [0.8, 3, 0.05], opacity: [0, 1, 0.05] };
    SIDES.margin.forEach((p) => { RNG[p] = [-40, 120, 1]; }); SIDES.padding.forEach((p) => { RNG[p] = [0, 120, 1]; });
    ['width', 'height', 'min-width', 'max-width', 'min-height', 'max-height'].forEach((p) => { RNG[p] = [0, 1600, 1]; });
    const UNITLESS = ['font-weight', 'opacity', 'line-height', 'flex-grow', 'flex-shrink'];
    const clean = VE.clean;
    const ARW = ['↑', '→', '↓', '←'];
    const PNM = {}; PG.forEach(([, ps]) => ps.forEach(([p, l]) => { PNM[p] = l; })); BSIDES.forEach((p, i) => { PNM[p] = 'Borda ' + ARW[i]; }); PNM['align-self'] = 'Alinhar-se'; PNM['justify-self'] = 'Alinhar-se (horizontal)';
    const valOf = (p, v) => (v === '' || v == null ? null : /^-?\d+(\.\d+)?$/.test(String(v).trim()) && !UNITLESS.includes(p) ? String(v).trim() + 'px' : clean(v));

    // ---------- apply: the runtime's one stylesheet, structure and texts; the editor's view after ----------
    const cssFor = (e) => VE.css(e, MQ);
    function applyAll() { R.applyAll(); txSync(); if (on) { placeAll(); tabSoon(); fill(); } }   // tabSoon first: ltFill leaves the draw to the pending read
    R.hooks.push(() => { if (on) placeAll(); });   // the page rendered parts again (language, a stage, a drawer)

    // ---------- draft site texts (E.tx, only with review): text.set waits for the approval; the owner's page previews them ----------
    const TXP = new Map(), TXM = new Set();   // TXP: id|lang -> the preview on the page; TXM: ids of entries with no element
    let txSent = false;   // a preview was on the page: a copy may have cloned its words, and keeps them after it goes
    const txId = (el) => A.text?.key?.(el) ?? '@' + keyOf(el);   // the host's table key, else the element
    function txEl(id, s) {   // an element showing the entry: the one at s while it still has that key, else the first with the key
      const byKey = id[0] !== '@' && !!A.text?.key, at = R.find(s);
      if (!byKey) return at;
      if (at && A.text.key(at) === id) return at;
      return [...ROOT().querySelectorAll('*')].find((x) => !x.closest(OWN) && A.text.key(x) === id) || null;
    }
    // x is bound and shows words the host holds in no language (by value: without text.key each element has its own id)
    function txDraftWords(x) {
      const T = A.text, kept = (T.langs ? T.langs() : [null]).map((l) => T.get(x, l)).filter((v) => v != null);
      return kept.length > 0 && !kept.some((v) => VE.review.normText(v) === VE.review.normText(x.textContent));
    }
    function txOwn(el) {   // el's own words may be a draft: it sits in a copy, or it is or sits in a previewed element
      if (txSent && el.closest('[data-ccm-d]')) return true;
      if (TXP.size) for (let a = el; a && a !== D.body; a = a.parentElement) if (txDraftWords(a)) return true;
      return false;
    }
    function txDirty(el) {   // the words under el too: it holds a copy or a previewed element
      return txOwn(el) || (txSent && !!el.querySelector('[data-ccm-d]')) || (TXP.size > 0 && [...el.querySelectorAll('*')].some(txDraftWords));
    }
    const txVal = (el, l) => E.tx?.[txId(el)]?.v[l] ?? A.text.get(el, l) ?? '';   // the draft, else what the host holds
    const txLang = (l) => (A.text.langs ? l : null);   // without langs() the entry's language is the text "null"
    function txCut(id, l) {   // one language of an entry and its original; an emptied entry and bag go too
      delete E.orig['tx|' + id + '|' + l];
      const v = E.tx?.[id]?.v; if (!v) return;
      delete v[l];
      if (!Object.keys(v).length) delete E.tx[id];
      if (!Object.keys(E.tx).length) delete E.tx;
    }
    function setSite(el, l, value) {
      const v = VE.review.normText(value), id = txId(el), o = 'tx|' + id + '|' + l;
      const was = E.orig[o] ?? VE.review.normText(A.text.get(el, l));
      if (v === was) txCut(id, l);
      else {
        E.orig[o] = was;
        (E.tx || (E.tx = {}))[id] = { s: keyOf(el), v: { ...E.tx[id]?.v, [l]: v } };
      }
      applyAll(); commit();
    }
    function txSync() {   // the preview follows E.tx: only what differs is sent. TXP changes first: preview may re-render and refill
      const want = new Map(); TXM.clear();
      for (const id in E.tx) {
        const { s, v } = E.tx[id], el = txEl(id, s);
        if (!el) { TXM.add(id); continue; }
        for (const l in v) want.set(id + '|' + l, { id, l, s, el, v: v[l] });
      }
      const T = A.text; if (!T?.preview) return;
      const send = (p, v) => { txSent = true; T.preview(p.el, v, txLang(p.l)); };
      for (const [k, p] of TXP) {
        if (want.has(k)) continue;
        TXP.delete(k);
        send({ ...p, el: p.el.isConnected ? p.el : txEl(p.id, p.s) || p.el }, null);
      }
      for (const [k, w] of want) { const was = TXP.get(k); TXP.set(k, w); if (was?.v !== w.v) send(w, w.v); }
    }
    function rvSite() {   // what the host holds for each draft site text; no element: left out, so diff falls back to orig
      const out = {};
      if (!A.text) return out;
      for (const id in E.tx) {
        const el = txEl(id, E.tx[id].s); if (!el) continue;
        out[id] = {};
        for (const l in E.tx[id].v) out[id][l] = VE.review.normText(A.text.get(el, txLang(l)) ?? '');
      }
      return out;
    }
    function txSettle() {   // what the host already holds leaves the draft, with no undo step of its own
      const site = rvSite(), done = [];
      for (const id in E.tx) for (const l in E.tx[id].v) if (site[id] && VE.review.normText(E.tx[id].v[l]) === site[id][l]) done.push(JSON.stringify(['site-text', 'b', id, l, '']));   // the rid of its diff row
      if (!done.length) return 0;
      setE(VE.review.drop(E, done)); applyAll(); if (hi >= 0) hist[hi] = snap(); keep();
      return done.length;
    }
    function txSend(rows) {   // the marked site texts, ahead of the publish that makes them durable
      for (const r of rows) {
        const el = txEl(r.id, r.sel); if (!el) continue;
        try { A.text.set(el, VE.review.normText(r.to), txLang(r.lang)); } catch (e) { /* unconfirmed: the entry stays in the draft */ }
      }
    }
    function txUnheld(rows) {   // how many of the sent texts are still in the draft without the host holding them
      const site = rvSite();
      return rows.filter((r) => E.tx?.[r.id]?.v[r.lang] !== undefined && site[r.id]?.[r.lang] !== VE.review.normText(r.to)).length;
    }
    function txHeld(rows) {   // how many of the sent texts the host holds now, whether or not the draft still has them
      return rows.filter((r) => { const el = A.text && txEl(r.id, r.sel); return !!el && VE.review.normText(A.text.get(el, txLang(r.lang)) ?? '') === VE.review.normText(r.to); }).length;
    }
    function txUses() {   // table key → how many elements of the page show it
      const out = new Map();
      for (const x of D.body.querySelectorAll('*')) { const k = !x.closest(OWN) && A.text.key(x); if (k) out.set(k, (out.get(k) || 0) + 1); }
      return out;
    }

    // ---------- readable change list ----------
    const summary = (e) => VE.review.summary(e, MQ);

    // ---------- stale edits: a key that no longer resolves, or now points at another element (Layers' pending hash and its
    // "confirm", per key). Each new key gets a fingerprint (tag, first classes, text) when edited; older keys are read from lab ----------
    const LEG = new Set();   // keys that came without a fingerprint: checked against their label, never stamped on their own
    let STL = new Map(), stlSig = '', renders = 0;
    const lang = () => (A.lang ? A.lang() : H.lang || null);
    const sigOf = (el) => el.localName + (cls(el).length ? '.' + cls(el).slice(0, 3).join('.') : '');
    const fpOf = (el) => ({ s: sigOf(el), x: pubSnip(el), l: lang() });
    const fpLab = (t) => { const m = /^(?:todos iguais: )?([\w-]+)((?:\.[^\s.]+)*) · ([\s\S]*)$/.exec(t || ''); return m ? { s: m[1] + m[2], x: m[3], l: A.legacyLang || null } : null; };
    const nt = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 16);
    function fpDiff(f, el, k) {   // '' while it still is the edited element; else what it is now
      const [t0, ...c0] = f.s.split('.'), c1 = cls(el);
      if (t0 !== el.localName || (c0.length ? !c1.includes(c0[0]) : c1.length)) return sigOf(el) + (snip(el) ? ' · ' + snip(el).slice(0, 30) : '');
      if (!c0.length && f.l && f.l === lang() && !E.txt[k]) { const a = nt(f.x), b = nt(snip(el)); if (a && b && !a.startsWith(b) && !b.startsWith(a) && !txDirty(el)) return sigOf(el) + ' · ' + snip(el).slice(0, 30); }   // no classes: the text tells
      return '';
    }
    const keysOf = VE.review.keysOf;
    const liveKey = (k) => { const m = /^\[data-ccm-d="[^"]+"\]/.exec(k), c = m && cpSrc(m[0]); return !c || c.sc === 'b' || c.sc === R.cur(); };   // inside a copy of another width: not here now
    const ordLab = (k) => { for (const sc of SCS) if (E.ord[sc][k]) return E.ord[sc][k].rotulo; return ''; };
    function staleCheck() {   // read-only: marks, never edits or saves
      const s0 = [R.gen, renders, R.cur(), lang()].join('#'); if (s0 === stlSig) return; stlSig = s0;
      STL = new Map();
      for (const k of keysOf(E)) {
        if (!liveKey(k)) continue;
        const el = R.find(k); if (!el) { STL.set(k, { k: 'missing' }); continue; }
        const f = E.fp[k] || (LEG.has(k) ? fpLab(E.lab[k] || ordLab(k)) : null); if (!f) continue;   // the label speaks only for keys that came without a fingerprint
        const d = fpDiff(f, el, k); if (d) STL.set(k, { k: 'changed', was: f.s + (f.x ? ' · ' + f.x.slice(0, 30) : ''), now: d });
      }
      for (const sc of SCS) for (const k in E.ord[sc]) { const el = !STL.has(k) && R.find(k); if (el && kidsOf(el).length !== E.ord[sc][k].n) STL.set(k, { k: 'count', n: kidsOf(el).length, o: E.ord[sc][k].n }); }
      for (const sc of SCS) for (const k in E.pat[sc]) if (!patEls(k).length) STL.set('pat|' + k, { k: 'missing' });
      for (const id of TXM) STL.set('tx|' + id, { k: 'missing' });
    }
    const stOf = (c) => (c.kind === 'site-text' ? STL.get('tx|' + c.id) : c.kind === 'css-todos-iguais' ? STL.get('pat|' + c.sel) : c.kind === 'style-def' ? null : STL.get(c.sel) || (c.kind === 'move' && STL.get(c.target)) || null);
    function stampNew() {   // a key edited in this session gets its fingerprint; a key gone from the state is forgotten
      const ks = keysOf(E);
      for (const k of ks) if (!E.fp[k] && !LEG.has(k)) { const el = R.find(k); if (el) E.fp[k] = fpOf(el); }
      for (const k of new Set([...Object.keys(E.fp), ...LEG])) {
        if (ks.has(k)) continue;
        delete E.fp[k]; delete E.lab[k]; LEG.delete(k);
        const pre = [...SCS.map((sc) => `${sc}|${k}|`), `txt|${k}|`];   // the trailing bar spares descendants and ids sharing a prefix (#cv, #cv2)
        for (const o in E.orig) if (pre.some((p) => o.startsWith(p))) delete E.orig[o];
      }
    }
    const legacy = () => {
      LEG.clear();
      for (const k of keysOf(E)) {
        if (E.fp[k]) continue;
        LEG.add(k);
        const o = !E.lab[k] && ordLab(k); if (o) E.lab[k] = o;   // an order's own label goes to lab: later edits keep it, a redone order rewrites rotulo
      }
      stlSig = '';
    };
    function staleKeep(c) {   // "Manter (atualizar)": this element is the right one now
      if (!c) return; const k = STL.get(c.sel) ? c.sel : c.target, el = k && R.find(k); if (!el) return;
      E.fp[k] = fpOf(el); E.lab[k] = labOf(el); LEG.delete(k); stlSig = '';
      applyAll(); lastCommit = 0; commit(); status(`Confirmado: ${labOf(el)}. Ctrl+Z desfaz.`);
    }

    // ---------- history + persistence (the host's store keeps it at once and publishes it) ----------
    const snap = () => JSON.stringify(E);
    function resetHist() { hist = [snap()]; hi = 0; lastCommit = 0; btns(); }
    function keep() {
      if (REV) { rvPend = snap(); rvDrain(); }
      else if (A.store && A.store.save) Promise.resolve(A.store.save(E)).catch(() => { status('Não foi possível publicar agora: as edições ficam neste navegador.'); });
      if (A.onState) A.onState();
    }
    function commit() {
      stampNew();
      const j = snap(), now = Date.now();
      if (hist[hi] === j) return;
      if (now - lastCommit < 400 && hi > 0) hist[hi] = j; else { hist.splice(hi + 1); hist.push(j); if (hist.length > 100) hist.shift(); hi = hist.length - 1; }
      lastCommit = now; keep(); btns();
    }
    function restore(j) { R.restoreAllTxt(Object.keys(E.txt)); setE(VE.norm(JSON.parse(j))); legacy(); applyAll(); btns(); keep(); }
    function undo() { if (hi > 0) { hi--; lastCommit = 0; restore(hist[hi]); status('Desfeito.'); } }
    function redo() { if (hi < hist.length - 1) { hi++; lastCommit = 0; restore(hist[hi]); status('Refeito.'); } }

    // ---------- review before publish: a local draft beside the published state (host with published + publish, or publish: false) ----------
    const REV = !!(A.store && A.store.published && (A.store.publish || A.store.publish === false));
    const XO = REV && A.store.publish === false;   // export-only: the page cannot publish
    const rv = { load: 'loading', pub: undefined, flag: null, next: null, sent: null, found: false, gone: null, clash: new Set(), con: null, unknown: false };   // pub: undefined = not read, null = never published
    const cp = (x) => VE.norm(JSON.parse(JSON.stringify(x)));
    const rvForm = VE.review.form, rvKey = UK + '.draftBase', rvBaseKey = UK + '.base', rvSentKey = UK + '.sent', rvSeenKey = UK + '.seen';
    let rvPend = null, rvRun = null, rvUnsaved = false, lastKept = '', bootSnap = '', rvMemo = null, rvTxWarn = false;
    const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* memory only */ } };
    const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) { /* memory only */ } };
    function rvRead() {   // what the visitors see: null stays null, the rest is a normalized copy; gives up after 10 s
      return new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('published timeout')), 10000);
        Promise.resolve().then(() => A.store.published()).then((x) => { clearTimeout(t); res(x == null ? null : rvBare(cp(x))); }, (e) => { clearTimeout(t); rej(e); });
      });
    }
    function rvBare(p) {   // a published state with draft site texts is a host error: they never count
      if (!p.tx) return p;
      delete p.tx; for (const o in p.orig) if (o.startsWith('tx|')) delete p.orig[o];
      rvTxWarn = true; return p;
    }
    function rvApply({ state, txt }, { keep = true } = {}) {   // the restore path: texts first, then the state; legacy() before commit() so no old key is stamped
      txt.forEach(R.restoreTxt);
      setE(state); legacy(); applyAll();
      sel = sel.filter((k) => R.find(k));
      lastCommit = 0;
      if (keep) commit();
    }
    function rvRows() {   // memoized by the snapshot and the identity of pub: E is mutated in place
      if (rv.pub === undefined) return [];
      const site = rvSite(), k = snap() + JSON.stringify(site);   // the host's texts change what differs too
      if (!rvMemo || rvMemo.k !== k || rvMemo.p !== rv.pub) rvMemo = { k, p: rv.pub, site, r: VE.review.diff(rv.pub, E, site) };
      return rvMemo.r;
    }
    function rvGrp() {   // the rows grouped under their parent (a copy, a new style); memoized beside the rows
      const r = rvRows(); if (rv.pub === undefined) return [];
      if (!rvMemo.g) rvMemo.g = VE.review.group(r, rv.pub, E);
      return rvMemo.g;
    }
    const rvBase = () => { const f = rvForm(rv.pub); lsSet(rvKey, VE.hsh(f)); lsSet(rvBaseKey, f); };   // the state too: a later trim shows
    function rvWasPub() {   // the published state the draft came from; null unless it is the one draftBase hashes
      const f = lsGet(rvBaseKey);
      if (f == null || VE.hsh(f) !== lsGet(rvKey)) return null;
      try { return JSON.parse(f); } catch (e) { return null; }
    }
    // marks: only the unmarked parent rids are kept, so every row starts marked
    const rvOffKey = UK + '.off';
    const rvReadOff = () => { try { const a = JSON.parse(lsGet(rvOffKey)); if (Array.isArray(a)) return new Set(a.filter((x) => typeof x === 'string')); } catch (e) { /* unreadable: all marked */ } return new Set(); };
    let rvOff = rvReadOff(), rvOffGen = 0;
    function rvSetOff(ids) { rvOff = new Set(ids); rvOffGen++; lsSet(rvOffKey, JSON.stringify([...rvOff])); }
    const rvTops = () => rvGrp().filter((g) => g.row.kind !== 'rule-order').map((g) => g.row.rid);   // the rows that take a mark
    function rvPrune() {   // only on load, after a publish and on discard: on a repaint an unread published state would wipe the marks
      const live = new Set(rvTops()), kept = [...rvOff].filter((x) => live.has(x));
      if (kept.length < rvOff.size) rvSetOff(kept);
    }
    if (REV) addEventListener('storage', (e) => {   // another tab changed the marks: this one follows
      if (e.key !== rvOffKey) return;
      rvOff = rvReadOff(); rvOffGen++;
      if (rv.ask && !rv.ask.drop) rv.ask = null;   // a confirmation never covers another selection
      rvPaint();
    });
    function rvSplit() {   // what publishing now would send; memoized beside the rows, redone when a mark changes
      if (rv.pub === undefined) return { state: null, rows: [], lost: [], leaked: [], k: 0, m: 0, texts: [] };
      rvGrp();
      if (rvMemo.at !== rvOffGen) {
        const tops = rvTops(), m = tops.length; rvMemo.at = rvOffGen;   // E itself goes as it is only without tx: split strips it
        rvMemo.s = E.tx || tops.some((x) => rvOff.has(x)) ? VE.review.split(rv.pub, E, rvOff, rvMemo.site) : { state: E, rows: rvMemo.r, lost: [], leaked: [], k: m, m, texts: [] };
      }
      return rvMemo.s;
    }
    function rvDrain() {   // one write at a time, only the last pending snapshot; re-reads the store first so another tab is never overwritten
      if (rvRun) return rvRun;
      return (rvRun = (async () => {
        await 0;
        try {
          while (rvPend !== null && rv.flag !== 'tabs') {
            const j = rvPend; rvPend = null;
            try {
              if (rvForm(await A.store.load()) !== lastKept) { rv.flag = 'tabs'; break; }
              if (!rv.found && rv.pub === undefined && lsGet(rvKey) == null) lsSet(rvKey, '?');
              await A.store.save(JSON.parse(j));
              rvUnsaved = false;
              try { lastKept = rvForm(await A.store.load()); } catch (e) { lastKept = rvForm(JSON.parse(j)); }
            } catch (e) { rvUnsaved = true; status('Não foi possível guardar o rascunho.'); }
            rvPaint();
          }
          if (rv.flag === 'tabs') rvPend = null;
        } finally { rvRun = null; rvPaint(); }
      })());
    }
    const rvN = (n) => (n === 1 ? '1 mudança' : `${n} mudanças`);
    function rvPaint() {
      const t = $('#edx-draft-s'); if (!REV || !on || !t) return;
      const n = rvGrp().length, strip = $('#edx-draft'), nt = $('#edx-draft-n');
      const title = rv.load === 'loading' ? 'Comparando…' : rv.load === 'fail' ? 'Rascunho · não comparado'
        : rv.pub === null && n ? `Nada ${XO ? 'embutido' : 'publicado'} ainda · ${rvN(n)} no rascunho` : n ? `Rascunho · ${rvN(n)} ${XO ? 'só neste navegador' : 'sem publicar'}` : XO ? 'Em dia com a página · sem rascunho' : 'Publicado · sem rascunho';
      const note = [rv.flag === 'tabs' ? 'As edições desta aba não estão sendo guardadas.' : n && !rvUnsaved ? 'Rascunho salvo neste navegador.' : '', A.text ? 'Textos do site entram no rascunho.' : ''].filter(Boolean).join(' ');
      if (rvTxWarn) { rvTxWarn = false; status('O publicado trouxe textos em rascunho (tx): ignorados.'); }   // here: the read may end before the pane exists
      if (t.textContent !== title) t.textContent = title;
      if (nt.textContent !== note) nt.textContent = note;
      strip.classList.toggle('is-clean', rv.load === 'ok' && !n);
      rvView();
    }
    // site texts wait in the draft only, so they are no style change of it: what a published state is compared with
    const rvStyles = (e) => { const s = cp(e); delete s.tx; for (const o in s.orig) if (o.startsWith('tx|')) delete s.orig[o]; return s; };
    const rvSameStyles = () => !rvRows().some((r) => r.kind !== 'site-text');
    function rvAdopt(keep) {   // E becomes a copy of the published state; the drafted site texts come along
      const to = rv.pub === null ? VE.newState() : cp(rv.pub);
      if (E.tx) { const mine = cp(E); to.tx = mine.tx; for (const o in mine.orig) if (o.startsWith('tx|')) to.orig[o] = mine.orig[o]; }
      rvApply({ state: to, txt: Object.keys(E.txt) }, { keep: keep || !!to.tx });   // with texts the draft is stored: it must not keep the old styles
      if (on) resetHist();
    }
    function rvBoot() {   // both the draft and the published state are in
      if (rv.load !== 'ok' || rv.found === null) return;   // a failed draft read is not "no draft": E stays what the page shows
      const pair = rvTake(rv.con); rvJoin(); rvPrune(); rvCon(pair); txSettle();
    }
    function rvJoin() {
      const mine = rvForm(rvStyles(E)), edited = mine !== rvForm(rvStyles(JSON.parse(bootSnap))), mark = () => { if (rv.flag !== 'tabs') rvBase(); };   // a conflict keeps draftBase as it is
      if (!rv.found) { mark(); if (!edited) rvAdopt(false); return; }
      if (rvSameStyles()) { mark(); return; }
      const base = lsGet(rvKey);
      if (VE.hsh(rvForm(rv.pub)) === base) { mark(); return; }   // a draft from before the stored state gets it here
      if (!edited && VE.hsh(mine) === base) { rvAdopt(true); mark(); } else if (!rvGone(rv.pub)) rv.flag = 'moved';
    }

    // ---------- export-only: the page comes back built from an export, named by store.consumed() ----------
    const rvReadSent = () => { try { const a = JSON.parse(lsGet(rvSentKey)); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
    function rvRemember(o, state) {   // completes the list and keeps it for when the page is built from it
      o.state = state; o.base = VE.hsh(rvForm(rv.pub));
      lsSet(rvSentKey, JSON.stringify([...rvReadSent(), { at: o.exportedAt, state }].slice(-5)));
    }
    function rvTake(c) {   // built from one of this browser's exports: that state is where the draft came from now
      if (c == null) return false;
      const a = rvReadSent(), i = a.findIndex((x) => x && x.at === c); if (i < 0) return false;
      const f = rvForm(a[i].state); lsSet(rvBaseKey, f); lsSet(rvKey, VE.hsh(f));
      if (i + 1 < a.length) lsSet(rvSentKey, JSON.stringify(a.slice(i + 1))); else lsDel(rvSentKey);
      return true;
    }
    function rvCon(pair) {   // a build this browser did not export may already hold the draft's changes
      const c = rv.con; if (!XO || c == null || rv.load !== 'ok' || rv.found === null) return;
      if (pair || rvSameStyles()) lsSet(rvSeenKey, c);
      else if (c !== lsGet(rvSeenKey) && (!rv.flag || rv.flag === 'moved')) { rv.flag = 'moved'; rv.unknown = true; }
    }
    function rvSettle() { rv.unknown = false; if (XO && rv.con != null) lsSet(rvSeenKey, rv.con); }   // the owner dealt with this build

    // ---------- after a trim: what left the published layer and the draft still has is the owner's call ----------
    function rvUnmark(eids) {   // unmarks the parent row of each entry (a copy's row has no id; an entry may have no row)
      const want = new Set(eids.map((x) => { const p = JSON.parse(x); if (p[0] === 'copy') p[4] = ''; return JSON.stringify(p); }));
      const tops = rvGrp().filter((g) => [g.row, ...g.children].some((r) => want.has(r.rid))).map((g) => g.row.rid);
      if (tops.length) rvSetOff([...rvOff, ...tops]);
      return tops;
    }
    const rvClash = (eids) => rvUnmark(eids).forEach((x) => rv.clash.add(x));   // edited since: unmarked, with a note this session
    function rvTrimmed(cur) {   // cur lost draft entries of the stored base or of this tab's view: overwriting would put them back
      rvRows();   // a new memo when the draft or rv.pub changes
      const t = rvMemo.t;
      if (t && t.cur === cur && t.gen === rvGen) return t.v;
      const v = [rvWasPub(), rv.pub].some((from) => { const { gone, clash } = VE.review.rebase(from, cur, E); return gone.length + clash.length > 0; });   // null: nothing
      rvMemo.t = { cur, gen: rvGen, v };
      return v;
    }
    const rvSaved = async () => { if (rvUnsaved) keep(); await rvDrain(); return rv.flag === 'gone' && !rvUnsaved; };   // the base moves only over a stored draft
    function rvGone(pub) {   // true = the question is up; the base stays until the owner answers, so a reload asks again
      const was = rv.load === 'ok' && rv.flag !== 'tabs' ? rvWasPub() : null;
      if (!was) return false;
      const { gone, clash } = VE.review.rebase(was, pub, E);
      rvClash(clash);
      if (!gone.length) return false;
      rv.flag = 'gone'; rv.gone = { was, n: gone.length };
      return true;
    }
    async function rvChoose(take) {   // compared again: an entry edited while the question was up stays
      if (rv.flag !== 'gone' || rvBusy) return;
      const { gone, clash, onlyLost } = VE.review.rebase(rv.gone.was, rv.pub, E);
      rvClash(clash);
      if (take) {
        rvApply({ state: VE.review.drop(E, gone), txt: Object.keys(E.txt) });
        rvClash(clash);   // the drop can regroup the rows
      } else rvUnmark(gone);
      if (!(await rvSaved())) return;
      if (onlyLost) { rvBase(); rv.flag = null; } else { lsDel(rvBaseKey); rv.flag = 'moved'; rv.next = rv.pub; }   // no base: asked once
      rv.gone = null; rvPaint(); $('#edx-rv-t').focus();
    }

    // ---------- review view: the list of what differs from the published state, with "back to published" per row ----------
    let rvOn = false, rvSig = '', rvGen = 0, rvBusy = false, rvMsgH = '';   // rvGen: bumped by rvSetPub, the only place rv.pub is assigned
    let rvOut = null;   // what the exported text was made from; the field goes when any of it changes
    function rvSetPub(p) { rv.pub = p; rvGen++; }
    const rvBlocked = () => rv.load !== 'ok' || rv.found === null || rvBusy || !!(rv.sent && rv.sent.k === 'busy') || rv.flag === 'tabs' || rv.flag === 'moved' || rv.flag === 'gone';
    function rvStale() { staleCheck(); const s = rvSplit(); return [...s.rows, ...s.texts].filter((r) => r.op !== 'remove' && stOf(r)).length; }   // flagged rows among the ones going live
    const rvAt = (b) => { const g = rvGrp()[+b.dataset.i], j = +b.dataset.j; return g && (j < 0 ? g.row : g.children[j]); };
    function rvShow(v) {
      if (v && !txLeave()) return;   // before the rows are read: the open field is part of the draft
      cancelDel(false); if (!v) rv.ask = rvOut = null; rvOn = v; lyShow();
      $('#edx-rv-t').textContent = v ? 'Voltar a editar' : 'Revisar'; $('#edx-rv-t').setAttribute('aria-expanded', String(v));
      rvSig = ''; if (v && !rvBusy) txSettle();   // not while a publish is on its way: it settles when it ends
      rvView(); tabRefresh();
    }
    const RVG = [['add', 'Novas', 'NOVA', 'is-add'], ['change', 'Mudadas', 'MUDOU', 'is-chg'], ['remove', 'Saem do publicado', 'SAI DO PUBLICADO', 'is-del']];
    function rvLab(r) {
      if (r.kind === 'site-text') return 'Texto do site · ' + (r.key || r.sel) + (A.text?.langs ? ' · ' + r.lang.toUpperCase() : '');
      if (r.kind === 'style-name') return 'estilo';   // whatOf names it
      if (r.kind === 'style-def') { const y = E.sty[r.sel] || (rv.pub && rv.pub.sty[r.sel]); return 'estilo ' + (y ? y.n : r.sel); }
      return r.kind === 'rule-order' ? 'Ordem das regras' : E.lab[r.sel] || (rv.pub && rv.pub.lab[r.sel]) || r.sel;
    }
    const rvName = (r) => (r.kind === 'style-name' ? 'estilo ' + (r.to || r.from) : rvLab(r));   // the label away from whatOf
    const rvSid = (r) => (r.kind === 'style' ? r.id : r.kind === 'style-name' || r.kind === 'style-def' ? r.sel : null);   // the style a row is about
    function rvWhy(s) {   // why this selection cannot be published, or ''
      if (s.m && !s.k) return 'Marque ao menos uma mudança.';
      const r = s.lost[0] || s.leaked[0]; if (!r) return '';
      const all = rvGrp(), own = all.find((x) => x.row.rid === r.rid || x.children.some((c) => c.rid === r.rid));
      let g = own;
      if (!s.lost.length) {   // a leaked row is not marked: name the marked removal of the same style, which pulls it in
        const id = rvSid(r);
        g = id && all.find((x) => !rvOff.has(x.row.rid) && [x.row, ...x.children].some((c) => c.op === 'remove' && rvSid(c) === id));
        if (!g) return `“${rvName(own ? own.row : r)}” iria ao ar sem estar marcada. Marque-a ou desmarque o que depende dela.`;
      }
      return `“${rvName(g ? g.row : r)}” depende de uma mudança desmarcada. Marque o que ele usa ou desmarque-o.`;
    }
    const rvHeld = () => rvGrp().some((g) => g.row.kind !== 'rule-order' && g.row.kind !== 'site-text' && rvOff.has(g.row.rid));   // unmarked, with a value in the published state
    const rvNoGo = (over) => !!rvWhy(rvSplit()) || (over && rvHeld());   // overwriting would send old values for the unmarked
    function rvRow(g, i, j, uses) {   // j = -1: the parent row (the one with the button); else the index of a child
      const r = j < 0 ? g.row : g.children[j], t = stOf(r), why = whyOf(r), [, , tag, cl] = RVG.find((x) => x[0] === r.op);
      const used = r.kind === 'site-text' && uses?.get(r.key);
      const act = j >= 0 ? `<span class="edx-note">${r.kind === 'move-home' ? 'volta ao bloco de origem' : g.row.kind === 'copy' ? 'segue a cópia' : 'segue o estilo'}</span>`
        : `<button type="button" class="edx-b" data-x="rvback" data-i="${i}" data-j="-1"${rvBlocked() ? ' disabled' : ''} title="Tira esta mudança do rascunho">${rv.pub === null ? 'Tirar do rascunho' : 'Voltar ao publicado'}${g.children.length ? ` (+${g.children.length})` : ''}</button>`;
      const keep = t && t.k === 'changed' ? `<button type="button" class="edx-b" data-x="rvkeep" data-i="${i}" data-j="${j}" title="Este elemento é o certo: atualiza a referência">Manter (atualizar)</button>` : '';
      const mk = j < 0 && r.kind !== 'rule-order';
      const box = mk ? `<input type="checkbox" data-x="rvmark" data-i="${i}" aria-label="Publicar: ${hx(rvName(r))}"${rvOff.has(r.rid) ? '' : ' checked'}${rvBusy ? ' disabled' : ''}>` : '';
      const ord = r.kind === 'rule-order' ? '<span class="edx-note rv-ord">vai junto quando tudo está marcado</span>' : '';
      const dup = j < 0 && rv.clash.has(r.rid) ? '<span class="edx-note rv-ord">saiu do publicado; publicar pode duplicar o que já está no fonte</span>' : '';
      return `<li class="edx-rvl${mk ? ' has-mk' : ''}${t ? ' is-stale' : ''}${j >= 0 ? ' is-child' : ''}">${box}<button type="button" class="ch-t rv-t" data-x="rvsel" data-i="${i}" data-j="${j}" title="${hx(r.sel)}"><b><span class="edx-tag ${cl}">${tag}</span>${hx(rvLab(r))}</b><br>${r.scope !== 'b' ? `[${SCN[r.scope]}] ` : ''}${whatOf(r)}${used ? ` · usado em ${used}` : ''}</button>${act}${ord}${dup}${why ? `<div class="ch-w"><p>⚠ ${hx(why)}</p>${keep ? `<span>${keep}</span>` : ''}</div>` : ''}</li>`;
    }
    function rvView() {
      if (!rvOn || !REV) return;
      staleCheck(); rvRows(); rvActs();
      const sig = [rvMemo && rvMemo.k, stlSig, rv.load, rvGen, rv.pub === null, rvBlocked(), rvBusy, rvOffGen].join('#');
      if (sig === rvSig) return; rvSig = sig;
      const ok = rv.load === 'ok', g = ok ? rvGrp() : [];
      const uses = A.text?.key && g.some((x) => x.row.kind === 'site-text') ? txUses() : null;
      let h = '';
      for (const [op, nm] of RVG) {
        const ix = g.map((x, i) => i).filter((i) => g[i].row.op === op); if (!ix.length) continue;
        h += `<p class="edx-grp" role="heading" aria-level="3">${nm} · ${ix.length}</p><ul class="edx-rvu">${ix.map((i) => rvRow(g[i], i, -1, uses) + g[i].children.map((c, j) => rvRow(g[i], i, j)).join('')).join('')}</ul>`;
      }
      const dk = new Set(ok ? rvRows().map(rowId) : []), old = ok ? summary(E).filter((c) => stOf(c) && !dk.has(rowId(c))) : [];   // published, flagged, not in the draft diff
      if (old.length) h += `<p class="edx-grp" role="heading" aria-level="3">Já publicadas, a confirmar · ${old.length}</p><ul class="edx-rvu">${old.map((c) => `<li class="edx-rvl is-stale"><span><b>${hx(c.label || c.sel)}</b><br>${c.scope !== 'b' ? `[${SCN[c.scope]}] ` : ''}${whatOf(c)}</span><span class="edx-note">não bloqueia</span><div class="ch-w"><p>⚠ ${hx(whyOf(c))} Resolva em Alterações.</p></div></li>`).join('')}</ul>`;
      $('#edx-rv-empty').hidden = !(ok && !g.length);
      const ul = $('#edx-rv-list'), ae = D.activeElement, fx = ae && ul.contains(ae) && ae.dataset.x, same = (x) => $$(`[data-x="${x}"]`, ul), at = fx ? same(fx).indexOf(ae) : -1;
      ul.innerHTML = h;
      if (at >= 0) { const bs = same(fx); if (bs.length) bs[Math.min(at, bs.length - 1)].focus(); }   // a re-render keeps the focus on the same kind of button, by position
    }

    // approve, discard, conflicts: the buttons, the one message and the confirmation box follow the state (rv, rvBusy), never the other way
    const rvTime = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    function rvMsg() {
      const n = rvGrp().length, s = rv.sent, sp = rvSplit(), held = rvHeld(), trim = rv.flag === 'moved' && rvTrimmed(rv.next ?? rv.pub);
      const noOver = held || trim, tickAll = held && !trim ? ' Para publicar por cima, marque tudo.' : '';
      const unsent = s && s.tx ? ` ${s.tx} textos do site não confirmados.` : '';
      const live = s && s.live ? ` ${s.live} textos do site já estão no ar.` : '';   // what a failed publish left behind
      const kept = n ? ' O rascunho continua neste navegador.' : '';   // held texts leave the draft, which may end up empty
      const m = (cl, role, tx, bt = []) => { if (rvBusy) bt = []; return `<div class="edx-msg ${cl}"${role ? ` role="${role}"` : ''}>${tx}${bt.length ? `<div class="edx-row">${bt.map(([x, t]) => `<button type="button" class="edx-b" data-x="${x}">${t}</button>`).join('')}</div>` : ''}</div>`; };   // no buttons while publishing
      if (rv.load === 'fail') return m('is-err', 'alert', 'Não foi possível ler a versão publicada, então não há o que comparar. As edições continuam no rascunho.', [['rvretry', 'Tentar de novo']]);
      if (rv.flag === 'tabs' || rv.found === null) return m('is-err', 'alert', `O rascunho mudou em outra aba. Recarregue antes de ${XO ? 'exportar' : 'publicar'}.`, [['rvreload', 'Recarregar rascunho']]);   // an unreadable draft blocks the same way
      if (rv.flag === 'gone') return m('is-warn', 'alert', rv.gone.n === 1 ? '1 item saiu do publicado (foi para o fonte?).' : `${rv.gone.n} itens saíram do publicado (foram para o fonte?).`, [['rvgonedrop', 'Tirar do rascunho'], ['rvgonekeep', 'Manter']]);
      if (s && s.k === 'fail' && s.over && (n || s.live)) return m('is-err', 'alert', 'Não foi possível publicar.' + kept + tickAll + live + unsent, [...(noOver || !n ? [] : [['rvretry', 'Tentar de novo']]), ['rvsee', 'Ver a diferença atual']]);   // a failed overwrite, not the conflict again
      if (rv.flag === 'moved' && XO) return m('is-warn', 'alert', rv.unknown ? 'Esta página foi refeita a partir de uma exportação que este navegador não reconhece. Confira se estas mudanças já estão na página antes de exportar.' : 'O publicado mudou desde o seu rascunho (outra versão da página). Veja a diferença antes de exportar.', [['rvsee', 'Ver a diferença atual']]);
      if (rv.flag === 'moved') return m('is-warn', 'alert', 'O publicado mudou desde o seu rascunho (outro aparelho ou release). Publicar agora sobrescreve essas mudanças.' + tickAll, [['rvsee', 'Ver a diferença atual'], ...(noOver ? [] : [['rvover', 'Publicar por cima']])]);
      if (s && s.k === 'fail' && (n || s.live)) return m('is-err', 'alert', 'Não foi possível publicar.' + kept + live + unsent, !n || rvWhy(sp) ? [] : [['rvretry', 'Tentar de novo']]);
      if (s && s.k === 'ok' && s.tx && !s.live && !s.rows.length) return m('is-warn', 'alert', `Nada foi publicado:${unsent}`);   // the state did not change and no text landed
      const sent = s && s.k === 'ok' && VE.review.listed(s.rows) ? [['rvexpsent', 'Exportar o que foi publicado']] : [];
      if (s && s.k === 'ok' && s.part && n) return m('is-ok', 'status', `Publicado às ${s.at}: ${rvN(s.n)}. ${n === 1 ? '1 segue' : `${n} seguem`} no rascunho.` + unsent, sent);
      if (s && s.k === 'ok') {
        const fresh = Math.max(0, n - s.tx);   // rows the unconfirmed texts do not explain
        const tail = fresh === 1 ? ' A mudança abaixo é nova desde então e ainda não está no ar.' : fresh ? ` As ${fresh} mudanças abaixo são novas desde então e ainda não estão no ar.` : s.tx ? '' : ' Os visitantes já veem esta versão.';
        return m('is-ok', 'status', `Publicado às ${s.at}.` + tail + unsent, sent);
      }
      const flagged = XO && n ? rvStale() : 0;   // export-only: no publish button or confirmation carries this count
      if (flagged) return m('is-warn', '', `⚠ ${flagged} a confirmar entre as marcadas. Resolva antes de exportar.`);
      if (rv.found && rv.pub !== null && n) return m('is-warn', '', XO ? 'Há edições só neste navegador. Exporte e entregue ao Claude Code para os visitantes verem.' : 'Há edições neste navegador que ainda não foram publicadas. Os visitantes não as veem.');   // a never-published page gets the "first publication" message instead
      if (rv.pub === null && n) return m('is-warn', '', XO ? 'Nada embutido ainda: tudo é novo. Exporte e entregue ao Claude Code.' : 'Primeira publicação: nada foi publicado ainda, tudo é novo.');
      const q = n ? rvStale() : 0;
      return q ? m('is-warn', '', `⚠ ${q} a confirmar nesta publicação. Resolva antes ou confirme ao publicar.`) : '';
    }
    function rvActs() {
      const mh = rvMsg(); if (mh !== rvMsgH) { rvMsgH = mh; $('#edx-rv-msg').innerHTML = mh; }
      const n = rvRows().length, q = n ? rvStale() : 0, set = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
      let a = rv.ask;
      const pub = $('#edx-rv-pub'), drop = $('#edx-rv-drop'), cf = $('#edx-rv-cf');
      const sp = rvSplit(), no = rvWhy(sp), all = $('#edx-rv-all');
      set('#edx-rv-pub', rvBusy ? 'Publicando…' : sp.k < sp.m ? `Publicar ${sp.k} de ${sp.m}${sp.k && q ? ` (${q} a confirmar)` : ''}` : q ? `Publicar com ${q} a confirmar` : 'Aprovar e publicar');
      pub.disabled = !n || rvBlocked() || !!no; pub.hidden = XO;
      set('#edx-rv-exp', `Exportar ${sp.k === 1 ? '1 marcada' : `${sp.k} marcadas`}`);
      $('#edx-rv-exp').disabled = rvBlocked() || !!no || (XO ? !(sp.rows.length + sp.texts.length) : !sp.k || !VE.review.listed([...sp.rows, ...sp.texts]));   // export-only: state carries what the list cannot
      $('#edx-rv-tx').disabled = rvBlocked();
      if (rvOut && (rvBlocked() || rvOut.k !== rvMemo.k || rvOut.g !== rvGen || rvOut.o !== rvOffGen)) rvOut = null;
      $('#edx-rv-out').hidden = !rvOut;
      set('#edx-rv-why', no); $('#edx-rv-why').hidden = !no;
      $('#edx-rv-bar').hidden = rv.load !== 'ok' || !sp.m;
      all.checked = sp.k === sp.m; all.indeterminate = sp.k > 0 && sp.k < sp.m; all.disabled = rvBusy;
      set('#edx-rv-k', `${sp.k} de ${sp.m} marcadas`);
      drop.disabled = !n || rv.load !== 'ok' || rv.found === null || rvBusy || rv.flag === 'tabs';
      if (a && (!n || rv.load !== 'ok' || rv.found === null || rv.flag === 'tabs' || (a.drop && rvBusy) || (!a.drop && !rvBusy && (rv.flag === 'gone' || rvNoGo(a.over))))) { rv.ask = null; a = null; }   // a box the state no longer allows closes
      cf.hidden = !a;
      if (a) {
        set('#edx-rv-cf-t', a.drop ? `Descartar ${rvN(rvGrp().length)} sem publicar?` : `Publicar com ${q} a confirmar?`);
        set('#edx-rv-cf-d', a.drop ? 'A página volta ao que os visitantes veem. Ctrl+Z desfaz enquanto o editor estiver aberto; não desfaz uma publicação.' : 'Esses alvos sumiram ou mudaram: o ajuste pode cair no lugar errado ou não aparecer. Nada é descartado.');
        set('#edx-rv-cf-ok', a.drop ? 'Descartar rascunho' : 'Publicar assim mesmo');
        $('#edx-rv-cf-ok').classList.toggle('edx-b--d', !!a.drop); $('#edx-rv-cf-ok').classList.toggle('edx-b--go', !a.drop);
      }
    }
    async function rvFresh() {   // export-only: the list leaves only over the draft the store holds now
      if (rvBlocked()) return false;   // rvBusy too: a double click exports once
      rvBusy = true; rv.ask = null; rvPaint();
      try {
        await rvDrain();
        let d; try { d = await A.store.load(); } catch (e) { rv.found = null; return false; }
        if (rv.flag === 'tabs' || rvForm(d) !== lastKept) { rv.flag = 'tabs'; return false; }
      } finally { rvBusy = false; rvPaint(); }   // released before the field fills: rvActs drops a list made while busy
      return on && rvOn && !rvBlocked() && !rvWhy(rvSplit()) && rvSplit().rows.length + rvSplit().texts.length > 0;   // the draft may have changed during the reads
    }
    async function rvExport(sent) {   // the marked changes, or what the last publish changed; the list is built only on the click
      if (XO && !(await rvFresh())) return;   // no await outside export-only: the list is there as the click returns
      const sp = rvSplit(), s = rv.sent;
      const o = sent ? VE.review.list(s.prev, s.next, s.rows, MQ) : VE.review.list(rv.pub, sp.state, [...sp.rows, ...sp.texts], MQ);
      if (XO) rvRemember(o, sp.state);
      rvShowOut(o);
    }
    function rvShowOut(o) {   // fills the output field, which stays while what it was made from does
      rvOut = { k: rvMemo.k, g: rvGen, o: rvOffGen };
      const t = $('#edx-rv-io'); t.value = JSON.stringify(o, null, 2); $('#edx-rv-out').hidden = false; t.focus(); t.select(); t.scrollTop = 0;
      status('Exportado: copie o texto.');
    }
    function rvAsk(a, back) {   // the confirmation box: open it (focus on its action) or close it (focus back on the button that opened it)
      rv.ask = a; rvPaint();
      const f = a ? $('#edx-rv-cf-ok') : back && $(back); if (f && !f.disabled) f.focus();
    }
    const rvNo = () => rvAsk(null, rv.ask && rv.ask.drop ? '#edx-rv-drop' : '#edx-rv-pub');
    function rvYes() { const a = rv.ask; if (!a) return; if (a.drop) rvDiscard(); else rvApprove({ over: a.over, confirmed: true }); }
    function rvMark(b) {   // one parent row, or every one from "Marcar todas"
      if (rvBusy || rv.load !== 'ok') return;
      const off = new Set(rvOff);
      if (b.dataset.x === 'rvall') { const s = rvSplit(), tick = s.k < s.m; rvTops().forEach((id) => (tick ? off.delete(id) : off.add(id))); }
      else { const g = rvGrp()[+b.dataset.i]; if (!g) return; if (b.checked) off.delete(g.row.rid); else off.add(g.row.rid); }
      if (rv.ask && !rv.ask.drop) rv.ask = null;   // a confirmation never covers another selection
      rvSetOff(off); rvPaint();
    }
    function rvBack(b) {
      const g = rvGrp()[+b.dataset.i]; if (!g || rvBlocked()) return;
      const pos = $$('#edx-rv-list [data-x="rvback"]').indexOf(b);   // groups render by kind, not by index: focus goes by position
      if (rvOff.has(g.row.rid)) rvSetOff([...rvOff].filter((x) => x !== g.row.rid));
      if (rv.ask && !rv.ask.drop) rv.ask = null;   // a confirmation never covers another selection
      rvApply(VE.review.revert(rv.pub, E, [g.row, ...g.children])); status('De volta ao publicado. Ctrl+Z desfaz.');
      const bs = $$('#edx-rv-list [data-x="rvback"]'); (bs[Math.min(pos, bs.length - 1)] || $('#edx-rv-t')).focus();
    }
    async function rvApprove({ over = false, confirmed = false } = {}) {
      if (XO || rvBusy || rv.load !== 'ok' || rv.found === null || rv.flag === 'tabs' || (rv.flag === 'moved' && !over) || rv.flag === 'gone' || !rvRows().length || rvNoGo(over)) return;
      rvBusy = true; rv.ask = null; rvPaint();
      try {
        await rvDrain();
        let d; try { d = await A.store.load(); } catch (e) { rv.found = null; return; }   // the draft cannot be checked: blocked until reloaded
        if (rv.flag === 'tabs' || rvForm(d) !== lastKept) { rv.flag = 'tabs'; return; }
        let cur; try { cur = await rvRead(); } catch (e) { rv.load = 'fail'; return; }
        if (VE.review.diff(cur, rv.pub).length && rvSameStyles()) {   // published anew, and the draft has no style to lay over it: adopted, the texts come along
          rvSetPub(cur); rv.flag = null; rv.next = null; rvBase(); rvAdopt(true); await rvDrain();
          if (rv.flag === 'tabs') return;
        }
        if (over ? rvTrimmed(cur) : VE.review.diff(cur, rv.pub).length) { rv.flag = 'moved'; rv.next = cur ?? (rvTrimmed(null) ? VE.newState() : null); return; }   // a removed layer reads as empty
        if (rvNoGo(over)) return;   // the draft may have changed during the reads
        if (!confirmed && rvStale() > 0) { rvAsk({ over }); return; }
        const sp = rvSplit(), j = JSON.stringify(sp.state), part = sp.k < sp.m; rv.sent = { k: 'busy' }; rvPaint();
        const n = VE.review.group(sp.rows, rv.pub, sp.state).filter((g) => g.row.kind !== 'rule-order').length;   // counted from what goes live, not from the marks
        txSend(sp.texts);
        let ok = false;
        try { await A.store.publish(JSON.parse(j)); ok = true; }
        catch (e) {   // it may have arrived before the error; a state equal to what was live cannot tell, so the texts do
          try { const got = await rvRead(), want = cp(JSON.parse(j)); ok = !VE.review.diff(got, want).length && (VE.review.diff(cur, want).length > 0 || !txUnheld(sp.texts)); } catch (e2) { /* unknown: counts as failed */ }
        }
        if (!ok) { txSettle(); rv.sent = { k: 'fail', over, tx: txUnheld(sp.texts), live: txHeld(sp.texts) }; return; }
        const next = cp(JSON.parse(j));
        rvSetPub(next); if (rv.flag !== 'tabs') { rv.flag = null; rvBase(); } rv.next = null; txSettle(); rv.found = rvRows().length > 0; rvPrune();   // found: what stayed behind is still a draft
        const held = txHeld(sp.texts);   // a text the host does not hold did not go live
        rv.sent = { k: 'ok', at: rvTime(), n: n + held, part, prev: cur, next, rows: VE.review.diff(cur, next), tx: txUnheld(sp.texts), live: held };   // prev: what was live, which an overwrite makes differ from the old rv.pub
      } finally { rvBusy = false; rvPaint(); }
    }
    async function rvDiscard() {   // after the confirmation; Ctrl+Z brings the draft back while the editor stays open
      if (!rvRows().length || rv.load !== 'ok' || rv.found === null || rvBusy || rv.flag === 'tabs') { rv.ask = null; rvPaint(); return; }
      const asked = rv.flag === 'gone';
      rv.ask = null; rv.sent = null; if (!asked) rv.flag = null;   // the question stays up until the draft is stored
      if (rv.next) { rvSetPub(rv.next); rv.next = null; }
      rvApply({ state: rv.pub ? cp(rv.pub) : VE.newState(), txt: Object.keys(E.txt) });
      if (asked) { if (!(await rvSaved())) return; rv.flag = null; rv.gone = null; }
      rv.found = false; rvBase(); rvPrune(); rv.unknown = false;
      status('Rascunho descartado. Ctrl+Z desfaz.'); rvPaint(); $('#edx-rv-t').focus();
      await rvDrain(); if (!rvUnsaved && rv.flag !== 'tabs') rvSettle();   // .seen only over a stored draft
    }
    async function rvReload() {   // take the draft another tab wrote (or the published state if none): nothing pending survives
      if (rvBusy) return;
      const boot = rv.found === null;   // the boot read failed: the boot rules have not run yet
      let d; try { d = await A.store.load(); } catch (e) { status('Não foi possível ler o rascunho.'); return; }
      if (!boot && rv.load === 'ok' && rvWasPub() && lsGet(rvKey) !== VE.hsh(rvForm(rv.pub))) {   // another tab may have published: an older read looks trimmed
        try { rvSetPub(await rvRead()); } catch (e) { status('Não foi possível ler o publicado.'); return; }
      }
      lastKept = rvForm(d); rv.found = d != null; rv.flag = null; rv.unknown = false; rv.sent = null; rvPend = null;
      if (d != null || !boot) rvApply({ state: cp(d ?? rv.pub ?? VE.newState()), txt: Object.keys(E.txt) });   // in Ctrl+Z; lastKept is already the stored draft, so the drain does not flag tabs again
      if (boot) { if (d != null) bootSnap = snap(); rvBoot(); }   // still comparing: the pending boot join calls rvBoot with these values
      rvGone(rv.pub); rvCon(); rvPaint(); if (on) fill();   // the flag was just cleared: ask again if the question is still open
    }
    function rvSee() { rvSetPub(rv.next ?? rv.pub); rv.flag = null; rv.next = null; rv.sent = null; if (!rvGone(rv.pub)) rvBase(); rvSettle(); rvPaint(); }   // a pending retry (maybe an overwrite) does not survive
    async function rvRetry() {
      if (rv.load !== 'fail') { rvApprove({ over: !!(rv.sent && rv.sent.over) }); return; }
      rv.load = 'loading'; rvPaint();
      try { rvSetPub(await rvRead()); rv.load = 'ok'; rvBoot(); } catch (e) { rv.load = 'fail'; }   // only the comparison again: load() is never re-read
      rvPaint(); if (on) fill();
    }

    // ---------- overlay: outlines, hover tag, guides, handles, the on-canvas toolbar and the structure badges (under <html>) ----------
    const ui = D.createElement('style'); ui.textContent = `#ccm-ov{position:fixed;inset:0;z-index:2147483640;pointer-events:none;display:block}
#ccm-ov[hidden]{display:none!important}
#ccm-ov ccm-x{position:fixed;display:block;box-sizing:border-box;pointer-events:none;border:2px solid #2ee6d6;box-shadow:0 0 0 1px rgba(0,0,0,.55)}
#ccm-ov ccm-x.p{border-style:dashed}
#ccm-ov ccm-x.h{border:1px dashed #2ee6d6;box-shadow:none}
#ccm-ov ccm-x em{position:absolute;left:12px;bottom:100%;font:600 11px/1.45 ui-monospace,Consolas,monospace;font-style:normal;background:#2ee6d6;color:#06201d;padding:0 4px;white-space:nowrap;max-width:70vw;overflow:hidden;text-overflow:ellipsis}
#ccm-ov ccm-g{position:fixed;display:none;background:#ff3d9a;pointer-events:none}
#ccm-ov ccm-g.x{top:0;bottom:0;width:1px}
#ccm-ov ccm-g.y{left:0;right:0;height:1px}
#ccm-ov ccm-h{position:fixed;display:none;box-sizing:border-box;width:13px;height:13px;transform:translate(-50%,-50%);background:#2ee6d6;border:2px solid #0b0d11;border-radius:50%;pointer-events:auto;touch-action:none}
#ccm-ov ccm-h[data-d=mv]{border-radius:3px;width:17px;height:17px;cursor:move}
#ccm-ov ccm-h[data-d=e]{cursor:ew-resize}#ccm-ov ccm-h[data-d=s]{cursor:ns-resize}#ccm-ov ccm-h[data-d=se]{cursor:nwse-resize}
#ccm-ov ccm-z{position:fixed;display:none;font:600 12px/1.5 ui-monospace,Consolas,monospace;background:#0b0d11;color:#2ee6d6;padding:2px 6px;border-radius:4px;white-space:nowrap}
#ccm-ov ccm-h[data-d=dd]{width:19px;height:19px;border-radius:4px;background:#ff3d9a;cursor:grab;font:700 12px/15px ui-monospace,monospace;color:#0b0d11;text-align:center}
#ccm-ov ccm-h[data-d=dd]::before{content:"⠿"}
#ccm-ov ccm-x.t{border:2px dashed #ff3d9a;background:rgba(255,61,154,.07)}
#ccm-ov ccm-x.t em{background:#ff3d9a;color:#fff}
#ccm-ov ccm-i{position:fixed;display:block;background:#ff3d9a;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.55);pointer-events:none}
#ccm-ov ccm-c{position:fixed;display:none;width:13px;transform:translateX(-50%);pointer-events:auto;touch-action:none;cursor:col-resize;background:linear-gradient(#2ee6d6,#2ee6d6) center/2px 100% no-repeat;opacity:.8}
#ccm-ov ccm-c:hover{opacity:1}
#ccm-ov ccm-c::after{content:"";position:absolute;left:50%;top:25%;width:8px;height:24px;transform:translate(-50%,-50%);box-sizing:border-box;border-radius:4px;background:#2ee6d6;border:2px solid #0b0d11}
#ccm-ov ccm-t{position:fixed;display:none;align-items:center;gap:1px;padding:3px;box-sizing:border-box;border:1px solid #525a6c;border-radius:9px;background:#14171c;box-shadow:0 8px 24px rgba(0,0,0,.5);pointer-events:auto;font:12px/1 "Space Grotesk",system-ui,sans-serif;color:#c4c8d2;white-space:nowrap;max-width:calc(100vw - 16px);overflow-x:auto;scrollbar-width:none}
#ccm-ov ccm-t button{all:unset;flex:none;box-sizing:border-box;display:inline-grid;place-items:center;min-width:26px;height:26px;padding:0 5px;border-radius:6px;cursor:pointer;color:#c4c8d2;font:600 12px/1 "Space Grotesk",system-ui,sans-serif}
#ccm-ov ccm-t button:hover,#ccm-ov ccm-t button:focus-visible{background:#2c313c;color:#f1f2f6;outline:none}
#ccm-ov ccm-t button.is-on{color:#2ee6d6;background:rgba(46,230,214,.14)}
#ccm-ov ccm-t button:disabled{opacity:.3;cursor:default;background:none}
#ccm-ov ccm-t button svg{display:block}
#ccm-ov ccm-t .t-n{all:unset;flex:none;box-sizing:border-box;font:600 11px/18px ui-monospace,Consolas,monospace;color:#06201d;background:#2ee6d6;border-radius:5px;padding:2px 6px;margin-right:2px;max-width:150px;overflow:hidden;text-overflow:ellipsis;cursor:default}
#ccm-ov ccm-t .t-v{flex:none;min-width:20px;text-align:center;font:11px/1 ui-monospace,Consolas,monospace;color:#f1f2f6}
#ccm-ov ccm-t .t-s{width:1px;height:18px;background:#3a404d;margin:0 3px;flex:none}
#ccm-ov ccm-k{display:contents}
#ccm-ov ccm-p{position:fixed;display:none;box-sizing:border-box;width:18px;height:18px;transform:translate(-50%,-50%);border-radius:50%;background:#14171c;border:1.5px solid #2ee6d6;color:#2ee6d6;font:700 13px/14px ui-monospace,Consolas,monospace;text-align:center;pointer-events:auto;cursor:pointer;opacity:.75;box-shadow:0 2px 6px rgba(0,0,0,.55);user-select:none;touch-action:none}
#ccm-ov ccm-p:hover{opacity:1;background:#2ee6d6;color:#06201d;transform:translate(-50%,-50%) scale(1.15)}
#ccm-ov ccm-p[data-k$=rm]{border-color:#f47368;color:#f47368}
#ccm-ov ccm-p[data-k$=rm]:hover{background:#f47368;color:#24090b}
#ccm-ov ccm-p[data-k=grip]{border-radius:4px;border-color:#ff3d9a;color:#ff3d9a;cursor:grab;font-size:11px}
#ccm-ov ccm-p[data-k=grip]:hover{background:#ff3d9a;color:#0b0d11}
#ccm-ov ccm-x.ccm-f{border:2px solid #f5c518;box-shadow:0 0 0 3px rgba(245,197,24,.25);animation:ccmf .5s ease-in-out 3 alternate}
@keyframes ccmf{to{border-color:transparent;box-shadow:none}}
#ccm-ov ccm-q{position:fixed;display:flex;align-items:center;gap:4px;padding:4px 4px 4px 10px;border:1px solid #f5c518;border-radius:9px;background:#14171c;box-shadow:0 8px 24px rgba(0,0,0,.5);pointer-events:auto;font:12px/1.2 "Space Grotesk",system-ui,sans-serif;color:#f1f2f6;white-space:nowrap}
#ccm-ov ccm-q[hidden]{display:none!important}
#ccm-ov ccm-q span{color:#f5c518;margin-right:4px}
#ccm-ov ccm-q button{all:unset;flex:none;box-sizing:border-box;height:26px;padding:0 10px;border-radius:6px;background:#2c313c;color:#f1f2f6;font:600 12px/26px "Space Grotesk",system-ui,sans-serif;cursor:pointer}
#ccm-ov ccm-q button[data-q=all]{background:#f5c518;color:#1a1400}
#ccm-ov ccm-q button[data-q=x]{padding:0 8px;background:none;color:#8b909c}
#ccm-ov ccm-q button:hover,#ccm-ov ccm-q button:focus-visible{outline:2px solid #2ee6d6;outline-offset:1px}
#ccm-ov ccm-p[data-w]{width:auto;min-width:18px;padding:0 5px;border-radius:9px;font-size:11px}
html.ccm-on body *:not(:is(${OWN}), :is(${OWN}) *){cursor:default!important}
html.ccm-dd,html.ccm-dd *{cursor:grabbing!important}`;
    D.head.appendChild(ui);
    function overlay() {
      if (F.ov) return;
      const ov = D.createElement('div'); ov.id = 'ccm-ov'; ov.hidden = true;
      ov.innerHTML = '<ccm-b aria-hidden="true"></ccm-b><ccm-cs aria-hidden="true"></ccm-cs><ccm-g class="x"></ccm-g><ccm-g class="y"></ccm-g><ccm-h data-d="mv" title="Arrastar para mover (deslocamento)"></ccm-h><ccm-h data-d="e" title="Arrastar: largura"></ccm-h><ccm-h data-d="s" title="Arrastar: altura"></ccm-h><ccm-h data-d="se" title="Arrastar: largura e altura"></ccm-h><ccm-h data-d="dd" title="Arrastar para outro bloco ou etapa (' + keyHint('dragCancel') + ' cancela)"></ccm-h><ccm-z></ccm-z><ccm-k></ccm-k><ccm-t role="toolbar" aria-label="Ações rápidas do selecionado"></ccm-t><ccm-q role="group" aria-label="Aplicar a" hidden></ccm-q>';
      H.appendChild(ov); F.ov = ov; F.bx = ov.firstChild; F.tb = $('ccm-t', ov); F.sk = $('ccm-k', ov); F.q = $('ccm-q', ov);
      ov.addEventListener('pointerdown', (e) => { if (e.target.closest('ccm-p[data-k=grip]')) gripDown(e); else hDown(F, e); });
      ov.addEventListener('pointermove', (e) => { if (drag && !drag.win) hMove(F, e); });
      ov.addEventListener('pointerup', () => hEnd(true)); ov.addEventListener('pointercancel', () => hEnd(false));
      ov.addEventListener('click', (e) => { const p = e.target.closest('ccm-p'), qb = e.target.closest('ccm-q button'); if (qb) askAnswer(qb.dataset.q); else if (p && p.dataset.k !== 'grip') skClick(p); else if (e.target.closest('ccm-t')) tbClick(e); });
      F.q.addEventListener('mousedown', (e) => e.preventDefault());   // the field being edited keeps its focus
      F.tb.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
      F.tb.addEventListener('mousedown', (e) => e.preventDefault());   // a click on the toolbar keeps the keyboard on the page (Enter, Tab, arrows)
    }
    const pickable = (t) => (!t || t.nodeType !== 1 || (t.closest && t.closest(OWN)) || t === D.body || t === H ? null : t);
    // in edit mode a click selects instead of acting; the editor's own panels stay live. Pressing on the selected element and
    // dragging moves it to another block (as its grip does); the click that ends a drag selects nothing
    let swallow = false, hovEl = null;
    ['click', 'pointerdown', 'mousedown', 'mouseup', 'pointerup', 'dblclick', 'auxclick'].forEach((tp) => window.addEventListener(tp, (e) => {
      if (!on) return; const t = e.target;
      if (e.type === 'pointerdown' && cmIsOpen() && !(t && t.closest && t.closest('#edx-cm, #edx-cms'))) cmClose();   // a press outside closes the floating menu
      if (e.type === 'pointerdown' && e.button === 2) rdown = { x: e.clientX, y: e.clientY };
      if (!t || !t.closest || t.closest(OWN)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.type === 'pointerdown') { swallow = false; const el = els(F)[0]; if (!drag && e.button === 0 && el && el.contains(t) && !e.shiftKey && !e.ctrlKey && !e.metaKey && !addMode && !canMove(el)) drag = { f: F, d: 'dd', win: true, el, x: e.clientX, y: e.clientY, moved: false, at: null }; }
      else if (e.type === 'pointerup' && drag && drag.win) hEnd(true);
      else if (e.type === 'click') { if (swallow) { swallow = false; return; } const el = pickable(t); if (el) select(el, e.shiftKey || e.ctrlKey || e.metaKey || addMode, false, true); }
    }, true));
    window.addEventListener('pointermove', (e) => { if (!on) return; if (drag) { if (drag.win) hMove(F, e); return; } if (e.target.closest && e.target.closest('#edx-tree, #edx-cm, #edx-cms')) return; const t = pickable(e.target); if (t) hovEl = t; if (t !== F.hov && !(e.target.closest && e.target.closest('#ccm-ov'))) { F.hov = t; place(F); } }, { passive: true });
    window.addEventListener('pointercancel', () => { if (drag && drag.win) hEnd(false); });

    function bxHtml(el, c, tag) {
      const r = el.getBoundingClientRect(); if (!r.width && !r.height) return '';
      return `<ccm-x class="${c}" style="left:${r.left - 2}px;top:${r.top - 2}px;width:${r.width + 4}px;height:${r.height + 4}px">${tag ? `<em>${hx(tag)}</em>` : ''}</ccm-x>`;
    }
    function place(f) {
      if (!f.ov) return; f.ov.hidden = !on || X3.on; if (!on || X3.on) return;
      const list = els(f), dd = drag && drag.d === 'dd' && drag.moved;
      let h = list.map((el, i) => bxHtml(el, i ? 'p' : '', '')).join('');   // the toolbar carries the name
      if (dd && drag.at) { const a = drag.at, l = a.line; h += bxHtml(a.t, 't', 'entra em ' + short(a.t)) + `<ccm-i style="left:${l[0]}px;top:${l[1]}px;width:${l[2]}px;height:${l[3]}px"></ccm-i>`; }
      else if (!dd && f.hov && f.hov.isConnected && !list.includes(f.hov)) h += bxHtml(f.hov, 'h', short(f.hov));
      if (f.fl) { if (Date.now() < f.fl.t) h += f.fl.els.map((el) => bxHtml(el, 'ccm-f', '')).join(''); else f.fl = null; }
      if (f.bxH !== h) { f.bx.innerHTML = h; f.bxH = h; }
      handles(f, list[0]); tbPlace(list[0]); stPlace(list[0]);
    }
    function placeAll() { if (LY && stCur() !== LY.st) cmClose(); FR.forEach(place); if (X3.on && X3.sig !== x3Sig()) x3Build(); }
    function handles(f, el) {
      const hs = $$('ccm-h', f.ov), r = el && el.getBoundingClientRect();
      divs(f, el && (!drag || drag.d === 'col') ? el : null);
      if (!el || (!r.width && !r.height)) { hs.forEach((h) => { h.style.display = 'none'; }); return; }
      const c = drag && drag.f === f && drag.c ? drag.c : rzCheck(f, el), W = innerWidth, Hh = innerHeight;
      const my = (Math.max(r.top, 0) + Math.min(r.bottom, Hh)) / 2, mx = (Math.max(r.left, 0) + Math.min(r.right, W)) / 2;
      const pos = { mv: [r.left, r.top, true], e: [r.right, my, !c.why && c.w], s: [mx, r.bottom, !c.why && c.h], se: [r.right, r.bottom, !c.why && c.w && c.h], dd: [r.right, r.top, !canMove(el)] };
      hs.forEach((h) => { const [x, y, ok] = pos[h.dataset.d], show = ok && x >= -8 && x <= W + 8 && y >= -8 && y <= Hh + 8; h.style.display = show ? 'block' : 'none'; if (show) { h.style.left = Math.max(0, Math.min(W, x)) + 'px'; h.style.top = Math.max(0, Math.min(Hh, y)) + 'px'; } });
    }
    // column dividers: over a grid's column gaps, between the items of a flex row, between a table's cells
    const pxs = (v) => String(v).replace(/\[[^\]]*\]/g, ' ').trim().split(/\s+/).map(parseFloat).filter((n) => Number.isFinite(n) && n > 0);
    const inPage = (g) => g && g.nodeType === 1 && ROOT().contains(g) && !isSvg(g) && !inWhole(g);
    function colCtx(el) {
      const tb = el.closest('table');
      if (inPage(tb)) { const cells = tb.rows[0] ? [...tb.rows[0].cells].filter(shown) : []; if (cells.length > 1) return { g: tb, kind: 'table', kids: cells }; }
      for (const g of [el.parentElement, el]) {   // the layout the item sits in first, then the selection's own columns
        if (!inPage(g)) continue;
        const c = cs(F, g);
        if (/grid/.test(c.display)) { const w = pxs(c.gridTemplateColumns); if (w.length > 1) return { g, kind: 'grid', w, gap: parseFloat(c.columnGap) || 0 }; }
        else if (/flex/.test(c.display) && !/column/.test(c.flexDirection)) {
          const ks = kidsOf(g).filter(shown), r0 = ks[0] && ks[0].getBoundingClientRect();
          const line = ks.filter((k) => { const q = k.getBoundingClientRect(); return q.top < r0.bottom && q.bottom > r0.top; });
          if (line.length > 1) return { g, kind: 'flex', kids: line };
        }
      }
      return null;
    }
    function gridBox(g) {   // a grid's content box on screen and its scale
      const r = g.getBoundingClientRect(), k = rzK(g, r), c = cs(F, g);
      return { r, k, c, l: r.left + (parseFloat(c.borderLeftWidth) + parseFloat(c.paddingLeft)) * k, t: r.top + (parseFloat(c.borderTopWidth) + parseFloat(c.paddingTop)) * k, b: r.bottom - (parseFloat(c.borderBottomWidth) + parseFloat(c.paddingBottom)) * k };
    }
    function divPos(x) {   // each divider's screen x, and the band it spans
      if (x.kind === 'grid') {
        const q = gridBox(x.g);
        let s = 0; return x.w.slice(0, -1).map((w, i) => { s += w; return { x: q.l + (s + i * x.gap + x.gap / 2) * q.k, t: q.t, h: Math.max(24, q.b - q.t) }; });
      }
      const rs = x.kids.map((n) => n.getBoundingClientRect()), t = Math.min(...rs.map((q) => q.top)), b = Math.max(...rs.map((q) => q.bottom));
      return rs.slice(0, -1).map((q, i) => ({ x: x.kind === 'table' ? q.right : (q.right + rs[i + 1].left) / 2, t, h: Math.max(24, b - t) }));
    }
    function divs(f, el) {
      const box = $('ccm-cs', f.ov), x = drag && drag.d === 'col' ? colCtx(drag.el) : el ? colCtx(el) : null, ds = x ? divPos(x) : [];
      if (!(drag && drag.d === 'col')) { while (box.children.length > ds.length) box.lastChild.remove(); while (box.children.length < ds.length) box.appendChild(D.createElement('ccm-c')); }
      [...box.children].forEach((n, i) => { const d = ds[i]; n.style.display = d ? 'block' : 'none'; if (!d) return; n.dataset.k = String(i); n.style.left = d.x + 'px'; n.style.top = d.t + 'px'; n.style.height = d.h + 'px'; n.title = `Arraste: largura das colunas ${i + 1} e ${i + 2} (ímã em ½, ⅓, ¼; Alt solta)`; });
    }
    // resize check (measured): a temporary +10 px must change the box
    const RZC = new WeakMap();
    const rzK = (el, b) => (el.offsetWidth ? b.width / el.offsetWidth : 1) || 1;
    function rzCheck(f, el) {
      const m = RZC.get(el); if (m && m.g === R.gen) return m.r;
      const c = cs(f, el); let r;
      if (c.display === 'none' || !el.getClientRects().length) r = { why: 'o elemento não está visível agora.' };
      else if (c.display === 'contents') r = { why: 'exibido como "contents", ele não tem caixa própria.' };
      else if (c.display === 'inline' && !/^(img|svg|input|select|textarea|button|video|canvas|iframe)$/i.test(el.localName)) r = { why: 'elemento em linha (inline): largura e altura não se aplicam. Em Layout, mude Exibição para inline-block ou block.' };
      else {   // grows, or else lifts its maximum to grow (mw, mh), or at least shrinks (a section that fills its stage); centred: cx
        const b = el.getBoundingClientRect(), k = rzK(el, b), old = el.getAttribute('style'), put = (p, v) => el.style.setProperty(p, v, 'important'), moved = (p, v0) => Math.abs(el.getBoundingClientRect()[p] - v0) > 0.5;
        const test = (p, mx, v0) => { put(p, `${v0 / k + 10}px`); if (moved(p, v0)) return [true, false]; put(mx, 'none'); const z = moved(p, v0); el.style.removeProperty(mx); if (z) return [true, true]; put(p, `${Math.max(0, v0 / k - 10)}px`); return [moved(p, v0), false]; };
        const [w, mw] = test('width', 'max-width', b.width);
        put('width', `${Math.max(0, b.width / k - 10)}px`); const cx = Math.abs(el.getBoundingClientRect().left - b.left - 5 * k) < 1; el.style.removeProperty('width');
        const [h, mh] = test('height', 'max-height', b.height);
        if (old == null) el.removeAttribute('style'); else el.setAttribute('style', old);
        r = { w, h, cx, mw, mh };
        if (!r.w && !r.h) r.why = 'o bloco de fora (grade ou flex) ou um limite (máx./mín.) fixa o tamanho: selecione o bloco de fora pelo caminho acima.';
      }
      RZC.set(el, { g: R.gen, r }); return r;
    }
    // move (translate) with snapping guides; resize writes width / height
    const scOf = (el) => { if (!isSvg(el) || el.localName === 'svg') return 1; try { const m = el.ownerSVGElement.getScreenCTM(); return m && m.a > 0 ? m.a : 1; } catch (e) { return 1; } };
    function trOf(f, k) { const el = find(f, k), s = el ? scOf(el) : 1, v = String((E.els[scope][k] || {}).translate || '0px 0px').split(/\s+/).map((x) => (parseFloat(x) || 0) * s); return [v[0] || 0, v[1] || 0]; }
    function trSet(f, k, x, y) {
      const el = find(f, k); if (!el) return;
      const s = scOf(el), r = (v) => Math.round((v / s) * 10) / 10, o = E.els[scope][k] || (E.els[scope][k] = {}), ok = scope + '|' + k + '|translate';
      if (!(ok in E.orig)) E.orig[ok] = 'none'; E.lab[k] = E.lab[k] || labOf(el);
      if (!r(x) && !r(y)) delete o.translate; else o.translate = `${r(x)}px ${r(y)}px`;
      if (!Object.keys(o).length) delete E.els[scope][k];
    }
    function snapC(f) {
      const xs = [], ys = [], vh = innerHeight, list = els(f), pool = new Set(), sc = list[0] && list[0].closest(A.snap || 'section, header, footer, aside, dialog');
      const add = (r) => { if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > vh) return; xs.push(r.left, r.left + r.width / 2, r.right); ys.push(r.top, r.top + r.height / 2, r.bottom); };
      list.forEach((el) => { const p = el.parentElement; if (p) { pool.add(p); [...p.children].forEach((k) => pool.add(k)); } });
      if (sc) { pool.add(sc); [...sc.children].forEach((k) => { pool.add(k); [...k.children].forEach((c) => pool.add(c)); }); }
      pool.forEach((k) => { if (!list.some((el) => el === k || el.contains(k))) add(k.getBoundingClientRect()); });
      const rs = list.map((el) => el.getBoundingClientRect());
      return { xs, ys, g: rs.length ? { l: Math.min(...rs.map((r) => r.left)), r: Math.max(...rs.map((r) => r.right)), t: Math.min(...rs.map((r) => r.top)), b: Math.max(...rs.map((r) => r.bottom)) } : null };
    }
    function snapD(vals, cands, d, lim) { let best = null, at = null; vals.forEach((v) => cands.forEach((c) => { const q = c - (v + d); if (Math.abs(q) <= lim && (best === null || Math.abs(q) < Math.abs(best))) { best = q; at = c; } })); return best === null ? [d, null] : [d + best, at]; }
    function guides(f, gx, gy) { const [a, b] = $$('ccm-g', f.ov); a.style.display = gx === null ? 'none' : 'block'; if (gx !== null) a.style.left = gx + 'px'; b.style.display = gy === null ? 'none' : 'block'; if (gy !== null) b.style.top = gy + 'px'; }
    let snapOn = true; try { snapOn = localStorage.getItem(UK + '.snap') !== '0'; } catch (e) { /* default on */ }
    function hDown(f, e) {
      const h = e.target.closest('ccm-h, ccm-c'), el = els(f)[0]; if (!h || !el) return;
      e.preventDefault(); e.stopPropagation(); try { h.setPointerCapture(e.pointerId); } catch (er) { /* synthetic pointer */ }
      if (h.localName === 'ccm-c') { const x = colCtx(el); if (!x) return; const k = rzK(x.g, x.g.getBoundingClientRect()); drag = { f, d: 'col', el, a: +h.dataset.k, x: e.clientX, y: e.clientY, x0: parseFloat(h.style.left), k, w0: x.w || x.kids.map((n) => n.getBoundingClientRect().width / k), moved: false, last: '' }; return; }
      const d = h.dataset.d;
      if (d === 'dd') { const why = canMove(el); if (why) status('Não dá para mudar de bloco: ' + why); else drag = { f, d, el, x: e.clientX, y: e.clientY, moved: false, at: null }; return; }
      const b = el.getBoundingClientRect(), k = rzK(el, b), c = d === 'mv' ? { w: 1, h: 1 } : rzCheck(f, el);
      if (c.why) { status('Não dá para redimensionar: ' + c.why); return; }
      drag = { f, d, c, b, x: e.clientX, y: e.clientY, w: b.width / k, h: b.height / k, k, trs: sel.map((kk) => trOf(f, kk)), sn: snapC(f), moved: false, last: '' };
    }
    function hMove(f, e) {
      if (!drag || drag.f !== f) return;
      if (drag.d === 'dd') { dndMove(e); return; }
      let dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 2) return; drag.moved = true;
      if (drag.d === 'col') { colMove(f, e, dx); return; }
      let gx = null, gy = null;
      if (drag.d === 'mv') {
        const gg = drag.sn && drag.sn.g;
        if (snapOn && !e.altKey && gg) { [dx, gx] = snapD([gg.l, (gg.l + gg.r) / 2, gg.r], drag.sn.xs, dx, 6); [dy, gy] = snapD([gg.t, (gg.t + gg.b) / 2, gg.b], drag.sn.ys, dy, 6); }
        guides(f, gx, gy); sel.forEach((kk, i) => trSet(f, kk, drag.trs[i][0] + dx, drag.trs[i][1] + dy)); R.applyCss(); placeAll();
      } else {   // the edge under the pointer snaps to the edges around; a centred box takes twice the pointer's way in width
        if (snapOn && !e.altKey) { if (drag.d !== 's') [dx, gx] = snapD([drag.b.right], drag.sn.xs, dx, 6); if (drag.d !== 'e') [dy, gy] = snapD([drag.b.bottom], drag.sn.ys, dy, 6); }
        guides(f, gx, gy);
        drag.last = rzSet(f, drag.d !== 's' ? drag.w + (dx * (drag.c.cx ? 2 : 1)) / drag.k : null, drag.d !== 'e' ? drag.h + dy / drag.k : null, [e.clientX, e.clientY], drag.c, gx !== null || gy !== null);
      }
    }
    function hEnd(ok) {
      if (!drag) return; const c = drag; drag = null; guides(c.f, null, null); $('ccm-z', c.f.ov).style.display = 'none'; H.classList.remove('ccm-dd');
      if (c.d === 'dd') { if (c.win && c.moved) swallow = true; if (ok && c.moved && c.at) setMove(c.el, c.at.t, c.at.i); else if (c.moved) status('Arraste cancelado: nada mudou.'); placeAll(); return; }
      if (c.moved && ok) { commit(); fill(); status(c.d === 'mv' ? 'Movido (deslocamento). Ctrl+Z desfaz; "Voltar ao lugar" zera.' : c.d === 'col' ? `Colunas: ${c.last}. Ctrl+Z desfaz.` : `Tamanho: ${c.last}. Ctrl+Z desfaz.`); }
      else if (c.moved) restore(hist[hi]);
      placeAll();
    }
    function rzSet(f, w, h, at, c, snapped) {
      const el = els(f)[0]; if (!el) return '';
      if (w != null) { const v = String(Math.max(0, Math.round(w))); setProp('width', v, true); if (c && c.mw) setProp('max-width', v, true); }
      if (h != null) { const v = String(Math.max(0, Math.round(h))); setProp('height', v, true); if (c && c.mh) setProp('max-height', v, true); }
      const b = el.getBoundingClientRect(), k = rzK(el, b), aw = Math.round(b.width / k), ah = Math.round(b.height / k), z = $('ccm-z', f.ov);
      const ask = (w != null && Math.abs(aw - Math.round(w)) > 1) || (h != null && Math.abs(ah - Math.round(h)) > 1);
      z.textContent = `${aw} × ${ah} px${snapped ? ' · ímã' : ''}${ask ? ' · o layout limita' : ''}`; zAt(z, at);
      return `${aw} × ${ah} px`;
    }
    function askHold(p, v) { askQ = askQ.filter((q) => q[0] !== p); askQ.push([p, v]); askShow(); }   // the last value per property waits for the answer
    function askShow() {
      const q = F.q, el = els(refF())[0]; if (!q || !el) return;
      const n = patEls(patKey(el)).length, ps = [...new Set(askQ.map((x) => PNM[x[0]] || x[0]))];
      q.innerHTML = `<span>${hx(ps.slice(0, 2).join(', '))}${ps.length > 2 ? '…' : ''}: aplicar a</span><button type="button" data-q="one">Só este</button><button type="button" data-q="all">Todos iguais (${n})</button><button type="button" data-q="x" title="Cancelar (${keyHint('askCancel')})" aria-label="Cancelar">×</button>`;
      q.hidden = false; placeAll(); status('Perguntar: escolha "Só este" ou "Todos iguais". A resposta vale até trocar a seleção.');
    }
    function askDrop() { askQ = []; if (F.q) F.q.hidden = true; }
    function askAnswer(v) {
      if (v === 'x') { askDrop(); fill(); placeAll(); status('Edição cancelada.'); return; }
      ask = { s: sel.join('|'), v }; const q = askQ; askDrop();
      q.forEach(([p, val]) => setProp(p, val, true)); applyAll(); lastCommit = 0; commit();
      status(`${v === 'all' ? 'Todos iguais' : 'Só este'}: vale para esta seleção (${SCN[scope]}). Ctrl+Z desfaz.`);
    }
    function flash(list) { F.fl = { els: list.slice(0, 400), t: Date.now() + 1600 }; placeAll(); setTimeout(placeAll, 1650); }   // their outlines, for a moment
    const zAt = (z, at) => { z.style.display = 'block'; z.style.left = Math.max(0, Math.min(innerWidth - z.offsetWidth - 8, at[0] + 14)) + 'px'; z.style.top = Math.min(innerHeight - 30, at[1] + 14) + 'px'; };
    function colMove(f, e, dx) {   // the two columns beside the divider share their width; the ímã holds ½, ⅓, ¼ of the pair
      const a = drag.a, w = drag.w0.slice(), tot = w[a] + w[a + 1], x = colCtx(drag.el); if (!x || w.length < a + 2) return;
      let d = Math.max(16 - w[a], Math.min(w[a + 1] - 16, dx / drag.k)), gx = null, lab = '';
      if (snapOn && !e.altKey) { const fr = [[1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾']].find(([q]) => Math.abs(q * tot - w[a] - d) * drag.k <= 6); if (fr) { d = fr[0] * tot - w[a]; gx = drag.x0 + d * drag.k; lab = ` · ímã ${fr[1]}`; } }
      w[a] += d; w[a + 1] -= d;
      if (x.kind === 'grid') setProp('grid-template-columns', frs(w), true, x.g);
      else [a, a + 1].forEach((j) => { const n = x.kids[j]; if (!n) return; if (x.kind === 'table') setProp('width', String(Math.round(w[j])), true, n); else { setProp('flex-basis', String(Math.round(w[j])), true, n); setProp('flex-grow', '0', true, n); setProp('flex-shrink', '1', true, n); } });
      guides(f, gx, null);
      drag.last = `${a + 1}: ${Math.round(w[a])} px · ${a + 2}: ${Math.round(w[a + 1])} px`;
      const z = $('ccm-z', f.ov); z.textContent = `Coluna ${drag.last}${lab}`; zAt(z, [e.clientX, e.clientY]);
    }
    const frs = (w) => { const m = w.reduce((s, v) => s + v, 0) / w.length || 1; return w.map((v) => `minmax(0, ${+(v / m).toFixed(3)}fr)`).join(' '); };

    // ---------- editing (setProp / text / remove / order, per scope bucket) ----------
    const CPROPS = ['color', 'background-color', 'border-color', 'fill', 'stroke'];
    function tokOf(v) {   // a colour equal to one of the theme's tokens is kept as that token, so it follows every palette and mode
      const t = String(v || '').trim(); if (!/^#|^rgb/i.test(t)) return v;
      const probe = D.createElement('i'); D.body.appendChild(probe);
      const nrm = (c) => { probe.style.color = ''; probe.style.color = c; return getComputedStyle(probe).color; };
      const want = nrm(t), rs = getComputedStyle(H), pref = A.tokens ? A.tokens() : [];
      const names = pref.concat(tokens().filter((n) => !pref.includes(n)));
      const hit = names.find((n) => { const x = rs.getPropertyValue(n).trim(); return x && /^#|^rgb/i.test(x) && nrm(x) === want; });
      probe.remove(); return hit ? `var(${hit})` : v;
    }
    function setProp(p, v, quiet, only) {   // only: one element (a grid, a column's cell) in place of the selection
      const f = only ? F : refF(), list = only ? [only] : els(f); if (!list.length) return;
      const m0 = eff(); if (m0 === null && !only) { askHold(p, v); return; }
      if (CPROPS.includes(p)) v = tokOf(v);
      const val = valOf(p, v);
      const side = p.split('-')[0], lk = $('#edx-lk-' + side), ps = lk && lk.checked && SIDES[side] && SIDES[side].includes(p) ? SIDES[side] : [p];
      const all = m0 === 'all', bag = (all ? E.pat : E.els)[scope], keys = all ? [only ? patOf(only) : patKey(list[0])] : only ? [keyOf(only)] : sel.filter((k) => find(f, k));
      keys.forEach((k) => {
        const el = all || only ? list[0] : find(f, k), o = bag[k] || (bag[k] = {}), c = cs(f, el);
        E.lab[k] = E.lab[k] || (all ? 'todos iguais: ' : '') + labOf(el);
        ps.forEach((q) => { const ok = scope + '|' + k + '|' + q; if (!(ok in E.orig)) E.orig[ok] = c.getPropertyValue(q).trim(); if (val === null) delete o[q]; else o[q] = val; });
        if (val && (p === 'border-width' || BSIDES.includes(p)) && !o['border-style'] && c.getPropertyValue('border-top-style') === 'none') {
          if (p !== 'border-width') BSIDES.forEach((q) => { if (!o[q] && !o['border-width']) { const ok = scope + '|' + k + '|' + q; if (!(ok in E.orig)) E.orig[ok] = c.getPropertyValue(q); o[q] = '0px'; } });
          o['border-style'] = 'solid';
        }
        if (val && p === 'border-color' && !o['border-width'] && !BSIDES.some((q) => o[q]) && parseFloat(c.borderTopWidth) === 0) { o['border-style'] = 'solid'; o['border-width'] = '2px'; }
        if (!Object.keys(o).length) delete bag[k];
      });
      if (quiet) { R.applyCss(); placeAll(); return; }
      applyAll(); commit();
    }
    function setTxt(el, a, v) {
      const k = keyOf(el); if (!k) return;
      const o = E.txt[k] || (E.txt[k] = {}), okey = 'txt|' + k + '|' + a;
      if (!(okey in E.orig) && !(a === 't' && txOwn(el))) E.orig[okey] = a === 't' ? origText(el) : el.getAttribute(a) || '';   // a draft's words are no original
      E.lab[k] = E.lab[k] || labOf(el);
      if (v === E.orig[okey]) { delete o[a]; R.restoreTxt(k); } else o[a] = v;
      if (!Object.keys(o).length) delete E.txt[k];
      applyAll(); commit();
    }
    const cfOpen = () => { const c = $('#edx-cf'); return !!c && !c.hidden; };
    function askDel() {
      if (rvOn) return;   // the removal confirmation lives in the hidden editing body
      const list = els(refF()); if (!list.length) return;
      const s = $('[data-sec="el"]'); if (s) s.open = true;
      $('#edx-cf-t').textContent = `Remover ${list.length} ${list.length === 1 ? 'elemento' : 'elementos'} (${SCN[scope]})? ${labOf(list[0])}. Dá para desfazer (Ctrl+Z ou Desfazer).`;
      $('#edx-cf').hidden = false; $('#edx-cf-ok').focus();
    }
    function cancelDel(back) { const c = $('#edx-cf'); if (!c || c.hidden) return; c.hidden = true; if (back) $('#edx-del').focus(); }
    function rmKey(k, el) {   // a copy goes away for good; any other element is hidden in this scope
      const c = cpSrc(k);
      if (c) { const a = E.dup[c.sc][c.k].filter((x) => x !== c.id); if (a.length) E.dup[c.sc][c.k] = a; else delete E.dup[c.sc][c.k]; purge(k); }
      else { E.del[scope][k] = 1; if (el) E.lab[k] = E.lab[k] || labOf(el); }
    }
    function del() {
      const f = refF(), n = sel.length; sel.forEach((k) => rmKey(k, find(f, k)));
      select(null); applyAll(); commit(); status(`${n} ${n === 1 ? 'elemento removido' : 'elementos removidos'} (${SCN[scope]}). Ctrl+Z desfaz.`);
    }
    function clearSel() {
      const f = refF(), first = els(f)[0], par = first && first.parentElement;
      if (par) delete E.ord[scope][keyOf(par)];
      if (E.tx) for (const el of els(f)) { const id = txId(el); for (const l in E.tx?.[id]?.v) txCut(id, l); }   // their drafted site texts too
      sel.forEach((k) => { delete E.els[scope][k]; delete E.del[scope][k]; delete E.mov[scope][k]; delete E.use[k]; if (E.dup[scope][k]) unDup(scope, k); if (E.txt[k]) { R.restoreTxt(k); delete E.txt[k]; } });
      if (eff() === 'all' && first) delete E.pat[scope][patKey(first)];
      applyAll(); commit(); status(`Edições dos selecionados limpas (${SCN[scope]}; textos e estilos em todos).`);
    }
    function nudge(dx, dy) { const f = refF(); if (!f) return; sel.forEach((k) => { const t = trOf(f, k); trSet(f, k, t[0] + dx, t[1] + dy); }); applyAll(); commit(); }
    function home() { sel.forEach((k) => { const o = E.els[scope][k]; if (o) { delete o.translate; if (!Object.keys(o).length) delete E.els[scope][k]; } }); applyAll(); commit(); status('Deslocamento zerado.'); }
    function align(ax, pos) {
      const f = refF(), list = els(f); if (list.length < 2) { status('Para alinhar, selecione 2 ou mais (Shift + clique). O primeiro é a referência.'); return; }
      const a = list[0].getBoundingClientRect();
      sel.slice(1).forEach((k) => { const el = find(f, k); if (!el) return; const r = el.getBoundingClientRect(), t = trOf(f, k);
        if (ax === 'h') t[0] += pos === 0 ? a.left - r.left : pos === 1 ? a.left + a.width / 2 - (r.left + r.width / 2) : a.right - r.right;
        else t[1] += pos === 0 ? a.top - r.top : pos === 1 ? a.top + a.height / 2 - (r.top + r.height / 2) : a.bottom - r.bottom;
        trSet(f, k, t[0], t[1]); });
      applyAll(); commit();
    }
    function distribute(ax) {
      const f = refF(); if (sel.length < 3) { status('Para espaçar por igual, selecione 3 ou mais (Shift + clique).'); return; }
      const it = sel.map((k) => { const el = find(f, k), r = el && el.getBoundingClientRect(); return r && { k, a: ax === 'h' ? r.left : r.top, z: ax === 'h' ? r.width : r.height }; }).filter(Boolean).sort((x, y) => x.a - y.a);
      const n = it.length; if (n < 3) return; const span = it[n - 1].a + it[n - 1].z - it[0].a, gap = (span - it.reduce((t, x) => t + x.z, 0)) / (n - 1);
      let pos = it[0].a + it[0].z + gap;
      for (let i = 1; i < n - 1; i++) { const d = pos - it[i].a, t = trOf(f, it[i].k); if (ax === 'h') t[0] += d; else t[1] += d; trSet(f, it[i].k, t[0], t[1]); pos += it[i].z + gap; }
      applyAll(); commit(); status(`Espaço igual entre ${n}: ${Math.round(gap)} px.`);
    }
    // order: CSS order among siblings of a flex/grid parent, or a block parent that lays out identically as flex column
    const NOORD = /^(table|thead|tbody|tfoot|tr|colgroup|select|details|summary|ul|ol)$/;
    const CHK = new WeakMap();
    const visOrder = (f, par) => kidsOf(par).map((k, i) => [i + 1, Number(cs(f, k).order) || 0]).sort((a, b) => a[1] - b[1] || a[0] - b[0]).map((x) => x[0]);
    function ordCheck(f, par) {
      const m = CHK.get(par); if (m && m.g === R.gen) return m.r;
      let r; const d = cs(f, par).display;
      if (par === D.body || par === ROOT()) r = { why: 'O bloco de fora é a página inteira: selecione algo dentro de uma etapa.' };
      else if (isSvg(par) || (NOORD.test(par.localName) && !/flex|grid/.test(d))) r = { why: 'Este bloco de fora (tabela, lista, details ou SVG) não troca a ordem sem mudar o visual.' };
      else if ([...par.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) r = { why: 'O bloco de fora mistura texto solto com elementos: a ordem só troca entre elementos.' };
      else if (/flex|grid/.test(d)) r = { disp: '' };
      else if (!/^(block|flow-root|list-item)$/.test(d)) r = { why: `O bloco de fora é exibido como "${d}": aqui a ordem não muda sem mudar o visual.` };
      else {
        const kids = [...par.children], rect = () => [par, ...kids].map((k) => { const b = k.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; }), base = rect();
        r = { why: 'Trocar a ordem aqui mudaria o visual (margens que se juntam ou itens em linha): selecione o bloco de fora pelo caminho acima.' };
        for (const [disp, p, v] of [['flex', 'flex-direction', 'column'], ['grid', 'grid-template-columns', 'minmax(0, 1fr)']]) {
          const old = par.getAttribute('style'); par.style.setProperty('display', disp, 'important'); par.style.setProperty(p, v, 'important');
          const now = rect(); if (old == null) par.removeAttribute('style'); else par.setAttribute('style', old);
          if (now.every((a, i) => a.every((x, j) => Math.abs(x - base[i][j]) <= 0.5))) { r = { disp: `display:${disp} !important;${p}:${v} !important` }; break; }
        }
      }
      CHK.set(par, { g: R.gen, r }); return r;
    }
    function ordCtx() {
      const f = refF(), list = els(f); if (!list.length) return { why: 'Selecione um elemento.' };
      const par = list[0].parentElement;
      if (!par || list.some((el) => el.parentElement !== par)) return { why: 'Para mover juntos, os selecionados precisam estar no mesmo bloco de fora.' };
      if (list.some((el) => el.hasAttribute('data-ccm-x'))) return { why: 'Cópias e elementos que mudaram de bloco não usam esta ordem: arraste-os para a posição.' };
      const pk = keyOf(par), kids = kidsOf(par), o = E.ord[scope][pk] && E.ord[scope][pk].n === kids.length ? E.ord[scope][pk] : null, chk = o ? { disp: o.disp } : ordCheck(f, par);
      if (chk.why) return chk; if (kids.length < 2) return { why: 'O bloco de fora só tem este elemento.' };
      return { f, par, pk, kids, order: o ? o.order.slice() : visOrder(f, par), mine: list.map((el) => kids.indexOf(el) + 1), disp: chk.disp };
    }
    function moveTo(where) {
      const c = ordCtx(); if (c.why) { status(c.why); return; }
      const blk = c.order.filter((n) => c.mine.includes(n)), rest = c.order.filter((n) => !c.mine.includes(n)), first = c.order.indexOf(blk[0]), last = c.order.indexOf(blk[blk.length - 1]);
      const at = where === 'home' ? 0 : where === 'end' ? rest.length : where === 'up' ? (first ? rest.indexOf(c.order[first - 1]) : 0) : last < c.order.length - 1 ? rest.indexOf(c.order[last + 1]) + 1 : rest.length;
      const next = [...rest.slice(0, at), ...blk, ...rest.slice(at)];
      if (next.join() === c.order.join()) { status('Já está nesta posição.'); return; }
      let o = E.ord[scope][c.pk]; if (!o || o.n !== c.kids.length) o = E.ord[scope][c.pk] = { n: c.kids.length, disp: c.disp, rotulo: labOf(c.par), orig: c.order.slice() };
      o.order = next;
      if (next.join() === o.orig.join()) delete E.ord[scope][c.pk];
      applyAll(); commit(); status(`Movido da posição ${first + 1} para ${next.indexOf(blk[0]) + 1} de ${next.length} (${SCN[scope]}). Ctrl+Z desfaz.`);
    }
    function ordReset() { const c = ordCtx(); if (c.why || !E.ord[scope][c.pk]) return; delete E.ord[scope][c.pk]; applyAll(); commit(); status('Ordem original restaurada neste bloco.'); }

    // structure: what moves, where it may enter, the drop slot under the pointer
    function canMove(el) {
      const rt = ROOT();
      if (!el || el === rt || !rt.contains(el)) return 'só elementos de dentro das etapas do site mudam de bloco.';
      if (stList().includes(el) || (PN.inner && el.matches(PN.inner) && stList().includes(el.parentElement))) return 'a etapa fica no lugar (o tamanho dela muda pelas alças): selecione algo dentro dela.';
      if (isSvg(el) && el.localName !== 'svg') return 'é parte de um desenho (SVG): selecione o desenho inteiro.';
      if (inWhole(el)) return 'é conteúdo de uma demonstração ao vivo: selecione o quadro inteiro.';
      return '';
    }
    const CTAG = /^(div|section|article|aside|header|footer|nav|ul|ol|li|dl|figure|details|form|fieldset|blockquote|thead|tbody|tfoot|tr|td|th)$/;
    function okTgt(t, src) {   // a block that takes children: no text runs, links, buttons, drawings, live demos; table parts take table parts
      const inl = !!src && t && t.localName === 'p' && /^(a|span|button|b|i|em|strong|small|code|label|img|svg)$/.test(src.localName);   // a paragraph takes links, buttons and spans
      if (!t || t.nodeType !== 1 || (!CTAG.test(t.localName) && !inl) || !ROOT().contains(t) || t.closest('svg, [data-ccm-d], ccm-ph') || (WHOLE && t.closest(WHOLE)) || stList().includes(t)) return false;
      if (src && (t === src || src.contains(t))) return false;
      const rowish = /^(tr|td|th)$/.test(src ? src.localName : '');
      if (/^(thead|tbody|tfoot)$/.test(t.localName)) return !!src && src.localName === 'tr';
      if (t.localName === 'tr') return !!src && /^t[dh]$/.test(src.localName);
      if (rowish) return false;
      return !/^(inline|contents|none)$/.test(cs(F, t).display) && !!t.getClientRects().length;
    }
    function homeOf(el) { const r = [...R.AP.values()].find((x) => x.el === el), n = r ? r.ph : el, p = n.parentElement; return { p, i: p ? kidsOf(p).indexOf(n) : -1 }; }
    function dropAt(x, y, src) {
      let t = D.elementsFromPoint(x, y).find((n) => !(n.closest && n.closest('#ccm-ov')));
      if (t && t.closest && t.closest(OWN)) return null;   // over the editor's panel or the owner's control
      while (t && t !== D.body && !okTgt(t, src)) t = t.parentElement;
      if (!t || t === D.body) return null;
      for (let n = 0; n < 3 && okTgt(t.parentElement, src); n++) {   // a one-child wrapper (a card's li) or a pointer near a block's edge: beside it
        const r = t.getBoundingClientRect(), band = Math.min(14, r.width / 5, r.height / 5), one = kidsOf(t).filter((k) => k !== src && k.getClientRects().length).length <= 1;
        if (!one && x - r.left > band && r.right - x > band && y - r.top > band && r.bottom - y > band) break;
        t = t.parentElement;
      }
      const kids = kidsOf(t), vis = kids.filter((k) => k !== src && k.localName !== 'ccm-ph' && k.getClientRects().length);
      let i = kids.length, line;
      if (!vis.length) { const r = t.getBoundingClientRect(); line = [r.left + 6, r.top + 6, Math.max(12, r.width - 12), 3]; }
      else {
        let best = null, bd = Infinity;
        vis.forEach((k) => { const r = k.getBoundingClientRect(), dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom), d = dx * dx + dy * dy; if (d < bd) { bd = d; best = { k, r }; } });
        const { k, r } = best, row = vis.some((o) => { if (o === k) return false; const q = o.getBoundingClientRect(); return q.top < r.bottom - 2 && q.bottom > r.top + 2; });
        const after = row ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
        const nx = after ? nextCounted(k) : k; i = nx ? kids.indexOf(nx) : kids.length; if (i < 0) i = kids.length;
        line = row ? [(after ? r.right + 3 : r.left - 3) - 1.5, r.top, 3, r.height] : [r.left, (after ? r.bottom + 3 : r.top - 3) - 1.5, r.width, 3];
      }
      const hm = homeOf(src), hm0 = hm.i >= 0 && hm.p === t && (i === hm.i || i === hm.i + 1);
      return { t, i, home: hm0, line };
    }
    function dndMove(e) {
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true; H.classList.add('ccm-dd');
      drag.at = dropAt(e.clientX, e.clientY, drag.el); place(F);
      const z = $('ccm-z', F.ov), a = drag.at;
      z.textContent = !a ? `Aqui não: solte dentro de um bloco (${keyHint('dragCancel')} cancela)` : a.home ? 'Volta ao lugar de origem' : `Entra em ${short(a.t)}, posição ${a.i + 1}`; zAt(z, [e.clientX, e.clientY]);
    }
    function setMove(el, t, i) {   // el enters t before its i-th counted child (scope of the moment); back home drops the move
      const k = keyOf(el), hm = homeOf(el), tk = keyOf(t);
      if (!k || !tk) return;
      if (hm.i >= 0 && hm.p === t && (i === hm.i || i === hm.i + 1)) {
        if (E.mov[scope][k]) { delete E.mov[scope][k]; applyAll(); commit(); status(`De volta ao bloco de origem (${SCN[scope]}). Ctrl+Z desfaz.`); return; }
        if (scope === 'b' || !R.AP.has(k)) { status('Mesmo lugar: nada mudou.'); return; }
      }   // else: moved for both widths, kept home for this one (a move beside its own placeholder)
      const m = E.mov[scope][k]; if (m && m.to === tk && m.i === i && el.parentElement === t) { status('Mesmo lugar: nada mudou.'); return; }
      E.mov[scope][k] = { to: tk, i }; E.lab[k] = E.lab[k] || labOf(el); E.lab[tk] = E.lab[tk] || labOf(t);
      applyAll(); commit(); fill(); status(`Movido para ${short(t)}, posição ${i + 1} (${SCN[scope]}). Ctrl+Z desfaz; "Voltar ao bloco de origem" desfaz só este.`);
    }
    function purge(p) {   // a copy that goes: its own edits go with it
      const hit = (k) => k === p || k.startsWith(p + ' > ');
      for (const b of ['els', 'del', 'ord', 'mov']) for (const sc of SCS) for (const k in E[b][sc]) if (hit(k)) delete E[b][sc][k];
      for (const k in E.txt) if (hit(k)) { R.restoreTxt(k); delete E.txt[k]; }
      for (const k in E.use) if (hit(k)) delete E.use[k];
      for (const k in E.orig) { const q = k.split('|')[1]; if (q && hit(q)) delete E.orig[k]; }
      for (const k in E.lab) if (hit(k)) delete E.lab[k];
    }
    function unDup(sc, k) { (E.dup[sc][k] || []).forEach((id) => purge(cpKey(k, id))); delete E.dup[sc][k]; }
    function dupEls(list, quiet) {   // a copy right after its original (a copy's copy is one more of the original); selected after
      const made = [];
      for (const el of list) {
        const why = canMove(el); if (why) { status('Não dá para duplicar: ' + why); continue; }
        let k = keyOf(el); const c = cpSrc(k); if (c) k = c.k;
        const id = VE.review.nextId(E, rv.pub, k);
        (E.dup[scope][k] = E.dup[scope][k] || []).push(id); E.lab[k] = E.lab[k] || labOf(el); made.push(cpKey(k, id));
      }
      if (!made.length) return;
      applyAll(); if (!quiet) sel = made.filter((k) => find(F, k)); commit(); fill(); placeAll();
      status(`${made.length === 1 ? 'Cópia criada' : made.length + ' cópias criadas'} (${SCN[scope]}). O texto de uma cópia muda nela mesma, pelo campo Texto. Ctrl+Z desfaz.`);
    }
    function rmEls(list) { list.forEach((el) => rmKey(keyOf(el), el)); applyAll(); commit(); }
    let clip = null, cb = null;   // the editor's clipboard: clip = cut (moves once), cb = copied (pastes a new copy each time)
    function cut() { const el = els(refF())[0]; if (!el) return; const why = canMove(el); if (why) { status('Não dá para recortar: ' + why); return; } clip = keyOf(el); cb = null; fill(); status(`Recortado: ${labOf(el)}. Selecione o bloco de destino e use Colar (Ctrl+V) ou Colar depois.`); }
    function copy() { const el = els(refF())[0]; if (!el) return; const why = canMove(el); if (why) { status('Não dá para copiar: ' + why); return; } cb = keyOf(el); clip = null; E.lab[cb] = E.lab[cb] || labOf(el); fill(); status(`1 item copiado: ${labOf(el)}. Selecione onde colar e use Colar (Ctrl+V); cada Ctrl+V cola mais uma cópia.`); }
    // a pasted copy takes the layout of where it lands: the original's position-like edits stay behind, its look and text go along
    const POSP = /^(width|height|min-|max-|margin|translate|order|flex|grid-(row|column|area)|align-self|justify-self)/;
    function carry(from, to) {
      const sub = (k) => (k === from ? to : k.startsWith(from + ' > ') ? to + k.slice(from.length) : null);
      for (const sc of SCS) {
        for (const k in E.els[sc]) { const n = sub(k); if (!n) continue; const o = {}; for (const p in E.els[sc][k]) if (k !== from || !POSP.test(p)) { o[p] = E.els[sc][k][p]; const ok = `${sc}|${k}|${p}`; if (ok in E.orig) E.orig[`${sc}|${n}|${p}`] = E.orig[ok]; } if (Object.keys(o).length) E.els[sc][n] = o; }
        for (const k in E.del[sc]) { const n = sub(k); if (n && k !== from) E.del[sc][n] = 1; }
      }
      for (const k in E.txt) { const n = sub(k); if (!n) continue; E.txt[n] = Object.assign({}, E.txt[k]); for (const a in E.txt[k]) { const ok = `txt|${k}|${a}`; if (ok in E.orig) E.orig[`txt|${n}|${a}`] = E.orig[ok]; } }
      for (const k in E.use) { const n = sub(k); if (n) E.use[n] = E.use[k].slice(); }
      for (const k in E.lab) { const n = sub(k); if (n && !(n in E.lab)) E.lab[n] = E.lab[k]; }
    }
    function pasteCopy(src, t, i) {
      const k = cb, c = cpSrc(k), base = c ? c.k : k;
      const id = VE.review.nextId(E, rv.pub, base), ck = cpKey(base, id);
      (E.dup[scope][base] = E.dup[scope][base] || []).push(id); E.lab[base] = E.lab[base] || labOf(src);
      carry(k, ck); E.mov[scope][ck] = { to: keyOf(t), i }; E.lab[keyOf(t)] = E.lab[keyOf(t)] || labOf(t);
      for (const n of keysOf(E)) if (n === ck || n.startsWith(ck + ' > ')) { const el = R.find(k + n.slice(ck.length)); if (el) E.fp[n] = fpOf(el); }   // stamped from the source: the copy may not render at this width
      applyAll(); sel = [ck]; lastCommit = 0; commit(); fill(); placeAll();   // each paste is its own undo step
      status(`Colado em ${short(t)}, posição ${i + 1} (${SCN[scope]}): a cópia segue o layout de lá. Ctrl+V cola outra; Ctrl+Z desfaz.`);
    }
    function paste(into) {   // into: null = inside the selection when it takes children, else right after it
      const key = clip || cb, src = key && find(F, key), t0 = els(refF())[0];
      if (!src) { clip = cb = null; status('Nada copiado nem recortado: selecione um elemento e use Copiar (Ctrl+C) ou Recortar (Ctrl+X).'); fill(); return; }
      if (!t0) return;
      if (into == null) into = okTgt(t0, src) && (!/^(li|dt|dd|td|th)$/.test(t0.localName) || /^(tr|td|th)$/.test(src.localName));   // an item of a list or a table: the paste goes after it
      const t = into ? t0 : t0.parentElement, nx = into ? null : nextCounted(t0), i = into || !nx ? kidsOf(t).length : kidsOf(t).indexOf(nx);
      if (!okTgt(t, src)) { status(`Este bloco não recebe elementos (texto, link, botão, desenho, demonstração ao vivo, fora das etapas ou dentro do próprio ${clip ? 'recortado' : 'copiado'}).`); return; }
      if (cb) { pasteCopy(src, t, i); return; }
      clip = null; sel = [keyOf(src)]; setMove(src, t, i); fill(); placeAll();
    }
    function mvHome() {
      const ks = sel.filter((k) => E.mov[scope][k]); if (!ks.length) { status(`Nada movido de bloco aqui (${SCN[scope]}).`); return; }
      ks.forEach((k) => delete E.mov[scope][k]); applyAll(); commit(); status('De volta ao bloco de origem. Ctrl+Z desfaz.');
    }
    // grids: the track lists (columns: proportions kept, rows: an empty row to fill or the last explicit one out); tables: rows and cells
    const gridOf = (el) => [el, el && el.parentElement].find((g) => inPage(g) && /grid/.test(cs(F, g).display)) || null;
    const trks = (v) => { const out = []; let d = 0, s = ''; for (const ch of String(v).trim()) { if (ch === '(') d++; else if (ch === ')') d--; if (/\s/.test(ch) && !d) { if (s) out.push(s); s = ''; } else s += ch; } if (s) out.push(s); return out; };
    function trk(ax, d, g0) {   // g0: this grid, in place of the selection's
      const el = els(refF())[0]; if (!el && !g0) return;
      const tb = g0 ? null : el.closest('table');
      if (inPage(tb)) {
        if (ax === 'r') { const tr = el.closest('tr'); if (!tr) return; if (d > 0) dupEls([tr], true); else rmEls([tr]); status(d > 0 ? 'Linha duplicada.' : 'Linha removida.'); return; }
        const td = el.closest('td, th'); if (!td) { status('Selecione uma célula da coluna.'); return; }
        const cells = [...tb.rows].map((r) => r.cells[td.cellIndex]).filter(Boolean); if (d > 0) dupEls(cells, true); else rmEls(cells); status(d > 0 ? 'Coluna duplicada.' : 'Coluna removida.'); return;
      }
      const g = g0 || gridOf(el); if (!g) { status('Selecione uma grade (ou um item dela) ou uma célula de tabela.'); return; }
      const c = cs(F, g), n0 = pxs(c.gridTemplateRows).length;
      if (ax === 'c') {
        const w = pxs(c.gridTemplateColumns); if (d < 0 && w.length < 2) { status('A grade já tem uma coluna só.'); return; }
        setProp('grid-template-columns', frs(d > 0 ? [...w, w.reduce((s, v) => s + v, 0) / w.length] : w.slice(0, -1)), false, g);
        status(`Grade com ${pxs(cs(F, g).gridTemplateColumns).length} colunas (${SCN[scope]}). Ctrl+Z desfaz.`); return;
      }
      const o = ((eff() === 'all' ? E.pat[scope][patOf(g)] : E.els[scope][keyOf(g)]) || {})['grid-template-rows'], h = pxs(c.gridTemplateRows), t = o ? trks(o) : h.map(() => 'auto');
      if (d > 0) t.push(`minmax(${Math.round(h.reduce((s, v) => s + v, 0) / (h.length || 1)) || 80}px, auto)`);
      else if (t.length <= 1) { status('A grade já tem uma linha só.'); return; } else t.pop();
      setProp('grid-template-rows', t.every((x) => x === 'auto') ? '' : t.join(' '), false, g);
      const n1 = pxs(cs(F, g).gridTemplateRows).length;
      status(d > 0 ? `Linha vazia no fim da grade (${n1} linhas): arraste itens para ela ou duplique um item.` : n1 < n0 ? `Grade com ${n1} linhas.` : 'A grade cria as linhas que os itens pedem: para tirar esta, remova ou mova os itens dela.');
    }
    function trkAt(g, i, d) {   // a grid's column i: one more right after it (the average width) or this one out
      const w = pxs(cs(F, g).gridTemplateColumns); if (d < 0 && w.length < 2) { status('A grade já tem uma coluna só.'); return; }
      if (d > 0) w.splice(i + 1, 0, w.reduce((s, v) => s + v, 0) / w.length); else w.splice(i, 1);
      setProp('grid-template-columns', frs(w), false, g);
      status(`${d > 0 ? `Coluna nova depois da ${i + 1}` : `Coluna ${i + 1} fora`}: ${w.length} ${w.length === 1 ? 'coluna' : 'colunas'} (${SCN[scope]}). Ctrl+Z desfaz.`);
    }
    function colEq() { const el = els(refF())[0], gr = el && gridOf(el); if (!gr) { status('Colunas iguais: selecione uma grade ou um item dela.'); return; } const n = pxs(cs(F, gr).gridTemplateColumns).length; setProp('grid-template-columns', `repeat(${n}, minmax(0, 1fr))`, false, gr); status(`${n} colunas iguais (${SCN[scope]}).`); }

    // ---------- selection ----------
    function select(el, add, keepFocus, jump) {   // jump: a page click or ed.select, so the panel goes to the row too
      cancelDel(false); askDrop();
      if (!keepFocus && D.activeElement && D.activeElement.closest && D.activeElement.closest('#edx')) D.activeElement.blur();
      modelSel = null;
      if (!el) sel = [];
      else { const k = keyOf(el); if (!k) return; if (add) { const i = sel.indexOf(k); if (i >= 0) sel.splice(i, 1); else sel.push(k); } else sel = [k]; }
      revealN++;   // any new pick drops a reveal still waiting on the host
      unwarn();
      if (!keepFocus) LT.foc = null;   // a focus still owed to a row must not pull it from the page
      LT.last = el; fill(); placeAll();
      if (!keepFocus) lySee(jump);   // a pick in the panel is on its row already: nothing may slide under the cursor
    }
    function sameAs() { const el = els(refF())[0]; if (!el) return; cancelDel(false); try { sel = [...new Set($$(patKey(el)).map(keyOf))]; } catch (e) { /* keep */ } fill(); placeAll(); status(`${sel.length} iguais selecionados.`); }
    function status(m) { const s = $('#edx-st'); if (s) s.textContent = m; }
    const HIDDEN_BY = 'Oculto na página por ';
    function unwarn() { if ($('#edx-st')?.textContent.startsWith(HIDDEN_BY)) status(''); }   // it speaks of the pick before
    const usable = (k) => k && k.nodeType === 1 && k.localName !== 'ccm-ph' && shown(k) && !!pickable(k);
    function selRel(rel) {   // Figma's keys: Enter the first child, Shift+Enter the parent, Tab the next sibling, Shift+Tab the one before
      const el = els(refF())[0]; if (!el) return;
      let t = null;
      if (rel === 'par') { t = el.parentElement; if (!pickable(t)) t = null; }
      else if (rel === 'kid') t = [...el.children].find(usable) || null;
      else { const sib = [...el.parentElement.children].filter(usable), i = sib.indexOf(el); if (sib.length > 1) t = sib[(i + (rel === 'next' ? 1 : -1) + sib.length) % sib.length]; }
      if (t) { select(t, false); reveal(t); } else status(rel === 'par' ? 'Já está no topo.' : rel === 'kid' ? 'Sem elementos dentro.' : 'Sem vizinhos.');
    }
    const scrollerOf = (el) => { for (let a = el.parentElement; a && a !== D.body && a !== H; a = a.parentElement) { const c = getComputedStyle(a); if (/(auto|scroll)/.test(c.overflowY) && a.scrollHeight > a.clientHeight + 1) return a; } return null; };
    const hiddenPart = (s) => { const c = getComputedStyle(s); return c.display === 'none' || c.visibility === 'hidden' || !shown(s); };
    const SEEN = { opacityProperty: true, checkOpacity: true, visibilityProperty: true, checkVisibilityCSS: true };   // old and new option names
    const onScreen = (el) => (el.checkVisibility ? el.checkVisibility(SEEN) || (getComputedStyle(el).display === 'contents' && !!el.parentElement && onScreen(el.parentElement)) : shown(el));
    function hiderOf(el) { let h = null; for (let a = el; a && a !== D.body && !onScreen(a); a = a.parentElement) h = a; return h; }   // the outermost one that is off
    const hostShow = (el) => Promise.race([new Promise((done) => done(PN.show(el))), new Promise((done) => setTimeout(done, 2000))]).catch(() => {});
    let revealN = 0;   // only the latest reveal scrolls
    function reveal(el) {   // its part in view (a part engine moves to it), the host shows what hides it, then the element itself
      unwarn();
      const st = stList(), i = stIdx(el), k = keyOf(el), n = ++revealN; let wait = 0;
      if (i >= 0 && PN.go && i !== stCur() && hiddenPart(st[i])) { PN.go(i); wait = 750; }
      setTimeout(async () => {
        if (n !== revealN || !on) return;
        if (wait) fill();
        const was = el.isConnected && onScreen(el);
        if (PN.show && el.isConnected) { await hostShow(el); if (n !== revealN || !on) return; }
        const t = el.isConnected || !k ? el : find(F, k) || el;   // the host may have drawn it again
        if (t !== el) {   // redrawn: open the way to it again, and a focused row stays focused
          const r = D.activeElement && D.activeElement.closest('#edx-tree .lt-r'); if (r && ltRowEl(r) === el) LT.foc = t;
          LT.selSig = '';
        }
        if (t !== el || (t.isConnected && onScreen(t) !== was)) { LT.sig = ''; fill(); }   // its row and marker follow
        if (t.isConnected && shown(t)) {
          const r = t.getBoundingClientRect(), a = area();
          if (r.top < a.t || r.bottom > a.b) { const sc = scrollerOf(t); if (sc) { const b = sc.getBoundingClientRect(); sc.scrollTop += r.top - b.top - Math.max(16, Math.min(120, (b.height - r.height) / 2)); } else t.scrollIntoView({ block: r.height > a.b - a.t ? 'start' : 'center', behavior: 'smooth' }); }
        }
        placeAll();
        if (t.isConnected && !onScreen(t)) status(HIDDEN_BY + nameOf(hiderOf(t)));
      }, wait);
    }

    // ---------- box model ----------
    const BM = [['Margem', 'xb-m', SIDES.margin], ['Borda', 'xb-bd', BSIDES], ['Padding', 'xb-p', SIDES.padding]];
    const BMN = { width: 'Largura', height: 'Altura' }; BM.forEach(([n, , ps]) => ps.forEach((p, i) => { BMN[p] = `${n} ${ARW[i]}`; }));
    let bmK = 'padding-top', bmSc = null;
    const spin = (p, a) => `<span class="xb-v" role="spinbutton" tabindex="0" data-bm="${p}"${a ? ` data-a="${a}"` : ''} aria-label="${BMN[p]}">0</span>`;
    function bmHtml() {
      let inner = `<div class="xb-c" title="Largura × altura">${spin('width')}<span aria-hidden="true">×</span>${spin('height')}</div>`;
      for (const [n, c, ps] of [...BM].reverse()) inner = `<div class="xb ${c}"><span class="xb-l" aria-hidden="true">${n}</span>${ps.map((p, i) => spin(p, 'trbl'[i])).join('')}${inner}</div>`;
      return `<div id="edx-bm" role="group" aria-label="Caixa do selecionado: margem, borda, padding e tamanho">${inner}</div>`;
    }
    const pxv = (s) => { const n = parseFloat(s); return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0; };
    const bmCur = (p) => { const f = refF(), el = els(f)[0]; return el ? pxv(cs(f, el).getPropertyValue(p)) : 0; };
    const bmMin = (p) => (p.startsWith('margin') ? -9999 : 0);
    function bmStep(p, d) { if (!sel.length) return; setProp(p, String(Math.max(bmMin(p), Math.round((bmCur(p) + d) * 10) / 10))); status(`${BMN[p]}: ${bmCur(p)} px. Ctrl+Z desfaz.`); }
    function bmFill(f, el) {
      const c = cs(f, el), o = bagOf(el), ac = D.activeElement;
      $$('#edx-bm .xb-v').forEach((s) => {
        const p = s.dataset.bm, v = pxv(c.getPropertyValue(p)), ed = p in o || (BSIDES.includes(p) && 'border-width' in o);
        if (s !== ac || !bmSc) s.textContent = String(v);
        s.setAttribute('aria-valuenow', String(v)); s.classList.toggle('on', !!ed); s.classList.toggle('cur', p === bmK);
        s.title = `${BMN[p]}: ${v} px${ed ? ' (editado)' : ''}. Clique para escolher; arraste ou use ↑ ↓ (Shift = 10).`;
      });
      $('#edx-bm-k').textContent = BMN[bmK]; const n = $('#edx-bm-n'); if (n !== ac) n.value = String(pxv(c.getPropertyValue(bmK)));
      const r = rzCheck(f, el); $('#edx-rz-i').textContent = r.why ? `Redimensionar: não dá, ${r.why}` : `Redimensionar: arraste a alça ${r.w && r.h ? 'da direita, de baixo ou do canto' : r.w ? 'da direita (só a largura muda aqui)' : 'de baixo (só a altura muda aqui)'}; mover: alça quadrada no canto.`;
    }
    function bmInit(b) {
      b.addEventListener('pointerdown', (e) => { const s = e.target.closest('.xb-v'); if (!s || !sel.length) return; e.preventDefault(); s.focus({ preventScroll: true }); try { s.setPointerCapture(e.pointerId); } catch (er) { /* synthetic */ } bmSc = { s, p: s.dataset.bm, x: e.clientX, y: e.clientY, v: bmCur(s.dataset.bm), moved: false }; });
      b.addEventListener('pointermove', (e) => { if (!bmSc) return; const d = (e.clientX - bmSc.x) - (e.clientY - bmSc.y); if (!bmSc.moved && Math.abs(d) < 3) return; bmSc.moved = true; const nv = Math.max(bmMin(bmSc.p), Math.round(bmSc.v + d / 2)); bmSc.s.textContent = String(nv); setProp(bmSc.p, String(nv), true); });
      const end = (ok) => { if (!bmSc) return; const c = bmSc; bmSc = null; if (c.moved && ok) { commit(); fill(); status(`${BMN[c.p]}: ${bmCur(c.p)} px. Ctrl+Z desfaz.`); } else { bmK = c.p; fill(); } };
      b.addEventListener('pointerup', () => end(true)); b.addEventListener('pointercancel', () => end(false));
      b.addEventListener('keydown', (e) => { const s = e.target.closest('.xb-v'); if (!s) return; const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
        if (d) { e.preventDefault(); e.stopPropagation(); bmK = s.dataset.bm; bmStep(bmK, d * (e.shiftKey ? 10 : 1)); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bmK = s.dataset.bm; fill(); } });
    }

    // ---------- text models: the page's decorative text styles, how many use each, the selection's own in focus ----------
    const MODELS = A.models || [];
    let MDL = [];
    function mdFill(el) {
      const box = $('#edx-ml'); if (!box || !secOpen('md')) return;
      MDL = mdList();
      let cur = el ? mdOf(el, MDL, 6)[0] : -1;
      if (modelSel) { const i = MDL.findIndex((m) => m.q === modelSel); if (i >= 0) cur = i; }
      box.innerHTML = MDL.map((m, i) => {
        const s0 = m.vis[0] || m.all[0], c = getComputedStyle(s0), fam = c.fontFamily.split(',')[0].replace(/["']/g, ''), sz = Math.round(parseFloat(c.fontSize));
        const sample = hx((s0.textContent || m.n).trim().replace(/\s+/g, ' ').slice(0, 28) || m.n);
        return `<li><button type="button" class="md${i === cur ? ' is-cur' : ''}${modelSel === m.q ? ' is-on' : ''}" data-x="md" data-i="${i}" title="${hx(m.q)}">` +
          `<span class="md-h"><b>${hx(m.n)}</b><small>${m.all.length}${m.vis.length !== m.all.length ? ` · ${m.vis.length} na tela` : ''}</small></span>` +
          `<span class="md-s" style="font-family:${hx(c.fontFamily)};font-weight:${c.fontWeight};font-size:${Math.min(sz, 22)}px;letter-spacing:${c.letterSpacing};text-transform:${c.textTransform};font-style:${c.fontStyle}">${sample}</span>` +
          `<span class="md-m"><i style="background:${hx(c.color)}"></i>${hx(fam)} · ${sz}px · ${c.fontWeight}${c.textTransform !== 'none' ? ' · ' + c.textTransform : ''}${parseFloat(c.letterSpacing) ? ' · ' + c.letterSpacing : ''}</span></button></li>`;
      }).join('');
      const cu = box.querySelector('.is-cur'); if (cu && D.activeElement !== cu) { const r = cu.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - 8; }
      $('#edx-md-n').textContent = !MODELS.length ? 'Sem modelos de texto definidos pelo site.' : cur >= 0 ? `O selecionado usa: ${MDL[cur].n}. Escolha um modelo para editar todos de uma vez nas propriedades.` : 'Escolha um modelo para selecionar todos os elementos dele e editá-los juntos nas propriedades.';
    }
    function mdList() { return MODELS.map(([n, q]) => { let all = []; try { all = $$(q).filter((e) => !e.closest(OWN)); } catch (er) { /* skip */ } return { n, q, all, vis: all.filter(shown) }; }).filter((m) => m.all.length); }
    function mdOf(el, L, depth) {   // the model of the element or of its nearest ancestor within depth: [index, that element]
      let cur = -1, best = 99, at = null;
      L.forEach((m, i) => { for (let a = el, d = 0; a && d < depth; a = a.parentElement, d++) if (m.all.includes(a)) { if (d < best || (d === best && modelSel === m.q)) { best = d; cur = i; at = a; } break; } });
      return [cur, at];
    }
    function pickModel(i) {
      const m = MDL[i]; if (!m) return;
      const list = (m.vis.length ? m.vis : m.all).slice(0, 200);
      modelSel = m.q; many = 'all'; sel = [...new Set(list.map(keyOf).filter(Boolean))];
      fill(); placeAll(); status(`${m.n}: ${m.all.length} ${m.all.length === 1 ? 'elemento' : 'elementos'}. Tipografia, cores e caixa valem para todos (${SCN[scope]}).`);
      ['el', 'pr', 'pg3'].forEach((s) => { const d = $(`#edx [data-sec="${s}"]`); if (d) d.open = true; });
    }

    // ---------- right-click on a text: the catalog's models as a menu, each shown in its own format; one click applies it ----------
    const cm = D.createElement('div'); cm.id = 'edx-cm'; cm.setAttribute('role', 'menu'); cm.hidden = true;
    let cmFor = null, cmL = [];
    const cmIsOpen = () => !cm.hidden;
    const hasBox = (c) => !/^(transparent|rgba\(\d+, \d+, \d+, 0\))$/.test(c.backgroundColor) || (parseFloat(c.borderTopWidth) > 0 && c.borderTopStyle !== 'none');
    const look = (c) => [c.fontFamily, c.fontSize, c.fontWeight, c.textTransform, c.letterSpacing, c.color].join('|');
    const sampleOf = (m, el) => m.vis.find((x) => x !== el && !x.contains(el) && !el.contains(x)) || m.vis[0] || m.all[0];
    function cmCur(el, L) {   // its class model while it still looks like it; else the model it now looks like (one applied here)
      const [i] = mdOf(el, L, 4), me = look(getComputedStyle(el));
      if (i >= 0 && look(getComputedStyle(sampleOf(L[i], el))) === me) return i;
      const j = L.findIndex((m) => look(getComputedStyle(sampleOf(m, el))) === me); return j >= 0 ? j : i;
    }
    function cmClose(back) { if (cm.hidden) return; cm.hidden = true; cms.hidden = true; cmFor = null; if (LY) { LY = null; F.hov = null; place(F); } cm.classList.remove('is-ly'); if (back) { const b = $('#edx [data-x="close"]'); if (b) b.focus({ preventScroll: true }); } }
    function cmPos(x, y) { cm.style.left = cm.style.top = '0px'; const w = cm.offsetWidth, h = cm.offsetHeight; cm.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'; cm.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px'; }
    function cmOpen(el, x, y) {
      cmL = mdList(); if (!cmL.length) { status('O site não define modelos de texto.'); return; }
      if (!cm.isConnected) D.body.appendChild(cm);
      cmFor = el; const cur = cmCur(el, cmL), txt = hx(snip(el) || 'Texto');
      LY = null; cms.hidden = true; cm.classList.remove('is-pp', 'is-ly'); cm.setAttribute('role', 'menu'); cm.removeAttribute('aria-label');
      cm.innerHTML = `<p class="cm-h">Modelo de texto para ${hx(short(el))} (${SCN[scope]})<button type="button" class="cm-sw" data-sw="pp">Posição…</button></p>` + cmL.map((m, i) => {
        const c = getComputedStyle(sampleOf(m, el)), fs = parseFloat(c.fontSize) || 16, k = Math.min(1, 17 / fs), z = (v, mx) => Math.min(mx, (parseFloat(v) || 0) * k).toFixed(1), box = hasBox(c);
        const st = `font-family:${hx(c.fontFamily)};font-weight:${c.fontWeight};font-style:${c.fontStyle};font-size:${(fs * k).toFixed(1)}px;letter-spacing:${z(c.letterSpacing, 6)}px;text-transform:${c.textTransform};color:${c.color}` +
          (box ? `;background-color:${c.backgroundColor};border:${z(c.borderTopWidth, 2)}px ${c.borderTopStyle} ${c.borderTopColor};border-radius:${z(c.borderTopLeftRadius, 20)}px;padding:${z(c.paddingTop, 3)}px ${z(c.paddingRight, 10)}px` : '');
        return `<button type="button" role="menuitemradio" aria-checked="${i === cur}" class="cm-i${i === cur ? ' is-cur' : ''}" data-i="${i}" tabindex="-1"><span class="cm-s" style="${st}">${txt}</span><small>${hx(m.n)}${i === cur ? ' · atual' : ''}</small></button>`;
      }).join('');
      cm.hidden = false; cmPos(x, y);
      const f = cm.querySelector('.is-cur') || cm.querySelector('.cm-i'); f.focus({ preventScroll: true }); f.scrollIntoView({ block: 'nearest' });
    }
    const TYP = ['font-family', 'font-size', 'font-weight', 'letter-spacing', 'line-height', 'text-transform', 'color'];
    const INH = [...TYP, 'text-align'];
    const BOXP = ['border-style', ...BSIDES, 'border-color', 'border-radius', ...SIDES.padding, 'background-color'];
    function applyModel(el, m) {   // the model's type and colour; its box (fill, border, padding) when it has one, else none of the box edits
      const c = getComputedStyle(sampleOf(m, el)), box = hasBox(c), v = (p) => c.getPropertyValue(p).trim();
      TYP.forEach((p) => setProp(p, v(p), true, el));
      BOXP.forEach((p) => setProp(p, box ? v(p) : '', true, el));
      applyAll(); lastCommit = 0; commit(); status(`Modelo "${m.n}" aplicado a ${short(el)} (${SCN[scope]}). Ctrl+Z desfaz.`);
    }
    cm.addEventListener('click', (e) => { if (LY) { lyClick(e); return; } if (cm.classList.contains('is-pp')) { ppClick(e); return; } const sw = e.target.closest('.cm-sw'); if (sw && cmFor) { const r = cm.getBoundingClientRect(); ppOpen(cmFor, r.left, r.top); return; } const b = e.target.closest('.cm-i'), el = cmFor; if (!b || !el) return; const m = cmL[+b.dataset.i]; cmClose(); if (m && el.isConnected) applyModel(el, m); });
    cm.addEventListener('keydown', (e) => {
      if (LY) { lyKey(e); return; }
      if (cm.classList.contains('is-pp')) { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); cmClose(true); } return; }
      const bs = [...cm.querySelectorAll('.cm-i')], i = bs.indexOf(D.activeElement), go = (j) => { const b = bs[(j + bs.length) % bs.length]; b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); };
      const k = e.key; e.stopPropagation();
      if (k === 'ArrowDown') go(i + 1); else if (k === 'ArrowUp') go(i - 1); else if (k === 'Home') go(0); else if (k === 'End') go(bs.length - 1);
      else if (k === 'Enter' || k === ' ') { if (bs[i]) bs[i].click(); } else if (k === 'Escape' || k === 'Tab') cmClose(true); else return;
      e.preventDefault();
    });
    cm.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    // ---------- right-click: the layers under the pointer, L0 (its part) to Ln, each one click away; its actions beside (Layers'
    // ctxMenuModel / ancestorAt / fitCtx). Shift + right-click: the position controls of the selection at once ----------
    const cms = D.createElement('div'); cms.id = 'edx-cms'; cms.setAttribute('role', 'menu'); cms.setAttribute('aria-label', 'Ações'); cms.hidden = true;
    let LY = null, rdown = null;   // LY: the open layer menu { chain, x, y, st }
    function lyChain(el) { const p = stList().find((q) => q === el || q.contains(el)), out = []; for (let a = el; a && a !== D.body && a !== H; a = a.parentElement) { out.unshift(a); if (a === p) break; } return out; }
    const sizeOf = (el) => { const r = el.getBoundingClientRect(); return `${Math.round(r.width)}×${Math.round(r.height)}`; };
    function lyOpen(el, x, y) {
      const chain = lyChain(el); if (!chain.length) return;
      const cur = els(F)[0]; if (!cur || !chain.includes(cur)) select(el, false, false, true); else lySee(true);   // a selection on the way keeps; else the innermost
      if (!cm.isConnected) D.body.appendChild(cm); if (!cms.isConnected) D.body.appendChild(cms);
      LY = { chain, x, y, st: stCur() }; cmFor = null; cms.hidden = true;
      cm.classList.remove('is-pp'); cm.classList.add('is-ly'); cm.setAttribute('role', 'menu'); cm.setAttribute('aria-label', 'Camadas sob o cursor');
      lyRender(); cm.hidden = false; lyFit();
      const f = cm.querySelector('.ly-r.is-cur') || cm.querySelector('.ly-r'); if (f) f.focus({ preventScroll: true });
    }
    function lyRender() {
      const cur = els(F)[0], i0 = LY.chain.indexOf(cur), el = i0 >= 0 ? cur : LY.chain[LY.chain.length - 1], st = stList();
      cm.innerHTML = `<p class="cm-h">Camadas sob o cursor <small>L0–L${LY.chain.length - 1}</small></p>` + LY.chain.map((e, i) => {
        const hint = i === 0 && st.includes(e) && PN.label ? PN.label(st.indexOf(e)) : (ownT(e) || e.getAttribute('aria-label') || e.getAttribute('alt') || '');
        return `<button type="button" class="ly-r${i === i0 ? ' is-cur' : ''}" role="menuitemradio" aria-checked="${i === i0}" data-i="${i}" tabindex="-1"><span class="ly-l">L${i}</span><b>${hx(nameOf(e))}</b><small>${hx(hint.slice(0, 34))}</small><em>${sizeOf(e)}</em></button>`;
      }).join('') + `<button type="button" class="ly-a" aria-haspopup="menu" aria-expanded="${!cms.hidden}" tabindex="-1">Ações de ${hx(short(el))}<span aria-hidden="true">▸</span></button>`;
      cms.innerHTML = [['pp', 'Posição e alinhamento…'], ...((el.textContent || '').trim() && MODELS.length ? [['md', 'Modelo de texto…']] : []), ['x3', 'Isolar no 3D']]
        .map(([a, l]) => `<button type="button" class="cm-i" role="menuitem" data-a="${a}" tabindex="-1">${l}</button>`).join('');
    }
    function lyFit() {   // fitCtx: the panel and its submenu inside the viewport; the submenu opens right, flips left near the edge
      const M = 8, OV = 6, vw = innerWidth, vh = innerHeight, W = cm.offsetWidth, sh = cms.hidden;
      cms.style.visibility = 'hidden'; cms.hidden = false; const SW = cms.offsetWidth, SH = cms.offsetHeight; cms.hidden = sh; cms.style.visibility = '';
      const flip = LY.x + W + SW - OV + M > vw; let x = LY.x, y = LY.y;
      const span = () => (flip ? [x - (SW - OV), x + W] : [x, x + W + SW - OV]);
      if (span()[1] > vw - M) x -= span()[1] - (vw - M); if (span()[0] < M) x += M - span()[0];
      const h = cm.offsetHeight; if (h + 2 * M > vh) y = M; else if (y + h > vh - M) y = vh - M - h;
      cm.style.left = x + 'px'; cm.style.top = y + 'px';
      if (!cms.hidden) { const r = cm.querySelector('.ly-a').getBoundingClientRect(); cms.style.left = (flip ? x - SW + OV : x + W - OV) + 'px'; cms.style.top = Math.max(M, Math.min(r.top, vh - M - SH)) + 'px'; }
      cms.classList.toggle('is-flip', flip);
    }
    function lySub(v, focus) { if (!LY) return; cms.hidden = !v; const a = cm.querySelector('.ly-a'); if (a) a.setAttribute('aria-expanded', String(v)); lyFit(); if (v && focus) { const b = cms.querySelector('.cm-i'); if (b) b.focus({ preventScroll: true }); } }
    function lyPick(i) {   // ctxPick: the layer becomes the selection; the menu stays
      const el = LY.chain[i]; if (!el || !el.isConnected) return;
      if (els(F)[0] !== el) select(el, false);
      const sub = !cms.hidden; lyRender(); cms.hidden = !sub; lyFit();
      const b = cm.querySelector(`.ly-r[data-i="${i}"]`); if (b) b.focus({ preventScroll: true });
      status(`Selecionado: ${labOf(el)} (L${i}).`);
    }
    function lyAct(a) {
      const el = els(F)[0] || LY.chain[LY.chain.length - 1], r = cm.getBoundingClientRect();
      if (a === 'pp') ppOpen(el, r.left, r.top);
      else if (a === 'md') { const at = mdOf(el, mdList(), 4)[1] || el; if (at !== el) select(at, false); cmOpen(at, r.left, r.top); }
      else if (a === 'x3') { X3.iso = el; cmClose(); x3Open(true); }
    }
    function lyClick(e) { const r = e.target.closest('.ly-r'); if (r) { lyPick(+r.dataset.i); return; } if (e.target.closest('.ly-a')) lySub(cms.hidden, true); }
    function lyKey(e) {
      const bs = [...cm.querySelectorAll('.ly-r, .ly-a')], i = bs.indexOf(D.activeElement), k = e.key, go = (j) => { const b = bs[Math.max(0, Math.min(bs.length - 1, j))]; b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); const n = b.dataset.i; F.hov = n != null ? LY.chain[+n] : null; place(F); };
      e.stopPropagation();
      if (k === 'ArrowDown') go(i + 1); else if (k === 'ArrowUp') go(i - 1); else if (k === 'Home') go(0); else if (k === 'End') go(bs.length - 1);
      else if (k === 'Enter' || k === ' ') { const b = bs[i]; if (b && b.classList.contains('ly-a')) lySub(true, true); else if (b) lyPick(+b.dataset.i); }
      else if (k === 'ArrowRight') lySub(true, true);
      else if (k === 'ArrowLeft') lySub(false);
      else if (k === 'Escape' || k === 'Tab') cmClose(); else return;
      e.preventDefault();
    }
    cm.addEventListener('mouseover', (e) => { if (!LY) return; const r = e.target.closest('.ly-r'); if (r) { const el = LY.chain[+r.dataset.i]; if (el !== F.hov) { F.hov = el; place(F); } } else if (e.target.closest('.ly-a')) lySub(true); });
    cm.addEventListener('mouseleave', () => { if (LY && F.hov) { F.hov = null; place(F); } });
    cms.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && LY) lyAct(b.dataset.a); });
    cms.addEventListener('keydown', (e) => {
      const bs = [...cms.querySelectorAll('.cm-i')], i = bs.indexOf(D.activeElement), k = e.key; e.stopPropagation();
      if (k === 'ArrowDown') bs[(i + 1) % bs.length].focus(); else if (k === 'ArrowUp') bs[(i - 1 + bs.length) % bs.length].focus();
      else if (k === 'Enter' || k === ' ') { if (bs[i]) bs[i].click(); }
      else if (k === 'ArrowLeft' || k === 'Escape') { lySub(false); const a = cm.querySelector('.ly-a'); if (a) a.focus(); } else return;
      e.preventDefault();
    });
    cms.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    window.addEventListener('contextmenu', (e) => {
      if (!on) return; const t = e.target; if (!t || !t.closest || t.closest('#edx-cm, #edx-cms')) { e.preventDefault(); return; }
      if (t.closest(OWN)) return;   // the editor's own panel keeps the browser's menu
      e.preventDefault(); e.stopImmediatePropagation(); cmClose();
      const r = rdown; rdown = null; if (r && (Math.abs(e.clientX - r.x) > 3 || Math.abs(e.clientY - r.y) > 3)) return;   // a drag with the right button opens nothing
      const el = pickable(t); if (!el) return;
      if (e.shiftKey) { ppOpen(els(F)[0] || el, e.clientX, e.clientY); return; }
      lyOpen(el, e.clientX, e.clientY);
    }, true);

    // ---------- right-click on the selection: its position as graphic controls (place in the parent, how its children are
    // laid out, alignment among the selected, offset); each click edits the selection like the panel does ----------
    let ppXY = [0, 0];
    const SV = (b, w = 24) => `<svg viewBox="0 0 ${w} 24" width="${w}" height="24" aria-hidden="true">${b}</svg>`;
    const PFR = '<rect x="1.5" y="1.5" width="21" height="21" rx="2.5" fill="none" stroke="currentColor" stroke-opacity=".35"/>';
    const bar = (x, y, w, h, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="currentColor"${o ? ` fill-opacity="${o}"` : ''}/>`;
    const JC = ['start', 'center', 'end', 'space-between', 'space-around', 'space-evenly'], JCN = ['Início', 'Centro', 'Fim', 'Entre', 'Ao redor', 'Igual'];
    const AI = ['start', 'center', 'end', 'stretch', 'baseline'], AIN = ['Início', 'Centro', 'Fim', 'Esticar', 'Linha de base'];
    function jcIcon(m, col) {   // three items packed or spread along the main axis
      const gp = { 3: 4.5, 4: 3, 5: 2.25 }[m] || 1.5, x0 = m === 1 ? 6 : m === 2 ? 9 : m === 4 ? 4.5 : m === 5 ? 5.25 : 3;
      let b = PFR; for (let i = 0; i < 3; i++) b += bar(x0 + i * (3 + gp), 7, 3, 10);
      return SV(col ? `<g transform="rotate(90 12 12)">${b}</g>` : b);
    }
    function aiIcon(m, col) {   // three items of different sizes on the cross axis
      const hs = [6, 11, 8]; let b = PFR;
      hs.forEach((h, i) => { const x = 5 + i * 5.5, hh = m === 3 ? 18 : h, y = m === 0 ? 3 : m === 1 ? 12 - hh / 2 : m === 3 ? 3 : m === 4 ? 13 - h * .6 : 21 - hh; b += bar(x, y, 3.5, hh); });
      if (m === 4) b += '<line x1="3" x2="21" y1="13" y2="13" stroke="currentColor" stroke-dasharray="2 1.5"/>';
      return SV(col ? `<g transform="rotate(90 12 12)">${b}</g>` : b);
    }
    function alIcon(ax, m) {   // align the selected to the first: an edge or centre line and two bars on it
      const x = [3, 12, 21][m], a = m === 0 ? 3 : m === 1 ? 12 - 7 : 21 - 14, c = m === 0 ? 3 : m === 1 ? 12 - 4.5 : 21 - 9;
      const b = `<line x1="${x}" x2="${x}" y1="2" y2="22" stroke="currentColor"/>${bar(a, 6, 14, 4.5)}${bar(c, 13.5, 9, 4.5, .6)}`;
      return SV(ax === 'v' ? `<g transform="rotate(90 12 12)">${b}</g>` : b);
    }
    const dsIcon = (ax) => SV(ax === 'v' ? `<g transform="rotate(90 12 12)">${PFR.replace('stroke-opacity=".35"', 'stroke-opacity="0"')}${bar(3, 6, 3, 12)}${bar(10.5, 6, 3, 12)}${bar(18, 6, 3, 12)}<path d="M6.5 4h3.5M14 4h3.5" stroke="currentColor" stroke-width="1"/></g>`
      : `${bar(3, 6, 3, 12)}${bar(10.5, 6, 3, 12)}${bar(18, 6, 3, 12)}<path d="M6.5 4h3.5M14 4h3.5" stroke="currentColor" stroke-width="1"/>`);
    const spot = (v, stretchy) => (/center/.test(v) ? 1 : /(^|-)end$|right|bottom/.test(v) ? 2 : /stretch/.test(v) || (stretchy && /normal/.test(v)) ? 3 : 0);
    function ppAxes(el) {   // per axis: how the element is placed in its parent (prop kind) and where it is now (0 start, 1 centre, 2 end, 3 stretch)
      const p = el.parentElement, c = cs(F, el), pc = p ? cs(F, p) : null, d = pc ? pc.display : 'block', o = (E.els[scope] || {})[sel[0]] || {};
      const self = (v, items) => spot(v === 'auto' ? items : v, true);
      if (/grid/.test(d)) return { kind: 'grid', h: { cur: self(c.justifySelf, pc.justifyItems) }, v: { cur: self(c.alignSelf, pc.alignItems) } };
      if (/flex/.test(d)) {
        const col = /column/.test(pc.flexDirection), cross = { cur: self(c.alignSelf, pc.alignItems) }, why = 'na linha flex do bloco pai, esta direção vem da distribuição dele';
        return col ? { kind: 'flex', h: cross, v: null, why } : { kind: 'flex', h: null, v: cross, why };
      }
      if (/^inline/.test(c.display)) return { kind: 'block', h: null, v: null, why: 'elemento em linha: alinhe pelo texto do bloco pai' };
      const ml = o['margin-left'] === 'auto', mr = o['margin-right'] === 'auto';
      return { kind: 'block', h: { cur: ml && mr ? 1 : ml ? 2 : 0 }, v: null, why: 'num bloco comum a altura segue o conteúdo; a posição vertical vem das margens' };
    }
    function ppPlace(ax, i) {   // i: 0 start, 1 centre, 2 end, 3 stretch
      const el = els(refF())[0]; if (!el) return; const P = ppAxes(el), w = ['start', 'center', 'end', 'stretch'][i];
      if (P.kind === 'grid') setProp(ax === 'h' ? 'justify-self' : 'align-self', w, true);
      else if (P.kind === 'flex') setProp('align-self', ['flex-start', 'center', 'flex-end', 'stretch'][i], true);
      else if (ax === 'h') {   // auto margins; a block that fills its parent shrinks to its content first, else they would be 0
        const m = [['0', 'auto'], ['auto', 'auto'], ['auto', '0'], ['0', '0']][i], p = el.parentElement, pc = p && cs(F, p), inner = p ? p.clientWidth - pxv(pc.paddingLeft) - pxv(pc.paddingRight) : 0;
        if (i < 3 && el.getBoundingClientRect().width >= inner - 1) setProp('width', 'fit-content', true);
        setProp('margin-left', m[0], true); setProp('margin-right', m[1], true); if (i === 3) setProp('width', 'auto', true);
      }
    }
    function ppHtml(el) {
      const f = refF(), list = els(f), c = cs(F, el), P = ppAxes(el), n = list.length, kids = el.children.length, txt = !!(el.textContent || '').trim();
      const btn = (a, v, ic, lab, onn, dis) => `<button type="button" class="pp-b${onn ? ' is-on' : ''}" data-pp="${a}" data-v="${v}" title="${hx(lab)}" aria-label="${hx(lab)}"${onn ? ' aria-pressed="true"' : ''}${dis ? ' disabled' : ''}>${ic}</button>`;
      let h = `<p class="cm-h">Posição de ${hx(short(el))}${n > 1 ? ` e mais ${n - 1}` : ''} (${SCN[scope]})${txt && MODELS.length ? '<button type="button" class="cm-sw" data-pp="md">Modelo de texto…</button>' : ''}</p>`;
      const hc = P.h ? P.h.cur : -1, vc = P.v ? P.v.cur : -1, pad = [];
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) {
        const onn = (P.h ? hc === q || (hc === 3 && q === 1) : q === 1) && (P.v ? vc === r || (vc === 3 && r === 1) : r === 1), dis = (!P.h && q !== 1) || (!P.v && r !== 1) || (!P.h && !P.v);
        pad.push(`<button type="button" class="pp-c${onn ? ' is-on' : ''}${(P.h && hc === 3) || (P.v && vc === 3) ? ' is-st' : ''}" data-pp="pad" data-v="${q}${r}" aria-label="${['esquerda', 'centro', 'direita'][q]}, ${['topo', 'meio', 'base'][r]}"${dis ? ' disabled' : ''}></button>`);
      }
      h += `<section class="pp-s"><h4>No bloco pai <small>${P.kind === 'grid' ? 'grade' : P.kind === 'flex' ? 'linha flex' : 'bloco'}</small></h4><div class="pp-r"><div class="pp-pad" role="group" aria-label="Posição no bloco pai">${pad.join('')}</div><div class="pp-col">` +
        btn('st', 'h', SV(`${PFR}<path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3" fill="none" stroke="currentColor"/>`), 'Esticar na largura', hc === 3, !P.h) +
        btn('st', 'v', SV(`${PFR}<path d="M12 4v16M9 7l3-3 3 3M9 17l3 3 3-3" fill="none" stroke="currentColor"/>`), 'Esticar na altura', vc === 3, !P.v) +
        `</div></div>${P.why && (!P.h || !P.v) ? `<p class="pp-n">${hx(P.why)}.${P.kind === 'flex' ? ' <button type="button" class="cm-sw" data-pp="par">Selecionar o bloco pai</button>' : ''}</p>` : ''}</section>`;
      const d = c.display, fx = /flex/.test(d), gr = /grid/.test(d), col = fx && /column/.test(c.flexDirection);
      if (fx || gr) {
        const jc = JC.indexOf(String(c.justifyContent).replace(/^(flex-)?(start|end)$|^normal$|^left$|^right$/, (m, a, b) => b || (m === 'right' ? 'end' : 'start')));
        const ai = AI.indexOf(String(c.alignItems).replace(/^(flex-|self-)?(start|end)$/, '$2').replace(/^normal$/, 'stretch'));
        h += `<section class="pp-s"><h4>Os filhos <small>${gr ? 'grade' : col ? 'coluna' : 'linha'}</small></h4>` +
          (fx ? `<div class="pp-r"><span>Direção</span>${btn('fd', 'row', SV(`${PFR}<path d="M5 12h13M15 9l3 3-3 3" fill="none" stroke="currentColor"/>`), 'Em linha', !col)}${btn('fd', 'column', SV(`${PFR}<path d="M12 5v13M9 15l3 3 3-3" fill="none" stroke="currentColor"/>`), 'Em coluna', col)}</div>` : '') +
          `<div class="pp-r"><span>Distribuir</span>${JC.map((m, i) => btn('jc', m, jcIcon(i, col), JCN[i], jc === i)).join('')}</div>` +
          `<div class="pp-r"><span>Alinhar</span>${AI.map((m, i) => btn('ai', m, aiIcon(i, col), AIN[i], ai === i)).join('')}</div>` +
          `<div class="pp-r"><span>Espaço</span><button type="button" class="pp-t" data-pp="gap" data-v="-4">−</button><input type="text" class="pp-in" data-pp="gapv" value="${pxv(c.columnGap === 'normal' ? 0 : c.columnGap)}" inputmode="decimal" aria-label="Espaço entre os filhos, px"><button type="button" class="pp-t" data-pp="gap" data-v="4">+</button><small>px</small></div></section>`;
      } else if (kids > 1) {
        h += `<section class="pp-s"><h4>Os filhos <small>${kids}</small></h4><div class="pp-r"><span>Organizar</span>${btn('lay', 'row', jcIcon(0), 'Em linha (flex)')}${btn('lay', 'column', jcIcon(0, true), 'Em coluna (flex)')}${btn('lay', 'grid', SV(`${PFR}${bar(4, 4, 7, 7)}${bar(13, 4, 7, 7)}${bar(4, 13, 7, 7)}${bar(13, 13, 7, 7)}`), 'Em grade (2 colunas)')}</div></section>`;
      }
      h += `<section class="pp-s"><h4>Entre os selecionados <small>${n > 1 ? `o 1º é a referência` : 'Shift + clique soma'}</small></h4><div class="pp-r">` +
        ['h0', 'h1', 'h2', 'v0', 'v1', 'v2'].map((v) => btn('al', v, alIcon(v[0], +v[1]), `Alinhar ${v[0] === 'h' ? ['à esquerda', 'ao centro (horizontal)', 'à direita'][+v[1]] : ['ao topo', 'ao meio (vertical)', 'à base'][+v[1]]}`, false, n < 2)).join('') +
        btn('ds', 'h', dsIcon('h'), 'Espaçar igual na horizontal (3 ou mais)', false, n < 3) + btn('ds', 'v', dsIcon('v'), 'Espaçar igual na vertical (3 ou mais)', false, n < 3) + '</div></section>';
      const t = String(bagOf(el).translate || '0px 0px').split(/\s+/).map((x) => Math.round(parseFloat(x) || 0));
      h += `<section class="pp-s"><h4>Deslocamento <small>${t[0]}, ${t[1] || 0} px · Shift = 10</small></h4><div class="pp-r"><div class="pp-ar" role="group" aria-label="Mover">` +
        `<button type="button" class="pp-t" data-pp="mv" data-v="0,-1" aria-label="Para cima">↑</button><button type="button" class="pp-t" data-pp="mv" data-v="-1,0" aria-label="Para a esquerda">←</button><button type="button" class="pp-t" data-pp="home" aria-label="Voltar ao lugar" title="Voltar ao lugar">⟲</button><button type="button" class="pp-t" data-pp="mv" data-v="1,0" aria-label="Para a direita">→</button><button type="button" class="pp-t" data-pp="mv" data-v="0,1" aria-label="Para baixo">↓</button>` +
        `</div></div></section>`;
      return h;
    }
    function ppOpen(el, x, y, keepPos) {
      if (!el || !el.isConnected) return;
      if (!els(F).includes(el)) select(el, false);
      if (!cm.isConnected) D.body.appendChild(cm);
      const fk = keepPos && D.activeElement && cm.contains(D.activeElement) ? D.activeElement : null, fsel = fk ? `[data-pp="${fk.dataset.pp}"]${fk.dataset.v != null ? `[data-v="${fk.dataset.v}"]` : ''}` : null;
      cmFor = el; ppXY = [x, y]; LY = null; cms.hidden = true; cm.classList.remove('is-ly'); cm.classList.add('is-pp'); cm.setAttribute('role', 'dialog'); cm.setAttribute('aria-label', 'Posição e alinhamento');
      cm.innerHTML = ppHtml(el); cm.hidden = false;
      if (!keepPos) cmPos(x, y);
      const f = (fsel && cm.querySelector(fsel)) || (!keepPos && (cm.querySelector('.pp-c.is-on:not(:disabled)') || cm.querySelector('button:not(:disabled)'))); if (f) f.focus({ preventScroll: true });
    }
    const ppRe = () => { const el = els(refF())[0]; if (el) ppOpen(el, ppXY[0], ppXY[1], true); else cmClose(); };
    function ppClick(e) {
      const b = e.target.closest('[data-pp]'); if (!b || b.disabled || b.tagName === 'INPUT') return; const a = b.dataset.pp, v = b.dataset.v, el = cmFor;
      if (!el || !el.isConnected) { cmClose(); return; }
      if (a === 'md') { cmOpen(el, ppXY[0], ppXY[1]); return; }
      if (a === 'par') { const p = el.parentElement; if (p && pickable(p)) { select(p, false); ppOpen(p, ppXY[0], ppXY[1], true); } return; }
      if (a === 'pad') { const P = ppAxes(el); if (P.h) ppPlace('h', +v[0]); if (P.v) ppPlace('v', +v[1]); applyAll(); commit(); status('Posição no bloco pai ajustada. Ctrl+Z desfaz.'); }
      else if (a === 'st') { ppPlace(v, 3); applyAll(); commit(); status(`Esticado na ${v === 'h' ? 'largura' : 'altura'}. Ctrl+Z desfaz.`); }
      else if (a === 'fd') setProp('flex-direction', v);
      else if (a === 'jc') setProp('justify-content', /flex/.test(cs(F, el).display) && /^(start|end)$/.test(v) ? 'flex-' + v : v);
      else if (a === 'ai') setProp('align-items', /flex/.test(cs(F, el).display) && /^(start|end)$/.test(v) ? 'flex-' + v : v);
      else if (a === 'gap') { const c = cs(F, el), gp = pxv(c.columnGap === 'normal' ? 0 : c.columnGap); setProp('gap', String(Math.max(0, gp + (+v) * (e.shiftKey ? 4 : 1)))); }
      else if (a === 'lay') { if (v === 'grid') { setProp('display', 'grid', true); setProp('grid-template-columns', 'repeat(2, minmax(0, 1fr))', true); } else { setProp('display', 'flex', true); setProp('flex-direction', v, true); } applyAll(); commit(); status('Filhos organizados. Ctrl+Z desfaz.'); }
      else if (a === 'al') align(v[0], +v[1]);
      else if (a === 'ds') distribute(v);
      else if (a === 'mv') { const s = e.shiftKey ? 10 : 1, d = v.split(','); nudge(+d[0] * s, +d[1] * s); }
      else if (a === 'home') home();
      ppRe();
    }
    cm.addEventListener('change', (e) => { const t = e.target; if (t.dataset.pp === 'gapv' && t.value.trim()) { setProp('gap', t.value); ppRe(); } });
    const pageMoved = (e) => { if (cmIsOpen() && !(e.target && e.target.closest && e.target.closest(OWN))) cmClose(); };   // the page scrolls or resizes; the editor's own lists may scroll
    ['wheel', 'scroll', 'resize'].forEach((tp) => window.addEventListener(tp, pageMoved, { capture: true, passive: true }));

    // ---------- what the page's own CSS sets on an element (DevTools-like, per rule that matches now), for "Definidas" ----------
    let RULES = null, RULN = -1;
    const MQC = new Map();
    function rulesOf() {
      if (RULES && RULN === D.styleSheets.length) return RULES;
      const out = [], walk = (rs, mq) => { for (const r of rs) { if (r.selectorText != null && r.style) out.push([r, mq]); else if (r.cssRules) walk(r.cssRules, r.media ? r.media.mediaText : mq); } };
      for (const sh of D.styleSheets) { const n = sh.ownerNode; if (n && (n === ui || n === R.sheet() || n.id === 've-baked')) continue; let rs; try { rs = sh.cssRules; } catch (e) { continue; } walk(rs, ''); }
      RULN = D.styleSheets.length; return (RULES = out);
    }
    const longP = (n) => (/^border-(top|right|bottom|left)-width$/.test(n) ? 'border-width' : /^border-.*-radius$/.test(n) ? 'border-radius' : /^border-(top|right|bottom|left)-style$/.test(n) ? 'border-style' : /^border-(top|right|bottom|left)-color$/.test(n) ? 'border-color' : /^(row|column)-gap$/.test(n) ? 'gap' : n);
    const AUT = new WeakMap();
    function authored(el) {
      const m = AUT.get(el); if (m && m.g === R.gen) return m.s;
      const s = new Set(), mm = (q) => { if (!MQC.has(q)) MQC.set(q, matchMedia(q)); return MQC.get(q).matches; };
      for (const [r, mq] of rulesOf()) { if (mq && !mm(mq)) continue; let ok = false; try { ok = el.matches(r.selectorText); } catch (e) { /* pseudo-element */ } if (!ok) continue; for (const n of r.style) { const p = longP(n); if (PROPS.has(p)) s.add(p); } }
      if (el.style) for (const n of el.style) { const p = longP(n); if (PROPS.has(p)) s.add(p); }
      AUT.set(el, { g: R.gen, s }); return s;
    }

    // ---------- named styles: a look with a name (type, colours, box), applied to many; changing the style changes them all ----------
    const SYO = new Set();   // open entries
    let SYL = [], syDel = '', sySig = '';
    function styNew() {
      const el = els(refF())[0]; if (!el) { status('Selecione o elemento de onde vem o estilo.'); return; }
      const k = keyOf(el), n = Object.keys(E.sty).reduce((m, id) => Math.max(m, +id.slice(1) || 0), 0) + 1, id = 's' + n, st = { n: `Estilo ${n}`, b: {}, d: {}, m: {} };
      let own = false;
      for (const sc of SCS) { const o = E.els[sc][k]; if (o) for (const p in o) if (!POSP.test(p)) { st[sc][p] = o[p]; own = true; } }
      if (own) for (const sc of SCS) { const o = E.els[sc][k]; if (!o) continue; for (const p in st[sc]) delete o[p]; if (!Object.keys(o).length) delete E.els[sc][k]; }   // the element's look comes from the style now
      else { const c = getComputedStyle(el), box = hasBox(c); TYP.forEach((p) => { st.b[p] = CPROPS.includes(p) ? tokOf(c.getPropertyValue(p).trim()) : c.getPropertyValue(p).trim(); }); if (box) BOXP.forEach((p) => { st.b[p] = CPROPS.includes(p) ? tokOf(c.getPropertyValue(p).trim()) : c.getPropertyValue(p).trim(); }); }
      E.sty[id] = st; sel.forEach((kk) => { E.use[kk] = [...(E.use[kk] || []).filter((x) => x !== id), id]; const e2 = find(F, kk); if (e2) E.lab[kk] = E.lab[kk] || labOf(e2); });
      SYO.add('s:' + id); const s = $('#edx [data-sec="sty"]'); if (s) s.open = true;
      applyAll(); lastCommit = 0; commit();
      status(`"${st.n}" criado com ${Object.keys(st.b).length + Object.keys(st.d).length + Object.keys(st.m).length} propriedades ${own ? '(as edições deste elemento)' : '(o visual atual dele)'}. Renomeie e aplique em outros em Estilos.`);
      const i = $(`#edx [data-sy-n][data-id="${id}"]`); if (i) { i.focus(); i.select(); }
    }
    function styApply(id) {   // on the selection, or off it when every selected already uses it
      if (!sel.length) { status('Selecione onde aplicar o estilo.'); return; }
      const all = sel.every((k) => (E.use[k] || []).includes(id));
      sel.forEach((k) => { const a = (E.use[k] || []).filter((x) => x !== id); if (!all) { a.push(id); const el = find(F, k); if (el) E.lab[k] = E.lab[k] || labOf(el); } if (a.length) E.use[k] = a; else delete E.use[k]; });
      applyAll(); commit(); status(`"${E.sty[id].n}" ${all ? 'tirado de' : 'aplicado a'} ${sel.length} ${sel.length === 1 ? 'elemento' : 'elementos'}. Ctrl+Z desfaz.`);
    }
    function styUsers(id) { return Object.keys(E.use).filter((k) => E.use[k].includes(id)); }
    const syBag = (x) => (x.t === 's' ? E.sty[x.id] && E.sty[x.id][scope] : E.pat[x.sc][x.k]);
    function styFill(el) {
      const box = $('#edx-sy'); if (!box || !secOpen('sty')) return;
      const s0 = [R.gen, scope, sel.join('|'), syDel, [...SYO].join()].join('#'); if (s0 === sySig) return; sySig = s0;
      const fk = box.contains(D.activeElement) ? D.activeElement : null, fq = fk && (fk.dataset.syP ? `[data-sy-p="${fk.dataset.syP}"][data-i="${fk.dataset.i}"]` : fk.dataset.syN != null ? `[data-sy-n][data-id="${fk.dataset.id}"]` : null);
      const mdn = (q) => (MODELS.find((m) => m[1] === q) || [])[0];
      SYL = [...Object.keys(E.sty).map((id) => ({ t: 's', id })), ...SCS.flatMap((sc) => Object.keys(E.pat[sc]).map((k) => ({ t: 'p', sc, k })))];
      const opts = `<option value="">+ propriedade…</option>${PG.map(([g, ps]) => `<optgroup label="${hx(g)}">${ps.map(([p, l]) => `<option value="${p}">${hx(l)}</option>`).join('')}</optgroup>`).join('')}`;
      const mine = new Set(sel.flatMap((k) => E.use[k] || []));
      box.innerHTML = SYL.length ? SYL.map((x, i) => {
        const o = syBag(x) || {}, ps = Object.keys(o), named = x.t === 's', st = named ? E.sty[x.id] : null, us = named ? styUsers(x.id).length : 0, key = named ? 's:' + x.id : `p:${x.sc}:${x.k}`;
        let n2 = 0; if (named) for (const sc of SCS) if (sc !== scope) n2 += Object.keys(st[sc]).length;
        const nm = named ? st.n : mdn(x.k) || x.k.replace(/ > /g, ' › ');
        let cnt = 0; if (!named) { try { cnt = $$(x.k).length; } catch (e) { /* not a selector */ } }
        return `<details class="sy${mine.has(x.id) ? ' is-mine' : ''}" data-i="${i}"${SYO.has(key) ? ' open' : ''}><summary title="${hx(named ? st.n : E.lab[x.k] || x.k)}"><i class="sy-k${named ? ' is-n' : ''}">${named ? 'estilo' : mdn(x.k) ? 'modelo' : 'todos iguais'}</i><b>${hx(nm)}</b><small>${named ? `${us} ${us === 1 ? 'uso' : 'usos'}` : `${cnt} · ${SCN[x.sc]}`}</small></summary><div class="sy-b">` +
          (named ? `<div class="sy-p"><label for="edx-syn-${i}">Nome</label><input type="text" id="edx-syn-${i}" data-sy-n data-id="${x.id}" data-i="${i}" value="${hx(st.n)}" spellcheck="false"></div>` : `<p class="edx-note sy-q" title="${hx(x.k)}">${hx(x.k)}</p>`) +
          (ps.length ? ps.map((p) => `<div class="sy-p"><label title="${p}">${hx(PNM[p] || p)}</label><input type="text" data-sy-p="${p}" data-i="${i}" value="${hx(o[p])}" spellcheck="false"><button type="button" class="sy-x" data-x="sydp" data-i="${i}" data-p="${p}" aria-label="Tirar ${hx(PNM[p] || p)}" title="Tirar">×</button></div>`).join('') : `<p class="edx-note">Nada para ${SCN[named ? scope : x.sc]} ainda.</p>`) +
          `<p class="sy-u">${affTxt(usesOf(named ? styUsers(x.id).map((k) => find(F, k)).filter(Boolean) : patEls(x.k)))} <button type="button" class="edx-b" data-x="syfl" data-i="${i}">Mostrar</button></p>` +
          (n2 ? `<p class="edx-note">+ ${n2} ${n2 === 1 ? 'valor' : 'valores'} em outro escopo (troque "Vale para").</p>` : '') +
          `<div class="sy-a"><select data-sy-add data-i="${i}" aria-label="Adicionar propriedade">${opts}</select>` +
          (named ? `<button type="button" class="edx-b" data-x="syap" data-i="${i}"${sel.length ? '' : ' disabled'}>${mine.has(x.id) && sel.every((k) => (E.use[k] || []).includes(x.id)) ? 'Tirar do selecionado' : 'Aplicar ao selecionado'}</button>` : '') +
          `<button type="button" class="edx-b" data-x="sysel" data-i="${i}"${named && !us ? ' disabled' : ''}>Selecionar</button><button type="button" class="edx-b${syDel === key ? ' edx-b--d' : ''}" data-x="sydel" data-i="${i}">${syDel === key ? 'Confirmar' : 'Excluir'}</button></div></div></details>`;
      }).join('') : '<p class="edx-note">Nenhum estilo ainda. Edite um elemento e use "+ Estilo deste", ou edite em "Todos iguais".</p>';
      $('#edx-sy-n').textContent = SYL.length ? String(SYL.length) : '';
      if (fq) { const n = box.querySelector(fq); if (n) n.focus(); }
    }
    function syClick(b) {
      const x = SYL[+b.dataset.i]; if (!x) return; const a = b.dataset.x, key = x.t === 's' ? 's:' + x.id : `p:${x.sc}:${x.k}`;
      if (a === 'syap') styApply(x.id);
      else if (a === 'syfl') flash(x.t === 's' ? styUsers(x.id).map((k) => find(F, k)).filter(Boolean) : patEls(x.k));
      else if (a === 'sysel') { let ks = []; if (x.t === 's') ks = styUsers(x.id); else { try { ks = [...new Set($$(x.k).map(keyOf))]; } catch (e) { /* none */ } many = 'all'; if (MODELS.some((m) => m[1] === x.k)) modelSel = x.k; } sel = ks.filter((k) => find(F, k)); if (x.t === 'p' && x.sc !== 'b') scope = x.sc; fill(); placeAll(); status(`${sel.length} ${sel.length === 1 ? 'elemento selecionado' : 'elementos selecionados'}.`); }
      else if (a === 'sydel') {
        if (syDel !== key) { syDel = key; sySig = ''; styFill(); setTimeout(() => { if (syDel === key) { syDel = ''; sySig = ''; styFill(); } }, 4000); return; }
        syDel = ''; if (x.t === 's') { delete E.sty[x.id]; for (const k in E.use) { const u = E.use[k].filter((id) => id !== x.id); if (u.length) E.use[k] = u; else delete E.use[k]; } } else delete E.pat[x.sc][x.k];
        applyAll(); commit(); status('Estilo excluído. Ctrl+Z desfaz.');
      } else if (a === 'sydp') { const o = syBag(x); if (o) { delete o[b.dataset.p]; if (x.t === 'p' && !Object.keys(o).length) delete E.pat[x.sc][x.k]; } applyAll(); commit(); }
    }
    function syField(t) {
      const x = SYL[+t.dataset.i]; if (!x) return;
      if (t.dataset.syN != null) { const v = t.value.trim(); if (v && E.sty[x.id]) { E.sty[x.id].n = v; applyAll(); commit(); } return; }
      if (t.dataset.syP) { const p = t.dataset.syP, v = valOf(p, CPROPS.includes(p) ? tokOf(t.value) : t.value), o = x.t === 's' ? E.sty[x.id][scope] : E.pat[x.sc][x.k]; if (!o) return; if (v === null) delete o[p]; else o[p] = v; applyAll(); commit(); return; }
      if (t.dataset.syAdd != null && t.value) {
        const p = t.value, o = x.t === 's' ? E.sty[x.id][scope] : E.pat[x.sc][x.k]; t.value = '';
        const src = (x.t === 's' ? styUsers(x.id).map((k) => find(F, k)).find(Boolean) : (() => { try { return $(x.k); } catch (e) { return null; } })()) || els(refF())[0];
        o[p] = src ? (CPROPS.includes(p) ? tokOf(getComputedStyle(src).getPropertyValue(p).trim()) : getComputedStyle(src).getPropertyValue(p).trim()) || '0px' : '0px';
        SYO.add(x.t === 's' ? 's:' + x.id : `p:${x.sc}:${x.k}`); applyAll(); commit();
        const i = $(`#edx [data-sy-p="${p}"][data-i="${t.dataset.i}"]`); if (i) { i.focus(); i.select(); }
      }
    }

    // ---------- layer tree: the page by part, every element a row; hover shows it, a click selects it ----------
    const LT = { open: new Set(), v: 0, q: '', sig: '', selSig: '', rows: [], out: false, foc: null, last: null, hit: null, first: null, finds: 0, live: true, tx: false, auto: new Set(), seen: new WeakSet(), part: -1, need: null, tfirst: -1, jump: false, was: false };   // last: the latest pick; hit: the element whose row follows it; live: rows being drawn may be marked hidden; tx: the draw is the text mode's; auto: what that mode opened by itself; need: the first text of a picked container
    const NOTREE = /^(script|style|template|noscript|link|meta|br|wbr|ccm-ph)$/;
    const ltShut = (el) => isSvg(el) || !!(WHOLE && el.matches(WHOLE));   // its children get no rows
    const ltKids = (el) => (ltShut(el) ? [] : [...el.children].filter((k) => !NOTREE.test(k.localName)));
    function ltHost(el) { let h = el; for (let a = el; a && a !== D.body; a = a.parentElement) if (ltShut(a)) h = a; return h; }   // the row that stands for el
    function ltCur(el) { const l = LT.last, c = l && l.isConnected && sel.includes(keyOf(l)) ? l : el; return c ? ltHost(c) : null; }   // many selected: the latest pick leads
    const ltLive = (i) => !PN.current || i < 0 || i === stCur();   // another part is off screen for being another one: no marker
    const ltOuter = () => { const rt = ROOT(), st = stList(); return [...D.body.children].filter((k) => !NOTREE.test(k.localName) && k !== rt && !k.contains(rt) && !st.some((s) => k === s || k.contains(s)) && !k.matches(OWN)); };
    const edOf = (k) => !!k && (SCS.some((sc) => E.els[sc][k] || E.mov[sc][k] || E.dup[sc][k] || E.del[sc][k]) || !!E.txt[k] || !!E.use[k]);
    const ownT = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ').trim().replace(/\s+/g, ' ');
    const nameOf = (el) => tagOf(el) + (el.id ? '#' + el.id : '') + (cls(el)[0] ? '.' + cls(el)[0] : '');
    const txNodes = (el) => (LT.tx && TAB.map.get(el)) || [];   // an element's texts, its own 't' first
    const txCount = (n) => n + (n === 1 ? ' texto' : ' textos');
    const txWhere = (n) => (n.path ? n.path + ' › ' : '') + n.tag;
    const txNeeds = (n) => !!LT.need && LT.need.el === n.el && LT.need.attr === n.attr;
    const txTitle = (n) => hx((n.part < 0 ? '' : TAB.x.parts[n.part].sel + ' › ') + txWhere(n) + (n.key ? ' · chave ' + n.key : ''));
    const txCell = (n, g) => { const v = txShown(n, g); return `<span class="edx-txv${v.miss ? ' is-miss' : ''}">${v.html}</span>`; };
    const txTail = (n, g) => `<span class="edx-txm">${n.src !== 'site' && g.list !== g.page ? '<i>1 valor</i>' : ''}${n.uses > 1 ? `<em title="Usado em ${n.uses} lugares">×${n.uses}</em>` : ''}<span class="edx-txs${n.src === 'site' ? ' is-site' : ''}">${n.src}</span>${tabDot(n) ? '<i class="lt-e" title="No rascunho"></i>' : ''}</span>` +
      '<button type="button" class="lt-ed" data-lt="edit" tabindex="-1" title="Editar (duplo clique, Enter ou F2)"></button>';
    const txPlaceLine = (place) => (place ? `<small class="edx-txc">${hx(place)}</small>` : '');
    const ltAttrs = (el) => txNodes(el).filter((i) => TAB.x.nodes[i].attr !== 't');
    const ltHas = (el) => ltKids(el).length + ltAttrs(el).length > 0;
    function ltRow(el, d, part, label, hint, ind, place) {
      const i = LT.rows.push(el) - 1, kids = part === 'x' ? [] : ltKids(el), op = LT.open.has(el), k = keyOf(el), sl = sel.includes(k) || el === LT.hit, off = LT.live && !onScreen(el), hid = !!(k && E.del[scope][k]);
      const at = txNodes(el), tn = at.length && TAB.x.nodes[at[0]].attr === 't' ? at[0] : -1, n = tn < 0 ? null : TAB.x.nodes[tn];
      const has = kids.length + at.length - (n ? 1 : 0), under = (LT.tx && TAB.under.get(el)) || 0, inside = under - (n && !part ? 1 : 0);
      const num = !op && inside ? txCount(inside) : LT.tx && part ? under : has || '';
      const t = label || nameOf(el), s = n ? '' : hint != null ? hint : part ? '#' + el.id : (ownT(el) || el.getAttribute('aria-label') || el.getAttribute('alt') || '').slice(0, 48);
      const mode = (LT.tx ? (n && txLit(tn) ? ' is-tx' : ' is-dim') : '') + (n && txNeeds(n) ? ' is-first' : '') + (place ? ' is-q' : '');
      return `<div class="lt-r${part ? ' lt-st' : ''}${sl ? ' is-sel' : ''}${mode}" role="treeitem" aria-level="${d + 1}" aria-selected="${sl}"${has ? ` aria-expanded="${op}"` : ''} data-n="${i}"${n ? ` data-tn="${tn}" title="${txTitle(n)}"` : ''} style="--d:${ind != null ? ind : Math.min(d, 14)}" tabindex="-1">` +
        `<span class="lt-c" data-lt="tog" aria-hidden="true">${has ? (op ? '▾' : '▸') : ''}</span><span class="lt-l">L${d}</span><b>${hx(t)}</b>${n ? txCell(n, LT.g) : `<small>${hx(s)}</small>`}${off ? '<i class="lt-off" title="Oculto na página">oculto</i>' : ''}${num !== '' ? `<em>${num}</em>` : ''}` +
        (n ? txTail(n, LT.g) : (edOf(k) ? '<i class="lt-e" title="Com edições"></i>' : '') +
          (!part ? `<button type="button" class="lt-v${hid ? ' is-hid' : ''}" data-lt="eye" tabindex="-1" title="${hid ? 'Mostrar' : 'Ocultar'} (${SCN[scope]})" aria-label="${hid ? 'Mostrar' : 'Ocultar'}">${hid ? IC.eyeOff : IC.eye}</button>` : '')) + txPlaceLine(place) + '</div>';
    }
    function ltAttr(tn, d, ind, place) {   // an attribute's text: a child row of its element
      const n = TAB.x.nodes[tn], i = LT.rows.push(n.el) - 1;
      return `<div class="lt-r ${txLit(tn) ? 'is-tx' : 'is-dim'}${txNeeds(n) ? ' is-first' : ''}${place ? ' is-q' : ''}" role="treeitem" aria-level="${d + 1}" data-n="${i}" data-tn="${tn}" data-a="${n.attr}" title="${txTitle(n)}" style="--d:${ind != null ? ind : Math.min(d, 14)}" tabindex="-1">` +
        `<span class="lt-c" aria-hidden="true"></span><span class="lt-l">L${d}</span><span class="edx-txk is-attr">${ATTRN[n.attr]}</span>${txCell(n, LT.g)}${txTail(n, LT.g)}${txPlaceLine(place)}</div>`;
    }
    function ltSub(el, d) {
      if (!LT.open.has(el)) return '';
      const ks = ltKids(el), one = (k) => ltRow(k, d, '') + ltSub(k, d + 1), way = (LT.need && LT.need.el) || LT.hit;
      let h = ltAttrs(el).map((i) => ltAttr(i, d)).join('') + ks.slice(0, 400).map(one).join(''), n = ks.length - 400;
      if (n > 0) { const k = way && ks.slice(400).find((c) => c.contains(way)); if (k) { h += one(k); n--; } }   // the way to the selection is drawn past the limit
      return n > 0 ? h + `<p class="edx-note lt-more" style="--d:${d}">+ ${n}</p>` : h;
    }
    function ltSearch() {
      const q = LT.q.toLowerCase(), out = [], st = stList();
      for (const r of [...st, ...ltOuter()]) { for (const e of [r, ...r.querySelectorAll('*')]) { if (out.length >= 80) break; if (NOTREE.test(e.localName) || inWhole(e) || (e.closest && e.closest(OWN))) continue; const s = (nameOf(e) + ' ' + cls(e).join(' ') + ' ' + ownT(e) + ' ' + (e.getAttribute('aria-label') || '')).toLowerCase(); if (s.includes(q)) out.push(e); } }
      out.sort((x, y) => shown(y) - shown(x));
      LT.finds = out.length; LT.first = out[0];
      if (LT.hit) { const i = out.indexOf(LT.hit); if (i >= 0) out.splice(i, 1); out.unshift(LT.hit); }   // the selection stays on top, found or not
      return out.map(ltFound).join('') + (LT.finds ? '' : '<p class="edx-note">Nada encontrado.</p>');
    }
    function ltFound(e) {   // one element as a flat search row
      const st = stList(), i = stIdx(e); LT.live = ltLive(i);
      return ltRow(e, i >= 0 ? lvOf(e) : 0, '', '', `${i >= 0 ? (PN.label ? PN.label(i) : '#' + st[i].id) + ' · ' : ''}${(ownT(e) || '').slice(0, 40)}`, 0);
    }
    function txSearch() {   // flat, each text with its place; the selection stays on top, found or not
      const q = TAB.q.toLowerCase(), found = [], hit = LT.hit;
      TAB.x.nodes.forEach((n, i) => { if (n.el.isConnected && tabHas(n, LT.g, q)) found.push(i); });
      LT.finds = found.length; LT.tfirst = found.length ? found[0] : -1;
      return (hit ? ltFound(hit) : '') + found.map((i) => {
        const n = TAB.x.nodes[i], d = n.part < 0 ? 0 : lvOf(n.el), place = tabLabel(n.part) + ' · ' + txWhere(n);
        LT.live = ltLive(n.part);
        return n.attr !== 't' ? ltAttr(i, d + 1, 0, place) : n.el === hit ? '' : ltRow(n.el, d, '', '', null, 0, place);
      }).join('') + (LT.finds ? '' : '<p class="edx-note">Nada encontrado.</p>');
    }
    // ---------- the text mode's own opening: the current part down to its texts, a picked container down to its first ----------
    const txOn = (i, g) => { const n = TAB.x.nodes[i]; return TAB.on.has(n.kind) && (!TAB.miss || tabMissing(n, g.other)); };
    const txLit = (i) => { const n = TAB.x.nodes[i]; return n.el === LT.hit || sel.includes(n.sel) || txOn(i, LT.g); };   // the selected one is always in colour
    function txOpenTo(from) { for (let a = from; a && a !== D.body; a = a.parentElement) if (!LT.open.has(a)) { LT.open.add(a); LT.auto.add(a); } }
    function txOpenPart(part) {   // once per element that opens: what the owner closed since stays closed, a new element still opens
      for (const n of TAB.x.nodes) {
        const from = n.attr === 't' ? n.el.parentElement : n.el;
        if (n.part === part && from && !LT.seen.has(from)) { LT.seen.add(from); txOpenTo(from); }
      }
    }
    function txAuto() {   // on another part, what the mode opened closes again, but for the way to the selection
      const part = stCur();
      if (part !== LT.part) {
        for (const a of LT.auto) if (!LT.hit || !a.contains(LT.hit)) { LT.open.delete(a); LT.auto.delete(a); }
        LT.part = part; LT.seen = new WeakSet(); LT.need = null;
      }
      txOpenPart(part);
    }
    function txFirst(cur) {   // the node a picked element with no text of its own leads to; null = none
      if (!cur || !TAB.under.get(cur) || txNodes(cur).some((i) => TAB.x.nodes[i].attr === 't')) return null;
      const inside = [];
      TAB.x.nodes.forEach((n, i) => { if (n.el !== cur && cur.contains(n.el)) inside.push(i); });
      return TAB.x.nodes[inside.find((i) => txOn(i, LT.g)) ?? inside[0] ?? txNodes(cur)[0]];
    }
    const ltMain = (box) => box.querySelector('.lt-r.is-first') || box.querySelector(`.lt-r[data-n="${LT.rows.indexOf(LT.hit)}"]`);
    function ltInView(box, r) {   // inside the tree only: under the sticky part row counts as out of view
      if (!r) return;
      const a = r.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.top < b.top + 30 || a.bottom > b.bottom) box.scrollTop += a.top - b.top - b.height / 3;
    }
    function ltFill(el) {
      const box = $('#edx-tree'); if (!box || !secOpen('ly')) return;
      const ss = sel.join('|'), sc = LT.selSig !== ss;
      if (sc) { const c = ltCur(el); if (c && ltOuter().some((o) => o.contains(c))) LT.out = true; }
      LT.tx = UI.tx && !!TAB.x; LT.g = LT.tx ? tabLangs() : null;
      if (LT.tx && (TAB.raf || TAB.kt) && !sc) return;   // a read is pending (a frame, or the pause after typing): draw once, with it
      const s0 = [ss, R.gen, LT.v, UI.tx ? TAB.q : LT.q, scope, stCur(), LT.out, UI.tx && [TAB.rev, ...TAB.on, TAB.miss, LT.g?.list, LT.g?.page]].join('#');
      if (s0 === LT.sig) return; LT.sig = s0; LT.selSig = ss;
      const cur = LT.hit = ltCur(el);
      if (cur && sc) for (let a = cur.parentElement; a && a !== D.body; a = a.parentElement) LT.open.add(a);   // the way down to the selection
      if (!LT.v && !LT.open.size) { const s = stList()[stCur()]; if (s) { LT.open.add(s); LT.auto.add(s); } }
      const q = UI.tx ? (LT.tx ? TAB.q : '') : LT.q;
      if (LT.tx) {
        txAuto();
        const need = q ? null : txFirst(cur);
        if (need && (sc || !txNeeds(need))) txOpenTo(need.attr === 't' ? need.el.parentElement : need.el);
        if (need || sc || q) LT.need = need && { el: need.el, attr: need.attr };
      } else LT.need = null;
      const fr = box.contains(D.activeElement) && D.activeElement.closest('.lt-r'), had = fr ? LT.rows[+fr.dataset.n] : null, fe = (box.contains(D.activeElement) || D.activeElement === D.body ? LT.foc : null) || had, fa = fr && fe === had ? fr.dataset.a : null; LT.foc = null;   // fa: an attribute row keeps its own focus; a field elsewhere keeps its own
      LT.rows = []; let h = '';
      const group = (rows) => (LT.tx ? rows : `<div class="lt-g" role="group">${rows}</div>`);   // flat in text mode: the open field's row stays put there
      if (q) h = LT.tx ? txSearch() : ltSearch();
      else {
        stList().forEach((s, i) => { LT.live = ltLive(i); h += group(ltRow(s, 0, 'p', PN.label ? PN.label(i) : nameOf(s)) + ltSub(s, 1)); });
        LT.live = true;
        const out = ltOuter();
        if (out.length) {
          const texts = LT.tx ? TAB.x.nodes.filter((n) => n.part < 0).length : 0;
          h += group(`<div class="lt-r lt-st lt-ox" data-lt="out" tabindex="-1" style="--d:0"><span class="lt-c">${LT.out ? '▾' : '▸'}</span><b>Fora das etapas</b><em>${!texts ? out.length : LT.out ? texts : txCount(texts)}</em></div>${LT.out ? out.map((k) => ltRow(k, 1, '') + ltSub(k, 2)).join('') : ''}`);
        }
      }
      box.innerHTML = h;
      $('#edx-ly-n').textContent = q ? `${LT.finds} achados` : `${stList().length} etapas`;
      const fi = fe ? LT.rows.indexOf(fe) : -1;
      if (fi >= 0) ((fa && $$(`.lt-r[data-a="${fa}"]`, box).find((r) => LT.rows[+r.dataset.n] === fe)) || box.querySelector(`.lt-r[data-n="${fi}"]`)).focus({ preventScroll: true });
      else if (fr) box.focus({ preventScroll: true });   // its element left the page: the arrows must not nudge the selection
      if (sc) ltInView(box, ltMain(box));
    }
    function ltRowEl(r) { return r && r.dataset.n != null ? LT.rows[+r.dataset.n] : null; }
    function ltToggle(el) { if (LT.open.has(el)) LT.open.delete(el); else LT.open.add(el); LT.auto.delete(el); LT.v++; }   // by hand: the text mode leaves it alone
    function ltInit(box) {
      box.addEventListener('click', (e) => {
        const r = e.target.closest('.lt-r'); if (!r) return;
        if (r.dataset.lt === 'out') { LT.out = !LT.out; LT.v++; ltFill(els(refF())[0]); return; }
        const el = ltRowEl(r); if (!el || !el.isConnected) { if (UI.tx) tabSoon(); return; }   // rendered anew since the draw: read again
        const a = e.target.closest('[data-lt]'), w = a && a.dataset.lt;
        if (w === 'tog') { ltToggle(el); LT.foc = el; ltFill(els(refF())[0]); return; }
        if (w === 'eye') { const k = keyOf(el); if (!k) return; if (E.del[scope][k]) delete E.del[scope][k]; else { E.del[scope][k] = 1; E.lab[k] = E.lab[k] || labOf(el); } applyAll(); commit(); status(`${E.del[scope][k] ? 'Oculto' : 'Visível de novo'} (${SCN[scope]}): ${short(el)}. Ctrl+Z desfaz.`); return; }
        if (e.detail < 2) LT.was = LT.open.has(el);
        LT.foc = el; select(el, e.shiftKey || e.ctrlKey || e.metaKey, true); reveal(el);
      });
      box.addEventListener('dblclick', (e) => { const r = e.target.closest('.lt-r'), el = ltRowEl(r); if (el && !r.dataset.a && !e.target.closest('[data-lt]')) { if (LT.open.has(el) === LT.was) ltToggle(el); LT.foc = el; ltFill(els(refF())[0]); } });   // a first click that opened it stands
      box.addEventListener('mouseover', (e) => { const el = ltRowEl(e.target.closest('.lt-r')); if (el && el !== F.hov && on) { F.hov = el; place(F); x3Hov(el); } });
      box.addEventListener('mouseleave', () => { F.hov = null; place(F); x3Hov(null); });
      box.addEventListener('keydown', (e) => {
        const r = e.target.closest('.lt-r'); if (!r) return; const rows = $$('.lt-r', box), i = rows.indexOf(r), el = ltRowEl(r), go = (j) => { const n = rows[Math.max(0, Math.min(rows.length - 1, j))]; if (n) { n.focus(); n.scrollIntoView({ block: 'nearest' }); } };
        const k = e.key;
        if (k === 'ArrowDown') go(i + 1); else if (k === 'ArrowUp') go(i - 1); else if (k === 'Home') go(0); else if (k === 'End') go(rows.length - 1);
        else if (k === 'ArrowRight') { if (el && !r.dataset.a && ltHas(el) && !LT.open.has(el)) { ltToggle(el); LT.foc = el; ltFill(els(refF())[0]); } else go(i + 1); }
        else if (k === 'ArrowLeft') { if (r.dataset.a) box.querySelector(`.lt-r[data-n="${LT.rows.indexOf(el)}"]`).focus(); else if (el && LT.open.has(el)) { ltToggle(el); LT.foc = el; ltFill(els(refF())[0]); } else if (el) { const p = el.parentElement, j = LT.rows.indexOf(p); if (j >= 0) box.querySelector(`.lt-r[data-n="${j}"]`).focus(); } }
        else if (k === 'Enter' || k === ' ') { if (r.dataset.lt === 'out') r.click(); else if (el) { LT.foc = el; select(el, e.shiftKey, true); reveal(el); } }
        else if (k === 'Escape') { $(UI.tx ? '#edx-txq' : '#edx-q').focus(); } else return;
        e.preventDefault(); e.stopPropagation();
      });
    }

    // ---------- "Só textos": the page's texts as a pruned tree; read on open and after the page renders, never watched ----------
    const TXK = [['btn', 'BOT', 'Botões'], ['link', 'LNK', 'Links'], ['chip', 'CHIP', 'Chips'], ['label', 'RÓT', 'Rótulos'], ['head', 'TÍT', 'Títulos'], ['text', 'TXT', 'Texto corrido'], ['sym', 'SÍM', 'Símbolos'], ['attr', 'ATR', 'Ocultos']];
    const TXKN = Object.fromEntries(TXK.map(([k, s]) => [k, s])), ATTRN = { 'aria-label': 'ARIA', title: 'TITLE', alt: 'ALT', placeholder: 'PH' };
    const TAB_WIN = 600;   // more rows than this: only the ones in view are drawn
    const kindsOn = () => { try { const v = JSON.parse(localStorage.getItem(UK + '.tx')); if (Array.isArray(v)) return v; } catch (e) { /* the default */ } return ['btn', 'link', 'chip', 'label', 'head']; };
    const TAB = { x: null, seen: 0, rows: [], end: '', on: new Set(kindsOn()), q: '', miss: false, lang: null, langsKey: '', closed: new Set(), selSig: '', pins: '', lost: false, types: false, pv: 0, raf: 0, tm: 0, keyed: false, kt: 0, ed: null, stale: [], alert: '', rev: 0, map: new Map(), under: new Map() };   // map: element -> its nodes; under: texts in each subtree
    const tabOn = () => on && UI.tx && !rvOn && secOpen('ly');   // the list is drawn
    function tabLangs() {   // the two the inspector uses; page = the page's own, list = the one the list shows
      const L = A.text?.langs ? A.text.langs().slice(0, 2) : [null], p = String(lang() || '');
      const page = L.find((l) => l === p) ?? L.find((l) => l && p.startsWith(l)) ?? L[0];
      return { L, page, other: L.find((l) => l !== page), list: L.includes(TAB.lang) ? TAB.lang : page };
    }
    const tabVal = (n, l) => (n.src === 'site' ? txVal(n.el, l) : n.attr === 't' ? textOf(n.el) : n.el.getAttribute(n.attr) || '');
    const tabMissing = (n, l) => n.src === 'site' && (A.text.get(n.el, l) ?? '') === '';
    function tabDot(n) {   // an edit that is still only in the draft
      if (n.src === 'site') return !!E.tx?.[txId(n.el)];
      const v = E.txt[n.sel]?.[n.attr];
      return v !== undefined && v !== rv.pub?.txt?.[n.sel]?.[n.attr];
    }
    function txExtract() {   // the list and the capture read the page the same way; seen = elements walked
      const T = A.text || null, st = stList();
      let seen = 0, veIds = 0;
      const x = VE.texts.extract({ parts: st, outer: ltOuter(), label: (i) => (PN.label ? PN.label(i) : nameOf(st[i])),
        skip: (el) => { const out = el.matches(OWN) || inWhole(el); if (!out) { seen++; if (el.hasAttribute('data-ve-id')) veIds++; } return out; },
        keyOf, text: T, langs: T?.langs ? T.langs() : [null], lang: lang(), notree: NOTREE });
      return { x, seen, veIds };
    }
    function tabRead() {
      const t0 = performance.now(), r = txExtract();
      TAB.x = r.x; TAB.seen = r.seen; TAB.rev++;
      TAB.map = new Map(); TAB.under = new Map();
      r.x.nodes.forEach((n, i) => {
        const at = TAB.map.get(n.el); if (at) at.push(i); else TAB.map.set(n.el, [i]);   // extract lists an element's 't' before its attributes
        for (let a = n.el; a && a !== D.body; a = a.parentElement) TAB.under.set(a, (TAB.under.get(a) || 0) + 1);
      });
      performance.measure('ve:tx-extract', { start: t0, end: performance.now() });
    }
    const tabLabel = (part) => (part < 0 ? 'Fora das etapas' : TAB.x.parts[part].label);
    const tabHas = (n, g, q) => [n.tag, n.key || '', ...(n.src === 'site' ? g.L.map((l) => tabVal(n, l)) : [tabVal(n)])].join('\n').toLowerCase().includes(q);
    function tabOut(n, g) {   // left out by the search or by "Sem tradução", whatever its kind
      if (TAB.miss && !tabMissing(n, g.other)) return true;
      return !!TAB.q && !tabHas(n, g, TAB.q.toLowerCase());
    }
    function tabPins(g) {   // a selected element whose every row the type filter hides shows its first one anyway
      const lit = new Set(), first = new Map();
      TAB.x.nodes.forEach((n, i) => {
        if (!sel.includes(n.sel) || tabOut(n, g)) return;
        if (TAB.on.has(n.kind)) lit.add(n.sel); else if (!first.has(n.sel)) first.set(n.sel, i);
      });
      return new Set([...first].filter(([k]) => !lit.has(k)).map(([, i]) => i));
    }
    function tabRows(g) {   // the visible rows with their offsets; only drawn rows read values, unless searching
      const rows = [], q = TAB.q.toLowerCase(), nodes = TAB.x.nodes, e = TAB.ed, at = e ? tabFind(e) : -1, eh = e ? e.box.offsetHeight || 220 : 0;
      if (at >= 0) {
        e.sel = nodes[at].sel;
        if (e.el !== nodes[at].el) { e.el = nodes[at].el; txLock(); }
        txRowSync(nodes[at], g);
      }
      let y = 0, part = null, path = null, head = null, group = null;
      const indent = (d) => e.box.firstElementChild.style.setProperty('--d', d);   // the open row's node is kept across draws
      const put = (r) => { r.y = y; y += r.h; rows.push(r); return r; };
      let hid = 0;
      const pins = tabPins(g); TAB.pins = [...pins].join();
      nodes.forEach((n, i) => {
        const open = i === at, row = (h, d) => put({ t: 'n', n: i, ed: open, h: open ? eh : h, d });   // the open field's row shows whatever the search, the filters and the folds say
        if (!open) {
          if (tabOut(n, g)) return;
          if (!TAB.on.has(n.kind) && !pins.has(i)) { hid++; return; }
        }
        if (q) { if (open) indent(0); row(38, 0); return; }   // search results are flat, each with its place
        if (n.part !== part) { part = n.part; path = null; group = null; head = put({ t: 's', part, key: 'p' + part, h: 26, c: 0 }); }
        head.c++;
        if (!open && TAB.closed.has(head.key)) return;
        if (n.path !== path) { path = n.path; group = path ? put({ t: 'p', part, path, key: part + '|' + path, h: 24, c: 0 }) : null; }
        if (group) { group.c++; if (!open && TAB.closed.has(group.key)) return; }
        if (open) indent(group ? 2 : 1);
        row(24, group ? 2 : 1);
      });
      if (e) {
        if (at < 0) {   // its text left the page: the field stays where it was, with what was typed
          indent(0);
          rows.splice(Math.min(e.at, rows.length), 0, { t: 'n', n: -1, ed: true, h: eh, d: 0 });
          y = 0; for (const r of rows) { r.y = y; y += r.h; }
        }
        e.at = rows.findIndex((r) => r.ed);
      }
      TAB.rows = rows;
      TAB.end = tabEnd(rows.length, hid);
    }
    function tabEnd(shownRows, hid) {   // what follows the rows: why the list is empty, or what the type filters hide
      const nodes = TAB.x.nodes, btn = (x, label) => `<span><button type="button" class="edx-b" data-x="${x}">${label}</button></span>`, all = btn('txall', 'Mostrar todos os tipos');
      const many = (n, one, more) => n + ' ' + (n === 1 ? one : more);
      if (shownRows) return TAB.q && hid ? `<div class="edx-txe"><p>+ ${many(hid, 'achado escondido', 'achados escondidos')} pelo filtro de tipo.</p>${all}</div>` : '';
      if (!TAB.q && !TAB.miss && nodes.every((n) => n.empty)) {
        const bare = nodes.length, parts = TAB.x.parts.length;
        return `<div class="edx-txe"><b>Nenhum texto nesta página.</b><p>A varredura passou por ${many(parts, 'etapa', 'etapas')} e ${many(TAB.seen, 'elemento', 'elementos')}.</p>${bare ? `<p class="is-warn">${many(bare, 'botão ou link', 'botões ou links')} sem texto nem aria-label.</p>${btn('txhid', 'Mostrar em Ocultos')}` : ''}</div>`;
      }
      const off = nodes.filter((n) => !TAB.on.has(n.kind)).length;
      return `<div class="edx-txe"><b>Nada com a busca e os filtros atuais.</b><p>${many(off, 'texto escondido', 'textos escondidos')} pelos filtros de tipo.</p>${off ? all : ''}</div>`;
    }
    const tabMark = (v) => hx(v).replace(/\s*\n\s*/g, ' ').replace(/==([^=\s](?:[^=]*[^=\s])?)==/g, '<mark>$1</mark>');
    const txShown = (n, g) => {   // the saved value as a row draws it
      const v = tabVal(n, g.list);
      return { miss: !v, html: v ? tabMark(v) : hx(n.empty ? 'sem nome acessível' : n.src === 'site' && g.list ? 'sem ' + String(g.list).toUpperCase() : '(vazio)') };
    };
    function tabRow(r, i, g, first) {
      if (r.ed) return '<div data-ed></div>';
      const at = `data-r="${i}" data-id="${hx(r.t === 'n' ? tabId(TAB.x.nodes[r.n]) : r.key)}" tabindex="${first ? 0 : -1}"`;
      if (r.t !== 'n') {
        const open = !TAB.closed.has(r.key), stage = r.t === 's';
        return `<div class="lt-r ${stage ? 'lt-st' : 'edx-txp'}" role="treeitem" aria-level="${stage ? 1 : 2}" aria-expanded="${open}" ${at} data-tg="${i}" style="--d:${stage ? 0 : 1}"><span class="lt-c">${open ? '▾' : '▸'}</span><span class="lt-l">L${stage ? 0 : r.path.split(' › ').length}</span><b>${hx(stage ? tabLabel(r.part) : r.path)}</b><small>${stage && r.part >= 0 ? hx(TAB.x.parts[r.part].sel) : ''}</small><em>${r.c}</em></div>`;
      }
      const n = TAB.x.nodes[r.n], shown = txShown(n, g), site = n.src === 'site', place = n.path ? n.path + ' › ' + n.tag : n.tag;
      const off = n.el.checkVisibility && !n.el.checkVisibility();
      return `<div class="lt-r edx-txr${TAB.q ? ' is-q' : ''}${sel.includes(n.sel) ? ' is-sel' : ''}${off ? ' is-off' : ''}" role="treeitem" ${at} data-tn="${r.n}" style="--d:${r.d}" title="${hx((n.part < 0 ? '' : TAB.x.parts[n.part].sel + ' › ') + place + (n.key ? ' · chave ' + n.key : ''))}">` +
        `<span class="edx-txk${n.kind === 'attr' ? ' is-attr' : ''}">${n.kind === 'attr' ? ATTRN[n.attr] : TXKN[n.kind]}</span><span class="edx-txv${shown.miss ? ' is-miss' : ''}">${shown.html}</span>` +
        `<span class="edx-txm">${!site && g.list !== g.page ? '<i>1 valor</i>' : ''}${n.uses > 1 ? `<em title="Usado em ${n.uses} lugares">×${n.uses}</em>` : ''}<span class="edx-txs${site ? ' is-site' : ''}">${n.src}</span>${tabDot(n) ? '<i class="lt-e" title="No rascunho"></i>' : ''}</span>` +
        `<button type="button" class="lt-ed" data-lt="edit" tabindex="-1" title="Editar (duplo clique, Enter ou F2)"></button>` +   // glyph in CSS: an svg per row cost about 4 ms of the draw
        (TAB.q ? `<small class="edx-txc">${hx(tabLabel(n.part) + ' · ' + place)}</small>` : '') + '</div>';
    }
    function tabPaint() {
      const box = $('#edx-txl'), rows = TAB.rows, g = tabLangs(), had = box.contains(D.activeElement), held = had ? D.activeElement.dataset.id : null;
      let a = 0, b = rows.length;
      if (rows.length > TAB_WIN) {
        const from = box.scrollTop - 200, to = box.scrollTop + (box.clientHeight || 600) + 200;
        let lo = 0, hi2 = rows.length - 1;
        while (lo < hi2) { const m = (lo + hi2) >> 1; if (rows[m].y + rows[m].h > from) hi2 = m; else lo = m + 1; }
        a = lo; for (b = a; b < rows.length && rows[b].y < to; b++);
      }
      const gap = (px) => (px > 0 ? `<div style="height:${px}px"></div>` : '');
      let h = '', before = null, y = 0;
      if (a) {   // the stage row of the first one stays on top, ahead of the gap
        let s = a; while (s > 0 && rows[s].t !== 's') s--;
        if (s < a && rows[s].t === 's') { h = tabRow(rows[s], s, g); y = rows[s].h; }
      }
      const draw = [], k = TAB.ed ? TAB.ed.at : -1, first = rows[a]?.ed ? a + 1 : a;
      if (k >= 0 && k < a) draw.push(k);   // the open field is drawn even out of the window: removing it would drop its focus
      for (let i = a; i < b; i++) draw.push(i);
      if (k >= b) draw.push(k);
      for (const i of draw) {
        const r = rows[i];
        h += gap(r.y - y); y = r.y + r.h;
        if (r.ed) { before = h; h = ''; } else h += tabRow(r, i, g, i === first);
      }
      const last = rows[rows.length - 1];
      if (last) h += gap(last.y + last.h - y);
      tabPut(box, before, h + TAB.end);
      // a row redrawn out of the window leaves its focus on the list: outside the panel the arrows would nudge the selection
      if (had && !box.contains(D.activeElement)) ((held != null && [...box.children].find((x) => x.dataset.id === held)) || box).focus({ preventScroll: true });
    }
    function tabPut(box, before, after) {   // the open field's node never leaves the list: a redraw writes around it, so it keeps focus, caret and native undo
      if (before == null) { box.innerHTML = after; return; }
      const ed = TAB.ed.box;
      if (ed.parentNode !== box) { box.innerHTML = ''; box.appendChild(ed); }
      while (ed.previousSibling) ed.previousSibling.remove();
      while (ed.nextSibling) ed.nextSibling.remove();
      ed.insertAdjacentHTML('beforebegin', before); ed.insertAdjacentHTML('afterend', after);
    }
    const tabNum = () => { $('#edx-txt-c').textContent = TAB.x.nodes.filter((x) => TAB.on.has(x.kind)).length; };   // the toggle's number
    function tabBar(g) {
      const nodes = TAB.x.nodes, n = {};
      for (const x of nodes) n[x.kind] = (n[x.kind] || 0) + 1;
      $$('#edx [data-x="txf"]').forEach((b) => { b.setAttribute('aria-pressed', String(TAB.on.has(b.dataset.v))); b.firstElementChild.textContent = n[b.dataset.v] || 0; });
      tabNum();
      const types = $('#edx-txtypes'); types.textContent = `Tipos ${TXK.filter(([k]) => TAB.on.has(k)).length}/${TXK.length} ▾`;
      types.setAttribute('aria-expanded', String(TAB.types)); $('#edx-txf').hidden = !TAB.types;
      $('#edx-txlr').hidden = g.L.length < 2;
      if (g.L.length > 1) {
        const k = g.L.join();
        if (k !== TAB.langsKey) { TAB.langsKey = k; $('#edx-txls').innerHTML = g.L.map((l) => `<button type="button" data-x="txl" data-v="${hx(l)}">${hx(String(l).toUpperCase())}</button>`).join(''); }
        $$('#edx-txls button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === g.list)));
        $('#edx-txpg').textContent = 'página em ' + String(g.page).toUpperCase();
        const m = $('#edx-txm'); m.textContent = 'Sem tradução ' + nodes.filter((x) => tabMissing(x, g.other)).length; m.setAttribute('aria-pressed', String(TAB.miss));
      }
      if (!TAB.pv && E.tx && A.text && !A.text.preview) TAB.pv = 1;   // once per session: until the toggle goes off
      $('#edx-txpv').hidden = TAB.pv !== 1;
    }
    function tabDraw() {
      if (!tabOn() || !TAB.x) return;
      const t0 = performance.now(), g = tabLangs();
      tabBar(g); tabAlert(g); ltFill(els(refF())[0]);
      void $('#edx-tree').scrollHeight;   // the measure includes the layout
      performance.measure('ve:tx-draw', { start: t0, end: performance.now() });
    }
    function tabRefresh() {
      if (!tabOn()) return;
      tabRead(); tabDraw();
    }
    function tabCount() {   // toggle off: the page is read for the number alone, never under a closed section
      clearTimeout(TAB.tm);
      if (on && !UI.tx && secOpen('ly')) { tabRead(); tabNum(); }
    }
    function tabCountSoon() { clearTimeout(TAB.tm); TAB.tm = setTimeout(tabCount, 500); }   // never per key or drag step
    function tabSoon() {
      if (!UI.tx) tabCountSoon();
      else if (TAB.keyed) { clearTimeout(TAB.kt); TAB.kt = setTimeout(() => { TAB.kt = 0; tabRefresh(); }, 150); }   // once after the typing or the drag
      else if (tabOn() && !TAB.raf) TAB.raf = requestAnimationFrame(() => { TAB.raf = 0; tabRefresh(); });
    }
    function tabSelMark() { for (const r of $$('#edx-txl [data-tn]')) r.classList.toggle('is-sel', sel.includes(TAB.x.nodes[+r.dataset.tn]?.sel)); }
    function lyShow() {   // which body the panel shows, and which list Camadas holds
      $('#edx-review').hidden = $('#edx-rv-acts').hidden = !rvOn; $('#edx-body').hidden = rvOn;
      $('#edx-lyt > .edx-q').hidden = UI.tx; $('#edx-texts').hidden = !UI.tx;   // one tree, two heads
      const b = $('#edx [data-x="tx"]'); b.setAttribute('aria-pressed', String(UI.tx));
      b.title = UI.tx ? 'Mostrar todas as camadas' : 'Mostrar só os elementos com texto, para ler e editar os textos';
      if (TAB.pv === 1 && !tabOn()) TAB.pv = 2;
    }
    function txSet(v) {   // false = the open field could not be written: the toggle stays on
      if (!v && !txLeave()) return false;
      clearTimeout(TAB.tm);
      UI.tx = v; uiSave(); lyShow();
      if (v) { LT.part = -1; tabRefresh(); }   // turned on: the current part opens down to its texts again
      else { ltFill(els(refF())[0]); if (TAB.raf || TAB.kt) tabCountSoon(); }   // a change the list had not read yet
      return true;
    }
    function txToggle() {   // turning on opens a closed section, whose toggle event then reads and scrolls
      if (!txSet(!UI.tx)) return;
      const sec = $('#edx [data-sec="ly"]');
      if (UI.tx && !sec.open) sec.open = true; else if (sec.open) lySee(false);
    }
    function tabSeek() {   // a new selection: the list opens down to its text and brings the row into view, as the tree does
      const s = sel.join('|');
      tabSelMark();
      if (s === TAB.selSig) return;
      TAB.selSig = s;
      let redraw = [...tabPins(tabLangs())].join() !== TAB.pins;   // drawn anew only when the rows themselves change
      for (const n of TAB.x.nodes) if (n.sel === sel[0]) for (const k of ['p' + n.part, n.part + '|' + n.path]) if (TAB.closed.delete(k)) redraw = true;
      const box = $('#edx-txl');
      if (redraw) {   // a forced row leaving above must not slide the clicked one from under the cursor
        const mine = () => box.querySelector('.lt-r[data-tn].is-sel')?.getBoundingClientRect().top, was = mine();
        tabDraw();
        const now = mine(); if (was !== undefined && now !== undefined) box.scrollTop += now - was;
      }
      const i = TAB.rows.findIndex((r) => r.t === 'n' && r.n >= 0 && sel.includes(TAB.x.nodes[r.n].sel));
      TAB.lost = i < 0 && !!sel.length && !TAB.x.nodes.some((n) => sel.includes(n.sel));   // not read yet, as opposed to filtered out
      if (i < 0) return;
      if (TAB.rows[i].ed) { TAB.ed.box.scrollIntoView({ block: 'nearest' }); return; }
      const a = tabRowAt(i).getBoundingClientRect(), b = box.getBoundingClientRect();
      if (a.top < b.top + 30 || a.bottom > b.bottom) box.scrollTop += a.top - b.top - b.height / 3;
    }
    function lySee(jump) {   // the selection's row in view in the tree; jump also opens Camadas and scrolls the panel to it
      const el = els(refF())[0], sec = $('#edx [data-sec="ly"]'); if (!el) return;
      if (jump && sec && !rvOn && !sec.open) LT.jump = sec.open = true;   // the toggle event that follows jumps too
      if (!secOpen('ly')) return;
      const box = $('#edx-tree');
      if (!LT.rows.includes(ltCur(el)) || (LT.need && !box.querySelector('.is-first'))) LT.sig = LT.selSig = '';   // no row drawn for it (collapsed since): open the way again
      ltFill(el);
      const r = ltMain(box); ltInView(box, r);
      if (jump) r?.scrollIntoView({ block: 'nearest' });
    }
    function tabKinds(set) {
      TAB.on = set;
      try { localStorage.setItem(UK + '.tx', JSON.stringify(TXK.map(([k]) => k).filter((k) => set.has(k)))); } catch (e) { /* memory only */ }
      tabDraw();
    }
    function tabKind(k) { const s = new Set(TAB.on); if (!s.delete(k)) s.add(k); tabKinds(s); }
    function tabCollapse() { if (!TAB.x) return; TAB.x.nodes.forEach((n) => TAB.closed.add('p' + n.part)); $('#edx-txl').scrollTop = 0; tabDraw(); }
    function tabGo(n) {
      if (!n) return;
      if (!n.el.isConnected) { tabSoon(); return; }
      const s = stList()[n.part];
      if (s && PN.go && n.part !== stCur() && !hiddenPart(s)) PN.go(n.part);   // a hidden part: reveal goes there and waits
      select(n.el, false, true); reveal(n.el);
      status(`Selecionado: ${n.tag} · ${tabLabel(n.part)}${n.path ? ' › ' + n.path : ''}`);
    }
    function tabClick(r) {
      if (r.dataset.tg == null) { tabGo(TAB.x?.nodes[+r.dataset.tn]); return; }
      const k = TAB.rows[+r.dataset.tg].key;
      if (!TAB.closed.delete(k)) TAB.closed.add(k);
      tabDraw();
    }
    function tabRowAt(i) {   // a row by its index, drawn first when it is outside the window
      const box = $('#edx-txl'), w = TAB.rows[i]; if (!w) return null;
      if (!$(`[data-r="${i}"]`, box)) { box.scrollTop = w.y - box.clientHeight / 2; tabPaint(); }
      return $(`[data-r="${i}"]`, box);
    }
    function tabFocus(i) { const r = tabRowAt(i); if (r) { r.focus({ preventScroll: true }); r.scrollIntoView({ block: 'nearest' }); } }
    function tabInit(box) {
      let hit = null;   // the first click's text: a selection grows the header, so the second click may land on another row
      const inField = (t) => !!TAB.ed?.box.contains(t);   // the open row and its fields are not list rows
      box.addEventListener('click', (e) => {
        if (e.detail > 1 && hit) return;
        const r = !inField(e.target) && e.target.closest('.lt-r'); hit = r && TAB.x.nodes[+r.dataset.tn];
        if (!r) return;
        if (e.target.closest('[data-lt="edit"]')) { const n = hit; hit = null; txOpen(n); return; }
        r.focus({ preventScroll: true }); tabClick(r);
      });
      box.addEventListener('dblclick', () => txOpen(hit));
      box.addEventListener('scroll', () => { if (TAB.rows.length > TAB_WIN) tabPaint(); }, { passive: true });
      box.addEventListener('keydown', (e) => {
        const r = !inField(e.target) && e.target.closest('.lt-r'); if (!r) return; const i = +r.dataset.r, k = e.key;
        if (k === 'ArrowDown') tabFocus(i + 1); else if (k === 'ArrowUp') tabFocus(i - 1); else if (k === 'Home') tabFocus(0); else if (k === 'End') tabFocus(TAB.rows.length - 1);
        else if ((k === 'Enter' || k === 'F2') && r.dataset.tn != null) txOpen(TAB.x.nodes[+r.dataset.tn]);
        else if (k === 'Enter' || k === ' ') tabClick(r); else if (k === 'Escape') $('#edx-txq').focus(); else return;
        e.preventDefault(); e.stopPropagation();
      });
    }

    // ---------- "Só textos": the field opened in a row, and "A confirmar" ----------
    const tabId = (n) => JSON.stringify([n.id, n.attr]);
    function tabFind(e) {   // the node an open field stands for: its element while the page keeps it, else the (id, attr) pair
      const ns = TAB.x.nodes, same = (n) => n.attr === e.attr && n.src === e.src && (e.src !== 'site' || n.key === e.key);
      let i = ns.findIndex((n) => n.el === e.el && same(n));
      // a positional id passes to the neighbour of a removed element: the replacement must also hold the values the field opened with
      if (i < 0 && !e.el.isConnected) i = ns.findIndex((n) => n.id === e.id && same(n) && e.f.every((f) => tabVal(n, f.lang) === f.was));
      return i;
    }
    function txRowSync(n, g) {   // only the value and the marks change: ✓ ✕ keep their nodes and focus
      const row = TAB.ed.box.querySelector('.is-ed'), v = row.querySelector('.edx-txv'), now = txShown(n, g);
      row.querySelector('.edx-tx1').hidden = n.src === 'site' || g.list === g.page;
      row.querySelector('.lt-e').hidden = !tabDot(n);
      if (v.innerHTML !== now.html) v.innerHTML = now.html;
      v.classList.toggle('is-miss', now.miss);
    }
    function txBuild(n) {
      const g = tabLangs(), site = n.src === 'site', all = A.text?.langs ? A.text.langs() : [null];   // a field per language of the host
      // txMode says 'lines' for any element holding only text: a textarea (Enter breaks the line) only where there is a break
      const lines = !site && n.attr === 't' && txMode(n.el) === 'lines' && textOf(n.el).includes('\n');
      const p = String(lang() || ''), page = all.find((l) => l === p) ?? all.find((l) => l && p.startsWith(l)) ?? g.page;   // tabLangs sees two only
      const langs = site ? [page, ...all.filter((l) => l !== page)] : [null], first = g.L.includes(TAB.lang) ? TAB.lang : page;
      const uses = n.uses === 1 ? '1 lugar' : n.uses + ' lugares';
      const note = site
        ? (n.key ? `Texto do site · ${n.key} · usado em ${uses}.` : 'Texto do site.') + (REV ? ' Vai ao rascunho; publica em Revisar.' : '')
        : `Texto livre: vale só para este elemento${all.length > 2 ? ', em todos os idiomas' : all.length > 1 ? ', nos dois idiomas' : ''}. ${REV ? 'Vai ao rascunho; ' : ''}Ctrl+Z desfaz.`;
      const place = (n.part < 0 ? '' : TAB.x.parts[n.part].sel + ' › ') + (n.path ? n.path + ' › ' : '') + n.tag + (n.key ? ' · chave ' + n.key : '');
      const name = n.attr === 't' ? 'Texto' : n.attr, shown = txShown(n, g);
      const btn = (x, cls, title, label, body) => `<button type="button" class="${cls}" data-x="${x}" title="${hx(title)}" aria-label="${hx(label)}">${body}</button>`;
      const field = (l, i) => {
        const tag = l ? String(l).toUpperCase() : '', label = site ? name + (tag ? ' ' + tag : '') : name + ' deste elemento';
        const at = `id="edx-tv${i}" aria-label="${hx(label)}" title="${hx(note)}" spellcheck="false"`;
        return (tag ? `<span class="edx-lang" title="${hx(tag + (l === page ? ': o idioma da página, na tela' : ': outro idioma'))}">${hx(tag)}</span>` : '') +
          `<span class="edx-txin${tag ? '' : ' is-wide'}">${lines ? `<textarea ${at} rows="3"></textarea>` : `<input type="text" ${at} autocomplete="off">`}` +
          (site ? `<button type="button" class="edx-txi edx-txmk" data-x="txmk" data-v="${i}" hidden>${IC.mark}</button>` : '') + '</span>';
      };
      const box = D.createElement('div'); box.className = 'edx-txed';
      box.innerHTML = `<div class="lt-r is-ed" role="treeitem" title="${hx(place)}">` +
        `<span class="edx-txk${n.kind === 'attr' ? ' is-attr' : ''}">${n.kind === 'attr' ? ATTRN[n.attr] : TXKN[n.kind]}</span><span class="edx-txv${shown.miss ? ' is-miss' : ''}">${shown.html}</span>` +
        `<span class="edx-txm"><i class="edx-tx1" hidden>1 valor</i>${n.uses > 1 ? btn('txsee', 'edx-txn', `${note} Clique: ver os ${n.uses} na página.`, `Usado em ${uses}: ver os ${n.uses}`, '×' + n.uses) : ''}<span class="edx-txs${site ? ' is-site' : ''}">${n.src}</span><i class="lt-e" title="No rascunho" hidden></i></span>` +
        btn('txok', 'edx-txi edx-txok', `Gravar (${lines ? 'Ctrl+Enter' : 'Enter'} · Tab grava e passa ao próximo · Shift+Tab ao anterior). ${note}`, 'Gravar', IC.ok) +
        btn('txno', 'edx-txi edx-txno', 'Cancelar (Esc)', 'Cancelar', IC.no) +
        `</div><div class="edx-txflds" role="group" aria-label="${hx('Editar o texto de ' + n.tag)}">${langs.map(field).join('')}</div>`;
      const f = [...box.querySelectorAll('input, textarea')].map((i, k) => {
        const lang = langs[k], was = tabVal(n, lang);
        i.value = lines ? was : was.replace(/\s*\n\s*/g, ' ');   // an input would drop a break and glue the words
        return { i, lang, was, v0: i.value };
      });
      // typing keys stay in the field: none reaches the list's rows, the panel or the page
      box.addEventListener('keydown', (e) => {
        const t = e.target; if (!t.matches('input, textarea')) return;
        e.stopPropagation();
        if (e.key === 'Tab') {
          const d = e.shiftKey ? -1 : 1, to = f[f.findIndex((x) => x.i === t) + d];
          if (to) { to.i.focus(); to.i.select(); } else txStep(d);   // the row is left only past its last (or first) field
        }
        else if (e.key === 'Escape') txClose();
        else if (e.key === 'Enter' && (t.tagName === 'INPUT' || e.ctrlKey || e.metaKey)) txOk();
        else return;
        e.preventDefault();
      });
      box.addEventListener('input', txMarkSync);
      return { id: n.id, attr: n.attr, el: n.el, sel: n.sel, src: n.src, key: n.key, box, f, focus: (f.find((x) => x.lang === first) || f[0]).i, at: 0 };
    }
    function txOpen(n) {   // double click, Enter or F2 on a row; a field already open is written first
      if (!n) return;
      const cur = TAB.ed;
      if (cur && cur.el === n.el && cur.attr === n.attr) { cur.focus.focus(); return; }
      if (cur && !txSave()) return;
      if (!n.el.isConnected) {   // the page rendered it anew, since the last read or on that write
        const { id, attr } = n; tabRead();
        n = TAB.x.nodes.find((x) => x.id === id && x.attr === attr);
        if (!n) { TAB.ed = null; tabDraw(); fill(); return; }
      }
      tabGo(n);
      const e = TAB.ed = txBuild(n);
      txLock();
      tabDraw(); if (TAB.rows.length > TAB_WIN) tabDraw();   // the second pass knows the block's real height
      e.box.scrollIntoView({ block: 'nearest' }); e.focus.focus({ preventScroll: true }); e.focus.select();
      txMarkSync();
    }
    function txNode() {   // the open field's node as the page holds it now
      if (!TAB.ed.el.isConnected) { tabRead(); tabDraw(); }
      return TAB.x.nodes[tabFind(TAB.ed)];
    }
    function txSave() {   // writes only the fields the owner changed; false = the text left the page, the rest not written
      const e = TAB.ed, changed = e.f.filter((f) => f.i.value !== f.v0);
      if (!changed.length) return true;
      lastCommit = 0;   // each saved row is its own undo step, however fast they come
      for (const f of changed) {
        const n = txNode();   // per field: a write may render the page anew, and a detached element has no key
        if (!n) { status('O texto saiu da página: nada foi gravado. Copie o valor e cancele (Esc).'); return false; }
        const v = f.i.value; f.v0 = v; f.was = e.src === 'site' ? VE.review.normText(v) : v;
        if (e.src !== 'site') setTxt(n.el, e.attr, v); else if (REV) setSite(n.el, f.lang, v); else A.text.set(n.el, v, f.lang);
      }
      if (e.src === 'site' && !REV) { fill(); tabSoon(); }   // no applyAll on this path
      return true;
    }
    function txClose() {   // the field goes, the focus returns to its row
      const e = TAB.ed; if (!e) return;
      TAB.ed = null; tabDraw(); fill();
      const i = tabFind(e), at = TAB.rows.findIndex((r) => r.t === 'n' && r.n === i), to = at >= 0 ? at : Math.min(e.at, TAB.rows.length - 1);
      if (TAB.rows[to]) tabFocus(to); else $('#edx-txl').focus();
    }
    function txOk() { if (TAB.ed && txSave()) txClose(); }
    function txLeave() {   // the panel goes elsewhere: the open field is written as Enter would; false = its text left the page, so it stays
      if (!TAB.ed) return true;
      if (!txSave()) { TAB.ed.focus.focus({ preventScroll: true }); return false; }
      TAB.ed = null; fill(); return true;
    }
    function txStep(d) {   // Tab / Shift+Tab: write, then open the next visible row that way
      const rows = TAB.rows; let j = TAB.ed.at + d;
      while (rows[j] && rows[j].t !== 'n') j += d;
      const next = rows[j] && TAB.x.nodes[rows[j].n];
      if (!txSave()) return;
      if (next) txOpen(next); else txClose();
    }
    function txMarkSync() {   // the mark icon follows its field, as the inspector's buttons do
      const e = TAB.ed; if (!e) return;
      const can = e.src === 'site' && !!A.text.marks && A.text.marks(e.el);
      e.box.querySelectorAll('[data-x="txmk"]').forEach((bt, k) => {
        bt.hidden = !can; bt.parentElement.classList.toggle('has-mk', can); if (!can) return;
        const i = e.f[k].i, r = VE.mark(i.value, i.selectionStart, i.selectionEnd), label = r && r.op === 'remove' ? 'Tirar destaque' : 'Destacar trecho';
        bt.disabled = !r;
        if (bt.getAttribute('aria-label') !== label) { bt.setAttribute('aria-label', label); bt.title = label + ': selecione o trecho no campo'; }
      });
    }
    function txMark(k) {
      const i = TAB.ed?.f[k].i, r = i && VE.mark(i.value, i.selectionStart, i.selectionEnd); if (!r) return;
      i.focus(); i.select();
      if (D.execCommand('insertText', false, r.value)) i.setSelectionRange(r.start, r.end);   // keeps the field's Ctrl+Z
      txMarkSync();
    }
    function txSee() {   // outlines every element that shows the open field's key
      if (TAB.ed) flash(TAB.x.nodes.filter((n) => n.key === TAB.ed.key).map((n) => n.el));
    }
    function tabAlert(g) {   // "A confirmar": text edits whose target left or changed stay on top until the owner acts
      staleCheck();
      const list = [];
      for (const k of STL.keys()) {
        if (k.startsWith('tx|')) { const id = k.slice(3); if (E.tx?.[id]) list.push({ c: { kind: 'site-text', scope: 'b', id, sel: E.tx[id].s } }); continue; }
        const at = k.startsWith('pat|') ? [] : TAB.x.nodes.filter((n) => n.sel === k);
        if (E.txt[k] || at.length) list.push({ c: { kind: 'text', scope: 'b', sel: k }, n: at.find((n) => E.txt[k]?.[n.attr] !== undefined) || at[0] });
      }
      TAB.stale = list.map((x) => x.c);
      const item = ({ c, n }, i) => {
        const site = c.kind === 'site-text', a = n ? n.attr : site ? 't' : Object.keys(E.txt[c.sel])[0], t = stOf(c);
        const v = site ? E.tx[c.id].v[g.list] ?? Object.values(E.tx[c.id].v)[0] : n ? tabVal(n, g.list) : E.txt[c.sel][a];
        const kind = n && n.kind !== 'attr' ? TXKN[n.kind] : a === 't' ? 'TXT' : ATTRN[a], bound = site || n?.src === 'site';
        return `<div class="edx-txg-i" data-edx-entry="${hx(site ? 'tx|' + c.id : c.sel)}"><button type="button" class="edx-txw" data-x="txsel" data-i="${i}" title="${hx(c.sel)}"><span class="edx-txk">${kind}</span><span class="edx-txv${t.k === 'missing' ? ' is-gone' : ''}">${tabMark(v)}</span><span class="edx-txs${bound ? ' is-site' : ''}">${bound ? 'site' : 'livre'}</span></button>` +
          `<div class="ch-w"><p>⚠ ${hx(whyOf(c))}</p><span>${t.k === 'changed' ? `<button type="button" class="edx-b" data-x="txkeep" data-i="${i}" title="Este elemento é o certo: atualiza a referência">Manter (atualizar)</button>` : ''}<button type="button" class="edx-b" data-x="stale" data-i="${i}">Ver em Alterações</button></span></div></div>`;
      };
      const html = list.length ? `<div class="edx-txg-h"><b>A confirmar · ${list.length}</b><small>o alvo mudou ou sumiu</small></div>` + list.map(item).join('') : '';
      if (html === TAB.alert) return;   // unchanged: the same buttons stay, with the focus on them
      TAB.alert = html;
      const box = $('#edx-txg'), a = D.activeElement, held = box.contains(a) ? [a.closest('.edx-txg-i').dataset.edxEntry, a.dataset.x] : null;
      box.hidden = !list.length; box.innerHTML = html;
      if (!held) return;
      // back on the same entry, never on the one that took its place; on the list otherwise, so the arrows never nudge the selection
      const same = [...box.querySelectorAll('.edx-txg-i')].find((x) => x.dataset.edxEntry === held[0]);
      (same?.querySelector(`[data-x="${held[1]}"]`) || $('#edx-tree')).focus({ preventScroll: true });
    }

    // ---------- "ve-texts/1": the page's texts as visitors see them, against a previous capture (docs/text-capture.md) ----------
    function txtPage(el, a) {   // the page's own value: the runtime remembers it once an edit covers it
      if (a === 't') return origText(el);
      const mem = R.ORIG.get(el);
      return (mem && a in mem ? mem[a] : el.getAttribute(a)) || '';
    }
    const txtOrig = (n) => E.orig['txt|' + n.sel + '|' + n.attr];
    // words cloned from a preview are nobody's: empty rather than a draft site text
    const freeNow = (pub, n) => pub?.txt?.[n.sel]?.[n.attr] ?? txtOrig(n) ?? (n.attr === 't' && txOwn(n.el) ? '' : txtPage(n.el, n.attr));
    function draftOf(pub, n, now) {   // the values the draft holds that differ from now; null = none
      const out = {};
      if (n.src === 'site') {
        const v = E.tx?.[txId(n.el)]?.v;
        for (const l in v) { const k = A.text.langs ? l : '*'; if (v[l] !== now[k]) out[k] = v[l]; }
      } else {   // a published edit the draft took back: the draft holds the page's own value
        const v = E.txt[n.sel]?.[n.attr] ?? (pub?.txt?.[n.sel]?.[n.attr] === undefined ? undefined : txtOrig(n) ?? txtPage(n.el, n.attr));
        if (v !== undefined && v !== now['*']) out['*'] = v;
      }
      return Object.keys(out).length ? out : null;
    }
    function freeDirty(pub) {   // → whether an element's snippet shows free words that are not the published ones
      const own = new Set(), deep = [];
      for (const k of new Set([...Object.keys(E.txt), ...Object.keys(pub?.txt || {})])) {
        const off = ['t', 'aria-label', 'alt'].filter((a) => E.txt[k]?.[a] !== pub?.txt?.[k]?.[a]), el = off.length && R.find(k);
        if (!el) continue;
        own.add(el); if (off.includes('t')) deep.push(el);   // its words are also its ancestors'
      }
      return (el) => own.has(el) || deep.some((x) => el.contains(x));
    }
    function textsReport(parts, seen, veIds, unnamed, nodes) {
      const live = nodes.filter((n) => n.st !== 'stale'), positional = live.filter((n) => n.stable === false).length, count = {};
      for (const n of live) count[n.kind] = (count[n.kind] || 0) + 1;
      const code = (s) => '`' + String(s).replace(/[`\r\n]+/g, ' ') + '`';   // page data: it stays inside its code span
      const list = (title, st) => { const l = nodes.filter((n) => n.st === st); return [`${title}: ${l.length}`, ...l.map((n) => `- ${code(n.id)} (${n.attr})`), '']; };
      return ['# Captura de textos', '', `- Página: ${location.href}`, `- Etapas: ${parts.length}`, `- Elementos: ${seen}`, `- Elementos com data-ve-id: ${veIds}`,
        `- Nós só com keyOf (posição): ${positional}`, `- Ids estáveis: ${live.length - positional} de ${live.length}`, `- Botões ou links sem nome acessível: ${unnamed}`,
        '', '## Por tipo', '', ...TXK.filter(([k]) => count[k]).map(([k, , name]) => `- ${name}: ${count[k]}`),
        '', '## Desde a captura anterior', '', ...list('Mudaram desde a captura anterior', 'edited'), ...list('Sumiram (stale)', 'stale')].join('\n');
    }
    function textsFile(prev, withDraft) {
      if (REV && rv.load !== 'ok') throw new Error('não foi possível ler a versão publicada');
      const pub = REV ? rv.pub : E, langs = A.text?.langs ? A.text.langs() : null, { x, seen, veIds } = txExtract(), dirty = freeDirty(pub);
      const nodes = x.nodes.map(({ el, empty, ...n }) => {
        const at = { ...n, el };
        const now = n.src === 'site' ? Object.fromEntries((langs || [null]).map((l) => [l ?? '*', VE.review.normText(A.text.get(el, l) ?? '')])) : { '*': freeNow(pub, at) };
        const draft = withDraft && draftOf(pub, at, now);
        return { ...n, now, ...(draft && { draft }), fp: { s: sigOf(el), l: lang(), x: dirty(el) ? '' : pubSnip(el) } };
      });
      const merged = VE.texts.merge(prev, nodes);
      const file = { format: 've-texts/1', page: location.href, capturedAt: new Date().toISOString(), langs: langs || [], pageLang: lang(), source: { table: null, stateBase: VE.hsh(rvForm(pub)) }, parts: x.parts, nodes: merged };
      return { file, report: textsReport(x.parts, seen, veIds, x.nodes.filter((n) => n.empty).length, merged) };
    }
    const capture = ({ prev } = {}) => booted.then(() => textsFile(prev, false));

    // ---------- exploded view: the part's elements as planes, one level of nesting per step in depth (Layers) ----------
    const X3 = { on: false, iso: null, rx: -12, ry: 28, z: 1, gap: 30, lv: -1, list: [], sig: '', maxD: 0, dr: null, k: 1 };
    let v3 = null;
    const x3Root = () => { const st = stList(), s = st[stCur()]; return X3.iso && X3.iso.isConnected && shown(X3.iso) ? X3.iso : s && shown(s) ? s : ROOT(); };
    const x3Sig = () => [R.gen, stCur(), X3.iso ? keyOf(X3.iso) : '', innerWidth, innerHeight, UI.w, UI.side].join('#');
    function x3El() {
      if (v3) return v3;
      v3 = D.createElement('div'); v3.id = 'edx-3d'; v3.hidden = true; v3.setAttribute('role', 'region'); v3.setAttribute('aria-label', 'Camadas em 3D');
      v3.innerHTML = `<div class="x3-bar"><span class="x3-pg"><button type="button" data-x3="prev" title="Etapa anterior" aria-label="Etapa anterior">‹</button><b id="x3-t"></b><button type="button" data-x3="next" title="Próxima etapa" aria-label="Próxima etapa">›</button></span>
        <label class="x3-sl">Distância<input type="range" data-x3="gap" min="0" max="120" step="2"><output id="x3-gv"></output></label>
        <label class="x3-sl">Zoom<input type="range" data-x3="z" min="30" max="300" step="5"><output id="x3-zv"></output></label>
        <span class="x3-seg" role="group" aria-label="Câmera"><button type="button" data-x3="cam" data-v="-12,28">3/4</button><button type="button" data-x3="cam" data-v="0,0">Frente</button><button type="button" data-x3="cam" data-v="-8,72">Lado</button><button type="button" data-x3="cam" data-v="58,-8">Cima</button></span>
        <button type="button" data-x3="iso" id="x3-iso"></button><button type="button" data-x3="close" class="x3-x">Fechar · ${keyHint('x3Close')}</button></div>
        <div class="x3-sc"><div class="x3-cam"></div><p class="x3-hv" id="x3-hv" aria-live="polite"></p></div>
        <div class="x3-ft"><span>Níveis</span><span id="x3-lv" class="x3-lv"></span><small>Arraste para girar · roda = zoom · clique seleciona · duplo clique isola um ramo (no fundo, volta)</small></div>`;
      H.appendChild(v3);
      const sc = $('.x3-sc', v3);
      sc.addEventListener('pointerdown', (e) => { if (e.button) return; X3.dr = { x: e.clientX, y: e.clientY, rx: X3.rx, ry: X3.ry, moved: false, p: e.target.closest('.x3-p'), id: e.pointerId }; });
      sc.addEventListener('pointermove', (e) => {
        const d = X3.dr; if (!d) { x3Hov(null, e.target.closest && e.target.closest('.x3-p')); return; }
        const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.moved && Math.hypot(dx, dy) < 4) return;
        if (!d.moved) { d.moved = true; try { sc.setPointerCapture(d.id); } catch (er) { /* synthetic */ } sc.classList.add('is-dr'); }
        X3.ry = d.ry + dx * .35; X3.rx = Math.max(-88, Math.min(88, d.rx - dy * .35)); x3Cam();
      });
      const up = (e) => { const d = X3.dr; X3.dr = null; sc.classList.remove('is-dr'); if (!d || d.moved || e.type === 'pointercancel') return; const x = d.p && X3.list[+d.p.dataset.i]; if (x && x.el.isConnected) select(x.el, e.shiftKey || e.ctrlKey || e.metaKey); };
      sc.addEventListener('pointerup', up); sc.addEventListener('pointercancel', up);
      sc.addEventListener('dblclick', (e) => { const p = e.target.closest('.x3-p'), x = p && X3.list[+p.dataset.i]; X3.iso = x && x.d > 0 ? x.el : null; x3Build(); });
      v3.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); if (!e.target.closest('.x3-sc')) return; X3.z = Math.max(.3, Math.min(3, X3.z * Math.exp(-e.deltaY * .0015))); x3Cam(); }, { passive: false });
      v3.addEventListener('input', (e) => { const t = e.target; if (t.dataset.x3 === 'gap') X3.gap = +t.value; else if (t.dataset.x3 === 'z') X3.z = +t.value / 100; x3Cam(); });
      v3.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-x3]'); if (!b) return; const a = b.dataset.x3;
        if (a === 'close') x3Open(false);
        else if (a === 'prev' || a === 'next') { const i = stCur() + (a === 'next' ? 1 : -1); if (PN.go && i >= 0 && i < stList().length) { X3.iso = null; PN.go(i); setTimeout(() => { if (X3.on) x3Build(); }, 950); } }
        else if (a === 'cam') { const [rx, ry] = b.dataset.v.split(',').map(Number); X3.rx = rx; X3.ry = ry; x3Cam(); }
        else if (a === 'iso') { const el = els(refF())[0]; X3.iso = X3.iso ? null : el && x3Root().contains(el) ? el : null; if (!X3.iso && !el) status('Selecione um elemento para isolar o ramo dele.'); x3Build(); }
        else if (a === 'lv') { const v = +b.dataset.v; X3.lv = X3.lv === v ? -1 : v; x3Sync(); }
      });
      return v3;
    }
    function x3Open(v) {
      X3.on = v == null ? !X3.on : !!v;
      if (X3.on) x3El();
      if (v3) v3.hidden = !X3.on;
      const b = $('#edx-3d-b'); if (b) b.setAttribute('aria-pressed', String(X3.on));
      if (X3.on) { cmClose(); x3Build(); status('Camadas em 3D: arraste para girar, roda = zoom, clique seleciona, duplo clique isola um ramo. L ou Esc fecha.'); }
      placeAll();
    }
    function x3Build() {
      if (!v3) return;
      const a = area(); Object.assign(v3.style, { left: a.l + 'px', top: a.t + 'px', width: a.r - a.l + 'px', height: a.b - a.t + 'px' });
      X3.sig = x3Sig();
      const root = x3Root(), rr = root.getBoundingClientRect(), list = [];
      const walk = (el, d) => {
        if (list.length >= 700 || NOTREE.test(el.localName)) return;
        if (!shown(el)) { if (getComputedStyle(el).display === 'contents') for (const k of el.children) walk(k, d); return; }
        const r = el.getBoundingClientRect();
        if (r.width >= 1 && r.height >= 1 && r.right > rr.left - 40 && r.left < rr.right + 40) list.push({ el, d, r });
        if (d >= 18 || isSvg(el) || (WHOLE && el.matches(WHOLE))) return;
        for (const k of el.children) walk(k, d + 1);
      };
      walk(root, 0);
      const cam = $('.x3-cam', v3), scn = $('.x3-sc', v3);
      if (!list.length) { cam.innerHTML = ''; return; }
      const bx = Math.min(...list.map((x) => x.r.left)), by = Math.min(...list.map((x) => x.r.top)), bw = Math.max(...list.map((x) => x.r.right)) - bx, bh = Math.max(...list.map((x) => x.r.bottom)) - by;
      const k = Math.min(1, (scn.clientWidth * .74) / bw, (scn.clientHeight * .8) / bh);
      X3.k = k; X3.list = list; X3.maxD = Math.max(...list.map((x) => x.d));
      cam.style.width = bw * k + 'px'; cam.style.height = bh * k + 'px';
      const transp = /^(transparent|rgba\(\d+, \d+, \d+, 0\))$/;
      cam.innerHTML = list.map((x, i) => {
        const c = getComputedStyle(x.el), r = x.r, img = x.el.localName === 'img' && x.el.currentSrc, t = txMode(x.el) ? textOf(x.el).replace(/\s*\n\s*/g, ' ').slice(0, 90) : '';
        let st = `left:${((r.left - bx) * k).toFixed(1)}px;top:${((r.top - by) * k).toFixed(1)}px;width:${Math.max(1, r.width * k).toFixed(1)}px;height:${Math.max(1, r.height * k).toFixed(1)}px;--l:${x.d}`;
        if (!transp.test(c.backgroundColor)) st += `;background-color:${c.backgroundColor}`;
        if (img) st += `;background:url("${img}") center/cover`; else if (/gradient/.test(c.backgroundImage)) st += `;background-image:${c.backgroundImage}`;
        const br = parseFloat(c.borderTopLeftRadius); if (br) st += `;border-radius:${(br * k).toFixed(1)}px`;
        if (parseFloat(c.borderTopWidth) > 0 && c.borderTopStyle !== 'none') st += `;border-color:${c.borderTopColor}`;
        let inner = '';
        if (t && /text/.test(c.backgroundClip || c.webkitBackgroundClip)) st += ';-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent';
        if (t) { st += `;color:${c.color};font:${c.fontStyle} ${c.fontWeight} ${Math.max(3, pxv(c.fontSize) * k).toFixed(1)}px/1.2 ${c.fontFamily};text-align:${c.textAlign};text-transform:${c.textTransform}`; inner = hx(t); }
        else if (x.el.localName === 'svg' && x.el.outerHTML.length < 8000) { st += `;color:${c.color}`; inner = x.el.outerHTML.replace(/\sid="[^"]*"/g, ''); }
        return `<i class="x3-p" data-i="${i}" data-l="${x.d}" style="${hx(st)}">${inner}</i>`;
      }).join('');
      const cnt = []; list.forEach((x) => { cnt[x.d] = (cnt[x.d] || 0) + 1; });
      if (X3.lv > X3.maxD) X3.lv = -1;
      $('#x3-lv', v3).innerHTML = cnt.map((n, d) => `<button type="button" data-x3="lv" data-v="${d}"${X3.lv === d ? ' class="is-on" aria-pressed="true"' : ''} title="Destacar o nível ${d}">L${d} <i>${n || 0}</i></button>`).join('');
      const i = stIdx(root), lab = i >= 0 && PN.label ? PN.label(i) : nameOf(root);
      $('#x3-t', v3).textContent = X3.iso ? `${lab} › ${short(X3.iso)} (isolado)` : `${lab} · ${list.length} camadas`;
      $('#x3-iso', v3).textContent = X3.iso ? 'Sair do isolamento' : 'Isolar seleção';
      $$('[data-x3="prev"], [data-x3="next"]', v3).forEach((b) => { b.disabled = !PN.go || (b.dataset.x3 === 'prev' ? stCur() <= 0 : stCur() >= stList().length - 1); });
      x3Cam(); x3Sync();
    }
    function x3Cam() {
      if (!v3) return; const cam = $('.x3-cam', v3);
      cam.style.setProperty('--gap', X3.gap + 'px');
      cam.style.transform = `translate(-50%, -50%) scale(${X3.z.toFixed(3)}) rotateX(${X3.rx.toFixed(1)}deg) rotateY(${X3.ry.toFixed(1)}deg) translateZ(${(-X3.maxD * X3.gap / 2).toFixed(1)}px)`;
      const g = $('[data-x3="gap"]', v3), z = $('[data-x3="z"]', v3);
      if (D.activeElement !== g) g.value = String(X3.gap); if (D.activeElement !== z) z.value = String(Math.round(X3.z * 100));
      $('#x3-gv', v3).textContent = X3.gap + ' px'; $('#x3-zv', v3).textContent = Math.round(X3.z * 100) + '%';
    }
    function x3Sync() {
      if (!v3 || !X3.on) return; const ss = new Set(els(F));
      $$('.x3-p', v3).forEach((p) => { const x = X3.list[+p.dataset.i]; p.classList.toggle('is-sel', !!x && ss.has(x.el)); p.classList.toggle('is-dim', X3.lv >= 0 && +p.dataset.l !== X3.lv); });
      $$('[data-x3="lv"]', v3).forEach((b) => { const o = +b.dataset.v === X3.lv; b.classList.toggle('is-on', o); b.setAttribute('aria-pressed', String(o)); });
    }
    function x3Hov(el, p) {
      if (!X3.on || !v3) return;
      const i = p ? +p.dataset.i : el ? X3.list.findIndex((x) => x.el === el) : -1, x = X3.list[i];
      $$('.x3-p.is-hov', v3).forEach((n) => n.classList.remove('is-hov'));
      if (x) { const n = $(`.x3-p[data-i="${i}"]`, v3); if (n) n.classList.add('is-hov'); }
      $('#x3-hv', v3).textContent = x ? `${nameOf(x.el)} · L${x.d} · ${Math.round(x.r.width)} × ${Math.round(x.r.height)} px${ownT(x.el) ? ' · ' + ownT(x.el).slice(0, 40) : ''}` : '';
    }

    // ---------- on-canvas toolbar: the selection's most used controls, on the page beside it ----------
    const IC = (() => {
      const s = (d, w = 16, sw = 1.5, x = '', dash = '') => `<svg viewBox="0 0 16 16" width="${w}" height="${w}" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>${x}</svg>`;
      const arrow = 'M2.5 1.5v9l2.4-2.2 1.6 3.4 1.4-.7-1.6-3.3h3.2z', dot = (px, py, w, h, r = 0) => `<rect x="${px}" y="${py}" width="${w}" height="${h}" rx="${r}" fill="currentColor"/>`;
      return { ok: s('M3 8.5l3.2 3.2L13 4.8'), no: s('M4.5 4.5l7 7M11.5 4.5l-7 7', 14), mark: s('M2.5 13.5h4M4.5 11.5l1-3 6-6 2 2-6 6z', 14),
        undo: s('M5.5 2.5 2.5 5.5l3 3M2.5 5.5h7a4 4 0 0 1 0 8H7'), redo: s('M10.5 2.5l3 3-3 3M13.5 5.5h-7a4 4 0 0 0 0 8H9'), close: s('M4 4l8 8M12 4l-8 8'),
        scB: s('M1.5 3.5h9v6.5h-9zM4 13h4M6 10v3M11.5 6.5h3v7h-3z'), scD: s('M1.5 3h13v8.5h-13zM5.5 14h5M8 11.5V14'), scM: s('M5 1.5h6v13H5zM7.5 12.3h1'),
        apOne: s('M3.5 3.5h9v9h-9z', 16, 1.5, dot(6.25, 6.25, 3.5, 3.5, 0.5)), apAll: s('M1 4.5h4v7H1zM6 4.5h4v7H6zM11 4.5h4v7h-4z', 16, 1.5, [2.3, 7.3, 12.3].map((px) => dot(px, 7.2, 1.4, 1.6)).join('')),
        apAsk: s('M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM6.2 6.2a1.9 1.9 0 1 1 2.6 1.7c-.5.2-.8.6-.8 1.1v.4M8 11.4h.01'), selAdd: s(arrow + 'M12.5 9.5v5M10 12h5'),
        selSame: s('M2.5 13.5l7-7M8 5l3 3', 16, 1.5, '<path d="M12 1.5l.9 1.6 1.6.9-1.6.9-.9 1.6-.9-1.6-1.6-.9 1.6-.9z" fill="currentColor"/><path d="M5 2.5h.01M14 9h.01" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
        selNone: s('M2.5 2.5h11v11h-11z', 16, 1.5, '<path d="M6 6l4 4M10 6l-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>', '2 2.2'), x3: s('M8 2 14 5 8 8 2 5zM2 8l6 3 6-3M2 11l6 3 6-3'),
        dockL: s('M2 3h12v10H2zM6.5 3v10M4 6.5h.01M4 9h.01'), dockR: s('M2 3h12v10H2zM9.5 3v10M12 6.5h.01M12 9h.01'), par: s('M4.5 10.5v-6h6M4.5 4.5l7 7'),
        dup: s('M5.5 5.5h8v8h-8zM3 10.5V3h7.5'), del: s('M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 9h5.8l.6-9'), al: s('M2.5 4h11M2.5 8h7M2.5 12h9'), ac: s('M2.5 4h11M4.5 8h7M3.5 12h9'), ar: s('M2.5 4h11M6.5 8h7M4.5 12h9'),
        pdm: s('M2.5 2.5h11v11h-11zM5 8h6'), pdp: s('M2.5 2.5h11v11h-11zM5 8h6M8 5v6'), gm: s('M3 3v10M13 3v10M6.5 8h3'), gp: s('M3 3v10M13 3v10M5.5 8h5M8 5.5v5'),
        row: s('M2 8h11M10 5l3 3-3 3'), col: s('M8 2v11M5 10l3 3 3-3'), more: s('M3.5 8h.01M8 8h.01M12.5 8h.01', 16, 2.4), find: s('M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM10.5 10.5 14 14', 14), tx: s('M3 3.5h10M8 3.5v9.5M6 13h4', 12),
        eye: s('M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8zM8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z', 13), eyeOff: s('M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8zM2.5 2.5l11 11', 13) };
    })();
    const isTxt = (el) => !!txMode(el) || (!!(el.textContent || '').trim() && el.children.length <= 3 && !el.querySelector('div, p, ul, ol, li, section, article, table, h1, h2, h3, h4, h5, h6, header, footer, nav, figure, button'));
    function tbFill(el) {   // its controls (rebuilt when the selection or its values change); tbPlace() puts it beside the element
      const t = F.tb; if (!t) return;
      if (!el) { t.hidden = true; F.tbH = ''; return; }
      t.hidden = false;
      const c = cs(F, el), txt = isTxt(el), fx = /flex/.test(c.display), gr = /grid/.test(c.display), n = sel.length, fs = Math.round(pxv(c.fontSize)), fw = +c.fontWeight || 400, ta = c.textAlign;
      const B = (a, v, ic, lab, onn, dis) => `<button type="button" data-t="${a}"${v != null ? ` data-v="${v}"` : ''} title="${hx(lab)}" aria-label="${hx(lab)}"${onn ? ' class="is-on" aria-pressed="true"' : ''}${dis ? ' disabled' : ''}>${ic}</button>`;
      const na = eff() === 'all' ? patEls(patKey(el)).length : 0;
      let h = `<span class="t-n" title="${hx(labOf(el))}${na ? ` · todos iguais: ${na}` : ''}">${hx(short(el))}${n > 1 ? ` +${n - 1}` : ''}${na ? ` ×${na}` : ''}</span>` + B('par', null, IC.par, `Selecionar o bloco pai (${keyHint('parent')})`, false, !pickable(el.parentElement));
      if (txt) h += '<i class="t-s"></i>' + B('fs', -1, 'A−', 'Texto menor (Shift = 4 px)') + `<span class="t-v" title="Tamanho do texto, px">${fs}</span>` + B('fs', 1, 'A+', 'Texto maior (Shift = 4 px)') + B('fw', null, '<b>B</b>', 'Negrito', fw >= 600) +
        [['left', 'al', 'à esquerda'], ['center', 'ac', 'ao centro'], ['right', 'ar', 'à direita']].map(([v, ic, l]) => B('ta', v, IC[ic], 'Texto ' + l, ta === v || (v === 'left' && ta === 'start'))).join('') + (MODELS.length ? B('md', null, 'Aa', 'Modelo de texto…') : '');
      h += '<i class="t-s"></i>' + B('pd', -4, IC.pdm, 'Menos espaço interno (padding −4)') + B('pd', 4, IC.pdp, 'Mais espaço interno (padding +4)');
      if (fx || gr) h += B('gap', -4, IC.gm, 'Menos espaço entre os itens (gap −4)') + B('gap', 4, IC.gp, 'Mais espaço entre os itens (gap +4)');
      if (fx) h += B('fd', null, /column/.test(c.flexDirection) ? IC.col : IC.row, /column/.test(c.flexDirection) ? 'Itens em coluna: passar para linha' : 'Itens em linha: passar para coluna');
      if (gr) { const nc = pxs(c.gridTemplateColumns).length; h += B('cols', -1, '−', 'Uma coluna a menos', false, nc < 2) + `<span class="t-v" title="Colunas da grade">${nc}▥</span>` + B('cols', 1, '+', 'Uma coluna a mais'); }
      h += '<i class="t-s"></i>' + B('dup', null, IC.dup, `Duplicar (${keyHint('dup')})`, false, !!canMove(el)) + B('del', null, IC.del, `Remover (${keyHint('remove')}; ${keyHint('undo')} desfaz)`) + B('pp', null, IC.more, 'Posição e alinhamento… (Shift + botão direito)');
      if (F.tbH !== h) { const fk = t.contains(D.activeElement) ? `[data-t="${D.activeElement.dataset.t}"]${D.activeElement.dataset.v != null ? `[data-v="${D.activeElement.dataset.v}"]` : ''}` : null; t.innerHTML = h; F.tbH = h; if (fk) { const b = t.querySelector(fk); if (b) b.focus({ preventScroll: true }); } }
    }
    function area() {   // the page's visible box, the panel left out
      const W = innerWidth, Hh = innerHeight; if (!on || pane.hidden) return { l: 0, t: 0, r: W, b: Hh };
      const p = pane.getBoundingClientRect(); return sheetUI() ? { l: 0, t: 0, r: W, b: Math.max(80, p.top) } : UI.side === 'l' ? { l: p.right, t: 0, r: W, b: Hh } : { l: 0, t: 0, r: p.left, b: Hh };
    }
    function tbPlace(el) {
      const t = F.tb; if (!t) return;
      if (!el || t.hidden || (drag && drag.moved)) { t.style.display = 'none'; if (F.q && !F.q.hidden && el) { const r = el.getBoundingClientRect(); F.q.style.left = Math.max(4, r.left) + 'px'; F.q.style.top = Math.max(4, r.top - 40) + 'px'; } return; }
      const r = el.getBoundingClientRect(), a = area(); if ((!r.width && !r.height) || r.bottom < a.t || r.top > a.b) { t.style.display = 'none'; return; }
      t.style.display = 'flex'; const w = t.offsetWidth, h = t.offsetHeight;
      let y = r.top - h - 12; if (y < a.t + 4) y = r.bottom + 12; if (y + h > a.b - 4) y = Math.max(a.t + 4, Math.min(r.top + 8, a.b - h - 4));
      t.style.left = Math.max(a.l + 4, Math.min(r.left, a.r - w - 4)) + 'px'; t.style.top = y + 'px';
      const q = F.q; if (q && !q.hidden) { q.style.left = t.style.left; q.style.top = Math.min(a.b - q.offsetHeight - 4, y + h + 6) + 'px'; }
    }
    function tbClick(e) {
      const b = e.target.closest('button[data-t]'); if (!b || b.disabled) return; const a = b.dataset.t, v = +b.dataset.v, el = els(refF())[0]; if (!el) return;
      const r = b.getBoundingClientRect();
      if (a === 'par') selRel('par');
      else if (a === 'fs') { setProp('font-size', String(Math.max(6, Math.round(pxv(cs(F, el).fontSize)) + v * (e.shiftKey ? 4 : 1)))); status(`Texto: ${Math.round(pxv(cs(F, el).fontSize))} px (${SCN[scope]}). Ctrl+Z desfaz.`); }
      else if (a === 'fw') setProp('font-weight', (+cs(F, el).fontWeight || 400) >= 600 ? '400' : '700');
      else if (a === 'ta') setProp('text-align', b.dataset.v);
      else if (a === 'md') cmOpen(el, r.left, r.bottom + 6);
      else if (a === 'pd') { SIDES.padding.forEach((p) => setProp(p, String(Math.max(0, bmCur(p) + v)), true)); applyAll(); commit(); status(`Padding ${v > 0 ? '+' : ''}${v} px nos quatro lados (${SCN[scope]}). Ctrl+Z desfaz.`); }
      else if (a === 'gap') { const c = cs(F, el); setProp('gap', String(Math.max(0, pxv(c.columnGap === 'normal' ? 0 : c.columnGap) + v))); status(`Espaço entre os itens: ${pxv(cs(F, el).columnGap)} px. Ctrl+Z desfaz.`); }
      else if (a === 'fd') setProp('flex-direction', /column/.test(cs(F, el).flexDirection) ? 'row' : 'column');
      else if (a === 'cols') trk('c', v, gridOf(el) === el ? el : null);
      else if (a === 'dup') dupEls(els(refF()));
      else if (a === 'del') del();
      else if (a === 'pp') ppOpen(el, r.left, r.bottom + 6);
    }

    // ---------- structures: grids, flex rows, lists, tables and the site's own data blocks get + and − on the page ----------
    const PHR = /^(a|button|label|summary|span|b|strong|em|i|small|code|p|h[1-6]|img|svg|input|select|textarea|ccm-ph)$/;
    function stKind(g, strong) {
      if (!g || g.nodeType !== 1 || !inPage(g) || g === ROOT() || stList().includes(g) || PHR.test(g.localName)) return null;
      const items = kidsOf(g).filter((k) => k.localName !== 'ccm-ph' && shown(k)).slice(0, 60); if (!items.length) return null;
      const c = cs(F, g), d = c.display, blocky = items.every((k) => !PHR.test(k.localName) || /^(button|a)$/.test(k.localName));
      if (/grid/.test(d) && items.length > (strong ? 1 : 2)) return { kind: 'grid', g, items };   // around a selected item: data (3 or more), not a two-part layout
      if (/flex/.test(d) && items.length > 2 && (!strong || blocky)) return { kind: 'flex', g, items };
      if (/^(ul|ol|dl)$/.test(g.localName) || (STRS && g.matches(STRS))) return { kind: 'list', g, items };
      return null;
    }
    function stCtx(el) {   // the structure the selection organises, or the one it is an item of
      if (!el) return null;
      const tb = el.closest('table'); if (tb && inPage(tb) && tb.rows.length) return { kind: 'table', g: tb };
      let x = stKind(el, true); if (x) return x;
      for (let a = el, n = 0; a && n < 3; a = a.parentElement, n++) { const p = a.parentElement; x = stKind(p, false); if (x) return x; if (!p || kidsOf(p).length > 1) break; }   // through a one-child wrapper
      return stKind(el, false);
    }
    const ovl = (a, b) => a.top < b.bottom - 2 && a.bottom > b.top + 2;
    function stPlace(el) {
      const box = F.sk; if (!box) return;
      const x = el && !(drag && drag.moved) ? stCtx(el) : null, P = [], a = area();
      F.stx = x;
      if (x && x.kind === 'table') {
        const rows = [...x.g.rows].filter(shown), cells = rows[0] ? [...rows[0].cells] : [];
        x.rows = rows;
        cells.forEach((c, i) => { const r = c.getBoundingClientRect(); P.push(['tcrm', i, r.left + r.width / 2 - 11, r.top, `Remover a coluna ${i + 1}`, '−']); P.push(['tcadd', i, r.left + r.width / 2 + 11, r.top, `Coluna nova depois da ${i + 1}`, '+']); });
        rows.forEach((tr, i) => { const r = tr.getBoundingClientRect(), y = r.top + r.height / 2, l = x.g.getBoundingClientRect().left - 13; P.push(['trrm', i, l, y - 10, `Remover a linha ${i + 1}`, '−']); P.push(['tradd', i, l, y + 10, `Linha nova depois da ${i + 1}`, '+']); if (i === hovI(rows)) P.push(['grip', i, l - 22, y, 'Arraste a linha para outra posição', '⠿']); });   // beside the table, out of its cells
      } else if (x) {
        const rs = x.items.map((k) => k.getBoundingClientRect()), hv = hovI(x.items), si = x.items.findIndex((k) => sel.includes(keyOf(k)));
        x.items.forEach((k, i) => {
          const r = rs[i], nx = rs[i + 1], pv = rs[i - 1];
          const row = nx ? ovl(r, nx) : pv ? ovl(r, pv) : r.width < (x.g.getBoundingClientRect().width * .7);
          let ax, ay;
          if (nx && ovl(r, nx)) { ax = (r.right + nx.left) / 2; ay = r.top + r.height / 2; }
          else if (nx && nx.top >= r.bottom - 2 && !row) { ax = r.left + r.width / 2; ay = (r.bottom + nx.top) / 2; }
          else if (row) { ax = r.right + 4; ay = r.top + r.height / 2; } else { ax = r.left + r.width / 2; ay = r.bottom + 4; }
          P.push(['add', i, ax, ay, 'Item novo aqui (cópia deste)', '+']);
          if (i === hv && i !== si) { P.push(['rm', i, r.right, r.top, RM_ITEM, '−']); P.push(['grip', i, r.left, r.top, 'Arraste para mudar de lugar', '⠿']); }
        });
        if (x.kind === 'grid') {
          const q = gridBox(x.g), w = pxs(q.c.gridTemplateColumns), gp = parseFloat(q.c.columnGap) || 0; let s = 0;
          if (w.length) { w.forEach((cw, i) => { const cx = q.l + (s + cw / 2 + i * gp) * q.k; s += cw; P.push(['crm', i, cx - 11, q.r.top, `Remover a coluna ${i + 1}`, '−', 1]); P.push(['cadd', i, cx + 11, q.r.top, `Coluna nova depois da ${i + 1}`, '+', 1]); }); }
          P.push(['radd', 0, q.r.left + q.r.width / 2, q.r.bottom, 'Uma linha a mais na grade', '+ linha', 1]);
        }
      }
      const pool = F.skm || (F.skm = new Map()), want = new Set();   // one node per role and index: a badge never changes under the pointer
      P.forEach((p) => {
        const id = p[0] + p[1]; if (!(p[2] >= a.l - 4 && p[2] <= a.r + 4 && p[3] >= a.t - 4 && p[3] <= a.b + 4)) return;
        let n = pool.get(id); if (!n) { n = D.createElement('ccm-p'); n.dataset.k = p[0]; n.dataset.i = String(p[1]); if (p[6]) n.dataset.w = '1'; pool.set(id, n); box.appendChild(n); }
        want.add(id); n.style.display = 'block'; n.style.left = p[2] + 'px'; n.style.top = p[3] + 'px'; if (n.title !== p[4]) n.title = p[4]; if (n.textContent !== p[5]) n.textContent = p[5];
      });
      for (const [id, n] of pool) if (!want.has(id)) n.style.display = 'none';
    }
    const hovI = (items) => (hovEl ? items.findIndex((k) => k === hovEl || k.contains(hovEl)) : -1);
    function skClick(n) {
      const x = F.stx, k = n.dataset.k, i = +n.dataset.i; if (!x) return;
      if (x.kind === 'table') {
        const rows = x.rows || [...x.g.rows], cells = rows.map((r) => r.cells[i]).filter(Boolean);
        if (k === 'tcadd') { dupEls(cells, true); status(`Coluna nova depois da ${i + 1}. Ctrl+Z desfaz.`); }
        else if (k === 'tcrm') { rmEls(cells); status(`Coluna ${i + 1} removida (${SCN[scope]}). Ctrl+Z desfaz.`); }
        else if (k === 'tradd') { dupEls([rows[i]], true); status(`Linha nova depois da ${i + 1}. Ctrl+Z desfaz.`); }
        else if (k === 'trrm') { rmEls([rows[i]]); status(`Linha ${i + 1} removida (${SCN[scope]}). Ctrl+Z desfaz.`); }
        return;
      }
      if (k === 'add') dupEls([x.items[i]]);
      else if (k === 'rm') { const it = x.items[i], was = sel.includes(keyOf(it)); rmEls([it]); if (was) select(x.g, false); status(`Item removido (${SCN[scope]}). Ctrl+Z desfaz.`); }
      else if (k === 'cadd' || k === 'crm') trkAt(x.g, i, k === 'cadd' ? 1 : -1);
      else if (k === 'radd') trk('r', 1, x.g);
    }
    function gripDown(e) {   // an item's grip: the same drag as the selection's pink grip, for that item
      const n = e.target.closest('ccm-p'), x = F.stx; if (!n || !x) return;
      const it = x.kind === 'table' ? (x.rows || [...x.g.rows])[+n.dataset.i] : x.items[+n.dataset.i]; if (!it) return;
      const why = canMove(it); if (why) { status('Não dá para mudar de lugar: ' + why); return; }
      e.preventDefault(); e.stopPropagation(); try { n.setPointerCapture(e.pointerId); } catch (er) { /* synthetic */ }
      drag = { f: F, d: 'dd', el: it, x: e.clientX, y: e.clientY, moved: false, at: null };
    }

    // ---------- panel ----------
    let TOK = null;
    function tokens() {   // the site's colour tokens (palette and theme blocks on :root)
      if (TOK) return TOK; const s = new Set();
      for (const sh of D.styleSheets) { let rs = []; try { rs = sh.cssRules; } catch (e) { continue; } for (const r of rs) if (r.selectorText && /^:root/.test(r.selectorText) && r.style) for (const n of r.style) if (n.startsWith('--') && /^#|rgb|hsl|color-mix|var\(/.test(r.style.getPropertyValue(n).trim())) s.add(n); }
      return (TOK = [...s]);
    }
    const hex = (c) => { const m = (c || '').match(/\d+(\.\d+)?/g); if (!m || m.length < 3) return '#000000'; return '#' + m.slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, '0')).join(''); };
    function numOf(p, ov, c) {
      const s = ov != null && /^-?\d*\.?\d+(px)?$/.test(ov) ? ov : c.getPropertyValue(p).trim(); let n = parseFloat(s);
      if (p === 'line-height' && !/^\d*\.?\d+$/.test(s)) n = s === 'normal' || !Number.isFinite(n) ? 1.2 : n / (parseFloat(c.fontSize) || 16);
      if (p.startsWith('max-') && s === 'none') n = RNG[p][1];
      return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
    }
    const pane = D.createElement('aside'); pane.id = 'edx'; pane.setAttribute('aria-label', 'Edição visual'); pane.hidden = true;
    const secOpen = (id) => { const d = $(`#edx [data-sec="${id}"]`); return !d || d.open; };   // a closed section is not rebuilt
    const SEC = (id, title, open, body, extra = '') => `<details class="edx-sec" data-sec="${id}"${(UI.sec[id] ?? open) ? ' open' : ''}${extra}><summary>${title}</summary>${body}</details>`;
    const SUB = (id, title, open, body, cl = '') => `<details data-sec="${id}"${cl ? ` class="${cl}"` : ''}${(UI.sec[id] ?? open) ? ' open' : ''}><summary>${title}</summary>${body}</details>`;
    function build() {
      const row = ([prop, lab, opt]) => { const id = 'edx-p-' + prop;
        const ctl = opt === 'c' ? `<span class="edx-c"><input type="text" id="${id}" data-p="${prop}" spellcheck="false"><input type="color" data-pc="${prop}" aria-label="${lab}: cor livre"><select data-pt="${prop}" aria-label="${lab}: cor do site"><option value="">cor do site…</option></select></span>`
          : Array.isArray(opt) ? `<select id="${id}" data-p="${prop}">${opt.map((o) => `<option value="${hx(o)}">${hx(o || '(padrão)')}</option>`).join('')}</select>`
          : RNG[prop] ? `<span class="edx-s"><input type="range" id="${id}-r" data-ps="${prop}" min="${RNG[prop][0]}" max="${RNG[prop][1]}" step="${RNG[prop][2]}" aria-label="${lab}: deslizar"><input type="text" id="${id}" data-p="${prop}" spellcheck="false" title="Número = px; ↑ ↓ mudam (Shift = 10); aceita em, %, auto, var(--token)"></span>`
          : `<input type="text" id="${id}" data-p="${prop}" spellcheck="false">`;
        return `<div class="edx-pr" data-row="${prop}"><label for="${id}" title="${prop}${RNG[prop] ? ' · arraste o rótulo para o lado para mudar o número' : ''}"${RNG[prop] ? ' class="is-scrub"' : ''}>${lab}</label>${ctl}</div>`; };
      pane.innerHTML = `<div class="edx-grip" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Tamanho do painel: setas mudam, duplo clique volta ao padrão" title="Arraste para mudar o tamanho do painel · duplo clique: padrão"></div>
        <header class="edx-top">
          <div class="edx-hd"><h2>Edição visual</h2><span class="edx-tools">
            <span class="edx-hist" role="group" aria-label="Histórico"><button type="button" data-x="undo" id="edx-undo" title="Desfazer (${keyHint('undo')})" aria-label="Desfazer">${IC.undo}</button><button type="button" data-x="redo" id="edx-redo" title="Refazer (${keyHint('redo')})" aria-label="Refazer">${IC.redo}</button></span>
            <button type="button" class="edx-g" data-x="x3" id="edx-3d-b" aria-pressed="false" title="Camadas em 3D (${keyHint('x3Open')})" aria-label="Camadas em 3D">${IC.x3}</button><button type="button" class="edx-g" data-x="dock" id="edx-dock"></button><button type="button" class="edx-g" data-x="close" title="Fechar" aria-label="Fechar">${IC.close}</button></span></div>
          <div class="edx-row edx-pri"><span class="edx-seg edx-ic" role="group" aria-label="Vale para">${SCS.map((s) => `<button type="button" data-x="sc" data-v="${s}" title="${SCN[s]} · ${s === 'b' ? 'Todas as larguras' : MQ[s]}" aria-label="${SCN[s]}">${IC['sc' + s.toUpperCase()]}</button>`).join('')}</span>
            <span class="edx-seg edx-ic" role="group" aria-label="Aplicar a"><button type="button" data-x="one" id="edx-one">${IC.apOne}<i></i></button><button type="button" data-x="all" id="edx-all">${IC.apAll}<i></i></button><button type="button" data-x="ask" id="edx-ask" title="Perguntar. Na primeira edição de cada seleção, pergunta: só este ou todos iguais" aria-label="Perguntar">${IC.apAsk}</button></span>
            <span class="edx-sel" role="group" aria-label="Seleção"><button type="button" class="edx-i" data-x="add" aria-pressed="false" title="+ Somar: toque para somar à seleção (mouse: Shift ou Ctrl + clique)" aria-label="+ Somar">${IC.selAdd}</button><button type="button" class="edx-i" data-x="same" title="Iguais: selecionar todos os iguais a este" aria-label="Iguais">${IC.selSame}</button><button type="button" class="edx-i" data-x="none" title="Limpar (${keyHint('deselect')})" aria-label="Limpar">${IC.selNone}</button></span></div>
          <div class="edx-path"><div class="edx-crumb" id="edx-crumb" aria-label="Caminho do elemento"></div><p class="edx-who" id="edx-who" aria-live="polite"></p><button type="button" class="edx-stale" id="edx-stale" data-x="stale" hidden title="Edições cujo elemento sumiu ou mudou: confirme em Alterações"></button></div>
          <p class="edx-aff" id="edx-aff" hidden></p>
        </header>
        <div class="edx-draft" id="edx-draft"${REV ? '' : ' hidden'}><span class="edx-draft-t"><span id="edx-draft-s"></span><small id="edx-draft-n"></small></span><button type="button" class="edx-b" id="edx-rv-t" data-x="rv" aria-expanded="false" aria-controls="edx-review">Revisar</button></div>
        <div class="edx-body" id="edx-review" hidden><div id="edx-rv-msg"></div><div id="edx-rv-out" hidden><p class="edx-note">Copie e entregue ao Claude Code:</p><textarea id="edx-rv-io" rows="8" readonly spellcheck="false" aria-label="Lista das mudanças"></textarea></div><div class="edx-rv-bar" id="edx-rv-bar" hidden><label class="edx-ck"><input type="checkbox" id="edx-rv-all" data-x="rvall"> Marcar todas</label><span class="edx-note" id="edx-rv-k"></span></div><p class="edx-note" id="edx-rv-empty" hidden>Nada a publicar. O rascunho é igual ao que os visitantes veem.</p><div id="edx-rv-list"></div></div>
        <div class="edx-body" id="edx-body">
        ${SEC('ly', `Camadas <button type="button" class="ly-tx" data-x="tx" aria-pressed="false">${IC.tx}Só textos <i id="edx-txt-c"></i></button><small id="edx-ly-n"></small>`, true, `<div class="edx-in" id="edx-lyt"><div class="edx-q">${IC.find}<input type="search" id="edx-q" placeholder="Buscar elemento ou texto  ( ${keyHint('search')} )" aria-label="Buscar nas camadas" spellcheck="false" autocomplete="off"><button type="button" class="edx-b" data-x="lycol" title="Recolher a árvore">Recolher</button></div>
        <div id="edx-texts" hidden>
          <div class="edx-txbar">
            <div class="edx-q">${IC.find}<input type="search" id="edx-txq" placeholder="Buscar texto, chave ou elemento" aria-label="Buscar nos textos" spellcheck="false" autocomplete="off"><button type="button" class="edx-b" data-x="txcol" title="Recolher a árvore">Recolher</button></div>
            <div class="edx-row edx-txo"><button type="button" class="edx-b" data-x="txtypes" id="edx-txtypes" aria-expanded="false" title="Tipos de texto mostrados"></button><span id="edx-txlr" hidden><button type="button" class="edx-b" data-x="txm" id="edx-txm"></button><span class="edx-seg" role="group" aria-label="Idioma da lista" id="edx-txls"></span><span class="edx-note" id="edx-txpg"></span></span></div>
            <div class="edx-txf" id="edx-txf" role="group" aria-label="Tipos" hidden>${TXK.map(([k, , name]) => `<button type="button" data-x="txf" data-v="${k}">${name} <i></i></button>`).join('')}</div>
            <p class="edx-txleg" title="${A.text ? `site: tabela do host, muda em todos os usos${REV ? ': rascunho, Ctrl+Z e Revisar' : ''} · ` : ''}livre: só este elemento: ${REV ? 'rascunho e Ctrl+Z' : 'Ctrl+Z desfaz'}">${A.text ? '<span class="edx-txs is-site">site</span> tabela do host · ' : ''}<span class="edx-txs">livre</span> só este elemento</p>
            <p class="edx-note" id="edx-txpv" hidden>Prévia na página indisponível neste host.</p>
          </div>
          <div class="edx-txg" id="edx-txg" hidden></div>
          <div class="edx-txl" id="edx-txl" tabindex="-1" hidden role="tree" aria-label="Textos da página por etapa"></div>
        </div>
          <div class="edx-tree" id="edx-tree" tabindex="-1" role="tree" aria-label="Camadas da página por etapa"></div></div>
        <div class="edx-vgrip" role="separator" tabindex="0" aria-orientation="horizontal" aria-valuemin="90" aria-label="Altura da lista: setas mudam, duplo clique volta ao padrão" title="Arraste para mudar a altura da lista · duplo clique: padrão"></div>`)}
        <div id="edx-el" hidden>
        ${SEC('el', 'Elemento <small id="edx-el-n"></small>', true, `<div class="edx-in">
          <div class="edx-ed" id="edx-ed-w" hidden><div class="edx-chips" id="edx-ed" aria-label="Propriedades editadas neste elemento"></div></div>
          <div class="edx-row"><button type="button" class="edx-b" data-x="synew" title="Guarda o visual deste elemento como um estilo com nome, para aplicar em outros">+ Estilo deste</button><button type="button" class="edx-b" data-x="clr">Limpar edições</button><button type="button" class="edx-b" data-x="del" id="edx-del" title="${keyHint('remove')}">Remover</button></div>
          <div class="edx-cf" id="edx-cf" role="alertdialog" aria-labelledby="edx-cf-t" hidden><p id="edx-cf-t"></p><div class="edx-row"><button type="button" class="edx-b edx-b--d" data-x="delyes" id="edx-cf-ok">Confirmar</button><button type="button" class="edx-b" data-x="delno">Cancelar</button></div></div>
          ${SUB('tx', 'Texto', true, `<div class="edx-f" id="edx-tx">
            <label for="edx-t0" id="edx-t0-l">Texto</label><textarea id="edx-t0" data-tx="0" rows="2"></textarea>
            <div class="edx-row edx-mk" id="edx-mk0-r" hidden><button type="button" class="edx-b" data-x="mark" data-v="0">Destacar trecho</button></div>
            <label for="edx-t1" id="edx-t1-l">Par</label><textarea id="edx-t1" data-tx="1" rows="2"></textarea>
            <div class="edx-row edx-mk" id="edx-mk1-r" hidden><button type="button" class="edx-b" data-x="mark" data-v="1">Destacar trecho</button></div>
            <label for="edx-ta-aria-label">Nome acessível (aria-label)</label><input type="text" id="edx-ta-aria-label" data-ta="aria-label">
            <label for="edx-ta-title">Dica (title)</label><input type="text" id="edx-ta-title" data-ta="title">
            <label for="edx-ta-alt">Texto alternativo (alt)</label><input type="text" id="edx-ta-alt" data-ta="alt">
            <label for="edx-ta-placeholder">Texto de exemplo (placeholder)</label><input type="text" id="edx-ta-placeholder" data-ta="placeholder">
            <p class="edx-note" id="edx-tx-n"></p></div>`)}
          ${SUB('bm', 'Caixa', true, `<div class="edx-f">${bmHtml()}
            <div class="bm-st" role="group" aria-label="Ajustar o valor escolhido"><span id="edx-bm-k"></span><button type="button" class="edx-b" data-x="bm" data-d="-10">−10</button><button type="button" class="edx-b" data-x="bm" data-d="-1">−1</button><input type="text" id="edx-bm-n" inputmode="decimal" spellcheck="false" aria-labelledby="edx-bm-k"><button type="button" class="edx-b" data-x="bm" data-d="1">+1</button><button type="button" class="edx-b" data-x="bm" data-d="10">+10</button></div>
            <p class="edx-note">Valores atuais em px (sublinhado = editado). Clique num número e ajuste com −/+, arraste o número, ou use ↑ ↓ (Shift = 10).</p><p class="edx-who" id="edx-rz-i"></p></div>`)}
          ${SUB('pr', 'Propriedades <small id="edx-pr-n"></small>', true, `<div class="edx-f">
            <div class="edx-row"><span class="edx-seg" role="group" aria-label="Mostrar"><button type="button" data-x="pf" data-v="def" id="edx-pf-d" title="Só o que este elemento tem definido: pelo CSS do site ou editado aqui">Definidas</button><button type="button" data-x="pf" data-v="all">Todas</button></span><span class="edx-note"><i class="edx-dot"></i> editada aqui</span></div>
            <div id="edx-props">${PG.map(([g, ps], i) => SUB('pg' + i, `${g} <small></small>`, i < 4, `${g === 'Espaçamento' ? '<div class="edx-row"><label class="edx-ck"><input type="checkbox" id="edx-lk-margin"> margens iguais</label><label class="edx-ck"><input type="checkbox" id="edx-lk-padding"> paddings iguais</label></div>' : ''}<div class="edx-grid">${ps.map(row).join('')}</div>`, 'pg')).join('')}</div>
            <p class="edx-note" id="edx-def-n"></p></div>`)}
          ${SUB('po', 'Posição e ordem', false, `<div class="edx-f">
            <div class="edx-row"><span>Alinhar ao 1º</span><button type="button" class="edx-b" data-x="al" data-v="h0">←</button><button type="button" class="edx-b" data-x="al" data-v="h1">↔</button><button type="button" class="edx-b" data-x="al" data-v="h2">→</button><button type="button" class="edx-b" data-x="al" data-v="v0">↑</button><button type="button" class="edx-b" data-x="al" data-v="v1">↕</button><button type="button" class="edx-b" data-x="al" data-v="v2">↓</button></div>
            <div class="edx-row"><span>Espaçar igual</span><button type="button" class="edx-b" data-x="dh">Na horizontal</button><button type="button" class="edx-b" data-x="dv">Na vertical</button></div>
            <div class="edx-row"><button type="button" class="edx-b" data-x="home">Voltar ao lugar</button><label class="edx-ck"><input type="checkbox" id="edx-snap"> ímã nas bordas</label></div>
            <div class="edx-row" role="group" aria-label="Ordem entre os vizinhos"><button type="button" class="edx-b" data-x="ord" data-v="home" title="${keyHint('orderHome')}">Início</button><button type="button" class="edx-b" data-x="ord" data-v="up" title="${keyHint('orderUp')}">Antes</button><button type="button" class="edx-b" data-x="ord" data-v="down" title="${keyHint('orderDown')}">Depois</button><button type="button" class="edx-b" data-x="ord" data-v="end" title="${keyHint('orderEnd')}">Fim</button><button type="button" class="edx-b" data-x="ordreset">Ordem original</button></div>
            <p class="edx-who" id="edx-ord-i"></p>
            <p class="edx-note">Setas movem 1 px (Shift = 10) como deslocamento; a alça quadrada arrasta (Alt solta o ímã). Ordem: CSS order entre vizinhos do mesmo bloco, só visual.</p></div>`)}
          ${SUB('st', 'Estrutura: blocos, grade e itens', true, `<div class="edx-f">
            <div class="edx-row"><button type="button" class="edx-b" data-x="stsel" title="Seleciona o bloco de dentro da etapa: as alças mudam largura e altura">Selecionar a seção</button></div>
            <p class="edx-who" id="edx-gr-i"></p>
            <div class="edx-row" role="group" aria-label="Colunas"><span>Colunas</span><button type="button" class="edx-b" data-x="trk" data-v="c-1">− coluna</button><button type="button" class="edx-b" data-x="trk" data-v="c1">+ coluna</button><button type="button" class="edx-b" data-x="coleq">Iguais</button></div>
            <div class="edx-row" role="group" aria-label="Linhas"><span>Linhas</span><button type="button" class="edx-b" data-x="trk" data-v="r-1">− linha</button><button type="button" class="edx-b" data-x="trk" data-v="r1">+ linha</button></div>
            <div class="edx-row" role="group" aria-label="Item"><span>Item</span><button type="button" class="edx-b" data-x="dup" title="${keyHint('dup')}">Duplicar</button><button type="button" class="edx-b" data-x="del" title="${keyHint('remove')}">Remover</button></div>
            <div class="edx-row" role="group" aria-label="Copiar, recortar e colar"><button type="button" class="edx-b" data-x="copy" title="${keyHint('copy')}">Copiar</button><button type="button" class="edx-b" data-x="cut" title="${keyHint('cut')}">Recortar</button><button type="button" class="edx-b" data-x="pin" title="${keyHint('paste')}: dentro do selecionado se ele for um bloco, senão logo depois">Colar</button><button type="button" class="edx-b" data-x="paf">Colar depois</button><button type="button" class="edx-b" data-x="mvhome">Voltar ao bloco de origem</button></div>
            <p class="edx-who" id="edx-mv-i"></p>
            <p class="edx-note">Na página: + entre os itens cria um item (cópia), − e ⠿ aparecem no item sob o mouse (remover, arrastar); em grades, + e − no topo de cada coluna e + linha embaixo; em tabelas, + e − por coluna e por linha. Mudar de bloco: arraste o selecionado (ou a alça rosa ⠿) e solte dentro de outro bloco; para outra etapa, gire a roda ou use PageUp/PageDown durante o arraste. Esc cancela. Divisórias de coluna (barras ciano): arraste para dividir a largura (ímã em ½, ⅓, ¼; Alt solta).</p></div>`)}
        </div>`)}
        </div>
        ${SEC('sty', 'Estilos <small id="edx-sy-n"></small>', true, `<div class="edx-in"><div class="edx-row"><button type="button" class="edx-b" data-x="synew" title="Guarda o visual do selecionado como um estilo com nome">+ Novo estilo do selecionado</button></div><div id="edx-sy"></div>
          <p class="edx-note">Um estilo guarda tipo, cores e caixa com um nome; aplicado a vários, mudar o estilo muda todos. As edições de "Todos iguais" e dos modelos de texto também aparecem aqui, para editar direto. Valores do escopo de "Vale para".</p></div>`)}
        ${SEC('md', 'Modelos de texto', false, `<div class="edx-f"><p class="edx-note" id="edx-md-n"></p><ul id="edx-ml"></ul></div>`)}
        ${SEC('ch', 'Alterações <small id="edx-ch-n"></small>', true, `<div class="edx-in"><ul id="edx-ch"></ul><div class="edx-row"><button type="button" class="edx-b" data-x="undel">Restaurar removidos</button></div></div>`)}
        ${SEC('io', 'Arquivo', false, `<div class="edx-f">
          <div class="edx-row"><button type="button" class="edx-b" data-x="exp">Exportar</button><button type="button" class="edx-b" data-x="imp">Importar do texto</button><button type="button" class="edx-b" data-x="rst" id="edx-rst">Apagar todas</button></div>
          <textarea id="edx-io" rows="5" spellcheck="false" aria-label="JSON das edições visuais"></textarea>
          <p class="edx-note">Exportar: o CSS pronto para colar, a lista de mudanças e o estado. Importar: cole um JSON exportado aqui e substitua as edições (Ctrl+Z desfaz).</p></div>`)}
        ${SEC('kb', 'Atalhos', false, `<div class="edx-f"><p class="edx-note">Clique num elemento; Shift ou Ctrl + clique soma. ${keyHint('child')} = primeiro filho, ${keyHint('parent')} = pai, ${keyHint('next')} / ${keyHint('prev')} = vizinho, ${keyHint('search')} = buscar nas camadas, ${keyHint('x3Open')} = camadas em 3D. ${keyHint('deselect')} limpa, ${keyHint('remove')} remove (pede confirmação), ${keyHint('undo')} / ${keyHint('redo')} desfazem e refazem, Alt + setas trocam a ordem, setas deslocam (Shift = 10), ${keyHint('dup')} duplica, ${keyHint('copy')} / ${keyHint('cut')} / ${keyHint('paste')} copiam, recortam e colam (a cópia segue o layout de onde entra). Botão direito lista as camadas sob o cursor (L0 a Ln: clique seleciona qualquer uma; ↑ ↓ Enter, → abre as ações: posição, modelo de texto, isolar no 3D); Shift + botão direito abre posição e alinhamento do selecionado. Perguntar: na primeira edição de cada seleção, escolha só este ou todos iguais. Nos campos de número, ↑ ↓ mudam o valor; arrastar o rótulo para o lado também. Valor sem unidade vira px; vazio volta ao original. A roda do mouse sobre a página continua trocando de etapa; sobre o painel, rola o painel. Tudo é salvo sozinho.</p></div>`)}
        </div>
        <div class="edx-acts" id="edx-rv-acts" hidden>
          <div class="edx-cf" id="edx-rv-cf" role="alertdialog" aria-labelledby="edx-rv-cf-t" hidden><p id="edx-rv-cf-t"></p><p id="edx-rv-cf-d"></p><div class="edx-row"><button type="button" class="edx-b" data-x="rvno" id="edx-rv-cf-no">Cancelar</button><button type="button" class="edx-b" data-x="rvyes" id="edx-rv-cf-ok"></button></div></div>
          <p class="edx-note" id="edx-rv-why" role="status" hidden></p>
          <div class="edx-rv-go"><button type="button" class="edx-b edx-b--go" data-x="rvpub" id="edx-rv-pub">Aprovar e publicar</button><button type="button" class="edx-b${XO ? ' edx-b--go' : ''}" data-x="rvexp" id="edx-rv-exp"></button></div><button type="button" class="edx-b" data-x="rvtx" id="edx-rv-tx">Exportar textos</button><button type="button" class="edx-b edx-b--no" data-x="rvdrop" id="edx-rv-drop">Descartar rascunho</button>
        </div>
        <footer class="edx-foot"><p id="edx-st" role="status" aria-live="polite"></p></footer>`;
      pane.addEventListener('change', onField);
      pane.addEventListener('input', (e) => { const t = e.target;
        if (t.id === 'edx-q') { LT.q = t.value.trim(); ltFill(els(refF())[0]); return; }
        if (t.id === 'edx-txq') { TAB.q = t.value.trim(); $('#edx-tree').scrollTop = 0; tabDraw(); return; }
        if (t.dataset.ps) { setProp(t.dataset.ps, t.value, true); const i = $('#edx-p-' + t.dataset.ps); if (i) i.value = UNITLESS.includes(t.dataset.ps) ? t.value : t.value + 'px'; return; }
        if (t.dataset.tx && String(e.inputType).startsWith('history') && txStray(t)) return;
        if (t.type === 'color' || t.dataset.tx || t.dataset.ta) { TAB.keyed = true; onField(e); TAB.keyed = false; if (t.dataset.tx) mkSync(); } });
      pane.addEventListener('mousedown', (e) => { if (e.target.closest('[data-x="mark"], [data-x="txmk"]')) e.preventDefault(); });   // the field keeps focus and selection
      D.addEventListener('selectionchange', () => { const a = D.activeElement; if (!on || !a) return; if (a.id === 'edx-t0' || a.id === 'edx-t1') mkSync(); else if (TAB.ed && TAB.ed.box.contains(a)) txMarkSync(); });
      pane.addEventListener('click', onBtn);
      pane.addEventListener('keydown', onKey);
      pane.addEventListener('toggle', (e) => { const d = e.target; if (d.dataset && d.dataset.sec) { const id = d.dataset.sec, was = UI.sec[id]; UI.sec[id] = d.open; uiSave(); if (d.open && /^(ly|sty|ch|md)$/.test(id)) { LT.sig = sySig = chSig = ''; fill(); } if (id === 'ly') { const jump = LT.jump; LT.jump = false; if (d.open && was === false) { tabRefresh(); tabCount(); lySee(jump); } } } else if (d.classList && d.classList.contains('sy')) { const x = SYL[+d.dataset.i]; if (x) { const k = x.t === 's' ? 's:' + x.id : `p:${x.sc}:${x.k}`; if (d.open) SYO.add(k); else SYO.delete(k); } } }, true);
      pane.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });   // the panel scrolls itself: the page's stage wheel stays out
      scrubInit(); gripInit($('.edx-grip', pane)); ltInit($('#edx-tree')); tabInit($('#edx-txl')); lhInit($('.edx-vgrip', pane));
      bmInit($('#edx-bm'));
      $('#edx-snap').checked = snapOn;
    }
    let scrub = null, scrubT = 0;
    function scrubInit() {   // a number's label dragged sideways changes the number (Shift = 10×), one undo step
      pane.addEventListener('pointerdown', (e) => { const l = e.target.closest('.edx-pr > label.is-scrub'); if (!l || e.button || !sel.length) return; const p = l.parentElement.dataset.row, el = els(refF())[0]; if (!el) return; scrub = { p, l, x: e.clientX, v: numOf(p, bagOf(el)[p], cs(F, el)), st: RNG[p][2], moved: false, id: e.pointerId }; });
      pane.addEventListener('pointermove', (e) => { if (!scrub) return; const dx = e.clientX - scrub.x; if (!scrub.moved) { if (Math.abs(dx) < 4) return; scrub.moved = true; try { scrub.l.setPointerCapture(scrub.id); } catch (er) { /* synthetic */ } pane.classList.add('is-scrub'); }
        const st = scrub.st * (e.shiftKey ? 10 : 1), v = Math.round((scrub.v + Math.round(dx / 2) * st) / scrub.st) * scrub.st, s = String(+v.toFixed(3)); setProp(scrub.p, s, true); const i = $('#edx-p-' + scrub.p); if (i) i.value = UNITLESS.includes(scrub.p) ? s : s + 'px'; });
      const end = () => { if (!scrub) return; const c = scrub; scrub = null; pane.classList.remove('is-scrub'); if (c.moved) { scrubT = Date.now(); commit(); fill(); status(`${PNM[c.p] || c.p}: ${($('#edx-p-' + c.p) || {}).value || ''}. Ctrl+Z desfaz.`); } };
      pane.addEventListener('pointerup', end); pane.addEventListener('pointercancel', end);
      pane.addEventListener('click', (e) => { if (Date.now() - scrubT < 400 && e.target.closest('label.is-scrub')) e.preventDefault(); }, true);   // the label's click after a drag: the field keeps out, Ctrl+Z stays the editor's
    }
    function gripInit(gp) {   // the panel's inner edge: its width (a sheet on phones: its height); remembered
      let rs = null;
      gp.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); rs = { x: e.clientX, y: e.clientY, w: UI.w, h: pane.offsetHeight, sh: sheetUI(), id: e.pointerId }; try { gp.setPointerCapture(e.pointerId); } catch (er) { /* synthetic */ } H.classList.add('edx-rs'); });
      gp.addEventListener('pointermove', (e) => { if (!rs) return; if (rs.sh) UI.h = Math.max(160, Math.min(innerHeight * .9, rs.h - (e.clientY - rs.y))); else UI.w = Math.max(280, Math.min(Math.max(320, Math.min(760, innerWidth - 360)), rs.w + (UI.side === 'r' ? rs.x - e.clientX : e.clientX - rs.x))); uiApply(); placeAll(); });
      const end = () => { if (!rs) return; rs = null; H.classList.remove('edx-rs'); uiSave(); layout(); };
      gp.addEventListener('pointerup', end); gp.addEventListener('pointercancel', end);
      gp.addEventListener('dblclick', () => { UI.w = 340; UI.h = 0; uiApply(); uiSave(); layout(); });
      gp.addEventListener('keydown', (e) => { const d = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: 1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const s = e.shiftKey ? 64 : 16; if (sheetUI()) UI.h = Math.max(160, Math.min(innerHeight * .9, (UI.h || pane.offsetHeight) + d * s)); else UI.w = Math.max(280, Math.min(760, UI.w + (UI.side === 'r' ? d : -d) * s)); uiApply(); uiSave(); layout(); });
    }
    function lhShow() {   // both lists' height, 0 = the CSS default; a windowed text list redraws for it
      if (UI.lh) pane.style.setProperty('--edx-lh', UI.lh + 'px'); else pane.style.removeProperty('--edx-lh');
      const seen = Math.max(90, Math.min(UI.lh || Math.min(innerHeight * .38, 340), innerHeight * .8));   // as the CSS holds it; the panel is still hidden on build
      $('.edx-vgrip', pane).setAttribute('aria-valuenow', String(Math.round(seen)));
      if (tabOn() && TAB.rows.length > TAB_WIN) tabPaint();
    }
    function lhSet(px) {   // the height the owner chose: a short window never shrinks the saved one
      const v = px && Math.round(Math.max(90, px));
      if (v !== UI.lh) { UI.lh = v; lhShow(); }
    }
    function lhInit(gp) {   // the grip under the lists: drag, ↑ ↓, double click = default; remembered
      let rs = null;
      const cur = () => $('#edx-tree').offsetHeight;   // on screen: the CSS may hold it below UI.lh
      const cap = (px) => Math.min(innerHeight * .8, px);
      gp.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); rs = { y: e.clientY, h: cur() }; gp.classList.add('is-dr'); try { gp.setPointerCapture(e.pointerId); } catch (er) { /* synthetic */ } });
      gp.addEventListener('pointermove', (e) => { if (rs) lhSet(cap(rs.h + e.clientY - rs.y)); });
      const end = () => { if (!rs) return; rs = null; gp.classList.remove('is-dr'); uiSave(); };
      gp.addEventListener('pointerup', end); gp.addEventListener('pointercancel', end);
      gp.addEventListener('dblclick', () => { lhSet(0); uiSave(); });
      gp.addEventListener('keydown', (e) => { const d = { ArrowUp: -10, ArrowDown: 10 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); lhSet(cap(cur() + d)); uiSave(); });
      lhShow();
    }
    function uiApply() {
      H.style.setProperty('--edx-w', Math.round(UI.w) + 'px');
      if (UI.h) H.style.setProperty('--edx-h', Math.round(UI.h) + 'px'); else H.style.removeProperty('--edx-h');
      H.classList.toggle('edx-left', on && UI.side === 'l');
      const d = $('#edx-dock'); if (d) { const l = UI.side === 'l'; d.innerHTML = l ? IC.dockR : IC.dockL; d.title = l ? 'Passar o painel para a direita' : 'Passar o painel para a esquerda'; d.setAttribute('aria-label', d.title); }
      const g = $('.edx-grip', pane); if (g) g.setAttribute('aria-valuenow', String(Math.round(UI.w)));
    }
    function layout() { placeAll(); fitCrumb(); if (X3.on) x3Build(); if (A.onLayout) A.onLayout(); }
    function fitCrumb() {   // one line: levels are cut from the start, behind a leading "…"; the last one always stays
      const c = $('#edx-crumb'); if (!c) return;
      const cut = $('.edx-cut', c); if (cut) cut.remove();
      const b = $$('button', c); [...c.children].forEach((n) => { n.hidden = false; });
      for (let i = 0; i < b.length - 1 && c.scrollWidth > c.clientWidth; i++) {
        if (!i) c.insertAdjacentHTML('afterbegin', '<span class="edx-cut" title="O caminho continua para cima">…<span aria-hidden="true">›</span></span>');
        b[i].hidden = true; b[i].nextElementSibling.hidden = true;
      }
    }
    let TXB = [];
    const TXH = [];   // per text field: the element and language it shows (k) and the values it has held for them (v)
    function txStray(t) {   // the browser's undo outlives a refill of the field and would splice an old text into the new one: a step to a value never held here is dropped
      const i = +t.dataset.tx, b = TXB[i]; if (!b || TXH[i].v.has(t.value)) return false;
      t.value = b.bind ? txVal(b.bind, b.lang) : textOf(b.el); return true;
    }
    function onField(e) {
      const t = e.target;
      if (t.closest('#edx-sy')) { syField(t); return; }
      if (t.dataset.tx) { const b = TXB[+t.dataset.tx]; if (!b) return; TXH[+t.dataset.tx].v.add(t.value); if (!b.bind) setTxt(b.el, 't', b.lines ? t.value : t.value.replace(/\s*\n\s*/g, ' ')); else if (REV) setSite(b.bind, b.lang, t.value); else A.text.set(b.bind, t.value, b.lang); }
      else if (t.dataset.ta) { const el = els(refF())[0]; if (el) setTxt(el, t.dataset.ta, t.value); }
      else if (t.dataset.ps) setProp(t.dataset.ps, t.value);
      else if (t.dataset.p) setProp(t.dataset.p, t.value);
      else if (t.id === 'edx-bm-n') { if (t.value.trim()) setProp(bmK, t.value); }
      else if (t.dataset.pc) { setProp(t.dataset.pc, t.value); const i = $('#edx-p-' + t.dataset.pc); if (i) i.value = t.value; }
      else if (t.dataset.pt) { if (t.value) setProp(t.dataset.pt, t.value); t.value = ''; }
      else if (t.id === 'edx-snap') { snapOn = t.checked; try { localStorage.setItem(UK + '.snap', snapOn ? '1' : '0'); } catch (er) { /* ignore */ } }
    }
    function onKey(e) {   // in the panel: ↑ ↓ step a number field (Shift = 10) at once; the search's own keys
      const t = e.target;
      if (t.id === 'edx-txq') {
        if (e.key === 'Enter') { e.preventDefault(); const r = $(TAB.q ? `#edx-tree .lt-r[data-tn="${LT.tfirst}"]` : '#edx-tree .lt-r[data-tn]'); if (r) r.click(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); const r = $('#edx-tree .lt-r'); if (r) r.focus(); }
        else if (e.key === 'Escape' && t.value) { e.preventDefault(); e.stopPropagation(); t.value = ''; TAB.q = ''; tabDraw(); }
        return;
      }
      if (t.id === 'edx-q') {
        if (e.key === 'Enter') { e.preventDefault(); const r = $(LT.q ? `#edx-tree .lt-r[data-n="${LT.rows.indexOf(LT.first)}"]` : '#edx-tree .lt-r:not([data-lt])'); if (r) r.click(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); const r = $('#edx-tree .lt-r'); if (r) r.focus(); }
        else if (e.key === 'Escape' && t.value) { e.preventDefault(); e.stopPropagation(); t.value = ''; LT.q = ''; ltFill(els(refF())[0]); }
        return;
      }
      if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || !(t.dataset.p || t.dataset.syP || t.id === 'edx-bm-n') || t.tagName !== 'INPUT') return;
      const p = t.dataset.p || t.dataset.syP || bmK, raw = t.value.trim() || t.placeholder || '', m = /^(-?\d*\.?\d+)([a-z%]*)$/i.exec(raw); if (!m) return;
      e.preventDefault(); e.stopPropagation();
      const st = (RNG[p] ? RNG[p][2] : 1) * (e.shiftKey ? 10 : 1), n = +(parseFloat(m[1]) + (e.key === 'ArrowUp' ? st : -st)).toFixed(3);
      t.value = n + (m[2] || (UNITLESS.includes(p) ? '' : 'px'));
      if (t.dataset.syP) syField(t); else if (t.id === 'edx-bm-n') setProp(bmK, t.value); else setProp(p, t.value);
      t.focus();
    }
    let rstSure = 0;
    function onBtn(e) {
      const b = e.target.closest('[data-x]'); if (!b || b.disabled) return; const x = b.dataset.x, v = b.dataset.v;
      if (b.closest('#edx-sy') && /^sy/.test(x)) { syClick(b); return; }
      if (x === 'close') toggle(false);
      else if (x === 'add') { addMode = !addMode; b.setAttribute('aria-pressed', String(addMode)); }
      else if (x === 'same') sameAs(); else if (x === 'none') select(null);
      else if (x === 'sc') { scope = v; fill(); placeAll(); }
      else if (x === 'one' || x === 'all' || x === 'ask') { many = x; ask = null; askDrop(); fill(); placeAll(); }
      else if (x === 'pf') { UI.pf = v; uiSave(); fill(); propsOpen(); }
      else if (x === 'dock') { UI.side = UI.side === 'l' ? 'r' : 'l'; uiApply(); uiSave(); layout(); status(`Painel à ${UI.side === 'l' ? 'esquerda' : 'direita'}.`); }
      else if (x === 'x3') x3Open();
      else if (x === 'lycol' || x === 'txcol') { LT.open.clear(); LT.auto.clear(); LT.v++; LT.out = false; ltFill(null); }
      else if (x === 'bm') bmStep(bmK, Number(b.dataset.d));
      else if (x === 'mark') mkClick(+v);
      else if (x === 'undo') undo(); else if (x === 'redo') redo(); else if (x === 'del') askDel();
      else if (x === 'delyes') { cancelDel(false); del(); } else if (x === 'delno') cancelDel(true);
      else if (x === 'clr') clearSel();
      else if (x === 'synew') styNew();
      else if (x === 'undel') { SCS.forEach((s) => { E.del[s] = {}; }); applyAll(); commit(); status('Removidos restaurados.'); }
      else if (x === 'al') align(v[0], +v[1]); else if (x === 'dh' || x === 'dv') distribute(x[1]); else if (x === 'home') home();
      else if (x === 'ord') moveTo(v); else if (x === 'ordreset') ordReset();
      else if (x === 'trk') trk(v[0], +v.slice(1)); else if (x === 'coleq') colEq();
      else if (x === 'dup') dupEls(els(refF())); else if (x === 'cut') cut(); else if (x === 'copy') copy(); else if (x === 'pin') paste(null); else if (x === 'paf') paste(false); else if (x === 'mvhome') mvHome();
      else if (x === 'stsel') { const el = els(refF())[0], st = stList()[stCur()], s = (el && PN.inner && el.closest(PN.inner)) || (st && (PN.inner ? st.querySelector(PN.inner) : st)); if (s) { select(s, false); status('Seção selecionada: as alças da direita e de baixo mudam largura e altura (ímã nas bordas, Alt solta).'); } }
      else if (x === 'crumb') { let a = els(refF())[0]; for (let n = +b.dataset.n; n > 0 && a; n--) a = a.parentElement; if (a && a !== D.body) select(a, false); }
      else if (x === 'edgo') { const p = b.dataset.p, r = $(`#edx [data-row="${p}"]`); if (r) { ['el', 'pr'].forEach((s) => { const d = $(`#edx [data-sec="${s}"]`); if (d) d.open = true; }); const g2 = r.closest('details'); if (g2) g2.open = true; const i = $('#edx-p-' + p); if (i) { i.focus(); i.select && i.select(); } } }
      else if (x === 'edrm') { setProp(b.dataset.p, ''); status(`${PNM[b.dataset.p] || b.dataset.p}: de volta ao original (${SCN[scope]}).`); }
      else if (x === 'syun') { styApply(b.dataset.id); }
      else if (x === 'edsy') { SYO.add('s:' + b.dataset.id); sySig = ''; const s = $('#edx [data-sec="sty"]'); if (s) s.open = true; styFill(); const d = $(`#edx-sy [data-sy-n][data-id="${b.dataset.id}"]`); if (d) { d.scrollIntoView({ block: 'center' }); d.focus(); } }
      else if (x === 'chsel') goTo(CH[+b.dataset.i]);
      else if (x === 'rv') rvShow(!rvOn);
      else if (x === 'tx') { e.preventDefault(); txToggle(); }   // inside the summary: the section stays as it is
      else if (x === 'txtypes') { TAB.types = !TAB.types; tabDraw(); }
      else if (x === 'txf') tabKind(v);
      else if (x === 'txall') tabKinds(new Set(TXK.map(([k]) => k)));
      else if (x === 'txhid') tabKinds(new Set([...TAB.on, 'attr']));
      else if (x === 'txl') { TAB.lang = v; tabDraw(); }
      else if (x === 'txm') { TAB.miss = !TAB.miss; if (TAB.miss) TAB.lang = tabLangs().other; tabDraw(); }
      else if (x === 'txok') txOk(); else if (x === 'txno') txClose(); else if (x === 'txsee') txSee(); else if (x === 'txmk') txMark(+v);
      else if (x === 'txsel') goTo(TAB.stale[+b.dataset.i]);
      else if (x === 'txkeep') staleKeep(TAB.stale[+b.dataset.i]);
      else if (x === 'rvsel') goTo(rvAt(b));
      else if (x === 'rvkeep') staleKeep(rvAt(b));
      else if (x === 'rvback') rvBack(b);
      else if (x === 'rvmark' || x === 'rvall') rvMark(b);
      else if (x === 'rvpub') rvApprove(); else if (x === 'rvover') rvApprove({ over: true });
      else if (x === 'rvexp' || x === 'rvexpsent') rvExport(x === 'rvexpsent');
      else if (x === 'rvtx') rvShowOut(textsFile(null, true).file);
      else if (x === 'rvdrop') rvAsk({ drop: true }); else if (x === 'rvyes') rvYes(); else if (x === 'rvno') rvNo();
      else if (x === 'rvsee') rvSee(); else if (x === 'rvreload') rvReload(); else if (x === 'rvretry') rvRetry();
      else if (x === 'rvgonedrop' || x === 'rvgonekeep') rvChoose(x === 'rvgonedrop');
      else if (x === 'chdel' || x === 'chdrop') unChange(CH[+b.dataset.i]);
      else if (x === 'chkeep') staleKeep(CH[+b.dataset.i]);
      else if (x === 'stale') { if (rvOn) rvShow(false); const d = $('#edx [data-sec="ch"]'); d.open = true; chSig = ''; fill(); const r = $('#edx-ch .is-stale'); if (r) r.scrollIntoView({ block: 'center' }); }
      else if (x === 'affsel' || x === 'afffl') { const el = els(refF())[0], ul = el ? patEls(patKey(el)) : []; if (x === 'afffl') flash(ul); else { sel = [...new Set(ul.map(keyOf).filter(Boolean))]; fill(); placeAll(); status(`${sel.length} selecionados.`); } }
      else if (x === 'md') pickModel(+b.dataset.i);
      else if (x === 'exp') { const t = $('#edx-io'); t.value = JSON.stringify({ format: 'bm-site-edits/1', exportedAt: new Date().toISOString(), media: { b: 'all widths', d: MQ.d, m: MQ.m }, css: cssFor(E), changes: summary(E), state: E }, null, 2); t.select(); status('Exportado: copie o texto.'); }
      else if (x === 'imp') { let o; try { o = JSON.parse($('#edx-io').value); } catch (er) { status('Texto inválido: cole o JSON exportado.'); return; } const s = o && o.format === 've-changes/1' ? null : o && o.state ? o.state : o && o.els ? o : null; if (!s) { status('Nada para importar.'); return; } R.restoreAllTxt(); setE(VE.norm(s)); legacy(); applyAll(); commit(); status('Importado.'); }
      else if (x === 'rst') {
        if (Date.now() - rstSure > 4000) { rstSure = Date.now(); b.textContent = 'Clique de novo para apagar'; setTimeout(() => { b.textContent = 'Apagar todas'; }, 4000); return; }
        rstSure = 0; b.textContent = 'Apagar todas'; R.restoreAllTxt(); setE(VE.newState()); applyAll(); commit(); status('Edições visuais apagadas. Ctrl+Z desfaz.');
      }
    }
    let CH = [];
    function unChange(c) {
      if (!c) return;
      if (c.kind === 'text') { const a = c.prop === 'text' ? 't' : c.prop, o = E.txt[c.sel]; if (o) { R.restoreTxt(c.sel); delete o[a]; if (!Object.keys(o).length) delete E.txt[c.sel]; } }
      else if (c.kind === 'hide') delete E.del[c.scope][c.sel];
      else if (c.kind === 'order') delete E.ord[c.scope][c.sel];
      else if (c.kind === 'move') delete E.mov[c.scope][c.sel];
      else if (c.kind === 'copy') unDup(c.scope, c.sel);
      else if (c.kind === 'style') { const u = (E.use[c.sel] || []).filter((id) => id !== c.id); if (u.length) E.use[c.sel] = u; else delete E.use[c.sel]; }
      else if (c.kind === 'style-def') { const s = E.sty[c.sel]; if (s) delete s[c.scope][c.prop]; }
      else if (c.kind === 'site-text') txCut(c.id, c.lang);
      else { const bag = (c.kind === 'css' ? E.els : E.pat)[c.scope], o = bag[c.sel]; if (o) { delete o[c.prop]; if (!Object.keys(o).length) delete bag[c.sel]; } }
      applyAll(); commit(); status('Alteração desfeita.');
    }
    const CHK_LBL = { css: '', 'css-todos-iguais': 'todos iguais · ' };
    const rowId = (c) => JSON.stringify([c.kind, c.scope, c.sel, c.prop, c.id || '']);   // a summary row and a diff row of the same entry share it
    function whatOf(c) {   // what a row says it does; shared by the changes list and the review
      const k = c.kind;
      if (k === 'rule-order') return 'A ordem das regras mudou';
      if (k === 'ref') return 'referência atualizada';
      if (k === 'style-name') return c.op === 'change' ? `nome: ${hx(c.from)} → ${hx(c.to)}` : `estilo <code>${hx(c.to || c.from)}</code>`;
      if (k === 'move-home') return `mudou de bloco → ${hx(String(c.from).slice(0, 70))}`;
      if (c.op === 'remove') return k === 'hide' ? 'deixa de estar removido; volta a aparecer' : 'volta ao original';
      return k === 'hide' ? 'removido' : k === 'order' ? `ordem ${hx(c.from)} → ${hx(c.to)}` : k === 'move' ? `mudou de bloco → ${hx(String(c.to).slice(0, 70))}` : k === 'copy' ? `${hx(c.to)} ${c.to === '1' ? 'cópia' : 'cópias'} logo depois` : k === 'style' ? `usa o estilo <code>${hx(c.to)}</code>` : k === 'style-def' ? `<code>${hx(c.prop)}</code>: ${hx(String(c.to).slice(0, 60))}` : `${hx(CHK_LBL[k] || '')}<code>${hx(c.prop)}</code>: ${hx(String(c.from).slice(0, 40))} → ${hx(String(c.to).slice(0, 60))}`;
    }
    function whyOf(c) {   // why a row is flagged, or null
      const t = stOf(c); if (!t) return null;
      return t.k === 'missing' ? (c.kind === 'site-text' ? 'Texto do site não encontrado na página.' : c.kind === 'move' && STL.get(c.target) && !STL.get(c.sel) ? 'O bloco de destino não existe mais na página.' : 'Não encontrado na página.') : t.k === 'count' ? `O bloco agora tem ${t.n} itens; a ordem foi feita com ${t.o}.` : `Mudou: era ${t.was}; agora ${t.now}.`;
    }
    function goTo(c) {   // select what the row edits and bring it into view
      if (!c || c.kind === 'rule-order') return;
      cancelDel(false);
      if (c.kind === 'site-text') { const el = txEl(c.id, c.sel); if (!el) return; sel = [keyOf(el)]; }   // its selector may show another key by now
      else if (c.kind === 'style-def' || c.kind === 'style-name') { sel = styUsers(c.sel).filter((k) => find(F, k)); } else if (c.kind !== 'css-todos-iguais') { sel = [c.sel]; if (c.scope !== 'b') scope = c.scope; }
      fill(); placeAll(); const el = els(refF())[0]; if (el) reveal(el);
    }
    let chSig = '';
    function chFill() {
      CH = summary(E); staleCheck();
      const ns = CH.filter(stOf).length, bd = $('#edx-stale');
      $('#edx-ch-n').textContent = ns ? `${CH.length} · ${ns} a confirmar` : String(CH.length); bd.hidden = !ns; bd.innerHTML = `⚠ ${ns}<span class="edx-sr"> a confirmar</span>`;
      const s0 = R.gen + '#' + hi + '#' + stlSig + '#' + rv.load + '#' + rvGen; if (s0 === chSig || !secOpen('ch')) return; chSig = s0;
      const dk = REV && rv.pub !== undefined ? new Set(rvRows().map(rowId)) : null;   // a row of the draft diff is "rascunho", the rest is already published
      $('#edx-ch').innerHTML = CH.length ? CH.map((c, i) => `<li${stOf(c) ? ' class="is-stale"' : ''}><button type="button" class="ch-t" data-x="chsel" data-i="${i}" title="${hx(c.sel)}"><b>${hx(c.label || c.sel)}</b>${dk ? ` <small class="ch-k">${dk.has(rowId(c)) ? 'rascunho' : 'publicada'}</small>` : ''}<br>${c.scope !== 'b' ? `[${SCN[c.scope]}] ` : ''}${whatOf(c)}</button><button type="button" class="ch-x" data-x="chdel" data-i="${i}" aria-label="${dk ? 'Remover a edição' : 'Desfazer esta alteração'}" title="${dk ? 'Remover a edição' : 'Desfazer esta alteração'}">×</button>${chStale(c, i)}</li>`).join('') : '<li class="edx-note">Nenhuma alteração ainda.</li>';
    }
    function chStale(c, i) {   // a row whose element is gone or changed: why, and what to do (nothing goes on its own)
      const why = whyOf(c); if (!why) return '';
      return `<div class="ch-w"><p>⚠ ${hx(why)}</p><span><button type="button" class="edx-b" data-x="chdrop" data-i="${i}">Descartar</button>${stOf(c).k === 'changed' ? `<button type="button" class="edx-b" data-x="chkeep" data-i="${i}" title="Este elemento é o certo: atualiza a referência">Manter (atualizar)</button>` : ''}</span></div>`;
    }
    function btns() { const u = $('#edx-undo'), r = $('#edx-redo'); if (u) u.disabled = hi <= 0; if (r) r.disabled = hi >= hist.length - 1; }
    let propSel = '', crSig = '';   // crSig: what the fitted crumb was built from
    function propsOpen() { $$('#edx-props details.pg').forEach((d) => { if (UI.pf === 'def' && d.querySelector('.edx-pr.is-set')) d.open = true; }); }
    function fill() {
      if (!$('#edx-el')) return;
      const f = refF(), list = els(f), el = list[0];
      rvPaint(); chFill(); btns(); mdFill(el); ltFill(el); styFill(el);
      $('#edx-el').hidden = !el;
      $$('#edx [data-x="sc"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === scope)));
      $$('#edx [data-x="pf"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === UI.pf)));
      $$('#edx [data-x="synew"]').forEach((b) => { b.disabled = !el; });
      const who = !sel.length ? 'Clique num elemento da página ou numa camada para selecionar.' : !el ? 'O selecionado não está nesta etapa.' : (list.length > 1 ? `${list.length} selecionados (o primeiro, contorno cheio, mostra os valores)` : 'Selecionado: ' + labOf(el)) + ` · medido no ${F.kind === 'm' ? 'celular' : 'desktop'}`;
      const wn = $('#edx-who'); wn.textContent = wn.title = $('#edx-crumb').title = who; wn.classList.toggle('edx-sr', !!el);   // with an element the path takes the line; screen readers keep the text
      $('#edx-one').setAttribute('aria-pressed', String(many === 'one')); $('#edx-all').setAttribute('aria-pressed', String(many === 'all')); $('#edx-ask').setAttribute('aria-pressed', String(many === 'ask'));
      let n = 0; if (el) { try { n = D.querySelectorAll(patKey(el)).length; } catch (e) { n = 0; } }
      for (const [id, lab, k] of [['#edx-one', 'Selecionados', list.length], ['#edx-all', modelSel ? 'Todo o modelo' : 'Todos iguais', n]]) { const b = $(id), t = lab + (el ? ` (${k})` : ''); b.title = t; b.setAttribute('aria-label', t); $('i', b).textContent = el ? String(k) : ''; }
      tbFill(el);
      const am = !!el && (eff() === 'all' || many === 'ask' || !!modelSel), ul = am ? patEls(patKey(el)) : [], af = $('#edx-aff');
      af.hidden = !am; if (am) af.innerHTML = `<span>${eff() === 'all' ? (modelSel ? 'Todo o modelo: ' : 'Todos iguais: ') : 'Se "Todos iguais": '}${affTxt(usesOf(ul))}</span><button type="button" class="edx-b" data-x="affsel">Selecionar</button><button type="button" class="edx-b" data-x="afffl" title="Mostra os contornos deles na página por um instante">Mostrar</button>`;
      if (am) af.title = af.firstElementChild.textContent;   // one line: the whole sentence on hover
      if (X3.on) x3Sync();
      if (!el) { $('#edx-crumb').innerHTML = crSig = ''; return; }
      const chain = []; for (let a = el, i = 0; a && a !== D.body && i < 7; a = a.parentElement, i++) chain.unshift(`<button type="button" data-x="crumb" data-n="${i}">${hx(a.localName + (cls(a)[0] ? '.' + cls(a)[0] : '') + (a.id ? '#' + a.id : ''))}</button>`);
      const path = chain.join('<span aria-hidden="true">›</span>'), bd = $('#edx-stale'), sig = [path, UI.w, bd.hidden, bd.textContent].join('#');
      if (sig !== crSig) { crSig = sig; $('#edx-crumb').innerHTML = path; fitCrumb(); }   // fill() runs on every drag step: refit only on change
      const r = el.getBoundingClientRect(); $('#edx-el-n').textContent = `${short(el)} · L${lvOf(el)} · ${Math.round(r.width)} × ${Math.round(r.height)}`;
      const o = bagOf(el), c = cs(f, el), ac = D.activeElement, tk = tokens(), au = authored(el);
      PROPS.forEach((p) => {
        const rg = $('#edx-p-' + p + '-r');
        if (rg && rg !== ac) { const v = numOf(p, o[p], c); if (RNG[p][1] >= 1600) rg.max = String(Math.max(1600, Math.ceil(v * 2))); rg.value = String(v); }
        const i = $('#edx-p-' + p); if (!i || i === ac) return; i.value = o[p] || ''; if (i.tagName === 'INPUT') i.placeholder = c.getPropertyValue(p).trim().slice(0, 40);
        const pc = $(`#edx [data-pc="${p}"]`); if (pc) pc.value = hex(c.getPropertyValue(p));
        const pt = $(`#edx [data-pt="${p}"]`); if (pt && pt.options.length !== tk.length + 1) pt.innerHTML = '<option value="">cor do site…</option>' + tk.map((t) => `<option value="var(${hx(t)})">${hx(t)}</option>`).join('');
      });
      // "Definidas": the rows this element sets (the page's CSS or an edit here); edited ones marked
      let nSet = 0;
      const inh = isTxt(el) ? INH : [];   // a text shows the type it inherits too
      $$('#edx-props .edx-pr').forEach((rw) => { const p = rw.dataset.row, ed = p in o || (p === 'border-width' && BSIDES.some((q) => q in o)), a = au.has(p), s = ed || a || inh.includes(p); rw.classList.toggle('is-ed', ed); rw.classList.toggle('is-set', s); rw.classList.toggle('is-inh', s && !ed && !a); if (s) nSet++; });
      $$('#edx-props details.pg').forEach((d) => { const k = d.querySelectorAll('.edx-pr.is-set').length, e2 = d.querySelectorAll('.edx-pr.is-ed').length; d.querySelector('summary small').textContent = e2 ? `${k} · ${e2} editada${e2 > 1 ? 's' : ''}` : k ? String(k) : ''; d.classList.toggle('is-none', !k); });
      $('#edx-props').classList.toggle('is-def', UI.pf === 'def');
      $('#edx-pf-d').textContent = `Definidas (${nSet})`; $('#edx-pr-n').textContent = UI.pf === 'def' ? `${nSet} definidas` : 'todas';
      $('#edx-def-n').textContent = UI.pf === 'def' ? (nSet ? 'Só as propriedades que o CSS do site ou uma edição definem aqui (em itálico: herdadas pelo texto). "Todas" mostra o resto.' : 'Nada definido além do padrão: use "Todas" para editar qualquer propriedade.') : '';
      if (propSel !== sel[0]) { propSel = sel[0]; propsOpen(); }
      edFill(el, o); bmFill(f, el); txFill(el); txLock(); ordFill(); grFill(el);
    }
    function txLock() {   // one writer: the inspector's fields for what the list has open are off; txFill owns t0/t1 re-enabling
      const attrs = $$('#edx [data-ta]');
      attrs.forEach((i) => { i.disabled = false; i.removeAttribute('title'); });
      [$('#edx-t0'), $('#edx-t1'), ...$$('#edx [data-x="mark"]')].forEach((i) => i.removeAttribute('title'));
      const e = TAB.ed, el = e && els(refF())[0];
      // a closed section never refreshes e.el: once it left the page, its selector stands for it, if the texts still match
      const stands = () => !e.el.isConnected && keyOf(el) === e.sel && e.f.every((f) => tabVal({ el, src: e.src, attr: e.attr }, f.lang) === f.was);
      if (!el || !(el === e.el || stands() || (e.src === 'site' && e.key != null && A.text.key?.(el) === e.key))) return;
      const own = e.attr === 't' ? [] : attrs.filter((i) => i.dataset.ta === e.attr);
      [$('#edx-t0'), $('#edx-t1'), ...$$('#edx [data-x="mark"]'), ...own].forEach((i) => { i.disabled = true; i.title = 'Em edição na lista'; });
    }
    function edFill(el, o) {   // the element's own edits first, as chips: a click goes to the field, × puts it back
      const ks = Object.keys(o), us = sel.length === 1 ? E.use[sel[0]] || [] : [];
      $('#edx-ed').innerHTML = us.map((id) => `<span class="ed-c is-sty"><button type="button" data-x="edsy" data-id="${hx(id)}" title="Estilo aplicado: editar em Estilos">estilo <b>${hx((E.sty[id] || {}).n || id)}</b></button><button type="button" data-x="syun" data-id="${hx(id)}" aria-label="Tirar o estilo" title="Tirar o estilo">×</button></span>`).join('') +
        ks.map((p) => `<span class="ed-c"><button type="button" data-x="edgo" data-p="${p}" title="${p}: ir para o campo">${hx(PNM[p] || p)} <code>${hx(String(o[p]).slice(0, 28))}</code></button><button type="button" data-x="edrm" data-p="${p}" aria-label="${hx(PNM[p] || p)}: voltar ao original" title="Voltar ao original">×</button></span>`).join('');
      $('#edx-ed-w').hidden = !ks.length && !us.length;
    }
    function grFill(el) {
      const tb = el.closest('table'), gr = gridOf(el), x = colCtx(el), why = canMove(el), k = sel[0], mvd = !!E.mov[scope][k], c = cpSrc(k), sx = stCtx(el);
      const gc = gr && cs(F, gr), nc = gr ? pxs(gc.gridTemplateColumns).length : 0, nr = gr ? pxs(gc.gridTemplateRows).length : 0;
      $('#edx-gr-i').textContent = inPage(tb) ? `Tabela: ${tb.rows.length} linhas × ${tb.rows[0] ? tb.rows[0].cells.length : 0} colunas; os botões valem para a linha e a coluna da célula selecionada, e + / − aparecem na própria tabela.`
        : (sx ? `Na página: ${sx.kind === 'grid' ? 'grade' : sx.kind === 'flex' ? 'linha flex' : 'lista'} ${short(sx.g)} com ${sx.items.length} itens, + e − sobre ela. ` : '') + (x ? `Divisórias: ${x.kind === 'grid' ? 'grade' : 'linha flex'} ${short(x.g)}, arraste para mudar as larguras. ` : '') + (gr ? `Botões de coluna e linha: grade ${short(gr)}, ${nc} ${nc === 1 ? 'coluna' : 'colunas'} × ${nr} ${nr === 1 ? 'linha' : 'linhas'}.` : 'Sem grade aqui: selecione uma grade (ou um item dela) para os botões de coluna e linha.');
      $$('#edx [data-x="trk"],#edx [data-x="coleq"]').forEach((b) => { b.disabled = !(gr || inPage(tb)) || (b.dataset.x === 'coleq' && !gr); });
      $$('#edx [data-x="dup"],#edx [data-x="cut"],#edx [data-x="copy"]').forEach((b) => { b.disabled = !!why; });
      $$('#edx [data-x="pin"],#edx [data-x="paf"]').forEach((b) => { b.disabled = !clip && !cb; });
      $('#edx [data-x="mvhome"]').disabled = !mvd;
      $('#edx-mv-i').textContent = clip ? `Recortado: ${E.lab[clip] || clip}. Escolha o destino.` : cb ? `1 item copiado: ${E.lab[cb] || cb}. Colar (Ctrl+V) cola uma cópia a cada vez.` : why ? `Mudar de bloco: não dá, ${why}` : `${c ? 'Cópia (Remover apaga a cópia). ' : ''}${R.AP.has(k) ? 'Mudou de bloco' + (mvd ? ` (${SCN[scope]}).` : ' em outro escopo.') : 'Arraste para outro bloco, ou Recortar e Colar.'}`;
    }
    function txFill(el) {
      const T = A.text, L = T && T.langs ? T.langs() : [null], ac = D.activeElement, bound = !!T && T.get(el, L[0]) != null;
      TXB = bound ? L.slice(0, 2).map((l) => ({ bind: el, lang: l })) : [{ el, lines: txMode(el) === 'lines', ok: !!txMode(el) }];
      [0, 1].forEach((i) => {
        const b = TXB[i], ta = $('#edx-t' + i), lb = $('#edx-t' + i + '-l'); ta.hidden = lb.hidden = !b; if (!b) return;
        const k = keyOf(el) + '|' + b.lang, moved = !TXH[i] || TXH[i].k !== k, put = ta !== ac || moved;   // a focused field is refilled too when it now writes elsewhere
        if (b.bind) {
          lb.innerHTML = 'Texto' + (b.lang ? ` <span class="edx-lang">${hx(String(b.lang).toUpperCase())}</span>${i ? ' (outro idioma)' : ' (na tela)'}` : '');
          ta.disabled = false; ta.rows = 2; if (put) { ta.value = txVal(el, b.lang); ta.placeholder = ''; }
        } else {
          lb.innerHTML = 'Texto <span class="edx-lang">deste elemento</span>';
          ta.disabled = !b.ok; ta.rows = b.lines && textOf(b.el).includes('\n') ? 4 : 2;
          if (put) { ta.value = b.ok ? textOf(b.el) : ''; ta.placeholder = b.ok ? '' : '(sem texto próprio: selecione o trecho de dentro)'; }
        }
        if (moved) TXH[i] = { k, v: new Set() };
        TXH[i].v.add(ta.value);
      });
      ['aria-label', 'title', 'alt', 'placeholder'].forEach((a) => { const i = $('#edx-ta-' + a); if (i !== ac) i.value = el.getAttribute(a) || ''; });
      $('#edx-tx-n').textContent = bound ? (T.note || (REV ? 'Texto do site: muda em todo lugar onde aparece. Vai ao rascunho; publica em Revisar.' : 'Texto do site: muda em todo lugar onde aparece.')) + (T.marks && T.marks(el) ? ' Destaque: selecione um trecho sem o sinal = e sem cortar outro destaque.' : '') : 'O texto muda no desktop e no celular.' + (TXB[0].lines ? ' Quebra de linha = <br>.' : '');
      mkSync();
    }
    function mkSync() {   // the two mark buttons follow their field: shown only where the host renders the mark
      const T = A.text;
      [0, 1].forEach((i) => {
        const b = TXB[i], row = $('#edx-mk' + i + '-r'), can = !!(b && b.bind && T.marks && T.marks(b.bind)); row.hidden = !can; if (!can) return;
        const ta = $('#edx-t' + i), r = VE.mark(ta.value, ta.selectionStart, ta.selectionEnd), bt = row.firstElementChild;
        const label = r && r.op === 'remove' ? 'Tirar destaque' : 'Destacar trecho';
        bt.disabled = !r; if (bt.textContent !== label) bt.textContent = label;   // a new text node would wake the runtime's observer on every selectionchange
      });
    }
    function mkClick(i) {   // everything is read here, at click time: nothing kept from the selection can reach another element's text
      const ta = $('#edx-t' + i), b = TXB[i], r = b && b.bind && A.text.marks && A.text.marks(b.bind) && VE.mark(ta.value, ta.selectionStart, ta.selectionEnd); if (!r) return;
      if (sel.length === 1) {   // a click on a highlight selects its span, which removing the mark deletes: move up to the whole text
        const T = A.text, L = T.langs ? T.langs() : [null];
        let el = b.bind;
        while (el.parentElement && T.marks(el.parentElement) && L.every((l) => T.get(el.parentElement, l) === T.get(b.bind, l))) el = el.parentElement;
        if (el !== b.bind) { const held = TXH.map((h) => h.v); select(el, false, true); held.forEach((v, j) => v.forEach((x) => TXH[j].v.add(x))); }   // same texts, same native undo: the held values go along
      }
      ta.focus(); ta.select();
      if (D.execCommand('insertText', false, r.value)) ta.setSelectionRange(r.start, r.end);   // fires input (onField sets the text) and keeps the field's Ctrl+Z
      mkSync();
    }
    function ordFill() {
      const info = $('#edx-ord-i'), c = sel.length ? ordCtx() : { why: ' ' };
      $$('#edx [data-x="ord"],#edx [data-x="ordreset"]').forEach((b) => { b.disabled = !!c.why || (b.dataset.x === 'ordreset' && !E.ord[scope][c.pk]); });
      info.textContent = c.why ? c.why.trim() : `Posição ${c.order.indexOf(c.order.find((n) => c.mine.includes(n))) + 1} de ${c.order.length} em ${labOf(c.par)}${E.ord[scope][c.pk] ? ' (ordem alterada)' : ''}.`;
    }
    let tick = 0;
    function toggle(v) {
      v = v == null ? !on : !!v;
      if (!v) { if (on && !txLeave()) return Promise.resolve(true); setOn(false); return Promise.resolve(false); }
      return Promise.all([A.canEdit ? A.canEdit() : true, ready]).then(([ok]) => { if (ok === true) setOn(true); return on; }, () => on);
    }
    function setOn(v) {
      on = v;
      if (on && !pane.firstChild) { D.body.appendChild(pane); build(); }
      overlay(); pane.hidden = !on; H.classList.toggle('is-edx', on); H.classList.toggle('ccm-on', on); uiApply();
      if (!on) { sel = []; drag = null; clip = cb = null; cmClose(); F.hov = null; cancelDel(false); rv.ask = rvOut = null; H.classList.remove('ccm-dd'); if (X3.on) x3Open(false); }
      place(F); if (on) { resetHist(); LT.sig = sySig = chSig = crSig = ''; F.tbH = ''; fill(); lyShow(); tabRefresh(); tabCount(); }
      else { clearTimeout(TAB.tm); if (TAB.pv === 1) TAB.pv = 2; }
      clearInterval(tick); if (on) tick = setInterval(placeAll, 160);   // stages, frames and scrolling move things under the outlines
      if (A.onToggle) A.onToggle(on);
      if (A.onState) A.onState();
    }
    // ---------- keyboard ----------
    const typing = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    // one entry per VE.keys id
    const RUN = {
      askCancel: () => askAnswer('x'),
      dragCancel: () => hEnd(false),
      x3Close: () => x3Open(false),
      x3Turn: ([rx, ry]) => { X3.rx = Math.max(-88, Math.min(88, X3.rx + rx)); X3.ry += ry; x3Cam(); },
      x3Open: () => x3Open(),
      search: () => { const sec = $('[data-sec="ly"]'); if (sec) sec.open = true; const q = $(UI.tx ? '#edx-txq' : '#edx-q'); if (q) { q.focus(); q.select(); } },
      child: () => selRel('kid'), parent: () => selRel('par'), next: () => selRel('next'), prev: () => selRel('prev'),
      dup: () => dupEls(els(refF())), cut: () => cut(), copy: () => copy(), paste: () => paste(null),
      orderUp: () => moveTo('up'), orderDown: () => moveTo('down'), orderHome: () => moveTo('home'), orderEnd: () => moveTo('end'),
      nudge: ([dx, dy], e) => { const step = e.shiftKey ? 10 : 1; nudge(dx * step, dy * step); },
      reviewNo: () => rvNo(), removeNo: () => cancelDel(true), deselect: () => select(null), remove: () => askDel(),
      undo: () => undo(), redo: () => redo(),
    };
    function keyCtx(t) {
      const own = !!(t.closest && t.closest(OWN));
      return { asking: askQ.length > 0, typing: typing(t), menu: cmIsOpen(), drag: !!drag, x3: X3.on, inOwn: own,
        noNudge: own && !!t.closest('#edx-tree, #edx-txl, #edx-txg, .xb-v, .edx-grip, .edx-vgrip, #edx-3d'), sel: sel.length > 0, clip: !!(clip || cb),
        rvAsk: !!rv.ask, confirm: cfOpen() };
    }
    window.addEventListener('keydown', (e) => {
      if (!on) return;   // before keyCtx: #edx-cf exists only after the first open
      const b = VE.keys.resolve(e, keyCtx(e.target)); if (!b) return;
      stop(e); RUN[b.id](b.arg, e);
    }, true);
    addEventListener('resize', () => { if (on) placeAll(); });
    if (A.onRender) A.onRender(() => { renders++; txSync(); if (on) { placeAll(); tabSoon(); fill(); } });   // the host re-rendered: previews (also on a late element), values and texts follow

    // ---------- boot: the state to edit comes from the host's store (the runtime already shows it) ----------
    const bootE = () => (REV ? rvBare(R.e) : noTx(R.e));   // no draft to take: the page's state is the published one, so its tx is a host error
    ready = Promise.resolve(A.store && A.store.load ? A.store.load() : R.e).then((s) => {
      if (s && s !== R.e) { R.restoreAllTxt(); setE(REV ? cp(s) : VE.norm(s)); R.applyAll(); } else E = s ? noTx(R.e) : bootE();
      legacy(); txSync();
      if (REV) { lastKept = rvForm(s); rv.found = s != null; bootSnap = snap(); }
      if (on) resetHist();
    }, () => { E = bootE(); legacy(); txSync(); if (REV) { rv.found = null; lastKept = rvForm(null); bootSnap = snap(); } });
    let booted = ready;   // with review: once the published state is in too
    if (REV) {
      const pubRead = rvRead().then((p) => { rvSetPub(p); rv.load = 'ok'; }, () => { rv.load = 'fail'; });
      const conRead = XO && A.store.consumed ? Promise.resolve().then(() => A.store.consumed()).then((c) => { rv.con = c; }, () => {}) : null;   // an error counts as null
      booted = Promise.all([ready, pubRead, conRead]).then(() => { rvBoot(); rvPaint(); if (on) fill(); });
    }
    return (VE.ed = {
      toggle, on: () => on, count: () => summary(E).length, json: () => JSON.stringify(E), css: () => cssFor(E), capture,
      refresh() { if (on) { placeAll(); fill(); } }, select(el) { if (on && el) { select(el, false, false, true); reveal(el); } }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
