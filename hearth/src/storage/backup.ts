import type { BudgetSnapshot } from '../domain/types';
import { knownFields, migrateBackup, record, text, ValidationError } from '../domain/validation';

const ITERATIONS = 600_000;
const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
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
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

function unbase64(value: unknown, label: string, length?: number): Uint8Array<ArrayBuffer> {
  const encoded = text(value, label, MAX_BACKUP_BYTES * 2);
  if (encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new ValidationError(`Invalid ${label.toLowerCase()}.`);
  let binary: string;
  try { binary = atob(encoded); } catch { throw new ValidationError(`Invalid ${label.toLowerCase()}.`); }
  if (binary.length > MAX_BACKUP_BYTES || (length !== undefined && binary.length !== length)) throw new ValidationError(`Invalid ${label.toLowerCase()} length.`);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function cryptoApi(): SubtleCrypto {
  if (!globalThis.crypto?.subtle) throw new ValidationError('Encrypted recovery files need a secure browser context. Use localhost or HTTPS.');
  return crypto.subtle;
}

async function derive(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  text(passphrase, 'Passphrase', 1024);
  const subtle = cryptoApi();
  const material = await subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function authenticatedHeader(envelope: Omit<EncryptedEnvelope, 'ciphertext'>): Uint8Array<ArrayBuffer> {
  return encoder.encode(JSON.stringify({ format: envelope.format, version: envelope.version, cipher: envelope.cipher, kdf: envelope.kdf, iterations: envelope.iterations, salt: envelope.salt, iv: envelope.iv }));
}

export async function encodeBackup(snapshot: BudgetSnapshot, passphrase?: string): Promise<string> {
  const validated = migrateBackup(snapshot);
  const plain = JSON.stringify({ format: 'hearth-budget-v2', ...validated });
  const bytes = encoder.encode(plain);
  if (bytes.length > MAX_BACKUP_BYTES) throw new ValidationError('This recovery file exceeds the 64 MB limit.');
  if (passphrase === undefined) return plain;
  if (passphrase.length < 12) throw new ValidationError('Use a recovery passphrase with at least 12 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const header: Omit<EncryptedEnvelope, 'ciphertext'> = { format: 'hearth-encrypted-backup', version: 1, cipher: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iterations: ITERATIONS, salt: base64(salt), iv: base64(iv) };
  const key = await derive(passphrase, salt, ITERATIONS);
  const ciphertext = await cryptoApi().encrypt({ name: 'AES-GCM', iv, additionalData: authenticatedHeader(header), tagLength: 128 }, key, bytes);
  return JSON.stringify({ ...header, ciphertext: base64(new Uint8Array(ciphertext)) });
}

export async function decodeBackup(input: string, passphrase?: string): Promise<BudgetSnapshot> {
  if (typeof input !== 'string' || input.length > MAX_BACKUP_BYTES * 2) throw new ValidationError('Choose a recovery file smaller than 128 MB.');
  let value: unknown;
  try { value = JSON.parse(input); } catch { throw new ValidationError('This recovery file is not valid JSON.'); }
  const object = record(value, 'Recovery file');
  if (object.format !== 'hearth-encrypted-backup') {
    if (encoder.encode(input).byteLength > MAX_BACKUP_BYTES) throw new ValidationError('The recovery file exceeds the 64 MB limit.');
    return migrateBackup(object);
  }
  knownFields(object, ['format', 'version', 'cipher', 'kdf', 'iterations', 'salt', 'iv', 'ciphertext'], 'Encrypted recovery file');
  if (object.version !== 1 || object.cipher !== 'AES-256-GCM' || object.kdf !== 'PBKDF2-SHA256') throw new ValidationError('This encrypted recovery format is not supported.');
  if (typeof object.iterations !== 'number' || !Number.isSafeInteger(object.iterations) || object.iterations < 100_000 || object.iterations > 2_000_000) throw new ValidationError('This recovery file has invalid key settings.');
  if (!passphrase) throw new ValidationError('Enter the recovery file passphrase.');
  const salt = unbase64(object.salt, 'Salt', 16), iv = unbase64(object.iv, 'IV', 12), ciphertext = unbase64(object.ciphertext, 'Ciphertext');
  if (ciphertext.length < 16) throw new ValidationError('The encrypted recovery file is incomplete.');
  const header: Omit<EncryptedEnvelope, 'ciphertext'> = { format: 'hearth-encrypted-backup', version: 1, cipher: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iterations: object.iterations, salt: object.salt as string, iv: object.iv as string };
  let plain: ArrayBuffer;
  try {
    const key = await derive(passphrase, salt, object.iterations);
    plain = await cryptoApi().decrypt({ name: 'AES-GCM', iv, additionalData: authenticatedHeader(header), tagLength: 128 }, key, ciphertext);
  } catch { throw new ValidationError('The passphrase is incorrect, or the recovery file changed.'); }
  if (plain.byteLength > MAX_BACKUP_BYTES) throw new ValidationError('The recovery file exceeds the 64 MB limit.');
  try { return migrateBackup(JSON.parse(decoder.decode(plain))); }
  catch (error) { if (error instanceof ValidationError) throw error; throw new ValidationError('The decrypted recovery file is not valid budget data.'); }
}
