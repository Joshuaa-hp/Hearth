# Hearth review design lab

Date: November 5, 2026.

Joshua requested five Impeccable concepts and five Hallmark concepts. He wants Type in each row, category choices under parent headings, and clear access to every transaction. The ten concepts use the same brief, architecture note, brand, and fictional records.

## Open the lab

From the Finances directory, run:

```powershell
node prototypes/review-lab/serve.mjs
```

Open <http://127.0.0.1:4176/>. The server binds to this computer only. It serves files from `prototypes/review-lab/`. The production app uses a separate origin and is not part of this server.

The comparison has 64 fictional transactions. They cover September and October. They include expense, income, refund, transfer, possible duplicate, unread amount, and already-saved cases. All edits stay in memory. Reload or **Reset sample** restores the fixture. Save actions are labelled simulations.

## The ten concepts

| Workflow | Impeccable | Hallmark |
| --- | --- | --- |
| Complete ledger | [Open Ledger](http://127.0.0.1:4176/impeccable/?concept=1) | [Whole Ledger](http://127.0.0.1:4176/hallmark/?concept=1) |
| Issue desk | [Exception Desk](http://127.0.0.1:4176/impeccable/?concept=2) | [Decision Desk](http://127.0.0.1:4176/hallmark/?concept=2) |
| Merchant groups | [Merchant Workbench](http://127.0.0.1:4176/impeccable/?concept=3) | [Merchant Workbench](http://127.0.0.1:4176/hallmark/?concept=3) |
| Month sections | [Month Journey](http://127.0.0.1:4176/impeccable/?concept=4) | [Month Register](http://127.0.0.1:4176/hallmark/?concept=4) |
| Ledger with source | [Source Studio](http://127.0.0.1:4176/impeccable/?concept=5) | [Source Companion](http://127.0.0.1:4176/hallmark/?concept=5) |

These are alternative workspaces, not different color themes. Each builder applies its own skill to the same five workflow families. Both retain Hearth's colors, local fonts, mark, and household phrase.

## Compare the same tasks

1. Change an expense to a refund in its row. Its compatible category should stay selected. Change it to a transfer. Its category should clear.
2. Open Category. Housing, Food, Transport, and Income should be headings. Child labels should not repeat those headings.
3. Find all October rows. Use the top range controls, counted sections, or navigation. Check the count of selected rows outside the current view.
4. Open an ordinary row and an issue row. Original source values should be visible immediately. Edits must not change the source. Notes stay separate.
5. Make a specific duplicate or Type decision. There is no general reviewed checkbox.
6. Preview the selected rows. Unread selected amounts and unresolved selected decisions block the simulated save. Transfers do not add spending. Refunds reduce it.
7. Repeat the work at a narrow width. The table may scroll inside its own region. The entire page should not scroll sideways.

The original files and saved budget are not loaded. No prototype installs a service worker, writes browser budget storage, or calls a financial service. Physical-device behavior and production import parsing are outside this comparison.

## Architecture direction

The Astra agent recommends a focused change to the current React and TypeScript structure. Use named draft-change functions and shared derived counts, totals, and category options. Keep stable row identities and immutable source evidence. Keep the existing save and local-storage boundaries.

See [ARCHITECTURE-OPTIONS.md](ARCHITECTURE-OPTIONS.md). It separates inspected code facts from proposed changes. It also covers alternatives, migration limits, backups, native storage, and future household sharing. This comparison does not implement those proposals.

## Inputs and ownership

- [BRIEF.md](BRIEF.md): the identical project brief and document list.
- [SHARED-CONTRACT.md](SHARED-CONTRACT.md): common data and interaction rules.
- [INSTALLATION.md](INSTALLATION.md): installed skill sources and versions.
- [impeccable/](impeccable/): the Impeccable builder's design and check records.
- [hallmark/](hallmark/): the Hallmark builder's design and check records.

The architecture agent used GPT-6 Astra with extra-high reasoning. Each builder used GPT-6.1 Sol with extra-high reasoning. The root agent handled installation, the shared fixture, gallery, server, and cross-concept checks. No builder edited production source or another builder's files.

## Repeat the shared browser checks

Start the lab server first. Install the existing `hearth/` development dependencies if they are absent. The check script uses that project's Playwright package and separate browser contexts.

```powershell
node prototypes/review-lab/verify.mjs
node prototypes/review-lab/verify.mjs --webkit
```

The Chrome command uses the installed Windows Chrome executable. It writes sample-only thumbnails under `prototypes/review-lab/previews/` and phone captures under `output/review-lab/`. These image files are ignored by Git. The gallery still works if thumbnails are absent. JSON check reports are under `output/review-lab/`.

See [VERIFICATION.md](VERIFICATION.md) for the completed checks and remaining limits. A planned check is not a passed check.
