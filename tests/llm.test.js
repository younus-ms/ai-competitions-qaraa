'use strict';
/* Tests for the optional local-model module. No real model is contacted: fetch is mocked. */
const assert = require('node:assert');
const QL = require('../optional/llm/llm.js');

// only loopback endpoints are accepted
assert.strictEqual(QL.isLocal('http://localhost:11434'), true);
assert.strictEqual(QL.isLocal('http://127.0.0.1:11434/'), true);
assert.strictEqual(QL.isLocal('http://[::1]:11434'), true);
assert.strictEqual(QL.isLocal('https://localhost:11434'), false);
assert.strictEqual(QL.isLocal('http://example.com:11434'), false);
assert.strictEqual(QL.isLocal('http://192.168.1.5:11434'), false);
assert.strictEqual(QL.isLocal('not a url'), false);

// prompt names the dialect and the label set
const p = QL.prompt('ذهب الولد', 'ذهب الود', 'egypt');
assert.ok(p.includes('egypt'));
assert.ok(p.includes('TARGET: ذهب الولد'));
QL.LABELS.forEach(l => assert.ok(p.includes(l)));

// JSON parsing tolerates code fences and surrounding text
assert.deepStrictEqual(QL.parse('{"words":[{"target":"ذهب","read":"ذهب","label":"ok"}]}').ok, true);
assert.deepStrictEqual(QL.parse('```json\n{"words":[{"target":"ذهب","read":"ذهب","label":"ok"}]}\n```').ok, true);
assert.deepStrictEqual(QL.parse('Here you go: {"words":[{"target":"ذهب","read":"ذهب","label":"dialect"}]} done').ok, true);
assert.strictEqual(QL.parse('no json here').ok, false);
assert.strictEqual(QL.parse('{"words":[{"target":"ذهب","label":"nonsense"}]}').ok, false);

// comparison: two different error kinds are a difference, ok vs dialect is not
const wordLog = [
  { target: 'قال', read: 'ءال', status: 'dialect', types: [] },
  { target: 'الولد', read: 'الود', status: 'error', types: ['letter_omission'] },
  { target: 'إلى', read: 'إلى', status: 'ok', types: [] }
];
let diff = QL.compare(wordLog, [
  { target: 'قال', read: 'ءال', label: 'ok' },
  { target: 'الولد', read: 'الود', label: 'phonological' },
  { target: 'إلى', read: 'إلى', label: 'ok' }
]);
assert.strictEqual(diff.length, 1, 'only the error-kind disagreement should show');
assert.strictEqual(diff[0].target, 'الولد');
assert.strictEqual(diff[0].rule, 'letter_omission');
assert.strictEqual(diff[0].llm, 'phonological');

// a model that says "dialect" where the rules say "error" must be surfaced
diff = QL.compare([{ target: 'قرأ', read: 'ءرأ', status: 'error', types: ['phonological'] }], [{ target: 'قرأ', read: 'ءرأ', label: 'dialect' }]);
assert.strictEqual(diff.length, 1);

// a mock fetch that records the request
function mockFetch(responder) {
  const calls = [];
  const f = (url, init) => {
    calls.push({ url, init });
    return Promise.resolve(responder(url, init));
  };
  f.calls = calls;
  return f;
}

(async () => {
  // success
  let f = mockFetch(() => ({ ok: true, json: () => Promise.resolve({ response: '{"words":[{"target":"ذهب","read":"ذهب","label":"ok"}]}' }) }));
  let r = await QL.ask({ endpoint: 'http://localhost:11434', model: 'm' }, 'ذهب', 'ذهب', 'none', f);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.words.length, 1);
  assert.strictEqual(f.calls[0].url, 'http://localhost:11434/api/generate');
  const body = JSON.parse(f.calls[0].init.body);
  assert.strictEqual(body.stream, false);
  assert.strictEqual(body.format, 'json');
  assert.strictEqual(body.options.temperature, 0);

  // HTTP error is reported, not thrown
  f = mockFetch(() => ({ ok: false, status: 500, json: () => Promise.resolve({}) }));
  r = await QL.ask({ endpoint: 'http://127.0.0.1:11434', model: 'm' }, 'a', 'b', 'none', f);
  assert.strictEqual(r.ok, false);
  assert.ok(r.error.includes('500'));

  // a remote endpoint is refused before any request is made
  f = mockFetch(() => { throw new Error('must not be called'); });
  r = await QL.ask({ endpoint: 'https://api.example.com', model: 'm' }, 'a', 'b', 'none', f);
  assert.strictEqual(r.ok, false);
  assert.ok(r.error.includes('localhost'));
  assert.strictEqual(f.calls.length, 0);

  // a network failure is reported as an error, not an exception
  f = () => Promise.reject(new Error('refused'));
  r = await QL.ask({ endpoint: 'http://localhost:1', model: 'm' }, 'a', 'b', 'none', f);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'refused');

  console.log('llm (mocked): ok');
})().catch(e => { console.error('FAIL llm', e); process.exit(1); });
