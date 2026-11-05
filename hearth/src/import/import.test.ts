import { describe, expect, it } from 'vitest';
import { classify, isoDate, parseCents, parseCsv } from './csv';
import { parsePdfText } from './pdf-text';
import { parseStatement, StatementReadError } from './index';

const cardCsv =
  'Transaction Date,Post Date,Description,Category,Type,Amount,Memo\n09/01/2026,09/02/2026,"MARKET, WEST",Groceries,Sale,-34.25,\n09/03/2026,09/04/2026,MERCHANT REFUND,Shopping,Return,5.00,\n09/04/2026,09/05/2026,AUTOPAY PAYMENT - THANK YOU,,Payment,100.00,\n';

describe('conservative CSV import', () => {
  it('uses posting dates, quoted merchants, refunds, and known card payments', () => {
    const result = parseCsv(cardCsv, 'card');
    expect(result.rows.map((row) => row.kind)).toEqual(['expense', 'refund', 'transfer']);
    expect(result.rows.map((row) => row.cents)).toEqual([3425, 500, 10000]);
    expect(result.rows[0]).toMatchObject({
      date: '2026-09-02',
      description: 'MARKET, WEST',
      sourceLine: 2,
      sourceOrdinal: 1,
    });
  });
  it('detects checking signs and accepts only empty overflow cells', () => {
    const result = parseCsv(
      'Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #\r\nDEBIT,09/29/2026,Payment to Chase card ending in 1234,-400.00,LOAN_PMT,600.00,,\r\nCREDIT,09/28/2026,"PAYROLL, SAMPLE",1000.25,ACH_CREDIT,1000.00,,, \r\nDEBIT,09/27/2026,STUDENT LOAN PAYMENT,-50.00,ACH_DEBIT,0.00,,\r\n',
      'card',
    );
    expect(result.accountType).toBe('bank');
    expect(result.rows.map((row) => row.kind)).toEqual(['transfer', 'income', 'expense']);
    expect(result.warnings.some((warning) => warning.includes('checking/savings'))).toBe(true);
    for (const extra of ['unexpected', ',unexpected'])
      expect(() =>
        parseCsv(
          `Date,Description,Amount\n09/01/2026,Valid,-4\n09/02/2026,Invalid,-7,${extra}\n`,
          'bank',
        ),
      ).toThrow('Row 3: More values');
  });
  it('rejects the whole preview if any row is invalid', () => {
    expect(() =>
      parseCsv('Date,Description,Amount\n09/01/2026,Valid,-4\ninvalid,Missing,-7\n', 'bank'),
    ).toThrow('Nothing imported');
    expect(() =>
      parseCsv('Date,Description,Amount\n09/01/2026,Valid,-4\n09/02/2026,,3\n', 'bank'),
    ).toThrow('Missing description');
  });
  it('handles a BOM, escaped quotes, and quoted line breaks', () => {
    const { rows } = parseCsv(
      '\uFEFFDate,Description,Amount\r\n09/01/2026,"SHOP ""WEST""\nSECOND LINE",-2.50\r\n09/02/2026,COFFEE,-3\r\n',
      'bank',
    );
    expect(rows[0].description).toBe('SHOP "WEST"\nSECOND LINE');
    expect(rows[0].rawText).toBe('09/01/2026,"SHOP ""WEST""\nSECOND LINE",-2.50');
    expect(rows[1].rawText).toBe('09/02/2026,COFFEE,-3');
    expect(rows[1].sourceLine).toBe(4);
  });
  it('exposes unread CSV source lines without returning a partial import', () => {
    try {
      parseCsv('Date,Description,Amount\n09/01/2026,Valid,-4\n09/02/2026,Unread,???\n', 'bank');
      expect.fail('The unread file must be rejected.');
    } catch (error) {
      expect(error).toBeInstanceOf(StatementReadError);
      expect((error as StatementReadError).unparsed).toEqual(['Row 3\n09/02/2026,Unread,???']);
    }
  });
  it('rejects malformed quotes and duplicate headers', () => {
    expect(() => parseCsv('Date,Description,Amount\n09/01/2026,"Broken,-2', 'bank')).toThrow(
      'incomplete',
    );
    expect(() => parseCsv('Date,Description,Amount\n09/01/2026,"Broken"text,-2', 'bank')).toThrow(
      'closing quote',
    );
    expect(() => parseCsv('Date,Description,Amount,Amount\n09/01/2026,SHOP,-2,-2', 'bank')).toThrow(
      'duplicate column',
    );
  });
  it('keeps uncertain transfers in totals and flags them for review', () => {
    const result = parseCsv(
      'Date,Description,Amount\n09/01/2026,ONLINE TRANSFER,-300\n09/01/2026,ONLINE PAYMENT TO SCHOOL,-30\n09/01/2026,WIRE TRANSFER FEE,-5\n09/01/2026,BALANCE TRANSFER FEE,-7\n',
      'bank',
    );
    expect(result.rows.map((row) => row.kind)).toEqual([
      'expense',
      'expense',
      'expense',
      'expense',
    ]);
    expect(result.rows[0].reviewReason).toBeTruthy();
    expect(result.rows[1].reviewReason).toBeTruthy();
    expect(result.rows[2].reviewReason).toBeUndefined();
    expect(classify('PAYMENT RECEIVED', 1234, 'card')).toBe('transfer');
    expect(classify('STUDENT LOAN PAYMENT', -1234, 'bank')).toBe('expense');
    expect(classify('Payment to Chase mortgage', -1234, 'bank')).toBe('expense');
    expect(classify('Payment to Chase auto loan', -1234, 'bank')).toBe('expense');
    expect(classify('Payment to Chase', -1234, 'bank')).toBe('expense');
    expect(
      parseCsv('Date,Description,Amount\n09/01/2026,Payment to Chase,-100\n', 'bank').rows[0]
        .reviewReason,
    ).toBeTruthy();
  });
  it('recognizes explicit Chase credit-card EPAY without excluding loans or fees', () => {
    const result = parseCsv(
      'Details,Posting Date,Description,Amount,Balance\nDEBIT,09/01/2026,CHASE CREDIT CRD EPAY 12345 WEB ID,-50.00,0\nDEBIT,09/02/2026,CHASE AUTO LOAN EPAY,-40.00,0\nDEBIT,09/03/2026,CHASE CREDIT CRD EPAY FEE,-3.00,0\n',
      'bank',
    );
    expect(result.rows.map((row) => row.kind)).toEqual(['transfer', 'expense', 'expense']);
  });
  it('flags explicit bank refund and reversal credits without changing their type', () => {
    const result = parseCsv(
      'Date,Description,Amount\n09/01/2026,MERCHANT REFUND,12.00\n09/02/2026,DEBIT REVERSAL,5.00\n09/03/2026,PAYROLL,100.00\n',
      'bank',
    );
    expect(result.rows.map((row) => row.kind)).toEqual(['income', 'income', 'income']);
    expect(result.rows[0].reviewReason).toContain('refund');
    expect(result.rows[1].reviewReason).toContain('refund');
    expect(result.rows[2].reviewReason).toBeUndefined();
  });
});

describe('integer amounts and calendar dates', () => {
  it('does not round amounts or accept malformed thousands separators', () => {
    expect(parseCents('(1,234.56)')).toBe(-123456);
    expect(parseCents('-$12.3')).toBe(-1230);
    for (const value of [
      'NaN',
      'Infinity',
      '0.005',
      'x',
      '1,2',
      '12,34.56',
      '1,,000',
      '1000000000.01',
    ])
      expect(() => parseCents(value)).toThrow();
  });
  it('rejects calendar overflow and handles leap years', () => {
    expect(isoDate('02/29/2024')).toBe('2024-02-29');
    for (const value of ['02/29/2026', '2026-13-01', '09/31/2026'])
      expect(() => isoDate(value)).toThrow();
  });
});

describe('PDF draft safety', () => {
  it('retains original spacing for parsed and unread PDF source lines', () => {
    const result = parsePdfText(
      '  10/01   SAMPLE SHOP  12.34  \n  10/02  UNREAD SOURCE  ',
      'card',
      '2026-10-31',
    );
    expect(result.rows[0].rawText).toBe('  10/01   SAMPLE SHOP  12.34  ');
    expect(result.unparsed).toEqual(['  10/02  UNREAD SOURCE  ']);
  });
  it('handles year rollover and retains unread dated lines', () => {
    const result = parsePdfText(
      '12/28 STORE 27.50\n01/02 RETURN -5.25\n01/03 Payment Thank You -50.00\n01/04 WRAPPED DESCRIPTION',
      'card',
      '2026-01-15',
    );
    expect(result.rows[0].date).toBe('2025-12-28');
    expect(result.rows.map((row) => row.kind)).toEqual(['expense', 'refund', 'transfer']);
    expect(result.unparsed).toHaveLength(1);
    expect(result.warnings.some((warning) => warning.includes('incomplete'))).toBe(true);
  });
  it('reads bank sections and excludes daily balances', () => {
    const result = parsePdfText(
      'DEPOSITS AND ADDITIONS\n09/01 PAYROLL 1,500.00 3,000.00\nELECTRONIC WITHDRAWALS\n09/02 UTILITY 100.00 2,900.00\nDAILY ENDING BALANCE\n09/03 2,900.00',
      'bank',
      '2026-09-30',
    );
    expect(result.rows.map((row) => [row.cents, row.kind])).toEqual([
      [150000, 'income'],
      [10000, 'expense'],
    ]);
  });
  it('does not treat a dated description as a bank section heading', () => {
    const result = parsePdfText(
      'DEPOSITS AND ADDITIONS\n10/01 REFUND OF FEES 12.00\n10/02 PAYROLL 100.00\nELECTRONIC WITHDRAWALS\n10/03 FEES FOR TRANSFER 5.00',
      'bank',
      '2026-10-31',
    );
    expect(result.rows.map((row) => [row.cents, row.kind])).toEqual([
      [1200, 'income'],
      [10000, 'income'],
      [500, 'expense'],
    ]);
  });
  it('checks independent supported statement totals and blocks a mismatch', () => {
    const text =
      'chase.com/cardhelp\nOpening/Closing Date 12/28/25 - 01/27/26\nPurchases +$34.25\nPayment, Credits -$25.00\nCash Advances $0.00\nBalance Transfers $0.00\nFees Charged $0.00\nInterest Charged $0.00\n12/29 SYNTHETIC STORE 34.25\n01/02 Payment Thank You-Mobile -20.00\n01/03 SYNTHETIC RETURN -5.00\n02/24/26';
    const result = parsePdfText(text, 'bank', '2026-09-30');
    expect(result.accountType).toBe('card');
    expect(result.rows[0].date).toBe('2025-12-29');
    expect(result.warnings.some((warning) => warning.includes('totals verified'))).toBe(true);
    expect(result.unparsed).toEqual([]);
    expect(() => parsePdfText(text.replace('STORE 34.25', 'STORE 30.00'), 'card')).toThrow(
      'do not match',
    );
    expect(
      parsePdfText(text.replace('Fees Charged $0.00', 'Fees Charged $10.00'), 'card').warnings.some(
        (warning) => warning.includes('totals verified'),
      ),
    ).toBe(false);
  });
  it('gives an actionable error for scanned or unsupported PDFs', () => {
    expect(() => parsePdfText('Scanned page', 'card', '2026-09-30')).toThrow('Use a Chase CSV');
    expect(() => parsePdfText('09/01 STORE 3.00', 'card')).toThrow('closing date');
  });
});

describe('statement boundary', () => {
  it('hashes local file bytes and supplies deterministic parser metadata', async () => {
    const preview = await parseStatement(new File([cardCsv], 'synthetic.csv'), {
      accountType: 'card',
    });
    expect(preview.fileHash).toMatch(/^[a-f0-9]{64}$/);
    expect(preview.parserVersion).toBe('hearth-csv-2.0.0');
    expect(preview.fileName).toBe('synthetic.csv');
  });
  it('honors cancellation and checks size before reading bytes', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      parseStatement(new File([cardCsv], 'synthetic.csv'), {
        accountType: 'card',
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    const file = new File(['synthetic'], 'too-large.csv');
    Object.defineProperty(file, 'size', { value: 20 * 1024 * 1024 + 1 });
    Object.defineProperty(file, 'arrayBuffer', {
      value: () => {
        throw new Error('Must not read');
      },
    });
    await expect(parseStatement(file, { accountType: 'bank' })).rejects.toThrow('20 MB');
  });
});
