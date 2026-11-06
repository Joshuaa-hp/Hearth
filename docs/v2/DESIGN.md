# Hearth v2 interface design

Status: implementation specification. See [PRODUCT-PLAN.md](PRODUCT-PLAN.md) for scope.

## Navigation and shell

Use four main destinations: **Month**, **Transactions**, **Plan**, and **Settings**. Import is a primary action. It is not a fifth destination. Keep the active month in the page header. Use the same month for all three budget screens.

On phones, use a fixed bottom bar with an icon and visible text for all four destinations. Add bottom space for the bar and the device safe area. On wider screens, use a 216-pixel side rail. At 768 pixels, permit a compact rail only when content still fits. Main content must not sit beneath navigation.

Use one main heading per page. Use a short subtitle only when it explains a task. Do not repeat slogans, breadcrumbs, privacy notes, or lengthy rules on every page. Put detail behind labelled help or in Settings.

## Brand and type

| Token | Value or rule |
| --- | --- |
| Page | Warm cream `#F7F5EF` |
| Surface | White `#FFFFFF` |
| Main green | `#285D4F` |
| Dark ink | `#203C32` |
| Secondary text | `#52675D` |
| Border | `#DCE3D9` |
| Soft green | `#E8EFE3` |
| Caution | Dark brown text on pale amber |
| Error | Dark red text with an error label |
| Heading face | Local Georgia or a system serif |
| Body face | System sans serif. No font download. |
| Body and controls | 16px minimum; 1.5 line height for body copy |
| Supporting text | 14px minimum; never use it for a main control |
| Page heading | 32px phone; 40px desktop; regular serif weight |
| Amount | Tabular numerals; do not rely on color for the type |
| Spacing | 4, 8, 12, 16, 24, 32, 48px |
| Card | 16px phone padding; 24px desktop padding; 16px radius |
| Controls | 48px minimum height; explicit text labels |

Check the final text and background combinations for contrast. Do not infer compliance from this token table. Use a clear 3px focus outline. Respect reduced motion. Do not add decorative animation.

## First open

Show a quiet welcome card with the Hearth mark and a single short explanation. Primary: **Start my budget**. Secondary: **Restore a backup**. Show the local storage warning before either path saves data. Offer no sign-in or account-number field.

Start opens the previous calendar month with zero amounts and generic categories. Remember the last selected month after that. It does not invent household targets. The empty Month screen has **Import transactions** as its primary action and **Add a transaction** as its secondary action. Put **Set monthly targets** near the empty plan state.

When a month has no transactions and no income or expense targets, show one short empty-state panel. Hide zero summary cards and repeated empty sections. Keep manual entry, monthly targets, and the monthly PDF action available. If a starting balance exists, keep its calculation in a disclosure.

A sample preview is optional. It must say **Sample budget** on every screen. Keep its data in memory. Never copy it to a real budget without a separate explicit action.

## Month

Show three figures: **Spending left**, **Income**, and **Net spending**. Explain the spending-left calculation in a help disclosure. Keep the full budget-balance calculation below a **Month details** disclosure.

Show top-level expense groups as readable progress rows. Each row has name, spent, planned, and remaining or over amount. A zero target says **No target**. Refund totals can be negative. Bars use labels as well as color. Group expansion shows general and child rows.

Show one category warning when rows need a category. Its action opens Transactions with that filter. Show at most five recent transactions. Put **Monthly report** in a secondary action menu or low-priority row. Avoid a panel for each formula or instruction.

## Transactions

Primary action: **Add transaction**. Put **Import file** next to it as a secondary action. Search is full width on a phone. A labelled filter covers all activity, needs category, income, expense, refund, and transfer.

Phone rows are cards or stacked list rows. Show description and amount first. Show date, category, and account below. Open Edit from a labelled button or the description. Do not squeeze a desktop table onto a phone. Desktop can use a table with a dedicated amount column.

The add/edit form uses date, positive amount, description, type, category, account nickname, and optional note. Type choices are Expense, Income, Refund, and Transfer / payment. Explain refunds and transfers beside the type field. Show no category control for transfers. Keep invalid fields and entered values visible after an error.

Selection begins with **Select transactions**. In selection mode, show checkboxes, the selected count, **Select all filtered**, **Clear**, and **Delete selected**. Keep selection within the active month. Count hidden selections and say **N selected, including X hidden** when needed. Changing month clears selection.

Deletion confirmation states the exact count, month, and scope. Confirm uses **Delete N transactions**, not Continue. Cancel receives initial focus. Put **Clear this month** inside a danger disclosure in Settings or the Transactions action menu. It must say that filters do not limit it. Keep the plan, rules, and categories. Use local recovery when available. Do not promise an undo after app storage is lost.

## Import: file, review, save

Use a visible three-step indicator: **1 File**, **2 Review**, **3 Saved**. Keep selected file contents local. At File, request account nickname and account type. Show statement ending date only for PDF when needed. File picker text states supported formats and limits. **Review file** is the sole primary action.

At Review, show selected count, income total, net spending total, and transfer count in a compact summary. Unsupported or malformed data must not look ready to save. Unread source lines remain visible in an error section and block the whole import. The full extracted PDF text can stay in a separate disclosure.

Routine filename, account, date range, and Choose another file controls are inside **File details**, closed by default. **Back to transactions** remains visible beside it. Routine parser notices use a compact disclosure with a visible PDF or CSV check summary. Keep **Select all** and **Clear selection** visible. Selection covers all new rows, including filtered rows and other pages. Already saved rows cannot be selected. Put bulk category assignment inside **Change selected rows** with the selection-scope explanation.

Default to new rows. Saved duplicates start excluded. Explain the reason on each flagged row. A possible match is a warning, not proof. Allow legitimate repeated rows when their source occurrence differs.

Review filters: **All**, **Needs attention**, and **Selected**. Keep row controls stable when changing category. Bulk category assignment affects selected compatible types only. Its summary states how many rows changed. Do not silently apply an expense category to income.

Joshua selected Hallmark's Whole Ledger. Use one 56px row per transaction and 48px controls. Desktop columns show Include, Date, Description, Type, Amount, and Category. Type and Category are editable within each row. Category parents are group headings; choices show child names only. Standalone categories remain choices. Preserve an existing parent or archived assignment as a disabled current value until the user changes it. Do not delete categories or old assignments.

Put the row range, total count, Previous, page menu, and Next above the table. Keep the production page size at 25. State how many selected rows are outside the current page, including filtered rows. Use a bounded table with a sticky header. On phones, hide Date and use a labelled filter menu. Keep Type inline. Show a scroll instruction for Amount and Category; do not hide these columns. Prevent horizontal overflow of the page itself. Put File details and Back to transactions below the table.

Open the description to edit all fields in a modal. Show **Original from file**, the raw extraction line, and original parsed date, amount, and type above the editable fields. Preserve this immutable snapshot in the draft only. Keep Note in a separate disclosure. Do not show a generic review checkbox, Reviewed column, or bulk review action. Possible duplicates require **Keep as separate** or **Exclude row**. Changing Type resolves only its uncertain-Type issue. The editor also offers **Use [type]** to accept an unchanged uncertain type. Changes to date, description, amount, type, or account invalidate earlier duplicate decisions. Category and note changes preserve decisions. Exclusion clears them. Missing categories can remain only with an explicit acknowledgement; the totals still include them.

Place a sticky review footer above the bottom navigation. Show selected count and **Preview save**. The save dialog shows affected months and totals, then **Save N transactions**. Disable the final save for unread source rows, unresolved specific issues, unacknowledged missing categories, or an active save. Retain the draft after a failed save and close the preview to show recovery controls. Do not discard a draft when switching the filter. Keep category focus and scroll position; if a completed row leaves Needs attention, focus the next visible description.

After success, show added and skipped counts. Open an imported month. Keep the current month if it was in the import; otherwise use the latest imported month. Link to Transactions. Do not state that a PDF was reconciled unless the parser checked all required totals.

## Plan and categories

Primary action: **Save plan**. Show unsaved state next to it. Put **Copy previous targets** in a secondary action. Confirm replacement if this month has edits. Keep starting balance separate and explicit. Copying targets must not imply that the starting balance is correct.

Show Expenses and Income as separate sections. Use expandable top-level groups. Each group total is read-only. A group with children has editable subcategory rows and no General target input. A category without children has one editable target row. Keep previously saved parent targets and direct activity in the totals. Show those prior amounts in a read-only note. Sum each target once.

An overflow action can remove a row from this month. Zero the target and retain its actual activity. Show rows with actual activity even when removed or archived. Link **Manage categories** to Settings. Category management supports name, type, parent, and archive. Limit hierarchy to two same-type levels. Do not hide history after archive.

## Reports, backup, and restore

The monthly PDF uses saved data for the selected month. It includes summary, all income and expense categories, planned and actual amounts, and category paths. Mark overspending in text. Paginate instead of cutting off long names or added categories. CSV contains each saved transaction for that month.

Settings has one **Your data** section with **Export backup**, **Restore backup**, and a short storage explanation. Show the last successful backup request time as a reminder only. The app cannot verify where the user kept the file. Give a full backup a distinct label from the monthly report.

Restore first validates and previews version, month range, and transaction count. Say that restore replaces the current budget. Recommend exporting the current budget first. A password field appears only for encrypted backups. Never persist a backup password. Reject wrong passwords, damaged files, and unsupported versions before replacement.

## Access and state checks

- All icon buttons have accessible names. Main navigation exposes the current page.
- Each input has a visible label. Errors link to their field and use an alert region.
- Dialogs trap focus, support Escape, and return focus to the initiating control.
- Status messages announce save results without moving focus on every category edit.
- Keyboard users can finish the import and edit flows. Pointer users do not need hover.
- At 200% zoom, content reflows. At 360px width, controls and long names wrap.
- A sticky footer does not cover the last row, focused control, or keyboard input.
- Loading, empty, error, unsaved, saving, and saved states use clear text.

Use [VERIFICATION.md](VERIFICATION.md) to record evidence. A design target is not a completed test.

## Character

World: household ledgers, monthly plans, shared time. Keep the existing warm and quiet brand. The serif title provides contrast with the compact transaction list. Do not add decorative panels around each row.

## Typography

Use local Georgia with a serif fallback for headings. Use the existing system stack `-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` for text. No remote font requests. Heading 40px desktop and 32px phone; controls 16px; supporting labels 14px. Amounts use the body face with tabular numerals.

## Color

Retain the brand table above. Accent `--green: #285D4F`, danger `--danger: #963D31`; the hue difference exceeds 40 degrees. Existing warning text is `#705120` on `#FAF1DF`; existing error text is `#8D392C` on `#FFF0EB`. The prototype uses these source CSS values. White labels on the green action have 7.58:1 contrast. Green text on cream has 6.96:1 contrast.

## Shape

Retain 16px surface radius, 10px button radius, 9px input radius, and 6px status radius from the app. Borders are the primary separator. Do not add decorative shadows.

## Spacing

Use the existing 4px base and 4/8/12/16/24/32/48px scale. The review prototype adds a 56px row height: a 48px control plus 4px above and below. This supports the requested one-line desktop rows without reducing the control height.

## Interaction states

Hover: use a light mix of the existing soft green and white. Focus: retain the existing 3px `#A66128` outline. Active: use the soft green. Disabled: 50% opacity and an adjacent reason. Respect reduced motion; no animation is required.

## Status and badges

- Ready: secondary text `#52675D` on soft green `#E8EFE3`, 5.17:1.
- Error: danger `#963D31` on white, 6.98:1.
- Every state also has text or a checkbox label. Color alone never communicates review status.

Joshua first selected compact review Option A, then selected Hallmark's Whole Ledger. Both selections are now integrated. See [REVIEW-PROTOTYPES.md](REVIEW-PROTOTYPES.md) and [Whole Ledger integration](prototype-lab/WHOLE-LEDGER-INTEGRATION.md). The details dialog shows the original extraction line and original parsed values above the editable fields, with no disclosure. Keep an immutable snapshot separate from edits. Unknown source values say **Not read**. Source metadata must not replace the optional note.

The chosen design removes generic per-row review confirmation. Do not show a Reviewed column or a bulk review action. Clean rows need no confirmation. A possible duplicate shows the matching source and asks **Keep as separate** or **Exclude row**. The standalone prototype permits correction of a fictional unknown amount. Production keeps its stricter whole-file block for unread lines. Source fingerprints and exact duplicate checks remain in the domain logic.
