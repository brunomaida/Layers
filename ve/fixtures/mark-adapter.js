/* Test host for the phrase mark: bound texts, kept in memory, rendered like the bm site (debounced re-render, ==phrase== as a span). */
(function () {
  'use strict';
  const SC = { b: null, d: '(min-width: 981px)', m: '(max-width: 980px)' };
  const COPY = {
    pt: { 'res.0': 'Integração de 6 dias para 5-10 minutos', 'res.1': 'Renovação ==de contrato== anual', 'res.2': 'Meta <alta> & ritmo', note: 'Nota sem destaque' },
    en: { 'res.0': 'Integration from 6 days to 5-10 minutes', 'res.1': 'Yearly ==contract renewal==', 'res.2': 'High <goal> & pace', note: 'Plain note' }
  };
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const hl = (s) => esc(s).replace(/==([^=\s](?:[^=]*[^=\s])?)==/g, '<span class="hl">$1</span>');
  const path = (el) => { const n = el.closest('[data-e]'); return n ? n.getAttribute('data-e') : null; };
  const subs = [];
  let t = 0;
  function render() {
    document.getElementById('res').innerHTML = [0, 1, 2].map((i) => `<li><span data-e="res.${i}">${hl(COPY.pt['res.' + i])}</span></li>`).join('');
    document.getElementById('note').innerHTML = `<span data-e="note">${esc(COPY.pt.note)}</span>`;
    subs.forEach((f) => f());
  }
  window.veCopy = COPY; window.veSets = []; window.veRender = render; window.veLangs = ['pt', 'en'];
  render();
  VE.apply(null, { scopes: SC });
  window.veMark = VE.mount({
    root: '#page', pages: '#page > section', scopes: SC,
    text: {
      get: (el, l) => { const p = path(el); return p ? COPY[l][p] : null; },
      set: (el, v, l) => {
        const p = path(el); if (!p) return;
        COPY[l][p] = v.replace(/\s+/g, ' ').trim(); window.veSets.push([p, l, COPY[l][p]]);
        clearTimeout(t); t = setTimeout(render, 250);
      },
      langs: () => window.veLangs,
      marks: (el) => /^res\.\d+$/.test(path(el) || '')
    },
    store: { load: () => Promise.resolve(null), save: () => Promise.resolve() },
    onRender: (cb) => { subs.push(cb); },
    canEdit: () => Promise.resolve(true)
  });
})();
