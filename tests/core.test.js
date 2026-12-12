'use strict';
/* Plan, storage, log, i18n and rules tests. Run: node tests/run.js */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const P = require('../js/core/plan.js');
const S = require('../js/core/store.js');
const L = require('../js/core/log.js');
const I = require('../js/core/i18n.js');
const R = require('../js/core/rules.js');
const E = require('../js/core/engine.js');
const D = require('../js/data/lexicon.js');

// ------------------------------------------------------------------ plan
assert.strictEqual(P.groupFor(D, 'ط', 'ت'), 'طت');
assert.strictEqual(P.groupFor(D, 'م', 'ل'), null);

let plan = P.buildPlan(D, [{ key: 'ط>ت', count: 2 }, { key: 'ص>س', count: 1 }], {});
assert.strictEqual(plan.length, 2);
assert.strictEqual(plan[0].group, 'طت');
assert.ok(plan[0].weight > plan[1].weight);

// a group the child already does well on drops below a weaker group
plan = P.buildPlan(D, [{ key: 'ط>ت', count: 2 }, { key: 'ص>س', count: 1 }], { 'طت': { ok: 9, n: 10 }, 'صس': { ok: 2, n: 10 } });
assert.strictEqual(plan[0].group, 'صس');

const acc = {};
P.recordQuiz(acc, 'طت', true);
P.recordQuiz(acc, 'طت', false);
assert.deepStrictEqual(acc['طت'], { ok: 1, n: 2 });

assert.strictEqual(P.pilot([{ words: 10, errorWords: 4 }]), null);
assert.deepStrictEqual(P.pilot([{ words: 10, errorWords: 4 }, { words: 10, errorWords: 1 }]), { n: 2, before: 40, after: 10 });

const trend = P.trend([{ words: 10, errorWords: 5, ts: 1 }, { words: 20, errorWords: 5, ts: 2 }]);
assert.strictEqual(trend.length, 2);
assert.strictEqual(trend[0].rate, 0.5);
assert.strictEqual(trend[1].rate, 0.25);

const conf = P.topConfusions([
  { patterns: [{ key: 'ط>ت', count: 2 }, { key: 'ص>س', count: 1 }] },
  { patterns: [{ key: 'ط>ت', count: 3 }] }
], 5);
assert.strictEqual(conf[0].key, 'ط>ت');
assert.strictEqual(conf[0].count, 5);

// ------------------------------------------------------------------ store
function memStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: k => { m.delete(k); },
    key: i => Array.from(m.keys())[i] || null,
    get length() { return m.size; }
  };
}
const mem = memStorage();
const store = S.create(mem);
assert.deepStrictEqual(store.read('missing', { a: 1 }), { a: 1 });
assert.strictEqual(store.write('x', { b: 2 }), true);
assert.deepStrictEqual(store.read('x'), { b: 2 });
assert.ok(mem.getItem('qaraa.v2.x'), 'data must be namespaced');
assert.deepStrictEqual(store.keys().sort(), ['x']);
assert.ok(store.usage().chars > 0);
store.write('y', [1, 2, 3]);
store.wipe();
assert.deepStrictEqual(store.keys(), []);

// a broken value never throws
mem.setItem('qaraa.v2.broken', '{not json');
assert.deepStrictEqual(store.read('broken', 'fallback'), 'fallback');

// ------------------------------------------------------------------ log
const log = L.create(S.create(memStorage()));
log.append('app_open', { v: '2.0.0' });
log.append('analyze', { words: 9, errorWords: 2 });
log.append('exercise_answer', { group: 'طت', ok: true });
assert.strictEqual(log.count(), 3);
assert.strictEqual(log.list('all').length, 3);
assert.strictEqual(log.list('analyze').length, 1);
const csv = log.toCsv();
assert.ok(csv.startsWith('time,type,data\n'));
assert.ok(csv.includes('analyze'));
const json = JSON.parse(log.toJson());
assert.strictEqual(json.format, 'qaraa-log-1');
assert.strictEqual(json.rows.length, 3);
log.clear();
assert.strictEqual(log.count(), 0);

// ------------------------------------------------------------------ i18n
const arKeys = Object.keys(I.DICT.ar).sort();
const enKeys = Object.keys(I.DICT.en).sort();
assert.deepStrictEqual(arKeys, enKeys, 'Arabic and English dictionaries must have the same keys');
assert.strictEqual(I.DICT.ar.dir, 'rtl');
assert.strictEqual(I.DICT.en.dir, 'ltr');
assert.strictEqual(I.t('ar', 'appTitle'), 'قراءة');
assert.strictEqual(I.t('en', 'tabRead'), '1. Reading');
assert.strictEqual(I.t('ar', 'noSuchKey'), 'noSuchKey');

// every data-i18n key used in index.html exists
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const used = new Set();
html.replace(/data-i18n(?:-ph|-title)?="([^"]+)"/g, (_, k) => { used.add(k); return _; });
// the settings language options are plain text on purpose
Array.from(used).forEach(k => assert.ok(I.DICT.ar[k] != null, 'index.html uses missing key: ' + k));

// every t('...') key used by the UI controller exists
const appJs = fs.readFileSync(path.join(root, 'js/ui/app.js'), 'utf8');
const tKeys = new Set();
appJs.replace(/\bt\('([a-zA-Z0-9_]+)'\)/g, (_, k) => { tKeys.add(k); return _; });
Array.from(tKeys).forEach(k => assert.ok(I.DICT.ar[k] != null, 'app.js uses missing key: ' + k));
assert.ok(tKeys.size > 50, 'expected the UI to use many keys, saw ' + tKeys.size);

// ------------------------------------------------------------------ rules
const snap = R.snapshot(E, D, { status: 'reviewed', reviewed_by: 'S1', date: '2026-12-12' });
assert.strictEqual(snap.format, 'qaraa-rules-1');
assert.deepStrictEqual(R.validate(snap), []);
assert.ok(R.validate({}).length > 0);
assert.ok(R.validate({ format: 'qaraa-rules-1' }).length > 0);

// round trip: edit one passage, import, engine sees it
const edited = JSON.parse(JSON.stringify(snap));
edited.passages.push({ id: 'px', level: 1, text: 'نص تجريبي قصير' });
const res = R.apply(E, D, edited);
assert.strictEqual(res.ok, true);
assert.strictEqual(D.PASSAGES[D.PASSAGES.length - 1].id, 'px');
assert.ok(D.PASSAGES.length >= 12);
// and the engine can analyse the new passage
const rr = E.analyze('نص تجريبي قصير', 'نص تجريبي قصير', {});
assert.strictEqual(rr.errorWords, 0);

// a bad file changes nothing
const before = D.PASSAGES.length;
assert.strictEqual(R.apply(E, D, { format: 'qaraa-rules-1', dialects: {}, pairs: {}, passages: [] }).ok, false);
assert.strictEqual(D.PASSAGES.length, before);

console.log('plan/storage/log/i18n/rules: ok');
