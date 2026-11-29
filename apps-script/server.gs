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

function setup() {
  // Run this once from the editor (▶ Run) to grant permission and create the hourly timer.
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'hourly') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('hourly').timeBased().everyHours(1).create();
  Logger.log('All set! Your email: ' + Session.getEffectiveUser().getEmail() +
    '\nNext: Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).');
}

// ---------------- storage ----------------
function props_() { return PropertiesService.getScriptProperties(); }
function getConfig_() { var c = props_().getProperty('config'); return c ? JSON.parse(c) : null; }
function getEntries_() {
  var all = props_().getProperties(), out = {};
  Object.keys(all).forEach(function (k) { if (k.indexOf('e:') === 0) out[k.slice(2)] = JSON.parse(all[k]); });
  return out;
}
function saveEntries_(entries) {
  if (!entries) return;
  var batch = {};
  Object.keys(entries).forEach(function (d) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && entries[d]) batch['e:' + d] = JSON.stringify(entries[d]);
  });
  if (Object.keys(batch).length) props_().setProperties(batch);
}
function prune_(tz) {
  var cutoff = DiaryReport.addDays(today_(tz), -KEEP_DAYS);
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
  return ContentService.createTextOutput('DBT Diary Card helper is running ✓ — paste this URL into the app’s Settings.');
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request' }); }

  var p = props_();
  var secret = p.getProperty('secret');
  if (!secret && req.secret) { p.setProperty('secret', req.secret); secret = req.secret; } // first device to connect owns it
  if (!req.secret || req.secret !== secret) return json_({ ok: false, error: 'This helper is linked to a different device. Re-deploy a fresh copy, or restore your backup on the original device.' });

  try {
    if (req.config) p.setProperty('config', JSON.stringify(req.config));
    if (req.entries) saveEntries_(req.entries);
    var cfg = getConfig_() || {};
    ensureTrigger_();

    if (req.action === 'sync') {
      prune_(cfg.tz);
      return json_({ ok: true });
    }
    if (req.action === 'test') {
      var me = Session.getEffectiveUser().getEmail();
      var end = today_(cfg.tz);
      sendReport_(cfg, DiaryReport.addDays(end, -6), end, me, true);
      return json_({ ok: true, sentTo: me });
    }
    if (req.action === 'send') {
      if (!cfg.therapistEmail) return json_({ ok: false, error: 'Add your therapist’s email in Settings first.' });
      sendReport_(cfg, req.start, req.end, cfg.therapistEmail, false);
      return json_({ ok: true, sentTo: cfg.therapistEmail });
    }
    if (req.action === 'pull') {
      return json_({ ok: true, entries: getEntries_(), config: cfg });
    }
    return json_({ ok: false, error: 'Unknown action' });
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
  var who = cfg.name || 'My';
  var subject = (isTest ? '[TEST] ' : '') + (cfg.name ? cfg.name + '’s' : 'My') + ' DBT diary card — ' +
    DiaryReport.prettyShort(start) + ' to ' + DiaryReport.prettyShort(end);
  var greeting = isTest
    ? '<p style="font-family:sans-serif;color:#5b5670;">This is a test — it’s what your therapist will receive. 🎉</p>'
    : '<p style="font-family:sans-serif;color:#5b5670;">Hi' + (cfg.therapistName ? ' ' + escHtml_(cfg.therapistName) : '') +
      ', here’s my diary card for this week (PDF attached too). See you soon!' + (cfg.name ? '<br>— ' + escHtml_(cfg.name) : '') + '</p>';
  var html = greeting + body;
  var pdf = Utilities.newBlob('<html><body style="margin:24px;">' + body + '</body></html>', 'text/html', 'diary.html')
    .getAs('application/pdf').setName('Diary card ' + start + ' to ' + end + '.pdf');
  var msg = {
    to: to,
    subject: subject,
    htmlBody: html,
    body: DiaryReport.buildText(entries, cfg, start, end),
    attachments: [pdf],
    name: cfg.name ? cfg.name + ' (diary card)' : 'DBT diary card'
  };
  var me = Session.getEffectiveUser().getEmail();
  if (!isTest && cfg.ccMe !== false && me && me !== to) msg.bcc = me;
  MailApp.sendEmail(msg);
}

function escHtml_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

// ---------------- the hourly timer ----------------
function hourly() {
  var cfg = getConfig_();
  if (!cfg) return;
  var tz = cfg.tz || Session.getScriptTimeZone();
  var today = today_(tz), hour = hour_(tz), p = props_();
  var dow = DiaryReport.weekday(today);

  // 1) Auto-send to therapist
  if (cfg.autoSend && cfg.therapistEmail && cfg.sessionDay !== undefined && cfg.sessionDay !== null && cfg.sessionDay !== '') {
    var sessionDay = +cfg.sessionDay;
    var sendHour = cfg.sendWhen === 'morn' ? 7 : 20;
    var sendDow = cfg.sendWhen === 'morn' ? sessionDay : (sessionDay + 6) % 7;
    if (dow === sendDow && hour >= sendHour && p.getProperty('lastSent') !== today) {
      var sessionDate = cfg.sendWhen === 'morn' ? today : DiaryReport.addDays(today, 1);
      var start = DiaryReport.addDays(sessionDate, -7), end = DiaryReport.addDays(sessionDate, -1);
      sendReport_(cfg, start, end, cfg.therapistEmail, false);
      p.setProperty('lastSent', today);
    }
  }

  // 2) Daily nudge to you
  if (cfg.remindHour !== undefined && cfg.remindHour !== null && cfg.remindHour !== '' &&
      hour >= +cfg.remindHour && p.getProperty('lastRemind') !== today) {
    p.setProperty('lastRemind', today);
    var e = getEntries_()[today];
    if (!DiaryReport.isFilled(e)) {
      var me = Session.getEffectiveUser().getEmail();
      var link = cfg.appUrl ? '<p><a href="' + cfg.appUrl + '" style="display:inline-block;background:#7c6cf0;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600;">Fill out today’s card</a></p>' : '';
      MailApp.sendEmail({
        to: me,
        subject: '🌙 2-minute check-in: today’s diary card',
        htmlBody: '<div style="font-family:sans-serif;color:#2b2840;"><p>Hey' + (cfg.name ? ' ' + escHtml_(cfg.name) : '') +
          ' — gentle reminder to fill out today’s diary card. It only takes a couple of minutes. 💜</p>' + link + '</div>',
        name: 'DBT diary card'
      });
    }
  }
}
