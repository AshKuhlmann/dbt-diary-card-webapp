// The Google Apps Script email helper, run against fake Google services.
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import { bootServer } from './helpers.js';

const config = { name: 'Ash', therapistName: 'Dr. Lee', therapistEmail: 'lee@example.com', sessionDay: '1', sendWhen: 'eve', autoSend: true, ccMe: true, remindHour: '', goals: [{ id: 'g1', label: 'Smoking' }], tz: 'UTC' };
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
  assertStringIncludes(m.htmlBody, '>Smoking</th>');
  assertEquals(m.attachments.length, 1);
});

Deno.test('send now without a therapist email explains what to do', () => {
  const s = bootServer();
  const r = s.post({ action: 'send', secret: 'A', config: { ...config, therapistEmail: '' } });
  assertEquals(r.ok, false);
  assertStringIncludes(r.error, 'therapist');
});

Deno.test('auto-send: night before the session at 8 PM, exactly once', () => {
  // Session Monday → send Sunday 8 PM. 2026-11-29 is a Sunday.
  const s = bootServer({ date: '2026-11-29', hour: 19 });
  s.post({ action: 'sync', secret: 'A', config, entries: { '2026-11-29': entry } });
  s.hourly();
  assertEquals(s.sent.length, 0, 'not before 8 PM');
  s.clock.hour = 20; s.hourly(); s.clock.hour = 21; s.hourly();
  assertEquals(s.sent.length, 1, 'sends once');
  assertStringIncludes(s.sent[0].subject, 'Nov 23 to Nov 29');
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
