export interface RuntimeFeatures {
  HTMLDialogElement?: { prototype: { showModal?: unknown; close?: unknown } };
  structuredClone?: unknown;
  Array: { prototype: { at?: unknown } };
  crypto?: {
    getRandomValues?: unknown;
    randomUUID?: unknown;
    subtle?: {
      digest?: unknown;
      importKey?: unknown;
      deriveKey?: unknown;
      encrypt?: unknown;
      decrypt?: unknown;
    };
  };
  Worker?: unknown;
  ReadableStream?: unknown;
  TextEncoder?: unknown;
  TextDecoder?: unknown;
  Blob?: { prototype: { arrayBuffer?: unknown; text?: unknown } };
  AbortSignal?: { prototype: { throwIfAborted?: unknown } };
}

const UPDATE_MESSAGE =
  'Update your browser or install a newer version of Hearth. This device does not support a required feature.';

/** Run before importing App or opening the budget repository. */
export function checkRuntimeSupport(runtime: RuntimeFeatures = globalThis): {
  supported: boolean;
  message: string;
} {
  const methods = [
    runtime.HTMLDialogElement?.prototype.showModal,
    runtime.HTMLDialogElement?.prototype.close,
    runtime.structuredClone,
    runtime.Array.prototype.at,
    runtime.crypto?.getRandomValues,
    runtime.crypto?.randomUUID,
    runtime.crypto?.subtle?.digest,
    runtime.crypto?.subtle?.importKey,
    runtime.crypto?.subtle?.deriveKey,
    runtime.crypto?.subtle?.encrypt,
    runtime.crypto?.subtle?.decrypt,
    runtime.Worker,
    runtime.ReadableStream,
    runtime.TextEncoder,
    runtime.TextDecoder,
    runtime.Blob?.prototype.arrayBuffer,
    runtime.Blob?.prototype.text,
    runtime.AbortSignal?.prototype.throwIfAborted,
  ];
  const supported = methods.every((method) => typeof method === 'function');
  return { supported, message: supported ? '' : UPDATE_MESSAGE };
}

export function renderRuntimeFailure(root: HTMLElement, message: string): void {
  const main = document.createElement('main');
  main.className = 'welcome';
  const card = document.createElement('section');
  card.className = 'welcome-card';
  const title = document.createElement('h1');
  title.textContent = 'Update Hearth';
  const instructions = document.createElement('p');
  instructions.textContent = message;
  const privacy = document.createElement('p');
  privacy.textContent = 'Your saved budget has not been changed.';
  card.append(title, instructions, privacy);
  main.append(card);
  root.textContent = '';
  root.append(main);
}
