import { useEffect, useRef, useState } from 'react';
import type { BudgetState, ImportDraft, ImportDraftRow, TransactionKind } from '../domain';
import { commitImport, formatMoney, localToday, parseMoney, prepareImport } from '../domain';
import { parseStatement } from '../import';
import type { AccountType } from '../import';
import {
  CategoryOptions,
  ErrorText,
  Icon,
  KindOptions,
  PageTitle,
  categoryName,
  monthLabel,
  orderedCategories,
} from '../components/UI';
import type { SaveBudget } from '../components/UI';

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
  const [accountType, setAccountType] = useState<AccountType | ''>(''),
    [statementEnd, setStatementEnd] = useState(localToday());
  const [file, setFile] = useState<File | null>(null),
    [draft, setDraft] = useState<ImportDraft | null>(null);
  const [reading, setReading] = useState(false),
    [error, setError] = useState(''),
    [unparsed, setUnparsed] = useState<string[]>([]);
  const [filter, setFilter] = useState('all'),
    [page, setPage] = useState(0),
    [confirmed, setConfirmed] = useState(false);
  const [bulkCategory, setBulkCategory] = useState(''),
    [bulkMessage, setBulkMessage] = useState('');
  const [amountText, setAmountText] = useState<Record<string, string>>({});
  const [invalid, setInvalid] = useState<Record<string, string>>({});
  const abortRef = useRef<AbortController | null>(null),
    savingRef = useRef(false);
  const importAttemptTime = useRef<string | null>(null);
  const hasDraft = !!draft;
  useEffect(() => {
    if (hasDraft) document.getElementById('import-heading')?.focus();
  }, [hasDraft]);
  useEffect(() => {
    onDirty(!!draft || reading);
  }, [draft, reading, onDirty]);
  useEffect(() => () => abortRef.current?.abort(), []);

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
      setAmountText(
        Object.fromEntries(value.rows.map((row) => [row.id, (row.cents / 100).toFixed(2)])),
      );
      setPage(0);
      setFilter('all');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message);
    } finally {
      if (abortRef.current === controller) {
        setReading(false);
        abortRef.current = null;
      }
    }
  }
  function editRow(id: string, change: Partial<ImportDraftRow>, changesSource = false) {
    setDraft((current) =>
      current
        ? {
            ...current,
            rows: current.rows.map((row) =>
              row.id === id
                ? { ...row, ...change, ...(changesSource ? { reviewed: false } : {}) }
                : row,
            ),
          }
        : null,
    );
    setConfirmed(false);
  }
  function selectMode(mode: 'new' | 'all' | 'none') {
    setDraft((current) =>
      current
        ? {
            ...current,
            rows: current.rows.map((row) => ({
              ...row,
              include: mode === 'all' || (mode === 'new' && !row.duplicate),
            })),
          }
        : null,
    );
    setConfirmed(false);
  }
  function applyCategory() {
    const target = state.categories.find((c) => c.id === bulkCategory);
    if (!target || !draft) return;
    const affected = draft.rows.filter(
      (row) =>
        row.include &&
        row.kind !== 'transfer' &&
        (row.kind === 'income' ? 'income' : 'expense') === target.kind,
    );
    const ids = new Set(affected.map((row) => row.id));
    setDraft({
      ...draft,
      rows: draft.rows.map((row) => (ids.has(row.id) ? { ...row, category: target.id } : row)),
    });
    setConfirmed(false);
    setBulkMessage(
      `Changed ${affected.length} selected ${target.kind} rows to ${categoryName(state, target.id)}. Other types were kept.`,
    );
  }
  function amountBlur(row: ImportDraftRow) {
    try {
      const cents = parseMoney(amountText[row.id]);
      editRow(row.id, { cents }, cents !== row.cents);
      setInvalid((current) => {
        const next = { ...current };
        delete next[row.id];
        return next;
      });
    } catch (e) {
      setInvalid((current) => ({ ...current, [row.id]: (e as Error).message }));
      setConfirmed(false);
    }
  }
  async function finish() {
    if (!draft || busy || savingRef.current) return;
    setError('');
    savingRef.current = true;
    try {
      if (!confirmed) throw new Error('Confirm the review before saving.');
      if (unparsed.length)
        throw new Error(
          'This file has unread rows. Use a CSV file or add those transactions manually instead.',
        );
      const nextDraft = {
        ...draft,
        rows: draft.rows.map((row) =>
          row.include ? { ...row, cents: parseMoney(amountText[row.id]) } : row,
        ),
      };
      const selected = nextDraft.rows.filter((row) => row.include);
      if (!selected.length) throw new Error('Select at least one transaction.');
      const months = [...new Set(selected.map((row) => row.date.slice(0, 7)))].sort();
      importAttemptTime.current ??= new Date().toISOString();
      const result = commitImport(state, nextDraft, importAttemptTime.current);
      if (!result.added) {
        setError(
          `No new transactions to save. ${result.skipped} rows were excluded or already saved.`,
        );
        return;
      }
      if (
        await save(
          result.state,
          `Saved ${result.added} transactions. ${result.skipped} rows were excluded or already saved.${months.length > 1 ? ` Months: ${months.join(', ')}.` : ''}`,
        )
      ) {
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

  const selected = draft?.rows.filter((row) => row.include) || [];
  const flagged = selected.filter((row) => row.reviewReason && !row.reviewed).length;
  const invalidSelected = selected.filter((row) => invalid[row.id]).length;
  const uncategorized = selected.filter((row) => !row.category && row.kind !== 'transfer').length;
  const months = [...new Set(selected.map((row) => row.date.slice(0, 7)))].sort();
  const shown =
    draft?.rows.filter(
      (row) =>
        filter === 'all' ||
        (filter === 'selected' && row.include) ||
        (filter === 'attention' &&
          ((!row.category && row.kind !== 'transfer') || (row.reviewReason && !row.reviewed))),
    ) || [];
  const pageCount = Math.max(1, Math.ceil(shown.length / 25)),
    currentPage = Math.min(page, pageCount - 1);
  const sum = (kind: TransactionKind) =>
    selected.reduce((n, row) => n + (row.kind === kind ? row.cents : 0), 0);
  return (
    <>
      <fieldset className={`busy-fields${draft ? ' import-review' : ''}`} disabled={busy}>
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
                Transactions save only after review.
              </p>
            </details>
            <ErrorText message={error} />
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
            <div className="review-file-tools">
              <details className="review-file-details">
                <summary>File details</summary>
                <div className="review-file">
                  <div>
                    <Icon name="file" />
                    <span>
                      <strong>{draft.fileName}</strong>
                      <small>
                        {draft.account} · {draft.rows.length} rows ·{' '}
                        {draft.rows.map((r) => r.date).sort()[0]} to{' '}
                        {draft.rows
                          .map((r) => r.date)
                          .sort()
                          .at(-1)}
                      </small>
                    </span>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setDraft(null);
                      setAccount('');
                      setAccountType('');
                      setFile(null);
                      setConfirmed(false);
                      setInvalid({});
                    }}
                  >
                    Choose another file
                  </button>
                </div>
              </details>
              <button disabled={busy} onClick={onCancel}>
                Back to transactions
              </button>
            </div>
            {draft.warnings.length > 0 && (
              <details className="banner warning review-warnings" open>
                <summary>
                  {draft.warnings.length} import notice{draft.warnings.length === 1 ? '' : 's'}
                </summary>
                <ul>
                  {draft.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              </details>
            )}
            {unparsed.length > 0 && (
              <div className="banner error">
                <div>
                  <strong>{unparsed.length} source rows could not be read.</strong>
                  <p>
                    This preview cannot be saved. Use a CSV download or add the transactions
                    manually.
                  </p>
                  <details>
                    <summary>Show unread rows</summary>
                    <pre>{unparsed.join('\n')}</pre>
                  </details>
                </div>
              </div>
            )}
            <section className="panel review-panel">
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
              <div className="review-toolbar">
                <label>
                  <span className="sr-only">Review filter</span>
                  <select
                    value={filter}
                    aria-label="Review filter"
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setPage(0);
                    }}
                  >
                    <option value="all">All rows</option>
                    <option value="attention">Needs attention</option>
                    <option value="selected">Selected rows</option>
                  </select>
                </label>
                <button aria-describedby="review-selection-scope" onClick={() => selectMode('all')}>
                  Select all
                </button>
                <span id="review-selection-scope" className="small muted">
                  All file rows, including hidden rows.
                </span>
              </div>
              <details className="bulk-disclosure">
                <summary>Change selected rows</summary>
                <div className="review-selection-actions">
                  <div className="actions">
                    <button onClick={() => selectMode('new')}>Select new</button>
                    <button onClick={() => selectMode('none')}>Clear selection</button>
                  </div>
                  <p className="small muted">
                    Selection covers all file rows, including hidden rows.
                  </p>
                </div>
                <div className="bulk-controls">
                  <label>
                    Category
                    <select value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)}>
                      <option value="">Choose a category</option>
                      {orderedCategories(state)
                        .filter((c) => !c.archived)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {categoryName(state, c.id)} ({c.kind})
                          </option>
                        ))}
                    </select>
                  </label>
                  <button disabled={!bulkCategory || !selected.length} onClick={applyCategory}>
                    Apply category
                  </button>
                  <button
                    disabled={!flagged}
                    onClick={() => {
                      setDraft({
                        ...draft,
                        rows: draft.rows.map((row) =>
                          row.include && row.reviewReason ? { ...row, reviewed: true } : row,
                        ),
                      });
                      setConfirmed(false);
                      setBulkMessage(`Marked ${flagged} selected flagged rows as reviewed.`);
                    }}
                  >
                    Mark selected flags reviewed ({flagged})
                  </button>
                </div>
                {bulkMessage && (
                  <p className="small" role="status">
                    {bulkMessage}
                  </p>
                )}
              </details>
              <div className="review-list">
                {!shown.length && <p className="empty">No rows match this filter.</p>}
                {shown.slice(currentPage * 25, currentPage * 25 + 25).map((row) => (
                  <article className={`review-row ${!row.include ? 'excluded' : ''}`} key={row.id}>
                    <div className="review-row-heading">
                      <label className="check-label">
                        <input
                          type="checkbox"
                          checked={row.include}
                          onChange={(e) => editRow(row.id, { include: e.target.checked })}
                        />
                        <span>Save row {draft.rows.findIndex((r) => r.id === row.id) + 1}</span>
                      </label>
                      <span
                        className={`pill ${row.reviewReason && !row.reviewed ? 'caution' : ''}`}
                      >
                        {row.duplicate
                          ? 'Already saved'
                          : row.reviewReason && !row.reviewed
                            ? 'Check this row'
                            : !row.category && row.kind !== 'transfer'
                              ? 'Needs a category'
                              : 'Ready'}
                      </span>
                    </div>
                    <div className="review-fields">
                      <label className="review-description">
                        Description
                        <input
                          value={row.description}
                          maxLength={1000}
                          onChange={(e) => editRow(row.id, { description: e.target.value }, true)}
                        />
                      </label>
                      <label>
                        Amount ($)
                        <input
                          inputMode="decimal"
                          value={amountText[row.id]}
                          aria-invalid={!!invalid[row.id]}
                          onChange={(e) => {
                            setAmountText((value) => ({ ...value, [row.id]: e.target.value }));
                            setConfirmed(false);
                          }}
                          onBlur={() => amountBlur(row)}
                        />
                      </label>
                      <label>
                        Date
                        <input
                          type="date"
                          value={row.date}
                          onChange={(e) => editRow(row.id, { date: e.target.value }, true)}
                        />
                      </label>
                      <label>
                        Type
                        <select
                          value={row.kind}
                          onChange={(e) =>
                            editRow(
                              row.id,
                              { kind: e.target.value as TransactionKind, category: '' },
                              true,
                            )
                          }
                        >
                          <KindOptions />
                        </select>
                      </label>
                      {row.kind !== 'transfer' ? (
                        <label className="review-category">
                          Category
                          <select
                            value={row.category}
                            onChange={(e) => editRow(row.id, { category: e.target.value })}
                          >
                            <CategoryOptions
                              state={state}
                              kind={row.kind}
                              selected={row.category}
                            />
                          </select>
                        </label>
                      ) : (
                        <div className="transfer-label">Excluded from budget totals</div>
                      )}
                    </div>
                    {invalid[row.id] && <ErrorText message={invalid[row.id]} />}
                    {row.reviewReason && (
                      <div className="review-reason">
                        <p>{row.reviewReason}</p>
                        <label className="check-label">
                          <input
                            type="checkbox"
                            checked={row.reviewed}
                            onChange={(e) => editRow(row.id, { reviewed: e.target.checked })}
                          />
                          I reviewed this row
                        </label>
                      </div>
                    )}
                    <details className="source-details">
                      <summary>Details</summary>
                      <p className="small">
                        Account: {row.account} · Source line: {row.sourceLine || 'Unknown'}
                      </p>
                      <label>
                        Note
                        <input
                          value={row.note || ''}
                          maxLength={2000}
                          onChange={(e) => editRow(row.id, { note: e.target.value })}
                        />
                      </label>
                    </details>
                  </article>
                ))}
              </div>
              {pageCount > 1 && (
                <div className="pagination">
                  <button disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>
                    Previous
                  </button>
                  <span>
                    Page {currentPage + 1} of {pageCount}
                  </span>
                  <button
                    disabled={currentPage >= pageCount - 1}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
            </section>
            {draft.extractedText && (
              <details className="panel extracted-text">
                <summary>View extracted PDF text</summary>
                <pre>{draft.extractedText}</pre>
              </details>
            )}
            <section className="panel review-confirm">
              <h2>Ready to save?</h2>
              <p>
                Selected rows will save to{' '}
                {months.length ? months.map(monthLabel).join(', ') : 'their own months'}.
              </p>
              {uncategorized > 0 && (
                <p className="small caution-text">
                  {uncategorized} selected row{uncategorized === 1 ? ' has' : 's have'} no category.
                  They will still count in totals.
                </p>
              )}
              {flagged > 0 && (
                <p className="small caution-text">
                  Review {flagged} selected flagged row{flagged === 1 ? '' : 's'} before saving.
                </p>
              )}
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={!!flagged || !!unparsed.length || !!invalidSelected}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                I checked the selected rows, totals, and affected months.
              </label>
              <ErrorText message={error} />
            </section>
            <div className="review-save-bar">
              <span>
                <strong>{selected.length} selected</strong>
                <small>
                  {flagged
                    ? `${flagged} flags need review`
                    : 'Only selected new rows will be added'}
                </small>
              </span>
              <button
                className="primary"
                disabled={
                  busy ||
                  !confirmed ||
                  !selected.length ||
                  !!flagged ||
                  !!unparsed.length ||
                  !!invalidSelected
                }
                onClick={() => void finish()}
              >
                {busy
                  ? 'Saving…'
                  : `Save ${selected.length} transaction${selected.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </>
        )}
      </fieldset>
    </>
  );
}
