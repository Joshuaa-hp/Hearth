# Hearth v2 work record

Date: November 5, 2026. Time zone: America/Los_Angeles.

## Current checkpoint

Foundation verification finished on November 3 at about 8:02 a.m. The foundation code and test checkpoint is `4c5c947` on `codex/hearth-v2`. Run `41666041473` is complete and successful. Its web, Android, and iOS jobs all pass. The iOS job required one retry after a launch timeout before any app test started. The November 4 UI update has separate local checks below.

- Repository: [Joshuaa-hp/Hearth](https://github.com/Joshuaa-hp/Hearth). The rename was verified. The repository is private.
- Draft pull request: [Hearth v2 foundation](https://github.com/Joshuaa-hp/Hearth/pull/2), created by `Joshuaa-hp`.
- Use only `Joshuaa-hp` for commits and remote changes. Read [GITHUB-IDENTITY.md](../GITHUB-IDENTITY.md) before GitHub work. The former connector-created draft is closed. The existing commit authors and committers were already correct.
- Main still contains the existing app. The new app is in `hearth/`. The existing app and household data remain unchanged.
- All project records are under `docs/`. Current v2 instructions start in [README.md](README.md).
- Joshua's morning answers and follow-up sharing request are recorded in [QUESTIONS.md](QUESTIONS.md). He confirmed optional household invitations, relative iPhone/iPad test targets, and no bank integrations. Security terms and uploaded-file formats are clarified there.

## November 5 Whole Ledger integration

Joshua selected Hallmark's Whole Ledger from the ten-concept comparison. The production import screen now has inline Type and Category controls, grouped child categories, and a page menu above the table. The count states how many selected rows are outside the current page. Phone controls remain readable, and the table can scroll sideways to reach Amount and Category. Original source and specific issue decisions remain in the editor.

The shared Type-change function updates accounting without changing the original source. It resolves only a Type issue and invalidates earlier duplicate decisions. Existing parent-category assignments remain until the user changes them. A synthetic restore, import, save, and backup-export check confirms category and assignment preservation. No household data was opened or reset. No storage schema or parser change was needed.

The production build, 121 unit tests, format checks, and 6 shell/native-configuration checks pass. All 40 Chrome tests passed before final spacing changes. After those changes and a new phone focus test, all 17 relevant Chrome import, keyboard, and failed-save tests passed. All 41 WebKit tests passed on the final build. Native and physical-device tests were not repeated. The UX Reviewer pass found no remaining blocking issue within this scope. See [Whole Ledger integration](prototype-lab/WHOLE-LEDGER-INTEGRATION.md) for exact changes and limits.

Port 4173 serves the current build. The lab on port 4176 remains available. Joshua authorized committing and pushing the comparison files and Whole Ledger integration on November 5. The delivery target is `origin/codex/hearth-v2`. The Git credential route was verified as `Joshuaa-hp`, ID `51542351`, and the repository remains private. This delivery does not merge into main or create a release.

## November 5 ten-concept design comparison

Joshua requested Impeccable and Hallmark installation, five prototypes from each skill, and an independent architecture review. Both skills are installed in the user Codex skill folder. The architecture agent used GPT-6 Astra with extra-high reasoning. The two builders and the separate Hallmark reviewer used GPT-6.1 Sol with extra-high reasoning.

The [review design lab](prototype-lab/README.md) runs at `http://127.0.0.1:4176/`. It has ten interactive concepts, one gallery, the same 64 fictional records, and the same context for both skills. Every concept has inline Type, leaf categories under parent headings, visible top navigation, immediately visible original source, and specific issue decisions. Save is a simulation. All draft data stays in memory.

All ten concepts pass the shared Chrome checks. All five Impeccable and all five corrected Hallmark concepts pass the shared WebKit flows. A WebKit pointer/focus defect was found and corrected. Independent review also caught phone overlap, focus loss, and excess blank space. Those fixes passed confirmation. Automated skill-check limits remain documented. See [prototype-lab/VERIFICATION.md](prototype-lab/VERIFICATION.md).

[ARCHITECTURE-OPTIONS.md](prototype-lab/ARCHITECTURE-OPTIONS.md) recommends named draft-change functions and shared derived views inside the existing React, domain, and repository boundaries. It does not recommend a storage or framework rewrite for these UI changes. The comparison itself did not change production code, saved categories, or budget data. Joshua later selected Whole Ledger; its production integration is recorded above.

## November 5 production review update

Joshua approved applying Option A and pushing a commit on `codex/hearth-v2`.

- The live React app now uses one 56px table row per transaction. Desktop categories stay inline. Phone rows show Include, Description, and Amount. The description opens the editor. The compact toolbar leaves more space for rows.
- The editor shows **Original from file** immediately, with the original extraction line and parsed values. Edits do not change that snapshot. The optional note stays separate. Unread source lines also stay visible.
- The generic review checkbox, Reviewed column, and bulk review action are removed. Monthly CSV exports no longer contain a misleading Reviewed column. Old backup metadata is still accepted without migration or deletion.
- Possible duplicates use **Keep as separate** or **Exclude row**. Ambiguous transaction types use **Use [type]**. Decisions apply only to that issue and its current identity fields. Category and note edits preserve decisions. Exclusion clears decisions. Already saved source occurrences stay excluded even after Select all.
- **Preview save** shows affected months and totals. Missing categories need one acknowledgement. Unread source rows still block the whole import. This keeps the production parser's existing strict behavior; the prototype's fictional partial-amount editor is not a production parser feature.
- Source snapshots and issue decisions exist only in the draft. Saved transactions and backup files do not gain raw statement lines. No storage schema change or household-data reset is required.
- The build, 120 unit tests, formatting, and 6 shell/native-configuration checks pass. All 37 browser flows pass in Chrome and WebKit, including the corrected keyboard activation test. WebKit's first full run exposed a test that used pointer activation while expecting keyboard focus; all four keyboard tests pass after using Enter, with unchanged focus assertions. Checks use synthetic data in separate browser contexts on port 4174.
- The Android instrumentation test now uses Preview save and the uncategorized acknowledgement. Native execution has not been repeated for this change. Previous native evidence remains separate below.

The Git credential route was verified as `Joshuaa-hp`, user ID `51542351`. The repository remains private. No main-branch merge or release is part of this update. See [VERIFICATION.md](VERIFICATION.md) for final checks and limits.

The existing local server on port 4173 serves the latest built index. Refresh only after saving current work. Test contexts did not open or change the household browser profile. Screenshots from the synthetic production checks are under the ignored `output/screenshots/review-production/` folder.

## November 4 plan and sidebar update

The later November 4 review-design task added two standalone prototypes under `prototypes/transaction-review/`. They use synthetic data and run on `http://127.0.0.1:4175/`. Joshua selected Option A. Its dialog shows the original extraction above the editable fields without a disclosure. Notes keep their separate input and behavior. A partial-extraction sample shows an unread amount and blocks simulated save until correction or exclusion. At that stage the production app on port 4173 was unchanged. UX Engine 2.4.0 is installed in Joshua's user skill folder. See [REVIEW-PROTOTYPES.md](REVIEW-PROTOTYPES.md) for the comparison and verified limits. The selected production integration is recorded above.

The next prototype revision removes the generic transaction review checkbox, Reviewed column, and bulk review action. Ordinary rows need no confirmation. Possible duplicates use a concrete keep-or-exclude decision. Unread amounts still need correction or exclusion. Production integration must retain duplicate prevention and parser validation; do not bypass them by marking all rows reviewed.

- Plan now shows editable targets only for categories without subcategories. Parent groups no longer show a General input. Both expense and income groups follow this rule.
- Existing parent targets and direct transactions remain in storage and totals. Nonzero prior amounts appear in a note. The user can explicitly clear a prior target and save that month's plan. No category, transaction, rule, other month, or template is automatically removed or migrated.
- The sidebar again displays the original phrase: "A little time here. More time together." Short desktop windows can scroll the sidebar. Phone navigation stays fixed at the bottom.
- The README explains **Backup & data**. It opens Settings. Full backup export is manual. Restore replaces saved data only after confirmation.
- The production build and formatting checks pass. Eight selected flows pass in Chrome and eight in WebKit. These include the two new plan regressions, full backup comparisons, reload, stale-save protection, existing accounting, and layout checks. A separate Chrome visual check covered a 1024 by 600 window and a 390-pixel phone layout.
- Tests used synthetic budgets in isolated browser contexts. The normal budget store was not opened or changed. The first sandboxed Chrome test preview needed manual cleanup after all checks passed. The final runs used normal Windows process permissions and kept the test server separate from the app on port 4173.

These changes do not add household sharing, change storage format, or prove new native-device behavior. Native foundation evidence remains the November 3 record.

## Next planning track

Joshua requested research and a recommendation for private household sharing. The proposed design uses a household-owned hub, encrypted selected-month documents, and approved-device permissions. Solo use remains local. A hosted relay would require a separate explicit product choice. This work changes plans only. The app has no invitations or sync yet.

See [HOUSEHOLD-ARCHITECTURE.md](HOUSEHOLD-ARCHITECTURE.md), [HOUSEHOLD-FLOWS.md](HOUSEHOLD-FLOWS.md), and [SHARING-PLATFORM-REVIEW.md](SHARING-PLATFORM-REVIEW.md). The requested physical test targets are the second-newest iPhone generation and newest iPad; exact models remain to be verified.

## Verified result

The React/TypeScript web app runs without a Python service. It has four main screens: Month, Transactions, Plan, and Settings. It imports supported CSV and text PDF files locally. It supports review, corrections, category hierarchy, monthly plans, rules, batch deletion, PDF reports, CSV exports, and full backups.

Card payments remain transfers. Purchases count once. Refunds reduce spending. Repeated source occurrences and stale saves have guards. An explicit restore can preserve old saved duplicates for review. It does not delete them silently.

Browser data uses IndexedDB. Native data uses SQLite. Password-protected backups are encrypted. Active databases are not encrypted by Hearth. A failed save can be exported as a separate unsaved recovery file. Restore validates and previews its complete replacement scope.

The production web build and formatting check pass. Remote run `41666041473` passed all 114 unit tests, 6 shell/native-configuration checks, and all 32 user flows in each of Chromium and WebKit. Test data is synthetic. Tests use port 4174 and a separate browser context.

The Windows launchers passed start, reuse, stop, and process-identity checks. **Start Hearth.cmd** opens v2 at `http://127.0.0.1:4173/`. **Stop Hearth.cmd** stops its local preview server. The stable address matters because browser data belongs to the exact origin. **Start Budget.cmd** still opens v1 on port 8765.

See [VERIFICATION.md](VERIFICATION.md) for commands, results, and limits. The first v1 baseline passed 28 Python tests and 6 frontend tests.

## Native status

Both Android and iOS app builds pass in CI. Android's instrumentation APK also compiles. The packaged Android permission check finds no Internet permission. These results do not prove native use or a public release.

The iOS 26 simulator test passes at `4c5c947`. It creates a budget, saves a manual transaction, verifies it after process restart, creates an encrypted backup, opens the share sheet, cancels it, and checks that the backup reminder remains unchanged. The separate host check verifies an existing empty export cache without relaunching Hearth. The retry used the same code and test expectations after the first attempt timed out before any XCTest started.

All four Android phases pass at `4c5c947`. They verify manual save, process restart, local PDF worker parsing, Back protection during review, the final import save, Activity reopen, encrypted share presentation, and cancellation without a false backup timestamp. The cancellation check enforces either confirmed removal or the documented bounded cache policy for an unconfirmed result. Real file picking, external receiver reads, delayed cleanup after suspension, and physical devices remain separate release checks.

Android tests are prepared for manual save, process restart, encrypted-share cancellation, local PDF worker import, and native Back during review. The PDF fixture is generated in test code. That test bypasses the OS document picker. Actual file-picker and receiver behavior remain separate checks.

Declared minimums are iOS 16.4 and Android WebView 110. Minimum-version execution and physical-device use remain release gates. Unsupported runtimes show a local update message before opening storage.

## Current work and owners

All delegated agents use GPT-6.1 Sol with extra-high reasoning.

| Owner | Current area |
| --- | --- |
| Architect | Domain/storage review, architecture contracts, security review, native diagnosis |
| Planner | App interface, shorter empty Month, compact import detail, design and UX records |
| Platform | Native keyboard support, test gesture bounds, build configuration, web response policy |
| Root | Integration tests, CI workflow, Git, current state, verification record |

The foundation work is complete within the evidence recorded in [FOUNDATION-AUDIT.md](FOUNDATION-AUDIT.md). Agent source work is held. No native run remains active. Keep future changes within assigned areas and review them before a push.

The security review found two web hosting requirements: a dedicated stable origin and HTTP response policies for documents and worker assets. Local development and preview headers now pass actual iframe and worker checks in Chromium and WebKit. Public static hosting still needs its own configuration and verification. Native worker network confinement is not yet proved. See [SECURITY-REVIEW.md](SECURITY-REVIEW.md).

## Working controls

- Keep household statements, databases, seeds, backups, exports, credentials, signing keys, and unrelated research out of Git.
- Use synthetic data for tests. Do not load a household browser profile.
- A backup moves budget data between devices. Git moves source code only. No automatic sync or merge exists.
- A source build, browser test, or simulator test is not a physical-device or store-release pass.
- Do not sign, publish, or merge into main without the required release work and scope.
- Record morning answers in `QUESTIONS.md` before changing the product assumptions.

## Continue work

Read [README.md](README.md) for local use and [PRODUCT-PLAN.md](PRODUCT-PLAN.md) for scope and release gates. Use [PLATFORM.md](PLATFORM.md) for the installed Node/npm fallback and native commands. Use [VERIFICATION.md](VERIFICATION.md) for the full test history. [UX-REVIEW.md](UX-REVIEW.md) and [SECURITY-REVIEW.md](SECURITY-REVIEW.md) distinguish evidence from open checks.
