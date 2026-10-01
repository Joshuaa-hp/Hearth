"""Inspect local save history, or restore a JSON backup/history into the current DB."""
import argparse
import json
from pathlib import Path
import server

parser = argparse.ArgumentParser()
parser.add_argument('--list', action='store_true')
parser.add_argument('--revision', type=int)
parser.add_argument('--backup', type=Path)
args = parser.parse_args()
server.initialize()
if args.list:
    with server.connect() as db:
        for rev, saved in db.execute('SELECT revision,saved_at FROM history ORDER BY revision DESC'):
            print(rev, saved)
elif args.backup or args.revision is not None:
    if args.backup:
        data = json.loads(args.backup.read_text(encoding='utf-8'))
        if data.get('format') != 'hearth-budget-v1':
            raise ValueError('Not a Hearth backup.')
        state = data['state']
    else:
        with server.connect() as db:
            row = db.execute('SELECT payload FROM history WHERE revision=?', (args.revision,)).fetchone()
        if not row:
            raise ValueError('Revision not found.')
        state = json.loads(row[0])
    current = server.get_state()
    server.save_state(state, current['revision'])
    print('Restored. Reload all open budget tabs. The previous state is in local history.')
else:
    parser.print_help()
