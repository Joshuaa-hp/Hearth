# Development handoff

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
