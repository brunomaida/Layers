// Fault injection on the File System Access calls. Call `faults` after connecting, and switch it off
// (`faults(page, null)`) before readDisk/listDisk: those helpers go through the same wrapped calls.
// Counted calls are kept in window.__faultOps as { op, name }, so __faultOps[at - 1] is the one hit.
// The page also gets window.__armFaults(cfg), to arm from inside an app call.

// faults(page, { at, mode: 'throw' | 'hang', only, error, sticky }) re-arms and restarts the count; faults(page, null) switches off.
export async function faults(page, cfg) {
  await page.evaluate(install);
  await page.evaluate((cfg) => window.__armFaults(cfg), cfg);
}

function install() {
  if (window.__armFaults) return;
  let cfg = null, count = 0;
  const names = new WeakMap(); // a writable stream has no name: taken from the handle that opened it
  window.__faultOps = [];
  window.__armFaults = (next) => { cfg = next; count = 0; window.__faultOps = []; };
  // an own wrapper on the subclass prototype: close and move are inherited and stay untouched on the parent
  const wrap = (proto, op, nameOf, after) => {
    const orig = proto[op];
    if (typeof orig !== 'function') return; // not in this engine: the app must keep seeing it missing
    proto[op] = function (...args) {
      const name = nameOf(this, args);
      if (cfg && (!cfg.only || cfg.only.includes(op))) {
        window.__faultOps.push({ op, name });
        if (++count === cfg.at || (cfg.sticky && count > cfg.at)) { // sticky: a full disk, every counted op from `at` on fails
          if (cfg.mode === 'hang') return new Promise(() => {});
          return Promise.reject(new DOMException('injected', cfg.error || 'NotReadableError'));
        }
      }
      const out = orig.apply(this, args);
      return after ? out.then((v) => after(v, name)) : out;
    };
  };
  const self = (h) => h.name, arg = (h, a) => a[0], stream = (s) => names.get(s);
  const dir = FileSystemDirectoryHandle.prototype, file = FileSystemFileHandle.prototype, writable = FileSystemWritableFileStream.prototype;
  wrap(dir, 'getFileHandle', arg);
  wrap(dir, 'removeEntry', arg);
  wrap(file, 'getFile', self);
  wrap(file, 'createWritable', self, (w, name) => { names.set(w, name); return w; });
  wrap(file, 'move', self);
  wrap(writable, 'write', stream);
  wrap(writable, 'close', stream);
}
