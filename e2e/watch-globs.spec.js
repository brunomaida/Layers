import { test, expect } from '@playwright/test';
import { connectEntries, SCREENS } from './folder-helpers.js';

// S2.22d: layers.json › watch globs feed the S2.21 layout-drift probe, so a snapshot mock with no
// data-src still warns when the matching source code is newer than the mock.
const MOCK = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div class="shell" style="width:400px;height:300px;background:#123"><div class="bar" style="height:40px;background:#345">bar</div></div>
</body></html>
`;
const TS = 'export const x = 1;\n';
const manifest = (extra) => JSON.stringify({ name: 'Watch', viewport: { width: 400, height: 300 }, mock: 'layers/mock.html', ...extra });
// the mock is written last so every source starts older than it; `newer` rewrites the ones that must win
const BASE_FILES = (extra) => [
  ['src/ui/other.ts', TS],
  ['docs/note.ts', TS],
  ['node_modules/x/dep.ts', TS],
  ['layers.json', manifest(extra)],
  ['layers/mock.html', MOCK],
];

// `newer` = files rewritten after the mock so their mtime is strictly greater
async function connect(page, files, newer, { ui, badDir = false }) {
  // a directory named `bad` cannot be listed (NotReadableError), as if it vanished or lost permission mid-walk
  if (badDir) await page.addInitScript(() => {
    const orig = FileSystemDirectoryHandle.prototype.entries;
    FileSystemDirectoryHandle.prototype.entries = function () {
      if (this.name === 'bad') return (async function* () { throw new DOMException('unreadable', 'NotReadableError'); })();
      return orig.call(this);
    };
  });
  await connectEntries(page, files, { ui, newer });
}

const banner = (page) => page.locator('[role=status]', { hasText: /Mock mais antigo|mudaram no disco/ });

for (const [ui, on] of SCREENS) {
  test('WatchGlobs_MatchingSourceNewerThanMock_ShowsRestructureBanner' + on, async ({ page }) => {
    await connect(page, BASE_FILES({ watch: ['src/**/*.ts'] }), ['src/ui/other.ts'], { ui });
    await expect(banner(page)).toContainText('Mock mais antigo que a fonte: src/ui/other.ts', { timeout: 5000 });
  });
}

for (const [ui, on] of SCREENS) {
  test('WatchGlobs_SkippedDirNeverScanned_OnlyTheOtherMatchWarns' + on, async ({ page }) => {
    await connect(page, BASE_FILES({ watch: ['**/*.ts'] }), ['docs/note.ts', 'node_modules/x/dep.ts'], { ui });
    await expect(banner(page)).toContainText('Mock mais antigo que a fonte: docs/note.ts', { timeout: 5000 });
    // the banner lists drift[0] + ' +N': a scanned node_modules would add a second file
    await expect(banner(page)).not.toContainText(' +');
  });
}

for (const [ui, on] of SCREENS) {
  test('WatchGlobs_GlobDoesNotReachTheNewerFile_ShowsNoBanner' + on, async ({ page }) => {
    await connect(page, BASE_FILES({ watch: ['src/**/*.ts'] }), ['docs/note.ts', 'node_modules/x/dep.ts'], { ui });
    await page.waitForTimeout(1500);
    await expect(banner(page)).toHaveCount(0);
  });
}

for (const [ui, on] of SCREENS) {
  test('WatchGlobs_NoWatchField_ShowsNoBanner' + on, async ({ page }) => {
    await connect(page, BASE_FILES({}), ['src/ui/other.ts'], { ui });
    await page.waitForTimeout(1500);
    await expect(banner(page)).toHaveCount(0);
  });
}

for (const [ui, on] of SCREENS) {
  test('WatchGlobs_MoreThanCapMatches_ToastsTheOverflow' + on, async ({ page }) => {
    const gen = Array.from({ length: 55 }, (_, i) => ['src/gen/f' + i + '.ts', TS]);
    await connect(page, [...gen, ...BASE_FILES({ watch: ['src/gen/*.ts'] })], [], { ui });
    await expect(page.getByText('watch: 5 arquivos além do teto de 50 ignorados')).toBeVisible({ timeout: 5000 });
  });
}

for (const [ui, on] of SCREENS) {
  test('WatchGlobs_UnreadableSubdirectory_KeepsTheOtherMatches' + on, async ({ page }) => {
    await connect(page, [['src/bad/x.ts', TS], ...BASE_FILES({ watch: ['src/**/*.ts'] })], ['src/ui/other.ts'], { ui, badDir: true });
    await expect(banner(page)).toContainText('Mock mais antigo que a fonte: src/ui/other.ts', { timeout: 5000 });
  });
}

for (const [ui, on] of SCREENS) {
  test('WatchGlobs_NoWatchFieldAndManyCitedSources_NeverToastsWatchOverflow' + on, async ({ page }) => {
    const cited = Array.from({ length: 51 }, (_, i) => `<div class="c${i}" data-src="src/gen/f${i}.ts|.c${i}|1" style="height:2px"></div>`).join('');
    const mock = MOCK.replace('<div class="bar"', cited + '<div class="bar"');
    const files = BASE_FILES({}).map(([rel, text]) => (rel === 'layers/mock.html' ? [rel, mock] : [rel, text]));
    // a toast can be replaced within milliseconds, so record any text that ever mentions it
    await page.addInitScript(() => {
      window.__watchToast = false;
      new MutationObserver(() => { if (document.body && /watch: \d+ arquivos/.test(document.body.innerText)) window.__watchToast = true; }).observe(document, { subtree: true, childList: true, characterData: true });
    });
    await connect(page, files, [], { ui });
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => window.__watchToast)).toBe(false);
  });
}

for (const [ui, on] of SCREENS) {
  test('WatchGlobs_DirectoryDeeperThanTheLimit_ToastsTheCut' + on, async ({ page }) => {
    const deep = 'src/a/b/c/d/e/f/g/h/i/j/deep.ts';
    await connect(page, [[deep, TS], ...BASE_FILES({ watch: ['src/**/*.ts'] })], [], { ui });
    await expect(page.getByText('watch: pastas além de 8 níveis ignoradas')).toBeVisible({ timeout: 5000 });
  });
}
