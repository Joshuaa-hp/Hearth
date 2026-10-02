'use strict';
let state, revision, token, view = 'overview', draft = null, saving = false, page = 0;
const $ = (s, parent = document) => parent.querySelector(s);
const $$ = (s, parent = document) => [...parent.querySelectorAll(s)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = value => new Intl.NumberFormat('en-US', {style:'currency',currency:'USD'}).format(value / 100);
const uid = () => crypto.randomUUID();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const previousMonth = () => {const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;};
try { $('#month').value=(/^\d{4}-(0[1-9]|1[0-2])$/.test(localStorage.getItem('hearth-month')||'')?localStorage.getItem('hearth-month'):previousMonth()); } catch { $('#month').value=previousMonth(); }
function setMonth(value){$('#month').value=value;try{localStorage.setItem('hearth-month',value);}catch{}}
const month = () => $('#month').value;
const plan = () => state.months[month()] || state.template;
const transactions = () => state.transactions.filter(t => t.date.startsWith(month()));
const categoryName = id => {const c=state.categories.find(c=>c.id===id);if(!c)return 'Uncategorized';const parent=state.categories.find(p=>p.id===c.parent);return (parent?parent.name+' / ':'')+c.name;};
const orderedCategories = () => state.categories.filter(c=>!c.parent).flatMap(c=>[c,...state.categories.filter(k=>k.parent===c.id)]);
const categoryActual = (c,tx=transactions()) => tx.reduce((sum,t)=>sum+(t.category===c.id?(t.kind==='refund'?-t.cents:t.kind===c.kind?t.cents:0):0),0);
const visibleCategories = () => orderedCategories().filter(c=>!c.archived||categoryActual(c)!==0||(plan().targets[c.id]||0)!==0);
const duplicateIds = () => {const seen=new Map();state.transactions.forEach(t=>{if(t.fingerprint)seen.set(t.fingerprint,(seen.get(t.fingerprint)||0)+1);});return new Set(state.transactions.filter(t=>seen.get(t.fingerprint)>1).map(t=>t.id));};
function parentOptions(kind,selected='',self=''){return '<option value="">Top-level category</option>'+state.categories.filter(c=>!c.parent&&(!c.archived||c.id===selected)&&c.kind===kind&&c.id!==self).map(c=>`<option value="${esc(c.id)}" ${selected===c.id?'selected':''}>${esc(categoryName(c.id))}</option>`).join('');}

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
const catOptions=(kind, selected='')=>`<option value="">Uncategorized</option>` + (kind==='transfer' ? '' : orderedCategories().filter(c=>(!c.archived||c.id===selected)&&c.kind===(kind==='income'?'income':'expense')).map(c=>`<option value="${esc(c.id)}" ${c.id===selected?'selected':''}>${esc(categoryName(c.id))}</option>`).join(''));
const kindOptions=selected=>[['expense','Expense'],['income','Income'],['refund','Refund'],['transfer','Transfer / card payment']].map(([v,l])=>`<option value="${v}" ${selected===v?'selected':''}>${l}</option>`).join('');
function overview() {
 const tx=transactions(), income=total(tx,'income'), expenses=total(tx,'expense')-total(tx,'refund'), remaining=targetTotal('expense')-expenses;
 const categories=state.categories.filter(c=>c.kind==='expense'&&!c.parent).map(c=>{const members=[c,...state.categories.filter(k=>k.parent===c.id)];return {...c,members,actual:members.reduce((n,k)=>n+categoryActual(k,tx),0),target:members.reduce((n,k)=>n+(plan().targets[k.id]||0),0)};}).sort((a,b)=>b.actual-a.actual||b.target-a.target);
 const missing=tx.filter(t=>!t.category&&t.kind!=='transfer').length;
 const gap=targetTotal('income')-targetTotal('expense');
 const label=new Date(month()+'-15T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'});
 return heading('A little clarity for '+esc(label.split(' ')[0])+'.',esc(label)+' only · Saved months stay available in the month picker.',`<button data-action="export-pdf">Export month PDF</button><button data-action="add">+ Add transaction</button><button class="primary" data-go="import">↓ Import transactions</button>`)+
 `<div class="stats"><article class="stat"><div class="stat-label">Left in your spending plan</div><div class="stat-value">${money(remaining)}</div><div class="stat-foot">${money(expenses)} of ${money(targetTotal('expense'))} used</div></article><article class="stat"><div class="stat-label">Income this month</div><div class="stat-value">${money(income)}</div><div class="stat-foot">${money(targetTotal('income'))} planned</div></article><article class="stat"><div class="stat-label">Net income less spending</div><div class="stat-value">${money(income-expenses)}</div><div class="stat-foot">Refunds included · transfers excluded</div></article></div>`+
 `<div class="grid"><div><section class="panel"><div class="panel-heading"><h2>Where your money goes</h2><button class="text-button" data-go="plan">See monthly plan ↗</button></div>${!tx.length?'<div class="empty"><div class="empty-mark">↙</div><h3>Your month starts here</h3><div>Bring in your Chase transactions.<br>Review the details, then see the whole picture.</div><button class="primary" data-go="import">Import your first file</button></div>':''}${missing?`<div class="callout">${missing} transaction${missing===1?' needs':'s need'} a category. These are included in totals. <button class="text-button" data-action="review-uncategorized">Review now →</button></div>`:''}${categories.filter(c=>!c.archived||c.actual||c.target).map(c=>`<div class="category-row"><div class="row-top"><span>${esc(c.name)}</span><span>${money(c.actual)} <small>/ ${money(c.target)}</small></span></div><progress max="${Math.max(c.target,c.actual,1)}" value="${Math.max(c.actual,0)}" aria-label="${esc(c.name)} spending"></progress>${c.members.length>1?`<details><summary class="tiny muted">Show subcategories</summary>${c.members.map(k=>`<div class="summary-line tiny"><span>${esc(k.id===c.id?'General':k.name)}</span><span>${money(categoryActual(k,tx))} / ${money(plan().targets[k.id]||0)}</span></div>`).join('')}</details>`:''}</div>`).join('')}</section><section class="panel"><div class="panel-heading"><h2>Recent transactions</h2><button class="text-button" data-go="transactions">View all ↗</button></div>${tx.length?ledger(tx.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5)): '<p class="muted">Your saved transactions will appear here.</p>'}</section></div><div><section class="panel"><div class="panel-heading"><h2>The monthly plan</h2><span class="pill">${state.months[month()]?'Saved plan':'Template targets'}</span></div><div class="summary-line"><span>Planned income</span><strong>${money(targetTotal('income'))}</strong></div><div class="summary-line"><span>Planned expenses</span><strong>${money(targetTotal('expense'))}</strong></div><div class="summary-line total"><span>${gap<0?'Planned shortfall':'Unallocated income'}</span><strong class="${gap<0?'danger':''}">${money(Math.abs(gap))}</strong></div>${gap<0?'<div class="callout">Your planned expenses exceed your income. Adjust your targets when you plan the month ahead.</div>':''}<button class="text-button spaced" data-go="plan">Adjust this month’s plan →</button><div class="summary-line"><span>Starting balance</span><span>${money(plan().starting)}</span></div><div class="summary-line"><span>Budget ending balance</span><strong>${money(plan().starting+income-expenses)}</strong></div><p class="footer-note">Starting balance + income − spending. This is a budget calculation, not a bank balance. Savings allocations count as expenses only when entered as expenses.</p></section><section class="panel"><div class="panel-heading"><h2>Notes for us</h2><span class="tiny muted">Household notes</span></div><label><span class="muted">Keep next month in mind.</span><textarea id="notes" class="notes" maxlength="10000">${esc(state.notes)}</textarea></label><button data-action="save-notes">Save notes</button></section></div></div>`;
}
function ledger(rows, editable=false) {return `<div class="table-wrap"><table><thead><tr>${editable?'<th>Select</th>':''}<th>Date</th><th>Transaction</th><th>Category</th><th class="num">Amount</th><th></th></tr></thead><tbody>${rows.map(t=>`<tr>${editable?`<td><input type="checkbox" data-select-tx="${esc(t.id)}" aria-label="Select ${esc(t.description)} on ${esc(t.date)}" ${selectedTransactions.has(t.id)?'checked':''}></td>`:''}<td>${esc(t.date.slice(5))}</td><td><span class="ledger-description">${esc(t.description)}</span><span class="ledger-note">${esc(t.account)} · ${esc(t.kind)}${t.note?' · '+esc(t.note):''}</span></td><td>${editable&&t.kind!=='transfer'?`<select data-saved-category="${esc(t.id)}" aria-label="Category for ${esc(t.description)}">${catOptions(t.kind,t.category)}</select>`:`<span class="${!t.category&&t.kind!=='transfer'?'unmatched':''}">${t.kind==='transfer'?'Excluded from budget':esc(categoryName(t.category))}</span>`}</td><td class="num ${['income','refund'].includes(t.kind)?'success':''}">${t.kind==='refund'?'−':''}${money(t.cents)}</td><td><button data-edit="${esc(t.id)}" class="text-button">Edit</button></td></tr>`).join('')}</tbody></table></div>`;}
let search='', filter='all', selectedTransactions=new Set(), selectionMonth='';
function filteredTransactions(){
 return transactions().filter(t=>(filter==='all'||filter==='duplicates'&&duplicateIds().has(t.id)||filter==='uncategorized'&&!t.category&&t.kind!=='transfer'||t.kind===filter)&&`${t.description} ${t.account} ${t.note} ${categoryName(t.category)}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date));
}
function transactionView() {
 if(selectionMonth!==month()){selectedTransactions.clear();selectionMonth=month();}
 const valid=new Set(transactions().map(t=>t.id));selectedTransactions=new Set([...selectedTransactions].filter(id=>valid.has(id)));
 const rows=filteredTransactions();
 const count=Math.ceil(rows.length/100); page=Math.min(page,Math.max(count-1,0));
 return heading('Every detail, in one place.','Showing '+esc(month())+' only. Choose another month above to view its saved transactions.',`<button data-action="export-pdf">Export month PDF</button><button data-action="export-csv">Export month CSV</button><button class="danger" data-action="clear-month" ${transactions().length?'':'disabled'}>Clear month</button><button class="primary" data-action="add">+ Add transaction</button>`)+`<section class="panel">${transactions().some(t=>duplicateIds().has(t.id))?'<div class="callout">Saved duplicate copies were found. Filter by Saved duplicate copies to compare them. Check categories and notes before removing copies. <button data-go="duplicates">Review saved duplicates</button></div>':''}<div class="toolbar"><input id="search" type="search" placeholder="Search description, account, or category" aria-label="Search transactions" value="${esc(search)}"><select id="filter" aria-label="Filter transactions">${[['all','All transactions'],['duplicates','Saved duplicate copies'],['uncategorized','Needs a category'],['expense','Expenses'],['income','Income'],['refund','Refunds'],['transfer','Transfers / payments']].map(([v,l])=>`<option value="${v}" ${filter===v?'selected':''}>${l}</option>`).join('')}</select></div><div class="toolbar batch-actions"><button data-action="select-filtered">Select all filtered rows</button><button data-action="clear-tx-selection">Clear selection</button><span id="selected-count">${selectedTransactions.size} selected across pages and filters</span><button class="danger" data-action="delete-selected" ${selectedTransactions.size?'':'disabled'}>Delete selected</button></div><div class="muted">${rows.length} transactions · ${money(total(rows,'expense')-total(rows,'refund'))} net spending</div>${rows.length?ledger(rows.slice(page*100,(page+1)*100),true):'<div class="empty"><h3>No transactions here yet</h3>Import a file or add a transaction to get started.</div>'}${count>1?`<div class="actions spaced"><button data-action="prev-page" ${!page?'disabled':''}>Previous</button><span>Page ${page+1} of ${count}</span><button data-action="next-page" ${page===count-1?'disabled':''}>Next</button></div>`:''}</section>`;
}
function updateTransactionSelection(){
 $('#selected-count').textContent=`${selectedTransactions.size} selected across pages and filters`;
 $('[data-action="delete-selected"]').disabled=!selectedTransactions.size;
 $$('[data-select-tx]').forEach(el=>el.checked=selectedTransactions.has(el.dataset.selectTx));
}
async function deleteBatch(entireMonth=false){
 if(saving)return;
 const targetMonth=month(),monthIds=new Set(transactions().map(t=>t.id));
 const ids=entireMonth?[...monthIds]:[...selectedTransactions].filter(id=>monthIds.has(id));
 if(!ids.length)throw Error('Select transactions to delete first.');
 if(!await confirmChange(`Delete ${ids.length} transaction${ids.length===1?'':'s'} from ${targetMonth}${entireMonth?' (the entire month, including hidden and filtered rows)':''}? Your categories and spending plan are kept. A previous saved version remains in local recovery history.`))return;
 if(saving)return;
 saving=true;
 try{
  const result=await api('/api/delete-transactions',{month:targetMonth,ids:entireMonth?null:ids,revision});
  state=result.state;revision=result.revision;selectedTransactions.clear();page=0;render();
  notify(`Deleted ${result.deleted} transactions from ${targetMonth}. You can import this activity again to start fresh.`);
 }finally{saving=false;}
}
function planView() {
 const current=plan(),excluded=current.excluded||[];
 const available=orderedCategories().filter(c=>!c.archived);
 return heading('Give every dollar a place.','Set targets for the month you are reviewing. Remove affects this plan only.',`<button data-go="settings">Manage categories & subcategories</button><button data-action="copy-previous">Copy previous month</button><button class="primary" data-action="save-plan">Save monthly plan</button>`)+`<section class="panel"><div class="plan-top"><label>Starting balance ($)<input id="starting" type="number" step="0.01" value="${(current.starting/100).toFixed(2)}"></label><p class="muted">${state.months[month()]?'Saved monthly targets':'Starter targets until you save this month'}</p></div><div class="toolbar"><select id="plan-add" aria-label="Category to add to this month"><option value="">Choose a removed category…</option>${available.filter(c=>excluded.includes(c.id)).map(c=>`<option value="${esc(c.id)}">${esc(categoryName(c.id))}</option>`).join('')}</select><button data-action="plan-add">Add to this month</button><button data-go="settings">Create a category</button></div><div class="plan-sections">${['expense','income'].map(kind=>`<div><h2>${kind==='expense'?'Expenses':'Income'}</h2><div class="table-wrap"><table><thead><tr><th>Category</th><th>Planned ($)</th><th>Actual</th><th>Remaining</th><th></th></tr></thead><tbody>${visibleCategories().filter(c=>c.kind===kind).map(c=>{const actual=categoryActual(c),target=current.targets[c.id]||0,removed=excluded.includes(c.id);if(removed&&!actual)return '';const kids=state.categories.filter(k=>k.parent===c.id);const group=kids.length?`<tr class="category-group"><td colspan="5"><strong>${esc(c.name)} total · ${money(target+kids.reduce((n,k)=>n+(current.targets[k.id]||0),0))} planned / ${money(actual+kids.reduce((n,k)=>n+categoryActual(k),0))} actual</strong></td></tr>`:'';return group+`<tr><td>${esc(c.parent?'↳ '+c.name:kids.length?c.name+' (general)':c.name)}${removed?' · outside plan':''}${c.archived?' · archived':''}</td><td><input class="target" data-category="${esc(c.id)}" type="number" min="0" step="0.01" aria-label="${esc(categoryName(c.id))} planned dollars" value="${(target/100).toFixed(2)}" ${removed?'disabled':''}></td><td>${money(actual)}</td><td>${money(target-actual)}</td><td>${removed?'':`<button class="text-button" data-plan-remove="${esc(c.id)}">Remove</button>`}</td></tr>`;}).join('')}</tbody></table></div></div>`).join('')}</div><p class="footer-note">Group totals include their general row and subcategories once. Removed categories with spending remain visible so actuals are not hidden.</p></section>`;
}
function collectPlan(){const targets={...plan().targets};$$('.target').forEach(el=>targets[el.dataset.category]=el.disabled?0:amount(el.value));return {starting:amount($('#starting').value,true),targets,excluded:[...(plan().excluded||[])]};}
async function removeFromPlan(id){const next=collectPlan();next.targets[id]=0;next.excluded=[...new Set([...next.excluded,id])];if(await commit(s=>s.months[month()]=next,'Removed from this month’s plan. Recorded spending is unchanged.'))render();}
let importAccount='Chase checking', importType='bank', statementEnd=today();
function importView() {
 if(draft) return reviewView();
 return heading('Less typing. More clarity.','Import a Chase download, review the details, and save it to your budget.')+`<section class="panel import-config"><div class="form-grid"><label>Account nickname<input id="import-account" value="${esc(importAccount)}" maxlength="100" placeholder="e.g. Chase checking"></label><label>Account type<select id="import-type"><option value="bank" ${importType==='bank'?'selected':''}>Checking / savings</option><option value="card" ${importType==='card'?'selected':''}>Credit card</option></select></label></div><p class="muted">Use the same nickname each time for reliable duplicate checks. Never enter your account number.</p><label>Statement ending date (PDF only)<input type="date" id="statement-end" value="${statementEnd}"></label><div class="dropzone"><div class="upload-icon">↓</div><h2>Bring your transactions home</h2><div class="muted">Chase CSV downloads or text-based PDF statements · up to 15 MB</div><input type="file" id="import-file" accept=".csv,.pdf" aria-label="Choose Chase CSV or PDF"><button class="primary" id="parse-file" data-action="parse">Preview transactions</button></div><div class="callout spaced"><strong>CSV gives the most reliable results.</strong><p>PDF layouts vary. You’ll see extracted text alongside the review so you can check for missing rows. Scanned statements are not supported.</p></div><p class="footer-note">Files are processed on this computer. The app does not save the original file or contact a parsing service. Transactions are saved only when you confirm the review.</p></section>`;
}
function reviewStatus(r,i) {
 const checkbox=`<label class="check-label review-check"><input type="checkbox" data-reviewed-row="${i}" aria-label="Reviewed row ${i+1}" ${r.reviewed?'checked':''}>Reviewed</label>`;
 if(r.review_reason) return checkbox+`<span class="pill ${r.reviewed?'':'warn'}">${r.reviewed?'Reviewed':r.duplicate?'Already saved - will be skipped':'Similar payment'}</span><p class="tiny muted">${esc(r.review_reason)}</p>`;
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
 return heading('A quick check, then you’re done.',esc(draft.name),`<button data-action="discard-import">Discard preview</button><button class="primary" data-action="save-import">Save ${included.length} transactions</button>`)+`<section class="panel"><div class="review-top"><div><h2>${included.length} selected <span class="pill">${duplicates} duplicate / similar-payment flags</span></h2><p class="muted">${money(total(included,'income'))} income · ${money(total(included,'expense')-total(included,'refund'))} net spending · ${included.filter(r=>r.kind==='transfer').length} transfers</p></div><div class="review-total">${draft.rows.length} rows found</div></div><ul class="warning-list">${draft.warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul><div class="toolbar"><select id="review-filter" aria-label="Review filter"><option value="all">All rows</option><option value="flagged">Needs duplicate review</option></select><button data-action="select-all">Select all</button><button data-action="select-new">Select non-duplicates</button><button data-action="select-none">Clear selection</button><button data-action="review-selected">Mark selected as reviewed</button><select id="bulk-category" aria-label="Category for selected rows"><option value="">Set category for selected rows…</option>${state.categories.filter(c=>!c.archived).map(c=>`<option value="${esc(c.id)}">${esc(categoryName(c.id))} (${c.kind})</option>`).join('')}</select><button data-action="bulk-category">Apply category</button></div><div class="table-wrap review-table"><table><thead><tr><th>Save</th><th>Date</th><th>Description</th><th>Amount ($)</th><th>Type</th><th>Category</th><th>Review</th></tr></thead><tbody>${draft.rows.map((r,i)=>`<tr data-row="${i}"><td><input type="checkbox" data-field="include" aria-label="Include row ${i+1}" ${r.include?'checked':''}></td><td><input data-field="date" aria-label="Date row ${i+1}" type="date" value="${esc(r.date)}"></td><td><input class="description" data-field="description" aria-label="Description row ${i+1}" value="${esc(r.description)}" maxlength="1000"></td><td><input data-field="cents" aria-label="Amount row ${i+1}" type="number" min="0" step="0.01" value="${(r.cents/100).toFixed(2)}"></td><td><select data-field="kind" aria-label="Type row ${i+1}">${kindOptions(r.kind)}</select></td><td><select data-field="category" aria-label="Category row ${i+1}" ${r.kind==='transfer'?'disabled':''}>${catOptions(r.kind,r.category)}</select></td><td class="review-status">${reviewStatus(r,i)}</td></tr>`).join('')}</tbody></table></div>${draft.text?`<details class="spaced"><summary>Compare with extracted statement text${draft.unparsed.length?' · '+draft.unparsed.length+' unparsed dated lines':''}</summary><pre class="source-text">${esc(draft.text)}</pre></details>`:''}<label class="check-label spaced"><input id="review-confirm" type="checkbox" ${draft.confirmed?'checked':''}>I checked the selected rows, amounts, transaction types, and any missing or duplicate transactions.</label><p class="footer-note">Transactions appear in the month of the date shown here, even if that differs from the month currently selected. PDFs may show purchase dates; CSVs use posting dates when available. Rows without a category can be categorized later.</p></section>`;
}
let showArchived=false;
function settingsView(){ return heading('Make it feel like your budget.','Keep your categories familiar. Teach repeat merchants where they belong.')+`<div class="settings-sections"><section class="panel"><div class="panel-heading"><h2>Your categories</h2><button class="primary" data-action="save-categories">Save names</button></div><p class="muted">Create Housing, then choose it as the parent of Mortgage and HOA. Archive removes a category from future use while preserving history. Remove from a single month in Monthly plan. Save names also saves parent changes.</p><label class="check-label"><input id="show-archived" type="checkbox" ${showArchived?'checked':''}>Show archived categories</label><div class="table-wrap"><table><thead><tr><th>Name</th><th>Type</th><th>Parent</th><th></th></tr></thead><tbody>${orderedCategories().filter(c=>showArchived||!c.archived).map(c=>`<tr><td><input class="category-name" data-id="${esc(c.id)}" value="${esc(c.name)}" maxlength="100" aria-label="Rename ${esc(c.name)}"></td><td>${c.kind}</td><td><select data-parent="${esc(c.id)}" aria-label="Parent for ${esc(c.name)}">${parentOptions(c.kind,c.parent,c.id)}</select></td><td><button data-archive-category="${esc(c.id)}">${c.archived?'Restore':'Archive'}</button></td></tr>`).join('')}</tbody></table></div><h3 class="spaced">Add a category</h3><div class="setting-row spaced"><label>Name<input id="new-category" maxlength="100"></label><label>Type<select id="new-kind"><option value="expense">Expense</option><option value="income">Income</option></select></label><label>Parent<select id="new-parent">${parentOptions('expense')}</select></label><button data-action="add-category">Add</button></div></section><div><section class="panel"><h2>Merchant rules</h2><p class="muted">Merchant rules remember repeat descriptions. For example, a rule containing TRADER JOE can suggest Grocery on your next import. Matching ignores capitalization. The first matching rule of the right income/expense type wins; put specific rules first. You can change the suggestion during review. Rules do not alter saved transactions or turn card payments into expenses. You can choose a subcategory such as Housing / HOA.</p><label>Description contains<input id="rule-match" placeholder="e.g. TRADER JOE" maxlength="100"></label><label>Suggest category<select id="rule-category">${state.categories.filter(c=>!c.archived).map(c=>`<option value="${esc(c.id)}">${esc(categoryName(c.id))} (${c.kind})</option>`).join('')}</select></label><button class="primary" data-action="add-rule">Add rule</button>${state.rules.length?state.rules.map((r,i)=>`<div class="category-row spaced"><div class="row-top"><strong>${esc(r.match)}</strong><button class="text-button danger" data-delete-rule="${i}">Remove</button></div><span class="muted">${esc(categoryName(r.category))}</span></div>`).join(''):'<p class="muted spaced">No rules yet. Add merchants you recognize after reviewing your first import.</p>'}</section><section class="panel"><h2>Local by design</h2><p class="muted">Your budget is stored in the project folder on this computer. This app has no analytics, cloud sync, or external parsing service.</p><button data-action="backup">Download budget backup</button><p class="footer-note">Backups contain financial information. Keep them somewhere private. The app also retains the last 20 saved versions for local recovery.</p></section></div></div>`;}
async function archiveCategory(id){
 const cat=state.categories.find(c=>c.id===id);if(!cat)return;
 if(!cat.archived&&state.categories.some(c=>c.parent===id&&!c.archived))throw Error('Archive or move active subcategories first.');
 if(!cat.archived&&!await confirmChange('Archive '+cat.name+'? Past transactions and saved monthly plans stay intact.'))return;
 if(await commit(s=>{const c=s.categories.find(c=>c.id===id);c.archived=!c.archived;if(c.archived){s.template.targets[id]=0;s.rules=s.rules.filter(r=>r.category!==id);}},cat.archived?'Category restored.':'Category archived. Existing saved plans and transactions are preserved.'))render();
}
function confirmChange(message){return new Promise(resolve=>{const dialog=document.createElement('dialog');dialog.innerHTML=`<h2>Confirm change</h2><p>${esc(message)}</p><div class="actions"><button data-answer="no">Cancel</button><button class="primary" data-answer="yes">Continue</button></div>`;document.body.append(dialog);const done=value=>{dialog.close();dialog.remove();resolve(value);};dialog.addEventListener('cancel',e=>{e.preventDefault();done(false);});dialog.addEventListener('click',e=>{const b=e.target.closest('[data-answer]');if(b)done(b.dataset.answer==='yes');});dialog.showModal();});}
function duplicateGroups(){const groups=new Map();state.transactions.forEach(t=>{if(!t.fingerprint||!t.date.startsWith(month()))return;if(!groups.has(t.fingerprint))groups.set(t.fingerprint,[]);groups.get(t.fingerprint).push(t);});return [...groups.values()].filter(g=>g.length>1);}
function duplicateReview(){const groups=duplicateGroups();return heading('Keep one copy of each imported row.','These rows share the same source fingerprint. Choose the saved version to keep, especially where categories or notes differ.',`<button data-go="transactions">Back</button><button class="primary" data-action="resolve-duplicates" ${groups.length?'':'disabled'}>Keep selected versions</button>`)+groups.map((group,i)=>`<section class="panel spaced"><h2>${esc(group[0].description)}</h2><p class="muted">${group.length} copies · one source transaction</p>${group.map((t,j)=>`<label class="check-label"><input type="radio" name="duplicate-${i}" data-keep-duplicate="${esc(t.id)}" ${j===group.length-1?'checked':''}><span>${esc(t.date)} · ${money(t.cents)} · ${esc(t.kind)} · ${esc(categoryName(t.category))}<br><small>${esc(t.description)} · ${esc(t.note||'No note')}</small></span></label>`).join('')}</section>`).join('');}
function render(){ $('#content').innerHTML=({overview,transactions:transactionView,plan:planView,import:importView,settings:settingsView,duplicates:duplicateReview}[view])(); $$('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view)); }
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
 'select-filtered':()=>{filteredTransactions().forEach(t=>selectedTransactions.add(t.id));updateTransactionSelection();},
 'clear-tx-selection':()=>{selectedTransactions.clear();updateTransactionSelection();},
 'delete-selected':()=>deleteBatch(), 'clear-month':()=>deleteBatch(true),
 'resolve-duplicates':async()=>{const groups=duplicateGroups(),keep=new Set($$('[data-keep-duplicate]:checked').map(e=>e.dataset.keepDuplicate));if(keep.size!==groups.length)throw Error('Choose one version in each group.');const remove=new Set(groups.flatMap(g=>g.filter(t=>!keep.has(t.id)).map(t=>t.id)));if(!await confirmChange(`Remove ${remove.size} extra copies and keep the selected versions? The previous saved state remains in local recovery history.`))return;if(await commit(s=>s.transactions=s.transactions.filter(t=>!remove.has(t.id)),'Removed extra saved copies. Budget totals now use the retained versions.')){filter='all';go('transactions');}},
 add:()=>editTransaction(), parse:parseFile, backup, 'export-csv':exportCSV, 'export-pdf':exportPDF,
 'save-notes':async()=>{const notes=$('#notes').value;if(await commit(s=>s.notes=notes))render();},
 'review-uncategorized':()=>{filter='uncategorized';go('transactions');},
 'prev-page':()=>{page--;render();},'next-page':()=>{page++;render();},
 'discard-import':()=>{if(confirm('Discard this unsaved import preview?')){draft=null;render();}},
 'select-all':()=>{draft.rows.forEach(r=>r.include=true);draft.confirmed=false;$$('.review-table [data-field=include]').forEach(el=>el.checked=true);updateReview();},
 'review-selected':()=>{const selected=draft.rows.filter(r=>r.include);if(!selected.length)throw Error('Select the transactions you want to mark reviewed first.');selected.forEach(r=>r.reviewed=true);draft.confirmed=false;updateReview();const matches=selected.filter(r=>r.duplicate).length;notify(`Marked ${selected.length} selected transactions reviewed.${matches?` ${matches} match saved activity; saving will skip copies already in your budget.`:''}`);},
 'select-new':()=>{draft.rows.forEach(r=>r.include=!r.duplicate);draft.confirmed=false;$$('.review-table [data-field=include]').forEach(el=>el.checked=draft.rows[Number(el.closest('[data-row]').dataset.row)].include);updateReview();},
 'select-none':()=>{draft.rows.forEach(r=>r.include=false);draft.confirmed=false;$$('.review-table [data-field=include]').forEach(el=>el.checked=false);updateReview();},
 'bulk-category':()=>{const id=$('#bulk-category').value,c=state.categories.find(c=>c.id===id);if(!c)throw Error('Choose a category first.');draft.rows.forEach(r=>{if(r.include&&r.kind!=='transfer'&&(r.kind==='income'?'income':'expense')===c.kind)r.category=id;});draft.confirmed=false;$$('.review-table [data-field=category]').forEach(el=>el.value=draft.rows[Number(el.closest('[data-row]').dataset.row)].category);updateReview();},
 'save-import':async()=>{
  if(saving||!draft)return;
  if(!draft.confirmed)throw Error('Check the review confirmation before saving.');
  const selected=draft.rows.filter(r=>r.include);if(!selected.length)throw Error('Select at least one transaction.');
  if(selected.some(r=>r.review_reason&&!r.reviewed))throw Error('Review selected flagged rows before saving.');
  const clean=selected.map(({include,duplicate,review_reason,reviewed,source_line,bank_category,...r})=>r);
  const months=[...new Set(clean.map(t=>t.date.slice(0,7)))].sort();
  const selectedMonth=months.includes(month())?month():months.at(-1);
  saving=true;const button=$('[data-action="save-import"]');button.disabled=true;
  try{const result=await api('/api/import',{rows:clean,hash:draft.hash,name:draft.name,revision});state=result.state;revision=result.revision;draft=null;setMonth(selectedMonth);filter='all';search='';go('transactions');notify(`Saved ${result.added} transactions; skipped ${result.skipped} already saved copies. Showing ${selectedMonth}.${months.length>1?' Other imported months: '+months.filter(m=>m!==selectedMonth).join(', '):''}`);}
  finally{saving=false;if(button.isConnected)button.disabled=false;}
 },
 'save-plan':async()=>{const next=collectPlan();if(await commit(s=>s.months[month()]=next))render();},
 'plan-add':async()=>{const id=$('#plan-add').value;if(!id)throw Error('No removed categories to add. Use Create a category for a new one.');const next=collectPlan();next.excluded=next.excluded.filter(k=>k!==id);if(await commit(s=>s.months[month()]=next))render();},
 'copy-previous':async()=>{const d=new Date(month()+'-15T12:00:00');d.setMonth(d.getMonth()-1);const previous=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;if(!state.months[previous])throw Error('No saved plan exists for the previous month.');if(!confirm('Replace this month’s plan with the previous month’s targets and starting balance?'))return;if(await commit(s=>s.months[month()]=structuredClone(s.months[previous]),'Copied previous plan. Check the starting balance for this month.'))render();},
 'save-categories':async()=>{const names=$$('.category-name').map(el=>[el.dataset.id,el.value.trim(),$(`[data-parent="${el.dataset.id}"]`).value]);if(names.some(([,n])=>!n))throw Error('Category names cannot be empty.');if(await commit(s=>names.forEach(([id,name,parent])=>Object.assign(s.categories.find(c=>c.id===id),{name,parent}))))render();},
 'add-category':async()=>{const name=$('#new-category').value.trim(),kind=$('#new-kind').value;if(!name)throw Error('Enter a category name.');const parent=$('#new-parent').value;if(await commit(s=>s.categories.push({id:uid(),name,kind,parent})))render();},
 'add-rule':async()=>{const match=$('#rule-match').value.trim(),category=$('#rule-category').value;if(!match)throw Error('Enter text to match a merchant description.');if(await commit(s=>s.rules.push({match,category})))render();}
};
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;try{if(b.dataset.view)go(b.dataset.view);else if(b.dataset.go)go(b.dataset.go);else if(b.dataset.planRemove)await removeFromPlan(b.dataset.planRemove);else if(b.dataset.archiveCategory)await archiveCategory(b.dataset.archiveCategory);else if(b.dataset.edit)editTransaction(b.dataset.edit);else if(b.dataset.action)await actions[b.dataset.action]();else if(b.dataset.deleteRule!==undefined){if(await commit(s=>s.rules.splice(Number(b.dataset.deleteRule),1)))render();}}catch(error){notify(error.message,true);}});
$('#content').addEventListener('change',async e=>{
 const el=e.target;
 try {
  if(el.dataset.selectTx){if(el.checked)selectedTransactions.add(el.dataset.selectTx);else selectedTransactions.delete(el.dataset.selectTx);updateTransactionSelection();}
  else if(el.id==='show-archived'){showArchived=el.checked;render();}
  else if(el.id==='new-kind'){$('#new-parent').innerHTML=parentOptions(el.value);}
  else if(el.dataset.savedCategory){await saveCategory(el);}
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
$('#month').addEventListener('change',()=>{if(!month()){$('#month').value=today().slice(0,7);}setMonth(month());page=0;render();});
$('#backup').addEventListener('click',()=>backup().catch(e=>notify(e.message,true)));
$('#close-editor').addEventListener('click',()=>$('#editor').close());
$('#transaction-form').elements.kind.addEventListener('change',e=>{const field=$('#transaction-form').elements.category;field.innerHTML=catOptions(e.target.value);field.disabled=e.target.value==='transfer';});
$('#transaction-form').addEventListener('submit',async e=>{e.preventDefault();try{const f=e.target.elements,id=f.id.value;const existing=state.transactions.find(t=>t.id===id);const tx={...existing,id:id||uid(),date:f.date.value,cents:amount(f.amount.value),description:f.description.value.trim(),kind:f.kind.value,category:f.kind.value==='transfer'?'':f.category.value,account:f.account.value.trim(),note:f.note.value};if(await commit(s=>{const idx=s.transactions.findIndex(t=>t.id===id);if(idx<0)s.transactions.push(tx);else s.transactions[idx]=tx;})){ $('#editor').close();render();}}catch(error){notify(error.message,true);}});
$('#delete-transaction').addEventListener('click',async()=>{const id=$('#transaction-form').elements.id.value;if(confirm('Delete this transaction? A previous saved version remains in local recovery history.')&&await commit(s=>s.transactions=s.transactions.filter(t=>t.id!==id))){$('#editor').close();render();}});
window.addEventListener('beforeunload',e=>{if(draft||saving){e.preventDefault();e.returnValue='';}});
api('/api/state').then(data=>{state=data.state;revision=data.revision;token=data.token;render();}).catch(e=>{$('#content').innerHTML='<h1>Unable to open your budget</h1><p>Check that the local server is running, then reload this page.</p>';notify(e.message,true);});
