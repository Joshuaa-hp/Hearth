# Development handoff

Before Git or GitHub work, read [GITHUB-IDENTITY.md](GITHUB-IDENTITY.md). Joshua requires `Joshuaa-hp` for all commits and remote changes. Verify the account used by each tool. The connected GitHub tool previously used the wrong account.

For the new cross-platform app, start with [v2/README.md](v2/README.md) and [v2/STATUS.md](v2/STATUS.md). Its source is in `hearth/`. Its architecture and module contracts are in `docs/v2/`. The old app and household database remain separate. The notes below describe v1.

Hearth is a local Python HTTP server with SQLite storage and a vanilla JavaScript UI. Run `python app/server.py` or the Windows launcher. Install requirements in a virtual environment first. The server binds to 127.0.0.1:8765; no public deployment is configured.

## Current features

- Chase CSV and text PDF parsing, editable import preview, transfer/card payment exclusion, and refund accounting.
- Duplicate review flags, Select all, and Mark selected as reviewed based on Save checkboxes.
- Saved transaction category dropdowns, monthly plans, merchant rules, and persistent month history.
- CSV export, local PDF monthly summary, JSON backup, and revision recovery.
- Optimistic save conflicts, origin/host checks, request tokens, and a static file allowlist.

## Verification

Run `python -m unittest discover -s tests -v` and `node --check app/static/app.js`. Tests use synthetic data and temporary databases. Never use the household database for UI experiments. Stop test servers afterward.

## Privacy

Only the generic zero-target seed is versioned. A private app/seed.json takes precedence on initial database creation. Existing databases are never reseeded. Statements, local seeds, databases, reports, private historical notes, and exports are ignored. Keep new documentation free of real account numbers, amounts, names, and transaction details. Store project documentation under docs/.

## Future work

Improve import compatibility with reviewed examples; local OCR remains future work. Home-lab hosting is planned only after the local workflow is stable and authentication, encrypted transport, and backups are designed. The current server is for local use.

## Import safety and category hierarchy update

POST /api/import deduplicates selected source fingerprints against saved transactions and within a submitted batch. Generic save_state rejects increases in duplicate fingerprint counts so stale clients cannot reproduce the issue. Legitimate repeated source rows retain occurrence-specific fingerprints. Saved duplicate cleanup is explicit user review; household data is not automatically rewritten.

Categories now accept optional parent and archived fields; validation limits hierarchy to two levels of the same kind. Plans accept optional excluded IDs for month-only removal. Historical plans and transactions are preserved when archiving. The selected month persists in browser localStorage and import completion moves to an imported month. A fresh browser defaults to the previous month.

Run Python tests plus `node --test tests/test_ui.cjs`. Frontend tests exercise submission locking, month selection, archive history preservation, month-only removal, and duplicate cleanup. Browser checks used an isolated synthetic SQLite database. PDF spending summaries include all categories in two columns, with full names wrapping and extra pages as needed.

## Progress PDF and batch deletion

The PDF now uses CategoryProgress flowables in a splittable two-column layout for all income/expense categories, preserving full names and group totals. Amounts show planned and spent/received values; percentage and remaining/over-budget text supplements the bars. Red overflow and a planned-limit marker handle overspending; zero targets and net refunds have explicit labels. Standard categories fit two pages; expanded or long category names paginate.

POST /api/delete-transactions accepts revision, month, and optional ids (null clears the month). It validates all selected IDs belong to that month, uses optimistic save_state and recovery history, and returns the updated state. UI row selection spans filtered pages and is cleared when switching months. Clear month ignores filters. Tests cover scope, stale revisions, cross-month rejection, preserved plans, and successful reimport after deletion.

The user authorized a fresh-start reset of all active transactions. A private versioned JSON safety backup was saved in ignored data/ before reset; active transactions and import records were cleared while budget settings remained. Test deletions use a separate synthetic database.
