import { useState } from 'react';
import type {
  BudgetState,
  ImportDraftRow,
  ImportIssue,
  ImportSource,
  TransactionKind,
} from '../domain';
import {
  formatMoney,
  changeImportKind,
  parseMoney,
  resolveImportIssue,
  text,
  unresolvedImportIssues,
  validDate,
} from '../domain';
import { Dialog, ErrorText, kindLabels } from '../components/UI';
import { ImportCategoryOptions } from '../components/ImportCategoryOptions';

export function OriginalSource({ source, account }: { source: ImportSource; account?: string }) {
  return (
    <section className="import-original" aria-label="Original parsed values">
      <div className="import-source-heading">
        <h3>Original from file</h3>
        <span>
          {account}
          {source.sourceLine ? ` · Line ${source.sourceLine}` : ''}
        </span>
      </div>
      {source.rawText !== undefined ? (
        <pre>{source.rawText}</pre>
      ) : (
        <p className="small">
          {source.description}. The original line is unavailable. The original parsed values are
          shown below.
        </p>
      )}
      <dl>
        <div>
          <dt>Date</dt>
          <dd>{source.date}</dd>
        </div>
        <div>
          <dt>Amount</dt>
          <dd>{formatMoney(source.cents)}</dd>
        </div>
        <div>
          <dt>Parsed type</dt>
          <dd>{kindLabels[source.kind]}</dd>
        </div>
      </dl>
      <p className="small muted">
        These original values stay unchanged when you edit this transaction.
      </p>
    </section>
  );
}

export function ImportRowDialog({
  row,
  number,
  state,
  busy,
  onApply,
  onClose,
}: {
  row: ImportDraftRow;
  number: number;
  state: BudgetState;
  busy: boolean;
  onApply: (row: ImportDraftRow) => void;
  onClose: () => void;
}) {
  const [working, setWorking] = useState(row);
  const [amount, setAmount] = useState((row.cents / 100).toFixed(2));
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [closing, setClosing] = useState(false);
  const unresolved = unresolvedImportIssues(working);
  function edit(change: Partial<ImportDraftRow>) {
    setWorking((current) => ({ ...current, ...change }));
    setDirty(true);
    setClosing(false);
  }
  function values(): ImportDraftRow {
    const description = text(working.description, 'Description', 1000);
    const date = validDate(working.date);
    const cents = parseMoney(amount);
    const note = text(working.note ?? '', 'Transaction note', 2000, true);
    return { ...working, description, date, cents, note };
  }
  function apply(kind?: ImportIssue['kind']) {
    if (busy) return;
    try {
      const next = values();
      onApply(kind ? resolveImportIssue(next, kind) : next);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function exclude() {
    if (dirty) {
      setError('Update or discard your edits before excluding this row.');
      return;
    }
    onApply({
      ...row,
      include: false,
      issues: row.issues.map((issue) => ({ ...issue, resolution: undefined })),
    });
  }
  return (
    <Dialog
      title="Transaction details"
      focusHeading
      onClose={() => (dirty ? setClosing(true) : onClose())}
    >
      <p className="small muted">
        Row {number} · {row.account}
      </p>
      <OriginalSource source={row.original} account={row.account} />
      <fieldset className="busy-fields" disabled={busy}>
        {row.duplicate ? (
          <p className="banner">
            This source transaction is already saved. It will not be imported again.
          </p>
        ) : (
          working.issues.map((issue) => {
            const pending = unresolved.includes(issue);
            return (
              <section
                key={issue.kind}
                className={pending ? 'import-issue warning' : 'import-issue'}
                aria-label={issue.kind === 'duplicate' ? 'Possible duplicate' : 'Transaction type'}
              >
                <h3>
                  {issue.kind === 'duplicate'
                    ? pending
                      ? 'Possible duplicate'
                      : 'Kept as a separate transaction'
                    : pending
                      ? 'Choose the transaction type'
                      : `Type chosen: ${kindLabels[working.kind]}`}
                </h3>
                {pending ? (
                  <>
                    <p>{issue.reason}</p>
                    {issue.matches?.length ? (
                      <div className="import-matches">
                        <p className="small">Similar source rows (up to five):</p>
                        {issue.matches.map((match, index) => (
                          <div key={index} className="import-match">
                            <span className="small">
                              {match.saved
                                ? 'Saved transaction'
                                : `This file${match.sourceLine ? ` · Line ${match.sourceLine}` : ''}`}
                            </span>
                            <p>
                              {match.rawText ??
                                `${match.date} · ${match.description} · ${formatMoney(match.cents)} · ${kindLabels[match.kind]}`}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div className="actions">
                      <button type="button" onClick={() => apply(issue.kind)}>
                        {issue.kind === 'duplicate'
                          ? 'Keep as separate'
                          : `Use ${kindLabels[working.kind]}`}
                      </button>
                      <button type="button" onClick={exclude}>
                        Exclude row
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      edit({
                        issues: working.issues.map((value) =>
                          value.kind === issue.kind ? { ...value, resolution: undefined } : value,
                        ),
                      })
                    }
                  >
                    Change decision
                  </button>
                )}
              </section>
            );
          })
        )}
        {!row.duplicate && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              apply();
            }}
          >
            {working.kind !== 'transfer' && (
              <label>
                Category
                <select
                  value={working.category}
                  onChange={(e) => edit({ category: e.target.value })}
                >
                  <ImportCategoryOptions
                    state={state}
                    kind={working.kind}
                    selected={working.category}
                  />
                </select>
              </label>
            )}
            <label>
              Description
              <input
                required
                maxLength={1000}
                value={working.description}
                onChange={(e) => edit({ description: e.target.value })}
              />
            </label>
            <div className="import-editor-pair">
              <label>
                Date
                <input
                  type="date"
                  required
                  value={working.date}
                  onChange={(e) => edit({ date: e.target.value })}
                />
              </label>
              <label>
                Amount ($)
                <input
                  inputMode="decimal"
                  required
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setDirty(true);
                  }}
                />
              </label>
            </div>
            <fieldset className="import-kind">
              <legend>Type</legend>
              <div>
                {(Object.entries(kindLabels) as [TransactionKind, string][]).map(
                  ([kind, label]) => (
                    <label key={kind}>
                      <input
                        type="radio"
                        name="import-kind"
                        checked={working.kind === kind}
                        onChange={() => edit(changeImportKind(state, working, kind))}
                      />
                      {label}
                    </label>
                  ),
                )}
              </div>
            </fieldset>
            {working.kind === 'transfer' && (
              <p className="small muted">
                Transfers and card payments do not count as income or spending.
              </p>
            )}
            <details className="source-details">
              <summary>Note</summary>
              <label>
                Note (optional)
                <textarea
                  maxLength={2000}
                  rows={2}
                  value={working.note ?? ''}
                  onChange={(e) => edit({ note: e.target.value })}
                />
              </label>
            </details>
            <ErrorText message={error} />
            {closing && (
              <div className="banner warning">
                <p>Discard unsaved edits to this row?</p>
                <button type="button" onClick={() => setClosing(false)}>
                  Keep editing
                </button>
              </div>
            )}
            <div className="actions end">
              <button type="button" onClick={onClose}>
                {dirty ? 'Discard edits' : 'Cancel'}
              </button>
              <button type="submit">Update row</button>
            </div>
          </form>
        )}
      </fieldset>
    </Dialog>
  );
}
