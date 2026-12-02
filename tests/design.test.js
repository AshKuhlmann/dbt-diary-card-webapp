// Guardrails that keep the app consistent, simple and shippable as it changes.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { read, runHeadScript } from './helpers.js';

const css = read('styles.css');
const app = read('app.js');
const html = read('index.html');
const report = read('report.js');

// Strip the token blocks (`:root { ... }`, including the dark-mode one) so we can check everything else.
const cssOutsideTokens = css.replace(/:root[^{]*\{[^}]*\}/g, '');

Deno.test('colors come only from design tokens', () => {
  const hex = cssOutsideTokens.replace(/url\("data:[^"]*"\)/g, '').match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assertEquals(hex, [], 'use a var(--token) instead of a raw color');
  assert(!/#[0-9a-fA-F]{6}\b/.test(app), 'app.js should not hard-code colors; put them in styles.css');
});

Deno.test('dark mode defines the same tokens as light mode', () => {
  const [light, dark] = [...css.matchAll(/:root[^{]*\{([^}]*)\}/g)].map((m) => new Set([...m[1].matchAll(/(--[\w-]+):/g)].map((x) => x[1])));
  const colorTokens = ['--bg', '--surface', '--fill', '--fill-press', '--ink', '--ink-2', '--ink-3', '--line', '--line-strong', '--accent', '--accent-ink', '--accent-soft', '--accent-press', '--bar', '--m-mind', '--m-dt', '--m-ie', '--m-er', '--m-other'];
  for (const t of colorTokens) {
    assert(light.has(t), `light mode is missing ${t}`);
    assert(dark.has(t), `dark mode is missing ${t}`);
  }
});

Deno.test('type scale: only the agreed font sizes', () => {
  const allowed = new Set([12, 13, 14, 15, 16, 17, 20, 24, 28, 30]);
  const used = [...css.matchAll(/font-size:\s*(\d+)px/g)].map((m) => +m[1]);
  const off = used.filter((n) => !allowed.has(n));
  assertEquals(off, [], 'add new sizes to the scale deliberately, not ad hoc');
});

Deno.test('corner radii use the radius tokens', () => {
  const radii = [...css.matchAll(/border-radius:\s*([^;]+);/g)].map((m) => m[1].trim());
  const off = radii.filter((r) => r !== '50%' && !/^var\(--r-(xs|sm|md|lg|pill)\)$/.test(r));
  assertEquals(off, []);
});

Deno.test('no emoji in the interface (icons come from the line icon set)', () => {
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}\u{274C}]/u;
  for (const [name, src] of [['app.js', app], ['index.html', html], ['report.js', report], ['styles.css', css]]) {
    const hit = src.match(emoji);
    assert(!hit, `${name} contains an emoji: ${hit && hit[0]}`);
  }
});

Deno.test('every icon used exists, and every icon defined is used', () => {
  const defined = new Set([...app.matchAll(/^\s{4}(\w+): '</gm)].map((m) => m[1]));
  const used = new Set([
    ...[...app.matchAll(/icon\('(\w+)'\)/g)].map((m) => m[1]),
    ...[...app.matchAll(/listItem\('[^']*', '(\w+)'/g)].map((m) => m[1]),
    ...[...app.matchAll(/\['\w+', '#\/[^']*', '(\w+)'/g)].map((m) => m[1]), // sidebar links
    ...[...(app.match(/MODULE_ICON = \{([^}]*)\}/)[1]).matchAll(/'(\w+)'/g)].map((m) => m[1]),
  ]);
  for (const u of used) assert(defined.has(u), `icon('${u}') is not defined`);
  for (const d of defined) assert(used.has(d), `icon '${d}' is defined but never used`);
});

Deno.test('every button action has a handler', () => {
  const actions = new Set([...app.matchAll(/data-action="([\w-]+)"/g)].map((m) => m[1]));
  for (const a of actions) assert(app.includes(`    '${a}': function (`), `data-action="${a}" has no handler`);
});

Deno.test('every CSS class used in the markup is styled (catches typos)', () => {
  const styled = new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
  const usedInApp = new Set();
  for (const m of app.matchAll(/class="([^"]+)"/g)) {
    const literal = m[1].replace(/\S*'\s*\+.*?\+\s*'\S*/g, ' '); // drop dynamic parts like ' + cls + '
    for (const c of literal.split(/\s+/)) if (/^[a-z][\w-]*$/.test(c)) usedInApp.add(c);
  }
  // state/semantic classes that are only meaningful in combination
  const stateOnly = new Set(['txt', 'center', 'label', 'num', 'tick', 'chev', 'date', 'q-head', 'run-l', 'run-r']);
  const missing = [...usedInApp].filter((c) => !styled.has(c) && !stateOnly.has(c));
  assertEquals(missing, []);
});

Deno.test('offline cache lists real files, and every page asset is cached', () => {
  const files = [...read('sw.js').matchAll(/'([^']+\.(?:html|css|js|webmanifest|svg|png))'/g)].map((m) => m[1]);
  for (const f of files) Deno.statSync(new URL('../' + f, import.meta.url));
  for (const ref of [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1])) {
    assert(files.includes(ref), `${ref} is used by index.html but not cached for offline use`);
  }
  for (const m of ['manifest.webmanifest', 'manifest-skeuo.webmanifest']) {
    assert(files.includes(m), `${m} is not cached`);
    for (const icon of JSON.parse(read(m)).icons) assert(files.includes(icon.src), `${icon.src} (from ${m}) is not cached`);
  }
  // Files the theme switch points at (index.html's inline script and app.js) must be cached too.
  for (const f of [...(html + app).matchAll(/'((?:icons\/[\w-]+|manifest[\w-]*)\.(?:svg|png|webmanifest))'/g)].map((m) => m[1])) {
    assert(files.includes(f), `${f} is used by the theme switch but not cached`);
  }
});

Deno.test('build is up to date: Code.gs matches its sources and sw.js has the current version', async () => {
  const { buildCodeGs, cacheVersion } = await import('../scripts/build.js');
  assertEquals(read('apps-script/Code.gs'), buildCodeGs(), 'run `deno task build`');
  const stamped = read('sw.js').match(/var CACHE = 'diary-card-([^']*)';/)[1];
  assertEquals(stamped, await cacheVersion(), 'app files changed: run `deno task build` so phones get the update prompt');
});

Deno.test('phone basics: viewport, home-screen app tags, safe areas, 16px inputs (no iOS zoom)', () => {
  assert(html.includes('viewport-fit=cover'));
  assert(html.includes('apple-mobile-web-app-capable'));
  assert(html.includes('apple-touch-icon'));
  assert(css.includes('env(safe-area-inset-bottom)'));
  const inputRule = css.match(/textarea, input\[type=text\][^{]*\{([^}]*)\}/);
  assert(inputRule && /font-size:\s*16px/.test(inputRule[1]), 'inputs under 16px make iOS zoom in');
});

Deno.test('license: AGPL-3.0 text present and every source file keeps its notice', () => {
  assert(read('LICENSE').includes('GNU AFFERO GENERAL PUBLIC LICENSE'));
  for (const f of ['app.js', 'report.js', 'sw.js', 'styles.css', 'index.html', 'apps-script/server.gs', 'scripts/build.js']) {
    assert(read(f).includes('SPDX-License-Identifier: AGPL-3.0-or-later'), f + ' is missing its license notice');
  }
});

Deno.test('print layout hides chrome (including desktop sidebar and update banner) and resets body grid', () => {
  const printBlock = css.match(/@media print\s*\{([\s\S]*?)\n\}/);
  assert(printBlock, '@media print block exists');
  const body = printBlock[1];
  for (const sel of ['#app', '#side', '#update', '#toast', '.bar']) {
    assert(body.includes(sel), `@media print must hide ${sel}`);
  }
  assert(/body\s*\{[^}]*display:\s*block/.test(body), '@media print resets desktop grid to block');
});

Deno.test('accessibility and contrast guardrails: no aria-live on <main>, readable dark-mode late days', () => {
  assert(!/<main[^>]*aria-live/.test(html), '<main> must not use aria-live (causes full-page re-reads on every tap)');
  const lateRule = css.match(/^\.cal-day\.done\.late\s*\{([^}]*)\}/m);
  assert(lateRule, '.cal-day.done.late rule exists');
  assert(!lateRule[1].includes('var(--accent-press)'), 'var(--accent-press) has low contrast on late days in dark mode');
  assert(lateRule[1].includes('var(--ink)'), '.cal-day.done.late uses var(--ink) for contrast in both light and dark modes');
});

Deno.test('skeuomorphic Home Screen launch: manifest start_url, pre-paint theme-color, and respecting opt-out', () => {
  const skeuoManifest = JSON.parse(read('manifest-skeuo.webmanifest'));
  assertEquals(skeuoManifest.start_url, './?look=skeuo');

  const fresh = runHeadScript({ search: '?look=skeuo' });
  assertEquals(fresh.document.documentElement.getAttribute('data-theme'), 'skeuo');
  assertEquals(JSON.parse(fresh.storage.get('dc.config')).skeuo, true);
  const metas = [...fresh.document.querySelectorAll('meta[name="theme-color"]')];
  assert(metas.every((m) => m.getAttribute('content') === '#9a6a3f' && m.getAttribute('data-default')), 'updates theme-color before first paint');

  const optedOut = runHeadScript({ storage: { 'dc.config': JSON.stringify({ skeuo: false }) }, search: '?look=skeuo' });
  assertEquals(optedOut.document.documentElement.getAttribute('data-theme'), null, 'does not override an explicit opt-out');
  assertEquals(JSON.parse(optedOut.storage.get('dc.config')).skeuo, false);
});
