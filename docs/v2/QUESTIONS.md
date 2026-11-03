# Questions for the first review

No answer is required before the 2026-11-03 07:00 America/Los_Angeles review. Continue with the assumptions below. These questions do not authorize publication or changes to private financial files.

| Priority | Question | Safe working assumption |
| --- | --- | --- |
| 1 | Should two people edit one budget on separate devices? | Each device has its own budget. Transfer a backup by hand. No automatic sync or merge. |
| 1 | Which phone and tablet should receive the first private device test? | Test the local web version first. Prepare native source. Record untested platforms explicitly. Confirm the Mac/Xcode and Android toolchains before native builds. |
| 1 | Must a later release require an app unlock and encrypted active storage? | The current active database is not encrypted by Hearth. Use OS device protection and password-protected backups for the private prototype. Do not claim that this is the final security design. |
| 2 | Should the first import support only Chase or also mapped CSV? | Support known tested columns. Reject unsupported layouts with a clear error. Do not guess silently. |

## Established decisions and findings

- A fresh browser starts with the previous calendar month. Remember the last selected month after that. This follows the existing household workflow.
- Keep generic categories at zero targets. Restore private household data only through an explicit backup.
- Keep local text PDF parsing. State unsupported formats. OCR and split transactions remain deferred.
- Treat starting balance as an explicit value. Do not copy it silently with monthly targets.
- This session runs on Windows. Do not claim an iOS build or TestFlight test without the required Mac and Xcode work.
- Active browser storage uses IndexedDB. Native app storage uses SQLite. Hearth does not encrypt either active database.
- Backup password protection is enabled by default. A plain backup remains an explicit choice. Backup encryption does not encrypt active storage.
- Keep transfers excluded from spending. A user can classify an outgoing savings allocation as an expense when intended.
- Keep work private. Before a public submission, confirm the owner of signing keys, store accounts, privacy policy, and support contact.

## Review order

1. Walk through first open, one import, a correction, plan edit, and backup restore.
2. Confirm the local data and no-sync model.
3. Choose first native test devices and required OS versions.
4. Resolve the active-storage security requirement and import priorities.
5. Set a public release milestone only after reviewing the test record.
