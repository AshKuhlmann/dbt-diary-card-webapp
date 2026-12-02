// End-to-end behaviour: drive the real app.js like a user would (tap, type, navigate).
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import { bootApp, localDate, until } from './helpers.js';

const T = { sanitizeOps: false, sanitizeResources: false }; // the app uses timers for toasts/debounce
const today = localDate(0);
const seg = (app, label, n) => app.$$('.seg button').find((b) => b.getAttribute('aria-label')?.startsWith(n + ', ') && b.closest('.q').textContent.includes(label));

Deno.test({ ...T, name: 'first launch: friendly home with a clear next step' }, () => {
  const app = bootApp();
  const text = app.text();
  assertStringIncludes(text, 'How was today?');
  assertStringIncludes(text, 'Fill out today’s card');
  assertStringIncludes(text, 'Add the goals from your card');
  assertEquals(app.$$('.stat-num').map((n) => n.textContent), ['0', '0', '0']);
  assert(app.$('.cal-day.is-today'), 'today is outlined in the calendar');
});

Deno.test({ ...T, name: 'complete check-in: feelings → goals → skills → rating → notes → saved' }, () => {
  const app = bootApp();
  app.clickText('Fill out today’s card');
  assertStringIncludes(app.text(), '1 of 5');

  // Feelings: tap, see the meaning, tap again to clear, then fill the rest with 0
  app.click(seg(app, 'Anxiety', 3));
  assertStringIncludes(app.$('.q').textContent, 'Intense, brief');
  app.click(seg(app, 'Anxiety', 3));
  assertEquals(app.entries()[today].emotions.anxiety, null);
  app.click(seg(app, 'Anxiety', 4)).clickText('Set the rest to 0');
  assertEquals(app.entries()[today].emotions, { anxiety: 4, loneliness: 0, sadness: 0, shame: 0, anger: 0, bored: 0, joy: 0 });

  // Goals: add one right in the step, then answer it
  app.clickText('Next');
  assertStringIncludes(app.text(), 'Add your goals');
  app.type('#new-goal', 'Smoking').clickText('Add goal');
  assertEquals(app.config().goals.map((g) => g.label), ['Smoking']);
  const gid = app.config().goals[0].id;
  app.click(app.$$('.sub .seg.n5 button')[3]).clickText('Yes');
  assertEquals(app.entries()[today].goals[gid], { urge: 4, did: true });

  // Skills
  app.clickText('Next').clickText('Wise mind').clickText('Opposite action');
  assertEquals(app.entries()[today].skills, [3, 28]);
  assert(app.$$('.chip.on').length === 2);

  // Rating
  app.clickText('Next');
  app.click(app.$$('.option')[5]);
  assertEquals(app.entries()[today].skillsRating, 5);

  // Notes + save
  app.clickText('Next');
  app.$('#notes').value = 'Went for a walk.';
  app.clickText('Save');
  const e = app.entries()[today];
  assertEquals([e.done, e.notes], [true, 'Went for a walk.']);
  assertStringIncludes(app.text(), 'Saved');

  // Home reflects it
  app.clickText('Done');
  assertStringIncludes(app.text(), 'Your card is filled out');
  assert(app.$('.cal-day.done.is-today'), 'today is filled in on the calendar');
  assertEquals(app.$$('.stat-num')[0].textContent, '1');
});

Deno.test({ ...T, name: 'back keeps answers; future days are not allowed' }, () => {
  const app = bootApp({ hash: '#/day/' + today + '/skills' });
  app.clickText('Self-soothe').click('[data-action="prev"]');
  assertStringIncludes(app.text(), '2 of 5');
  app.click('[data-action="next"]');
  assert(app.$$('.chip.on').some((c) => c.textContent.includes('Self-soothe')));
  assert(app.$('[data-action="shift-day"][data-n="1"]').hasAttribute('disabled'));

  app.go('#/day/' + localDate(3) + '/feel');
  assertEquals(app.location.hash, '#/'); // redirected home
  assertStringIncludes(app.text(), 'Progress');
});

Deno.test({ ...T, name: 'progress: streaks, best streak, joined calendar runs, milestones' }, () => {
  const entries = {};
  for (const off of [-9, -8, -7, -6, -5, -3, -2, -1, 0]) entries[localDate(off)] = { done: true, emotions: { joy: 3 } };
  const app = bootApp({ entries });
  const [streak, best] = app.$$('.stat-num').map((n) => +n.textContent);
  assertEquals([streak, best], [4, 5]);
  // At the very start of a month the run sits in the previous month, so look there too.
  const countRuns = () => app.$$('.cal-cell.run-l, .cal-cell.run-r').length;
  if (!countRuns()) app.click('[data-action="month"][aria-label="Previous month"]');
  assert(countRuns() > 0, 'consecutive days join into a band');

  const fresh = {};
  for (const off of [-2, -1]) fresh[localDate(off)] = { done: true, emotions: { joy: 2 } };
  fresh[today] = { emotions: { joy: 2 } };
  const app2 = bootApp({ entries: fresh, hash: '#/day/' + today + '/notes' });
  app2.clickText('Save');
  assertStringIncludes(app2.text(), 'Three days in a row');
});

Deno.test({ ...T, name: 'calendar: a day finished on a later date is marked as done later' }, () => {
  const past = localDate(-1); // yesterday may sit in last month at the start of a month
  const app = bootApp({ entries: { [past]: { emotions: { joy: 2 } } }, hash: '#/day/' + past + '/notes' });
  app.clickText('Save');
  assertEquals(app.entries()[past].doneOn, today);
  app.go('#/');
  if (!app.$('.cal-day.done.late')) app.click('[data-action="month"][aria-label="Previous month"]');
  assert(app.$('.cal-day.done.late'), 'yesterday, finished today, is shown as done later');

  const onTime = bootApp({ hash: '#/day/' + today + '/notes', entries: { [today]: { emotions: { joy: 2 } } } });
  onTime.clickText('Save');
  onTime.go('#/');
  assert(onTime.$('.cal-day.done.is-today') && !onTime.$('.cal-day.late'), 'finished on the day is plain done');
});

Deno.test({ ...T, name: 'calendar month navigation stops at the current month' }, () => {
  const app = bootApp();
  assert(app.$('[data-action="month"][aria-label="Next month"]').hasAttribute('disabled'));
  const current = app.$('.cal-head .headline').textContent;
  app.click('[data-action="month"][aria-label="Previous month"]');
  assert(app.$('.cal-head .headline').textContent !== current);
  assert(!app.$('[data-action="month"][aria-label="Next month"]').hasAttribute('disabled'));
  assert(!app.$('.cal-day.is-today'));
});

Deno.test({ ...T, name: 'catch-up only mentions days after you started' }, () => {
  const started = { [today]: { emotions: { joy: 2 } } };
  const newUser = bootApp({ entries: started, hash: '#/day/' + today + '/notes' });
  newUser.clickText('Save');
  assert(!newUser.text().includes('Catch up?'), 'no nagging on day one');

  const app = bootApp({ entries: { ...started, [localDate(-3)]: { done: true, skills: [3] } }, hash: '#/day/' + today + '/notes' });
  app.clickText('Save');
  assertStringIncludes(app.text(), 'Catch up?');
  app.click(app.$$('.card .btn.secondary').find((b) => b.textContent.startsWith('Fill in')));
  assertStringIncludes(app.location.hash, localDate(-1));
});

Deno.test({ ...T, name: 'skills reference: all 29 with descriptions, mark used, back returns' }, () => {
  const app = bootApp({ hash: '#/day/' + today + '/skills' });
  app.clickText('What each skill means');
  const rows = app.$$('.skill-row');
  assertEquals(rows.length, 29);
  assert(rows.every((r) => r.querySelector('.caption').textContent.length > 5), 'every skill has a description');

  app.click(rows.find((r) => r.textContent.includes('Radical acceptance')));
  assertEquals(app.entries()[today].skills, [17]);
  assertStringIncludes(app.text(), '1 used');
  assert(app.$('[data-action="skills-day"][data-n="1"]').hasAttribute('disabled'));

  app.click('[data-action="back"]');
  assertEquals(app.location.hash, '#/day/' + today + '/skills');
  assert(app.$$('.chip.on').some((c) => c.textContent.includes('Radical acceptance')), 'shared with the check-in');
});

Deno.test({ ...T, name: 'skills reference can log a past day without leaving the page' }, () => {
  const app = bootApp({ hash: '#/skills' });
  app.click('[data-action="skills-day"][data-n="-1"]');
  assertStringIncludes(app.text(), 'Yesterday');
  app.click(app.$$('.skill-row')[0]);
  assertEquals(app.entries()[localDate(-1)].skills, [1]);
});

Deno.test({ ...T, name: 'settings: goals, therapist, session day persist; empty goals are ignored' }, () => {
  const app = bootApp({ hash: '#/settings' });
  app.clickText('Add goal');
  app.type('[data-goal="0"]', 'Reach out to friends');
  app.clickText('Add goal'); // leave the second one blank
  app.type('[data-cfg="therapistEmail"]', ' lee@example.com ');
  app.type('[data-cfg="sessionDay"]', '2', 'change');
  const c = app.config();
  assertEquals(c.goals.length, 2);
  assertEquals([c.therapistEmail, c.sessionDay], ['lee@example.com', '2']);

  app.go('#/day/' + today + '/goals');
  assertEquals(app.$$('.q .headline').map((h) => h.textContent), ['Reach out to friends']);

  app.go('#/settings');
  app.click('[data-action="del-goal"][data-i="0"]');
  assertEquals(app.config().goals.length, 1);
});

Deno.test({ ...T, name: 'weekly card: preview, email via Mail app, PDF' }, () => {
  const app = bootApp({
    entries: { [today]: { emotions: { anxiety: 2 }, done: true } },
    config: { name: 'Ash', therapistName: 'Dr. Lee', therapistEmail: 'lee@example.com', goals: [], secret: 's' },
    hash: '#/report',
  });
  assertStringIncludes(app.text(), 'DBT/ACT Skills Diary Card');
  app.clickText('Send to Dr. Lee');
  assert(app.location.lastHref.startsWith('mailto:lee%40example.com?subject='), 'opens Mail without the Google helper');
  app.click('[data-action="print"]');
  assertStringIncludes(app.$('#print-area').innerHTML, '*USED SKILLS');
});

Deno.test({ ...T, name: 'weekly card without a therapist email sends you to Settings' }, () => {
  const app = bootApp({ hash: '#/report' });
  app.click('[data-action="email"]');
  assertEquals(app.location.hash, '#/settings');
});

Deno.test({ ...T, name: 'auto-email: connect sends a test, then sends with your secret' }, async () => {
  const app = bootApp({ hash: '#/settings' });
  app.type('#script-url', 'https://example.com/nope').clickText('Connect');
  assertEquals(app.calls.fetch.length, 0, 'rejects non-Google URLs');

  app.type('#script-url', 'https://script.google.com/macros/s/abc/exec').clickText('Connect');
  await until(() => app.calls.fetch.length >= 2);
  await new Promise((r) => setTimeout(r, 0));
  assertEquals(app.calls.fetch[0].body.action, 'pull', 'first brings back anything already backed up');
  assertEquals(app.calls.fetch[0].body.config, undefined, 'a restore never overwrites the backed-up settings');
  const req = app.calls.fetch[1];
  assertEquals(req.body.action, 'test');
  assert(req.body.secret && req.body.secret.length === 32);
  assertEquals(req.body.config.scriptUrl, undefined, 'never sends the URL or secret inside config');
  assertEquals(req.body.config.secret, undefined);
  assertEquals(app.config().scriptUrl, 'https://script.google.com/macros/s/abc/exec');
  assertStringIncludes(app.text(), 'Connected to your Google account');
});

Deno.test({ ...T, name: 'reconnecting after re-adding the app brings back entries and missing settings' }, async () => {
  const past = localDate(-2);
  const app = bootApp({ hash: '#/settings', fetchImpl: (b) => b.action === 'pull'
    ? { ok: true, entries: { [past]: { done: true, emotions: { joy: 4 }, updated: 5 } }, config: { therapistEmail: 'dr@example.com', goals: [{ id: 'g1', label: 'Walk' }], tz: 'X' } }
    : { ok: true, sentTo: 'me@example.com' } });
  app.type('#script-url', 'https://script.google.com/macros/s/abc/exec').clickText('Connect');
  await until(() => app.config().scriptUrl);
  assertEquals(app.entries()[past].emotions.joy, 4);
  assertEquals(app.config().therapistEmail, 'dr@example.com');
  assertEquals(app.config().goals.map((g) => g.label), ['Walk']);
});

Deno.test({ ...T, name: 'user text is always escaped in the UI' }, () => {
  const evil = '<img src=x onerror=alert(1)>';
  const app = bootApp({ config: { name: evil, goals: [{ id: 'g', label: evil }], secret: 's' }, hash: '#/day/' + today + '/goals' });
  assert(!app.$('#app').innerHTML.includes('<img'), 'goal label');
  app.go('#/');
  assert(!app.$('#app').innerHTML.includes('<img'), 'name on home');
  app.go('#/report');
  assert(!app.$('#app').innerHTML.includes('<img'), 'report');
});

Deno.test({ ...T, name: 'old data from earlier versions still loads' }, () => {
  const app = bootApp({ config: { name: 'Ash', trackers: [{ id: 't1', label: 'x', type: 'yn' }], welcomed: true } });
  const c = app.config();
  assertEquals(c.goals, []);
  assertEquals([c.trackers, c.welcomed], [undefined, undefined]);
  assert(c.secret.length === 32);
});

// ---------------- reminders & updates ----------------
const connected = { scriptUrl: 'https://script.google.com/macros/s/abc/exec', secret: 's'.repeat(32), goals: [] };

Deno.test({ ...T, name: 'reminders: explains what is needed before they can be turned on' }, () => {
  const inSafari = bootApp({ hash: '#/settings', push: true, standalone: false, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' });
  assertStringIncludes(inSafari.text(), 'open Diary Card from your Home Screen');
  const notConnected = bootApp({ hash: '#/settings', push: true, standalone: true });
  assertStringIncludes(notConnected.text(), 'Set up Auto-email below');
  const ready = bootApp({ hash: '#/settings', push: true, standalone: true, config: connected });
  assert(ready.$('[data-action="push-toggle"]'), 'shows the switch once everything is in place');
});

Deno.test({ ...T, name: 'reminders: turning on asks permission, subscribes, and registers with the helper' }, async () => {
  const app = bootApp({ hash: '#/settings', push: true, standalone: true, config: connected });
  app.click('[data-action="push-toggle"]');
  await until(() => app.config().pushOn === true);
  assertEquals(app.calls.subscribe.userVisibleOnly, true);
  assertEquals(app.calls.subscribe.applicationServerKey.length, 65, 'uncompressed P-256 public key');
  const req = app.calls.fetch.find((f) => f.body.action === 'push-subscribe');
  assertEquals(req.body.push.subscription.endpoint, 'https://web.push.apple.com/abc');
  assert(req.body.push.vapid.d && req.body.push.vapid.publicKey, 'sends the signing key to your own helper');
  assertEquals(req.body.config.pushOn, true);

  // pick times
  assertEquals(app.$$('[data-action="push-hour"].on').map((c) => c.textContent), ['12 PM', '6 PM', '9 PM']);
  app.click('[data-action="push-hour"][data-h="8"]').click('[data-action="push-hour"][data-h="18"]');
  assertEquals(app.config().pushHours, [8, 12, 21]);

  // turn off
  app.click('[data-action="push-toggle"]');
  assertEquals(app.config().pushOn, false);
  await until(() => app.calls.fetch.some((f) => f.body.action === 'push-unsubscribe'));
});

Deno.test({ ...T, name: 'reminders: if permission is denied, the switch stays off with a clear message' }, async () => {
  const app = bootApp({ hash: '#/settings', push: true, standalone: true, permission: 'denied', config: connected });
  app.click('[data-action="push-toggle"]');
  await until(() => app.$('#toast').textContent.includes('iPhone Settings'));
  assertEquals(app.config().pushOn, false);
  assertEquals(app.calls.subscribe, null);
});

Deno.test({ ...T, name: 'update banner: appears when a new version is waiting; Update applies it' }, async () => {
  const app = bootApp({ sw: { waiting: true, controller: true } });
  await until(() => app.$('#update').hidden === false);
  assertStringIncludes(app.$('#update').textContent, 'A new version is ready');
  app.click('[data-action="apply-update"]');
  assertEquals(app.calls.posted, ['skip-waiting']);
  assertEquals(app.$('#update .headline').textContent, 'Updating…', 'shows that something is happening');
  assert(app.$('#update button').disabled, 'cannot be tapped twice');
  assertEquals(app.storage.get('dc.justUpdated'), 'true');
  navigatorEmit(app, 'controllerchange');
  assertEquals(app.location.reloads, 1);
});

Deno.test({ ...T, name: 'after updating, the app confirms it and says what is new' }, async () => {
  const app = bootApp({ storage: { 'dc.justUpdated': 'true' } });
  await until(() => app.$('#toast').textContent.startsWith('Updated.'));
  assert(!app.storage.has('dc.justUpdated'), 'only shown once');
});

Deno.test({ ...T, name: 'update banner: never shows on first install, and never reloads unasked' }, async () => {
  const app = bootApp({ sw: { waiting: true, controller: false } });
  await new Promise((r) => setTimeout(r, 10));
  assertEquals(app.$('#update').hidden, true);
  navigatorEmit(app, 'controllerchange');
  assertEquals(app.location.reloads, 0);
});

function navigatorEmit(app, type) { app.sw.emit(type); }

Deno.test({ ...T, name: 'skills page: each module has its own header, icon, summary and count' }, () => {
  const app = bootApp({ entries: { [today]: { skills: [3, 17] } }, hash: '#/skills' });
  const heads = app.$$('.module-head');
  assertEquals(heads.length, 5);
  assertEquals(heads.map((h) => h.querySelector('.headline').textContent), ['Mindfulness', 'Distress Tolerance', 'Interpersonal Effectiveness', 'Emotion Regulation', 'Other Skills']);
  assert(heads.every((h) => h.querySelector('.m-tile svg') && h.querySelector('.caption').textContent.length > 10));
  assertEquals(app.$$('.m-count').map((c) => c.textContent), ['1/12', '1/6', '0/5', '0/5', '0/1']);
  assertEquals(app.$$('.m-count.on').length, 2);
  assertEquals(app.$$('.jump-btn').length, 5);
  app.click('[data-action="jump"][data-m="er"]'); // must not throw
});

Deno.test({ ...T, name: 'every sub-page has a top bar with a clear way back' }, () => {
  for (const hash of ['#/day/' + today + '/feel', '#/skills', '#/report', '#/settings']) {
    const app = bootApp({ hash });
    const bar = app.$('.topbar');
    assert(bar, hash + ' has a top bar');
    assert(bar.querySelector('.icon-btn.nav'), hash + ' has a filled back/close button');
  }
});

Deno.test({ ...T, name: 'Mac: Add to Dock tip, and reminders work in Safari without installing' }, () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  const home = bootApp({ userAgent: mac });
  assertStringIncludes(home.text(), 'Add to Dock');
  const settings = bootApp({ hash: '#/settings', userAgent: mac, push: true, standalone: false, config: connected });
  assert(settings.$('[data-action="push-toggle"]'), 'Mac Safari supports notifications without installing');
});

Deno.test({ ...T, name: 'sidebar: shows the main sections and highlights where you are' }, () => {
  const app = bootApp({ hash: '#/skills' });
  assertEquals(app.$$('#side .side-link').map((l) => l.textContent), ['Today', 'Skills', 'Weekly card', 'Settings']);
  assertEquals(app.$('#side .side-link.on').textContent, 'Skills');
  app.click(app.$$('#side .side-link')[2]);
  assertEquals(app.location.hash, '#/report');
  assertEquals(app.$('#side .side-link.on').textContent, 'Weekly card');
});

Deno.test({ ...T, name: 'keyboard: arrows move through the check-in, Esc closes' }, () => {
  const app = bootApp({ hash: '#/day/' + today + '/feel' });
  const key = (k) => app.document.dispatchEvent(Object.assign(new app.document.defaultView.Event('keydown', { bubbles: true }), { key: k }));
  key('ArrowRight');
  assertStringIncludes(app.text(), '2 of 5');
  key('ArrowLeft');
  assertStringIncludes(app.text(), '1 of 5');
  key('Escape');
  assertEquals(app.location.hash, '#/');
});

Deno.test({ ...T, name: 'no empty space to scroll into: bottom padding only where there is a bottom bar' }, () => {
  const app = bootApp();
  assert(!app.$('#app').classList.contains('with-bar'), 'home has no bottom bar');
  assertStringIncludes(app.$('footer.legal').textContent, 'GNU AGPL v3');
  app.go('#/day/' + today + '/feel');
  assert(app.$('#app').classList.contains('with-bar'));
  app.go('#/settings');
  assert(!app.$('#app').classList.contains('with-bar'));
  assertStringIncludes(app.$('footer.legal').textContent, 'stored on this device');
});

Deno.test({ ...T, name: 'appearance: default look unless the skeuomorphic theme is switched on' }, () => {
  const app = bootApp({ hash: '#/settings' });
  const root = app.document.documentElement;
  assertEquals(root.getAttribute('data-theme'), null, 'skeuomorphic is opt-in');
  const sw = app.$('[data-cfg="skeuo"]');
  sw.checked = true;
  sw.dispatchEvent(new app.document.defaultView.Event('change', { bubbles: true }));
  assertEquals(root.getAttribute('data-theme'), 'skeuo');
  assertEquals(app.config().skeuo, true);

  const again = bootApp({ config: { skeuo: true, goals: [] } });
  assertEquals(again.document.documentElement.getAttribute('data-theme'), 'skeuo', 'remembered on next launch');
});

Deno.test({ ...T, name: 'home shows a streak badge once there is a streak' }, () => {
  assert(!bootApp().$('.streak-pill'));
  const app = bootApp({ entries: { [localDate(-1)]: { done: true, skills: [3] }, [today]: { done: true, skills: [3] } } });
  assertStringIncludes(app.$('.streak-pill').textContent, '2');
});

Deno.test({ ...T, name: 'saving a blank day does not count it as done' }, () => {
  const app = bootApp({ hash: '#/day/' + today + '/notes' });
  app.clickText('Save');
  assertStringIncludes(app.$('#toast').textContent, 'Nothing to save yet');
  assertStringIncludes(app.location.hash, '/notes', 'stays on the check-in');
  assert(!(app.entries()[today] || {}).done);
  app.go('#/');
  assert(!app.$('.cal-day.done'), 'calendar does not colour it in');

  app.go('#/day/' + today + '/notes').type('#notes', 'Rough day.');
  app.clickText('Save');
  assertEquals(app.entries()[today].done, true);
});

Deno.test({ ...T, name: 'notes are saved at once when the app is closed mid-typing' }, () => {
  const app = bootApp({ hash: '#/day/' + today + '/notes' });
  app.type('#notes', 'Called a friend');
  assertEquals((app.entries()[today] || {}).notes, undefined, 'normally saved a moment after typing stops');
  app.emit('pagehide');
  assertEquals(app.entries()[today].notes, 'Called a friend');
});

Deno.test({ ...T, name: 'therapist email: checked as you type, and must be confirmed' }, () => {
  const app = bootApp({ hash: '#/settings' });
  const email = '[data-cfg="therapistEmail"]';
  assertEquals(app.$('#email-check').textContent, '');
  app.type(email, 'lee@exam');
  assertStringIncludes(app.$('#email-check').textContent, 'complete email address');
  assert(!app.$('[data-action="confirm-email"]'));

  app.type(email, 'lee@example.com');
  assertStringIncludes(app.$('#email-check').textContent, 'lee@example.com');
  app.click('[data-action="confirm-email"]');
  assertEquals(app.config().emailConfirmed, 'lee@example.com');
  assertStringIncludes(app.$('#email-check').textContent, 'Address confirmed');

  app.type(email, 'lea@example.com');
  assert(app.$('[data-action="confirm-email"]'), 'a changed address needs confirming again');

  const bad = bootApp({ config: { therapistEmail: 'lee@exam', goals: [] }, hash: '#/report' });
  bad.clickText('Send to therapist');
  assertEquals(bad.location.lastHref, null, 'never opens Mail with an incomplete address');
  assertStringIncludes(bad.location.hash, 'settings');
});

Deno.test({ ...T, name: 'auto-email setup: mistakes get a message that says how to fix them' }, async () => {
  const tryUrl = (url, fetchImpl) => {
    const app = bootApp({ hash: '#/settings', fetchImpl });
    app.$('#script-url').value = url;
    app.click('[data-action="connect"]');
    return app;
  };
  const err = (app) => app.$('#connect-error').textContent;
  assertStringIncludes(err(tryUrl('https://script.google.com/home/projects/abc/edit')), 'code editor');
  assertStringIncludes(err(tryUrl('https://script.google.com/macros/s/abc/dev')), '/exec');

  const blocked = tryUrl('https://script.google.com/macros/s/abc/exec', () => new TypeError('Load failed'));
  await until(() => err(blocked));
  assertStringIncludes(err(blocked), 'Who has access');

  const gone = tryUrl('https://script.google.com/macros/s/abc/exec', () => ({ status: 404 }));
  await until(() => err(gone));
  assertStringIncludes(err(gone), 'Manage deployments');

  const old = tryUrl('https://script.google.com/macros/s/abc/exec', () => ({ ok: false, error: 'Unknown action' }));
  await until(() => err(old));
  assertStringIncludes(err(old), 'older version');
});

Deno.test({ ...T, name: 'sync problems are shown, not swallowed' }, async () => {
  const cfg = { scriptUrl: 'https://script.google.com/macros/s/abc/exec', secret: 's', goals: [] };
  const app = bootApp({ config: cfg, entries: { [today]: { skills: [3] } }, storage: { 'dc.dirty': JSON.stringify({ [today]: 1 }) },
    fetchImpl: () => ({ ok: false, error: 'This helper is linked to a different device.' }) });
  assert(!app.$('.notice'));
  await until(() => app.storage.has('dc.sync'), 4000);
  app.go('#/settings').go('#/');
  assertStringIncludes(app.$('.notice').textContent, 'linked to an earlier copy');
  app.go('#/settings');
  assertStringIncludes(app.text(), 'not working right now');
  assertStringIncludes(app.$('.err-box .err-title').textContent, 'linked to an earlier copy');
  assert(app.$$('.err-box li').some((li) => li.textContent.includes('resetConnection')), 'the fix is laid out as steps');

  const ok = bootApp({ config: cfg, storage: { 'dc.sync': JSON.stringify({ ok: Date.now(), lastSent: '2026-11-29', sendError: '' }) }, hash: '#/settings' });
  assertStringIncludes(ok.text(), 'Last synced just now');
  assertStringIncludes(ok.text(), 'Last sent to your therapist');
  ok.go('#/');
  assert(!ok.$('.notice'));

  const failed = bootApp({ config: cfg, storage: { 'dc.sync': JSON.stringify({ ok: Date.now(), sendError: '2026-11-29: quota' }) } });
  assertStringIncludes(failed.$('.notice').textContent, 'automatic email didn’t send');
});

Deno.test({ ...T, name: 'settings saved by an older version get their missing pieces filled in' }, () => {
  const app = bootApp({ config: { goals: null, secret: 's' }, hash: '#/settings' });
  assertEquals(app.config().goals, []);
  assertEquals(app.config().pushHours, [12, 18, 21]);
  assertStringIncludes(app.text(), 'Reminders');
});

Deno.test({ ...T, name: 'reconnecting keeps the choices you made before, like automatic sending being off' }, async () => {
  const app = bootApp({ hash: '#/settings', config: { skeuo: true, goals: [] }, fetchImpl: (b) => b.action === 'pull'
    ? { ok: true, entries: {}, config: { autoSend: false, sendWhen: 'morn', ccMe: false, therapistEmail: 'dr@example.com', skeuo: false, tz: 'X', appUrl: 'https://x' } }
    : { ok: true, sentTo: 'me@example.com' } });
  app.type('#script-url', 'https://script.google.com/macros/s/abc/exec').clickText('Connect');
  await until(() => app.config().scriptUrl);
  const c = app.config();
  assertEquals([c.autoSend, c.sendWhen, c.ccMe], [false, 'morn', false]);
  assertEquals(c.skeuo, true, 'the look belongs to this device');
  assertEquals([c.tz, c.appUrl], [undefined, undefined], 'helper-only fields are not settings');
});

Deno.test({ ...T, name: 'a backup file cannot point the app at a non-Google address' }, async () => {
  const app = bootApp({ hash: '#/settings' });
  const backup = { entries: { [today]: { emotions: { joy: 2 }, updated: 5 } }, config: { name: 'Sam', goals: [], scriptUrl: 'https://evil.example/collect', secret: 'stolen' } };
  const input = app.$('#import-file');
  Object.defineProperty(input, 'files', { value: [new Blob([JSON.stringify(backup)])] });
  const ev = input.ownerDocument.createEvent('Event'); ev.initEvent('change', true, true);
  input.dispatchEvent(ev);
  await until(() => app.config().name === 'Sam');
  assertEquals(app.config().scriptUrl, '');
  assert(app.config().secret !== 'stolen');
  assertEquals(app.entries()[today].emotions.joy, 2);
});

Deno.test({ ...T, name: 'an edit made while a sync is on its way is sent next time, not dropped' }, async () => {
  let edited = false;
  const cfg = { scriptUrl: 'https://script.google.com/macros/s/abc/exec', secret: 's', goals: [] };
  const app = bootApp({ config: cfg, hash: '#/day/' + today + '/feel', entries: { [today]: { emotions: { joy: 1 }, updated: 1 } },
    storage: { 'dc.dirty': JSON.stringify({ [today]: 1 }) },
    fetchImpl: (b) => {
      if (b.action === 'sync' && !edited) { edited = true; app.$$('.seg button')[3].click(); } // you tap while it uploads
      return { ok: true };
    } });
  await until(() => edited, 4000);
  await new Promise((r) => setTimeout(r, 0));
  assert(JSON.parse(app.storage.get('dc.dirty'))[today], 'the newer edit is still waiting to be sent');
});

Deno.test({ ...T, name: 'viewing a day does not save an empty entry for it' }, () => {
  const past = localDate(-3);
  const app = bootApp({ hash: '#/day/' + past + '/feel' });
  app.go('#/day/' + past + '/skills').go('#/skills/' + past).go('#/');
  assertEquals(app.entries()[past], undefined);
});

Deno.test({ ...T, name: 'auto-email: summary wording, live update, disconnect, and tooBig sync warning' }, async () => {
  const cfg = { scriptUrl: 'https://script.google.com/macros/s/abc/exec', secret: 's'.repeat(32), autoSend: false, sendWhen: 'eve', sessionDay: '1', pushOn: true, goals: [] };
  const app = bootApp({ config: cfg, hash: '#/settings', push: true, standalone: true, storage: { 'dc.sync': JSON.stringify({ ok: Date.now() }) } });
  assert(!app.$('#auto-summary').textContent.includes('11 PM'), 'does not append 11 PM when auto-send is off');

  // Turn auto-send on, edit therapist email (live summary updates), confirm, then verify 11 PM only shows for evening
  const autoToggle = app.$('[data-cfg="autoSend"]');
  autoToggle.checked = true;
  autoToggle.dispatchEvent(new app.document.defaultView.Event('change', { bubbles: true }));
  app.type('[data-cfg="therapistEmail"]', 'dr@example.com');
  assertStringIncludes(app.$('#auto-summary').textContent, 'confirm your therapist');
  app.click('[data-action="confirm-email"]');
  assertStringIncludes(app.$('#auto-summary').textContent, '11 PM at the latest');
  app.type('[data-cfg="sendWhen"]', 'morn', 'change');
  assert(!app.$('#auto-summary').textContent.includes('11 PM'), 'morning-of does not say 11 PM');

  // Disconnect clears URL, sync state, and turns off push
  app.click('[data-action="disconnect"]');
  assertEquals(app.config().scriptUrl, '');
  assertEquals(app.config().pushOn, false);
  assert(!app.storage.has('dc.sync'));
  assertStringIncludes(app.text(), 'Not set up');
  await until(() => app.calls.fetch.some((f) => f.body.action === 'push-unsubscribe'));

  const big = bootApp({
    config: cfg,
    entries: { [today]: { notes: 'x'.repeat(2000), updated: 1 } },
    storage: { 'dc.dirty': JSON.stringify({ [today]: 1 }) },
    fetchImpl: () => ({ ok: true, tooBig: [today] }),
  });
  await until(() => big.storage.has('dc.sync'), 4000);
  big.go('#/settings').go('#/');
  assertStringIncludes(big.$('.notice').textContent, 'too long to back up');
  assert(JSON.parse(big.storage.get('dc.dirty'))[today], 'oversized day stays marked dirty');
});

Deno.test({ ...T, name: 'connect: uploads only newer/missing entries and rolls back config if test fails' }, async () => {
  const d1 = localDate(-2), d2 = localDate(-1);
  const app = bootApp({
    hash: '#/settings',
    entries: { [d1]: { emotions: { joy: 1 }, updated: 5 }, [d2]: { emotions: { joy: 4 }, updated: 10 } },
    fetchImpl: (b) => b.action === 'pull'
      ? { ok: true, entries: { [d1]: { emotions: { joy: 2 }, updated: 8 } }, config: { name: 'Remote', goals: [] } }
      : { ok: true, sentTo: 'me@example.com' },
  });
  app.type('#script-url', 'https://script.google.com/macros/s/abc/exec').clickText('Connect');
  await until(() => app.config().scriptUrl);
  const testReq = app.calls.fetch.find((f) => f.body.action === 'test');
  assertEquals(Object.keys(testReq.body.entries), [d2], 'does not re-upload unchanged remote entries');

  const failing = bootApp({
    hash: '#/settings',
    config: { name: 'Local', goals: [] },
    fetchImpl: (b) => b.action === 'pull'
      ? { ok: true, entries: {}, config: { name: 'Pulled', therapistEmail: 'dr@example.com', goals: [] } }
      : { ok: false, error: 'quota exceeded' },
  });
  failing.type('#script-url', 'https://script.google.com/macros/s/abc/exec').clickText('Connect');
  await until(() => failing.$('#connect-error').textContent.includes('daily email limit'));
  assertEquals(failing.config().scriptUrl, '');
  assertEquals(failing.config().name, 'Local', 'failed connect does not leave pulled config behind');
});

Deno.test({ ...T, name: 'reminders: if push-subscribe fails on server, browser subscription is rolled back' }, async () => {
  const app = bootApp({
    hash: '#/settings',
    push: true,
    standalone: true,
    config: connected,
    fetchImpl: () => ({ ok: false, error: 'Server error' }),
  });
  app.click('[data-action="push-toggle"]');
  await until(() => app.calls.unsubscribed === 1);
  assertEquals(app.config().pushOn, false);
  assert(!app.storage.has('dc.pushEndpoint'));
});

Deno.test({ ...T, name: 'weekly card next-week navigation never jumps past today' }, () => {
  const app = bootApp({ hash: '#/report/' + localDate(-1) });
  const nextBtn = app.$('[aria-label="Next week"]');
  assert(!nextBtn.hasAttribute('disabled'));
  assertEquals(nextBtn.getAttribute('data-go'), '#/report/' + today);
  app.go('#/report/' + localDate(5));
  assert(app.$('[aria-label="Next week"]').hasAttribute('disabled'), 'future report dates clamp to today');
});

Deno.test({ ...T, name: 'backup restore rejects null/array/corrupt entries, resets file input, and requires re-confirming email' }, async () => {
  const app = bootApp({ hash: '#/settings' });
  assertStringIncludes(app.text(), 'keep them somewhere private');
  const sendFile = (obj) => {
    const input = app.$('#import-file');
    input.value = 'backup.json';
    Object.defineProperty(input, 'files', { value: [new Blob([JSON.stringify(obj)])], configurable: true });
    const ev = input.ownerDocument.createEvent('Event'); ev.initEvent('change', true, true);
    input.dispatchEvent(ev);
    return input;
  };
  const inp = sendFile({ entries: null });
  assertEquals(inp.value, '', 'file input resets so retrying the same file still fires change');
  await until(() => app.$('#toast').textContent.includes('doesn’t look like a backup'));

  sendFile({ entries: [] });
  await until(() => app.$('#toast').textContent.includes('doesn’t look like a backup'));

  const past = localDate(-1);
  sendFile({
    entries: { [today]: { emotions: { joy: 3 }, updated: 5 }, [past]: 'corrupt' },
    config: { therapistEmail: 'new@example.com', emailConfirmed: 'new@example.com', goals: [] },
  });
  await until(() => app.config().therapistEmail === 'new@example.com');
  assertEquals(app.config().emailConfirmed, undefined, 'changed therapist email from backup must be re-confirmed');
  assertEquals(app.entries()[past], undefined, 'non-object day entries are ignored');
});

Deno.test({ ...T, name: 'goals added rapidly always get unique IDs' }, () => {
  const app = bootApp({ hash: '#/settings' });
  app.clickText('Add goal').clickText('Add goal');
  const ids = app.config().goals.map((g) => g.id);
  assertEquals(ids.length, 2);
  assert(ids[0] !== ids[1], 'goal IDs must not collide');
});

Deno.test({ ...T, name: 'skeuo: going to Previous day from #/skills slides backwards (pop)' }, () => {
  const app = bootApp({ hash: '#/skills', config: { skeuo: true, goals: [] }, viewTransitions: true });
  app.click('[data-action="skills-day"][data-n="-1"]');
  assertEquals(app.calls.transitions, ['pop']);
});

Deno.test({ ...T, name: 'accessibility: ARIA groups, switches, home-bar label, and preserving <details> across redraws' }, () => {
  const home = bootApp();
  const homeBarBtn = home.$('.home-bar button');
  assertEquals(homeBarBtn.getAttribute('aria-label'), 'Settings');
  assertEquals(homeBarBtn.getAttribute('tabindex'), '-1');

  const feel = bootApp({ hash: '#/day/' + today + '/feel' });
  const feelGroups = feel.$$('.seg[role="group"]');
  assertEquals(feelGroups.length, 7);
  for (const g of feelGroups) {
    const ids = g.getAttribute('aria-labelledby').split(/\s+/);
    assert(ids.every((id) => feel.document.getElementById(id)), 'every aria-labelledby id exists');
  }

  const goals = bootApp({ hash: '#/day/' + today + '/goals', config: { goals: [{ id: 'g1', label: 'Walk' }] } });
  const goalGroups = goals.$$('.seg[role="group"]');
  assertEquals(goalGroups.length, 2);
  for (const g of goalGroups) {
    const ids = g.getAttribute('aria-labelledby').split(/\s+/);
    assert(ids.every((id) => goals.document.getElementById(id)), 'goal group aria-labelledby ids exist');
  }

  const settings = bootApp({ hash: '#/settings', config: connected });
  assert(settings.$$('.toggle input').every((i) => i.getAttribute('role') === 'switch'));
  settings.$('details').open = true;
  const sw = settings.$('[data-cfg="ccMe"]');
  sw.checked = false;
  sw.dispatchEvent(new settings.document.defaultView.Event('change', { bubbles: true }));
  assertEquals(settings.$('details').open, true, 'open <details> stays open after redraw');
});

Deno.test({ ...T, name: 'share fallbacks, mailto length cap, offline copy-code, and clearing a saved day' }, async () => {
  const noShare = bootApp({ hash: '#/report' });
  noShare.click('[data-action="share"]');
  assertStringIncludes(noShare.$('#toast').textContent, 'Sharing isn’t supported');

  const badClip = bootApp({ hash: '#/report', clipboard: { writeText: () => Promise.reject(new Error('denied')) } });
  badClip.click('[data-action="share"]');
  await until(() => badClip.$('#toast').textContent.includes('Couldn’t copy'));

  const longEntries = {};
  for (let i = 0; i < 7; i++) longEntries[localDate(-i)] = { notes: 'a'.repeat(800), done: true };
  const longMail = bootApp({ hash: '#/report/' + today, entries: longEntries, config: { therapistEmail: 'dr@example.com', goals: [] } });
  longMail.click('[data-action="email"]');
  assert(longMail.location.lastHref.length <= 1900, 'mailto URL stays within safe length');
  assertStringIncludes(decodeURIComponent(longMail.location.lastHref), 'Shortened for email');

  const offline = bootApp({ hash: '#/settings', onLine: false });
  offline.click('[data-action="copy-code"]');
  assertStringIncludes(offline.$('#toast').textContent, 'offline');
  assertEquals(offline.calls.opened.length, 0, 'does not open a broken tab while offline');

  const cleared = bootApp({ hash: '#/day/' + today + '/feel', entries: { [today]: { emotions: { anxiety: 3 }, done: true, doneOn: localDate(-2) } } });
  cleared.click(seg(cleared, 'Anxiety', 3)); // toggle off the only answer
  assertEquals(cleared.entries()[today].done, false, 'clearing all answers resets done');
  assertEquals(cleared.entries()[today].doneOn, undefined, 'clearing all answers resets doneOn');
});
