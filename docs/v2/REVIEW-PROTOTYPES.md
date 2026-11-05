# Transaction review prototypes

Dates: prototypes on 2026-11-04; production integration on 2026-11-05. Joshua selected Option A. The app now uses that layout, visible source values, and specific exception decisions. The standalone prototypes remain a synthetic design comparison.

## Intent brief

- User: Joshua and a household member. They review a budget once a month.
- Primary action: check and assign transaction categories quickly.
- Secondary actions: include or exclude rows, review possible duplicates, correct source fields.
- Context: focused desktop work; phone access remains available. Desktop is the first comparison target (assumed from the supplied screenshot).
- Worst case: saving incorrect amounts or counting a card payment as spending.

## Design rationale

- Use one 56px desktop row per transaction. Shared column headings replace repeated form labels.
- Keep the merchant name and amount easy to scan. Move source fields into a separate editor.
- Retain Hearth's cream, green, local fonts, and sidebar phrase.
- Keep the Include checkbox for selection. Do not show a generic Reviewed checkbox or bulk review action. Request a decision only for a specific unresolved issue.
- Use a visible compact PDF notice. Critical parse errors must still block a future production save.

## Wireframes

Option A: inline categories. Best for quick monthly categorization.

```text
Hearth rail | Review transactions             File > Review > Saved
            | Sample file details       Selected / Income / Spending
            | PDF notice: compare amounts and totals       [Details]
            | [All] [Needs attention] [Selected]       [Search]
            | 24 selected   [Select all] [Bulk actions]
            | Include Date Description Amount Category              >
            | [x]     Sep 1 Market      $72.40 [Groceries v]          >
            | [x]     Sep 2 Card payment $400  Transfer               >
            | ... fixed-height rows ...
            | Selected scope and warnings             [Preview save]
```

Option B: list with a separate editor. Best for correcting more fields.

```text
Hearth rail | Review transactions             File > Review > Saved
            | compact totals, PDF notice, filters and selection tools
            | Include Description Category Amount          | Row details
            | [x]     Market      Grocery  $72.40           | Description
            | [x]     Card payment Transfer $400            | Date / amount
            | ... fixed-height rows ...                    | Type / category
            |                                               | Visible source / note
            |                                               | [Update row]
            | Selected scope and warnings             [Preview save]
```

## Component specification

- Shell: existing 216px rail, local mark, Georgia heading, system body face. Prototype switch links sit above the page title.
- Summary: one horizontal line of selected count, income, net spending, and transfer count. Values derive from selected sample rows.
- Table: semantic shared columns, sticky header, 56px rows, 48px controls, single-line truncation. No row expands. Amounts use tabular numerals.
- Option A: category select in the row. Date, description, amount, type, and source are available through Edit details. Show the original extraction above the editable fields, outside all disclosures. Show the original line and parsed date, amount, and type from a separate, immutable snapshot. Keep the optional note field and its disclosure behavior.
- Option B: category text in the row. A description button opens a 332px editor beside the list. Below 1200px it opens a dialog.
- Bulk tools: Select all includes all sample file rows. Category changes affect compatible types only and report the count. There is no bulk confirmation of duplicate flags.
- Exceptions: possible duplicates show the other source line and offer **Keep as separate** or **Exclude row**. These actions affect only that transaction. Changing a previous exclusion or changing the date, amount, description, or type requires a fresh duplicate decision. Note and category edits do not erase that decision. Unflagged rows need no confirmation.
- Footer: Preview save is the one primary action. Its dialog reports the selected month and unresolved categories or flags. It performs no real save.
- Mobile: keep Include, Description, and Amount on one line. Open the other fields in a dialog. Do not scroll the page sideways.

## States and accessibility

- Sample rows are in memory. No upload, bank parsing, browser database, or financial API is used.
- Include normal rows, missing categories, possible duplicates, income, refunds, and transfers. Possible duplicates start included with no duplicate decision. Row 14 is a fictional partial extraction: the source amount is `42.1?`, the parsed amount is absent, and the editor starts blank. Show **Not read**, mark selected totals incomplete, and block simulated save until the amount is corrected or the row excluded.
- Empty search has a clear-filters action. No selection explains why Preview save is disabled.
- Invalid edits keep the entered value and show a field error. Do not lose an unsubmitted editor draft when switching rows.
- Preview save blocks selected unresolved duplicate flags. Missing categories require one acknowledgement in the save summary. Clean rows proceed without review confirmation.
- Success states say that the action was a simulation. Reload resets the sample.
- Loading, failed storage, and real parser execution are outside this static prototype. A production integration must retain existing handling. The partial-extraction example demonstrates a state; it does not add parsing or recovery to the live app.
- Every control has a name. Use visible focus rings, native checkboxes/selects, labelled table headers, native modal dialogs, and polite status feedback.
- Keyboard category changes must keep focus and scroll position. Editing must not reset the table.

## Production integration — November 5, 2026

Joshua approved applying Option A and pushing the changes. The live app in `hearth/` now uses the compact table, inline desktop categories, responsive priority columns, and a details dialog with visible original source. Generic review confirmation is removed. Possible duplicates and uncertain transaction types have separate explicit decisions. Known saved occurrences remain excluded. The save summary lists affected months and totals. Source snapshots and decisions exist only in the draft, not saved transactions or backups.

The production parser retains its stricter whole-file block for unread CSV or PDF lines. It displays the unread original text directly. The prototype's fictional partial-amount correction is not a production parser feature. The original prototypes remain available for design comparison and still cannot save a budget. See STATUS.md and VERIFICATION.md for production test evidence.

## Assumptions and decision (prototype stage)

Use September 2026 as a fictional sample month. No household data is copied.
Both options keep all desktop rows on one line. Phone rows show fewer fields.
Joshua selected Option A for the review page. The first follow-up revision makes original source values visible as soon as the dialog opens, including for duplicate flags and unread values. The second removes the general review checkbox, Reviewed column, and bulk review action. Only specific problems require an action. No production redesign is applied in this prototype iteration.

The integration preserves original CSV records or PDF extraction lines at parse time. It does not reconstruct source text from the editable row. `ImportDraftRow` now contains an immutable original snapshot. Unread source text is visible outside a disclosure. Save validation and duplicate fingerprints remain intact. Notes remain user-entered data, separate from source metadata.

The integration replaces production's generic `reviewed` gate with decisions tied to the actual issue. It does not mark all rows reviewed automatically or remove validation to hide the checkbox. Exact saved occurrences are still skipped. Ambiguous payment types need a specific correction or decision. The production parser can still return unread rows and uncertain interpretations; support for more platforms does not remove that uncertainty.

## Local use

Run `node prototypes/transaction-review/serve.mjs` from the Finances directory.
Open `http://127.0.0.1:4175/`. The server exposes only the prototype files.
The UX Engine 2.4.0 portable skills are installed in `C:/Users/Joshua/.codex/skills/`.
The purchased source remains in `C:/Users/Joshua/Documents/AI Plugins/`. It is not part of this repository.

## Verification

- Chrome: both layouts checked at 1600x1000, 1440x900, 1280x800, 1024x768, 768x1024, 390x844, and 360x800. All rows measured 56px. No page width exceeded the viewport.
- Final screenshots use 1800x1137, close to Joshua's supplied screenshot. Each option shows ten complete rows before table scrolling. At 1600x1000, seven full rows and part of the next row are visible. The first progress update counted that partial row as a full row; this is the measured result.
- Chrome interaction checks passed: inline focus and scroll retention, attention and search filters, empty recovery, bulk review scope, hidden selection counts, type-compatible bulk categories, duplicate-review blocking, uncategorized acknowledgement, simulated success, invalid amount recovery, editor draft protection, resize draft retention, and phone dialog category editing.
- WebKit passed inline category focus/scroll and details-panel editing checks. These are browser checks, not physical iPhone or iPad tests.
- Browser checks recorded no page JavaScript errors. Final screenshot loads made no external requests. The server binds only to loopback and exposes a fixed list of five prototype assets.
- Inspected both final screenshots. Source JavaScript syntax and Git whitespace checks pass.
- UX Engine's design checker recognizes all seven required design sections and reports a 157-degree accent/danger hue separation. Its placeholder rule also matches the existing Markdown links. That checker result is not a formal accessibility or STE certification.
- Installation check: all 24 files in the 15 portable skill folders match the extracted archive by hash. No Claude Code hooks were installed. No purchased skill source or purchase receipt was placed in the repository.
- Source-display revision: Chrome verified source visibility at dialog open and preservation after date, description, amount, type, and category edits. Notes survived unrelated edits. An unread amount remained blank and blocked the save simulation after bulk review and category acknowledgement. Correcting it restored complete totals while the original source still showed **Not read**. WebKit also passed source preservation after editing.
- Source-display revision: 752px, 390px, and 360px widths had no dialog or page overflow. Original source values were visible immediately. The 390x844 phone check also passed. Screenshots: `original-source.png`, `unread-source.png`, and `original-source-phone.png` in the same screenshot directory.
- Exception-only revision: Chrome verified that all three general review controls are absent and that a clean selected row can complete the save simulation without confirmation. Duplicate exclusion affects only the chosen row and changes totals correctly. Select all cannot reuse an earlier exclusion as a keep decision. Explicit keep decisions survive note edits but are cleared after changes to transaction identity fields. Original source values and notes stay intact. Unread amounts still block save until corrected or excluded.

Screenshots are local and ignored by Git:

- `output/screenshots/review-prototypes/inline.png`
- `output/screenshots/review-prototypes/focus.png`

Prototype limits: no parsing, storage, or native app integration. These prototypes cannot save a budget. Page reload resets edits. Initial phone space is more limited than desktop; other fields open through the description button. Production integration is recorded separately above.
