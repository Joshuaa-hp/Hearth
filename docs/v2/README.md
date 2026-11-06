# Hearth v2

Hearth is a local budget app for a monthly review. It imports selected files, helps you check transactions, and compares spending with your plan. The new app uses React and TypeScript. It has no Python service, bank connection, AI service, analytics, or automatic device sync.

The web version has passed the recorded browser tests. Android debug and unsigned iOS simulator builds pass. Native CI also passes the recorded save, restart, import, and backup checks for its tested scenarios. Physical devices and public release remain separate checks. See [VERIFICATION.md](VERIFICATION.md) for exact coverage and limits.

## Open the new app on this computer

The app now uses Hallmark's Whole Ledger review layout. Joshua selected it from the [ten-concept review lab](prototype-lab/README.md). The lab remains at `http://127.0.0.1:4176/` with fictional data. See [Whole Ledger integration](prototype-lab/WHOLE-LEDGER-INTEGRATION.md) for the implementation and checks. The two earlier prototypes remain documented in [REVIEW-PROTOTYPES.md](REVIEW-PROTOTYPES.md).

Double-click **Start Hearth.cmd** in the Finances folder. The launcher builds the app and opens `http://127.0.0.1:4173/` in your default browser. It reuses a running Hearth server. Double-click **Stop Hearth.cmd** to stop that server.

Keep using the same address and browser profile. Browser storage belongs to that exact address. A different port, host, or profile has a separate budget.

The old app remains available through **Start Budget.cmd** at port 8765. Its Python database is separate. This work does not change it. The new app starts empty until you create a budget or restore a backup.

## Move an existing Hearth budget

1. Open the old app and export its full JSON backup.
2. Keep the backup in a private folder outside the repository.
3. Open the new app and select **Restore a backup**.
4. Select the JSON file. Check the preview before you confirm replacement.
5. Check the month, totals, categories, and transactions.
6. Export a new password-protected backup after your review.

Restore replaces the budget in the new app. It does not merge two budgets. The source file and old app remain unchanged. A CSV export contains transactions only. Use a full JSON backup to move plans, categories, rules, and notes.

## Review a month

1. Select **Budget month**. A new installation starts with the previous month. Later visits use the last selected month.
2. Select **Import transactions**. Choose the account type and a consistent account nickname. Select a local CSV or supported text PDF. For a PDF, check the statement ending date.
3. Check the rows, types, categories, dates, amounts, and totals. Card payments are transfers. Card purchases count as spending. A refund reduces spending.
4. Set Type and Category in the compact table. Categories with children appear as group headings. The page menu above the table shows all pages. Selection covers all pages; its count includes rows outside the current page. On a phone, scroll the table sideways to reach Amount and Category. Open a description to edit the other fields. **Original from file** stays visible above the editor and does not change with edits. Notes remain separate. Use **Keep as separate** or **Exclude row** for possible duplicates. Change Type to correct an uncertain type, or choose **Use [type]** in the editor to accept its current type. Clean rows need no review checkbox. Already saved source occurrences stay excluded, including after **Select all**.
5. Select **Preview save**. Check the affected months and totals. Missing categories require one explicit choice in this preview. Unread source rows block the whole import and remain visible; use a corrected file, CSV, or manual entry. Save the selected transactions. The app displays a month from the saved import. Each row belongs to the month of its own date.
6. Use **Transactions** to correct saved rows or add a manual row. Use selection mode for batch deletion. **Clear this month** includes rows hidden by filters.
7. Use **Plan** to set income and expense targets. Add categories and one level of subcategories in **Settings**. Archive preserves history. Removing a category from a month sets its target to zero for that month.
8. Export the monthly PDF and a full backup. The PDF includes planned and actual amounts for all applicable categories. It adds pages when needed.

The budget ending balance is a calculation. It is not a reconciled bank balance. Transfers do not change budget totals. Check ambiguous payment descriptions during import.

In Plan, a category with subcategories has a group total and editable subcategory targets. It has no General target input. A category without subcategories keeps its own target input. Previously saved parent targets and direct transactions remain included in the totals. A note shows these prior amounts. **Clear prior target** changes only that month's parent target when you save the plan. It does not remove the category or its transactions.

**Backup & data** opens Settings. **Export backup** saves every month, transaction, category, plan, rule, and note to a file. Password protection is enabled by default. **Restore backup** previews a file and replaces the current budget only after confirmation. Opening Settings does not reset or automatically back up the budget.

## Local data and recovery

The browser stores saved state in IndexedDB, its local database. Hearth also keeps up to 20 prior saves there. This history does not protect against cleared storage or a lost device.

The active browser database is not encrypted by Hearth. A password-protected backup is a separate encrypted file. Keep its password safe. Hearth cannot recover a lost password.

If a valid save fails, Hearth keeps one unsaved recovery copy in memory. Use **Export unsaved recovery** to protect that copy before closing the app. Password protection is enabled by default. The file records its capture time and base revision. It does not claim that the changes were saved.

You can retry the same changes through their original Save action. Different saves remain blocked until you explicitly discard the recovery copy. Export does not discard it. Discard keeps the current form fields, but it removes the retained recovery copy. An unexported copy can be lost when the app closes.

Use **Restore a backup** to inspect and restore an unsaved recovery file. Restore replaces the whole current budget after confirmation. It does not merge the copy with later edits.

Normal use does not send financial records to a service. Your browser or operating system still controls file selection, downloads, sharing, and device backup settings. A selected export destination can be a cloud folder. Choose the destination yourself.

After the first complete web load, the app can use its cached files offline. Keep a full backup before changing browser profiles or clearing site data. The app cache contains code, fonts, and icons. It does not contain imported statements.

Git stores source code only. It does not move your budget between computers. Use a private backup file for that transfer.

## Development

Install Node.js 22.12.0 or later, then run these commands from `hearth/`:

```powershell
npm ci
npm run build
npm run test
npm run check:shell
npm run check:native
npm run test:e2e
```

The browser tests use synthetic data on port 4174. They do not use the normal app store on port 4173. The default local browser is installed Google Chrome. Set `HEARTH_TEST_BROWSER` to `webkit` or `firefox` only after installing the matching Playwright browser. A WebKit test is a browser-engine check. It is not an iPhone device test.

Package installation needs network access. Normal budget use does not. On this computer, use the bundled npm command in [PLATFORM.md](PLATFORM.md) if the npm command on PATH fails.

The declared native baseline is iOS 16.4 and Android WebView 110. Minimum-version execution is still a release check. Current simulator and browser tests do not prove that baseline. Unsupported runtimes show a local update message before the budget opens.

## Continue work

- [GitHub identity](../GITHUB-IDENTITY.md): required `Joshuaa-hp` account and checks before repository changes.
- [STATUS.md](STATUS.md): current state and work controls.
- [PRODUCT-PLAN.md](PRODUCT-PLAN.md): scope and release gates.
- [ARCHITECTURE.md](ARCHITECTURE.md): technical choices and limits.
- [HOUSEHOLD-ARCHITECTURE.md](HOUSEHOLD-ARCHITECTURE.md): proposed encrypted household sharing and its limits.
- [HOUSEHOLD-FLOWS.md](HOUSEHOLD-FLOWS.md): proposed invitations, permissions, and shared-month workflows.
- [SHARING-PLATFORM-REVIEW.md](SHARING-PLATFORM-REVIEW.md): network, device, and key-storage research for sharing.
- [CONTRACTS.md](CONTRACTS.md): data and module contracts.
- [DESIGN.md](DESIGN.md): visual and interaction rules.
- [VERIFICATION.md](VERIFICATION.md): test evidence and open checks.
- [SECURITY-REVIEW.md](SECURITY-REVIEW.md): data boundaries, controls, and release limits.
- [FOUNDATION-AUDIT.md](FOUNDATION-AUDIT.md): required deliverables, evidence, and remaining checks.
- [QUESTIONS.md](QUESTIONS.md): Joshua's decisions, term explanations, and remaining choices.

Keep all project documents in `docs/`. Keep household files, databases, backups, exports, credentials, and signing keys out of Git.
