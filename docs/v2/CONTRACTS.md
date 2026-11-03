# Hearth v2 shared contract

Status: Initial contract accepted on 2026-11-03. The runtime source is `hearth/src/domain/types.ts`.

## Data types

All money values use integer cents. A transaction amount is zero or greater. The transaction kind determines its effect. Only `Plan.starting` can be negative. Dates use local calendar dates. They do not use UTC conversion. IDs are stable strings. Empty `category` means uncategorized.

```ts
export type TransactionKind = 'income' | 'expense' | 'refund' | 'transfer';
export type CategoryKind = 'income' | 'expense';
export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  parent?: string;
  archived?: boolean;
}
export interface Plan {
  starting: number;
  targets: Record<string, number>;
  excluded?: string[];
}
export interface Transaction {
  id: string;
  date: string;
  description: string;
  cents: number;
  kind: TransactionKind;
  account: string;
  category: string;
  note?: string;
  fingerprint?: string;
  reviewed?: boolean;
}
export interface MerchantRule { match: string; category: string }
export interface ImportRecord { hash: string; name: string; importedAt?: string; parserVersion?: string }
export interface BudgetState {
  categories: Category[];
  template: Plan;
  months: Record<string, Plan>;
  transactions: Transaction[];
  rules: MerchantRule[];
  imports: ImportRecord[];
  notes: string;
}
export interface BudgetSnapshot {
  schemaVersion: 2;
  revision: number;
  savedAt: string;
  state: BudgetState;
}
export interface HistoryEntry { revision: number; savedAt: string }
```

Categories have at most two levels. A child has the same kind as its parent. Transfers have no category. Refunds use expense categories. Archived categories remain valid for history.

## Repository API

`createRepository()` returns a local `BudgetRepository`. Saves are atomic. Each save checks `expectedRevision` inside the storage transaction. A conflict rejects the save. It must not silently overwrite another tab.

```ts
interface BudgetRepository {
  load(): Promise<BudgetSnapshot | null>;
  save(state: BudgetState, expectedRevision: number | null): Promise<BudgetSnapshot>;
  restore(input: unknown, expectedRevision: number | null): Promise<BudgetSnapshot>;
  history(): Promise<HistoryEntry[]>;
  recover(revision: number, expectedRevision: number): Promise<BudgetSnapshot>;
  subscribe(listener: () => void): () => void;
  close(): void;
}
```

`null` permits creation only when no budget exists. Recovery creates a new revision. It does not move the revision counter backwards. The repository keeps the last 20 snapshots. The UI must show success only after the storage transaction completes.

`createRepository()` chooses IndexedDB on the web and SQLite on iOS or Android. A native storage failure must not select IndexedDB as a fallback. `storageEnvironment()` returns `{ native, platform, kind, appEncrypted: false }`. The UI uses it for accurate storage text. Tests can inject a `SqliteDriver` through `RepositoryOptions.sqliteDriverFactory`.

The native SQLite storage schema is 1. It is distinct from the portable domain schema 2. Native storage uses bounded text parts for snapshots. Its migration can copy the current snapshot from an old v2 WebView store only when SQLite is empty. The source remains intact. Unknown or unreadable source data must not become an empty native budget.

Both backends reject an absent active record when recovery records remain. They must not restart revisions or replace recovery data in that inconsistent state. History listing reads revision and time metadata only. Recovery validates the complete selected payload.

## Domain API

These exports are available from `hearth/src/domain/index.ts`:

- `createEmptyState(): BudgetState`
- `validateState(input: unknown): BudgetState`
- `migrateBackup(input: unknown): BudgetSnapshot`
- `getPlan(state: BudgetState, month: string): Plan`
- `summarizeMonth(state: BudgetState, month: string): MonthSummary`
- `categoryActual(state: BudgetState, categoryId: string, month: string): number`
- `formatMoney(cents: number): string`
- `parseMoney(text: string, signed?: boolean): number`
- `prepareImport(state: BudgetState, preview: StatementPreview, account: string): Promise<ImportDraft>`
- `commitImport(state: BudgetState, draft: ImportDraft): { state: BudgetState; added: number; skipped: number }`

`MonthSummary` contains `income`, `expenses`, `refunds`, `netSpending`, `transfers`, `starting`, `available`, `plannedIncome`, `plannedExpenses`, `uncategorized`, and `transactionCount`. The first nine values are integer cents. `uncategorized` and `transactionCount` are row counts. `available = starting + income - expenses + refunds`. Transfers do not change this value.

`ImportDraft` contains `rows`, `warnings`, `fileHash`, `fileName`, `account`, and optional `extractedText`, `parserVersion`, and `unparsed`. Each draft row extends `Transaction` with `include`, `duplicate`, `reviewReason`, `reviewed`, and optional `sourceLine` and `sourceOrdinal`. Only selected rows are saved. Every selected row with a review reason must be reviewed first. Unread source rows block the commit. Stored source fingerprints do not change when the user edits a row.

Source fingerprints use the v1 signature and a per-signature occurrence count. The signature contains account nickname, date, cents, kind, and normalized description. Normalization uses Python-compatible Unicode case folding and whitespace rules. A changed inferred kind or a nearby posting date causes a possible-match warning. It does not cause automatic deletion. Account nicknames must stay consistent across imports.

`ConflictError` means the expected revision is stale. `ValidationError` means the input cannot be accepted. `StorageError` means storage failed. Validation failures and rolled-back writes leave the previous budget and history unchanged. Unknown backup fields are rejected. Known v1 preview metadata is accepted and removed during migration. Existing duplicate fingerprint counts can enter through explicit restore. A normal save cannot increase those counts.

For native storage, a failed rollback stops all later operations in that repository. A native commit response can be lost after the database commits. The UI must require a reload before a retry in that uncertain case. The app must not repeat the mutation automatically.

The validated state limit is 64 MiB minus 1 KiB of metadata reserve. The recovery plaintext limit is 64 MiB. Encrypted ciphertext can be 16 bytes larger because it includes the authentication tag. The decoder keeps separate bounds for plaintext, ciphertext, salt, and nonce.

## Import and export boundary

The import owner defines `hearth/src/import/types.ts`. Its `StatementPreview` contains parsed rows, warnings, unparsed lines, detected account type, a file hash, and a file name. The domain owner maps that result into the editable draft. Parsing never writes to storage.

The export owner accepts `BudgetState`. CSV and PDF export use the selected month. JSON backup uses `BudgetSnapshot`. `encodeBackup(snapshot, passphrase?)` and `decodeBackup(text, passphrase?)` are in `hearth/src/storage/backup.ts`. A passphrase encrypts the backup. A plain backup remains supported for legacy migration. An encrypted backup has a versioned envelope. It never stores its passphrase.

## Ownership

| Owner | Files |
| --- | --- |
| Architect/core | `docs/v2/ARCHITECTURE.md`, `docs/v2/CONTRACTS.md`, `hearth/src/domain/`, `hearth/src/storage/`, and tests in those directories |
| Planner/UI | Product/design documents, `hearth/src/main.tsx`, `hearth/src/App.tsx`, `hearth/src/components/`, `hearth/src/features/`, `hearth/src/styles/` |
| Platform/import/export | Package/config files, native shell files, `hearth/public/`, `hearth/src/import/`, `hearth/src/export/` |
| Root | Integration, repository policy, cross-module review, final verification |

An owner must send a contract change to affected owners before implementation. Existing Python source and private data remain outside v2 migration writes.
