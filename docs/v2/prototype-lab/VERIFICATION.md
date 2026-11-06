# Review lab verification

Date: November 5, 2026. All financial test data was fictional.

## Completed scope

Both requested skills are installed in Joshua's user skill folder. Two GPT-6.1 Sol agents, with extra-high reasoning, built five concepts each. A GPT-6 Astra agent, with extra-high reasoning, wrote the architecture options. Both builders used the same brief, document list, brand, interaction contract, and 64-row fixture. A separate Sol agent reviewed the Hallmark concepts.

The ten concepts are served at <http://127.0.0.1:4176/>. The gallery has ten working concept links and ten sample-only preview images. The production source, saved budget, categories, and Git history were not changed by this comparison. No commit or push was made for this new prototype task.

## Shared browser checks

`node prototypes/review-lab/verify.mjs` passes all ten concepts in Chrome. Each concept uses a new browser context.

The WebKit run passes all five Impeccable concepts. Its first Hallmark pass exposed a pointer-focus defect in concepts 3 and 4. A focus handler could move a row between pointerdown and pointerup. The handler now scrolls for keyboard input only. The confirming command `node prototypes/review-lab/verify.mjs --webkit --family=hallmark` passes all five Hallmark concepts. A separate replay of the exact failed Month Register pointer sequence also passes.

The shared checks cover:

- One compact row per transaction. Type controls remain inline. Main Type controls are at least 16px and 48px high.
- Nonselectable parent headings, child-only category labels, and selectable standalone leaves.
- Expense to Refund keeps a compatible category. Transfer clears Category. Income only offers income leaves.
- A visible navigation region above the rows. All 64 records are reachable in every concept. The continuous month register exposes October through its counted jump control.
- The already-saved occurrence remains excluded and disabled.
- Original source appears immediately. Description edits do not change it. Separate notes survive edits.
- Identity changes reopen duplicate decisions. A Type change cannot approve a possible duplicate.
- The save preview lists September and October. Unread selected amounts and unresolved selected decisions block the simulation.
- Dialog focus returns to a usable control when a resolved row leaves Needs attention.
- Desktop, 1024px tablet, and 390px phone layouts have no document-wide horizontal overflow.
- No external runtime requests, uncaught page errors, localStorage writes, or IndexedDB writes in these flows.

Root reports are under the ignored `output/review-lab/` folder. `checks-chrome.json` is the final ten-concept Chrome report. `checks-webkit.json` retains the first WebKit run, including its two failures. `checks-webkit-hallmark.json` records the five passing Hallmark reruns after the fix. Do not read the first failed report as the final result.

## Additional builder and review checks

The Impeccable builder ran two repeatable scripts. They check signed totals, unread Income and Refund labels, unknown-transfer blocking, source and note preservation, stable row elements, month changes, failure/retry simulation, reset, empty filters, and return focus. Layout checks cover widths from 360px to 1440px. See [impeccable/VERIFICATION.md](impeccable/VERIFICATION.md).

The Hallmark builder's five flow checks pass. Layout checks cover widths from 360px to 1920px. The independent reviewer found and confirmed fixes for phone batch-control overlap, hidden keyboard focus, lost return focus, and excess blank space after the month table. After the final pointer-mode fix, the reviewer repeated 65 natural Tab steps per concept at 375×812. All 325 checks kept focused controls clear of the save bar. See [hallmark/FRESH-REVIEW.md](hallmark/FRESH-REVIEW.md) and [hallmark/VERIFICATION.md](hallmark/VERIFICATION.md).

The first desktop row in the basic Impeccable ledger moved from about y606 to y394 at 1440×1000. The Hallmark ledger moved from y568 to y417. The task controls for merchant groups and month sections use extra height. These measurements describe the captured layouts, not every display size.

## Gallery and server

The gallery loads all ten manifests/links and all ten thumbnails. Root inspected its desktop image and measured its 390px page width at 390px. The local server serves its lab directory only. Basic checks returned 200 for the gallery and fixture, and 404 for the server script and two traversal requests. These checks are not a full security audit.

Root inspected the gallery containing all ten final desktop captures. Builders inspected their desktop and phone captures. The Hallmark reviewer separately inspected all five Hallmark layouts at desktop and phone widths.

## Tool limits

Hallmark's `sloplint --scope app --render` ran against all five concepts after a sandbox launch timeout was resolved with normal Windows process permission. Its confirmation report still returns five gate 73 failures for text clipped outside bounded scroll regions. The builder checked the actual clipping and documented evidence in `hallmark/clipping-evidence.json`. The checker also returns five warnings for the explicitly allowed phone table scroll. No clean lint result is claimed.

The Impeccable builder used the installed skill and direct project context. The first launcher invocation set an internal probe flag that blocked engine installation. The normal command now succeeds. Engine 0.1.18 is installed and its SHA-256 matches the shipped manifest. The local detector ran and reported one cream-palette warning. The shared brief explicitly requires that brand color. No warning-free result is claimed. See [impeccable/LAUNCHER-DIAGNOSIS.md](impeccable/LAUNCHER-DIAGNOSIS.md) for the exact cause, commands, hash, and detector output.

These are local design prototypes. They do not prove real parsing, saved-budget persistence, large-import performance, screen-reader use, touch use, physical iPhone/iPad/Android behavior, or native packaging. There is no formal STE or accessibility certification. Production integration requires a selected design and its own regression checks.
