/* Expert-editable rules file.

   A specialist can export the current dialect maps, letter pairs and passages, edit them in
   any text editor, and import the file back. The file carries a review status, so the app can
   show whether a specialist has signed it off. Import replaces the live rules for this device
   only; nothing is uploaded. */
(function (root) {
  'use strict';

  var FORMAT = 'qaraa-rules-1';

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function snapshot(E, D, meta) {
    meta = meta || {};
    return {
      format: FORMAT,
      status: meta.status || 'unreviewed',
      reviewed_by: meta.reviewed_by || '',
      date: meta.date || '',
      dialects: clone(E.DIALECTS),
      pairs: clone(D.PAIRS),
      passages: clone(D.PASSAGES)
    };
  }

  function validate(o) {
    var errs = [];
    if (!o || typeof o !== 'object') return ['not an object'];
    if (o.format !== FORMAT) errs.push('wrong or missing format');
    if (!o.dialects || typeof o.dialects !== 'object' || !o.dialects.none || typeof o.dialects.none !== 'object') {
      errs.push('dialects.none missing');
    } else {
      Object.keys(o.dialects).forEach(function (d) {
        var m = o.dialects[d];
        if (!m || typeof m !== 'object') { errs.push('dialect ' + d + ' is not an object'); return; }
        Object.keys(m).forEach(function (k) {
          if (k.length !== 1) errs.push('dialect key must be one letter: ' + k);
          if (!Array.isArray(m[k]) || m[k].some(function (x) { return typeof x !== 'string' || x.length !== 1; })) {
            errs.push('dialect ' + d + ' value for ' + k + ' must be a list of single letters');
          }
        });
      });
    }
    if (!o.pairs || typeof o.pairs !== 'object') {
      errs.push('pairs missing');
    } else {
      Object.keys(o.pairs).forEach(function (g) {
        if (!Array.isArray(o.pairs[g]) || !o.pairs[g].length) { errs.push('pair group ' + g + ' is empty'); return; }
        o.pairs[g].forEach(function (p) {
          if (!Array.isArray(p) || p.length !== 2 || p.some(function (w) { return typeof w !== 'string' || !w; })) {
            errs.push('pair group ' + g + ' has a bad entry');
          }
        });
      });
    }
    if (!Array.isArray(o.passages) || !o.passages.length) {
      errs.push('passages missing');
    } else {
      o.passages.forEach(function (p) {
        if (!p || typeof p.id !== 'string' || typeof p.text !== 'string' || !p.text.trim()) errs.push('bad passage');
        if (p && typeof p.level !== 'number') errs.push('passage ' + (p.id || '?') + ' has no numeric level');
      });
    }
    return errs;
  }

  // Replace the live rules in place (the engine and lexicon objects are shared by reference).
  function apply(E, D, o) {
    var errs = validate(o);
    if (errs.length) return { ok: false, errors: errs };

    Object.keys(E.DIALECTS).forEach(function (k) { delete E.DIALECTS[k]; });
    Object.keys(o.dialects).forEach(function (k) { E.DIALECTS[k] = o.dialects[k]; });

    Object.keys(D.PAIRS).forEach(function (k) { delete D.PAIRS[k]; });
    Object.keys(o.pairs).forEach(function (k) { D.PAIRS[k] = o.pairs[k]; });

    D.PASSAGES.length = 0;
    o.passages.forEach(function (p) { D.PASSAGES.push({ id: p.id, level: p.level, text: p.text }); });

    return { ok: true, status: o.status || 'unreviewed', reviewed_by: o.reviewed_by || '', date: o.date || '' };
  }

  var R = { snapshot: snapshot, validate: validate, apply: apply, FORMAT: FORMAT };
  if (typeof module !== 'undefined' && module.exports) module.exports = R; else root.QR = R;
})(typeof window !== 'undefined' ? window : this);
