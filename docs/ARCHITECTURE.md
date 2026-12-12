# Architecture

## Shape

One static page, four panes, plain scripts. No framework, no bundler, no dependencies, no build
step. Every file is loaded with a normal `<script src>` tag, so opening `index.html` from the
file system works in Chrome without a server.

```
index.html
  css/app.css
  js/core/i18n.js      UI strings (ar, en)
  js/core/store.js     namespaced localStorage wrapper
  js/core/log.js       append-only event log
  js/data/lexicon.js   passages, minimal pairs, demo readings
  js/core/engine.js    analysis engine (pure)
  js/core/plan.js      practice plan and summaries (pure)
  js/core/rules.js     rules file import/export (pure)
  js/ui/app.js         controller: DOM, state, wiring
```

Each module attaches one global (`QI`, `QS`, `QLOG`, `QD`, `QE`, `QP`, `QR`) and also exports
through `module.exports`, so the same files run in Node for tests and training scripts.

## Data flow

1. The controller reads the target text (chosen passage or pasted text) and what the child read.
2. `engine.analyze(target, reading, {dialect, seconds})` returns a result object:
   `words`, `errorWords`, `errorRate`, `counts`, `patterns`, `dialectNotes`, `orthoNotes`,
   `wordLog` (one row per target word with status, types and letter-level detail),
   `wpm`, and `risk` (`score`, `level`, `reasons`).
3. The controller appends a session to the current learner, writes it to storage, appends a log
   row, and renders the result, the practice plan and the log pane.
4. The practice plan is built from `patterns` and the learner's per-group accuracy, so groups
   that keep failing come first.

## Analysis algorithm

**Word alignment.** Dynamic programming over target and read words. Equal words cost 0; similar
words cost their normalised letter edit distance when that distance is at most 0.6; unrelated
words cost 2, which is more than a skip plus an insert, so a wrong word is never modelled as
two unrelated operations.

**Letter alignment.** Classic Levenshtein backtrace per word pair, producing `match`, `sub`,
`del`, `ins` operations in reading order.

**Classification of a substitution.** In order: spelling variants of the same sound
(`ORTH`: hamza seats, ta marbuta, alef maqsura) → orthographic; letters that sound close
(`PHON`: same or neighbouring articulation point) → phonological; letters that look alike in
script (`VISUAL`) → visual; otherwise other. Two adjacent substitutions that swap the same two
letters are labelled `order`. A difference that disappears after stripping a known prefix or
suffix is labelled `morphological`.

**Dialect consistency.** Before classifying, the engine counts, for each dialect-mapped letter,
how often the child used the dialect form and how often the letter appeared at all. A letter is
treated as dialect (not an error) only when the dialect form is used at least twice and in at
least 80% of its occurrences. A one-off substitution stays an error.

**Spelling notes.** A word whose only differences are orthographic is shown in its own colour
and excluded from the error count and the indicator. Reading aloud cannot distinguish ة from ه;
counting it as a reading error would inflate the score.

**Indicator.** Four components with printed caps: words with an error (40), repeated letter
patterns (30), share of letter-level errors (20), skipped words (10). Levels: below 25 low,
below 50 moderate, otherwise elevated. The reasons table in the report shows each component's
value, points and cap, so a teacher can disagree with a specific number.

**Tap mode.** No letters are compared. The score is the share of words the adult marked, and
the report says the method is different.

## Storage

Everything lives in `localStorage` under the prefix `qaraa.v2.`:

| key | contents |
| --- | --- |
| `settings` | language, default dialect, font size, contrast, reviewer code |
| `learners` | `{code: {created, sessions[], acc{}, note}}` |
| `current` | the learner code currently selected |
| `rulesMeta` | review status of the imported rules file |
| `log` | append-only event rows, capped at 3000 |

Session rows keep the full `wordLog`, so a session can be re-rendered later without re-analysis.
The store returns a default on any parse error, so a corrupted key never breaks the app.

## Event log

`log.append(type, data)` writes `{ts, type, data}`. The app logs app_open, learner_add,
learner_switch, analyze, tap_analyze, plan_built, exercise_answer, report_print, export,
dataset_export, rules_import, settings, note, demo_load. Export is JSON (full) or CSV.

## i18n

`i18n.js` holds two complete dictionaries with identical keys (a unit test enforces parity).
`data-i18n`, `data-i18n-ph` and `data-i18n-title` attributes are applied to the DOM on every
language change; the UI controller re-renders dynamic panes. A test scans `index.html` and
`js/ui/app.js` for keys and fails if one is missing.

## Security posture

- No network: the page's CSP sets `connect-src 'none'`; the smoke test records every request.
- No `innerHTML` with user or imported text: all dynamic nodes are built with
  `document.createElement` and `textContent`.
- Imported rules files are validated field by field before they replace anything.
- The optional server serves static files only, resolves paths under its own folder, rejects
  non-GET/HEAD methods, and sends the same CSP plus `nosniff` and `no-referrer`.

## Extension points

- **Rules**: `js/core/rules.js` round-trips dialects, pairs and passages as JSON with a review
  status. A specialist can edit the file in any editor.
- **Local model**: `optional/llm/` holds a second-opinion module that only accepts localhost
  endpoints. It is not wired into the main page so the main page can keep `connect-src 'none'`.
- **Credits**: `optional/credits/` holds an offline signed-card wallet and a placeholder
  `trust.js`. Wiring it needs the card generator's public key and a price file.

## Known limits

- The score is a heuristic. Nothing here is validated on children.
- Arabic morphology is handled with small prefix/suffix lists, not a morphological analyser.
- The engine compares tokens; it does not model pauses, repetition or self-correction in speech.
- localStorage is per browser profile. A different browser or a cleared profile starts empty.
- A teacher who wants to annotate a session for research exports JSONL and labels it elsewhere;
  there is no in-app blind-labelling screen in this version.
