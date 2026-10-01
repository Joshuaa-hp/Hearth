"""Local, conservative transaction extraction. Never sends file contents anywhere."""
import csv
import io
import re
from datetime import datetime, date
from decimal import Decimal, InvalidOperation


def cents(value):
    try:
        raw = str(value).strip().replace('$', '').replace(',', '')
        if raw.startswith('(') and raw.endswith(')'):
            raw = '-' + raw[1:-1]
        number = Decimal(raw)
        if not number.is_finite() or number != number.quantize(Decimal('.01')):
            raise ValueError('Amounts must have at most two decimal places.')
        result = int(number * 100)
        if abs(result) > 100000000000:
            raise ValueError('Amount is too large.')
        return result
    except (InvalidOperation, TypeError):
        raise ValueError('Invalid amount: ' + str(value)[:40])


def iso_date(value):
    for fmt in ('%m/%d/%Y', '%m/%d/%y', '%Y-%m-%d'):
        try:
            return datetime.strptime(value.strip(), fmt).date().isoformat()
        except ValueError:
            pass
    raise ValueError('Unrecognized transaction date: ' + value[:40])


def classify(description, amount, account_type):
    if re.search(r'payment thank|payment received|autopay payment|automatic payment.*thank|online payment|payment to chase|transfer|\bxfer\b', description, re.I):
        return 'transfer'
    if amount < 0:
        return 'expense'
    return 'refund' if account_type == 'card' else 'income'


def parse_csv(raw, account_type):
    try:
        content = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        content = raw.decode('cp1252')
    reader = csv.DictReader(io.StringIO(content))
    if not reader.fieldnames:
        raise ValueError('The CSV has no header row.')
    fields = {x.strip().lower(): x for x in reader.fieldnames if x}
    date_key = next((fields[k] for k in ('posting date', 'post date', 'transaction date', 'date') if k in fields), None)
    desc_key = next((fields[k] for k in ('description', 'memo', 'merchant') if k in fields), None)
    amount_key = fields.get('amount')
    if not date_key or not desc_key or not amount_key:
        raise ValueError('Expected Chase CSV columns: Posting Date (or Transaction Date), Description, and Amount.')
    warnings = []
    if {'details', 'posting date', 'balance'}.issubset(fields):
        if account_type != 'bank':
            warnings.append('Detected a Chase checking/savings CSV. Used checking/savings amount signs instead of the selected credit-card type. Use a consistent nickname for this bank account.')
        account_type = 'bank'
    rows, errors = [], []
    for line, row in enumerate(reader, 2):
        if not any(row.values()):
            continue
        try:
            # Chase bank exports can have a trailing delimiter on every data
            # row but no corresponding header. Ignore only empty surplus cells.
            if any(value.strip() for value in row.get(None, [])):
                raise ValueError('More values than column headers.')
            description = (row.get(desc_key) or '').strip()
            if not description:
                raise ValueError('Missing description.')
            amount = cents(row.get(amount_key))
            dt = iso_date(row.get(date_key) or '')
            rows.append({'date': dt, 'description': description, 'cents': abs(amount),
                         'kind': classify(description, amount, account_type), 'source_line': line,
                         'bank_category': row.get(fields.get('category', ''), '') or ''})
        except ValueError as exc:
            errors.append('Row %s: %s' % (line, exc))
    if errors:
        raise ValueError('Nothing imported. Fix these CSV rows and try again. ' + ' / '.join(errors[:12]))
    if not rows:
        raise ValueError('No transactions found in this CSV.')
    return rows, warnings + ['Check payment, transfer, refund, and income types before saving. Dates use the posting date when available.']


def parse_pdf_text(text, account_type, statement_end):
    """Extract dated single-line candidates; surface unparsed lines for review."""
    end = date.fromisoformat(statement_end)
    rows, unparsed = [], []
    section = None
    for line_num, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        upper = line.upper()
        if any(x in upper for x in ('DEPOSITS AND ADDITIONS', 'DEPOSITS AND CREDITS')):
            section = 'income'
        elif any(x in upper for x in ('ATM & DEBIT CARD WITHDRAWALS', 'ELECTRONIC WITHDRAWALS', 'FEES', 'OTHER WITHDRAWALS', 'CHECKS PAID')):
            section = 'expense'
        elif 'DAILY ENDING BALANCE' in upper:
            section = 'balance'
        if not re.match(r'^\d{2}/\d{2}\b', line):
            continue
        if re.fullmatch(r'\d{2}/\d{2}(?:/\d{2,4})?', line):
            continue  # Standalone dates in payment coupons are not transactions.
        if section == 'balance':
            continue
        match = re.match(r'^(\d{2}/\d{2}(?:/\d{4})?)\s+(?:\d{2}/\d{2}\s+)?(.+?)\s+(-?\$?[\d,]+\.\d{2})(?:\s+(-?\$?[\d,]+\.\d{2}))?$', line)
        if not match or (account_type == 'bank' and section is None):
            unparsed.append(line)
            continue
        dt, description, value, balance = match.groups()
        try:
            if len(dt) == 5:
                month, day = map(int, dt.split('/'))
                year = end.year - (month > end.month)
                parsed_date = date(year, month, day)
            else:
                parsed_date = date.fromisoformat(iso_date(dt))
            if parsed_date > end or (end - parsed_date).days > 62:
                raise ValueError('Date outside statement period')
            amount = cents(value)
            signed = -amount if account_type == 'card' else (abs(amount) if section == 'income' else -abs(amount))
            rows.append({'date': parsed_date.isoformat(), 'description': description, 'cents': abs(amount),
                         'kind': classify(description, signed, account_type), 'source_line': line_num, 'bank_category': ''})
        except ValueError:
            unparsed.append(line)
    if not rows:
        raise ValueError('No supported transaction rows found. Use a Chase CSV download for this statement, or enter transactions manually. Scanned PDFs need OCR, which is not included.')
    warnings = ['PDF extraction is provisional. Compare row counts, amounts, dates, and totals with the statement before saving. Wrapped descriptions and some statement layouts may be incomplete.']
    if unparsed:
        warnings.append('%s dated lines could not be parsed. Review the extracted statement text below; use CSV if transactions are missing.' % len(unparsed))
    return rows, warnings, unparsed


def parse_pdf(raw, account_type, statement_end):
    from pypdf import PdfReader
    try:
        reader = PdfReader(io.BytesIO(raw))
        # Chase may encrypt permissions while allowing the document to open
        # without a password. is_encrypted stays true after successful decrypt.
        if reader.is_encrypted and not reader.decrypt(''):
            raise ValueError('This PDF requires an opening password. Use CSV or an unlocked local copy.')
        if len(reader.pages) > 100:
            raise ValueError('Please upload a statement with at most 100 pages.')
        text = '\n'.join(page.extract_text() or '' for page in reader.pages)
    except ValueError:
        raise
    except Exception:
        raise ValueError('This PDF could not be read. Try a Chase CSV download.')
    notices = []
    is_chase_card = ('chase.com' in text.lower() and
                     re.search(r'Opening/Closing Date\s+\d{2}/\d{2}/\d{2,4}\s*-\s*\d{2}/\d{2}/\d{2,4}', text))
    if is_chase_card:
        period = re.search(r'Opening/Closing Date\s+(\d{2}/\d{2}/\d{2,4})\s*-\s*(\d{2}/\d{2}/\d{2,4})', text)
        statement_end = iso_date(period.group(2))
        account_type = 'card'
        notices.append('Detected a Chase credit-card statement closing %s. Used its statement date and credit-card amount signs automatically. The dates printed in this PDF are transaction dates, which may differ from CSV posting dates.' % statement_end)
    rows, warnings, unparsed = parse_pdf_text(text, account_type, statement_end)
    if is_chase_card:
        # Compare independent statement summary amounts with all extracted rows.
        purchase = re.search(r'^Purchases\s+\+?\$([\d,]+\.\d{2})\s*$', text, re.M)
        credits = re.search(r'^Payment,? Credits\s+-\$([\d,]+\.\d{2})\s*$', text, re.M)
        extras = [re.search(r'^' + label + r'\s+\+?\$([\d,]+\.\d{2})\s*$', text, re.M)
                  for label in ('Cash Advances', 'Balance Transfers', 'Fees Charged', 'Interest Charged')]
        if purchase and credits and all(extras) and all(cents(m.group(1)) == 0 for m in extras):
            actual_purchases = sum(r['cents'] for r in rows if r['kind'] == 'expense')
            actual_credits = sum(r['cents'] for r in rows if r['kind'] in ('refund', 'transfer'))
            if actual_purchases != cents(purchase.group(1)) or actual_credits != cents(credits.group(1)):
                raise ValueError('Extracted transactions do not match the statement summary. Nothing was saved. Use CSV or have this PDF layout checked before importing.')
            notices.append('Statement totals verified: $%s purchases and $%s payments/credits. Card payments are transfers; merchant credits are refunds. Review categories and possible duplicates before saving.' % (purchase.group(1), credits.group(1)))
        else:
            notices.append('Statement summary could not be reconciled automatically. Check purchases, credits, fees, interest, and any cash advances or balance transfers before saving.')
    warnings = notices + warnings
    return rows, warnings, text, unparsed
