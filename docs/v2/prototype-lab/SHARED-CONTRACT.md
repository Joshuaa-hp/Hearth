# Prototype integration contract

All ten concepts use the same fixture and rules. This supplements BRIEF.md.

## URLs and files

- Impeccable: `prototypes/review-lab/impeccable/index.html?concept=1` through `?concept=5`.
- Hallmark: `prototypes/review-lab/hallmark/index.html?concept=1` through `?concept=5`.
- A concept can use its own HTML file instead if necessary; provide a small `manifest.json` with five `{ id, name, description, path }` entries. Paths resolve from the lab root. Root owns the gallery and server.
- Root will serve this folder on loopback port 4176. Use relative runtime assets. A bundled mark is at `../shared/hearth.svg`.
- Script and stylesheet files are local. Do not use an external CDN, font, image, analytics request, API, persistence, or production budget code.

## Fixture

Import `{ categories, createSample, money, kindLabels }` from `../shared/fixture.js` (adjust depth if nested). `createSample()` returns 64 editable rows with immutable `source` objects. It includes 60 September rows, 4 October rows, a duplicate pair, an uncertain type, an unread amount, one already-saved occurrence, and ordinary income/refund/transfer/expense rows. This is fictional data and must be identified as such. Do not change it independently for one skill.

Row fields: `id`, `date`, `description`, `cents`, `kind`, `categoryId`, `included`, `alreadySaved`, `issue`, `duplicateOf`, `decision`, `note`, `source`. Type is `kind`; money is integer cents; null cents is unknown and must not become zero. `source` has `raw`, `date`, `description`, `cents`, `kind`, `account`, `file`, `line`.

Only leaf categories are selectable. Use native `optgroup` or an equally accessible grouped chooser. The leaf's name is the option label; do not repeat the parent in each option. Parent headings are nonselectable. Income sees income leaves. Expense/refund see expense leaves. Transfer has no category. Changing type clears an incompatible category and updates totals. Known saved rows stay excluded.

A deliberate inline Type change may resolve that row's type issue for the new values. It must not resolve a possible-duplicate issue. Reopen a duplicate decision when Type changes. Keep a separate **Use [current type]** action for an uncertain type the user accepts without changing it. Preserve a compatible leaf category when switching Expense and Refund. Clear it for incompatible kinds or Transfer/payment. Recompute signs and totals from unchanged integer-cent magnitudes.

## Interactions and verification hooks

Each visible transaction row has `data-row-id` with the fixture ID. Its Type control has `data-field="kind"` and Category has `data-field="category"`. Prefer native selects. Include controls have `data-field="include"`. Expose readable labels and use semantic table rows where appropriate. Support keyboard activation and visible focus. Keep DOM identity and scroll stable for routine edits. Announce updated counts without moving the user to the page top.

Use a top navigation region `aria-label="Transaction navigation"`. Show total and visible range. Keep a route to every row and show off-screen selected counts. Filter/search must not silently drop selection. A no-results state has a clear-filters action. A reset action restores the original sample. A save preview states that no real budget will be saved. Its totals include only selected new rows, exclude transfers, and subtract refunds from expenses. Unread amounts keep totals incomplete until corrected or excluded in the simulation. Confirm that this is a prototype capability; production still blocks unread files.

Details show the original source immediately. Editing description/date/amount/type never changes it. Notes survive edits. Keep/exclude decisions are specific to a row. No generic reviewed checkbox. A type decision uses the chosen type. Changing source identity invalidates old decisions. A simulated save must not succeed with unresolved selected issues.

## Shared architecture directions

The architect supplied these exact directions to both builders:

1. Complete ledger: one compact table, strong top range/page controls, optional source drawer.
2. Issue desk: specific exception counts lead into the same one-line ledger; always show how to reach All rows.
3. Merchant batches: group repeated descriptions for category work; retain individual Type and per-row exceptions.
4. Month sections: a cross-month session with counted month sections and one save preview for all included rows.
5. Ledger plus source pane: stable rows beside immediately visible immutable source; pane stacks only outside the row on a phone.

All five keep Type and leaf Category inline, show selected rows outside the visible page/filter, and use specific duplicate/type decisions. Keep React/domain/repository boundaries. Add a draft-command layer and shared derived views only where needed; no framework or storage rewrite. Builders may interpret these five directions using their assigned skill. Their visual and interaction choices must be meaningfully different.
