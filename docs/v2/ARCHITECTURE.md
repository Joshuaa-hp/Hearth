# ADR-001: A local web core with mobile shells

**Status:** Accepted for the overnight prototype

**Date:** 2026-11-03

**Deciders:** Hearth implementation team. Joshua can revise this choice after review.

## Context

Hearth already has Python financial logic and a browser interface. The new version must support phones, tablets, and web browsers. Financial calculations and file processing must stay on the device. The deadline permits a tested web build and native project preparation. It does not permit a claim that iOS and Android releases passed device testing.

The current app and its data must remain usable. The new app lives in `hearth/`. All new documents live in `docs/`. Tests and examples use synthetic data.

## Decision

Use React, TypeScript, Vite, and Capacitor. Build one responsive web interface. Package its static build for native shells. Use TypeScript modules for financial rules, validation, parsing, and local storage. Do not add a cloud API, bank connection, AI service, telemetry service, or runtime CDN.

The platform owner verified exact package versions from the official npm registry: React and ReactDOM 19.3.1, TypeScript 7.0.2, Vite 8.3.5, Vite React plugin 6.2.1, Capacitor 8.6.0, and Vitest 5.1.0. Pin the selected versions in the lockfile. The local Node runtime is 22.12.0. Select a compatible PDF.js release because its latest release requires a later Node patch version.

The React documentation identifies 19.3 as its current release line. Vite accepts Node 22.12 or later. Capacitor 8 needs Node 22 or later. These official requirements fit the installed runtime. [React versions](https://react.dev/versions), [Vite getting started](https://vite.dev/guide/), [Capacitor environment setup](https://capacitorjs.com/docs/getting-started/environment-setup)

Capacitor can package a web app for iOS and Android. Native projects still need their platform toolchains. This makes a shared web interface a feasible choice for the deadline. [Capacitor documentation](https://capacitorjs.com/docs)

## Options considered

| Option | Strength | Cost for this deadline |
| --- | --- | --- |
| React + Vite + Capacitor | One DOM interface and one local TypeScript core. Reuses web layout and browser file APIs. | Native file sharing and storage need platform checks. |
| Expo + React Native | Strong native component and device API support. Web support is available. | Requires a larger interface rewrite and separate web layout checks. |
| Keep Python + browser only | Lowest change to current behavior. | A phone cannot run this local Python server as a normal app. |

The first option has the lowest delivery risk for a polished shared interface. This is a project judgment. It is not a claim that one framework is best for all products.

Expo supports shared native and web components through React Native for Web. Direct React DOM components remain web-only in that model. This is the main rewrite cost for the current DOM interface. [Expo web documentation](https://docs.expo.dev/workflow/web/)

## Data and accounting

Keep the v1 collection names and money model. Use whole cents. Store transaction amounts as magnitudes. Use `income`, `expense`, `refund`, and `transfer` to define their effect. A refund reduces expense spending. A transfer has no budget effect. A credit-card payment must not count as a second expense.

Import classification is a suggestion. Broad text such as `transfer` is ambiguous. It must not silently exclude a row. Explicit payment markers can suggest a transfer, but review must remain available.

Use stable IDs and source occurrence fingerprints. Retain legacy fingerprints unchanged. Exact duplicates are excluded by default. Equal rows within one source file can be legitimate separate transactions. Keep their occurrence ordinal. Similar rows require review and must not be deleted automatically.

Each editable amount has the existing `MAX_CENTS` limit. Aggregate validation also reserves space for the largest actual expense-plan total. A net-refund month can add that total to spending left. The reserve is at least `MAX_CENTS` for starting-balance arithmetic. This prevents an accepted state from producing an inexact amount or a currency-render error. It does not reserve unused maximum targets for every category.

## Persistence and recovery

Use IndexedDB for browser state and revision history. Use native SQLite for iOS and Android. Commit the new snapshot and its history in one storage transaction. Check the expected revision inside that transaction. Use a cross-tab notification only to request a reload. It is not a substitute for the revision check.

Keep the last 20 snapshots for local recovery. A restore or recovery creates a new revision. Validate an entire backup before replacing active data. Reject a future schema version. Do not import private v1 files automatically. The user selects a v1 JSON backup for an explicit migration.

Reject unknown backup fields rather than discard data from a newer feature. Accept the known preview fields that v1 saved on transaction rows. Retain all financial fields and source fingerprints. Existing duplicate counts can be restored explicitly. A normal save cannot increase duplicate source counts.

Browser storage belongs to one origin. An origin includes the scheme, host, and port. Use one stable local URL. A different development or preview port has a separate budget store. The old Python database remains separate until the user restores a selected JSON backup.

Browser storage can be removed by the user or by the browser. Request persistent storage where available. A recovery file is still necessary. Capacitor documents that iOS can reclaim IndexedDB in a WebView. Native Hearth therefore uses SQLite instead of WebView storage. [MDN Storage API](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API), [Capacitor storage guidance](https://capacitorjs.com/docs/guides/storage)

Support encrypted recovery files through Web Crypto. Use a random salt, a unique AES-GCM nonce, and a passphrase-derived key. Authenticate the envelope parameters. Never store a passphrase. A forgotten passphrase cannot be recovered. Local browser storage is not encrypted by this backup feature. The UI must describe this limit accurately.

The implemented file format uses PBKDF2-HMAC-SHA256 with 600,000 iterations, a random 16-byte salt, AES-256-GCM, a random 12-byte nonce, and a 128-bit authentication tag. The authenticated header includes its version and key settings. The decoder bounds key settings before key derivation. This uses the browser's Web Crypto API. The iteration choice follows current OWASP PBKDF2 guidance. It does not imply FIPS certification. [MDN deriveKey](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey), [MDN AES-GCM parameters](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams), [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## File processing

Keep CSV parsing and PDF text extraction on the device. Bundle PDF.js and its worker locally. Use limits for file size, page count, and extracted text. Abort cancelled work. Reject unsupported and scanned statements with a clear message. Do not add remote OCR.

PDF.js separates the display layer and the worker core. Both files ship inside the app bundle. The platform owner selected `pdfjs-dist` 5.4.624 for compatibility with Node 22.12. [PDF.js getting started](https://mozilla.github.io/pdf.js/getting_started/)

Parsing returns an editable preview. It does not save rows. Commit only selected and reviewed rows. Compare supported PDF statement totals before allowing a confident reconciliation claim. Never label an unsupported total as verified.

## Boundaries and consequences

The UI calls pure domain functions and an asynchronous repository. Domain functions do not access browser storage. The parser does not persist files. Reports read a validated snapshot. These boundaries permit a later native SQLite or encrypted vault adapter without changing financial rules.

The initial web build is useful without a backend. A second device has its own local budget. There is no automatic sync. Native source includes SQLite and local file sharing. App-store delivery, native storage durability, share-sheet behavior, and device restore checks still need native build and device evidence.

## Action items

1. Freeze the TypeScript contract in `CONTRACTS.md`.
2. Implement strict validation, atomic revisions, and explicit restore.
3. Test refund accounting, repeated imports, same-file occurrences, and stale saves.
4. Test CSV and supported PDF layouts with synthetic files.
5. Verify keyboard, touch, safe-area layout, and offline startup.
6. Record native build and device checks as pending until they run.

## Core verification

At 02:38 local time, 34 domain and storage tests passed. The full TypeScript check passed. Tests use synthetic records and an isolated IndexedDB implementation. They cover atomic concurrent saves, stale restore, quota rollback, 20-save retention, recovery, unknown fields, integer totals, legacy whitespace and occurrence fingerprints, partial-file imports, unread-row rejection, and encrypted backup tamper detection. Native device durability remains untested.

# ADR-002: Durable native SQLite storage

**Status:** Accepted and implemented. Device validation is pending.

**Date:** 2026-11-03

**Deciders:** Hearth implementation team under the authorized local app scope.

## Context

Native financial records must not depend on WebView storage eviction rules. Browser IndexedDB remains suitable for the web build with clear backup limits. The public repository interface must stay the same on all platforms.

## Decision

Use `@capacitor-community/sqlite` 8.1.1 on native platforms. Its package metadata requires Capacitor 8 or later. The maintained community plugin provides native database connections and explicit transactions. Keep IndexedDB on the web. Do not use the plugin's browser SQLite emulation. Do not fall back to IndexedDB when native storage fails. [Plugin source and maintenance record](https://github.com/capacitor-community/sqlite), [Plugin API](https://github.com/capacitor-community/sqlite/blob/master/docs/API.md)

Open a read-write, unencrypted native database. Use the app's private `Library/CapacitorDatabase` directory on iOS. The platform source excludes Android cloud and device backups. It also marks the iOS app data directories as excluded from OS backup. A failed iOS exclusion stops the budget screen. Device tests must verify this behavior.

Active storage is not encrypted by Hearth. SQLCipher is a dependency of the native plugin even with an unencrypted connection. Review its store encryption declarations before submission. This decision does not add signing or store publication authority.

## Transaction and record format

`hearth_meta` records storage schema 1. `hearth_budget` records the active revision and save time. `hearth_history` records up to 20 prior revisions. `hearth_payloads` stores the validated state as ordered text parts. Each part contains at most 65,536 UTF-16 code units. The split preserves Unicode pairs. Reads verify part count, order, and total length before parsing the state.

Parts avoid a single large Android cursor row. The full state limit reserves 1 KiB below the 64 MiB recovery plaintext limit. This leaves space for snapshot metadata. The recovery decoder separately permits the 16-byte AES-GCM authentication tag.

Each mutation starts an explicit native transaction. It reads and checks the current revision, preserves the prior revision, writes all new parts, updates the active record, and removes excess history and unused parts. It commits once. SQL values use bound parameters. Native `execute` and `run` calls use `transaction:false` inside that explicit transaction. `PRAGMA synchronous = FULL` requests durable commit behavior. The row-returning `busy_timeout` setting uses `query`, because Android `execSQL` cannot return data. [Android SQLite API](https://developer.android.com/reference/android/database/sqlite/SQLiteDatabase#execSQL(java.lang.String))

A shared queue keeps bridge transactions for the same database in order. The SQL update also checks the previous revision. Statement and commit failures attempt rollback. A rollback failure or a failed commit acknowledgment makes the repository unusable until the app reopens. A lost native commit response can leave the caller uncertain about the result, even when rollback reports success. Reload and inspect the revision before any retry. Do not retry a financial mutation automatically.

## Migration and rollback

V1 migration still uses an explicit JSON backup. The old Python database is never opened by v2 code.

When the native SQLite budget is empty, the app checks for an old v2 WebView database. A confirmed absent source does not block fresh native startup. The probe does not create a source database. A readable source snapshot is validated and copied inside a native transaction. Its revision is preserved. Its source records and source history stay intact. Prior WebView history is not copied. Future native saves create SQLite history.

An unreadable possible source stops migration. A failed copy leaves SQLite without an active budget and keeps the source intact. An existing native budget always takes precedence. The app never replaces it with WebView data. Unknown domain or storage schema versions are rejected without reset.

## Trade-offs

| Choice | Effect |
| --- | --- |
| Native SQLite | Removes WebView eviction as the native storage mechanism. Adds a native dependency and device test work. |
| Ordered snapshot parts | Keeps the shared data model simple and bounds each cursor row. Uses more bridge calls for large budgets. |
| 20 prior full snapshots | Supports simple recovery. Can use about 21 times the active state size, plus SQLite journal and free-page overhead. |
| Plain active database | Keeps key loss and unlock flows out of this version. Requires clear device-access limits. |

SQLite can reuse pages after history removal. Its file need not shrink immediately. A quota or disk failure must preserve the last committed budget. Large-data memory, background interruption, upgrade, and restore tests remain native release gates.

At 03:05 local time, all 92 source tests and both offline-shell checks passed. The full TypeScript check passed. The source suite includes real SQLite transaction tests, mocked native bridge checks, legacy-source detection, failed migration rollback, and the encrypted recovery size boundary. Native compiler and device results remain separate evidence.

# ADR-003: Explicit recovery documents for failed saves

**Status:** Accepted and implemented. Core and browser user-flow checks pass. Native recovery checks are pending.

**Date:** 2026-11-03

**Deciders:** Hearth implementation team under the authorized local data-protection scope.

## Context

A storage failure can leave a valid edit in memory. A conflict can also leave a valid candidate based on an older saved revision. The regular backup screen exports the saved snapshot. It cannot honestly label an uncommitted candidate as a saved revision or save time.

## Decision

Use the separate `hearth-unsaved-recovery-v1` document format. It contains the validated state, `capturedAt`, and `baseRevision`. It has no saved `revision` or `savedAt`. Capture copies the state immediately, so later form edits cannot change an already retained candidate.

Reuse the existing local encryption envelope and size limits. The encrypted plaintext can contain a saved backup or an unsaved recovery document. The decoder validates its document type after decryption. The ordinary `decodeBackup` API stays saved-backup-only. The restore flow uses `decodeRecoveryDocument` and shows the distinction before replacement.

An unsaved document never authorizes an automatic overwrite. Explicit restore validates its complete state and checks the current expected revision. It replaces the budget and does not merge. Only the real commit assigns a new saved revision and time. The displaced saved state remains in local history.

The UI must retain the pending candidate separately from the last saved snapshot. Exit and unload checks include it. A later unrelated save must not silently clear different pending edits. Replacing or discarding a candidate requires an explicit policy and user action. The default recovery export offers encryption through the existing file dialog.

## Consequences and checks

The file can preserve a failed edit without changing active storage. Its base revision helps the user understand that it may omit newer saved changes. It does not provide an automatic merge. Restore must state that it replaces the current budget.

Focused core tests cover honest metadata, state copying, plain and encrypted round trips, wrong passwords, unknown fields and schemas, size boundaries, and conflict-checked restore in IndexedDB and real SQLite. A newer saved revision remains recoverable from history after an explicit replacement.

At 03:43 local time, all 58 focused domain and storage tests passed, including this format and the arithmetic-limit correction. The root agent later verified encrypted recovery export and restore, refusal of different pending edits, unchanged retry, and stable import retry in the 27-flow browser suite. Use `STATUS.md` for detailed integration evidence. Native recovery, native exit behavior, and physical-device checks remain pending.
