import { useEffect, useState } from 'react';
import type { BudgetState, Plan } from '../domain';
import { categoryActual, formatMoney, getPlan, parseMoney } from '../domain';
import { Dialog, ErrorText, PageTitle, monthLabel } from '../components/UI';
import type { SaveBudget } from '../components/UI';

export function PlanView({
  state,
  month,
  save,
  busy,
  onDirty,
  manage,
}: {
  state: BudgetState;
  month: string;
  save: SaveBudget;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  manage: () => void;
}) {
  const initial = getPlan(state, month);
  const [targets, setTargets] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(initial.targets).map(([id, value]) => [id, (value / 100).toFixed(2)]),
    ),
  );
  const [starting, setStarting] = useState((initial.starting / 100).toFixed(2));
  const [excluded, setExcluded] = useState(initial.excluded || []);
  const [dirty, setDirty] = useState(false),
    [error, setError] = useState(''),
    [copying, setCopying] = useState(false);
  useEffect(() => {
    onDirty(dirty);
  }, [dirty, onDirty]);
  function markDirty() {
    setDirty(true);
    onDirty(true);
  }
  function update(id: string, value: string) {
    setTargets((current) => ({ ...current, [id]: value }));
    markDirty();
  }
  function collect(): Plan {
    return {
      starting: parseMoney(starting, true),
      targets: Object.fromEntries(
        Object.entries(targets).map(([id, value]) => [
          id,
          excluded.includes(id) ? 0 : parseMoney(value || '0'),
        ]),
      ),
      excluded,
    };
  }
  async function submit() {
    setError('');
    try {
      const next = structuredClone(state);
      next.months[month] = collect();
      if (await save(next, 'Monthly plan saved.')) setDirty(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const previousDate = new Date(`${month}-15T12:00:00`);
  previousDate.setMonth(previousDate.getMonth() - 1);
  const previous = `${previousDate.getFullYear()}-${String(previousDate.getMonth() + 1).padStart(2, '0')}`,
    previousPlan = state.months[previous];
  const safeValue = (id: string) => {
    try {
      return excluded.includes(id) ? 0 : parseMoney(targets[id] || '0');
    } catch {
      return 0;
    }
  };
  const income = state.categories
    .filter((c) => c.kind === 'income')
    .reduce((sum, c) => sum + safeValue(c.id), 0);
  const expenses = state.categories
    .filter((c) => c.kind === 'expense')
    .reduce((sum, c) => sum + safeValue(c.id), 0);
  const parentIds = new Set(state.categories.flatMap((c) => (c.parent ? [c.parent] : [])));
  const removedCategories = state.categories.filter(
    (c) => excluded.includes(c.id) && !c.archived && !parentIds.has(c.id),
  );
  return (
    <>
      <fieldset className="busy-fields" disabled={busy}>
        <PageTitle
          title="Monthly plan"
          subtitle={monthLabel(month)}
          action={
            <>
              <span className={`save-state ${dirty ? 'unsaved' : ''}`}>
                {dirty ? 'Unsaved changes' : state.months[month] ? 'Saved plan' : 'Starter targets'}
              </span>
              <button className="primary" disabled={busy} onClick={() => void submit()}>
                {busy ? 'Saving…' : 'Save plan'}
              </button>
            </>
          }
        />
        <div className="plan-summary">
          <div>
            <span>Planned income</span>
            <strong>{formatMoney(income)}</strong>
          </div>
          <div>
            <span>Planned expenses</span>
            <strong>{formatMoney(expenses)}</strong>
          </div>
          <div>
            <span>{income - expenses < 0 ? 'Planned shortfall' : 'Unallocated income'}</span>
            <strong className={income < expenses ? 'danger-text' : ''}>
              {formatMoney(Math.abs(income - expenses))}
            </strong>
          </div>
        </div>
        <div className="plan-toolbar">
          <button disabled={!previousPlan || busy} onClick={() => setCopying(true)}>
            Copy previous targets
          </button>
          <button onClick={manage}>Manage categories</button>
        </div>
        <ErrorText message={error} />
        <div className="plan-groups">
          {(['expense', 'income'] as const).map((kind) => (
            <section key={kind} className="panel">
              <div className="section-heading">
                <h2>{kind === 'expense' ? 'Expenses' : 'Income'}</h2>
                <span className="small muted">Target · Actual</span>
              </div>
              {state.categories
                .filter((c) => c.kind === kind && !c.parent)
                .map((parent) => {
                  const members = [
                    parent,
                    ...state.categories.filter((c) => c.parent === parent.id),
                  ];
                  const hasChildren = parentIds.has(parent.id);
                  const visible = members.filter(
                    (c) =>
                      (!c.archived && !excluded.includes(c.id)) ||
                      categoryActual(state, c.id, month) !== 0 ||
                      safeValue(c.id),
                  );
                  if (!visible.length) return null;
                  const actual = members.reduce(
                      (sum, c) => sum + categoryActual(state, c.id, month),
                      0,
                    ),
                    target = members.reduce((sum, c) => sum + safeValue(c.id), 0);
                  const priorTarget = safeValue(parent.id),
                    directActual = categoryActual(state, parent.id, month);
                  const rows = (
                    <div className="plan-member-list">
                      {visible
                        .filter((c) => !hasChildren || c.id !== parent.id)
                        .map((category) => (
                          <div className="plan-row" key={category.id}>
                            <div className="plan-label">
                              <strong>{category.name}</strong>
                              {category.archived && <span className="small muted">Archived</span>}
                              {excluded.includes(category.id) && (
                                <span className="small muted">Outside this plan</span>
                              )}
                            </div>
                            <label className="target-field">
                              <span className="sr-only">{category.name} target in dollars</span>
                              <span aria-hidden="true">$</span>
                              <input
                                aria-label={`${category.name} target in dollars`}
                                inputMode="decimal"
                                value={targets[category.id] || '0.00'}
                                disabled={excluded.includes(category.id) || category.archived}
                                onChange={(e) => update(category.id, e.target.value)}
                              />
                            </label>
                            <span className="plan-actual">
                              {formatMoney(categoryActual(state, category.id, month))}
                              <small>actual</small>
                            </span>
                            {!excluded.includes(category.id) && !category.archived && (
                              <button
                                className="icon-button remove-plan"
                                title={`Remove ${category.name} from this month`}
                                aria-label={`Remove ${category.name} from this month`}
                                onClick={() => {
                                  setExcluded((value) => [...value, category.id]);
                                  update(category.id, '0.00');
                                }}
                              >
                                −
                              </button>
                            )}
                          </div>
                        ))}
                    </div>
                  );
                  return hasChildren ? (
                    <details className="plan-group" key={parent.id} open>
                      <summary>
                        <strong>{parent.name}</strong>
                        <span>
                          {formatMoney(target)} <small>planned</small> · {formatMoney(actual)}{' '}
                          <small>actual</small>
                        </span>
                      </summary>
                      {(priorTarget !== 0 || directActual !== 0) && (
                        <div className="plan-parent-history small muted">
                          {priorTarget !== 0 && (
                            <div>
                              <p>
                                A prior target of {formatMoney(priorTarget)} is saved directly under{' '}
                                {parent.name}. It is still included in this total. You can assign it
                                to subcategories, then clear the prior target.
                              </p>
                              {!parent.archived && (
                                <button
                                  aria-label={`Clear prior target for ${parent.name}`}
                                  onClick={() => update(parent.id, '0.00')}
                                >
                                  Clear prior target
                                </button>
                              )}
                            </div>
                          )}
                          {directActual !== 0 && (
                            <p>
                              Includes {formatMoney(directActual)} recorded directly under{' '}
                              {parent.name}. Saved transactions are kept.
                            </p>
                          )}
                        </div>
                      )}
                      {rows}
                    </details>
                  ) : (
                    <div className="plan-group simple" key={parent.id}>
                      {rows}
                    </div>
                  );
                })}
              {removedCategories.some((c) => c.kind === kind) && (
                <details className="removed-categories">
                  <summary>Add a removed category</summary>
                  <div className="actions">
                    {removedCategories
                      .filter((c) => c.kind === kind)
                      .map((c) => (
                        <button
                          key={c.id}
                          onClick={() => {
                            setExcluded((value) => value.filter((id) => id !== c.id));
                            markDirty();
                          }}
                        >
                          Add {c.name}
                        </button>
                      ))}
                  </div>
                </details>
              )}
            </section>
          ))}
        </div>
        <section className="panel starting-panel">
          <div>
            <h2>Starting balance</h2>
            <p className="muted small">
              Used only for the budget ending balance. Enter it for this month.
            </p>
          </div>
          <label>
            <span className="sr-only">Starting balance in dollars</span>
            <input
              aria-label="Starting balance in dollars"
              inputMode="decimal"
              value={starting}
              onChange={(e) => {
                setStarting(e.target.value);
                markDirty();
              }}
            />
          </label>
        </section>
        <p className="small muted">
          Group totals count each amount once. Removed categories with actual spending remain
          visible.
        </p>
      </fieldset>
      {copying && (
        <Dialog title="Copy previous targets?" onClose={() => setCopying(false)}>
          <p>
            This replaces target edits with the saved targets from {monthLabel(previous)}. The
            starting balance will stay as entered.
          </p>
          <div className="dialog-actions">
            <button autoFocus data-initial-focus onClick={() => setCopying(false)}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                if (previousPlan) {
                  setTargets(
                    Object.fromEntries(
                      Object.entries(previousPlan.targets).map(([id, value]) => [
                        id,
                        (value / 100).toFixed(2),
                      ]),
                    ),
                  );
                  setExcluded(previousPlan.excluded || []);
                  markDirty();
                }
                setCopying(false);
              }}
            >
              Copy targets
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
