# Hearth v2 release security review

Review date: November 3, 2026. Time zone: America/Los_Angeles.

## Release position

Keep the app in private development until the open release gates below have evidence. This review is not a security certification. It does not prove that the app or its dependencies have no defects.

The first pass inspected checkpoint `7cb6862` and the files present at about 04:30. A follow-up at 04:43 inspected the local response-policy changes after checkpoint `4302d16`. It used synthetic tests. It did not open household files. This reviewer changed no application code.

No new data overwrite path or file-to-script injection was confirmed in this pass. The main remaining boundaries are the hosting origin, trusted app updates, readable active storage, native execution, and hostile-file resource use. A local processing design does not remove these boundaries.

## Trust boundaries

| Input or component | Inspected control | Limit |
| --- | --- | --- |
| Selected CSV and PDF files | Local parsers read selected bytes. A preview precedes a save. File, row, page, and extracted-text limits apply. | A valid file can still contain wrong financial facts. Parser limits do not create an operating-system resource limit. |
| Backup and recovery files | Strict schema validation precedes replacement. Unknown fields and unsupported versions are rejected. | A plain file has no cryptographic authentication. Valid data is not proof of its author or accuracy. |
| Encrypted recovery file | Web Crypto derives a key and verifies an AES-GCM authentication tag before state validation. | Protection depends on the password and the device. The app cannot recover a lost password. |
| Browser database | IndexedDB commits state and history in one transaction. Revision checks reject stale writes. | Other code on the same origin can access the database. Browser or user actions can remove it. |
| Native database | SQLite uses explicit transactions, revision checks, bound parameters, and bounded payload chunks. | The database has no app-level encryption. Real device failure behavior remains a release gate. |
| Reports and shared files | CSV text cells receive formula protection. Native files use a restricted private cache directory. | Reports are readable files. A chosen recipient can retain or upload them. |
| App code and updates | Runtime assets are bundled or served from the app origin. No financial service or analytics endpoint is configured. | The code supplier, build chain, and web host remain trusted. An authorized update can read the budget. |

The relevant source is in [imports](../../hearth/src/import/), [domain validation](../../hearth/src/domain/validation.ts), [storage](../../hearth/src/storage/), [exports](../../hearth/src/export/), and [Settings](../../hearth/src/features/Settings.tsx).

## Untrusted files and financial decisions

Statement imports accept CSV or PDF files of at most 20 MiB. CSV input has a 25,000-row limit. PDF input has limits of 100 pages, 50,000 text items per page, 500,000 text items per document, and 2,000,000 source and extracted characters. Text grouping yields and checks cancellation. PDF.js uses the matching local legacy library and worker. Its options disable expression evaluation and downloadable font use. Font, character-map, and WebAssembly assets use local URLs.

These controls reduce work after the library returns page text. They do not bound every allocation or decompression step inside PDF.js. This review did not run a hostile-file corpus or prove a maximum memory or CPU cost. Keep dependency updates and malformed-file tests in the release process. Do not describe the PDF worker as a separate security sandbox.

The core rejects an import with unparsed source lines. It also rejects selected warning rows until the user marks them reviewed. Account nickname and account type must be selected explicitly. Nicknames identify accounts. Separate accounts need separate nicknames.

Source fingerprints preserve the original row and its occurrence number. Identical legitimate rows within one statement can remain distinct. Saved rows are skipped on a repeated import. A matching description, amount, and account on a nearby date triggers review. It does not cause automatic deletion. A later file with one new, otherwise identical row can still match an earlier occurrence. The user must add a confirmed separate transaction manually in that case.

Transfer classification uses narrow payment markers. Ambiguous transfer descriptions remain in totals and require review. This reduces false exclusions. It cannot infer the purpose of every payment. CSV dates can be posting dates, while PDF dates can be transaction dates. Review and reconciliation remain necessary.

Tests cover malformed CSV quoting, invalid amounts and calendar dates, ambiguous transfers, explicit card payments, ordinary loan payments and fees, supported PDF totals, unparsed rows, and duplicate occurrences. A real browser test also exercises the local PDF worker. None of these tests proves support for all bank statements.

## Backup protection

New encrypted files use these parameters in [backup.ts](../../hearth/src/storage/backup.ts):

| Parameter | Created value or accepted bound |
| --- | --- |
| Password | At least 12 characters for creation; at most 1,024 characters |
| Key derivation | PBKDF2-HMAC-SHA256 |
| Created work factor | 600,000 iterations |
| Accepted work factor | 100,000 to 2,000,000 integer iterations |
| Salt | Fresh random 16 bytes |
| Cipher | AES-256-GCM |
| Nonce | Fresh random 12 bytes |
| Authentication tag | 128 bits, or 16 bytes |
| Plaintext limit | 64 MiB |
| Ciphertext limit | Plaintext limit plus the 16-byte tag |

The authenticated header includes the format, version, cipher, key derivation method, work factor, salt, and nonce. The decoder checks bounds before key derivation. It rejects unknown envelope fields, malformed base64, wrong lengths, unsupported versions, and changed authenticated data. The plaintext then passes full state validation.

The app stores no recovery password in its database or preferences. Password fields exist in memory while the dialog is open. JavaScript does not provide a guarantee that those strings are erased from memory. A device, browser extension, password manager, or compromised app process remains outside this protection. A 12-character minimum does not guarantee a strong password.

Encryption protects the exported file. It does not encrypt the live database, recovery history, screen contents, or plain reports. A person with the password can create another valid encrypted file. Authentication does not prove who authored its financial data.

An unsaved recovery document has a capture time and base revision. It has no committed revision or save time. Restore replaces the whole budget. It does not merge edits. Both storage adapters validate the candidate, check the current revision, retain the displaced state in history, and create save metadata only on commit. A stale restore cannot silently overwrite a newer save.

The user interface keeps one failed candidate separate from saved data. It offers encrypted recovery export and requires explicit discard before saving different edits. Export retains the candidate in memory. A successful unchanged retry, explicit discard, or confirmed replacement clears it. It is not a durable draft. Process termination can lose it. The backup reminder records a requested export time. A browser download does not prove that a file reached a durable destination.

## Active storage, deletion, and capacity

The browser adapter uses IndexedDB. The native adapter uses SQLite through the maintained community plugin. A native failure does not switch to a new WebView database. Invalid active data and unknown storage versions cause an error. They do not start an empty budget. A missing active record with surviving recovery records also causes an error.

Migration copies a readable legacy WebView snapshot only when native storage is empty. It leaves the source intact. An absent source permits a fresh start. A possible source that is blocked or unreadable does not count as absent. Source tests cover these distinctions. A native upgrade and failure test is still required.

Each backend keeps 20 previous full snapshots. This supports recovery after an unwanted edit or replacement. It also retains earlier transaction and note data after logical deletion. SQLite free pages and journals can contain other prior bytes. This app does not provide secure erasure.

The current state plus 20 near-limit snapshots can contain about 1.31 GiB of serialized state before database overhead and journals. A save can require additional temporary space. The history list reads metadata rather than loading all snapshots. Recovery validates the selected full snapshot. The 64 MiB state limit is an application limit. It is not a promise that every device has enough storage or memory for that state and its history.

The large validation tests prove arithmetic bounds. They do not prove usable mobile capacity. State a practical supported budget size only after phone timing, memory, and quota tests. If full snapshots fail those tests, evaluate normalized transaction storage or incremental history. That is later design work. It is not a reason to replace the storage model during this overnight review.

Browser storage belongs to an origin: the scheme, host, and port. A different URL path does not create a private database boundary. A different host or port can appear to have an empty budget because it uses another origin. Public hosting needs one dedicated, stable origin. A local process that controls the loopback app port is also inside this trust boundary. See the [same-origin policy](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy).

Persistent browser storage reduces some eviction risks. It does not prevent deliberate site-data removal, profile loss, or device loss. Private browsing can use different quotas and normally removes its data when the private session ends. Browser behavior varies. A separate verified backup remains necessary. See [browser storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).

## Web policy, injection, and updates

The production HTML has a Content Security Policy, or CSP. It limits script sources to the app origin. It denies plugins and form submissions. It permits local blob workers and inline styles. Development permits the Vite development script and loopback WebSocket. These development exceptions do not belong in a public production policy.

The inspected application renders file names, descriptions, notes, and errors as React text. The fallback screen uses `textContent`. No runtime `innerHTML`, `dangerouslySetInnerHTML`, expression evaluation, or user-selected script URL was found in application source. CSV text export escapes quotes and prefixes cells that can start a spreadsheet formula. Numeric columns contain generated decimal amounts. These checks reduce injection paths. They are not a proof for every browser or spreadsheet product.

The local development and preview response-policy gap is closed by the inspected [Vite configuration](../../hearth/vite.config.ts). Both servers send a full HTTP CSP. It includes `frame-ancestors 'none'`. It also applies to the separate PDF worker response. The response allows same-origin connections and WebAssembly compilation through `wasm-unsafe-eval`. It does not permit JavaScript `unsafe-eval`. Development retains its limited refresh and loopback WebSocket exceptions. The HTML meta policy remains in place.

The servers also send `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and a policy that disables camera, microphone, and location access. The hosting tests check actual response headers. They do not infer them from HTML. A meta policy cannot enforce `frame-ancestors`. A separate worker needs its own response policy. See [the frame-ancestors directive](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors) and [worker content security policy](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers#content_security_policy).

The [hosting tests](../../hearth/e2e/hosting.pw.ts) block service workers so an old cached response cannot supply their result. They check HTML, the real PDF worker file, and a local WebAssembly file. A same-origin iframe fails to expose the app. A test-only probe is appended to the actual worker response while retaining its response CSP. Local fetch and a small WebAssembly compilation succeed. A synthetic remote fetch fails before the test's network route receives a request. The route would intercept a regression. It sends no external request.

The platform owner reported all four hosting checks and a real PDF import passing in Chromium and WebKit. The PDF test also removes `Promise.withResolvers`. This reviewer inspected the configuration and test code. This reviewer did not rerun those browser checks. They are local-server evidence for the tested files and browser engines.

Public static hosting still needs equivalent HTTP headers on its own HTML, worker, and support-file responses. It must serve JavaScript modules and WebAssembly with the correct content types. The Vite configuration does not configure that host. No public host was deployed or tested.

The Vite policy also does not configure the native Capacitor resource server. Native app-bound domains limit navigation. They do not prove that worker requests are blocked. No hostile-file network escape was reproduced. Native worker response enforcement and request behavior remain separate checks. Do not claim a universal no-network barrier.

The normal application has no bank connection, AI request, analytics service, or automatic sync. Runtime requests found in application code load local assets. This supports a claim about normal app behavior. It does not protect against hostile first-party code. The web host or a compromised dependency can supply code that reads the origin database. `connect-src 'self'` also permits requests back to that host. A local-data statement must retain this trust limit.

The generated service worker caches only its build asset list. It does not cache selected statements, recovery files, reports, or application API responses. It handles exact same-origin GET asset URLs. It does not use `skipWaiting`. The app warns about waiting updates and unsaved work. Browser tests cover a waiting update and retained saved state.

The cache name has an origin-wide `hearth-shell-` prefix. One dedicated app origin avoids interference with another Hearth scope. Public deployment must contain only reviewed build assets. Files placed inside an allowed build asset directory become part of the shell. The build now emits a `hosting-policy` asset from the configured response headers. Its content enters the shell hash. A configured policy change can therefore replace cached responses through a new shell version. This asset records headers. It does not set server headers. The build hash is not a signature or an independent check of the publisher. Cached code can remain in use while offline. A release process needs an update and rollback policy.

Dependencies are pinned in the package lock. The platform owner reported no known production advisories from `npm audit --omit=dev`. That result is time-specific. It is not a dependency audit or a guarantee. Recheck the lockfile, notices, production advisories, and actual distributed files before each release.

## Native files, backups, and device controls

Native assets are bundled. Remote server configuration, mixed content, WebView debugging, and the native HTTP override are disabled in source. Android removes the Internet permission. Packaged-APK checks with `aapt` have confirmed its absence in multiple CI builds. iOS limits app-bound navigation to `localhost`. Actual native request behavior remains a separate execution check. Use the root test record for the tested artifacts and commits.

The active native SQLite database is unencrypted. Its protection relies on the operating-system app sandbox and device controls. This review did not verify the device lock configuration, a specific file-protection class, a rooted device, or a compromised operating system. There is no app-specific access lock. Do not describe native storage as a password vault.

Android source disables app backup and declares exclusions for cloud backup and device transfer. Its file provider is not exported. It grants access only to the `hearth-exports/` cache subtree. There is no broad storage permission. Android documentation describes the platform backup controls. Actual manufacturer and device-transfer behavior still requires evidence. See [Android Auto Backup](https://developer.android.com/identity/data/autobackup).

iOS prepares the Library, Documents, and database directories before loading the budget. It sets and verifies their backup-exclusion flag. A failure shows a static error instead of opening the budget. The configured database path matches the prepared directory. Apple supports excluding a directory of related files. File operations can reset resource values. Source checks do not prove the contents of every device backup. See [Apple backup guidance](https://developer.apple.com/documentation/foundation/optimizing-your-app-s-data-for-icloud-backup).

Native exports use random per-export folders in the private cache. File names are normalized and cannot choose a parent path. Only one share can run at a time. iOS removes the temporary copy after share completion or cancellation. Android retains it for five minutes after chooser completion so the receiver can read it. Startup and later exports also clean expired app folders. A missing Android completion result does not report a confirmed save.

Cleanup is best effort. Suspension, a crash, or an operating-system error can delay it. Removal is not secure erasure. A user-selected recipient or cloud destination can retain another copy after app cleanup. Native sharing and cleanup tests currently mock the bridge. A successful receiver read, cancellation, resumed cleanup, and backup exclusion need native execution evidence.

## Test evidence and limits

At 04:27, this reviewer ran these checks against synthetic inputs:

```text
vitest run src/storage/backup.test.ts src/storage/unsaved-recovery.test.ts
           src/export/native-download.test.ts src/import/import.test.ts
Result: 34 tests passed in 4 files.

node --test scripts/offline-shell.test.mjs scripts/native-config.test.mjs
Result: 6 tests passed.
```

The backup tests include fresh randomness, wrong passwords, changed metadata, changed ciphertext, bounded key settings, unknown fields, and exact plaintext/tag boundaries. The export tests include receiver grace time, cancellation, path limits, missing plugins, and stale-folder cleanup. The six configuration tests inspect source and generated worker behavior. They do not execute the mobile operating systems.

Existing browser-store tests use a synthetic IndexedDB implementation. Native repository tests run real SQLite in an isolated Node child process. Separate tests mock the official bridge. These tests cover atomic writes, revision conflicts, failed commit acknowledgment, rollback failure, preserved migration sources, corrupt records, and retained history. They do not prove native bridge behavior during process termination.

The root agent owns build, browser, CI, and native execution results. Use [STATUS.md](STATUS.md) for current counts. At this review point, native compiler passes existed, but native execution was not a pass. Later results must name the tested commit, operating system, device or simulator, and scenario.

### Native backup diagnosis at checkpoint `2792878`

The root agent reported manual save and process-restart checks passing on both native platforms at this checkpoint. Backup cancellation checks still failed. This reviewer inspected the failure captures and the crypto, file, share, and test code. No production source changed during this diagnosis.

The iOS screenshot `41E349AF-5AB9-498E-8924-66FE46FC4E4C.png` already shows the native share sheet. It displays the encrypted backup file name, `JSON · 1 KB`, and the Copy and Save to Files actions. The matching accessibility capture `7A5EF42E-5CB0-49A2-8EC7-06CEB8C4A779.txt` contains a `Popover`, `ShareSheet.RemoteContainerView`, and `PopoverDismissRegion`. It has no share-sheet Close button. The test waits for that absent button. Encryption and temporary-file creation reached native share presentation. Cancellation, removal of that temporary file, and decryption of the actual native file were not proved by this failed test.

Android's `phase4/dom.json` reports a secure `https://localhost` context and available crypto and export plugins. It also reports password lengths `[0,0]`, an invalid form, and the 12-character password error. Its probe records a submit but no crypto or export-plugin call. `status.json` reports zero export folders. This failure occurs before key derivation or sharing.

The Android test uses Espresso `webKeys` to fill both passwords. Its pre-submit DOM validity check passes. The backup fields are controlled React inputs. Their submitted values come from React state. In contrast, manual transaction fields use `defaultValue` and read `FormData` at submit. This difference explains why DOM changes alone can pass the manual transaction flow but fail the backup flow.

This reviewer ran a focused browser probe against the built app on temporary loopback origin `http://127.0.0.1:4186/`. It used a fresh browser context, blocked service workers, and created only an empty synthetic budget. The probe changed no source file.

| Probe | Observed result |
| --- | --- |
| Assign each password with `field.value`, then dispatch a bubbling `input` event | Both DOM lengths were 29. Form validity was true. Export then showed the 12-character error and reset both DOM lengths to zero. |
| Use the native `HTMLInputElement.prototype.value` setter, then dispatch bubbling `input` and `change` events | Export produced an encrypted backup download. |

This reproduces the controlled-state symptom. It supports a test-input correction. It does not execute the exact Android Atom or prove Android software-keyboard entry. React's installed value-tracking code also explains why a script assignment can update the DOM tracker without updating component state. Keep password validation and encryption unchanged.

The smallest test corrections are separate. The iOS test must detect the actual share sheet and dismiss its exposed popover region with a real gesture. It must then confirm that the sheet closes, the backup form becomes enabled, no success reminder appears, and the private export copy is removed. Android must deliver input that updates the controlled field state. Prefer real native input where practical. If a test-only DOM setter is used, label that limit and verify that the value survives a React render before submission. Continue checking crypto progress, chooser presentation, cancellation, and bounded cache retention.

The Android PDF phase stopped while selecting the account type. This backup diagnosis provides no evidence of a parser defect. The root agent owns the corrected native rerun and its final result.

## Open release gates

| Priority | Gate | Evidence needed |
| --- | --- | --- |
| High | Public web origin and response policy | Choose a dedicated stable HTTPS origin. Inspect real HTML and worker response headers. Test framing denial, local PDF import, offline reload, and the update path on that host. |
| High | Native request-policy claims | Keep the normal-flow local-processing statement. Test native worker request behavior separately. Any stronger hostile-code confinement claim needs native enforcement and device evidence. |
| High | Native storage and lifecycle | Pass native create, reopen, restore, migration, conflict, background, and process-termination checks. Confirm old or new committed state. Refuse unsupported schema without reset. |
| High | Native sharing and backup exclusions | Verify final manifests, OS exclusion flags, selected receiver reads, cancellation, and stale-cache cleanup. Check upgrade behavior. |
| High | Accurate privacy and retention claims | State readable active storage, same-origin and update trust, 20-snapshot retention, best-effort cleanup, external share destinations, and no password recovery. Avoid universal no-network and secure-erasure claims. |
| Medium | Capacity and hostile inputs | Measure large histories, near-quota writes, memory use, and recovery export on target devices. Run malformed-file cases. Set a supported practical size from evidence. |
| Medium | Release supply chain and rollback | Review production advisories, dependency notices, store encryption declarations, distributed assets, signed builds, and a tested rollback plan. |

No new security feature is proposed for automatic inclusion. App locking, active-storage encryption, and stronger native request confinement require a product decision and separate testing. Record user decisions in [QUESTIONS.md](QUESTIONS.md).
