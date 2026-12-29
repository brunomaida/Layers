import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// S12.4a: docs/s12-parity.md lists every function of the S12 inventory and which of them the Light Table already has.
const root = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');

const HEADER = ['Função', 'Grupo', 'Folha', 'Teste na tela nova', 'Situação'];
const table = () => (read('docs/s12-parity.md').split(/^## /m).find((s) => s.startsWith('Layers\n')) || '')
  .split('\n').filter((l) => l.startsWith('|')).map((l) => l.slice(1, -1).split('|').map((c) => c.trim()));
const rows = () => table().slice(2).map((c) => Object.fromEntries(HEADER.map((h, i) => [h, c[i]])));

// The text-spec writes each group as one line, functions apart by ';'. One function there holds a ';' itself.
function inventory() {
  const text = read('docs/text-specs/2026-12-25-s12-light-table-redesign.md');
  const layers = text.split(/^### /m).find((s) => s.startsWith('Layers (58 funções)\n'));
  return [...layers.matchAll(/^- \*\*(.+?):\*\* (.+)\.$/gm)].flatMap(([, group, list]) => list
    .replace('Mostrar só um nível; realce', 'Mostrar só um nível, realce')
    .split(';').map((f) => [f.replace(' (simulado)', '').trim().replace(', realce ao pousar', '; realce ao pousar'), group]));
}

// Titles of the tests in the specs of e2e/ that match: a literal one as it is, a generated one (`Name_${x}`) by its fixed head.
function titles(spec = /\.spec\.js$/) {
  const literal = new Set(), heads = new Set();
  for (const file of fs.readdirSync(path.join(root, 'e2e')).filter((f) => spec.test(f))) {
    for (const [, quote, title] of read(`e2e/${file}`).matchAll(/\btest(?:\.only)?\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) {
      const at = quote === '`' ? title.indexOf('${') : -1;
      if (at < 0) literal.add(title);
      else if (title.slice(0, at).replace(/[ _]+$/, '')) heads.add(title.slice(0, at).replace(/[ _]+$/, ''));
    }
  }
  return { literal, heads, has: (name) => literal.has(name) || heads.has(name) };
}

describe('s12 parity', () => {
  it('Tabela_Layers_TemAsCincoColunas', () => {
    expect(table()[0]).toEqual(HEADER);
    expect(table().filter((cells) => cells.length !== HEADER.length)).toEqual([]);
  });

  it('Funcoes_DaSecaoLayers_SaoAs58DoInventarioSemRepeticao', () => {
    const listed = rows().map((r) => [r['Função'], r.Grupo]);
    expect(listed).toHaveLength(58);
    expect(new Set(listed.map(([f]) => f)).size).toBe(58);
    expect(listed).toEqual(inventory());
  });

  it('Situacao_DeCadaLinha_NaMesaOuSoNaAtual', () => {
    expect(rows().filter((r) => !['na Mesa', 'só na atual'].includes(r['Situação']))).toEqual([]);
    expect(rows().filter((r) => !/^S12\.\d+[a-z]?$/.test(r.Folha))).toEqual([]);
  });

  it('LinhaNaMesa_CitaUmTeste_DoMesaSpec', () => {
    const { has } = titles(/^mesa\.spec\.js$/), here = rows().filter((r) => r['Situação'] === 'na Mesa');
    expect(here.length).toBeGreaterThan(0);
    expect(here.filter((r) => !has(r['Teste na tela nova'].replace(/`/g, '')))).toEqual([]);
  });

  it('Titulos_LiteraisEGerados_NomeInventadoNaoPassa', () => {
    const { has } = titles();
    expect(has('Mesa_ComUi_SoUmaRaiz'), 'a literal title').toBe(true);
    expect(has('Mesa_Fontes_SemRedeExterna'), 'the head of a generated title').toBe(true);
    for (const made of ['Mesa_Inventado_NaoExiste', 'Mesa_Fontes_SemRedeExterna_Outro', 'Mesa_Fontes', '', '—']) expect(has(made), made).toBe(false);
  });
});
