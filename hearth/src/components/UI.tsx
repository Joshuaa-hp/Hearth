import { useEffect, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import type { BudgetState, Category, TransactionKind } from '../domain';
import { RecoveryActions } from './Recovery';

export type SaveBudget = (state: BudgetState, message?: string) => Promise<boolean>;

export function Icon({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    month: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2" />
      </>
    ),
    transactions: (
      <>
        <path d="M8 5h13M8 12h13M8 19h13" />
        <circle cx="3.5" cy="5" r=".5" />
        <circle cx="3.5" cy="12" r=".5" />
        <circle cx="3.5" cy="19" r=".5" />
      </>
    ),
    plan: (
      <>
        <path d="M4 20V10m8 10V4m8 16v-7M2 21h20" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m9 3-1 3-3 1-2 3 2 2-1 3 2 3 3-1 3 2 3-2 3 1 2-3-1-3 2-2-2-3-3-1-1-3Z" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    import: (
      <>
        <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
      </>
    ),
    arrow: <path d="m9 5 7 7-7 7" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    check: <path d="m5 12 4 4L19 6" />,
    shield: (
      <>
        <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    file: (
      <>
        <path d="M14 2H5v20h14V7Zm0 0v5h5M8 12h8m-8 4h8" />
      </>
    ),
  };
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.file}
    </svg>
  );
}

export function Dialog({
  title,
  children,
  onClose,
  wide = false,
  focusHeading = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  focusHeading?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const prior = useRef<HTMLElement | null>(null);
  useEffect(() => {
    prior.current = document.activeElement as HTMLElement;
    const dialog = ref.current!;
    dialog.showModal();
    const viewport = window.visualViewport;
    let scrollFrame = 0;
    const keepFieldVisible = () => {
      cancelAnimationFrame(scrollFrame);
      scrollFrame = requestAnimationFrame(() => {
        if (viewport && viewport.scale > 1.05) return;
        const active = document.activeElement as HTMLElement | null;
        if (!active || !dialog.contains(active) || !active.matches('input,select,textarea')) return;
        const bounds = dialog.getBoundingClientRect();
        const field = active.getBoundingClientRect();
        const top = Math.max(bounds.top + 16, (viewport?.offsetTop ?? 0) + 16);
        const bottom = Math.min(
          bounds.bottom - 16,
          (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - 16,
        );
        if (field.bottom > bottom) dialog.scrollTop += field.bottom - bottom;
        else if (field.top < top) dialog.scrollTop -= top - field.top;
      });
    };
    const fitKeyboardViewport = () => {
      const keyboardOpen =
        !!viewport && viewport.scale <= 1.05 && viewport.height < window.innerHeight - 100;
      dialog.classList.toggle('dialog-keyboard', keyboardOpen);
      if (keyboardOpen) {
        dialog.style.setProperty('--dialog-viewport-top', `${viewport.offsetTop}px`);
        dialog.style.setProperty('--dialog-viewport-height', `${viewport.height}px`);
      } else {
        dialog.style.removeProperty('--dialog-viewport-top');
        dialog.style.removeProperty('--dialog-viewport-height');
      }
      keepFieldVisible();
    };
    viewport?.addEventListener('resize', fitKeyboardViewport);
    viewport?.addEventListener('scroll', fitKeyboardViewport);
    window.addEventListener('resize', fitKeyboardViewport);
    dialog.addEventListener('focusin', keepFieldVisible);
    fitKeyboardViewport();
    dialog
      .querySelector<HTMLElement>(focusHeading ? '.dialog-heading h2' : '[data-initial-focus]')
      ?.focus();
    return () => {
      cancelAnimationFrame(scrollFrame);
      viewport?.removeEventListener('resize', fitKeyboardViewport);
      viewport?.removeEventListener('scroll', fitKeyboardViewport);
      window.removeEventListener('resize', fitKeyboardViewport);
      dialog.removeEventListener('focusin', keepFieldVisible);
      dialog.classList.remove('dialog-keyboard');
      dialog.style.removeProperty('--dialog-viewport-top');
      dialog.style.removeProperty('--dialog-viewport-height');
      dialog.close();
      if (prior.current?.isConnected) prior.current.focus();
      else document.getElementById('main-content')?.focus();
    };
  }, []);
  function keepFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab') return;
    const dialog = ref.current!;
    const controls = [
      ...dialog.querySelectorAll<HTMLElement>(
        'a[href],button,input:not([type="hidden"]),select,textarea,summary,[tabindex]:not([tabindex="-1"])',
      ),
    ].filter(
      (control) =>
        !control.matches(':disabled') &&
        control.getClientRects().length > 0 &&
        !control.closest('[hidden],[inert]'),
    );
    const first = controls[0],
      last = controls.at(-1);
    if (!first) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
  return (
    <dialog
      ref={ref}
      className={wide ? 'dialog wide' : 'dialog'}
      aria-label={title}
      onKeyDown={keepFocus}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-heading">
        <h2 tabIndex={-1}>{title}</h2>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function PageTitle({
  title,
  subtitle,
  action,
  headingId,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  headingId?: string;
}) {
  return (
    <div className="page-title">
      <div>
        <h1 tabIndex={-1} id={headingId}>
          {title}
        </h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && <div className="page-actions">{action}</div>}
    </div>
  );
}

export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-symbol">
        <Icon name="file" />
      </div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action && <div className="actions centered">{action}</div>}
    </div>
  );
}

export function categoryName(state: BudgetState, id: string): string {
  const category = state.categories.find((c) => c.id === id);
  if (!category) return 'Needs a category';
  const parent = state.categories.find((c) => c.id === category.parent);
  return parent ? `${parent.name} / ${category.name}` : category.name;
}

export function savedDuplicateIds(state: BudgetState): Set<string> {
  const counts = new Map<string, number>();
  for (const row of state.transactions)
    if (row.fingerprint) counts.set(row.fingerprint, (counts.get(row.fingerprint) || 0) + 1);
  return new Set(
    state.transactions
      .filter((row) => row.fingerprint && (counts.get(row.fingerprint) || 0) > 1)
      .map((row) => row.id),
  );
}

export function orderedCategories(state: BudgetState): Category[] {
  return state.categories
    .filter((c) => !c.parent)
    .flatMap((c) => [c, ...state.categories.filter((child) => child.parent === c.id)]);
}

export function CategoryOptions({
  state,
  kind,
  selected = '',
}: {
  state: BudgetState;
  kind: TransactionKind;
  selected?: string;
}) {
  return (
    <>
      <option value="">Needs a category</option>
      {orderedCategories(state)
        .filter(
          (c) =>
            c.kind === (kind === 'income' ? 'income' : 'expense') &&
            (!c.archived || c.id === selected),
        )
        .map((c) => (
          <option key={c.id} value={c.id}>
            {categoryName(state, c.id)}
            {c.archived ? ' (archived)' : ''}
          </option>
        ))}
    </>
  );
}

export const kindLabels: Record<TransactionKind, string> = {
  expense: 'Expense',
  income: 'Income',
  refund: 'Refund',
  transfer: 'Transfer / payment',
};
export function KindOptions() {
  return (
    <>
      {Object.entries(kindLabels).map(([id, name]) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </>
  );
}

export function monthLabel(month: string): string {
  return new Date(`${month}-15T12:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function dateLabel(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function uid() {
  return crypto.randomUUID();
}

export function ErrorText({
  message,
  recoveryAction = false,
}: {
  message: string;
  recoveryAction?: boolean;
}) {
  return message ? (
    <div className="inline-error" role="alert">
      <p>{message}</p>
      {recoveryAction && <RecoveryActions />}
    </div>
  ) : null;
}
