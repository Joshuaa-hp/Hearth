# Verification record

Use synthetic data for all tests. Record the command, result, and limits after each check. An unchecked item is not a verified feature. Checked items below refer to the tested synthetic web and core flows. Native and assistive-technology limits are listed separately.

## Required checks

### Money and imports

- [x] Store amounts as integer cents. Reject invalid amounts and excess decimal places.
- [x] A card purchase increases spending once. Both sides of its payment remain transfers.
- [x] Refunds reduce the correct expense category.
- [x] Reject invalid calendar dates. Use posting dates when present.
- [x] Parse quoted CSV fields, UTF-8 byte-order marks, Windows line endings, and trailing empty fields.
- [x] Keep legitimate repeated rows within one source file. Skip saved source occurrences on repeated imports.
- [x] Report malformed or unsupported rows before any save.
- [x] Parse supported text PDFs locally. Report incomplete extraction and unsupported scans.
- [x] A rule applies only to the matching transaction type. An override remains editable.
- [x] Save once after rapid repeated button presses.

### State and recovery

- [x] Reload preserves the active month and saved data.
- [x] A failed storage write does not show a false success message.
- [x] Concurrent tabs cannot overwrite a newer saved revision.
- [x] Backup export and restore preserve every supported field.
- [x] A v1 backup migrates without changing the source file.
- [x] Invalid backups fail before they replace current data.
- [x] Wrong passwords and damaged encrypted files produce clear errors.
- [x] Selected deletion affects only selected rows. Month deletion affects only that month.
- [x] A recovery action restores deleted rows without duplicating data.

### User interface

- [x] Desktop, tablet, and phone layouts have no unintended horizontal page scroll.
- [x] Main actions remain readable and usable at narrow widths.
- [x] Keyboard focus is visible. Dialog focus enters and returns correctly.
- [ ] Form controls have labels. Status changes are available to assistive technology.
- [x] Changing a review category does not reset the row list position.
- [x] Batch selection has a clear scope and count across pages and filters.
- [x] Import completion displays the relevant month.
- [x] Category hierarchy totals count each transaction once.
- [x] The report includes all categories with planned and actual amounts.
- [x] Empty states explain the next action. Sample data cannot be mistaken for household data.

### Offline and release boundaries

- [x] The production web build works without the Python service.
- [x] The cached web app opens offline after its first successful load.
- [ ] No transaction content leaves the device during normal flows.
- [x] PDF worker code, fonts, icons, and other assets load from the app itself.
- [x] Service worker updates preserve the budget and wait while a plan has unsaved edits.
- [x] Browser storage limits and backup responsibilities are stated clearly.
- [x] Native iOS and Android status is reported separately from responsive web checks.
- [x] Household statements, databases, exports, credentials, and unrelated research stay out of Git.

## Test results

Implementation and native validation continue. The detailed entries below record each checkpoint. A browser pass does not imply a native or public-release pass.

### Baseline, November 3

- Existing v1: `python -m unittest discover -s tests -q` passed 28 tests.
- Existing v1: `node --test tests/test_ui.cjs` passed 6 tests.
- Local browser runner: Playwright launched and closed installed Chrome 156 in headless mode. This checks the test tool only. It does not verify the new app.
- Runtime packages: `npm audit --omit=dev --json` reported zero known advisories for the installed lockfile. This is a dependency check, not a security certification.

### First integrated web check

The production build passed. `vitest run` passed 52 tests. `node --test scripts/offline-shell.test.mjs` passed 2 tests. `playwright test` passed 9 tests. These commands ran from `hearth/`. The test server used port 4174. No household database was read or changed.

The browser tests proved the following for the tested production build:

- V1 JSON restore preserves monthly totals and excludes the card payment.
- Saved state and the selected month survive reload.
- Refund entry and saved category edits work.
- Batch selection covers 105 rows across pages. Deletion preserves a different month.
- A stale tab cannot overwrite a newer plan.
- A 200-row import keeps review scroll position, selects its month, and prevents repeated saves.
- A new subcategory can receive a saved monthly target.
- All four screens fit widths of 360, 390, 768, 1024, and 1440 CSS pixels.
- The production app opens offline and creates its first PDF while offline. The tested flow made no external HTTP requests.

Visual review is separate from the overflow check. It found split money figures on phone cards. A fix is in progress. Passing the overflow check alone did not prove readable amounts.

The first browser attempt also found an open action menu covering Delete selected. The second attempt found incorrect initial focus in the deletion dialog. Both were fixed and passed the next check. One test locator was corrected to use the control's accessible role and name.

### Expanded browser and native checks

- The local Chrome suite passed 17 tests in 36.9 seconds. It includes encrypted backup restore, real PDF import, invalid CSV/backup refusal, failed storage write handling, local recovery, plan target removal/copy, and a 5,000-row ledger.
- The first 11 flows passed in local Playwright WebKit 27.2 in 47.1 seconds. This is a browser-engine check on Windows. It is not a physical iOS test.
- A new cached-app update test passed in Chrome. A waiting service worker did not replace unsaved edits. The saved plan and transactions remained after the worker activated.
- The UI owner measured money values through positive and negative $999,999.99 at six widths from 360 to 1440 pixels. The amounts stayed on one line after the fix.
- The local unit run passed 89 tests before the final native probe and backup-boundary additions. Further results must record the updated count.
- GitHub run `41624174166` passed the unsigned iOS simulator compile for commit `b439c95`. Android compile and remote web checks were still running at this checkpoint.

The review found a backup-size boundary defect. AES-GCM adds a 16-byte tag. The original decode cap did not allow those extra bytes at the maximum size. The core owner is correcting this with a bounded round-trip test. The native state cap also reserves space for backup metadata.

### Review findings to close

- The original broad transfer text match can exclude fees and ordinary payments. The import owner will replace it and add regression cases.
- Aggregate money totals can exceed the safe integer range even when individual values pass validation. The core owner will reject such state.
- Removed plan targets must be zero so UI and report totals agree. The core owner will validate this rule.
- Explicit legacy restore must preserve known duplicate data for review. Normal saves must prevent increases in repeated source fingerprints.

### Third local checkpoint, about 3:25 a.m.

- `npm run format` formatted source, configuration, scripts, and browser tests. `npm run format:check` passed after formatting.
- `npm run build` passed.
- `vitest run` passed 100 tests in 12 files.
- `node --test scripts/offline-shell.test.mjs scripts/native-config.test.mjs` passed 5 checks.
- `playwright test` passed all 22 Chrome flows in 41.0 seconds.
- Remote run `41624174166` for `b439c95` passed all three jobs. Android and iOS compiled. Chromium and WebKit each passed the 17 flows present at that commit.

The combined account flow now verifies card purchases, a refund, a lump payment, checking income, a fee, and two separate loan payments through the actual import interface. The payment does not increase spending. Both loan rows remain. New keyboard checks cover dialog focus, unsaved notes, month changes, and a simulated Android Back event during import review.

All review findings listed above have code fixes and regression coverage. The AES-GCM boundary test allows its authentication tag. Safe aggregate amounts and removed-plan targets are validated. Transfer matching is narrower. Existing duplicate source fingerprints remain visible after an explicit restore, while normal saves cannot increase their count.

Native execution is still pending at this checkpoint. Native source checks and compilation are separate from simulator and physical-device evidence.

### Remote execution findings and targeted follow-up

Run `41627634000` found three failed checks. These results do not replace the successful compiler results from the first checkpoint.

- The browser plan-copy check observed a prior success message, then reloaded before the new save finished. It now waits for the current form's saved state. The focused local check passes. The UI also clears a prior success message when a new save starts.
- The Android app compiled, but its new test code used an untyped matcher. The matcher now has the required String type. Runtime checks await the next build.
- The iOS simulator opened Hearth, created an empty native budget, and opened the transaction form. Its first text-entry action failed because the field had no keyboard focus. The next run disconnects the simulator hardware keyboard, waits for the software keyboard, and records failure attachments. No transaction persistence or encrypted-share pass is claimed from this run.

The import browser check now sends two save clicks before React can render the disabled button. Exactly 200 rows remain. The repeated-file save still adds no rows. The focused local check passes.

Four moderate advisories affect development-only transitive packages. The production graph still has zero known advisories. The platform record explains the affected commands and the reason for retaining the compatible locked versions. This does not establish that the app is vulnerability-free.

### Failed-save recovery and runtime compatibility checkpoint

Run `41628801916` passed all 22 flows in both remote browser engines. Its native checks failed. The Android command included a generated plugin's separate test APK, which had conflicting Kotlin dependencies. The workflow now targets only Hearth's app and app test. The iOS screenshot showed an automatically opened date picker over Description. The UI fix requires another native run.

The next local integrated build passed 110 tests in 14 files, 6 shell/native-configuration checks, and all 25 Chrome flows. The browser checks include an encrypted unsaved recovery file, honest captured-state preview, restoration of the failed candidate, retention of later form edits, successful plan retry, and safe refusal of an unsupported runtime.

The PDF browser regression first failed with `Promise.withResolvers is not a function`. It passes with the bundled legacy PDF.js library and matching worker. This API-removal check is not a full Safari 16.4 device test.

A later narrow change makes import-attempt metadata stable across a failed save and retry. All 9 domain import tests pass. The 3 focused failed-save browser flows also pass. The import retry saves the row once and preserves it after reload. The full browser suite now contains 26 flows for the next CI run.
