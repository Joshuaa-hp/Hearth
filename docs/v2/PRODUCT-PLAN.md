# Hearth v2 product plan

Status: implementation plan. This file does not certify a released app.

## Product promise

Hearth helps a household import transactions, check them, and plan one month at a time. It keeps the green and cream Hearth identity. It uses clear type, space, and a small set of actions.

The current foundation has no AI, bank connection, hosted budget service, or automatic device sync. Users choose the files they import. Users can export their data without an account. Bank integrations remain excluded from the product.

## Household sharing requested after the foundation review

Joshua wants an optional invitation for a spouse or privileged household member. The member should edit an incomplete budget or view past budgets. He requested an architecture recommendation that preserves local processing and protects shared data. The foundation's no-sync implementation is the starting state, not a rejection of this new request.

The proposed route keeps solo use unchanged. Household sharing uses a household-owned hub and client-side end-to-end encryption. Start on the home network. A private remote connection can follow. A hosted relay is a separate optional product direction because encrypted copies would leave the household. No hub, service, user account, permission system, or sharing code has been created by this planning work.

Share selected month documents, not the existing full-budget backup. Invitations must bind an approved device to an explicit scope and role. An editor can change selected draft months and read selected finalized months. The owner controls invitations, finalization, and reopening. A read-only member cannot commit accepted changes. Downloaded copies cannot be recalled. The proposed plans define offline edits, conflicts, duplicate imports, key recovery, and revocation limits.

Use [HOUSEHOLD-ARCHITECTURE.md](HOUSEHOLD-ARCHITECTURE.md) for the proposed technical decision, [HOUSEHOLD-FLOWS.md](HOUSEHOLD-FLOWS.md) for user flows, and [SHARING-PLATFORM-REVIEW.md](SHARING-PLATFORM-REVIEW.md) for platform constraints. These plans need feasibility and security evidence before implementation is called ready.

Joshua selected relative device targets: the second-newest iPhone generation and newest iPad. Confirm exact models and OS versions before physical testing. App unlock and active-storage encryption still need a plain-language decision. Uploaded-file support is separate from bank integration; broader file layouts can still be parsed entirely on the device.

## First working version

Use one responsive app for phone, tablet, and desktop. Prepare native iOS and Android shells from the same source. A working browser build does not prove that either native build works.

| Area | First version |
| --- | --- |
| First open | Start an empty budget or restore a Hearth backup. Do not add sample transactions to saved data. |
| Month | Month selector, spending left, recorded income, net spending, and category progress. |
| Transactions | Search, filter, add, edit, assign a category, and delete a selected batch. |
| Import | Choose a local CSV or supported text PDF, review every candidate, then save once. |
| Plan | Income and expense targets, starting balance, two category levels, and copy previous targets. |
| Settings | Categories, merchant rules, backup, restore, and clear storage information. |
| Exports | Monthly summary PDF, monthly transaction CSV, and a full versioned backup. |
| Recovery | Validate before replacement. Retain the prior state when storage permits. Explain its limits. |

If a valid save fails, the app keeps one unsaved recovery copy in memory. The user can export it with password protection enabled by default. Different writes remain blocked until the user discards the copy. The original action can retry unchanged data against the same saved revision. Restoring the recovery file replaces the budget; it does not merge changes. Closing the app can lose an unexported in-memory copy.

The completed foundation excludes investment, debt forecasting, receipt capture, OCR, recurring payment reminders, split transactions, multi-currency, and sync. Household sharing is now a separate requested planning track. Do not replace the existing app or change its budget data during development.

## Core rules

- Store money as integer cents. Reject invalid amounts and invalid calendar dates.
- Keep income, expense, refund, and transfer as distinct types.
- Refunds reduce expense totals. Transfers and card payments do not affect budget income or spending.
- Keep uncategorized activity in totals. Give it a visible review action.
- Use each row's date to choose its month. Explain imports that span months before save.
- Do not remove legitimate repeated source occurrences. Do not save an already stored source occurrence twice.
- Category parent totals include their general row and children once.
- Archive preserves history. Remove from month changes that month only.
- The budget balance is a calculation. It is not a reconciled bank balance.
- Backup restore preserves saved copies that share a source fingerprint. This is an ID for a row occurrence in an imported file. Transactions provides a warning and a Saved duplicate copies filter. The user must inspect and delete unwanted copies explicitly. Rows without a source fingerprint cannot use this check.

## Delivery stages

1. Freeze data and module contracts. Build the screen shell and empty states.
2. Complete local saves, transaction edits, category hierarchy, and monthly targets.
3. Connect local parsing, review, duplicate checks, and guarded import save.
4. Connect backup, validated restore, CSV, and monthly report output.
5. Test with synthetic data at phone, tablet, and desktop widths. Record results and limits in [VERIFICATION.md](VERIFICATION.md).
6. Prepare native projects. Build and test each native platform on the required toolchain before claiming support.

Stop feature work before the final verification period. Fix failed checks first. Report unfinished checks as unfinished.

## Acceptance targets

- A new user can add a manual transaction in at most three screen changes from first open.
- A returning user can reach import review in two actions from Month, apart from the OS file picker.
- No page requires horizontal scrolling at 360, 390, 768, 1024, or 1440 CSS pixels.
- Body text and form controls use at least 16 CSS pixels. Supporting labels use at least 14 pixels.
- Primary touch targets have at least 48 by 48 CSS pixels. Focus is visible.
- A 200-row synthetic import can be reviewed, edited, saved, and reopened without row loss.
- Changing a review category keeps the list position and the other unsaved edits.
- Rapid save presses create one saved result.
- A backup round trip preserves transactions, categories, plans, rules, notes, and supported settings.
- A failed save or restore does not display a success message.
- Closing and reopening the app preserves saved data on the tested storage platform.

These are release criteria. Mark each as passed only after a test.

## Privacy text

Use this wording when it matches the implemented storage adapter:

> Hearth stores your budget on this device. Hearth has no bank connection, AI service, analytics, or automatic device sync. Export a backup to move or protect your budget.

For the browser, add:

> This browser stores your budget. Clearing site data, using private browsing, or losing this device can remove it. A backup is a separate file that you must keep in a safe place.

For the native app, add after device testing:

> Removing the app or losing this device can remove your budget. Device backup settings may also affect app data.

Do not say that app data is encrypted unless an implemented feature and its test prove that claim. An encrypted backup does not prove that active storage is encrypted. Do not claim that a file has reached a safe backup location. The user controls the OS save or share action.

The browser uses IndexedDB. The native app uses SQLite. Neither active database is encrypted by Hearth. Backup password protection is enabled by default. The UI identifies browser storage or app storage and states that OS backup settings can affect data. Exported and shared files follow the destination that the user chooses.

The private prototype does not provide an app unlock. Decide the active-storage encryption and unlock requirements before a public release. See [QUESTIONS.md](QUESTIONS.md).

## Public release gates

Keep development private until all gates pass:

- Finish the acceptance checks and the native device checks. Check offline opening, file selection, PDF handling, safe areas, keyboard, and large text.
- Test backup restore after a fresh install. Test storage failure and app update recovery.
- Inspect all shipped code and assets for private household data. Include no statements, database, private seed, or real transaction fixture.
- Review dependency licenses and security updates. Keep all runtime fonts, PDF workers, and icons in the app bundle.
- Publish a precise privacy policy and store disclosures. Check platform rules at submission time.
- Choose an app identifier, support contact, store listing, icon, screenshots, and owner for signing credentials.
- Build iOS with the supported macOS and Xcode toolchain. App Store or TestFlight distribution needs the correct Apple developer team and signing assets. See [Capacitor setup](https://capacitorjs.com/docs/getting-started/environment-setup) and [Apple distribution preparation](https://developer.apple.com/documentation/xcode/preparing-your-app-for-distribution).
- Build Android with the supported Android Studio, SDK, and Java toolchain. Protect the release signing key. A release must be signed. See [Android release preparation](https://developer.android.com/studio/publish/preparing).

The overnight result can be a tested local web build and native source preparation. Do not label it as a signed, device-tested, store-ready release without that evidence.

## Recommended next increment after the morning review

Review the household-sharing architecture and the active-storage explanation in [QUESTIONS.md](QUESTIONS.md). Confirm exact device models before physical testing. If app unlock or encrypted active storage is required before private use, that work takes priority over screen polish.

Otherwise, deliver a small repeat-import increment:

1. Let the user choose a saved account nickname and type together. Start with no invented account. A card nickname must not return with Checking / savings selected. Keep old transaction types unchanged.
2. If the morning review identifies plan-editing clutter, move Remove from month into a row action. Keep target and actual values together. Preserve the current explicit month-only behavior.
3. Walk through one synthetic month on the chosen phone and tablet, then a private household file only with the owner's direction. Check import, one correction, plan, monthly PDF, backup, and restore.

The shorter empty Month and compact routine review are delivered. An empty month now has one Import action and one panel for manual entry, targets, and the monthly report. Review puts routine file detail in a disclosure. It keeps all parser warnings open, the filter and Select all visible, and the selected count visible. Plan removal was not changed in this increment. See [UX-REVIEW.md](UX-REVIEW.md) for measured results and limits.

Keep the repeat-import increment separate from the requested household-sharing plan. Do not add bank connections, AI, or unrelated planning features. A local account list does not require credentials or a bank connection. Prefer a stable account ID for later metadata while preserving the legacy account nickname on migrated transactions. Shared imports will also need a canonical shared account identity to prevent duplicate rows across devices.

The current importer auto-detects a known checking/savings header set. Chase card CSV credits rely on the selected account type. The File step now starts with a blank nickname and no account type. The user must enter the nickname and choose Checking / savings or Credit card before review. Choosing another file clears these fields. Selecting the wrong type can still classify a positive card credit as income. Reusable account choices remain a later increment; no account profile or parser inference was added.

Keep public submission separate. A source build, CI result, browser check, or simulator check does not prove actual-device behavior or screen-reader access.
