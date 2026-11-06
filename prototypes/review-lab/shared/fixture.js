// Fictional fixture shared by every design comparison. No household data or storage.
export const kindLabels = Object.freeze({ expense: 'Expense', income: 'Income', refund: 'Refund', transfer: 'Transfer / payment' });
export const categories = Object.freeze([
  { id: 'income', name: 'Income', kind: 'income' },
  { id: 'salary', name: 'Salary', kind: 'income', parent: 'income' },
  { id: 'other-income', name: 'Other income', kind: 'income', parent: 'income' },
  { id: 'housing', name: 'Housing', kind: 'expense' },
  { id: 'mortgage', name: 'Mortgage', kind: 'expense', parent: 'housing' },
  { id: 'hoa', name: 'HOA', kind: 'expense', parent: 'housing' },
  { id: 'utilities', name: 'Utilities', kind: 'expense', parent: 'housing' },
  { id: 'food', name: 'Food', kind: 'expense' },
  { id: 'groceries', name: 'Groceries', kind: 'expense', parent: 'food' },
  { id: 'dining', name: 'Dining', kind: 'expense', parent: 'food' },
  { id: 'transport', name: 'Transport', kind: 'expense' },
  { id: 'fuel', name: 'Fuel', kind: 'expense', parent: 'transport' },
  { id: 'transit', name: 'Public transport', kind: 'expense', parent: 'transport' },
  { id: 'personal', name: 'Personal', kind: 'expense' },
  { id: 'health', name: 'Health', kind: 'expense' },
  { id: 'pets', name: 'Pets', kind: 'expense' },
].map(Object.freeze));

export function money(cents) {
  return cents == null ? 'Not read' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

const merchants = [
  ['Corner Market', 'groceries', 8642], ['Pine Street Coffee', 'dining', 1260],
  ['City Water', 'utilities', 6450], ['Metro pass', 'transit', 4800],
  ['Bookshop on Main', 'personal', 2840], ['Greenway Fuel', 'fuel', 5132],
  ['Pet supply shop', 'pets', 3799], ['Neighborhood pharmacy', 'health', 2175],
];

export function createSample() {
  return Array.from({ length: 64 }, (_, index) => {
    const id = `sample-${String(index + 1).padStart(2, '0')}`;
    const merchant = merchants[index % merchants.length];
    let description = merchant[0], categoryId = merchant[1], cents = merchant[2] + index * 37, kind = 'expense';
    let date = index < 60 ? `2026-09-${String(1 + Math.floor(index / 2)).padStart(2, '0')}` : `2026-10-0${index - 59}`;
    let issue = null, duplicateOf = null, alreadySaved = false;
    if ([0, 31].includes(index)) { description = 'Example paycheck'; categoryId = 'salary'; cents = 320000; kind = 'income'; }
    if (index === 1) { description = 'Home loan'; categoryId = 'mortgage'; cents = 185000; }
    if (index === 3) { description = 'Neighborhood association'; categoryId = 'hoa'; cents = 14500; }
    if ([5, 24, 48].includes(index)) { description = 'Credit card payment'; categoryId = ''; cents = 40000 + index * 100; kind = 'transfer'; }
    if (index === 18) { description = 'Returned jacket'; categoryId = 'personal'; cents = 2400; kind = 'refund'; }
    if (index % 7 === 2 && kind !== 'transfer') categoryId = '';
    if ([2, 8].includes(index)) { description = 'Corner Market'; date = '2026-09-04'; cents = 8642; categoryId = 'groceries'; issue = 'duplicate'; duplicateOf = index === 2 ? 'sample-09' : 'sample-03'; }
    if (index === 17) { description = 'Online transfer'; categoryId = ''; cents = 40000; issue = 'type'; }
    if (index === 26) { description = 'Garden supplies'; categoryId = ''; cents = null; issue = 'unread'; }
    if (index === 29) alreadySaved = true;
    if (index === 40) description = 'Household supply shop with a long original statement description';
    const account = index % 3 === 0 ? 'Everyday checking' : 'Household card';
    const rawAmount = cents == null ? '42.1?' : `${kind === 'expense' ? '-' : ''}${(cents / 100).toFixed(2)}`;
    const source = Object.freeze({
      raw: `${date},"${description}",${rawAmount}`,
      date, description, cents, kind, account,
      file: account === 'Everyday checking' ? 'fictional-checking.csv' : 'fictional-card.csv',
      line: index + 2,
    });
    return { id, date, description, cents, kind, categoryId, included: !alreadySaved, alreadySaved, issue, duplicateOf, decision: null, note: '', source };
  });
}
