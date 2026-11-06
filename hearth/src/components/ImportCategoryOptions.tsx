import type { BudgetState, TransactionKind } from '../domain';

/** Import assigns leaves. Existing group assignments remain until explicitly changed. */
export function ImportCategoryOptions({
  state,
  kind,
  selected = '',
}: {
  state: BudgetState;
  kind: TransactionKind | 'all';
  selected?: string;
}) {
  const parents = new Set(state.categories.map((category) => category.parent).filter(Boolean));
  const current = state.categories.find((category) => category.id === selected);
  const roots = state.categories.filter(
    (category) =>
      !category.parent &&
      !category.archived &&
      (kind === 'all' || category.kind === (kind === 'income' ? 'income' : 'expense')),
  );
  const oldAssignment =
    current &&
    (parents.has(current.id) ||
      current.archived ||
      state.categories.some((parent) => parent.id === current.parent && parent.archived));
  return (
    <>
      <option value="">Needs a category</option>
      {oldAssignment && (
        <option value={current.id} disabled>
          {current.name} ({parents.has(current.id) ? 'existing group' : 'archived'})
        </option>
      )}
      {roots.map((root) => {
        const children = state.categories.filter(
          (category) => category.parent === root.id && !category.archived,
        );
        if (parents.has(root.id))
          return children.length ? (
            <optgroup key={root.id} label={root.name}>
              {children.map((child) => (
                <option key={child.id} value={child.id}>
                  {child.name}
                </option>
              ))}
            </optgroup>
          ) : null;
        return (
          <option key={root.id} value={root.id}>
            {root.name}
          </option>
        );
      })}
    </>
  );
}
