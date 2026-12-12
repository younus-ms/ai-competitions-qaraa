'use strict';
/* Engine tests. Run: node tests/run.js */
const assert = require('node:assert');
const E = require('../js/core/engine.js');
const D = require('../js/data/lexicon.js');

// normalize / tokens
assert.strictEqual(E.normalize('  ذَهَبَ   الوَلَدُ '), 'ذهب الولد');
assert.deepStrictEqual(E.tokens('ذهب، الولد.'), ['ذهب', 'الولد']);
assert.deepStrictEqual(E.tokens('   '), []);

// identical reading: no errors, score 0, low
const p = D.PASSAGES.find(x => x.id === 'p1');
let r = E.analyze(p.text, p.text, { dialect: 'none' });
assert.strictEqual(r.words, p.text.split(/\s+/).length);
assert.strictEqual(r.errorWords, 0);
assert.strictEqual(r.risk.score, 0);
assert.strictEqual(r.risk.level, 'low');
assert.strictEqual(r.wordLog.every(w => w.status === 'ok'), true);

// empty input returns null
assert.strictEqual(E.analyze(p.text, '', {}), null);
assert.strictEqual(E.analyze('', 'x', {}), null);

// demo A: repeated phonological errors (س -> ت etc.)
const demoA = D.DEMOS[0];
const pa = D.PASSAGES.find(x => x.id === demoA.passage);
r = E.analyze(pa.text, demoA.read, { dialect: 'none' });
assert.ok(r.errorWords >= 3, 'demo A should have several error words, got ' + r.errorWords);
assert.ok(r.counts.phonological > 0, 'demo A should contain phonological errors');
assert.ok(r.patterns.length > 0, 'demo A should produce repeated patterns');
assert.ok(r.risk.score > 0 && r.risk.score <= 100);
assert.ok(['moderate', 'elevated'].includes(r.risk.level), 'demo A level was ' + r.risk.level);

// demo B: Egyptian pronunciation only. With the Egyptian dialect chosen, nothing counts as an error.
const demoB = D.DEMOS[1];
const pb = D.PASSAGES.find(x => x.id === demoB.passage);
const rb = E.analyze(pb.text, demoB.read, { dialect: 'egypt' });
assert.strictEqual(rb.errorWords, 0, 'dialect-only reading must score zero, got ' + rb.errorWords);
assert.ok(rb.dialectNotes.length > 0, 'dialect notes should explain the differences');
const rbNone = E.analyze(pb.text, demoB.read, { dialect: 'none' });
assert.ok(rbNone.errorWords > 0, 'the same reading without the dialect should show errors');

// skipped word and added word
r = E.analyze('ذهب الولد إلى المدرسة', 'ذهب الولد المدرسة', {});
assert.strictEqual(r.counts.word_omission, 1);
r = E.analyze('ذهب الولد', 'ذهب الولد ثم', {});
assert.strictEqual(r.counts.word_addition, 1);

// letter omission and order
r = E.analyze('كتاب', 'كتب', {});
assert.ok((r.counts.letter_omission || 0) >= 1);
r = E.analyze('كلب', 'كبل', {});
assert.strictEqual(r.counts.order, 1);

// spelling variant (ta marbuta vs ha) is shown but not counted in the indicator
r = E.analyze('حديقة كبيرة', 'حديقه كبيره', {});
assert.strictEqual(r.errorWords, 0);
assert.strictEqual(r.orthoNotes.length, 2);
assert.strictEqual(r.wordLog[0].status, 'ortho');
assert.strictEqual(r.risk.score, 0);

// word-level fluency
r = E.analyze('واحد اثنان ثلاثة أربعة', 'واحد اثنان ثلاثة أربعة', { seconds: 60 });
assert.strictEqual(r.wpm, 4);

// tap mode
const tap = E.tapAnalysis('ذهب الولد إلى المدرسة مع صديقه', [0, 3]);
assert.strictEqual(tap.mode, 'tap');
assert.strictEqual(tap.words, 6);
assert.strictEqual(tap.errorWords, 2);
assert.strictEqual(tap.risk.score, 33);
assert.strictEqual(tap.risk.level, 'moderate');
assert.strictEqual(tap.wordLog[0].types[0], 'stumble');
assert.strictEqual(tap.risk.reasons[0].code, 'tapRate');
assert.strictEqual(E.tapAnalysis('', []), null);

// risk reasons always add up to the score
r = E.analyze(pa.text, demoA.read, { dialect: 'none' });
const sum = r.risk.reasons.reduce((a, x) => a + x.points, 0);
assert.strictEqual(sum, r.risk.score);

// export row shape (dataset for specialist labelling)
const row = E.exportRow({
  ts: 1, dialect: 'egypt', text: 'ذهب الولد', reading: 'ذهب الود',
  wordLog: [{ target: 'ذهب', read: 'ذهب', status: 'ok', types: [] }, { target: 'الولد', read: 'الود', status: 'error', types: ['letter_omission'] }],
  risk: { method: 'rules-v1' }
}, { child: 'L1', annotator: 'R1', consent: true });
assert.strictEqual(row.meta.child, 'L1');
assert.strictEqual(row.meta.annotator, 'R1');
assert.strictEqual(row.meta.consent, true);
assert.strictEqual(row.messages.length, 3);
const labelled = JSON.parse(row.messages[2].content);
assert.strictEqual(labelled.words[1].label, 'letter_omission');

// every error type the engine can emit has an entry in the label list used by tests/docs
const KNOWN = ['phonological', 'visual', 'order', 'orthographic', 'letter_omission', 'letter_addition', 'word_omission', 'word_addition', 'morphological', 'other', 'stumble'];
Object.keys(r.counts).forEach(k => assert.ok(KNOWN.includes(k), 'unknown error type: ' + k));

console.log('engine: ok');
