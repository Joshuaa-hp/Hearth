"""Private, on-demand monthly PDF. Uses one saved budget snapshot."""
import io
import re
from datetime import datetime
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Flowable

GREEN = colors.HexColor('#285747')
INK = colors.HexColor('#253D35')
MUTED = colors.HexColor('#6C7A70')
PALE = colors.HexColor('#EFF3EB')
LINE = colors.HexColor('#DEE5DA')
RUST = colors.HexColor('#A05B3E')
WIDTH = 524


def money(value):
    sign = '-' if value < 0 else ''
    return sign + '${:,.2f}'.format(abs(value) / 100)


def month_summary(state, month):
    if not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])', month):
        raise ValueError('Choose a valid budget month (YYYY-MM).')
    datetime.strptime(month, '%Y-%m')
    tx = [t for t in state['transactions'] if t['date'].startswith(month)]
    plan = state['months'].get(month, state['template'])
    totals = {kind: sum(t['cents'] for t in tx if t['kind'] == kind)
              for kind in ('income', 'expense', 'refund', 'transfer')}
    groups = {}
    for kind in ('expense', 'income'):
        group = []
        for cat in state['categories']:
            if cat['kind'] != kind:
                continue
            actual = sum((-1 if t['kind'] == 'refund' else 1) * t['cents']
                         for t in tx if t.get('category') == cat['id'] and
                         (t['kind'] == kind or kind == 'expense' and t['kind'] == 'refund'))
            group.append({'name': cat['name'], 'planned': plan['targets'].get(cat['id'], 0), 'actual': actual})
        uncategorized = [t for t in tx if not t.get('category') and
                         (t['kind'] == kind or kind == 'expense' and t['kind'] == 'refund')]
        if uncategorized:
            group.append({'name': 'Uncategorized', 'planned': 0,
                          'actual': sum((-1 if t['kind'] == 'refund' else 1) * t['cents'] for t in uncategorized)})
        groups[kind] = group
    return {'month': month, 'transactions': tx, 'plan': plan, 'totals': totals, 'groups': groups,
            'income': totals['income'], 'spending': totals['expense'] - totals['refund'],
            'planned_income': sum(c['planned'] for c in groups['income']),
            'planned_spending': sum(c['planned'] for c in groups['expense']),
            'uncategorized': sum(not t.get('category') and t['kind'] != 'transfer' for t in tx),
            'saved_plan': month in state['months']}


STYLES = {
    'title': ParagraphStyle('title', fontName='Times-Roman', fontSize=32, leading=37, textColor=INK),
    'subtitle': ParagraphStyle('subtitle', fontName='Helvetica', fontSize=9, leading=14, textColor=MUTED),
    'section': ParagraphStyle('section', fontName='Helvetica-Bold', fontSize=12, leading=17, textColor=INK, spaceAfter=8),
    'body': ParagraphStyle('body', fontName='Helvetica', fontSize=9, leading=13, textColor=INK),
    'small': ParagraphStyle('small', fontName='Helvetica', fontSize=8, leading=11, textColor=MUTED),
    'cell': ParagraphStyle('cell', fontName='Helvetica', fontSize=9, leading=11, textColor=INK),
    'num': ParagraphStyle('num', fontName='Helvetica', fontSize=9, leading=11, alignment=TA_RIGHT, textColor=INK),
}


def paragraph(text, style='body'):
    return Paragraph(escape(str(text)), STYLES[style])


class Metrics(Flowable):
    width, height = WIDTH, 96

    def __init__(self, items):
        super().__init__()
        self.width, self.height = WIDTH, 96
        self.items = items

    def draw(self):
        c = self.canv
        for i, (label, value, foot) in enumerate(self.items):
            x, w = i * 180, 164
            c.setFillColor(GREEN if i == 0 else PALE)
            c.roundRect(x, 0, w, 96, 9, stroke=0, fill=1)
            c.setFillColor(colors.white if i == 0 else INK)
            c.setFont('Helvetica', 9); c.drawString(x + 14, 75, label)
            size = min(24, 24 * (w - 28) / max(stringWidth(value, 'Times-Roman', 24), 1))
            c.setFont('Times-Roman', size); c.drawString(x + 14, 41, value)
            c.setFont('Helvetica', 8); c.drawString(x + 14, 18, foot)


class SpendingBars(Flowable):
    width, height = WIDTH, 170

    def __init__(self, groups):
        super().__init__()
        self.width, self.height = WIDTH, 150
        self.rows = sorted((g for g in groups if g['actual'] > 0), key=lambda g: -g['actual'])[:6]

    def draw(self):
        c = self.canv
        if not self.rows:
            c.setFillColor(PALE); c.roundRect(0, 5, WIDTH, 140, 8, stroke=0, fill=1)
            c.setFillColor(MUTED); c.setFont('Helvetica', 11)
            c.drawCentredString(WIDTH / 2, 85, 'No positive net spending recorded for this month.')
            return
        scale = max(g['actual'] for g in self.rows)
        for i, g in enumerate(self.rows):
            y = 133 - i * 24
            name = g['name']
            while stringWidth(name, 'Helvetica', 9) > 172 and len(name) > 2:
                name = name[:-2] + '…'
            c.setFillColor(INK); c.setFont('Helvetica', 9); c.drawString(0, y, name)
            c.setFillColor(LINE); c.roundRect(184, y - 1, 238, 8, 4, stroke=0, fill=1)
            bar_width = max(1, 238 * g['actual']/scale)
            c.setFillColor(GREEN); c.roundRect(184, y - 1, bar_width, 8, min(4, bar_width/2), stroke=0, fill=1)
            c.setFillColor(INK); c.drawRightString(WIDTH, y, money(g['actual']))


def mini_table(title, pairs):
    data = [[paragraph(title, 'section'), '']]
    data += [[paragraph(label, 'small'), paragraph(value, 'num')] for label, value in pairs]
    table = Table(data, colWidths=[151, 97])
    table.setStyle(TableStyle([
        ('SPAN', (0, 0), (-1, 0)), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 0), ('RIGHTPADDING', (0, 0), (-1, -1), 0),
        ('TOPPADDING', (0, 0), (-1, -1), 4), ('BOTTOMPADDING', (0, 0), (-1, -1), 7),
        ('LINEABOVE', (0, -1), (-1, -1), .5, LINE),
    ]))
    return table


def category_table(groups, kind):
    rows = [['Category', 'Planned', 'Actual', 'Remaining' if kind == 'expense' else 'Still expected']]
    rows += [[paragraph(g['name'], 'cell'), paragraph(money(g['planned']), 'num'),
              paragraph(money(g['actual']), 'num'), paragraph(money(g['planned']-g['actual']), 'num')] for g in groups]
    planned, actual = sum(g['planned'] for g in groups), sum(g['actual'] for g in groups)
    rows.append(['Total', money(planned), money(actual), money(planned-actual)])
    table = Table(rows, colWidths=[245, 93, 93, 93], repeatRows=1, hAlign='LEFT')
    styles = [
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'), ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white), ('BACKGROUND', (0, 0), (-1, 0), GREEN),
        ('ALIGN', (1, 0), (-1, -1), 'RIGHT'), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 8), ('RIGHTPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 2), ('BOTTOMPADDING', (0, 0), (-1, -1), 2),
        ('ROWBACKGROUNDS', (0, 1), (-1, -2), [colors.white, colors.HexColor('#F4F6F0')]),
        ('BACKGROUND', (0, -1), (-1, -1), PALE), ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
        ('TEXTCOLOR', (0, -1), (-1, -1), INK), ('LINEABOVE', (0, -1), (-1, -1), .5, LINE),
    ]
    table.setStyle(TableStyle(styles))
    return table


def build_month_pdf(state, month):
    data = month_summary(state, month)
    label = datetime.strptime(month, '%Y-%m').strftime('%B %Y')
    out = io.BytesIO()
    doc = SimpleDocTemplate(out, pagesize=letter, rightMargin=38, leftMargin=38,
                            topMargin=54, bottomMargin=42, title='Hearth | '+label+' budget',
                            author='Hearth household budget', allowSplitting=1)

    def page_frame(canvas, document):
        canvas.saveState()
        canvas.setFillColor(GREEN); canvas.rect(0, 779, 612, 13, fill=1, stroke=0)
        canvas.setFont('Helvetica-Bold', 8); canvas.drawString(44, 755, 'HEARTH / HOUSEHOLD BUDGET')
        canvas.setFillColor(MUTED); canvas.setFont('Helvetica', 8); canvas.drawRightString(568, 755, label.upper())
        canvas.setStrokeColor(LINE); canvas.line(44, 34, 568, 34)
        canvas.setFont('Helvetica', 7); canvas.drawString(44, 21, 'Private household report | Saved data only | USD')
        canvas.drawRightString(568, 21, str(document.page))
        canvas.restoreState()

    net = data['income'] - data['spending']
    gap = data['planned_income'] - data['planned_spending']
    story = [paragraph(label, 'title'), paragraph('Your month in focus', 'subtitle'), Spacer(1, 12),
             Metrics([('Income received', money(data['income']), 'Planned '+money(data['planned_income'])),
                      ('Net spending', money(data['spending']), 'Refunds included'),
                      ('Income less spending', money(net), 'Transfers excluded')]),
             Spacer(1, 16), paragraph('Where your money went', 'section'),
             paragraph('Largest categories by net spending. The full breakdown follows on page 2.', 'small'),
             Spacer(1, 6), SpendingBars(data['groups']['expense']), Spacer(1, 6)]
    left = mini_table('The spending plan', [('Planned income', money(data['planned_income'])),
                      ('Planned expenses', money(data['planned_spending'])),
                      ('Planned shortfall' if gap < 0 else 'Unallocated income', money(abs(gap)))])
    right = mini_table('Budget balance', [('Starting balance', money(data['plan']['starting'])),
                       ('Income less spending', money(net)), ('Budget ending balance', money(data['plan']['starting'] + net))])
    pair = Table([[left, '', right]], colWidths=[248, 28, 248])
    pair.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LEFTPADDING',(0,0),(-1,-1),0), ('RIGHTPADDING',(0,0),(-1,-1),0)]))
    story += [pair, Spacer(1, 12)]
    transfers = sum(t['kind'] == 'transfer' for t in data['transactions'])
    activity = '%s saved transactions. %s transfers/card payments are excluded from income and spending. Refunds recorded: %s.' % (len(data['transactions']), transfers, money(data['totals']['refund']))
    story += [paragraph(activity, 'small'), Spacer(1, 6)]
    if data['uncategorized']:
        story += [paragraph('%s transactions still need a category. Their amounts are included in the totals and the Uncategorized rows.' % data['uncategorized'], 'small'), Spacer(1, 6)]
    story += [paragraph('Budget ending balance is a planning calculation, not a reconciled bank balance. Only saved entries dated in this month are included; this report does not establish that every account has been imported.', 'small'),
              PageBreak(), paragraph('Plan & actuals', 'title'),
              paragraph(label+' | '+('Saved monthly targets' if data['saved_plan'] else 'Original workbook targets; no saved plan for this month'), 'subtitle'),
              Spacer(1, 14), paragraph('Expenses', 'section'), category_table(data['groups']['expense'], 'expense'),
              Spacer(1, 14), paragraph('Income', 'section'), category_table(data['groups']['income'], 'income'),
              Spacer(1, 12), paragraph('Expense actuals include refunds as reductions. A negative remaining amount means spending exceeded the target; negative still expected means income exceeded its target. Transfers do not appear in these category totals.', 'small')]
    doc.build(story, onFirstPage=page_frame, onLaterPages=page_frame)
    return out.getvalue()
