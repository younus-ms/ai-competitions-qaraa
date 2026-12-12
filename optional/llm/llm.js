/* Optional second opinion from a local language model.

   OFF by default and never part of the main page, so the main app can keep a Content-Security
   Policy with connect-src 'none'. This module only accepts an endpoint on this device
   (localhost / 127.0.0.1 / ::1) and refuses anything else before opening a connection.

   The rule engine stays the source of the score. The model's answer is shown next to the rule
   labels so a teacher can look at the differences; it never changes the score.

   Written for Ollama's /api/generate with format:"json" and temperature 0.
   Not tested against a real model (see README-ar.md in this folder). */
(function (root) {
  'use strict';

  var LABELS = ['ok', 'dialect', 'phonological', 'visual', 'order', 'omission', 'other'];

  function isLocal(url) {
    try {
      var u = new URL(url);
      if (u.protocol !== 'http:') return false;
      return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]';
    } catch (e) { return false; }
  }

  function prompt(passage, reading, dialect) {
    return 'You help a teacher review an Arabic reading attempt by a child. Compare the TARGET words with what the child READ. ' +
      'Child dialect: ' + dialect + '. Letter swaps that are normal in that dialect are "dialect", not errors. ' +
      'Label each target word with exactly one of: ' + LABELS.join(', ') + '. This is screening support, not a diagnosis. ' +
      'Reply with JSON only: {"words":[{"target":"...","read":"...","label":"..."}]}\n' +
      'TARGET: ' + passage + '\nREAD: ' + reading;
  }

  // Models sometimes wrap JSON in a code fence or add a sentence around it.
  function extractJson(txt) {
    var s = String(txt || '').trim();
    var fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fence) s = fence[1].trim();
    if (s.charAt(0) !== '{') {
      var a = s.indexOf('{'), b = s.lastIndexOf('}');
      if (a >= 0 && b > a) s = s.slice(a, b + 1);
    }
    return s;
  }

  function parse(txt) {
    var o;
    try { o = JSON.parse(extractJson(txt)); } catch (e) { return { ok: false, error: 'not JSON' }; }
    if (!o || !Array.isArray(o.words)) return { ok: false, error: 'no words array' };
    var words = o.words.filter(function (w) {
      return w && typeof w.target === 'string' && LABELS.indexOf(w.label) >= 0;
    }).map(function (w) {
      return { target: w.target, read: String(w.read || ''), label: w.label };
    });
    if (!words.length) return { ok: false, error: 'no valid labels' };
    return { ok: true, words: words };
  }

  // The rule engine's word status, as a comparable label.
  function ruleLabel(w) {
    if (w.status === 'ok') return 'ok';
    if (w.status === 'dialect') return 'dialect';
    if (w.status === 'ortho') return 'other';
    return (w.types && w.types[0]) || 'other';
  }

  /* Differences that matter: a real disagreement about whether a word is an error, or two
     different error kinds. "phonological" vs "visual" is worth showing; "ok" vs "dialect" is not. */
  function compare(wordLog, llmWords) {
    var out = [];
    (wordLog || []).forEach(function (w, i) {
      var m = llmWords[i];
      if (!m || m.target !== w.target) return;
      var a = ruleLabel(w), b = m.label;
      var aErr = a !== 'ok' && a !== 'dialect', bErr = b !== 'ok' && b !== 'dialect';
      // Agree when both call the word fine (ok vs dialect is not a disagreement), or when both
      // call it an error of the same kind.
      var agree = aErr === bErr && (!aErr || a === b);
      if (!agree) out.push({ target: w.target, read: w.read, rule: a, llm: b });
    });
    return out;
  }

  function ask(cfg, passage, reading, dialect, fetchImpl) {
    cfg = cfg || {};
    if (!isLocal(cfg.endpoint)) return Promise.resolve({ ok: false, error: 'endpoint must be localhost' });
    var f = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
    if (!f) return Promise.resolve({ ok: false, error: 'no fetch' });
    return f(String(cfg.endpoint).replace(/\/$/, '') + '/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: cfg.model || 'qwen2.5:7b',
        prompt: prompt(passage, reading, dialect || 'none'),
        stream: false,
        format: 'json',
        options: { temperature: 0 }
      })
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      return parse(j && j.response);
    }).catch(function (e) {
      return { ok: false, error: String(e && e.message || e) };
    });
  }

  var Q = { isLocal: isLocal, prompt: prompt, parse: parse, extractJson: extractJson, compare: compare, ask: ask, LABELS: LABELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = Q; else root.QL = Q;
})(typeof window !== 'undefined' ? window : this);
