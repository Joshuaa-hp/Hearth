"""Household budget. Loopback-only HTTP + SQLite, no remote services."""
import argparse
from collections import Counter
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import sys
from contextlib import contextmanager
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

from parsers import parse_csv, parse_pdf

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / 'data' / 'budget.sqlite3'
TOKEN = secrets.token_urlsafe(32)
KINDS = ('expense', 'income', 'refund', 'transfer')


@contextmanager
def connect():
    db = sqlite3.connect(DB, timeout=15)
    try:
        with db:
            yield db
    finally:
        db.close()


def initialize(seed_path=None):
    DB.parent.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        db.execute('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, payload TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS history (revision INTEGER PRIMARY KEY, saved_at TEXT NOT NULL, payload TEXT NOT NULL)')
        if not db.execute('SELECT 1 FROM state').fetchone():
            seed_path = seed_path or (ROOT / 'app' / 'seed.json')
            if not seed_path.exists():
                seed_path = ROOT / 'app' / 'seed.example.json'
            seed = json.loads(seed_path.read_text(encoding='utf-8'))
            db.execute('INSERT INTO state VALUES (1, 0, ?)', (json.dumps(seed),))


def get_state():
    with connect() as db:
        rev, payload = db.execute('SELECT revision, payload FROM state WHERE id=1').fetchone()
        return {'revision': rev, 'state': json.loads(payload)}


def bounded_text(value, limit=300, empty=False):
    if not isinstance(value, str) or len(value) > limit or (not empty and not value.strip()):
        raise ValueError('A required text field is empty or too long.')


def integer(value, signed=False):
    if type(value) is not int or abs(value) > 100000000000 or (not signed and value < 0):
        raise ValueError('Amounts must be valid whole cents.')


def validate(state):
    if not isinstance(state, dict) or set(state) != {'categories', 'template', 'months', 'transactions', 'rules', 'imports', 'notes'}:
        raise ValueError('Invalid budget data structure.')
    categories = state['categories']
    if not isinstance(categories, list) or len(categories) > 200:
        raise ValueError('Too many categories.')
    ids = set()
    for cat in categories:
        bounded_text(cat['id'], 100)
        bounded_text(cat['name'], 100)
        if cat['id'] in ids or cat['kind'] not in ('expense', 'income'):
            raise ValueError('Invalid or duplicate category.')
        ids.add(cat['id'])
    kinds = {c['id']: c['kind'] for c in categories}
    by_id = {c['id']: c for c in categories}
    for cat in categories:
        parent = cat.get('parent', '')
        if parent and (parent not in ids or parent == cat['id'] or
                       by_id[parent].get('parent') or kinds[parent] != cat['kind']):
            raise ValueError('Subcategories need a top-level parent of the same type.')
        if type(cat.get('archived', False)) is not bool:
            raise ValueError('Invalid archived category flag.')
    def plan(p):
        integer(p['starting'], True)
        if not isinstance(p.get('excluded', []), list) or any(k not in ids for k in p.get('excluded', [])):
            raise ValueError('Unknown excluded plan category.')
        for key, value in p['targets'].items():
            if key not in ids:
                raise ValueError('Unknown budget category.')
            integer(value)
    plan(state['template'])
    if len(state['months']) > 1200:
        raise ValueError('Too many months.')
    for month, p in state['months'].items():
        if not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])', month):
            raise ValueError('Invalid budget month.')
        plan(p)
    if len(state['transactions']) > 100000:
        raise ValueError('Too many transactions.')
    txids = set()
    for tx in state['transactions']:
        bounded_text(tx['id'], 100)
        if tx['id'] in txids:
            raise ValueError('Duplicate transaction ID.')
        txids.add(tx['id'])
        if date.fromisoformat(tx['date']).isoformat() != tx['date'] or tx['kind'] not in KINDS:
            raise ValueError('Invalid transaction date or type.')
        integer(tx['cents'])
        bounded_text(tx['description'], 1000)
        bounded_text(tx['account'], 100)
        bounded_text(tx.get('note', ''), 2000, True)
        bounded_text(tx.get('fingerprint', ''), 100, True)
        cat = tx.get('category', '')
        if cat and (cat not in ids or tx['kind'] == 'transfer' or kinds[cat] != ('income' if tx['kind'] == 'income' else 'expense')):
            raise ValueError('Transaction category does not match its type.')
    for rule in state['rules']:
        bounded_text(rule['match'], 100)
        if rule['category'] not in ids:
            raise ValueError('Unknown category in a merchant rule.')
    if len(state['rules']) > 2000 or len(state['imports']) > 10000:
        raise ValueError('Too many rules or imports.')
    for item in state['imports']:
        bounded_text(item['hash'], 100)
        bounded_text(item['name'], 300)
    bounded_text(state['notes'], 10000, True)


def save_state(state, revision):
    validate(state)
    with connect() as db:
        db.execute('BEGIN IMMEDIATE')
        old_revision, old_payload = db.execute('SELECT revision,payload FROM state WHERE id=1').fetchone()
        if old_revision != revision:
            raise ValueError('This budget changed in another tab. Reload the page before saving again.')
        old_state = json.loads(old_payload)
        old_counts = Counter(t.get('fingerprint') for t in old_state['transactions'] if t.get('fingerprint'))
        new_counts = Counter(t.get('fingerprint') for t in state['transactions'] if t.get('fingerprint'))
        if any(n > max(1, old_counts[fingerprint]) for fingerprint, n in new_counts.items()):
            raise ValueError('Already-saved import rows cannot be added again. Reload for the updated import review.')
        db.execute('INSERT INTO history VALUES (?, ?, ?)', (old_revision, datetime.now().isoformat(), old_payload))
        db.execute('DELETE FROM history WHERE revision < ?', (old_revision - 19,))
        db.execute('UPDATE state SET revision=?, payload=? WHERE id=1', (revision + 1, json.dumps(state)))
    return revision + 1


def preview(body):
    account = body.get('account', '').strip()
    bounded_text(account, 100)
    account_type = body.get('account_type')
    if account_type not in ('card', 'bank'):
        raise ValueError('Choose checking/savings or credit card.')
    raw = base64.b64decode(body['content'], validate=True)
    if len(raw) > 15 * 1024 * 1024:
        raise ValueError('Maximum file size is 15 MB.')
    name = body['name']
    bounded_text(name, 300)
    extracted, unparsed = '', []
    if name.lower().endswith('.csv'):
        rows, warnings = parse_csv(raw, account_type)
    elif name.lower().endswith('.pdf'):
        rows, warnings, extracted, unparsed = parse_pdf(raw, account_type, body.get('statement_end', ''))
    else:
        raise ValueError('Choose a CSV or PDF file.')
    state = get_state()['state']
    file_hash = hashlib.sha256(account.casefold().encode() + b'\0' + raw).hexdigest()
    repeated = any(i['hash'] == file_hash for i in state['imports'])
    known = {t.get('fingerprint') for t in state['transactions'] if t.get('fingerprint')}
    # Also flag manually entered or edited matches as possible duplicates.
    def signature(t):
        return '|'.join([t['account'].strip().casefold(), t['date'], str(t['cents']), t['kind'], re.sub(r'\s+', ' ', t['description'].strip().casefold())])
    known_signatures = {signature(t) for t in state['transactions']}
    def similar_key(t):
        merchant = t['description'].upper()
        if re.search(r'\b(?:US\s+)?(?:DEPT|DEPARTMENT)(?:\s+OF)?\s+EDUCATION\b', merchant):
            merchant = 'DEPARTMENT OF EDUCATION'
        else:
            merchant = re.split(r'\b(?:PPD|WEB|CCD)\s+ID:', merchant)[0]
            merchant = re.sub(r'\b\d{2}/\d{2}(?:/\d{2,4})?\b', '', merchant)
            merchant = re.sub(r'\d{3}[- ]\d{3}[- ]\d{4}', '', merchant)
            merchant = re.sub(r'\s+', ' ', merchant).strip()
        return (t['date'][:7], t['cents'], t['kind'], merchant)
    exact_counts = Counter(signature(dict(r, account=account)) for r in rows)
    similar_counts = Counter(similar_key(r) for r in rows if r['kind'] in ('expense', 'refund'))
    occurrences = {}
    cat_kinds = {c['id']: c['kind'] for c in state['categories']}
    for row in rows:
        row.update({'id': secrets.token_hex(12), 'account': account, 'category': '', 'note': ''})
        sig = signature(row)
        occurrences[sig] = occurrences.get(sig, 0) + 1
        row['fingerprint'] = hashlib.sha256((sig + '|' + str(occurrences[sig])).encode()).hexdigest()
        row['duplicate'] = row['fingerprint'] in known or (sig in known_signatures and exact_counts[sig] == 1)
        row['include'] = not row['duplicate']
        if row['duplicate']:
            reason = 'Matches a saved transaction or a previously imported file. Excluded by default.'
        elif exact_counts[sig] > 1:
            reason = 'Same date, description, amount, and type appear more than once in this file. These may be separate purchases.'
        elif row['kind'] in ('expense', 'refund') and similar_counts[similar_key(row)] > 1:
            reason = 'Similar merchant and same amount repeat within this month. Check whether each payment is intentional.'
        else:
            reason = ''
        row['review_reason'] = reason
        row['reviewed'] = False
        for rule in state['rules']:
            if row['kind'] != 'transfer' and not next(c for c in state['categories'] if c['id'] == rule['category']).get('archived') and rule['match'].casefold() in row['description'].casefold() and cat_kinds[rule['category']] == ('income' if row['kind'] == 'income' else 'expense'):
                row['category'] = rule['category']
                break
    if repeated:
        warnings.append('This exact file was already imported for this account. Rows are excluded by default.')
    review_count = sum(bool(r['review_reason']) for r in rows)
    if review_count:
        warnings.append('%s rows need a duplicate or similar-payment check. Repeated rows within this file remain selected; review each selected flagged row or deselect it before saving.' % review_count)
    return {'rows': rows, 'warnings': warnings, 'text': extracted, 'unparsed': unparsed, 'hash': file_hash, 'name': name}


def save_import(body):
    """Ignore already saved source occurrences, including retries and overlapping previews."""
    snapshot = get_state()
    if snapshot['revision'] != body['revision']:
        raise ValueError('This budget changed in another tab. Reload before saving the import.')
    state = snapshot['state']
    known = {t.get('fingerprint') for t in state['transactions'] if t.get('fingerprint')}
    ids = {t['id'] for t in state['transactions']}
    added = 0
    for row in body['rows']:
        fingerprint = row.get('fingerprint', '')
        bounded_text(fingerprint, 100)
        if fingerprint in known or row['id'] in ids:
            continue
        state['transactions'].append(row)
        known.add(fingerprint)
        ids.add(row['id'])
        added += 1
    bounded_text(body['hash'], 100)
    bounded_text(body['name'], 300)
    if added and not any(i['hash'] == body['hash'] for i in state['imports']):
        state['imports'].append({'hash': body['hash'], 'name': body['name']})
    revision = save_state(state, snapshot['revision']) if added else snapshot['revision']
    return {'state': state, 'revision': revision, 'added': added, 'skipped': len(body['rows'])-added}


def delete_transactions(body):
    month = body.get('month', '')
    if not isinstance(month, str) or not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])', month):
        raise ValueError('Choose a valid budget month for deletion.')
    snapshot = get_state()
    if snapshot['revision'] != body['revision']:
        raise ValueError('This budget changed in another tab. Reload before deleting transactions.')
    state = snapshot['state']
    monthly = {t['id'] for t in state['transactions'] if t['date'].startswith(month)}
    ids = body.get('ids')
    if ids is None:
        selected = monthly
    else:
        if not isinstance(ids, list) or any(not isinstance(i, str) for i in ids):
            raise ValueError('Choose valid transaction IDs.')
        selected = set(ids)
        if not selected.issubset(monthly):
            raise ValueError('Selected transactions must belong to the chosen month. Reload and try again.')
    if not selected:
        raise ValueError('No transactions selected for deletion.')
    state['transactions'] = [t for t in state['transactions'] if t['id'] not in selected]
    revision = save_state(state, snapshot['revision'])
    return {'state': state, 'revision': revision, 'deleted': len(selected)}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Do not write transaction contents or filenames to request logs.

    def send(self, code, body, content_type='application/json'):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(code)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(body)

    def allowed(self, write=False):
        expected = '127.0.0.1:' + str(self.server.server_port)
        if self.headers.get('Host') != expected:
            self.send(403, {'error': 'Use the local 127.0.0.1 address.'})
            return False
        if write and (self.headers.get('Origin') not in (None, 'http://' + expected) or self.headers.get('X-Budget-Token') != TOKEN):
            self.send(403, {'error': 'Request rejected. Reload the budget page.'})
            return False
        return True

    def do_GET(self):
        if not self.allowed():
            return
        path = urlparse(self.path).path
        if path == '/api/health':
            self.send(200, {'app': 'hearth-budget'})
        elif path == '/api/state':
            self.send(200, dict(get_state(), token=TOKEN))
        elif path == '/api/backup':
            self.send(200, {'format': 'hearth-budget-v1', **get_state()})
        elif path == '/api/report':
            try:
                from reports import build_month_pdf
                month = parse_qs(urlparse(self.path).query).get('month', [''])[0]
                pdf = build_month_pdf(get_state()['state'], month)
                self.send(200, pdf, 'application/pdf')
            except ValueError as exc:
                self.send(400, {'error': str(exc)})
            except ImportError:
                self.send(500, {'error': 'PDF export needs the local reportlab library. Install the project requirements and restart the app.'})
            except Exception:
                self.send(500, {'error': 'Unable to generate the report. Your saved budget is unchanged.'})
        else:
            assets = {'/': ('index.html', 'text/html; charset=utf-8'), '/app.js': ('app.js', 'text/javascript; charset=utf-8'), '/style.css': ('style.css', 'text/css; charset=utf-8'), '/favicon.svg': ('favicon.svg', 'image/svg+xml')}
            if path not in assets:
                return self.send(404, {'error': 'Not found'})
            name, mime = assets[path]
            self.send(200, (ROOT / 'app' / 'static' / name).read_bytes(), mime)

    def do_POST(self):
        if not self.allowed(True):
            return
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 24 * 1024 * 1024:
                raise ValueError('Request is empty or too large.')
            body = json.loads(self.rfile.read(size))
            if self.path == '/api/preview':
                self.send(200, preview(body))
            elif self.path == '/api/save':
                self.send(200, {'revision': save_state(body['state'], body['revision'])})
            elif self.path == '/api/import':
                self.send(200, save_import(body))
            elif self.path == '/api/delete-transactions':
                self.send(200, delete_transactions(body))
            else:
                self.send(404, {'error': 'Not found'})
        except (ValueError, KeyError, TypeError, OverflowError) as exc:
            self.send(400, {'error': str(exc) or 'Invalid input.'})
        except Exception:
            self.send(500, {'error': 'Unable to complete the request. Your saved budget has not been replaced.'})


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--data', type=Path)
    args = parser.parse_args()
    if args.data:
        DB = args.data.resolve()
    initialize()
    server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    print('Hearth budget: http://127.0.0.1:%s' % args.port, flush=True)
    server.serve_forever()
