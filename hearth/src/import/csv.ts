import type { AccountType, ImportKind, ParseResult, ParsedRow } from './types';
import { StatementReadError } from './types';

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 25_000;

export function parseCents(value: string): number {
  let raw = value.trim().replace(/^\$/, '');
  if (/^\(.*\)$/.test(raw)) raw = `-${raw.slice(1, -1).replace(/^\$/, '')}`;
  raw = raw.replace(/^(-|\+)\$/, '$1');
  if (!/^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?|\.\d{1,2})$/.test(raw)) {
    throw new Error('Enter an amount with at most two decimal places.');
  }
  raw = raw.replace(/,/g, '');
  const negative = raw.startsWith('-');
  const [whole, fraction = ''] = raw.replace(/^[+-]/, '').split('.');
  const result = Number(whole || '0') * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(result) || result > 100_000_000_000)
    throw new Error('Amount is too large.');
  return negative ? -result : result;
}

export function isoDate(value: string): string {
  const raw = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(raw);
  if (!iso && !us) throw new Error('Use a valid date in MM/DD/YYYY or YYYY-MM-DD format.');
  let year = Number(iso ? iso[1] : us![3]);
  if (us?.[3].length === 2) year += year >= 69 ? 1900 : 2000;
  const month = Number(iso ? iso[2] : us![1]);
  const day = Number(iso ? iso[3] : us![2]);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  if (
    year < 1 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error('Use a valid calendar date.');
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function classify(
  description: string,
  signedCents: number,
  accountType: AccountType,
): ImportKind {
  const fee = /\bfee\b|\binterest\b/i.test(description);
  const cardPayment =
    accountType === 'card'
      ? /payment (?:thank you|received)|autopay payment|automatic payment.*thank you|online payment.*thank you/i.test(
          description,
        )
      : /payment to chase\s+(?:credit\s+(?:card|crd)|card)\b|payment to .*\b(?:credit card|card ending)\b|chase (?:credit crd|credit card|card).*(?:pmt|payment|autopay|\bepay\b)/i.test(
          description,
        );
  if (cardPayment && !fee) {
    return 'transfer';
  }
  if (signedCents < 0) return 'expense';
  return accountType === 'card' ? 'refund' : 'income';
}

export function reviewReason(description: string, kind: ImportKind): string | undefined {
  if (
    kind !== 'transfer' &&
    !/\bfee\b|\binterest\b/i.test(description) &&
    /transfer|\bxfer\b|online payment|payment received|payment to chase/i.test(description)
  ) {
    return 'Check this transaction type. Its description can refer to a transfer or an ordinary payment.';
  }
  if (kind === 'income' && /\brefund(?:ed)?\b|\breversal\b|\breversed\b/i.test(description)) {
    return 'Check this credit. It can be income or a refund that reduces spending.';
  }
  return undefined;
}

interface CsvRecord {
  cells: string[];
  line: number;
  rawText: string;
}

/** Read quoted fields, escaped quotes, CRLF, and quoted line breaks. */
function csvRecords(text: string): CsvRecord[] {
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let closed = false;
  let line = 1;
  let recordLine = 1;
  let recordStart = 0;
  const addRecord = (end: number) => {
    cells.push(cell);
    if (cells.some((value) => value.trim()))
      records.push({ cells, line: recordLine, rawText: content.slice(recordStart, end) });
    cells = [];
    cell = '';
    closed = false;
    recordLine = line + 1;
    if (records.length > MAX_IMPORT_ROWS + 1)
      throw new Error(`Use a CSV with at most ${MAX_IMPORT_ROWS.toLocaleString('en-US')} rows.`);
  };
  const content = text.replace(/^\uFEFF/, '');
  function syntaxError(message: string, position: number): never {
    const end = content.indexOf('\n', position);
    throw new StatementReadError(message, [
      `Source from line ${recordLine}\n${content.slice(recordStart, end < 0 ? content.length : end)}`,
    ]);
  }
  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];
    if (quoted) {
      if (character === '"') {
        if (content[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        cell += character;
        if (character === '\n' || (character === '\r' && content[index + 1] !== '\n')) line += 1;
      }
      continue;
    }
    if (character === '"') {
      if (cell || closed)
        syntaxError(`Row ${line}: A quote is outside a quoted field. Nothing imported.`, index);
      quoted = true;
    } else if (character === ',') {
      cells.push(cell);
      cell = '';
      closed = false;
    } else if (character === '\n' || character === '\r') {
      const recordEnd = index;
      if (character === '\r' && content[index + 1] === '\n') index += 1;
      addRecord(recordEnd);
      recordStart = index + 1;
      line += 1;
    } else if (closed) {
      if (!/\s/.test(character))
        syntaxError(`Row ${line}: Text follows a closing quote. Nothing imported.`, index);
    } else cell += character;
  }
  if (quoted)
    syntaxError(
      `Row ${recordLine}: A quoted field is incomplete. Nothing imported.`,
      content.length,
    );
  if (cell || cells.length) addRecord(content.length);
  return records;
}

export function parseCsv(text: string, selectedType: AccountType): ParseResult {
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES)
    throw new Error('Use a statement smaller than 20 MB.');
  const records = csvRecords(text);
  const header = records.shift();
  if (!header) throw new Error('The CSV has no header row.');
  const names = header.cells.map((cell) => cell.trim().toLowerCase());
  const nonempty = names.filter(Boolean);
  if (new Set(nonempty).size !== nonempty.length)
    throw new Error('The CSV has duplicate column names.');
  const find = (choices: string[]) =>
    choices.map((name) => names.indexOf(name)).find((index) => index >= 0) ?? -1;
  const dateIndex = find(['posting date', 'post date', 'transaction date', 'date']);
  const descriptionIndex = find(['description', 'memo', 'merchant']);
  const amountIndex = names.indexOf('amount');
  const categoryIndex = names.indexOf('category');
  if ([dateIndex, descriptionIndex, amountIndex].includes(-1)) {
    throw new Error(
      'Expected Chase CSV columns: Posting Date (or Transaction Date), Description, and Amount.',
    );
  }
  const warnings: string[] = [];
  let accountType = selectedType;
  if (['details', 'posting date', 'balance'].every((name) => names.includes(name))) {
    if (selectedType !== 'bank')
      warnings.push(
        'Detected a Chase checking/savings CSV. Used checking/savings amount signs. Use the same account name for each import.',
      );
    accountType = 'bank';
  }
  const rows: ParsedRow[] = [];
  const errors: string[] = [];
  const unread: string[] = [];
  for (const record of records) {
    try {
      // Some Chase files add one or more empty fields without a header.
      if (record.cells.slice(names.length).some((cell) => cell.trim()))
        throw new Error('More values than column headers.');
      const description = (record.cells[descriptionIndex] ?? '').trim();
      if (!description) throw new Error('Missing description.');
      if (description.length > 1000) throw new Error('Description exceeds 1,000 characters.');
      const amount = parseCents(record.cells[amountIndex] ?? '');
      const kind = classify(description, amount, accountType);
      rows.push({
        date: isoDate(record.cells[dateIndex] ?? ''),
        description,
        cents: Math.abs(amount),
        kind,
        sourceLine: record.line,
        sourceOrdinal: rows.length + 1,
        reviewReason: reviewReason(description, kind),
        bankCategory: (record.cells[categoryIndex] ?? '').trim(),
        rawText: record.rawText,
      });
    } catch (error) {
      errors.push(`Row ${record.line}: ${error instanceof Error ? error.message : 'Invalid row.'}`);
      unread.push(`Row ${record.line}\n${record.rawText}`);
    }
  }
  if (errors.length)
    throw new StatementReadError(
      `Nothing imported. Fix these CSV rows and try again. ${errors.slice(0, 12).join(' / ')}${errors.length > 12 ? ` / ${errors.length - 12} more errors.` : ''}`,
      unread,
    );
  if (!rows.length) throw new Error('No transactions found in this CSV.');
  warnings.push(
    'Check payment, transfer, refund, and income types before saving. Dates use the posting date when available.',
  );
  if (rows.some((row) => row.reviewReason))
    warnings.push(
      'Some transaction types need a check. Review each row with a notice. Their amounts stay in the totals until you change the type.',
    );
  return { rows, warnings, unparsed: [], accountType };
}
