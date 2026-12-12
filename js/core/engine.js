/* Qara'a (قراءة) analysis engine.

   Compares the target passage with what the child actually read, word by word and letter by
   letter, and labels each difference. Pure functions, no network, no DOM.

   Labels: ok | dialect (normal in the child's dialect, not counted) | phonological |
   visual | order (letter transposition) | orthographic | letter_omission | letter_addition |
   word_omission | word_addition | morphological | other.

   Screening support only. Not a diagnosis. The score is a transparent rule-based estimate
   whose thresholds are printed in the report; it has not been validated on real children.

   Loaded as a classic script (window.QE) and as a CommonJS module (for tests). */
(function (root) {
  'use strict';

  var STRIP = /[\u064B-\u065F\u0670\u0640]/g;           // tashkeel, dagger alef, tatweel
  var PUNCT = /[\u060C\u061B\u061F.,!?:;"'()\u00AB\u00BB\-]/g;

  function normalize(s) {
    return String(s == null ? '' : s)
      .replace(STRIP, '')
      .replace(PUNCT, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function tokens(s) { var n = normalize(s); return n ? n.split(' ') : []; }

  // Letters that sound close (same or neighbouring articulation point).
  var PHON = ['طت', 'صس', 'ضد', 'ظذز', 'قك', 'ثسذ', 'حه', 'عء', 'بتثني'];
  // Letters that look alike in Arabic script.
  var VISUAL = ['بتثني', 'جحخ', 'در', 'رز', 'سش', 'صض', 'طظ', 'عغ', 'فق', 'ذد'];
  // Spelling variants of the same sound (hamza seats, ta marbuta, alef maqsura).
  var ORTH = ['اأإآ', 'ةه', 'ىي', 'ءأؤئ'];

  var PREFIX = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ف', 'ب', 'ل', 'ك', 'س'];
  var SUFFIX = ['ون', 'ين', 'ات', 'وا', 'ها', 'هم', 'نا', 'ان', 'ة', 'ه', 'ي', 'ك'];

  function inGroup(groups, a, b) {
    for (var i = 0; i < groups.length; i++) {
      if (groups[i].indexOf(a) >= 0 && groups[i].indexOf(b) >= 0) return true;
    }
    return false;
  }

  // Illustrative dialect maps: target letter -> letters a speaker of that dialect commonly
  // uses instead. A substitution is only excused when it is consistent across the reading
  // (see the consistency test in analyze()). Needs a linguist's review.
  var DIALECTS = {
    none: {},
    egypt: { 'ق': ['ء', 'أ'], 'ث': ['ت', 'س'], 'ذ': ['د', 'ز'], 'ظ': ['ز', 'ض'] },
    gulf: { 'ج': ['ي'], 'ض': ['ظ'], 'ظ': ['ض'], 'ق': ['ج'] }
  };

  // Levenshtein alignment of two words, returning the operations in reading order.
  function charOps(a, b) {
    var m = a.length, n = b.length, i, j, dp = [];
    for (i = 0; i <= m; i++) { dp[i] = []; for (j = 0; j <= n; j++) dp[i][j] = (i === 0) ? j : (j === 0 ? i : 0); }
    for (i = 1; i <= m; i++) {
      for (j = 1; j <= n; j++) {
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
      }
    }
    var ops = []; i = m; j = n;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
        ops.push(a[i - 1] === b[j - 1] ? { t: 'match', a: a[i - 1], b: b[j - 1] } : { t: 'sub', a: a[i - 1], b: b[j - 1] });
        i--; j--;
      } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
        ops.push({ t: 'del', a: a[i - 1], b: '' }); i--;
      } else {
        ops.push({ t: 'ins', a: '', b: b[j - 1] }); j--;
      }
    }
    return ops.reverse();
  }

  function editDistance(a, b) {
    var ops = charOps(a, b), d = 0;
    for (var i = 0; i < ops.length; i++) if (ops[i].t !== 'match') d++;
    return d;
  }

  // Word alignment. Equal words cost 0; similar words cost their normalised letter distance;
  // unrelated words cost 2 (so a skipped word plus an added word is never cheaper than one match).
  function alignWords(T, R) {
    var m = T.length, n = R.length, i, j, dp = [], bt = [];
    for (i = 0; i <= m; i++) { dp[i] = []; bt[i] = []; }
    dp[0][0] = 0;
    for (i = 1; i <= m; i++) { dp[i][0] = i; bt[i][0] = 'del'; }
    for (j = 1; j <= n; j++) { dp[0][j] = j; bt[0][j] = 'ins'; }
    for (i = 1; i <= m; i++) {
      for (j = 1; j <= n; j++) {
        var a = T[i - 1], b = R[j - 1], c;
        if (a === b) c = 0;
        else {
          var d = editDistance(a, b) / Math.max(a.length, b.length);
          c = d <= 0.6 ? d : 2;
        }
        var best = dp[i - 1][j - 1] + c, mv = c === 0 ? 'match' : 'sub';
        if (dp[i - 1][j] + 1 < best) { best = dp[i - 1][j] + 1; mv = 'del'; }
        if (dp[i][j - 1] + 1 < best) { best = dp[i][j - 1] + 1; mv = 'ins'; }
        dp[i][j] = best; bt[i][j] = mv;
      }
    }
    var out = []; i = m; j = n;
    while (i > 0 || j > 0) {
      var mv2 = bt[i][j];
      if (mv2 === 'match' || mv2 === 'sub') { out.push({ t: mv2, target: T[i - 1], read: R[j - 1] }); i--; j--; }
      else if (mv2 === 'del') { out.push({ t: 'del', target: T[i - 1], read: '' }); i--; }
      else { out.push({ t: 'ins', target: '', read: R[j - 1] }); j--; }
    }
    return out.reverse();
  }

  // Drop a prefix and a suffix so "والبيت" -> "بيت"; a difference that disappears is a
  // morphology difference (the child dropped a prefix), not a letter confusion.
  function stripAffix(w) {
    var core = w, k;
    for (k = 0; k < PREFIX.length; k++) {
      if (core.length - PREFIX[k].length >= 2 && core.indexOf(PREFIX[k]) === 0) { core = core.slice(PREFIX[k].length); break; }
    }
    for (k = 0; k < SUFFIX.length; k++) {
      var s = SUFFIX[k];
      if (core.length - s.length >= 2 && core.slice(-s.length) === s) { core = core.slice(0, -s.length); break; }
    }
    return core;
  }

  function classifyChar(a, b) {
    if (inGroup(ORTH, a, b)) return 'orthographic';
    if (inGroup(PHON, a, b)) return 'phonological';
    if (inGroup(VISUAL, a, b)) return 'visual';
    return 'other';
  }

  function scoreToLevel(score) { return score < 25 ? 'low' : score < 50 ? 'moderate' : 'elevated'; }

  /* analyze(targetText, readText, {dialect:'none'|'egypt'|'gulf', seconds:Number})
     Returns null when there is nothing to compare. */
  function analyze(targetText, readText, opts) {
    opts = opts || {};
    var dialect = DIALECTS[opts.dialect] ? opts.dialect : 'none';
    var rules = DIALECTS[dialect];
    var T = tokens(targetText), R = tokens(readText);
    if (!T.length || !R.length) return null;
    var al = alignWords(T, R);

    // Pass 1: how often does the child use a dialect form of a letter, and how often is that
    // letter present at all? Consistent use (>= 80% of its occurrences, at least twice) is
    // treated as dialect, not as an error.
    var occ = {}, dia = {};
    al.forEach(function (w) {
      if (w.t !== 'match' && w.t !== 'sub') return;
      var ops = charOps(w.target, w.read);
      ops.forEach(function (o) {
        var L = o.a;
        if (!L || !rules[L]) return;
        occ[L] = (occ[L] || 0) + 1;
        if (o.t === 'sub' && rules[L].indexOf(o.b) >= 0) dia[L] = (dia[L] || 0) + 1;
      });
    });
    var consistent = {};
    Object.keys(rules).forEach(function (L) {
      if ((dia[L] || 0) >= 2 && dia[L] / occ[L] >= 0.8) consistent[L] = true;
    });

    // Pass 2: classify every aligned word.
    var errors = [], dialectNotes = [], orthoNotes = [], wordLog = [], errWords = 0, letterCount = 0;
    al.forEach(function (w) {
      if (w.t === 'match') {
        wordLog.push({ target: w.target, read: w.read, status: 'ok', types: [], detail: [] });
        return;
      }
      if (w.t === 'del') {
        errors.push({ type: 'word_omission', target: w.target, read: '' });
        errWords++;
        wordLog.push({ target: w.target, read: '', status: 'error', types: ['word_omission'], detail: [] });
        return;
      }
      if (w.t === 'ins') {
        errors.push({ type: 'word_addition', target: '', read: w.read });
        errWords++;
        wordLog.push({ target: '', read: w.read, status: 'error', types: ['word_addition'], detail: [] });
        return;
      }

      var ops = charOps(w.target, w.read);
      var recs = [], detail = [], onlyDia = [];
      var diffIdx = [];
      ops.forEach(function (o, k) { if (o.t !== 'match') diffIdx.push(k); });
      var handled = {};

      // Transposition: two adjacent substitutions that swap the same two letters (بب -> بب reversed).
      for (var q = 0; q + 1 < diffIdx.length; q++) {
        var o1 = ops[diffIdx[q]], o2 = ops[diffIdx[q + 1]];
        if (diffIdx[q + 1] === diffIdx[q] + 1 && o1.t === 'sub' && o2.t === 'sub' &&
            o1.a === o2.b && o1.b === o2.a) {
          recs.push({ type: 'order', target: w.target, read: w.read, key: o1.a + o2.a });
          detail.push({ t: 'order', a: o1.a + o2.a, b: o2.b + o1.b });
          handled[diffIdx[q]] = handled[diffIdx[q + 1]] = true;
        }
      }

      // A word whose only differences are spelling variants of the same sound is an orthographic
      // note, even when the difference happens to sit in a suffix (ة / ه).
      var orthoOnly = diffIdx.length > 0 && diffIdx.every(function (k) {
        var o = ops[k];
        return o.t === 'sub' && classifyChar(o.a, o.b) === 'orthographic';
      });
      if (stripAffix(w.target) === stripAffix(w.read) && w.target !== w.read && !orthoOnly) {
        recs.push({ type: 'morphological', target: w.target, read: w.read });
        detail.push({ t: 'affix', a: w.target, b: w.read });
      } else {
        diffIdx.forEach(function (k) {
          if (handled[k]) return;
          var o = ops[k];
          if (o.t === 'sub') {
            if (consistent[o.a] && rules[o.a].indexOf(o.b) >= 0) { onlyDia.push(o.a + '>' + o.b); return; }
            var ty = classifyChar(o.a, o.b);
            recs.push({ type: ty, target: w.target, read: w.read, key: o.a + '>' + o.b });
            detail.push({ t: 'sub', a: o.a, b: o.b, type: ty });
          } else if (o.t === 'del') {
            recs.push({ type: 'letter_omission', target: w.target, read: w.read, key: o.a });
            detail.push({ t: 'del', a: o.a });
          } else {
            recs.push({ type: 'letter_addition', target: w.target, read: w.read, key: o.b });
            detail.push({ t: 'ins', b: o.b });
          }
        });
      }

      onlyDia.forEach(function (k) { dialectNotes.push({ target: w.target, read: w.read, key: k }); });

      var onlyOrtho = recs.length > 0 && recs.every(function (r) { return r.type === 'orthographic'; });
      if (recs.length && !onlyOrtho) {
        errWords++;
        Array.prototype.push.apply(errors, recs);
        wordLog.push({ target: w.target, read: w.read, status: 'error', types: recs.map(function (r) { return r.type; }), detail: detail });
      } else if (onlyOrtho) {
        // A spelling variant of the same sound (ة/ه, ى/ي, hamza seat) is shown but not counted
        // in the risk rate: it is a spelling note, not a reading-aloud error.
        orthoNotes.push({ target: w.target, read: w.read });
        wordLog.push({ target: w.target, read: w.read, status: 'ortho', types: ['orthographic'], detail: detail });
      } else {
        wordLog.push({ target: w.target, read: w.read, status: onlyDia.length ? 'dialect' : 'ok', types: [], detail: detail });
      }
    });

    // Counters and the repeated-pattern table.
    var counts = {};
    errors.forEach(function (e) { counts[e.type] = (counts[e.type] || 0) + 1; });
    var pat = {};
    errors.forEach(function (e) {
      if (e.key && (e.type === 'phonological' || e.type === 'visual' || e.type === 'order' || e.type === 'orthographic')) {
        pat[e.key] = (pat[e.key] || 0) + 1;
      }
    });
    var patterns = Object.keys(pat).map(function (k) { return { key: k, count: pat[k] }; })
      .sort(function (a, b) { return b.count - a.count; });

    wordLog.forEach(function (w) { letterCount += (w.target || w.read || '').length; });

    var rate = T.length ? errWords / T.length : 0;
    var repeated = patterns.filter(function (p) { return p.count >= 2; });
    var pvShare = errors.length
      ? ((counts.phonological || 0) + (counts.visual || 0) + (counts.order || 0)) / errors.length
      : 0;
    var omRate = T.length ? (counts.word_omission || 0) / T.length : 0;

    // Published, transparent scoring. Four components, capped, summing to 100.
    var c1 = Math.min(40, rate * 200);            // share of words read with an error
    var c2 = Math.min(30, repeated.length * 10);  // how many confusions repeat
    var c3 = pvShare * 20;                        // share that is letter-level, not word-level
    var c4 = Math.min(10, omRate * 50);           // skipped words
    var score = Math.round(c1 + c2 + c3 + c4);
    var reasons = [
      { code: 'rate', value: Math.round(rate * 100), points: Math.round(c1), cap: 40 },
      { code: 'repeated', value: repeated.length, keys: repeated.map(function (p) { return p.key; }), points: Math.round(c2), cap: 30 },
      { code: 'pvshare', value: Math.round(pvShare * 100), points: Math.round(c3), cap: 20 },
      { code: 'omission', value: counts.word_omission || 0, points: Math.round(c4), cap: 10 }
    ];

    var wpm = null;
    if (opts.seconds && opts.seconds > 3) wpm = Math.round((T.length / opts.seconds) * 60);

    return {
      mode: 'typed',
      dialect: dialect,
      words: T.length,
      letters: letterCount,
      errorWords: errWords,
      errorRate: rate,
      errors: errors,
      counts: counts,
      patterns: patterns,
      dialectNotes: dialectNotes,
      orthoNotes: orthoNotes,
      wordLog: wordLog,
      wpm: wpm,
      seconds: opts.seconds || 0,
      risk: { score: score, level: scoreToLevel(score), reasons: reasons, method: 'rules-v1' }
    };
  }

  /* tapAnalysis(targetText, tappedIndexes)
     The "no typing" mode: a parent or teacher taps the words the child stumbled on while
     reading aloud. No letter-level classification is possible, so the score is simply the
     share of marked words and the report says so. */
  function tapAnalysis(targetText, tappedIndexes) {
    var T = tokens(targetText);
    if (!T.length) return null;
    var marked = {};
    (tappedIndexes || []).forEach(function (i) { if (i >= 0 && i < T.length) marked[i] = true; });
    var wordLog = [], errors = [], errWords = 0;
    T.forEach(function (w, i) {
      if (marked[i]) {
        errWords++;
        errors.push({ type: 'stumble', target: w, read: '' });
        wordLog.push({ target: w, read: '', status: 'error', types: ['stumble'], detail: [] });
      } else {
        wordLog.push({ target: w, read: w, status: 'ok', types: [], detail: [] });
      }
    });
    var rate = errWords / T.length;
    var score = Math.round(rate * 100);
    return {
      mode: 'tap',
      dialect: 'none',
      words: T.length,
      letters: 0,
      errorWords: errWords,
      errorRate: rate,
      errors: errors,
      counts: { stumble: errWords },
      patterns: [],
      dialectNotes: [],
      orthoNotes: [],
      wordLog: wordLog,
      wpm: null,
      seconds: 0,
      risk: {
        score: score,
        level: scoreToLevel(score),
        method: 'tap-v1',
        reasons: [{ code: 'tapRate', value: Math.round(rate * 100), points: score, cap: 100 }]
      }
    };
  }

  /* One anonymised row for a specialist-labelled dataset (JSONL, see training/DATA_FORMAT.md).
     No names: the caller passes the anonymous learner code and the reviewer code. */
  function exportRow(session, meta) {
    meta = meta || {};
    return {
      meta: {
        source: 'qaraa-app', child: meta.child || '', annotator: meta.annotator || '',
        consent: !!meta.consent, dialect: session.dialect || 'none', ts: session.ts || Date.now(),
        engine: (session.risk && session.risk.method) || 'rules-v1'
      },
      messages: [
        { role: 'system', content: 'Label each target word: ok | dialect | phonological | visual | order | omission | other' },
        { role: 'user', content: session.text || '' },
        {
          role: 'assistant',
          content: JSON.stringify({
            reading: session.reading || '',
            words: (session.wordLog || []).map(function (w) {
              return { target: w.target, read: w.read, label: w.status === 'error' ? (w.types[0] || 'other') : w.status };
            })
          })
        }
      ]
    };
  }

  var QE = {
    normalize: normalize, tokens: tokens, charOps: charOps, alignWords: alignWords,
    analyze: analyze, tapAnalysis: tapAnalysis, exportRow: exportRow,
    scoreToLevel: scoreToLevel,
    DIALECTS: DIALECTS,
    groups: { PHON: PHON, VISUAL: VISUAL, ORTH: ORTH, PREFIX: PREFIX, SUFFIX: SUFFIX }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = QE; else root.QE = QE;
})(typeof window !== 'undefined' ? window : this);
