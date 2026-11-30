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
    { id: 'mind', label: 'Mindfulness', short: 'Mindfulness', color: '#2f9a8a', desc: 'Be present and aware, without judging.' },
    { id: 'dt', label: 'Distress Tolerance', short: 'Distress', color: '#c97a2c', desc: 'Get through hard moments without making them worse.' },
    { id: 'ie', label: 'Interpersonal Effectiveness', short: 'Interpersonal', color: '#3f7fd6', desc: 'Ask for what you need and keep relationships healthy.' },
    { id: 'er', label: 'Emotion Regulation', short: 'Emotions', color: '#d4577a', desc: 'Understand your emotions and lower their intensity.' },
    { id: 'other', label: 'Other Skills', short: 'Other', color: '#8a63d2', desc: 'Balance opposites and find the middle path.' }
  ];

  var SKILLS = [
    { n: 1, m: 'mind', label: 'Valued living as a choice', desc: 'Choose actions that move you toward what matters to you.' },
    { n: 2, m: 'mind', label: 'Deep breathing', desc: 'Mindful, diaphragmatic breathing — slow and deep, from the belly.' },
    { n: 3, m: 'mind', label: 'Wise mind', desc: 'Intuition; the synthesis between emotional and rational mind.' },
    { n: 4, m: 'mind', label: 'Observe', desc: 'Just notice.' },
    { n: 5, m: 'mind', label: 'Describe', desc: 'Put words on it.' },
    { n: 6, m: 'mind', label: 'Participate', desc: 'Enter into the experience.' },
    { n: 7, m: 'mind', label: 'Nonjudgmental stance', desc: 'Just the facts — no labeling or shoulds; notice distortions.' },
    { n: 8, m: 'mind', label: 'Cognitive defusion', desc: 'Step back and see thoughts as thoughts, not facts.' },
    { n: 9, m: 'mind', label: 'One-mindfully', desc: 'In the moment — one thing at a time.' },
    { n: 10, m: 'mind', label: 'Effectiveness', desc: 'Focus on what works.' },
    { n: 11, m: 'mind', label: 'Urge surfing', desc: 'Just observe the wave of the emotion or urge.' },
    { n: 12, m: 'mind', label: 'Mindful eating', desc: 'Eat slowly, with full attention.' },
    { n: 13, m: 'dt', label: 'Distract (ACCEPTS)', desc: 'Activities, Contributing, Comparisons, Emotions, Push away, Thoughts, Sensations.' },
    { n: 14, m: 'dt', label: 'Self-soothe', desc: 'Comfort yourself using the five senses.' },
    { n: 15, m: 'dt', label: 'IMPROVE the moment', desc: 'Imagery, Meaning, Prayer, Relaxation, One thing, Vacation, Encourage.' },
    { n: 16, m: 'dt', label: 'Pros and cons', desc: 'Weigh the pros and cons of tolerating distress.' },
    { n: 17, m: 'dt', label: 'Radical acceptance', desc: 'Turn the mind; willingness. Accept what you can’t change.' },
    { n: 18, m: 'dt', label: 'Self-compassion', desc: 'Talk to yourself as you would to someone you love and respect.' },
    { n: 19, m: 'ie', label: 'Validation', desc: 'Validate yourself and/or others.' },
    { n: 20, m: 'ie', label: 'DEAR MAN', desc: 'Describe, Express, Assert, Reinforce, Mindful, Appear confident, Negotiate.' },
    { n: 21, m: 'ie', label: 'GIVE', desc: 'Relationship effectiveness: Gentle, Interested, Validate, Easy manner.' },
    { n: 22, m: 'ie', label: 'FAST', desc: 'Self-respect effectiveness: Fair, no Apologies, Stick to values, Truthful.' },
    { n: 23, m: 'ie', label: 'Attend to relationships', desc: 'Tend to relationships so hurts and problems don’t build up.' },
    { n: 24, m: 'er', label: 'PLEASE', desc: 'Reduce vulnerability: treat Physical iLlness, Eat, Avoid drugs, Sleep, Exercise.' },
    { n: 25, m: 'er', label: 'Build mastery', desc: 'Do something that makes you feel competent.' },
    { n: 26, m: 'er', label: 'Mindful of current emotion', desc: 'Notice the emotion without pushing it away or holding on.' },
    { n: 27, m: 'er', label: 'Build positive experiences', desc: 'Do pleasant activities.' },
    { n: 28, m: 'er', label: 'Opposite action', desc: 'Act opposite to the emotion’s urge when it doesn’t fit the facts.' },
    { n: 29, m: 'other', label: 'Walking the middle path', desc: 'Acting dialectically — find the balance between extremes.' }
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
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function has(v) { return v !== undefined && v !== null && v !== ''; }
  function goalVal(e, id) { return (e && e.goals && e.goals[id]) || {}; }

  function isFilled(e) {
    if (!e) return false;
    if (e.done) return true;
    var k;
    for (k in (e.emotions || {})) if (has(e.emotions[k])) return true;
    for (k in (e.goals || {})) if (has(e.goals[k].urge) || has(e.goals[k].did)) return true;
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

  // One hue, varying strength. Keeps the report calm and easy to scan.
  var ACCENT = [91, 91, 214];
  function heat(v, max) {
    if (!has(v) || v === 0) return '#ffffff';
    var a = 0.08 + (v / max) * 0.42;
    return 'rgb(' + ACCENT.map(function (c) { return Math.round(255 - (255 - c) * a); }).join(',') + ')';
  }

  /** Self-contained, email-safe HTML report (inline styles only). */
  function buildHTML(entries, config, start, end) {
    config = config || {};
    var s = summarize(entries, config, start, end);
    var INK = '#1c1b22', INK2 = '#6b6a76', INK3 = '#a5a4ae', LINE = '#ecebf0', ACC = '#5b5bd6';
    var font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
    var th = 'padding:8px 6px;font-size:11px;font-weight:600;color:' + INK2 + ';border-bottom:1px solid ' + LINE + ';text-align:center;vertical-align:bottom;line-height:1.3;';
    var td = 'padding:7px 6px;font-size:13px;text-align:center;border-bottom:1px solid ' + LINE + ';color:' + INK + ';';
    var tdL = 'padding:7px 8px 7px 0;font-size:13px;text-align:left;border-bottom:1px solid ' + LINE + ';color:' + INK + ';white-space:nowrap;';
    var h2 = 'font-size:13px;font-weight:600;color:' + INK2 + ';margin:28px 0 8px;text-transform:uppercase;letter-spacing:.06em;';
    var dash = '<span style="color:' + INK3 + ';">–</span>';
    var html = '';

    html += '<div style="' + font + 'max-width:760px;margin:0 auto;color:' + INK + ';background:#ffffff;line-height:1.45;">';

    // Header
    html += '<div style="font-size:12px;font-weight:600;color:' + ACC + ';letter-spacing:.06em;text-transform:uppercase;">DBT/ACT Skills Diary Card</div>';
    html += '<div style="font-size:22px;font-weight:700;margin-top:4px;letter-spacing:-.01em;">' + (config.name ? esc(config.name) + ' · ' : '') + esc(prettyRange(start, end)) + '</div>';
    html += '<div style="font-size:13px;color:' + INK2 + ';margin-top:4px;"><span style="white-space:nowrap;">Filled out ' + s.filled.length + ' of ' + s.days.length + ' days (' + s.freq + ')</span> · <span style="white-space:nowrap;">Started ' + esc(pretty(start)) + '</span></div>';

    // Summary
    var hl = [];
    var neg = s.peaks.filter(function (p) { return p.id !== 'joy'; }).sort(function (a, b) { return b.max - a.max || b.avg - a.avg; });
    if (neg.length && neg[0].max > 0) hl.push(['Strongest feeling', esc(neg[0].label) + ' — peaked at ' + neg[0].max + ' on ' + esc(pretty(neg[0].at)) + ' (avg ' + neg[0].avg.toFixed(1) + ')']);
    var joy = s.peaks.filter(function (p) { return p.id === 'joy'; })[0];
    if (joy) hl.push(['Joy', 'avg ' + joy.avg.toFixed(1) + (joy.max > 0 ? ', high of ' + joy.max + ' on ' + esc(pretty(joy.at)) : '')]);
    s.goalStats.forEach(function (g) {
      if (!g.answered && g.avgUrge === null) return;
      hl.push([esc(g.label), 'did it ' + g.yes + ' of ' + g.answered + ' days' + (g.avgUrge !== null ? ' · avg urge ' + g.avgUrge.toFixed(1) + '/5' : '')]);
    });
    if (s.topSkills.length) {
      hl.push(['Top skills', s.topSkills.slice(0, 3).map(function (t) {
        var sk = skillByN(t.n); return esc(sk ? sk.label : '#' + t.n) + ' (' + t.count + ')';
      }).join(', ')]);
    }
    if (hl.length) {
      html += '<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;margin-top:18px;background:#f7f7f9;border-radius:12px;">';
      hl.forEach(function (row, i) {
        var pad = i === 0 ? '12px' : '4px', padB = i === hl.length - 1 ? '12px' : '4px';
        html += '<tr><td style="padding:' + pad + ' 12px ' + padB + ' 14px;font-size:13px;color:' + INK2 + ';white-space:nowrap;vertical-align:top;width:1%;">' + row[0] + '</td>' +
          '<td style="padding:' + pad + ' 14px ' + padB + ' 0;font-size:13px;color:' + INK + ';">' + row[1] + '</td></tr>';
      });
      html += '</table>';
    }

    // Daily table
    html += '<div style="' + h2 + '">Daily ratings</div>';
    html += '<table data-wide="1" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;">';
    var hasGoals = s.goals.length > 0;
    if (hasGoals) {
      html += '<tr><th style="' + th + 'border-bottom:0;"></th>';
      s.goals.forEach(function (g) { html += '<th colspan="2" style="' + th + 'color:' + INK + ';border-bottom:1px solid ' + LINE + ';">' + esc(g.label) + '</th>'; });
      html += '<th colspan="' + (EMOTIONS.length + 1) + '" style="' + th + 'border-bottom:0;"></th></tr>';
    }
    html += '<tr><th style="' + th + 'text-align:left;padding-left:0;">Day</th>';
    s.goals.forEach(function () { html += '<th style="' + th + '">Urge<br>1–5</th><th style="' + th + '">Did<br>it</th>'; });
    EMOTIONS.forEach(function (em) { html += '<th style="' + th + '">' + esc(em.label) + '<br>0–6</th>'; });
    html += '<th style="' + th + '">Skills<br>0–7</th></tr>';
    s.days.forEach(function (d) {
      var e = entries[d] || {};
      html += '<tr><td style="' + tdL + '"><b style="font-weight:600;">' + DAY_SHORT[weekday(d)] + '</b> <span style="color:' + INK3 + ';">' + esc(prettyShort(d)) + '</span></td>';
      s.goals.forEach(function (g) {
        var v = goalVal(e, g.id);
        html += '<td style="' + td + 'background:' + heat(v.urge, 5) + ';">' + (has(v.urge) ? v.urge : dash) + '</td>';
        html += '<td style="' + td + 'font-weight:600;">' + (v.did === true ? 'Y' : v.did === false ? '<span style="color:' + INK2 + ';font-weight:400;">N</span>' : dash) + '</td>';
      });
      EMOTIONS.forEach(function (em) {
        var v = e.emotions ? e.emotions[em.id] : undefined;
        html += '<td style="' + td + 'background:' + heat(v, 6) + ';">' + (has(v) ? v : dash) + '</td>';
      });
      var r = e.skillsRating;
      html += '<td style="' + td + '">' + (has(r) ? r : dash) + '</td></tr>';
    });
    html += '</table>';

    // Skills grid
    html += '<div style="' + h2 + '">Skills practiced</div>';
    if (!s.topSkills.length) {
      html += '<div style="font-size:13px;color:' + INK3 + ';">None logged.</div>';
    } else {
      html += '<table data-wide="1" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;">';
      html += '<tr><th style="' + th + 'text-align:left;padding-left:0;">Skill</th>';
      s.days.forEach(function (d) { html += '<th style="' + th + '">' + DAY_SHORT[weekday(d)] + '</th>'; });
      html += '<th style="' + th + '">Total</th></tr>';
      MODULES.forEach(function (mod) {
        var used = SKILLS.filter(function (sk) { return sk.m === mod.id && s.skillCounts[sk.n]; });
        if (!used.length) return;
        html += '<tr><td colspan="' + (s.days.length + 2) + '" style="padding:12px 0 4px;font-size:11px;font-weight:600;color:' + INK3 + ';text-transform:uppercase;letter-spacing:.06em;"><span style="color:' + mod.color + ';">●</span>&nbsp; ' + esc(mod.label) + '</td></tr>';
        used.forEach(function (sk) {
          html += '<tr><td style="' + tdL + '">' + esc(sk.label) + '</td>';
          s.days.forEach(function (d) {
            var on = entries[d] && entries[d].skills && entries[d].skills.indexOf(sk.n) >= 0;
            html += '<td style="' + td + '">' + (on ? '<span style="color:' + ACC + ';">●</span>' : '') + '</td>';
          });
          html += '<td style="' + td + 'font-weight:600;">' + s.skillCounts[sk.n] + '</td></tr>';
        });
      });
      html += '</table>';
    }

    // Notes
    var notes = s.days.filter(function (d) { return entries[d] && entries[d].notes && entries[d].notes.trim(); });
    if (notes.length) {
      html += '<div style="' + h2 + '">Notes</div>';
      notes.forEach(function (d) {
        html += '<div style="padding:10px 0;border-bottom:1px solid ' + LINE + ';font-size:13px;">' +
          '<div style="font-size:12px;font-weight:600;color:' + INK2 + ';margin-bottom:2px;">' + esc(pretty(d)) + '</div>' +
          esc(entries[d].notes.trim()).replace(/\n/g, '<br>') + '</div>';
      });
    }

    html += legendHTML() + '</div>';
    return html;
  }

  /** "How to read this card": small, scannable keys instead of a run-on paragraph. */
  function legendHTML() {
    var INK = '#1c1b22', INK2 = '#6b6a76', LINE = '#ecebf0', ACC = '#5b5bd6';
    var badge = function (n) {
      return '<span style="display:inline-block;min-width:20px;height:20px;line-height:20px;border-radius:10px;background:rgba(91,91,214,.10);color:' + ACC +
        ';font-size:12px;font-weight:600;text-align:center;margin-right:6px;">' + n + '</span>';
    };
    var cap = 'font-size:11px;font-weight:600;color:' + INK2 + ';text-transform:uppercase;letter-spacing:.06em;';
    var cell = 'padding:6px 10px;font-size:13px;color:' + INK + ';border-top:1px solid ' + LINE + ';';
    var h = '<div style="margin-top:32px;padding:16px;background:#f7f7f9;border-radius:12px;">';
    h += '<div style="font-size:15px;font-weight:600;color:' + INK + ';margin-bottom:14px;">How to read this card</div>';

    // Feelings: the 0–6 scale is really strength × duration, so show it as a grid.
    h += '<div style="' + cap + 'margin-bottom:6px;">Feelings · highest that day</div>';
    h += '<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:6px;">';
    h += '<tr><td style="padding:6px 10px 6px 0;"></td><td style="padding:6px 10px;font-size:12px;color:' + INK2 + ';">Brief</td><td style="padding:6px 10px;font-size:12px;color:' + INK2 + ';">Lasting</td></tr>';
    [['Slight', 1, 4], ['Moderate', 2, 5], ['Intense', 3, 6]].forEach(function (r) {
      h += '<tr><td style="' + cell + 'color:' + INK2 + ';padding-left:0;padding-right:20px;">' + r[0] + '</td><td style="' + cell + '">' + badge(r[1]) + '</td><td style="' + cell + '">' + badge(r[2]) + '</td></tr>';
    });
    h += '</table><div style="font-size:13px;color:' + INK2 + ';margin-bottom:18px;">' + badge(0) + 'Not felt at all</div>';

    // Skills: three plain-language groups, one option per line.
    h += '<div style="' + cap + 'margin-bottom:2px;">Using skills</div>';
    [['Didn’t use', [[0, 'Didn’t think of them'], [1, 'Thought of them, didn’t want to'], [2, 'Thought of them, wanted to']]],
     ['Tried', [[3, 'Couldn’t use them'], [4, 'Used them, didn’t help'], [5, 'Used them, helped']]],
     ['Used without trying', [[6, 'Didn’t help'], [7, 'Helped']]]].forEach(function (g) {
      h += '<div style="font-size:12px;color:' + INK2 + ';margin:10px 0 4px;">' + g[0] + '</div>';
      g[1].forEach(function (x) { h += '<div style="font-size:13px;color:' + INK + ';line-height:1.5;margin:3px 0;">' + badge(x[0]) + esc(x[1]) + '</div>'; });
    });
    h += '<div style="height:18px;"></div>';

    // Goals
    h += '<div style="' + cap + 'margin-bottom:6px;">Goals</div>';
    h += '<div style="font-size:13px;color:' + INK + ';line-height:1.9;">' +
      '<span style="white-space:nowrap;margin-right:12px;">Urge: ' + badge(1) + 'weak to ' + badge(5) + 'strong</span> ' +
      '<span style="white-space:nowrap;">Did it: <b>Y</b> yes, <b>N</b> no</span></div>';
    return h + '</div>';
  }

  /** Plain-text version for email bodies / sharing. */
  function buildText(entries, config, start, end) {
    config = config || {};
    var s = summarize(entries, config, start, end);
    var lines = [];
    lines.push('DBT/ACT Skills Diary Card' + (config.name ? ' — ' + config.name : ''));
    lines.push(prettyRange(start, end) + ' · filled out ' + s.filled.length + ' of ' + s.days.length + ' days');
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
    isFilled: isFilled, summarize: summarize, buildHTML: buildHTML, buildText: buildText, skillByN: skillByN
  };
})();
