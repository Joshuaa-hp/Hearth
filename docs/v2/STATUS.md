# Hearth v2 work record

Date: November 3, 2026. Time zone: America/Los_Angeles.

## Requested result

Build a new Hearth app for web, phones, and tablets. Keep all financial processing and data on the device. Include no AI service or bank connection. Preserve the green and cream brand. Reduce screen clutter and make the main budget tasks easy to use.

Keep the current app and household files safe during development. Put the new app in `hearth/`. Put project records in `docs/v2/`.

## Work controls

- Work branch: `codex/hearth-v2`.
- GitHub repository: `https://github.com/Joshuaa-hp/Hearth`. The rename was verified. The repository is private.
- A one-time follow-up is scheduled for November 3 at 7:00 a.m. Pacific time. Its name is `Hearth morning review`.
- User questions go in `QUESTIONS.md` until that time.
- Existing unrelated research files are outside this work.
- Use synthetic data for development and tests.
- Native app signing and store publication require separate evidence. A responsive web build alone does not prove native support.

## Agent duties

All delegated agents use GPT-6.1 Sol with extra-high reasoning.

| Agent | Current file ownership | Result |
| --- | --- | --- |
| Architect | `ARCHITECTURE.md`, `CONTRACTS.md` | Stack choice, data contract, privacy limits, migration design |
| Planner | `PRODUCT-PLAN.md`, `DESIGN.md`, `QUESTIONS.md` | User flows, visual rules, release plan, open questions |
| Platform | `hearth/` build configuration, package files, public assets, scripts; `PLATFORM.md` | Local toolchain, offline shell, mobile packaging configuration |
| Root | Work coordination, Git operations, this record, integration review | Assign separate code areas after contract agreement; verify results |

## Evidence required

1. Web build runs with no Python service.
2. Financial calculations use integer cents and exclude card payments from spending.
3. Import review prevents repeated saves and reports unsupported rows.
4. Users can edit transactions and categories, plan a month, and delete a selected batch or month.
5. Backups can be restored and old Hearth backups have a tested migration path.
6. The selected month persists and matches saved imports.
7. The monthly report includes all category plans and actual amounts.
8. Desktop, tablet, and phone layouts pass browser checks and keyboard checks.
9. Offline behavior and data storage limits are tested and stated clearly.
10. Native build status, remaining risks, and public release gates are documented.

## Current verified state

Latest checkpoint: about 4:17 a.m. The local production build passed. All 111 unit tests, 6 shell/native-configuration checks, and 26 Chrome user flows passed. Remote run `41631601749` passed all 26 flows in both Chromium and WebKit. Later account-selection changes passed the 26-flow local run. Native execution is not yet a pass.

Android and iOS app builds pass in CI. Native tests are exposing device-specific issues and test setup issues. The iOS test now enters Description and Amount. Its next field remains below the software keyboard. The team is correcting field reachability and checking mobile font sizes. Android emulator setup remains under investigation. The later checkpoint entries below preserve the evidence in order.

Import now requires an explicit account nickname and type. Failed saves can be exported as encrypted unsaved recovery files. The source branch is private and has a draft pull request. The existing app, main branch, and household data remain unchanged.

The existing v1 app remains in place. No household data has been changed for this work. The new React/TypeScript production web build passes. It needs no Python server. Build tools use the installed npm under `C:/Program Files/nodejs/`; no global repair is needed.

At the first complete check, v2 passed 52 unit tests, 2 offline-shell tests, and 9 browser tests. The browser checks covered legacy restore, local persistence, manual refunds, category edits, 105-row deletion, concurrent tabs, a 200-row import, repeated-import prevention, subcategory creation, and five viewport widths. Offline reload and first-use PDF export also passed without external requests. The v1 baseline passed 28 Python tests and 6 frontend tests.

Visual review found split money amounts on phone cards. The UI owner corrected the layout; the updated measurements are pending. More-action menu overlap and confirmation focus defects were fixed and passed the next browser check.

Native source preparation is in progress. The team is adding durable native storage and native file export. These changes require further tests. Android and iOS device behavior is not yet verified. Keep the app in private development.

The Windows launchers passed start, reuse, and stop checks. The stable v2 address is `http://127.0.0.1:4173/`. Browser storage belongs to that exact origin. A different port or host uses a different store. Automated tests use `127.0.0.1:4174` and synthetic data only.

## Second checkpoint, about 3:00 a.m.

Commit `b439c95` is on the private branch. Draft pull request: `https://github.com/Joshuaa-hp/Hearth/pull/1`. Main still contains the existing app.

The local Chrome suite passed 17 tests. New checks cover encrypted restore after deletion, real PDF worker import, invalid CSV and backup rejection, a failed storage write, recovery through the interface, target removal/copy, and a 5,000-row ledger. The first 11 browser flows also passed in WebKit. A separate cached-app update check passed in Chrome. It preserved an unsaved plan while the new worker waited, then retained the saved budget after activation.

Native storage now uses a separate SQLite adapter. Its tests run real SQL in an isolated Node process. Bridge wiring, chunked payloads, revisions, rollback, retention, migration, and recovery have tests. Native exports use the OS share dialog and private temporary files. Android receiver timing and OS cleanup still need native execution checks.

The first GitHub iOS simulator compile passed. Android compilation and the remote web test job were still running at this checkpoint. An iOS simulator launch and persistence test is being added. This compile result does not prove device behavior.

The source-only commit includes app icons and local fonts. The household database, private seed, statements, exports, and unrelated research remain ignored. A targeted secret-pattern scan found no matching private keys or access tokens in the new source files. This is a scoped check, not a security certification.

## Third checkpoint, about 3:25 a.m.

The first remote run passed all three jobs: the web checks, Android debug compile, and unsigned iOS simulator compile. Both remote browser engines passed the 17 flows at commit `b439c95`.

The next local checkpoint passes the production build, 100 unit tests, 5 offline-shell/native-configuration checks, and all 22 Chrome user flows. The new account test imports purchases, a refund, a lump card payment, checking income, a fee, and two separate loan payments. Spending includes each purchase once. The card payment is a transfer. Both loan payments remain.

The UI now guards unsaved notes and import reviews across month changes. Dialog keyboard focus, Android Back event handling, recovery, and waiting app updates have browser checks. These checks do not replace device or screen-reader tests.

Native persistence and encrypted-backup cancellation tests are ready for Android and iOS simulator execution. The workflow will run them at the next pushed checkpoint. Execution results are still pending. The active native database remains protected by the OS sandbox rather than app-level encryption. Encrypted exports use a password chosen by the user.

## Fourth checkpoint, about 3:55 a.m.

Remote run `41628801916` passed all 22 browser flows in both Chromium and WebKit. Android's new app test compiled, but an unnecessary generated plugin test target failed. The workflow now builds only the app and its test APK. It also sets explicit Android tool paths.

The iOS failure screenshot identified a product defect: automatic Date focus opened a calendar over the next field. The transaction dialog now focuses its heading. Date width and dialog safe-area limits were corrected. A native rerun must verify these changes.

The compatibility check reproduced a PDF failure when `Promise.withResolvers` was absent. The matching PDF.js legacy library and worker now pass that actual-file import. Declared minimums are iOS 16.4 and Android WebView 110. Minimum-version execution remains a release gate. Unsupported runtimes stop before the budget opens.

The new failed-save recovery document preserves a validated candidate without claiming that it was saved. It has a capture time and base revision. Encrypted export is the default. Restoring it replaces the current budget after review and revision checks. The UI retains one candidate and requires explicit discard before saving different changes.

The integrated local build passed 110 unit tests, 6 static checks, and 25 Chrome flows. A subsequent stable import-attempt timestamp passed all 9 focused domain import tests and all 3 failed-save browser flows. The next full browser suite contains 26 flows. Native persistence and sharing still need a passing execution result.
