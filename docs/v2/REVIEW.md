# Hearth v2 security and data review

Date: 2026-11-03. Reviewer: Architect agent. All test records are synthetic.

## Scope and result

This review covers domain rules, import parsing, restore screens, exports, offline caching, browser storage, native SQLite, and native backup settings. It is a source and test review. It is not a security certification or a native device test.

The web and native storage designs now use the same validated financial model. Native Hearth uses SQLite. Browser Hearth uses IndexedDB. Both require a current revision for a write. Native device release remains blocked by the open checks below.

## Findings and corrections

| ID | Finding | Current status |
| --- | --- | --- |
| R1 | A dated bank deposit with `FEES` in its description could switch the parser to expense mode. | Fixed by the parser owner. Only undated anchored headings change sections. A synthetic fee-refund test was added. |
| R2 | Native IndexedDB can be reclaimed by iOS. | Replaced with native SQLite. No WebView fallback is allowed after native failure. Device durability tests remain open. |
| R3 | An old file-read or decryption result could replace a newer restore selection. | Fixed by the UI owner. A generation counter rejects stale results. Controls are disabled during work. |
| R4 | Local recovery could leave an old notes value in the editor. A later save could overwrite recovered notes. | Fixed by the UI owner. Notes follow the restored state. |
| R5 | Fields could change during a save and then disappear after success. | Fixed by the UI owner. Busy fieldsets prevent edits during saves. |
| R6 | A stored invalid month could fail during rendering. | Fixed by the UI owner. Month selection uses domain validation. |
| R7 | A parser-only unread-row warning could be bypassed at the core import boundary. | Fixed in core. Unread source rows block commit. |
| R8 | Native export only used a browser download link. | The platform owner added native Filesystem and Share adapters. Device receiver and cancellation tests remain open. |
| R9 | Manifest icons had no PNG fallbacks. | The platform owner added 192px, 512px, and Apple touch icons. |
| R10 | A full-size encrypted backup could exceed its decoder limit by the 16-byte authentication tag. | Corrected limits separate plaintext from ciphertext. An exact-boundary round-trip test was added. |
| R11 | Android `execSQL` can reject the row returned by the busy-timeout setting. | The setting now uses `query` and checks the returned value. A route test rejects the wrong execution method. |
| R12 | A commit can succeed before its native response is lost. Android can then report a successful no-op rollback. | A failed commit acknowledgment now stops the repository until reopening. A real SQLite test confirms one committed revision and rejects a stale retry. |
| R13 | Browser history listing could load 20 complete budgets at once. | It now uses a cursor and keeps only metadata. Recovery still validates the selected payload. |
| R14 | A missing active record with surviving history could appear as an empty budget and restart revisions. | Both backends reject that inconsistent state on load and create. Recovery records remain intact. |
| R15 | PDF line grouping could do quadratic work before its text-size check. | The parser owner added Y-position buckets, early item/text limits, and cancellation checks during grouping. Browser PDF tests remain separate evidence. |
| R16 | A failed-save message advised recovery export, but the backup screen could export only the last saved state. | A distinct unsaved-recovery format and conflict-checked restore support are implemented. Visible UI capture and browser failure-to-download checks are in progress with the UI and root owners. |
| R17 | A large valid net-refund month could exceed exact integer limits when the UI added its expense-plan total. | Reproduced with the real domain module. Validation now reserves space for the largest actual expense-plan total. A regression also preserves acceptance when the plan needs no extra space. |

## Financial integrity

Money uses whole cents. Validation rejects fractions, invalid dates, incompatible category types, duplicate IDs, excessive aggregate values, and unsafe object keys. Currency display keeps the cents exact at the safe integer boundary.

Income adds to the budget. Expenses subtract from it. Refunds reduce spending. Transfers and card payments have no budget effect. Parent totals include General and child categories once. A cross-module test compares month summaries and report totals with archived children and uncategorized refunds.

Duplicate detection keeps source identity after a preview edit. It preserves v1 Unicode case folding, whitespace rules, and per-signature occurrence numbers. Equal source rows can be legitimate separate purchases. Each source occurrence keeps its own fingerprint. Similar rows require review. The app does not delete them automatically.

Account nicknames must stay consistent. PDF transaction dates and CSV posting dates can differ. A possible match within seven days causes a warning. A changed inferred type also causes a warning. These checks do not prove that two rows are the same purchase.

Occurrence numbers apply within one source file. A later file with only one new but otherwise identical purchase can match an old first occurrence. The app excludes and reports that row. Add a confirmed separate purchase manually. Do not weaken saved-source protection to infer that it is new.

Explicit transfer markers can suggest a transfer. Ambiguous transfer text stays included and requires review. Merchant rules only suggest categories. They do not change transaction types or saved rows.

## Untrusted files and exports

CSV and PDF processing stays on the device. The parser enforces file, row, page, and extracted-text limits. It rejects malformed CSV. PDF.js uses a local worker and local support files. Dynamic evaluation is disabled. Scanned PDFs and unsupported layouts do not get a false success claim.

Supported card summaries are checked against extracted amounts. Other PDF layouts still need a user comparison. Wrapped or nonstandard text can be incomplete even when no dated line is flagged. This remains an import limit. CSV is the preferred source.

React renders imported text as text. CSV export protects formula-like text cells. PDF export uses bundled fonts and rejects missing category glyphs. Native exports use private temporary cache files and an explicit share action. Android retains a cache copy for a short receiver grace period. The receiving app or destination follows the user's choice.

## Storage and recovery

Browser saves use an atomic IndexedDB transaction. Native saves use an explicit SQLite transaction. Both preserve the prior snapshot and check the expected revision inside the transaction. Failed writes and stale restores are tested. Unknown backup fields and future schemas are rejected rather than discarded.

SQLite snapshot parts have bounded row size. Reads check part count, order, and length. A corrupt record is not replaced with an empty budget. A failed native rollback stops later operations. A lost commit response requires reopening and checking the current revision before a retry.

The native migration probe permits a fresh start when WebView storage is absent. It does not create a source database. An unreadable possible source blocks migration. A failed copy rolls back and keeps the original source. Current WebView data can migrate into empty SQLite. Old WebView history stays in its original store. Existing native data takes precedence.

Twenty prior snapshots support recovery from an unwanted edit. They do not protect against removal of the app, loss of the device, or cleared browser data. Full snapshots can require about 21 times the active data size, plus database overhead. Native pruning removes unreferenced parts. SQLite can keep free pages for reuse. It need not shrink the file immediately.

Browser history listing uses a descending cursor. It keeps only revision and time metadata. It does not hold 20 full budgets in memory. Native history also lists metadata only. Both backends validate a complete selected snapshot before recovery.

Browser data belongs to one scheme, host, and port. A different local URL has a different budget store. Keep a stable launch URL. The old Python database and private household files remain separate.

## Privacy and keys

Active browser and native stores are not encrypted by Hearth. Device access controls remain important. A plain backup also contains readable financial data. The default backup dialog offers password protection.

Encrypted backups use PBKDF2-HMAC-SHA256, a random salt, AES-256-GCM, and a fresh nonce. The authenticated header includes the version and key settings. The decoder bounds those settings before key derivation. Tests cover wrong passwords, changed metadata, changed ciphertext, unknown fields, and the size boundary. The app stores no recovery password. It cannot recover a forgotten password.

The offline worker caches only its generated application asset list. It excludes API responses, reports, transaction files, and user-selected backups. Native assets ship in the app. Runtime code has no AI, bank connection, analytics, or automatic sync service.

## Native configuration review

Android source disables automatic app backup, cloud extraction, and device transfer. It also removes the Internet permission. iOS source prepares app storage and marks app data folders as excluded from backup. It refuses to start the budget if that exclusion cannot be confirmed. The SQLite database location matches the prepared directory.

The native SQLite plugin includes SQLCipher even for unencrypted databases. Store encryption declarations need review before submission. The current work has no signing or publication result.

## Test evidence

At 03:05 local time, all 92 source tests passed across 11 files. Both offline-shell checks passed. The full TypeScript check passed. Storage tests include real SQLite SQL execution in isolated Node child processes. Separate tests mock the official native bridge to check connection flags, explicit transactions, missing plugins, invalid results, and close reference counts. The backup test exercises encryption at its exact plaintext limit. These tests do not execute Swift, Kotlin, or Java on a device.

The root agent owns browser build, browser engine, offline reload, and native CI evidence. Record those results in the main test record. Do not infer a native pass from a browser test.

At 03:09, all 25 focused SQLite and backup tests passed after the Android PRAGMA and commit-acknowledgment changes. The TypeScript check also passed. A later bridge-result and blocked-source probe test was added for the next full run.

At 03:17, all 100 source tests passed across 12 files. The TypeScript check passed. This run includes the PDF grouping changes, cursor history list, blocked-source cleanup, and missing-active-record guards. Browser and native device results remain separate.

The platform owner also ran `npm audit --omit=dev`. It reported no known advisories for the current production dependency graph. PDF.js remains pinned to the Node-compatible release. This audit does not prove that the dependencies have no defects.

## Open native release checks

1. Build the signed application with the required platform tools.
2. Run import, correction, backup, restore, and local recovery on target devices.
3. Interrupt writes with backgrounding and process termination. Confirm old or new committed state after reopening.
4. Test app upgrade, first launch, a blocked legacy store, migration retry, and a future schema refusal.
5. Test near-quota storage and large records. Measure memory, bridge time, journal size, and retained snapshot space.
6. Confirm Android and iOS backup exclusions with device or simulator evidence.
7. Confirm exported files reach Files or the selected receiver. Test cancellation and stale temporary-file cleanup.
8. Review dependency notices and store encryption declarations before publication.

## Bounded review after checkpoint `f3275e4`

This pass checked native lifecycle, migration, account identity, restore concurrency, and size limits. It did not reopen closed findings above.

The failed-save recovery gap in R16 is concrete. A failed plan edit remains on its screen, but the old backup dialog receives only the saved snapshot. Leaving that screen to export can discard the pending edit. A recovery file must identify the unsaved candidate honestly.

The new document uses this contract:

```ts
interface UnsavedRecovery {
  format: 'hearth-unsaved-recovery-v1';
  schemaVersion: 2;
  capturedAt: string;
  baseRevision: number | null;
  state: BudgetState;
}
```

It has no `revision` or `savedAt`. `capturedAt` records capture time. `baseRevision` identifies the saved state from which the edit began. It is not a successful-save claim. `createUnsavedRecovery` validates and copies the complete candidate. `encodeUnsavedRecovery` uses the shared encryption envelope. `decodeRecoveryDocument` returns either a saved snapshot or this unsaved document. The older `decodeBackup` helper remains saved-backup-only.

Explicit restore replaces a whole budget. It does not merge changes. It checks the current expected revision independently of `baseRevision`. It creates a real revision and save time only when storage commits. A newer saved state remains in history after an explicit replacement. No helper automatically writes the candidate over newer data.

The UI must keep a failed candidate separate from the saved snapshot. Pending candidates must count in exit and unload checks. An unrelated successful save must not silently discard a candidate that contains different edits. A second failed candidate also needs an explicit retain or replacement policy. The UI owner is implementing these controls.

R17 was reproduced without a database. The real validator accepted 90,000 maximum-value refunds and 200 maximum-value expense targets. The month screen's spending-left calculation then exceeded the safe integer range. The corrected reserve uses the largest actual expense-plan total, with the existing single-amount reserve as its minimum. It does not apply an unused worst-case plan to every budget.

No stored amount editor reaches `Number.MAX_SAFE_INTEGER`. Each transaction, target, and starting balance is limited to `MAX_CENTS`. The two-decimal editor conversion preserves cents within that field limit. Larger aggregates use exact currency formatting.

No additional release-blocking overwrite path was found in the inspected native transaction, migration, or revision checks. Distinct normalized account nicknames remain isolated in import signatures and file hashes. Nicknames are still the account identifier. Separate accounts need separate nicknames. Card CSV credits depend on the selected account type; only supported bank CSV headers auto-detect bank type. A reusable account-type preference remains later product work.

At 03:43, all 58 focused domain, backup, browser-store, and real-SQLite tests passed. Tests include encrypted unsaved documents, wrong passwords, unsupported state and metadata, honest capture metadata, both restore backends, stale restore refusal, preserved newer history, and the arithmetic regression. The global TypeScript check still saw the UI owner's in-progress `BackupDialog` export. It reported no core or storage type error.

This pass did not terminate a real native process during a transaction. It did not measure a near-limit database on a phone. Those device checks remain separate from the source and isolated-SQLite evidence.
