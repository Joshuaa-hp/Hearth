import { jsPDF } from 'jspdf';
import type { BudgetState } from '../domain/types';
import { decimalAmount, monthReport } from './index';

const GREEN = '#204b3c';
const INK = '#253d35';
const MUTED = '#647267';
const PALE = '#edf1e9';
const LINE = '#dce3d8';
const RUST = '#a4573b';
const MARGIN = 44;
const BOTTOM = 742;
const WIDTH = 524;
let fontFiles: Promise<[string, string]> | undefined;

async function fonts(): Promise<[string, string]> {
  if (!fontFiles)
    fontFiles = Promise.all(
      ['NotoSans-Regular.ttf', 'NotoSans-Bold.ttf'].map(async (name) => {
        const response = await fetch(new URL(`fonts/${name}`, document.baseURI));
        if (!response.ok)
          throw new Error('The local PDF font could not be read. Reload Hearth and try again.');
        const bytes = new Uint8Array(await response.arrayBuffer());
        let binary = '';
        for (let index = 0; index < bytes.length; index += 8192)
          binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
        return btoa(binary);
      }),
    ) as Promise<[string, string]>;
  try {
    return await fontFiles;
  } catch (error) {
    fontFiles = undefined;
    throw error;
  }
}

const money = (cents: number) =>
  `${cents < 0 ? '-' : ''}$${decimalAmount(Math.abs(cents)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

export async function renderMonthPdf(state: BudgetState, month: string): Promise<Blob> {
  const report = monthReport(state, month);
  const [regular, bold] = await fonts();
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
    compress: true,
    putOnlyUsedFonts: true,
  });
  pdf.addFileToVFS('NotoSans-Regular.ttf', regular);
  pdf.addFileToVFS('NotoSans-Bold.ttf', bold);
  pdf.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
  pdf.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
  pdf.setFont('NotoSans', 'normal');
  // Refuse missing glyphs instead of replacing a full category name silently.
  const metadata = pdf.getFont().metadata as { characterToGlyph?: (code: number) => number };
  for (const row of report.categories)
    for (const character of row.name) {
      if (!/\s/.test(character) && !metadata.characterToGlyph?.(character.codePointAt(0)!)) {
        throw new Error(
          'A category name uses a character outside the local PDF font. Use CSV or change that name before making a PDF.',
        );
      }
    }
  const label = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-15T12:00:00Z`));
  pdf.setProperties({
    title: `Hearth | ${label}`,
    author: 'Hearth household budget',
    subject: 'Private monthly budget summary',
    creator: 'Hearth - local report',
  });
  let y = 78;
  const text = (
    value: string,
    x: number,
    position: number,
    size = 9,
    color = INK,
    weight: 'normal' | 'bold' = 'normal',
  ) => {
    pdf.setFont('NotoSans', weight);
    pdf.setFontSize(size);
    pdf.setTextColor(color);
    pdf.text(value, x, position);
  };
  const paragraph = (value: string, size = 9, color = MUTED) => {
    pdf.setFont('NotoSans', 'normal');
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(value, WIDTH) as string[];
    if (y + lines.length * size * 1.5 > BOTTOM) newPage();
    pdf.setTextColor(color);
    pdf.text(lines, MARGIN, y, { lineHeightFactor: 1.5 });
    y += lines.length * size * 1.5 + 9;
  };
  const newPage = () => {
    pdf.addPage();
    y = 78;
  };
  const heading = (value: string) => {
    if (y > BOTTOM - 55) newPage();
    text(value, MARGIN, y, 14, INK, 'bold');
    y += 23;
  };
  text(label, MARGIN, y, 30, INK, 'bold');
  y += 25;
  paragraph('Your month in focus', 10);
  const metrics = [
    ['Income received', money(report.income), `Planned ${money(report.plannedIncome)}`],
    ['Net spending', money(report.spending), 'Refunds included'],
    ['Income less spending', money(report.income - report.spending), 'Transfers excluded'],
  ];
  metrics.forEach(([title, value, note], index) => {
    const x = MARGIN + index * 180;
    pdf.setFillColor(index === 0 ? GREEN : PALE);
    pdf.roundedRect(x, y, 164, 94, 9, 9, 'F');
    const color = index === 0 ? '#ffffff' : INK;
    text(title, x + 12, y + 23, 8, color);
    pdf.setFontSize(22);
    pdf.setFont('NotoSans', 'bold');
    const size = Math.min(22, (22 * 140) / Math.max(pdf.getTextWidth(value), 1));
    text(value, x + 12, y + 54, size, color, 'bold');
    text(note, x + 12, y + 77, 7, color);
  });
  y += 119;
  heading('The spending plan');
  paragraph(
    `Planned income ${money(report.plannedIncome)}   |   Planned expenses ${money(report.plannedSpending)}`,
  );
  paragraph(
    `${report.plannedIncome < report.plannedSpending ? 'Planned shortfall' : 'Unallocated income'} ${money(Math.abs(report.plannedIncome - report.plannedSpending))}`,
  );
  paragraph(
    `Starting balance ${money(report.plan.starting)}   |   Budget ending balance ${money(report.plan.starting + report.income - report.spending)}`,
  );
  paragraph(
    `${report.transactions.length} saved transactions. ${report.transactions.filter((row) => row.kind === 'transfer').length} transfers/card payments are excluded from income and spending. Refunds recorded: ${money(report.refunds)}.`,
  );
  if (report.uncategorized)
    paragraph(
      `${report.uncategorized} transactions need a category. The totals and Uncategorized rows include their amounts.`,
    );
  paragraph(
    'Budget ending balance is a planning calculation. It is not a reconciled bank balance. This report includes saved entries dated in this month. It does not confirm that every account has been imported.',
    8,
  );
  const drawCategories = (kind: 'income' | 'expense') => {
    const categories = report.categories.filter((row) => row.kind === kind);
    const entries = categories.flatMap((row) => {
      const children = categories.filter((child) => child.parent === row.id);
      return children.length
        ? [
            {
              ...row,
              name: `${row.name} total`,
              planned: row.planned + children.reduce((total, child) => total + child.planned, 0),
              actual: row.actual + children.reduce((total, child) => total + child.actual, 0),
              subtotal: true,
            },
            { ...row, name: `${row.name} (general)`, subtotal: false },
          ]
        : [{ ...row, subtotal: false }];
    });
    if (!entries.length) paragraph('No categories for this type.');
    for (let index = 0; index < entries.length; index += 2) {
      const pair = entries.slice(index, index + 2);
      const layouts = pair.map((row) => {
        pdf.setFont('NotoSans', row.subtotal ? 'bold' : 'normal');
        pdf.setFontSize(9);
        const lines = pdf.splitTextToSize(row.name, 248) as string[];
        return { row, lines, height: lines.length * 13 + 48 };
      });
      const height = Math.max(...layouts.map((layout) => layout.height));
      if (y + height > BOTTOM) {
        newPage();
        heading(kind === 'expense' ? 'Your spending plan - continued' : 'Income - continued');
      }
      layouts.forEach(({ row, lines }, column) => {
        const x = MARGIN + column * 272;
        pdf.setFont('NotoSans', row.subtotal ? 'bold' : 'normal');
        pdf.setFontSize(9);
        pdf.setTextColor(INK);
        pdf.text(lines, x, y, { lineHeightFactor: 1.45 });
        const top = y + lines.length * 13;
        text(
          `Planned ${money(row.planned)} | ${kind === 'income' ? 'Received' : 'Spent'} ${money(row.actual)}`,
          x,
          top + 3,
          7,
        );
        const positive = Math.max(row.actual, 0);
        const scale = Math.max(row.planned, positive, 1);
        const within = (248 * Math.min(positive, row.planned)) / scale;
        const filled = (248 * positive) / scale;
        pdf.setFillColor(LINE);
        pdf.roundedRect(x, top + 11, 248, 6, 3, 3, 'F');
        if (within) {
          pdf.setFillColor(GREEN);
          pdf.rect(x, top + 11, within, 6, 'F');
        }
        if (filled > within) {
          pdf.setFillColor(kind === 'income' ? GREEN : RUST);
          pdf.rect(x + within, top + 11, filled - within, 6, 'F');
        }
        if (row.planned && positive > row.planned) {
          const marker = x + (248 * row.planned) / scale;
          pdf.setDrawColor(INK);
          pdf.setLineWidth(0.7);
          pdf.line(marker, top + 9, marker, top + 19);
        }
        let status =
          row.actual < 0
            ? `Net refund ${money(-row.actual)}`
            : !row.planned
              ? row.actual
                ? kind === 'income'
                  ? 'No income planned'
                  : 'Unplanned spending'
                : 'No target set'
              : '';
        if (!status)
          status = `${Math.round((row.actual * 100) / row.planned)}% ${kind === 'income' ? 'received' : 'used'} | ${row.actual > row.planned ? (kind === 'income' ? 'above plan' : 'over budget') : kind === 'income' ? 'still expected' : 'remaining'} ${money(Math.abs(row.planned - row.actual))}`;
        text(status, x, top + 32, 7, kind === 'expense' && row.actual > row.planned ? RUST : MUTED);
      });
      y += height;
    }
  };
  heading('Income - planned and received');
  drawCategories('income');
  newPage();
  text('Your spending plan', MARGIN, y, 27, INK, 'bold');
  y += 24;
  paragraph(
    `${label} | ${state.months[month] ? 'Saved monthly targets' : 'Starter targets; no saved plan for this month'}`,
  );
  paragraph(
    'Green shows amounts within the plan. Red shows spending over the plan. The marker is the planned limit. Refunds reduce spending. Group totals include the general row and subcategories.',
    8,
  );
  drawCategories('expense');
  const totalPages = pdf.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    pdf.setPage(page);
    pdf.setFillColor(GREEN);
    pdf.rect(0, 0, 612, 12, 'F');
    text('HEARTH / HOUSEHOLD BUDGET', MARGIN, 40, 8, GREEN, 'bold');
    pdf.setDrawColor(LINE);
    pdf.line(MARGIN, 758, 568, 758);
    text('Private household report | Saved data only | USD', MARGIN, 777, 7, MUTED);
    pdf.setFont('NotoSans', 'normal');
    pdf.setFontSize(7);
    pdf.setTextColor(MUTED);
    pdf.text(`${page} / ${totalPages}`, 568, 777, { align: 'right' });
  }
  return pdf.output('blob');
}
