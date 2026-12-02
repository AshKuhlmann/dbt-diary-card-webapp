/*
 * DBT Diary Card
 * Copyright (C) 2026 Ash Kuhlmann
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This program is free software: you can redistribute it and/or modify it under the terms of the
 * GNU Affero General Public License as published by the Free Software Foundation, either version 3
 * of the License, or (at your option) any later version. See the LICENSE file for details.
 */
/* DBT Diary Card — app logic. Everything is stored on this device (localStorage).
 * Optional: syncs to your own Google Apps Script so it can email your therapist. */
(function () {
  'use strict';
  var R = DiaryReport;
  // Shown once after you tap "Update". Change this line with each release.
  var WHATS_NEW = 'Improved reliability, accessibility, dark-mode contrast, PDF printing, and added a Disconnect option in Settings.';
  var $app = document.getElementById('app');

  // ---------------- icons (one consistent line set) ----------------
  var ICONS = {
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    doc: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    pencil: '<path d="M21.17 6.81a2.83 2.83 0 0 0-4-4L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>'
  };
  // Each DBT module has its own icon and a soft color (used only to tell modules apart).
  var MODULE_ICON = { mind: 'leaf', dt: 'shield', ie: 'users', er: 'heart', other: 'scale' };
  function moduleTile(id, size) { return '<span class="m-tile' + (size ? ' ' + size : '') + '" style="--m:var(--m-' + id + ')">' + icon(MODULE_ICON[id]) + '</span>'; }
  function icon(name) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>'; }

  // ---------------- storage ----------------
  var KEY_E = 'dc.entries', KEY_C = 'dc.config', KEY_DIRTY = 'dc.dirty', KEY_SYNC = 'dc.sync';
  var KEY_VAPID = 'dc.vapid', KEY_PUSH_ENDPOINT = 'dc.pushEndpoint', KEY_JUST_UPDATED = 'dc.justUpdated';
  function load(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Couldn’t save — storage is full or blocked'); } }

  var entries = load(KEY_E, {});
  function defaultConfig() {
    return {
      name: '', therapistName: '', therapistEmail: '',
      sessionDay: '', sendWhen: 'eve', autoSend: true, ccMe: true, remindHour: '',
      goals: [], pushOn: false, pushHours: [12, 18, 21], scriptUrl: '', secret: ''
    };
  }
  // Settings that belong to this device, never copied from a backup or from the Google helper.
  var DEVICE_KEYS = ['secret', 'scriptUrl', 'pushOn', 'skeuo'];
  var config = load(KEY_C, null) || defaultConfig();
  // Icon and manifest for each look (index.html picks the same files before the app loads).
  var THEME_FILES = {
    plain: { icon: 'icons/icon.svg', touch: 'icons/apple-touch-icon.png', manifest: 'manifest.webmanifest' },
    skeuo: { icon: 'icons/icon-skeuo.svg', touch: 'icons/apple-touch-icon-skeuo.png', manifest: 'manifest-skeuo.webmanifest' }
  };
  // Fill in anything a saved or restored config is missing (older versions, hand-edited backups).
  function normalizeConfig(c) {
    var def = defaultConfig();
    Object.keys(def).forEach(function (k) { if (c[k] === undefined || c[k] === null) c[k] = def[k]; });
    if (!Array.isArray(c.goals)) c.goals = [];
    if (!Array.isArray(c.pushHours)) c.pushHours = def.pushHours;
    if (c.scriptUrl && !validScriptUrl(c.scriptUrl)) c.scriptUrl = '';
    delete c.trackers; delete c.welcomed; // from an earlier version
    if (!c.secret) c.secret = randomId();
    return c;
  }
  // The only place diary data may be sent: a deployed Google Apps Script web app.
  // (Google Workspace accounts get /a/macros/<domain>/s/…/exec addresses.)
  function validScriptUrl(url) { return /^https:\/\/script\.google\.com\/(a\/macros\/[^/]+\/|macros\/)s\/[\w-]+\/exec\/?$/.test(String(url || '')); }
  normalizeConfig(config);
  store(KEY_C, config);
  applyTheme();
  var dirty = load(KEY_DIRTY, {});

  function saveEntries() { store(KEY_E, entries); }
  function saveConfig(sync) { store(KEY_C, config); applyTheme(); if (sync !== false) scheduleSync(); }
  // The default look, or the opt-in skeuomorphic "leather diary" (Settings → Appearance).
  function applyTheme() {
    var root = document.documentElement, skeuo = !!config.skeuo;
    if (skeuo) root.setAttribute('data-theme', 'skeuo'); else root.removeAttribute('data-theme');
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      var m = metas[i];
      if (!m.getAttribute('data-default')) m.setAttribute('data-default', m.getAttribute('content'));
      var leather = skeuo && window.getComputedStyle ? getComputedStyle(root).getPropertyValue('--sk-leather-1').trim() : '';
      m.setAttribute('content', leather || m.getAttribute('data-default'));
    }
    // The tab icon, the sidebar logo, and the icon iOS uses for "Add to Home Screen" follow the theme.
    // (iOS keeps a Home Screen icon as it was when added, so switching means removing and re-adding the app.)
    var set = skeuo ? THEME_FILES.skeuo : THEME_FILES.plain;
    var links = { icon: set.icon, 'apple-touch-icon': set.touch, manifest: set.manifest };
    Object.keys(links).forEach(function (rel) { var l = document.querySelector('link[rel="' + rel + '"]'); if (l) l.setAttribute('href', links[rel]); });
    var logo = document.querySelector('.brand img'); if (logo) logo.setAttribute('src', set.icon);
  }
  function brandIcon() { return (config.skeuo ? THEME_FILES.skeuo : THEME_FILES.plain).icon; }
  function randomId() {
    var a = new Uint8Array(16); window.crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});

  // ---------------- device ----------------
  var UA = navigator.userAgent || '';
  var touchMac = /Macintosh/.test(UA) && navigator.maxTouchPoints > 1; // iPadOS reports itself as a Mac
  var isIOSDevice = /iphone|ipad|ipod/i.test(UA) || touchMac;
  var isMac = /Macintosh/.test(UA) && !touchMac;
  function isStandalone() { return navigator.standalone === true || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); }
  function pushSupported() { return !!(navigator.serviceWorker && window.PushManager && window.Notification); }

  // ---------------- helpers ----------------
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  var esc = R.esc, has = R.has;
  function isDay(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')); }
  // For drawing a day without creating it: only answering something should add a day to storage.
  function viewEntry(d) { return entries[d] ? entry(d) : { emotions: {}, goals: {}, skills: [], skillsRating: null, notes: '', done: false }; }
  function newGoal(label) { return { id: 'g' + randomId().slice(0, 8), label: label }; }
  function entry(d) {
    if (!entries[d]) entries[d] = { emotions: {}, goals: {}, skills: [], skillsRating: null, notes: '', done: false };
    var e = entries[d];
    e.emotions = e.emotions || {}; e.goals = e.goals || {}; e.skills = e.skills || [];
    return e;
  }
  function namedGoals() { return config.goals.filter(function (g) { return g.label && g.label.trim(); }); }
  function goalEntry(e, id) { if (!e.goals[id]) e.goals[id] = {}; return e.goals[id]; }
  function touch(d) {
    if (!R.isFilled(entries[d])) { entries[d].done = false; delete entries[d].doneOn; }
    entries[d].updated = Date.now();
    saveEntries();
    dirty[d] = 1; store(KEY_DIRTY, dirty);
    scheduleSync();
  }
  function dayLabel(d) {
    var t = today();
    if (d === t) return 'Today';
    if (d === R.addDays(t, -1)) return 'Yesterday';
    return R.pretty(d);
  }
  function streak() {
    var d = today(), n = 0;
    if (!R.isFilled(entries[d])) d = R.addDays(d, -1);
    while (R.isFilled(entries[d]) && n < 999) { n++; d = R.addDays(d, -1); }
    return n;
  }
  function bestStreak() {
    var days = Object.keys(entries).filter(function (d) { return R.isFilled(entries[d]); }).sort();
    var best = 0, run = 0, prev = null;
    days.forEach(function (d) {
      run = prev && R.addDays(prev, 1) === d ? run + 1 : 1;
      if (run > best) best = run;
      prev = d;
    });
    return best;
  }
  function dayState(d) { var e = entries[d]; return !R.isFilled(e) ? '' : e.done ? 'done' : 'partial'; }
  // A day finished on a later date than the day itself (catching up). Days finished before this was tracked count as on time.
  function lateDone(d) { var e = entries[d]; return !!(e && e.done && e.doneOn && e.doneOn > d); }
  var validEmail = R.validEmail;
  function ago(ts) {
    var m = Math.round((Date.now() - ts) / 60000);
    if (m < 2) return 'just now';
    if (m < 60) return m + ' minutes ago';
    if (m < 60 * 36) return Math.round(m / 60) + ' hours ago';
    return Math.round(m / 1440) + ' days ago';
  }
  var toastTimer;
  function toast(msg, ms) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || Math.max(2800, msg.length * 70)); // long messages stay readable
  }
  var DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function hourLabel(h) { h = +h; return (h % 12 || 12) + ':00 ' + (h < 12 ? 'AM' : 'PM'); }
  function shortHour(h) { return hourLabel(h).replace(':00', ''); }

  // ---------------- sync with Google Apps Script ----------------
  var syncTimer;
  function scheduleSync() {
    if (!config.scriptUrl) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { sync().catch(function () {}); }, 1500);
  }
  function publicConfig() {
    var c = {};
    Object.keys(config).forEach(function (k) { if (k !== 'scriptUrl' && k !== 'secret') c[k] = config[k]; });
    c.tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    c.appUrl = location.href.split('#')[0];
    return c;
  }
  // Talking to the Google helper. Every failure becomes a short title plus numbered steps that say what to do;
  // the toast shows only the title, the steps are shown in Settings (see errorBox).
  var STEP = {
    deploy: 'Then redeploy: Deploy → Manage deployments → pencil icon → Version: New version → Deploy.',
    paste: 'Tap Copy setup code, paste it over everything in Apps Script, and click Save.',
    access: 'In Apps Script, open Deploy → Manage deployments → pencil icon. Set Who has access to Anyone (not “Anyone with a Google account”) and click Deploy.',
    reset: 'In Apps Script, choose resetConnection in the menu next to ▶ Run, then press Run. If it isn’t listed, do the step above first.',
    url: 'In Apps Script, open Deploy → Manage deployments and copy the Web app URL (it ends in /exec). Paste it here and tap Connect.',
    authorize: 'In Apps Script, choose authorize in the menu next to ▶ Run, press Run, and allow access.'
  };
  // steps: plain strings (numbered), or [what you see, what to do] pairs (shown as cases under an intro line).
  function helperError(title, steps, opts) {
    opts = opts || {};
    var flat = (steps || []).map(function (x) { return Array.isArray(x) ? x.join(': ') : x; });
    var err = new Error([title, opts.intro || ''].concat(flat).join(' '));
    err.title = title; err.steps = steps || []; err.intro = opts.intro || ''; err.server = !opts.offline; err.check = !!opts.check;
    return err;
  }
  function explainServerError(m) {
    m = String(m || '');
    if (/linked to a different device/i.test(m)) return helperError('Your helper is linked to an earlier copy of the app', [
      'This happens after removing the app from the Home Screen, or when using another browser.',
      STEP.paste, STEP.reset, 'Tap Connect again. Your backed-up entries come back automatically.']);
    if (/authoriz|permission|required permissions/i.test(m)) return helperError('Google needs your permission again', [
      STEP.authorize, 'Try again.']);
    if (/too many times|quota|limit exceeded/i.test(m)) return helperError('Google’s daily email limit is used up', [
      'Free Google accounts can send about 100 emails a day. It will work again tomorrow.']);
    if (/invalid email|invalid argument.*@/i.test(m)) return helperError('Google rejected an email address', [
      'Check your therapist’s email above for typos.']);
    if (/unknown action|bad request|is not defined|not a function/i.test(m)) return helperError('Your helper is an older version than the app', [STEP.paste, STEP.deploy]);
    return helperError('Your helper hit a problem', [m || 'It didn’t say what went wrong. Try again in a few minutes.']);
  }
  function api(action, extra) {
    var body = { action: action, secret: config.secret };
    if (action !== 'pull') body.config = publicConfig(); // a restore must not overwrite the backed-up settings first
    if (extra) Object.keys(extra).forEach(function (k) { body[k] = extra[k]; });
    if (!navigator.onLine) return Promise.reject(helperError('You’re offline', ['Your entries are safe on this device and will be sent once you’re back online.'], { offline: true }));
    return fetch(config.scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow'
    }).then(function (r) {
      return r.text().then(function (text) {
        if (r.status === 404) throw helperError('Google can’t find your helper', ['The deployment may have been deleted or archived.', STEP.url]);
        if (r.status === 401 || r.status === 403) throw helperError('Google asked for a sign-in', [STEP.access]);
        if (r.status >= 500) throw helperError('Google’s servers had a problem', ['This is usually brief. Try again in a few minutes.']);
        var j;
        try { j = JSON.parse(text); } catch (e) {
          if (/doPost/.test(text)) throw helperError('Your helper was deployed without its code', [STEP.paste, STEP.deploy]);
          if (/accounts\.google|sign in|ServiceLogin/i.test(text)) throw helperError('Google asked for a sign-in', [STEP.access]);
          throw helperError('Google gave an unexpected answer', ['Check that the address ends in /exec.', STEP.paste, STEP.deploy], { check: true });
        }
        if (!j.ok) throw explainServerError(j.error);
        actionError = null; // the helper answered, so any earlier button failure is over
        return j;
      });
    }, function () {
      // The browser only says "failed": a sign-in page, an authorization page and a missing deployment all look
      // the same from here. Opening the address in a tab shows which one it is.
      throw helperError('Couldn’t reach your Google helper', [
        ['“Helper is running”', 'The helper is fine. Check your internet and try again.'],
        ['A Google sign-in page', 'In Apps Script: Deploy → Manage deployments → pencil icon. Set Who has access to Anyone, then Deploy.'],
        ['Authorization needed, or an error', STEP.authorize + ' ' + STEP.deploy],
        ['“File not found” or “unable to open”', 'Copy the Web app URL (ending in /exec) again from Deploy → Manage deployments, and reconnect.']
      ], { check: true, intro: 'Open your helper, then find what you see below.' });
    });
  }
  // A failure, laid out: bold title, numbered steps, and a button to open the helper when that helps.
  function errorBox(e, url) {
    if (!e || !e.title) return '';
    var steps = e.steps || [], cases = steps.length && Array.isArray(steps[0]);
    var button = e.check && validScriptUrl(url) ? '<a class="btn secondary sm" href="' + esc(url) + '" target="_blank" rel="noopener">Check my helper</a>' : '';
    var h = '<div class="err-box" role="alert"><p class="err-title">' + icon('alert') + '<span>' + esc(e.title) + '</span></p>';
    if (e.intro) h += '<p class="err-step">' + esc(e.intro) + '</p>' + button;
    if (cases) h += '<dl class="err-cases">' + steps.map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>';
    else if (steps.length === 1) h += '<p class="err-step">' + esc(steps[0]) + '</p>';
    else if (steps.length) h += '<ol class="err-steps">' + steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>';
    if (!e.intro) h += button;
    return h + '</div>';
  }
  // A button's request (send, test, …) failed: a short toast, and the full steps in Settings → Auto-email.
  // Kept apart from sync failures, so a failed email doesn't claim your entries aren't reaching Google.
  var actionError = null;
  function helperFailed(err) {
    if (!err.title) return toast(err.message || 'Something went wrong');
    toast(err.title + (err.server && !onSettings() ? ' · see Settings' : ''));
    if (!err.server) return;
    actionError = errData(err);
    refreshSettingsIfOpen();
  }
  function errData(err) { return { title: err.title || err.message, steps: err.steps || [], intro: err.intro || '', check: !!err.check }; }
  // How the last sync went, so a broken connection is never silent.
  var syncState = load(KEY_SYNC, {});
  if (syncState.fail && syncState.fail.msg && !syncState.fail.err) syncState.fail.err = { title: syncState.fail.msg, steps: [] }; // older versions stored text
  function syncBroken() { return !!(syncState.fail && syncState.fail.err); }
  function shownError() { return (syncState.fail && syncState.fail.err) || actionError; }
  function syncProblem() {
    if (!config.scriptUrl) return '';
    var f = syncState.fail;
    if (syncBroken()) return 'Your card isn’t reaching Google. ' + f.err.title + '. Tap to see how to fix it.';
    if (f && Date.now() - f.since > 12 * 3600e3) return 'Your card hasn’t reached Google since ' + ago(f.since).replace(' ago', '') + ' ago. Check your connection, then open Settings.';
    if (syncState.sendError) return 'The automatic email didn’t send (' + syncState.sendError + '). It will try again.';
    if (syncState.tooBig && syncState.tooBig.length) {
      return 'Notes on ' + syncState.tooBig.map(R.prettyShort).join(', ') + ' were too long to back up to Google. Shorten them slightly so they sync.';
    }
    return '';
  }
  // Sends the days changed since the last sync. A day edited while the request is on its way stays marked,
  // so the newer version goes next time; and only one sync runs at a time.
  var syncing = null;
  function sync() {
    if (!config.scriptUrl || !navigator.onLine) return Promise.resolve();
    if (syncing) return syncing.then(scheduleSync);
    var sent = {}, out = {};
    Object.keys(dirty).forEach(function (d) { if (entries[d]) { out[d] = entries[d]; sent[d] = entries[d].updated; } else delete dirty[d]; });
    syncing = api('sync', { entries: out }).then(function (j) {
      var tooBig = Array.isArray(j.tooBig) ? j.tooBig : [];
      Object.keys(sent).forEach(function (d) {
        if (entries[d] && entries[d].updated === sent[d] && tooBig.indexOf(d) < 0) delete dirty[d];
      });
      store(KEY_DIRTY, dirty);
      syncState = { ok: Date.now(), lastSent: j.lastSent || '', sendError: j.sendError || '', tooBig: tooBig };
      store(KEY_SYNC, syncState);
    }, function (err) {
      syncState.fail = { since: syncState.fail ? syncState.fail.since : Date.now(), err: errData(err) };
      store(KEY_SYNC, syncState);
      throw err;
    });
    var done = function () { syncing = null; };
    syncing.then(done, done);
    return syncing;
  }
  window.addEventListener('online', scheduleSync);

  // ---------------- routing ----------------
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  function onSettings() { return /^#\/settings/.test(location.hash); }
  window.addEventListener('hashchange', render);
  document.addEventListener('touchstart', function () {}, { passive: true }); // lets iOS Safari show :active press states
  var returnTo = null; // where the Skills page's back button returns to

  // Skeuomorphic theme: pages slide like an iOS 6 navigation controller. Forward pushes in from the right;
  // going back to a page already in the trail (or to an earlier day) slides it back in from the left.
  var trail = [], lastHash = null, transitions = 0;
  function navDirection(from, to) {
    if (from === null || from === to) return null;
    var a = from.split('/'), b = to.split('/');
    var ad = a[2] || (a[1] === 'skills' ? today() : ''), bd = b[2] || (b[1] === 'skills' ? today() : '');
    if (a[1] === b[1] && a[3] === b[3] && ad !== bd) { // same page, other date: earlier days slide in from the left
      trail[trail.length - 1] = to;
      return bd < ad ? 'pop' : 'push';
    }
    var i = trail.lastIndexOf(to);
    if (i >= 0) { trail.length = i + 1; return 'pop'; }
    trail.push(to); if (trail.length > 50) trail.shift();
    return 'push';
  }
  function render() {
    var hash = location.hash || '#/';
    if (hash === '#') hash = '#/';
    if (lastHash === null) trail = [hash];
    var dir = navDirection(lastHash, hash);
    lastHash = hash;
    var root = document.documentElement;
    if (dir && root.dataset.theme === 'skeuo' && document.startViewTransition &&
        !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      var n = ++transitions;
      root.dataset.nav = dir;
      var t = document.startViewTransition(function () {
        draw();
        var v = $app.querySelector('.view'); if (v) v.style.animation = 'none'; // the slide replaces the fade
      });
      var clear = function () { if (n === transitions) delete root.dataset.nav; }; // a newer slide keeps its direction
      t.finished.then(clear, clear);
    } else draw();
  }
  function draw() {
    var h = location.hash.replace(/^#\/?/, '').split('/');
    window.scrollTo(0, 0);
    renderSide(h[0] === 'skills' || h[0] === 'report' || h[0] === 'settings' ? h[0] : 'today');
    if (h[0] === 'day' && h[1]) return renderStep(h[1], h[2] || 'feel');
    if (h[0] === 'skills') return renderSkills(h[1] || today());
    if (h[0] === 'done') return renderDone(h[1] || today());
    if (h[0] === 'report') return renderReport(h[1]);
    if (h[0] === 'settings') return renderSettings();
    return renderHome();
  }
  // Give the pinned top bar a hairline (and show its small title) once the page scrolls under it; on Home,
  // slide in the compact bar once the big header has scrolled away.
  function syncScrollBar() {
    var bar = document.querySelector('.topbar');
    if (bar) bar.classList.toggle('scrolled', window.scrollY > 8);
    var mini = document.querySelector('.home-bar'), head = document.querySelector('.header');
    if (mini && head) {
      var show = head.getBoundingClientRect().bottom < mini.offsetHeight;
      mini.classList.toggle('show', show);
      mini.setAttribute('aria-hidden', show ? 'false' : 'true');
      var btn = mini.querySelector('button');
      if (btn) btn.setAttribute('tabindex', show ? '0' : '-1');
    }
  }
  window.addEventListener('scroll', syncScrollBar, { passive: true });

  // Sidebar (shown on wide screens such as a Mac; hidden on phones)
  function renderSide(active) {
    var el = document.getElementById('side');
    if (!el) return;
    var s = streak();
    el.innerHTML = '<div class="brand"><img src="' + brandIcon() + '" alt="" width="28" height="28"><span>Diary Card</span></div>' +
      [['today', '#/', 'home', 'Today'], ['skills', '#/skills', 'book', 'Skills'], ['report', '#/report', 'doc', 'Weekly card'], ['settings', '#/settings', 'settings', 'Settings']]
        .map(function (l) {
          return '<button class="side-link' + (active === l[0] ? ' on' : '') + '" data-go="' + l[1] + '"' + (active === l[0] ? ' aria-current="page"' : '') + '>' + icon(l[2]) + '<span>' + l[3] + '</span></button>';
        }).join('') +
      '<p class="side-foot">' + (s ? '<b class="side-streak">' + s + '</b> day streak' : 'Fill out today to start a streak') + '</p>';
  }
  function paint(html) {
    $app.innerHTML = '<div class="view">' + html + '</div>';
    $app.classList.toggle('with-bar', html.indexOf('class="bar"') >= 0); // room for the bottom bar only when there is one
  }
  function legal(extra) {
    return '<footer class="legal">' + (extra ? extra + '<br>' : '') +
      '© 2026 Ash Kuhlmann · Free software under the <a href="https://github.com/AshKuhlmann/dbt-diary-card-webapp/blob/main/LICENSE" target="_blank" rel="noopener">GNU AGPL v3</a><br>' +
      'Based on the BRTC Diary Card © 1999 Marsha M. Linehan, Ph.D.<br>Not medical advice. In crisis in the US, call or text 988.</footer>';
  }

  // ---------------- HOME ----------------
  var homeMonth = null; // the month shown in the calendar ('YYYY-MM'); null means this month
  var MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function renderHome() {
    var t = today(), e = entries[t];
    var done = e && e.done, partial = !done && R.isFilled(e);
    var hour = new Date().getHours();
    var hi = hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    var s = streak();
    var html = '';

    html += '<div class="header"><div><h1 class="title-lg">' + hi + (config.name ? ',<br>' + esc(config.name) : '') + '</h1>' +
      '<p class="caption">' + esc(R.pretty(t)) + '</p></div>' +
      '<div class="header-actions">' + (s ? '<span class="streak-pill" aria-label="' + s + ' day streak">' + icon('flame') + s + '</span>' : '') +
      '<button class="icon-btn" data-go="#/settings" aria-label="Settings">' + icon('settings') + '</button></div></div>';

    // A compact bar that slides in once the big header has scrolled away, so the top stays put like on other pages.
    html += '<div class="topbar home-bar" aria-hidden="true">' +
      (s ? '<span class="streak-pill">' + icon('flame') + s + '</span>' : '<span></span>') +
      '<span class="title-sm">' + hi + '</span>' +
      '<button class="icon-btn" data-go="#/settings" aria-label="Settings" tabindex="-1">' + icon('settings') + '</button></div>';

    var problem = syncProblem();
    if (problem) html += '<button class="card notice" data-go="#/settings">' + icon('alert') + '<span class="body-2">' + esc(problem) + '</span></button>';

    html += '<div class="home-grid"><div class="home-today"><p class="section-label">Today</p><div class="card pad today">';
    if (done) {
      html += '<h2 class="headline">Your card is filled out</h2><p class="body-2">Nice work. You can still make changes.</p>' +
        '<button class="btn secondary" data-go="#/day/' + t + '/feel">Edit today</button>';
    } else if (partial) {
      html += '<h2 class="headline">You’re partway through</h2><p class="body-2">Pick up where you left off.</p>' +
        '<button class="btn" data-go="#/day/' + t + '/feel">Continue</button>';
    } else {
      html += '<h2 class="headline">How was today?</h2><p class="body-2">About two minutes. Just tap.</p>' +
        '<button class="btn" data-go="#/day/' + t + '/feel">Fill out today’s card</button>';
    }
    html += '</div></div>';

    // Progress: stats + month calendar
    var month = homeMonth || t.slice(0, 7);
    var monthDays = Object.keys(entries).filter(function (d) { return d.slice(0, 7) === month && R.isFilled(entries[d]); }).length;
    html += '<div class="home-progress"><p class="section-label">Progress</p><div class="card">' +
      '<div class="stats">' +
      stat(s, 'day streak') +
      stat(bestStreak(), 'best streak') +
      stat(monthDays, month === t.slice(0, 7) ? 'this month' : 'in ' + MONTHS_FULL[+month.slice(5) - 1].slice(0, 3)) +
      '</div>' + calendar(month, t) + '</div></div>';

    if (isIOSDevice && !isStandalone()) {
      html += '<div class="home-tip"><p class="section-label">Tip</p><div class="card tip">' + icon('share') +
        '<p class="body-2">Tap <b>Share</b> in Safari, then <b>Add to Home Screen</b> to open this like an app.</p></div></div>';
    } else if (isMac && !isStandalone()) {
      html += '<div class="home-tip"><p class="section-label">Tip</p><div class="card tip">' + icon('share') +
        '<p class="body-2">In Safari, choose <b>File → Add to Dock</b> to open this like a Mac app.</p></div></div>';
    }

    var usedToday = (e && e.skills ? e.skills.length : 0);
    html += '<div class="home-more"><p class="section-label">More</p><div class="card list">' +
      listItem('#/skills', 'book', 'Skills', usedToday ? usedToday + ' used today' : 'What each skill means · mark what you used') +
      listItem('#/report', 'doc', 'Weekly card', 'Preview, email, or save as PDF') +
      listItem('#/settings', 'mail', 'Auto-email', autoSummary()) +
      listItem('#/settings', 'target', 'Goals', namedGoals().length ? namedGoals().map(function (g) { return g.label; }).join(', ') : 'Add the goals from your card') +
      '</div></div></div>';
    html += legal();

    paint(html);
  }
  // Each digit gets its own span so the skeuomorphic theme can draw one flip card per digit, like a flip clock.
  function stat(n, label) {
    return '<div class="stat"><div class="stat-num">' + String(n).split('').map(function (c) { return '<span class="flip" data-d="' + c + '">' + c + '</span>'; }).join('') +
      '</div><p class="caption">' + label + '</p></div>';
  }

  // Month grid, Monday first (like the paper card). Consecutive days join into one band.
  function calendar(month, t) {
    var y = +month.slice(0, 4), m = +month.slice(5);
    var first = month + '-01';
    var lead = (R.weekday(first) + 6) % 7;
    var dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var prevM = R.addDays(first, -1).slice(0, 7), nextM = R.addDays(month + '-' + dim, 1).slice(0, 7);
    var h = '<div class="cal"><div class="cal-head">' +
      '<button class="icon-btn plain" data-action="month" data-m="' + prevM + '" aria-label="Previous month">' + icon('left') + '</button>' +
      '<span class="headline">' + MONTHS_FULL[m - 1] + (y !== +t.slice(0, 4) ? ' ' + y : '') + '</span>' +
      '<button class="icon-btn plain" data-action="month" data-m="' + nextM + '" aria-label="Next month"' + (nextM > t.slice(0, 7) ? ' disabled' : '') + '>' + icon('right') + '</button></div>' +
      '<div class="cal-grid">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (x) { return '<span class="cal-dow">' + x + '</span>'; }).join('');
    for (var i = 0; i < lead; i++) h += '<span></span>';
    for (var day = 1; day <= dim; day++) {
      var d = month + '-' + (day < 10 ? '0' : '') + day, st = dayState(d), col = (lead + day - 1) % 7;
      var cls = 'cal-cell';
      if (st) {
        if (col > 0 && day > 1 && dayState(R.addDays(d, -1))) cls += ' run-l';
        if (col < 6 && day < dim && dayState(R.addDays(d, 1))) cls += ' run-r';
      }
      var future = d > t;
      h += '<span class="' + cls + '"><button class="cal-day ' + st + (lateDone(d) ? ' late' : '') + (d === t ? ' is-today' : '') + '"' + (future ? ' disabled' : ' data-go="#/day/' + d + '/feel"') +
        ' aria-label="' + esc(R.pretty(d)) + (st === 'done' ? (lateDone(d) ? ', done later' : ', done') : st ? ', started' : '') + '">' + day + '</button></span>';
    }
    h += '</div><div class="cal-legend"><span><i class="dot done"></i>Done</span><span><i class="dot partial"></i>Started</span><span><i class="dot late"></i>Done later</span><span class="caption">Tap a day to fill it in</span></div></div>';
    return h;
  }

  function listItem(href, ic, title, sub) {
    return '<button class="list-item" data-go="' + href + '"><span class="tile">' + icon(ic) + '</span>' +
      '<span class="txt"><span class="headline">' + esc(title) + '</span><p class="caption">' + esc(sub) + '</p></span>' +
      '<span class="chev">' + icon('right') + '</span></button>';
  }

  function sendTimeLabel() {
    var sd = +config.sessionDay;
    return config.sendWhen === 'morn' ? DAYS_FULL[sd] + ' at 7:00 AM' : DAYS_FULL[(sd + 6) % 7] + ' evening, once that day’s card is saved';
  }
  function autoSummary(full) {
    if (!config.scriptUrl) return 'Off';
    if (!config.autoSend) return 'Connected · automatic sending is off';
    if (!config.therapistEmail || !has(config.sessionDay)) return 'Connected · add your therapist and session day';
    if (!validEmail(config.therapistEmail)) return 'Connected · check your therapist’s email';
    if (config.emailConfirmed !== config.therapistEmail) return 'Connected · confirm your therapist’s email';
    return 'Sends every ' + sendTimeLabel() + (full && config.sendWhen !== 'morn' ? ' (11 PM at the latest)' : '');
  }

  // ---------------- CHECK-IN ----------------
  var STEPS = ['feel', 'goals', 'skills', 'rating', 'notes'];

  function seg(n, start, kind, id, sub, value, labels, labelledBy) {
    var h = '<div class="seg n' + n + '" role="group"' + (labelledBy ? ' aria-labelledby="' + labelledBy + '"' : '') + '>';
    for (var i = start; i < start + n; i++) {
      var on = value === i;
      h += '<button class="' + (on ? 'on' : '') + '" data-action="set" data-kind="' + kind + '" data-id="' + esc(id) + '"' + (sub ? ' data-sub="' + sub + '"' : '') +
        ' data-v="' + i + '" aria-pressed="' + on + '"' + (labels ? ' aria-label="' + i + ', ' + esc(labels[i]) + '"' : '') + '>' + i + '</button>';
    }
    return h + '</div>';
  }

  // The ‹ date › switcher in a page's top bar. `action` moves the page by one day.
  function dayNav(d, action) {
    return '<div class="center"><button class="icon-btn plain" data-action="' + action + '" data-n="-1" aria-label="Previous day">' + icon('left') + '</button>' +
      '<span class="date">' + esc(dayLabel(d)) + '</span>' +
      '<button class="icon-btn plain" data-action="' + action + '" data-n="1" aria-label="Next day"' + (d >= today() ? ' disabled' : '') + '>' + icon('right') + '</button></div>';
  }

  function renderStep(d, step) {
    if (!isDay(d) || d > today()) return go('#/');
    if (STEPS.indexOf(step) < 0) step = 'feel';
    var idx = STEPS.indexOf(step), e = viewEntry(d), last = idx === STEPS.length - 1;
    var when = d === today() ? 'today' : 'that day';

    var html = '<div class="topbar"><button class="icon-btn nav" data-go="#/" aria-label="Close">' + icon('close') + '</button>' +
      dayNav(d, 'shift-day') + '<span class="step-count">' + (idx + 1) + ' of ' + STEPS.length + '</span></div>' +
      '<div class="progress" style="grid-template-columns:repeat(' + STEPS.length + ',1fr)">' +
      STEPS.map(function (_, i) { return '<span class="' + (i <= idx ? 'on' : '') + '"></span>'; }).join('') + '</div>' +
      STEP_VIEWS[step](e, d, when) +
      '<p class="kbd-hint"><kbd>→</kbd> next &nbsp; <kbd>←</kbd> back &nbsp; <kbd>esc</kbd> close</p>' +
      '<div class="bar"><div class="inner">' +
      (idx > 0 ? '<button class="btn secondary back" data-action="prev" aria-label="Back">' + icon('left') + '</button>' : '') +
      '<button class="btn" data-action="' + (last ? 'finish' : 'next') + '">' + (last ? 'Save' : 'Next') + '</button></div></div>';

    paint(html);
    $app.dataset.day = d; $app.dataset.step = step;

    var ta = document.getElementById('notes');
    if (ta) ta.addEventListener('input', function () { entry(d).notes = ta.value; touchSoon(d); });
    var ng = document.getElementById('new-goal');
    if (ng) ng.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); addGoalInline(); } });
  }

  // The body of each check-in step: (entry, day, 'today' | 'that day') → HTML.
  var STEP_VIEWS = {
    feel: function (e, d, when) {
      var h = head('Feelings', 'How strong did each get at its highest ' + when + '? 0 is not at all, 6 is intense and lasting.') +
        '<div class="step-tools"><button class="link" data-action="zero">Set the rest to 0</button></div><div class="card">';
      R.EMOTIONS.forEach(function (em) {
        var v = e.emotions[em.id];
        h += '<div class="q"><div class="q-head"><span class="headline" id="em-' + em.id + '">' + esc(em.label) + '</span><span class="q-value">' + (has(v) ? esc(R.SCALE_06[v]) : '') + '</span></div>' +
          seg(7, 0, 'emotions', em.id, '', v, R.SCALE_06, 'em-' + em.id) + '</div>';
      });
      return h + '</div>';
    },
    goals: function (e) {
      var h = head('Goals', 'How strong was the urge (1 weak, 5 strong), and did you do it?'), goals = namedGoals();
      if (!goals.length) {
        return h + '<div class="card empty">' + icon('target') + '<p class="headline">Add your goals</p>' +
          '<p class="body-2">Anything you’re working on — like smoking less or reaching out to friends.</p>' +
          '<div class="goal-row"><input type="text" id="new-goal" placeholder="e.g. Reach out to a friend" enterkeyhint="done" aria-label="New goal"></div>' +
          '<div style="margin-top:12px"><button class="btn secondary sm" data-action="add-goal-inline">' + icon('plus') + 'Add goal</button></div></div>';
      }
      h += '<div class="card">';
      goals.forEach(function (g, idx) {
        var v = e.goals[g.id] || {}, lid = 'gl-' + idx;
        var yn = function (val, label) {
          return '<button class="' + (v.did === val ? 'on' : '') + '" data-action="set" data-kind="goals" data-id="' + esc(g.id) + '" data-sub="did" data-v="' + (val ? 'yes' : 'no') + '" aria-pressed="' + (v.did === val) + '">' + label + '</button>';
        };
        h += '<div class="q" role="group" aria-labelledby="' + lid + '"><div class="q-head"><span class="headline" id="' + lid + '">' + esc(g.label) + '</span></div>' +
          '<div class="sub"><span id="' + lid + '-u">Urge</span>' + seg(5, 1, 'goals', g.id, 'urge', v.urge, null, lid + ' ' + lid + '-u') + '</div>' +
          '<div class="sub"><span id="' + lid + '-d">Did it?</span><div class="seg n2" role="group" aria-labelledby="' + lid + ' ' + lid + '-d">' + yn(false, 'No') + yn(true, 'Yes') + '</div></div></div>';
      });
      return h + '</div>' + stepLink('#/settings', icon('pencil'), 'Edit goals');
    },
    skills: function (e, d, when) {
      var h = head('Skills', 'Tap the ones you practiced ' + when + '. A little counts.') + '<div class="card">';
      R.MODULES.forEach(function (m) {
        h += '<div class="module"><div class="module-title">' + moduleTile(m.id, 'sm') + esc(m.label) + '</div><div class="chips">';
        R.SKILLS.filter(function (s) { return s.m === m.id; }).forEach(function (s) {
          var on = e.skills.indexOf(s.n) >= 0;
          h += '<button class="chip ' + (on ? 'on' : '') + '" data-action="skill" data-n="' + s.n + '" aria-pressed="' + on + '">' + (on ? icon('check') : '') + esc(s.label) + '</button>';
        });
        h += '</div></div>';
      });
      return h + '</div>' + stepLink('#/skills/' + d, icon('book'), 'What each skill means');
    },
    rating: function (e, d, when) {
      var h = head('Using skills', 'Which best describes ' + when + '?') + '<div class="card options">';
      R.SCALE_07.forEach(function (txt, i) {
        var on = e.skillsRating === i;
        h += '<button class="option ' + (on ? 'on' : '') + '" data-action="rating" data-v="' + i + '" aria-pressed="' + on + '">' +
          '<span class="num">' + i + '</span><span class="txt">' + esc(txt) + '</span><span class="tick">' + icon('check') + '</span></button>';
      });
      return h + '</div>';
    },
    notes: function (e) {
      // The length cap keeps one day within what the Google helper can store (9 KB per day).
      return head('Notes', 'Optional. What happened, what helped, or anything to bring up in session.') +
        '<textarea id="notes" maxlength="' + NOTES_MAX + '" placeholder="Write a few words, or tap the microphone on your keyboard to speak.">' + esc(e.notes || '') + '</textarea>';
    }
  };
  var NOTES_MAX = 2000;
  function stepLink(href, iconHtml, label) {
    return '<div class="step-tools centered"><button class="link" data-go="' + href + '">' + iconHtml + label + '</button></div>';
  }
  function topbarTitle(title) {
    return '<div class="topbar"><button class="icon-btn nav" data-go="#/" aria-label="Back">' + icon('left') + '</button><span class="title-sm">' + title + '</span><span></span></div>';
  }
  function head(title, sub) { return '<div class="step-head"><h1 class="title">' + title + '</h1><p class="body-2">' + sub + '</p></div>'; }
  // Notes save shortly after you stop typing, and at once if the app is closed or hidden.
  var touchTimer, touchDay = null;
  function touchSoon(d) { clearTimeout(touchTimer); touchDay = d; touchTimer = setTimeout(flushTouch, 500); }
  function flushTouch() { clearTimeout(touchTimer); if (touchDay) { var d = touchDay; touchDay = null; touch(d); } }
  window.addEventListener('pagehide', flushTouch);

  // Build a selector that identifies a focused control across an in-place redraw.
  function focusSelector(el) {
    if (!el || el === document.body || el === document.documentElement) return '';
    if (el.id) return '#' + el.id;
    var attrs = ['data-action', 'data-kind', 'data-id', 'data-sub', 'data-v', 'data-n', 'data-h', 'data-m', 'data-cfg', 'data-goal', 'data-go'];
    var parts = [];
    for (var i = 0; i < attrs.length; i++) {
      var val = el.getAttribute && el.getAttribute(attrs[i]);
      if (val !== null && val !== undefined) parts.push('[' + attrs[i] + '="' + val.replace(/["\\]/g, '\\$&') + '"]');
    }
    return parts.length ? parts.join('') : '';
  }
  // Re-render in place: no fade, no scroll jump, keep keyboard focus and open <details>.
  function keepScroll(fn) {
    var y = window.scrollY;
    var sel = focusSelector(document.activeElement);
    var openDetails = [];
    var ds = $app.querySelectorAll('details');
    for (var i = 0; i < ds.length; i++) if (ds[i].open) openDetails.push(i);
    fn();
    var v = $app.querySelector('.view'); if (v) v.style.animation = 'none';
    var nextDs = $app.querySelectorAll('details');
    for (var j = 0; j < openDetails.length; j++) if (nextDs[openDetails[j]]) nextDs[openDetails[j]].open = true;
    window.scrollTo(0, y);
    syncScrollBar();
    if (sel) {
      var target = $app.querySelector(sel);
      if (target && target.focus) target.focus({ preventScroll: true });
    }
  }
  function toggleSkill(d, n) {
    var e = entry(d), i = e.skills.indexOf(n);
    if (i >= 0) e.skills.splice(i, 1); else e.skills.push(n);
    e.skills.sort(function (x, y) { return x - y; });
    touch(d);
  }

  function refreshStep() { keepScroll(function () { renderStep($app.dataset.day, $app.dataset.step); }); }
  function refreshSettings() { keepScroll(renderSettings); }
  // For work that finishes later (a request to Google): redraw Settings only if you're still on it.
  function refreshSettingsIfOpen() { if (onSettings()) refreshSettings(); }

  function addGoalInline() {
    var el = document.getElementById('new-goal'), label = el && el.value.trim();
    if (!label) { if (el) el.focus(); return; }
    config.goals.push(newGoal(label));
    saveConfig(); refreshStep();
  }

  // ---------------- SKILLS (reference + mark as used) ----------------
  function renderSkills(d) {
    if (!isDay(d) || d > today()) d = today();
    var e = viewEntry(d), used = e.skills.length, html = '';
    html += '<div class="topbar"><button class="icon-btn nav" data-action="back" aria-label="Back">' + icon('left') + '</button>' +
      dayNav(d, 'skills-day') + '<span class="step-count">' + used + ' used</span></div>';
    html += head('Skills', 'Your DBT skills from the card. Tap one to mark it as used ' + (d === today() ? 'today' : 'on ' + esc(R.pretty(d))) + '.');
    html += '<div class="jump" role="navigation" aria-label="Skill modules">' + R.MODULES.map(function (m) {
      return '<button class="jump-btn" data-action="jump" data-m="' + m.id + '">' + moduleTile(m.id) + esc(m.short) + '</button>';
    }).join('') + '</div>';
    html += '<div class="modules">';
    R.MODULES.forEach(function (m) {
      var skills = R.SKILLS.filter(function (s) { return s.m === m.id; });
      var count = skills.filter(function (s) { return e.skills.indexOf(s.n) >= 0; }).length;
      html += '<section class="card module-card" id="m-' + m.id + '" style="--m:var(--m-' + m.id + ')">' +
        '<div class="module-head">' + moduleTile(m.id) + '<span class="txt"><span class="headline">' + esc(m.label) + '</span><p class="caption">' + esc(m.desc) + '</p></span>' +
        '<span class="m-count' + (count ? ' on' : '') + '">' + count + '/' + skills.length + '</span></div>';
      skills.forEach(function (s) {
        var on = e.skills.indexOf(s.n) >= 0;
        html += '<button class="skill-row ' + (on ? 'on' : '') + '" data-action="ref-skill" data-n="' + s.n + '" aria-pressed="' + on + '">' +
          '<span class="txt"><span class="headline">' + esc(s.label) + '</span><p class="caption">' + esc(s.desc || '') + '</p></span>' +
          '<span class="check">' + icon('check') + '</span></button>';
      });
      html += '</section>';
    });
    html += '</div>';
    paint(html);
    $app.dataset.day = d;
  }

  var MILESTONES = { 3: 'Three days in a row', 7: 'A full week in a row', 14: 'Two weeks in a row', 21: 'Three weeks in a row', 30: '30 days in a row', 50: '50 days in a row', 100: '100 days in a row', 365: 'A whole year in a row' };
  function renderDone(d) {
    var s = streak();
    var msgs = ['You showed up for yourself.', 'Every entry gives your therapy something to work with.', 'Small, steady steps.', 'One more day of noticing.'];
    var mile = d === today() && MILESTONES[s];
    var html = '<div class="done-view"><div class="ring">' + icon('check') + '</div><h1 class="title">' + (mile ? esc(mile) : 'Saved') + '</h1>' +
      '<p class="body-2">' + (mile ? 'That’s real consistency. Be proud of that.' : msgs[Math.floor(Math.random() * msgs.length)]) + '</p>' +
      (s > 1 && !mile ? '<p class="streak">' + s + ' days in a row</p>' : '') + '</div>';
    // this week, filling up
    var wk = '<div class="card week-fill" aria-label="This week">';
    for (var i = 6; i >= 0; i--) {
      var dd0 = R.addDays(today(), -i), st0 = dayState(dd0);
      wk += '<span class="wf ' + st0 + '"><i></i>' + R.DAY_SHORT[R.weekday(dd0)].charAt(0) + '</span>';
    }
    html += wk + '</div>';
    var first = Object.keys(entries).filter(function (k) { return R.isFilled(entries[k]); }).sort()[0] || today();
    var missing = [];
    for (var j = 1; j <= 6; j++) { var dd = R.addDays(today(), -j); if (dd >= first && !R.isFilled(entries[dd])) missing.push(dd); }
    if (missing.length) {
      html += '<div class="card pad"><h2 class="headline">Catch up?</h2><p class="body-2" style="margin:4px 0 16px">' +
        'You skipped ' + missing.slice().reverse().map(function (x) { return R.DAY_SHORT[R.weekday(x)]; }).join(', ') + '. A rough guess is still useful.</p>' +
        '<button class="btn secondary" data-go="#/day/' + missing[0] + '/feel">Fill in ' + esc(dayLabel(missing[0])) + '</button></div>';
    }
    html += '<div class="bar"><div class="inner"><button class="btn" data-go="#/">Done</button></div></div>';
    paint(html);
  }

  // ---------------- REPORT ----------------
  function defaultEnd() {
    var t = today();
    if (has(config.sessionDay)) {
      var sd = +config.sessionDay, d = t;
      for (var i = 0; i < 7; i++) { if (R.weekday(d) === sd) break; d = R.addDays(d, 1); }
      var end = R.addDays(d, -1);
      return end > t ? t : end;
    }
    return entries[t] && entries[t].done ? t : R.addDays(t, -1);
  }
  function renderReport(end) {
    var t = today();
    if (!isDay(end)) end = defaultEnd();
    else if (end > t) end = t;
    var start = R.addDays(end, -6), nextEnd = R.addDays(end, 7), html = '';
    if (nextEnd > t) nextEnd = t;
    html += topbarTitle('Weekly card');
    html += head('Weekly card', 'This is what your therapist will see.');
    html += '<div class="card week-switch"><button class="icon-btn plain" data-go="#/report/' + R.addDays(end, -7) + '" aria-label="Previous week">' + icon('left') + '</button>' +
      '<span class="label">' + esc(R.prettyRange(start, end)) + '</span>' +
      '<button class="icon-btn plain" data-go="#/report/' + nextEnd + '" aria-label="Next week"' + (end >= t ? ' disabled' : '') + '>' + icon('right') + '</button></div>';
    html += '<p class="caption swipe-hint">Swipe the card sideways to see all of it.</p>';
    html += '<div class="paper">' + R.buildHTML(entries, config, start, end) + '</div>';
    html += '<div class="bar"><div class="inner">' +
      '<button class="btn secondary back" data-action="share" data-start="' + start + '" data-end="' + end + '" aria-label="Share">' + icon('share') + '</button>' +
      '<button class="btn secondary back" data-action="print" data-start="' + start + '" data-end="' + end + '" aria-label="Save as PDF">' + icon('download') + '</button>' +
      '<button class="btn" data-action="email" data-start="' + start + '" data-end="' + end + '">' + icon('send') + 'Send to ' + esc(config.therapistName || 'therapist') + '</button>' +
      '</div></div>';
    paint(html);
  }

  function emailReport(start, end) {
    if (!config.therapistEmail) { toast('Add your therapist’s email first'); return go('#/settings'); }
    if (!validEmail(config.therapistEmail)) { toast('Your therapist’s email doesn’t look complete'); return go('#/settings'); }
    if (config.scriptUrl) {
      if (!confirm('Send this week’s card to ' + config.therapistEmail + '?')) return;
      toast('Sending…');
      var wk = {}; R.range(start, end).forEach(function (d) { if (entries[d]) wk[d] = entries[d]; });
      api('send', { start: start, end: end, entries: wk }).then(function (j) { toast('Sent to ' + j.sentTo); })
        .catch(helperFailed);
      return;
    }
    var subject = (config.name ? config.name + '’s' : 'My') + ' diary card, ' + R.prettyRange(start, end);
    var body = R.buildText(entries, config, start, end);
    var prefix = 'mailto:' + encodeURIComponent(config.therapistEmail) + '?subject=' + encodeURIComponent(subject) + '&body=';
    var url = prefix + encodeURIComponent(body);
    if (url.length > 1900) {
      var note = '\n\n(Shortened for email — use Save as PDF or Share for the full card.)';
      while (body.length > 200 && (prefix + encodeURIComponent(body + note)).length > 1900) body = body.slice(0, -100);
      url = prefix + encodeURIComponent(body + note);
    }
    location.href = url;
  }
  function printReport(start, end) {
    document.getElementById('print-area').innerHTML = R.buildHTML(entries, config, start, end);
    setTimeout(function () { window.print(); }, 50);
  }
  function shareReport(start, end) {
    var text = R.buildText(entries, config, start, end);
    if (navigator.share) navigator.share({ title: 'Diary card', text: text }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast('Copied'); }, function () { toast('Couldn’t copy to clipboard'); });
    else toast('Sharing isn’t supported in this browser');
  }

  // ---------------- reminders (push notifications) ----------------
  var PUSH_HOURS = [8, 10, 12, 14, 16, 18, 20, 21, 22];
  function renderReminders() {
    var c = config, h = '<p class="section-label">Reminders</p><div class="card pad">';
    if (isIOSDevice && !isStandalone()) {
      h += '<p class="body-2">Reminder notifications work when you open Diary Card from your Home Screen, on iOS 16.4 or later.</p>';
    } else if (!pushSupported()) {
      h += '<p class="body-2">This browser can’t show reminder notifications. On a Mac, use Safari.</p>';
    } else if (!c.scriptUrl) {
      h += '<p class="body-2">Reminders are sent by the same free Google helper as auto-email. Set up <b>Auto-email</b> below, then turn reminders on here.</p>';
    } else {
      h += '<label class="toggle"><span>Remind me to fill out my card</span><input type="checkbox" role="switch" data-action="push-toggle"' + (c.pushOn ? ' checked' : '') + '></label>';
      if (c.pushOn) {
        h += '<div class="divider"></div><p class="caption" style="margin-bottom:12px">Remind me at</p><div class="chips">' +
          PUSH_HOURS.map(function (hr) {
            var on = c.pushHours.indexOf(hr) >= 0;
            return '<button class="chip ' + (on ? 'on' : '') + '" data-action="push-hour" data-h="' + hr + '" aria-pressed="' + on + '">' + (on ? icon('check') : '') + shortHour(hr) + '</button>';
          }).join('') + '</div>' +
          '<p class="caption" style="margin-top:16px">' + (c.pushHours.length ? 'Reminders stop for the day once your card is filled out.' : 'Pick at least one time.') + '</p>' +
          '<div class="divider"></div><button class="btn secondary sm" data-action="push-test">' + icon('bell') + 'Send a test notification</button>';
      }
    }
    return h + '</div>';
  }

  function b64url(bytes) { return btoa(String.fromCharCode.apply(null, bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function fromB64url(str) {
    var bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '===='.slice(0, (4 - str.length % 4) % 4));
    return Uint8Array.from(bin, function (ch) { return ch.charCodeAt(0); });
  }
  // The VAPID key pair identifies this app to Apple/Google's push service. The private half goes
  // only to your own Google helper, which signs each reminder with it.
  function vapidKeys() {
    var saved = load(KEY_VAPID, null);
    if (saved) return Promise.resolve(saved);
    var subtle = window.crypto.subtle;
    return subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']).then(function (kp) {
      return Promise.all([subtle.exportKey('jwk', kp.privateKey), subtle.exportKey('raw', kp.publicKey)]);
    }).then(function (k) {
      var keys = { publicKey: b64url(new Uint8Array(k[1])), d: k[0].d };
      store(KEY_VAPID, keys);
      return keys;
    });
  }

  function enablePush() {
    var createdSub = null;
    window.Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') throw new Error('Notifications are off for Diary Card. Turn them on in iPhone Settings → Notifications.');
      return Promise.all([vapidKeys(), navigator.serviceWorker.ready]);
    }).then(function (r) {
      var keys = r[0], pm = r[1].pushManager;
      return pm.getSubscription()
        .then(function (old) { return old && old.unsubscribe(); })
        .then(function () { return pm.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64url(keys.publicKey) }); })
        .then(function (sub) {
          createdSub = sub;
          config.pushOn = true;
          store(KEY_PUSH_ENDPOINT, sub.toJSON().endpoint);
          return api('push-subscribe', { push: { subscription: sub.toJSON(), vapid: keys } });
        });
    }).then(function () {
      saveConfig(false); refreshSettingsIfOpen(); toast('Reminders are on');
    }).catch(function (err) {
      if (createdSub && createdSub.unsubscribe) createdSub.unsubscribe().catch(function () {});
      try { localStorage.removeItem(KEY_PUSH_ENDPOINT); } catch (e) { /* ignore */ }
      config.pushOn = false; saveConfig(false); refreshSettingsIfOpen();
      if (err && err.title) helperFailed(err); else toast(err && err.message ? err.message : 'Couldn’t turn on reminders');
    });
  }

  function disablePush() {
    config.pushOn = false; saveConfig(false); refreshSettings();
    api('push-unsubscribe', { endpoint: load(KEY_PUSH_ENDPOINT, null) }).catch(function () {});
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); })
      .then(function (sub) { return sub && sub.unsubscribe(); }).catch(function () {});
    toast('Reminders are off');
  }

  // ---------------- SETTINGS ----------------
  function field(label, input) { return '<label class="field"><span>' + label + '</span>' + input + '</label>'; }
  function toggle(label, key, on) { return '<label class="toggle"><span>' + label + '</span><input type="checkbox" role="switch" data-cfg="' + key + '"' + (on ? ' checked' : '') + '></label>'; }
  function select(key, value, opts) {
    return '<select data-cfg="' + key + '">' + opts.map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (String(value) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    }).join('') + '</select>';
  }

  // Shown under the therapist's email: automatic emails only go to an address you have confirmed.
  function emailCheck() {
    var addr = config.therapistEmail;
    if (!addr) return '';
    if (!validEmail(addr)) return '<p class="caption warn">That doesn’t look like a complete email address yet.</p>';
    if (config.emailConfirmed === addr) return '<p class="caption email-ok">' + icon('check') + 'Address confirmed</p>';
    return '<p class="caption">Your card will be emailed to <b>' + esc(addr) + '</b>. Automatic sending waits until you confirm it.</p>' +
      '<button class="btn secondary sm" data-action="confirm-email">This address is right</button>';
  }
  function syncStatus() {
    var problem = syncProblem(), err = shownError();
    if (err) return errorBox(err, config.scriptUrl);
    if (problem) return '<p class="caption warn" style="margin-top:12px">' + esc(problem) + '</p>';
    if (syncState.ok) return '<p class="caption" style="margin-top:12px">Last synced ' + ago(syncState.ok) + '.' +
      (syncState.lastSent ? ' Last sent to your therapist ' + esc(R.pretty(syncState.lastSent)) + '.' : '') + '</p>';
    return '';
  }

  function renderSettings() {
    prefetchCode();
    paint(topbarTitle('Settings') + head('Settings', 'Changes save automatically.') +
      settingsGoals() + renderReminders() + settingsPeople() + settingsAutoEmail() + settingsAppearance() + settingsBackup() +
      legal('Your entries are stored on this device' + (config.scriptUrl ? ' and in your Google account' : '') + '.'));
  }
  function settingsGoals() {
    var h = '<p class="section-label">Goals</p><div class="card pad">' +
      '<p class="body-2" style="margin-bottom:16px">Each day you’ll rate the urge from 1 to 5 and whether you did it.</p><div id="goals">';
    config.goals.forEach(function (g, i) {
      h += '<div class="goal-row"><input type="text" data-goal="' + i + '" value="' + esc(g.label) + '" placeholder="Goal name" aria-label="Goal ' + (i + 1) + '">' +
        '<button class="icon-btn" data-action="del-goal" data-i="' + i + '" aria-label="Remove ' + esc(g.label) + '">' + icon('minus') + '</button></div>';
    });
    return h + '</div><button class="link" style="margin-top:' + (config.goals.length ? 8 : 0) + 'px" data-action="add-goal">' + icon('plus') + 'Add goal</button></div>';
  }
  function settingsPeople() {
    var c = config;
    return '<p class="section-label">You and your therapist</p><div class="card pad">' +
      field('Your first name', '<input type="text" data-cfg="name" value="' + esc(c.name) + '" autocomplete="given-name" placeholder="Shown on your card">') +
      field('Therapist’s name', '<input type="text" data-cfg="therapistName" value="' + esc(c.therapistName) + '" placeholder="e.g. Dr. Lee">') +
      field('Therapist’s email', '<input type="email" data-cfg="therapistEmail" value="' + esc(c.therapistEmail) + '" autocomplete="off" autocapitalize="off" placeholder="name@example.com">') +
      '<div id="email-check">' + emailCheck() + '</div>' +
      field('Session day', select('sessionDay', c.sessionDay, [['', 'Choose a day']].concat(DAYS_FULL.map(function (n, i) { return [i, n]; })))) +
      '</div>';
  }
  function settingsAutoEmail() {
    var c = config, connected = !!c.scriptUrl, broken = connected && !!shownError();
    var h = '<p class="section-label">Auto-email</p><div class="card pad">' +
      '<p class="status ' + (connected && !broken ? 'on' : '') + '">' +
      (!connected ? 'Not set up' : broken ? 'Connected, but not working right now' : 'Connected to your Google account') + '</p>';
    if (connected) {
      h += syncStatus() + '<div class="divider"></div>' +
        toggle('Send my card before each session', 'autoSend', c.autoSend) +
        field('When', select('sendWhen', c.sendWhen, [['eve', 'The night before'], ['morn', 'The morning of']])) +
        toggle('Send me a copy', 'ccMe', c.ccMe !== false) +
        field('Daily reminder if I haven’t filled it out', select('remindHour', c.remindHour, [['', 'Off']].concat([18, 19, 20, 21, 22].map(function (hr) { return [hr, hourLabel(hr)]; })))) +
        '<p class="caption" id="auto-summary" style="margin-top:16px">' + esc(autoSummary(true)) + '.</p>' +
        '<div class="divider"></div>' +
        '<button class="btn secondary sm" data-action="test">' + icon('mail') + 'Send a test to myself</button>' +
        '<details style="margin-top:12px"><summary>Connection</summary>' +
        field('Google Apps Script URL', '<input type="url" id="script-url-edit" value="' + esc(c.scriptUrl) + '" autocapitalize="off">') +
        '<div style="margin-top:12px"><button class="btn secondary sm" data-action="disconnect">Disconnect</button></div></details>';
    } else {
      h += '<p class="body-2" style="margin-top:12px">Emails your card to your therapist before each session. It’s free and runs in your own Google account. Setup takes about five minutes and is easiest on a computer.</p>' +
        '<ol class="steps">' +
        '<li>Copy the setup code below.</li>' +
        '<li>Open <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com</a>, start a <b>New project</b>, replace everything with the code, and <b>Save</b>.</li>' +
        '<li>Choose <b>Deploy → New deployment</b>, click the gear, pick <b>Web app</b>. Set <b>Execute as: Me</b> and <b>Who has access: Anyone</b>, then <b>Deploy</b>.</li>' +
        '<li>Click <b>Authorize access</b> and allow it. If Google warns the app isn’t verified, choose <b>Advanced</b>, then <b>Go to project</b>. It’s your own script.</li>' +
        '<li>Copy the <b>Web app URL</b>, paste it below, and tap <b>Connect</b>. You’ll get a test email.</li></ol>' +
        '<button class="btn secondary sm" data-action="copy-code">' + icon('copy') + 'Copy setup code</button>' +
        '<div class="divider"></div>' +
        field('Web app URL', '<input type="url" id="script-url" placeholder="https://script.google.com/macros/s/…" autocapitalize="off">') +
        '<div id="connect-error" hidden></div>' +
        '<div style="margin-top:12px"><button class="btn sm" data-action="connect">Connect</button></div>';
    }
    return h + '</div>';
  }
  function settingsAppearance() {
    return '<p class="section-label">Appearance</p><div class="card pad">' +
      toggle('Skeuomorphic look', 'skeuo', !!config.skeuo) +
      '<p class="caption" style="margin-top:12px">A leather-bound diary: stitched leather, lined paper, glossy buttons and a flip-clock streak. It has its own app icon too. iPhone only picks up an icon when the app is added to the Home Screen, and Safari keeps its own settings, so: open the app in Safari, turn this on there, then Share → Add to Home Screen. Removing the old one erases what’s saved in it, so tap <b>Download a backup</b> first (or have auto-email connected, which restores your days when you connect).</p></div>';
  }
  function settingsBackup() {
    return '<p class="section-label">Backup</p><div class="card list">' +
      '<button class="list-item" data-action="export"><span class="tile">' + icon('download') + '</span><span class="txt"><span class="headline">Download a backup</span></span></button>' +
      '<button class="list-item" data-action="import"><span class="tile">' + icon('restore') + '</span><span class="txt"><span class="headline">Restore from a file</span></span></button>' +
      (config.scriptUrl ? '<button class="list-item" data-action="pull"><span class="tile">' + icon('restore') + '</span><span class="txt"><span class="headline">Restore from Google</span></span></button>' : '') +
      '</div><p class="caption" style="margin:8px 4px 0">Backup files include your entries and settings, so keep them somewhere private.</p>' +
      '<input type="file" id="import-file" accept="application/json,.json" hidden>';
  }

  // ---------------- backup and the Google helper connection ----------------
  // Newer wins, day by day (each entry carries the time it was last changed).
  function mergeEntries(incoming) {
    Object.keys(incoming || {}).forEach(function (d) {
      var cur = entries[d], inc = incoming[d];
      if (isDay(d) && inc && typeof inc === 'object' && !Array.isArray(inc) && (!cur || (inc.updated || 0) > (cur.updated || 0))) entries[d] = inc;
    });
    saveEntries();
  }
  // Settings from a backup or the helper replace this device's, except what belongs to the device itself.
  function adoptConfig(incoming) {
    var keep = {};
    DEVICE_KEYS.forEach(function (k) { keep[k] = config[k]; });
    config = normalizeConfig(Object.assign(defaultConfig(), incoming, keep));
    delete config.tz; delete config.appUrl; // added by the helper, not settings
  }
  function restoreFile(text) {
    var data = JSON.parse(text);
    if (!data || !data.entries || typeof data.entries !== 'object' || Array.isArray(data.entries)) throw new Error('not a backup');
    mergeEntries(data.entries);
    if (data.config && typeof data.config === 'object' && !Array.isArray(data.config) && confirm('Also restore your settings?')) {
      var prevConfirmed = config.emailConfirmed;
      var url = data.config.scriptUrl;
      adoptConfig(data.config);
      // A backup file must not silently confirm a different therapist email.
      if (config.therapistEmail !== prevConfirmed) delete config.emailConfirmed;
      // The connection is restored only on request, and only to a real Apps Script address: a backup file
      // must not be able to send your diary somewhere else.
      if (validScriptUrl(url) && url !== config.scriptUrl && confirm('Also connect to the Google helper in this backup?\n' + url)) {
        config.scriptUrl = url;
        if (data.config.secret) config.secret = data.config.secret;
      }
      saveConfig();
    }
    Object.keys(entries).forEach(function (d) { dirty[d] = 1; }); store(KEY_DIRTY, dirty); scheduleSync();
  }

  var setupCode = null;
  function prefetchCode() {
    if (setupCode) return;
    fetch('apps-script/Code.gs').then(function (r) { return r.text(); }).then(function (t) { setupCode = t; }).catch(function () {});
  }

  function copyCode() {
    if (setupCode && navigator.clipboard) {
      navigator.clipboard.writeText(setupCode).then(function () { toast('Copied. Paste it into script.google.com'); },
        function () { window.open('apps-script/Code.gs', '_blank'); });
    } else if (!navigator.onLine) {
      toast('You’re offline. Connect to the internet to copy the setup code.');
    } else {
      window.open('apps-script/Code.gs', '_blank');
    }
  }

  function connectError(e, url) {
    var el = document.getElementById('connect-error');
    if (!el) return;
    el.innerHTML = !e ? '' : typeof e === 'string' ? errorBox({ title: 'That address won’t work', steps: [e] }) : errorBox(e, url);
    el.hidden = !e;
  }
  // Why an address won't work as the helper's, in words that say how to get the right one ('' if it's fine).
  function urlProblem(url) {
    if (!url) return 'Paste the Web app URL first. You get it after Deploy → New deployment.';
    if (!/^https:\/\/script\.google\.com\//.test(url)) return 'That isn’t an Apps Script address. It should start with https://script.google.com/macros/s/';
    if (/\/home\/|\/edit|\/d\//.test(url)) return 'That’s the address of the code editor, not the Web app. In Apps Script, choose Deploy → Manage deployments and copy the Web app URL (it ends in /exec).';
    if (/\/dev\/?$/.test(url)) return 'That’s the test address (ending in /dev), which only works while you’re signed in. Use the Web app URL ending in /exec from Deploy → Manage deployments.';
    if (!validScriptUrl(url)) return 'That address isn’t complete. Copy the whole Web app URL; it ends in /exec.';
    return '';
  }
  function connect() {
    var url = (document.getElementById('script-url').value || '').trim();
    var bad = urlProblem(url);
    if (bad) return connectError(bad);
    var prevConfig = Object.assign({}, config);
    config.scriptUrl = url;
    connectError('');
    toast('Connecting…');
    // Bring back what the helper already has (e.g. after re-adding the app to the Home Screen): your days, and
    // your settings as you last saved them, including choices like turning automatic sending off. Then a test email.
    var restored = 0;
    api('pull').then(function (j) {
      var remote = j.entries || {}, before = Object.keys(entries).length;
      mergeEntries(remote);
      restored = Object.keys(entries).length - before;
      if (j.config && Object.keys(j.config).length) adoptConfig(j.config);
      // Only upload entries the helper doesn't already have (or that are newer locally).
      var toUpload = {};
      Object.keys(entries).forEach(function (d) {
        if (!remote[d] || (entries[d].updated || 0) > (remote[d].updated || 0)) toUpload[d] = entries[d];
      });
      return api('test', { entries: toUpload });
    }).then(function (j) {
      var tooBig = Array.isArray(j.tooBig) ? j.tooBig : [];
      dirty = {};
      tooBig.forEach(function (d) { dirty[d] = 1; });
      store(KEY_DIRTY, dirty);
      if (tooBig.length) {
        syncState = { ok: Date.now(), lastSent: '', sendError: '', tooBig: tooBig };
        store(KEY_SYNC, syncState);
      }
      saveConfig(false); refreshSettingsIfOpen();
      toast('Connected. Test sent to ' + j.sentTo + (restored ? '. Brought back ' + restored + ' day' + (restored === 1 ? '' : 's') + ' from your Google backup.' : ''));
    }).catch(function (err) {
      config = prevConfig;
      config.scriptUrl = '';
      toast('Couldn’t connect');
      connectError(errData(err), url);
    });
  }

  // ---------------- events ----------------
  // What each button does. `d` and `step` are the day and step of the last check-in or Skills page drawn
  // (only meaningful for buttons on those pages).
  var ACTIONS = {
    'set': function (el, d) {
      var e = entry(d), v = el.dataset.v, val = v === 'yes' ? true : v === 'no' ? false : +v;
      if (el.dataset.kind === 'goals') {
        var g = goalEntry(e, el.dataset.id), k = el.dataset.sub;
        g[k] = g[k] === val ? null : val;
      } else {
        e.emotions[el.dataset.id] = e.emotions[el.dataset.id] === val ? null : val;
      }
      touch(d); refreshStep();
    },
    'zero': function (el, d) {
      var e = entry(d);
      R.EMOTIONS.forEach(function (em) { if (!has(e.emotions[em.id])) e.emotions[em.id] = 0; });
      touch(d); refreshStep();
    },
    'skill': function (el, d) { toggleSkill(d, +el.dataset.n); refreshStep(); },
    'ref-skill': function (el, d) { toggleSkill(d, +el.dataset.n); keepScroll(function () { renderSkills(d); }); },
    'rating': function (el, d) {
      var e = entry(d), r = +el.dataset.v;
      e.skillsRating = e.skillsRating === r ? null : r;
      touch(d); refreshStep();
    },
    'add-goal-inline': function () { addGoalInline(); },
    'next': function (el, d, step) { go('#/day/' + d + '/' + STEPS[Math.min(STEPS.length - 1, STEPS.indexOf(step) + 1)]); },
    'prev': function (el, d, step) { go('#/day/' + d + '/' + STEPS[Math.max(0, STEPS.indexOf(step) - 1)]); },
    'finish': function (el, d) {
      var e = entry(d), ta = document.getElementById('notes');
      if (ta) e.notes = ta.value;
      flushTouch();
      if (!R.isFilled(e)) { toast('Nothing to save yet. Add at least one answer.'); return; } // a blank day is not a done day
      if (!e.done) e.doneOn = today(); // remember when it was first finished, to show catch-up days differently
      e.done = true; touch(d);
      go('#/done/' + d);
    },
    'jump': function (el) {
      var sec = document.getElementById('m-' + el.dataset.m);
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    'skills-day': function (el, d) {
      var nd = R.addDays(d, +el.dataset.n);
      if (nd <= today()) location.replace('#/skills/' + nd);
    },
    'shift-day': function (el, d, step) {
      var nd = R.addDays(d, +el.dataset.n);
      if (nd <= today()) go('#/day/' + nd + '/' + step);
    },
    'back': function () { go(returnTo || '#/'); },
    'month': function (el) { homeMonth = el.dataset.m === today().slice(0, 7) ? null : el.dataset.m; keepScroll(renderHome); },
    'email': function (el) { emailReport(el.dataset.start, el.dataset.end); },
    'print': function (el) { printReport(el.dataset.start, el.dataset.end); },
    'share': function (el) { shareReport(el.dataset.start, el.dataset.end); },
    'add-goal': function () {
      config.goals.push(newGoal(''));
      saveConfig(); refreshSettings();
      var inputs = document.querySelectorAll('[data-goal]'); inputs[inputs.length - 1].focus();
    },
    'del-goal': function (el) {
      var i = +el.dataset.i, gl = config.goals[i];
      if (!gl.label || confirm('Remove “' + gl.label + '”? Past entries keep their data.')) { config.goals.splice(i, 1); saveConfig(); refreshSettings(); }
    },
    'confirm-email': function () { config.emailConfirmed = config.therapistEmail; saveConfig(); refreshSettings(); toast('Address confirmed'); },
    'push-toggle': function () { if (config.pushOn) disablePush(); else enablePush(); },
    'push-hour': function (el) {
      var hr = +el.dataset.h, i = config.pushHours.indexOf(hr);
      if (i >= 0) config.pushHours.splice(i, 1); else config.pushHours.push(hr);
      config.pushHours.sort(function (x, y) { return x - y; });
      saveConfig(); refreshSettings();
    },
    'push-test': function () {
      toast('Sending…');
      api('push-test', { endpoint: load(KEY_PUSH_ENDPOINT, null) }).then(function () { toast('Sent. It can take a few seconds to arrive.'); }).catch(helperFailed);
    },
    'apply-update': function () { applyUpdate(); },
    'copy-code': function () { copyCode(); },
    'connect': function () { connect(); },
    'disconnect': function () {
      if (!confirm('Disconnect from your Google helper? Your entries stay on this device.')) return;
      if (config.pushOn) disablePush();
      clearTimeout(syncTimer);
      config.scriptUrl = '';
      config.pushOn = false;
      syncState = {}; actionError = null;
      try { localStorage.removeItem(KEY_SYNC); } catch (e) { /* ignore */ }
      saveConfig(false); refreshSettings();
      toast('Disconnected');
    },
    'test': function () {
      toast('Sending test…');
      var recent = {}, from = R.addDays(today(), -14);
      Object.keys(entries).forEach(function (k) { if (k >= from) recent[k] = entries[k]; });
      api('test', { entries: recent }).then(function (j) { toast('Test sent to ' + j.sentTo); }).catch(helperFailed);
    },
    'export': function () {
      var blob = new Blob([JSON.stringify({ app: 'dbt-diary-card', version: 2, exported: new Date().toISOString(), config: config, entries: entries }, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = 'diary-card-backup-' + today() + '.json';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    },
    'import': function () { document.getElementById('import-file').click(); },
    'pull': function () {
      if (!confirm('Merge your Google backup into this device?')) return;
      api('pull').then(function (j) { mergeEntries(j.entries); toast('Restored'); }).catch(helperFailed);
    }
  };
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-go],[data-action]');
    if (!el || el.disabled) return;
    if (el.dataset.go) {
      if (el.dataset.go.indexOf('#/skills') === 0 && location.hash.indexOf('#/skills') !== 0) returnTo = location.hash || '#/';
      return go(el.dataset.go);
    }
    var act = ACTIONS[el.dataset.action];
    if (act) act(el, $app.dataset.day, $app.dataset.step);
  });

  // Keyboard shortcuts (handy on a Mac): → / Return next, ← back, Esc close.
  document.addEventListener('keydown', function (ev) {
    var tag = ev.target && ev.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var h = location.hash;
    if (ev.key === 'Escape') {
      var nav = $app.querySelector('.topbar .icon-btn.nav');
      if (nav) { ev.preventDefault(); nav.click(); }
      return;
    }
    if (h.indexOf('#/day/') !== 0 || (ev.key === 'Enter' && tag === 'BUTTON')) return;
    var target = ev.key === 'ArrowRight' || ev.key === 'Enter' ? $app.querySelector('[data-action="next"], [data-action="finish"]')
      : ev.key === 'ArrowLeft' ? $app.querySelector('[data-action="prev"]') : null;
    if (target) { ev.preventDefault(); target.click(); }
  });

  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.id === 'import-file' && el.files && el.files[0]) {
      var file = el.files[0];
      el.value = '';
      var fr = new FileReader();
      fr.onload = function () {
        try { restoreFile(fr.result); } catch (e) { toast('That file doesn’t look like a backup'); return; }
        toast('Backup restored'); refreshSettings();
      };
      fr.readAsText(file);
      return;
    }
    if (el.dataset.cfg && (el.tagName === 'SELECT' || el.type === 'checkbox')) {
      config[el.dataset.cfg] = el.type === 'checkbox' ? el.checked : el.value;
      saveConfig(); refreshSettings();
    } else if (el.id === 'script-url-edit') {
      // Changing the helper's address: only a complete, real one is saved, so nothing goes to a half-typed URL.
      var url = el.value.trim(), bad = urlProblem(url);
      if (bad) { toast(bad); el.value = config.scriptUrl; return; }
      if (url !== config.scriptUrl) { config.scriptUrl = url; saveConfig(); toast('Saved'); }
    } else if (el.tagName === 'INPUT' && (el.dataset.goal !== undefined || el.dataset.cfg)) {
      // Text boxes already saved on every keystroke; this fires once on leaving a changed box, to say so.
      toast('Saved', 1500);
    }
  });
  document.addEventListener('input', function (ev) {
    var el = ev.target;
    if (el.dataset.goal !== undefined) { config.goals[+el.dataset.goal].label = el.value; saveConfig(); }
    else if (el.dataset.cfg && el.tagName === 'INPUT' && el.type !== 'checkbox') {
      config[el.dataset.cfg] = el.value.trim(); saveConfig();
      if (el.dataset.cfg === 'therapistEmail') {
        var chk = document.getElementById('email-check');
        if (chk) chk.innerHTML = emailCheck();
        var sum = document.getElementById('auto-summary');
        if (sum) sum.textContent = autoSummary(true) + '.';
      }
    }
  });

  // ---------------- boot ----------------
  var waitingWorker = null, updating = false;
  function showUpdate(worker) {
    waitingWorker = worker;
    var el = document.getElementById('update');
    el.innerHTML = '<div class="update card"><span class="txt"><span class="headline">A new version is ready</span></span>' +
      '<button class="btn sm" data-action="apply-update">Update</button></div>';
    el.hidden = false;
  }
  // Tap "Update": show progress, switch to the new version, reload, then confirm.
  function applyUpdate() {
    if (updating) return;
    updating = true;
    var el = document.getElementById('update');
    el.querySelector('.headline').textContent = 'Updating…';
    el.querySelector('button').disabled = true;
    store(KEY_JUST_UPDATED, true);
    if (waitingWorker) waitingWorker.postMessage('skip-waiting');
    setTimeout(function () { location.reload(); }, 2500); // fallback if the switch is slow
  }
  if (load(KEY_JUST_UPDATED, false)) {
    try { localStorage.removeItem(KEY_JUST_UPDATED); } catch (e) { /* ignore */ }
    setTimeout(function () { toast(WHATS_NEW ? 'Updated. ' + WHATS_NEW : 'Updated.', 5000); }, 300);
  }
  if (navigator.serviceWorker && location.protocol !== 'file:') {
    var sw = navigator.serviceWorker;
    sw.register('sw.js').then(function (reg) {
      function track(w) {
        if (w) w.addEventListener('statechange', function () { if (w.state === 'installed' && sw.controller) showUpdate(w); });
      }
      if (reg.waiting && sw.controller) showUpdate(reg.waiting);
      track(reg.installing);
      reg.addEventListener('updatefound', function () { track(reg.installing); });
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reg.update().catch(function () {}); });
    }).catch(function () {});
    // Reload once the new version takes over — but only when you asked for it.
    sw.addEventListener('controllerchange', function () { if (updating) location.reload(); });
  }
  var lastVisibleDay = today();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      var nowDay = today();
      if (nowDay !== lastVisibleDay) { lastVisibleDay = nowDay; draw(); }
      else if (!location.hash || location.hash === '#/') { renderHome(); renderSide('today'); }
      scheduleSync();
    } else flushTouch();
  });
  render();
  if (Object.keys(dirty).length) scheduleSync();
})();
