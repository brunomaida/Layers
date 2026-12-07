// Differential test: VE.keys against the keydown listener it replaces, pasted verbatim, over every key, modifier and context.
import { describe, it, expect, beforeAll } from 'vitest';

let VE;
beforeAll(async () => {
  await import('../ve-runtime.js'); await import('../ve-editor.js');
  VE = globalThis.VE;
});

// Everything the listener reads or calls, so its body runs unchanged
function harness(s, log) {
  const OWN = 'own';
  const on = true, askQ = s.asking ? [1] : [], drag = s.drag, sel = s.sel ? ['k'] : [], clip = s.clip ? 'k' : null, cb = null, rv = { ask: s.rvAsk };
  const X3 = { on: s.x3, rx: s.rx, ry: 0 };
  const typing = () => s.typing, cmIsOpen = () => s.menu, cfOpen = () => s.confirm;
  const stub = (name) => (...args) => { log.push(name + JSON.stringify(args)); };
  const stop = () => { log.push('stop'); };
  const askAnswer = stub('askAnswer'), hEnd = stub('hEnd'), x3Open = stub('x3Open'), selRel = stub('selRel'), dupEls = stub('dupEls');
  const cut = stub('cut'), copy = stub('copy'), paste = stub('paste'), moveTo = stub('moveTo'), nudge = stub('nudge'), rvNo = stub('rvNo');
  const cancelDel = stub('cancelDel'), select = stub('select'), askDel = stub('askDel'), undo = stub('undo'), redo = stub('redo');
  const x3Cam = () => { log.push(`x3Cam${X3.rx},${X3.ry}`); };
  const els = (f) => f, refF = () => 'F';
  const search = { focus: stub('focusSearch'), select() {} };
  const $ = (q) => (q === '#edx-q' ? search : {});
  const target = { closest: (q) => (q === OWN ? s.inOwn : s.noNudge) };

  function old(e) {
      if (on && askQ.length && e.key === 'Escape') { stop(e); askAnswer('x'); return; }
      if (!on || typing(e.target) || cmIsOpen()) return;
      if (drag) { if (e.key === 'Escape') { stop(e); hEnd(false); } return; }   // other keys pass: PageUp/PageDown change the stage mid-drag
      const inOwn = e.target.closest && e.target.closest(OWN), plain = !e.ctrlKey && !e.metaKey && !e.altKey, k = e.key.toLowerCase();
      if (X3.on) {
        if (e.key === 'Escape' || (k === 'l' && plain)) { stop(e); x3Open(false); return; }
        const o = { ArrowLeft: [0, -8], ArrowRight: [0, 8], ArrowUp: [8, 0], ArrowDown: [-8, 0] }[e.key]; if (o && plain && !inOwn) { stop(e); X3.rx = Math.max(-88, Math.min(88, X3.rx + o[0])); X3.ry += o[1]; x3Cam(); return; }
      }
      if (k === 'l' && plain && !e.shiftKey) { stop(e); x3Open(); return; }
      if (e.key === '/' && plain) { stop(e); const s = $('[data-sec="ly"]'); if (s) s.open = true; const q = $('#edx-q'); if (q) { q.focus(); q.select(); } return; }
      if (!inOwn && sel.length && plain && (e.key === 'Enter' || e.key === 'Tab')) { stop(e); selRel(e.key === 'Enter' ? (e.shiftKey ? 'par' : 'kid') : e.shiftKey ? 'prev' : 'next'); return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && ['d', 'x', 'c', 'v'].includes(k) && sel.length) {
        if (k === 'v' && !clip && !cb) return;
        stop(e); if (k === 'd') dupEls(els(refF())); else if (k === 'x') cut(); else if (k === 'c') copy(); else paste(null); return;
      }
      const mv = { ArrowUp: 'up', ArrowLeft: 'up', ArrowDown: 'down', ArrowRight: 'down', Home: 'home', End: 'end' }[e.key], ar = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (e.altKey && mv && sel.length) { stop(e); moveTo(mv); }
      else if (ar && sel.length && !e.ctrlKey && !e.metaKey && !(inOwn && e.target.closest('#edx-tree, .xb-v, .edx-grip, #edx-3d'))) { stop(e); const s = e.shiftKey ? 10 : 1; nudge(ar[0] * s, ar[1] * s); }
      else if (e.key === 'Escape' && rv.ask) { stop(e); rvNo(); }
      else if (e.key === 'Escape' && cfOpen()) { stop(e); cancelDel(true); }
      else if (e.key === 'Escape' && sel.length) { stop(e); select(null); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) { stop(e); askDel(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'z') { stop(e); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'y') { stop(e); redo(); }
  }

  const RUN = {
    askCancel: () => askAnswer('x'),
    dragCancel: () => hEnd(false),
    x3Close: () => x3Open(false),
    x3Turn: (b) => { X3.rx = Math.max(-88, Math.min(88, X3.rx + b.arg[0])); X3.ry += b.arg[1]; x3Cam(); },
    x3Open: () => x3Open(),
    search: () => { const sec = $('[data-sec="ly"]'); if (sec) sec.open = true; const q = $('#edx-q'); if (q) { q.focus(); q.select(); } },
    child: () => selRel('kid'), parent: () => selRel('par'), next: () => selRel('next'), prev: () => selRel('prev'),
    dup: () => dupEls(els(refF())), cut: () => cut(), copy: () => copy(), paste: () => paste(null),
    orderUp: () => moveTo('up'), orderDown: () => moveTo('down'), orderHome: () => moveTo('home'), orderEnd: () => moveTo('end'),
    nudge: (b, e) => { const step = e.shiftKey ? 10 : 1; nudge(b.arg[0] * step, b.arg[1] * step); },
    reviewNo: () => rvNo(), removeNo: () => cancelDel(true), deselect: () => select(null), remove: () => askDel(),
    undo: () => undo(), redo: () => redo(),
  };
  function now(e) {
    const b = VE.keys.resolve(e, s);
    if (b) { stop(e); RUN[b.id](b, e); }
  }

  // x3Turn writes the camera, so every case starts from the state's angles
  const run = (fn, key, mods) => {
    log.length = 0; X3.rx = s.rx; X3.ry = 0;
    fn({ key, ...mods, target });
    return log.join(' ');
  };
  return { old: (key, mods) => run(old, key, mods), now: (key, mods) => run(now, key, mods) };
}

const KEYS = ['Escape', 'l', 'L', '/', 'Enter', 'Tab', 'd', 'D', 'x', 'c', 'v', 'V', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Delete', 'Backspace', 'z', 'Z', 'y', 'a', 'PageUp'];
const FLAGS = ['asking', 'typing', 'menu', 'drag', 'x3', 'inOwn', 'noNudge', 'sel', 'clip', 'rvAsk', 'confirm'];
const MODS = Array.from({ length: 16 }, (_, m) => ({ ctrlKey: !!(m & 1), metaKey: !!(m & 2), altKey: !!(m & 4), shiftKey: !!(m & 8) }));

function* states() {
  for (let m = 0; m < 1 << FLAGS.length; m++) {
    const s = Object.fromEntries(FLAGS.map((f, i) => [f, !!(m & (1 << i))]));
    if (s.noNudge && !s.inOwn) continue;   // those controls live inside the editor's own UI
    for (const rx of s.x3 ? [0, 84, -84] : [0]) yield { ...s, rx };
  }
}

describe('VE.keys vs the old keydown listener', () => {
  it('resolve_EveryKeyAndContext_SameCallsAsListener', () => {
    const log = [], bad = [];
    let cases = 0, acted = 0;
    for (const s of states()) {
      const h = harness(s, log);
      for (const key of KEYS) for (const mods of MODS) {
        const a = h.old(key, mods), b = h.now(key, mods);
        cases++; if (a) acted++;
        if (a !== b && bad.length < 20) bad.push({ key, mods, s, old: a, now: b });
      }
    }
    expect(bad).toEqual([]);
    expect(cases).toBe(25 * 16 * 3072);
    expect(acted).toBeGreaterThan(0);
  }, 120_000);
});
