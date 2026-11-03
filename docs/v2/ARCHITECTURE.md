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

## Persistence and recovery

Use IndexedDB for local state and revision history. Commit the new snapshot and its history in one storage transaction. Check the expected revision inside that transaction. Use a cross-tab notification only to request a reload. It is not a substitute for the revision check.

Keep the last 20 snapshots for local recovery. A restore or recovery creates a new revision. Validate an entire backup before replacing active data. Reject a future schema version. Do not import private v1 files automatically. The user selects a v1 JSON backup for an explicit migration.

Reject unknown backup fields rather than discard data from a newer feature. Accept the known preview fields that v1 saved on transaction rows. Retain all financial fields and source fingerprints. Existing duplicate counts can be restored explicitly. A normal save cannot increase duplicate source counts.

Browser storage belongs to one origin. An origin includes the scheme, host, and port. Use one stable local URL. A different development or preview port has a separate budget store. The old Python database remains separate until the user restores a selected JSON backup.

Browser storage can be removed by the user or by the browser. Request persistent storage where available. A recovery file is still necessary. Native WebView storage also needs device testing before a release durability claim. [MDN Storage API](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API)

Support encrypted recovery files through Web Crypto. Use a random salt, a unique AES-GCM nonce, and a passphrase-derived key. Authenticate the envelope parameters. Never store a passphrase. A forgotten passphrase cannot be recovered. Local browser storage is not encrypted by this backup feature. The UI must describe this limit accurately.

The implemented file format uses PBKDF2-HMAC-SHA256 with 600,000 iterations, a random 16-byte salt, AES-256-GCM, a random 12-byte nonce, and a 128-bit authentication tag. The authenticated header includes its version and key settings. The decoder bounds key settings before key derivation. This uses the browser's Web Crypto API. The iteration choice follows current OWASP PBKDF2 guidance. It does not imply FIPS certification. [MDN deriveKey](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey), [MDN AES-GCM parameters](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams), [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## File processing

Keep CSV parsing and PDF text extraction on the device. Bundle PDF.js and its worker locally. Use limits for file size, page count, and extracted text. Abort cancelled work. Reject unsupported and scanned statements with a clear message. Do not add remote OCR.

PDF.js separates the display layer and the worker core. Both files ship inside the app bundle. The platform owner selected `pdfjs-dist` 5.4.624 for compatibility with Node 22.12. [PDF.js getting started](https://mozilla.github.io/pdf.js/getting_started/)

Parsing returns an editable preview. It does not save rows. Commit only selected and reviewed rows. Compare supported PDF statement totals before allowing a confident reconciliation claim. Never label an unsupported total as verified.

## Boundaries and consequences

The UI calls pure domain functions and an asynchronous repository. Domain functions do not access browser storage. The parser does not persist files. Reports read a validated snapshot. These boundaries permit a later native SQLite or encrypted vault adapter without changing financial rules.

The initial web build is useful without a backend. A second device has its own local budget. There is no automatic sync. App-store delivery, secure native key storage, native share-sheet behavior, and device restore checks remain release work.

## Action items

1. Freeze the TypeScript contract in `CONTRACTS.md`.
2. Implement strict validation, atomic revisions, and explicit restore.
3. Test refund accounting, repeated imports, same-file occurrences, and stale saves.
4. Test CSV and supported PDF layouts with synthetic files.
5. Verify keyboard, touch, safe-area layout, and offline startup.
6. Record native build and device checks as pending until they run.

## Core verification

At 02:38 local time, 34 domain and storage tests passed. The full TypeScript check passed. Tests use synthetic records and an isolated IndexedDB implementation. They cover atomic concurrent saves, stale restore, quota rollback, 20-save retention, recovery, unknown fields, integer totals, legacy whitespace and occurrence fingerprints, partial-file imports, unread-row rejection, and encrypted backup tamper detection. Native device durability remains untested.
