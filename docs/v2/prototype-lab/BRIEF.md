# Hearth design comparison: shared brief

Date: November 5, 2026. This exact brief and document list go to both design agents.

## Task and users

Create ten interactive review-workspace prototypes: five with Impeccable and five with Hallmark. Joshua and a household member review the previous month's spending. Their main task is to classify imported transactions quickly, check specific exceptions, and produce a useful monthly report. These are working UI concepts with fictional data, not a replacement for the saved budget app. No prototype may access real statements, browser budget storage, or accounts.

## Read the same project context

Read `docs/v2/PRODUCT-PLAN.md`, `docs/v2/ARCHITECTURE.md`, `docs/v2/CONTRACTS.md`, `docs/v2/DESIGN.md`, `docs/v2/README.md`, `docs/v2/STATUS.md`, and `docs/v2/prototype-lab/ARCHITECTURE-OPTIONS.md` when available. Use `hearth/src/domain/types.ts`, `hearth/src/features/Import.tsx`, and `hearth/src/styles/app.css` to confirm current behavior. The current source and this latest brief override stale wording in older documents. The general reviewed checkbox has already been removed.

## Required changes in every concept

1. Type must be editable directly in the transaction row. Support Expense, Income, Refund, and Transfer/payment. A type change updates the signed amount, totals, compatible category options, and any required issue decision. Do not move routine type changes into a modal.
2. Group category choices under nonselectable parent headings. Show child names alone as the option labels. A parent with children is not selectable. A category without children remains selectable. Refunds use expense categories. Transfers have no category. Preserve stored parent assignments in any future production migration; prototypes must not imply deletion of real categories.
3. Make the total transaction count, visible range, and navigation obvious above the rows. Do not rely only on pagination at the bottom. Each concept must show how all records are reached. Persistent controls, explicit page counts, sections with counts, or a clearly marked continuous list are acceptable. Never hide off-screen selection scope.
4. Keep each desktop transaction on one line. Aim for a 56px row with 48px interactive targets. Type and Category are available in the row. On a phone, keep Type directly operable and use clear priority columns or a bounded table region; no document-wide sideways scrolling. Do not return to tall stacked transaction forms.
5. Show original source text and parsed values immediately when details open. Source remains immutable through edits. Note stays separate. No generic reviewed checkbox or bulk mark-reviewed action. Possible duplicates need specific keep/exclude decisions. Unread values must be visibly unresolved; no invented amounts or false save success.

## Product and architecture boundaries

Keep all runtime assets, calculations, and data local. No bank integrations, runtime AI, telemetry, remote fonts, or external APIs. Store money as integer cents. Card payments are transfers, so purchases count once. Refunds reduce spending. Preserve valid repeated purchases while preventing already-saved source occurrences from saving twice. A cross-month import must show its affected months. Use explicit save previews and failure messages. Encryption of backups is not encryption of active storage. Household sharing is planned, not implemented.

Prototype data stays in memory. Reload or Reset sample restores it. Save controls simulate the flow and say so. Use the same synthetic fixture supplied at `prototypes/review-lab/shared/fixture.js` for all concepts. No production storage or parser changes are needed for this design comparison.

## Locked brand

Hearth keeps its name, existing house/flame mark, warm cream, deep green, and calm household tone. Use cream #F7F5EF, green #285D4F, ink #203C32, muted #52675D, border #DCE3D9, soft green #E8EFE3, white surfaces, and the existing amber/red status family. Local Georgia/system serif headings and system sans-serif body. No font downloads. Preserve the phrase: "A little time here. More time together." Place it once where useful. Body and primary controls use 16px; secondary labels at least 14px. Visible keyboard focus and reduced-motion support are required.

## Design freedom and evidence

Make five meaningfully different workflows per skill, not five color variants. Keep the same product, brand, fixture, required edits, and privacy rules. The architecture agent will offer workflow ideas to both builders. Each builder can interpret those ideas using its own skill. Build interaction, not a static screenshot: type changes, grouped category edits, filters, navigation, selection, source editor, exception decision, and save preview should work. Distinguish any simulated or unfinished behavior explicitly.

Keep all project notes under `docs/v2/prototype-lab/`. Builder-specific logs live in `impeccable/` or `hallmark/` below that docs folder. Source lives in `prototypes/review-lab/impeccable/` or `hallmark/`. Root owns the shared fixture, gallery, local server, and cross-concept checks. Do not modify another owner's files. Do not commit or push; root manages Git only when required. Do not read the user's clipboard screenshots as test data or reproduce their financial details.

## Agent allocation

- Architecture: GPT-6 Astra, extra-high reasoning. Own the architecture-options note and shared concept recommendations. No production code changes.
- Impeccable: GPT-6.1 Sol, extra-high reasoning. Own five Impeccable prototypes and their notes.
- Hallmark: GPT-6.1 Sol, extra-high reasoning. Own five Hallmark prototypes and their notes.
- Root: installation, fixed common brief/fixture, gallery/server, integration and verification.
