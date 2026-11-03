# Hearth v2 foundation audit

Date: November 3, 2026.

## Audit result

The planned implementation and review documents are present. This audit found no missing planned foundation feature. The corrected native checks now pass, and their final evidence is recorded. The implementation foundation and reviewed release plan are complete. Public release remains subject to the separate gates below.

The architecture audit first inspected files at `9117a75`. Root then reviewed the corrected test sources, CI workflow, final job results, and logs at `4c5c947`. Run `41666041473` is complete and successful after one iOS launch retry. Root verified the private repository, draft PR, unchanged v1 paths, and excluded private-file paths. The architecture audit itself did not open household data or change application code.

The final tested checkpoint is `4c5c9472e2690b2db6b980afb5eb47896712ff8c`. Changes since product checkpoint `2792878` affect native test code, the CI workflow, and documents. They do not change product source. Final handoff edits after the tested checkpoint affect documents only.

## Objective and evidence

| Required foundation result | Finding | Evidence |
| --- | --- | --- |
| Separate architecture, planning, and implementation duties | Present. The shared contract defines module owners. The current record names the review and integration owners. | [CONTRACTS.md](CONTRACTS.md#ownership), [STATUS.md](STATUS.md#current-work-and-owners) |
| New app for web, phones, and tablets | Present as one responsive React/TypeScript app with Android and iOS projects. Web behavior has recorded tests. Both native platforms compile and pass the scoped runtime checks. Physical devices remain a release gate. | [README.md](README.md), [VERIFICATION.md](VERIFICATION.md#final-foundation-verification-about-802-am), [hearth/](../../hearth/) |
| Local financial logic and file processing | Present. Domain calculations, selected-file parsers, persistence, and reports run locally. No AI, bank connection, analytics, or automatic sync feature is implemented. The security review limits this claim to normal app behavior. | [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY-REVIEW.md](SECURITY-REVIEW.md), [domain](../../hearth/src/domain/), [import](../../hearth/src/import/), [export](../../hearth/src/export/) |
| Complete monthly budget workflow | Present. Month, Transactions, Plan, and Settings support import review, corrections, manual entry, categories, rules, plans, selected deletion, monthly reports, backups, and restore. | [PRODUCT-PLAN.md](PRODUCT-PLAN.md#first-working-version), [VERIFICATION.md](VERIFICATION.md#required-checks), [browser tests](../../hearth/e2e/) |
| Financial and data-loss controls | Present with tests. Integer cents, transfer and refund rules, occurrence fingerprints, stale-write checks, validation, recovery history, and explicit failed-save recovery have recorded evidence. | [REVIEW.md](REVIEW.md), [CONTRACTS.md](CONTRACTS.md), [storage](../../hearth/src/storage/), [failed-save tests](../../hearth/e2e/failed-save.pw.ts) |
| Preserve the green and cream brand and reduce clutter | Present in the design and CSS. The UX record includes measured phone and desktop layouts, a shorter empty Month, compact routine import detail, keyboard checks, and known limits. Polish is reviewed within those tested conditions. | [DESIGN.md](DESIGN.md), [UX-REVIEW.md](UX-REVIEW.md), [app.css](../../hearth/src/styles/app.css) |
| Preserve the existing app and household files | Supported by the recorded controls and scoped Git evidence. This audit found no diff from main for `app/`, `Start Budget.cmd`, or `requirements.txt`. The root record also reports no tracked v1 app or test diff and no tracked household file. Household contents were not inspected. | [.gitignore](../../.gitignore), [VERIFICATION.md](VERIFICATION.md#review-of-the-morning-native-failure-artifacts), [DEVELOPMENT.md](../DEVELOPMENT.md) |
| Rename the private repository to Hearth | Present in the current Git remote: `https://github.com/Joshuaa-hp/Hearth.git`. The root verification record confirms private visibility and an open draft PR. This audit did not repeat a network metadata check. | [STATUS.md](STATUS.md#current-checkpoint), [VERIFICATION.md](VERIFICATION.md#review-of-the-morning-native-failure-artifacts) |
| Usable local entry point | Present. The v2 Start and Stop launchers have recorded start, reuse, stop, and process-identity checks. The old launcher stays available. The exact browser origin is documented. | [README.md](README.md#open-the-new-app-on-this-computer), [VERIFICATION.md](VERIFICATION.md), [Start Hearth.cmd](../../Start%20Hearth.cmd), [Stop Hearth.cmd](../../Stop%20Hearth.cmd) |
| Tested foundation and reviewed release plan | Present within the stated evidence limits. The completed run records a production build, formatting, 114 unit tests, 6 shell/native-configuration checks, and 32 flows in each browser engine. UX, architecture, data integrity, and release security have separate reviews. | [VERIFICATION.md](VERIFICATION.md#morning-review-november-3-at-about-715-am), [PRODUCT-PLAN.md](PRODUCT-PLAN.md#public-release-gates), [SECURITY-REVIEW.md](SECURITY-REVIEW.md) |
| Deferred questions under `docs/` | Present. The morning report delivered four questions after 7:00 a.m. Joshua later answered and requested architecture research for optional household sharing. Current decisions and clarifications are recorded separately. | [QUESTIONS.md](QUESTIONS.md), [STATUS.md](STATUS.md#current-checkpoint) |
| Accurate native and release claims | Present. The records distinguish browser checks, native compilation, simulator or emulator execution, physical devices, and store distribution. They state that active stores are not encrypted by Hearth. | [README.md](README.md), [STATUS.md](STATUS.md#native-status), [SECURITY-REVIEW.md](SECURITY-REVIEW.md) |

## Foundation closure

No additional product feature is required by a confirmed omission in this audit. The two verification actions are closed:

1. Run `41666041473` passes at `4c5c947`. Android verifies Back review protection, local PDF worker parsing, the final import save, Activity reopen, and encrypted-share cancellation policy. iOS verifies its save/restart/share flow and an empty existing export cache after cancellation, without app relaunch. Test sources remain the [Android smoke test](../../hearth/android/app/src/androidTest/java/local/hearth/budget/HearthPersistenceTest.java) and [iOS smoke test](../../hearth/ios/App/HearthUITests/HearthPersistenceTests.swift).
2. Root recorded the final result and exact tested checkpoint in status, verification, and the draft PR. The release claims retain their limits. The first iOS attempt timed out before any XCTest; the unchanged retry passed. No expectation was removed to obtain that pass.

The earlier Android PDF failure occurred before parsing. The earlier Android backup failure occurred before encryption. The iOS capture already showed the share sheet; its test selected a control that did not exist. Those causes and limits remain recorded in [SECURITY-REVIEW.md](SECURITY-REVIEW.md#native-backup-diagnosis-at-checkpoint-2792878). Later Android logs proved that zero-time Back events were dropped. The final run verifies the corrected controls and timestamps.

## Foundation boundary and public release

The overnight foundation includes implementation, tested browser flows, native projects, scoped native evidence, reviewed release gates, and deferred decisions. It does not include an authorized public launch. The accepted plan keeps publication separate.

The existing release plan still requires physical-device and minimum-version checks, real file-picker and share-receiver checks, broader native failure and upgrade checks, and measured mobile capacity. It also requires signing, store and privacy preparation, and equivalent response headers on any public host. These are documented release gates. They are not missing overnight features.

After this foundation audit, Joshua requested architecture research for optional household sharing. The proposed plans are a separate track. They do not change this audit's tested product scope. The current app has no invitations or sync, and its active stores remain unencrypted by Hearth. See [QUESTIONS.md](QUESTIONS.md) for the user's answers and the distinction between uploaded-file support and bank integrations. Bank integrations remain excluded.

The large arithmetic tests do not establish a practical phone budget size. The full-snapshot space tradeoff is documented. An incremental-history or normalized-storage redesign is a later option if measurements require it. It is not a foundation rewrite required by this audit.

## Audit limits

This is a bounded completion audit of the recorded implementation and final CI evidence. It is not a physical-device test, a privacy certification, or a security certification. The root agent owns final status and release decisions.
