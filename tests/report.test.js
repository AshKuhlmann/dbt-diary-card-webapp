// The shared report builder and skill data (used by both the app and the email script).
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import { loadReport } from './helpers.js';

const R = loadReport();
const goals = [{ id: 'g1', label: 'Smoking' }, { id: 'g2', label: 'Reach out to friends' }];
const week = {
  '2026-11-23': { emotions: { anxiety: 2, joy: 1 }, goals: { g1: { urge: 4, did: true } }, skills: [3, 17], skillsRating: 5, done: true },
  '2026-11-24': { emotions: { anxiety: 5, joy: 3 }, goals: { g1: { urge: 2, did: false }, g2: { urge: 3, did: true } }, skills: [3], notes: 'Hard <b>day</b>', done: true },
};

Deno.test('skill list matches the paper card: 29 skills, 5 modules, all described', () => {
  assertEquals(R.SKILLS.length, 29);
  assertEquals(R.SKILLS.map((s) => s.n), Array.from({ length: 29 }, (_, i) => i + 1));
  const modules = new Set(R.MODULES.map((m) => m.id));
  for (const s of R.SKILLS) {
    assert(modules.has(s.m), `skill ${s.n} has unknown module ${s.m}`);
    assert(s.label && s.label.trim(), `skill ${s.n} has no label`);
    assert(s.desc && s.desc.trim().endsWith('.'), `skill ${s.n} needs a description ending in a period`);
  }
  assertEquals(R.EMOTIONS.map((e) => e.label), ['Anxiety', 'Loneliness', 'Sadness', 'Shame', 'Anger', 'Bored', 'Joy']);
  assertEquals(R.SCALE_06.length, 7);
  assertEquals(R.SCALE_07.length, 8);
});

Deno.test('date helpers handle month/year boundaries and DST', () => {
  assertEquals(R.addDays('2026-12-31', 1), '2027-01-01');
  assertEquals(R.addDays('2026-03-01', -1), '2026-02-28');
  assertEquals(R.addDays('2026-03-08', 1), '2026-03-09'); // US DST change
  assertEquals(R.addDays('2026-11-01', 1), '2026-11-02');
  assertEquals(R.weekday('2026-11-29'), 0);
  assertEquals(R.range('2026-11-28', '2026-12-01'), ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01']);
  assertEquals(R.prettyRange('2026-11-23', '2026-11-29'), 'Nov 23–29');
  assertEquals(R.prettyRange('2026-11-28', '2026-12-04'), 'Nov 28 – Dec 4');
});

Deno.test('isFilled: any answer counts, an empty shell does not', () => {
  assertEquals(R.isFilled(undefined), false);
  assertEquals(R.isFilled({ emotions: {}, goals: {}, skills: [], notes: '' }), false);
  assertEquals(R.isFilled({ emotions: { anger: null }, goals: { g1: { urge: null } } }), false);
  assertEquals(R.isFilled({ emotions: { anger: 0 } }), true); // 0 is a real answer
  assertEquals(R.isFilled({ goals: { g1: { did: false } } }), true);
  assertEquals(R.isFilled({ skills: [4] }), true);
  assertEquals(R.isFilled({ notes: '  hi ' }), true);
  assertEquals(R.isFilled({ done: true }), true);
});

Deno.test('summary: frequency, peaks, goal stats, top skills', () => {
  const s = R.summarize(week, { goals }, '2026-11-23', '2026-11-29');
  assertEquals(s.filled.length, 2);
  assertEquals(s.freq, '2–3 times');
  const anxiety = s.peaks.find((p) => p.id === 'anxiety');
  assertEquals([anxiety.max, anxiety.at, anxiety.avg], [5, '2026-11-24', 3.5]);
  assertEquals(s.goalStats[0], { id: 'g1', label: 'Smoking', yes: 1, answered: 2, avgUrge: 3 });
  assertEquals(s.topSkills[0], { n: 3, count: 2 });
});

Deno.test('unnamed goals are left out of the card', () => {
  const s = R.summarize(week, { goals: [...goals, { id: 'g3', label: '   ' }] }, '2026-11-23', '2026-11-29');
  assertEquals(s.goals.map((g) => g.id), ['g1', 'g2']);
});

Deno.test('HTML card: goal columns, escaping, legend, empty days', () => {
  const html = R.buildHTML(week, { name: 'Ash', goals }, '2026-11-23', '2026-11-29');
  assertStringIncludes(html, 'Ash · Nov 23–29');
  assertStringIncludes(html, '>Smoking</th>');
  assertStringIncludes(html, '>Reach out to friends</th>');
  assertStringIncludes(html, 'Hard &lt;b&gt;day&lt;/b&gt;');
  assert(!html.includes('<b>day</b>'), 'notes must be escaped');
  assertStringIncludes(html, 'did it 1 of 2 days');
  assertStringIncludes(html, 'Wise mind (2)');
  assertStringIncludes(html, 'How to read this card');
  assertStringIncludes(html, '>Lasting</td>');
  assertStringIncludes(html, 'Used without trying');
  assertEquals((html.match(/<tr><td/g) || []).length >= 7, true, 'one row per day');
});

Deno.test('HTML card: names with markup are escaped', () => {
  const html = R.buildHTML({}, { name: '<script>x</script>', goals: [{ id: 'g', label: '<img src=x>' }] }, '2026-11-23', '2026-11-29');
  assert(!html.includes('<script>') && !html.includes('<img'), 'user text must never become markup');
});

Deno.test('text card reads well in a plain email', () => {
  const t = R.buildText(week, { goals }, '2026-11-23', '2026-11-25');
  assertStringIncludes(t, 'filled out 2 of 3 days');
  assertStringIncludes(t, 'Smoking: urge 4/5, did it: yes');
  assertStringIncludes(t, 'Skills: Wise mind, Radical acceptance');
  assertStringIncludes(t, 'Wed, Nov 25 — not filled out');
});
