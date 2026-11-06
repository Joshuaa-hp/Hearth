import { categories, createSample, money, kindLabels } from '../shared/fixture.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const query = new URLSearchParams(location.search);
const concept = Math.max(1, Math.min(5, Number(query.get('concept')) || 1));
const names = ['Whole Ledger','Decision Desk','Merchant Workbench','Month Register','Source Companion'];
const intros = ['Review every row. Fictional sample.','Resolve specific issues. Fictional sample.','Assign repeat categories. Fictional sample.','Review both months. Fictional sample.','Compare the original. Fictional sample.'];
let rows = createSample();
let filter = query.get('filter') || (concept === 2 ? 'attention' : 'all');
let search = query.get('q') || '';
let page = Math.max(0, Number(query.get('page')) || 0);
let merchant = query.get('merchant') || (concept === 3 ? 'Corner Market' : '');
let openId = concept === 5 ? rows[2].id : null;
let pageRows = [];
let saving = false;
let allowMissing = false;
let keyboardMode = true;
const pageSize = concept === 5 ? 12 : 16;
const rowNodes = new Map();
const monthNodes = new Map();
const identity = row => JSON.stringify([row.date,row.description,row.cents,row.kind,row.source.account]);
const selected = () => rows.filter(row => row.included && !row.alreadySaved);
const resolved = row => row.decision?.identity === identity(row);
const issuePending = row => (row.issue === 'duplicate' || row.issue === 'type') && !resolved(row);
const missing = row => row.kind !== 'transfer' && !row.categoryId;
const attention = row => !row.alreadySaved && row.included && (issuePending(row) || row.cents == null || missing(row));
const monthName = key => new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric'}).format(new Date(Number(key.slice(0,4)),Number(key.slice(5,7))-1,1));
const dateName = date => new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'}).format(new Date(`${date}T12:00:00`));
const signed = row => row.cents == null ? 'Not read' : `${row.kind === 'expense' ? '−' : row.kind === 'transfer' ? '' : '+'}${money(row.cents)}`;
const leaf = category => !categories.some(child => child.parent === category.id);
const compatible = (row,category) => row.kind !== 'transfer' && category.kind === (row.kind === 'income' ? 'income' : 'expense') && leaf(category);

function categoryOptions(kind, current = '', all = false) {
  let result = `<option value="">${kind === 'transfer' ? 'No category' : 'Choose category'}</option>`;
  if (kind === 'transfer' && !all) return result;
  const applicable = categories.filter(category => all || category.kind === (kind === 'income' ? 'income' : 'expense'));
  for (const category of applicable.filter(category => !category.parent)) {
    const children = applicable.filter(child => child.parent === category.id);
    const option = item => `<option value="${item.id}"${item.id === current ? ' selected' : ''}>${escape(item.name)}</option>`;
    result += children.length ? `<optgroup label="${escape(category.name)}">${children.map(option).join('')}</optgroup>` : option(category);
  }
  return result;
}

function sumRows(group) {
  const total = {income:0,expense:0,refund:0,transfer:0,unknown:0};
  for (const row of group) {
    if (row.cents == null) total.unknown++;
    else total[row.kind] += row.cents;
  }
  total.net = total.expense - total.refund;
  return total;
}

function setMessage(text) { $('#message').textContent = text; }
function syncURL() {
  const params = new URLSearchParams({concept:String(concept)});
  if (filter !== 'all') params.set('filter',filter);
  if (search) params.set('q',search);
  if (page) params.set('page',String(page));
  if (merchant) params.set('merchant',merchant);
  history.replaceState(null,'',`?${params}`);
}
function setFilter(value) {
  filter = value; page = 0;
  if (value === 'all' && concept === 3) merchant = '';
  render(); $('#table-viewport').scrollTop = 0;
}
function clearFilters() { filter = 'all'; search = ''; merchant = ''; page = 0; $('#search').value = ''; render(); }

function editRow(row, patch, explicitType = false) {
  if (row.alreadySaved) return;
  const before = identity(row);
  Object.assign(row,patch);
  if (patch.kind) {
    const category = categories.find(item => item.id === row.categoryId);
    if (!category || !compatible(row,category)) row.categoryId = '';
  }
  if (before !== identity(row) || patch.included === false) row.decision = null;
  if (explicitType && row.issue === 'type') row.decision = {choice:'use-type',identity:identity(row)};
  allowMissing = false;
  render();
  if (openId === row.id) renderDecision();
}

function rowElement(row) {
  if (rowNodes.has(row.id)) return rowNodes.get(row.id);
  const tr = document.createElement('tr'); tr.dataset.rowId = row.id;
  tr.innerHTML = `<td><label class="include-label"><span class="sr-only">Include ${escape(row.description)}</span><input type="checkbox" data-field="include"></label></td><td class="date-cell"></td><td><button type="button" class="description" title="Open source and details"><span class="flag" hidden></span><span class="description-text"></span></button></td><td><select data-field="kind">${Object.entries(kindLabels).map(([key,label]) => `<option value="${key}">${label}</option>`).join('')}</select></td><td class="amount-cell num"></td><td><select data-field="category"></select><span class="transfer-category" hidden>No category</span></td>`;
  $('[data-field="include"]',tr).addEventListener('change',event => {
    editRow(row,{included:event.target.checked}); setMessage(`${row.description} ${row.included ? 'included' : 'excluded'}. Other selections remain.`);
  });
  $('[data-field="kind"]',tr).addEventListener('change',event => {
    editRow(row,{kind:event.target.value},true);
    setMessage(`Type changed to ${kindLabels[row.kind]} for ${row.description}. Amount magnitude stays the same. Totals updated.`);
  });
  $('[data-field="category"]',tr).addEventListener('change',event => {
    editRow(row,{categoryId:event.target.value}); setMessage(`Category updated for ${row.description}.`);
  });
  $('.description',tr).addEventListener('click',() => openDetails(row.id));
  rowNodes.set(row.id,tr); return tr;
}

function updateRow(row) {
  const tr = rowElement(row);
  tr.classList.toggle('excluded',!row.included);
  tr.classList.toggle('active-row',concept === 5 && row.id === openId);
  const include = $('[data-field="include"]',tr); include.checked = row.included && !row.alreadySaved; include.disabled = row.alreadySaved;
  include.setAttribute('aria-label',`Include ${row.description}`);
  $('.date-cell',tr).textContent = dateName(row.date);
  $('.description-text',tr).textContent = row.description;
  $('.description',tr).setAttribute('aria-label',`Details for ${row.description}`);
  const badge = $('.flag',tr);
  badge.hidden = !(row.alreadySaved || attention(row));
  badge.classList.toggle('saved',row.alreadySaved);
  badge.textContent = row.alreadySaved ? 'Saved' : row.cents == null ? 'Amount' : issuePending(row) ? (row.issue === 'duplicate' ? 'Match' : 'Type') : 'Category';
  const kind = $('[data-field="kind"]',tr); kind.value = row.kind; kind.disabled = row.alreadySaved; kind.setAttribute('aria-label',`Type for ${row.description}`);
  $('.amount-cell',tr).textContent = signed(row);
  const category = $('[data-field="category"]',tr);
  if (category.dataset.kind !== row.kind) { category.innerHTML = categoryOptions(row.kind,row.categoryId); category.dataset.kind = row.kind; }
  category.value = row.categoryId; category.disabled = row.alreadySaved || row.kind === 'transfer'; category.hidden = row.kind === 'transfer'; category.classList.toggle('missing',missing(row));
  category.setAttribute('aria-label',`Category for ${row.description}`);
  $('.transfer-category',tr).hidden = row.kind !== 'transfer';
  return tr;
}

function filteredRows() {
  return rows.filter(row => (!merchant || row.description === merchant) && row.description.toLowerCase().includes(search.toLowerCase()) && (
    filter === 'all' || filter === 'selected' && row.included || filter === 'attention' && attention(row) ||
    filter === 'duplicate' && row.included && row.issue === 'duplicate' && !resolved(row) ||
    filter === 'type' && row.included && row.issue === 'type' && !resolved(row) ||
    filter === 'unread' && row.included && row.cents == null ||
    filter === 'category' && row.included && !row.alreadySaved && missing(row)
  ));
}

function reconcile(desired) {
  const tbody = $('#rows');
  for (let index = 0; index < desired.length; index++) if (tbody.children[index] !== desired[index]) tbody.insertBefore(desired[index],tbody.children[index] || null);
  while (tbody.children.length > desired.length) tbody.lastElementChild.remove();
}

function updateSelectionScope() {
  const region = $('#table-viewport').getBoundingClientRect();
  const onscreen = new Set(pageRows.filter(row => {
    const bounds = rowNodes.get(row.id).getBoundingClientRect();
    return bounds.bottom > Math.max(region.top + 48,0) && bounds.top < Math.min(region.bottom,innerHeight);
  }).map(row => row.id));
  const group = selected(); const outside = group.filter(row => !onscreen.has(row.id)).length;
  $('#selection-scope').textContent = `${group.length} selected, including ${outside} outside the visible rows`;
  if (concept === 4) {
    const positions = pageRows.map((row,index) => onscreen.has(row.id) ? index+1 : null).filter(Boolean);
    $('#range-text').textContent = `Rows ${positions[0] || 0} to ${positions.at(-1) || 0} of ${pageRows.length} shown, 64 total`;
  }
}

function renderConceptTools() {
  if (concept === 2) {
    const tools = $('#concept-tools');
    if (!tools.children.length) {
      tools.innerHTML = `<div class="issue-strip" role="group" aria-label="Specific issue queues">${[['duplicate','Possible matches'],['type','Type decisions'],['unread','Unread amount'],['category','Need category']].map(([value,label]) => `<button type="button" data-issue="${value}"><span>${label}</span><strong></strong></button>`).join('')}</div><p class="issue-explanation small">Issue counts describe open work. They do not confirm that every transaction is correct.</p>`;
      $$('[data-issue]',tools).forEach(button => button.addEventListener('click',() => setFilter(button.dataset.issue)));
    }
    $$('[data-issue]',tools).forEach(button => {
      const kind = button.dataset.issue;
      $('strong',button).textContent = selected().filter(row => kind === 'category' ? missing(row) : kind === 'unread' ? row.cents == null : row.issue === kind && !resolved(row)).length;
      button.setAttribute('aria-pressed',String(filter === kind));
    });
  }
  if (concept === 3) {
    const index = $('#merchant-index'); index.hidden = false;
    const groups = [...new Set(rows.map(row => row.description))].sort();
    if (!index.children.length || index.dataset.groups !== groups.join('|')) {
      index.dataset.groups = groups.join('|');
      index.innerHTML = `<div class="merchant-index-heading"><h2>Merchant batches</h2><p class="small muted">Exact descriptions only</p></div><label class="merchant-picker">Merchant batch<select id="merchant-select"><option value="">All rows, 64</option>${groups.map(name => `<option value="${escape(name)}">${escape(name)}, ${rows.filter(row => row.description === name).length} rows</option>`).join('')}</select></label><div class="merchant-list"><button type="button" data-merchant=""><span>All rows</span><span>64</span></button>${groups.map(name => `<button type="button" data-merchant="${escape(name)}"><span>${escape(name)}</span><span>${rows.filter(row => row.description === name).length}</span></button>`).join('')}</div>`;
      $$('[data-merchant]',index).forEach(button => button.addEventListener('click',() => { merchant = button.dataset.merchant; page = 0; filter = 'all'; render(); }));
      $('#merchant-select').addEventListener('change',event => { merchant = event.target.value; page = 0; filter = 'all'; render(); });
    }
    $('#merchant-select').value = merchant;
    $$('[data-merchant]',index).forEach(button => button.setAttribute('aria-pressed',String(button.dataset.merchant === merchant)));
    const batch = $('#batch-tools'); batch.hidden = false;
    if (!batch.children.length) {
      batch.innerHTML = `<div class="batch-header"><div><h2 id="batch-name"></h2><p class="small muted" id="batch-scope"></p></div><label>Category<select id="batch-category">${categoryOptions('expense','',true)}</select></label><button type="button" id="apply-batch">Apply category</button></div>`;
      $('#apply-batch').addEventListener('click',() => {
        const category = categories.find(item => item.id === $('#batch-category').value);
        if (!category) { setMessage('Choose a batch category first.'); return; }
        const group = rows.filter(row => (!merchant || row.description === merchant) && row.included && !row.alreadySaved);
        const targets = group.filter(row => compatible(row,category));
        targets.forEach(row => { row.categoryId = category.id; });
        allowMissing = false; render();
        setMessage(`Assigned ${category.name} to ${targets.length} included rows in ${merchant || 'all batches'}. Skipped ${group.length-targets.length} incompatible rows. No merchant rule was created.`);
      });
    }
    $('#batch-name').textContent = merchant || 'All merchant batches';
    $('#batch-scope').textContent = `${rows.filter(row => !merchant || row.description === merchant).length} rows. Assign to included compatible rows across all pages and filters.`;
  }
  if (concept === 4) {
    if ($('#concept-tools').parentElement !== $('.rangebar')) $('.rangebar').append($('#concept-tools'));
    const months = [...new Set(rows.map(row => row.date.slice(0,7)))].sort();
    $('#concept-tools').innerHTML = `<div class="month-index" aria-label="Month sections">${months.map(month => `<button type="button" data-month="${month}">${monthName(month)}<span>${rows.filter(row => row.date.startsWith(month)).length} rows</span></button>`).join('')}</div>`;
    $$('[data-month]').forEach(button => button.addEventListener('click',() => {
      clearFilters(); requestAnimationFrame(() => {
        const region = $('#table-viewport'); const heading = monthNodes.get(button.dataset.month);
        region.scrollTop += heading.getBoundingClientRect().top - region.getBoundingClientRect().top - 48;
        updateSelectionScope();
      });
    }));
  }
}

function render() {
  const active = document.activeElement;
  const focusRow = active?.closest('[data-row-id]')?.dataset.rowId;
  const group = selected(); const sums = sumRows(group);
  const sessionMonths = [...new Set(rows.map(row=>row.date.slice(0,7)))].sort();
  $('.session-note').innerHTML = `${sessionMonths.map(monthName).join(' and ')}<br><span class="small muted">64 imported rows. No budget connection.</span>`;
  $('#selected-total').textContent = `${group.length} of ${rows.length}`;
  $('#income-total').textContent = group.some(row => row.kind === 'income' && row.cents == null) ? 'Incomplete' : money(sums.income);
  $('#spending-total').textContent = group.some(row => ['expense','refund'].includes(row.kind) && row.cents == null) ? 'Incomplete' : money(sums.net);
  $('#transfer-total').textContent = `${group.filter(row => row.kind === 'transfer').length} rows`;
  $('#attention-count').textContent = rows.filter(attention).length;
  $$('[data-filter]').forEach(button => button.setAttribute('aria-pressed',String(filter === button.dataset.filter)));
  const shown = filteredRows();
  if (concept === 4) shown.sort((a,b)=>a.date.slice(0,7).localeCompare(b.date.slice(0,7)));
  const pages = Math.max(1,Math.ceil(shown.length/pageSize));
  page = Math.min(page,pages-1); pageRows = concept === 4 ? shown : shown.slice(page*pageSize,(page+1)*pageSize);
  const nodes = [];
  let lastMonth;
  pageRows.forEach(row => {
    if (concept === 4 && lastMonth !== row.date.slice(0,7)) {
      lastMonth = row.date.slice(0,7);
      if (!monthNodes.has(lastMonth)) { const tr = document.createElement('tr'); tr.className = 'month-heading'; tr.innerHTML = '<td colspan="6"></td>'; monthNodes.set(lastMonth,tr); }
      const count = shown.filter(item => item.date.startsWith(lastMonth)).length;
      monthNodes.get(lastMonth).firstElementChild.innerHTML = `${monthName(lastMonth)}<span>${count} rows in this section</span>`;
      nodes.push(monthNodes.get(lastMonth));
    }
    nodes.push(updateRow(row));
  });
  reconcile(nodes);
  if (focusRow && !pageRows.some(row => row.id === focusRow)) ($('.description',$('#rows')) || $('#table-viewport')).focus({preventScroll:true});
  $('#ledger').hidden = !shown.length; $('#empty').hidden = !!shown.length;
  $('#range-text').textContent = concept === 4 ? `${shown.length} of 64 rows in counted month sections` : `Rows ${shown.length ? page*pageSize+1 : 0} to ${Math.min((page+1)*pageSize,shown.length)} of ${shown.length}${shown.length !== 64 ? ' matching' : ''}`;
  $('#range-detail').textContent = concept === 4 ? 'Continuous register. Jump to either month above.' : `64 total transactions. ${merchant ? 'Choose All rows for the complete ledger.' : 'Use the page menu to reach every row.'}`;
  $('#pager').hidden = concept === 4;
  const pageSelect = $('#page-select'); const options = Array.from({length:pages},(_,index) => `<option value="${index}">Page ${index+1} of ${pages}</option>`).join('');
  if (pageSelect.innerHTML !== options) pageSelect.innerHTML = options;
  pageSelect.value = String(page); $('#previous').disabled = page === 0; $('#next').disabled = page === pages-1;
  $('#save-count').textContent = `${group.length} selected across ${new Set(group.map(row => row.date.slice(0,7))).size} months`;
  const unresolved = group.filter(issuePending).length;
  $('#save-state').textContent = sums.unknown ? `${sums.unknown} unread amount blocks the simulation. Totals are incomplete.` : unresolved ? `${unresolved} specific decisions remain. Save is simulated.` : `${group.filter(missing).length} need a category. Save is simulated.`;
  $('#preview').disabled = !group.length;
  renderConceptTools(); syncURL(); requestAnimationFrame(updateSelectionScope);
}

function sourceHTML(row) {
  const source = row.source;
  return `<section class="source-original" aria-label="Original from file"><h3>Original from file</h3><p class="small muted">Immutable source. Your edits do not change this record.</p><pre data-source="raw">${escape(source.raw)}</pre><dl class="source-values"><div><dt>Date</dt><dd data-source="date">${source.date}</dd></div><div><dt>Amount</dt><dd data-source="amount">${money(source.cents)}</dd></div><div><dt>Description</dt><dd data-source="description">${escape(source.description)}</dd></div><div><dt>Type</dt><dd data-source="kind">${kindLabels[source.kind]}</dd></div></dl><p class="small muted source-file">${escape(source.account)}<br>${escape(source.file)}, line ${source.line}</p></section>`;
}

function editorRoot() { return concept === 5 ? $('#source-pane') : $('#editor-content'); }
function renderDecision() {
  const row = rows.find(item => item.id === openId);
  if (!row) return;
  const target = $('#decision',editorRoot()); if (!target) return;
  const excluded = !row.included;
  if (row.alreadySaved) target.innerHTML = '<div class="decision-box"><h3>Already saved occurrence</h3><p>This source occurrence stays excluded. It cannot be selected again.</p></div>';
  else if (row.cents == null) target.innerHTML = '<div class="decision-box"><h3>Amount not read</h3><p>Correct the fictional amount below or exclude this row. Totals stay incomplete.</p><p class="small">This correction is a prototype capability. Production blocks unread files.</p><div class="actions"><button type="button" data-decision="exclude">Exclude row</button></div></div>';
  else if (row.issue === 'duplicate') {
    const match = rows.find(item => item.id === row.duplicateOf);
    target.innerHTML = `<div class="decision-box"><h3>Possible duplicate</h3><p>${resolved(row) ? 'Kept as a separate occurrence for these edited values.' : excluded ? 'This row is excluded. Include it to make a keep decision.' : 'These rows can be valid separate purchases. Choose for this row only.'}</p><p class="match">Match: ${escape(match.source.description)}, ${match.source.date}, ${money(match.source.cents)}<br>${escape(match.source.file)}, line ${match.source.line}</p><div class="actions"><button type="button" data-decision="keep"${excluded ? ' disabled' : ''}>Keep as separate</button><button type="button" data-decision="exclude">Exclude row</button></div></div>`;
  } else if (row.issue === 'type') target.innerHTML = `<div class="decision-box"><h3>Choose the transaction type</h3><p>${resolved(row) ? `Using ${kindLabels[row.kind]} for these edited values.` : 'The source description is uncertain. Change Type in the row or accept its current type.'}</p><div class="actions"><button type="button" data-decision="type"${excluded ? ' disabled' : ''}>Use ${kindLabels[row.kind]}</button><button type="button" data-decision="exclude">Exclude row</button></div></div>`;
  else target.innerHTML = '';
  $$('[data-decision]',target).forEach(button => button.addEventListener('click',() => {
    if (button.dataset.decision === 'exclude') editRow(row,{included:false});
    else { row.decision = {choice:button.dataset.decision === 'keep' ? 'keep-separate' : 'use-type',identity:identity(row)}; render(); renderDecision(); }
    const text = button.dataset.decision === 'exclude' ? 'Row excluded. Other rows stay included.' : 'Specific decision recorded for this row.';
    $('#editor-status',editorRoot()).textContent = text; setMessage(text);
  }));
}

function openDetails(id) {
  openId = id; const row = rows.find(item => item.id === id); const target = editorRoot();
  if (concept === 5) target.hidden = false;
  const disabled = row.alreadySaved ? ' disabled' : '';
  target.innerHTML = `<div class="${concept === 5 ? 'pane-heading' : 'dialog-heading'}"><h2 id="editor-title">${concept === 5 ? 'Source companion' : 'Transaction details'}</h2><button type="button" id="close-editor" class="quiet">${concept === 5 ? 'Hide' : 'Close'}</button></div>${sourceHTML(row)}<div id="decision"></div><p class="small muted editor-help">Changes apply when you leave a field. Type and Category stay in the ledger.</p><div class="editor-fields"><label>Date<input type="date" data-edit="date" value="${row.date}"${disabled}></label><label>Amount, positive dollars<input type="text" inputmode="decimal" data-edit="cents" value="${row.cents == null ? '' : (row.cents/100).toFixed(2)}" placeholder="Not read"${disabled}></label><label class="wide">Description<input type="text" data-edit="description" value="${escape(row.description)}"${disabled}></label></div><div class="note-area"><label>Note, optional<textarea data-edit="note" rows="2"${disabled}>${escape(row.note)}</textarea></label><p>Your note is separate from the source.</p></div><p class="error" id="editor-error" role="alert"></p><p class="editor-status small" id="editor-status" role="status"></p>`;
  $('#close-editor',target).addEventListener('click',() => {
    if (concept === 5) { target.hidden = true; openId = null; render(); }
    else $('#editor').close();
  });
  $$('[data-edit]',target).forEach(input => input.addEventListener('change',() => {
    const field = input.dataset.edit; let value = input.value;
    const error = $('#editor-error',target); error.textContent = '';
    if (field === 'cents') {
      if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) { error.textContent = 'Enter a positive amount with no more than two decimal places.'; input.setAttribute('aria-invalid','true'); return; }
      value = Math.round(Number(value)*100);
      if (!Number.isSafeInteger(value) || value > 999999999999) { error.textContent = 'Enter a smaller valid amount.'; input.setAttribute('aria-invalid','true'); return; }
    }
    if (field === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T12:00:00`)))) { error.textContent = 'Enter a valid calendar date.'; input.setAttribute('aria-invalid','true'); return; }
    if (field === 'description' && !value.trim()) { error.textContent = 'Enter a description.'; input.setAttribute('aria-invalid','true'); return; }
    input.removeAttribute('aria-invalid'); editRow(row,{[field]:value});
    $('#editor-status',target).textContent = field === 'date' ? `Date updated. This row belongs to ${monthName(row.date.slice(0,7))}. Original source unchanged.` : `${field === 'cents' ? 'Amount' : field[0].toUpperCase()+field.slice(1)} updated in this sample. Original source unchanged.`;
  }));
  renderDecision(); render();
  if (concept !== 5) { $('#editor').showModal(); $('#close-editor',target).focus(); }
  else if (matchMedia('(max-width:1180px)').matches) target.scrollIntoView({block:'start'});
}

function previewHTML() {
  const group = selected(); const totals = sumRows(group); const decisions = group.filter(issuePending); const unknown = group.filter(row => row.cents == null); const uncategorized = group.filter(missing);
  const months = [...new Set(group.map(row => row.date.slice(0,7)))].sort();
  return `<div class="dialog-heading"><h2 id="preview-title">Preview simulated save</h2><button type="button" id="close-preview" class="quiet">Back to rows</button></div><p>No real budget will be saved. This sample uses memory only.</p><dl class="preview-totals"><dt>Selected new rows</dt><dd>${group.length}</dd><dt>Income</dt><dd>${unknown.some(row => row.kind === 'income') ? 'Incomplete' : money(totals.income)}</dd><dt>Net spending</dt><dd>${unknown.some(row => ['expense','refund'].includes(row.kind)) ? 'Incomplete' : money(totals.net)}</dd><dt>Transfers, excluded from totals</dt><dd>${group.filter(row => row.kind === 'transfer').length}</dd></dl><h3>Affected months</h3><dl class="preview-totals">${months.map(month => { const set = group.filter(row => row.date.startsWith(month)); const total = sumRows(set); return `<dt>${monthName(month)}<br><span class="small muted">${set.length} selected rows</span></dt><dd>${total.unknown ? 'Incomplete' : `${money(total.income)} income`}<br>${total.unknown ? 'Unread amount' : `${money(total.net)} net spending`}</dd>`; }).join('')}</dl><div class="preview-blockers">${unknown.length ? `<p class="error">${unknown.length} selected amount was not read. Correct or exclude the sample row.</p>` : ''}${decisions.length ? `<p class="error">${decisions.length} selected rows need a specific duplicate or Type decision.</p>` : ''}${!group.length ? '<p class="error">Select at least one new row.</p>' : ''}</div>${uncategorized.length ? `<label class="check-label"><input type="checkbox" id="allow-missing"${allowMissing ? ' checked' : ''}>Keep ${uncategorized.length} rows without a category. They still count in totals.</label>` : ''}<p class="small muted">Already saved occurrences stay excluded. Production still blocks unread files.</p><div class="actions preview-actions"><button type="button" id="fail-save">Test save failure</button><button type="button" id="simulate-save" class="primary"${!group.length || unknown.length || decisions.length || uncategorized.length && !allowMissing ? ' disabled' : ''}>Simulate save ${group.length} rows</button></div><p id="preview-result" class="preview-result" role="status"></p>`;
}

function renderPreview() {
  $('#preview-content').innerHTML = previewHTML();
  $('#close-preview').addEventListener('click',() => $('#preview-dialog').close());
  $('#allow-missing')?.addEventListener('change',event => {
    allowMissing = event.target.checked;
    const group = selected(); $('#simulate-save').disabled = !group.length || group.some(row => row.cents == null || issuePending(row)) || group.some(missing) && !allowMissing;
  });
  $('#fail-save').addEventListener('click',() => {
    $('#preview-result').className = 'preview-result error';
    $('#preview-result').textContent = 'Simulated storage failure. Nothing was saved. All draft edits remain. You can retry.';
  });
  $('#simulate-save').addEventListener('click',async () => {
    if (saving || selected().some(row => row.cents == null || issuePending(row))) return;
    saving = true; const candidateCount = selected().length; const button = $('#simulate-save'); button.disabled = true; button.setAttribute('aria-busy','true'); button.textContent = 'Simulating save…'; $('#fail-save').disabled = true;
    await new Promise(resolve => setTimeout(resolve,400));
    $('#preview-result').className = 'preview-result'; $('#preview-result').textContent = `Simulation complete. ${candidateCount} rows would be saved. No real budget was saved. The sample stays in memory.`;
    button.textContent = 'Simulation complete'; button.removeAttribute('aria-busy'); saving = false; $('#fail-save').disabled = false;
  });
}

document.body.classList.add(['ledger','decision-desk','merchant','month-register','source'][concept-1]);
$('#page-title').textContent = names[concept-1]; $('#page-intro').textContent = intros[concept-1]; document.title = `Hearth | ${names[concept-1]}`;
$('#search').value = search;
$$('[data-filter]').forEach(button => button.addEventListener('click',() => setFilter(button.dataset.filter)));
$('#search').addEventListener('input',event => { search = event.target.value; page = 0; render(); });
$('#clear-filters').addEventListener('click',clearFilters);
$('#select-all').addEventListener('click',() => { rows.forEach(row => { row.included = !row.alreadySaved; }); render(); renderDecision(); setMessage('Selected all 63 new rows across every page, batch, filter, and month. The saved occurrence stays excluded.'); });
$('#select-none').addEventListener('click',() => { rows.forEach(row => { row.included = false; row.decision = null; }); render(); renderDecision(); setMessage('Selection cleared across the full session. Specific decisions cleared.'); });
$('#previous').addEventListener('click',() => { page--; render(); $('#table-viewport').scrollTop = 0; });
$('#next').addEventListener('click',() => { page++; render(); $('#table-viewport').scrollTop = 0; });
$('#page-select').addEventListener('change',event => { page = Number(event.target.value); render(); $('#table-viewport').scrollTop = 0; });
$('#table-viewport').addEventListener('scroll',updateSelectionScope,{passive:true});
addEventListener('scroll',updateSelectionScope,{passive:true}); addEventListener('resize',updateSelectionScope);
document.addEventListener('pointerdown',() => { keyboardMode = false; },true);
document.addEventListener('keydown',() => { keyboardMode = true; },true);
document.addEventListener('focusin',event => {
  const target = event.target;
  if (!keyboardMode || !(target instanceof HTMLElement) || !target.closest('main') || target.closest('.savebar') || target.closest('dialog')) return;
  requestAnimationFrame(() => {
    const bounds = target.getBoundingClientRect(); const footer = $('.savebar').getBoundingClientRect();
    if (bounds.bottom > footer.top - 8 && bounds.top < footer.bottom) {
      target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      const after = target.getBoundingClientRect(); const saved = $('.savebar').getBoundingClientRect();
      if (after.bottom > saved.top - 8) window.scrollBy({top:after.bottom - saved.top + 16,behavior:'instant'});
    }
  });
});
$('#preview').addEventListener('click',() => { allowMissing = false; renderPreview(); $('#preview-dialog').showModal(); $('#close-preview').focus(); });
$('#reset').addEventListener('click',() => {
  rows = createSample(); rowNodes.clear(); monthNodes.clear(); filter = concept === 2 ? 'attention' : 'all'; search = ''; page = 0; merchant = concept === 3 ? 'Corner Market' : ''; openId = null; allowMissing = false; $('#search').value = ''; $('#merchant-index').innerHTML = ''; $('#batch-tools').innerHTML = ''; $('#source-pane').hidden = true; $('#editor').close(); $('#preview-dialog').close(); render();
  if (concept === 5) openDetails(rows[2].id); setMessage('The original fictional sample is restored. No budget data was read or saved.');
});
$('#editor').addEventListener('close',() => { const id = openId; openId = null; ($(`tr[data-row-id="${id}"] .description`) || $('#rows .description') || $('#table-viewport')).focus({preventScroll:true}); });
for (const dialog of $$('dialog')) dialog.addEventListener('click',event => { if (event.target === dialog && (event.clientX < dialog.getBoundingClientRect().left || event.clientX > dialog.getBoundingClientRect().right || event.clientY < dialog.getBoundingClientRect().top || event.clientY > dialog.getBoundingClientRect().bottom)) dialog.close(); });
render(); if (concept === 5) openDetails(openId);
