"""One-time, read-only template extraction; requires openpyxl."""
import json
from pathlib import Path
import openpyxl

root = Path(__file__).resolve().parent.parent
book = openpyxl.load_workbook(root / 'Transitional Budget - August.xlsx', data_only=True)
sheet = book['Summary']
categories, targets, seen = [], {}, {}
for kind, column, amount_column in [('expense', 2, 4), ('income', 8, 10)]:
    for row in range(28, 51):
        name = sheet.cell(row, column).value
        if not name:
            continue
        seen[name] = seen.get(name, 0) + 1
        label = name if seen[name] == 1 else name + ' (2)'
        key = kind + '-' + str(row)
        categories.append(dict(id=key, name=label, kind=kind))
        targets[key] = round((sheet.cell(row, amount_column).value or 0) * 100)
state = dict(categories=categories, template=dict(starting=round(sheet['L8'].value * 100), targets=targets),
             months={}, transactions=[], rules=[], imports=[],
             notes='Imported workbook categories and planned amounts. Review duplicate category names.')
(root / 'app' / 'seed.json').write_text(json.dumps(state, indent=2), encoding='utf-8')
print('Extracted %s categories; source workbook unchanged.' % len(categories))
