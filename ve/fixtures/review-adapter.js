/* Test host for review-before-publish. Query: ?owner (applies the draft), ?pubfail / ?pubhang (published rejects / never settles),
 * ?erase (save drops a draft equal to the published one), ?norev (host without published/publish), ?loadfail (the first load() rejects),
 * ?pubhold (published() waits for window.veRelease()), ?pubonce (only the first published() rejects). window.veLoads counts load() calls.
 * ?xo = export-only host (publish: false); consumed() reads localStorage['ve.review.consumed'].
 * The editor mounts only for the owner: a visitor never runs store.load().
 * window.veCtl toggles at run time: saveFail, publishFail (rejects, nothing published), publishLate (publishes, then rejects), publishHold (a promise to await). */
(function () {
  'use strict';
  const PUB = 've.review.pub', DRAFT = 've.review.draft', Q = new URLSearchParams(location.search), SC = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const ctl = window.veCtl = { saveFail: false, publishFail: false, publishLate: false, publishHold: null };
  window.veSaves = 0; window.vePublishes = 0; window.veLoads = 0;
  let loadFailed = false, pubFailed = false, release; const held = new Promise((r) => { release = r; }); window.veRelease = () => release();
  VE.apply(Q.has('owner') ? read(DRAFT) || read(PUB) : read(PUB), { scopes: SC });
  const store = {
    load: () => (window.veLoads++, Q.has('loadfail') && !loadFailed ? (loadFailed = true, Promise.reject(new Error('load'))) : Promise.resolve(read(DRAFT))),
    save: (st) => {
      if (ctl.saveFail) return Promise.reject(new Error('quota'));
      window.veSaves++;
      if (Q.has('erase') && VE.review.form(st) === VE.review.form(read(PUB))) localStorage.removeItem(DRAFT); else write(DRAFT, st);
      return Promise.resolve();
    }
  };
  if (!Q.has('norev')) {
    store.published = () => (Q.has('pubfail') || (Q.has('pubonce') && !pubFailed && (pubFailed = true)) ? Promise.reject(new Error('net')) : Q.has('pubhang') ? new Promise(() => {}) : Q.has('pubhold') ? held.then(() => read(PUB)) : Promise.resolve(read(PUB)));
    store.publish = async (st) => {
      window.vePublishes++; await ctl.publishHold;
      if (ctl.publishFail) throw new Error('publish');
      write(PUB, st);
      if (ctl.publishLate) throw new Error('late');
    };
  }
  if (Q.has('xo')) { store.publish = false; store.consumed = () => localStorage.getItem('ve.review.consumed'); }
  if (Q.has('owner')) window.veReview = VE.mount({ root: '#page', pages: '#page > section', scopes: SC, uiKey: 've.review', store, canEdit: () => Promise.resolve(true) });
})();
