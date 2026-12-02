// Test helpers: load the real source files into a fake browser / fake Google Apps Script.
import { parseHTML } from 'npm:linkedom@0.18.12';
import { createHash, createHmac } from 'node:crypto';

const ROOT = new URL('../', import.meta.url);
export const read = (path) => Deno.readTextFileSync(new URL(path, ROOT));

export function loadReport() {
  return new Function(read('report.js') + '\nreturn DiaryReport;')();
}

export function localDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/**
 * Boot app.js against index.html in a DOM, with fake browser APIs.
 * Returns helpers to click, read, and inspect storage like a user would.
 */
/** Wait until `check()` is truthy (for flows that chain promises, e.g. key generation). */
export async function until(check, ms = 2000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) throw new Error('Timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 5));
  }
}

export function bootApp({ storage, entries, config, hash = '', fetchImpl, confirmImpl, userAgent = 'test', standalone = false, push = false, permission = 'granted', sw = null, onLine = true, clipboard = undefined, viewTransitions = false } = {}) {
  const { window: dom, document } = parseHTML(read('index.html'));
  const store = new Map(Object.entries(storage || {}));
  if (entries) store.set('dc.entries', JSON.stringify(entries));
  if (config) store.set('dc.config', JSON.stringify(config));
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  const events = new EventTarget();
  const location = {
    _hash: hash, lastHref: null, protocol: 'https:',
    get hash() { return this._hash; },
    set hash(v) {
      v = v.startsWith('#') ? v : '#' + v;
      if (v === this._hash) return;
      this._hash = v;
      events.dispatchEvent(new Event('hashchange'));
    },
    replace(url) { this.hash = url.slice(url.indexOf('#')); },
    reloads: 0, reload() { this.reloads++; },
    get href() { return 'https://example.test/app/' + this._hash; },
    set href(v) { this.lastHref = v; },
  };
  const calls = { print: 0, fetch: [], subscribe: null, unsubscribed: 0, posted: [], opened: [], transitions: [] };
  if (viewTransitions) {
    document.startViewTransition = (fn) => {
      calls.transitions.push(document.documentElement.dataset.nav);
      fn();
      return { finished: Promise.resolve() };
    };
  }
  const win = {
    addEventListener: events.addEventListener.bind(events),
    scrollY: 0, scrollTo() {}, print() { calls.print++; }, open(u) { calls.opened.push(u); },
    crypto: globalThis.crypto,
    matchMedia: (q) => ({ matches: q === '(display-mode: standalone)' ? standalone : false }),
  };
  const navigator = { userAgent, onLine, standalone };
  if (clipboard) navigator.clipboard = clipboard;
  if (push || sw) {
    // Fake service worker + push, shaped like Safari's.
    win.Notification = { requestPermission: () => Promise.resolve(permission) };
    win.PushManager = function () {};
    const swEvents = new EventTarget();
    const reg = {
      waiting: sw && sw.waiting ? { postMessage: (m) => calls.posted.push(m) } : null,
      installing: null,
      addEventListener() {},
      update: () => Promise.resolve(),
      pushManager: {
        getSubscription: () => Promise.resolve(null),
        subscribe: (opts) => {
          calls.subscribe = opts;
          return Promise.resolve({
            toJSON: () => ({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'x', auth: 'y' } }),
            unsubscribe: () => { calls.unsubscribed++; return Promise.resolve(true); },
          });
        },
      },
    };
    navigator.serviceWorker = {
      controller: sw && sw.controller ? {} : null,
      register: () => Promise.resolve(reg),
      ready: Promise.resolve(reg),
      addEventListener: swEvents.addEventListener.bind(swEvents),
      emit: (type) => swEvents.dispatchEvent(new Event(type)),
    };
  }
  const fetch = (url, opts) => {
    if (!opts || !opts.body) {
      if (!navigator.onLine) return Promise.reject(new TypeError('offline'));
      return Promise.resolve({ text: () => Promise.resolve(read(url)) }); // plain file download
    }
    calls.fetch.push({ url, body: JSON.parse(opts.body) });
    const res = fetchImpl ? fetchImpl(JSON.parse(opts.body)) : { ok: true, sentTo: 'me@example.com' };
    if (res instanceof Error) return Promise.reject(res); // e.g. the browser blocking a sign-in page
    if (res && res.status) return Promise.resolve({ status: res.status, text: () => Promise.resolve(res.body || '') });
    return Promise.resolve({ status: 200, text: () => Promise.resolve(JSON.stringify(res)) });
  };
  const confirm = confirmImpl || (() => true);

  const src = read('report.js') + '\n' + read('app.js');
  new Function('window', 'document', 'location', 'navigator', 'localStorage', 'confirm', 'fetch', src)(
    win, document, location, navigator, localStorage, confirm, fetch);

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];
  const app = {
    document, location, navigator, calls, $, $$, sw: navigator.serviceWorker,
    text: () => $('#app').textContent.replace(/\s+/g, ' '),
    click(target) {
      const el = typeof target === 'string' ? $(target) : target;
      if (!el) throw new Error('Nothing to click: ' + target);
      el.dispatchEvent(new dom.Event('click', { bubbles: true }));
      return app;
    },
    clickText(text, sel = 'button') {
      const el = $$(sel).find((b) => b.textContent.trim() === text);
      if (!el) throw new Error('No ' + sel + ' with text "' + text + '". Have: ' + $$(sel).map((b) => b.textContent.trim()).join(' | '));
      return app.click(el);
    },
    type(sel, value, eventType = 'input') {
      const el = typeof sel === 'string' ? $(sel) : sel;
      if (el.tagName === 'SELECT') {
        for (const o of el.querySelectorAll('option')) o.getAttribute('value') === value ? o.setAttribute('selected', '') : o.removeAttribute('selected');
      } else {
        el.value = value;
      }
      el.dispatchEvent(new dom.Event(eventType, { bubbles: true }));
      return app;
    },
    go(h) { location.hash = h; return app; },
    emit(type) { events.dispatchEvent(new Event(type)); return app; }, // a window event, e.g. 'pagehide'
    storage: store,
    entries: () => JSON.parse(store.get('dc.entries') || '{}'),
    config: () => JSON.parse(store.get('dc.config') || '{}'),
  };
  return app;
}

export function runHeadScript({ storage = {}, search = '' } = {}) {
  const { document } = parseHTML(read('index.html'));
  const store = new Map(Object.entries(storage));
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const inline = [...document.querySelectorAll('head script')].map((s) => s.textContent).join('\n');
  new Function('document', 'location', 'localStorage', inline)(document, { search }, localStorage);
  return { document, storage: store };
}

/** Load apps-script/Code.gs with fake Google services. `clock` controls the "current" date/hour. */
export function bootServer(clock = { date: '2026-11-29', hour: 9 }) {
  const props = new Map(), sent = [], triggers = [], fetched = [];
  const lock = { busy: false, acquires: 0, releases: 0 };
  let pushCode = 201, pdfFails = false, mailError = null, quotaOnce = false;
  const signed = (bytes) => [...bytes].map((b) => (b > 127 ? b - 256 : b)); // Apps Script returns signed bytes
  const unsigned = (bytes) => Uint8Array.from(bytes, (b) => b & 255);
  const P = {
    getProperty: (k) => (props.has(k) ? props.get(k) : null),
    setProperty: (k, v) => props.set(k, String(v)),
    setProperties: (o) => {
      if (quotaOnce) { quotaOnce = false; throw new Error('Exceeded maximum storage size'); }
      Object.entries(o).forEach(([k, v]) => props.set(k, String(v)));
    },
    getProperties: () => Object.fromEntries(props),
    getKeys: () => [...props.keys()],
    deleteProperty: (k) => props.delete(k),
  };
  const fakes = {
    PropertiesService: { getScriptProperties: () => P },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => { if (lock.busy) return false; lock.acquires++; return true; },
        releaseLock: () => { lock.releases++; },
      }),
    },
    ScriptApp: {
      getProjectTriggers: () => triggers,
      deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: (fn) => ({ timeBased: () => ({ everyHours: () => ({ create: () => { const t = { getHandlerFunction: () => fn }; triggers.push(t); return t; } }) }) }),
    },
    MailApp: { sendEmail: (m) => { if (mailError) throw new Error(mailError); sent.push(m); } },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'me@example.com' }), getScriptTimeZone: () => 'UTC' },
    Utilities: {
      formatDate: (_d, _tz, f) => (f === 'yyyy-MM-dd' ? clock.date : f === 'H' ? String(clock.hour) : ''),
      newBlob: (data) => ({ getBytes: () => signed(new TextEncoder().encode(String(data))), getAs: () => { if (pdfFails) throw new Error('Conversion failed'); return { setName() { return this; } }; } }),
      DigestAlgorithm: { SHA_256: 'sha256' },
      MacAlgorithm: { HMAC_SHA_256: 'sha256' },
      computeDigest: (_alg, bytes) => signed(createHash('sha256').update(unsigned(bytes)).digest()),
      computeHmacSignature: (_alg, value, key) => signed(createHmac('sha256', unsigned(key)).update(unsigned(value)).digest()),
      base64EncodeWebSafe: (bytes) => btoa(String.fromCharCode(...unsigned(bytes))).replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: (str) => signed([...atob(str.replace(/-/g, '+').replace(/_/g, '/'))].map((c) => c.charCodeAt(0))),
    },
    UrlFetchApp: { fetch: (url, opts) => { fetched.push({ url, opts }); return { getResponseCode: () => pushCode }; } },
    ContentService: { createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Logger: { log() {} },
  };
  const names = Object.keys(fakes);
  const api = new Function(...names, read('apps-script/Code.gs') + '\nreturn { doPost, doGet, hourly, authorize, resetConnection, P256 };')(...names.map((n) => fakes[n]));
  const post = (body) => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  return {
    ...api, post, props, sent, triggers, clock, fetched, lock,
    setPushCode: (c) => { pushCode = c; },
    setPdfFails: (v) => { pdfFails = v; },
    setMailError: (v) => { mailError = v; },
    setLockBusy: (v) => { lock.busy = v; },
    setQuotaOnce: (v) => { quotaOnce = v; },
  };
}
