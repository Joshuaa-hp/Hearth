# Whole Ledger selection and integration

Date: November 5, 2026. Joshua selected Hallmark's Whole Ledger.

Use the approved concept at `prototypes/review-lab/hallmark/?concept=1` as the design reference. This is integration into the existing React app. It is not a new design comparison or a new Hallmark theme run.

## Layout

```text
Review transactions                              File / Review / Saved
Selected            Income           Net spending           Transfers
All / Needs attention / Selected                  Search descriptions
Selected count and rows outside this page         Select all / Clear
Change selected rows
Rows 1–25 of N                           Previous / Page 1 of N / Next
Include | Date | Description | Type | Amount | Category
One 56px row per transaction, with 48px controls
File details                                     Back to transactions
Selected count and save state                           Preview save
```

Keep the existing app shell, month control, brand tokens, and sidebar phrase. Use the prototype's restrained separators and top navigation. Keep the current 25-row page size. It bounds rendering for large imports and does not limit selection or save scope.

On phones, keep Type directly in the row. Use a labelled bounded table with a scroll instruction for Amount and Category. Hide Date first. Do not hide Category entirely. A filter menu shares one line with search. Main controls stay at least 16px. The sticky save area must not cover keyboard focus or the mobile app navigation. Pointer focus must not move a row during a click.

## Rules and preservation

- Add one shared Type-change function for inline and dialog edits. Preserve compatible Expense/Refund categories and amount magnitude. Clear incompatible categories and transfer categories. Clear prior duplicate decisions on Type changes. Resolve only the uncertain-Type issue for a deliberate new type.
- Add a grouped leaf chooser for import rows, the row editor, and bulk category changes. Parents are headings. Child labels contain child names only. Standalone categories remain choices. A legacy selected parent or archived category is shown as a disabled current assignment; it is not offered for new assignment. No category or stored assignment is deleted.
- Keep source snapshots, fingerprint identity, duplicate prevention, unread-file blocking, save preview, revision checks, failed-save recovery, and month selection rules.
- Count selected rows outside the current page, including those excluded by filters. Keep selection across pages. Already-saved rows stay excluded.
- Keep empty-filter recovery, reading/error states, specific issue actions, and busy save protection. Use stable row keys and return focus to a connected control when a filtered row leaves the table.
- No storage schema, parser, native package, bank integration, or household-sharing change is needed.

## Verification

Tests use synthetic files and separate browser contexts on port 4174. The normal household browser store was not opened or reset.

- `npm run build`: passed with TypeScript and the local offline shell.
- `npm test`: all 121 unit tests passed in 15 files. The new Type-change check verifies source identity, category compatibility, and separate issue decisions.
- `npm run format:check` and `git diff --check`: passed.
- `node --test scripts/offline-shell.test.mjs scripts/native-config.test.mjs`: all 6 passed.
- Full Chrome browser suite: all 40 tests passed before the final toolbar spacing changes. After those changes and a new phone keyboard test, all 17 relevant import, keyboard, and failed-save tests passed.
- `HEARTH_TEST_BROWSER=webkit` with the full Playwright suite: all 41 tests passed on the final build.
- `Start-Hearth.ps1 -NoBrowser` reused the local server. An HTTP check confirmed that port 4173 serves the current built index. Tests did not use that browser store.

New browser checks cover grouped choices, 60-row navigation and selection, inline Type accounting, immutable source, duplicate-decision invalidation, parent-assignment preservation through backup export, and phone keyboard focus above the save bar. Existing checks cover 200-row imports, repeat imports, double saves, failed-save recovery, and month selection.

## UX review

Applied the UX Reviewer skill to the production diff. Reviewed the desktop, tablet, and phone captures. Visual review found excess toolbar space and a crowded phone table heading. Moved File details below the table, placed the selection count beside its controls on desktop, and used a compact filter menu on phones. Shortened the table heading to Description. These changes passed the final Chrome checks.

Keyboard scrolling runs only after keyboard input. Pointer input disables that adjustment before a row control opens. Natural Tab navigation is tested at 390px width. Specific issue decisions, empty-search recovery, saving protection, failed-save recovery, and original source remain available. No blocking issue was found in this scoped review. This is not a formal accessibility certification.

Limits: phone and tablet checks use responsive desktop browser engines. Physical devices, screen readers, minimum operating system versions, and native execution were not retested. The production parser still blocks a file with unread transaction lines. No new parser capability or storage migration is included. Production keeps 25 rows per page; the prototype used 16. Joshua subsequently authorized a commit and push to `codex/hearth-v2` on November 5.
