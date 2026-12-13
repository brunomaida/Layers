// Puts the VE editor inside a plain HTML file (one file out), or takes it out.
//   node ve/tools/ve-inject.mjs <page.html> -o <out.html> [--state <f.json> [--from <list.json>]] [--force] [--config <f.json>] [--key <name>]
//   node ve/tools/ve-inject.mjs <page.html> -o <out.html> --remove
//   node ve/tools/ve-inject.mjs <page.html> --extract-state     the embedded state on stdout, null if none
// Exit: 0 done, 2 invalid input or usage (nothing written).
import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

await import('../ve-runtime.js'); await import('../ve-editor.js');
const { VE } = globalThis;

const USAGE = 'uso: ve-inject.mjs <página.html> -o <saída.html> [--state <arq.json> [--from <lista.json>]] [--force] [--config <arq.json>] [--key <nome>]\n     ve-inject.mjs <página.html> -o <saída.html> --remove\n     ve-inject.mjs <página.html> --extract-state';
const BEGIN = '<!-- ve:begin -->', END = '<!-- ve:end -->';
const HOST = ['root', 'pages', 'own', 'models', 'scopes'];   // the config fields the page's author sets; key and consumed are the command's
const isState = (x) => [2, 3, 4].includes(x?.v);
const ENVELOPES = ['ve-changes/1', 'bm-site-edits/1'];
const SHAPE = /^<!-- ve:begin -->\r?\n<script type="application\/json" id="ve-config">[\s\S]*\r?\n<!-- ve:end -->$/;   // as written, CRLF or not
const OPAQUE = /<!--(?:-?>|[\s\S]*?(?:--!?>|$))|<(script|style)(?=[\s/>])[\s\S]*?(?:<\/\1(?=[\s/>])[^>]*>|$)/gi;   // comments, scripts, styles
const mask = (html) => html.replace(OPAQUE, (m) => ' '.repeat(m.length));   // same length: an index in the mask fits the page
const json = (x) => JSON.stringify(x).replace(/[^\x00-\x3b\x3d-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));   // "<" and non-ASCII
const slug = (name) => name.replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

function split(html) {   // the page without the block, and the block (null = none)
  const parts = (m) => html.split(m).length - 1, i = html.indexOf(BEGIN), j = html.indexOf(END);
  if (i < 0 && j < 0) return { page: html, block: null };
  if (parts(BEGIN) !== 1 || parts(END) !== 1 || j < i) throw new Error('marcador ve:begin / ve:end órfão ou repetido');
  const end = j + END.length, eol = /^\r?\n/.exec(html.slice(end, end + 2))?.[0] ?? '';
  const block = html.slice(i, end);
  if (!SHAPE.test(block)) throw new Error('marcador ve:begin / ve:end fora de um bloco ve');   // page text, never cut
  return { page: html.slice(0, i) + html.slice(end + eol.length), block };
}

function data(block, id) {
  const m = new RegExp(`<script\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(block);
  return m ? JSON.parse(m[1]) : null;
}

export const remove = (html) => split(html).page;

export function extractState(html) {
  const { block } = split(html);
  return block === null ? null : data(block, 've-state');
}

function declaresUtf8(page) {   // a BOM or the first meta charset outside comments, scripts and styles
  if (page.charCodeAt(0) === 0xfeff) return true;
  const bare = mask(page);
  return /^utf-?8$/i.test(/<meta\b[^>]*?[\s;"'/]charset\s*=\s*["']?\s*([\w-]+)/i.exec(bare)?.[1] ?? '');
}

function sources() {
  return ['ve-editor.css', 've-editor.js', 've-runtime.js', 'adapters/generic.js'].map((f) => {
    const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    if (/<\/script|<!--/i.test(s)) throw new Error(`${f}: tem "</script" ou "<!--" e não pode ir inline`);
    return s;
  });
}

function check({ state, from, config }) {   // the shapes of what was read; returns the state to embed, if one was given
  const given = state == null ? null : isState(state) ? state : ENVELOPES.includes(state.format) ? state.state : null;
  if (state != null && !isState(given)) throw new Error('--state: não é um estado VE (v 2, 3 ou 4) nem um objeto com "state" assim');
  if (from != null && (from.format !== 've-changes/1' || typeof from.exportedAt !== 'string')) throw new Error('--from: não é uma exportação ve-changes/1');
  if (from != null && state == null) throw new Error('--from: exige --state');
  if (config != null && (typeof config !== 'object' || Array.isArray(config))) throw new Error('config: não é um objeto JSON');
  return given;
}

function durable(state) {   // a page is what visitors get: draft site texts (tx and their originals) are never embedded
  if (!state?.tx) return state;
  const { tx, ...out } = state;
  if (out.orig) out.orig = Object.fromEntries(Object.entries(out.orig).filter(([k]) => !k.startsWith('tx|')));
  return out;
}

export function inject(html, o) {
  const given = check(o), { page, block: mine } = split(html);
  const block = mine ?? split(o.prior ?? '').block;   // what is embedded now: the input's block, else the existing output's
  const kept = block === null ? {} : data(block, 've-config') ?? {};
  const embedded = () => (block === null ? null : durable(data(block, 've-state')));
  const state = durable(given) ?? embedded();

  const base = o.from?.base ?? o.state?.base;
  if (base != null && !o.force) {
    const { form } = VE.review, now = embedded();
    if (base !== VE.hsh(form(now)) && form(state) !== form(now)) throw new Error('exportação velha: o estado embutido mudou desde ela (--force grava assim mesmo)');
  }

  const key = o.key ?? kept.key ?? slug(o.name);
  if (!key) throw new Error('chave vazia: informe --key');
  const list = o.from ?? (o.state?.format === 've-changes/1' ? o.state : null);
  const consumed = list ? list.exportedAt : given ? undefined : kept.consumed;
  const host = o.config ?? kept;
  const config = { key, consumed, ...Object.fromEntries(HOST.map((k) => [k, host[k]])) };

  if (!declaresUtf8(page)) throw new Error('a página não declara UTF-8 (BOM ou <meta charset="utf-8">)');
  const at = [...mask(page).matchAll(/<\/body\s*>/gi)].at(-1)?.index;
  if (at === undefined) throw new Error('a página não tem </body>');

  const notes = [];
  if (!given && state !== null) notes.push(`estado herdado do bloco ${mine === null ? 'do arquivo de saída existente' : 'da entrada'}`);
  const ignored = Object.keys(o.config ?? {}).filter((k) => !HOST.includes(k));
  if (ignored.length) notes.push(`config: campos ignorados: ${ignored.join(', ')}`);

  const [css, editor, runtime, adapter] = sources();
  const out = [BEGIN,
    `<script type="application/json" id="ve-config">${json(config)}</script>`,
    ...(state === null ? [] : [`<script type="application/json" id="ve-state">${json(state)}</script>`]),
    `<script type="text/plain" id="ve-src-css">${css}</script>`,
    `<script type="text/plain" id="ve-src-js">${editor}</script>`,
    `<script>${runtime}</script>`,
    `<script>${adapter}</script>`,
    END, ''].join('\n');
  return { html: page.slice(0, at) + out + page.slice(at), notes };   // by position: the editor's "$$" would break a replace
}

const decode = (path, ignoreBOM) => new TextDecoder('utf-8', { fatal: true, ignoreBOM }).decode(readFileSync(path));
const readPage = (path) => decode(path, true);   // the BOM stays in the text: --remove gives the same bytes back

function readObject(path) {
  if (path === undefined) return null;
  const x = JSON.parse(decode(path, false));
  if (!x || typeof x !== 'object') throw new Error(`${path}: não é um objeto JSON`);   // null would read as "not given"
  return x;
}

function reverts(input, output, state, from) {   // an old injected copy as input would put its layer back over the output's
  if (output === null || split(input).block === null || split(output).block === null) return false;
  if (state !== null && (from?.base ?? state.base) == null) return false;   // a raw state without base is the owner's word
  return VE.review.form(extractState(input)) !== VE.review.form(extractState(output));
}

function run(args) {
  const text = { type: 'string' }, flag = { type: 'boolean' };
  const { values: v, positionals } = parseArgs({ args, allowPositionals: true, options: { out: { ...text, short: 'o' }, state: text, from: text, force: flag, config: text, key: text, remove: flag, 'extract-state': flag } });
  const injecting = ['state', 'from', 'force', 'config', 'key'].some((k) => v[k] !== undefined), extract = v['extract-state'];
  if (positionals.length !== 1 || (extract ? v.out !== undefined || v.remove || injecting : !v.out || (v.remove && injecting))) throw new Error(USAGE);
  const [input] = positionals, html = readPage(input);
  if (extract) { process.stdout.write(JSON.stringify(extractState(html)) + '\n'); return; }
  if (v.remove) { writeFileSync(v.out, remove(html)); return; }
  const state = readObject(v.state), from = readObject(v.from), prior = existsSync(v.out) ? readPage(v.out) : null;
  const result = inject(html, { state, from, config: readObject(v.config), force: v.force, key: v.key, name: basename(input), prior });
  if (!v.force && reverts(html, prior, state, from)) throw new Error('o estado embutido na entrada difere do que está no arquivo de saída: use uma entrada limpa (--remove) ou --force');
  writeFileSync(v.out, result.html);
  process.stderr.write(result.notes.map((n) => `ve-inject: ${n}\n`).join(''));
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {   // imported by the tests: no CLI
  try { run(process.argv.slice(2)); } catch (e) {
    process.stderr.write(`ve-inject: ${e.message}\n`);
    process.exitCode = 2;
  }
}
