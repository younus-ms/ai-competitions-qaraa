# Security review (self-review, not an audit)

Scope: the source in this tree, plus the automated tests. This is a builder's self-review.
No outside audit, no penetration test, no formal certification. Do not describe the app as
"secure" on the strength of this file.

## Attack surface

| Surface | Exposure |
| --- | --- |
| Main app (`index.html`) | No network at all: CSP `connect-src 'none'`. Data in `localStorage`. |
| Local server (`server.js`) | Optional, loopback only, static files, GET/HEAD only. |
| Local-model page (`optional/llm/`) | Its own CSP allowing only `http://localhost:11434` and `http://127.0.0.1:11434`. |
| Imported files | Rules JSON, and export/import of session and log files the user chooses. |
| Accounts, payments, email | None. No credentials, no tokens, no API keys in the code. |

## What was checked, and the result

1. **No outbound traffic.** The browser smoke test enables Chrome's Network domain and records
   every request the page makes: 10 requests, all `file://` app files, zero external. The main
   page's CSP would block a fetch even if code tried one.
2. **No HTML injection path.** All dynamic nodes are created with `document.createElement` and
   filled with `textContent`. There is no `innerHTML` in the app (the helper that allowed it was
   removed). Child readings, learner codes, notes and imported rule text are all rendered as text.
3. **Imported rules are validated before use.** `rules.js` checks the format tag, every dialect
   key and value, every pair (two non-empty words), every passage (id, numeric level, non-empty
   text) and returns a list of errors without touching the live rules if anything is wrong.
   Import is also capped at 2 MB, and analysis at 250 words, so a hostile file cannot hang the tab.
4. **Storage cannot crash the app.** `store.read` catches parse errors and returns the default.
5. **Log is bounded.** Capped at 3000 rows, oldest dropped.
6. **Local server path handling.** Paths are decoded, normalised and joined to the app root, so
   `..` cannot climb out of the folder: `/../../../etc/passwd` and its percent-encoded form both
   answer 404, checked. A path that somehow resolved outside the root is refused with 403.
   Non-GET/HEAD gets 405. No directory listing. Binds `127.0.0.1` only. Sends
   `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`
   and the same CSP.
7. **No dynamic code.** No `eval`, no `new Function`, no remote script.
8. **Local model cannot reach the network.** `llm.js` rejects any endpoint that is not
   `http://localhost`, `http://127.0.0.1` or `http://[::1]` before calling fetch; tested with a
   mock that fails if called.

## Known limits (open)

- **Anyone with the device can read and change the data.** `localStorage` is not encrypted. A
  child's name is never stored, but readings are.
- **Anyone with device access can edit the log or sessions.** The log is a record, not a
  tamper-evident ledger.
- **No integrity check on exported files.** A session JSON or JSONL row can be edited by hand
  before it is shared.
- **No CSP `sandbox` or `frame-ancestors` tuning** beyond `base-uri`/`form-action`: the app is a
  local page, not an embedded one.
- **Optional server has no authentication**, by design: it serves the same public app files to
  the local machine only.
- **The credits wallet is not wired in.** If it is enabled later, its local balance can be
  edited by a technical user; the module documents this.
- **Not tested:** Firefox/Safari CSP behaviour, mobile browsers, printing on paper, and a real
  Ollama instance.

## Reporting

Security questions about this project go to its owner. There is no bug bounty and no external
disclosure process.
