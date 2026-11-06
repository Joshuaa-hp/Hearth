import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  categoryActual,
  createEmptyState,
  formatMoney,
  getPlan,
  localToday,
  parseMoney,
  previousMonth,
  summarizeMonth,
  validMonth,
  validateState,
  ValidationError,
} from './domain';
import type { BudgetSnapshot, BudgetState, Transaction, TransactionKind } from './domain';
import { createRepository } from './storage/repository';
import { buildMonthCsv, buildMonthPdf, cleanupNativeExports, downloadBlob } from './export';
import {
  CategoryOptions,
  Dialog,
  Empty,
  ErrorText,
  Icon,
  KindOptions,
  PageTitle,
  categoryName,
  dateLabel,
  kindLabels,
  monthLabel,
  uid,
} from './components/UI';
import type { SaveBudget } from './components/UI';
import { Transactions } from './features/Transactions';
import { PlanView } from './features/Plan';
import { BackupDialog, Settings, RestoreDialog } from './features/Settings';
import { ImportView } from './features/Import';
import { storageDisclosure } from './components/StorageNotice';
import { exitNativeApp, registerNativeBackEvents } from './platform/native-back';
import { createUnsavedRecovery } from './storage/backup';
import type { UnsavedRecovery } from './storage/backup';
import { RecoveryContext, RecoveryNotice } from './components/Recovery';

type Page = 'month' | 'transactions' | 'plan' | 'settings' | 'import';
const repository = createRepository();
const navItems: { id: Page; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'transactions', label: 'Transactions' },
  { id: 'plan', label: 'Plan' },
  { id: 'settings', label: 'Settings' },
];
type ConfirmAction = {
  title: string;
  text: string;
  label: string;
  danger?: boolean;
  action: () => Promise<void> | void;
};

function initialMonth() {
  try {
    const value = localStorage.getItem('hearth-v2-month');
    if (value) return validMonth(value);
  } catch {
    /* Optional preference. */
  }
  return previousMonth();
}

export default function App() {
  const [snapshot, setSnapshot] = useState<BudgetSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [page, setPage] = useState<Page>('month');
  const [month, setMonth] = useState(initialMonth);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [recovery, setRecovery] = useState<UnsavedRecovery | null>(null);
  const recoveryRef = useRef<UnsavedRecovery | null>(null);
  const [recoveryExportOpen, setRecoveryExportOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<ConfirmAction | null>(null);
  const [initialFilter, setInitialFilter] = useState('all');
  const [unsaved, setUnsavedState] = useState(false);
  const unsavedRef = useRef(false);
  const setUnsaved = useCallback((value: boolean) => {
    unsavedRef.current = value;
    setUnsavedState(value);
  }, []);
  const [externalChange, setExternalChange] = useState(false);
  const cleanupStarted = useRef(false);
  const state = snapshot?.state;
  const storage = storageDisclosure();
  const hasBudget = !!state;
  useEffect(() => {
    if (hasBudget) document.querySelector<HTMLElement>('#main-content h1')?.focus();
  }, [page, hasBudget]);

  function announce(text: string, error = false) {
    setNotice({ text, error });
  }
  function retainRecovery(value: UnsavedRecovery | null) {
    recoveryRef.current = value;
    setRecovery(value);
    if (!value) setRecoveryExportOpen(false);
  }
  function setActiveMonth(value: string) {
    setMonth(validMonth(value));
    try {
      localStorage.setItem('hearth-v2-month', value);
    } catch {
      /* Optional preference. */
    }
  }
  function pickMonth(value: string) {
    try {
      validMonth(value);
    } catch {
      return;
    }
    if (value === month) return;
    const replacesPlan = page === 'plan';
    const change = () => {
      setActiveMonth(value);
      if (replacesPlan) setUnsaved(false);
    };
    if (replacesPlan && unsavedRef.current)
      setConfirmation({
        title: 'Leave unsaved changes?',
        text: 'Your plan changes for this month have not been saved.',
        label: 'Change month',
        action: change,
      });
    else change();
  }
  function go(next: Page) {
    if (next === page) {
      window.scrollTo({ top: 0 });
      return;
    }
    const change = () => {
      setPage(next);
      setUnsaved(false);
      setNotice(null);
      window.scrollTo({ top: 0 });
    };
    if (unsavedRef.current && next !== page)
      setConfirmation({
        title: 'Leave unsaved changes?',
        text: 'Your changes on this screen have not been saved.',
        label: 'Leave this screen',
        action: change,
      });
    else change();
  }
  async function reload() {
    try {
      setSnapshot(await repository.load());
      setExternalChange(false);
      setLoadError('');
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void reload();
    const cleanupError = () =>
      announce(
        'A temporary export could not be removed. Close and reopen Hearth before making another export.',
        true,
      );
    if (!cleanupStarted.current) {
      cleanupStarted.current = true;
      void cleanupNativeExports().catch(cleanupError);
    }
    window.addEventListener('hearth:export-cleanup-error', cleanupError);
    const unsubscribe = repository.subscribe(() => setExternalChange(true));
    return () => {
      unsubscribe();
      window.removeEventListener('hearth:export-cleanup-error', cleanupError);
    };
  }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (unsavedRef.current || recoveryRef.current || busyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  useEffect(() => {
    let disposed = false;
    let remove: (() => Promise<void>) | undefined;
    void registerNativeBackEvents()
      .then((cleanup) => {
        if (disposed) void cleanup().catch(() => {});
        else remove = cleanup;
      })
      .catch(() =>
        announce(
          'The device Back control could not start. Use the screen controls and reopen Hearth.',
          true,
        ),
      );
    return () => {
      disposed = true;
      if (remove) void remove().catch(() => {});
    };
  }, []);
  useEffect(() => {
    const onBack = () => {
      const dialog = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
      if (dialog) {
        dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
        return;
      }
      if (busyRef.current) return;
      if (page === 'import') {
        go('transactions');
        return;
      }
      if (page !== 'month') {
        go('month');
        return;
      }
      const exit = async () => {
        try {
          await exitNativeApp();
        } catch {
          announce('Hearth could not close. Use your device controls.', true);
        }
      };
      if (unsavedRef.current || recoveryRef.current)
        setConfirmation({
          title: 'Exit Hearth?',
          text: recoveryRef.current
            ? 'The failed-save recovery copy is only in memory. Export it before you exit if you need these changes.'
            : 'Your changes on this screen have not been saved.',
          label: 'Exit Hearth',
          action: exit,
        });
      else void exit();
    };
    window.addEventListener('hearth:native-back', onBack);
    return () => window.removeEventListener('hearth:native-back', onBack);
  }, [page, unsaved]);

  const save: SaveBudget = async (next, message = 'Saved on this device.') => {
    if (busyRef.current) return false;
    const pending = recoveryRef.current;
    if (pending) {
      let same = false;
      try {
        same = JSON.stringify(validateState(next)) === JSON.stringify(pending.state);
      } catch (error) {
        announce((error as Error).message, true);
        return false;
      }
      if (!same) {
        announce(
          'A failed save is waiting. Retry it, export it, or discard its recovery copy before saving different changes.',
          true,
        );
        return false;
      }
      if (pending.baseRevision !== (snapshot?.revision ?? null)) {
        announce(
          'The saved budget changed after this recovery copy was captured. Export and review it before replacing saved data.',
          true,
        );
        return false;
      }
    }
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await repository.save(next, snapshot?.revision ?? null);
      setSnapshot(result);
      retainRecovery(null);
      setExternalChange(false);
      announce(message);
      return true;
    } catch (e) {
      const error = e as Error;
      if (!(error instanceof ValidationError) && !recoveryRef.current) {
        try {
          retainRecovery(createUnsavedRecovery(next, snapshot?.revision ?? null));
        } catch {
          /* Invalid data cannot become a recovery file. Keep any prior valid candidate. */
        }
      }
      announce(
        error.name === 'ConflictError'
          ? 'Another tab saved a newer budget. Reload saved data before you try again. Your changes have not been saved.'
          : `${error.message} Your changes have not been saved.`,
        true,
      );
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  async function exportMonth(kind: 'pdf' | 'csv') {
    if (!state || busyRef.current) return;
    setBusy(true);
    busyRef.current = true;
    try {
      const blob =
        kind === 'pdf'
          ? await buildMonthPdf(state, month)
          : new Blob([buildMonthCsv(state, month)], { type: 'text/csv;charset=utf-8' });
      await downloadBlob(blob, `hearth-${month}.${kind}`);
      announce(
        `Monthly ${kind.toUpperCase()} is ready. It uses saved data for ${monthLabel(month)}.`,
      );
    } catch (e) {
      if ((e as Error).name !== 'AbortError') announce((e as Error).message, true);
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }

  async function saveTransaction(transaction: Transaction) {
    if (!state) return false;
    const next = structuredClone(state),
      index = next.transactions.findIndex((t) => t.id === transaction.id);
    if (index < 0) next.transactions.push(transaction);
    else next.transactions[index] = transaction;
    const ok = await save(next, 'Transaction saved.');
    if (ok) {
      setEditing(null);
      if (!transaction.date.startsWith(month)) setActiveMonth(transaction.date.slice(0, 7));
    }
    return ok;
  }

  function deleteTransactions(ids: string[], all = false) {
    if (!state || !ids.length) return;
    setConfirmation({
      title: all
        ? 'Clear this month?'
        : `Delete ${ids.length} transaction${ids.length === 1 ? '' : 's'}?`,
      text: `${ids.length} transaction${ids.length === 1 ? '' : 's'} will be removed from ${monthLabel(month)}.${all ? ' This includes rows hidden by search and filters.' : ''} Your plan and categories will stay. A prior save is kept in local recovery history when available.`,
      label: `Delete ${ids.length} transaction${ids.length === 1 ? '' : 's'}`,
      danger: true,
      action: async () => {
        const selected = new Set(ids),
          next = structuredClone(state);
        next.transactions = next.transactions.filter(
          (t) => !selected.has(t.id) || !t.date.startsWith(month),
        );
        if (await save(next, `Deleted ${ids.length} transactions from ${monthLabel(month)}.`))
          setEditing(null);
      },
    });
  }

  if (loading)
    return (
      <div className="app-loading">
        <img src="./icons/hearth.svg" alt="" />
        <p>Opening Hearth…</p>
      </div>
    );
  if (loadError)
    return (
      <main className="welcome">
        <div className="welcome-card">
          <h1>Unable to open your budget</h1>
          <p>{loadError}</p>
          <button
            className="primary"
            onClick={() => {
              setLoading(true);
              void reload();
            }}
          >
            Try again
          </button>
          <p className="muted">Your saved data has not been replaced.</p>
        </div>
      </main>
    );

  return (
    <RecoveryContext.Provider
      value={{
        candidate: recovery,
        busy,
        canRetry: !!recovery && recovery.baseRevision === (snapshot?.revision ?? null),
        onExport: () => setRecoveryExportOpen(true),
        onDiscard: () => {
          retainRecovery(null);
          announce(
            'Recovery copy discarded. The saved budget and current edit fields are unchanged.',
          );
        },
      }}
    >
      {!state ? (
        <main className="welcome">
          <div className="welcome-brand">
            <img src="./icons/hearth.svg" alt="" />
            <span>hearth</span>
          </div>
          <section className="welcome-card">
            <RecoveryNotice />
            {notice && (
              <div
                className={`notice ${notice.error ? 'error' : ''}`}
                role={notice.error ? 'alert' : 'status'}
              >
                {notice.text}
              </div>
            )}
            <span className="eyebrow">A little clarity. Every month.</span>
            <h1>
              A calmer place
              <br />
              for your budget.
            </h1>
            <p>Bring in your transactions. Make a plan. Keep your data with you.</p>
            <div className="privacy-note">
              <Icon name="shield" />
              <p>{storage.summary} No bank connection, AI, or automatic sync.</p>
            </div>
            <div className="welcome-actions">
              <button
                className="primary"
                disabled={busy}
                onClick={() => void save(createEmptyState(), 'Your empty budget is ready.')}
              >
                Start my budget <Icon name="arrow" />
              </button>
              <button onClick={() => setRestoring(true)}>Restore a backup</button>
            </div>
            <p className="small muted">{storage.loss} Keep a separate backup.</p>
          </section>
          <p className="welcome-foot">Your money. Your pace.</p>
        </main>
      ) : (
        <div className="app-shell">
          <a className="skip-link" href="#main-content">
            Skip to content
          </a>
          <aside className="sidebar">
            <a
              className="brand"
              href="#month"
              onClick={(e) => {
                e.preventDefault();
                go('month');
              }}
              aria-label="Hearth home"
            >
              <img src="./icons/hearth.svg" alt="" />
              <span>hearth</span>
            </a>
            <nav aria-label="Main navigation">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  className={
                    page === item.id || (page === 'import' && item.id === 'transactions')
                      ? 'nav-item active'
                      : 'nav-item'
                  }
                  aria-current={page === item.id ? 'page' : undefined}
                  onClick={() => go(item.id)}
                >
                  <Icon name={item.id} />
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="sidebar-foot">
              <Icon name="shield" />
              <span>Stored on this device</span>
              <p className="sidebar-phrase">
                A little time here.
                <br />
                More time together.
              </p>
              <button onClick={() => go('settings')}>Backup & data</button>
            </div>
          </aside>
          <div className="workspace">
            <header className="topbar">
              <span className="mobile-brand">hearth</span>
              <span className="desktop-context">Your household budget</span>
              <label className="month-picker">
                <span>Budget month</span>
                <input
                  aria-label="Budget month"
                  type="month"
                  value={month}
                  onChange={(e) => pickMonth(e.target.value)}
                />
              </label>
            </header>
            <main id="main-content" tabIndex={-1}>
              <RecoveryNotice />
              {externalChange && (
                <div className="banner warning">
                  <p>A newer save may be available in another tab.</p>
                  <button
                    onClick={() =>
                      setConfirmation({
                        title: 'Reload saved data?',
                        text: 'Unsaved changes on this screen will be discarded.',
                        label: 'Reload saved data',
                        action: async () => {
                          await reload();
                          setUnsaved(false);
                          setPage('month');
                        },
                      })
                    }
                  >
                    Reload saved data
                  </button>
                </div>
              )}
              {notice && (
                <div
                  className={`notice ${notice.error ? 'error' : ''}`}
                  role={notice.error ? 'alert' : 'status'}
                >
                  <span>{notice.text}</span>
                  <button
                    className="icon-button"
                    onClick={() => setNotice(null)}
                    aria-label="Dismiss message"
                  >
                    <Icon name="close" />
                  </button>
                </div>
              )}
              {page === 'month' && (
                <MonthView
                  state={state}
                  month={month}
                  busy={busy}
                  go={go}
                  add={() => setEditing('new')}
                  report={() => void exportMonth('pdf')}
                  review={() => {
                    setInitialFilter('uncategorized');
                    go('transactions');
                  }}
                />
              )}
              {page === 'transactions' && (
                <Transactions
                  state={state}
                  month={month}
                  save={save}
                  busy={busy}
                  initialFilter={initialFilter}
                  onFilterChange={() => setInitialFilter('all')}
                  onAdd={() => setEditing('new')}
                  onEdit={setEditing}
                  onImport={() => go('import')}
                  onDelete={deleteTransactions}
                  onExport={(kind) => void exportMonth(kind)}
                />
              )}
              {page === 'plan' && (
                <PlanView
                  key={month}
                  state={state}
                  month={month}
                  save={save}
                  busy={busy}
                  onDirty={setUnsaved}
                  manage={() => go('settings')}
                />
              )}
              {page === 'settings' && (
                <Settings
                  state={state}
                  snapshot={snapshot!}
                  repository={repository}
                  save={save}
                  busy={busy}
                  month={month}
                  onRestore={() => setRestoring(true)}
                  onDirty={setUnsaved}
                  onSnapshot={(value) => {
                    setSnapshot(value);
                    retainRecovery(null);
                    setExternalChange(false);
                  }}
                  announce={announce}
                />
              )}
              {page === 'import' && (
                <ImportView
                  state={state}
                  month={month}
                  save={save}
                  busy={busy}
                  onDirty={setUnsaved}
                  onDone={(value) => {
                    setUnsaved(false);
                    setActiveMonth(value);
                    setInitialFilter('all');
                    setPage('transactions');
                  }}
                  onCancel={() => go('transactions')}
                />
              )}
            </main>
            <footer className="app-footer">
              Hearth <span>·</span> A little time here. More time for life.
            </footer>
          </div>
        </div>
      )}
      {editing && state && (
        <TransactionEditor
          transaction={editing === 'new' ? null : editing}
          state={state}
          month={month}
          busy={busy}
          onSave={saveTransaction}
          onClose={() => setEditing(null)}
          onDelete={(id) => deleteTransactions([id])}
        />
      )}
      {restoring && (
        <RestoreDialog
          repository={repository}
          revision={snapshot?.revision ?? null}
          onClose={() => setRestoring(false)}
          onRestored={(value) => {
            setSnapshot(value);
            retainRecovery(null);
            setUnsaved(false);
            setRestoring(false);
            setPage('month');
            setExternalChange(false);
            announce('Backup restored on this device.');
          }}
        />
      )}
      {confirmation && (
        <Dialog title={confirmation.title} onClose={() => !busy && setConfirmation(null)}>
          <p>{confirmation.text}</p>
          <div className="dialog-actions">
            <button
              autoFocus
              data-initial-focus
              disabled={busy}
              onClick={() => setConfirmation(null)}
            >
              Cancel
            </button>
            <button
              className={confirmation.danger ? 'danger-solid' : 'primary'}
              disabled={busy}
              onClick={async () => {
                const action = confirmation.action;
                setConfirmation(null);
                await action();
              }}
            >
              {confirmation.label}
            </button>
          </div>
        </Dialog>
      )}
      {recoveryExportOpen && recovery && (
        <BackupDialog
          recovery={recovery}
          onClose={() => setRecoveryExportOpen(false)}
          onExported={() =>
            announce('Unsaved recovery file is ready. These changes are still not saved in Hearth.')
          }
        />
      )}
    </RecoveryContext.Provider>
  );
}

function MonthView({
  state,
  month,
  busy,
  go,
  add,
  report,
  review,
}: {
  state: BudgetState;
  month: string;
  busy: boolean;
  go: (page: Page) => void;
  add: () => void;
  report: () => void;
  review: () => void;
}) {
  const totals = summarizeMonth(state, month),
    plan = getPlan(state, month),
    left = totals.plannedExpenses - totals.netSpending;
  const groups = state.categories
    .filter((c) => c.kind === 'expense' && !c.parent)
    .map((c) => {
      const members = [c, ...state.categories.filter((k) => k.parent === c.id)];
      return {
        ...c,
        members,
        actual: members.reduce((n, k) => n + categoryActual(state, k.id, month), 0),
        target: members.reduce((n, k) => n + (plan.targets[k.id] || 0), 0),
      };
    })
    .filter((c) => !c.archived || c.target || c.actual);
  const recent = state.transactions
    .filter((t) => t.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);
  const emptyMonth = !totals.transactionCount && !totals.plannedIncome && !totals.plannedExpenses;
  if (emptyMonth)
    return (
      <>
        <PageTitle
          title={monthLabel(month)}
          subtitle="Your month, in view."
          action={
            <button className="primary" onClick={() => go('import')}>
              <Icon name="import" />
              Import transactions
            </button>
          }
        />
        <section className="panel empty-month">
          <Empty
            title="Your month starts here"
            action={
              <>
                <button onClick={add}>Add a transaction</button>
                <button onClick={() => go('plan')}>Set monthly targets</button>
              </>
            }
          >
            Start with a file or a transaction.
          </Empty>
          {totals.starting !== 0 && (
            <details className="explanation">
              <summary>How this month adds up</summary>
              <div className="detail-row">
                <span>Starting balance</span>
                <strong>{formatMoney(totals.starting)}</strong>
              </div>
              <div className="detail-row">
                <span>Budget ending balance</span>
                <strong>{formatMoney(totals.available)}</strong>
              </div>
              <p className="small muted">This is a budget calculation. It is not a bank balance.</p>
            </details>
          )}
          <div className="panel-foot">
            <button className="text-button" onClick={report} disabled={busy}>
              <Icon name="file" />
              Monthly PDF report
            </button>
          </div>
        </section>
      </>
    );
  return (
    <>
      <PageTitle
        title={monthLabel(month)}
        subtitle="Your month, in view."
        action={
          <button className="primary" onClick={() => go('import')}>
            <Icon name="import" />
            Import transactions
          </button>
        }
      />
      <div className="stats">
        <article className="stat featured">
          <span>Spending left</span>
          <strong>{formatMoney(left)}</strong>
          <small>
            {formatMoney(totals.netSpending)} of {formatMoney(totals.plannedExpenses)} planned
          </small>
        </article>
        <article className="stat">
          <span>Income</span>
          <strong>{formatMoney(totals.income)}</strong>
          <small>{formatMoney(totals.plannedIncome)} planned</small>
        </article>
        <article className="stat">
          <span>Net spending</span>
          <strong>{formatMoney(totals.netSpending)}</strong>
          <small>Expenses less refunds</small>
        </article>
      </div>
      {totals.uncategorized > 0 && (
        <div className="banner warning">
          <p>
            <strong>
              {totals.uncategorized} transaction{totals.uncategorized === 1 ? ' needs' : 's need'} a
              category.
            </strong>{' '}
            All activity is included in your totals.
          </p>
          <button onClick={review}>Review categories</button>
        </div>
      )}
      <div className="month-grid">
        <section className="panel">
          <div className="section-heading">
            <h2>Spending plan</h2>
            <button className="text-button" onClick={() => go('plan')}>
              Edit plan <Icon name="arrow" />
            </button>
          </div>
          {!recent.length && !totals.plannedExpenses ? (
            <Empty
              title="Your month starts here"
              action={
                <>
                  <button className="primary" onClick={() => go('import')}>
                    Import a file
                  </button>
                  <button onClick={add}>Add a transaction</button>
                </>
              }
            >
              Import a statement or add your first transaction.
            </Empty>
          ) : (
            groups.map((group) => (
              <div key={group.id} className="progress-group">
                <div className="progress-title">
                  <strong>{group.name}</strong>
                  <span>
                    {formatMoney(group.actual)} <small>of {formatMoney(group.target)}</small>
                  </span>
                </div>
                <div
                  className={`progress-track ${group.actual > group.target ? 'over' : ''}`}
                  role="progressbar"
                  aria-label={`${group.name}: ${formatMoney(group.actual)} spent of ${formatMoney(group.target)} planned`}
                  aria-valuenow={Math.max(group.actual, 0)}
                  aria-valuemin={0}
                  aria-valuemax={Math.max(group.target, group.actual, 1)}
                >
                  <span
                    style={{
                      width: `${Math.min(100, Math.max(0, (group.actual / Math.max(group.target, 1)) * 100))}%`,
                    }}
                  />
                </div>
                <div className="progress-caption">
                  <span>
                    {group.target === 0
                      ? 'No target'
                      : group.actual > group.target
                        ? `${formatMoney(group.actual - group.target)} over`
                        : `${formatMoney(group.target - group.actual)} left`}
                  </span>
                  {group.members.length > 1 && (
                    <details>
                      <summary>Subcategories</summary>
                      {group.members.map((member) => (
                        <div key={member.id} className="detail-row">
                          <span>{member.id === group.id ? 'General' : member.name}</span>
                          <span>
                            {formatMoney(categoryActual(state, member.id, month))} /{' '}
                            {formatMoney(plan.targets[member.id] || 0)}
                          </span>
                        </div>
                      ))}
                    </details>
                  )}
                </div>
              </div>
            ))
          )}
          {!totals.plannedExpenses && (
            <div className="panel-foot">
              <span>Give this month a plan.</span>
              <button onClick={() => go('plan')}>Set monthly targets</button>
            </div>
          )}
        </section>
        <div className="month-side">
          <section className="panel">
            <div className="section-heading">
              <h2>Recent activity</h2>
              <button className="text-button" onClick={() => go('transactions')}>
                View all <Icon name="arrow" />
              </button>
            </div>
            {recent.length ? (
              <div className="recent-list">
                {recent.map((t) => (
                  <div className="recent-row" key={t.id}>
                    <div>
                      <strong>{t.description}</strong>
                      <span>
                        {dateLabel(t.date)} ·{' '}
                        {t.kind === 'transfer'
                          ? 'Transfer / payment'
                          : categoryName(state, t.category)}
                      </span>
                    </div>
                    <span className="amount">
                      {t.kind === 'refund' ? '−' : ''}
                      {formatMoney(t.cents)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">Your saved transactions will appear here.</p>
            )}
            <button className="text-button add-link" onClick={add}>
              <Icon name="plus" />
              Add a transaction
            </button>
          </section>
          <section className="panel quiet-panel">
            <h2>Month details</h2>
            <details className="explanation">
              <summary>How this month adds up</summary>
              <div className="detail-row">
                <span>Starting balance</span>
                <strong>{formatMoney(totals.starting)}</strong>
              </div>
              <div className="detail-row">
                <span>Income less spending</span>
                <strong>{formatMoney(totals.income - totals.netSpending)}</strong>
              </div>
              <div className="detail-row total">
                <span>Budget ending balance</span>
                <strong>{formatMoney(totals.available)}</strong>
              </div>
              <p className="small muted">
                This is a budget calculation. It is not a bank balance. Transfers and card payments
                are excluded.
              </p>
              <p className="small muted">
                Spending left equals your expense targets less expenses plus refunds.
              </p>
            </details>
            <button onClick={report} disabled={busy}>
              <Icon name="file" />
              Monthly PDF report
            </button>
          </section>
        </div>
      </div>
    </>
  );
}

function TransactionEditor({
  transaction,
  state,
  month,
  busy,
  onSave,
  onClose,
  onDelete,
}: {
  transaction: Transaction | null;
  state: BudgetState;
  month: string;
  busy: boolean;
  onSave: (t: Transaction) => Promise<boolean>;
  onClose: () => void;
  onDelete: (id: string) => void;
}) {
  const [kind, setKind] = useState<TransactionKind>(transaction?.kind || 'expense');
  const [transactionId] = useState(() => transaction?.id || uid());
  const [category, setCategory] = useState(transaction?.category || '');
  const [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = new FormData(e.currentTarget);
    try {
      const value: Transaction = {
        ...transaction,
        id: transactionId,
        date: String(form.get('date')),
        cents: parseMoney(String(form.get('amount'))),
        description: String(form.get('description')).trim(),
        kind,
        category: kind === 'transfer' ? '' : category,
        account: String(form.get('account')).trim(),
        note: String(form.get('note')).trim(),
      };
      if (!(await onSave(value)))
        setError('The transaction was not saved. Check the message on the page.');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog
      title={transaction ? 'Edit transaction' : 'Add transaction'}
      onClose={() => !busy && onClose()}
      focusHeading
    >
      <form onSubmit={(e) => void submit(e)}>
        <fieldset className="busy-fields" disabled={busy}>
          <div className="form-grid">
            <label>
              Date
              <input
                type="date"
                name="date"
                required
                defaultValue={
                  transaction?.date ||
                  (localToday().startsWith(month) ? localToday() : `${month}-01`)
                }
              />
            </label>
            <label>
              Amount ($)
              <input
                name="amount"
                inputMode="decimal"
                required
                defaultValue={transaction ? (transaction.cents / 100).toFixed(2) : ''}
                placeholder="0.00"
              />
            </label>
          </div>
          <label>
            Description
            <input
              name="description"
              required
              maxLength={1000}
              defaultValue={transaction?.description || ''}
              placeholder="What was it for?"
            />
          </label>
          <div className="form-grid">
            <label>
              Type
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as TransactionKind);
                  setCategory('');
                }}
              >
                <KindOptions />
              </select>
            </label>
            {kind !== 'transfer' && (
              <label>
                Category
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <CategoryOptions state={state} kind={kind} selected={category} />
                </select>
              </label>
            )}
          </div>
          <p className="field-help">
            Enter a positive amount. Refunds reduce spending. Transfers and card payments stay
            outside the budget totals.
          </p>
          <label>
            Account nickname
            <input
              name="account"
              required
              maxLength={100}
              defaultValue={transaction?.account || ''}
              placeholder="For example, Checking"
              autoComplete="off"
            />
          </label>
          <label>
            Note <span className="optional">optional</span>
            <textarea
              name="note"
              maxLength={2000}
              rows={2}
              defaultValue={transaction?.note || ''}
            />
          </label>
          <ErrorText message={error} recoveryAction />
          <div className="dialog-actions">
            {transaction && (
              <button
                type="button"
                className="danger-text"
                disabled={busy}
                onClick={() => onDelete(transaction.id)}
              >
                Delete transaction
              </button>
            )}
            <button type="button" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save transaction'}
            </button>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
