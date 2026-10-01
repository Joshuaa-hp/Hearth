# Hearth household budget

A private, local household budget app. It imports Chase transaction downloads, provides an editable review, and compares actual activity with your monthly plan.

## Open the app

Double-click **Start Budget.cmd** in the Finances folder. The app opens at http://127.0.0.1:8765/. Keep using that exact address. The launcher runs a hidden local Python process and reuses an existing Hearth server when one is already running.

The current computer already has the required Python runtime and PDF library through Codex. The launcher prefers a project `.venv`, then that installed runtime, then Python on PATH. It does not download or install anything.

## Monthly workflow

1. Select the budget month.
2. Open **Import & review**, name the account, choose checking/savings or credit card, and select a Chase CSV or PDF. Use the same account nickname on every import. For PDFs, enter the statement ending date.
3. Review the rows and totals. Correct dates, descriptions, positive amounts, types, and categories. Matches to saved transactions start deselected. **Select all** includes every row, even matches and rows hidden by the review filter. **Mark selected as reviewed** checks Reviewed only for rows whose Save box is checked, including selected hidden rows. Each row also has its own Reviewed checkbox. Marking reviewed does not select a row for saving. Selected flagged rows must be reviewed before saving. Including a match to an already saved transaction adds another copy; it does not replace the existing one. Bulk category assignment affects selected rows of the matching type; category edits keep the table in place.
4. Check the review confirmation and save. Posting dates determine the month each transaction belongs to.
5. Use **Transactions** to edit, delete, or manually add entries. Change a saved transaction's category directly in its dropdown; it saves immediately. Filter for **Needs a category** to finish uncategorized rows. Transfers remain excluded and have no category dropdown; change their type using Edit when necessary.
6. Adjust targets and the starting balance under **Monthly plan**, then save. Future months initially use the original template. **Copy previous month** copies a saved plan, including its starting balance; adjust that balance as needed.
7. Add merchant rules in **Categories & rules** for recurring descriptions. Rules apply to future imports. Add a specific recognizable substring; broad rules can miscategorize purchases.
8. Download a backup after a review session. **Export month CSV** gives you spreadsheet-readable transactions. **Export month PDF** on Overview or Transactions creates a polished monthly report from saved data, even if the transaction list has a search/filter active.

### Monthly PDF report

Select the budget month and choose **Export month PDF**. The report has two pages with the original category set: a monthly overview with income, net spending, largest spending categories, spending plan, and budget balance; then full planned/actual/remaining expense and income tables. Refunds reduce expenses; transfers/card payments are excluded; uncategorized entries remain visible and included in totals. Only saved data is exported, so save plan changes and imports first. It is a budget summary, not an itemized transaction list; use the CSV for every transaction. If you add many categories or long names, the PDF adds pages instead of dropping rows.

PDF generation uses the local reportlab library and sends no data to a third party. Downloaded PDFs contain household financial information. The example under output/pdf reflects the saved data at the time it was generated; use the app button for an up-to-date report.

## Starter budget

New clones use `app/seed.example.json`, containing generic categories and zero targets. The ignored `app/seed.json` can provide a private local starting template. Existing databases are unchanged. Set your monthly targets in the app.

## Calculation rules

Opening the app does not clear saved months. It initially displays the current calendar month; choose September (or any other working month) in the month picker to view that month's saved entries. History stays on this computer. Transactions, overview totals, and CSV export use the selected month only. Import previews can include multiple months because files may span statement periods; selected rows are saved under their own dates.

- All money is stored as integer cents, displayed in USD.
- Expense: increases spending in its category.
- Refund: reduces spending in its expense category.
- Income: increases income in its category.
- Transfer/card payment: excluded from budget income and expenses. Card purchases count when posted; their later payments should not count again.
- Savings is preserved as a planned expense category. A transfer into savings is excluded by default. If you intentionally track it as a budget allocation, classify the outgoing row as an expense in Savings and keep the receiving row as a transfer. This is a budgeting convention, not a bank-balance reconciliation.
- Overview spending includes uncategorized expenses/refunds. Category rows only include entries assigned to that category.
- Budget ending balance = starting balance + recorded income − recorded expenses + refunds. It is not a reconciled account balance or a full net-worth calculation.

## Privacy and storage

Everything runs on this computer. No hosted site was created. There are no cloud APIs, analytics, external fonts, or external parsing services. PDF text extraction uses the open-source pypdf library locally. Source CSV/PDF contents are handled in memory; the app saves selected transactions, account nicknames, filenames, and import hashes, not original uploaded files.

`data/budget.sqlite3` contains the saved budget and the last 20 prior saved versions. It is not encrypted by the app. Anyone who can access your Windows account or this file can read it. Downloaded backups and exports also contain sensitive information. Use your normal disk encryption and private backup location. Do not place real statements or the database in a public repository. Private workbook exports and local seeds must remain outside Git.

The server binds only to `127.0.0.1`. Host checks, an in-memory request token, Origin checks, a restrictive content policy, and a static-file allowlist help isolate it from other websites. These are local-development controls, not multi-user authentication. Browser closure does not stop the background server. To stop a launcher-started server, inspect the process ID in `data/server.pid` and end that Python process in Task Manager. It can be reopened with the launcher.

## Import limitations

CSV is the recommended source. Supported columns are Posting Date / Post Date / Transaction Date / Date, Description / Memo / Merchant, and Amount. Negative Chase CSV amounts are treated as outflows. Positive credit-card amounts default to refunds; positive checking amounts default to income. Recognized payment/transfer descriptions are suggestions and must be reviewed. Unknown CSV formats fail with an explanation; malformed rows block the entire preview rather than being silently dropped.

Chase checking exports with an extra trailing comma are supported: only empty surplus fields are ignored. Nonempty extra fields still block import. The Details/Posting Date/Balance header automatically identifies checking/savings activity. Review the date range of your download: all selected rows are imported into their own months, not only the month displayed at the top of the app.

PDF extraction supports text-based statements with dated single-line rows; checking PDFs require recognized deposits/withdrawals section headings. Chase PDFs that open without a password are accepted even when their permissions are encrypted. PDFs requiring an opening password and scanned PDFs are unsupported. Recognized Chase credit-card summaries supply the account type and closing date automatically. Their printed dates are transaction dates, which may differ from CSV posting dates. Some wrapped descriptions, multi-column layouts, check tables, credits, and statement variants need additional parsing. Unparsed dated lines and extracted text are surfaced. Statement ending dates resolve December/January year changes. Candidate dates more than 62 days before the ending date are flagged as unparsed.

**The supplied Chase credit-card statement has been verified:** 109 rows with purchase and payment/credit totals matching the statement summary. For recognized card statements with zero cash advances, balance transfers, fees, and interest, the parser checks both summary totals and blocks preview if they disagree. Other layouts receive a warning when automatic reconciliation is unavailable. Continue reviewing transaction types, categories, and duplicate flags. Checking PDFs still need validation against your first actual statement; local OCR is future work.

### Finding CSV downloads in Chase

On a desktop browser, open the account's transaction activity and look for **Download account activity** or the download arrow, then a date range and **CSV** format. This is separate from the monthly PDF statement viewer; labels may vary by account.

Chase also documents this personal-account route: **Plan, Track, or Manage → Manage Your Spending Plan → Spending Summary**, then scroll to the download options. Its guide says desktop supports CSV, while mobile downloads may be PDF. See [Chase's Spending Planner guide](https://www.chase.com/personal/banking/education/budgeting-saving/what-is-chase-spending-planner). Export each account separately where possible. A combined spending report may have different columns or exclude activity; use an account transaction export when available.

Duplicate detection uses account nickname, date, amount, type, normalized description, and repeated-row occurrence, plus exact file hashes. It flags potential duplicates for your decision. It cannot reliably distinguish every legitimate identical purchase or every CSV/PDF representation of the same charge. Always review overlapping downloads. Changing nicknames weakens duplicate matching.

Within each import, exact repeats are flagged, as are expense/refund rows with the same normalized merchant, amount, type, and month. Dates can differ. Normalization handles Department of Education wording variants and removes common bank reference IDs, phone numbers, and transaction-date suffixes. These are review suggestions, not proof of duplicate charges. Ordinary transfers are excluded from similar-payment grouping because repeated card payoffs are expected.

## Setup on another computer

Install Python 3.10 or newer, then from the Finances folder:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app/server.py
```

Dependency installation needs a package download; normal use does not need Internet access. Open http://127.0.0.1:8765/ afterward. No Node.js build is required. Copy the source and your privately stored database to move the installation; stop the server before copying the database file. Alternatively use the JSON backup/recovery workflow below.

## Backup and recovery

The UI downloads versioned JSON backups. Restore one locally with the project Python interpreter:

```powershell
python app/recover.py --backup "C:\private\hearth-backup-2026-09-30.json"
```

Inspect and restore recent saved versions:

```powershell
python app/recover.py --list
python app/recover.py --revision 5
```

Use the same Python runtime as the app (or substitute `.\.venv\Scripts\python.exe`). Recovery validates the data and saves the current state into history before replacement. Reload open tabs afterward. History is in the same database and does not protect against disk loss, so keep downloaded backups too.

## Continue development

Start with [DEVELOPMENT.md](DEVELOPMENT.md), then [PLAN.md](PLAN.md). Private historical notes in HANDOFF.md are excluded from Git. All project Markdown documentation belongs in this `docs` directory, including future agent handoff notes. Do not add root-level memory Markdown files.

## Git and moving between machines

The private GitHub repository stores source code and sanitized documentation only. It does not sync budgets, statements, exports, backups, or local seeds. Clone the repository, follow setup above, and transfer a budget backup separately through a private channel if needed. Never force-add ignored financial files. Review `git diff --cached` before every commit.
