import { describe, expect, it } from 'vitest';
import { checkRuntimeSupport } from './runtime';
import type { RuntimeFeatures } from './runtime';

function supported(): RuntimeFeatures {
  const method = () => {};
  return {
    HTMLDialogElement: { prototype: { showModal: method, close: method } },
    structuredClone: method,
    Array: { prototype: { at: method } },
    crypto: {
      getRandomValues: method,
      randomUUID: method,
      subtle: {
        digest: method,
        importKey: method,
        deriveKey: method,
        encrypt: method,
        decrypt: method,
      },
    },
    Worker: method,
    ReadableStream: method,
    TextEncoder: method,
    TextDecoder: method,
    Blob: { prototype: { arrayBuffer: method, text: method } },
    AbortSignal: { prototype: { throwIfAborted: method } },
  };
}

describe('pre-app runtime boundary', () => {
  it('accepts the required runtime without requiring newer PDF-specific APIs', () => {
    expect(checkRuntimeSupport(supported())).toEqual({ supported: true, message: '' });
  });
  it('blocks the budget before initialization when a required browser feature is absent', () => {
    const cases: RuntimeFeatures[] = [];
    for (const field of [
      'HTMLDialogElement',
      'structuredClone',
      'Worker',
      'ReadableStream',
      'TextEncoder',
      'TextDecoder',
      'Blob',
      'AbortSignal',
    ] as const) {
      const runtime = supported();
      runtime[field] = undefined;
      cases.push(runtime);
    }
    const oldArray = supported();
    oldArray.Array.prototype.at = undefined;
    cases.push(oldArray);
    const noCrypto = supported();
    noCrypto.crypto = undefined;
    cases.push(noCrypto);
    const noSubtle = supported();
    noSubtle.crypto!.subtle = undefined;
    cases.push(noSubtle);
    for (const field of ['digest', 'importKey', 'deriveKey', 'encrypt', 'decrypt'] as const) {
      const runtime = supported();
      runtime.crypto!.subtle![field] = undefined;
      cases.push(runtime);
    }
    for (const runtime of cases) {
      expect(checkRuntimeSupport(runtime).supported).toBe(false);
      expect(checkRuntimeSupport(runtime).message).toContain('Update');
    }
  });
});
