/* Minimal host adapter for VE: the published state and the owner's draft in localStorage, the owner via ?owner, the editor files loaded on first open.
 * The published state (ve.example) is what visitors get; the draft (ve.example.draft) is the owner's, kept by store.save and published by store.publish.
 * To plug VE into another page: load ve-runtime.js inline, copy this file, change root/pages/own/models/store/canEdit.
 * A page that hides parts of itself adds pageNav: { show: (el) => true | false | Promise } to the mount, so a row of the layer tree
 * can bring a hidden element on screen. show opens what hides el (slide, tab, group, menu, dialog) and returns false when it cannot.
 * With a transition, return a Promise that resolves when it ends: the editor checks el right after.
 * It does nothing when el is already on screen, never changes the saved state or the element order, and opens a dialog non-modal
 * (dialog.show(): showModal() would leave the editor panel inert). The page closes it as usual. The editor waits at most 2 s.
 * Unplug: drop this file (the runtime alone still lays the saved edits) or drop both (the page as written). */
(function () {
  'use strict';
  const PUB = 've.example', DRAFT = 've.example.draft', SC = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
  const owner = new URLSearchParams(location.search).has('owner');
  const read = (k, t) => { try { return JSON.parse((t === undefined ? localStorage.getItem(k) : t) || 'null'); } catch (e) { return null; } };
  VE.apply(owner ? read(DRAFT) || read(PUB) : read(PUB), { scopes: SC });   // visitors: the published edits; the owner: the draft if any
  const src = (document.currentScript && document.currentScript.src) || '';
  const base = src ? new URL('../', src).href : '';   // the editor files sit one folder above the adapter, whatever its name; pasted inline = relative to the page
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
      store: {
        load: () => new Promise((res) => { const t = localStorage.getItem(DRAFT); res(read(DRAFT, t)); }),   // the draft, re-read on every call; corrupt = none, unreadable storage rejects
        save: (st) => { localStorage.setItem(DRAFT, JSON.stringify(st)); return Promise.resolve(); },   // keeps the draft, publishes nothing
        published: () => { try { return Promise.resolve(JSON.parse(localStorage.getItem(PUB) || 'null')); } catch (e) { return Promise.reject(e); } },   // corrupt = cannot read
        publish: (st) => { localStorage.setItem(PUB, JSON.stringify(st)); return Promise.resolve(); }
      },
      canEdit: () => Promise.resolve(owner)
    })));
    return p;
  }
  window.veExample = { open: () => load().then(() => ed.toggle(true)), editor: () => ed };
  const b = document.getElementById('ve-open');
  if (b) { b.hidden = !owner; b.addEventListener('click', () => window.veExample.open()); }
})();
