// The service worker: offline cache, the "Update" flow, and reminder notifications.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { read } from './helpers.js';

function bootSW({ cached = {}, cacheNames = ['diary-card-old'], scope = 'https://example.test/app/', failFetch = false } = {}) {
  const listeners = {}, log = { added: [], deleted: [], skipped: 0, shown: [], opened: [], focused: 0, matched: [] };
  let windows = [];
  const self = {
    location: { origin: 'https://example.test' },
    addEventListener: (t, fn) => { listeners[t] = fn; },
    skipWaiting: () => { log.skipped++; },
    clients: {
      claim: () => Promise.resolve(),
      matchAll: () => Promise.resolve(windows),
      openWindow: (u) => { log.opened.push(u); return Promise.resolve(); },
    },
    registration: { scope, showNotification: (title, opts) => { log.shown.push({ title, ...opts }); return Promise.resolve(); } },
  };
  const caches = {
    open: () => Promise.resolve({ addAll: (reqs) => { log.added.push(...reqs); return Promise.resolve(); } }),
    keys: () => Promise.resolve(cacheNames),
    delete: (k) => { log.deleted.push(k); return Promise.resolve(true); },
    match: (req, opts) => {
      log.matched.push({ req, opts });
      const key = typeof req === 'string' ? req : new URL(req.url).pathname;
      return Promise.resolve(cached[key] || null);
    },
  };
  class Req { constructor(url, init) { this.url = url; this.cache = init && init.cache; this.method = 'GET'; } }
  const fetch = (req) => failFetch ? Promise.reject(new TypeError('offline')) : Promise.resolve('network:' + req.url);
  new Function('self', 'caches', 'Request', 'fetch', read('sw.js'))(self, caches, Req, fetch);
  const fire = async (type, extra = {}) => {
    let waited = null, responded = null;
    listeners[type]({ ...extra, waitUntil: (p) => { waited = p; }, respondWith: (p) => { responded = p; } });
    await waited;
    return responded && (await responded);
  };
  return { fire, log, setWindows: (w) => { windows = w; } };
}

Deno.test('install downloads fresh copies of every file and waits for the user to update', async () => {
  const sw = bootSW();
  await sw.fire('install');
  assert(sw.log.added.length >= 9);
  assert(sw.log.added.every((r) => r.cache === 'reload'), 'bypasses the browser cache so updates are real');
  assertEquals(sw.log.skipped, 0, 'does not take over until you tap Update');
  await sw.fire('message', { data: 'skip-waiting' });
  assertEquals(sw.log.skipped, 1);
});

Deno.test('activate removes old versions of this app only (leaves sibling origin caches alone)', async () => {
  const sw = bootSW({ cacheNames: ['diary-card-old', 'diary-card-older', 'other-app-v1'] });
  await sw.fire('activate');
  assertEquals(sw.log.deleted, ['diary-card-old', 'diary-card-older']);
});

Deno.test('serves from the cache first (works offline), falls back to network', async () => {
  const sw = bootSW({ cached: { '/app.js': 'cached:app.js' } });
  assertEquals(await sw.fire('fetch', { request: { method: 'GET', url: 'https://example.test/app.js' } }), 'cached:app.js');
  assertEquals(await sw.fire('fetch', { request: { method: 'GET', url: 'https://example.test/new.png' } }), 'network:https://example.test/new.png');
  assertEquals(await sw.fire('fetch', { request: { method: 'GET', url: 'https://script.google.com/x' } }), null, 'leaves other sites alone');
});

Deno.test('a push shows one friendly reminder that replaces older ones', async () => {
  const sw = bootSW();
  await sw.fire('push');
  const n = sw.log.shown[0];
  assert(n.title.length > 3 && n.body.length > 10);
  assertEquals(n.tag, 'diary-reminder');
  assertEquals(n.icon, 'icons/icon-192.png');
});

Deno.test('tapping a reminder opens the app (or focuses it if already open)', async () => {
  const sw = bootSW();
  let closed = 0;
  await sw.fire('notificationclick', { notification: { close: () => closed++ } });
  assertEquals([closed, sw.log.opened], [1, ['./']]);

  const open = bootSW();
  let focused = 0;
  open.setWindows([{ url: 'https://example.test/app/', focus: () => { focused++; return Promise.resolve(); } }]);
  await open.fire('notificationclick', { notification: { close() {} } });
  assertEquals([focused, open.log.opened.length], [1, 0]);
});

Deno.test('fetch scopes cache lookups to this app cache; notificationclick ignores sibling apps on the same origin', async () => {
  const sw = bootSW({ cached: { './': 'cached:index' }, failFetch: true });
  const res = await sw.fire('fetch', { request: { method: 'GET', mode: 'navigate', url: 'https://example.test/app/?look=skeuo' } });
  assertEquals(res, 'cached:index');
  assert(sw.log.matched.every((m) => m.opts && m.opts.cacheName && m.opts.cacheName.startsWith('diary-card-')), 'matches only within this app cache');
  assertEquals(sw.log.matched[0].opts.ignoreSearch, true);

  let otherFocused = 0;
  sw.setWindows([{ url: 'https://example.test/other-repo/', focus: () => { otherFocused++; return Promise.resolve(); } }]);
  await sw.fire('notificationclick', { notification: { close() {} } });
  assertEquals([otherFocused, sw.log.opened], [0, ['./']], 'does not focus a sibling app tab');
});
