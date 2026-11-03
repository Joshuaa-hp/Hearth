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
