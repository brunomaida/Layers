// Trims a published VE layer (style.json) of what a ve-changes/1 list says is in the source. Writes to stdout only.
//   node ve/tools/ve-trim.mjs <style.json> <aplicadas.json>     state on stdout, one "why rid" per kept entry on stderr
//   node ve/tools/ve-trim.mjs --list <style.json> --media "d=<query>,m=<query>"     the list of everything published
// Exit: 0 done, 1 entries were kept (the state is still written), 2 invalid input or usage (nothing on stdout).
import { readFileSync } from 'node:fs';

const USAGE = 'uso: ve-trim.mjs <style.json> <aplicadas.json>\n     ve-trim.mjs --list <style.json> --media "d=<consulta>,m=<consulta>"';
const readJson = (path) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path)));   // drops a BOM, refuses other encodings

function readState(path) {
  const state = readJson(path);
  if (![2, 3, 4].includes(state?.v)) throw new Error(`${path}: não é um estado VE (v 2, 3 ou 4)`);   // norm() would read anything as empty
  return state;
}

function run(args, { review, norm }) {
  if (args[0] === '--list') {
    const [, path, flag, value] = args, media = /^d=(.+?),\s*m=(.+)$/.exec(value || '');   // a query may hold commas
    if (args.length !== 4 || flag !== '--media' || !media) throw new Error(USAGE);
    const pub = norm(readState(path));   // diff() needs every bag
    delete pub.tx;   // draft only: a published state that carries it is a host error, and there is nothing to apply from it
    return { out: review.list(null, pub, review.diff(null, pub), { d: media[1], m: media[2] }), kept: [] };
  }
  if (args.length !== 2) throw new Error(USAGE);
  const state = readState(args[0]), applied = readJson(args[1]);
  if (applied?.format !== 've-changes/1' || !Array.isArray(applied.changes)) throw new Error(`${args[1]}: não é uma lista ve-changes/1`);
  const { state: out, kept } = review.trim(state, applied);
  return { out, kept };
}

try {
  await import('../ve-runtime.js'); await import('../ve-editor.js');
  const { out, kept } = run(process.argv.slice(2), globalThis.VE);
  process.stderr.write(kept.map((k) => `${k.why} ${k.rid}\n`).join(''));
  process.stdout.write(JSON.stringify(out) + '\n');
  process.exitCode = kept.length ? 1 : 0;   // never process.exit(): it can cut a piped stdout
} catch (e) {
  process.stderr.write(`ve-trim: ${e.message}\n`);
  process.exitCode = 2;   // an uncaught error would exit 1, which means "state written"
}
