const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function app() {
 const elements = new Map();
 const element = id => {if(!elements.has(id))elements.set(id,{value:'',textContent:'',innerHTML:'',disabled:false,isConnected:true,hidden:false});return elements.get(id);};
 const storage=new Map();
 const context=vm.createContext({console,Intl,Date,Math,Number,String,Set,Map,JSON,Promise,Error,structuredClone,crypto:require('node:crypto').webcrypto,
 document:{querySelector:element,querySelectorAll:()=>[]},window:{scrollTo(){}},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
 const source=fs.readFileSync('app/static/app.js','utf8').split("document.addEventListener('click'")[0];
 vm.runInContext(source,context);
 vm.runInContext(`state={categories:[{id:'housing',name:'Housing',kind:'expense'},{id:'hoa',name:'HOA',kind:'expense',parent:'housing'}],template:{starting:0,targets:{hoa:5000}},months:{'2026-08':{starting:0,targets:{hoa:4000}}},transactions:[],rules:[{match:'HOA',category:'hoa'}],imports:[],notes:''};revision=0;render=()=>{};api=async(path,body)=>({revision:revision+1});confirmChange=async()=>true;`,context);
 return {run:code=>vm.runInContext(code,context),element,storage};
}
test('import chooses its month, remembers it, and cannot submit twice while saving',async()=>{
 const a=app();a.element('#month').value='2026-10';
 a.run(`draft={confirmed:true,hash:'h',name:'demo.csv',rows:[{id:'one',date:'2026-09-02',cents:100,description:'Sample',kind:'expense',category:'hoa',account:'Demo',fingerprint:'one',include:true}]};var calls=0;var finish;api=()=>{calls++;return new Promise(resolve=>finish=resolve);};`);
 const pending=a.run("actions['save-import']()");await a.run("actions['save-import']()");
 assert.equal(a.run('calls'),1);
 a.run(`finish({state:{...state,transactions:draft.rows.map(r=>({...r}))},revision:1,added:1,skipped:0})`);await pending;
 assert.equal(a.element('#month').value,'2026-09');assert.equal(a.storage.get('hearth-month'),'2026-09');assert.equal(a.run('draft'),null);assert.equal(a.run('view'),'transactions');
});
test('archive preserves transactions and historic plans while removing future targets and rules',async()=>{
 const a=app();a.run(`state.transactions=[{id:'t',category:'hoa'}]`);await a.run("archiveCategory('hoa')");
 assert.equal(a.run("state.categories[1].archived"),true);assert.equal(a.run("state.transactions[0].category"),'hoa');assert.equal(a.run("state.months['2026-08'].targets.hoa"),4000);assert.equal(a.run("state.template.targets.hoa"),0);assert.equal(a.run('state.rules.length'),0);
});
test('plan removal is confined to selected month',async()=>{
 const a=app();a.element('#month').value='2026-09';a.element('#starting').value='0';await a.run("removeFromPlan('hoa')");
 assert.equal(a.run("state.months['2026-09'].targets.hoa"),0);assert.equal(a.run("state.months['2026-09'].excluded.includes('hoa')"),true);assert.equal(a.run("state.template.targets.hoa"),5000);
 a.element('#plan-add').value='hoa';await a.run("actions['plan-add']()");assert.equal(a.run("state.months['2026-09'].excluded.length"),0);
});
test('subcategory labels and duplicate cleanup preserve the chosen version',async()=>{
 const a=app();a.element('#month').value='2026-09';assert.equal(a.run("categoryName('hoa')"),'Housing / HOA');
 a.run(`state.transactions=[{id:'a',date:'2026-09-01',fingerprint:'same',category:''},{id:'b',date:'2026-09-01',fingerprint:'same',category:'hoa',note:'keep me'}];document.querySelectorAll=()=>[{dataset:{keepDuplicate:'b'}}]`);
 await a.run("actions['resolve-duplicates']()");assert.equal(a.run('state.transactions.length'),1);assert.equal(a.run('state.transactions[0].note'),'keep me');
});

const seededRows=`state.transactions=[{id:'a',date:'2026-09-01',description:'Sample',account:'Demo',kind:'expense',cents:100,note:'',category:''},{id:'b',date:'2026-09-02',description:'Sample',account:'Demo',kind:'income',cents:200,note:'',category:''},{id:'c',date:'2026-10-01',description:'Sample',account:'Demo',kind:'expense',cents:300,note:'',category:''}];api=async(path,body)=>({state:{...state,transactions:state.transactions.filter(t=>body.ids?!body.ids.includes(t.id):!t.date.startsWith(body.month))},revision:revision+1,deleted:body.ids?body.ids.length:state.transactions.filter(t=>t.date.startsWith(body.month)).length});`;
test('batch selection deletes selected month rows and keeps other months',async()=>{
 const a=app();a.element('#month').value='2026-09';a.run(seededRows);a.run(`selectedTransactions.add('a');updateTransactionSelection=()=>{};`);await a.run("actions['delete-selected']()");assert.equal(a.run('state.transactions.length'),2);assert.equal(a.run("state.transactions.some(t=>t.id==='b')"),true);assert.equal(a.run("state.transactions.some(t=>t.id==='c')"),true);
 await a.run("actions['clear-month']()");assert.equal(a.run('state.transactions.length'),1);assert.equal(a.run('state.transactions[0].id'),'c');
});
test('filtered select-all spans pages without selecting other months',()=>{
 const a=app();a.element('#month').value='2026-09';a.run(seededRows);a.run(`updateTransactionSelection=()=>{};filter='expense';actions['select-filtered']();`);assert.equal(a.run('selectedTransactions.size'),1);assert.equal(a.run("selectedTransactions.has('a')"),true);a.run(`actions['clear-tx-selection']();filter='all';actions['select-filtered']();`);assert.equal(a.run('selectedTransactions.size'),2);
});
