# Verification record

Use synthetic data for all tests. Record the command, result, and limits after each check. An unchecked item is not a verified feature. Checked items below refer to the tested synthetic web and core flows. Native and assistive-technology limits are listed separately.

## November 5, 2026 — Whole Ledger integration

Scope: apply the selected Hallmark Whole Ledger design, add inline Type, group leaf categories, and put navigation above the table. Keep source identity, data storage, saved parent assignments, and specific issue decisions. No household data was used.

- `npm run build`: passed.
- `npm test`: all 121 tests passed in 15 files.
- `npm run format:check` and `git diff --check`: passed.
- `node --test scripts/offline-shell.test.mjs scripts/native-config.test.mjs`: all 6 passed.
- Full Chrome Playwright suite: all 40 tests passed before final spacing changes. Final scoped run of `e2e/import-review.pw.ts e2e/imports.pw.ts e2e/keyboard.pw.ts e2e/failed-save.pw.ts`: all 17 passed, including the added phone keyboard test.
- `HEARTH_TEST_BROWSER=webkit` with the full Playwright suite: all 41 passed on the final build.
- `Start-Hearth.ps1 -NoBrowser`: reused the server. Its port 4173 response matches the current built index.

Checks cover page navigation, selection outside the page, grouped choices, Type accounting, duplicate decisions, original source, saved-category preservation, natural keyboard navigation, and the existing save/recovery flows. Desktop, tablet, and phone captures were reviewed. Test data is synthetic and uses separate browser contexts on port 4174. See [Whole Ledger integration](prototype-lab/WHOLE-LEDGER-INTEGRATION.md) for the UX review and exact scope.

Limits: responsive browser tests do not prove physical device, native, minimum-OS, or screen-reader behavior. These checks were not repeated. The production parser still rejects partial imports with unread transaction lines. These tests ran before Joshua authorized the subsequent commit and push. They do not approve a public release.

## November 5, 2026 — compact production import review

Scope: integrate the approved Option A into the app, retain immutable original source, remove generic review confirmation, and require specific decisions for duplicates and uncertain types. Preserve the existing strict unread-file block and saved-source fingerprints. New monthly CSV exports omit Reviewed. Existing backup metadata remains accepted. No storage migration or budget reset is included.

Commands ran in `hearth/` with the installed Node/npm path and normal Windows process access:

- `npm run build`: passed. TypeScript validation and the production/offline shell build pass.
- `npm test`: all 120 tests pass in 15 files. Added cases cover independent issue decisions, invalidation after identity edits, immutable source snapshots, stripping draft metadata from saved state, known-source exclusion, and raw CSV/PDF source retention.
- `npm run format:check`: passed. The later keyboard-only test edit also passes its formatting check.
- `node --test scripts/offline-shell.test.mjs scripts/native-config.test.mjs`: all 6 pass.
- `node node_modules/@playwright/test/cli.js test`: all 37 Chrome flows pass. The later corrected keyboard activation test also passes alone.
- `HEARTH_TEST_BROWSER=webkit` with the same Playwright command: 36 passed in the first full run. The existing dialog keyboard test failed after a mouse click did not focus its trigger. The failure reproduced twice. A separate isolated check showed that Enter activation returns focus correctly. The test now explicitly focuses its trigger and uses Enter. No focus assertion or product dialog code changed. All 4 keyboard tests then passed. All 37 flows therefore have passing final coverage in WebKit.
- Prototype `app.js` and `serve.mjs`: Node syntax checks pass. The prototype keeps synthetic, memory-only data and a loopback-only server.
- `git diff --check`: passed. Git author and committer match `Joshuaa-hp`. Git credentials were verified through `/user` as `Joshuaa-hp`, ID `51542351`. The remote repository is private.
- `Start-Hearth.ps1 -NoBrowser`: reused the existing server. An HTTP check confirmed that port 4173 serves the latest built index. The test server used 4174. No normal browser profile was opened or changed.

New browser checks cover 56px rows at 1440, 820, and 390 pixels, no page-width overflow, visible original source, preserved notes, focus and scroll after category edits, keep/exclude decisions, reselection, uncertain transfer types, visible unread CSV/PDF lines, and blocked partial saves. Existing checks still cover 200-row imports, repeated and double saves, correct import month, card-payment accounting, failed-save recovery, backups, offline use, and stale-save protection.

The first new test attempts used incorrect control selectors; these were corrected to the actual accessible roles and names. Visual inspection found excess toolbar space. The final toolbar is smaller and retains 48px controls. Screenshots under ignored `output/screenshots/review-production/` contain only synthetic data.

Limits: these are desktop browser engines with responsive viewports. No physical phone, tablet, screen reader, minimum-OS run, or native execution was repeated for this change. The Android instrumentation selector was updated for Preview save and the uncategorized acknowledgement; native CI results must be checked separately. Unread transaction lines still block the entire production import. The prototype's fictional unknown-amount editor does not add a production parser capability. This verification is not a public release approval.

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

### Checkpoint at about 4:17 a.m.

- Remote run `41631601749` passed all 26 flows in Chromium and all 26 in WebKit.
- The local full run passed 26 Chrome flows after the File step began requiring an explicit account nickname and type.
- `vitest run` passed 111 tests in 14 files. Shell and native-configuration checks passed all 6 tests.
- The later remote web job stopped at formatting for `Import.tsx`. The file was formatted. This failure did not execute the browser tests.
- Android compiled the app and its instrumentation APK. The package check found no Internet permission. Its first emulator start could not locate the generated AVD. The next run found the AVD but lacked space for its default 6 GiB data partition. CI now requests a dedicated 2 GiB test partition and stops early if the emulator process exits. Device execution remains pending. The setting follows the [emulator hardware property definition](https://android.googlesource.com/platform/prebuilts/android-emulator/+/master/linux-x86_64/lib/hardware-properties.ini). It does not change Hearth's state limit.
- The latest iOS simulator run created a budget and entered Description and Amount. This confirms progress past the date-picker defect. Account nickname entry then failed because the field remained beneath the numeric keyboard. The accessibility hierarchy shows that the attempted tap added a digit to Amount. The form and gesture helper are being corrected. No persistence or sharing pass is claimed yet.

The iOS evidence comes from a dedicated iPhone 17 Pro simulator on iOS 26. It is not a physical phone test or a minimum-version test. The synthetic failure files remain in ignored `tmp/ci/`. CI retains failure artifacts for one day.

The next local production build and formatting check pass. All 27 Chrome flows pass in 46.3 seconds. The added short-viewport test checks 16-pixel form text, initial heading focus, field reachability, and a complete manual save at 390 by 420 CSS pixels. The UI owner's simulated visual-viewport check also keeps the account field within the dialog at keyboard-sized height. These browser checks do not replace the next native keyboard run.

### Native keyboard follow-up, about 4:42 a.m.

Remote run `41635479353` passed all 27 flows in both browser engines. Android and iOS compiled. Native execution did not pass.

The iOS test entered Description, Amount, and Account nickname correctly. It could not reach Save. The failure image showed a full-height dialog above the screen and a short visible area above the keyboard. The test gesture also started outside the visible dialog. The next checkpoint uses modal bounds for gestures and waits for geometry to settle.

The platform review found that the app lacked Capacitor's keyboard resize support. Checkpoint `4302d16` pins official Keyboard 8.0.6, configures native WebView resize, and restores the iOS accessory bar before startup. Type checking, the platform build, 3 new startup-boundary tests, and native configuration checks pass locally. Device execution is still pending. The change follows [Capacitor Keyboard documentation](https://capacitorjs.com/docs/apis/keyboard). No JavaScript focus or value bypass was added to the native test.

The Android emulator still requested its original 6 GiB partition after the smaller AVD setting. The next workflow removes only the unused preinstalled .NET SDK from its disposable Ubuntu runner. It leaves Joshua's installed tools unchanged. The instrumentation phases have not run yet.

### Screen and hosting checkpoint, about 4:53 a.m.

The production build and formatting check pass. All 114 unit tests in 15 files and all 6 shell/native-configuration checks pass. The full local Chrome run passed 32 flows in 52.7 seconds. The added onboarding flow starts empty at 390 by 844 pixels, checks that Import, manual entry, and targets fit above navigation, then saves a plan and transaction and checks them after reload.

Four hosting checks inspect actual HTML, worker, and WASM responses. They reject same-origin framing. A test-only probe in the actual worker response permits local fetch and WASM compilation while blocking a synthetic remote fetch before it reaches the network intercept. The platform owner ran these four checks and real PDF import in Chromium and WebKit. Public static hosting and native worker confinement remain separate gates.

Remote run `41637649406` passed its 27-flow web suite in both engines. Android now starts its emulator, creates a budget, and saves a manual transaction. Phase 1 then failed because no native share chooser was observed within 30 seconds. The current log does not establish its cause. The next test captures the live error before Activity cleanup and separates sharing from restart and PDF phases.

The same run compiled iOS with Keyboard 8.0.6, but its manual simulator boot step timed out before the test. No keyboard runtime result comes from this run. The next workflow keeps the software-keyboard setting and lets `xcodebuild test` manage simulator startup, with parallel testing disabled.

### Morning review, November 3 at about 7:15 a.m.

The completed remote run `41640061037` tests code checkpoint `279287854cfab685524c8112864d2b342dd0572b`.

- Web job `125931010252` passes formatting, production build, 114 unit tests, shell/native-configuration checks, and 32 user flows in each of Chromium and WebKit.
- Android job `125931009848` compiles both app and instrumentation APK. Its packaged app has no Internet permission. Phase 1 saves a manual transaction. Phase 2 verifies it after an external process stop. Both report `OK (1 test)`.
- Android phase 3 fails before parsing. Espresso cannot find the native `Credit card` option after opening the account-type control. This is not evidence of a parser failure. Phase 4 independently fails to observe the native encrypted-backup chooser within 30 seconds. The artifact `13233635309` contains live synthetic failure diagnostics.
- iOS job `125931010286` compiles. Its simulator creates a budget, saves the synthetic transaction, terminates and relaunches the app, and verifies the saved description and amount. It reaches the encrypted-backup check and fails at `HearthPersistenceTests.swift:83`: no native share-sheet Close control appears within 30 seconds. This closes the prior manual-save keyboard failure. It does not establish backup success or cancellation behavior. The failure artifact is `13232133665`.

Both complete native jobs remain failed. Physical devices, minimum OS versions, actual document pickers, share receivers, and store distribution remain unverified. The next step is to inspect the captured failure state before changing product code or test expectations. No household records were used.

### Review of the morning native failure artifacts

The iOS screenshot `41E349AF-5AB9-498E-8924-66FE46FC4E4C.png` shows the generated encrypted JSON backup in a native share sheet. Its accessibility tree includes `ActivityListView`, `ShareSheet.RemoteContainerView`, and `PopoverDismissRegion`. The expected Close button does not exist in this presentation. The failure is in sheet detection and dismissal. This evidence proves presentation, but it does not prove receiver delivery or cancellation cleanup.

Android's live phase-4 DOM capture shows a submitted form, zero-length password controls, the 12-character validation error, no crypto probe events, and no temporary export folder. A separate synthetic browser probe reproduced this sequence by assigning DOM input values without updating React's controlled state. HTML validity passed before submission; React then restored empty values and the encryption helper rejected the empty password. Native input events are the next verification step. Password validation and encryption code remain unchanged.

The repository metadata still reports private visibility. PR #1 is open and draft, with main at `7ceee09fa7160c2a7e1a41f56395a71a6319f908`. The tracked v1 app and tests have no diff from main. A tracked-path scan found no household CSV, PDF, workbook, database, seed, environment file, or signing key.

### Native input checkpoint `9117a75`

Run `41663367323` is complete. Its web job passes all 114 unit tests, 6 shell/native-configuration checks, and 32 user flows in each browser engine. Both native projects compile.

The iOS XCTest passes in 133.9 seconds. It saves and reopens the transaction, presents the encrypted file, cancels the actual native share popover, re-enables the backup form, and preserves the not-yet-backed-up reminder. The following host cache check fails with `Unable to lookup in current state: Shutdown`. The device listing confirms that Xcode shut down the selected simulator. The workflow correction reads the existing app container through simulator metadata without relaunching Hearth. It must verify an existing empty export cache; an absent or nonempty cache fails.

Android's first two phases pass. Phase 3 parses the PDF and passes the local module-worker assertion. Phase 4 records 58 trusted password input events, completed key derivation and encryption, completed file writes, and an open native chooser. Both then fail after their Back injection. The Android log records `Dropped event because it is stale.` for both down/up pairs. The test helper is corrected to use current timestamps, a shared downTime, a virtual keyboard source, and checked synchronous event delivery. No product code changed.

The next workflow also bounds each Android instrumentation phase to 180 seconds. It captures a live screen and log on process failure before stopping only the dedicated synthetic test packages. This prevents an unbounded framework wait from hiding all later phases. The workflow YAML and embedded Python container-check syntax pass local parsing. Native execution remains the next check.

### Android execution at checkpoint `4c5c947`

Run `41666041473` passes its web and Android jobs. The iOS job remains active at this entry. The web job again passes the production build, formatting, 114 unit tests, 6 shell/native-configuration checks, and all 32 user flows in each browser engine.

Android job `126021502459` passes all four runtime phases on its API 36 emulator. Manual save takes 31.3 seconds. Process restart takes 12.4 seconds. The local PDF worker, real Back review guard, saved-row check, and Activity reopen take 36.8 seconds. The encrypted-backup chooser and cancellation policy check take 33.3 seconds. Each reports `OK (1 test)`. The app and instrumentation APK compile, the packaged app has no Internet permission, and the dedicated emulator stops successfully.

The cancellation test accepts either confirmed cancellation with no retained export folder, or an explicitly unconfirmed result with one bounded private cache copy and its expiry marker. It rejects a false backup timestamp. This result does not prove that an external receiver read a file, that a native file picker works, or that delayed cleanup ran after app suspension. Those remain separate release checks. The PDF test supplies a synthetic File through test instrumentation; parsing and worker execution use the actual app path.

The first iOS job for this checkpoint timed out after 15 minutes before any XCTest started. It completed compilation, then stopped producing output after preparing the test runner. Its artifact lists the selected simulator as Booted. It has no completed test result bundle. This is a CI launch timeout, not a new failed app assertion. Root requested only that failed job again. Web and Android results remain successful. The retry uses the same commit and workflow; no app code or test expectation changed.

### Final foundation verification, about 8:02 a.m.

Run `41666041473` is complete and successful for `4c5c9472e2690b2db6b980afb5eb47896712ff8c`. The web, Android, and iOS jobs all pass. The retry retained the successful web and Android results and ran the iOS job again with unchanged code.

iOS retry job `126031949331` passes its XCTest in 131.2 seconds. It verifies native manual save, process restart, encrypted backup presentation, actual share cancellation, a re-enabled backup form, and no false backup reminder update. The separate cache check identifies the existing Hearth app container on the selected simulator. Its export cache exists and has no child file or folder. The check does not relaunch the app or invoke cleanup. Its log reports: `The canceled native export left no temporary file or export folder.`

The final counts remain 114 unit tests, 6 shell/native-configuration checks, 32 user flows in each browser engine, four Android runtime phases, and one iOS runtime flow plus its export-cache check. Native compilation and the packaged Android permission check also pass. Test data is synthetic. The tracked v1 app, tests, launcher, and requirements have no changes from main. The tracked-path check still finds no household statement, workbook, database, seed, environment file, or signing key.

This completes the planned implementation foundation and its reviewed handoff. It does not certify a public release. Physical devices, minimum OS versions, real native file pickers and share receivers, screen readers, broader failure and upgrade cases, measured mobile capacity, active-storage protection decisions, signing, and store/privacy preparation remain the documented release gates. The CI launch timeout is retained in this record; the successful retry does not erase it.
