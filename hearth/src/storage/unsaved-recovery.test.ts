import { describe, expect, it } from 'vitest';
import { createEmptyState } from '../domain/budget';
import {
  createBackupCodec,
  createUnsavedRecovery,
  decodeBackup,
  decodeRecoveryDocument,
  encodeBackup,
  encodeUnsavedRecovery,
  isUnsavedRecovery,
} from './backup';
import type { UnsavedRecovery } from './backup';

const capturedAt = '2026-11-03T10:00:00.000Z';
const passphrase = 'synthetic candidate password';
const candidate = () =>
  createUnsavedRecovery({ ...createEmptyState(), notes: 'Unsaved synthetic edit' }, 4, capturedAt);

describe('honest recovery documents for unsaved candidates', () => {
  it('copies the validated candidate without a saved revision or saved time', () => {
    const state = createEmptyState();
    state.notes = 'Pending edit';
    const recovery = createUnsavedRecovery(state, 4, capturedAt);
    state.notes = 'Later edit';
    expect(recovery).toMatchObject({
      format: 'hearth-unsaved-recovery-v1',
      schemaVersion: 2,
      capturedAt,
      baseRevision: 4,
    });
    expect(recovery.state.notes).toBe('Pending edit');
    expect(recovery).not.toHaveProperty('revision');
    expect(recovery).not.toHaveProperty('savedAt');
    expect(createUnsavedRecovery(createEmptyState(), null, capturedAt).baseRevision).toBeNull();
  });

  it('round trips plain and encrypted candidates through the shared protected envelope', async () => {
    const plain = await encodeUnsavedRecovery(candidate());
    expect(await decodeRecoveryDocument(plain)).toEqual(candidate());
    expect(isUnsavedRecovery(await decodeRecoveryDocument(plain))).toBe(true);
    const encrypted = await encodeUnsavedRecovery(candidate(), passphrase);
    expect(encrypted).not.toContain('Unsaved synthetic edit');
    expect(await decodeRecoveryDocument(encrypted, passphrase)).toEqual(candidate());
    await expect(decodeRecoveryDocument(encrypted, 'incorrect candidate password')).rejects.toThrow(
      /incorrect/,
    );
  });

  it('does not label a candidate as a saved backup', async () => {
    await expect(decodeBackup(await encodeUnsavedRecovery(candidate()))).rejects.toThrow(
      /unsaved recovery/,
    );
    const snapshot = {
      schemaVersion: 2 as const,
      revision: 4,
      savedAt: capturedAt,
      state: createEmptyState(),
    };
    expect(isUnsavedRecovery(await decodeRecoveryDocument(await encodeBackup(snapshot)))).toBe(
      false,
    );
  });

  it('rejects unsupported state, invalid metadata, and fake saved metadata', async () => {
    const invalidState = { ...candidate(), state: { ...candidate().state, futureAccounts: [] } };
    await expect(decodeRecoveryDocument(JSON.stringify(invalidState))).rejects.toThrow(/structure/);
    await expect(
      decodeRecoveryDocument(JSON.stringify({ ...candidate(), schemaVersion: 3 })),
    ).rejects.toThrow(/unsupported/);
    await expect(
      decodeRecoveryDocument(JSON.stringify({ ...candidate(), baseRevision: -1 })),
    ).rejects.toThrow(/revision/);
    await expect(
      decodeRecoveryDocument(JSON.stringify({ ...candidate(), capturedAt: 'invalid' })),
    ).rejects.toThrow(/time/);
    await expect(
      decodeRecoveryDocument(JSON.stringify({ ...candidate(), savedAt: capturedAt })),
    ).rejects.toThrow(/unsupported fields/);
    await expect(
      encodeUnsavedRecovery({ ...candidate(), schemaVersion: 99 } as unknown as UnsavedRecovery),
    ).rejects.toThrow(/unsupported/);
  });

  it('keeps the exact encrypted size boundary for unsaved documents', async () => {
    const plain = await encodeUnsavedRecovery(candidate());
    const limit = new TextEncoder().encode(plain).byteLength;
    const codec = createBackupCodec(limit);
    const encrypted = await codec.encodeUnsavedRecovery(candidate(), passphrase);
    expect(atob(JSON.parse(encrypted).ciphertext).length).toBe(limit + 16);
    expect(await codec.decodeRecoveryDocument(encrypted, passphrase)).toEqual(candidate());
    await expect(
      createBackupCodec(limit - 1).decodeRecoveryDocument(encrypted, passphrase),
    ).rejects.toThrow();
  });
});
