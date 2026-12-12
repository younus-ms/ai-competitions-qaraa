/* Practice plan, exercise bookkeeping, trend and confusion summaries.
   Pure functions, no DOM. Loaded as a classic script (window.QP) and as CommonJS (tests). */
(function (root) {
  'use strict';

  // Which letter group does a substitution key "ط>ت" belong to?
  function groupFor(D, a, b) {
    var ks = Object.keys(D.PAIRS);
    for (var i = 0; i < ks.length; i++) {
      if (ks[i].indexOf(a) >= 0 && ks[i].indexOf(b) >= 0) return ks[i];
    }
    return null;
  }

  /* buildPlan(lexicon, patterns, accuracy)
     patterns: [{key:'ط>ت', count:2}] from the engine.
     accuracy: {groupKey:{ok:Number,n:Number}} saved per learner.
     Groups the child already does well on are pushed down, groups that keep failing up. */
  function buildPlan(D, patterns, accuracy) {
    accuracy = accuracy || {};
    var items = [], seen = {};
    (patterns || []).forEach(function (p) {
      var ab = String(p.key || '').split('>');
      if (ab.length !== 2) return;
      var g = groupFor(D, ab[0], ab[1]);
      if (!g || seen[g]) return;
      seen[g] = 1;
      var a = accuracy[g];
      var rate = a && a.n ? a.ok / a.n : null;
      var weight = p.count * (rate === null ? 1 : (rate >= 0.85 ? 0.3 : rate < 0.6 ? 1.6 : 1));
      items.push({ group: g, weight: weight, count: p.count, accuracy: rate, pairs: D.PAIRS[g] });
    });
    items.sort(function (x, y) { return y.weight - x.weight; });
    return items;
  }

  // Update the per-learner accuracy table after one exercise answer.
  function recordQuiz(accuracy, group, ok) {
    var a = accuracy[group] || (accuracy[group] = { ok: 0, n: 0 });
    a.n++;
    if (ok) a.ok++;
    return a;
  }

  // First session versus latest session, so a parent can see movement.
  function pilot(sessions) {
    if (!sessions || sessions.length < 2) return null;
    var f = sessions[0], l = sessions[sessions.length - 1];
    return {
      n: sessions.length,
      before: Math.round(100 * f.errorWords / Math.max(1, f.words)),
      after: Math.round(100 * l.errorWords / Math.max(1, l.words))
    };
  }

  // Error rate per session, for the trend chart.
  function trend(sessions) {
    return (sessions || []).map(function (s, i) {
      return { i: i, rate: s.words ? s.errorWords / s.words : 0, ts: s.ts };
    });
  }

  // Sum of letter patterns over every session, most frequent first.
  function topConfusions(sessions, limit) {
    var acc = {}, out = [];
    (sessions || []).forEach(function (s) {
      (s.patterns || []).forEach(function (p) {
        acc[p.key] = (acc[p.key] || 0) + p.count;
      });
    });
    Object.keys(acc).forEach(function (k) { out.push({ key: k, count: acc[k] }); });
    out.sort(function (a, b) { return b.count - a.count; });
    return out.slice(0, limit || 8);
  }

  var P = { groupFor: groupFor, buildPlan: buildPlan, recordQuiz: recordQuiz, pilot: pilot, trend: trend, topConfusions: topConfusions };
  if (typeof module !== 'undefined' && module.exports) module.exports = P; else root.QP = P;
})(typeof window !== 'undefined' ? window : this);
