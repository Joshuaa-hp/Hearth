import { createContext, useContext, useEffect, useState } from 'react';
import type { UnsavedRecovery } from '../storage/backup';

export const RecoveryContext = createContext<{
  candidate: UnsavedRecovery | null;
  busy: boolean;
  canRetry: boolean;
  onExport: () => void;
  onDiscard: () => void;
}>({
  candidate: null,
  busy: false,
  canRetry: false,
  onExport: () => {},
  onDiscard: () => {},
});

export function RecoveryAction() {
  const { candidate, onExport } = useContext(RecoveryContext);
  return candidate ? (
    <button type="button" onClick={onExport}>
      Export unsaved recovery
    </button>
  ) : null;
}

export function RecoveryActions() {
  const { candidate, busy, canRetry, onExport, onDiscard } = useContext(RecoveryContext);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  useEffect(() => setConfirmDiscard(false), [candidate]);
  if (!candidate) return null;
  return (
    <div className="recovery-actions">
      <div className="actions">
        <button type="button" disabled={busy} onClick={onExport}>
          Export unsaved recovery
        </button>
        {!confirmDiscard && (
          <button
            type="button"
            className="danger-text"
            disabled={busy}
            onClick={() => setConfirmDiscard(true)}
          >
            Discard recovery copy
          </button>
        )}
      </div>
      {!canRetry && (
        <p className="small">
          The saved budget changed after this copy was captured. Export and review the recovery file
          before you replace saved data.
        </p>
      )}
      {canRetry && (
        <p className="small">
          Use the same action to try these changes again. Discard this copy before you save
          different changes.
        </p>
      )}
      {confirmDiscard && (
        <div className="recovery-discard" aria-label="Discard recovery confirmation">
          <p>
            This discards the recovery copy in memory. It does not delete the saved budget or clear
            your current edit fields. Export first if you need the failed changes.
          </p>
          <div className="actions">
            <button type="button" disabled={busy} onClick={() => setConfirmDiscard(false)}>
              Keep recovery copy
            </button>
            <button type="button" className="danger-solid" disabled={busy} onClick={onDiscard}>
              Confirm discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function RecoveryNotice() {
  const { candidate } = useContext(RecoveryContext);
  if (!candidate) return null;
  return (
    <section className="banner warning recovery-notice" aria-label="Unsaved recovery available">
      <div>
        <strong>Unsaved recovery is available.</strong>
        <p>
          The failed save is in memory. Retry it, export it, or discard this copy before saving
          different changes.
        </p>
        <p className="small">
          Captured {new Date(candidate.capturedAt).toLocaleString()}. This copy contains the changes
          from the failed save. Later edits are not included.
        </p>
      </div>
      <RecoveryActions />
    </section>
  );
}
