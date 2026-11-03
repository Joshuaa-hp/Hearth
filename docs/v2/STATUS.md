# Hearth v2 work record

Date: November 3, 2026. Time zone: America/Los_Angeles.

## Current checkpoint

Updated for the 7:00 a.m. review. The latest tested code checkpoint is `2792878` on `codex/hearth-v2`. Its completed CI run is `41640061037`.

- Repository: [Joshuaa-hp/Hearth](https://github.com/Joshuaa-hp/Hearth). The rename was verified. The repository is private.
- Draft pull request: [Hearth v2 foundation](https://github.com/Joshuaa-hp/Hearth/pull/1).
- Main still contains the existing app. The new app is in `hearth/`. The existing app and household data remain unchanged.
- All project records are under `docs/`. Current v2 instructions start in [README.md](README.md).
- The morning report includes all four unresolved questions in [QUESTIONS.md](QUESTIONS.md). No answer has been recorded yet.

## Verified result

The React/TypeScript web app runs without a Python service. It has four main screens: Month, Transactions, Plan, and Settings. It imports supported CSV and text PDF files locally. It supports review, corrections, category hierarchy, monthly plans, rules, batch deletion, PDF reports, CSV exports, and full backups.

Card payments remain transfers. Purchases count once. Refunds reduce spending. Repeated source occurrences and stale saves have guards. An explicit restore can preserve old saved duplicates for review. It does not delete them silently.

Browser data uses IndexedDB. Native data uses SQLite. Password-protected backups are encrypted. Active databases are not encrypted by Hearth. A failed save can be exported as a separate unsaved recovery file. Restore validates and previews its complete replacement scope.

The production web build and formatting check pass. Local checks passed 114 unit tests, 6 shell/native-configuration checks, and 32 Chrome user flows after the shorter screens and hosting headers. Remote run `41640061037` passed all 114 unit tests, the shell/native-configuration checks, and all 32 user flows in each of Chromium and WebKit. Test data is synthetic. Tests use port 4174 and a separate browser context.

The Windows launchers passed start, reuse, stop, and process-identity checks. **Start Hearth.cmd** opens v2 at `http://127.0.0.1:4173/`. **Stop Hearth.cmd** stops its local preview server. The stable address matters because browser data belongs to the exact origin. **Start Budget.cmd** still opens v1 on port 8765.

See [VERIFICATION.md](VERIFICATION.md) for commands, results, and limits. The first v1 baseline passed 28 Python tests and 6 frontend tests.

## Native status

Both Android and iOS app builds pass in CI. Android's instrumentation APK also compiles. The packaged Android permission check finds no Internet permission. These results do not prove native use or a public release.

The iOS 26 simulator now creates a budget, enters and saves a manual transaction, terminates the app, and verifies the same transaction after relaunch. This passes the previous keyboard failure. The test then fails while looking for a Close button on the share sheet. Artifact review confirms that the native share sheet is already open with the generated encrypted JSON file. This iOS presentation has no Close button. The test is being corrected to use its native dismissal control. Cancellation and cleanup still need a passing execution result.

Android's manual-save phase and separate process-restart phase both pass. Its PDF phase fails at account-type selection before PDF parsing starts: the test cannot find the native Credit card option. The backup phase reaches an empty-password validation error before encryption. A focused browser probe reproduced how a synthetic DOM value assignment can pass HTML validation without updating React's controlled state. The native tests are being corrected to use real taps and key events. These failures do not prove a PDF parser or crypto defect. A successful native backup still needs execution evidence.

Android tests are prepared for manual save, process restart, encrypted-share cancellation, local PDF worker import, and native Back during review. The PDF fixture is generated in test code. That test bypasses the OS document picker. Actual file-picker and receiver behavior remain separate checks.

Declared minimums are iOS 16.4 and Android WebView 110. Minimum-version execution and physical-device use remain release gates. Unsupported runtimes show a local update message before opening storage.

## Current work and owners

All delegated agents use GPT-6.1 Sol with extra-high reasoning.

| Owner | Current area |
| --- | --- |
| Architect | Domain/storage review, architecture contracts, security review, native diagnosis |
| Planner | App interface, shorter empty Month, compact import detail, design and UX records |
| Platform | Native keyboard support, test gesture bounds, build configuration, web response policy |
| Root | Integration tests, CI workflow, Git, current state, verification record |

Keep changes within these areas. Native failures take priority over new features. Do not push an unfinished agent edit. Do not cancel a useful native run with an early follow-up push.

The security review found two web hosting requirements: a dedicated stable origin and HTTP response policies for documents and worker assets. Local development and preview headers now pass actual iframe and worker checks in Chromium and WebKit. Public static hosting still needs its own configuration and verification. Native worker network confinement is not yet proved. See [SECURITY-REVIEW.md](SECURITY-REVIEW.md).

## Working controls

- Keep household statements, databases, seeds, backups, exports, credentials, signing keys, and unrelated research out of Git.
- Use synthetic data for tests. Do not load a household browser profile.
- A backup moves budget data between devices. Git moves source code only. No automatic sync or merge exists.
- A source build, browser test, or simulator test is not a physical-device or store-release pass.
- Do not sign, publish, or merge into main without the required release work and scope.
- Record morning answers in `QUESTIONS.md` before changing the product assumptions.

## Continue work

Read [README.md](README.md) for local use and [PRODUCT-PLAN.md](PRODUCT-PLAN.md) for scope and release gates. Use [PLATFORM.md](PLATFORM.md) for the installed Node/npm fallback and native commands. Use [VERIFICATION.md](VERIFICATION.md) for the full test history. [UX-REVIEW.md](UX-REVIEW.md) and [SECURITY-REVIEW.md](SECURITY-REVIEW.md) distinguish evidence from open checks.
