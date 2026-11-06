# Impeccable verification

Date: November 5, 2026.

## Result

Five working routes use the unchanged shared fictional fixture. Each route provides access to all 64 rows. Changes stay in memory. Save is a simulation.

| Route | Name | First desktop row |
| --- | --- | --- |
| `http://127.0.0.1:4176/impeccable/?concept=1` | Open Ledger | y394 |
| `http://127.0.0.1:4176/impeccable/?concept=2` | Exception Desk | y394 |
| `http://127.0.0.1:4176/impeccable/?concept=3` | Merchant Workbench | About y506 |
| `http://127.0.0.1:4176/impeccable/?concept=4` | Month Journey | About y501 |
| `http://127.0.0.1:4176/impeccable/?concept=5` | Source Studio | y394 |

The row positions use a 1440×1000 viewport. Merchant and month controls account for their added height.

## Browser checks

Used the existing Playwright package in `hearth/node_modules`. Used installed Chrome in new isolated browser contexts. No household browser profile was opened.

Run from the workspace:

```powershell
& 'C:\Program Files\nodejs\node.exe' 'prototypes\review-lab\impeccable\check.mjs'
& 'C:\Program Files\nodejs\node.exe' 'prototypes\review-lab\impeccable\extra-check.mjs'
```

Both scripts pass for all five concepts. Results are in `verification.json` and `extra-verification.json`.

Checks cover:

- All 64 row IDs through top page controls and All rows.
- Desktop rows at 56px. Native Type and Category controls remain in each row.
- Page width at 360, 390, 768, 1024, and 1440px. No document-wide horizontal overflow.
- Type operation in the initial phone table region.
- Expense-to-Refund category preservation. Income compatibility. Transfer category removal.
- Signed amounts and recalculated selected totals.
- Unknown Income and Refund totals marked incomplete. Unknown transfers still block save.
- Nonselectable category parents and child-only option labels.
- Retained row DOM identity during a Type change.
- Selected scope outside the current page and filter.
- Already-saved source occurrence excluded after Select all new.
- Immutable raw source and parsed values after description, date, amount, and Type edits.
- Separate notes retained after edits. Unapplied editor fields retained after navigation.
- Specific duplicate decisions retained after a category edit and reopened after Type changes.
- Deliberate inline Type choice resolves its Type issue. The existing-type confirmation remains available.
- A date edit updates counted month sections and affected save months.
- Unknown amounts and unresolved issues block the final simulation.
- Reset returns the fixture without duplicate DOM rows.
- Empty filters provide a working Clear filters action.
- Explicit simulated failure, retained draft, and successful simulation retry.
- Escape closes a modal. A removed filtered row gets a connected return-focus target.
- No browser page errors in the main interaction run.
- Runtime requests remain on loopback. No external service or production storage is used.

The first return-focus test for Merchant Workbench needed All rows before opening Garden supplies. The corrected test selects that scope explicitly. No runtime change was needed for this test setup.

## Rendered review

Captured all five concepts at desktop and phone widths. Opened every final image. Additional captures show original unread source, blocked save preview, and empty-filter recovery.

Files are under `screenshots/`:

- `concept-1-desktop.png` through `concept-5-desktop.png`.
- `concept-1-mobile.png` through `concept-5-mobile.png`.
- `source-desktop.png` and `source-mobile.png`.
- `blocked-preview-desktop.png` and `blocked-preview-mobile.png`.
- `empty-desktop.png`.

The first render showed a sticky save bar over the table and phone navigation. The final layout puts the save area after the workspace. The desktop header was reduced after root review. The main ledger now shows rows much sooner.

Root identified a possible lost-focus case from its independent review. The equivalent Impeccable case was fixed. A dialog now returns focus to a connected trigger, the next visible description, or the active filter. The four dialog concepts pass that check.

## Skill and limits

Read installed Impeccable v4.8.0 at the assigned pinned commit. The first context invocation did not return context. Sent the required fallback notice. Read the project documents directly. A later bounded installation diagnosis found that the invocation had set an internal probe flag. That flag blocked first-run engine installation. The normal documented command now succeeds. Engine 0.1.18 is installed and its SHA-256 matches the shipped manifest. A local detector pass reports only the cream-palette warning. The fixed brief requires that brand color. No warning-free detector pass is claimed. See `LAUNCHER-DIAGNOSIS.md` for exact commands and output. No prototype source changed during that diagnosis.

No additional agent was spawned. The task assigns independent integration review to root. No shipped Impeccable reviewer verdict is claimed.

These checks use Chrome. Screen-reader use, physical devices, native shells, real parsing, production storage, and large-import performance were not tested. These prototypes do not implement sharing or persistence. They do not change production unread-file blocking. No formal STE compliance check is claimed.
