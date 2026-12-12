# Qara'a — an on-device Arabic reading agent for children at risk of dyslexia

**Category:** societal impact / education. **Status:** working prototype, automated tests, no field trial yet.

## The problem

A child with dyslexia who reads Arabic faces a double gap. Arabic reading-error analysis tools are scarce, and generic tools miss the script's own traps: letters that look alike (ب ت ث ن ي), letters that sound alike (ط ت, ص س, ض د), and the way a child's dialect legitimately changes pronunciation. A teacher therefore spends a long individual session to learn which letters actually fail, and sometimes corrects the child's dialect instead of the reading. Meanwhile, cloud tools want the child's voice or text uploaded, which many families and schools will not accept.

## The agent

Qara'a runs as a single offline page. The child reads a passage aloud; the adult types exactly what was heard, or taps the words the child stumbled on. The agent then:

1. aligns the reading with the text word by word and letter by letter;
2. labels every difference: phonological, visual, letter order, spelling, dropped or added letter, skipped or added word, prefix/suffix;
3. separates dialect from error: a dialect form counts only when it repeats at least twice and in 80% of that letter's occurrences, and dialect differences are shown in their own section, never scored;
4. produces a transparent indicator from four published components with printed caps, plus the reasons;
5. builds a five-minute practice plan from the letters that repeated, using 19 minimal-pair groups and a read-and-choose game whose accuracy is tracked per group;
6. keeps a session history with an error-rate trend, notes, and a printable report for the teacher and the parent;
7. writes a detailed event log the adult can export as JSON or CSV.

The differentiator is step 3. In the built-in example, the same reading scores 74/100 "elevated" when dialect is ignored and 0 when Egyptian is selected. That is the difference between recommending the wrong practice and recommending the right one.

## Why this is an agent, not a form

It runs a loop: intake of a reading, analysis with an explanation, a decision (which letter groups need work), an action (the exercise plan), and tracking across sessions that changes what it recommends next. The learner's per-group accuracy feeds back into which exercises come first. Nothing leaves the device, so the loop is private by construction.

## Explainability as the design choice

In an educational or clinical setting, "why 69" matters more than the number. Every point is traceable to a stated rule, the report prints the components and their caps, and a specialist can export the rules file, edit it in any text editor, and import it back with a signed review status. The app then shows whether the rules were reviewed.

## Privacy by design

- The page's Content-Security-Policy sets `connect-src 'none'`; the smoke test records every request the page makes (app files only, zero external).
- No account, no names: learners are anonymous codes. Everything lives in the browser's local storage and can be wiped with one button.
- No microphone in this version, on purpose: browser speech recognition usually uploads audio to a vendor service.

## What is built and verified

- Analysis engine with 34 unit assertions across the label set, dialect consistency, skipped and added words, spelling variants and tap mode.
- Practice plan, storage, event log, i18n parity, rules import/export: unit tested.
- Headless Chrome smoke test that drives the real UI (demo analysis, tap mode, language switch, settings, print preview, exercise answer), records console errors (none) and network requests (none external), and writes screenshots.
- Bilingual Arabic (default) and English, full RTL/LTR, adjustable type size and high contrast.

## What is not verified

- No use with real children, no specialist review, no accuracy claim. The validation plan is included: blinded double labelling, agreement (Cohen's kappa) before any engine measurement, a child-level held-out set, and published results including failures.
- Passages, minimal pairs and dialect lists need linguist and specialist review.
- Chrome on desktop only; print preview checked, not paper; the optional local-model second opinion and the offline credit-card wallet are written and partly tested but not wired in.

## Next

A 30-child pilot with independent specialist labelling, then publish the agreement numbers and the engine's precision and recall as they are. The product claim stays what the app says on screen: educational support, not a diagnosis.
