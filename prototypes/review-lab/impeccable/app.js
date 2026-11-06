import { categories, createSample, money, kindLabels } from '../shared/fixture.js';

const concept = Math.min(5, Math.max(1, Number(new URLSearchParams(location.search).get('concept')) || 1));
const concepts = [
  ['Open Ledger', 'Keep the whole import in view. Work one compact page at a time.'],
  ['Exception Desk', 'Resolve specific issues. Keep every transaction within reach.'],
  ['Merchant Workbench', 'Set categories by merchant. Check each transaction on its own.'],
  ['Month Journey', 'Two months. One review session. Each row stays in its own month.'],
  ['Source Studio', 'Compare each edit with the original file, side by side.'],
];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const monthName = (v) => new Date(`${v}-15T12:00:00`).toLocaleDateString('en-US', { month:'long', year:'numeric' });
const shortDate = (v) => new Date(`${v}T12:00:00`).toLocaleDateString('en-US', {month:'short', day:'numeric'});
const kinds = Object.keys(kindLabels);
const parents = new Set(categories.filter(c => c.parent).map(c => c.parent));
const leafs = categories.filter(c => !parents.has(c.id));
let rows = createSample();
let filter = concept === 2 ? 'attention' : 'all';
let search = '';
let page = 0;
let pageSize = 16;
let merchant = 'Corner Market';
let monthPages = { '2026-09': 0, '2026-10': 0 };
let activeId = concept === 5 ? 'sample-03' : null;
let message = '';
let previewOpen = false;
let allowMissing = false;
let simulateFailure = false;
let saving = false;
let focusBeforeDetails = null;
let detailsFocusOrder=[];
let detailsFocusIndex=0;
const rowCache = new Map();
const editBuffers = new Map();
let visibleIds = new Set();
const app = document.querySelector('#app');

function selected() { return rows.filter(r => r.included && !r.alreadySaved); }
function identity(r) { return [r.date, r.description, r.cents, r.kind, r.source.account].join('|'); }
function decided(r) { return r.decision?.identity === identity(r); }
function issuePending(r) { return r.included && !r.alreadySaved && ((r.issue === 'duplicate' || r.issue === 'type') && !decided(r)); }
function missing(r) { return r.kind !== 'transfer' && !r.categoryId; }
function attention(r) { return r.included && !r.alreadySaved && (r.cents == null || missing(r) || issuePending(r)); }
function matches(r, key = filter) {
  if (key === 'all') return true;
  if (key === 'attention') return attention(r);
  if (key === 'selected') return r.included && !r.alreadySaved;
  if (key === 'duplicate') return r.issue === 'duplicate' && issuePending(r);
  if (key === 'type') return r.issue === 'type' && issuePending(r);
  if (key === 'unread') return r.cents == null && r.included;
  if (key === 'missing') return r.included && missing(r);
  if (key === 'saved') return r.alreadySaved;
  return true;
}
function baseRows() {
  return rows.filter(r => matches(r) && r.description.toLowerCase().includes(search.toLowerCase()) && (concept !== 3 || merchant === '*' || r.description === merchant));
}
function summarize(list) {
  const sum = kind => list.reduce((n,r) => n + (r.kind === kind && r.cents != null ? r.cents : 0), 0);
  return {income:sum('income'), spending:sum('expense')-sum('refund'), transfers:list.filter(r => r.kind === 'transfer').length, unknown:list.filter(r=>r.cents == null).length, incomeUnknown:list.some(r=>r.cents==null&&r.kind==='income'), spendingUnknown:list.some(r=>r.cents==null&&(r.kind==='expense'||r.kind==='refund'))};
}
function sessionMonths(list=rows) { return [...new Set(list.map(r=>r.date.slice(0,7)))].sort(); }
function signed(r) {
  if (r.cents == null) return 'Not read';
  return `${r.kind === 'expense' ? '−' : r.kind === 'transfer' ? '' : '+'}${money(r.cents)}`;
}
function kindOptions(current) { return kinds.map(k => `<option value="${k}" ${k===current?'selected':''}>${kindLabels[k]}</option>`).join(''); }
function categoryOptions(kind, current='') {
  if (kind === 'transfer') return '<option value="">No category</option>';
  const group = kind === 'income' ? 'income' : 'expense';
  let out = '<option value="">Choose category</option>';
  for (const c of categories.filter(c => !c.parent && (kind === 'all' || c.kind === group))) {
    if (parents.has(c.id)) {
      out += `<optgroup label="${esc(c.name)}">${categories.filter(x=>x.parent===c.id).map(x=>`<option value="${x.id}" ${x.id===current?'selected':''}>${esc(x.name)}</option>`).join('')}</optgroup>`;
    } else out += `<option value="${c.id}" ${c.id===current?'selected':''}>${esc(c.name)}</option>`;
  }
  return out;
}
function announce(text) {
  message = text;
  document.querySelector('#announcer').textContent = text;
  document.querySelector('#feedback').textContent = text;
}
function shell() {
  document.title = `Hearth · ${concepts[concept-1][0]} · Impeccable`;
  document.body.dataset.concept = concept;
  app.innerHTML = `
    <header class="brand-bar">
      <a class="brand" href="../" aria-label="Hearth review lab"><img src="../shared/hearth.svg" alt="" width="38" height="38">Hearth</a>
      <span class="brand-phrase">A little time here. More time together.</span>
      <div class="lab-label"><span>Fictional sample</span><a href="../">All concepts</a></div>
    </header>
    <main class="workspace">
      <div class="heading-line"><div><h1>${concepts[concept-1][0]}</h1><p>${concepts[concept-1][1]}</p></div><button id="reset" class="quiet">Reset sample</button></div>
      <div class="session-strip"><span><strong>64 transactions</strong> · Sep 1–Oct 4, 2026</span><span>Two fictional files · Changes stay in memory</span></div>
      <section class="summary-line" aria-label="Selected transaction totals" id="totals"></section>
      <div class="review-layout">
        ${concept===2?'<aside class="issue-index" aria-label="Issue desk"><h2>Review queue</h2><p>Start with an issue. Return to All rows at any time.</p><div id="issue-links"></div><div class="desk-note">Clean rows need no confirmation.</div></aside>':''}
        ${concept===3?'<aside class="merchant-index" aria-label="Merchant batches"><h2>Merchants</h2><div id="merchant-links"></div></aside>':''}
        <section class="records-area" id="records" tabindex="-1" aria-label="Transaction review">
          ${concept===4?'<nav class="month-route" aria-label="Month sections"><a href="#month-2026-09">September <strong>60 rows</strong></a><a href="#month-2026-10">October <strong>4 rows</strong></a><span>One save preview covers both months.</span></nav>':''}
          <div class="filter-line"><div class="filter-tabs" role="group" aria-label="Transaction filters" id="filter-tabs"></div><label class="search"><span class="sr-only">Search descriptions</span><input type="search" id="search" placeholder="Search descriptions" autocomplete="off"></label></div>
          ${concept===3?'<div class="batch-tool"><div><h2 id="batch-title"></h2><p id="batch-scope"></p></div><label><span class="sr-only">Category for this merchant batch</span><select id="batch-category" aria-label="Category for this merchant batch">'+categoryOptions('all')+'</select></label><button id="apply-batch">Apply to batch</button></div>':''}
          <div class="selection-line"><div class="selection-actions"><button id="select-all">Select all new</button><button id="clear-selection">Clear selection</button></div><p id="selection-scope"></p></div>
          <p class="scope-help">Selection includes other pages, months, and filters. Already saved rows stay excluded.</p>
          <div id="record-sections"></div>
          <p class="feedback" id="feedback" role="status"></p>
        </section>
        ${concept===5?'<aside class="source-pane" id="source-pane" aria-label="Original source and transaction editor"></aside>':''}
      </div>
      <footer class="save-bar"><div><strong id="footer-count"></strong><span id="footer-status"></span></div><button id="preview" class="primary">Preview save <span class="simulation-tag">Simulation</span></button></footer>
      <p class="lab-footnote">Prototype only. No real budget is read or saved. Reload restores the sample.</p>
    </main>
    <dialog id="editor-dialog" class="editor-dialog" aria-labelledby="editor-title"><div id="editor-content"></div></dialog>
    <dialog id="save-dialog" class="save-dialog" aria-labelledby="save-title"><div id="save-content"></div></dialog>`;
  document.querySelector('#reset').onclick = reset;
  document.querySelector('#search').oninput = e => { search=e.target.value; page=0; monthPages={'2026-09':0,'2026-10':0}; refresh(); };
  document.querySelector('#select-all').onclick = () => {
    rows.forEach(r=>{r.included=!r.alreadySaved;}); allowMissing=false; refresh(); announce('Selected all 63 new rows. Selection includes every page and both months.');
  };
  document.querySelector('#clear-selection').onclick = () => {
    rows.forEach(r=>{r.included=false;r.decision=null;}); allowMissing=false; refresh(); announce('Selection cleared across all 64 rows.');
  };
  document.querySelector('#preview').onclick = openPreview;
  if (concept===3) document.querySelector('#apply-batch').onclick = applyBatch;
  document.querySelector('#editor-dialog').addEventListener('close',()=>{
    if(concept!==5)activeId=null;
    const following=detailsFocusOrder.slice(detailsFocusIndex+1).concat(detailsFocusOrder.slice(0,detailsFocusIndex));
    const next=following.map(id=>document.querySelector(`[data-row-id="${id}"] [data-action="details"]`)).find(Boolean);
    const target=focusBeforeDetails?.isConnected?focusBeforeDetails:next||document.querySelector('#filter-tabs [aria-pressed="true"]');
    target?.focus({preventScroll:true});
  });
  document.querySelector('#save-dialog').addEventListener('close',()=>{previewOpen=false;});
  refresh();
  if (concept===5) renderEditor();
}
function reset() {
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  rows=createSample(); rowCache.clear(); editBuffers.clear(); filter=concept===2?'attention':'all'; search=''; page=0; merchant='Corner Market'; monthPages={'2026-09':0,'2026-10':0}; activeId=concept===5?'sample-03':null; allowMissing=false; simulateFailure=false; saving=false;
  document.querySelector('#record-sections').innerHTML='';delete document.querySelector('#record-sections').dataset.mode;
  document.querySelector('#search').value=''; refresh(); if(concept===5) renderEditor(); announce('Sample restored. All 64 fictional rows are available.');
}
function setFilter(key) { const fromQueue=!!document.activeElement?.closest('#issue-links');filter=key; page=0; monthPages={'2026-09':0,'2026-10':0}; refresh(); document.querySelector(`${fromQueue?'#issue-links':'#filter-tabs'} [data-filter="${key}"]`)?.focus({preventScroll:true});announce(`${filterLabel(key)}. ${baseRows().length} matching rows. Selection is unchanged.`); }
function filterLabel(key) { return ({all:'All rows',attention:'Needs attention',selected:'Selected',duplicate:'Possible duplicates',type:'Type decision',unread:'Unread amount',missing:'Needs category',saved:'Already saved'})[key]; }
function filterButton(key) { return `<button data-filter="${key}" aria-pressed="${filter===key}">${filterLabel(key)} <span>${rows.filter(r=>matches(r,key)).length}</span></button>`; }
function refresh() {
  const previousFocus=document.activeElement;
  const wasRowFocused=previousFocus?.closest('[data-row-id]');
  const list=baseRows();
  const totals=summarize(selected());
  document.querySelector('#totals').innerHTML=`<div><span>Selected</span><strong>${selected().length}<small> / 63 new</small></strong></div><div><span>Income${totals.incomeUnknown?' · incomplete':''}</span><strong>${money(totals.income)}</strong></div><div><span>Net spending${totals.spendingUnknown?' · incomplete':''}</span><strong>${money(totals.spending)}</strong></div><div><span>Transfers</span><strong>${totals.transfers}<small> excluded from totals</small></strong></div>`;
  document.querySelector('#filter-tabs').innerHTML=['all','attention','selected'].map(filterButton).join('');
  document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>setFilter(b.dataset.filter));
  if (concept===2) {
    document.querySelector('#issue-links').innerHTML=['all','duplicate','type','unread','missing','saved'].map(filterButton).join('');
    document.querySelectorAll('#issue-links [data-filter]').forEach(b=>b.onclick=()=>setFilter(b.dataset.filter));
  }
  if (concept===3) renderMerchants();
  const months=sessionMonths();
  if(concept===4)document.querySelector('.month-route').innerHTML=months.map(m=>`<a href="#month-${m}">${monthName(m)} <strong>${rows.filter(r=>r.date.startsWith(m)).length} rows</strong></a>`).join('')+'<span>All months stay in this session. One save preview covers every selected row.</span>';
  const sections=concept===4?months.map(month=>({key:month, title:monthName(month),list:list.filter(r=>r.date.startsWith(month))})):[{key:'all',title:'',list}];
  const holder=document.querySelector('#record-sections');
  const sectionMode=concept===4?months.join(','):'single';
  if (holder.dataset.mode!==sectionMode) {
    holder.innerHTML=sections.map(s=>sectionHTML(s.key,s.title)).join(''); holder.dataset.mode=sectionMode;
  }
  visibleIds=new Set();
  for(const section of sections) {
    const count=Math.max(1,Math.ceil(section.list.length/pageSize));
    const current=Math.min(concept===4?(monthPages[section.key]||0):page,count-1);
    if(concept===4) monthPages[section.key]=current; else page=current;
    const currentRows=section.list.slice(current*pageSize,(current+1)*pageSize);
    currentRows.forEach(r=>visibleIds.add(r.id));
    const element=document.querySelector(`[data-section="${section.key}"]`);
    const nav=element.querySelector('.range-nav');
    const total=concept===4?rows.filter(r=>r.date.startsWith(section.key)).length:rows.length;
    nav.innerHTML=`<div class="range-copy">${section.title?`<h2>${section.title}<span>${total} total</span></h2>`:''}<strong>${currentRows.length?current*pageSize+1:0}–${Math.min((current+1)*pageSize,section.list.length)} of ${section.list.length} ${filter==='all'&&!search?'rows':'matching rows'}</strong><span>${concept===4?'64 transactions in this session':`${total} transactions in this import`}</span></div><div class="page-controls"><button data-page="prev" ${current===0?'disabled':''} aria-label="Previous page${section.title?' for '+section.title:''}">Previous</button><label><span class="sr-only">Page${section.title?' for '+section.title:''}</span><select data-page="jump" aria-label="Page${section.title?' for '+section.title:''}">${Array.from({length:count},(_,i)=>`<option value="${i}" ${i===current?'selected':''}>Page ${i+1} of ${count}</option>`).join('')}</select></label><button data-page="next" ${current===count-1?'disabled':''} aria-label="Next page${section.title?' for '+section.title:''}">Next</button></div>`;
    const move=(n,control='jump')=>{if(concept===4)monthPages[section.key]=n;else page=n;refresh(); element.querySelector('.table-scroll').scrollTop=0;const target=element.querySelector(`[data-page="${control}"]`);(target.disabled?element.querySelector('[data-page="jump"]'):target).focus({preventScroll:true});announce(`Page ${n+1} of ${count}.`);};
    nav.querySelector('[data-page="prev"]').onclick=()=>move(current-1,'prev');
    nav.querySelector('[data-page="next"]').onclick=()=>move(current+1,'next');
    nav.querySelector('[data-page="jump"]').onchange=e=>move(Number(e.target.value));
    const tbody=element.querySelector('tbody');
    const needed=new Set(currentRows.map(r=>r.id));
    [...tbody.children].forEach(el=>{if(!needed.has(el.dataset.rowId))el.remove();});
    currentRows.forEach((r,index)=>{
      const tr=rowCache.get(r.id)||createRow(r); syncRow(tr,r);
      if(tbody.children[index]!==tr)tbody.insertBefore(tr,tbody.children[index]||null);
    });
    const empty=element.querySelector('.empty'); empty.hidden=currentRows.length>0;
    element.querySelector('.table-scroll').hidden=!currentRows.length;
    empty.querySelector('button').onclick=()=>{filter='all';search='';merchant='*';document.querySelector('#search').value='';page=0;refresh();announce('Filters cleared. All 64 rows are available.');};
  }
  const hidden=selected().filter(r=>!visibleIds.has(r.id)).length;
  document.querySelector('#selection-scope').textContent=`${selected().length} selected · ${hidden} on other pages or filters`;
  document.querySelector('#footer-count').textContent=`${selected().length} selected across ${sessionMonths(selected()).length} months`;
  const pending=selected().filter(issuePending).length;
  document.querySelector('#footer-status').textContent=totals.unknown?`${totals.unknown} unread amount blocks save`:pending?`${pending} specific decisions remain`:'Ready for the save preview';
  document.querySelector('#preview').disabled=!selected().length;
  document.querySelector('#clear-selection').disabled=!selected().length;
  document.querySelector('#feedback').textContent=message;
  if(wasRowFocused&&!previousFocus.isConnected) document.querySelector('[data-action="details"]')?.focus({preventScroll:true});
}
function sectionHTML(key,title) {
  return `<section data-section="${key}" class="ledger-section" ${title?`id="month-${key}" aria-label="${title} transactions"`:''}><nav class="range-nav" aria-label="Transaction navigation"></nav><p class="mobile-table-help">Swipe for Amount and Category.</p><div class="table-scroll" tabindex="0" role="region" aria-label="Scrollable transaction table"><table><caption class="sr-only">Fictional transactions. Include selects rows for simulated save. Open a description for original source and details.</caption><colgroup><col class="col-include"><col class="col-date"><col class="col-description"><col class="col-kind"><col class="col-amount"><col class="col-category"></colgroup><thead><tr><th scope="col">Include</th><th scope="col" class="date-cell">Date</th><th scope="col">Description</th><th scope="col">Type</th><th scope="col" class="number">Amount</th><th scope="col">Category</th></tr></thead><tbody></tbody></table></div><div class="empty" hidden><h2>No matching transactions</h2><p>Keep your selection. Clear the filters to see all rows.</p><button>Clear filters</button></div></section>`;
}
function createRow(r) {
  const tr=document.createElement('tr');tr.dataset.rowId=r.id;
  tr.innerHTML=`<td><label class="include-target"><span class="sr-only">Include ${esc(r.description)}</span><input type="checkbox" data-field="include"></label></td><td class="date-cell"></td><td><button class="description-button" data-action="details"><span class="row-flag"></span><span class="description-text"></span></button></td><td><select data-field="kind"></select></td><td class="number amount-cell"></td><td><select data-field="category"></select></td>`;
  tr.querySelector('[data-field="kind"]').innerHTML=kindOptions(r.kind);
  tr.querySelector('[data-field="kind"]').onchange=e=>{
    const row=rows.find(x=>x.id===r.id);changeKind(row,e.target.value);refresh();if(activeId===row.id)renderEditor();announce(`Type changed to ${kindLabels[row.kind]}. Amount and totals updated.`);
  };
  tr.querySelector('[data-field="category"]').onchange=e=>{
    const row=rows.find(x=>x.id===r.id);row.categoryId=e.target.value;allowMissing=false;refresh();announce(`Category updated for ${row.description}.`);
  };
  tr.querySelector('[data-field="include"]').onchange=e=>{
    const row=rows.find(x=>x.id===r.id);row.included=e.target.checked&&!row.alreadySaved;if(!row.included)row.decision=null;allowMissing=false;refresh();if(activeId===row.id)renderEditor();announce(`${row.included?'Included':'Excluded'} ${row.description}.`);
  };
  tr.querySelector('[data-action="details"]').onclick=e=>openDetails(r.id,e.currentTarget);
  rowCache.set(r.id,tr);return tr;
}
function changeKind(row,kind) {
  const changed=row.kind!==kind;
  if(changed){row.kind=kind;row.decision=null;}
  const valid=leafs.some(c=>c.id===row.categoryId&&c.kind===(kind==='income'?'income':'expense'));
  if(kind==='transfer'||!valid)row.categoryId='';
  if(changed&&row.issue==='type')row.decision={choice:'use-type',identity:identity(row)};
  allowMissing=false;
}
function syncRow(tr,r) {
  tr.classList.toggle('excluded',!r.included);tr.classList.toggle('active-row',activeId===r.id);tr.classList.toggle('unread-row',r.cents==null);
  const include=tr.querySelector('[data-field="include"]');include.checked=r.included&&!r.alreadySaved;include.disabled=r.alreadySaved;include.setAttribute('aria-label',`Include ${r.description}`);
  tr.querySelector('.date-cell').textContent=shortDate(r.date);
  tr.querySelector('.description-text').textContent=r.description;
  tr.querySelector('.description-button').title=`${r.description} · Open original source and details`;
  tr.querySelector('.description-button').setAttribute('aria-label',`Details for ${r.description}`);
  const flag=tr.querySelector('.row-flag');
  flag.textContent=r.alreadySaved?'Saved':r.cents==null?'Unread':issuePending(r)?(r.issue==='duplicate'?'Match':'Type?'):decided(r)?'Decided':missing(r)&&r.included?'Category':'';
  flag.hidden=!flag.textContent;flag.className=`row-flag ${r.alreadySaved||decided(r)?'neutral':r.cents==null?'error':'warning'}`;
  const kind=tr.querySelector('[data-field="kind"]');kind.value=r.kind;kind.disabled=r.alreadySaved;kind.setAttribute('aria-label',`Type for ${r.description}`);
  const category=tr.querySelector('[data-field="category"]');
  if(category.dataset.kind!==r.kind){category.innerHTML=categoryOptions(r.kind,r.categoryId);category.dataset.kind=r.kind;}
  category.value=r.categoryId;category.disabled=r.alreadySaved||r.kind==='transfer';category.classList.toggle('missing',missing(r)&&r.included);category.setAttribute('aria-label',`Category for ${r.description}`);
  const amount=tr.querySelector('.amount-cell');amount.textContent=signed(r);amount.classList.toggle('unread',r.cents==null);amount.setAttribute('aria-label',`${kindLabels[r.kind]}: ${signed(r)}${r.kind==='transfer'?'. Excluded from budget totals.':''}`);
}
function renderMerchants() {
  const groups=[...new Set(rows.map(r=>r.description))].sort((a,b)=>a.localeCompare(b));
  document.querySelector('#merchant-links').innerHTML=`<button data-merchant="*" aria-pressed="${merchant==='*'}">All rows <strong>64</strong></button>`+groups.map(name=>`<button data-merchant="${esc(name)}" aria-pressed="${merchant===name}" title="${esc(name)}"><span>${esc(name)}</span><strong>${rows.filter(r=>r.description===name).length}</strong></button>`).join('');
  document.querySelectorAll('[data-merchant]').forEach(b=>b.onclick=()=>{merchant=b.dataset.merchant;filter='all';search='';document.querySelector('#search').value='';page=0;refresh();document.querySelector('#merchant-links [aria-pressed="true"]')?.focus({preventScroll:true});announce(`${merchant==='*'?'All rows':merchant} batch opened. Selection is unchanged.`);});
  const batch=rows.filter(r=>merchant==='*'||r.description===merchant);
  document.querySelector('#batch-title').textContent=merchant==='*'?'All merchant rows':merchant;
  document.querySelector('#batch-scope').textContent=`${batch.length} rows in this batch. Apply changes selected compatible rows only.`;
}
function applyBatch() {
  const id=document.querySelector('#batch-category').value;const target=leafs.find(c=>c.id===id);
  if(!target){announce('Choose a leaf category for this batch.');return;}
  let changed=0;const candidates=rows.filter(r=>r.included&&!r.alreadySaved&&(merchant==='*'||r.description===merchant));
  rows.forEach(r=>{if(r.included&&!r.alreadySaved&&(merchant==='*'||r.description===merchant)&&r.kind!=='transfer'&&(r.kind==='income'?'income':'expense')===target.kind){r.categoryId=id;changed++;}});
  allowMissing=false;refresh();announce(`Changed ${changed} selected compatible rows in this merchant batch to ${target.name}. Skipped ${candidates.length-changed} incompatible rows.`);
}
function openDetails(id,trigger) {
  detailsFocusOrder=[...document.querySelectorAll('[data-row-id]')].map(e=>e.dataset.rowId);detailsFocusIndex=detailsFocusOrder.indexOf(id);
  activeId=id;focusBeforeDetails=trigger||document.activeElement;renderEditor();refresh();
  if(concept!==5) {document.querySelector('#editor-dialog').showModal();document.querySelector('#editor-dialog').scrollTop=0;}
  else {document.querySelector('#source-pane').scrollTop=0;if(innerWidth<1200) document.querySelector('#source-pane').scrollIntoView({block:'start',behavior:'instant'});}
}
function renderEditor() {
  const row=rows.find(r=>r.id===activeId);if(!row)return;
  const target=document.querySelector(concept===5?'#source-pane':'#editor-content');
  const s=row.source;
  const edit=editBuffers.get(row.id)||{description:row.description,date:row.date,amount:row.cents==null?'':(row.cents/100).toFixed(2)};
  const match=rows.find(r=>r.id===row.duplicateOf);
  const issue=row.alreadySaved?`<section class="issue-box"><h3>Already saved source occurrence</h3><p>This row stays excluded. It cannot be saved again.</p></section>`:row.issue==='duplicate'?`<section class="issue-box warning"><h3>Possible duplicate</h3><p>${match?`Matches ${esc(match.id)}: ${esc(match.description)}, ${shortDate(match.date)}, ${money(match.cents)}.`:''} Equal purchases can be valid. Check the source before you decide.</p><div class="actions"><button data-decision="keep">Keep as separate</button><button data-decision="exclude">Exclude row</button></div><p class="decision-status">${decided(row)?'Decision: keep this row as separate.':!row.included?'This row is excluded.':'A specific decision is required for this row.'}</p></section>`:row.issue==='type'?`<section class="issue-box warning"><h3>Choose the transaction type</h3><p>“Online transfer” can describe several types. The Type control remains in the row.</p><div class="actions"><button data-decision="type">Use ${esc(kindLabels[row.kind])}</button><button data-decision="exclude">Exclude row</button></div><p class="decision-status">${decided(row)?`Decision: use ${kindLabels[row.kind]}.`:!row.included?'This row is excluded.':'Choose a type, then confirm it for this row.'}</p></section>`:'';
  target.innerHTML=`<div class="editor-heading"><div><h2 id="editor-title">${concept===5?'Source & edit':'Transaction details'}</h2><p>${esc(row.id)} · ${esc(row.description)}</p></div>${concept!==5?'<button data-action="close-editor" aria-label="Close transaction details">Close</button>':''}</div>
    <section class="original-source" aria-label="Original from file"><div class="source-title"><h3>Original from file</h3><span>Read only</span></div><pre>${esc(s.raw)}</pre><dl><div><dt>Date</dt><dd>${esc(s.date)}</dd></div><div><dt>Amount</dt><dd>${s.cents==null?'Not read':money(s.cents)}</dd></div><div><dt>Type</dt><dd>${esc(kindLabels[s.kind])}</dd></div><div><dt>Account</dt><dd>${esc(s.account)}</dd></div></dl><p>${esc(s.file)} · line ${s.line}</p></section>
    ${issue}
    ${row.cents==null?'<div class="unread-message" role="alert"><strong>Amount not read. Save is blocked.</strong><p>Correct this fictional amount below or exclude this row. Production still blocks unread source files.</p><button data-decision="exclude">Exclude unread row</button></div>':''}
    <form class="edit-form"><h3>Current values</h3><label>Description<input name="description" value="${esc(edit.description)}" required maxlength="240" ${row.alreadySaved?'disabled':''}></label><div class="form-pair"><label>Date<input name="date" type="date" value="${esc(edit.date)}" required ${row.alreadySaved?'disabled':''}></label><label>Amount · positive value<input name="amount" inputmode="decimal" value="${esc(edit.amount)}" placeholder="Enter amount" required ${row.alreadySaved?'disabled':''}></label></div><p class="small">Current type: <strong>${esc(kindLabels[row.kind])}</strong>. Change Type directly in the transaction row.</p><p class="small">Unapplied edits stay here when you open another row.</p><p class="field-error" role="alert"></p><button class="primary" type="submit" ${row.alreadySaved?'disabled':''}>Apply row changes</button></form>
    <section class="note-section"><h3>Note</h3><p>Optional. Separate from the source text.</p><label><span class="sr-only">Note for ${esc(row.description)}</span><textarea name="note" rows="3" placeholder="Add a note for this transaction">${esc(row.note)}</textarea></label><button data-action="save-note">Save note in draft</button><p class="note-feedback" role="status"></p></section>`;
  target.querySelector('[data-action="close-editor"]')?.addEventListener('click',()=>document.querySelector('#editor-dialog').close());
  target.querySelectorAll('[data-decision]').forEach(b=>b.onclick=()=>{
    const action=b.dataset.decision;
    if(action==='exclude'){row.included=false;row.decision=null;}
    else {row.included=true;row.decision={choice:action==='keep'?'keep-separate':'use-type',identity:identity(row)};}
    allowMissing=false;renderEditor();refresh();announce(action==='exclude'?`${row.description} excluded.`:`Decision recorded for ${row.description}.`);
  });
  target.querySelector('.edit-form').onsubmit=e=>{
    e.preventDefault();const form=e.currentTarget;const raw=form.elements.amount.value.trim();
    const amount=/^\d+(\.\d{1,2})?$/.test(raw)?Math.round(Number(raw)*100):NaN;
    const date=form.elements.date.value;
    if(!form.elements.description.value.trim()||!Number.isSafeInteger(amount)||amount<0||amount>999999999999||!date||new Date(`${date}T12:00:00`).toISOString().slice(0,10)!==date){form.querySelector('.field-error').textContent='Enter a description, a valid date, and a positive amount with at most two decimal places.';return;}
    const before=identity(row);const oldMonth=row.date.slice(0,7);row.description=form.elements.description.value.trim();row.date=date;row.cents=amount;
    if(before!==identity(row))row.decision=null;
    editBuffers.delete(row.id);allowMissing=false;renderEditor();refresh();announce(oldMonth!==date.slice(0,7)?`Row moved from ${monthName(oldMonth)} to ${monthName(date.slice(0,7))}. Source and note are unchanged.`:'Row changes applied. Original source and note are unchanged.');
  };
  target.querySelector('.edit-form').oninput=e=>{const form=e.currentTarget;const value={description:form.elements.description.value,date:form.elements.date.value,amount:form.elements.amount.value};if(value.description===row.description&&value.date===row.date&&value.amount===(row.cents==null?'':(row.cents/100).toFixed(2)))editBuffers.delete(row.id);else editBuffers.set(row.id,value);};
  target.querySelector('[name="note"]').oninput=e=>{row.note=e.target.value;};
  target.querySelector('[data-action="save-note"]').onclick=()=>{target.querySelector('.note-feedback').textContent='Note kept in this draft.';announce('Note kept in this draft. Original source is unchanged.');};
}
function openPreview() {
  allowMissing=false;simulateFailure=false;previewOpen=true;renderPreview();document.querySelector('#save-dialog').showModal();
}
function renderPreview(result='') {
  const list=selected();const totals=summarize(list);const pending=list.filter(issuePending);const unknown=list.filter(r=>r.cents==null);const uncategorized=list.filter(missing);
  const unapplied=list.filter(r=>editBuffers.has(r.id));
  const months=sessionMonths(list);
  const monthPreview=months.map(m=>{const monthRows=list.filter(r=>r.date.startsWith(m));const total=summarize(monthRows);return `<div><strong>${monthName(m)}</strong><span>${monthRows.length} selected rows</span><p>Income ${money(total.income)}${total.incomeUnknown?' (incomplete)':''} · Net spending ${money(total.spending)}${total.spendingUnknown?' (incomplete)':''} · ${total.transfers} transfers</p></div>`;}).join('');
  const blocked=!list.length||unknown.length>0||pending.length>0||unapplied.length>0||(uncategorized.length&&!allowMissing);
  document.querySelector('#save-content').innerHTML=`<div class="preview-heading"><h2 id="save-title">Save preview · Simulation</h2><button id="close-preview" ${saving?'disabled':''}>Back to rows</button></div><p>No real budget will be saved. This checks the selected fictional rows in memory.</p><div class="preview-months">${monthPreview}</div><dl class="preview-totals"><dt>New selected transactions</dt><dd>${list.length}</dd><dt>Income${totals.incomeUnknown?' · incomplete':''}</dt><dd>${money(totals.income)}</dd><dt>Net spending${totals.spendingUnknown?' · incomplete':''}</dt><dd>${money(totals.spending)}</dd><dt>Transfers · no budget effect</dt><dd>${totals.transfers}</dd><dt>Already saved · excluded</dt><dd>${rows.filter(r=>r.alreadySaved).length}</dd></dl>
    ${unknown.length?`<section class="preview-block error"><h3>Save blocked: ${unknown.length} unread amount</h3><p>Correct or exclude the fictional row. Unknown is not zero.</p>${unknown.map(r=>`<button data-inspect="${r.id}">Open ${esc(r.description)}</button>`).join('')}</section>`:''}
    ${pending.length?`<section class="preview-block warning"><h3>${pending.length} specific decisions remain</h3><p>Possible duplicates need Keep as separate or Exclude row. The uncertain type needs Use [type].</p>${pending.map(r=>`<button data-inspect="${r.id}">${esc(r.id)} · ${esc(r.description)}</button>`).join('')}</section>`:''}
    ${unapplied.length?`<section class="preview-block warning"><h3>Apply ${unapplied.length} row edits before save</h3><p>These fields are kept in the editor. They are not yet in the totals.</p>${unapplied.map(r=>`<button data-inspect="${r.id}">Apply edits for ${esc(r.description)}</button>`).join('')}</section>`:''}
    ${uncategorized.length?`<label class="check-label"><input id="allow-missing" type="checkbox" ${allowMissing?'checked':''}><span>Keep ${uncategorized.length} rows without a category. They still count in totals.</span></label>`:''}
    <details class="failure-test"><summary>Test a save failure</summary><label class="check-label"><input id="simulate-failure" type="checkbox" ${simulateFailure?'checked':''}><span>Simulate a storage failure. Keep all draft edits.</span></label></details>
    <p id="save-result" role="status" class="${result.startsWith('Simulated failure')?'error-text':''}">${esc(result)}</p>
    <button id="simulate-save" data-action="simulate-save" class="primary" ${blocked||saving?'disabled':''}>${saving?'Checking simulation…':`Simulate save of ${list.length} rows`}</button>
    ${blocked?'<p class="small">Resolve the listed blockers before this simulation can finish.</p>':''}`;
  document.querySelector('#close-preview').onclick=()=>document.querySelector('#save-dialog').close();
  document.querySelectorAll('[data-inspect]').forEach(b=>b.onclick=()=>{document.querySelector('#save-dialog').close();openDetails(b.dataset.inspect);});
  document.querySelector('#allow-missing')?.addEventListener('change',e=>{allowMissing=e.target.checked;renderPreview();document.querySelector('#allow-missing')?.focus();});
  document.querySelector('#simulate-failure').onchange=e=>{simulateFailure=e.target.checked;};
  document.querySelector('#simulate-save').onclick=()=>{
    if(blocked||saving)return;saving=true;renderPreview();
    setTimeout(()=>{saving=false;renderPreview(simulateFailure?'Simulated failure. No rows were saved. All draft edits remain. Retry the simulation.':`Simulation complete. ${list.length} rows passed the save checks. No real budget was saved.`);},250);
  };
}
shell();
