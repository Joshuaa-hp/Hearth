# Product decisions and remaining questions

Joshua answered the morning questions on November 3. He also requested architecture research for private household invitations and budget sharing. This authorizes planning. It does not authorize deployment, a hosted budget service, or changes to household financial files.

| Topic | User direction | Status |
| --- | --- | --- |
| Household access | An invited spouse or privileged household member should edit an incomplete budget or view a past budget. Keep the local privacy goal. | Requested future feature. The current app does not implement invitations or sync. |
| Where sharing works | Joshua asked the team to investigate and recommend a safe route. He asked whether invitations and shared budgets can use encryption without a conventional user-account service. | Architecture research authorized. No cloud-storage or remote-access option has been selected by the user. |
| Test devices | Test the second-newest iPhone generation and newest iPad. Joshua will arrange iPhone testing. | Relative device targets recorded. Verify exact model names and OS versions before testing. Android physical-device selection remains open. |
| App unlock and storage encryption | Joshua requested a plain-language explanation. | No final security setting was selected. Current active stores remain unencrypted by Hearth; password-protected backup files are encrypted. |
| Bank integrations | Joshua reaffirmed that the app must have no bank integrations. | Confirmed constraint. The earlier Chase question concerned uploaded file layouts only. |

## Terms to clarify

- **App unlock:** an additional check before showing the budget. On a phone, this can use a device-supported biometric check or a passcode. The current app has no such extra lock.
- **Active-storage encryption:** encrypt the saved budget that the app uses every day. A lock screen alone does not add this protection. Current Hearth does not add database encryption.
- **Backup encryption:** protect an exported backup file. This is already implemented when password protection is selected. It does not encrypt the active database.
- **End-to-end encryption:** encrypt shared budget contents on an authorized device and decrypt them only on another authorized device. A delivery service can carry encrypted content without holding its decryption keys. Device trust, membership, recovery, and software integrity still need their own controls.
- **File-format support:** recognize the columns or page layout of a file that the user downloads and selects. Chase formats were the initial tested examples. Wider CSV or PDF support would still use manual file selection and local processing. No bank login, bank credential storage, or automatic bank download is planned.

Recommendation: add protected active storage and a tested unlock/key policy before a release that includes household sharing. Use synthetic data until that protection and recovery work pass review. This is the team's recommendation, not a security setting that Joshua has already selected.

## Proposed sharing direction

Keep solo use local and free of a required service account. Design optional encrypted household sharing around a household-owned hub. Start on the home network. Consider a private remote connection later. A hosted encrypted relay would be a separate opt-in product decision because it would store encrypted copies outside the household.

An invite needs device identities and permission records. It does not require an email-and-password account. Keep those records on the household hub in the proposed first design. Do not describe a shared read key as write permission. Do not claim that removing access erases previously downloaded data.

See [HOUSEHOLD-ARCHITECTURE.md](HOUSEHOLD-ARCHITECTURE.md), [HOUSEHOLD-FLOWS.md](HOUSEHOLD-FLOWS.md), and [SHARING-PLATFORM-REVIEW.md](SHARING-PLATFORM-REVIEW.md). These are proposed plans. The current application remains unchanged.

## Established decisions and findings

- A fresh browser starts with the previous calendar month. Remember the last selected month after that. This follows the existing household workflow.
- Keep generic categories at zero targets. Restore private household data only through an explicit backup.
- Keep local text PDF parsing. State unsupported formats. OCR and split transactions remain deferred.
- Treat starting balance as an explicit value. Do not copy it silently with monthly targets.
- This workspace runs on Windows. Remote CI has compiled unsigned Android and iOS builds. This does not confirm physical-device use, a signed release, or TestFlight distribution.
- Active browser storage uses IndexedDB. Native app storage uses SQLite. Hearth does not encrypt either active database.
- Backup password protection is enabled by default. A plain backup remains an explicit choice. Backup encryption does not encrypt active storage.
- Keep transfers excluded from spending. A user can classify an outgoing savings allocation as an expense when intended.
- Keep work private. Before a public submission, confirm the owner of signing keys, store accounts, privacy policy, and support contact.

## Review order

1. Walk through first open, one import, a correction, plan edit, and backup restore.
2. Review the proposed household hub, device pairing, and permissions model.
3. Resolve active-storage protection, recovery, and the exact first device models.
4. Select additional uploaded-file formats after clarifying the file-only import model.
5. Prove cross-platform connection setup and the sharing security design before implementing a release feature.
6. Set a public release milestone only after reviewing the test record.
