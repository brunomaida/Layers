/* Test host for site texts: a translation table in localStorage (ve.texts.copy, the durable value) rendered on [data-k],
 * with a preview layer over it that get() never reads. Query: ?owner (applies the draft), ?xo (export-only: publish false),
 * ?norev (host without published/publish), ?setdrop (set does not write), ?nokey (no text.key), ?noprev (no text.preview),
 * ?loadfail (store.load rejects), ?es (a third language), ?parts (a part engine: one section on screen; window.veGo(i) moves).
 * window.veCalls records set / preview / publish; window.veText is the host's text object; window.veRender() renders again
 * in window.veLang. The editor mounts on demand: window.veOpen(), also the #ve-open button. */
(function () {
  'use strict';
  const PUB = 've.texts.pub', DRAFT = 've.texts.draft', COPY = 've.texts.copy', Q = new URLSearchParams(location.search), SC = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
  const BASE = {
    pt: { 'hero.title': 'Bem-vindo', 'cta.talk': 'Vamos falar?', 'cta.go': 'Começar' },
    en: { 'hero.title': 'Welcome', 'cta.talk': 'Let’s talk?', 'cta.go': '' },
    es: { 'hero.title': 'Bienvenido', 'cta.talk': '¿Hablamos?', 'cta.go': 'Empezar' }
  };
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const table = () => read(COPY) || JSON.parse(JSON.stringify(BASE));
  const PREV = {}, subs = [];
  const calls = window.veCalls = { set: [], preview: [], publish: 0 };
  window.veLang = 'pt';
  function render() {   // the text of the existing nodes only: keys and the selection stay
    const c = table()[window.veLang];
    document.querySelectorAll('[data-k]').forEach((el) => { const k = el.getAttribute('data-k'), v = PREV[window.veLang + '|' + k] ?? c[k] ?? ''; if (el.textContent !== v) el.textContent = v; });
    subs.forEach((f) => f());
  }
  window.veRender = render;
  const keyOf = (el) => el.getAttribute('data-k');
  const text = window.veText = {
    get: (el, l) => { const k = keyOf(el); return k ? table()[l || window.veLang][k] ?? null : null; },
    set: (el, v, l) => {
      const k = keyOf(el); if (!k) return;
      calls.set.push([k, l, v]);
      if (Q.has('setdrop')) return;
      const c = table(); c[l][k] = v.replace(/\s+/g, ' ').trim(); write(COPY, c); render();
    },
    langs: () => (Q.has('es') ? ['pt', 'en', 'es'] : ['pt', 'en']),
    marks: () => false
  };
  if (!Q.has('nokey')) text.key = keyOf;
  if (!Q.has('noprev')) text.preview = (el, v, l) => {
    const k = keyOf(el); if (!k) return;
    calls.preview.push([k, l, v]);
    if (v === null) delete PREV[l + '|' + k]; else PREV[l + '|' + k] = v;
    render();
  };
  render();
  VE.apply(Q.has('owner') ? read(DRAFT) || read(PUB) : read(PUB), { scopes: SC });
  const store = {
    load: () => (Q.has('loadfail') ? Promise.reject(new Error('load')) : Promise.resolve(read(DRAFT))),
    save: (st) => { write(DRAFT, st); return Promise.resolve(); }
  };
  if (!Q.has('norev')) {
    store.published = () => Promise.resolve(read(PUB));
    store.publish = (st) => { calls.publish++; write(PUB, st); return Promise.resolve(); };
  }
  if (Q.has('xo')) { store.publish = false; store.consumed = () => localStorage.getItem('ve.texts.consumed'); }
  let cur = 0;
  const go = (i) => { cur = i; document.querySelectorAll('#page > section').forEach((s, n) => { s.style.display = n === i ? '' : 'none'; }); };
  const pageNav = Q.has('parts') ? { current: () => cur, go } : undefined;
  if (pageNav) go(0);
  window.veGo = (i) => { go(i); render(); };
  window.veOpen = () => {
    if (!window.veTexts) window.veTexts = VE.mount({ root: '#page', pages: '#page > section', scopes: SC, uiKey: 've.texts', own: '#ve-open', pageNav, text, store, lang: () => window.veLang, onRender: (cb) => { subs.push(cb); }, canEdit: () => Promise.resolve(true) });
    return window.veTexts.toggle(true);
  };
  document.getElementById('ve-open').addEventListener('click', () => window.veOpen());
})();
