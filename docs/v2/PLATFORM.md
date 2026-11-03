# Hearth v2 platform

## Current result

Hearth v2 uses React, TypeScript, Vite, and Capacitor. The package file pins each direct dependency. The lockfile pins the full package tree.

The web build works on this Windows computer. Android and iOS source projects are prepared. Capacitor can copy the web bundle and register the native plugins. Private CI run `41624174166` compiled Android debug and an unsigned iOS simulator app from commit `b439c95`. That compile does not prove native runtime behavior.

The Python version stays in `app/`. Its launchers stay available. Hearth v2 does not open or change its database.

## Install and build

Use Node.js 22.12 or later. The current verified runtime is Node 22.12.0 with npm 10.9.0. [Vite requirements](https://vite.dev/guide/) and [Capacitor requirements](https://capacitorjs.com/docs/getting-started/environment-setup) support this runtime.

Run these commands in `hearth/`:

```powershell
npm ci --registry=https://registry.npmjs.org --no-audit --no-fund
npm run build
```

The install command downloads code from the official npm registry. It does not read statement files. Later builds use the installed packages. The app has no AI service, bank connection, analytics, remote font, or remote script.

The npm shim on this computer is broken. Use the installed npm CLI directly when necessary:

```powershell
$hearthNode = 'C:\Program Files\nodejs\node.exe'
$hearthNpmCli = 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js'
& $hearthNode $hearthNpmCli ci --registry=https://registry.npmjs.org --no-audit --no-fund
& $hearthNode $hearthNpmCli run build
```

These commands do not change a global Node or npm installation. The build has no nested npm command. It copies local PDF.js support files, creates license notices, builds the app, and creates its offline shell.

## Start and stop

Open `Start Hearth.cmd` from the workspace root. It builds the app. It starts a hidden static server at `http://127.0.0.1:4173/`. It opens the default browser. It shows install instructions if project packages are missing. It never downloads packages without a separate install command.

Use `Stop Hearth.cmd` to stop the server. The stop command checks the executable, project path, server arguments, and process creation time. It does not stop a process that fails those checks. Logs and the process record are under ignored `data/` files.

For a check that must not open a browser:

```powershell
.\Start-Hearth.ps1 -NoBrowser
.\Stop-Hearth.ps1
```

A second start reuses the verified server. Stop the server before starting a new build. Close old Hearth tabs after an app update so the new offline shell can activate.

Keep the same browser and URL for the same budget. Browser storage belongs to its origin. An origin is the protocol, host, and port. `127.0.0.1:4173`, `localhost:4173`, development port 5173, and test port 4174 use separate records. Export a backup before changing the origin or clearing site data.

## Offline behavior

Visit the production app once while the local server runs. Its service worker saves only an exact list of built app files. The list includes code, icons, fonts, PDF.js support files, and license notices. It does not include statements, database records, API responses, CSV exports, PDF reports, or backups.

The worker serves only same-origin GET requests for those files. It does not add runtime requests to the cache. It never caches POST requests. Old shell caches are removed when the next shell activates. Budget records use the storage adapter, separately from the shell cache.

Native bundles contain their own web files. They skip service-worker registration. They do not load a development server or remote app URL.

## HTTP response policy

The Vite development and preview servers send security headers. `Content-Security-Policy` includes `frame-ancestors 'none'`. `X-Frame-Options: DENY` also blocks framing. These are HTTP response headers. An HTML meta policy cannot enforce `frame-ancestors`. The servers also send `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. The app does not use camera, microphone, or location APIs, so `Permissions-Policy` disables those capabilities. [Vite server headers](https://vite.dev/config/server-options#server-headers), [preview headers](https://vite.dev/config/preview-options#preview-headers).

The response policy permits only same-origin scripts, connections, fonts, and PDF support files. Existing local blob and image sources stay permitted. The PDF worker gets this policy on its own `.mjs` response. A worker does not inherit the document meta policy. PDF.js uses local WebAssembly decoders, so the response policy permits `wasm-unsafe-eval`. It does not permit JavaScript `unsafe-eval`. The document meta policy stays in place and combines with the response policy. Only the development server adds the current inline refresh script and loopback development WebSocket exceptions. [Worker policy](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers#content_security_policy), [WebAssembly policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src#unsafe_webassembly_execution).

The build includes a small `hosting-policy` asset. Its content changes the offline shell version when the response policy changes. Close old tabs after an update so the new shell can activate and replace old cached responses. The asset records the required headers. It does not configure a web server.

A static public host must set equivalent HTTP headers on HTML, JavaScript worker, and support-file responses. It must serve `.mjs` as JavaScript and `.wasm` as `application/wasm`. Use a dedicated, stable origin. Other applications on the same origin share its storage and script authority. Built files alone cannot enforce response headers or prevent framing. No public host was deployed in this work.

Vite headers do not configure the native Capacitor resource server. Native worker-response CSP enforcement is a separate release gap. Android's removed INTERNET permission is a separate defense. It does not prove iOS worker confinement. Native worker policy needs its own source and device checks before a release claim.

## Imports and reports

CSV and PDF parsing run on the device. A parsed result is a draft. It does not save records. The user must review transaction types, categories, possible duplicates, and selected rows before commit.

CSV parsing accepts quoted fields, quoted line breaks, UTF-8, Windows-1252, and empty trailing Chase fields. It rejects nonempty surplus fields and invalid rows. It uses integer cents. It does not round amounts. Ambiguous transfer text stays in the totals and gets a review notice.

PDF.js uses its matching legacy library and worker from the same pinned version. Both include compatibility code for newer PDF.js APIs such as `Promise.withResolvers`. Font, character-map, and decoder files stay local. Imports are limited to 20 MB and 100 PDF pages. OCR is not included. PDF row extraction can be incomplete. Supported Chase card summaries are checked independently. A mismatch blocks that draft. Other PDFs require a manual comparison with statement totals.

Reports use the saved month only. Refunds reduce spending. Transfers stay outside income and spending. CSV exports use full category paths and protect spreadsheet formula cells. PDF reports include full category names, group totals, zero targets, and progress bars. Long names wrap and continue on later pages.

PDF reports use local Noto Sans fonts. Accented Latin, Greek, and Cyrillic names have test coverage. If the font lacks a required character, the PDF export gives an error. It does not silently replace that name. CSV keeps Unicode text.

## Native storage and file export

Native builds use the SQLite adapter. Web builds use IndexedDB. The native active database is not encrypted by Hearth. Password-encrypted backup files are a separate feature. Native installation, browser storage, and another device do not share one budget automatically.

The native database path is `Library/CapacitorDatabase` on iOS. Android disables automatic cloud backup and device transfer for app files, databases, preferences, and external app files. It also disables cleartext traffic and removes the INTERNET permission.

On iOS, startup sets and reads back the OS backup-exclusion flag for the app Library, Documents, and database folders. The budget does not start if that step fails. The cache is temporary OS storage. These source controls still need device and restore tests. They do not control a copy that a user deliberately exports.

The native export adapter uses the official [Filesystem API](https://capacitorjs.com/docs/apis/filesystem) and [Share API](https://capacitorjs.com/docs/apis/share). It writes a temporary file into private cache. The system dialog lets the user choose a destination. The user controls that destination and any cloud or messaging app selected there. Hearth does not upload the file itself.

Cancellation removes the temporary copy and does not mark a backup complete. iOS removes the copy after its share completion callback. Android keeps the copy for five minutes after the chooser closes. Android does not report when the receiving app finishes reading. A persisted expiry marker preserves this interval across a restart. Startup and new-export sweeps remove expired app export folders. A crash during an unfinished export uses a bounded expiry from creation. The app reports cleanup failures. Real device tests must confirm this interval before release.

The Android file provider exposes only `cache/hearth-exports/`. It does not expose general device storage. A share result without an identified Android receiver is treated as unconfirmed. It does not mark a backup complete.

## Native project commands

The repository contains `hearth/android/` and `hearth/ios/`. Capacitor uses `capacitor.config.json`. JSON avoids a TypeScript 7 compiler API conflict in the CLI on Node 22.12.

After a web build, run:

```powershell
npm run cap:sync
```

`cap sync` copies the built files and updates plugin bindings. It does not compile an app. The iOS project uses Swift Package Manager. Capacitor manages `ios/App/CapApp-SPM/Package.swift`; do not edit its dependency list by hand. [Native workflow](https://capacitorjs.com/docs/basics/workflow).

Android source requires JDK 21, Android SDK 36, Gradle 8.14.3, and Android Gradle Plugin 8.13.0. It targets SDK 36 and supports API 24 or later. This computer has SDKs 31, 33, 34, and 35 under `C:\Program Files (x86)\Android\android-sdk`. Its newest located JDK is 17.0.14. JDK 21, SDK 36, and a cached Gradle distribution were not found. No SDK install or license acceptance was performed.

iOS requires macOS and Xcode 26 or later for Capacitor 8. Hearth declares iOS 16.4 as its minimum. Xcode is not available on this Windows computer. [iOS setup](https://capacitorjs.com/docs/ios).

## Runtime baseline

Hearth declares Safari 16.4 or Chromium 110 as its browser baseline. The native iOS target is 16.4. Native Android still supports API 24 or later, but its WebView must be version 110 or later. Android OS version alone does not identify the WebView version.

These values match the [browser build targets in pinned PDF.js 5.4.624](https://github.com/mozilla/pdf.js/blob/v5.4.624/gulpfile.mjs#L82). The app uses that release's legacy library and legacy worker. Vite targets `chrome110` and `safari16.4`. A JavaScript build target changes syntax output. It does not supply missing browser APIs.

Before loading App or opening budget storage, a capability check verifies the required dialog, cloning, array, crypto, worker, stream, text, file-read, and cancellation APIs. It shows an update message when a required API is absent. It does not require `Promise.withResolvers`; the legacy PDF bundle supplies that method. Capacitor also checks the Android WebView version and has a local update page for an old component.

The exact minimum versions have not been executed in this session. The current simulator is iOS 26. Current Chromium and WebKit tests are separate evidence. A regression that removes `Promise.withResolvers` checks the actual local PDF import path. That check does not prove complete Safari 16.4 support. Run a minimum-version matrix before publishing a support claim.

On a prepared Android build machine:

```powershell
Set-Location android
.\gradlew.bat assembleDebug
```

The first native build can download Gradle, Android libraries, and Swift packages. These are build dependencies. Native build downloads do not include household records.

## Verification commands

Run these checks separately from `hearth/`:

```powershell
npm run typecheck
npm test
npm run check:shell
npm run check:native
npm run check:launcher
npm run build
npm run test:e2e
```

The shell and native configuration checks use Node's test runner. Unit tests use Vitest. Browser tests use Playwright and test origin `127.0.0.1:4174`. Launcher identity checks use Windows PowerShell. Those checks do not prove native runtime behavior.

The shared iOS `App` scheme also includes `HearthUITests`. Its focused test expects a fresh simulator install. It checks the welcome screen, creates an empty budget, saves one synthetic transaction, terminates the app, and checks that the transaction remains after relaunch. It has no reset command that could delete a user's budget. Remove a previous test installation on the dedicated simulator before repeating this fresh-install test.

On a prepared macOS build machine, choose an installed simulator and run:

```text
xcodebuild test -project ios/App/App.xcodeproj -scheme App -configuration Debug -destination 'platform=iOS Simulator,name=<installed simulator>' -only-testing:HearthUITests CODE_SIGNING_ALLOWED=NO
```

The simulator test result must be checked separately from the compile result. A simulator pass is not a physical iPhone test.

Android has four synthetic instrumentation phases in `local.hearth.budget.HearthPersistenceTest`. Build and install the debug app and its test APK once on a fresh dedicated emulator. Run phase 1. Force-stop the app from the host. Run phase 2 in a separate instrumentation call. Do not clear or reinstall its data between those phases. Run the PDF and backup checks as separate phases so one failure does not hide the other results.

```text
adb shell am instrument -w -e class local.hearth.budget.HearthPersistenceTest#phase1_createBudgetAndSaveSyntheticTransaction local.hearth.budget.test/androidx.test.runner.AndroidJUnitRunner
adb shell am force-stop local.hearth.budget
adb shell am instrument -w -e class local.hearth.budget.HearthPersistenceTest#phase2_verifySavedTransactionAfterProcessRestart local.hearth.budget.test/androidx.test.runner.AndroidJUnitRunner
```

Phase 1 creates a budget and a synthetic transaction. Phase 2 checks the saved row after the process restart. These tests use Espresso-Web as a test-only dependency. They do not need an app reset hook. Check each instrumentation result for failures.

`phase3_parseAndSaveSyntheticPdfWithNativeWorker` then supplies an 873-byte PDF generated inside the Java test. A test-only Espresso-Web Atom assigns a local `File` to the input and dispatches its change event. The user interface chooses an explicit card account and type. Real Review and Save actions parse and save the row. A worker probe requires a same-origin module worker, a `GetTextContent` request, replies, and no worker error. A main-thread fallback does not satisfy that check. The test also presses native Back on an unsaved review, cancels the leave prompt, and checks that the row remains after Activity and WebView recreation.

This phase does not test the Android document picker. Its fixture is one unencrypted page with a standard Western font. It does not test scans, OCR, image decoding, CJK character maps, arbitrary layouts, power loss, or a second full process restart after PDF save. The fixture and probe passed a separate desktop Chrome check. Native Android execution must be recorded separately.

`phase4_verifyEncryptedBackupCancellation` requests a password-encrypted backup, checks the native share chooser, cancels, and checks that the backup reminder stays unchanged. It accepts confirmed cleanup or a clear unconfirmed result with a bounded private-cache expiry. It logs that branch without file contents. It does not depend on the selected month.

Controlled account and password inputs use real Android pointer and key events. Read-only JavaScript checks geometry, focus, and values. It does not set those values or select an account option. The PDF file assignment remains the explicit test-only picker substitute. A failed Android phase captures the live screen, window tree, and bounded DOM diagnostics under private `files/native-smoke/` before closing its Activity. Passwords, plugin arguments, backup bytes, and file contents are omitted.

CI run `41663367323` for `9117a75` passed Android save and process-restart phases. Phase 3 parsed the synthetic PDF and passed its real native worker checks. It stopped before commit when Back did not open the unsaved-changes prompt. Phase 4 recorded 58 trusted password-input events, completed encryption and file writing, and opened the native share chooser. It stopped when Back did not cancel that chooser. The system log confirms that all four zero-time Back events were dropped as stale. The test now uses current timestamps, an explicit keyboard source, and checked event injection. Cancellation, import commit, and reopening the imported row still need a passing run.

The same run passed the full iOS UI test. This includes native save, process restart, encrypted share presentation, cancellation, and an unchanged backup reminder. A separate host check for cache cleanup could not run because its simulator was shut down. That host check remains separate from the UI result. These results do not prove physical-device behavior or complete PDF/share coverage.

The official App plugin forwards native Android Back presses to the UI. The UI decides whether to close a dialog, confirm unsaved changes, return to Month, or exit. Browser and iOS hosts keep their normal navigation behavior.

The official Keyboard plugin is pinned to 8.0.6. Its iOS `resize: 'native'` mode resizes the whole WebView when the keyboard opens. Startup restores the accessory bar with the official `setAccessoryBarVisible` API. This keeps keyboard dismissal and field navigation controls. A setup failure stops startup through the visible error boundary. The web keyboard fallback stays available. [Keyboard API](https://capacitorjs.com/docs/apis/keyboard).

Android keeps Capacitor 8.6's built-in SystemBars inset handling. It does not enable the Keyboard plugin's `resizeOnFullScreen` workaround. The pinned SystemBars source warns against that combination. Native tests must check entry, Save, keyboard dismissal, rotation, and background/resume. A source configuration or web test does not prove those native behaviors.

Prettier is a pinned development tool. `npm run format` formats maintained web source. Coordinate that command with other source edits. `npm run format:check` only checks formatting.

The icon PNGs are rendered from the local SVG. `npm run icons` recreates them with installed headless Chrome. It does not load budget records. The web manifest has 192-pixel and 512-pixel PNG fallbacks plus SVG icons. An Apple touch icon is included.

## Licenses and release gates

### Dependency audit on 2026-11-03

The production dependency audit reports zero advisories. The full audit reports four moderate package entries from two underlying advisories. They belong to this development-only chain:

```text
@capacitor/cli 8.6.0
  rimraf 6.1.3
    glob 13.0.6
      minimatch 10.2.6
```

The glob issue can continue a filesystem walk after an abort. The patched glob version starts at 14.0.2. [Primary advisory](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4).

The minimatch issue can use excessive CPU and memory when a caller accepts a hostile pattern with optimization level 2 or higher. The patched minimatch version starts at 11.0.1. [Primary advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249).

All four lockfile entries have `dev: true`. They do not run in the installed budget or parse statement contents. The reviewed Capacitor CLI cleanup calls use synchronous project paths without `glob: true`. Its rimraf wrapper only calls glob when that option is set. Hearth's `cap sync` and `cap update` commands do not use those archive or migration cleanup calls.

The latest verified Capacitor CLI and rimraf versions still use the affected dependency range. npm suggests a breaking downgrade to Capacitor CLI 4.8.2. That version does not fit this Capacitor 8 project. No downgrade, forced audit fix, or cross-major override was applied. Recheck these development advisories when the CLI dependency range is updated. Keep the production audit as a separate release check.

### Bundled notices

The build creates `THIRD_PARTY_NOTICES.txt` from installed production package licenses. It includes optional production paths, so it can list more packages than a particular browser session loads. PDF.js and font licenses are also kept beside their local assets.

The PDF.js legacy bundle embeds core-js 3.47.0. Its MIT notice is kept under `public/licenses/` and included in the generated notices. It is not a separate installed runtime dependency.

Noto Sans files come from the official [Noto repository](https://github.com/notofonts/noto-fonts). They use SIL Open Font License 1.1. The full notice is in `public/fonts/OFL.txt`. SHA-256:

```text
NotoSans-Regular.ttf B85C38ECEA8A7CFB39C24E395A4007474FA5A4FC864F6EE33309EB4948D232D5
NotoSans-Bold.ttf    C976E4B1B99EDC88775377FCC21692CA4BFA46B6D6CA6522BFDA505B28FF9D6A
OFL.txt             0DAB92D0544F7B233403F14B84A663BDBFA746982EDA629E7F4F9FFE1B036FEB
```

Before a native release, compile each target. Then test file picking, PDF workers, fonts, SQLite save/recovery, app restarts, force-stop, device lock, low storage, canceled shares, delayed file readers, backup exclusions, and restoration on real devices. Check keyboard and safe-area behavior. Check the merged Android manifest and packaged iOS privacy manifest.

The SQLite plugin includes SQLCipher even when the active database is not encrypted. Its [maintainer instructions](https://github.com/capacitor-community/sqlite) require an encryption declaration review before store distribution. Preserve all required native dependency notices. Complete store privacy and signing checks before publishing. Signing and publication are outside this work.
