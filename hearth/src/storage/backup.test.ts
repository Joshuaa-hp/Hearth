import { describe, expect, it } from 'vitest';
import { createEmptyState } from '../domain/budget';
import type { BudgetSnapshot } from '../domain/types';
import { createBackupCodec, decodeBackup, encodeBackup } from './backup';

const snapshot = (): BudgetSnapshot => ({
  schemaVersion: 2,
  revision: 4,
  savedAt: '2026-11-03T10:00:00.000Z',
  state: { ...createEmptyState(), notes: 'Synthetic private note' },
});
const passphrase = 'synthetic recovery passphrase';

describe('portable recovery files', () => {
  it('round trips a plain v2 file and migrates a v1 file', async () => {
    expect(await decodeBackup(await encodeBackup(snapshot()))).toEqual(snapshot());
    const legacy = await decodeBackup(
      JSON.stringify({ format: 'hearth-budget-v1', revision: 5, state: createEmptyState() }),
    );
    expect(legacy.schemaVersion).toBe(2);
    expect(legacy.revision).toBe(5);
  });

  it('encrypts a file and uses fresh random salt and IV values', async () => {
    const first = await encodeBackup(snapshot(), passphrase),
      second = await encodeBackup(snapshot(), passphrase);
    expect(first).not.toContain('Synthetic private note');
    expect(JSON.parse(first).salt).not.toBe(JSON.parse(second).salt);
    expect(JSON.parse(first).iv).not.toBe(JSON.parse(second).iv);
    expect(await decodeBackup(first, passphrase)).toEqual(snapshot());
  });

  it('rejects wrong passwords and authenticated metadata or ciphertext changes', async () => {
    const encrypted = await encodeBackup(snapshot(), passphrase);
    await expect(decodeBackup(encrypted, 'incorrect recovery passphrase')).rejects.toThrow(
      /incorrect/,
    );
    const metadata = JSON.parse(encrypted);
    metadata.iterations += 1;
    await expect(decodeBackup(JSON.stringify(metadata), passphrase)).rejects.toThrow(/incorrect/);
    const ciphertext = JSON.parse(encrypted);
    ciphertext.ciphertext = `${ciphertext.ciphertext[0] === 'A' ? 'B' : 'A'}${ciphertext.ciphertext.slice(1)}`;
    await expect(decodeBackup(JSON.stringify(ciphertext), passphrase)).rejects.toThrow(/incorrect/);
  });

  it('bounds malicious key settings before deriving a key', async () => {
    const invalid = {
      format: 'hearth-encrypted-backup',
      version: 1,
      cipher: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations: 9_000_000_000,
      salt: '',
      iv: '',
      ciphertext: '',
    };
    await expect(decodeBackup(JSON.stringify(invalid), passphrase)).rejects.toThrow(/key settings/);
    await expect(encodeBackup(snapshot(), 'short')).rejects.toThrow(/12 characters/);
    await expect(encodeBackup(snapshot(), '')).rejects.toThrow(/12 characters/);
  });

  it('rejects unsupported envelope fields and malformed ciphertext', async () => {
    const envelope = JSON.parse(await encodeBackup(snapshot(), passphrase));
    await expect(
      decodeBackup(JSON.stringify({ ...envelope, futureKey: 'data' }), passphrase),
    ).rejects.toThrow(/unsupported fields/);
    await expect(
      decodeBackup(JSON.stringify({ ...envelope, iv: 'AAAA' }), passphrase),
    ).rejects.toThrow(/length/);
    await expect(
      decodeBackup(JSON.stringify({ ...envelope, ciphertext: '!!!=' }), passphrase),
    ).rejects.toThrow(/ciphertext/);
  });

  it('restores an encrypted file at the exact plaintext limit including its authentication tag', async () => {
    const plain = await encodeBackup(snapshot());
    const limit = new TextEncoder().encode(plain).byteLength;
    const codec = createBackupCodec(limit);
    const encrypted = await codec.encodeBackup(snapshot(), passphrase);
    expect(atob(JSON.parse(encrypted).ciphertext).length).toBe(limit + 16);
    expect(await codec.decodeBackup(encrypted, passphrase)).toEqual(snapshot());
    await expect(
      createBackupCodec(limit - 1).decodeBackup(encrypted, passphrase),
    ).rejects.toThrow();
    await expect(createBackupCodec(limit - 1).encodeBackup(snapshot(), passphrase)).rejects.toThrow(
      /size limit/,
    );
  });
});
