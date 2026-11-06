import { chromium } from '../../../hearth/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const report=[];
try {
for(let concept=1;concept<=5;concept++){
  const context=await b.newContext({viewport:{width:1440,height:1000}});const p=await context.newPage();
  await p.goto(`http://127.0.0.1:4176/impeccable/?concept=${concept}`);
  await p.locator('[data-row-id]').first().waitFor();
  const firstRowY=await p.locator('[data-row-id]').first().evaluate(e=>e.getBoundingClientRect().y);
  if(concept===1)assert.ok(firstRowY<=400,`First row is ${firstRowY}`);
  for(const width of [360,390,768,1024,1440]){
    await p.setViewportSize({width,height:1000});
    assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),true,`concept ${concept} at ${width}`);
    if(width<=390)assert.ok(await p.locator('[data-row-id] [data-field="kind"]').first().evaluate(e=>e.getBoundingClientRect().right<=innerWidth),`Type fits at ${width}`);
  }
  await p.locator('#filter-tabs [data-filter="all"]').click();
  if(concept===3)await p.locator('[data-merchant="*"]').click();
  const ids=new Set();
  const sections=await p.locator('[data-section]').count();
  for(let section=0;section<sections;section++){
    const sectionEl=p.locator('[data-section]').nth(section);
    const pages=await sectionEl.locator('[data-page="jump"] option').count();
    for(let page=0;page<pages;page++){
      await sectionEl.locator('[data-page="jump"]').selectOption(String(page));
      (await sectionEl.locator('[data-row-id]').evaluateAll(es=>es.map(e=>e.dataset.rowId))).forEach(id=>ids.add(id));
    }
  }
  assert.equal(ids.size,64,'All rows reachable');
  await p.locator('#select-all').click();
  await p.locator('#search').fill('Garden supplies');
  await p.locator('[data-row-id="sample-27"] [data-field="kind"]').selectOption('income');
  assert.match(await p.locator('#totals').textContent(),/Income · incomplete/);
  await p.locator('[data-row-id="sample-27"] [data-field="kind"]').selectOption('refund');
  assert.match(await p.locator('#totals').textContent(),/Net spending · incomplete/);
  assert.doesNotMatch(await p.locator('#totals').textContent(),/Income · incomplete/);
  await p.locator('[data-row-id="sample-27"] [data-field="kind"]').selectOption('transfer');
  assert.doesNotMatch(await p.locator('#totals').textContent(),/incomplete/);
  assert.match(await p.locator('#footer-status').textContent(),/unread amount blocks save/);
  await p.locator('[data-row-id="sample-27"] [data-field="kind"]').selectOption('expense');
  await p.locator('#search').fill('Greenway Fuel');
  const saved=p.locator('[data-row-id="sample-30"] [data-field="include"]');
  assert.equal(await saved.isChecked(),false);assert.equal(await saved.isDisabled(),true);
  await p.locator('#search').fill('Corner Market');
  const row=p.locator('[data-row-id="sample-03"]');await row.locator('[data-action="details"]').click();
  const editor=p.locator(concept===5?'#source-pane':'#editor-content');
  const original=await editor.locator('.original-source').textContent();
  await editor.locator('[data-decision="keep"]').click();
  if(concept!==5)await editor.locator('[data-action="close-editor"]').click();
  await row.locator('[data-field="category"]').selectOption('dining');
  assert.equal(await row.locator('.row-flag').textContent(),'Decided','Category keeps duplicate decision');
  await row.locator('[data-field="kind"]').selectOption('refund');
  assert.equal(await row.locator('.row-flag').textContent(),'Match','Type reopens duplicate');
  assert.equal(await row.locator('[data-field="category"]').inputValue(),'dining');
  await row.locator('[data-action="details"]').click();
  assert.equal(await editor.locator('.original-source').textContent(),original);
  await editor.locator('[name="description"]').fill('Unapplied fictional edit');
  await editor.locator('[name="note"]').fill('Independent note');
  if(concept!==5)await editor.locator('[data-action="close-editor"]').click();
  await row.locator('[data-action="details"]').click();
  assert.equal(await editor.locator('[name="description"]').inputValue(),'Unapplied fictional edit','Editor buffer retained');
  assert.equal(await editor.locator('[name="note"]').inputValue(),'Independent note');
  await editor.locator('[name="date"]').fill('2026-08-04');
  await editor.getByRole('button',{name:'Apply row changes',exact:true}).click();
  assert.equal(await editor.locator('.original-source').textContent(),original);
  if(concept!==5)await editor.locator('[data-action="close-editor"]').click();
  if(concept===4)assert.match(await p.locator('.month-route').textContent(),/August 2026/);
  await p.locator('#preview').click();
  assert.match(await p.locator('.preview-months').textContent(),/August 2026/);
  await p.locator('#close-preview').click();
  await p.locator('#reset').click();
  if(concept!==5){
    if(concept===3)await p.locator('[data-merchant="*"]').click();
    await p.locator('#filter-tabs [data-filter="attention"]').click();
    await p.locator('[data-row-id="sample-27"] [data-action="details"]').click();
    await editor.getByRole('button',{name:'Exclude unread row',exact:true}).click();
    await editor.locator('[data-action="close-editor"]').click();
    assert.equal(await p.evaluate(()=>document.activeElement.matches('.description-button, #filter-tabs button')),true,'Return focus has a connected fallback');
    assert.notEqual(await p.evaluate(()=>document.activeElement.closest('[data-row-id]')?.dataset.rowId),'sample-27');
    await p.locator('#reset').click();
  }
  await p.locator('#filter-tabs [data-filter="all"]').click();
  if(concept===3)await p.locator('[data-merchant="*"]').click();
  await p.locator('#search').fill('Example paycheck');
  await p.locator('[data-row-id="sample-01"] [data-action="details"]').click();
  await editor.locator('[name="amount"]').fill('3.456');
  await editor.getByRole('button',{name:'Apply row changes',exact:true}).click();
  assert.match(await editor.locator('.field-error').textContent(),/at most two decimal places/);
  await p.keyboard.press('Escape');
  if(concept!==5)assert.equal(await p.locator('#editor-dialog').evaluate(e=>e.open),false);
  await context.close();report.push({concept,firstRowY,allRows:ids.size,widths:[360,390,768,1024,1440],passed:true});
}
await writeFile(new URL('../../../docs/v2/prototype-lab/impeccable/extra-verification.json',import.meta.url),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await b.close();}
