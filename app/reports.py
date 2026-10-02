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
        ordered = [c for parent in state['categories'] if not parent.get('parent')
                   for c in [parent] + [child for child in state['categories'] if child.get('parent') == parent['id']]]
        for cat in ordered:
            if cat['kind'] != kind:
                continue
            actual = sum((-1 if t['kind'] == 'refund' else 1) * t['cents']
                         for t in tx if t.get('category') == cat['id'] and
                         (t['kind'] == kind or kind == 'expense' and t['kind'] == 'refund'))
            target = plan['targets'].get(cat['id'], 0)
            if cat.get('archived') and not actual and not target:
                continue
            parent = next((c for c in state['categories'] if c['id'] == cat.get('parent')), None)
            name = (parent['name'] + ' / ' if parent else '') + cat['name']
            group.append({'name': name, 'planned': target, 'actual': actual, 'id': cat['id'], 'parent': cat.get('parent', '')})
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


def progress_status(planned, actual, kind='expense'):
    if actual < 0:
        return 'Net refund ' + money(-actual)
    if not planned:
        return ('No income planned' if kind == 'income' else 'Unplanned spending') if actual else 'No target set'
    percent = actual * 100 / planned
    if kind == 'income':
        suffix = ('above plan ' + money(actual-planned)) if actual > planned else ('still expected ' + money(planned-actual))
        return '{:.0f}% received | '.format(percent) + suffix
    suffix = ('over budget ' + money(actual-planned)) if actual > planned else ('remaining ' + money(planned-actual))
    return '{:.0f}% used | '.format(percent) + suffix


class CategoryProgress(Flowable):
    def __init__(self, category, kind, width=252):
        super().__init__()
        self.category, self.kind, self.width = category, kind, width
        style = ParagraphStyle('category-progress', parent=STYLES['cell'],
                               fontName='Helvetica-Bold' if category.get('subtotal') else 'Helvetica')
        self.name = Paragraph(escape(category['name']), style)
        _, self.name_height = self.name.wrap(width, 10000)
        self.height = self.name_height + 31

    def draw(self):
        c, g, w = self.canv, self.category, self.width
        self.name.drawOn(c, 0, self.height-self.name_height)
        planned, actual = g['planned'], g['actual']
        line = 'Planned ' + money(planned) + ' | ' + ('Received ' if self.kind == 'income' else 'Spent ') + money(actual)
        size = min(8, 8*w/max(stringWidth(line, 'Helvetica', 8), 1))
        c.setFillColor(MUTED); c.setFont('Helvetica', size); c.drawString(0, 23, line)
        positive = max(actual, 0)
        scale = max(planned, positive, 1)
        c.setFillColor(LINE); c.roundRect(0, 12, w, 6, 3, stroke=0, fill=1)
        fill = w*positive/scale
        within = w*min(positive, planned)/scale
        if within:
            c.setFillColor(GREEN); c.rect(0, 12, within, 6, stroke=0, fill=1)
        if fill > within:
            c.setFillColor(GREEN if self.kind == 'income' else RUST)
            c.rect(within, 12, fill-within, 6, stroke=0, fill=1)
        if planned and positive > planned:
            marker=w*planned/scale
            c.setStrokeColor(INK); c.setLineWidth(.7); c.line(marker,10,marker,20)
        status = progress_status(planned,actual,self.kind)
        c.setFillColor(RUST if self.kind == 'expense' and actual > planned else MUTED)
        size = min(7, 7*w/max(stringWidth(status, 'Helvetica', 7), 1))
        c.setFont('Helvetica', size); c.drawString(0, 0, status)


def category_progress(groups, kind):
    items=[]
    for g in groups:
        children=[c for c in groups if c.get('parent') == g.get('id') and g.get('id')]
        if children:
            items.append(dict(name=g['name']+' total', planned=g['planned']+sum(c['planned'] for c in children),
                              actual=g['actual']+sum(c['actual'] for c in children), subtotal=True))
        items.append(dict(g,name=g['name']+(' (general)' if children else '')))
    rows=[]
    for i in range(0,len(items),2):
        rows.append([CategoryProgress(items[i],kind), '',
                     CategoryProgress(items[i+1],kind) if i+1<len(items) else ''])
    if not rows:
        return paragraph('No categories for this type.', 'small')
    table=Table(rows,colWidths=[252,20,252],hAlign='LEFT')
    table.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),
                              ('LEFTPADDING',(0,0),(-1,-1),0),('RIGHTPADDING',(0,0),(-1,-1),0),
                              ('TOPPADDING',(0,0),(-1,-1),2),('BOTTOMPADDING',(0,0),(-1,-1),4)]))
    return table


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
             Spacer(1, 16)]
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
              Spacer(1, 16), paragraph('Income - planned & received', 'section'),
              category_progress(data['groups']['income'], 'income'),
              PageBreak(), paragraph('Your spending plan', 'title'),
              paragraph(label+' | '+('Saved monthly targets' if data['saved_plan'] else 'Starter targets; no saved plan for this month'), 'subtitle'),
              Spacer(1, 8), paragraph('Planned '+money(data['planned_spending'])+' | Spent '+money(data['spending']), 'section'),
              paragraph('Green shows spending within the plan. Red shows spending over the plan; the marker is the planned limit. Refunds reduce spending. Group totals summarize their general row and subcategories.', 'small'),
              Spacer(1, 10), category_progress(data['groups']['expense'], 'expense'),
              Spacer(1, 8), paragraph('All active categories are included, plus historical categories with spending or planned amounts. Transfers/card payments are excluded. Zero-target categories show unplanned spending when applicable.', 'small')]
    doc.build(story, onFirstPage=page_frame, onLaterPages=page_frame)
    return out.getvalue()
