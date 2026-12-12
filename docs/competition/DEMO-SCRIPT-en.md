# Demo script (2–3 minutes) — English

**Before recording:** open `index.html` in Chrome, start on the "1. Reading" tab, create a learner with the anonymous code `T1`, close Settings. The demo uses the two built-in examples, so no real child data appears anywhere.

**The numbers below come from the current build. If the screen shows a different number, read the screen, not this file.**

---

### 0:00 – 0:20 | The problem

«A child with dyslexia reading Arabic. The teacher needs to know which letters actually fail, and whether a difference is an error or the child's dialect. Most tools are built for other languages, and the cloud ones want the child's voice uploaded. This one runs on the family's device, offline.»

### 0:20 – 0:40 | The app

- Point at the green bar at the top of the page.
- «Everything stays on this device: no account, no internet, no upload. The page's security policy blocks any connection, and a test records every request it makes: zero external.»

### 0:40 – 1:15 | Analyse a reading (click "Example 1")

- Click **Example 1**; the app switches to the Result tab.
- «This reading has repeated errors. Twelve words compared, four with an error, indicator 69 out of 100: elevated.»
- Point at the reasons table: «The score is not a black box: 40 points from the share of words with an error, 10 from repeated patterns, 15 from the letter-level share, 4 from skipped words.»
- Point at "Letters that repeat in the errors": «ط/ت twice, ص/س once. So the practice can be specific.»
- Point at "Every error in detail": «Each word: the text, what the child read, the kind of error.»

### 1:15 – 1:40 | The practice plan

- Click the **3. Practice** tab.
- «A five-minute home plan: steps for the parent, then read-and-choose on minimal pairs for the same letters. I read the word, the child picks what they heard. Accuracy per letter group is saved, so the next session starts with the weakest group.»
- Click one answer in the ط / ت card. «The answer is logged.»

### 1:40 – 2:10 | The real difference: dialect is not an error

- Back to **1. Reading**, click **Example 2** (the fox passage).
- Screen: **74/100 elevated**, 7 words out of 12.
- «There is no real reading error here. The child speaks Egyptian: ق → ء, ث → ت, ذ → د. The app counted them because the dialect is set to none.»
- Back to **1. Reading**, set **Child dialect** to **Egyptian**, click **Analyze**.
- Screen: **0/100 low**, zero errors, and "Differences explained by dialect: 7".
- «Same reading, one setting, 74 to zero. That is the difference between correcting a child's dialect and correcting their reading, and between sending the wrong practice or the right one.»

### 2:10 – 2:35 | Log and report

- Click the **4. Log** tab.
- «Every session is kept: date, passage, error rate, indicator, input mode, and the trend above.»
- Point at the detailed log: «Every event: analysis, exercise answer, settings change. Exportable as JSON or CSV.»
- Click **Printable report** (Result tab): «A report for the teacher and the parent with the reasons, the practice plan and signature lines.»
- Point at **Wipe all data**: «And one button erases everything from the device.»

### 2:35 – 3:00 | Limits and close

«What you saw works and is covered by automated tests. It has not been used with children or reviewed by a specialist yet, and we make no accuracy claim before measuring it: the validation plan uses blinded double labelling. This is educational support and screening, not a diagnosis. The specialist decides, and the data stays with the family.»

---

## Recording notes

- Never show a child's name or photo. Both examples are built into the app.
- If a number on screen differs, say the number on screen.
- Arabic is the default interface; showing the `English` button for two seconds proves the bilingual UI.
- Do not open dev tools or any other site while recording.
