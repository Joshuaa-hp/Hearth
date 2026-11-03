# ADR-004: Optional encrypted household sharing

**Status:** Proposed. This is a design recommendation. It does not authorize implementation or deployment.

**Date:** 2026-11-03

**Deciders:** Joshua, after review of this proposal and the household flows.

## Recommended decision

Keep the existing single-device app local and accountless. Add household sharing as a separate, optional workspace. Use a household-owned hub for the first shared version. Start with private LAN access. A LAN is the home network. Add away access to that same hub through an optional private VPN after the LAN path passes its checks. A VPN is an encrypted private network connection.

Require end-to-end encryption, or E2EE, before releasing the invite feature. Approved client devices decrypt the financial data. The hub holds ciphertext and the small amount of metadata needed to deliver and order changes. It holds no financial content keys. Calculations and file parsing remain on the client devices.

Do not make a hosted relay the default. A later hosted relay can use the same reviewed sharing model. It needs separate consent because encrypted financial copies would then be stored outside household devices. Do not make running a hub a requirement for solo use.

This is the first privacy-preserving household pilot. It is not a low-setup solution for every public user. Prove trusted connections and usable setup on all three platforms before committing to the hub interface or a live household service.

No group-encryption protocol or library is selected by this ADR. The protocol review is a release gate. Do not build a new protocol by combining encryption primitives. A protocol standard alone is not proof that a JavaScript, iOS, and Android implementation is suitable.

## Context and constraints

Joshua wants an invited spouse or other approved household member to edit incomplete budgets and view selected past budgets. The current app has no shared identity, network synchronization, or remote authorization system.

The existing [domain types](../../hearth/src/domain/types.ts) contain one whole `BudgetState`. It includes every month, all transactions, global notes, rules, templates, and import records. The [repository API](../../hearth/src/storage/contracts.ts) loads and replaces that whole state. Its revision check protects one local store. It is not a multi-device synchronization protocol.

A normal backup and an unsaved recovery file also contain the whole state. Neither is a safe invite payload. The current month selector is a display filter. It is not a data-access boundary.

Keep the current app, local databases, backups, and financial files unchanged during design. Keep private and shared workspaces separate. Use synthetic data until a later implementation and test scope is approved.

Plan for one household with a few members and devices. Do not build a public identity directory, federation network, or bank connection. A hub needs an available desktop, small server, or NAS. It must not depend on an iPhone remaining active. Apple gives background work limited or scheduled runtime. That is not an always-on service guarantee. [Apple background strategies](https://developer.apple.com/documentation/backgroundtasks/choosing-background-strategies-for-your-app)

## Options considered

| Option | Useful behavior | Main cost and limit | Decision |
| --- | --- | --- | --- |
| Direct LAN peers | No permanent server. Devices can pair and exchange data while both apps are open. | Discovery, connection setup, pending edits, and membership state still exist. An absent or suspended phone cannot confirm another device's work. | Use only for a bounded prototype or explicit transfer. Do not make this the main shared workflow. |
| Household-owned hub with client E2EE | An available home device orders encrypted changes. Family members can work at different times. No public Hearth login is required. | Someone must operate its storage, TLS, updates, and backups. Mobile devices still need to reconnect. | Recommended first route. LAN first. Optional private VPN for away access. |
| Hosted E2EE relay | No home server. Delivery can remain available when household devices are offline. | Service operation, metadata, abuse controls, code delivery, cost, and account recovery become product duties. Ciphertext leaves household devices. | Optional later route after a separate privacy and operating decision. |
| Home server with TLS but plaintext financial storage | Simpler server-side validation and recovery. | The server can read the budget. TLS does not provide client-to-client E2EE. | Do not label this as the recommended encrypted-sharing design. It would require a different trust decision. |

Direct peer access does not remove transport work. Browser WebRTC needs connection negotiation and can use ICE, STUN, or TURN infrastructure. LAN-only use must not silently enable public discovery or relays. [Official WebRTC peer-connection guide](https://webrtc.org/getting-started/peer-connections)

For away access, prefer a private network to a public app endpoint. Tailscale Serve is an example of a private-network service. It applies network access rules and HTTPS. Its provider login is separate from Hearth membership. Tailscale Funnel exposes a service publicly and is not this recommendation. WireGuard is another route with configured peer keys and more household setup work. Neither network connection grants a Hearth role. [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve), [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel), [WireGuard setup](https://www.wireguard.com/quickstart/)

Do not expose the existing Python app or its database as the sharing hub. Do not change its LAN binding as part of this plan.

Actual Budget documents local device copies, a user-selected server, and optional E2EE, while noting that local copies remain unencrypted. [Actual sync documentation](https://actualbudget.org/docs/getting-started/sync/)
Its separate multi-user directory requires OpenID; this is precedent for the general pattern, not a selected dependency or security proof for Hearth. [Actual multi-user documentation](https://actualbudget.org/docs/config/multi-user/)

## Data and trust flow

```mermaid
flowchart LR
    P[Owner private local budget] -->|Explicit month preview and copy| A[Owner shared workspace]
    A --> V[Local validation and encryption]
    V <-->|Authenticated ciphertext over TLS| H[Household-owned hub]
    H <-->|Authenticated ciphertext over TLS| S[Approved spouse device]
    S --> D[Local decryption and validation]
    D --> C[Local calculations and shared view]
    R[Owner recovery material kept offline] -.-> A
    N[Optional private VPN for away access] -.-> H
```

The hub stores encrypted month documents and an ordered change log. It also stores member and device public keys, grants, invite status, revocations, opaque resource IDs, and sequence metadata. It can observe connection timing, addresses, sizes, and some membership relationships. E2EE does not hide all metadata or prevent denial of service.

The hub is an availability and ordering dependency. A hub receipt is not proof that the spouse read a change. It is also not proof that encrypted financial content passed client validation.

Keep these privacy statements distinct:

| Mode | Accurate boundary |
| --- | --- |
| Solo | The existing budget stays in that device's local app store, apart from user-selected exports. |
| Household LAN | Selected shared data is copied to approved household devices. Encrypted delivery copies stay on the household hub. This changes the original single-device behavior only after opt-in. |
| Household VPN | The same hub remains household-owned. Encrypted network packets travel outside the home network. A VPN provider can add its own identity and connection metadata. |
| Hosted relay | Encrypted shared copies and service metadata are stored with a third party. This cannot be described as all data remaining on household devices. |

Normal parsing and financial calculations stay on the client in every proposed mode. No mode adds a bank connection, AI service, or automatic access to a private workspace.

## Shared scope and private-data boundary

Create a versioned shared-month document. Use a new shared budget ID, month document ID, and shared transaction IDs. These are separate from the private store's identifiers. A shared month must be self-contained. Resolve the effective plan before projection because `getPlan()` can otherwise use the private global template.

| Candidate data | First shared version |
| --- | --- |
| Selected month's transactions and plan | Include after a preview. Use the explicit month plan and integer cents. |
| Category hierarchy | Include only the approved category definitions needed by those rows and targets, plus their parents. Do not publish the full private category list. |
| Account names | Use approved shared account IDs and household aliases. Preview any personal nickname before copying it. |
| Transaction notes | Exclude by default or select explicitly in the share preview. They can contain private information. |
| Household collaboration notes | Create a separate shared field. Do not copy `BudgetState.notes`. |
| Source identity for duplicate checks | Include only the versioned, scoped provenance described below, inside encrypted shared data. |
| Global notes, rules, template, `imports[]`, filenames, paths, raw CSV/PDF, private history, and unselected months | Exclude. Do not send them and merely hide them in the recipient interface. |

The owner previews the exact projection before sharing. A statement that spans months must show each row's destination. It cannot widen a member's month access. Sharing another month with an existing member needs a new scope grant and key delivery. It does not require pairing the same approved device again.

The first version grants no access to future months by default. A finalized past month is an explicit read scope. Its view includes its finalized revision and report data, not the owner's whole local recovery history. Audit history for an authorized draft can itself contain earlier values. State that scope explicitly before sharing.

After promotion, the shared workspace is the shared month’s authoritative view. A private copy stays separate. Do not combine private and shared copies in totals or synchronize edits between them silently. An explicit return-to-private action would need its own preview and identity mapping.

Use a new shared repository boundary. Do not turn `BudgetRepository.save(BudgetState, expectedRevision)` into an upload endpoint. Reuse pure accounting rules and validation through an explicit shared-document adapter. Unknown shared schemas must fail without changing either local store.

## Duplicate identity and migration

Account nickname is not a safe shared identity. Both spouses must map their local names to one approved, stable shared account ID before import. A display alias can change without changing that ID. An account ID is a budget identifier. It is not a bank credential.

Define versioned source-occurrence identity for new shared imports. Its canonical input must use the shared account ID and immutable original source facts, with a per-signature occurrence number. Compute occurrence numbers from the parsed source before selecting rows or splitting months. Use a reviewed canonical encoding and standard hash support from the selected implementation. Keep the resulting token inside the encrypted month data. Do not expose it as a public relay lookup key.

Keep the original source identity unchanged after an amount, category, description, or note edit. Keep the shared row ID unchanged too. Preserve two legitimate identical source occurrences. Reimport detection must not collapse them into one row.

Legacy fingerprints require care. They include the old local nickname. Their source fields may already have been edited. A hash cannot be reversed to recover those facts. Do not promise automatic conversion to a canonical shared occurrence ID. Retain a local legacy-to-shared mapping where the source is known. Mark unresolved provenance for explicit reconciliation. A recipient receives only the approved scoped provenance, not private import history.

Required conflict example:

1. A shared import creates row R with source occurrence S.
2. One member edits R offline. S remains unchanged.
3. The other member imports the same source under another local nickname mapped to the same shared account.
4. After revision validation, the import recognizes S. It adds no second row and does not restore the old source amount over the edited amount.
5. If both members started from a stale state, show the conflict and preserve the queued edit for review. Confirm one resulting shared row before calling the import complete.

The same safeguards apply when two first imports race with different generated row IDs. A revision conflict must force the second client to check the now-current occurrence IDs. Legacy ambiguity, changed inferred type, and PDF transaction-date versus CSV posting-date differences remain review cases. Do not claim perfect cross-format duplicate detection or inspect an ungranted month to improve it.

## Membership and roles

Use a household-local identity with a pseudonymous member ID. Each device has a separate approved public key. The owner binds those keys to membership and scope. A new device does not inherit access because it uses the same display name, VPN login, or email address.

| Action | Owner | Editor | Viewer |
| --- | --- | --- | --- |
| Read granted open months | Yes | Yes | Only if explicitly granted |
| Edit granted draft rows, categories, and targets | Yes | Yes | No |
| Read selected finalized months | Yes | Yes, when granted | Yes, when granted |
| Invite, approve devices, widen scope, or revoke | Yes | No | No |
| Finalize or reopen a month | Yes | No | No |
| Replace a shared history from backup or transfer ownership | Explicit owner action | No | No |

All authority refers to the shared workspace. It does not give access to an owner's private budget. A privileged spouse is an editor by default, not an implicit second owner. Co-ownership can be considered separately.

A viewer may hold a read key. That key must not authorize writes. Every accepted change also needs authenticated authorship from an approved device and a current owner grant for that action and resource. Verify authority in receiving clients, as well as at the hub. A modified client must not gain authority by changing a role field, month ID, or finalized flag.

### What can remain accountless

Solo mode needs no member record. Household sharing can avoid public usernames, email addresses, passwords, and a central Hearth login service. Device pairing and public-key proof can identify an approved household member.

Sharing cannot avoid durable identity state. It needs a small membership database: household IDs, member IDs, device public keys, scope grants, owner authority, invite state, revocations, and authorization versions. These are pseudonymous accounts in the access-control sense. Calling them devices does not remove the duty to protect and recover them.

A hosted relay can also use proof of device keys rather than email login. It still needs authorization, quotas, retention, and abuse controls. A VPN provider may require its own external accounts. Keep provider identity separate from the app's role decisions.

## Encryption and key lifecycle

| Protection | Purpose | Limit |
| --- | --- | --- |
| TLS | Protect a connection to the hub and authenticate its endpoint. | A TLS endpoint can normally read its application traffic. TLS alone is not E2EE. |
| E2EE | Encrypt shared financial content for approved endpoints. | Approved devices can read and copy it. Membership, ordering, metadata, and code trust still need design. |
| Encryption at rest | Protect saved app data or key material under a defined device-lock policy. | It is separate from network encryption. The current active local databases are not encrypted by Hearth. |
| App unlock | Require user approval before the app opens or uses a key. | A visible unlock screen alone does not encrypt stored data. |
| Encrypted backup | Protect an exported recovery file. | It does not prove that current device storage or shared transport is protected. |

Use separate device identity, household authority, and content-key roles. Do not reuse a backup password or invite token as the household's permanent encryption key. Keep keys for different month scopes separate. New members must not receive one universal key that also unlocks unselected history.

Use reviewed native key storage for device secrets. Verify its device-lock, backup, migration, and library requirements before selecting a plugin. Do not assume every protocol key can be non-exportable or hardware-backed. Browser keys have weaker storage and code-isolation assumptions. Web Crypto does not guarantee protected disk storage or secure erasure. Same-origin scripts can use keys and plaintext. [W3C Web Crypto security considerations](https://www.w3.org/TR/2017/REC-WebCryptoAPI-20170126/#security-developers)

The code publisher remains trusted. A relay operator that also supplies mutable web app code could supply code that reads decrypted data or uses keys. A separately trusted app distribution and origin reduce this coupling. Neither E2EE nor a non-exportable browser key supports a blanket claim that an app-code operator can never read data.

### Invites and device approval

An invite is a short-lived, one-use request to join. Possession alone must not release budget keys. A link is not a verified human identity. Do not describe a bearer link as an encrypted identity check.

1. The owner selects the household, exact month scopes, and role. The app shows the shared-data preview.
2. Create a high-entropy invite using the selected protocol's random source and pairing flow. Bind it to the household, invitation ID, role, scope digest, authorization version, and expiry. Store no reusable plaintext token in logs. An invite expires and cannot be used twice.
3. The recipient presents a new device public key and proves possession through the reviewed handshake. The request remains pending. Bind that key to the invitation transcript. A copied link cannot substitute a different approved key silently.
4. Verify both the owner identity and recipient device through the protocol's QR or comparison-code process on a separate trusted channel. Do not invent a short-code authentication protocol.
5. The owner confirms the exact device, role, and scope. Atomically consume the invite and record the grant. If another claimant reserved the token first, reject and issue a new invite. Do not lower verification to overcome that denial of service.
6. Deliver only the permitted keys through the protocol's authenticated encrypted channel. Deliver no long-term budget key in a URL, query string, email, or invite preview.

An expired, consumed, revoked, or changed-scope invitation fails. A device that changes its key must pair again. Signed scope and authorization versions prevent an old link from restoring an earlier grant. The transport and clock assumptions for expiry require tests. Owner approval remains necessary even when the service accepts a token.

The MLS architecture distinguishes identity authentication from delivery. A delivery server does not establish that a public key belongs to the intended spouse. Owner approval and device verification fill that application duty here. [RFC 9750, authentication and delivery services](https://www.rfc-editor.org/rfc/rfc9750.html#section-2.2)

### Revocation, loss, and recovery

Revocation removes a device or member from future accepted changes. Rotate affected content access through the reviewed protocol and a new authorization epoch. An epoch is a version of membership and keys. Reject queued writes from a revoked device after that epoch, even if the device claims to have authored them earlier. Do not trust a client timestamp as authority.

Revocation cannot erase old plaintext, screenshots, exported backups, old keys, or an offline cache. It cannot make a person forget a finalized month already received. State this before sharing. Rotation protects future access under the protocol's assumptions. It does not retract old copies.

If one device is lost, another authorized device and the owner can approve a replacement. Verify it again. Prepare separate offline recovery material for financial content and owner authority. A content backup must not silently grant owner powers. An editor's backup must not include keys for ungranted months.

If all authorized content keys and recovery material are lost, the hub cannot reconstruct plaintext. A service password reset cannot repair that loss. If the owner authority is lost, a remaining viewer is not automatically promoted. An explicit recovery procedure or a new household is required. Lost-owner recovery and ownership transfer must be designed before release.

Retained budget history, local plaintext caches, and recovery keys affect forward-secrecy claims. Do not claim that old budget records become unreadable after key rotation merely because a selected messaging protocol offers forward secrecy.

## Concurrent edits and financial integrity

Use typed shared commands with stable operation IDs and explicit expected revisions. Do not synchronize whole private snapshots. Do not use silent last-write-wins for money, account identity, transfer type, deletion, or finalization.

The proposed application command binds its shared resource, author device, authorization epoch, operation ID, expected revision, and prior verified head to the encrypted operation. Use the reviewed protocol's authentication and encoding. This describes required application semantics. It is not a new cryptographic wire specification.

The hub checks current grants, resource scope, replayed operation IDs, and expected revision in one durable transaction. It orders accepted envelopes. Expose only the authenticated routing and authorization metadata needed for these checks. Bind it to the encrypted operation through the selected protocol. Receiving clients verify that the decrypted action agrees with that metadata. An editor cannot bypass an owner-only action through a crafted request. Clients independently verify the grant, sender, scope, schema, and operation. They decrypt, apply, and validate the financial result locally.

All clients must preserve integer cents, safe aggregate arithmetic, valid dates, type/category consistency, immutable source identity, unique shared rows, and the current refund and transfer rules. An import stays atomic within its declared shared transaction boundary. If a multi-month import cannot commit atomically, show each month's confirmed or pending result. Do not claim the full file saved after a partial result.

Offline work is a durable local queue of proposals. It is not a confirmed shared save. On reconnection, replay against the latest verified state. A stale same-row or plan edit shows a diff and requires resolution. Keep both proposed values. Never sum two full snapshots or replace the latest budget with the last device to reconnect.

Distinguish **saved on this device**, **waiting to share**, and **confirmed at the hub**. The last state requires durable delivery acknowledgment and successful local replay and validation of the accepted history. It does not mean every device is online or has viewed the change. If an authenticated envelope is malformed or produces an invalid financial state, keep the last valid budget, quarantine the event, and stop confirmation until the owner resolves it. An opaque hub cannot validate encrypted arithmetic for the clients.

### Finalize and reopen

Only the owner can finalize a month. Finalization must reference a verified confirmed revision and its document digest. Pending offline proposals are not included. Show this before confirmation.

A finalized month is read-only for every editor. Reports identify its pinned finalized revision. Reopening is an owner action that creates a new working generation. Preserve the prior finalized version. A stale offline edit cannot cross the generation boundary. The owner must resolve it explicitly. Apply the same revision and epoch rules to finalize, reopen, membership change, and revocation races.

## Relay rollback, forks, and backup restore

Signatures and encryption do not prove freshness. A service can withhold messages, replay old ciphertext, or present different histories to different devices. A signed old record can still be valid but stale.

Retain a durable verified head and authorization epoch on each device. Reject regressions and replayed operations. Verify the ordered history and its authenticated links using the selected protocol and application log design. Compare verified checkpoints between approved devices. If they disagree, stop shared writes and show a fork warning. Do not select the largest timestamp and overwrite another branch.

A new or fully restored device has no trusted local head. It needs a fresh checkpoint from an independently verified owner or other approved continuity source. It cannot establish the latest state from an untrusted relay alone. When that check is unavailable, show the budget as stale and keep new edits pending. A household hub is trusted for normal ordering and availability. That trust must not become a claim that a malicious hosted relay cannot fork the application history.

MLS defines group security and guidance for delivery behavior. It does not define Hearth's month-finalization rules or make financial commands valid. Review how the selected implementation handles membership commits, replay, withheld history, and application ordering. [RFC 9420](https://www.rfc-editor.org/rfc/rfc9420.html), [RFC 9750 delivery service](https://www.rfc-editor.org/rfc/rfc9750.html#section-5)

A backup restore must first create a detached local recovery workspace. It must not upload the old snapshot as current shared state, reset the shared revision, resurrect revoked members, or reuse an old key epoch. A later shared repair is a new, owner-approved operation against the current verified head. It preserves current authority and audit history. An old signed backup is not proof of current membership or freshness.

## Protocol and platform review gates

Evaluate maintained group E2EE implementations against these requirements before selecting one: supported web, iOS, and Android bindings; independent security review; device verification; scoped history delivery; member removal; key rotation; authenticated application messages; persisted state; crash recovery; and documented upgrade behavior. Verify licenses and maintenance. Do not infer these properties from an algorithm list.

MLS is a candidate standard, not a selected Hearth dependency. HPKE can encrypt to a recipient, but its specification does not supply a complete collaboration system. It leaves replay and ordering work to applications and lacks recipient-compromise forward secrecy. Do not call raw HPKE, Web Crypto, or the existing backup codec the sharing protocol. [RFC 9180, non-goals](https://www.rfc-editor.org/rfc/rfc9180.html#section-9.7)

Platform work is material. Android currently removes the Internet permission. LAN access therefore requires an explicit application permission change. Newer Android targets also have local-network rules. On iOS, native discovery and sockets have different local-network requirements from `WKWebView` traffic. Browser TLS, permission prompts, origin isolation, and foreground reconnect behavior need device proof. Use manual hub pairing before adding automatic discovery. [Android local-network permission](https://developer.android.com/privacy-and-security/local-network-permission), [Apple TN3179](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy), [platform review](SHARING-PLATFORM-REVIEW.md)

The existing native and browser no-network policies are not silently relaxed by this proposal. Add only the approved hub transport in a later implementation. Do not introduce an arbitrary server URL that can load remote app code or bypass certificate checks.

## Phases and validation gates

| Phase | Concrete result | Required proof before the next phase |
| --- | --- | --- |
| 0. Synthetic connection feasibility | A disposable hub endpoint and synthetic client requests from the browser, iOS, and Android. Check certificate provisioning, the dedicated origin, permissions, foreground reconnect, and a usable key-storage path. No household data or live invite service. | All three clients connect without disabling certificate checks or exposing an unauthenticated budget endpoint. Denied permissions and invalid certificates fail safely. Setup and recovery steps are practical for the intended household. Stop or revise the route if this fails. |
| 1. Scope and contract prototype | Separate shared-month projections, aliases, member grants, draft/finalized state, typed commands, and local queued edits. No network or real household data. | Canary private fields never enter the payload. Unknown schemas fail. Two-device synthetic imports preserve occurrence identity. Same-row conflicts retain both values. Owner-only operations reject editor and viewer attempts. |
| 2. Protocol and key spike | Select and document a reviewed protocol/library. Prototype verified pairing, scoped key delivery, removal, recovery, and persistent crypto state on all three client platforms. | Published security evidence and supported bindings. Stolen or replayed invites fail. Wrong-device substitution fails. Viewer keys cannot authorize edits. Revocation and key-loss scenarios have honest results. No custom cryptographic protocol. |
| 3. Household hub pilot | A maintained desktop/NAS hub with TLS, encrypted durable logs, pseudonymous membership state, atomic ordering, backups, and manual LAN pairing. | Crash and retry tests. Offline import/edit conflicts. Account-alias migration. Invalid encrypted commands. Finalize/reopen races. Relay replay, rollback, and fork tests. Fresh-device continuity verification. Hub failure leaves local work intact. |
| 4. Optional away access | Use the same hub through an explicitly configured private network. Keep solo behavior unchanged. | Real iOS, Android, and browser connection tests; denied permissions; certificate failure; suspended/resumed apps; network loss; recovery from hub downtime. Confirm no public exposure. |
| 5. Optional hosted relay decision | A separate proposal for third-party encrypted storage and operating responsibilities. | Explicit privacy change, metadata/retention policy, code-distribution trust, abuse controls, costs, recovery, and external security review. No claim that it preserves literal all-on-household-device storage. |

Every phase needs explicit implementation scope. This document authorizes none of them. Do not deploy a prototype with a full-state upload as a shortcut.

## Consequences and limited open decisions

The recommended route preserves the solo app and avoids a mandatory public user database. It enables asynchronous household editing without pretending that phones remain online. It adds real operating and security work. A hub outage delays shared confirmation. Key loss can make encrypted records unrecoverable.

Before implementation, confirm that the household can keep a suitable hub available and accept its update and backup duties. Decide who may hold owner-recovery authority. Keep owner-only finalize and reopen as the initial rule. Do not turn these decisions into a new request to choose between all three architectures.

If maintaining a hub is unacceptable, return with a hosted-relay proposal and its explicit privacy change. Do not silently switch to cloud storage. Use [household flows](HOUSEHOLD-FLOWS.md), [platform constraints](SHARING-PLATFORM-REVIEW.md), and the root-owned product record for the review.
