import base64
import copy
import io
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import parsers
import server
import reports

CSV = b'Transaction Date,Post Date,Description,Category,Type,Amount,Memo\n09/01/2026,09/02/2026,"MARKET, WEST",Groceries,Sale,-34.25,\n09/03/2026,09/04/2026,RETURN,Shopping,Return,5.00,\n09/04/2026,09/05/2026,AUTOPAY PAYMENT - THANK YOU,,Payment,100.00,\n'


class ParserTests(unittest.TestCase):
    def test_card_signs_post_date_and_quoted_merchant(self):
        rows, _ = parsers.parse_csv(CSV, 'card')
        self.assertEqual([r['kind'] for r in rows], ['expense', 'refund', 'transfer'])
        self.assertEqual([r['cents'] for r in rows], [3425, 500, 10000])
        self.assertEqual(rows[0]['date'], '2026-09-02')
        self.assertEqual(rows[0]['description'], 'MARKET, WEST')

    def test_checking_income_transfer_expense(self):
        raw=b'Details,Posting Date,Description,Amount,Type,Balance\nCREDIT,09/01/2026,PAYROLL,1500.11,ACH,5000\nDEBIT,09/02/2026,ONLINE TRANSFER,-300,ACH,4700\nDEBIT,09/03/2026,COFFEE,-4.50,DEBIT,4695.50\n'
        rows,_=parsers.parse_csv(raw,'bank')
        self.assertEqual([r['kind'] for r in rows],['income','transfer','expense'])
        self.assertEqual(rows[0]['cents'],150011)

    def test_invalid_rows_never_silently_dropped(self):
        with self.assertRaisesRegex(ValueError,'Nothing imported'):
            parsers.parse_csv(b'Date,Description,Amount\n09/01/2026,Valid,-4\ninvalid,Missing,-7\n','bank')

    def test_chase_bank_trailing_empty_fields_and_type_detection(self):
        raw=b'Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #\r\nDEBIT,09/29/2026,Payment to Chase card ending in 1234,-400.00,LOAN_PMT,600.00,,\r\nCREDIT,09/28/2026,"PAYROLL, SAMPLE",1000.25,ACH_CREDIT,1000.00,,, \r\nDEBIT,09/27/2026,STUDENT LOAN,-50.00,ACH_DEBIT,0.00,,\r\n'
        rows,warnings=parsers.parse_csv(raw,'card')
        self.assertEqual([r['kind'] for r in rows],['transfer','income','expense'])
        self.assertEqual([r['cents'] for r in rows],[40000,100025,5000])
        self.assertEqual(rows[1]['description'],'PAYROLL, SAMPLE')
        self.assertTrue(any('Detected a Chase checking/savings' in w for w in warnings))

    def test_nonempty_overflow_is_rejected_even_after_empty_field(self):
        for extra in ('unexpected',',unexpected'):
            raw=('Date,Description,Amount\n09/01/2026,Valid,-4\n09/02/2026,Invalid,-7,'+extra+'\n').encode()
            with self.assertRaisesRegex(ValueError,'Row 3: More values'):
                parsers.parse_csv(raw,'bank')

    def test_cents_no_rounding_or_nan(self):
        self.assertEqual(parsers.cents('(1,234.56)'),-123456)
        for value in ('NaN','Infinity','0.005','x'):
            with self.assertRaises(ValueError): parsers.cents(value)

    def test_pdf_card_year_rollover(self):
        rows,_,unparsed=parsers.parse_pdf_text('12/28 STORE 27.50\n01/02 RETURN -5.25\n01/03 Payment Thank You -50.00\n01/04 WRAPPED DESCRIPTION', 'card','2026-01-15')
        self.assertEqual(rows[0]['date'],'2025-12-28')
        self.assertEqual([r['kind'] for r in rows],['expense','refund','transfer'])
        self.assertEqual(len(unparsed),1)

    def test_pdf_checking_sections_and_running_balance(self):
        text='DEPOSITS AND ADDITIONS\n09/01 PAYROLL 1,500.00 3,000.00\nELECTRONIC WITHDRAWALS\n09/02 UTILITY 100.00 2,900.00\nDAILY ENDING BALANCE\n09/03 2,900.00'
        rows,_,_=parsers.parse_pdf_text(text,'bank','2026-09-30')
        self.assertEqual(len(rows),2)
        self.assertEqual([r['cents'] for r in rows],[150000,10000])
        self.assertEqual([r['kind'] for r in rows],['income','expense'])

    def test_unsupported_pdf_is_actionable(self):
        with self.assertRaisesRegex(ValueError,'Use a Chase CSV'):
            parsers.parse_pdf_text('Scanned page', 'card','2026-09-30')

    @staticmethod
    def pdf_bytes(text='09/02 SYNTHETIC STORE 34.25', password=None):
        # Minimal synthetic PDF, no actual customer statement in test fixtures.
        from pypdf import PdfWriter
        from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject
        writer=PdfWriter(); page=writer.add_blank_page(612,792)
        font=DictionaryObject({NameObject('/Type'):NameObject('/Font'),NameObject('/Subtype'):NameObject('/Type1'),NameObject('/BaseFont'):NameObject('/Helvetica')})
        page[NameObject('/Resources')]=DictionaryObject({NameObject('/Font'):DictionaryObject({NameObject('/F1'):writer._add_object(font)})})
        stream=DecodedStreamObject()
        lines=[line.replace('\\','\\\\').replace('(','\\(').replace(')','\\)') for line in text.splitlines()]
        stream.set_data(('BT /F1 12 Tf 50 700 Td 14 TL '+ ' T* '.join('('+line+') Tj' for line in lines)+' ET').encode())
        page[NameObject('/Contents')]=writer._add_object(stream)
        if password is not None:
            writer.encrypt(user_password=password, owner_password='synthetic-owner')
        data=io.BytesIO();writer.write(data)
        return data.getvalue()

    def test_pdf_binary_extraction(self):
        rows,_,text,_=parsers.parse_pdf(self.pdf_bytes(),'card','2026-09-30')
        self.assertEqual(rows[0]['cents'],3425)
        self.assertIn('SYNTHETIC STORE',text)

    def test_permission_encryption_without_opening_password(self):
        rows,_,_,_=parsers.parse_pdf(self.pdf_bytes(password=''),'card','2026-09-30')
        self.assertEqual(rows[0]['cents'],3425)

    def test_opening_password_still_rejected(self):
        with self.assertRaisesRegex(ValueError,'opening password'):
            parsers.parse_pdf(self.pdf_bytes(password='secret'),'card','2026-09-30')

    def test_chase_detection_and_summary_reconciliation(self):
        text='chase.com/cardhelp\nOpening/Closing Date 12/28/25 - 01/27/26\nPurchases +$34.25\nPayment, Credits -$25.00\nCash Advances $0.00\nBalance Transfers $0.00\nFees Charged $0.00\nInterest Charged $0.00\n12/29 SYNTHETIC STORE 34.25\n01/02 Payment Thank You-Mobile -20.00\n01/03 SYNTHETIC RETURN -5.00\n02/24/26'
        rows,w,_,u=parsers.parse_pdf(self.pdf_bytes(text,password=''),'bank','2026-09-30')
        self.assertEqual([r['kind'] for r in rows],['expense','transfer','refund'])
        self.assertEqual(rows[0]['date'],'2025-12-29')
        self.assertTrue(any('Statement totals verified' in s for s in w))
        self.assertEqual(u,[])
        with self.assertRaisesRegex(ValueError,'do not match'):
            parsers.parse_pdf(self.pdf_bytes(text.replace('STORE 34.25','STORE 30.00')),'card','2026-09-30')
        _,w,_,_=parsers.parse_pdf(self.pdf_bytes(text.replace('Fees Charged $0.00','Fees Charged $10.00')),'card','2026-09-30')
        self.assertFalse(any('Statement totals verified' in s for s in w))


class StoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.original_db=server.DB
        server.DB=Path(self.tmp.name)/'test.sqlite3';server.initialize(server.ROOT / 'app' / 'seed.example.json')

    def tearDown(self):
        server.DB=self.original_db;self.tmp.cleanup()

    def payload(self,raw=CSV,account='Test card'):
        return dict(name='synthetic.csv',content=base64.b64encode(raw).decode(),account=account,account_type='card')

    def test_generic_template_contains_no_financial_amounts(self):
        state=server.get_state()['state']
        totals={k:sum(state['template']['targets'][c['id']] for c in state['categories'] if c['kind']==k) for k in ('expense','income')}
        self.assertEqual(totals,{'expense':0,'income':0})
        self.assertEqual(state['template']['starting'],0)
        self.assertEqual(len(state['categories']),26)
        self.assertEqual(state['transactions'],[])

    def test_atomic_save_conflict_and_history(self):
        initial=server.get_state();state=initial['state'];state['notes']='Updated'
        self.assertEqual(server.save_state(state,0),1)
        with self.assertRaisesRegex(ValueError,'another tab'):server.save_state(state,0)
        state['months']['2026-09']={'starting':-200,'targets':{}}
        server.save_state(state,1)
        with server.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM history').fetchone()[0],2)
        state['months']['2026-09']['starting']=1.5
        with self.assertRaises(ValueError):server.save_state(state,2)
        self.assertEqual(server.get_state()['revision'],2)

    def test_duplicates_overlap_accounts_and_repeated_purchases(self):
        draft=server.preview(self.payload());state=server.get_state()['state']
        for row in draft['rows']:
            for key in ('include','duplicate','source_line','bank_category'):row.pop(key,None)
        state['transactions']=draft['rows'];state['imports']=[{'hash':draft['hash'],'name':draft['name']}]
        server.save_state(state,0)
        same=server.preview(self.payload())
        self.assertTrue(all(r['duplicate'] and not r['include'] for r in same['rows']))
        other=server.preview(self.payload(account='Other card'))
        self.assertFalse(any(r['duplicate'] for r in other['rows']))
        overlap=server.preview(self.payload(CSV+b'09/07/2026,09/07/2026,NEW STORE,,Sale,-20.00,\n'))
        self.assertEqual([r['duplicate'] for r in overlap['rows']],[True,True,True,False])
        same_purchase=b'Date,Description,Amount\n09/20/2026,COFFEE,-4\n09/20/2026,COFFEE,-4\n'
        distinct=server.preview(self.payload(same_purchase))
        self.assertNotEqual(distinct['rows'][0]['fingerprint'],distinct['rows'][1]['fingerprint'])
        self.assertTrue(all(r['include'] for r in distinct['rows']))

    def test_rules_respect_kind_and_category_validation(self):
        state=server.get_state()['state'];state['rules']=[{'match':'MARKET','category':'expense-31'}];server.save_state(state,0)
        draft=server.preview(self.payload());self.assertEqual(draft['rows'][0]['category'],'expense-31')
        bad=copy.deepcopy(state);row=draft['rows'][0];row['kind']='income';bad['transactions']=[row]
        with self.assertRaisesRegex(ValueError,'does not match'):server.save_state(bad,1)

    def test_in_file_duplicates_and_similar_loan_payments_require_review(self):
        raw=b'Date,Description,Amount\n09/18/2026,US DEPT OF EDUCATION 800-555-0100 WI 09/17,-75.00\n09/29/2026,DEPT EDUCATION STUDENT LN PPD ID: 123,-75.00\n09/20/2026,COFFEE,-4\n09/20/2026,COFFEE,-4\n09/21/2026,UNRELATED MERCHANT,-75.00\n08/18/2026,DEPT EDUCATION STUDENT LN,-75.00\n'
        rows=server.preview(self.payload(raw))['rows']
        self.assertTrue(all(r['review_reason'] for r in rows[:4]))
        self.assertTrue(all(r['include'] and not r['duplicate'] for r in rows))
        self.assertFalse(any(r['reviewed'] for r in rows))
        self.assertFalse(rows[4]['review_reason'])
        self.assertFalse(rows[5]['review_reason'])
        self.assertIn('Similar merchant',rows[0]['review_reason'])
        self.assertIn('Same date',rows[2]['review_reason'])

    def test_http_security_and_persistence(self):
        http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start()
        url='http://127.0.0.1:'+str(http.server_port)
        try:
            with urllib.request.urlopen(url+'/api/state') as r:data=json.load(r)
            self.assertEqual(data['token'],server.TOKEN)
            body=json.dumps({'state':data['state'],'revision':0}).encode()
            for headers in ({'Content-Type':'application/json'}, {'X-Budget-Token':server.TOKEN,'Origin':'https://untrusted.example'}):
                with self.assertRaises(urllib.error.HTTPError) as err:urllib.request.urlopen(urllib.request.Request(url+'/api/save',body,headers))
                self.assertEqual(err.exception.code,403)
            with urllib.request.urlopen(urllib.request.Request(url+'/api/save',body,{'X-Budget-Token':server.TOKEN})) as r:self.assertEqual(json.load(r)['revision'],1)
            with self.assertRaises(urllib.error.HTTPError):urllib.request.urlopen(urllib.request.Request(url+'/',headers={'Host':'untrusted.example'}))
            with self.assertRaises(urllib.error.HTTPError):urllib.request.urlopen(url+'/data/budget.sqlite3')
            with urllib.request.urlopen(url+'/api/backup') as r:self.assertEqual(json.load(r)['format'],'hearth-budget-v1')
            with urllib.request.urlopen(url+'/api/report?month=2026-09') as r:
                self.assertEqual(r.headers['Content-Type'],'application/pdf')
                self.assertTrue(r.read().startswith(b'%PDF'))
            with self.assertRaises(urllib.error.HTTPError) as err:urllib.request.urlopen(url+'/api/report?month=invalid')
            self.assertEqual(err.exception.code,400)
        finally:http.shutdown();http.server_close();thread.join()

    def test_pdf_totals_refunds_transfers_and_selected_month(self):
        from pypdf import PdfReader
        state=server.get_state()['state']
        def tx(kind,value,cat='',dt='2026-09-10'):
            return dict(kind=kind,cents=value,category=cat,date=dt)
        state['transactions']=[tx('income',100000,'income-28'),tx('expense',20000,'expense-31'),
                               tx('refund',5000,'expense-31'),tx('expense',3000),tx('income',2500),
                               tx('transfer',1000000),tx('income',999999,'income-28','2026-10-01')]
        state['months']['2026-09']=copy.deepcopy(state['template'])
        state['months']['2026-09']['starting']=12345
        result=reports.month_summary(state,'2026-09')
        self.assertEqual((result['income'],result['spending'],result['uncategorized']),(102500,18000,2))
        self.assertEqual(sum(c['actual'] for c in result['groups']['expense']),18000)
        self.assertEqual(sum(c['actual'] for c in result['groups']['income']),102500)
        before=copy.deepcopy(state)
        pdf=PdfReader(io.BytesIO(reports.build_month_pdf(state,'2026-09')))
        self.assertGreaterEqual(len(pdf.pages),2)
        text='\n'.join(p.extract_text() for p in pdf.pages)
        for value in ('September 2026','$1,025.00','$180.00','$845.00','$968.45','Uncategorized','Saved monthly targets'):
            self.assertIn(value,text)
        self.assertNotIn('$9,999.99',text)
        self.assertEqual(state,before)

    def test_import_save_skips_repeats_but_keeps_distinct_source_occurrences(self):
        raw=b'Date,Description,Amount\n09/01/2026,SAMPLE SHOP,-20\n09/01/2026,SAMPLE SHOP,-20\n'
        preview=server.preview(self.payload(raw))
        rows=[{k:v for k,v in r.items() if k not in ('include','duplicate','review_reason','reviewed','source_line','bank_category')} for r in preview['rows']]
        body=dict(rows=rows,hash=preview['hash'],name='sample.csv',revision=0)
        result=server.save_import(body)
        self.assertEqual(result['added'],2)
        body['revision']=result['revision']
        result=server.save_import(body)
        self.assertEqual((result['added'],result['skipped'],len(result['state']['transactions'])),(0,2,2))
        self.assertEqual(result['revision'],1)
        self.assertEqual(len(result['state']['imports']),1)
        body['revision']=0
        with self.assertRaisesRegex(ValueError,'another tab'):
            server.save_import(body)

    def test_partial_import_allows_remaining_occurrence(self):
        raw=b'Date,Description,Amount\n09/01/2026,SAMPLE SHOP,-20\n09/01/2026,SAMPLE SHOP,-20\n'
        preview=server.preview(self.payload(raw))
        row={k:v for k,v in preview['rows'][0].items() if k not in ('include','duplicate','review_reason','reviewed','source_line','bank_category')}
        server.save_import(dict(rows=[row],hash=preview['hash'],name='partial.csv',revision=0))
        again=server.preview(self.payload(raw))
        self.assertEqual([r['duplicate'] for r in again['rows']],[True,False])

    def test_old_client_cannot_append_saved_fingerprint(self):
        preview=server.preview(self.payload())
        rows=[{k:v for k,v in r.items() if k not in ('include','duplicate','review_reason','reviewed','source_line','bank_category')} for r in preview['rows']]
        result=server.save_import(dict(rows=rows,hash=preview['hash'],name='sample.csv',revision=0))
        state=result['state']
        state['transactions'].append(dict(rows[0],id='different-id'))
        with self.assertRaisesRegex(ValueError,'cannot be added again'):
            server.save_state(state,result['revision'])
        self.assertEqual(len(server.get_state()['state']['transactions']),len(rows))

    def test_subcategory_validation_and_report_totals(self):
        state=server.get_state()['state']
        state['categories'] += [dict(id='housing',name='Housing',kind='expense'),
                                dict(id='hoa',name='HOA',kind='expense',parent='housing')]
        state['template']['targets'].update(housing=10000,hoa=5000)
        server.validate(state)
        report=reports.month_summary(state,'2026-09')
        self.assertEqual(report['planned_spending'],15000)
        self.assertIn('Housing / HOA',[c['name'] for c in report['groups']['expense']])
        state['categories'][-2]['parent']='hoa'
        with self.assertRaisesRegex(ValueError,'top-level'):
            server.validate(state)
        state['categories'][-2].pop('parent')
        state['categories'][-1]['parent']='income-28'
        with self.assertRaisesRegex(ValueError,'same type'):
            server.validate(state)

    def test_pdf_spending_breakdown_includes_zero_and_last_category(self):
        from pypdf import PdfReader
        state=server.get_state()['state']
        state['categories'].append(dict(id='last',name='Last zero spending category',kind='expense'))
        pdf=PdfReader(io.BytesIO(reports.build_month_pdf(state,'2026-09')))
        text='\n'.join(p.extract_text() for p in pdf.pages)
        self.assertEqual(text.count('Last zero spending category'),1)

    def test_progress_status_handles_over_zero_and_refunds(self):
        self.assertEqual(reports.progress_status(10000,15000),'150% used | over budget $50.00')
        self.assertEqual(reports.progress_status(10000,2500),'25% used | remaining $75.00')
        self.assertEqual(reports.progress_status(0,2500),'Unplanned spending')
        self.assertEqual(reports.progress_status(0,0),'No target set')
        self.assertEqual(reports.progress_status(10000,-2500),'Net refund $25.00')
        self.assertIn('150% received',reports.progress_status(10000,15000,'income'))

    def test_delete_batches_are_month_scoped_and_allow_reimport(self):
        preview=server.preview(self.payload())
        rows=[{k:v for k,v in r.items() if k not in ('include','duplicate','review_reason','reviewed','source_line','bank_category')} for r in preview['rows']]
        result=server.save_import(dict(rows=rows,hash=preview['hash'],name='sample.csv',revision=0))
        state=result['state']
        state['transactions'].append(dict(rows[0],id='october',date='2026-10-01',fingerprint='other-source'))
        state['months']['2026-09']=copy.deepcopy(state['template'])
        revision=server.save_state(state,result['revision'])
        original_plan=copy.deepcopy(state['months'])
        for ids in (['october'],['unknown']):
            with self.assertRaisesRegex(ValueError,'chosen month'):
                server.delete_transactions(dict(month='2026-09',ids=ids,revision=revision))
        with self.assertRaisesRegex(ValueError,'another tab'):
            server.delete_transactions(dict(month='2026-09',ids=[rows[0]['id']],revision=0))
        result=server.delete_transactions(dict(month='2026-09',ids=[rows[0]['id']],revision=revision))
        self.assertEqual(result['deleted'],1)
        self.assertEqual(len(result['state']['transactions']),3)
        result=server.delete_transactions(dict(month='2026-09',ids=None,revision=result['revision']))
        self.assertEqual(result['deleted'],2)
        self.assertEqual([t['id'] for t in result['state']['transactions']],['october'])
        self.assertEqual(result['state']['months'],original_plan)
        again=server.preview(self.payload())
        self.assertTrue(all(r['include'] for r in again['rows']))
        with server.connect() as db:
            self.assertGreater(db.execute('SELECT count(*) FROM history').fetchone()[0],0)

    def test_pdf_large_category_list_does_not_drop_rows(self):
        from pypdf import PdfReader
        state=server.get_state()['state']
        for i in range(55):
            state['categories'].append({'id':'extra'+str(i),'name':'Additional category '+str(i),'kind':'expense'})
        pdf=PdfReader(io.BytesIO(reports.build_month_pdf(state,'2026-09')))
        self.assertGreater(len(pdf.pages),2)
        text='\n'.join(p.extract_text() for p in pdf.pages)
        self.assertIn('Additional category 54',text)
        self.assertIn('Person A Paycheck 2',text)


if __name__=='__main__':unittest.main()
