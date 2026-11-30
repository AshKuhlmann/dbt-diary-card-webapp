// Test helpers: load the real source files into a fake browser / fake Google Apps Script.
import { parseHTML } from 'npm:linkedom@0.18.12';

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
export function bootApp({ entries, config, hash = '', fetchImpl, confirmImpl, userAgent = 'test' } = {}) {
  const { window: dom, document } = parseHTML(read('index.html'));
  const store = new Map();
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
    get href() { return 'https://example.test/app/' + this._hash; },
    set href(v) { this.lastHref = v; },
  };
  const calls = { print: 0, fetch: [] };
  const win = {
    addEventListener: events.addEventListener.bind(events),
    scrollY: 0, scrollTo() {}, print() { calls.print++; }, open() {},
    crypto: globalThis.crypto,
  };
  const navigator = { userAgent, onLine: true, standalone: false };
  const fetch = (url, opts) => {
    if (!opts || !opts.body) return Promise.resolve({ text: () => Promise.resolve(read(url)) }); // plain file download
    calls.fetch.push({ url, body: JSON.parse(opts.body) });
    const res = fetchImpl ? fetchImpl(JSON.parse(opts.body)) : { ok: true, sentTo: 'me@example.com' };
    return Promise.resolve({ json: () => Promise.resolve(res) });
  };
  const confirm = confirmImpl || (() => true);

  const src = read('report.js') + '\n' + read('app.js');
  new Function('window', 'document', 'location', 'navigator', 'localStorage', 'confirm', 'fetch', src)(
    win, document, location, navigator, localStorage, confirm, fetch);

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];
  const app = {
    document, location, calls, $, $$,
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
    entries: () => JSON.parse(store.get('dc.entries') || '{}'),
    config: () => JSON.parse(store.get('dc.config') || '{}'),
  };
  return app;
}

/** Load apps-script/Code.gs with fake Google services. `clock` controls the "current" date/hour. */
export function bootServer(clock = { date: '2026-11-29', hour: 9 }) {
  const props = new Map(), sent = [], triggers = [];
  const P = {
    getProperty: (k) => (props.has(k) ? props.get(k) : null),
    setProperty: (k, v) => props.set(k, String(v)),
    setProperties: (o) => Object.entries(o).forEach(([k, v]) => props.set(k, String(v))),
    getProperties: () => Object.fromEntries(props),
    getKeys: () => [...props.keys()],
    deleteProperty: (k) => props.delete(k),
  };
  const fakes = {
    PropertiesService: { getScriptProperties: () => P },
    ScriptApp: {
      getProjectTriggers: () => triggers,
      deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: (fn) => ({ timeBased: () => ({ everyHours: () => ({ create: () => { const t = { getHandlerFunction: () => fn }; triggers.push(t); return t; } }) }) }),
    },
    MailApp: { sendEmail: (m) => sent.push(m) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'me@example.com' }), getScriptTimeZone: () => 'UTC' },
    Utilities: {
      formatDate: (_d, _tz, f) => (f === 'yyyy-MM-dd' ? clock.date : f === 'H' ? String(clock.hour) : ''),
      newBlob: () => ({ getAs: () => ({ setName() { return this; } }) }),
    },
    ContentService: { createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Logger: { log() {} },
  };
  const names = Object.keys(fakes);
  const api = new Function(...names, read('apps-script/Code.gs') + '\nreturn { doPost, doGet, hourly, setup };')(...names.map((n) => fakes[n]));
  const post = (body) => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  return { ...api, post, props, sent, triggers, clock };
}
