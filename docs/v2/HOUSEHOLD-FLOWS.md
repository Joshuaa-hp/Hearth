# Proposed household sharing flows

Status: planning only. No sharing feature or service has been added. No live invitation has been sent. This proposal does not certify security, background sync, or device support.

## Recommendation

Keep private use local and accountless. Add a separate household budget only when the owner chooses it. Use an optional household hub on an always-on home computer or NAS. A NAS is a storage device on the home network. Start on the home local area network (LAN). Add access through a private virtual network (VPN) after local sharing passes tests. Keep a hosted relay optional for a later release.

The hub would store encrypted changes and limited access information. Approved devices would decrypt and check budget content. This is end-to-end encryption (E2EE). The hub would confirm the order of changes. It would not hold the keys that read financial content. See the proposed [architecture](HOUSEHOLD-ARCHITECTURE.md) for the trust boundary and key design.

This design adds a small household member and device register. It does not require a public user directory or a company database of readable budgets. It still requires secure device approval, access checks, storage, updates, and recovery. E2EE does not remove those duties.

Do not use an owner's phone as an always-on server. Apple limits or schedules background work. Android also limits background data-sync services. Show a foreground sync session and the last confirmed change. Do not promise immediate background delivery. [Apple background strategies](https://developer.apple.com/documentation/backgroundtasks/choosing-background-strategies-for-your-app), [Android service timeouts](https://developer.android.com/develop/background-work/services/fgs/timeout).

## Private data and household data

Use a visible budget selector: **Private budget** or **Household budget**. Show the selected budget beside the month. Keep the existing Month, Transactions, Plan, and Settings navigation. Put member and device controls in Household settings. Do not add an activity dashboard to the main budget screen.

First open can offer Start a private budget, Restore a backup, or Join a household. Joining must not overwrite an existing private budget. It must not add example transactions or require an empty private budget first.

The current `BudgetState` and full backup are unsafe sharing payloads. They include all months, global notes, merchant rules, templates, account nicknames, and import records. Local recovery history is also outside the sharing scope. Use a new month format with an explicit list of permitted fields. Use separate household record IDs. Do not send a full private snapshot and hide fields on the recipient's screen.

| Data | First sharing rule |
| --- | --- |
| Month and plan | Share only the selected household month. Review targets and starting balance before the first share. |
| Transactions | Copy only rows that the owner selects for the household month. Show date, description, amount, type, category, and household account alias in the preview. |
| Categories | Include only selected targets, included rows, and their required parent categories. Do not expose the full private category list. |
| Account | Select an approved household account with a stable ID and a household alias, such as Joint checking. Do not use a private nickname as its identity. |
| Notes | Start with no shared notes. A user can add a household note explicitly. Private global notes and private transaction notes stay private unless separately selected. |
| Imports | Parse the file on the importing device. Share reviewed rows and safe shared source-occurrence information only. Keep the raw file, extracted text, filename, and private import history out of the shared payload. |
| Rules and template | Keep private merchant rules and the private default plan local. A later household rule feature requires an explicit household scope. |
| Other months and recovery | Exclude them. An invitation does not include unselected history, private backups, or recovery revisions. |

Sharing a month does not share future months. The owner must add each new month to a member's access. Show the exact month list before confirmation. The owner can choose existing approved members in **Share month**. Do not repeat device pairing for each month.

For the first version, every authorized reader of a household month sees the same household records. Do not add hidden personal rows inside a shared total. Recalculate shared totals from shared records only. Do not include a private total that reveals excluded amounts by subtraction. Keep personal purchases in the private budget.

Copying a private month creates a separate household draft. It does not move or link the private data. Later private edits do not change the household copy. Show this before copying. A statement can span months. Review each row's destination before save. Reject rows for an unauthorized or finalized month. Do not widen access to complete an import.

Both spouses must choose the same approved household account when they import the same account's activity. Different local nicknames must not create silent duplicate expenses. Show a proposed account match before the first import. Keep account type with that shared account. A Credit card alias must not return as Checking / savings.

Retain safe shared provenance. Provenance is the source information used to explain a saved row and detect an already imported occurrence. Its format must distinguish separate legitimate repeated rows. Do not deduplicate only by date, merchant, and amount. Do not expose a private filename or raw source text to provide this check. Show known duplicate occurrences and possible matches in review. A possible match must not cause silent deletion. See the architecture contract for shared account IDs and occurrence IDs.

## Roles and month state

A **member** is a person in one household. A **device** is an approved phone, tablet, or computer for that member. Approve each device separately. A display name alone is not proof of identity.

| Action within explicitly granted months | Owner | Editor | Viewer |
| --- | --- | --- | --- |
| Read a draft or finalized month | Yes | Yes | Yes |
| Add, import, edit, categorize, or batch-delete draft transactions | Yes | Yes | No |
| Edit a draft plan and household category labels | Yes | Yes | No |
| Export a monthly PDF or CSV of authorized content | Yes | Yes | Yes |
| Finalize or reopen a month | Yes | No | No |
| Add months to access, invite members, approve devices, or remove access | Yes | No | No |
| Transfer ownership or replace shared history from recovery | Yes, with a separate confirmation | No | No |
| Read private data or ungranted months | No implicit access | No | No |

An editor's write access applies only to selected drafts. It becomes read access when the owner finalizes that month. An editor cannot change roles or finalize a month through a modified client. Check member, device, role, month, and month state for every operation. Reject unknown access. These are proposed requirements based on [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

Use two month states:

- **Draft:** authorized editors can change it. A draft can have incomplete targets or uncategorized activity.
- **Finalized:** a specific confirmed revision is read-only. Preserve its category labels, amounts, and report version. Finalized means owner-approved. It does not mean bank-reconciled.

Before finalizing, show the confirmed totals and outstanding review warnings. Block finalization while the owner's changes or conflicts are pending. State that another offline device can still hold unsent edits. Finalization closes the confirmed revision. A late edit must not silently change it. Keep that edit available for review if the owner reopens the month.

Reopen creates a new draft version. Keep the prior finalized version available with its date. Existing exported reports remain tied to their original version. A category rename in a new draft must not rewrite an old finalized report.

Finalizing and reopening also require hub confirmation. While offline, show the request as pending. Do not label the household month finalized or reopened before confirmation.

## First household setup

1. The owner chooses **Set up household sharing** in Settings. Explain the difference between private and shared data.
2. The owner connects to the household hub. Show its verified identity and connection status. Explain network access before using it. Do not scan or connect silently.
3. The owner saves a household recovery kit in a safe place. The kit protects recovery authority and required keys. It is separate from an ordinary monthly report. Its final format needs security review.
4. The owner creates an empty household month or copies selected private rows and targets. The owner reviews the exact outgoing content.
5. The owner confirms the household name and month. The app saves locally, then waits for hub confirmation. Show **Shared** only after confirmation.
6. The owner chooses **Invite member**. No private data is selected by default.

Permission behavior depends on the transport. Native iOS discovery needs the relevant local-network declarations and permission. Apple treats traffic that originates in `WKWebView` differently. Android and browsers also have network-access controls. A denied permission must leave private use working. Offer a manual connection address or a protected file transfer when appropriate. Do not bypass a denied permission. [Apple local-network privacy](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy), [Android local-network access](https://developer.android.com/privacy-and-security/local-network-permission).

Keep a typed or pasted invitation available. A camera scan must be optional. Keep sharing off by default. Do not start discovery, polling, relay connections, or push registration before the user enables the related mode. See the [platform review](SHARING-PLATFORM-REVIEW.md) for browser, certificate, permission, and key-storage constraints.

Use a short disclosure at setup. Put the full detail in Household settings:

> Shared months are copied to approved devices. Your household hub stores encrypted changes. Private months are not included. Shared copies and exports can remain after you remove access.

Explain separately that OS backup settings and chosen export destinations can affect stored data. Do not retain the claim that all data stays on one device after sharing is enabled.

## Invite and approve a device

Recommended first defaults: one owner, one invited editor, selected draft months, and selected finalized history. Do not grant owner powers as part of an editor invitation.

1. The owner selects Editor or Viewer. The owner selects each readable month and each editable draft. The preview states what the recipient can read, change, and export.
2. The owner creates a one-use invitation. Proposed invitation expiry is 24 hours. Show the expiry time and a Cancel invitation action. The expiry is a product default, not a security guarantee.
3. The owner shows a QR code in person. A remote invitation can carry the same limited join request through a channel the owner chooses. Do not put financial data or a budget decryption key in a URL. Opening a link grants no budget access.
4. The recipient opens Hearth and reviews the household, role, months, and privacy limits. The recipient accepts on that device. The device creates its own identity key. The request remains **Waiting for owner approval**.
5. Both people compare a short verification code or scan a device-verification QR code. For remote pairing, compare it through a separate trusted conversation. A forwarded invitation cannot replace this check.
6. The owner approves the exact device, role, month list, and current access version. Changed scope or a changed device key requires a new approval. Only then does the device receive the keys for permitted months.
7. Both devices show the approved member and device. Show **Shared** only after the approved content is received and checked.

Limit a live verification session to a short period, such as 10 minutes. Expired, used, cancelled, or altered invitations fail safely. An approval request does not extend an expired invitation. The owner can create a new invitation.

Inviting a person does not approve all of that person's devices. Adding a second phone or tablet requires another device approval. A reinstall creates a new device identity. A hub administrator must not be able to impersonate the owner or approve a replacement key alone.

The first implementation must use a reviewed encryption protocol and library. No new group-encryption protocol is selected here. Group encryption and delivery are separate problems. Even a delivery service that cannot decrypt content can delay or block it. [IETF MLS standard](https://www.rfc-editor.org/rfc/rfc9420.html#section-16.9).

## Edit, save, and resolve conflicts

Keep one small status near the saved state. Put detail behind **Sharing status**. Keep a visible action when a problem requires a decision.

| Status | Meaning |
| --- | --- |
| On this device | The local save completed. Other devices do not yet have confirmed changes. |
| Waiting to share | The local save completed. The hub is unavailable or has not confirmed the change. Keep the queued change after restart. |
| Shared | The hub durably accepted a specific revision. This device checked the accepted history and financial result. This does not prove that every other device has opened it. |
| Needs review | A conflicting or no-longer-authorized change requires a decision. Keep the user's attempted value. |
| Access removed | This device cannot send new changes or obtain new shared keys. Explain the old-copy limit. |

Do not call a failed local write queued or shared. Keep the current unsaved recovery action. Do not erase an outgoing queue because a network call failed. Retry delivery with stable operation IDs so one save cannot create two transactions.

Merge separate new transactions when they are valid and authorized. For competing edits to the same value, show **Your change** and **Confirmed change**, with the value, time, and member/device. Let an authorized editor choose the confirmed value or submit a replacement against the latest revision. Do not silently use the last arrival.

Treat delete-versus-edit as a conflict. Preserve the attempted edit. Batch deletion must show its count and affected month. It must not remove records in a month outside the user's access. A stale plan must not overwrite another member's newer targets as one full snapshot.

If access or month state changes while a device is offline, recheck it when the device reconnects. Reject unauthorized writes even if the old screen allowed them. Keep rejected local work available as a clearly marked personal recovery file. That file must contain only data the device was authorized to hold. Exporting it does not publish it to the household.

Finalized PDF and CSV reports use one confirmed revision. A draft report includes a Draft label and its revision date. If the user exports local pending work, label it **Local draft: not shared**. Do not present it as the confirmed household report.

## Remove access, lose a phone, and recover

The owner opens Members and devices. Show the member's role, months, approved devices, and last contact. Last contact is not proof that a device erased its data.

For removal, show this warning before confirmation:

> This stops future access when the change is confirmed. It cannot remove copies, reports, screenshots, or data that this person already received.

Confirm removal with the hub. Update the membership version and future content keys. Reject old-device writes. Show a pending removal if confirmation fails. Do not say access has ended while only a local request exists. A cooperative device can delete its cache after it learns of removal. Never promise remote erasure of an offline or modified device.

For a lost phone, use another approved owner device to remove it. Approve a replacement as a new device. Replace affected keys for future content. If no owner device remains, use the household recovery kit on a trusted new device. A regular reader backup must not silently grant owner authority.

Test recovery before relying on it. Explain which history a recovery kit can recover. Keep a protected household backup outside the hub. A hub failure must not be the only loss of data. Restore to a new household instance first. Do not silently replace live shared history or merge an old backup into it.

If every approved device and recovery key is lost, encrypted content can become unreadable. A service password reset cannot recreate missing content keys. The final key design must cover key distribution, backup, removal, and compromise recovery. [OWASP key management](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html).

Shared delivery does not protect an unlocked device, a screenshot, or a user-selected export destination. The current active Hearth database is not encrypted by Hearth. Encrypted backups are separate. Decide and test app unlock, encrypted household storage, OS backup behavior, and local key protection before a sensitive household pilot. Do not describe a prototype's network encryption as full device protection.

## Transport choices and first-use cost

| Choice | Minimum first flow | Main limit | Recommendation |
| --- | --- | --- | --- |
| Direct LAN peers | Both apps open on a reachable LAN. Owner shows pairing QR. Recipient accepts. Owner verifies and approves. Both keep the session open to exchange changes. | No dependable always-on phone authority. Discovery, network isolation, permissions, and platform differences can prevent connection. Away edits wait. | Use for a small technical proof or an explicit foreground transfer. Do not sell it as automatic household sync. |
| Household hub | Owner starts a supported hub on a home computer or NAS. Pair both devices on the LAN. Save locally and wait for hub confirmation. | The household must maintain power, updates, network access, and backup. The hub can be unavailable. | Recommended first household pilot. Add private VPN access to this same hub only after local proof. |
| Optional hosted E2EE relay | Owner chooses a provider. Devices pair with the same verification and scope review. Devices send encrypted changes when connected. | Provider sees some connection, device/routing, size, and timing information. It can delay or delete delivery. Hosting also needs authentication, abuse limits, updates, retention, and support. | Consider after the local protocol and recovery pass review. Make this a separate opt-in service. |

Do not make availability claims from encryption alone. A private VPN does not replace device approval or month access checks. Do not expose the hub directly to the public internet as the default setup. A browser tab is a client, not the household's permanent server.

## Preserve existing work

Private import, manual entry, editing, batch delete, monthly plans, PDF, CSV, backups, restore, and local recovery must continue without a household or network connection. Existing private data must not migrate into sharing automatically.

Provide the same permitted editing actions inside a household draft. Read-only months keep reports and export. A household export includes only the selected authorized scope. It must never attach a full private backup. Name private backup, household recovery, monthly report, and local pending recovery as different actions. Their restore authority and replacement behavior differ.

A member can export a protected data copy of the months that member can read. This copy is not an owner recovery kit. It cannot grant membership or replace live shared history. State that an exported copy can remain after access ends. Owner recovery must protect authority separately from these readable data copies.

## Delivery stages and acceptance tests

These are proposed gates. No household test below has passed yet.

| Stage | Deliverable | Required evidence |
| --- | --- | --- |
| 0. Contract and feasibility review | Freeze role checks, month format, identities, key lifecycle, finalization, conflicts, hub trust, and recovery. Choose a reviewed protocol/library. Run a synthetic cross-platform connection, certificate, and key-storage test before implementing a live sharing service. | Review attack cases and access checks. Test the proposed HTTPS trust path from browser, iOS, and Android clients. Test each platform's proposed key storage, lock behavior, key loss, and recovery. Record household setup and maintenance steps. Apply the stop/go gate below. Define local storage protection before financial pilot data. |
| 1. Scoped local model | Separate private/household data and Draft/Finalized versions. Keep transport absent. | Synthetic projection tests prove excluded months, private notes, rules, templates, import names, account names, and recovery history are absent. Recalculate all totals from included rows. Existing private flows still pass. |
| 2. Two-device LAN pilot | Owner, one editor, one selected draft, one finalized history month, one hub. Explicit device pairing, shared accounts, and a durable outgoing queue. | Pair actual iOS/Android/tablet clients as selected by the owner. Test denied permission, wrong code, expired/replayed/cancelled invite, extra-device approval, hub loss, restart, and duplicate retry. Both spouses import the same account/file under different local nicknames. One occurrence is saved once. Two legitimate repeated source rows remain two rows. No unconfirmed success message. |
| 3. Authority and recovery | Viewer, conflicts, owner finalization/reopen, removal, lost-device recovery, scoped reports. | A viewer cannot write. A modified editor client cannot write outside granted drafts or grant access. Unselected months cannot be fetched or decrypted. Concurrent amount edits, edit/delete, stale plan, late offline edit, and removal during disconnection preserve work without unauthorized writes. Finalized reports stay stable. |
| 4. Away access | Optional private VPN connection to the same hub. | Test mobile data, network switching, certificate/identity failure, revoked device, old key version, background/foreground, and hub outage. State tested delivery limits. No promise of constant background sync. |
| 5. Optional relay and release | Separately approved hosting option and public distribution. | External security review, metadata/retention disclosure, service recovery, signed native builds, actual-device access/keyboard/large-text tests, and screen-reader tests. Verify no financial content or secret key appears in service logs. |

Stage 0 has a stop/go gate. Continue only if each supported client can connect securely, its required keys can be protected and recovered, and an ordinary household can complete and maintain the setup from written instructions. Stop if setup needs certificate-warning bypasses, disabled security checks, or unexplained developer tools. Also stop if household setup is too difficult in the trial. Record the failed step. Reassess protected file exchange or an optional relay before live service work. Do not weaken security to make the hub pass.

Use synthetic data for protocol and UI tests. Include refunds, transfers, duplicate source occurrences, archived categories, negative starting balance, a multi-month import, and large transaction lists. Verify accounting and existing export content in each stage. Simulator or CI success does not prove physical-device behavior or screen-reader access.

## Later owner choices and current defaults

Joshua delegated the transport recommendation. These later choices do not block this planning turn. Use the defaults below for synthetic feasibility work. No new answer or service setup is required now. No service should be provisioned from this plan alone.

1. Household detail scope. Default: selected household rows and plan, including the descriptions shown in the share preview. Exclude private notes and private purchases. Summary-only access to some past months remains a later option.
2. Recovery authority. Default: one owner and one editor. Equal owner powers remain a later choice. They need a separate removal, succession, and recovery policy.
3. Local protection and pilot hardware. Default: synthetic data only until the app-unlock and encrypted-household-storage requirements are decided and tested. Use the requested previous iPhone generation and newest iPad as device families. Record exact models and OS versions when available. Do not delay this plan to choose a model now.

The home hub host, signing accounts, hosting operations, public release, and physical-device schedule remain separate implementation decisions. This file authorizes none of them.
