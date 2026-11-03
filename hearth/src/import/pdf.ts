import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { MAX_IMPORT_BYTES } from './csv';
import { parsePdfText } from './pdf-text';
import type { AccountType, ParseResult } from './types';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function parsePdf(data: ArrayBuffer, accountType: AccountType, statementEnd?: string, signal?: AbortSignal): Promise<ParseResult> {
  signal?.throwIfAborted();
  if (data.byteLength > MAX_IMPORT_BYTES) throw new Error('Use a statement smaller than 20 MB.');
  const localAssets = new URL('pdfjs/', document.baseURI);
  const task = pdfjs.getDocument({
    data: new Uint8Array(data), password: '', isEvalSupported: false,
    cMapUrl: new URL('cmaps/', localAssets).href, cMapPacked: true,
    standardFontDataUrl: new URL('standard_fonts/', localAssets).href,
    wasmUrl: new URL('wasm/', localAssets).href,
    useSystemFonts: false, disableFontFace: true, stopAtErrors: true, verbosity: 0,
  });
  const abort = () => { void task.destroy(); };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const pdf = await task.promise;
    signal?.throwIfAborted();
    if (pdf.numPages > 100) throw new Error('Use a statement with at most 100 pages.');
    const pages: string[] = [];
    let textSize = 0;
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal?.throwIfAborted();
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const lines: { y: number; pieces: { x: number; text: string }[] }[] = [];
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const y = item.transform[5];
        let line = lines.find((candidate) => Math.abs(candidate.y - y) <= 2);
        if (!line) { line = { y, pieces: [] }; lines.push(line); }
        line.pieces.push({ x: item.transform[4], text: item.str });
      }
      const text = lines.sort((a, b) => b.y - a.y)
        .map((line) => line.pieces.sort((a, b) => a.x - b.x).map((piece) => piece.text).join(' ').replace(/\s+/g, ' ').trim())
        .join('\n');
      textSize += text.length;
      if (textSize > 2_000_000) throw new Error('The extracted PDF text is too large. Use a CSV statement.');
      pages.push(text);
      page.cleanup();
    }
    signal?.throwIfAborted();
    return parsePdfText(pages.join('\n'), accountType, statementEnd);
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new Error('This PDF requires an opening password. Use CSV or an unlocked local copy.');
    }
    if (error instanceof Error && !['InvalidPDFException', 'UnknownErrorException', 'MissingPDFException'].includes(error.name)) throw error;
    throw new Error('This PDF could not be read. Try a Chase CSV download.');
  } finally {
    signal?.removeEventListener('abort', abort);
    await task.destroy();
  }
}
