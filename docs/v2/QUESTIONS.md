# Questions for the first review

No answer is required before the 2026-11-03 07:00 America/Los_Angeles review. Continue with the assumptions below. These questions do not authorize publication or changes to private financial files.

| Priority | Question | Safe working assumption |
| --- | --- | --- |
| 1 | Should two people edit one budget on separate devices? | Each device has its own budget. Transfer a backup by hand. No automatic sync or merge. |
| 1 | Which phone and tablet should receive the first native test? | Test the local web version first. Prepare native source. Record untested platforms explicitly. Confirm the Mac/Xcode and Android toolchains before native builds. |
| 1 | Should a backup require a password by default? | Offer clear encryption choice if implemented. Explain plain backups. Never claim active data encryption from backup encryption. |
| 2 | Should the first import support only Chase or also mapped CSV? | Support known tested columns. Reject unsupported layouts with a clear error. Do not guess silently. |
| 2 | Should savings transfers remain outside spending? | Keep transfers excluded. A user can classify an outgoing allocation as an expense when intended. |
| 3 | Should the next milestone be a private device test or preparation for a public store release? | Keep work private. Before submission, confirm the owner of signing keys, store accounts, privacy policy, and support contact. |

## Established decisions and findings

- A fresh browser starts with the previous calendar month. Remember the last selected month after that. This follows the existing household workflow.
- Keep generic categories at zero targets. Restore private household data only through an explicit backup.
- Keep local text PDF parsing. State unsupported formats. OCR and split transactions remain deferred.
- Treat starting balance as an explicit value. Do not copy it silently with monthly targets.
- This session runs on Windows. Do not claim an iOS build or TestFlight test without the required Mac and Xcode work.
- Active browser storage is plain IndexedDB. Backup password protection is a separate feature.

## Review order

1. Walk through first open, one import, a correction, plan edit, and backup restore.
2. Confirm the local data and no-sync model.
3. Choose first native test devices and required OS versions.
4. Resolve backup defaults and import priorities.
5. Set a public release milestone only after reviewing the test record.
