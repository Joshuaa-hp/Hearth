# Impeccable review surfaces

These surfaces extend the existing Hearth design. They do not replace the product design system.

## Tokens

| Token | Value |
| --- | --- |
| Page | `#F7F5EF` |
| Surface | `#FFFFFF` |
| Action | `#285D4F` |
| Text | `#203C32` |
| Secondary text | `#52675D` |
| Rule | `#DCE3D9` |
| Selected surface | `#E8EFE3` |
| Caution text / surface | `#705120` / `#FAF1DF` |
| Error text / surface | `#8D392C` / `#FFF0EB` |
| Focus | `3px solid #A66128` |
| Heading face | Local Georgia, then serif |
| Body and control face | Local system sans serif |
| Body and inputs | `16px` |
| Supporting labels | `14px` |
| Page heading | `40px` desktop, `32px` phone |
| Row | `56px` |
| Input and main target | At least `48px` high |
| Surface radius | `16px` |
| Button radius | `10px` |
| Field radius | `9px` |

The supplied house/flame mark stays unchanged. The phrase appears in the desktop brand bar. There are no remote fonts, new illustrations, decorative animations, or shadows.

## Shared behavior

Each desktop row has Include, Date, Description, Type, Amount, and Category. Source Studio hides Date to retain useful pane width. Description opens the original source and details. The source appears before editable fields.

On a phone, Date hides. Include, Description, and the complete Type control fit first. The table has its own horizontal scroll area. Amount and Category stay in the same row. A visible cue explains the scroll. Each Include label remains a 48px target. The document itself stays within the viewport.

The save area follows the records. It cannot cover a table or its navigation. Counts and selected rows outside the current page or filter remain visible above the records. The strongest desktop baseline starts its first row at y394 in a 1440×1000 viewport.

## State and focus

- Use green for current selection and primary actions.
- Use amber for specific pending decisions and missing categories.
- Use red text with an explicit unread label for unknown amounts.
- Keep hover and keyboard focus visible.
- Keep selected totals independent of page and filter.
- Move dialog return focus to the next visible description if the original row leaves a filter. Use the active filter when no row remains. Keep scroll position.
- Retain unapplied editor fields by row ID. Block save until selected buffered edits are applied.
- Keep notes immediately in the in-memory draft. Keep them separate from the immutable source.

Parent category headings are not options. A parent with children is never a new assignment target. These prototypes perform no migration. A future production change must retain saved parent assignments, targets, transactions, rules, and archived categories.

## Trade-offs

| Concept | Main gain | Main cost |
| --- | --- | --- |
| Open Ledger | Direct statement-order scanning and strong page controls. | Issues share space with routine rows. |
| Exception Desk | Specific issues lead the work. | A clean queue does not prove that every source row was checked. |
| Merchant Workbench | One category action can handle repeated merchants. | A merchant can have several purposes. Type and individual edits remain necessary. |
| Month Journey | Cross-month scope stays explicit. | Two counted sections make a longer document. |
| Source Studio | Original evidence stays beside the list. | The pane needs width and has its own scroll on desktop. It moves below the ledger on a phone. |
