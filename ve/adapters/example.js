/* Minimal host adapter for VE: the state in localStorage, the owner via ?owner, the editor files loaded on first open.
 * To plug VE into another page: load ve-runtime.js inline, copy this file, change root/pages/own/models/store/canEdit.
 * Unplug: drop this file (the runtime alone still lays the saved edits) or drop both (the page as written). */
(function () {
  'use strict';
  const KEY = 've.example', SC = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  VE.apply(read(), { scopes: SC });   // every visitor: the saved edits, no editor
  const base = ((document.currentScript && document.currentScript.src) || '').replace(/adapters\/example\.js.*$/, '');
  let ed = null, p = null;
  function load() {   // the editor's two files, once, then the one mount
    if (!p) p = new Promise((res, rej) => {
      let n = 2; const ok = () => { if (!--n) res(); };
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = base + 've-editor.css'; l.onload = ok; l.onerror = rej;
      const s = document.createElement('script'); s.src = base + 've-editor.js'; s.onload = ok; s.onerror = rej;
      document.head.append(l, s);
    }).then(() => (ed = VE.mount({
      root: '#page', pages: '#page > section', scopes: SC, own: '#ve-open',
      models: [['Título', '.title'], ['Abertura', '.lead'], ['Cartão', '.card']],
      store: { load: () => Promise.resolve(read()), save: (st) => { localStorage.setItem(KEY, JSON.stringify(st)); return Promise.resolve(); } },
      canEdit: () => Promise.resolve(new URLSearchParams(location.search).has('owner'))
    })));
    return p;
  }
  window.veExample = { open: () => load().then(() => ed.toggle(true)), editor: () => ed };
  const b = document.getElementById('ve-open');
  if (b) { b.hidden = !new URLSearchParams(location.search).has('owner'); b.addEventListener('click', () => window.veExample.open()); }
})();
