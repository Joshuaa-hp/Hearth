import { useEffect, useMemo, useRef, useState } from 'react';
import type { BudgetState, Transaction } from '../domain';
import { formatMoney } from '../domain';
import {
  CategoryOptions,
  Empty,
  Icon,
  PageTitle,
  categoryName,
  dateLabel,
  kindLabels,
  monthLabel,
  savedDuplicateIds,
} from '../components/UI';
import type { SaveBudget } from '../components/UI';

export function Transactions({
  state,
  month,
  save,
  busy,
  initialFilter,
  onFilterChange,
  onAdd,
  onEdit,
  onImport,
  onDelete,
  onExport,
}: {
  state: BudgetState;
  month: string;
  save: SaveBudget;
  busy: boolean;
  initialFilter: string;
  onFilterChange: () => void;
  onAdd: () => void;
  onEdit: (t: Transaction) => void;
  onImport: () => void;
  onDelete: (ids: string[], all?: boolean) => void;
  onExport: (kind: 'pdf' | 'csv') => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(initialFilter);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(0);
  const actionMenuRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const menu = actionMenuRef.current;
      if (menu?.open && !menu.contains(event.target as Node)) menu.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      const menu = actionMenuRef.current;
      if (event.key === 'Escape' && menu?.open) {
        event.preventDefault();
        menu.open = false;
        menu.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  useEffect(() => {
    setSelected(new Set());
    setPage(0);
  }, [month]);
  useEffect(() => {
    if (initialFilter !== 'all') {
      setFilter(initialFilter);
      onFilterChange();
    }
  }, [initialFilter, onFilterChange]);
  const all = useMemo(
    () =>
      state.transactions
        .filter((t) => t.date.startsWith(month))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.transactions, month],
  );
  const duplicates = useMemo(() => savedDuplicateIds(state), [state.transactions]);
  const duplicateCount = all.filter((t) => duplicates.has(t.id)).length;
  const rows = useMemo(
    () =>
      all.filter(
        (t) =>
          (filter === 'all' ||
            (filter === 'uncategorized' && t.kind !== 'transfer' && !t.category) ||
            (filter === 'duplicates' && duplicates.has(t.id)) ||
            t.kind === filter) &&
          `${t.description} ${t.account} ${t.note || ''} ${categoryName(state, t.category)}`
            .toLowerCase()
            .includes(search.toLowerCase()),
      ),
    [all, filter, search, state.categories, duplicates],
  );
  const allIds = useMemo(() => new Set(all.map((t) => t.id)), [all]);
  const filteredIds = useMemo(() => new Set(rows.map((t) => t.id)), [rows]);
  const pageCount = Math.max(1, Math.ceil(rows.length / 50)),
    current = Math.min(page, pageCount - 1);
  const validSelected = new Set([...selected].filter((id) => allIds.has(id)));
  const hidden = [...validSelected].filter((id) => !filteredIds.has(id)).length;
  const net = rows.reduce(
    (sum, t) => sum + (t.kind === 'expense' ? t.cents : t.kind === 'refund' ? -t.cents : 0),
    0,
  );
  function toggle(id: string) {
    setSelected((value) => {
      const next = new Set(value);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  async function changeCategory(id: string, category: string) {
    const active = document.activeElement as HTMLElement | null;
    const rowPosition = rows
      .slice(current * 50, current * 50 + 50)
      .findIndex((row) => row.id === id);
    const next = structuredClone(state),
      transaction = next.transactions.find((t) => t.id === id);
    if (!transaction) return;
    transaction.category = category;
    const ok = await save(next, 'Category saved.');
    if (active?.tagName === 'SELECT')
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body && document.activeElement !== active) return;
        if (active.isConnected) {
          active.focus({ preventScroll: true });
          return;
        }
        if (!ok) return;
        const controls = document.querySelectorAll<HTMLSelectElement>('.ledger-category select');
        if (controls.length)
          controls[Math.min(Math.max(rowPosition, 0), controls.length - 1)].focus({
            preventScroll: true,
          });
        else
          document.querySelector<HTMLElement>('#main-content h1')?.focus({ preventScroll: true });
      });
  }
  return (
    <>
      <PageTitle
        title="Transactions"
        subtitle={monthLabel(month)}
        action={
          <>
            <button onClick={onImport}>
              <Icon name="import" />
              Import file
            </button>
            <button className="primary" onClick={onAdd}>
              <Icon name="plus" />
              Add transaction
            </button>
          </>
        }
      />
      {duplicateCount > 0 && (
        <div className="banner warning">
          <p>
            <strong>{duplicateCount} saved rows may include extra imported copies.</strong> Check
            dates, categories, and notes before you delete any copy.
          </p>
          <button
            onClick={() => {
              setFilter('duplicates');
              setPage(0);
            }}
          >
            Review saved copies
          </button>
        </div>
      )}
      <section className="panel transaction-panel">
        <div className="transaction-tools">
          <label className="search-label">
            <span className="sr-only">Search transactions</span>
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Search transactions"
            />
          </label>
          <label className="filter-label">
            <span className="sr-only">Filter transactions</span>
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
              aria-label="Filter transactions"
            >
              <option value="all">All transactions</option>
              <option value="uncategorized">Needs a category</option>
              <option value="duplicates">Saved duplicate copies</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
              <option value="refund">Refunds</option>
              <option value="transfer">Transfers / payments</option>
            </select>
          </label>
          <details
            ref={actionMenuRef}
            className="action-menu"
            onClick={(event) => {
              if ((event.target as HTMLElement).closest('button')) event.currentTarget.open = false;
            }}
          >
            <summary>More actions</summary>
            <div>
              <button onClick={() => setSelecting((value) => !value)}>
                {selecting ? 'Finish selection' : 'Select transactions'}
              </button>
              <button disabled={busy} onClick={() => onExport('pdf')}>
                Monthly PDF report
              </button>
              <button disabled={busy} onClick={() => onExport('csv')}>
                Export month CSV
              </button>
              <button
                className="danger-text"
                disabled={!all.length || busy}
                onClick={() =>
                  onDelete(
                    all.map((t) => t.id),
                    true,
                  )
                }
              >
                Clear this month
              </button>
            </div>
          </details>
        </div>
        {selecting && (
          <div className="selection-bar">
            <div>
              <strong>
                {validSelected.size} selected{hidden ? `, including ${hidden} hidden` : ''}
              </strong>
              <span>Selection covers this month only.</span>
            </div>
            <div className="actions">
              <button
                onClick={() =>
                  setSelected((value) => new Set([...value, ...rows.map((t) => t.id)]))
                }
              >
                Select all filtered ({rows.length})
              </button>
              <button onClick={() => setSelected(new Set())}>Clear</button>
              <button
                className="danger-solid"
                disabled={!validSelected.size || busy}
                onClick={() => onDelete([...validSelected])}
              >
                Delete selected
              </button>
            </div>
          </div>
        )}
        <div className="list-summary">
          <span>
            {rows.length} transaction{rows.length === 1 ? '' : 's'}
          </span>
          <span>{formatMoney(net)} net spending</span>
        </div>
        {!rows.length ? (
          <Empty
            title={all.length ? 'No matching transactions' : 'No transactions yet'}
            action={
              all.length ? (
                <button
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                  }}
                >
                  Clear filters
                </button>
              ) : (
                <button onClick={onImport}>Import a file</button>
              )
            }
          >
            {all.length
              ? 'Try another search or filter.'
              : 'Add a transaction or import a local file.'}
          </Empty>
        ) : (
          <div className="ledger" role="list" aria-label="Saved transactions">
            {rows.slice(current * 50, current * 50 + 50).map((t) => (
              <article
                className={`ledger-row ${validSelected.has(t.id) ? 'selected' : ''} ${selecting ? 'selectable' : ''}`}
                role="listitem"
                key={t.id}
              >
                {selecting && (
                  <label className="row-select">
                    <input
                      type="checkbox"
                      checked={validSelected.has(t.id)}
                      onChange={() => toggle(t.id)}
                    />
                    <span className="sr-only">
                      Select {t.description} on {t.date}
                    </span>
                  </label>
                )}
                <div className="ledger-main">
                  <button className="description-button" onClick={() => onEdit(t)}>
                    {t.description}
                  </button>
                  <span>
                    {dateLabel(t.date)} · {t.account} · {kindLabels[t.kind]}
                  </span>
                  {t.note && <span className="ledger-note">{t.note}</span>}
                </div>
                <div className="ledger-category">
                  {t.kind === 'transfer' ? (
                    <span className="muted small">Excluded from budget</span>
                  ) : (
                    <label>
                      <span className="sr-only">Category for {t.description}</span>
                      <select
                        value={t.category}
                        disabled={busy}
                        onChange={(e) => void changeCategory(t.id, e.target.value)}
                        aria-label={`Category for ${t.description}`}
                      >
                        <CategoryOptions state={state} kind={t.kind} selected={t.category} />
                      </select>
                    </label>
                  )}
                </div>
                <div
                  className={`ledger-amount ${t.kind === 'income' || t.kind === 'refund' ? 'positive' : ''}`}
                >
                  <strong>
                    {t.kind === 'refund' ? '−' : ''}
                    {formatMoney(t.cents)}
                  </strong>
                  <button className="text-button" onClick={() => onEdit(t)}>
                    Edit
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
        {pageCount > 1 && (
          <div className="pagination">
            <button disabled={!current} onClick={() => setPage(current - 1)}>
              Previous
            </button>
            <span>
              Page {current + 1} of {pageCount}
            </span>
            <button disabled={current >= pageCount - 1} onClick={() => setPage(current + 1)}>
              Next
            </button>
          </div>
        )}
      </section>
    </>
  );
}
