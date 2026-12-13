  /* ---- VISUAL EDITOR, this site's adapter (the only site-specific part). The runtime (VE, ve/ve-runtime.js, inline) lays the
     published edits (style.json) for every viewer; the editor (ve/ve-editor.js + .css) loads for the owner on demand, through
     the one VE.mount() below. Plug or unplug it with EDITOR in build.py; build.py --release bakes the edits into the page.
     Draft and publish (store below): written from the contract, NOT verified against the host's edit.js, which is not in this repo.
     A publish() resolves only after a queue cycle that read the style (styleNow) has finished; a cycle that did not read it settles nothing.
     Site texts go through text.set: EDITS + save() into edit.js's queue. Two UNVERIFIED premises, to check in edit.js before use:
     1. publish() resolves only once the texts set in the same cycle are durable, and get never returns a pending one. LIKELY FALSE:
        set writes EDITS and renders copyFor(LANG) 250 ms later, before save(1500), so copyFor (what get reads) likely includes pending
        EDITS. get would return a write that is not durable, and a failed publish would prune it from the draft and lose it.
     2. The preview stays on the page after the editor closes. If editMode seeds EDITS from the DOM, an inline edit there would
        publish draft words without approval. ---- */
  /*@VE*/
  var stylePub = null;   // the published style.json (the text of VE.norm of it); edit.js's queue publishes styleNow() with the other files: the owner's approved state while a publish() is pending, null otherwise
  let styleOut = null, styleTaken = false, styleWait = [], veLoaded = Promise.resolve();   // styleTaken: the running queue cycle read styleOut
  function styleNow() { if (styleOut !== null) styleTaken = true; return styleOut; }
  function styleSaved() { if (!styleTaken) return; styleTaken = false; const w = styleWait; styleWait = []; w.forEach((f) => f()); }   // only a cycle that sent the style settles a publish
  const veJ = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
  if (VE_STATE) VE.apply(VE_STATE, { scopes: VE_SC, css: false });   // a release: the CSS is baked into the page, the rest inline
  else {
    let local = null; try { local = localStorage.getItem('site.style') || null; } catch (e) { /* storage blocked */ }
    VE.apply(local ? veJ(local) : null, { scopes: VE_SC });   // the owner's unsent edits at once; everyone else gets style.json
    veLoaded = fetch('style.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((o) => {
      stylePub = JSON.stringify(VE.norm(o));
      const d = local && veJ(local);   // a corrupt local copy reads as none
      if (!d) { VE.apply(o); return; }
      const mine = VE.norm(JSON.parse(local)), tx = mine.tx;   // a copy: the drafted site texts are no style change, so both sides compare without them
      delete mine.tx; for (const k in mine.orig) if (k.startsWith('tx|')) delete mine.orig[k];
      const lo = JSON.stringify(mine);
      if (lo === stylePub) { if (tx) VE.apply(o); else store('site.style', ''); }   // equal to the published: no draft unless it holds texts
      else if (tx && VE.hsh(lo) === localStorage.getItem('site.style.draftBase')) VE.apply(o);   // no style change since an older published state: the new one shows, the editor adopts it
    });                                                                                        // otherwise the draft stays local until the owner approves it
  }
  const veRender = [];
  render = VE.around(render, () => veRender.forEach((f) => f()));   // the page renders on its own structure, the edits laid again after
  if (VE_EDITOR) {
    let veEd = null, veP = null, veCopyT = 0;
    const veKey = (el) => { const n = el.closest('[data-e], [data-t]'); return n ? n.getAttribute('data-e') || n.getAttribute('data-t') : null; };
    const PREV = new Map();   // 'lang.key' -> a draft text on the owner's page; outside copyFor(), so get never sees it
    const veShow = () => {   // plain text: ==phrase== shows as typed
      if (!PREV.size) return;
      document.body.querySelectorAll('[data-e], [data-t]').forEach((n) => { const v = PREV.get(LANG + '.' + veKey(n)); if (v !== undefined && n.textContent !== v) n.textContent = v; });
    };
    veRender.push(veShow);   // every render writes the table's text back
    const VE_ADAPTER = {
      root: '#page', pages: '#page > .st', scopes: VE_SC, own: '#tw, .set', uiKey: 'site.style',
      pageNav: { current: () => si, go: (i) => go(i), label: (i) => (T.nav && T.nav[STAGES[i]]) || STAGES[i], inner: '.st-in' },
      whole: '.frame, .dev', snap: 'section, header, footer, .dr', structures: '.bm-ax, .tl-c',
      models: [
        ['Nome (capa)', '.cv-n'], ['Título de etapa', '.sh h2'], ['Abertura (lead)', '.sh .lead'], ['Rótulo (kicker)', '.kick'], ['Dica', '.hint'],
        ['Destaque da capa', '.lw'], ['Frases da capa', '.cv-e li'], ['Botão principal', '.b.is-p'], ['Botão secundário', '.b:not(.is-p)'], ['Chip de filtro', '.chip'],
        ['Pílula de produto', '.pf-c'], ['Passo do caminho', '.fl li'], ['Passo com barra', '.steps li b'], ['Aba de galeria', '.gal-t'],
        ['Menu: capítulo', '.tn-c'], ['Menu: subitem', '.tn-s a'], ['Atalho do topo', '.tb-o'], ['Contato do topo', '.tb-m'],
        ['Iniciativa: nome', '.ini-m'], ['Iniciativa: texto', '.ini-d'], ['Área de expertise', '.ex-n'], ['Cargo: empresa', '.xp-b b'], ['Cargo: função', '.xp-b small'], ['Cargo: período', '.xp-y'],
        ['Estatística: número', '.figs dt'], ['Estatística: legenda', '.figs dd'], ['Nome de marca', '.bn'], ['Próximo tópico', '.nx small'],
        ['Painel: título', '.dr-h h2'], ['Painel: texto', '.dr-b .lead'], ['Rodapé', '.end-s']
      ],
      tokens: () => ['--accent', '--ink', '--ink-2', '--g1', '--g2', '--g3', '--acc-bg', '--acc-ink', '--ground', '--surface', '--line', '--line-2'],
      fonts: ['', 'Michroma, sans-serif', '"Space Grotesk", system-ui, sans-serif', '"JetBrains Mono", monospace', 'Inter, system-ui, sans-serif'],
      text: {   // a COPY text: edited in the copy, per language (copy.json, as the text editing), never by its node
        get: (el, l) => { const p = veKey(el); if (!p) return null; const v = dig(copyFor(l), p.split('.')); return typeof v === 'string' ? v : ''; },
        set: (el, v, l) => {
          const p = veKey(el); if (!p) return;
          const k = l + '.' + p, q = p.split('.'); let was = dig(COPY[l], q); if (typeof was !== 'string') was = dig(COPY.en, q);
          v = v.replace(/\s+/g, ' ').trim();
          if (v === was) delete EDITS[k]; else EDITS[k] = v;
          mark(k); save(1500);
          clearTimeout(veCopyT); veCopyT = setTimeout(() => { T = copyFor(LANG); render(); }, 250);
        },
        key: veKey,
        preview: (el, v, l) => {   // no mark, no save: the draft waits for the approval
          const p = veKey(el); if (!p) return;
          if (v !== null) { PREV.set(l + '.' + p, v); veShow(); }
          else if (PREV.delete(l + '.' + p) && l === LANG) { T = copyFor(LANG); render(); }   // the page writes its own text back
        },
        marks: (el) => /^(exp\.stops\.[^.]+\.res\.\d+|prod\.steps\.\d+\.d)$/.test(veKey(el) || ''),   // the only copy texts the page renders ==phrase== in
        langs: () => [LANG, LANG === 'pt' ? 'en' : 'pt'],
        note: 'Texto do site: muda em todo lugar onde aparece, vai ao rascunho e publica em Revisar (copy.json).'
      },
      store: {   // the draft stays in this browser; only publish() sends it, through edit.js's save queue, as style.json
        load: () => veLoaded.then(() => veJ(localStorage.getItem('site.style') || 'null')),   // the draft, re-read on every call; null = none
        save: (st) => { localStorage.setItem('site.style', JSON.stringify(st)); editNote(); return Promise.resolve(); },   // the draft only: nothing is published
        published: () => fetch('style.json', { cache: 'no-store' }).then((r) => (r.status === 404 ? null : r.ok ? r.json() : Promise.reject(new Error('style.json ' + r.status)))),   // 404 = never published
        publish: (st) => new Promise((res, rej) => {   // resolves once edit.js's queue has stored it; no answer in 30 s: withdrawn, then rejected
          const w = () => { clearTimeout(t); styleOut = null; stylePub = JSON.stringify(VE.norm(st)); res(); };   // the queue must not resend the state with other files
          const t = setTimeout(() => { styleWait = styleWait.filter((f) => f !== w); styleOut = null; styleTaken = false; rej(new Error('publish timeout')); }, 30000);
          styleOut = JSON.stringify(st); styleTaken = false; styleWait.push(w); save(1500);
        })
      },
      lang: () => LANG, legacyLang: 'pt',   // the language texts are read in; edits made before fingerprints were read in Portuguese
      canEdit: () => Promise.resolve(owner),
      onRender: (cb) => { veRender.push(cb); },
      onToggle: (on) => { if (on && editing) editMode(false); linkLater(); },   // inline text editing and element editing do not run together
      onState: editNote, onLayout: () => linkLater()
    };
    const veEditor = () => {   // the editor's files, once, for the owner
      if (!veP) veP = new Promise((res, rej) => {
        let n = 2; const ok = () => { if (!--n) res(veEd = VE.mount(VE_ADAPTER)); };
        const add = (tag, ext, q) => {   // versioned first (a fresh copy after a publish); the plain path if the host refuses the query
          const e = document.createElement(tag), u = VE_EDITOR + ext + (q ? '?v=' + VE_HASH : '');
          if (tag === 'link') { e.rel = 'stylesheet'; e.href = u; } else e.src = u;
          e.onload = ok; e.onerror = () => { e.remove(); if (q) add(tag, ext, false); else rej(new Error(u)); }; document.head.appendChild(e);
        };
        add('link', '.css', true); add('script', '.js', true);
      }).catch((e) => { veP = null; throw e; });
      return veP;
    };
    window.__visual = { toggle: (v) => (owner ? veEditor().then((e) => e.toggle(v), () => false) : Promise.resolve(false)), on: () => !!veEd && veEd.on(), count: () => (veEd ? veEd.count() : VE.count()) };
  }
