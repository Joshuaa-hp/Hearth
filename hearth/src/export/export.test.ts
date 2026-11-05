import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BudgetState } from '../domain/types';
import { buildMonthCsv, buildMonthPdf, monthReport } from './index';

function state(): BudgetState {
  return {
    categories: [
      { id: 'pay', name: 'Income', kind: 'income' },
      { id: 'home', name: 'Home', kind: 'expense' },
      { id: 'food', name: 'Café and groceries', kind: 'expense', parent: 'home' },
      { id: 'unused', name: 'An unused category', kind: 'expense' },
      { id: 'archived', name: 'Historical category', kind: 'expense', archived: true },
    ],
    template: { starting: 10000, targets: { pay: 200000, home: 5000, food: 10000 } },
    months: {},
    rules: [],
    imports: [],
    notes: '',
    transactions: [
      {
        id: '1',
        date: '2026-09-01',
        description: 'Pay',
        cents: 200000,
        kind: 'income',
        category: 'pay',
        account: 'Bank',
        reviewed: true,
      },
      {
        id: '2',
        date: '2026-09-02',
        description: '=SUM(1,2)',
        cents: 15000,
        kind: 'expense',
        category: 'food',
        account: 'Bank',
        note: '+formula',
        reviewed: true,
      },
      {
        id: '3',
        date: '2026-09-03',
        description: 'Crème brûlée refund',
        cents: 2000,
        kind: 'refund',
        category: 'food',
        account: 'Bank',
      },
      {
        id: '4',
        date: '2026-09-04',
        description: 'Card payment',
        cents: 50000,
        kind: 'transfer',
        category: '',
        account: 'Bank',
      },
      {
        id: '5',
        date: '2026-09-05',
        description: 'Unknown',
        cents: 300,
        kind: 'expense',
        category: '',
        account: 'Bank',
      },
      {
        id: '6',
        date: '2026-10-01',
        description: 'Next month',
        cents: 999,
        kind: 'expense',
        category: 'food',
        account: 'Bank',
      },
    ],
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('monthly export accounting', () => {
  it('includes refunds, excludes transfers, and filters the month', () => {
    const result = monthReport(state(), '2026-09');
    expect(result.income).toBe(200000);
    expect(result.spending).toBe(13300);
    expect(result.transactions).toHaveLength(5);
    expect(result.categories.find((row) => row.id === 'food')?.actual).toBe(13000);
    expect(result.categories.find((row) => row.id === 'unused')).toBeTruthy();
    expect(result.categories.find((row) => row.id === 'archived')).toBeUndefined();
    expect(result.uncategorized).toBe(1);
  });
  it('preserves Unicode, escapes CSV quotes, and protects formula cells', () => {
    const csv = buildMonthCsv(state(), '2026-09');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"\'=SUM(1,2)"');
    expect(csv).toContain('"\'+formula"');
    expect(csv).toContain('Crème brûlée refund');
    expect(csv).toContain('"150.00","-150.00"');
    expect(csv).toContain('"500.00","0.00"');
    expect(csv).not.toContain('Next month');
    expect(csv.split('\r\n')[0]).not.toContain('Reviewed');
    expect(() => buildMonthCsv(state(), '2026-13')).toThrow('valid month');
  });
  it('uses full category paths for children with the same name', () => {
    const sample = state();
    sample.categories.push(
      { id: 'travel', name: 'Travel', kind: 'expense' },
      { id: 'home-general', name: 'General', kind: 'expense', parent: 'home' },
      { id: 'travel-general', name: 'General', kind: 'expense', parent: 'travel' },
    );
    sample.transactions[1].category = 'home-general';
    sample.transactions[2].category = 'travel-general';
    const csv = buildMonthCsv(sample, '2026-09');
    expect(csv).toContain('"Home / General"');
    expect(csv).toContain('"Travel / General"');
  });
  it('makes a PDF with local Unicode fonts and enough pages for long category names', async () => {
    vi.stubGlobal('document', { baseURI: 'http://127.0.0.1:4173/' });
    const requests: string[] = [];
    const sample = state();
    sample.categories.push({
      id: 'unicode',
      name: 'Éducation Ελληνικά Кириллица',
      kind: 'expense',
    });
    for (let index = 0; index < 85; index += 1)
      sample.categories.push({
        id: `long-${index}`,
        name: `Category ${index} with a complete name that must wrap across multiple lines without losing the final words`,
        kind: 'expense',
      });
    // Map the local font URLs to public/ without any network access.
    vi.stubGlobal('fetch', async (url: URL) => {
      requests.push(url.href);
      const bytes = await readFile(new URL(`../../public${url.pathname}`, import.meta.url));
      return {
        ok: true,
        arrayBuffer: async () =>
          bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      };
    });
    const blob = await buildMonthPdf(sample, '2026-09');
    if (process.env.HEARTH_PDF_QA === '1') {
      const folder = new URL('../../../tmp/pdfs/', import.meta.url);
      await mkdir(folder, { recursive: true });
      await writeFile(
        new URL('hearth-v2-report-qa.pdf', folder),
        new Uint8Array(await blob.arrayBuffer()),
      );
    }
    expect(blob.type).toBe('application/pdf');
    const binary = new TextDecoder('latin1').decode(await blob.arrayBuffer());
    expect(binary.startsWith('%PDF-')).toBe(true);
    const pages = /\/Type \/Pages\s*\/Kids\s*\[[^\]]*\]\s*\/Count (\d+)/.exec(binary);
    expect(Number(pages?.[1])).toBeGreaterThan(2);
    expect(requests).toHaveLength(2);
    expect(requests.every((url) => url.startsWith('http://127.0.0.1:4173/fonts/'))).toBe(true);
  });
  it('refuses a missing glyph rather than corrupting a name', async () => {
    const sample = state();
    sample.categories.push({ id: 'unsupported', name: 'Unsupported 😀', kind: 'expense' });
    await expect(buildMonthPdf(sample, '2026-09')).rejects.toThrow('outside the local PDF font');
  });
});
