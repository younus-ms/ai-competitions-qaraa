'use strict';
/* Tiny test runner: no dependencies, runs every *.test.js in this folder.
   Usage: node tests/run.js */
const fs = require('node:fs');
const path = require('node:path');

const dir = __dirname;
const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort();
let failed = 0;

(async () => {
  for (const f of files) {
    try {
      require(path.join(dir, f));
    } catch (e) {
      failed++;
      console.error('FAIL ' + f + ': ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n') : e));
    }
  }

  // Some tests finish asynchronously (mocked network calls); give them a moment so a late
  // failure lands before the summary instead of after it.
  await new Promise(r => setTimeout(r, 500));

  if (failed) {
    console.error('\n' + failed + ' test file(s) failed');
    process.exit(1);
  }
  console.log('\nAll tests passed (' + files.length + ' files).');
})();
