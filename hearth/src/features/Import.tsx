import { useEffect, useRef, useState } from 'react';
import type { BudgetState, ImportDraft, ImportDraftRow, TransactionKind } from '../domain';
import {
  commitImport,
  changeImportKind,
  formatMoney,
  localToday,
  prepareImport,
  unresolvedImportIssues,
} from '../domain';
import { parseStatement, StatementReadError } from '../import';
import type { AccountType } from '../import';
import {
  KindOptions,
  Dialog,
  ErrorText,
  Icon,
  PageTitle,
  categoryName,
  dateLabel,
  kindLabels,
  monthLabel,
} from '../components/UI';
import { ImportCategoryOptions } from '../components/ImportCategoryOptions';
import type { SaveBudget } from '../components/UI';
import { ImportRowDialog } from './ImportRowDialog';

function UnreadRows({ rows }: { rows: readonly string[] }) {
  return rows.length ? (
    <section className="banner error import-unread" aria-label="Unread source rows">
      <strong>{rows.length} source rows could not be read.</strong>
      <p>
        Nothing from this preview can be saved. Correct the source file, use a CSV download, or
        enter these transactions manually.
      </p>
      {rows.map((row, index) => (
        <pre key={index}>{row}</pre>
      ))}
    </section>
  ) : null;
}

function needsAttention(row: ImportDraftRow): boolean {
  return (
    row.include &&
    !row.duplicate &&
    ((!row.category && row.kind !== 'transfer') || unresolvedImportIssues(row).length > 0)
  );
}

export function ImportView({
  state,
  month,
  save,
  busy,
  onDirty,
  onDone,
  onCancel,
}: {
  state: BudgetState;
  month: string;
  save: SaveBudget;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onDone: (month: string) => void;
  onCancel: () => void;
}) {
  const [account, setAccount] = useState('');
  const [accountType, setAccountType] = useState<AccountType | ''>('');
  const [statementEnd, setStatementEnd] = useState(localToday());
  const [file, setFile] = useState<File | null>(null);
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [unparsed, setUnparsed] = useState<readonly string[]>([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [bulkCategory, setBulkCategory] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [savePreview, setSavePreview] = useState(false);
  const [allowUncategorized, setAllowUncategorized] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const savingRef = useRef(false);
  const importAttemptTime = useRef<string | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const saveBarRef = useRef<HTMLDivElement>(null);
  const focusAfterCategory = useRef<{ id: string; next?: string } | null>(null);
  const hasDraft = !!draft;
  useEffect(() => {
    if (hasDraft) document.getElementById('import-heading')?.focus();
  }, [hasDraft]);
  useEffect(() => {
    onDirty(!!draft || reading);
  }, [draft, reading, onDirty]);
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (!hasDraft) return;
    let keyboard = false;
    let frame = 0;
    const pointerInput = () => {
      keyboard = false;
    };
    const keyboardInput = () => {
      keyboard = true;
    };
    const keepFocusVisible = (event: FocusEvent) => {
      const target = event.target;
      if (!keyboard || !(target instanceof HTMLElement) || !tableRef.current?.contains(target))
        return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const footer = saveBarRef.current?.getBoundingClientRect();
        if (
          footer &&
          target.isConnected &&
          target.getBoundingClientRect().bottom > footer.top - 8
        ) {
          target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
          const nextFooter = saveBarRef.current?.getBoundingClientRect();
          if (nextFooter && target.getBoundingClientRect().bottom > nextFooter.top - 8)
            window.scrollBy({
              top: target.getBoundingClientRect().bottom - nextFooter.top + 16,
              behavior: 'instant',
            });
        }
      });
    };
    document.addEventListener('pointerdown', pointerInput, true);
    document.addEventListener('keydown', keyboardInput, true);
    document.addEventListener('focusin', keepFocusVisible);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', pointerInput, true);
      document.removeEventListener('keydown', keyboardInput, true);
      document.removeEventListener('focusin', keepFocusVisible);
    };
  }, [hasDraft]);
  useEffect(() => {
    if (!focusAfterCategory.current) return;
    const target = tableRef.current?.querySelector<HTMLElement>(
      `[data-row-id="${focusAfterCategory.current.id}"] select`,
    );
    if (!target)
      (
        tableRef.current?.querySelector<HTMLElement>(
          `[data-row-id="${focusAfterCategory.current.next}"] .import-description`,
        ) ??
        tableRef.current?.querySelector<HTMLElement>('.import-description') ??
        tableRef.current
      )?.focus({ preventScroll: true });
    focusAfterCategory.current = null;
  }, [draft]);

  async function readFile() {
    if (!file || !account.trim() || !accountType) {
      setError('Choose a file. Enter an account nickname. Choose an account type.');
      return;
    }
    setReading(true);
    importAttemptTime.current = null;
    onDirty(true);
    setError('');
    setUnparsed([]);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const preview = await parseStatement(file, {
        accountType,
        statementEnd: file.name.toLowerCase().endsWith('.pdf') ? statementEnd : undefined,
        signal: controller.signal,
      });
      const value = await prepareImport(state, preview, account);
      controller.signal.throwIfAborted();
      if (abortRef.current !== controller) return;
      setUnparsed(preview.unparsed);
      setDraft(value);
      setPage(0);
      setFilter('all');
      setSearch('');
      setMessage('');
      setAllowUncategorized(false);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setError((e as Error).message);
        if (e instanceof StatementReadError) setUnparsed(e.unparsed);
      }
    } finally {
      if (abortRef.current === controller) {
        setReading(false);
        abortRef.current = null;
      }
    }
  }
  function editRow(id: string, change: Partial<ImportDraftRow>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            rows: current.rows.map((row) =>
              row.id === id
                ? {
                    ...row,
                    ...change,
                    ...(change.include === false
                      ? { issues: row.issues.map((issue) => ({ ...issue, resolution: undefined })) }
                      : {}),
                  }
                : row,
            ),
          }
        : null,
    );
    setAllowUncategorized(false);
  }
  function selectMode(mode: 'all' | 'none') {
    setDraft((current) =>
      current
        ? {
            ...current,
            rows: current.rows.map((row) => ({
              ...row,
              include: mode === 'all' && !row.duplicate,
              ...(mode === 'none'
                ? { issues: row.issues.map((issue) => ({ ...issue, resolution: undefined })) }
                : {}),
            })),
          }
        : null,
    );
    setAllowUncategorized(false);
  }
  function applyCategory() {
    const target = state.categories.find((c) => c.id === bulkCategory);
    if (
      !target ||
      !draft ||
      target.archived ||
      state.categories.some((c) => c.parent === target.id)
    )
      return;
    const affected = draft.rows.filter(
      (row) =>
        row.include &&
        !row.duplicate &&
        row.kind !== 'transfer' &&
        (row.kind === 'income' ? 'income' : 'expense') === target.kind,
    );
    const ids = new Set(affected.map((row) => row.id));
    setDraft({
      ...draft,
      rows: draft.rows.map((row) => (ids.has(row.id) ? { ...row, category: target.id } : row)),
    });
    setAllowUncategorized(false);
    setMessage(
      `Changed ${affected.length} selected ${target.kind} rows to ${categoryName(state, target.id)}. Other types were kept.`,
    );
  }
  function closeEditor() {
    const id = editing;
    setEditing(null);
    requestAnimationFrame(() => {
      const target =
        tableRef.current?.querySelector<HTMLElement>(`[data-row-id="${id}"] .import-description`) ??
        tableRef.current?.querySelector<HTMLElement>('.import-description') ??
        tableRef.current;
      target?.focus({ preventScroll: true });
    });
  }
  async function finish() {
    if (!draft || busy || savingRef.current) return;
    setError('');
    savingRef.current = true;
    try {
      if (unparsed.length)
        throw new Error(
          'This file has unread rows. Correct the file or enter transactions manually instead.',
        );
      const selected = draft.rows.filter((row) => row.include && !row.duplicate);
      if (!selected.length) throw new Error('Select at least one new transaction.');
      if (selected.some((row) => !row.category && row.kind !== 'transfer') && !allowUncategorized)
        throw new Error(
          'Choose categories or allow uncategorized transactions in the save preview.',
        );
      const months = [...new Set(selected.map((row) => row.date.slice(0, 7)))].sort();
      importAttemptTime.current ??= new Date().toISOString();
      const result = commitImport(state, draft, importAttemptTime.current);
      if (!result.added) {
        setError(
          `No new transactions to save. ${result.skipped} rows were excluded or already saved.`,
        );
        return;
      }
      const saved = await save(
        result.state,
        `Saved ${result.added} transactions. ${result.skipped} rows were excluded or already saved.${months.length > 1 ? ` Months: ${months.join(', ')}.` : ''}`,
      );
      setSavePreview(false);
      if (saved) {
        setDraft(null);
        onDirty(false);
        onDone(months.includes(month) ? month : months.at(-1)!);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      savingRef.current = false;
    }
  }

  const selected = draft?.rows.filter((row) => row.include && !row.duplicate) ?? [];
  const flagged = selected.filter((row) => unresolvedImportIssues(row).length > 0).length;
  const uncategorized = selected.filter((row) => !row.category && row.kind !== 'transfer').length;
  const months = [...new Set(selected.map((row) => row.date.slice(0, 7)))].sort();
  const shown =
    draft?.rows.filter(
      (row) =>
        (filter === 'all' ||
          (filter === 'selected' && row.include) ||
          (filter === 'attention' && needsAttention(row))) &&
        row.description.toLowerCase().includes(search.toLowerCase()),
    ) ?? [];
  const pageCount = Math.max(1, Math.ceil(shown.length / 25));
  const currentPage = Math.min(page, pageCount - 1);
  const currentRows = shown.slice(currentPage * 25, currentPage * 25 + 25);
  const currentIds = new Set(currentRows.map((row) => row.id));
  const hiddenSelected = selected.filter((row) => !currentIds.has(row.id)).length;
  function movePage(value: number) {
    setPage(value);
    if (tableRef.current) tableRef.current.scrollTop = 0;
  }
  function rememberRowFocus(row: ImportDraftRow) {
    const index = currentRows.indexOf(row);
    focusAfterCategory.current = {
      id: row.id,
      next: (currentRows[index + 1] ?? currentRows[index - 1])?.id,
    };
  }
  const sum = (kind: TransactionKind) =>
    selected.reduce((total, row) => total + (row.kind === kind ? row.cents : 0), 0);
  const edit = draft?.rows.find((row) => row.id === editing);
  const dates = draft?.rows.map((row) => row.date).sort() ?? [];
  const filterChoices = [
    ['all', `All ${draft?.rows.length ?? 0}`],
    ['attention', `Needs attention ${draft?.rows.filter(needsAttention).length ?? 0}`],
    ['selected', 'Selected'],
  ];
  return (
    <>
      <fieldset
        className={`busy-fields${draft ? ' import-review compact-import whole-ledger' : ''}`}
        disabled={busy}
      >
        <div className="import-heading-row">
          <PageTitle
            headingId="import-heading"
            title={draft ? 'Review transactions' : 'Import transactions'}
            subtitle={draft ? undefined : 'Choose a file from this device.'}
            action={
              !draft && (
                <button disabled={busy || reading} onClick={onCancel}>
                  Back to transactions
                </button>
              )
            }
          />
          <ol className="import-steps" aria-label="Import progress">
            <li
              className={!draft ? 'current' : 'complete'}
              aria-current={!draft ? 'step' : undefined}
            >
              <span>{draft ? <Icon name="check" /> : '1'}</span>File
            </li>
            <li className={draft ? 'current' : ''} aria-current={draft ? 'step' : undefined}>
              <span>2</span>Review
            </li>
            <li>
              <span>3</span>Saved
            </li>
          </ol>
        </div>
        {!draft ? (
          <section className="panel import-setup">
            <div className="form-grid">
              <label>
                Account nickname
                <input
                  autoFocus
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  placeholder="For example, Checking"
                  maxLength={100}
                  autoComplete="off"
                />
              </label>
              <label>
                Account type
                <select
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as AccountType | '')}
                  required
                >
                  <option value="" disabled>
                    Choose account type
                  </option>
                  <option value="bank">Checking / savings</option>
                  <option value="card">Credit card</option>
                </select>
              </label>
            </div>
            <p className="field-help">
              Use the same nickname each time. Do not enter an account number.
            </p>
            <label className="file-picker">
              <span className="file-picker-icon">
                <Icon name="import" />
              </span>
              <strong>Choose a statement</strong>
              <span className="muted">Chase CSV or supported text PDF · up to 20 MB</span>
              <input
                type="file"
                accept=".csv,.pdf,text/csv,application/pdf"
                disabled={reading}
                onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  setError('');
                  setUnparsed([]);
                }}
              />
            </label>
            {file?.name.toLowerCase().endsWith('.pdf') && (
              <label>
                Statement ending date
                <input
                  type="date"
                  value={statementEnd}
                  onChange={(e) => setStatementEnd(e.target.value)}
                  required
                />
              </label>
            )}
            <details className="explanation">
              <summary>Which file should I use?</summary>
              <p className="small">
                CSV gives the most reliable result. Use an account transaction download. PDF layouts
                vary. Scanned or password-protected statements may be unsupported.
              </p>
              <p className="small">
                Files are read on this device. Original statement files are not saved in the budget.
              </p>
            </details>
            <ErrorText message={error} />
            <UnreadRows rows={unparsed} />
            <div className="actions">
              <button
                className="primary"
                disabled={!file || !account.trim() || !accountType || reading}
                onClick={() => void readFile()}
              >
                {reading ? 'Reading on this device…' : 'Review file'}
                <Icon name="arrow" />
              </button>
              {reading && <button onClick={() => abortRef.current?.abort()}>Cancel reading</button>}
            </div>
          </section>
        ) : (
          <>
            <div className="review-totals">
              <div>
                <span>Selected</span>
                <strong>
                  {selected.length} of {draft.rows.length}
                </strong>
              </div>
              <div>
                <span>Income</span>
                <strong>{formatMoney(sum('income'))}</strong>
              </div>
              <div>
                <span>Net spending</span>
                <strong>{formatMoney(sum('expense') - sum('refund'))}</strong>
              </div>
              <div>
                <span>Transfers</span>
                <strong>{selected.filter((row) => row.kind === 'transfer').length}</strong>
              </div>
            </div>
            {draft.warnings.length > 0 && (
              <details className="banner warning review-warnings">
                <summary>
                  {draft.fileName.toLowerCase().endsWith('.pdf')
                    ? 'PDF check: compare dates, amounts, and totals with your statement.'
                    : 'CSV check: verify types and dates.'}
                </summary>
                <ul>
                  {draft.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              </details>
            )}
            <UnreadRows rows={unparsed} />
            <section className="import-ledger" aria-label="Transaction review">
              <div className="import-filters">
                <div role="group" aria-label="Review filter">
                  {filterChoices.map(([value, label]) => (
                    <button
                      key={value}
                      aria-pressed={filter === value}
                      onClick={() => {
                        setFilter(value);
                        setPage(0);
                        if (tableRef.current) tableRef.current.scrollTop = 0;
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label className="import-mobile-filter">
                  <span className="sr-only">Review filter</span>
                  <select
                    value={filter}
                    onChange={(event) => {
                      setFilter(event.target.value);
                      movePage(0);
                    }}
                  >
                    {filterChoices.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="sr-only">Search descriptions</span>
                  <input
                    type="search"
                    value={search}
                    placeholder="Search descriptions"
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(0);
                    }}
                  />
                </label>
              </div>
              <div className="import-selection-tools">
                <p className="small muted import-hidden-count">
                  {selected.length} selected, including {hiddenSelected} outside this page
                </p>
                <div className="import-selection">
                  <div className="actions">
                    <button onClick={() => selectMode('all')}>Select all</button>
                    <button onClick={() => selectMode('none')} disabled={!selected.length}>
                      Clear selection
                    </button>
                  </div>
                </div>
                <details className="bulk-disclosure" id="import-bulk">
                  <summary aria-label="Change selected rows">
                    <span className="import-bulk-full">Change selected rows</span>
                    <span className="import-bulk-short" aria-hidden="true">
                      Bulk edit
                    </span>
                  </summary>
                  <p className="small muted">
                    Selection covers all new file rows, including hidden rows and other pages.
                    Already saved rows stay excluded.
                  </p>
                  <div className="bulk-controls">
                    <label>
                      Category
                      <select
                        value={bulkCategory}
                        onChange={(e) => setBulkCategory(e.target.value)}
                      >
                        <ImportCategoryOptions state={state} kind="all" />
                      </select>
                    </label>
                    <button disabled={!bulkCategory || !selected.length} onClick={applyCategory}>
                      Apply category
                    </button>
                  </div>
                </details>
              </div>
              <nav className="import-range-nav" aria-label="Transaction navigation">
                <div className="import-range-copy">
                  <strong>
                    Rows {shown.length ? currentPage * 25 + 1 : 0} to{' '}
                    {Math.min((currentPage + 1) * 25, shown.length)} of {shown.length}
                    {shown.length !== draft.rows.length ? ' matching' : ''}
                  </strong>
                  <span>{draft.rows.length} total transactions</span>
                </div>
                <div className="import-page-controls">
                  <button disabled={!currentPage} onClick={() => movePage(currentPage - 1)}>
                    Previous
                  </button>
                  <label>
                    <span className="sr-only">Transaction page</span>
                    <select
                      value={currentPage}
                      onChange={(event) => movePage(Number(event.target.value))}
                    >
                      {Array.from({ length: pageCount }, (_, index) => (
                        <option value={index} key={index}>
                          Page {index + 1} of {pageCount}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    disabled={currentPage >= pageCount - 1}
                    onClick={() => movePage(currentPage + 1)}
                  >
                    Next
                  </button>
                </div>
              </nav>
              <p className="import-scroll-hint">Scroll the table for Amount and Category.</p>
              <div
                className="import-ledger-scroll"
                ref={tableRef}
                tabIndex={0}
                role="region"
                aria-label="Imported transactions"
              >
                <table>
                  <caption className="sr-only">
                    One row per transaction. Include selects new rows to save. Open a description to
                    edit details or resolve an issue.
                  </caption>
                  <colgroup>
                    <col className="import-col-include" />
                    <col className="import-col-date" />
                    <col />
                    <col className="import-col-kind" />
                    <col className="import-col-amount" />
                    <col className="import-col-category" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">Include</th>
                      <th scope="col" className="import-date">
                        Date
                      </th>
                      <th scope="col">Description</th>
                      <th scope="col">Type</th>
                      <th scope="col" className="number">
                        Amount
                      </th>
                      <th scope="col" className="import-category">
                        Category
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentRows.map((row) => (
                      <tr
                        key={row.id}
                        data-row-id={row.id}
                        className={`import-ledger-row${!row.include ? ' excluded' : ''}`}
                      >
                        <td>
                          <label className="import-include">
                            <span className="sr-only">Include {row.description}</span>
                            <input
                              type="checkbox"
                              checked={row.include && !row.duplicate}
                              disabled={row.duplicate}
                              onChange={(e) => editRow(row.id, { include: e.target.checked })}
                            />
                          </label>
                        </td>
                        <td className="import-date">{dateLabel(row.date)}</td>
                        <td>
                          <button
                            className="import-description"
                            onClick={() => setEditing(row.id)}
                            title={row.description}
                          >
                            {row.duplicate ? (
                              <span className="import-row-badge">Saved</span>
                            ) : needsAttention(row) ? (
                              <span className="import-row-flag" aria-label="Needs attention">
                                !
                              </span>
                            ) : null}
                            <span>{row.description}</span>
                          </button>
                        </td>
                        <td className="import-kind-cell">
                          <select
                            aria-label={`Type for ${row.description}`}
                            value={row.kind}
                            disabled={row.duplicate}
                            onChange={(event) => {
                              rememberRowFocus(row);
                              editRow(
                                row.id,
                                changeImportKind(state, row, event.target.value as TransactionKind),
                              );
                              setMessage(`Type changed for ${row.description}. Totals updated.`);
                            }}
                          >
                            <KindOptions />
                          </select>
                        </td>
                        <td
                          className="number"
                          title={kindLabels[row.kind]}
                          aria-label={`${kindLabels[row.kind]}: ${formatMoney(row.cents)}`}
                        >
                          {row.kind === 'expense'
                            ? '−'
                            : row.kind === 'income' || row.kind === 'refund'
                              ? '+'
                              : ''}
                          {formatMoney(row.cents)}
                        </td>
                        <td className="import-category">
                          {row.kind === 'transfer' ? (
                            <span className="small muted">No category</span>
                          ) : (
                            <select
                              aria-label={`Category for ${row.description}`}
                              value={row.category}
                              disabled={row.duplicate}
                              className={!row.category ? 'import-category-missing' : ''}
                              onChange={(e) => {
                                rememberRowFocus(row);
                                editRow(row.id, { category: e.target.value });
                                setMessage(`Category updated for ${row.description}.`);
                              }}
                            >
                              <ImportCategoryOptions
                                state={state}
                                kind={row.kind}
                                selected={row.category}
                              />
                            </select>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!shown.length && (
                  <div className="empty">
                    <h3>No matching transactions</h3>
                    <p>Change the filters or search to see more rows.</p>
                    <button
                      onClick={() => {
                        setFilter('all');
                        setSearch('');
                        setPage(0);
                      }}
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </div>
            </section>
            <div className="review-file-tools">
              <details className="review-file-details">
                <summary>File details</summary>
                <div className="review-file">
                  <div>
                    <Icon name="file" />
                    <span>
                      <strong>{draft.fileName}</strong>
                      <small>
                        {draft.account} · {draft.rows.length} rows · {dates[0]} to {dates.at(-1)}
                      </small>
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      setDraft(null);
                      setAccount('');
                      setAccountType('');
                      setFile(null);
                      setUnparsed([]);
                      setError('');
                    }}
                  >
                    Choose another file
                  </button>
                </div>
              </details>
              <button onClick={onCancel}>Back to transactions</button>
            </div>
            {draft.extractedText && (
              <details className="extracted-text import-extracted">
                <summary>View full extracted PDF text</summary>
                <pre>{draft.extractedText}</pre>
              </details>
            )}
            <ErrorText message={error} />
            <p className="small muted import-feedback" role="status">
              {message}
            </p>
            <div className="review-save-bar" ref={saveBarRef}>
              <span>
                <strong>{selected.length} selected</strong>
                <small>
                  {unparsed.length
                    ? 'Unread source rows prevent saving'
                    : flagged
                      ? `${flagged} rows need a specific decision`
                      : uncategorized
                        ? `${uncategorized} need a category`
                        : 'Ready to save'}
                  {months.length ? ` · ${months.map(monthLabel).join(', ')}` : ''}
                </small>
              </span>
              <button
                className="primary"
                disabled={busy || !selected.length}
                onClick={() => {
                  setAllowUncategorized(false);
                  setSavePreview(true);
                }}
              >
                Preview save
                <Icon name="arrow" />
              </button>
            </div>
          </>
        )}
      </fieldset>
      {edit && (
        <ImportRowDialog
          key={edit.id}
          row={edit}
          number={draft!.rows.indexOf(edit) + 1}
          state={state}
          busy={busy}
          onClose={closeEditor}
          onApply={(value) => {
            editRow(value.id, value);
            setMessage(value.include ? 'Transaction updated.' : 'Transaction excluded.');
            closeEditor();
          }}
        />
      )}
      {savePreview && draft && (
        <Dialog
          title="Save transactions"
          onClose={() => {
            if (!busy) setSavePreview(false);
          }}
          focusHeading
        >
          <p>
            {selected.length} selected transactions for {months.map(monthLabel).join(', ')}.
          </p>
          <dl className="import-save-totals">
            <dt>Income</dt>
            <dd>{formatMoney(sum('income'))}</dd>
            <dt>Net spending</dt>
            <dd>{formatMoney(sum('expense') - sum('refund'))}</dd>
            <dt>Transfers, excluded from totals</dt>
            <dd>{selected.filter((row) => row.kind === 'transfer').length}</dd>
          </dl>
          {flagged > 0 && (
            <p className="banner warning">
              {flagged} selected rows need a duplicate or transaction-type decision. Open the
              flagged rows to resolve them.
            </p>
          )}
          {unparsed.length > 0 && (
            <p className="banner error">
              The file has unread source rows. Nothing can be saved from this preview.
            </p>
          )}
          {uncategorized > 0 && (
            <label className="check-label">
              <input
                type="checkbox"
                checked={allowUncategorized}
                onChange={(e) => setAllowUncategorized(e.target.checked)}
                disabled={busy}
              />
              Keep {uncategorized} transactions without a category. They still count in totals.
            </label>
          )}
          <ErrorText message={error} />
          <div className="actions end">
            <button disabled={busy} data-initial-focus onClick={() => setSavePreview(false)}>
              Back to rows
            </button>
            <button
              className="primary"
              disabled={
                busy ||
                !selected.length ||
                !!flagged ||
                !!unparsed.length ||
                (!!uncategorized && !allowUncategorized)
              }
              onClick={() => void finish()}
            >
              {busy
                ? 'Saving…'
                : `Save ${selected.length} transaction${selected.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
