import { classify, isoDate, MAX_IMPORT_ROWS, parseCents, reviewReason } from './csv';
import type { AccountType, ParseResult, ParsedRow } from './types';
import { StatementReadError } from './types';

export function parsePdfText(
  text: string,
  selectedType: AccountType,
  selectedEnd?: string,
): ParseResult {
  const warnings: string[] = [];
  const period =
    /Opening\s*\/\s*Closing Date\s+(\d{2}\/\d{2}\/\d{2,4})\s*-\s*(\d{2}\/\d{2}\/\d{2,4})/i.exec(
      text,
    );
  const chaseCard = /chase\.com/i.test(text) && period !== null;
  const accountType = chaseCard ? 'card' : selectedType;
  const statementEnd = chaseCard
    ? isoDate(period![2])
    : selectedEnd
      ? isoDate(selectedEnd)
      : undefined;
  if (!statementEnd) throw new Error('Choose the statement closing date before reading this PDF.');
  const end = new Date(`${statementEnd}T00:00:00Z`);
  if (chaseCard)
    warnings.push(
      `Detected a Chase credit-card statement closing ${statementEnd}. Used credit-card amount signs. PDF transaction dates can differ from CSV posting dates.`,
    );
  const rows: ParsedRow[] = [];
  const unparsed: string[] = [];
  let section: 'income' | 'expense' | 'balance' | undefined;
  for (const [index, original] of text.split(/\r?\n/).entries()) {
    const line = original.trim();
    const upper = line.toUpperCase();
    const dated = /^\d{2}\/\d{2}\b/.test(line);
    if (!dated) {
      if (/^DEPOSITS AND (?:ADDITIONS|CREDITS)\b/.test(upper)) section = 'income';
      else if (
        /^(?:ATM & DEBIT CARD WITHDRAWALS|ELECTRONIC WITHDRAWALS|FEES\b|OTHER WITHDRAWALS|CHECKS PAID)/.test(
          upper,
        )
      )
        section = 'expense';
      else if (/^DAILY ENDING BALANCE\b/.test(upper)) section = 'balance';
      continue;
    }
    if (/^\d{2}\/\d{2}(?:\/\d{2,4})?$/.test(line) || section === 'balance') continue;
    const match =
      /^(\d{2}\/\d{2}(?:\/\d{2,4})?)\s+(?:\d{2}\/\d{2}\s+)?(.+?)\s+(-?\$?[\d,]+\.\d{2})(?:\s+(-?\$?[\d,]+\.\d{2}))?$/.exec(
        line,
      );
    if (!match || (accountType === 'bank' && !section)) {
      unparsed.push(original);
      continue;
    }
    try {
      const [, rawDate, description, rawAmount] = match;
      const date =
        rawDate.length === 5
          ? isoDate(
              `${rawDate}/${end.getUTCFullYear() - (Number(rawDate.slice(0, 2)) > end.getUTCMonth() + 1 ? 1 : 0)}`,
            )
          : isoDate(rawDate);
      const days = (end.getTime() - new Date(`${date}T00:00:00Z`).getTime()) / 86_400_000;
      if (days < 0 || days > 62) throw new Error('Date is outside the statement period.');
      const amount = parseCents(rawAmount);
      const signed =
        accountType === 'card'
          ? -amount
          : section === 'income'
            ? Math.abs(amount)
            : -Math.abs(amount);
      const kind = classify(description, signed, accountType);
      rows.push({
        date,
        description,
        cents: Math.abs(amount),
        kind,
        sourceLine: index + 1,
        sourceOrdinal: rows.length + 1,
        bankCategory: '',
        reviewReason: reviewReason(description, kind),
        rawText: original,
      });
      if (rows.length > MAX_IMPORT_ROWS) throw new Error('The PDF has too many transaction rows.');
    } catch {
      unparsed.push(original);
    }
  }
  if (!rows.length)
    throw new StatementReadError(
      'No supported transaction rows found. Use a Chase CSV download or enter transactions manually. Scanned PDFs need OCR, which is not included.',
      unparsed,
    );
  if (rows.length > MAX_IMPORT_ROWS) throw new Error('The PDF has too many transaction rows.');
  warnings.push(
    'PDF extraction can be incomplete. Compare row counts, amounts, dates, and totals with the statement before saving. Wrapped descriptions and some layouts need CSV or manual entry.',
  );
  if (unparsed.length)
    warnings.push(
      `${unparsed.length} dated lines could not be read. Check the extracted text and use CSV if transactions are missing.`,
    );
  if (chaseCard) {
    const summary = (label: string) =>
      new RegExp(`^${label}\\s+[+]?\\$([\\d,]+\\.\\d{2})\\s*$`, 'm').exec(text);
    const purchases = summary('Purchases');
    const credits = /^Payment,? Credits\s+-\$([\d,]+\.\d{2})\s*$/m.exec(text);
    const extras = ['Cash Advances', 'Balance Transfers', 'Fees Charged', 'Interest Charged'].map(
      summary,
    );
    if (purchases && credits && extras.every((match) => match && parseCents(match[1]) === 0)) {
      const purchaseTotal = rows
        .filter((row) => row.kind === 'expense')
        .reduce((total, row) => total + row.cents, 0);
      const creditTotal = rows
        .filter((row) => row.kind === 'refund' || row.kind === 'transfer')
        .reduce((total, row) => total + row.cents, 0);
      if (purchaseTotal !== parseCents(purchases[1]) || creditTotal !== parseCents(credits[1])) {
        throw new Error(
          'Extracted transactions do not match the statement summary. Nothing was saved. Use CSV or have this PDF layout checked before importing.',
        );
      }
      warnings.push(
        'Statement totals verified for purchases and payments/credits. Check categories and possible duplicates before saving.',
      );
    } else
      warnings.push(
        'Statement summary could not be checked automatically. Check purchases, credits, fees, interest, cash advances, and balance transfers before saving.',
      );
  }
  return { rows, warnings, unparsed, accountType, statementEnd, extractedText: text };
}
