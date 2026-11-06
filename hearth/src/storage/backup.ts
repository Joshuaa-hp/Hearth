import type { BudgetSnapshot } from '../domain/types';
import {
  isUnsavedRecovery,
  parseRecoveryDocument,
  validateUnsavedRecovery,
} from './recovery-document';
import type { RecoveryDocument, UnsavedRecovery } from './recovery-document';
export { createUnsavedRecovery, isUnsavedRecovery } from './recovery-document';
export type { RecoveryDocument, UnsavedRecovery } from './recovery-document';
import {
  knownFields,
  MAX_STATE_BYTES,
  migrateBackup,
  record,
  text,
  ValidationError,
} from '../domain/validation';

const ITERATIONS = 600_000;
const MAX_BACKUP_BYTES = MAX_STATE_BYTES + 1024;
const GCM_TAG_BYTES = 16;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

interface EncryptedEnvelope {
  format: 'hearth-encrypted-backup';
  version: 1;
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

function base64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

function unbase64(
  value: unknown,
  label: string,
  length?: number,
  maxBytes = MAX_BACKUP_BYTES,
): Uint8Array<ArrayBuffer> {
  const byteLimit = length ?? maxBytes;
  const encoded = text(value, label, Math.ceil(byteLimit / 3) * 4);
  if (encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))
    throw new ValidationError(`Invalid ${label.toLowerCase()}.`);
  let binary: string;
  try {
    binary = atob(encoded);
  } catch {
    throw new ValidationError(`Invalid ${label.toLowerCase()}.`);
  }
  if (binary.length > byteLimit || (length !== undefined && binary.length !== length))
    throw new ValidationError(`Invalid ${label.toLowerCase()} length.`);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function cryptoApi(): SubtleCrypto {
  if (!globalThis.crypto?.subtle)
    throw new ValidationError(
      'Encrypted recovery files need a secure browser context. Use localhost or HTTPS.',
    );
  return crypto.subtle;
}

async function derive(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<CryptoKey> {
  text(passphrase, 'Passphrase', 1024);
  const subtle = cryptoApi();
  const material = await subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function authenticatedHeader(
  envelope: Omit<EncryptedEnvelope, 'ciphertext'>,
): Uint8Array<ArrayBuffer> {
  return encoder.encode(
    JSON.stringify({
      format: envelope.format,
      version: envelope.version,
      cipher: envelope.cipher,
      kdf: envelope.kdf,
      iterations: envelope.iterations,
      salt: envelope.salt,
      iv: envelope.iv,
    }),
  );
}

async function encodeWithLimit(
  document: RecoveryDocument,
  passphrase: string | undefined,
  maxBytes: number,
): Promise<string> {
  const validated = parseRecoveryDocument(document);
  const plain = JSON.stringify(
    isUnsavedRecovery(validated) ? validated : { format: 'hearth-budget-v2', ...validated },
  );
  const bytes = encoder.encode(plain);
  if (bytes.length > maxBytes)
    throw new ValidationError('This recovery file exceeds the supported size limit.');
  if (passphrase === undefined) return plain;
  if (passphrase.length < 12)
    throw new ValidationError('Use a recovery passphrase with at least 12 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const header: Omit<EncryptedEnvelope, 'ciphertext'> = {
    format: 'hearth-encrypted-backup',
    version: 1,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    salt: base64(salt),
    iv: base64(iv),
  };
  const key = await derive(passphrase, salt, ITERATIONS);
  const ciphertext = await cryptoApi().encrypt(
    { name: 'AES-GCM', iv, additionalData: authenticatedHeader(header), tagLength: 128 },
    key,
    bytes,
  );
  return JSON.stringify({ ...header, ciphertext: base64(new Uint8Array(ciphertext)) });
}

async function decodeWithLimit(
  input: string,
  passphrase: string | undefined,
  maxBytes: number,
): Promise<RecoveryDocument> {
  if (typeof input !== 'string' || input.length > maxBytes * 2 + 2048)
    throw new ValidationError('This recovery file exceeds the supported size limit.');
  let value: unknown;
  try {
    value = JSON.parse(input);
  } catch {
    throw new ValidationError('This recovery file is not valid JSON.');
  }
  const object = record(value, 'Recovery file');
  if (object.format !== 'hearth-encrypted-backup') {
    if (encoder.encode(input).byteLength > maxBytes)
      throw new ValidationError('The recovery file exceeds the supported size limit.');
    return parseRecoveryDocument(object);
  }
  knownFields(
    object,
    ['format', 'version', 'cipher', 'kdf', 'iterations', 'salt', 'iv', 'ciphertext'],
    'Encrypted recovery file',
  );
  if (object.version !== 1 || object.cipher !== 'AES-256-GCM' || object.kdf !== 'PBKDF2-SHA256')
    throw new ValidationError('This encrypted recovery format is not supported.');
  if (
    typeof object.iterations !== 'number' ||
    !Number.isSafeInteger(object.iterations) ||
    object.iterations < 100_000 ||
    object.iterations > 2_000_000
  )
    throw new ValidationError('This recovery file has invalid key settings.');
  if (!passphrase) throw new ValidationError('Enter the recovery file passphrase.');
  const salt = unbase64(object.salt, 'Salt', 16),
    iv = unbase64(object.iv, 'IV', 12),
    ciphertext = unbase64(object.ciphertext, 'Ciphertext', undefined, maxBytes + GCM_TAG_BYTES);
  if (ciphertext.length < GCM_TAG_BYTES)
    throw new ValidationError('The encrypted recovery file is incomplete.');
  const header: Omit<EncryptedEnvelope, 'ciphertext'> = {
    format: 'hearth-encrypted-backup',
    version: 1,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: object.iterations,
    salt: object.salt as string,
    iv: object.iv as string,
  };
  let plain: ArrayBuffer;
  try {
    const key = await derive(passphrase, salt, object.iterations);
    plain = await cryptoApi().decrypt(
      { name: 'AES-GCM', iv, additionalData: authenticatedHeader(header), tagLength: 128 },
      key,
      ciphertext,
    );
  } catch {
    throw new ValidationError('The passphrase is incorrect, or the recovery file changed.');
  }
  if (plain.byteLength > maxBytes)
    throw new ValidationError('The recovery file exceeds the supported size limit.');
  try {
    return parseRecoveryDocument(JSON.parse(decoder.decode(plain)));
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError('The decrypted recovery file is not valid budget data.');
  }
}

/** A bounded codec also permits small, real boundary tests without large fixtures. */
export function createBackupCodec(maxPlaintextBytes = MAX_BACKUP_BYTES) {
  if (
    !Number.isSafeInteger(maxPlaintextBytes) ||
    maxPlaintextBytes < 1 ||
    maxPlaintextBytes > MAX_BACKUP_BYTES
  )
    throw new ValidationError('Invalid recovery file size limit.');
  return {
    async encodeBackup(snapshot: BudgetSnapshot, passphrase?: string) {
      return encodeWithLimit(migrateBackup(snapshot), passphrase, maxPlaintextBytes);
    },
    async decodeBackup(input: string, passphrase?: string): Promise<BudgetSnapshot> {
      const document = await decodeWithLimit(input, passphrase, maxPlaintextBytes);
      if (isUnsavedRecovery(document))
        throw new ValidationError('Use the restore flow for an unsaved recovery file.');
      return document;
    },
    async encodeUnsavedRecovery(document: UnsavedRecovery, passphrase?: string) {
      return encodeWithLimit(validateUnsavedRecovery(document), passphrase, maxPlaintextBytes);
    },
    decodeRecoveryDocument: (input: string, passphrase?: string) =>
      decodeWithLimit(input, passphrase, maxPlaintextBytes),
  };
}

const defaultCodec = createBackupCodec();
export const encodeBackup = defaultCodec.encodeBackup;
export const decodeBackup = defaultCodec.decodeBackup;
export const encodeUnsavedRecovery = defaultCodec.encodeUnsavedRecovery;
export const decodeRecoveryDocument = defaultCodec.decodeRecoveryDocument;
