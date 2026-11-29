/*
 * Shared diary-card data + report builder.
 * Used by the web app (browser) AND pasted into Google Apps Script (server),
 * so keep this file plain JavaScript with no browser-only APIs.
 */
var DiaryReport = (function () {
  var EMOTIONS = [
    { id: 'anxiety', label: 'Anxiety', emoji: '😟' },
    { id: 'loneliness', label: 'Loneliness', emoji: '🫥' },
    { id: 'sadness', label: 'Sadness', emoji: '😢' },
    { id: 'shame', label: 'Shame', emoji: '😳' },
    { id: 'anger', label: 'Anger', emoji: '😠' },
    { id: 'bored', label: 'Bored', emoji: '😑' },
    { id: 'joy', label: 'Joy', emoji: '😊', positive: true }
  ];

  var SCALE_06 = [
    'Not experienced',
    'Slight & brief',
    'Moderate & brief',
    'Intense & brief',
    'Slight & lasted',
    'Moderate & lasted',
    'Intense & lasted'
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
    { id: 'mind', label: 'Mindfulness', color: '#7c6cf0' },
    { id: 'dt', label: 'Distress Tolerance', color: '#e98a5a' },
    { id: 'ie', label: 'Interpersonal Effectiveness', color: '#3fa7a0' },
    { id: 'er', label: 'Emotion Regulation', color: '#d9649a' },
    { id: 'other', label: 'Other', color: '#6b8bd6' }
  ];

  var SKILLS = [
    { n: 1, m: 'mind', label: 'Valued living as a choice' },
    { n: 2, m: 'mind', label: 'Deep breathing', hint: 'Mindful / diaphragmatic breathing' },
    { n: 3, m: 'mind', label: 'Wise mind', hint: 'Intuition; emotion + reason' },
    { n: 4, m: 'mind', label: 'Observe', hint: 'Just notice' },
    { n: 5, m: 'mind', label: 'Describe', hint: 'Put words on' },
    { n: 6, m: 'mind', label: 'Participate', hint: 'Enter into the experience' },
    { n: 7, m: 'mind', label: 'Nonjudgmental stance', hint: 'Just the facts' },
    { n: 8, m: 'mind', label: 'Cognitive defusion' },
    { n: 9, m: 'mind', label: 'One-mindfully', hint: 'In the moment' },
    { n: 10, m: 'mind', label: 'Effectiveness', hint: 'Focus on what works' },
    { n: 11, m: 'mind', label: 'Urge surfing', hint: 'Ride the wave' },
    { n: 12, m: 'mind', label: 'Mindful eating' },
    { n: 13, m: 'dt', label: 'Distract (ACCEPTS)', hint: 'Activities, Contributing, Comparisons, Emotions, Push away, Thoughts, Sensations' },
    { n: 14, m: 'dt', label: 'Self-soothe', hint: 'Five senses' },
    { n: 15, m: 'dt', label: 'IMPROVE the moment', hint: 'Imagery, Meaning, Prayer, Relaxation, One thing, Vacation, Encourage' },
    { n: 16, m: 'dt', label: 'Pros & cons' },
    { n: 17, m: 'dt', label: 'Radical acceptance', hint: 'Turn the mind, willingness' },
    { n: 18, m: 'dt', label: 'Self-compassion', hint: 'Talk to yourself like someone you love' },
    { n: 19, m: 'ie', label: 'Validation', hint: 'Of self and/or others' },
    { n: 20, m: 'ie', label: 'DEAR MAN', hint: 'Describe, Express, Assert, Reinforce, Mindful, Appear confident, Negotiate' },
    { n: 21, m: 'ie', label: 'GIVE', hint: 'Gentle, Interested, Validate, Easy manner' },
    { n: 22, m: 'ie', label: 'FAST', hint: 'Fair, no Apologies, Stick to values, Truthful' },
    { n: 23, m: 'ie', label: 'Attend to relationships' },
    { n: 24, m: 'er', label: 'PLEASE', hint: 'Physical iLlness, Eat, Avoid drugs, Sleep, Exercise' },
    { n: 25, m: 'er', label: 'Build mastery', hint: 'Do something that makes you feel competent' },
    { n: 26, m: 'er', label: 'Mindful of current emotion' },
    { n: 27, m: 'er', label: 'Build positive experiences', hint: 'Pleasant activities' },
    { n: 28, m: 'er', label: 'Opposite action' },
    { n: 29, m: 'other', label: 'Walking the middle path', hint: 'Acting dialectically' }
  ];

  var DEFAULT_TRACKERS = [
    { id: 't1', label: 'Suicidal thoughts', type: 'scale' },
    { id: 't2', label: 'Urge to self-harm', type: 'scale' },
    { id: 't3', label: 'Self-harmed', type: 'yn' },
    { id: 't4', label: 'Urge to use (alcohol/drugs)', type: 'scale' },
    { id: 't5', label: 'Used (alcohol/drugs)', type: 'yn' }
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
  function addDays(ds, n) {
    var d = parse(ds);
    d.setUTCDate(d.getUTCDate() + n);
    return fmt(d);
  }
  function weekday(ds) { return parse(ds).getUTCDay(); }
  function pretty(ds) {
    var d = parse(ds);
    return DAY_SHORT[d.getUTCDay()] + ' ' + MONTH_SHORT[d.getUTCMonth()] + ' ' + d.getUTCDate();
  }
  function prettyShort(ds) {
    var d = parse(ds);
    return MONTH_SHORT[d.getUTCMonth()] + ' ' + d.getUTCDate();
  }
  function range(start, end) {
    var out = [], cur = start, guard = 0;
    while (cur <= end && guard++ < 62) { out.push(cur); cur = addDays(cur, 1); }
    return out;
  }

  // ---------- report ----------
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function has(v) { return v !== undefined && v !== null && v !== ''; }

  // Cell background for a 0-6 (or 0-7) value. kind: 'neg' | 'pos' | 'skill'
  function cellColor(v, kind, max) {
    if (!has(v)) return '#ffffff';
    var t = Math.max(0, Math.min(1, v / (max || 6)));
    var base = kind === 'pos' ? [76, 175, 125] : kind === 'skill' ? [92, 124, 230] : [232, 93, 117];
    var a = v === 0 ? 0 : 0.12 + t * 0.6;
    var r = Math.round(255 - (255 - base[0]) * a);
    var g = Math.round(255 - (255 - base[1]) * a);
    var b = Math.round(255 - (255 - base[2]) * a);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function fillFrequency(n) {
    if (n >= 7) return 'Daily';
    if (n >= 4) return '4–6x';
    if (n >= 2) return '2–3x';
    if (n === 1) return 'Once';
    return 'Not at all';
  }

  function isFilled(e) {
    if (!e) return false;
    if (e.done) return true;
    var k;
    for (k in (e.emotions || {})) if (has(e.emotions[k])) return true;
    for (k in (e.trackers || {})) if (has(e.trackers[k])) return true;
    return (e.skills && e.skills.length) || has(e.skillsRating) || (e.notes && e.notes.trim());
  }

  /** Compute summary numbers used both in the UI and the email. */
  function summarize(entries, config, start, end) {
    var days = range(start, end);
    var trackers = (config && config.trackers) || DEFAULT_TRACKERS;
    var filled = days.filter(function (d) { return isFilled(entries[d]); });
    var peaks = [];
    EMOTIONS.forEach(function (em) {
      var max = -1, at = null, sum = 0, cnt = 0;
      days.forEach(function (d) {
        var v = entries[d] && entries[d].emotions && entries[d].emotions[em.id];
        if (has(v)) { sum += v; cnt++; if (v > max) { max = v; at = d; } }
      });
      if (cnt) peaks.push({ id: em.id, label: em.label, positive: !!em.positive, max: max, at: at, avg: sum / cnt });
    });
    var skillCounts = {};
    days.forEach(function (d) {
      ((entries[d] && entries[d].skills) || []).forEach(function (n) { skillCounts[n] = (skillCounts[n] || 0) + 1; });
    });
    var topSkills = Object.keys(skillCounts)
      .map(function (n) { return { n: +n, count: skillCounts[n] }; })
      .sort(function (a, b) { return b.count - a.count || a.n - b.n; });
    var flags = [];
    trackers.forEach(function (t) {
      days.forEach(function (d) {
        var v = entries[d] && entries[d].trackers && entries[d].trackers[t.id];
        if (t.type === 'yn' && v === true) flags.push({ label: t.label, day: d, text: 'Yes' });
        if (t.type === 'scale' && has(v) && v >= 4) flags.push({ label: t.label, day: d, text: String(v) });
      });
    });
    return { days: days, filled: filled, freq: fillFrequency(filled.length), peaks: peaks, skillCounts: skillCounts, topSkills: topSkills, flags: flags, trackers: trackers };
  }

  function skillByN(n) {
    for (var i = 0; i < SKILLS.length; i++) if (SKILLS[i].n === n) return SKILLS[i];
    return null;
  }

  /**
   * Build a self-contained, email-safe HTML report (inline styles only).
   * entries: { 'YYYY-MM-DD': entry }, config: settings object.
   */
  function buildHTML(entries, config, start, end) {
    config = config || {};
    var s = summarize(entries, config, start, end);
    var font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
    var th = 'padding:6px 4px;font-size:11px;font-weight:600;color:#5b5670;border-bottom:2px solid #e6e2f3;text-align:center;vertical-align:bottom;';
    var td = 'padding:6px 4px;font-size:13px;text-align:center;border-bottom:1px solid #f0edf8;color:#2b2840;';
    var tdL = 'padding:6px 8px;font-size:13px;text-align:left;border-bottom:1px solid #f0edf8;color:#2b2840;white-space:nowrap;';
    var h2 = 'font-size:15px;color:#2b2840;margin:26px 0 8px;font-weight:700;';
    var name = config.name ? esc(config.name) + '’s ' : '';
    var html = '';

    html += '<div style="' + font + 'max-width:760px;margin:0 auto;color:#2b2840;background:#ffffff;">';
    html += '<div style="background:linear-gradient(135deg,#efeaff,#ffe9f0);border-radius:16px;padding:18px 20px;">';
    html += '<div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#7c6cf0;font-weight:700;">DBT/ACT Skills Diary Card</div>';
    html += '<div style="font-size:22px;font-weight:700;margin-top:4px;">' + name + 'week of ' + esc(prettyShort(start)) + ' – ' + esc(prettyShort(end)) + '</div>';
    html += '<div style="font-size:13px;color:#5b5670;margin-top:6px;">Filled out <b>' + s.filled.length + ' of ' + s.days.length + '</b> days (' + s.freq + ') · Date started: ' + esc(pretty(start)) + '</div>';
    html += '</div>';

    // Highlights
    var hl = [];
    var neg = s.peaks.filter(function (p) { return !p.positive; }).sort(function (a, b) { return b.max - a.max || b.avg - a.avg; });
    if (neg.length && neg[0].max > 0) hl.push('Strongest feeling: <b>' + esc(neg[0].label) + '</b> (peaked at ' + neg[0].max + ' on ' + esc(pretty(neg[0].at)) + ', avg ' + neg[0].avg.toFixed(1) + ')');
    var joy = s.peaks.filter(function (p) { return p.positive; })[0];
    if (joy) hl.push('Joy averaged <b>' + joy.avg.toFixed(1) + '</b>' + (joy.max > 0 ? ' (high of ' + joy.max + ' on ' + esc(pretty(joy.at)) + ')' : ''));
    if (s.topSkills.length) {
      hl.push('Most-used skills: ' + s.topSkills.slice(0, 3).map(function (t) {
        var sk = skillByN(t.n); return '<b>' + esc(sk ? sk.label : '#' + t.n) + '</b> (' + t.count + 'd)';
      }).join(', '));
    } else if (s.filled.length) {
      hl.push('No skills were logged this week.');
    }
    if (s.flags.length) {
      hl.push('<span style="color:#c2334d;">Worth discussing:</span> ' + s.flags.map(function (f) {
        return esc(f.label) + ' — ' + esc(f.text) + ' (' + esc(DAY_SHORT[weekday(f.day)]) + ')';
      }).join('; '));
    }
    if (hl.length) {
      html += '<div style="margin-top:14px;padding:12px 16px;border:1px solid #ece8f7;border-radius:12px;font-size:13px;line-height:1.6;">';
      html += hl.map(function (x) { return '• ' + x; }).join('<br>');
      html += '</div>';
    }

    // Main table
    html += '<div style="' + h2 + '">Daily ratings</div>';
    html += '<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;">';
    html += '<tr><th style="' + th + 'text-align:left;">Day</th>';
    s.trackers.forEach(function (t) {
      html += '<th style="' + th + 'background:#faf9fd;">' + esc(t.label) + '<br><span style="font-weight:400;color:#9a95ad;">' + (t.type === 'yn' ? 'Y/N' : '0–6') + '</span></th>';
    });
    EMOTIONS.forEach(function (em) {
      html += '<th style="' + th + '">' + esc(em.label) + '<br><span style="font-weight:400;color:#9a95ad;">0–6</span></th>';
    });
    html += '<th style="' + th + '">Used skills<br><span style="font-weight:400;color:#9a95ad;">0–7</span></th></tr>';
    s.days.forEach(function (d) {
      var e = entries[d] || {};
      html += '<tr><td style="' + tdL + '"><b>' + DAY_SHORT[weekday(d)] + '</b> <span style="color:#9a95ad;">' + esc(prettyShort(d)) + '</span></td>';
      s.trackers.forEach(function (t) {
        var v = e.trackers ? e.trackers[t.id] : undefined;
        if (t.type === 'yn') {
          var txt = v === true ? 'Y' : v === false ? 'N' : '–';
          html += '<td style="' + td + 'background:' + (v === true ? '#fbd3da' : '#ffffff') + ';font-weight:' + (v === true ? '700' : '400') + ';">' + txt + '</td>';
        } else {
          html += '<td style="' + td + 'background:' + cellColor(v, 'neg') + ';">' + (has(v) ? v : '–') + '</td>';
        }
      });
      EMOTIONS.forEach(function (em) {
        var v = e.emotions ? e.emotions[em.id] : undefined;
        html += '<td style="' + td + 'background:' + cellColor(v, em.positive ? 'pos' : 'neg') + ';">' + (has(v) ? v : '–') + '</td>';
      });
      var r = e.skillsRating;
      html += '<td style="' + td + 'background:' + cellColor(r, 'skill', 7) + ';">' + (has(r) ? r : '–') + '</td></tr>';
    });
    html += '</table>';

    // Skills grid
    html += '<div style="' + h2 + '">Skills practiced</div>';
    if (!s.topSkills.length) {
      html += '<div style="font-size:13px;color:#9a95ad;">No skills logged.</div>';
    } else {
      html += '<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;">';
      html += '<tr><th style="' + th + 'text-align:left;">Skill</th>';
      s.days.forEach(function (d) { html += '<th style="' + th + '">' + DAY_SHORT[weekday(d)] + '</th>'; });
      html += '<th style="' + th + '">Total</th></tr>';
      MODULES.forEach(function (mod) {
        var used = SKILLS.filter(function (sk) { return sk.m === mod.id && s.skillCounts[sk.n]; });
        if (!used.length) return;
        html += '<tr><td colspan="' + (s.days.length + 2) + '" style="padding:10px 8px 4px;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:' + mod.color + ';">' + esc(mod.label) + '</td></tr>';
        used.forEach(function (sk) {
          html += '<tr><td style="' + tdL + '">' + sk.n + '. ' + esc(sk.label) + '</td>';
          s.days.forEach(function (d) {
            var on = entries[d] && entries[d].skills && entries[d].skills.indexOf(sk.n) >= 0;
            html += '<td style="' + td + '">' + (on ? '<span style="color:' + mod.color + ';font-weight:700;">●</span>' : '<span style="color:#e3dff0;">·</span>') + '</td>';
          });
          html += '<td style="' + td + 'font-weight:700;">' + s.skillCounts[sk.n] + '</td></tr>';
        });
      });
      html += '</table>';
    }

    // Notes
    var notes = s.days.filter(function (d) { return entries[d] && entries[d].notes && entries[d].notes.trim(); });
    if (notes.length) {
      html += '<div style="' + h2 + '">Notes</div>';
      notes.forEach(function (d) {
        html += '<div style="margin:0 0 10px;padding:10px 14px;background:#faf9fd;border-radius:10px;font-size:13px;line-height:1.5;">';
        html += '<div style="font-size:11px;font-weight:700;color:#7c6cf0;margin-bottom:3px;">' + esc(pretty(d)) + '</div>';
        html += esc(entries[d].notes.trim()).replace(/\n/g, '<br>') + '</div>';
      });
    }

    // Legend
    html += '<div style="margin-top:26px;padding-top:12px;border-top:1px solid #ece8f7;font-size:11px;color:#9a95ad;line-height:1.6;">';
    html += '<b>0–6 scale (highest for the day):</b> ' + SCALE_06.map(function (x, i) { return i + ' = ' + esc(x); }).join(' · ') + '<br>';
    html += '<b>Used skills 0–7:</b> ' + SCALE_07.map(function (x, i) { return i + ' = ' + esc(x); }).join(' · ');
    html += '</div></div>';
    return html;
  }

  /** Plain-text version for email bodies / sharing. */
  function buildText(entries, config, start, end) {
    config = config || {};
    var s = summarize(entries, config, start, end);
    var lines = [];
    lines.push('DBT/ACT Skills Diary Card' + (config.name ? ' — ' + config.name : ''));
    lines.push(pretty(start) + ' to ' + pretty(end) + ' · filled out ' + s.filled.length + '/' + s.days.length + ' days (' + s.freq + ')');
    lines.push('');
    s.days.forEach(function (d) {
      var e = entries[d];
      lines.push('■ ' + pretty(d) + (isFilled(e) ? '' : ' — not filled out'));
      if (!isFilled(e)) return;
      var parts = [];
      s.trackers.forEach(function (t) {
        var v = e.trackers ? e.trackers[t.id] : undefined;
        if (t.type === 'yn' && (v === true || v === false)) parts.push(t.label + ': ' + (v ? 'Y' : 'N'));
        if (t.type === 'scale' && has(v)) parts.push(t.label + ': ' + v);
      });
      if (parts.length) lines.push('  ' + parts.join(' · '));
      var em = EMOTIONS.filter(function (x) { return e.emotions && has(e.emotions[x.id]); })
        .map(function (x) { return x.label + ' ' + e.emotions[x.id]; });
      if (em.length) lines.push('  Feelings: ' + em.join(', '));
      if (e.skills && e.skills.length) lines.push('  Skills: ' + e.skills.map(function (n) { var sk = skillByN(n); return sk ? sk.label : n; }).join(', '));
      if (has(e.skillsRating)) lines.push('  Used skills: ' + e.skillsRating + ' (' + SCALE_07[e.skillsRating] + ')');
      if (e.notes && e.notes.trim()) lines.push('  Notes: ' + e.notes.trim().replace(/\n/g, ' / '));
    });
    return lines.join('\n');
  }

  return {
    EMOTIONS: EMOTIONS, SCALE_06: SCALE_06, SCALE_07: SCALE_07, MODULES: MODULES, SKILLS: SKILLS,
    DEFAULT_TRACKERS: DEFAULT_TRACKERS, DAY_SHORT: DAY_SHORT,
    parse: parse, fmt: fmt, addDays: addDays, weekday: weekday, pretty: pretty, prettyShort: prettyShort, range: range,
    isFilled: isFilled, summarize: summarize, buildHTML: buildHTML, buildText: buildText, skillByN: skillByN
  };
})();
