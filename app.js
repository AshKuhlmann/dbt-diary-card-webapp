/* DBT Diary Card — app logic. Everything is stored on this device (localStorage).
 * Optional: syncs to your own Google Apps Script so it can email your therapist. */
(function () {
  'use strict';
  var R = DiaryReport;
  var $app = document.getElementById('app');

  // ---------------- storage ----------------
  var KEY_E = 'dc.entries', KEY_C = 'dc.config', KEY_DIRTY = 'dc.dirty';
  function load(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Couldn’t save — storage is full or blocked'); } }

  var entries = load(KEY_E, {});
  var config = load(KEY_C, null) || {
    name: '', therapistName: '', therapistEmail: '',
    sessionDay: '', sendWhen: 'eve', autoSend: true, ccMe: true, remindHour: '',
    trackers: JSON.parse(JSON.stringify(R.DEFAULT_TRACKERS)),
    scriptUrl: '', secret: '', welcomed: false
  };
  if (!config.secret) { config.secret = randomId(); store(KEY_C, config); }
  var dirty = load(KEY_DIRTY, {});

  function saveEntries() { store(KEY_E, entries); }
  function saveConfig(sync) { store(KEY_C, config); if (sync !== false) scheduleSync(); }
  function randomId() {
    var a = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});

  // ---------------- helpers ----------------
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function has(v) { return v !== undefined && v !== null && v !== ''; }
  function entry(d) {
    if (!entries[d]) entries[d] = { emotions: {}, trackers: {}, skills: [], skillsRating: null, notes: '', done: false };
    var e = entries[d];
    e.emotions = e.emotions || {}; e.trackers = e.trackers || {}; e.skills = e.skills || [];
    return e;
  }
  function touch(d) {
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
  var toastTimer;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  function haptic() { if (navigator.vibrate) navigator.vibrate(8); }
  var DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function hourLabel(h) { h = +h; return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }

  // colors for the 0–6 buttons
  var NEG = ['#8cc7ae', '#f4c09a', '#f2a58a', '#ee8b7f', '#e8737d', '#dc5d80', '#c94a83'];
  var POS = ['#b9b4cc', '#cde6a0', '#b4de98', '#98d394', '#7cc890', '#5fbb8b', '#45ad86'];
  function modColor(id) { for (var i = 0; i < R.MODULES.length; i++) if (R.MODULES[i].id === id) return R.MODULES[i].color; return '#7c6cf0'; }

  // ---------------- sync with Google Apps Script ----------------
  var syncTimer;
  function scheduleSync() {
    if (!config.scriptUrl) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { sync().catch(function () {}); }, 1500);
  }
  function publicConfig() {
    var c = {};
    Object.keys(config).forEach(function (k) { if (k !== 'scriptUrl' && k !== 'secret' && k !== 'welcomed') c[k] = config[k]; });
    c.tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    c.appUrl = location.href.split('#')[0];
    return c;
  }
  function api(action, extra) {
    var body = { action: action, secret: config.secret, config: publicConfig() };
    if (extra) Object.keys(extra).forEach(function (k) { body[k] = extra[k]; });
    return fetch(config.scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow'
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) throw new Error(j.error || 'Something went wrong');
      return j;
    });
  }
  function dirtyEntries() {
    var out = {};
    Object.keys(dirty).forEach(function (d) { if (entries[d]) out[d] = entries[d]; });
    return out;
  }
  function sync() {
    if (!config.scriptUrl || !navigator.onLine) return Promise.resolve();
    var sent = Object.keys(dirty);
    return api('sync', { entries: dirtyEntries() }).then(function () {
      sent.forEach(function (d) { delete dirty[d]; });
      store(KEY_DIRTY, dirty);
      config.lastSync = Date.now(); store(KEY_C, config);
    });
  }
  window.addEventListener('online', scheduleSync);

  // ---------------- routing ----------------
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  window.addEventListener('hashchange', render);

  function render() {
    var h = location.hash.replace(/^#\/?/, '').split('/');
    window.scrollTo(0, 0);
    if (h[0] === 'day' && h[1]) return renderStep(h[1], h[2] || 'feel');
    if (h[0] === 'done') return renderDone(h[1] || today());
    if (h[0] === 'report') return renderReport(h[1]);
    if (h[0] === 'settings') return renderSettings();
    return renderHome();
  }

  // ---------------- HOME ----------------
  function renderHome() {
    var t = today(), e = entries[t];
    var doneToday = e && e.done, partial = !doneToday && R.isFilled(e);
    var hour = new Date().getHours();
    var hi = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    var s = streak();
    var html = '';

    html += '<div class="top"><div><h1>' + hi + (config.name ? ', ' + esc(config.name) : '') + '</h1>' +
      '<div class="sub">' + esc(R.pretty(t)) + (s > 1 ? ' · 🔥 ' + s + '-day streak' : '') + '</div></div>' +
      '<button class="icon-btn" data-go="#/settings" aria-label="Settings">⚙️</button></div>';

    html += '<div class="hero">';
    if (doneToday) {
      html += '<div class="big-emoji">🌷</div><h2>Today’s card is done</h2><p>Nice work showing up for yourself.</p>' +
        '<button class="btn" data-go="#/day/' + t + '/feel">Edit today</button>';
    } else {
      html += '<div class="big-emoji">' + (partial ? '✍️' : '🌤️') + '</div><h2>' + (partial ? 'Pick up where you left off' : 'How was today?') + '</h2>' +
        '<p>About 2 minutes. Just tap — no typing needed.</p>' +
        '<button class="btn" data-go="#/day/' + t + '/feel">' + (partial ? 'Continue' : 'Fill out today’s card') + ' →</button>';
    }
    html += '</div>';

    // Week strip
    html += '<div class="card"><h3>Last 7 days · tap any day to fill or edit</h3><div class="week">';
    for (var i = 6; i >= 0; i--) {
      var d = R.addDays(t, -i), en = entries[d];
      var cls = en && en.done ? 'done' : R.isFilled(en) ? 'partial' : '';
      html += '<button class="day ' + cls + (i === 0 ? ' today' : '') + '" data-go="#/day/' + d + '/feel" aria-label="' + esc(R.pretty(d)) + '">' +
        R.DAY_SHORT[R.weekday(d)] + '<span class="dot">' + (cls === 'done' ? '✓' : '') + '</span><span class="num">' + R.parse(d).getUTCDate() + '</span></button>';
    }
    html += '</div></div>';

    // Welcome / tips
    if (!config.welcomed) {
      html += '<div class="card"><h2>👋 Welcome!</h2><p class="muted">Your paper card has blank columns for personal targets. ' +
        'I filled in a few common ones (like urges) — you can rename, add or remove them in <b>Settings</b> with your therapist.</p>' +
        '<div class="row"><button class="btn secondary small" data-go="#/settings">Open Settings</button><button class="btn ghost small" data-action="dismiss-welcome">Got it</button></div></div>';
    }
    var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIOS && !navigator.standalone) {
      html += '<div class="card install-tip"><div class="ico">📲</div><div><b>Put this on your Home Screen</b><div class="muted">Tap the <b>Share</b> button <span aria-hidden="true">(□↑)</span> in Safari, then <b>Add to Home Screen</b>. It’ll open like a real app.</div></div></div>';
    }

    // Menu
    var auto = autoSummary();
    html += '<div class="card list">' +
      '<button class="list-item" data-go="#/report"><span class="ico">📄</span><span class="txt">Weekly card for therapy<small>Preview, email, or save as PDF</small></span><span class="chev">›</span></button>' +
      '<button class="list-item" data-go="#/settings"><span class="ico">✉️</span><span class="txt">Auto-email &amp; settings<small>' + esc(auto) + '</small></span><span class="chev">›</span></button>' +
      '</div>';

    $app.innerHTML = html;
  }

  function autoSummary() {
    if (!config.scriptUrl) return 'Auto-email is off — set it up in 5 min';
    if (!config.autoSend || !config.therapistEmail || !has(config.sessionDay)) return 'Connected · add session day to auto-send';
    var sd = +config.sessionDay;
    var when = config.sendWhen === 'morn' ? DAYS_FULL[sd] + ' at 7 AM' : DAYS_FULL[(sd + 6) % 7] + ' at 8 PM';
    return 'Sends to ' + (config.therapistName || config.therapistEmail) + ' every ' + when;
  }

  // ---------------- CHECK-IN ----------------
  function steps() { return config.trackers && config.trackers.length ? ['feel', 'urges', 'skills', 'rating', 'notes'] : ['feel', 'skills', 'rating', 'notes']; }

  function scaleRow(kind, id, label, emoji, value, positive) {
    var cols = positive ? POS : NEG;
    var h = '<div class="rate"><div class="rate-head"><div class="rate-label">' + (emoji ? '<span class="em">' + emoji + '</span>' : '') + esc(label) + '</div>' +
      '<div class="rate-val">' + (has(value) ? esc(R.SCALE_06[value]) : '&nbsp;') + '</div></div><div class="scale">';
    for (var i = 0; i <= 6; i++) {
      var on = value === i;
      h += '<button data-action="set" data-kind="' + kind + '" data-id="' + esc(id) + '" data-v="' + i + '" class="' + (on ? 'on' : '') + '"' +
        (on ? ' style="background:' + cols[i] + '"' : '') + ' aria-label="' + esc(label) + ' ' + i + ': ' + esc(R.SCALE_06[i]) + '" aria-pressed="' + on + '">' + i + '</button>';
    }
    return h + '</div></div>';
  }

  function renderStep(d, step) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today()) return go('#/');
    var list = steps();
    if (list.indexOf(step) < 0) step = 'feel';
    var idx = list.indexOf(step);
    var e = entry(d);
    var html = '';

    html += '<div class="top"><button class="back-btn" data-go="#/">‹ Home</button>' +
      '<div class="date-pill"><button data-action="shift-day" data-n="-1" aria-label="Previous day">‹</button><span>' + esc(dayLabel(d)) + '</span>' +
      '<button data-action="shift-day" data-n="1" aria-label="Next day"' + (d >= today() ? ' disabled' : '') + '>›</button></div></div>';
    html += '<div class="progress">' + list.map(function (_, i) { return '<span class="' + (i <= idx ? 'on' : '') + '"></span>'; }).join('') + '</div>';

    if (step === 'feel') {
      html += '<h1 class="step-title">How strong did these get?</h1><p class="step-sub">Rate the <b>highest</b> each feeling got ' + (d === today() ? 'today' : 'that day') + '. 0 = not at all.</p>';
      html += '<div class="quick"><button data-action="zero" data-kind="emotions">Set blanks to 0</button></div>';
      html += '<div class="card" style="padding:0">';
      R.EMOTIONS.forEach(function (em) { html += scaleRow('emotions', em.id, em.label, em.emoji, e.emotions[em.id], em.positive); });
      html += '</div>';
    }

    if (step === 'urges') {
      html += '<h1 class="step-title">Urges &amp; actions</h1><p class="step-sub">Your personal targets. Be honest — this is just information, not a grade. 💜</p>';
      html += '<div class="quick"><button data-action="zero" data-kind="trackers">None of these today</button></div>';
      html += '<div class="card" style="padding:0">';
      config.trackers.forEach(function (t) {
        var v = e.trackers[t.id];
        if (t.type === 'yn') {
          html += '<div class="rate"><div class="rate-head"><div class="rate-label">' + esc(t.label) + '</div></div><div class="yn">' +
            '<button class="no ' + (v === false ? 'on' : '') + '" data-action="set" data-kind="trackers" data-id="' + esc(t.id) + '" data-v="no" aria-pressed="' + (v === false) + '">No</button>' +
            '<button class="yes ' + (v === true ? 'on' : '') + '" data-action="set" data-kind="trackers" data-id="' + esc(t.id) + '" data-v="yes" aria-pressed="' + (v === true) + '">Yes</button></div></div>';
        } else {
          html += scaleRow('trackers', t.id, t.label, '', v, false);
        }
      });
      html += '</div>';
    }

    if (step === 'skills') {
      html += '<h1 class="step-title">Skills you used</h1><p class="step-sub">Tap any you practiced — even a little counts.</p>';
      html += '<div class="chip-count"><span>' + (e.skills.length ? e.skills.length + ' selected ✓' : 'None selected yet') + '</span></div>';
      R.MODULES.forEach(function (m) {
        var c = m.color;
        html += '<div class="module card"><h3><i style="background:' + c + '"></i>' + esc(m.label) + '</h3><div class="chips">';
        R.SKILLS.filter(function (s) { return s.m === m.id; }).forEach(function (s) {
          var on = e.skills.indexOf(s.n) >= 0;
          html += '<button class="chip ' + (on ? 'on' : '') + '" data-action="skill" data-n="' + s.n + '"' + (on ? ' style="background:' + c + '"' : '') +
            (s.hint ? ' title="' + esc(s.hint) + '"' : '') + ' aria-pressed="' + on + '">' + (on ? '<span class="check">✓</span>' : '') + esc(s.label) + '</button>';
        });
        html += '</div></div>';
      });
    }

    if (step === 'rating') {
      html += '<h1 class="step-title">How did skills go overall?</h1><p class="step-sub">Pick the one that fits best.</p><div class="options">';
      R.SCALE_07.forEach(function (txt, i) {
        var on = e.skillsRating === i;
        html += '<button class="' + (on ? 'on' : '') + '" data-action="rating" data-v="' + i + '" aria-pressed="' + on + '"><b>' + i + '</b><span>' + esc(txt) + '</span></button>';
      });
      html += '</div>';
    }

    if (step === 'notes') {
      html += '<h1 class="step-title">Anything to remember?</h1><p class="step-sub">Optional. A word or two about what happened, what helped, or what to bring up in session.</p>';
      html += '<textarea id="notes" placeholder="e.g. Big argument at work. Used opposite action and went for a walk — helped a bit.">' + esc(e.notes || '') + '</textarea>';
      html += '<p class="tiny" style="margin-top:8px">Tip: tap the 🎤 on your keyboard to speak instead of type.</p>';
    }

    var last = idx === list.length - 1;
    html += '<div class="bottom-bar"><div class="inner">' +
      (idx > 0 ? '<button class="btn back" data-action="prev" aria-label="Back">‹</button>' : '') +
      '<button class="btn" data-action="' + (last ? 'finish' : 'next') + '">' + (last ? 'Save ✓' : 'Next →') + '</button></div></div>';

    $app.innerHTML = html;
    $app.dataset.day = d; $app.dataset.step = step;

    var ta = document.getElementById('notes');
    if (ta) ta.addEventListener('input', function () { entry(d).notes = ta.value; touchSoon(d); });
  }
  var touchTimer;
  function touchSoon(d) { clearTimeout(touchTimer); touchTimer = setTimeout(function () { touch(d); }, 500); }

  function renderDone(d) {
    var s = streak();
    var msgs = ['You showed up for yourself today.', 'Every card is data for your therapy. Well done.', 'Small steps, big change.', 'That’s one more day of practicing awareness.'];
    var html = '<div class="done-wrap"><div class="big">🌷</div><h1>Saved!</h1><p class="muted">' + msgs[Math.floor(Math.random() * msgs.length)] + '</p>' +
      (s > 1 ? '<p style="font-size:20px;font-weight:700">🔥 ' + s + ' days in a row</p>' : '') + '</div>';
    var missing = [];
    for (var i = 1; i <= 6; i++) { var dd = R.addDays(today(), -i); if (!R.isFilled(entries[dd])) missing.push(dd); }
    if (missing.length && missing.length < 6) {
      html += '<div class="card" style="margin-top:20px"><b>Catch up?</b><p class="muted" style="margin:4px 0 12px">You missed ' + missing.map(function (x) { return R.DAY_SHORT[R.weekday(x)]; }).join(', ') +
        '. Rough guesses are still helpful.</p><button class="btn secondary" data-go="#/day/' + missing[0] + '/feel">Fill in ' + esc(dayLabel(missing[0])) + '</button></div>';
    }
    html += '<div class="bottom-bar"><div class="inner"><button class="btn" data-go="#/">Done</button></div></div>';
    $app.innerHTML = html;
    confetti();
  }
  function confetti() {
    var bits = ['🌸', '✨', '💜', '🌷', '⭐', '🫶'];
    for (var i = 0; i < 18; i++) {
      var el = document.createElement('div');
      el.className = 'confetti';
      el.textContent = bits[i % bits.length];
      el.style.left = Math.random() * 100 + 'vw';
      el.style.animationDuration = 1.8 + Math.random() * 1.6 + 's';
      el.style.animationDelay = Math.random() * .4 + 's';
      document.body.appendChild(el);
      setTimeout(function (x) { x.remove(); }.bind(null, el), 4000);
    }
  }

  // ---------------- REPORT ----------------
  function defaultEnd() {
    var t = today();
    if (has(config.sessionDay)) {
      // the week leading up to the next session
      var sd = +config.sessionDay, d = t;
      for (var i = 0; i < 7; i++) { if (R.weekday(d) === sd) break; d = R.addDays(d, 1); }
      var end = R.addDays(d, -1);
      return end > t ? t : end;
    }
    return entries[t] && entries[t].done ? t : R.addDays(t, -1);
  }
  function renderReport(end) {
    if (!end || !/^\d{4}-\d{2}-\d{2}$/.test(end)) end = defaultEnd();
    var start = R.addDays(end, -6);
    var html = '<div class="top"><button class="back-btn" data-go="#/">‹ Home</button>' +
      '<div class="date-pill"><button data-action="shift-week" data-end="' + R.addDays(end, -7) + '" aria-label="Previous week">‹</button><span>' + esc(R.prettyShort(start) + ' – ' + R.prettyShort(end)) + '</span>' +
      '<button data-action="shift-week" data-end="' + R.addDays(end, 7) + '" aria-label="Next week"' + (end >= today() ? ' disabled' : '') + '>›</button></div></div>';
    html += '<h1 class="step-title">Your weekly card</h1><p class="step-sub">This is what your therapist sees.</p>';
    html += '<div class="stack" style="margin-bottom:16px">';
    html += '<button class="btn" data-action="email" data-start="' + start + '" data-end="' + end + '">✉️ Email to ' + esc(config.therapistName || 'therapist') + '</button>';
    html += '<div class="row"><button class="btn secondary" data-action="print" data-start="' + start + '" data-end="' + end + '">📄 Save PDF</button>' +
      '<button class="btn secondary" data-action="share" data-start="' + start + '" data-end="' + end + '">📤 Share</button></div></div>';
    html += '<div class="report-frame">' + R.buildHTML(entries, config, start, end) + '</div>';
    html += '<p class="tiny" style="text-align:center;margin-top:12px">Swipe the tables sideways to see every column.</p>';
    $app.innerHTML = html;
  }

  function emailReport(start, end) {
    if (config.scriptUrl && config.therapistEmail) {
      if (!confirm('Send this card to ' + config.therapistEmail + ' now?')) return;
      toast('Sending…');
      var wk = {}; R.range(start, end).forEach(function (d) { if (entries[d]) wk[d] = entries[d]; });
      api('send', { start: start, end: end, entries: wk }).then(function (j) { toast('Sent to ' + j.sentTo + ' ✓'); })
        .catch(function (err) { toast('Couldn’t send: ' + err.message); });
      return;
    }
    if (!config.therapistEmail) { toast('Add your therapist’s email in Settings first'); return go('#/settings'); }
    // no Google helper: open Mail with a text version
    var subject = (config.name ? config.name + '’s' : 'My') + ' diary card — ' + R.prettyShort(start) + ' to ' + R.prettyShort(end);
    var body = R.buildText(entries, config, start, end) + '\n\n(Tip: you can also attach the PDF from “Save PDF”.)';
    location.href = 'mailto:' + encodeURIComponent(config.therapistEmail) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }

  function printReport(start, end) {
    var area = document.getElementById('print-area');
    area.innerHTML = R.buildHTML(entries, config, start, end);
    setTimeout(function () { window.print(); }, 50);
  }

  function shareReport(start, end) {
    var text = R.buildText(entries, config, start, end);
    if (navigator.share) {
      navigator.share({ title: 'Diary card', text: text }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { toast('Copied to clipboard'); });
    }
  }

  // ---------------- SETTINGS ----------------
  var setupCode = null;
  function prefetchCode() {
    if (setupCode) return;
    fetch('apps-script/Code.gs').then(function (r) { return r.text(); }).then(function (t) { setupCode = t; }).catch(function () {});
  }

  function renderSettings() {
    prefetchCode();
    var c = config;
    var html = '<div class="top"><button class="back-btn" data-go="#/">‹ Home</button></div>';
    html += '<h1 class="step-title">Settings</h1><p class="step-sub">Changes save automatically.</p>';

    html += '<div class="card"><h3>About you</h3>' +
      field('Your first name (shows on the card)', '<input type="text" data-cfg="name" value="' + esc(c.name) + '" autocomplete="given-name" placeholder="e.g. Ash">') + '</div>';

    html += '<div class="card"><h3>Your therapist</h3>' +
      field('Therapist’s name', '<input type="text" data-cfg="therapistName" value="' + esc(c.therapistName) + '" placeholder="e.g. Dr. Lee">') +
      field('Therapist’s email', '<input type="email" data-cfg="therapistEmail" value="' + esc(c.therapistEmail) + '" autocomplete="off" placeholder="name@clinic.com">') +
      field('Session day', '<select data-cfg="sessionDay"><option value="">Choose…</option>' + DAYS_FULL.map(function (n, i) {
        return '<option value="' + i + '"' + (String(c.sessionDay) === String(i) ? ' selected' : '') + '>' + n + '</option>';
      }).join('') + '</select>') + '</div>';

    // Auto email
    var connected = !!c.scriptUrl;
    html += '<div class="card"><h3>Auto-email</h3>' +
      '<p style="margin:0 0 12px"><span class="status ' + (connected ? 'on' : 'off') + '">' + (connected ? '● Connected' : '○ Not set up') + '</span></p>';
    if (connected) {
      html += '<label class="toggle"><span>Email my card automatically before each session</span><input type="checkbox" data-cfg="autoSend"' + (c.autoSend ? ' checked' : '') + '></label>' +
        field('When to send it', '<select data-cfg="sendWhen">' +
          '<option value="eve"' + (c.sendWhen !== 'morn' ? ' selected' : '') + '>The night before, at 8 PM</option>' +
          '<option value="morn"' + (c.sendWhen === 'morn' ? ' selected' : '') + '>The morning of, at 7 AM</option></select>') +
        '<label class="toggle"><span>Send me a copy too</span><input type="checkbox" data-cfg="ccMe"' + (c.ccMe !== false ? ' checked' : '') + '></label>' +
        field('Remind me by email if I haven’t filled out the day', '<select data-cfg="remindHour"><option value="">No reminders</option>' +
          [17, 18, 19, 20, 21, 22].map(function (h) { return '<option value="' + h + '"' + (String(c.remindHour) === String(h) ? ' selected' : '') + '>Yes, at ' + hourLabel(h) + '</option>'; }).join('') + '</select>') +
        '<p class="muted">' + esc(autoSummary()) + '.</p>' +
        '<div class="stack"><button class="btn secondary" data-action="test">Send a test email to me</button>' +
        '<details><summary>Connection details</summary>' + field('Google helper URL', '<input type="url" data-cfg="scriptUrl" value="' + esc(c.scriptUrl) + '">') + '</details></div>';
    } else {
      html += '<p class="muted" style="margin-top:0">Free, private, uses your own Google account. One-time setup takes about 5 minutes — easiest on a computer.</p>' +
        '<ol class="steps">' +
        '<li>Tap <b>Copy setup code</b> below (or open <a href="apps-script/Code.gs" target="_blank">this file</a> on your computer and copy it all).</li>' +
        '<li>Go to <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com</a> → <b>New project</b>. Delete what’s there and paste.</li>' +
        '<li>Click 💾 <b>Save</b>, pick <code>setup</code> in the function menu, click <b>▶ Run</b>, and allow access (“Advanced → Go to project” if Google warns you — it’s your own script).</li>' +
        '<li>Click <b>Deploy → New deployment</b> → ⚙️ <b>Web app</b>. Set <i>Execute as</i>: <b>Me</b>, <i>Who has access</i>: <b>Anyone</b>. Click <b>Deploy</b> and copy the <b>Web app URL</b>.</li>' +
        '<li>Paste that URL here and tap <b>Connect</b>. You’ll get a test email. 🎉</li></ol>' +
        '<div class="stack"><button class="btn secondary" data-action="copy-code">📋 Copy setup code</button>' +
        field('Web app URL', '<input type="url" id="script-url" placeholder="https://script.google.com/macros/s/…/exec">') +
        '<button class="btn" data-action="connect">Connect</button></div>';
    }
    html += '</div>';

    // Trackers
    html += '<div class="card"><h3>My urges &amp; targets</h3><p class="muted" style="margin-top:0">These are the blank columns on your paper card. Fill them in with your therapist.</p><div id="trackers">';
    c.trackers.forEach(function (t, i) {
      html += '<div class="tracker-row"><input type="text" data-tracker="' + i + '" value="' + esc(t.label) + '" aria-label="Target name">' +
        '<select data-tracker-type="' + i + '" aria-label="Type"><option value="scale"' + (t.type === 'scale' ? ' selected' : '') + '>0–6</option><option value="yn"' + (t.type === 'yn' ? ' selected' : '') + '>Yes/No</option></select>' +
        '<button class="del" data-action="del-tracker" data-i="' + i + '" aria-label="Remove">✕</button></div>';
    });
    html += '</div><button class="btn secondary small" data-action="add-tracker">＋ Add one</button></div>';

    // Backup
    html += '<div class="card"><h3>Backup</h3><p class="muted" style="margin-top:0">Your diary lives on this phone' + (connected ? ' and is backed up to your Google account' : '') + '.</p>' +
      '<div class="row"><button class="btn secondary small" data-action="export">Download backup</button><button class="btn secondary small" data-action="import">Restore file</button></div>' +
      (connected ? '<button class="btn ghost small" style="width:100%;margin-top:8px" data-action="pull">Restore from Google</button>' : '') +
      '<input type="file" id="import-file" accept="application/json,.json" hidden></div>';

    html += '<p class="tiny" style="text-align:center">Based on the BRTC Diary Card © 1999 Marsha M. Linehan, Ph.D.<br>This app is a personal tracking tool, not medical advice. In crisis? Call or text 988 (US).</p>';

    $app.innerHTML = html;
  }
  function field(label, input) { return '<label class="field"><span>' + label + '</span>' + input + '</label>'; }

  // ---------------- events ----------------
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-go],[data-action]');
    if (!el) return;
    if (el.dataset.go) { go(el.dataset.go); return; }
    var a = el.dataset.action, d = $app.dataset.day, step = $app.dataset.step;

    if (a === 'set') {
      var e = entry(d), kind = el.dataset.kind, id = el.dataset.id, v = el.dataset.v;
      var val = v === 'yes' ? true : v === 'no' ? false : +v;
      e[kind][id] = e[kind][id] === val ? null : val; // tap again to clear
      haptic(); touch(d); renderStep(d, step); restoreScroll();
    } else if (a === 'zero') {
      var e2 = entry(d);
      if (el.dataset.kind === 'emotions') R.EMOTIONS.forEach(function (em) { if (!has(e2.emotions[em.id])) e2.emotions[em.id] = 0; });
      else config.trackers.forEach(function (t) { if (!has(e2.trackers[t.id])) e2.trackers[t.id] = t.type === 'yn' ? false : 0; });
      haptic(); touch(d); renderStep(d, step); restoreScroll();
    } else if (a === 'skill') {
      var e3 = entry(d), n = +el.dataset.n, i = e3.skills.indexOf(n);
      if (i >= 0) e3.skills.splice(i, 1); else e3.skills.push(n);
      e3.skills.sort(function (x, y) { return x - y; });
      haptic(); touch(d); renderStep(d, step); restoreScroll();
    } else if (a === 'rating') {
      var e4 = entry(d), r = +el.dataset.v;
      e4.skillsRating = e4.skillsRating === r ? null : r;
      haptic(); touch(d); renderStep(d, step); restoreScroll();
    } else if (a === 'next' || a === 'prev') {
      var list = steps(), idx = list.indexOf(step) + (a === 'next' ? 1 : -1);
      go('#/day/' + d + '/' + list[Math.max(0, Math.min(list.length - 1, idx))]);
    } else if (a === 'finish') {
      var ta = document.getElementById('notes');
      var e5 = entry(d); if (ta) e5.notes = ta.value;
      e5.done = true; touch(d);
      go('#/done/' + d);
    } else if (a === 'shift-day') {
      var nd = R.addDays(d, +el.dataset.n);
      if (nd <= today()) go('#/day/' + nd + '/' + step);
    } else if (a === 'shift-week') {
      go('#/report/' + el.dataset.end);
    } else if (a === 'email') {
      emailReport(el.dataset.start, el.dataset.end);
    } else if (a === 'print') {
      printReport(el.dataset.start, el.dataset.end);
    } else if (a === 'share') {
      shareReport(el.dataset.start, el.dataset.end);
    } else if (a === 'dismiss-welcome') {
      config.welcomed = true; saveConfig(false); renderHome();
    } else if (a === 'add-tracker') {
      config.trackers.push({ id: 't' + Date.now().toString(36), label: '', type: 'scale' });
      saveConfig(); renderSettings();
      var inputs = document.querySelectorAll('[data-tracker]'); inputs[inputs.length - 1].focus();
    } else if (a === 'del-tracker') {
      var t = config.trackers[+el.dataset.i];
      if (confirm('Remove “' + (t.label || 'this') + '”?')) { config.trackers.splice(+el.dataset.i, 1); saveConfig(); renderSettings(); }
    } else if (a === 'copy-code') {
      copyCode();
    } else if (a === 'connect') {
      connect();
    } else if (a === 'test') {
      toast('Sending test…');
      var all = {}; Object.keys(entries).forEach(function (k) { if (k >= R.addDays(today(), -14)) all[k] = entries[k]; });
      api('test', { entries: all }).then(function (j) { toast('Test sent to ' + j.sentTo + ' ✓'); }).catch(function (err) { toast(err.message); });
    } else if (a === 'export') {
      var blob = new Blob([JSON.stringify({ app: 'dbt-diary-card', version: 1, exported: new Date().toISOString(), config: config, entries: entries }, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = 'diary-card-backup-' + today() + '.json';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    } else if (a === 'import') {
      document.getElementById('import-file').click();
    } else if (a === 'pull') {
      if (!confirm('Merge your Google backup into this device?')) return;
      api('pull').then(function (j) { mergeEntries(j.entries || {}); toast('Restored ✓'); }).catch(function (err) { toast(err.message); });
    }
  });

  var lastScroll = 0;
  document.addEventListener('pointerdown', function () { lastScroll = window.scrollY; }, true);
  function restoreScroll() { window.scrollTo(0, lastScroll); }

  function mergeEntries(incoming) {
    Object.keys(incoming).forEach(function (d) {
      var cur = entries[d], inc = incoming[d];
      if (!cur || (inc.updated || 0) > (cur.updated || 0)) entries[d] = inc;
    });
    saveEntries();
  }

  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.id === 'import-file' && el.files && el.files[0]) {
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var data = JSON.parse(fr.result);
          if (!data.entries) throw new Error();
          mergeEntries(data.entries);
          if (data.config && confirm('Also restore your settings?')) { var sec = config.secret; config = data.config; config.secret = config.secret || sec; saveConfig(); }
          Object.keys(entries).forEach(function (d) { dirty[d] = 1; }); store(KEY_DIRTY, dirty); scheduleSync();
          toast('Backup restored ✓'); renderSettings();
        } catch (e) { toast('That file doesn’t look like a backup'); }
      };
      fr.readAsText(el.files[0]);
      return;
    }
    if (el.dataset.cfg) {
      config[el.dataset.cfg] = el.type === 'checkbox' ? el.checked : el.value.trim();
      saveConfig(); if (el.tagName === 'SELECT' || el.type === 'checkbox') renderSettings();
    }
    if (el.dataset.trackerType !== undefined) { config.trackers[+el.dataset.trackerType].type = el.value; saveConfig(); }
  });
  document.addEventListener('input', function (ev) {
    var el = ev.target;
    if (el.dataset.tracker !== undefined) { config.trackers[+el.dataset.tracker].label = el.value; saveConfig(); }
    else if (el.dataset.cfg && el.tagName === 'INPUT' && el.type !== 'checkbox') { config[el.dataset.cfg] = el.value.trim(); saveConfig(); }
  });

  function copyCode() {
    function done() { toast('Copied! Now paste it into script.google.com'); }
    if (setupCode && navigator.clipboard) {
      navigator.clipboard.writeText(setupCode).then(done, function () { window.open('apps-script/Code.gs', '_blank'); });
    } else {
      window.open('apps-script/Code.gs', '_blank');
    }
  }

  function connect() {
    var url = (document.getElementById('script-url').value || '').trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(url)) { toast('That doesn’t look like a Google Apps Script URL'); return; }
    config.scriptUrl = url;
    toast('Connecting…');
    var all = {}; Object.keys(entries).forEach(function (d) { all[d] = entries[d]; });
    api('test', { entries: all }).then(function (j) {
      dirty = {}; store(KEY_DIRTY, dirty);
      saveConfig(false); renderSettings();
      toast('Connected! Test email sent to ' + j.sentTo + ' ✓');
    }).catch(function (err) {
      config.scriptUrl = '';
      toast('Couldn’t connect: ' + err.message);
    });
  }

  // ---------------- boot ----------------
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { if (!location.hash || location.hash === '#/') renderHome(); scheduleSync(); }
  });
  render();
  if (Object.keys(dirty).length) scheduleSync();
})();
