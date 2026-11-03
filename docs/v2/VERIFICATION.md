# Verification record

Use synthetic data for all tests. Record the command, result, and limits after each check. An unchecked item is not a verified feature.

## Required checks

### Money and imports

- [ ] Store amounts as integer cents. Reject invalid amounts and excess decimal places.
- [ ] A card purchase increases spending once. Both sides of its payment remain transfers.
- [ ] Refunds reduce the correct expense category.
- [ ] Reject invalid calendar dates. Use posting dates when present.
- [ ] Parse quoted CSV fields, UTF-8 byte-order marks, Windows line endings, and trailing empty fields.
- [ ] Keep legitimate repeated rows within one source file. Skip saved source occurrences on repeated imports.
- [ ] Report malformed or unsupported rows before any save.
- [ ] Parse supported text PDFs locally. Report incomplete extraction and unsupported scans.
- [ ] A rule applies only to the matching transaction type. An override remains editable.
- [ ] Save once after rapid repeated button presses.

### State and recovery

- [ ] Reload preserves the active month and saved data.
- [ ] A failed storage write does not show a false success message.
- [ ] Concurrent tabs cannot overwrite a newer saved revision.
- [ ] Backup export and restore preserve every supported field.
- [ ] A v1 backup migrates without changing the source file.
- [ ] Invalid backups fail before they replace current data.
- [ ] Wrong passwords and damaged encrypted files produce clear errors.
- [ ] Selected deletion affects only selected rows. Month deletion affects only that month.
- [ ] A recovery action restores deleted rows without duplicating data.

### User interface

- [ ] Desktop, tablet, and phone layouts have no unintended horizontal page scroll.
- [ ] Main actions remain readable and usable at narrow widths.
- [ ] Keyboard focus is visible. Dialog focus enters and returns correctly.
- [ ] Form controls have labels. Status changes are available to assistive technology.
- [ ] Changing a review category does not reset the row list position.
- [ ] Batch selection has a clear scope and count across pages and filters.
- [ ] Import completion displays the relevant month.
- [ ] Category hierarchy totals count each transaction once.
- [ ] The report includes all categories with planned and actual amounts.
- [ ] Empty states explain the next action. Sample data cannot be mistaken for household data.

### Offline and release boundaries

- [ ] The production web build works without the Python service.
- [ ] The installed app shell opens offline after its first successful load.
- [ ] No transaction content leaves the device during normal flows.
- [ ] PDF worker code, fonts, icons, and other assets load from the app itself.
- [ ] Service worker updates do not erase the budget or force an unsaved review to reload.
- [ ] Browser storage limits and backup responsibilities are stated clearly.
- [ ] Native iOS and Android status is reported separately from responsive web checks.
- [ ] Household statements, databases, exports, credentials, and unrelated research stay out of Git.

## Test results

Implementation is in progress.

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

### Review findings to close

- The original broad transfer text match can exclude fees and ordinary payments. The import owner will replace it and add regression cases.
- Aggregate money totals can exceed the safe integer range even when individual values pass validation. The core owner will reject such state.
- Removed plan targets must be zero so UI and report totals agree. The core owner will validate this rule.
- Explicit legacy restore must preserve known duplicate data for review. Normal saves must prevent increases in repeated source fingerprints.
