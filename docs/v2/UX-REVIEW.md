# Hearth v2 UX review

Review date: 2026-11-03. Tests used synthetic data in a separate Chrome browser context on Windows. No household statements or budget database were used.

This is a focused review. It is not a formal accessibility certification. The final production test record remains in [VERIFICATION.md](VERIFICATION.md).

## Keyboard evidence

| Flow | Result |
| --- | --- |
| Plan | Used Tab and Enter to edit a target and save it. Passed. |
| Import | Used the keyboard to enter an account nickname, edit a review category, confirm review, and save three rows. Passed. The test supplied the file directly. |
| More actions | Open, choose an action, press Escape, and return focus to the summary. Passed. |
| Category dialog | Name, type, parent, and Save are reachable. Eighteen forward and eighteen reverse Tab presses stayed in the dialog. Passed. |
| Backup dialog | Initial password focus, forward/reverse Tab containment, Escape, and focus return. Passed. |
| Restore dialog | Initial file focus, validation, focus on Back in the preview, confirmation, and replacement. Passed. The test supplied the file directly. |
| Recovery | Initial Cancel focus, keyboard restore, and recovered notes in the editor. Passed. |
| Notes | A navigation warning retained unsaved text after Cancel. Clicking the current Settings destination did not remove this guard. Passed. |
| Filtered category correction | Assigning a category moved keyboard focus to the next row after the corrected row left the filter. After the last row, focus returned to the heading. Passed. |
| Month change | Notes and import review retained their content and navigation guard. A dirty Plan required confirmation and then opened the other month's plan. Passed. |

The dialog helper now wraps Tab at the last control and Shift+Tab at the first control. Native dialog behavior alone allowed one Tab stop on the document body. Page changes and import review now focus their main heading. Restore preview focuses Back after validation.

## Reflow and enlarged text

- Tested all four screens at 320, 390, 640, and 1280 CSS pixels with long category names, account names, and notes. No horizontal page overflow remained after fixes.
- The long-text fixture included 80-character unbroken names and a 200-character word. Category progress labels, recent rows, and transaction details now wrap these strings.
- Tested 200% page-zoom geometry using a 640 by 450 CSS-pixel viewport and device scale 2. This represents the layout area of a 1280 by 900 window at 200% zoom. It does not operate Chrome's zoom menu.
- A separate stress test doubled every computed font size. Ordinary layouts with zero amounts passed at 390, 640, and 1280 pixels. Navigation labels now stay inside their bar. The phone navigation height and reserved content space grow with root text size.
- Money values through positive and negative $999,999.99 fit on one line at normal text size at 360, 390, 768, 820, 1024, and 1440 pixels.
- Limit: forcing both twice the computed font size and a negative $999,999.99 value can still exceed the phone figure area. This combined stress case needs further design work. Do not claim complete text-enlargement compliance.

The browser checks used DOM size measurements and visual inspection. Native Dynamic Type, Android font scaling, and real browser zoom controls still need device tests. The distinction between text resizing and page reflow follows the [W3C Resize Text guidance](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html) and [W3C Reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).

## Labels, contrast, targets, and motion

- The visible form controls on the four main screens had labels or accessible names in the inspected states. Icon-only Close and Dismiss controls have accessible names.
- Primary controls use at least 48-pixel height. The month input, ledger Edit action, plan Remove action, and category disclosures were adjusted to this target. Checkboxes use a larger labelled area where available.
- Focus uses a visible 3-pixel outline. Dialogs support Escape and return focus to their initiating control. If that control was removed, focus returns to main content.
- Calculated text contrast ratios: main ink on white 11.97:1; secondary text on white 6.07:1; white on main green 7.58:1; caution text 6.48:1; error text 6.87:1.
- Input borders changed from 1.74:1 to 3.40:1 against white. The new border is 3.12:1 against the cream page. The focus outline is 4.81:1 against white.
- These are calculations for the named solid-color pairs. They are not a complete contrast audit. Compare with [W3C Contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).
- Reduced-motion emulation matched the user preference. No active animation or transition remained in the inspected screen. The app does not use decorative motion.

## Data and platform clarity

Welcome and Settings use one platform-aware source for storage text. The browser says browser storage. Native builds say app storage. Browser persistence prompts are hidden on native builds. The copy states that active storage is not encrypted by Hearth. A password-protected backup is a separate file. It also states that device backup settings can affect app data.

Monthly and backup exports await the platform result. Cancellation does not set a backup timestamp or show a success message. Startup cache cleanup failures use the existing error message area. Native export and share behavior still need actual device tests.

Restore reports saved source-fingerprint copies. Transactions offers a Saved duplicate copies filter. No copy is removed automatically. This does not detect all duplicate charges, rows without fingerprints, or every difference between a CSV and PDF representation.

Batch selection now uses sets for membership checks. Selecting a large batch no longer compares each selected ID with every transaction on each render. Root owns the large-batch browser regression test.

A synthetic v1 restore test kept all three saved rows. Two rows shared a source fingerprint and one had a separate source occurrence. The saved-copy filter showed the two possible copies. Explicit deletion removed one selected copy and retained the separate source occurrence.

## Back and navigation guards

The Android bridge sends a Back event to the UI. The UI first cancels the top dialog through its existing close guard. Otherwise, it confirms leaving unsaved import review, Plan, or notes. Import returns to Transactions. Other screens return to Month. Only Month can request native app exit. An active save prevents leaving through this handler.

Synthetic browser events passed the dialog, Plan, import, and return-to-Month cases. Actual Android hardware Back and native exit remain device-test gates.

Browser navigation uses the browser's normal history. It does not step through Hearth screens. The unload warning protects unsaved Plan, import, and notes. A real Chrome navigation to `about:blank` produced the unload prompt; cancelling retained the edited Plan. Dirty status now updates immediately when a field changes. This closes a short gap before React's later screen-update effects.

## Remaining release checks

- Run the final production browser suite after these source changes.
- Test the OS file picker, native file sharing, native Back handling, SQLite bridge, safe areas, keyboard, and large text on real devices.
- Test VoiceOver and TalkBack. This review did not use a screen reader.
- Resolve the combined large-money and forced-text-size stress case before claiming broad accessibility support.
- Keep public release claims limited to the recorded evidence. See [PRODUCT-PLAN.md](PRODUCT-PLAN.md).

## Reproduction

Start the isolated development UI from `hearth` with `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort`. Use a fresh browser profile and synthetic data. Do not use a household browser profile for these checks.

For keyboard checks, use Tab, Shift+Tab, Enter, Space, arrow keys, and Escape. Open each dialog and cycle through both directions. Validate a backup and check that Back receives focus. Edit notes, select the current Settings destination, then leave and cancel the warning.

For retained-draft checks, edit notes or prepare import review, change the month, then leave the screen. The content must remain and the leave warning must still appear. For Plan, changing the month must first confirm loss of unsaved targets.

For long-text checks, use the viewport widths above. Inspect both the document width and text ranges. For reduced motion, emulate `prefers-reduced-motion: reduce`. Contrast calculations use the W3C relative-luminance formula and the exact CSS colors.

## Read-only product review after checkpoint f3275e4

Reviewed the actual source-served app at a 390 by 1000 CSS-pixel viewport. The browser context was separate. Files, targets, account names, and transactions were synthetic. This review did not use native simulators or a screen reader.

| Main path | Finding | Priority for the next increment |
| --- | --- | --- |
| Welcome | Clear Start and Restore choices. Local storage and loss limits are visible. No invented household data appears. | Keep the short flow. |
| Empty Month | Three zero-value cards fill most of the first phone screen. The manual-entry and plan empty-state actions are farther down. Import repeats in the header and empty panel. | P1: use a shorter empty state with one main action. |
| Import account | At this checkpoint, the last transaction nickname was reused but the account type started at Checking / savings. | Corrected after review: both fields start blank and require an explicit choice. Reusable account choices remain later work. |
| Phone review | Required notices, file detail, four totals, and navigation precede the first transaction row. The first row is below the initial phone viewport in the flagged four-row fixture. | P1: reduce routine detail and repeated copy; keep required warnings. |
| Monthly plan | Totals and hierarchy are clear. Each phone row also displays Remove from month. This adds height to the main target-editing path. | P2: move removal into a row action. |
| Storage | Settings puts backup and restore first. Expanded details distinguish local storage, active data without app encryption, encrypted backups, and device backup settings. | Keep these distinctions. Check the chosen native devices. |

The card-type issue is confirmed in source with the architect. Only the known checking/savings header set auto-detects account type. Positive card credits rely on the selected type. Account choices should prefill metadata without changing saved transaction kinds.

The bounded correction starts Import File with no nickname and no selected account type. Review file stays disabled until the file, nickname, and explicit type are present. Choose another file resets all three. The existing nickname guidance and parser behavior remain unchanged. No account profiles, schema, or saved preferences were added.

A separate assigned fix clears the previous success notice as a new save starts. A test browser delayed repository writes by 350 milliseconds. During the second plan save, the old success status was absent and Saving was visible. The new Saved plan state appeared after completion. Reload retained the second target. The delay existed only in the test browser response; core storage files were unchanged.

The failed-save recovery copy is implemented as immediate resilience work. It preserves a valid unsaved budget separately from saved data. Its export action remains available after the error message closes and inside failed entry dialogs. It is separate from the next product increment above.

Recommended scope after the morning answers: reusable account selection, a shorter empty Month, and a compact phone review. Complete the chosen device walk-through before adding features or preparing a public release.

## Bounded screen polish after review

The empty Month and routine review layout were shortened. This did not change storage, parsing, account profiles, category hierarchy, or monthly plan removal.

Measurements used the same synthetic four-row card CSV before and after the changes. The viewport height was 1000 CSS pixels. Coordinates are from the top of the initial viewport before scrolling.

| Measurement | Before | After |
| --- | ---: | ---: |
| Phone 390px: first manual-entry action | 1213px | 588px |
| Phone 390px: monthly-target action | 1363px | 648px |
| Phone 390px: first normal review row | 1156px | 696px |
| Phone 390px: first flagged review row | 1206px | 746px |
| Desktop 1440px: first normal review row | 795px | 714px |
| Desktop 1440px: first flagged review row | 824px | 743px |

The phone's fixed save bar began at 855px. The first normal row's description input ended at 841px, above that bar. The flagged fixture retained an additional visible notice; its description input ended at 891px and still needed a short scroll. No warning was hidden to force it above the fold. The empty phone view had no zero-value cards and no page scroll at this viewport height.

Behavior changes:

- The empty Month consolidates the repeated Import and empty activity sections. Import transactions, Add a transaction, Set monthly targets, and Monthly PDF report remain available with those names.
- File metadata and Choose another file are inside File details. Back to transactions stays visible.
- Select all stays visible beside the review filter. Select new and Clear selection are inside Change selected rows.
- The selected count, income, net spending, transfer count, full parser notices, confirmation, and save controls remain available. Review notices remain open by default.
- A filtered review hid a transfer row. Select all still selected all four file rows. The visible scope text states that hidden rows are included.

Open and closed File details had no page overflow at the tested phone and desktop widths. All changes were checked in a synthetic browser context. These are not native keyboard or physical-device results. Root owns the final production browser regression run.

## Failed-save recovery evidence

One valid failed save can remain in memory. A different write is blocked before storage changes until the user explicitly discards that recovery copy. Export does not clear it. There is no hidden queue and no global retry that bypasses a form's completion behavior.

The original form action can retry the same valid changes against the same saved revision. New transaction and category IDs remain stable across retries. An import retains one attempt timestamp and passes it to the core import function. Successful retry clears the recovery copy. An explicit restore or prior-save replacement also clears it only after success and warns about this scope.

Focused synthetic browser checks passed:

- A failed plan with a 123.00 target exported a password-protected unsaved file. Later 124.00 edits were absent from that file.
- A different attempted save did not call the repository. Inline-confirmed discard retained the 124.00 edit fields.
- Unsaved export did not set the saved-backup reminder timestamp.
- Restore identified the unsaved document, capture time, and base revision. It replaced the budget with the 123.00 copy. It did not merge changes.
- Manual entry, category creation, and import each failed once, then completed once through their original save action. Their forms closed or advanced correctly. No extra row or category appeared.

These tests used a browser-only repository wrapper to simulate a quota failure. They did not fill the household disk or change storage implementation files. Native export can still fail when device storage is full; the app must report that result.

## Native dialog and startup follow-up

An iOS CI screenshot showed that automatic Date focus opened a calendar over the transaction form. It also showed a date control wider than other fields and a dialog near the status bar. The transaction dialog now focuses its heading. Native date and month controls have explicit logical size limits. Dialog bounds use the WebView safe-area insets. Native content insets remain unchanged to avoid double padding.

At a 390-pixel Chrome viewport, the transaction heading received focus. Date and amount controls each measured 324 pixels. Dialog content width equalled its scroll width. This is browser evidence. It does not prove the iOS fix; native rerun and physical-device checks remain required.

Startup now checks required runtime features before importing App or opening storage. Unsupported runtimes receive a local update message. Runtime unit tests and final native results belong in the main verification record.

## Native evidence from CI 2792878

Root reports that manual transaction save and restart checks passed on the iOS and Android CI test targets. This is native CI evidence, not a physical-device or screen-reader result.

The iOS backup screenshot and accessibility tree show a system Popover containing `ShareSheet.RemoteContainerView`, a JSON filename ending in `-encrypted`, and Save to Files. Native share presentation was reached. The test instead waited for a Close button that was absent. The underlying disabled Preparing backup state is expected while the app awaits the share result. Share cancellation and cleanup still require a successful test.

The Android failure stopped before any recorded WebCrypto call. Its later capture shows empty password controls and a minimum-length validation error. HTML validity before submission does not prove that controlled input state received the test's synthetic input. The native input-delivery test is being corrected. This evidence does not establish a UI, encryption, or native-share defect. No production UI change was made for this failure.
