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
 * Shared diary-card data + report builder.
 * Used by the web app (browser) AND pasted into Google Apps Script (server),
 * so keep this file plain JavaScript with no browser-only APIs.
 */
var DiaryReport = (function () {
  var EMOTIONS = [
    { id: 'anxiety', label: 'Anxiety' },
    { id: 'loneliness', label: 'Loneliness' },
    { id: 'sadness', label: 'Sadness' },
    { id: 'shame', label: 'Shame' },
    { id: 'anger', label: 'Anger' },
    { id: 'bored', label: 'Bored' },
    { id: 'joy', label: 'Joy' }
  ];

  var SCALE_06 = [
    'Not at all',
    'Slight, brief',
    'Moderate, brief',
    'Intense, brief',
    'Slight, lasting',
    'Moderate, lasting',
    'Intense, lasting'
  ];

  var SCALE_07 = [
    'Not thought about or used',
    'Thought about, not used, didn’t want to',
    'Thought about, not used, wanted to',
    'Tried but couldn’t use them',
    'Tried, could use them, but they didn’t help',
    'Tried, could use them, helped',
    'Didn’t try, used them, didn’t help',
    'Didn’t try, used them, helped'
  ];

  var MODULES = [
    { id: 'mind', card: 'Mindfulness Skills (Self-in-context)', label: 'Mindfulness', short: 'Mindfulness', color: '#2f9a8a', desc: 'Be present and aware, without judging.' },
    { id: 'dt', card: 'Distress Tolerance Skills', label: 'Distress Tolerance', short: 'Distress', color: '#c97a2c', desc: 'Get through hard moments without making them worse.' },
    { id: 'ie', card: 'Interpersonal Effectiveness Skills', label: 'Interpersonal Effectiveness', short: 'Interpersonal', color: '#3f7fd6', desc: 'Ask for what you need and keep relationships healthy.' },
    { id: 'er', card: 'Emotion Regulation Skills', label: 'Emotion Regulation', short: 'Emotions', color: '#d4577a', desc: 'Understand your emotions and lower their intensity.' },
    { id: 'other', card: 'Other skills', label: 'Other Skills', short: 'Other', color: '#8a63d2', desc: 'Balance opposites and find the middle path.' }
  ];

  var SKILLS = [
    { n: 1, m: 'mind', label: 'Valued living as a choice', desc: 'Choose actions that move you toward what matters to you.', card: ['Valued Living as a Choice', ''] },
    { n: 2, m: 'mind', label: 'Deep breathing', desc: 'Mindful, diaphragmatic breathing — slow and deep, from the belly.', card: ['Mindful/Diaphragmatic (Deep) Breathing', ''] },
    { n: 3, m: 'mind', label: 'Wise mind', desc: 'Intuition; the synthesis between emotional and rational mind.', card: ['Wise mind', 'intuition; synthesis between emotional and rationale mind'] },
    { n: 4, m: 'mind', label: 'Observe', desc: 'Just notice.', card: ['Observe', 'just notice'] },
    { n: 5, m: 'mind', label: 'Describe', desc: 'Put words on it.', card: ['Describe', 'put words on'] },
    { n: 6, m: 'mind', label: 'Participate', desc: 'Enter into the experience.', card: ['Participate', 'enter into the experience'] },
    { n: 7, m: 'mind', label: 'Nonjudgmental stance', desc: 'Just the facts — no labeling or shoulds; notice distortions.', card: ['Nonjudgmental stance', 'just the facts, no labeling, should, noticing distortions'] },
    { n: 8, m: 'mind', label: 'Cognitive defusion', desc: 'Step back and see thoughts as thoughts, not facts.', card: ['Cognitive Defusion', ''] },
    { n: 9, m: 'mind', label: 'One-mindfully', desc: 'In the moment — one thing at a time.', card: ['One-mindfully', 'in-the-moment'] },
    { n: 10, m: 'mind', label: 'Effectiveness', desc: 'Focus on what works.', card: ['Effectiveness', 'focus on what works'] },
    { n: 11, m: 'mind', label: 'Urge surfing', desc: 'Just observe the wave of the emotion or urge.', card: ['Urge Surfing', 'just observe the wave of the emotion, urge'] },
    { n: 12, m: 'mind', label: 'Mindful eating', desc: 'Eat slowly, with full attention.', card: ['Mindful Eating', ''] },
    { n: 13, m: 'dt', label: 'Distract (ACCEPTS)', desc: 'Activities, Contributing, Comparisons, Emotions, Push away, Thoughts, Sensations.', card: ['Distract', 'Accepts: Activities, Contributing, Comparisons, Emotions, Push away, Thoughts, Sensations'] },
    { n: 14, m: 'dt', label: 'Self-soothe', desc: 'Comfort yourself using the five senses.', card: ['Self-soothe', 'using the five senses'] },
    { n: 15, m: 'dt', label: 'IMPROVE the moment', desc: 'Imagery, Meaning, Prayer, Relaxation, One thing, Vacation, Encourage.', card: ['Improve the moment', 'Imagery, Meaning, Prayer, Relaxation, One thing, Vacation, Encourage'] },
    { n: 16, m: 'dt', label: 'Pros and cons', desc: 'Weigh the pros and cons of tolerating distress.', card: ['Pros and cons', 'of tolerating distress'] },
    { n: 17, m: 'dt', label: 'Radical acceptance', desc: 'Turn the mind; willingness. Accept what you can’t change.', card: ['Radical Acceptance', 'turn the mind, willingness'] },
    { n: 18, m: 'dt', label: 'Self-compassion', desc: 'Talk to yourself as you would to someone you love and respect.', card: ['Self-Compassion', 'talking to self as you would talk to someone you love and respect'] },
    { n: 19, m: 'ie', label: 'Validation', desc: 'Validate yourself and/or others.', card: ['Validation of self and/or others', ''] },
    { n: 20, m: 'ie', label: 'DEAR MAN', desc: 'Describe, Express, Assert, Reinforce, Mindful, Appear confident, Negotiate.', card: ['DEAR MAN', 'Describe, Express, Assert, Reinforce, Mindful, Appear confident, Negotiate'] },
    { n: 21, m: 'ie', label: 'GIVE', desc: 'Relationship effectiveness: Gentle, Interested, Validate, Easy manner.', card: ['Relationship effectiveness: GIVE', 'Gentle manner, Interested, Validate, Easy Manner'] },
    { n: 22, m: 'ie', label: 'FAST', desc: 'Self-respect effectiveness: Fair, no Apologies, Stick to values, Truthful.', card: ['Self-respect effectiveness: FAST', 'Fair, no Apologies, Stick to values, be Truthful'] },
    { n: 23, m: 'ie', label: 'Attend to relationships', desc: 'Tend to relationships so hurts and problems don’t build up.', card: ['Attend to relationships', ''] },
    { n: 24, m: 'er', label: 'PLEASE', desc: 'Reduce vulnerability: treat Physical iLlness, Eat, Avoid drugs, Sleep, Exercise.', card: ['Reduce vulnerability: PLEASE', 'Physical iLlness, Eat, Avoid drugs, Sleep, Exercise'] },
    { n: 25, m: 'er', label: 'Build mastery', desc: 'Do something that makes you feel competent.', card: ['Build MASTERY', 'doing something that makes you feel competent'] },
    { n: 26, m: 'er', label: 'Mindful of current emotion', desc: 'Notice the emotion without pushing it away or holding on.', card: ['Mindful of current emotion', ''] },
    { n: 27, m: 'er', label: 'Build positive experiences', desc: 'Do pleasant activities.', card: ['Build positive experience', 'pleasant activities'] },
    { n: 28, m: 'er', label: 'Opposite action', desc: 'Act opposite to the emotion’s urge when it doesn’t fit the facts.', card: ['Opposite Action', ''] },
    { n: 29, m: 'other', label: 'Walking the middle path', desc: 'Acting dialectically — find the balance between extremes.', card: ['Acting Dialectically – Walking the Middle Path', ''] }
  ];

  var DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // ---------- date helpers (dates are 'YYYY-MM-DD' strings) ----------
  function parse(ds) {
    var p = ds.split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12));
  }
  function fmt(d) {
    var m = d.getUTCMonth() + 1, day = d.getUTCDate();
    return d.getUTCFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function addDays(ds, n) { var d = parse(ds); d.setUTCDate(d.getUTCDate() + n); return fmt(d); }
  function weekday(ds) { return parse(ds).getUTCDay(); }
  function pretty(ds) { var d = parse(ds); return DAY_SHORT[d.getUTCDay()] + ', ' + MONTH_SHORT[d.getUTCMonth()] + ' ' + d.getUTCDate(); }
  function prettyShort(ds) { var d = parse(ds); return MONTH_SHORT[d.getUTCMonth()] + ' ' + d.getUTCDate(); }
  function prettyRange(a, b) {
    var da = parse(a), db = parse(b);
    if (da.getUTCFullYear() !== db.getUTCFullYear()) {
      return prettyShort(a) + ', ' + da.getUTCFullYear() + ' – ' + prettyShort(b) + ', ' + db.getUTCFullYear();
    }
    return da.getUTCMonth() === db.getUTCMonth()
      ? MONTH_SHORT[da.getUTCMonth()] + ' ' + da.getUTCDate() + '–' + db.getUTCDate()
      : prettyShort(a) + ' – ' + prettyShort(b);
  }
  function range(start, end) {
    var out = [], cur = start, guard = 0;
    while (cur <= end && guard++ < 62) { out.push(cur); cur = addDays(cur, 1); }
    return out;
  }

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function has(v) { return v !== undefined && v !== null && v !== ''; }
  function validEmail(s) { return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>.]{2,}$/.test(String(s || '')); }
  function goalVal(e, id) { return (e && e.goals && e.goals[id]) || {}; }

  function isFilled(e) {
    if (!e) return false;
    var k;
    for (k in (e.emotions || {})) if (has(e.emotions[k])) return true;
    for (k in (e.goals || {})) if (e.goals[k] && (has(e.goals[k].urge) || has(e.goals[k].did))) return true;
    return !!((e.skills && e.skills.length) || has(e.skillsRating) || (e.notes && e.notes.trim()));
  }

  function fillFrequency(n) {
    if (n >= 7) return 'daily';
    if (n >= 4) return '4–6 times';
    if (n >= 2) return '2–3 times';
    if (n === 1) return 'once';
    return 'not at all';
  }

  function summarize(entries, config, start, end) {
    var days = range(start, end);
    var goals = ((config && config.goals) || []).filter(function (g) { return g.label && String(g.label).trim(); });
    var filled = days.filter(function (d) { return isFilled(entries[d]); });

    var peaks = [];
    EMOTIONS.forEach(function (em) {
      var max = -1, at = null, sum = 0, cnt = 0;
      days.forEach(function (d) {
        var v = entries[d] && entries[d].emotions && entries[d].emotions[em.id];
        if (has(v)) { sum += v; cnt++; if (v > max) { max = v; at = d; } }
      });
      if (cnt) peaks.push({ id: em.id, label: em.label, max: max, at: at, avg: sum / cnt });
    });

    var goalStats = goals.map(function (g) {
      var yes = 0, answered = 0, uSum = 0, uCnt = 0;
      days.forEach(function (d) {
        var v = goalVal(entries[d], g.id);
        if (v.did === true) yes++;
        if (v.did === true || v.did === false) answered++;
        if (has(v.urge)) { uSum += v.urge; uCnt++; }
      });
      return { id: g.id, label: g.label, yes: yes, answered: answered, avgUrge: uCnt ? uSum / uCnt : null };
    });

    var skillCounts = {};
    days.forEach(function (d) {
      ((entries[d] && entries[d].skills) || []).forEach(function (n) { skillCounts[n] = (skillCounts[n] || 0) + 1; });
    });
    var topSkills = Object.keys(skillCounts)
      .map(function (n) { return { n: +n, count: skillCounts[n] }; })
      .sort(function (a, b) { return b.count - a.count || a.n - b.n; });

    return { days: days, filled: filled, freq: fillFrequency(filled.length), peaks: peaks, goals: goals, goalStats: goalStats, skillCounts: skillCounts, topSkills: topSkills };
  }

  function skillByN(n) {
    for (var i = 0; i < SKILLS.length; i++) if (SKILLS[i].n === n) return SKILLS[i];
    return null;
  }

  // ---------- the weekly card, laid out like the paper BRTC diary card ----------
  var CARD_SCALE = ['not experienced', 'experienced slightly and briefly', 'experienced moderately and briefly', 'experienced intensely and briefly',
    'experienced slightly and endured', 'experienced moderately and endured', 'experienced intensely and endured'];
  var DAY_CARD = ['Sun', 'Mon', 'Tues', 'Wed', 'Thurs', 'Fri', 'Sat'];

  /**
   * Self-contained, email-safe HTML (inline styles only) that mirrors the two sides of the paper card:
   * side 1 = the daily grid, scale keys and notes; side 2 = the skills list with practiced days circled.
   */
  function buildHTML(entries, config, start, end) {
    config = config || {};
    var s = summarize(entries, config, start, end);
    var INK = '#111111', SOFT = '#444444', FAINT = '#9a9a9a', BAND = '#d9d9d9', LINE = '#222222';
    var font = 'font-family:Arial,Helvetica,sans-serif;';
    var b = 'border:1px solid ' + LINE + ';';
    var th = b + 'padding:5px 4px;font-size:11px;font-weight:400;color:' + INK + ';text-align:center;vertical-align:middle;line-height:1.25;';
    var td = b + 'padding:6px 4px;font-size:13px;color:' + INK + ';text-align:center;height:22px;';
    var box = b + 'padding:8px 10px;font-size:12px;color:' + INK + ';text-align:left;vertical-align:top;line-height:1.5;';
    var table = 'width:100%;border-collapse:collapse;border:2px solid ' + LINE + ';';
    function circled(t) { return '<span style="display:inline-block;border:1.5px solid ' + INK + ';border-radius:999px;padding:0 5px;font-weight:700;line-height:1.35;">' + t + '</span>'; }
    function faint(t) { return '<span style="color:' + FAINT + ';">' + t + '</span>'; }
    function dayDate(d) { var dt = parse(d); return (dt.getUTCMonth() + 1) + '/' + dt.getUTCDate(); }

    var cols = 1 + s.goals.length * 2 + EMOTIONS.length + 1;
    var half = Math.ceil(cols / 2);
    var html = '<div style="' + font + 'max-width:920px;margin:0 auto;color:' + INK + ';background:#ffffff;line-height:1.35;">';

    // Who and when
    var yStart = parse(start).getUTCFullYear(), yEnd = parse(end).getUTCFullYear();
    var rangeLabel = prettyRange(start, end) + (yStart === yEnd ? ', ' + yEnd : '');
    html += '<table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-bottom:8px;"><tr>' +
      '<td style="font-size:15px;font-weight:700;color:' + INK + ';">' + (config.name ? esc(config.name) + ' · ' : '') + esc(rangeLabel) + '</td>' +
      '<td style="font-size:12px;text-align:right;color:' + SOFT + ';">Filled out ' + s.filled.length + ' of ' + s.days.length + ' days</td></tr></table>';

    // ---- Side 1: daily grid ----
    html += '<table data-wide="1" cellspacing="0" cellpadding="0" style="' + table + '">';
    html += '<tr><th rowspan="2" style="' + th + 'font-size:13px;font-weight:700;text-align:left;padding-left:8px;width:76px;">Day<br>&amp;<br>Date</th>' +
      '<th colspan="' + (cols - 1) + '" style="' + th + 'background:' + BAND + ';font-size:13px;"><b>DBT/ACT Skills</b> Diary Card</th></tr><tr>';
    s.goals.forEach(function (g) {
      html += '<th style="' + th + '"><b>' + esc(g.label) + '</b><br>Urge 1-5</th><th style="' + th + '">Did it</th>';
    });
    EMOTIONS.forEach(function (em) { html += '<th style="' + th + '">' + esc(em.label) + '<br>0-6</th>'; });
    html += '<th style="' + th + '">*Used<br>Skills<br>0-7</th></tr>';

    s.days.forEach(function (d) {
      var e = entries[d] || {};
      html += '<tr><td style="' + td + 'text-align:left;padding-left:8px;white-space:nowrap;"><b>' + DAY_CARD[weekday(d)] + '</b> <span style="font-size:11px;color:' + SOFT + ';">' + dayDate(d) + '</span></td>';
      s.goals.forEach(function (g) {
        var v = goalVal(e, g.id);
        html += '<td style="' + td + '">' + (has(v.urge) ? esc(v.urge) : '') + '</td>';
        html += '<td style="' + td + 'white-space:nowrap;font-size:12px;">' +
          (v.did === true ? circled('Y') + ' / N' : v.did === false ? 'Y / ' + circled('N') : faint('Y / N')) + '</td>';
      });
      EMOTIONS.forEach(function (em) {
        var v = e.emotions ? e.emotions[em.id] : undefined;
        html += '<td style="' + td + '">' + (has(v) ? esc(v) : '') + '</td>';
      });
      html += '<td style="' + td + '">' + (has(e.skillsRating) ? esc(e.skillsRating) : '') + '</td></tr>';
    });

    // Scale keys, worded as on the paper card
    html += '<tr><td colspan="' + half + '" style="' + box + '"><b>*Use the following scale to indicate the highest rating for the day</b><br><br>' +
      CARD_SCALE.map(function (x, i) { return i + ' = Urge/thought/feeling ' + x; }).join('<br>') +
      (s.goals.length ? '<br><br>Goals: urge 1 (weak) to 5 (strong). Circled Y or N = did it or not.' : '') + '</td>' +
      '<td colspan="' + (cols - half) + '" style="' + box + '"><b>*USED SKILLS</b><br><br>' +
      SCALE_07.map(function (x, i) { return i + ' = ' + esc(x); }).join('<br>') + '</td></tr>';

    // Notes
    var notes = s.days.filter(function (d) { return entries[d] && entries[d].notes && entries[d].notes.trim(); });
    html += '<tr><td colspan="' + cols + '" style="' + box + '"><b>Notes:</b>' +
      (notes.length ? notes.map(function (d) {
        return '<div style="margin-top:6px;"><b>' + DAY_CARD[weekday(d)] + ' ' + dayDate(d) + '</b> &mdash; ' + esc(entries[d].notes.trim()).replace(/\n/g, '<br>') + '</div>';
      }).join('') : '<div style="height:40px;"></div>') +
      '<div style="margin-top:16px;text-align:center;font-size:11px;">BRTC Diary Card<br>Copyright 1999 Marsha M. Linehan, Ph.D.</div></td></tr>';
    html += '</table>';

    // ---- Side 2: skills, with the days practiced circled ----
    var n = s.filled.length;
    function tick(label, on) {
      return '<span style="white-space:nowrap;margin-right:10px;"><span style="display:inline-block;width:11px;height:11px;border:1px solid ' + LINE +
        ';text-align:center;font-size:10px;line-height:11px;font-weight:700;vertical-align:-1px;">' + (on ? 'X' : '&nbsp;') + '</span> ' + label + '</span>';
    }
    html += '<div style="height:24px;break-before:page;page-break-before:always;"></div>';
    html += '<table data-wide="1" cellspacing="0" cellpadding="0" style="' + table + 'border-bottom:0;"><tr>' +
      '<td style="' + box + 'background:' + BAND + ';text-align:center;vertical-align:middle;font-size:13px;width:24%;"><b>DBT/ACT Skills</b><br>Diary Card</td>' +
      '<td style="' + box + 'vertical-align:middle;width:22%;">Circled days are the days I worked on each skill</td>' +
      '<td style="' + box + 'vertical-align:middle;">How often did you fill out the diary card this week?<br>' +
      tick('Daily', n >= 7) + tick('4-6x', n >= 4 && n < 7) + tick('2-3x', n === 2 || n === 3) + tick('Once', n === 1) + '</td>' +
      '<td style="' + box + 'vertical-align:middle;width:20%;white-space:nowrap;">DATE STARTED <b>' + esc(pretty(start)) + '</b></td></tr></table>';
    html += '<table data-wide="1" cellspacing="0" cellpadding="0" style="' + table + '">';
    MODULES.forEach(function (mod) {
      var list = SKILLS.filter(function (sk) { return sk.m === mod.id; });
      list.forEach(function (sk, i) {
        html += '<tr>';
        if (i === 0) html += '<td rowspan="' + list.length + '" style="' + box + 'font-size:13px;width:118px;">' + esc(mod.card) + '</td>';
        html += '<td style="' + b + 'padding:4px 8px;font-size:12px;text-align:left;color:' + INK + ';">' + sk.n + '. ' + esc(sk.card[0]) +
          (sk.card[1] ? ' <i style="font-size:11px;">(' + esc(sk.card[1]) + ')</i>' : '') + '</td>';
        s.days.forEach(function (d) {
          var on = entries[d] && entries[d].skills && entries[d].skills.indexOf(sk.n) >= 0;
          html += '<td style="' + b + 'padding:3px 2px;font-size:11px;text-align:center;white-space:nowrap;width:44px;">' +
            (on ? circled(DAY_CARD[weekday(d)]) : faint(DAY_CARD[weekday(d)])) + '</td>';
        });
        html += '</tr>';
      });
    });
    html += '</table></div>';
    return html;
  }

  /** Plain-text version for email bodies / sharing. */
  function buildText(entries, config, start, end) {
    config = config || {};
    var s = summarize(entries, config, start, end);
    var lines = [];
    var yStart = parse(start).getUTCFullYear(), yEnd = parse(end).getUTCFullYear();
    var rangeLabel = prettyRange(start, end) + (yStart === yEnd ? ', ' + yEnd : '');
    lines.push('DBT/ACT Skills Diary Card' + (config.name ? ' — ' + config.name : ''));
    lines.push(rangeLabel + ' · filled out ' + s.filled.length + ' of ' + s.days.length + ' days');
    s.days.forEach(function (d) {
      var e = entries[d];
      lines.push('');
      lines.push(pretty(d) + (isFilled(e) ? '' : ' — not filled out'));
      if (!isFilled(e)) return;
      s.goals.forEach(function (g) {
        var v = goalVal(e, g.id);
        if (!has(v.urge) && !has(v.did)) return;
        lines.push('  ' + g.label + ': urge ' + (has(v.urge) ? v.urge + '/5' : '–') + ', did it: ' + (v.did === true ? 'yes' : v.did === false ? 'no' : '–'));
      });
      var em = EMOTIONS.filter(function (x) { return e.emotions && has(e.emotions[x.id]); })
        .map(function (x) { return x.label + ' ' + e.emotions[x.id]; });
      if (em.length) lines.push('  Feelings: ' + em.join(', '));
      if (e.skills && e.skills.length) lines.push('  Skills: ' + e.skills.map(function (n) { var sk = skillByN(n); return sk ? sk.label : n; }).join(', '));
      if (has(e.skillsRating)) lines.push('  Skill use: ' + e.skillsRating + ' — ' + SCALE_07[e.skillsRating]);
      if (e.notes && e.notes.trim()) lines.push('  Notes: ' + e.notes.trim().replace(/\n/g, ' / '));
    });
    return lines.join('\n');
  }

  return {
    EMOTIONS: EMOTIONS, SCALE_06: SCALE_06, SCALE_07: SCALE_07, MODULES: MODULES, SKILLS: SKILLS, DAY_SHORT: DAY_SHORT,
    parse: parse, fmt: fmt, addDays: addDays, weekday: weekday, pretty: pretty, prettyShort: prettyShort, prettyRange: prettyRange, range: range,
    isFilled: isFilled, has: has, validEmail: validEmail, esc: esc, summarize: summarize, buildHTML: buildHTML, buildText: buildText, skillByN: skillByN
  };
})();
