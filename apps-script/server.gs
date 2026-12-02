/*
 * DBT Diary Card
 * Copyright (C) 2026 Ash Kuhlmann
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This program is free software: you can redistribute it and/or modify it under the terms of the
 * GNU Affero General Public License as published by the Free Software Foundation, either version 3
 * of the License, or (at your option) any later version. See the LICENSE file for details.
 */
/*
 * DBT Diary Card — auto-email helper (Google Apps Script)
 * --------------------------------------------------------
 * Runs for free in YOUR Google account. It:
 *   1. receives your diary entries from the app (backup + so it can email them),
 *   2. emails your weekly card to your therapist before each session,
 *   3. (optional) emails YOU a reminder if you haven't filled out today's card.
 *
 * Setup: see README.md ("Turn on auto-email"). You never need to edit this file.
 */

var KEEP_DAYS = 200; // older entries are removed from this backup

var MAX_ENTRY_BYTES = 9000;       // Apps Script stores at most 9 KB per value
var CLAIM_MINUTES = 15;           // after resetConnection, how long a new device has to connect

// ---------------- run from the editor ----------------
function authorize() {
  // Run this (▶ Run) if Google says the helper needs permission. It asks for access and starts the hourly timer.
  ensureTrigger_();
  Logger.log('All set. Permission granted for ' + Session.getEffectiveUser().getEmail() + '.');
}

function resetConnection() {
  // Run this (▶ Run) if the app says this helper is linked to a different device, e.g. after removing the app
  // from the Home Screen. Your backed-up entries are kept. For the next few minutes, the first app to connect
  // takes over; after that the helper locks again.
  var p = props_();
  p.deleteProperty('secret');
  p.setProperty('claimUntil', String(Date.now() + CLAIM_MINUTES * 60e3));
  Logger.log('Done. Within ' + CLAIM_MINUTES + ' minutes, tap Connect in the app. Your backed-up entries will come back.');
}

// ---------------- storage ----------------
function props_() { return PropertiesService.getScriptProperties(); }
function isDay_(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')); }
function withLock_(fn, optional) {
  var lock = typeof LockService !== 'undefined' && LockService && LockService.getScriptLock ? LockService.getScriptLock() : null;
  if (lock && !lock.tryLock(10000)) {
    if (optional) return null;
    throw new Error('Helper is busy. Try again in a moment.');
  }
  try { return fn(); } finally { if (lock) lock.releaseLock(); }
}
function getConfig_() { var c = props_().getProperty('config'); return c ? JSON.parse(c) : null; }
function getEntries_() {
  var all = props_().getProperties(), out = {};
  Object.keys(all).forEach(function (k) { if (k.indexOf('e:') === 0) out[k.slice(2)] = JSON.parse(all[k]); });
  return out;
}
// Returns the days that were too big to store, so one oversized day can't block every other day's backup.
function saveEntries_(entries, tz) {
  var batch = {}, tooBig = [];
  Object.keys(entries || {}).forEach(function (d) {
    if (!isDay_(d) || !entries[d] || typeof entries[d] !== 'object') return;
    var v = JSON.stringify(entries[d]);
    if (Utilities.newBlob(v).getBytes().length > MAX_ENTRY_BYTES) tooBig.push(d); else batch['e:' + d] = v; // bytes, not characters
  });
  if (Object.keys(batch).length) {
    try {
      props_().setProperties(batch);
    } catch (err) {
      // Apps Script PropertiesService has a 500 KB total quota: if full, trim older backups to 60 days and retry once.
      prune_(tz, 60);
      props_().setProperties(batch);
    }
  }
  return tooBig;
}
function prune_(tz, keepDays) {
  var cutoff = DiaryReport.addDays(today_(tz), -(keepDays || KEEP_DAYS));
  var p = props_();
  p.getKeys().forEach(function (k) { if (k.indexOf('e:') === 0 && k.slice(2) < cutoff) p.deleteProperty(k); });
}
function today_(tz) { return Utilities.formatDate(new Date(), tz || Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function hour_(tz) { return +Utilities.formatDate(new Date(), tz || Session.getScriptTimeZone(), 'H'); }

function ensureTrigger_() {
  var ok = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'hourly'; });
  if (!ok) ScriptApp.newTrigger('hourly').timeBased().everyHours(1).create();
}

// ---------------- web endpoint ----------------
function doGet() {
  return ContentService.createTextOutput('DBT Diary Card helper is running. Paste this URL into the app’s Settings.');
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request' }); }

  try {
    return withLock_(function () {
      var p = props_();
      var secret = p.getProperty('secret');
      // The first device to connect owns the helper: a brand-new one, or one within the window after resetConnection.
      if (!secret && req.secret && (!p.getProperty('config') || Date.now() < +(p.getProperty('claimUntil') || 0))) {
        p.setProperty('secret', req.secret); p.deleteProperty('claimUntil'); secret = req.secret;
      }
      if (!req.secret || req.secret !== secret) return json_({ ok: false, error: 'This helper is linked to a different device. In Apps Script, choose resetConnection and press Run, then tap Connect again.' });

      if (req.config) p.setProperty('config', JSON.stringify(req.config));
      var cfg = getConfig_() || {};
      var tooBig = req.entries ? saveEntries_(req.entries, cfg.tz) : [];
      if (req.entries) prune_(cfg.tz);
      ensureTrigger_();

      if (req.action === 'sync') {
        prune_(cfg.tz);
        // Tell the app how the automatic email is doing, so a problem never stays hidden.
        return json_({ ok: true, lastSent: p.getProperty('lastSent') || '', sendError: p.getProperty('sendError') || '', tooBig: tooBig });
      }
      if (req.action === 'test') {
        var me = Session.getEffectiveUser().getEmail();
        var end = today_(cfg.tz);
        sendReport_(cfg, DiaryReport.addDays(end, -6), end, me, true);
        return json_({ ok: true, sentTo: me, tooBig: tooBig });
      }
      if (req.action === 'send') {
        if (!cfg.therapistEmail) return json_({ ok: false, error: 'Add your therapist’s email in Settings first.' });
        if (!DiaryReport.validEmail(cfg.therapistEmail)) return json_({ ok: false, error: 'Invalid email address.' });
        if (!isDay_(req.start) || !isDay_(req.end) || req.start > req.end) return json_({ ok: false, error: 'Invalid date range.' });
        sendReport_(cfg, req.start, req.end, cfg.therapistEmail, false);
        markSent_(req.end, today_(cfg.tz)); // so the automatic send doesn't repeat this card
        return json_({ ok: true, sentTo: cfg.therapistEmail });
      }
      if (req.action === 'push-subscribe') {
        var sub = req.push && req.push.subscription, vap = req.push && req.push.vapid;
        if (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\/[^/]+/.test(sub.endpoint) ||
            !vap || typeof vap.publicKey !== 'string' || typeof vap.d !== 'string') {
          return json_({ ok: false, error: 'Missing subscription' });
        }
        var subs = getPushes_().filter(function (x) { return x.subscription.endpoint !== sub.endpoint; });
        subs.push(req.push);
        savePushes_(subs.slice(-5)); // one per device (iPhone, Mac, …)
        return json_({ ok: true });
      }
      if (req.action === 'push-unsubscribe') {
        savePushes_(req.endpoint ? getPushes_().filter(function (x) { return x.subscription.endpoint !== req.endpoint; }) : []);
        return json_({ ok: true });
      }
      if (req.action === 'push-test') {
        var targets = req.endpoint ? getPushes_().filter(function (x) { return x.subscription.endpoint === req.endpoint; }) : getPushes_();
        if (!targets.length) return json_({ ok: false, error: 'Turn on reminders first.' });
        var codes = targets.map(function (x) { return trySendPush_(x, cfg); });
        var good = codes.some(function (c) { return c >= 200 && c < 300; });
        return good ? json_({ ok: true }) : json_({ ok: false, error: 'The notification service replied ' + codes.join(', ') + '. Try turning reminders off and on again.' });
      }
      if (req.action === 'pull') {
        return json_({ ok: true, entries: getEntries_(), config: cfg });
      }
      return json_({ ok: false, error: 'Unknown action' });
    });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------- email ----------------
function sendReport_(cfg, start, end, to, isTest) {
  var entries = getEntries_();
  var body = DiaryReport.buildHTML(entries, cfg, start, end);
  var subject = (isTest ? '[TEST] ' : '') + (cfg.name ? cfg.name + '’s' : 'My') + ' DBT diary card — ' +
    DiaryReport.prettyShort(start) + ' to ' + DiaryReport.prettyShort(end);
  // The PDF is a convenience. If Google can't make it, the card still goes out in the email itself.
  var pdf = null;
  try {
    pdf = Utilities.newBlob('<html><body style="margin:24px;">' + body + '</body></html>', 'text/html', 'diary.html')
      .getAs('application/pdf').setName('Diary card ' + start + ' to ' + end + '.pdf');
  } catch (err) { pdf = null; }
  var greeting = isTest
    ? '<p style="font-family:sans-serif;color:#6b665c;">This is a test. It’s exactly what your therapist will receive.</p>'
    : '<p style="font-family:sans-serif;color:#6b665c;">Hi' + (cfg.therapistName ? ' ' + DiaryReport.esc(cfg.therapistName) : '') +
      ', here’s my diary card for this week' + (pdf ? ' (PDF attached too)' : '') + '. See you soon!' + (cfg.name ? '<br>— ' + DiaryReport.esc(cfg.name) : '') + '</p>';
  var html = greeting + body;
  var msg = {
    to: to,
    subject: subject,
    htmlBody: html,
    body: DiaryReport.buildText(entries, cfg, start, end),
    name: cfg.name ? cfg.name + ' (diary card)' : 'DBT diary card'
  };
  if (pdf) msg.attachments = [pdf];
  var me = Session.getEffectiveUser().getEmail();
  if (!isTest && cfg.ccMe !== false && me && me !== to) msg.bcc = me;
  MailApp.sendEmail(msg);
}

function markSent_(end, today) {
  var p = props_();
  var prevEnd = p.getProperty('lastSentEnd') || '';
  var update = { lastSent: today };
  if (!prevEnd || end > prevEnd) update.lastSentEnd = end;
  p.setProperties(update);
  p.deleteProperty('sendError');
}

// ---------------- the hourly timer ----------------
function hourly() {
  withLock_(function () {
    var cfg = getConfig_();
    if (!cfg) return;
    var tz = cfg.tz || Session.getScriptTimeZone();
    var today = today_(tz), hour = hour_(tz), p = props_();
    var todayEntry = getEntries_()[today];

    // 1) Auto-send to therapist — only to an address you confirmed in the app.
    var session = sessionToSend_(cfg, today, hour, todayEntry);
    if (session) {
      var end = DiaryReport.addDays(session, -1);
      if (p.getProperty('lastSentEnd') !== end) {
        try {
          sendReport_(cfg, DiaryReport.addDays(session, -7), end, cfg.therapistEmail, false);
          markSent_(end, today);
        } catch (err) { // tried again next hour; the app shows this message
          p.setProperty('sendError', today + ': ' + String(err && err.message || err).slice(0, 200));
        }
      }
    }

    // 2) Push reminders at the chosen hours, only while today's card is still empty
    var hours = (cfg.pushHours || []).map(Number);
    if (cfg.pushOn && hours.indexOf(hour) >= 0) {
      var pushes = getPushes_(), stamp = today + '@' + hour;
      if (pushes.length && p.getProperty('lastPush') !== stamp && !DiaryReport.isFilled(todayEntry)) {
        p.setProperty('lastPush', stamp);
        pushes.forEach(function (x) { trySendPush_(x, cfg); }); // one broken device must not stop the others
      }
    }

    // 3) Daily email nudge to you
    if (cfg.remindHour !== undefined && cfg.remindHour !== null && cfg.remindHour !== '' &&
        hour >= +cfg.remindHour && p.getProperty('lastRemind') !== today) {
      if (DiaryReport.isFilled(todayEntry)) {
        p.setProperty('lastRemind', today);
      } else {
        try {
          var me = Session.getEffectiveUser().getEmail();
          var safeUrl = /^https?:\/\//i.test(cfg.appUrl || '') ? cfg.appUrl : '';
          var link = safeUrl ? '<p><a href="' + DiaryReport.esc(safeUrl) + '" style="display:inline-block;background:#2f6b4f;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600;">Fill out today’s card</a></p>' : '';
          MailApp.sendEmail({
            to: me,
            subject: '2-minute check-in: today’s diary card',
            htmlBody: '<div style="font-family:sans-serif;color:#23261f;"><p>Hey' + (cfg.name ? ' ' + DiaryReport.esc(cfg.name) : '') +
              ' — gentle reminder to fill out today’s diary card. It only takes a couple of minutes.</p>' + link + '</div>',
            name: 'DBT diary card'
          });
          p.setProperty('lastRemind', today);
        } catch (err) { /* retry next hour */ }
      }
    }
  }, true);
}

// Which session's card is due right now (its date), or null. Night before: once today's card is saved, 11 PM at
// the latest, with a catch-up before 7 AM in case the 11 PM run was missed. Morning of: from 7 AM.
function sessionToSend_(cfg, today, hour, todayEntry) {
  if (!cfg.autoSend || !DiaryReport.validEmail(cfg.therapistEmail) || cfg.emailConfirmed !== cfg.therapistEmail) return null;
  if (cfg.sessionDay === undefined || cfg.sessionDay === null || cfg.sessionDay === '') return null;
  var sessionDay = +cfg.sessionDay, dow = DiaryReport.weekday(today);
  if (cfg.sendWhen === 'morn') return dow === sessionDay && hour >= 7 ? today : null;
  var saved = !!(todayEntry && todayEntry.done && DiaryReport.isFilled(todayEntry));
  if (dow === (sessionDay + 6) % 7 && hour >= 20 && (hour >= 23 || saved)) return DiaryReport.addDays(today, 1);
  if (dow === sessionDay && hour < 7) return today;
  return null;
}

// ---------------- push notifications ----------------
// Sends an empty Web Push "tickle"; the app's service worker shows the reminder text.
// Web Push requires a VAPID token signed with ES256 (ECDSA P-256 + SHA-256). Apps Script
// has no ECDSA, so a small, deterministic (RFC 6979) implementation follows.
function getPushes_() {
  var v = props_().getProperty('push');
  if (!v) return [];
  var list = JSON.parse(v);
  return Array.isArray(list) ? list : [list]; // older versions stored a single subscription
}
function savePushes_(list) {
  if (list.length) props_().setProperty('push', JSON.stringify(list));
  else props_().deleteProperty('push');
}

function trySendPush_(push, cfg) {
  try { return sendPush_(push, cfg); } catch (err) { return 0; } // network trouble or a bad key: report it as failed
}
function sendPush_(push, cfg) {
  var endpoint = push.subscription.endpoint;
  var aud = endpoint.match(/^https:\/\/[^/]+/)[0];
  var sub = ((cfg.appUrl || '').match(/^https:\/\/[^/]+/) || ['https://github.com'])[0]; // VAPID needs an https contact
  var jwt = vapidJwt_(aud, sub, Math.floor(Date.now() / 1000) + 12 * 3600, push.vapid.d);
  var res = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    headers: { Authorization: 'vapid t=' + jwt + ', k=' + push.vapid.publicKey, TTL: '14400', Urgency: 'high' },
    payload: '',
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  if (code === 404 || code === 410) { // this device's subscription expired
    savePushes_(getPushes_().filter(function (x) { return x.subscription.endpoint !== endpoint; }));
  }
  return code;
}

function vapidJwt_(aud, sub, exp, d) {
  var enc = function (obj) { return b64url_(Utilities.newBlob(JSON.stringify(obj)).getBytes()); };
  var input = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud: aud, exp: exp, sub: sub });
  var hash = bytes_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.newBlob(input).getBytes()));
  return input + '.' + b64url_(P256.sign(hash, P256.toBig(bytes_(Utilities.base64DecodeWebSafe(pad64_(d))))));
}

function bytes_(signed) { return signed.map(function (b) { return b & 255; }); }
function b64url_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }
function pad64_(s) { return s + '===='.slice(0, (4 - s.length % 4) % 4); }

var P256 = (function () {
  var p = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  var n = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  var G = [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'),
           BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
  var ZERO = BigInt(0), ONE = BigInt(1), TWO = BigInt(2), THREE = BigInt(3), EIGHT = BigInt(8);

  function mod(a, m) { var r = a % m; return r < ZERO ? r + m : r; }
  function inv(a, m) { // extended Euclid
    var lm = ONE, hm = ZERO, low = mod(a, m), high = m;
    while (low > ONE) { var q = high / low, nm = hm - lm * q, nw = high - low * q; hm = lm; high = low; lm = nm; low = nw; }
    return mod(lm, m);
  }
  function add(P, Q) { // affine point addition on y^2 = x^3 - 3x + b
    if (!P) return Q;
    if (!Q) return P;
    var l;
    if (P[0] === Q[0]) {
      if (mod(P[1] + Q[1], p) === ZERO) return null;
      l = mod((THREE * P[0] * P[0] - THREE) * inv(TWO * P[1], p), p);
    } else {
      l = mod((Q[1] - P[1]) * inv(Q[0] - P[0], p), p);
    }
    var x = mod(l * l - P[0] - Q[0], p);
    return [x, mod(l * (P[0] - x) - P[1], p)];
  }
  function mul(k, P) {
    var R = null;
    while (k > ZERO) { if (k & ONE) R = add(R, P); P = add(P, P); k >>= ONE; }
    return R;
  }
  function toBig(bytes) { var x = ZERO; for (var i = 0; i < bytes.length; i++) x = (x << EIGHT) + BigInt(bytes[i]); return x; }
  function toBytes(x) { var out = []; for (var i = 0; i < 32; i++) { out.unshift(Number(x & BigInt(255))); x >>= EIGHT; } return out; }
  function hmac(key, data) { return bytes_(Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_256, data, key)); }
  function fill(v) { var a = []; for (var i = 0; i < 32; i++) a.push(v); return a; }

  // ECDSA signature (r || s, 64 bytes) of a 32-byte hash, with k from RFC 6979.
  function sign(hash, d) {
    var z = mod(toBig(hash), n), x = toBytes(d), h1 = toBytes(z);
    var V = fill(1), K = fill(0);
    K = hmac(K, V.concat([0], x, h1)); V = hmac(K, V);
    K = hmac(K, V.concat([1], x, h1)); V = hmac(K, V);
    for (;;) {
      V = hmac(K, V);
      var k = toBig(V);
      if (k > ZERO && k < n) {
        var r = mod(mul(k, G)[0], n);
        var s = mod(inv(k, n) * (z + r * d), n);
        if (r > ZERO && s > ZERO) return toBytes(r).concat(toBytes(s));
      }
      K = hmac(K, V.concat([0])); V = hmac(K, V);
    }
  }
  return { sign: sign, toBig: toBig, mul: mul, G: G };
})();
