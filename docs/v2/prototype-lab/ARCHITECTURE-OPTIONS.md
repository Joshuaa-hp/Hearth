# Hearth review architecture and workspace options

Status: Proposed. This note does not change the app or its saved data.

Date: November 5, 2026.

Decision owner: Joshua, after the ten-prototype comparison.

Use this same note for the Impeccable and Hallmark builders. Each builder makes five concepts. The five main directions below give the comparison a common basis. The skill can change the design, but it must not change the financial rules or sample data.

## Recommendation

Keep the current React, TypeScript, domain, and local repository structure. Improve the import review inside that structure. Put draft changes in named functions. Derive counts, totals, category choices, and visible rows from one draft. Keep the saved budget separate from the draft.

Start with the complete ledger as the production baseline. Compare it with an issue desk, merchant batches, month sections, and a ledger with a source pane. These choices change how a person reviews records. They do not need five data models.

Do not add a server, runtime AI, bank integration, or shared database for this work. Do not replace snapshot storage to make a compact table. Household sharing remains a separate proposal.

## Basis and limits

I read the shared [brief](BRIEF.md), [integration contract](SHARED-CONTRACT.md), [product plan](../PRODUCT-PLAN.md), [architecture](../ARCHITECTURE.md), [contracts](../CONTRACTS.md), [design](../DESIGN.md), [README](../README.md), and [status](../STATUS.md). I inspected the current import, category, accounting, validation, and save code. I used no household statements or budget storage.

The November 5 brief and current source take priority over older text. For example, the old contract still describes a general reviewed flag. The current import uses specific issue decisions. Some older design text also describes the source editor as unfinished. It is present in the current source.

The facts below describe the inspected source. They are not new runtime test results. The proposals are design judgments. Physical-device support, large-import speed, and storage durability need their own tests.

## Current facts

| Area | Current behavior | Source |
| --- | --- | --- |
| Core data | Transactions have stable string IDs. Amounts are nonnegative integer cents. Type gives the budget effect. Categories have at most two levels. | `hearth/src/domain/types.ts`, `domain/validation.ts` |
| Import boundary | The local parser returns a preview. `prepareImport` makes a draft. `commitImport` makes a candidate budget. The repository saves that candidate. Parsing does not write the budget. | `hearth/src/import/types.ts`, `domain/import.ts` |
| Original source | Each draft row has a frozen original snapshot. It can contain the source line and parsed values. The editor shows it before editable fields. | `domain/import.ts`, `features/ImportRowDialog.tsx` |
| Saved source data | Saved transactions retain their fingerprint. They do not gain raw statement text, issue decisions, or the original draft snapshot. Import records retain the file name, hash, time, and parser version when available. | `domain/import.ts`, `domain/types.ts` |
| Duplicate checks | Fingerprints use the original source signature and occurrence count. Equal repeated rows can have different fingerprints. A saved matching fingerprint is blocked. A single row with a matching saved signature can also be blocked. Other similarities need a decision. | `domain/import.ts` |
| Issue decisions | Duplicate and type decisions bind to date, description, cents, type, and account. An identity-field change makes a prior decision invalid. Category and note changes do not. Exclusion clears decisions. | `domain/import.ts`, `features/Import.tsx` |
| Review rows | The desktop table uses a 56px row. Category is inline. Type is in the details dialog. Phone CSS hides Category. | `features/Import.tsx`, `styles/app.css` |
| Navigation | The list uses pages of 25 rows. Page controls appear below the table. The filtered hidden-selection count does not include rows on other pages. | `features/Import.tsx` |
| Category menu | `CategoryOptions` emits a flat set of options. Parents remain selectable. Child labels contain the full category path. The bulk menu has separate option code. | `components/UI.tsx`, `features/Import.tsx` |
| Text size | Global inputs start at 16px. Later compact-review rules set selects and some phone row text to 14px. The new brief requires 16px for body text and primary controls. | `styles/app.css` |
| Cross-month import | Selected row dates determine affected months. The save preview lists those months. The current selected month does not limit the import. | `features/Import.tsx` |
| Save protection | The app checks a saved revision. It keeps a valid failed-save candidate separately. It permits an unchanged retry against the same base revision. It blocks a different save while that candidate remains. | `App.tsx`, `storage/contracts.ts` |
| Storage | Browser storage uses IndexedDB. Native storage uses SQLite. The repository writes a snapshot and history atomically. Active storage is not encrypted by Hearth. Password-protected backup files are separate encrypted files. | `storage/repository.ts`, `storage/sqlite-repository.ts`, existing ADRs |

The first four design requests therefore need a focused review change. They do not require a new platform.

## Architecture choices

| Choice | Work and cost | Strength | Limit | Decision |
| --- | --- | --- | --- | --- |
| A. Add controls directly to the existing component | Small initial change. No new package or storage format. | Fast route to inline Type, grouped categories, and top navigation. | More event handlers would own linked rules. Row, dialog, and bulk edits can diverge. | Suitable for a small first patch if shared helpers contain the rules. |
| B. Add a small review command and projection layer | Moderate local refactor. Keep existing domain and repository APIs. | One rule path serves inline edits, details, bulk changes, and all review views. Pure functions are easy to test. | Needs clear boundaries. An oversized generic framework would remove the benefit. | Recommended next increment. |
| C. Replace snapshot storage with record tables and an event log | Large schema, backup, recovery, and migration project. | Could support later record-level queries or detailed change history. | Not needed for these controls. Adds risk to existing data and native storage. | Defer until measured scale or an accepted sharing design needs it. |

An event log records every change as a stored event. Hearth does not need one to provide draft Undo or a source pane. A reducer is a function that takes current state and an action, then returns new state. It is a suitable small tool when related event handlers become hard to follow. React documents this use of reducers. [React: Extracting state logic into a reducer](https://react.dev/learn/extracting-state-logic-into-a-reducer).

### Proposed boundaries

```text
Local file
   -> local parser
   -> immutable source records + editable review draft
        -> named draft commands
        -> derived review views
        -> preview of the exact candidate to save
   -> existing commitImport and validation
   -> existing revision-checked repository
   -> saved snapshot -> month, transactions, plan, reports
```

Keep financial rules in pure TypeScript modules. A pure function returns the same result for the same inputs. It has no storage, network, or UI side effects. Keep file reading, cancellation, focus, and repository calls in the application layer. Keep the table responsible for rendering and user input.

Possible files are `domain/import-review.ts`, `features/import/review-selectors.ts`, and a small `useImportSession` hook. These are proposed locations, not required new modules. Start by extracting the few helpers that multiple controls need. Do not create a universal transaction framework.

## Stable identity and source evidence

Use separate identifiers for separate purposes.

| Identifier | Purpose | Rule |
| --- | --- | --- |
| Transaction ID | Identifies one editable row and its saved transaction. | Keep it through edits, sorting, grouping, and save. Never use an array index as the ID. |
| Source occurrence fingerprint | Detects a source occurrence already saved. | Keep the original value through edits. Keep all legacy values unchanged. |
| File hash | Identifies a file import in its account context. | Use it as file evidence. It is not proof that every row was saved. |
| Draft session ID | Identifies the current review session. | Proposed, in memory. A session can contain more than one month. It is not the active budget month. |
| Issue ID or kind | Identifies the exact decision being made. | Current code uses issue kind. Add an issue ID only if multiple issues of one kind need separate decisions. |
| Account ID | Identifies an account independently of its nickname. | Future persisted change. It needs migration and backup work. Do not add it only in the UI and claim duplicate protection across renamed accounts. |

The current signature includes the account nickname, date, amount, parsed type, and normalized description. Its occurrence count preserves repeated source rows. Do not replace it with date plus amount. Do not regenerate it after a user changes Type. A corrected row must still be recognized when the same source returns.

A fingerprint is a duplicate guard. It is not proof of a bank transaction's identity. Different source layouts, account names, or inferred types can affect matching. Keep the distinction between an already-saved occurrence and a possible duplicate visible.

Original source means the parser's original output. It does not mean that extraction was correct. Show raw source text and original parsed values immediately when details open. If a value was not read, say **Not read**. If a raw line is unavailable, say so. Keep the user's note separate.

Freeze or copy source data at draft creation. Do not expose source fields through a generic row patch command. Preserve account context with the original source if account editing is added. The current source snapshot does not include the account nickname.

Do not start saving raw source text as part of this UI change. Durable source history would change retention, backup size, restore validation, and privacy promises. It needs a separate decision.

## Draft state, commands, and views

Keep three kinds of state separate:

1. **Saved budget:** the last confirmed repository snapshot and revision.
2. **Review draft:** editable row values, inclusion, immutable source, and issue decisions.
3. **View state:** search, filters, grouping, page, open source row, and keyboard focus.

Changing a filter must not change inclusion or discard edits. Changing a page must not change totals. Closing a details pane must not replace the original source. Reports continue to read the saved budget until the repository confirms a save.

For the first implementation, keep the existing row array. A map keyed by ID and a separate order list are optional later tools. Add them only if measurement shows a useful benefit. The production schema does not need to change.

### Proposed commands

| Command | Required effect |
| --- | --- |
| `ChangeKind(rowId, kind)` | Change Type. Retain the cents magnitude. Keep a compatible leaf category or clear an incompatible one. Update issue decisions as below. |
| `AssignCategory(rowIds, categoryId)` | Check leaf status, archive status, and type compatibility. Report changed and skipped counts for a batch. |
| `EditDetails(rowId, fields)` | Validate date, description, amount, and note. Never patch IDs, fingerprints, or original source. |
| `SetIncluded(rowIds, included)` | Keep already-saved rows excluded. Clear issue decisions on exclusion. |
| `ResolveIssue(rowId, issue, choice)` | Resolve only the specified issue for the current identity values. |
| `PreviewSave()` | Build a validated candidate and show its affected months and totals. Do not write storage. |
| `CommitPreview()` | Submit that candidate through the existing revision check. Reject an out-of-date preview. |

Generate IDs and timestamps outside a pure reducer. Pass them in when needed. Do not store a second mutable total beside the rows. A derived view, also called a projection, calculates what the screen needs from the current draft.

Useful shared projections are compatible category groups, rows with unresolved issues, filtered IDs, page IDs, counts outside the page, selected totals, month totals, and save blockers. Table, toolbar, and save preview must use the same calculations.

### Type changes

Use one transition function for inline Type and details Type.

| Transition | Category result | Amount and totals |
| --- | --- | --- |
| Expense to Refund, or Refund to Expense | Retain a valid expense leaf category. | Keep cents. Change the displayed sign and net-spending effect. |
| Expense or Refund to Income | Clear the expense category. | Keep cents. Move the amount to income. |
| Income to Expense or Refund | Clear the income category. | Keep cents. Move the amount to the chosen effect. |
| Any type to Transfer/payment | Clear the category. | Keep the transfer magnitude visible. Exclude it from budget income and spending. |
| Transfer/payment to another type | Start without a category. | Keep cents. Include it in the chosen total. |

Display expenses with a minus sign. Display income and refunds with a plus sign. Display transfers without a false income or spending sign. A positive display sign for a refund must not put the refund in income.

A deliberate inline Type change can also confirm a pending type issue for the resulting values. It cannot confirm a duplicate issue. Reopen a duplicate decision when Type changes. If the user accepts an uncertain type without changing it, provide **Use [current type]**. This is a specific decision. It is not a reviewed flag.

This confirmation behavior is a proposal. The current details editor keeps Type editing and **Use [type]** as separate actions. All ten prototypes should use the proposed behavior consistently so the comparison tests layout, not different rules.

Other identity-field changes must reopen affected decisions. Category and note edits preserve them. A change away from a value and back should not silently restore an old decision. Clearing the decision on the first identity edit makes this rule explicit.

## Leaf categories without data loss

A leaf category has no children. A parent with children is a heading. It is not a new assignment target. Test for children in the full category catalog, including archived children. Hiding a child must not turn its parent into a leaf.

Build one category-choice function for row edits, details, and bulk assignment. Refunds request expense choices. Transfers request no choices. Use parent IDs and category IDs for values. Names are display text.

For the menu, use nonselectable parent headings and child names alone:

```text
Needs a category

Home                 [heading]
  Rent               [choice]
  Utilities          [choice]
Food                 [heading]
  Groceries          [choice]
  Meals out          [choice]
Giving               [choice: it has no children]
```

A native `select` with `optgroup` provides grouped options. Put the parent name in the group label. Do not add a parent `option`. Do not disable the group, because that also disables its children. Use ordinary leaf options outside groups when there is no parent. [MDN: optgroup](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/optgroup).

Keep the full category path available in the accessible name or nearby detail. This distinguishes equal child names under different parents without repeating the parent in every option label.

The menu rule is not a storage migration:

- Preserve all existing parent category IDs, transactions, plans, rules, and archives.
- Preserve direct parent activity and targets in totals. Show existing parent assignments as **Existing assignment: Home** when needed. Do not replace them with an empty string because the menu has no parent option.
- When editing a saved record with a parent assignment, let unrelated edits preserve that assignment. Require a leaf only when the user changes the category. A read-only current-assignment line can sit beside a separate replacement picker.
- Keep archived assignments valid in history. Do not offer archived categories for new assignments. Use the same read-only preservation rule for an existing archived assignment.
- Do not silently move parent values to a new **General** child. Do not delete direct parent values. A future explicit migration needs a preview, a backup, and before/after total checks.

Existing merchant rules can target parents. Retain those rules in storage. For new draft rows, do not silently apply a parent rule. Show that its category needs an update, then let the user choose a leaf. A later rule-editor change can offer an explicit replacement. Do not change all historical transactions when a rule changes.

## Selection, range, and large imports

Make the distinction between included rows and visible rows explicit. The current Include checkbox controls saving. It is not a reviewed state.

Place range and navigation above the rows in every concept. Keep them visible while moving through the list. A synthetic example is:

```text
240 file rows · 226 new · 14 already saved
Showing 26–50 of 83 matching rows · Page 2 of 4
Previous   Page 2   Next
221 included · 20 on this page · 201 outside this page
```

These example numbers are not required fixture values. Every prototype must derive its real labels from the shared fixture.

Count selected rows outside the current page, not only outside the filter. If a design shows more detail, make the groups disjoint: on this page, on other matching pages, and outside the filter. Their sum must equal the selected total.

Use explicit scope labels such as **Include all new rows** and **Include this page**. If a batch operation follows inclusion, state that it affects all included compatible rows. If a concept adds a separate bulk-edit selection, use a different control and label. Do not make one unlabeled checkbox mean both save inclusion and a temporary batch.

Use a page size of 25 or 50 for the first production change. Show first and last visible positions even when there is only one page. Show **0 matching rows** for an empty filter. Clamp the page after edits or filtering. Preserve the active row by ID when a sort or category change moves it.

When an edited row leaves an issue filter, move focus to the next row or to the list heading. Announce the result without moving focus on each ordinary edit. Do not remount the whole table after a category change.

A continuous list is a valid comparison option. It needs a persistent total, loaded count, visible range, and a way to reach any part. Browser rendering that omits off-screen rows is called virtualization. Add it only after profiling and keyboard checks show a need. Pagination is adequate for the first 200-row acceptance case. That statement is a design choice, not a measured speed claim.

The source accepts up to 100,000 draft rows and validates a budget limit of 100,000 transactions. Those limits do not prove a smooth review at that size. Profile parsing, duplicate detection, filtering, preview generation, and save memory separately. Later work can move expensive parsing into a local worker while preserving cancellation and immutable parser output. A worker does not require a backend.

At phone widths, retain direct Type operation and 48px targets. Keep a one-line row. Use priority columns or a clearly bounded table region. If the table scrolls horizontally, keep the page itself within the viewport and show a clear cue. Avoid a permanent source pane that leaves no usable ledger width.

## Cross-month sessions and saving

An import session follows the file and row dates. It does not belong to one selected month. A month tab or section is a view filter. It must not silently limit the save.

Keep **All months** available. Show counts for each affected month. If a date edit moves a row to another month, update the month counts and show a short notice. Keep that row's ID, source, and other edits.

Before save, show each affected month with included count, income, net spending, and transfer count. State the complete save scope even if the screen currently shows one month. Keep one atomic candidate for the session. Do not perform a separate storage save for each month merely because the screen has month sections.

Use the current return rule after a real save: retain the active month if it was affected; otherwise open the latest affected month. Give a visible link to the other affected months.

The proposed preview should bind to a draft version and saved base revision. A data edit invalidates it. A page or filter change does not. Keep one candidate and one import attempt time for an unchanged failed-save retry. Do not reconstruct it with a new time while the app retains the failed candidate.

Handle these states separately:

| State | Meaning and action |
| --- | --- |
| Draft | Edits exist in memory. They are not saved. |
| Blocked preview | Show each specific blocker and a route to its rows. |
| Ready preview | Show the exact included rows, exclusions, months, and totals. |
| Saving | Prevent repeated submission and further candidate edits. |
| Saved | Show success only after the repository confirms the commit. |
| Failed save | Keep the draft and retained recovery candidate. Show retry or recovery actions allowed by the existing save layer. |
| Stale base revision | Require reload and review. Do not silently merge or overwrite. |
| Uncertain native result | Reload and inspect the stored revision before retry. Do not repeat the write automatically. |

## Decision rules shared by all ten prototypes

| Condition | Required behavior |
| --- | --- |
| Clean included row | No confirmation checkbox. It can be saved. |
| Already-saved source occurrence | Keep excluded and explain why. Include all cannot override it. |
| Possible duplicate | Show matching evidence. Require **Keep as separate** or **Exclude row**. Equal repeated purchases must remain possible. |
| Uncertain Type | Require a specific Type choice or **Use [current type]**. Exclusion is also allowed. |
| Missing category | Keep the amount in totals. Require one explicit save-preview acknowledgement if the user leaves it missing. |
| Unknown amount or date | Show **Not read**. Do not turn it into zero or invent a value. Do not show complete totals for unread included amounts. |
| Production unread source line | Keep the whole-file save block. The current parser path does not support partial unread-row repair. |
| Fictional partial-value sample | If the shared fixture provides one, label correction or exclusion as simulated prototype behavior. Preserve its original unread value. Do not claim production parser support. |
| Type or identity edit | Update signs, totals, compatibility, and affected decisions together. Never change the original source or fingerprint. |
| Bulk category change | Affect compatible leaf assignments only. Show exact changed and skipped counts. Never resolve a duplicate issue as a side effect. |
| Save simulation | Say **Simulated save**. Do not claim budget persistence. Provide an explicit simulated failure state. |

No prototype may access production storage or import production budget modules. Implement the simulated rules in prototype code. Each concept must use `createSample()` from the shared fixture. It supplies 64 rows: 60 in September and four in October. Keep its source objects immutable. Reload or **Reset sample** restores the fixture. A source edit means editing the draft values shown next to the source, not changing source evidence.

## Five main workspace directions

All sketch counts are illustrative. The working prototypes must derive exact counts from the shared 64-row fixture.

### 1. Complete ledger

Lead with the full list. Put count, range, page controls, search, and issue filters directly above it. Use one shared details drawer for source and less common edits. Keep Type and Category inline.

```text
Review transactions             Included totals
All | Needs attention | Included       Search
Showing 26–50 of 240     Previous  Page 2/10  Next
Include  Date  Description  Type  Amount  Category
... compact rows ...
221 included · 201 outside this page       Preview save
```

Best for a person who scans a statement in order. It makes coverage and record location easy to understand. Its main cost is that users must notice the specific exceptions among routine rows. Use it as the baseline for timing and error comparisons.

### 2. Issue desk

Lead with small counted issue filters: possible duplicates, Type decisions, and missing categories. Keep **All rows** equally reachable. Show only the chosen issue list below, using the same compact row structure.

```text
All 240 | Duplicates 4 | Type 3 | Category 18
Type decisions · Showing 1–3 of 3
Include  Description  Type  Amount  Category  Decision
... compact rows ...
No Type decisions remain. Open All rows or next issue.
```

Best for a mostly correct import with a few exceptions. Its risk is false completion: finishing issues does not prove the user checked every source row. Say **No unresolved issues**, not **All transactions verified**. Keep the total, exclusions, and All rows route visible.

### 3. Merchant batches

Group repeated descriptions under counted headings. Expand a group into individual one-line rows. Offer a group category operation with a clear count. Keep per-row Type, inclusion, amounts, and source access.

```text
All rows 240 | Merchant groups 68     Search
Market Lane · 12 rows · 10 included       Expand
  Include  Date  Description  Type  Amount  Category
  ... compact rows ...
Assign Groceries to 10 compatible included rows
```

Best for fast category work across repeat merchants. Its risk is overgeneralization. One merchant can have expenses, refunds, and different purposes. Start with exact or clearly disclosed local grouping. A group is a view, not a permanent merchant identity. Show each row before a consequential decision. Do not offer group **Keep as separate**.

### 4. Month sections

Make cross-month scope the organizing idea. Show **All months** and counted month sections. Each section uses the same row columns and its own visible range. A persistent save area shows the full session count.

```text
This file affects September and October
All months 240 | September 14 | October 226
September · 14 included · Showing 1–14 of 14
... compact rows ...
October · 207 included · Showing 1–25 of 226
... compact rows ...
Save preview covers both months
```

Best when statement cycles cross calendar boundaries. Its risk is that a user saves while forgetting another section. Show session-wide inclusion and month totals in the preview. A section's navigation must not alter the other sections' draft rows.

### 5. Ledger with source pane

Keep the ledger and its position visible while a selected row's source appears beside it. Put original text and parsed values at the top of the pane. Put issue choices and editable details below. Type and Category remain inline in the ledger.

```text
Showing 26–50 of 240      Previous  Next
Compact ledger                | Original from file
  ... active row ...          | Raw text + parsed values
  ... more rows ...           | Specific issue decision
                              | Other edits + separate note
```

Best for careful comparison with extracted source text. Its cost is width. Use a drawer or full-width sheet on a phone. Do not shrink the ledger controls to keep two panes open. Pane navigation must preserve unsaved edits or request a clear discard choice.

## Three reserve patterns

These are alternatives if a builder needs a sharper contrast. They must still meet the shared brief.

| Pattern | Main interaction | Benefit | Main risk |
| --- | --- | --- | --- |
| Continuous ledger with a range rail | One bounded scrolling list with a persistent range and jump-to-row control. | Keeps a long visual sequence and removes page breaks. | Easy to hide scope or lose keyboard position. Requires clear counts and focus checks. |
| Review passes | Choose a Type pass, a Category pass, or an Exceptions pass over the same rows. Keep both inline controls present in every pass. | Reduces competing attention without changing the data model. | Can imply a required wizard or verified completion. Permit free movement and use precise status text. |
| Fixed work batches | Review named ranges such as rows 1–25, 26–50, and 51–75. Show counts and unresolved issues for each range. | Creates clear stopping points in a large file. | Can create another reviewed checkbox in disguise. Count actual issues and edits; do not award a generic completion mark. |

## Rules and future reuse

Keep merchant rules separate from one-off assignments. Applying a category to ten draft rows should not create a permanent rule. A future **Remember this category** action must show its match text, target leaf, type scope, and affected sample rows before confirmation.

The current importer applies the first matching compatible non-archived rule. Preserve that precedence until an explicit rule-management change defines another order. Do not add silent fuzzy merchant rules as part of a grouping design. Group labels and search normalization can remain temporary view functions.

Reusable local account choices are a useful later increment. They should preserve a selected account's nickname and bank/card type together. A stable account ID needs a versioned contract and a duplicate-compatibility strategy. It must not rewrite old occurrence fingerprints. No account credentials or bank connection are needed.

## Persistence, backup, native, and sharing limits

Keep the existing repository API and atomic revision checks. Keep validation at the save boundary even when the UI prevents an invalid choice. Use the existing backup and unsaved-recovery formats. Do not add new persisted fields without updating validation, migration, restore preview, and both storage adapters.

Draft resume after closing the app is not part of the present prototype. If requested later, store drafts separately from the saved budget. Give them their own version, retention policy, and resume/discard flow. Do not put raw statement text in ordinary backups by accident. A draft store must not weaken the failed-save recovery policy.

Encrypted backups protect exported backup contents. They do not encrypt active IndexedDB or SQLite storage. Continue to state that limit. Browser history in the same database is not protection against clearing that database. Keep a stable production origin. The prototype server must use separate routes or storage-free pages and must never open the household budget store.

Native builds still need checks for picker behavior, safe areas, keyboard overlap, Back actions, save interruption, share destinations, and physical-device use. A new table design can reuse the current platform shell, but a web screenshot does not prove those checks.

Household sharing is planned and unimplemented. Do not add an invite button, member badge, presence indicator, or claimed shared save to these prototypes. Stable transaction IDs, clear commands, and a distinct base revision will help later work. They do not provide a permission system, encrypted sync, or conflict resolution.

Do not implement a generic synchronization engine now. Revisit accounts, shared row identity, permitted months, conflicts, and key recovery when the separate household proposal enters implementation.

## Delivery path and evidence

1. Complete the ten memory-only concepts with the shared fixture. Keep the same required interactions and data rules.
2. Compare the five workflow families. Record navigation errors, unnecessary dialog opens, lost position, and unclear save scope. Prefer evidence over visual novelty.
3. Choose one main workspace. Keep useful secondary views only if they solve a distinct task.
4. In production, first add the shared leaf-choice helper, inline Type command, and top range controls. Keep storage and parser behavior unchanged.
5. Extract shared draft commands and projections as those controls need them. Remove duplicate rule logic from the row, dialog, and bulk paths.
6. Verify category preservation, issue invalidation, source immutability, hidden selection, cross-month totals, failed saves, and duplicate guards with synthetic data.
7. Measure larger files before adding workers, virtual rows, record-level storage, or a new state library.

Use these scenarios in the common comparison:

| Scenario | Expected result |
| --- | --- |
| Change a categorized expense to refund | Same cents and expense leaf. New sign and net-spending effect. Original source unchanged. |
| Change it to income, then transfer | Incompatible category clears. Income and spending totals update. Transfer has no category. |
| Change Type after a duplicate decision | The duplicate needs a new decision. The Type action does not approve it. |
| Edit note or category after a decision | The decision stays valid. |
| Include all with a saved source occurrence present | The saved occurrence remains excluded. |
| Navigate while a filter hides selected rows | Edits remain. Counts explain all included rows outside the current page. |
| Show a parent with children | The parent is only a heading. Children use child-only labels. Existing stored parent assignments remain intact. |
| Edit a date into another month | Row identity and source remain. Month counts and save scope update. |
| Open source details after several edits | Original text and parsed values match the untouched fixture. Note remains separate. |
| Simulate failure or double submission | No false success. The draft remains. One simulated result at most. |
| Reset or reload | The same pristine fictional sample returns. No production data is read or written. |

For production integration, retain the existing unit and browser coverage. Add tests for the new rules rather than tests that only repeat a rendering function. Test 200 rows for the acceptance case. Use larger synthetic sets for measured performance. Test keyboard focus, zoom, phone widths, and long descriptions separately.

This note proposes the path. It does not certify those checks or approve a production migration.
