import { test, expect } from '@playwright/test';
import { readNodes } from './tree-helpers.js';
import { act } from './ctx-helpers.js';

// S12.4a: with no data-layers-force anywhere, the rewritten state selectors style the stage exactly as the author's.
for (const fixture of ['student-dashboard', 'traval', 'vcard-portfolio', 'plain-admin', 'pico-css', 'marketview']) {
  test(`Force_SemMarca_EstiloIgual ${fixture}`, async ({ page }) => {
    await page.goto(`/?layers=fixtures/${fixture}/`);
    await readNodes(page);
    await act(page);
    await page.mouse.move(0, 0);
    const got = await page.evaluate(() => {
      const host = window.__logic.pageRef.current, html = host.shadowRoot.innerHTML;
      const count = (list) => [...list].reduce((n, r) => n + 1 + (r.cssRules ? count(r.cssRules) : 0), 0);
      let swapped = 0;
      // each copy stands alone in the host's place, so both are laid out under the same conditions
      const read = (swap) => {
        const copy = host.cloneNode(false), root = copy.attachShadow({ mode: 'open' });
        root.innerHTML = html;
        if (swap) root.querySelectorAll('style').forEach((s) => {
          s.textContent = s.textContent.replace(/:is\(:([\w-]+), \[data-layers-force~="[\w-]+"\]\)/gi, (_, name) => { swapped++; return ':' + name; });
        });
        // running animations and transitions would read differently on two copies
        const still = document.createElement('style');
        still.textContent = '*, *::before, *::after { animation: none !important; transition: none !important; }';
        root.append(still);
        host.replaceWith(copy);
        const rules = [...root.querySelectorAll('style')].map((s) => (s.sheet ? count(s.sheet.cssRules) : 0));
        const styles = [...root.querySelectorAll('*')].filter((el) => el.localName !== 'style').flatMap((el) => ['', '::before', '::after'].map((pseudo) => {
          const cs = getComputedStyle(el, pseudo || null);
          return { tag: el.localName + pseudo, props: Object.fromEntries([...cs].map((p) => [p, cs.getPropertyValue(p)])) };
        }));
        copy.replaceWith(host);
        return { rules, styles };
      };
      const marked = read(false), plain = read(true), diffs = [];
      marked.styles.forEach((el, i) => Object.keys(el.props).forEach((p) => {
        if (el.props[p] !== plain.styles[i].props[p]) diffs.push([i, el.tag, p, el.props[p], plain.styles[i].props[p]]);
      }));
      return { swapped, rules: [marked.rules, plain.rules], sizes: [marked.styles.length, plain.styles.length], diffs: diffs.slice(0, 5) };
    });
    expect(got.swapped, 'rewritten state selectors').toBeGreaterThan(0);
    expect(got.rules[0]).toEqual(got.rules[1]);
    expect(got.sizes[0]).toBe(got.sizes[1]);
    expect(got.diffs).toEqual([]);
  });
}
