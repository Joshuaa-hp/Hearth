'use strict';
let state, revision, token, view = 'overview', draft = null, saving = false, page = 0;
const $ = (s, parent = document) => parent.querySelector(s);
const $$ = (s, parent = document) => [...parent.querySelectorAll(s)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = value => new Intl.NumberFormat('en-US', {style:'currency',currency:'USD'}).format(value / 100);
const uid = () => crypto.randomUUID();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
$('#month').value = today().slice(0,7);
const month = () => $('#month').value;
const plan = () => state.months[month()] || state.template;
const transactions = () => state.transactions.filter(t => t.date.startsWith(month()));
const categoryName = id => state.categories.find(c => c.id === id)?.name || 'Uncategorized';
const total = (rows, kind) => rows.reduce((sum,t) => sum + (t.kind === kind ? t.cents : 0), 0);
const targetTotal = kind => state.categories.filter(c => c.kind === kind).reduce((s,c) => s + (plan().targets[c.id] || 0),0);
function amount(value, signed = false) {
  if (!(signed ? /^-?\d+(\.\d{1,2})?$/ : /^\d+(\.\d{1,2})?$/).test(String(value))) throw Error('Enter an amount with no more than two decimal places.');
  const n = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(n) || Math.abs(n) > 100000000000) throw Error('Amount is too large.');
  return n;
}
function notify(message, error = false) { const box=$('#notice'); box.hidden=false; box.textContent=message; box.className=error?'error':''; }
async function api(path, body) {
  const r=await fetch(path, body ? {method:'POST',headers:{'Content-Type':'application/json','X-Budget-Token':token},body:JSON.stringify(body)} : {});
  const data=await r.json(); if(!r.ok) throw Error(data.error || 'Request failed.'); return data;
}
async function commit(change, message='Saved on this computer.') {
  if(saving) return false;
  saving=true; const next=structuredClone(state);
  try { change(next); const result=await api('/api/save',{state:next,revision}); state=next; revision=result.revision; notify(message); return true; }
  catch(error) { notify(error.message + ' Your unsaved changes remain on screen.',true); return false; }
  finally { saving=false; }
}
const heading=(title,subtitle,buttons='')=>`<div class="page-heading"><div><div class="eyebrow">Your household, at a glance</div><h1>${title}</h1><p class="subtitle">${subtitle}</p></div><div class="actions">${buttons}</div></div>`;
const catOptions=(kind, selected='')=>`<option value="">Uncategorized</option>` + (kind==='transfer' ? '' : state.categories.filter(c=>c.kind===(kind==='income'?'income':'expense')).map(c=>`<option value="${esc(c.id)}" ${c.id===selected?'selected':''}>${esc(c.name)}</option>`).join(''));
const kindOptions=selected=>[['expense','Expense'],['income','Income'],['refund','Refund'],['transfer','Transfer / card payment']].map(([v,l])=>`<option value="${v}" ${selected===v?'selected':''}>${l}</option>`).join('');
function overview() {
 const tx=transactions(), income=total(tx,'income'), expenses=total(tx,'expense')-total(tx,'refund'), remaining=targetTotal('expense')-expenses;
 const categories=state.categories.filter(c=>c.kind==='expense').map(c=>({...c,actual:tx.reduce((s,t)=>s+(t.category===c.id?(t.kind==='expense'?t.cents:t.kind==='refund'?-t.cents:0):0),0),target:plan().targets[c.id]||0})).sort((a,b)=>b.actual-a.actual||b.target-a.target);
 const missing=tx.filter(t=>!t.category&&t.kind!=='transfer').length;
 const gap=targetTotal('income')-targetTotal('expense');
 const label=new Date(month()+'-15T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'});
 return heading('A little clarity for '+esc(label.split(' ')[0])+'.',esc(label)+' only · Saved months stay available in the month picker.',`<button data-action="export-pdf">Export month PDF</button><button data-action="add">+ Add transaction</button><button class="primary" data-go="import">↓ Import transactions</button>`)+
 `<div class="stats"><article class="stat"><div class="stat-label">Left in your spending plan</div><div class="stat-value">${money(remaining)}</div><div class="stat-foot">${money(expenses)} of ${money(targetTotal('expense'))} used</div></article><article class="stat"><div class="stat-label">Income this month</div><div class="stat-value">${money(income)}</div><div class="stat-foot">${money(targetTotal('income'))} planned</div></article><article class="stat"><div class="stat-label">Net income less spending</div><div class="stat-value">${money(income-expenses)}</div><div class="stat-foot">Refunds included · transfers excluded</div></article></div>`+
 `<div class="grid"><div><section class="panel"><div class="panel-heading"><h2>Where your money goes</h2><button class="text-button" data-go="plan">See monthly plan ↗</button></div>${!tx.length?'<div class="empty"><div class="empty-mark">↙</div><h3>Your month starts here</h3><div>Bring in your Chase transactions.<br>Review the details, then see the whole picture.</div><button class="primary" data-go="import">Import your first file</button></div>':''}${missing?`<div class="callout">${missing} transaction${missing===1?' needs':'s need'} a category. These are included in totals. <button class="text-button" data-action="review-uncategorized">Review now →</button></div>`:''}${categories.slice(0,6).map(c=>`<div class="category-row"><div class="row-top"><span>${esc(c.name)}</span><span>${money(c.actual)} <small>/ ${money(c.target)}</small></span></div><progress max="${Math.max(c.target,c.actual,1)}" value="${Math.max(c.actual,0)}" aria-label="${esc(c.name)} spending"></progress></div>`).join('')}</section><section class="panel"><div class="panel-heading"><h2>Recent transactions</h2><button class="text-button" data-go="transactions">View all ↗</button></div>${tx.length?ledger(tx.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5)): '<p class="muted">Your saved transactions will appear here.</p>'}</section></div><div><section class="panel"><div class="panel-heading"><h2>The monthly plan</h2><span class="pill">${state.months[month()]?'Saved plan':'Template targets'}</span></div><div class="summary-line"><span>Planned income</span><strong>${money(targetTotal('income'))}</strong></div><div class="summary-line"><span>Planned expenses</span><strong>${money(targetTotal('expense'))}</strong></div><div class="summary-line total"><span>${gap<0?'Planned shortfall':'Unallocated income'}</span><strong class="${gap<0?'danger':''}">${money(Math.abs(gap))}</strong></div>${gap<0?'<div class="callout">Your planned expenses exceed your income. Adjust your targets when you plan the month ahead.</div>':''}<button class="text-button spaced" data-go="plan">Adjust this month’s plan →</button><div class="summary-line"><span>Starting balance</span><span>${money(plan().starting)}</span></div><div class="summary-line"><span>Budget ending balance</span><strong>${money(plan().starting+income-expenses)}</strong></div><p class="footer-note">Starting balance + income − spending. This is a budget calculation, not a bank balance. Savings allocations count as expenses only when entered as expenses.</p></section><section class="panel"><div class="panel-heading"><h2>Notes for us</h2><span class="tiny muted">Household notes</span></div><label><span class="muted">Keep next month in mind.</span><textarea id="notes" class="notes" maxlength="10000">${esc(state.notes)}</textarea></label><button data-action="save-notes">Save notes</button></section></div></div>`;
}
function ledger(rows, editable=false) {return `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Transaction</th><th>Category</th><th class="num">Amount</th><th></th></tr></thead><tbody>${rows.map(t=>`<tr><td>${esc(t.date.slice(5))}</td><td><span class="ledger-description">${esc(t.description)}</span><span class="ledger-note">${esc(t.account)} · ${esc(t.kind)}${t.note?' · '+esc(t.note):''}</span></td><td>${editable&&t.kind!=='transfer'?`<select data-saved-category="${esc(t.id)}" aria-label="Category for ${esc(t.description)}">${catOptions(t.kind,t.category)}</select>`:`<span class="${!t.category&&t.kind!=='transfer'?'unmatched':''}">${t.kind==='transfer'?'Excluded from budget':esc(categoryName(t.category))}</span>`}</td><td class="num ${['income','refund'].includes(t.kind)?'success':''}">${t.kind==='refund'?'−':''}${money(t.cents)}</td><td><button data-edit="${esc(t.id)}" class="text-button">Edit</button></td></tr>`).join('')}</tbody></table></div>`;}
let search='', filter='all';
function transactionView() {
 const rows=transactions().filter(t=>(filter==='all'||filter==='uncategorized'&&!t.category&&t.kind!=='transfer'||t.kind===filter)&&`${t.description} ${t.account} ${t.note} ${categoryName(t.category)}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date));
 const count=Math.ceil(rows.length/100); page=Math.min(page,Math.max(count-1,0));
 return heading('Every detail, in one place.','Showing '+esc(month())+' only. Choose another month above to view its saved transactions.',`<button data-action="export-pdf">Export month PDF</button><button data-action="export-csv">Export month CSV</button><button class="primary" data-action="add">+ Add transaction</button>`)+`<section class="panel"><div class="toolbar"><input id="search" type="search" placeholder="Search description, account, or category" aria-label="Search transactions" value="${esc(search)}"><select id="filter" aria-label="Filter transactions">${[['all','All transactions'],['uncategorized','Needs a category'],['expense','Expenses'],['income','Income'],['refund','Refunds'],['transfer','Transfers / payments']].map(([v,l])=>`<option value="${v}" ${filter===v?'selected':''}>${l}</option>`).join('')}</select></div><div class="muted">${rows.length} transactions · ${money(total(rows,'expense')-total(rows,'refund'))} net spending</div>${rows.length?ledger(rows.slice(page*100,(page+1)*100),true):'<div class="empty"><h3>No transactions here yet</h3>Import a file or add a transaction to get started.</div>'}${count>1?`<div class="actions spaced"><button data-action="prev-page" ${!page?'disabled':''}>Previous</button><span>Page ${page+1} of ${count}</span><button data-action="next-page" ${page===count-1?'disabled':''}>Next</button></div>`:''}</section>`;
}
function planView() {return heading('Give every dollar a place.','Adjust the plan for this month. Your other months stay separate.',`<button data-action="copy-previous">Copy previous month</button><button class="primary" data-action="save-plan">Save monthly plan</button>`)+`<section class="panel"><div class="plan-top"><label>Starting balance ($)<input id="starting" type="number" step="0.01" value="${(plan().starting/100).toFixed(2)}"></label><p class="muted">${state.months[month()]?'This month has its own saved targets.':'This month is using the original workbook targets until you save.'}</p></div><div class="grid">${['expense','income'].map(kind=>`<div><div class="panel-heading"><h2>${kind==='expense'?'Expenses':'Income'}</h2><strong>${money(targetTotal(kind))} planned</strong></div><div class="table-wrap"><table><thead><tr><th>Category</th><th class="num">Planned ($)</th><th class="num">Actual</th><th class="num">${kind==='expense'?'Remaining':'Still expected'}</th></tr></thead><tbody>${state.categories.filter(c=>c.kind===kind).map(c=>{const actual=transactions().reduce((s,t)=>s+(t.category===c.id?(t.kind==='refund'?-t.cents:t.kind===kind?t.cents:0):0),0), target=plan().targets[c.id]||0;return `<tr><td>${esc(c.name)}</td><td class="num"><input class="target" data-category="${esc(c.id)}" type="number" min="0" step="0.01" aria-label="${esc(c.name)} planned dollars" value="${(target/100).toFixed(2)}"></td><td class="num">${money(actual)}</td><td class="num ${target<actual?'danger':''}">${money(target-actual)}</td></tr>`;}).join('')}</tbody></table></div></div>`).join('')}</div><p class="footer-note">Refunds reduce the expense category they are assigned to. Transfers and card payments are excluded from the budget. Uncategorized spending is included on the overview but has no category row here.</p></section>`;}
let importAccount='Chase checking', importType='bank', statementEnd=today();
function importView() {
 if(draft) return reviewView();
 return heading('Less typing. More clarity.','Import a Chase download, review the details, and save it to your budget.')+`<section class="panel import-config"><div class="form-grid"><label>Account nickname<input id="import-account" value="${esc(importAccount)}" maxlength="100" placeholder="e.g. Chase checking"></label><label>Account type<select id="import-type"><option value="bank" ${importType==='bank'?'selected':''}>Checking / savings</option><option value="card" ${importType==='card'?'selected':''}>Credit card</option></select></label></div><p class="muted">Use the same nickname each time for reliable duplicate checks. Never enter your account number.</p><label>Statement ending date (PDF only)<input type="date" id="statement-end" value="${statementEnd}"></label><div class="dropzone"><div class="upload-icon">↓</div><h2>Bring your transactions home</h2><div class="muted">Chase CSV downloads or text-based PDF statements · up to 15 MB</div><input type="file" id="import-file" accept=".csv,.pdf" aria-label="Choose Chase CSV or PDF"><button class="primary" id="parse-file" data-action="parse">Preview transactions</button></div><div class="callout spaced"><strong>CSV gives the most reliable results.</strong><p>PDF layouts vary. You’ll see extracted text alongside the review so you can check for missing rows. Scanned statements are not supported.</p></div><p class="footer-note">Files are processed on this computer. The app does not save the original file or contact a parsing service. Transactions are saved only when you confirm the review.</p></section>`;
}
function reviewStatus(r,i) {
 const checkbox=`<label class="check-label review-check"><input type="checkbox" data-reviewed-row="${i}" aria-label="Reviewed row ${i+1}" ${r.reviewed?'checked':''}>Reviewed</label>`;
 if(r.review_reason) return checkbox+`<span class="pill ${r.reviewed?'':'warn'}">${r.reviewed?'Reviewed':r.duplicate?'Matches saved activity':'Similar payment'}</span><p class="tiny muted">${esc(r.review_reason)}</p>`;
 return checkbox+`<span class="pill ${!r.category&&r.kind!=='transfer'?'warn':''}">${!r.category&&r.kind!=='transfer'?'Needs category':'Ready'}</span>`;
}
function updateReview() {
 const included=draft.rows.filter(r=>r.include);
 $('[data-action="save-import"]').textContent=`Save ${included.length} transactions`;
 $('.review-top h2').innerHTML=`${included.length} selected <span class="pill">${draft.rows.filter(r=>r.review_reason&&!r.reviewed).length} rows need duplicate review</span>`;
 $('.review-top p').textContent=`${money(total(included,'income'))} income · ${money(total(included,'expense')-total(included,'refund'))} net spending · ${included.filter(r=>r.kind==='transfer').length} transfers`;
 $('#review-confirm').checked=Boolean(draft.confirmed);
 const flagged=$('#review-filter').value==='flagged';
 $$('.review-table tbody tr').forEach(tr=>{const i=Number(tr.dataset.row),r=draft.rows[i];tr.hidden=flagged&&(!r.review_reason||r.reviewed);$('.review-status',tr).innerHTML=reviewStatus(r,i);});
}
function reviewView() {
 const included=draft.rows.filter(r=>r.include), duplicates=draft.rows.filter(r=>r.review_reason).length;
 return heading('A quick check, then you’re done.',esc(draft.name),`<button data-action="discard-import">Discard preview</button><button class="primary" data-action="save-import">Save ${included.length} transactions</button>`)+`<section class="panel"><div class="review-top"><div><h2>${included.length} selected <span class="pill">${duplicates} duplicate / similar-payment flags</span></h2><p class="muted">${money(total(included,'income'))} income · ${money(total(included,'expense')-total(included,'refund'))} net spending · ${included.filter(r=>r.kind==='transfer').length} transfers</p></div><div class="review-total">${draft.rows.length} rows found</div></div><ul class="warning-list">${draft.warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul><div class="toolbar"><select id="review-filter" aria-label="Review filter"><option value="all">All rows</option><option value="flagged">Needs duplicate review</option></select><button data-action="select-all">Select all</button><button data-action="select-new">Select non-duplicates</button><button data-action="select-none">Clear selection</button><button data-action="review-selected">Mark selected as reviewed</button><select id="bulk-category" aria-label="Category for selected rows"><option value="">Set category for selected rows…</option>${state.categories.map(c=>`<option value="${esc(c.id)}">${esc(c.name)} (${c.kind})</option>`).join('')}</select><button data-action="bulk-category">Apply category</button></div><div class="table-wrap review-table"><table><thead><tr><th>Save</th><th>Date</th><th>Description</th><th>Amount ($)</th><th>Type</th><th>Category</th><th>Review</th></tr></thead><tbody>${draft.rows.map((r,i)=>`<tr data-row="${i}"><td><input type="checkbox" data-field="include" aria-label="Include row ${i+1}" ${r.include?'checked':''}></td><td><input data-field="date" aria-label="Date row ${i+1}" type="date" value="${esc(r.date)}"></td><td><input class="description" data-field="description" aria-label="Description row ${i+1}" value="${esc(r.description)}" maxlength="1000"></td><td><input data-field="cents" aria-label="Amount row ${i+1}" type="number" min="0" step="0.01" value="${(r.cents/100).toFixed(2)}"></td><td><select data-field="kind" aria-label="Type row ${i+1}">${kindOptions(r.kind)}</select></td><td><select data-field="category" aria-label="Category row ${i+1}" ${r.kind==='transfer'?'disabled':''}>${catOptions(r.kind,r.category)}</select></td><td class="review-status">${reviewStatus(r,i)}</td></tr>`).join('')}</tbody></table></div>${draft.text?`<details class="spaced"><summary>Compare with extracted statement text${draft.unparsed.length?' · '+draft.unparsed.length+' unparsed dated lines':''}</summary><pre class="source-text">${esc(draft.text)}</pre></details>`:''}<label class="check-label spaced"><input id="review-confirm" type="checkbox" ${draft.confirmed?'checked':''}>I checked the selected rows, amounts, transaction types, and any missing or duplicate transactions.</label><p class="footer-note">Transactions appear in the month of the date shown here, even if that differs from the month currently selected. PDFs may show purchase dates; CSVs use posting dates when available. Rows without a category can be categorized later.</p></section>`;
}
function settingsView(){ return heading('Make it feel like your budget.','Keep your categories familiar. Teach repeat merchants where they belong.')+`<div class="grid"><section class="panel"><div class="panel-heading"><h2>Your categories</h2><button class="primary" data-action="save-categories">Save names</button></div><p class="muted">Rename categories to fit your household.</p><div class="table-wrap"><table><thead><tr><th>Name</th><th>Type</th></tr></thead><tbody>${state.categories.map(c=>`<tr><td><input class="category-name" data-id="${esc(c.id)}" value="${esc(c.name)}" maxlength="100" aria-label="Rename ${esc(c.name)}"></td><td>${c.kind}</td></tr>`).join('')}</tbody></table></div><h3 class="spaced">Add a category</h3><div class="setting-row spaced"><label>Name<input id="new-category" maxlength="100"></label><label>Type<select id="new-kind"><option value="expense">Expense</option><option value="income">Income</option></select></label><button data-action="add-category">Add</button></div></section><div><section class="panel"><h2>Merchant rules</h2><p class="muted">When a description contains this text, suggest a category on future imports. First matching rule wins. Rules never change transaction types.</p><label>Description contains<input id="rule-match" placeholder="e.g. TRADER JOE" maxlength="100"></label><label>Suggest category<select id="rule-category">${state.categories.map(c=>`<option value="${esc(c.id)}">${esc(c.name)} (${c.kind})</option>`).join('')}</select></label><button class="primary" data-action="add-rule">Add rule</button>${state.rules.length?state.rules.map((r,i)=>`<div class="category-row spaced"><div class="row-top"><strong>${esc(r.match)}</strong><button class="text-button danger" data-delete-rule="${i}">Remove</button></div><span class="muted">${esc(categoryName(r.category))}</span></div>`).join(''):'<p class="muted spaced">No rules yet. Add merchants you recognize after reviewing your first import.</p>'}</section><section class="panel"><h2>Local by design</h2><p class="muted">Your budget is stored in the project folder on this computer. This app has no analytics, cloud sync, or external parsing service.</p><button data-action="backup">Download budget backup</button><p class="footer-note">Backups contain financial information. Keep them somewhere private. The app also retains the last 20 saved versions for local recovery.</p></section></div></div>`;}
function render(){ $('#content').innerHTML=({overview,transactions:transactionView,plan:planView,import:importView,settings:settingsView}[view])(); $$('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view)); }
function go(next){view=next;page=0;render();window.scrollTo(0,0);}
async function parseFile(){
 const file=$('#import-file').files[0]; if(!file) throw Error('Choose a CSV or PDF file first.');
 if(file.size>15*1024*1024) throw Error('Maximum file size is 15 MB.');
 importAccount=$('#import-account').value.trim();importType=$('#import-type').value;statementEnd=$('#statement-end').value;
 if(!importAccount) throw Error('Enter an account nickname.');
 const button=$('#parse-file');button.disabled=true;button.textContent='Reading on your computer…';
 try{const content=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=()=>reject(Error('Unable to read file.'));r.readAsDataURL(file);});
 draft=await api('/api/preview',{content,name:file.name,account:importAccount,account_type:importType,statement_end:statementEnd});render();}
 finally{if(button.isConnected){button.disabled=false;button.textContent='Preview transactions';}}
}
function editTransaction(id){
 const existing=state.transactions.find(t=>t.id===id), t=existing||{id:'',date:today().startsWith(month())?today():month()+'-01',cents:0,description:'',kind:'expense',category:'',account:importAccount,note:''};
 const form=$('#transaction-form');form.reset();
 ['id','date','description','kind','account','note'].forEach(k=>form.elements[k].value=t[k]||'');
 form.elements.amount.value=existing?(t.cents/100).toFixed(2):'';
 form.elements.category.innerHTML=catOptions(t.kind,t.category);form.elements.category.disabled=t.kind==='transfer';
 $('#editor-title').textContent=existing?'Edit transaction':'Add transaction';$('#delete-transaction').hidden=!existing;$('#editor').showModal();
}
function download(filename, content, type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
async function exportPDF(){
 const targetMonth=month();
 const buttons=$$('[data-action="export-pdf"]');buttons.forEach(b=>b.disabled=true);
 try{
  const response=await fetch('/api/report?month='+encodeURIComponent(targetMonth));
  if(!response.ok){const result=await response.json();throw Error(result.error||'Unable to create PDF.');}
  download('hearth-'+targetMonth+'.pdf',await response.blob(),'application/pdf');
  notify('Monthly PDF downloaded. It reflects your saved transactions and saved plan.');
 }finally{buttons.forEach(b=>b.disabled=false);}
}
async function saveCategory(el){
 const id=el.dataset.savedCategory,previous=state.transactions.find(t=>t.id===id)?.category||'',category=el.value;
 if(saving){el.value=previous;return;}
 const controls=$$('[data-saved-category]');controls.forEach(c=>c.disabled=true);
 try{
  const ok=await commit(s=>{const t=s.transactions.find(t=>t.id===id);if(!t)throw Error('Transaction not found.');t.category=category;},'Category saved. Your budget and PDF now use this category.');
  if(!ok)el.value=previous;
  else if(filter==='uncategorized'&&category){
   const x=window.scrollX,y=window.scrollY;render();window.scrollTo(x,y);
  }
 }finally{controls.forEach(c=>c.disabled=false);}
}
async function backup(){const value=await api('/api/backup');download('hearth-backup-'+today()+'.json',JSON.stringify(value,null,2),'application/json');notify('Backup downloaded. Store it somewhere private.');}
function exportCSV(){const cell=x=>'"'+String(/^[\s]*[=+\-@]/.test(String(x))?"'"+x:x).replace(/"/g,'""')+'"';const rows=[['Date','Amount','Description','Type','Category','Account','Note'],...transactions().map(t=>[t.date,(t.cents/100).toFixed(2),t.description,t.kind,t.category?categoryName(t.category):'',t.account,t.note||''])];download('hearth-'+month()+'.csv','\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv');}
const actions={
 add:()=>editTransaction(), parse:parseFile, backup, 'export-csv':exportCSV, 'export-pdf':exportPDF,
 'save-notes':async()=>{const notes=$('#notes').value;if(await commit(s=>s.notes=notes))render();},
 'review-uncategorized':()=>{filter='uncategorized';go('transactions');},
 'prev-page':()=>{page--;render();},'next-page':()=>{page++;render();},
 'discard-import':()=>{if(confirm('Discard this unsaved import preview?')){draft=null;render();}},
 'select-all':()=>{draft.rows.forEach(r=>r.include=true);draft.confirmed=false;$$('.review-table [data-field=include]').forEach(el=>el.checked=true);updateReview();},
 'review-selected':()=>{const selected=draft.rows.filter(r=>r.include);if(!selected.length)throw Error('Select the transactions you want to mark reviewed first.');selected.forEach(r=>r.reviewed=true);draft.confirmed=false;updateReview();const matches=selected.filter(r=>r.duplicate).length;notify(`Marked ${selected.length} selected transactions reviewed.${matches?` ${matches} match saved activity; saving them adds another copy.`:''}`);},
 'select-new':()=>{draft.rows.forEach(r=>r.include=!r.duplicate);draft.confirmed=false;$$('.review-table [data-field=include]').forEach(el=>el.checked=draft.rows[Number(el.closest('[data-row]').dataset.row)].include);updateReview();},
 'select-none':()=>{draft.rows.forEach(r=>r.include=false);draft.confirmed=false;$$('.review-table [data-field=include]').forEach(el=>el.checked=false);updateReview();},
 'bulk-category':()=>{const id=$('#bulk-category').value,c=state.categories.find(c=>c.id===id);if(!c)throw Error('Choose a category first.');draft.rows.forEach(r=>{if(r.include&&r.kind!=='transfer'&&(r.kind==='income'?'income':'expense')===c.kind)r.category=id;});draft.confirmed=false;$$('.review-table [data-field=category]').forEach(el=>el.value=draft.rows[Number(el.closest('[data-row]').dataset.row)].category);updateReview();},
 'save-import':async()=>{if(!draft.confirmed)throw Error('Check the review confirmation before saving.');const selected=draft.rows.filter(r=>r.include);if(!selected.length)throw Error('Select at least one transaction.');if(selected.some(r=>r.review_reason&&!r.reviewed))throw Error('Review each selected flagged row, or deselect it, before saving.');const clean=selected.map(({include,duplicate,review_reason,reviewed,source_line,bank_category,...r})=>r);if(await commit(s=>{s.transactions.push(...clean);s.imports.push({hash:draft.hash,name:draft.name});},`Saved ${clean.length} transactions. Their recorded dates determine the budget month.`)){draft=null;go('transactions');}},
 'save-plan':async()=>{const starting=amount($('#starting').value,true),targets={};$$('.target').forEach(el=>targets[el.dataset.category]=amount(el.value));if(await commit(s=>s.months[month()]={starting,targets}))render();},
 'copy-previous':async()=>{const d=new Date(month()+'-15T12:00:00');d.setMonth(d.getMonth()-1);const previous=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;if(!state.months[previous])throw Error('No saved plan exists for the previous month.');if(!confirm('Replace this month’s plan with the previous month’s targets and starting balance?'))return;if(await commit(s=>s.months[month()]=structuredClone(s.months[previous]),'Copied previous plan. Check the starting balance for this month.'))render();},
 'save-categories':async()=>{const names=$$('.category-name').map(el=>[el.dataset.id,el.value.trim()]);if(names.some(([,n])=>!n))throw Error('Category names cannot be empty.');if(await commit(s=>names.forEach(([id,name])=>s.categories.find(c=>c.id===id).name=name)))render();},
 'add-category':async()=>{const name=$('#new-category').value.trim(),kind=$('#new-kind').value;if(!name)throw Error('Enter a category name.');if(await commit(s=>s.categories.push({id:uid(),name,kind})))render();},
 'add-rule':async()=>{const match=$('#rule-match').value.trim(),category=$('#rule-category').value;if(!match)throw Error('Enter text to match a merchant description.');if(await commit(s=>s.rules.push({match,category})))render();}
};
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;try{if(b.dataset.view)go(b.dataset.view);else if(b.dataset.go)go(b.dataset.go);else if(b.dataset.edit)editTransaction(b.dataset.edit);else if(b.dataset.action)await actions[b.dataset.action]();else if(b.dataset.deleteRule!==undefined){if(await commit(s=>s.rules.splice(Number(b.dataset.deleteRule),1)))render();}}catch(error){notify(error.message,true);}});
$('#content').addEventListener('change',async e=>{
 const el=e.target;
 try {
  if(el.dataset.savedCategory){await saveCategory(el);}
  else if(el.dataset.reviewedRow!==undefined){draft.rows[Number(el.dataset.reviewedRow)].reviewed=el.checked;draft.confirmed=false;updateReview();}
  else if(el.dataset.field){
   const tr=el.closest('[data-row]'), row=draft.rows[Number(tr.dataset.row)], field=el.dataset.field;
   draft.confirmed=false;
   row[field]=field==='include'?el.checked:field==='cents'?amount(el.value):el.value;
   if(['date','description','cents','kind'].includes(field))row.reviewed=false;
   if(field==='kind'){
    row.category='';const cat=$('[data-field="category"]',tr);
    cat.innerHTML=catOptions(row.kind);cat.disabled=row.kind==='transfer';
   }
   updateReview();
  }else if(el.id==='review-filter')updateReview();
  else if(el.id==='review-confirm')draft.confirmed=el.checked;
  else if(el.id==='filter'){filter=el.value;page=0;render();}
  else if(el.id==='search'){search=el.value;page=0;render();}
 }catch(error){
  if(el.dataset.field==='cents'){const r=draft.rows[Number(el.closest('[data-row]').dataset.row)];el.value=(r.cents/100).toFixed(2);updateReview();}
  notify(error.message+' That edit was not applied.',true);
 }
});
$('#month').addEventListener('change',()=>{if(!month()){$('#month').value=today().slice(0,7);}page=0;render();});
$('#backup').addEventListener('click',()=>backup().catch(e=>notify(e.message,true)));
$('#close-editor').addEventListener('click',()=>$('#editor').close());
$('#transaction-form').elements.kind.addEventListener('change',e=>{const field=$('#transaction-form').elements.category;field.innerHTML=catOptions(e.target.value);field.disabled=e.target.value==='transfer';});
$('#transaction-form').addEventListener('submit',async e=>{e.preventDefault();try{const f=e.target.elements,id=f.id.value;const existing=state.transactions.find(t=>t.id===id);const tx={...existing,id:id||uid(),date:f.date.value,cents:amount(f.amount.value),description:f.description.value.trim(),kind:f.kind.value,category:f.kind.value==='transfer'?'':f.category.value,account:f.account.value.trim(),note:f.note.value};if(await commit(s=>{const idx=s.transactions.findIndex(t=>t.id===id);if(idx<0)s.transactions.push(tx);else s.transactions[idx]=tx;})){ $('#editor').close();render();}}catch(error){notify(error.message,true);}});
$('#delete-transaction').addEventListener('click',async()=>{const id=$('#transaction-form').elements.id.value;if(confirm('Delete this transaction? A previous saved version remains in local recovery history.')&&await commit(s=>s.transactions=s.transactions.filter(t=>t.id!==id))){$('#editor').close();render();}});
window.addEventListener('beforeunload',e=>{if(draft||saving){e.preventDefault();e.returnValue='';}});
api('/api/state').then(data=>{state=data.state;revision=data.revision;token=data.token;render();}).catch(e=>{$('#content').innerHTML='<h1>Unable to open your budget</h1><p>Check that the local server is running, then reload this page.</p>';notify(e.message,true);});
