import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { BudgetSnapshot, BudgetState, Category, CategoryKind, HistoryEntry } from '../domain';
import { localToday } from '../domain';
import {
  decodeRecoveryDocument,
  encodeBackup,
  encodeUnsavedRecovery,
  isUnsavedRecovery,
} from '../storage/backup';
import type { RecoveryDocument, UnsavedRecovery } from '../storage/backup';
import type { BudgetRepository } from '../storage/repository';
import { localStorageStatus, requestPersistentStorage } from '../storage/repository';
import { downloadBlob } from '../export';
import {
  Dialog,
  ErrorText,
  Icon,
  PageTitle,
  categoryName,
  orderedCategories,
  savedDuplicateIds,
  uid,
} from '../components/UI';
import type { SaveBudget } from '../components/UI';
import { storageDisclosure } from '../components/StorageNotice';
import { RecoveryAction, RecoveryContext } from '../components/Recovery';

export function Settings({
  state,
  snapshot,
  repository,
  save,
  busy,
  onRestore,
  onSnapshot,
  announce,
  onDirty,
}: {
  state: BudgetState;
  snapshot: BudgetSnapshot;
  repository: BudgetRepository;
  save: SaveBudget;
  busy: boolean;
  month: string;
  onRestore: () => void;
  onSnapshot: (value: BudgetSnapshot) => void;
  announce: (text: string, error?: boolean) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const [category, setCategory] = useState<Category | 'new' | null>(null),
    [backupOpen, setBackupOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false),
    [history, setHistory] = useState<HistoryEntry[]>([]);
  const [recovery, setRecovery] = useState<HistoryEntry | null>(null),
    [working, setWorking] = useState(false);
  const [ruleMatch, setRuleMatch] = useState(''),
    [ruleCategory, setRuleCategory] = useState('');
  const [notes, setNotes] = useState(state.notes),
    [status, setStatus] = useState<{ persistent: boolean; usage?: number; quota?: number } | null>(
      null,
    );
  const [lastBackup, setLastBackup] = useState(() => {
    try {
      return localStorage.getItem('hearth-v2-backup-time') || '';
    } catch {
      return '';
    }
  });
  const storage = storageDisclosure();
  const { candidate: pendingRecovery } = useContext(RecoveryContext);
  const previousSavedNotes = useRef(state.notes);
  useEffect(() => {
    const previous = previousSavedNotes.current;
    setNotes((current) => (current === previous ? state.notes : current));
    previousSavedNotes.current = state.notes;
  }, [state.notes]);
  useEffect(() => {
    onDirty(notes !== state.notes);
  }, [notes, state.notes, snapshot.revision, onDirty]);
  useEffect(() => {
    void repository
      .history()
      .then(setHistory)
      .catch((e) => announce((e as Error).message, true));
    if (!storage.native) void localStorageStatus().then(setStatus);
  }, [repository, snapshot.revision, storage.native]);
  async function archive(item: Category) {
    const next = structuredClone(state),
      target = next.categories.find((c) => c.id === item.id)!;
    target.archived = !target.archived;
    if (target.archived) {
      next.template.targets[target.id] = 0;
      next.rules = next.rules.filter((r) => r.category !== target.id);
    }
    return save(
      next,
      target.archived ? 'Category archived. Saved history is kept.' : 'Category restored.',
    );
  }
  async function addRule(e: FormEvent) {
    e.preventDefault();
    if (!ruleMatch.trim() || !ruleCategory) return;
    const next = structuredClone(state);
    next.rules.push({ match: ruleMatch.trim(), category: ruleCategory });
    if (await save(next, 'Merchant rule added. It applies to future imports.')) {
      setRuleMatch('');
      setRuleCategory('');
    }
  }
  return (
    <>
      <fieldset className="busy-fields" disabled={busy || working}>
        <PageTitle title="Settings" subtitle="Make Hearth your own." />
        <div className="settings-grid">
          <section className="panel data-panel">
            <div className="section-heading">
              <h2>Your data</h2>
              <Icon name="shield" />
            </div>
            <p>
              {storage.summary} Hearth has no bank connection, AI service, analytics, or automatic
              device sync.
            </p>
            <div className="actions">
              <button className="primary" onClick={() => setBackupOpen(true)}>
                Export backup
              </button>
              <button onClick={onRestore}>Restore backup</button>
            </div>
            <p className="small muted">
              {lastBackup
                ? `Last backup requested: ${new Date(lastBackup).toLocaleString()}.`
                : 'You have not requested a backup on this device yet.'}{' '}
              Keep the file in a safe place.
            </p>
            <details className="explanation">
              <summary>Storage and backup limits</summary>
              <p className="small">
                {storage.encryption} Anyone with access to your device account may be able to read
                it.
              </p>
              <p className="small">
                {storage.loss} A password-protected backup is a separate encrypted file. The app
                cannot recover a lost backup password.
              </p>
              <p className="small">
                {storage.deviceBackup} Files that you export or share follow the destination you
                choose. Restore replaces the current budget.
              </p>
              {!storage.native && (
                <>
                  <p className="small">
                    {status?.persistent
                      ? 'This browser has granted persistent storage.'
                      : 'This browser has not confirmed persistent storage.'}{' '}
                    This does not replace a backup.
                  </p>
                  {!status?.persistent && (
                    <button
                      onClick={async () => {
                        const persistent = await requestPersistentStorage();
                        setStatus((value) => ({ ...value, persistent }));
                        announce(
                          persistent
                            ? 'Persistent storage granted. Keep separate backups.'
                            : 'The browser did not grant persistent storage. Keep separate backups.',
                        );
                      }}
                    >
                      Ask browser to keep local data
                    </button>
                  )}
                </>
              )}
            </details>
          </section>
          <section className="panel categories-panel">
            <div className="section-heading">
              <h2>Categories</h2>
              <button onClick={() => setCategory('new')}>
                <Icon name="plus" />
                Add category
              </button>
            </div>
            <p className="muted small">Use a category and one level of subcategories.</p>
            <div className="category-list">
              {orderedCategories(state)
                .filter((c) => showArchived || !c.archived)
                .map((c) => (
                  <div className={`category-setting-row ${c.parent ? 'child' : ''}`} key={c.id}>
                    <div>
                      <strong>{c.name}</strong>
                      <span>
                        {c.kind === 'income' ? 'Income' : 'Expense'}
                        {c.archived ? ' · Archived' : ''}
                      </span>
                    </div>
                    <button
                      onClick={() => setCategory(c)}
                      aria-label={`Edit ${categoryName(state, c.id)}`}
                    >
                      Edit
                    </button>
                  </div>
                ))}
            </div>
            <label className="check-label spaced">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              Show archived categories
            </label>
          </section>
          <section className="panel rules-panel">
            <div className="section-heading">
              <h2>Merchant rules</h2>
              <span className="pill">Future imports</span>
            </div>
            <p className="muted small">
              Suggest a category when a description contains your text. The first matching rule of
              the right type wins.
            </p>
            <form onSubmit={(e) => void addRule(e)}>
              <label>
                Description contains
                <input
                  value={ruleMatch}
                  onChange={(e) => setRuleMatch(e.target.value)}
                  maxLength={100}
                  required
                  placeholder="A recognizable merchant name"
                />
              </label>
              <label>
                Suggest category
                <select
                  value={ruleCategory}
                  onChange={(e) => setRuleCategory(e.target.value)}
                  required
                >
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
              <button disabled={busy || !ruleMatch.trim() || !ruleCategory}>Add rule</button>
            </form>
            <div className="rule-list">
              {state.rules.map((rule, index) => (
                <div className="rule-row" key={`${index}-${rule.match}`}>
                  <div>
                    <strong>{rule.match}</strong>
                    <span>{categoryName(state, rule.category)}</span>
                  </div>
                  <button
                    className="text-button danger-text"
                    disabled={busy}
                    aria-label={`Remove rule ${rule.match}`}
                    onClick={() => {
                      const next = structuredClone(state);
                      next.rules.splice(index, 1);
                      void save(next, 'Rule removed. Saved transactions are unchanged.');
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <details className="explanation">
              <summary>How rules work</summary>
              <p className="small">
                Matching ignores capitalization. Use specific text. Rules do not change saved
                transactions or transfer types. You can change every suggestion during import
                review. Remove and add a rule again to put it after existing rules.
              </p>
            </details>
          </section>
          <section className="panel">
            <h2>Local recovery</h2>
            <p className="muted small">
              Hearth keeps up to 20 prior saves in the same local database. This history cannot
              protect against lost or cleared storage.
            </p>
            <details className="explanation">
              <summary>View prior saves ({history.length})</summary>
              {history.length ? (
                history.map((entry) => (
                  <div className="history-row" key={entry.revision}>
                    <span>
                      Save {entry.revision}
                      <small>{new Date(entry.savedAt).toLocaleString()}</small>
                    </span>
                    <button disabled={busy || working} onClick={() => setRecovery(entry)}>
                      Restore
                    </button>
                  </div>
                ))
              ) : (
                <p className="muted small">Prior saves appear after you change the budget.</p>
              )}
            </details>
          </section>
          <section className="panel">
            <details>
              <summary className="section-summary">Household notes</summary>
              <label className="spaced">
                <span className="sr-only">Household notes</span>
                <textarea
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    onDirty(e.target.value !== state.notes);
                  }}
                  rows={5}
                  maxLength={10000}
                  placeholder="Keep a note for next month."
                />
              </label>
              <button
                disabled={busy || notes === state.notes}
                onClick={() => {
                  const next = structuredClone(state);
                  next.notes = notes;
                  void save(next, 'Notes saved.');
                }}
              >
                Save notes
              </button>
            </details>
          </section>
        </div>
      </fieldset>
      {category && (
        <CategoryDialog
          item={category === 'new' ? null : category}
          state={state}
          busy={busy}
          onClose={() => setCategory(null)}
          onSave={async (value) => {
            const next = structuredClone(state),
              index = next.categories.findIndex((c) => c.id === value.id);
            if (index < 0) {
              next.categories.push(value);
              next.template.targets[value.id] = 0;
            } else next.categories[index] = value;
            const ok = await save(next, 'Category saved.');
            if (ok) setCategory(null);
            return ok;
          }}
          onArchive={async (value) => {
            const ok = await archive(value);
            if (ok) setCategory(null);
            return ok;
          }}
        />
      )}
      {backupOpen && (
        <BackupDialog
          snapshot={snapshot}
          onClose={() => setBackupOpen(false)}
          onExported={() => {
            const value = new Date().toISOString();
            setLastBackup(value);
            try {
              localStorage.setItem('hearth-v2-backup-time', value);
            } catch {
              /* Reminder only. */
            }
            announce('Backup file is ready. Keep it in a safe place.');
          }}
        />
      )}
      {recovery && (
        <Dialog
          title={`Restore save ${recovery.revision}?`}
          onClose={() => !working && setRecovery(null)}
        >
          <p>
            This replaces the current budget with the save from{' '}
            {new Date(recovery.savedAt).toLocaleString()}. Export a backup first if you want a
            separate copy of the current budget.
          </p>
          {pendingRecovery && (
            <div className="banner warning recovery-notice">
              <p>
                This replacement also discards the recovery copy in memory. Export it first if you
                need those failed changes.
              </p>
              <RecoveryAction />
            </div>
          )}
          <div className="dialog-actions">
            <button
              autoFocus
              data-initial-focus
              disabled={working}
              onClick={() => setRecovery(null)}
            >
              Cancel
            </button>
            <button
              className="primary"
              disabled={working}
              onClick={async () => {
                setWorking(true);
                try {
                  const value = await repository.recover(recovery.revision, snapshot.revision);
                  setNotes(value.state.notes);
                  onSnapshot(value);
                  setRecovery(null);
                  announce('Prior save restored.');
                } catch (e) {
                  announce((e as Error).message, true);
                } finally {
                  setWorking(false);
                }
              }}
            >
              {working ? 'Restoring…' : 'Restore this save'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function CategoryDialog({
  item,
  state,
  busy,
  onClose,
  onSave,
  onArchive,
}: {
  item: Category | null;
  state: BudgetState;
  busy: boolean;
  onClose: () => void;
  onSave: (value: Category) => Promise<boolean>;
  onArchive: (value: Category) => Promise<boolean>;
}) {
  const [name, setName] = useState(item?.name || ''),
    [kind, setKind] = useState<CategoryKind>(item?.kind || 'expense');
  const [parent, setParent] = useState(item?.parent || ''),
    [error, setError] = useState(''),
    [archiveConfirm, setArchiveConfirm] = useState(false);
  const hasChildren = !!item && state.categories.some((c) => c.parent === item.id);
  const [categoryId] = useState(() => item?.id || uid());
  async function archiveItem() {
    if (item && !(await onArchive(item)))
      setError('Category was not changed. Check the message on the page.');
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      if (!(await onSave({ ...item, id: categoryId, name: name.trim(), kind, parent })))
        setError('Category was not saved. Check the message on the page.');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog title={item ? 'Edit category' : 'Add category'} onClose={() => !busy && onClose()}>
      <form onSubmit={(e) => void submit(e)}>
        <fieldset className="busy-fields" disabled={busy}>
          <label>
            Name
            <input
              autoFocus
              data-initial-focus
              required
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="form-grid">
            <label>
              Type
              <select
                disabled={!!item}
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as CategoryKind);
                  setParent('');
                }}
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </label>
            <label>
              Parent
              <select
                value={parent}
                disabled={hasChildren}
                onChange={(e) => setParent(e.target.value)}
              >
                <option value="">Top-level category</option>
                {state.categories
                  .filter((c) => c.kind === kind && !c.parent && !c.archived && c.id !== item?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {hasChildren && (
            <p className="field-help">
              Move or archive subcategories before you archive this category. A category with
              children must stay at the top level.
            </p>
          )}
          <ErrorText message={error} recoveryAction />
          {archiveConfirm && item && (
            <div className="banner warning">
              <p>
                Archive removes this category from future choices and rules. Saved transactions and
                plans stay.
              </p>
              <button type="button" disabled={busy} onClick={() => void archiveItem()}>
                Confirm archive
              </button>
            </div>
          )}
          <div className="dialog-actions">
            {item && (
              <button
                type="button"
                className="danger-text"
                disabled={
                  busy ||
                  (!item.archived &&
                    state.categories.some((c) => c.parent === item.id && !c.archived))
                }
                onClick={() => (item.archived ? void archiveItem() : setArchiveConfirm(true))}
              >
                {item.archived ? 'Restore category' : 'Archive'}
              </button>
            )}
            <button type="button" disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button className="primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save category'}
            </button>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}

export function BackupDialog({
  snapshot,
  recovery,
  onClose,
  onExported,
}: (
  { snapshot: BudgetSnapshot; recovery?: never } | { snapshot?: never; recovery: UnsavedRecovery }
) & {
  onClose: () => void;
  onExported: () => void;
}) {
  const [encrypted, setEncrypted] = useState(true),
    [password, setPassword] = useState(''),
    [repeat, setRepeat] = useState(''),
    [error, setError] = useState(''),
    [working, setWorking] = useState(false);
  const workingRef = useRef(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (workingRef.current) return;
    setError('');
    if (encrypted && password !== repeat) {
      setError('The passwords do not match.');
      return;
    }
    workingRef.current = true;
    setWorking(true);
    try {
      const value = recovery
        ? await encodeUnsavedRecovery(recovery, encrypted ? password : undefined)
        : await encodeBackup(snapshot!, encrypted ? password : undefined);
      await downloadBlob(
        new Blob([value], { type: 'application/json' }),
        `hearth-${recovery ? 'unsaved-recovery' : 'backup'}-${localToday()}${encrypted ? '-encrypted' : ''}.json`,
      );
      onExported();
      onClose();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message);
    } finally {
      setWorking(false);
      workingRef.current = false;
    }
  }
  return (
    <Dialog
      title={recovery ? 'Export unsaved recovery' : 'Export full backup'}
      onClose={() => !working && onClose()}
    >
      <form onSubmit={(e) => void submit(e)}>
        <fieldset className="busy-fields" disabled={working}>
          {recovery ? (
            <>
              <p>
                These changes were not saved in Hearth. This file contains the valid budget captured
                at {new Date(recovery.capturedAt).toLocaleString()}.
              </p>
              <p>
                Later edits are not included. Restoring this file replaces the current budget. It
                does not merge changes.
              </p>
            </>
          ) : (
            <p>A backup includes every month, transaction, category, plan, rule, and note.</p>
          )}
          <label className="check-label">
            <input
              type="checkbox"
              checked={encrypted}
              onChange={(e) => setEncrypted(e.target.checked)}
            />
            {recovery
              ? 'Protect this recovery file with a password'
              : 'Protect this backup with a password'}
          </label>
          {encrypted ? (
            <>
              <label>
                {recovery ? 'Recovery file password' : 'Backup password'}
                <input
                  autoFocus
                  data-initial-focus
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={1024}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
              <label>
                Repeat password
                <input
                  type="password"
                  autoComplete="new-password"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                  required
                />
              </label>
              <p className="field-help">
                Use at least 12 characters. Keep the password safe. Hearth cannot recover it.
              </p>
            </>
          ) : (
            <p className="banner warning">
              This file will contain readable financial data. Keep it in a private location.
            </p>
          )}
          <ErrorText message={error} />
          <div className="dialog-actions">
            <button type="button" disabled={working} onClick={onClose}>
              Cancel
            </button>
            <button className="primary" disabled={working}>
              {working
                ? recovery
                  ? 'Preparing recovery…'
                  : 'Preparing backup…'
                : recovery
                  ? 'Export recovery file'
                  : 'Export backup'}
            </button>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}

export function RestoreDialog({
  repository,
  revision,
  onClose,
  onRestored,
}: {
  repository: BudgetRepository;
  revision: number | null;
  onClose: () => void;
  onRestored: (value: BudgetSnapshot) => void;
}) {
  const [text, setText] = useState(''),
    [name, setName] = useState(''),
    [encrypted, setEncrypted] = useState(false),
    [password, setPassword] = useState('');
  const [preview, setPreview] = useState<RecoveryDocument | null>(null),
    [error, setError] = useState(''),
    [working, setWorking] = useState(false),
    [confirmed, setConfirmed] = useState(false);
  const fileGeneration = useRef(0),
    workingRef = useRef(false);
  const previewBackRef = useRef<HTMLButtonElement>(null);
  const { candidate: pendingRecovery } = useContext(RecoveryContext);
  useEffect(() => {
    if (preview) previewBackRef.current?.focus();
  }, [preview]);
  useEffect(
    () => () => {
      fileGeneration.current++;
    },
    [],
  );
  async function choose(file?: File) {
    const generation = ++fileGeneration.current;
    setPreview(null);
    setError('');
    setText('');
    setPassword('');
    setConfirmed(false);
    if (!file) return;
    if (file.size > 128 * 1024 * 1024) {
      setError('Choose a backup smaller than 128 MB.');
      return;
    }
    try {
      const contents = await file.text(),
        value = JSON.parse(contents);
      if (generation !== fileGeneration.current) return;
      setText(contents);
      setName(file.name);
      setEncrypted(value?.format === 'hearth-encrypted-backup');
    } catch {
      if (generation === fileGeneration.current)
        setError('This file is not a readable Hearth JSON backup.');
    }
  }
  async function inspect(e: FormEvent) {
    e.preventDefault();
    if (workingRef.current) return;
    workingRef.current = true;
    setWorking(true);
    setError('');
    const generation = fileGeneration.current;
    try {
      const value = await decodeRecoveryDocument(text, password || undefined);
      if (generation === fileGeneration.current) setPreview(value);
    } catch (e) {
      if (generation === fileGeneration.current) setError((e as Error).message);
    } finally {
      setWorking(false);
      workingRef.current = false;
    }
  }
  async function restore() {
    if (workingRef.current || !preview || !confirmed) return;
    workingRef.current = true;
    setWorking(true);
    setError('');
    try {
      onRestored(await repository.restore(preview, revision));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
      workingRef.current = false;
    }
  }
  const dates = preview?.state.transactions.map((t) => t.date).sort() || [];
  const duplicateCount = useMemo(
    () => (preview ? savedDuplicateIds(preview.state).size : 0),
    [preview],
  );
  const unsavedPreview = preview && isUnsavedRecovery(preview) ? preview : null;
  return (
    <Dialog title="Restore a backup" onClose={() => !working && onClose()}>
      {!preview ? (
        <form onSubmit={(e) => void inspect(e)}>
          <fieldset className="busy-fields" disabled={working}>
            <p>
              Choose a Hearth backup from this device. Hearth will check it before replacing any
              saved data.
            </p>
            <label>
              Backup file
              <input
                autoFocus
                data-initial-focus
                type="file"
                accept=".json,application/json"
                onChange={(e) => void choose(e.target.files?.[0])}
              />
            </label>
            {encrypted && (
              <label>
                Backup password
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
            )}
            <ErrorText message={error} />
            <div className="dialog-actions">
              <button type="button" disabled={working} onClick={onClose}>
                Cancel
              </button>
              <button className="primary" disabled={!text || working}>
                {working ? 'Checking backup…' : 'Check backup'}
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <>
          <div className="restore-preview">
            <span className="pill">
              {unsavedPreview ? 'Valid unsaved recovery' : 'Valid Hearth backup'}
            </span>
            <h3>{name}</h3>
            <div className="detail-row">
              <span>Transactions</span>
              <strong>{preview.state.transactions.length}</strong>
            </div>
            <div className="detail-row">
              <span>Categories</span>
              <strong>{preview.state.categories.length}</strong>
            </div>
            <div className="detail-row">
              <span>Date range</span>
              <strong>{dates.length ? `${dates[0]} to ${dates.at(-1)}` : 'No transactions'}</strong>
            </div>
            <div className="detail-row">
              <span>Saved plans</span>
              <strong>{Object.keys(preview.state.months).length}</strong>
            </div>
          </div>
          {unsavedPreview && (
            <div className="banner warning recovery-notice">
              <strong>Unsaved recovery</strong>
              <p>
                These changes were not saved. They were captured at{' '}
                {new Date(unsavedPreview.capturedAt).toLocaleString()} from{' '}
                {unsavedPreview.baseRevision === null
                  ? 'a new budget'
                  : `saved revision ${unsavedPreview.baseRevision}`}
                .
              </p>
              <p>Restore replaces the current budget. It does not merge changes.</p>
            </div>
          )}
          {pendingRecovery && (
            <div className="banner warning recovery-notice">
              <p>
                Restoring also discards the recovery copy in memory. Export it first if you need
                those failed changes.
              </p>
              <RecoveryAction />
            </div>
          )}
          {duplicateCount > 0 && (
            <p className="banner warning">
              {duplicateCount} saved rows may include extra imported copies. Restore keeps every
              copy. Use Saved duplicate copies in Transactions to review them.
            </p>
          )}
          <p className="banner warning">
            Restore replaces the current budget on this device. Export the current budget first if
            you need a separate copy.
          </p>
          <label className="check-label">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            I want to replace the current budget with this backup.
          </label>
          <ErrorText message={error} />
          <div className="dialog-actions">
            <button
              ref={previewBackRef}
              disabled={working}
              onClick={() => {
                setPreview(null);
                setConfirmed(false);
              }}
            >
              Back
            </button>
            <button
              className="primary"
              disabled={working || !confirmed}
              onClick={() => void restore()}
            >
              {working ? 'Restoring…' : 'Replace and restore'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
