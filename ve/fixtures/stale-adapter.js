/* Test host for the stale-edit check. Query: ?lang=, ?legacy= (legacyLang), ?loadfail (store.load rejects). */
(function () {
  'use strict';
  const KEY = 've.stale', Q = new URLSearchParams(location.search), SC = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
  const read = () => JSON.parse(localStorage.getItem(KEY) || 'null');
  window.veSaves = 0;
  VE.apply(read(), { scopes: SC });
  window.veStale = VE.mount({
    root: '#page', pages: '#page > section', scopes: SC,
    lang: () => Q.get('lang') || 'pt-BR', legacyLang: Q.get('legacy'),
    store: {
      load: () => (Q.has('loadfail') ? Promise.reject(new Error('load')) : Promise.resolve(read())),
      save: (st) => { window.veSaves++; localStorage.setItem(KEY, JSON.stringify(st)); return Promise.resolve(); }
    },
    canEdit: () => Promise.resolve(true)
  });
})();
