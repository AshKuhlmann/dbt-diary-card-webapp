// The Google Apps Script email helper, run against fake Google services.
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import { bootServer } from './helpers.js';

const config = { name: 'Ash', therapistName: 'Dr. Lee', therapistEmail: 'lee@example.com', emailConfirmed: 'lee@example.com', sessionDay: '1', sendWhen: 'eve', autoSend: true, ccMe: true, remindHour: '', goals: [{ id: 'g1', label: 'Smoking' }], tz: 'UTC' };
const entry = { emotions: { anxiety: 3 }, goals: { g1: { urge: 2, did: false } }, skills: [3], done: true };

Deno.test('first device to connect owns the helper; others are refused', () => {
  const s = bootServer();
  assertEquals(s.post({ action: 'sync', secret: 'A', config }).ok, true);
  assertEquals(s.post({ action: 'sync', secret: 'B', config }).ok, false);
  assertEquals(s.post({ action: 'sync', config }).ok, false);
  assertEquals(s.triggers.length, 1, 'creates the hourly timer once');
  s.post({ action: 'sync', secret: 'A' });
  assertEquals(s.triggers.length, 1);
});

Deno.test('sync stores entries and prunes very old ones', () => {
  const s = bootServer({ date: '2026-11-29', hour: 9 });
  s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-28': entry, '2025-01-01': entry, 'bad-key': entry } });
  assert(s.props.has('e:2026-11-28'));
  assert(!s.props.has('e:2025-01-01'), 'pruned');
  assert(!s.props.has('e:bad-key'), 'ignores invalid dates');
});

Deno.test('test email goes to you, never the therapist', () => {
  const s = bootServer();
  const r = s.post({ action: 'test', secret: 'A', config, entries: { '2026-11-28': entry } });
  assertEquals(r.sentTo, 'me@example.com');
  assertEquals(s.sent[0].to, 'me@example.com');
  assertStringIncludes(s.sent[0].subject, '[TEST]');
});

Deno.test('send now: card + PDF to therapist, copy to you', () => {
  const s = bootServer();
  s.post({ action: 'send', secret: 'A', config, start: '2026-11-22', end: '2026-11-28', entries: { '2026-11-28': entry } });
  const m = s.sent[0];
  assertEquals([m.to, m.bcc], ['lee@example.com', 'me@example.com']);
  assertStringIncludes(m.subject, 'Ash’s DBT diary card');
  assertStringIncludes(m.htmlBody, 'Hi Dr. Lee');
  assertStringIncludes(m.htmlBody, '<b>Smoking</b><br>Urge 1-5');
  assertEquals(m.attachments.length, 1);
});

Deno.test('send now without a therapist email explains what to do', () => {
  const s = bootServer();
  const r = s.post({ action: 'send', secret: 'A', config: { ...config, therapistEmail: '' } });
  assertEquals(r.ok, false);
  assertStringIncludes(r.error, 'therapist');
});

Deno.test('auto-send: night before the session from 8 PM, exactly once', () => {
  // Session Monday → send Sunday evening. 2026-11-29 is a Sunday.
  const s = bootServer({ date: '2026-11-29', hour: 19 });
  s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-29': entry } });
  s.hourly();
  assertEquals(s.sent.length, 0, 'not before 8 PM');
  s.clock.hour = 20; s.hourly(); s.clock.hour = 21; s.hourly();
  assertEquals(s.sent.length, 1, 'sends once');
  assertStringIncludes(s.sent[0].subject, 'Nov 23 to Nov 29');
});

Deno.test('auto-send: waits for that day’s card, but never past 11 PM', () => {
  const s = bootServer({ date: '2026-11-29', hour: 20 });
  s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-28': entry } });
  s.hourly(); s.clock.hour = 21; s.hourly();
  assertEquals(s.sent.length, 0, 'the last day is not saved yet');
  s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-29': { ...entry, done: false } } });
  s.hourly();
  assertEquals(s.sent.length, 0, 'started is not saved');
  s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-29': entry } });
  s.clock.hour = 22; s.hourly();
  assertEquals(s.sent.length, 1, 'goes out the hour after the card is saved');

  const late = bootServer({ date: '2026-11-29', hour: 22 });
  late.post({ action: 'sync', secret: 'A', config });
  late.hourly();
  assertEquals(late.sent.length, 0);
  late.clock.hour = 23; late.hourly();
  assertEquals(late.sent.length, 1, 'sends at 11 PM even if the day was never filled in');
});

Deno.test('auto-send: only to an address that is complete and confirmed', () => {
  for (const bad of [{ emailConfirmed: '' }, { emailConfirmed: 'old@example.com' }, { therapistEmail: 'lee@example', emailConfirmed: 'lee@example' }]) {
    const s = bootServer({ date: '2026-11-29', hour: 23 });
    s.post({ action: 'sync', secret: 'A', config: { ...config, ...bad } });
    s.hourly();
    assertEquals(s.sent.length, 0, JSON.stringify(bad));
  }
});

Deno.test('if the PDF cannot be made, the card is still emailed', () => {
  const s = bootServer();
  s.setPdfFails(true);
  const r = s.post({ action: 'send', secret: 'A', config, start: '2026-11-22', end: '2026-11-28', entries: { '2026-11-28': entry } });
  assertEquals(r.ok, true);
  assertEquals(s.sent.length, 1);
  assertEquals(s.sent[0].attachments, undefined);
  assert(!s.sent[0].htmlBody.includes('PDF attached'));
  assertStringIncludes(s.sent[0].htmlBody, 'Diary Card');
});

Deno.test('a failed auto-send is reported to the app, retried, and does not stop the hourly run', () => {
  const s = bootServer({ date: '2026-11-29', hour: 21 });
  s.post({ action: 'sync', secret: 'A', config: { ...config, remindHour: '20' }, entries: { '2026-11-29': entry } });
  s.setMailError('Service invoked too many times');
  s.hourly(); // must not throw
  const status = s.post({ action: 'sync', secret: 'A', config });
  assertStringIncludes(status.sendError, 'too many times');
  assertEquals(status.lastSent, '');

  s.setMailError(null);
  s.clock.hour = 22; s.hourly();
  assertEquals(s.sent.length, 1, 'retried the next hour');
  const after = s.post({ action: 'sync', secret: 'A', config });
  assertEquals([after.sendError, after.lastSent], ['', '2026-11-29']);
});

Deno.test('auto-send: morning-of option, and respects the off switch', () => {
  const s = bootServer({ date: '2026-11-30', hour: 7 }); // Monday
  s.post({ action: 'sync', secret: 'A', config: { ...config, sendWhen: 'morn' } });
  s.hourly();
  assertEquals(s.sent.length, 1);
  assertStringIncludes(s.sent[0].subject, 'Nov 23 to Nov 29');

  const off = bootServer({ date: '2026-11-29', hour: 20 });
  off.post({ action: 'sync', secret: 'A', config: { ...config, autoSend: false } });
  off.hourly();
  assertEquals(off.sent.length, 0);
});

Deno.test('reminder: only if today is not filled out, once per day', () => {
  const s = bootServer({ date: '2026-11-25', hour: 21 });
  s.post({ action: 'sync', secret: 'A', config: { ...config, remindHour: '20', appUrl: 'https://x.test/' } });
  s.hourly(); s.hourly();
  assertEquals(s.sent.length, 1);
  assertEquals(s.sent[0].to, 'me@example.com');
  assertStringIncludes(s.sent[0].htmlBody, 'https://x.test/');

  const done = bootServer({ date: '2026-11-25', hour: 21 });
  done.post({ action: 'sync', secret: 'A', config: { ...config, remindHour: '20' }, entries: { '2026-11-25': entry } });
  done.hourly();
  assertEquals(done.sent.length, 0);
});

Deno.test('pull returns your backup', () => {
  const s = bootServer();
  s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-28': entry } });
  const r = s.post({ action: 'pull', secret: 'A' });
  assertEquals(r.entries['2026-11-28'], entry);
});

// ---------------- push reminders ----------------
const subtle = crypto.subtle;
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), (c) => c.charCodeAt(0));
const hex = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));

async function vapid() { // generated exactly like the app does
  const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await subtle.exportKey('jwk', kp.privateKey);
  return { publicKey: b64u(new Uint8Array(await subtle.exportKey('raw', kp.publicKey))), d: jwk.d };
}
const subscription = { endpoint: 'https://web.push.apple.com/QGx1Y2t5', keys: { p256dh: 'x', auth: 'y' } };
const pushConfig = { ...config, pushOn: true, pushHours: [12, 21], appUrl: 'https://ashkuhlmann.github.io/dbt-diary-card-webapp/' };

Deno.test('ECDSA P-256 signing matches the RFC 6979 test vector exactly', async () => {
  const s = bootServer();
  const d = s.P256.toBig([...hex('C9AFA9D845BA75166B5C215767B1D6934E50C3DB36E89B127B8A622B120F6721')]);
  const hash = [...new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode('sample')))];
  const sig = s.P256.sign(hash, d).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  assertEquals(sig.slice(0, 64), 'EFD48B2AACB6A8FD1140DD9CD45E81D69D2C877B56AAF991C34D0EA84EAF3716');
  assertEquals(sig.slice(64), 'F7CB1C942D657C41D436C7A1B6E29F65F3E900DBB9AFF4064DC4AB2F843ACDA8');
});

Deno.test('push: VAPID token is valid (verified with WebCrypto) and has the right claims', async () => {
  const keys = await vapid();
  const s = bootServer();
  s.post({ action: 'push-subscribe', secret: 'A', config: pushConfig, push: { subscription, vapid: keys } });
  for (let i = 0; i < 4; i++) assertEquals(s.post({ action: 'push-test', secret: 'A' }).ok, true);
  const pub = await subtle.importKey('raw', unb64u(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  for (const f of s.fetched) {
    assertEquals(f.url, subscription.endpoint);
    const m = f.opts.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
    assertEquals(m[2], keys.publicKey);
    const [h, p, sig] = m[1].split('.');
    const ok = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64u(sig), new TextEncoder().encode(h + '.' + p));
    assert(ok, 'signature must verify');
    const claims = JSON.parse(new TextDecoder().decode(unb64u(p)));
    assertEquals(claims.aud, 'https://web.push.apple.com');
    assertEquals(claims.sub, 'https://ashkuhlmann.github.io');
    const now = Date.now() / 1000;
    assert(claims.exp > now && claims.exp <= now + 24 * 3600, 'Apple requires exp within 24 hours');
    assertEquals(f.opts.headers.TTL, '14400');
  }
});

Deno.test('push: reminders go out at the chosen hours, once, only while today is empty', async () => {
  const keys = await vapid();
  const s = bootServer({ date: '2026-11-25', hour: 11 });
  s.post({ action: 'push-subscribe', secret: 'A', config: pushConfig, push: { subscription, vapid: keys } });
  s.hourly();
  assertEquals(s.fetched.length, 0, 'not a chosen hour');
  s.clock.hour = 12; s.hourly(); s.hourly();
  assertEquals(s.fetched.length, 1, 'once per chosen hour');
  s.post({ action: 'sync', secret: 'A', entries: { '2026-11-25': entry } });
  s.clock.hour = 21; s.hourly();
  assertEquals(s.fetched.length, 1, 'stops once the card is filled out');
  s.clock.date = '2026-11-26'; s.clock.hour = 12; s.hourly();
  assertEquals(s.fetched.length, 2, 'starts again the next day');
});

Deno.test('push: turning reminders off stops them; expired subscriptions are cleaned up', async () => {
  const keys = await vapid();
  const s = bootServer({ date: '2026-11-25', hour: 12 });
  s.post({ action: 'push-subscribe', secret: 'A', config: { ...pushConfig, pushOn: false }, push: { subscription, vapid: keys } });
  s.hourly();
  assertEquals(s.fetched.length, 0);

  s.post({ action: 'sync', secret: 'A', config: pushConfig });
  s.setPushCode(410);
  const r = s.post({ action: 'push-test', secret: 'A' });
  assertEquals(r.ok, false);
  assert(!s.props.has('push'), 'a gone subscription is removed');
  assertEquals(s.post({ action: 'push-test', secret: 'A' }).error, 'Turn on reminders first.');
});

Deno.test('resetConnection lets a new device take over, but only for a short window', () => {
  const s = bootServer();
  s.post({ action: 'sync', secret: 'old', config, entries: { '2026-11-28': entry } });
  assertEquals(s.post({ action: 'pull', secret: 'new' }).ok, false, 'locked to the first device');

  s.resetConnection();
  assertEquals(s.post({ action: 'sync', secret: 'stranger' }).ok, true, 'the first device after a reset takes over');
  assertEquals(s.post({ action: 'pull', secret: 'old' }).ok, false, 'and locks it again');

  s.resetConnection();
  s.props.set('claimUntil', String(Date.now() - 1)); // the window has passed
  assertEquals(s.post({ action: 'pull', secret: 'late' }).ok, false, 'nobody can claim a used helper after the window');
});

Deno.test('a card sent by hand is not sent again automatically, and clears an old error', () => {
  const s = bootServer({ date: '2026-11-29', hour: 15 }); // Sunday; session Monday
  s.props.set('sendError', '2026-11-22: quota');
  s.post({ action: 'send', secret: 'A', config, start: '2026-11-23', end: '2026-11-29', entries: { '2026-11-29': entry } });
  assert(!s.props.has('sendError'));
  s.clock.hour = 23; s.hourly();
  assertEquals(s.sent.length, 1, 'only the manual send went out');
});

Deno.test('night before: a missed 11 PM run still sends before 7 AM on session day', () => {
  const s = bootServer({ date: '2026-11-30', hour: 3 }); // Monday, the session day
  s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-28': entry } });
  s.hourly(); s.clock.hour = 5; s.hourly();
  assertEquals(s.sent.length, 1, 'once');
  assertStringIncludes(s.sent[0].subject, 'Nov 23 to Nov 29');
  s.clock.hour = 8; s.hourly();
  assertEquals(s.sent.length, 1, 'no catch-up after 7 AM');
});

Deno.test('one oversized day is skipped and reported; the rest are still backed up', () => {
  const s = bootServer();
  const huge = { ...entry, notes: 'x'.repeat(10000) };
  const r = s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-27': huge, '2026-11-28': entry } });
  assertEquals(r.ok, true);
  assertEquals(r.tooBig, ['2026-11-27']);
  assert(s.props.has('e:2026-11-28'));
});

Deno.test('a push that throws does not stop the reminder email', () => {
  const s = bootServer({ date: '2026-11-29', hour: 18 });
  const cfg = { ...config, autoSend: false, pushOn: true, pushHours: [18], remindHour: '18', appUrl: 'http://localhost:8000/' };
  s.post({ action: 'sync', secret: 'A', config: cfg });
  s.post({ action: 'push-subscribe', secret: 'A', config: cfg, push: { subscription: { endpoint: 'https://push.example/1' }, vapid: { d: '!!not-a-key', publicKey: 'k' } } });
  s.hourly();
  assertEquals(s.sent.length, 1, 'the email reminder still went out');
  assertStringIncludes(s.sent[0].subject, 'check-in');
});

Deno.test('manually sending an older week does not suppress tonight’s auto-send of this week', () => {
  const s = bootServer({ date: '2026-11-29', hour: 15 }); // Sunday; session Monday
  s.post({ action: 'send', secret: 'A', config, start: '2026-11-16', end: '2026-11-22', entries: { '2026-11-29': entry } });
  assertEquals(s.sent.length, 1);
  s.clock.hour = 21; s.hourly();
  assertEquals(s.sent.length, 2, 'current week still auto-sends on Sunday night');
  assertStringIncludes(s.sent[1].subject, 'Nov 23 to Nov 29');

  // Conversely, manually sending an older week AFTER sending this week must not rewind lastSentEnd.
  const s2 = bootServer({ date: '2026-11-29', hour: 15 });
  s2.post({ action: 'send', secret: 'A', config, start: '2026-11-23', end: '2026-11-29', entries: { '2026-11-29': entry } });
  s2.post({ action: 'send', secret: 'A', config, start: '2026-11-16', end: '2026-11-22' });
  s2.clock.hour = 21; s2.hourly();
  assertEquals(s2.sent.length, 2, 'does not re-send this week');
});

Deno.test('send validates date range and therapist email; push-subscribe validates https endpoint', () => {
  const s = bootServer();
  assertEquals(s.post({ action: 'send', secret: 'A', config, start: 'bad', end: '2026-11-29' }).ok, false);
  assertEquals(s.post({ action: 'send', secret: 'A', config, start: '2026-11-29', end: '2026-11-23' }).ok, false);
  assertEquals(s.post({ action: 'send', secret: 'A', config: { ...config, therapistEmail: 'bad@email' }, start: '2026-11-23', end: '2026-11-29' }).ok, false);
  assertEquals(s.post({ action: 'push-subscribe', secret: 'A', config, push: { subscription: { endpoint: 'http://insecure.example/1' }, vapid: { publicKey: 'k', d: 'd' } } }).ok, false);
  assertEquals(s.post({ action: 'push-subscribe', secret: 'A', config, push: { subscription: { endpoint: 'https://push.example/1' }, vapid: { publicKey: 123, d: 'd' } } }).ok, false);
});

Deno.test('failed email reminder retries the next hour instead of giving up for the day', () => {
  const s = bootServer({ date: '2026-11-25', hour: 20 });
  s.post({ action: 'sync', secret: 'A', config: { ...config, autoSend: false, remindHour: '20', appUrl: 'javascript:alert(1)' } });
  s.setMailError('Temporary outage');
  s.hourly();
  assertEquals(s.sent.length, 0);
  s.setMailError(null);
  s.clock.hour = 21; s.hourly();
  assertEquals(s.sent.length, 1, 'retried next hour');
  assert(!s.sent[0].htmlBody.includes('javascript:'), 'non-http appUrl is ignored');
});

Deno.test('script lock prevents overlapping runs and always releases even on error', () => {
  const s = bootServer({ date: '2026-11-29', hour: 21 });
  s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-29': entry } });
  assertEquals(s.lock.acquires, s.lock.releases);

  s.setMailError('Boom');
  const failed = s.post({ action: 'test', secret: 'A', config });
  assertEquals(failed.ok, false);
  assertEquals(s.lock.acquires, s.lock.releases, 'lock released after thrown error');
  s.setMailError(null);

  s.setLockBusy(true);
  assertEquals(s.post({ action: 'sync', secret: 'A', config }).ok, false, 'doPost refuses while locked');
  s.hourly();
  assertEquals(s.sent.length, 0, 'hourly skips quietly while locked');
  s.setLockBusy(false);
  s.hourly();
  assertEquals(s.sent.length, 1, 'hourly succeeds once lock is free');
});

Deno.test('storage quota error prunes older entries down to 60 days and retries the save', () => {
  const s = bootServer({ date: '2026-11-29', hour: 9 });
  s.post({ action: 'sync', secret: 'A', config, entries: { '2026-08-01': entry, '2026-11-15': entry } });
  assert(s.props.has('e:2026-08-01'), '120 days old is normally kept (<200 days)');
  s.setQuotaOnce(true);
  const r = s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-29': entry } });
  assertEquals(r.ok, true);
  assert(!s.props.has('e:2026-08-01'), 'entries older than 60 days pruned to free space');
  assert(s.props.has('e:2026-11-15'), 'recent entries kept');
  assert(s.props.has('e:2026-11-29'), 'new entry saved on retry');
});
