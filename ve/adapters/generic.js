/* The adapter tools/ve-inject.mjs puts inside a page, after ve-runtime.js. The owner opens with #ve-edit (not access control). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const cfg = JSON.parse($('ve-config').textContent), KEY = 've.' + cfg.key, DRAFT = KEY + '.draft';
  const raw = $('ve-state') ? $('ve-state').textContent : null;
  const published = () => new Promise((res) => res(raw === null ? null : JSON.parse(raw)));   // corrupt = cannot read: rejects
  const draft = () => { try { return JSON.parse(localStorage.getItem(DRAFT)); } catch (e) { return null; } };   // no storage or corrupt = no draft
  let embedded = null;
  try { embedded = raw === null ? null : JSON.parse(raw); } catch (e) { /* corrupt: the page as written */ }
  VE.apply(embedded, { scopes: cfg.scopes });
  let owner = false, ed = null;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.id = 've-open'; btn.textContent = 'Editar';
  btn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483640;margin:0;padding:10px 18px;border:1px solid #525a6c;border-radius:8px;background:#0b0d11;color:#fff;font:600 13px/1.2 system-ui,sans-serif;cursor:pointer';
  function mount() {   // the editor's inert text becomes a style and a script, once
    const css = document.createElement('style'), js = document.createElement('script');
    css.textContent = $('ve-src-css').textContent; js.textContent = $('ve-src-js').textContent;
    document.head.append(css, js);
    if (!VE.mount) { btn.textContent = 'Editor bloqueado pela página'; btn.disabled = true; return null; }   // a CSP by hash or nonce
    return VE.mount({
      root: cfg.root || 'body',
      pages: cfg.pages || 'body > :not(script, style, link, template, noscript, #edx, #edx-cm, #edx-cms)',
      own: cfg.own ? '#ve-open, ' + cfg.own : '#ve-open',
      models: cfg.models, scopes: cfg.scopes, uiKey: KEY,
      store: {
        load: () => Promise.resolve(draft()),
        save: (st) => new Promise((res) => { localStorage.setItem(DRAFT, JSON.stringify(st)); res(); }),   // a throw rejects: the editor says so
        published, consumed: () => cfg.consumed || null, publish: false,
      },
      canEdit: () => Promise.resolve(owner),
      onToggle: (on) => { btn.style.display = on ? 'none' : ''; },   // the panel docks over the same corner
    });
  }
  btn.addEventListener('click', () => { ed = ed || mount(); if (ed) ed.toggle(true); });
  function latch() {   // once seen, #ve-edit holds until the page closes: a page anchor does not end it
    if (owner || location.hash !== '#ve-edit') return;
    owner = true;
    const d = draft(); if (d) VE.apply(d);
    document.documentElement.append(btn);   // outside body: not in the tree nor in any key
  }
  addEventListener('hashchange', latch);
  latch();
})();
