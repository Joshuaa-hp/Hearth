import { MAX_IMPORT_BYTES, parseCsv } from './csv';
import type { ParseOptions, StatementPreview } from './types';

export { parseCsv, parseCents, isoDate, classify } from './csv';
export { parsePdfText } from './pdf-text';
export type * from './types';
export { StatementReadError } from './types';

export async function parseStatement(file: File, options: ParseOptions): Promise<StatementPreview> {
  options.signal?.throwIfAborted();
  if (!file.size) throw new Error('Choose a statement that is not empty.');
  if (file.size > MAX_IMPORT_BYTES) throw new Error('Use a statement smaller than 20 MB.');
  const extension = file.name.toLowerCase().split('.').pop();
  if (extension !== 'csv' && extension !== 'pdf') throw new Error('Choose a CSV or PDF statement.');
  const data = await file.arrayBuffer();
  options.signal?.throwIfAborted();
  const digest = await crypto.subtle.digest('SHA-256', data);
  const fileHash = Array.from(new Uint8Array(digest), (value) =>
    value.toString(16).padStart(2, '0'),
  ).join('');
  options.signal?.throwIfAborted();
  let result;
  if (extension === 'csv') {
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    } catch {
      text = new TextDecoder('windows-1252').decode(data);
    }
    result = parseCsv(text, options.accountType);
  } else {
    const { parsePdf } = await import('./pdf');
    result = await parsePdf(data, options.accountType, options.statementEnd, options.signal);
  }
  options.signal?.throwIfAborted();
  return {
    ...result,
    fileHash,
    fileName: file.name.slice(0, 240),
    parserVersion: extension === 'csv' ? 'hearth-csv-2.0.0' : 'hearth-pdf-2.0.0',
  };
}
