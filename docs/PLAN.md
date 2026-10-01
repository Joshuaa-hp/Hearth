# Product plan

## Purpose and constraints

Reduce the one-to-three-hour task of typing monthly transactions into a budget. Preserve familiar household categories while offering a quieter interface. Parsing is the first priority, followed by fast corrections, manual entry, and monthly planning. Keep financial data local; no third-party parsing service or public deployment. All project work lives in Finances and documentation in docs.

## Implemented first version

- Local Python server, SQLite persistence, and a responsive browser interface with no frontend build step.
- Workbook category/target seed, separate monthly plans, copy previous plan, household notes.
- Chase CSV parsing, provisional local PDF extraction with extracted-text inspection.
- Import preview with editable rows, bulk categories, review confirmation, duplicate flags, and exact-file checks.
- Merchant substring rules, uncategorized review, manual entry/edit/delete, search, filtering, pagination.
- Explicit refunds and transfers/card payments to avoid common double-counting mistakes.
- CSV export, JSON backup, recent-save history, recovery command, Windows launcher.

## Next: validate with the household's actual statements

1. Locally test one checking CSV, one credit-card CSV, and their corresponding PDFs.
2. Compare counts, signed totals, posted dates, and the statement's section totals. Check card payments, returns, ACH transfers, Zelle, checks, and split descriptions.
3. Add synthetic regression fixtures matching observed layouts. Never commit real statements to a shareable repository.
4. Add section-total reconciliation to PDF review. Prefer a clear unsupported-format error over uncertain silent acceptance.
5. Review duplicate transportation categories and how savings contributions should appear in the household budget.
6. Tune category rules after one month of review. Decide whether split transactions or reusable recurring reminders are necessary based on actual use.

## Later: home lab

When the local workflow is fine-tuned and ready to ship, host it on a home-lab machine so another household device can access it at any time. This is recorded intent, not authorization to expose the current server now.

Before hosting:

- Replace the development HTTP server with a suitable maintained application server.
- Add real authentication, user sessions, CSRF protection for that deployment, and authorization for both household members.
- Use HTTPS through a reverse proxy and choose private LAN/VPN access. Do not expose an unauthenticated port to the Internet.
- Replace the single JSON-state record with normalized tables if concurrency or household history grows. Keep a migration plan for existing records and integer cents.
- Set up encrypted off-machine backups, test restores, use persistent storage, and run the service with restart-on-boot supervision.
- Revisit request sizes, PDF parser isolation/resource limits, and large-import UX.
- Test phones/tablets and concurrent edits by both users.

Electron packaging is optional if a desktop shell adds value later. The browser UI already works offline against the local server, so a desktop runtime is not required for this version.
