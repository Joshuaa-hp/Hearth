# Hallmark prototype checks

Date: November 5, 2026.

The five interactive prototypes are available at `http://127.0.0.1:4176/hallmark/?concept=1` through `?concept=5`. Root owns the local server and gallery.

## Browser results

`node docs/v2/prototype-lab/hallmark/verify.mjs` passed for all five concepts. The confirming run used a new Chrome context for each concept. It used `C:/Program Files/Google/Chrome/Application/chrome.exe` and the existing Playwright library in `hearth/node_modules/`.

The checks cover:

- All 64 shared rows can be reached in each concept.
- Range and navigation appear above the ledger.
- Parent headings are not selectable. Child labels use child names alone.
- Expense to Refund keeps the compatible leaf category and amount magnitude. Income clears an expense category. Transfer removes the category and false income sign.
- Type changes update totals and compatible choices.
- Original source text and parsed values stay unchanged through edits. Notes stay separate and survive later edits.
- Duplicate decisions reopen after Type changes. A deliberate Type change resolves a pending Type issue. The unchanged current type has a specific Use action.
- An unread amount stays Not read in the original source. It blocks simulation. Its fictional correction leaves the original unchanged.
- Simulated failure says nothing was saved. A clean selected subset can simulate a save. Its result says no real budget was saved.
- The already-saved source occurrence remains disabled and excluded after Select all new.
- Empty search has Clear filters. Reset restores the fixture.
- Desktop transaction rows measure 56px in all five concepts.
- Body Type controls measure 16px and at least 48px high.
- No document horizontal overflow at 360, 390, 768, 1024, 1440, and 1920 CSS pixels.
- No script error or external request occurred in the checked flows.

`verification-results.json` records the five passing results. The test script is local and repeatable. It does not use production storage or a real browser profile.

## Visual and keyboard review

The builder inspected desktop and phone screenshots for all five concepts. The first pass exposed excessive header space, a compressed phone batch selector, and excess Month Register document height. These were corrected.

At 1440 by 1000, the first transaction row starts at y417 in Whole Ledger and Source Companion, y466 in Month Register, y479 in Decision Desk, and about y495 in Merchant Workbench. The last three contain the extra month, issue, or batch controls. The shared 56px rows remain unchanged.

An independent reviewer inspected the five app screens in a fresh Chrome context. The reviewer found four issues. All four passed the final check. The final report is `FRESH-REVIEW.md`.

The reviewer used 65 natural Tab steps in each concept at 375 by 812. No focused control remained behind the sticky save bar. When a resolved issue leaves its queue, Escape returns focus to the next visible row.

Root later traced a WebKit pointer issue. The focus-visibility handler could scroll a row between pointerdown and click. The builder limited this automatic scrolling to keyboard mode. Root repeated its WebKit flows after this fix. All five passed. That run covered Type and category rules, phone and tablet width, all 64 rows, saved-occurrence exclusion, original source, notes, duplicate decisions, blocked cross-month preview, and dialog focus fallback. The reviewer was asked to repeat the keyboard check after this guard.

## Contrast

`contrast-results.json` contains calculated sRGB contrast ratios. Ink on cream is 10.98:1. Muted text on cream is 5.57:1. White on green is 7.58:1. Warning text on amber is 6.48:1. Error text on pale red is 6.29:1. The field edge on white is 3.88:1. The focus ring on cream is 4.42:1.

These calculations support the used color pairs. They do not certify every possible UI state or a formal access standard.

## Hallmark sweep

The required command used the installed `sloplint.mjs`, `--scope app`, `--genre modern-minimal`, `--render`, and all five loopback URLs. It used `HALLMARK_PUPPETEER=C:/Users/Joshua/Documents/Finances/tmp/review-lab-tools` and the explicit Chrome path. Root supplied Puppeteer Core 25.16.0 locally. No checker file was changed.

The first render launch timed out in the sandbox. A later run with normal Windows process permission rendered the screens. The confirmation report is `sloplint-confirmation.json`. It returned 5 FAIL, 0 REFLEX, 5 WARN, and 1 ANSWERED. The 25 render screenshots are in `.hallmark/shots/` under this docs folder.

The five gate 73 reports are false positives from clipped text. The checker tests text bounds outside bounded scroll regions. Its bounds remain measurable even when CSS clips the text. It then reports the later page text at that point as an obstruction. `clipping-evidence.json` confirms this for every concept. The scroll regions use `overflow: auto`. The table also uses layout and paint containment. Actual pixels do not show table or index text through the later page text.

The five F25 warnings describe the allowed phone table scroll. A visible instruction explains it. The builder retained direct Type operation and a bounded table. The warnings were reviewed and accepted under the explicit shared brief.

## Limits

These are memory-only comparison prototypes. They do not prove production parsing, persistence, large-import speed, household sharing, physical-phone operation, touch behavior, or screen-reader behavior. No native build ran for these prototypes. No formal STE compliance check occurred.
