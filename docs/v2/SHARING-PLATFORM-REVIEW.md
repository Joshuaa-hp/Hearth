# Household sharing: platform review

Status: research and planning only. Checked on 2026-11-03.

This review covers the current React 19.3.1, Vite 8.3.5, and Capacitor 8.6.0 app. It does not implement sharing. It does not select a cryptographic protocol or a new library. It does not authorize a public server, service account, or cloud storage.

## Main findings

A household-owned hub is feasible if someone maintains it. A hub is a small server that stores and delivers shared changes. Phones can keep local copies and connect when the app is open. The hub can run on a household computer or home server. The owner's phone must not be the only always-available server.

Direct local sessions are also feasible. They require reachable devices at the same time. They do not provide reliable delivery while the other device is closed or away. An optional encrypted relay can provide delayed delivery without a household server. A relay still receives encrypted records and connection metadata. It changes the strict local-only promise.

These are platform conclusions, not a final architecture decision. The household architecture proposal must define membership, edit rights, history scope, conflict handling, and key recovery before implementation.

Keep the privacy terms distinct. Device-only means no automatic copy to another device. Household-local sharing sends authorized data to paired devices or a household hub. An external relay stores encrypted records outside that boundary. Encryption does not mean that no bytes leave the owner's device.

## Current boundaries

The current Android manifest removes `INTERNET`. That also prevents ordinary local network connections. The app disables cleartext traffic. Its current web policy permits only same-origin connections. Capacitor loads the bundled app, disables native HTTP patching, and permits no external bridge navigation. These controls must not be removed as a general sharing shortcut. See [native configuration](../../hearth/capacitor.config.json), [Android manifest](../../hearth/android/app/src/main/AndroidManifest.xml), and [hosting configuration](../../hearth/vite.config.ts).

The Windows launcher listens on `127.0.0.1`. That address means the current device. A spouse's phone cannot use that URL to reach the computer. Exposing Vite preview to Wi-Fi would not create an authenticated sharing service.

The current encrypted backup contains the full budget. It is not a selected-month invite or a collaboration message. The native active database is not app-encrypted. Transport encryption would not change that at-rest storage fact. See [platform limits](PLATFORM.md).

The existing React and Vite stack can remain. The new work belongs in a sharing protocol, a durable local change queue, and platform adapters. This is a design inference from the existing separation between UI and storage. It is not a claim that the present app already supports synchronization.

## Transport comparison

The ratings below are engineering judgments. They assume authenticated, encrypted messages and explicit permission to share.

A local area network, or LAN, connects devices on the home network. HTTPS protects web requests with Transport Layer Security, or TLS. WebRTC provides browser peer connections.

| Route | Availability | Main maintenance work | Power and network behavior | Public user experience |
| --- | --- | --- | --- | --- |
| Encrypted file exchange | No simultaneous connection needed; user moves each file | Versioned scoped files, validation, replay protection, merge review | No Hearth network activity; the chosen file destination can use a network | Simple fallback; manual exchange and conflict review |
| Foreground LAN peers | Both devices must be open and reachable | Two native discovery paths, connection recovery, pairing, browser certificate issues | Short sessions; stop discovery and sockets when the session ends | Useful nearby; guest Wi-Fi or client isolation can prevent connection |
| Household-owned hub | Available while the hub runs; phones can connect separately | Hub updates, HTTPS, storage, backups, device admission | Clients connect on demand; household server uses power | Good for a household that accepts server administration |
| WebRTC peers | Both peers must be reachable at the same time | Signaling, connection recovery, browser tests, relay operation if used | Connection setup and keepalives; reconnect after network changes | Complicated for reliable away-from-home use; no automatic offline mailbox |
| Optional encrypted relay | Can retain messages until a device returns | Server security, quotas, abuse control, retention, protocol updates | Short foreground sync can work; push is a separate opt-in | Lowest household setup cost for remote delivery; encrypted data leaves devices |

The file route is a possible fallback, not an endorsement of sharing the current full-budget backup with a restricted member. A scoped message format is required.

## Local discovery and permissions

### Android

The official platform supports DNS-based service discovery through `NsdManager`. This can discover a named household service. It does not authenticate that service. A device name or an IP address is not a member identity. [Android NSD](https://developer.android.com/develop/connectivity/wifi/use-nsd).

Android's current guidance distinguishes target versions. Android 16 offers opt-in local network restrictions. Apps targeting Android 17, API 37, must use `ACCESS_LOCAL_NETWORK` or an applicable system-mediated device picker. Local traffic includes TCP, UDP, service discovery, and incoming connections. WebView traffic inherits the host app's permission state. Hearth currently targets API 36. Adding `INTERNET` is still necessary for its ordinary network path. [Android local network permission](https://developer.android.com/privacy-and-security/local-network-permission).

A future sharing build needs a deliberate permission and privacy review. Turning sharing off must stop discovery, listeners, retries, and relay requests. After `INTERNET` is added, an app setting is not equivalent to the current OS-level absence of network permission. A separate strict local build is possible, but it adds release and test work.

### iOS

Bonjour is Apple's local service discovery system. Native Bonjour discovery needs a local-network purpose string and the declared service types. Raw multicast or broadcast can also need Apple's multicast entitlement. A specific Bonjour service is preferable to a general network scan. Apple's technote explicitly exempts traffic originating in `WKWebView`, `SFSafariViewController`, and Safari from the app local-network privilege. Native socket and discovery paths must be assessed separately. The simulator does not test local-network privacy. [Apple TN3179](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy), [official Markdown text](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy.md).

Show the reason before starting native discovery. Handle refusal and retry after a permission change. Keep manual connection or file exchange available. Do not use discovery results as proof that an endpoint is trusted.

### Web

An ordinary browser app cannot open a general TCP listener or run raw UDP discovery. Chrome's Direct Sockets capability belongs to Isolated Web Apps. It is not a portable React, Safari, Android WebView, or Capacitor capability. A normal web client can connect to a known HTTP/WebSocket endpoint or use WebRTC. Use a typed address or a verified invite to locate a hub. [Chrome Direct Sockets](https://developer.chrome.com/docs/iwa/direct-sockets).

Scanning an invite with a camera would add a separate camera permission and implementation. A typed or pasted invite avoids making that permission mandatory. The current app does not have a camera feature.

## HTTPS, certificates, and browser access

A secure context is required for Hearth's WebCrypto path. Loopback HTTP has a special trustworthy-origin rule. An arbitrary `http://192.168.x.x` or `http://hub.local` page does not inherit that rule. Moving the existing web app to such an address can remove required APIs. Serve a browser client from a stable, trusted HTTPS origin. [W3C Secure Contexts](https://www.w3.org/TR/secure-contexts/#is-origin-trustworthy).

LAN access is another check. Chrome launched a permission prompt in version 142. Later Chrome releases distinguish local-network and loopback access. The initiating context must be secure. Chrome documents some permission-gated HTTP exceptions to mixed-content blocking. Those exceptions do not establish a portable Safari or WebView design. Test current browser policy instead of relying on old Private Network Access preflight advice. [Chrome LNA introduction](https://developer.chrome.com/blog/local-network-access), [current Chrome guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access).

Cross-origin resource sharing, or CORS, controls whether browser code can read a cross-origin response. It does not prove household membership. A cross-origin hub needs explicit allowed app origins and correct preflight responses. The server must also authenticate and authorize every operation. Do not use a wildcard response policy as a substitute for those checks. A same-origin web client hosted by the hub can reduce this browser configuration work. [Fetch CORS protocol](https://fetch.spec.whatwg.org/#http-cors-protocol).

A self-signed certificate is not automatically trusted by a browser. React and Vite cannot make `fetch` ignore certificate validation. A household hub therefore needs a documented trust path. One option is a trusted certificate for a household-owned DNS name. DNS-based certificate validation can work without exposing the hub's web server publicly. It still needs domain control, renewal, and external certificate-service contact. This is an option, not a selected provider or deployment. [Let's Encrypt DNS-01 explanation](https://letsencrypt.org/docs/challenge-types/#dns-01-challenge).

Native transport has separate trust and permission behavior. Capacitor 8 includes an HTTP bridge that uses native libraries. Enabling it does not solve the browser client's trust path. Do not disable certificate checks or enable arbitrary cleartext loads. Keep the bundled app origin and bridge navigation restrictions. Use a narrowly reviewed transport adapter if native behavior must differ. [Capacitor HTTP](https://capacitorjs.com/docs/apis/http), [Apple transport security](https://developer.apple.com/documentation/security/preventing-insecure-network-connections).

## WebRTC is not a complete sharing service

WebRTC provides a data channel between active peers. Signaling exchanges connection offers, answers, and connection candidates. The standard does not supply that signaling service. A local exchange can use a separate authenticated channel. A QR exchange is possible in principle, but offer size, two-way exchange, expiry, and reconnect behavior need testing. [WebRTC peer connections](https://webrtc.org/getting-started/peer-connections).

STUN helps a peer learn a usable network address. TURN relays traffic when a direct route fails. A public product cannot promise that direct connections will work across every home router, mobile carrier, or firewall. A household can self-host the needed infrastructure, or explicitly opt into an external service. Never silently add a public STUN or TURN server to a local-only mode. Connection metadata leaves the device even when application content is encrypted. [W3C WebRTC](https://www.w3.org/TR/webrtc/).

A local experiment can leave `iceServers` empty. The standard permits that configuration. It avoids configured STUN and TURN services. Whether local connection candidates can connect still depends on the devices, browser privacy behavior, and network. Signaling is still required. This has not been tested in Hearth. [WebRTC configuration](https://www.w3.org/TR/webrtc/#rtcconfiguration-dictionary).

Data channels use an encrypted transport. That does not define who a spouse is, which months that member may read, or how to revoke a device. Nor does it retain changes for an offline recipient. Those remain application protocol duties. Adding a relay for stored messages is a different service from TURN's live packet relay. [IETF WebRTC data channels](https://www.rfc-editor.org/rfc/rfc8831).

Platform conclusion: WebRTC is a candidate for a bounded nearby session. It is not the simplest default transport for a small household hub with delayed delivery. No WebRTC wrapper or signaling library is selected here.

## Background execution and battery

iOS grants limited time to finish foreground work. Its scheduled background tasks run when the system decides. Background `URLSession` transfers are specific transfer jobs, not permission to keep a general phone server running. The UI must describe foreground connection and pending changes honestly. [Apple background strategies](https://developer.apple.com/documentation/backgroundtasks/choosing-background-strategies-for-your-app), [official Markdown text](https://developer.apple.com/documentation/backgroundtasks/choosing-background-strategies-for-your-app.md).

Android also constrains background work. Periodic WorkManager jobs have a minimum interval and system scheduling. Foreground services require visible user-facing behavior. Current `dataSync` foreground services have time limits. They are not a clean basis for an invisible permanent budget hub. [WorkManager scheduling](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work), [foreground service limits](https://developer.android.com/develop/background-work/services/fgs/timeout).

For a first version, synchronize when the user opens the household or selects Sync. Use a durable queue so app suspension does not lose edits. Show the last successful sync and pending changes. Close idle sockets and stop discovery promptly. This is a power and maintainability recommendation. It does not promise exact background delivery times.

Remote notifications are a separate decision. Apple's push service needs a provider path. Capacitor's Android push plugin uses Firebase Cloud Messaging. Its standard plugin also has background-handling limits. Keep both out of the default local-only design. A local reminder cannot know that another closed device has new changes. [Apple remote notification server](https://developer.apple.com/documentation/usernotifications/setting-up-a-remote-notification-server), [Capacitor push notifications](https://capacitorjs.com/docs/apis/push-notifications).

## Device keys and recovery

### Native storage

Apple Keychain can protect a device secret. `kSecAttrAccessibleWhenUnlockedThisDeviceOnly` limits access to the unlocked device and prevents migration to a different device. Keep `kSecAttrSynchronizable` false or absent for a local-only key. An accessibility class is a deliberate usability decision: background access and locked-device protection are different requirements. [Apple device-only accessibility](https://developer.apple.com/documentation/security/ksecattraccessiblewhenunlockedthisdeviceonly), [Keychain synchronization attribute](https://developer.apple.com/documentation/security/ksecattrsynchronizable).

Android Keystore can keep supported keys non-exportable and restrict their use. Hardware protection depends on the device and algorithm. Do not promise StrongBox or identical hardware support on every API-24 device. A compromised app can sometimes use a protected key even when it cannot extract that key. [Android Keystore](https://developer.android.com/privacy-and-security/keystore).

Do not select a group protocol on the assumption that every key type can live in Apple's Secure Enclave. Its documented CryptoKit key-agreement interface uses P-256. A protocol can instead use a hardware-protected wrapping key for a software-held protocol secret, if its reviewed design permits that approach. This is a design possibility, not a cryptographic selection. [Apple SecureEnclave.P256](https://developer.apple.com/documentation/cryptokit/secureenclave/p256).

Capacitor can expose native APIs through a plugin. The current app has no household key-store adapter. Any candidate plugin needs a current Capacitor 8 compatibility, maintenance, license, backup, and lock-state review. This review selects none. [Capacitor plugin development](https://capacitorjs.com/docs/plugins/creating-plugins).

### Browser storage

WebCrypto keys can persist through IndexedDB's structured storage. A non-extractable key limits export through the API. It is not equivalent to a native hardware-backed key. Same-origin script can use an available key. Script injection can expose plaintext or misuse that authority. Keep a dedicated stable app origin and the existing local asset and script policy controls. [W3C WebCrypto key storage and security](https://www.w3.org/TR/2017/REC-WebCryptoAPI-20170126/#key-storage).

Browser storage can be cleared or evicted. Requesting persistent storage can help, but it is not a recovery plan. A browser profile or origin change can also create a different local identity. [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/).

### Recovery implications

Each device needs its own durable identity. A display name is not enough. A replacement device should be admitted explicitly, or restored through a reviewed encrypted recovery process. The existing budget backup does not define household identity recovery.

Device-only keys intentionally do not move with an ordinary data copy. A recovery file must protect any recoverable authority separately. If all authorized devices and recovery material are lost, the app must not imply that a server can decrypt the household. Revoking a member cannot erase plaintext or old keys that member already received. New access and future changes need separate enforcement.

These are consequences of the access model. The architecture review must choose the protocol, key rotation, recovery quorum or recovery secret, and history rules. Raw WebCrypto operations are not a group collaboration protocol.

## Does this require a user database?

Local pairing does not require a global username and password service. It does require durable authorization records. Devices need to retain household identity, member and device public keys, roles, invite expiry and use status, and revocation state. Those records are an identity and membership database, even if they stay in the household's existing local database.

A household hub needs persistent records too. An encrypted relay can use opaque device credentials and routing identifiers instead of public usernames. It still needs state for admission, quotas, delivery, and abuse control. Calling a transport accountless does not remove those duties.

A privileged member's view must be a scoped dataset. Hiding UI controls over a full-budget payload does not protect excluded history. Do not expose the current whole-state repository or full backup as the sharing API. The architecture proposal owns that schema change.

## Conditional recommendation

For strict household-controlled sharing, use an opt-in household-owned hub with foreground clients. Keep file exchange as a fallback. Let native discovery improve convenience after a manual connection works. Keep a private VPN as a later, separate household option for away access. A VPN does not remove hub authentication, encryption, updates, or recovery duties.

If the product later requires easy away-from-home delivery without a household administrator, evaluate an explicitly opt-in encrypted relay. Use the same reviewed message format where practical. State that encrypted records and metadata leave the devices. Define retention, deletion, service failure, and export before enabling that mode.

For every route, leave sharing off by default. Start no discovery, polling, public signaling, relay, or push registration until the user enables the relevant mode. Preserve personal budgets without a membership service. Do not turn the owner's phone into a permanent hub.

## Evidence still required

No sharing prototype or device test was performed for this review. Before selecting a transport or library, verify these cases with synthetic records:

1. Current Safari, Chromium, Android WebView, and Capacitor iOS can connect through the selected HTTPS and CORS path.
2. Native iOS permission refusal and later approval work on a physical device. The simulator is insufficient for that privacy check.
3. Android API 36 and API 37 permission paths work. Sharing-off startup sends no discovery or service requests.
4. A guest network, blocked multicast, changed address, IPv6 route, VPN, and router isolation produce clear connection failures.
5. App lock, background suspension, force-stop, and a hub outage preserve queued edits and report stale state.
6. Device loss, browser data deletion, key invalidation, recovery, invite replay, and revoked devices do not silently regain authority.
7. A restricted member receives only authorized current drafts and history. Concurrent edits and replayed messages remain safe.
8. The selected cryptographic protocol has a maintenance and independent security review. Native key-store integration and browser recovery are part of that review.

Implementation, accounts, infrastructure, publication, and permission changes remain separate work.
