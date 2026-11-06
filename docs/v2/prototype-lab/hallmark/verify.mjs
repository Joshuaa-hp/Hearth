import { chromium } from '../../../../hearth/node_modules/playwright/index.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const output = new URL('./screenshots/',import.meta.url);
await mkdir(output,{recursive:true});
const browser = await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const results = [];
const failures = [];
const check = (condition,label) => { assert.ok(condition,label); };
try {
  for (let concept=1;concept<=5;concept++) {
    const context = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
    const page = await context.newPage();
    const errors = []; const requests = [];
    page.on('pageerror',error => errors.push(error.message));
    page.on('request',request => { if (!request.url().startsWith('http://127.0.0.1:4176/')) requests.push(request.url()); });
    const all = async () => { await page.locator('[data-filter="all"]').click(); await page.locator('#search').fill(''); };
    const search = async value => { await all(); await page.locator('#search').fill(value); };
    const row = id => page.locator(`tr[data-row-id="${id}"]`);
    const details = () => concept===5 ? page.locator('#source-pane') : page.locator('#editor');
    const close = async () => { if(concept!==5) await page.locator('#close-editor').click(); };
    try {
      await page.goto(`http://127.0.0.1:4176/hallmark/?concept=${concept}`);
      await page.locator('[data-row-id]').first().waitFor();
      await page.screenshot({path:new URL(`concept-${concept}-desktop.png`,output).pathname.slice(1),fullPage:true});
      await all();
      const ids = new Set();
      if(concept===4) for (const id of await page.locator('tr[data-row-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.rowId))) ids.add(id);
      else {
        const count = await page.locator('#page-select option').count();
        for(let index=0;index<count;index++) { await page.locator('#page-select').selectOption(String(index)); for(const id of await page.locator('tr[data-row-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.rowId))) ids.add(id); }
        await page.locator('#page-select').selectOption('0');
      }
      check(ids.size===64,'Every row is reachable');
      check(await page.locator('nav[aria-label="Transaction navigation"]').count()===1,'Top navigation exists');
      await search('Home loan');
      const category = row('sample-02').locator('[data-field="category"]');
      check(await category.locator('optgroup[label="Housing"]').count()===1,'Categories have parent headings');
      check(await category.locator('option[value="housing"]').count()===0,'Parent is not selectable');
      check(await category.locator('option[value="mortgage"]').textContent()==='Mortgage','Leaf label has no parent prefix');
      await category.selectOption('utilities');
      await row('sample-02').locator('[data-field="kind"]').selectOption('refund');
      check(await category.inputValue()==='utilities','Refund retains compatible category');
      check((await row('sample-02').locator('.amount-cell').textContent()).startsWith('+'),'Refund amount sign updates');
      await row('sample-02').locator('.description').click();
      const source = await details().locator('[data-source="raw"]').textContent();
      await details().locator('[data-edit="note"]').fill('Fictional note retained.'); await details().locator('[data-edit="note"]').press('Tab');
      await details().locator('[data-edit="description"]').fill('Edited fictional home loan'); await details().locator('[data-edit="description"]').press('Tab');
      check(await details().locator('[data-source="raw"]').textContent()===source,'Original remains immutable after edits');
      await close();
      await search('Edited fictional home loan');
      await row('sample-02').locator('[data-field="kind"]').selectOption('income');
      check(await row('sample-02').locator('[data-field="category"]').inputValue()==='','Income clears expense category');
      check(await row('sample-02').locator('optgroup[label="Income"]').count()===1,'Income options update');
      await row('sample-02').locator('[data-field="kind"]').selectOption('transfer');
      check(await row('sample-02').locator('[data-field="category"]').isHidden(),'Transfer has no category');
      check(!(await row('sample-02').locator('.amount-cell').textContent()).startsWith('+'),'Transfer has no income sign');
      await row('sample-02').locator('.description').click();
      check(await details().locator('[data-edit="note"]').inputValue()==='Fictional note retained.','Note survives later Type edits');
      check(await details().locator('[data-source="raw"]').textContent()===source,'Type does not alter source'); await close();

      await search('Corner Market');
      await row('sample-03').locator('.description').click();
      await details().getByRole('button',{name:'Keep as separate',exact:true}).click();
      check((await details().locator('#decision').textContent()).includes('Kept as a separate'),'Duplicate decision applies'); await close();
      await row('sample-03').locator('[data-field="kind"]').selectOption('refund');
      await row('sample-03').locator('.description').click();
      check(!(await details().locator('#decision').textContent()).includes('Kept as a separate'),'Type edit reopens duplicate decision'); await close();

      await search('Online transfer');
      await row('sample-18').locator('.description').click();
      check(await details().getByRole('button',{name:'Use Expense',exact:true}).count()===1,'Current Type decision exists'); await close();
      await row('sample-18').locator('[data-field="kind"]').selectOption('transfer');
      await row('sample-18').locator('.description').click();
      check((await details().locator('#decision').textContent()).includes('Using Transfer / payment'),'Deliberate Type resolves Type issue'); await close();

      await search('Garden supplies'); await row('sample-27').locator('.description').click();
      check(await details().locator('[data-source="amount"]').textContent()==='Not read','Unread source amount stays unknown'); await close();
      await page.locator('#preview').click();
      check(await page.locator('#simulate-save').isDisabled(),'Unread amount blocks simulated save');
      check((await page.locator('#preview-content').textContent()).includes('Incomplete'),'Preview shows incomplete totals');
      await page.locator('#fail-save').click();
      check((await page.locator('#preview-result').textContent()).includes('Nothing was saved'),'Failure does not claim success');
      await page.locator('#close-preview').click();
      await row('sample-27').locator('.description').click();
      await details().locator('[data-edit="cents"]').fill('42.10'); await details().locator('[data-edit="cents"]').press('Tab');
      check(await details().locator('[data-source="amount"]').textContent()==='Not read','Fictional correction preserves unread source'); await close();

      await page.locator('#select-none').click(); await search('Edited fictional home loan');
      await row('sample-02').locator('[data-field="include"]').check();
      await page.locator('#preview').click();
      check(await page.locator('#simulate-save').isEnabled(),'Clean selected subset can simulate save');
      await page.locator('#simulate-save').click(); await page.locator('#preview-result').filter({hasText:'Simulation complete'}).waitFor();
      check((await page.locator('#preview-result').textContent()).includes('No real budget was saved'),'Successful result stays explicit about simulation'); await page.locator('#close-preview').click();

      await page.locator('#select-all').click(); await search('Greenway Fuel');
      check(await row('sample-30').locator('[data-field="include"]').isDisabled(),'Saved occurrence cannot be included');
      check(!(await row('sample-30').locator('[data-field="include"]').isChecked()),'Saved occurrence stays excluded');
      await page.locator('#search').fill('no matching fictional merchant');
      check(await page.locator('#empty').isVisible(),'Empty filter recovery appears');
      await page.locator('#clear-filters').click(); check(await page.locator('[data-row-id]').count()>0,'Clear filters restores rows');
      await page.locator('#reset').click(); await all(); await search('Home loan');
      check(await row('sample-02').locator('[data-field="kind"]').inputValue()==='expense','Reset restores fixture');
      const rowHeight = await row('sample-02').evaluate(node=>node.getBoundingClientRect().height);
      check(rowHeight===56,'Desktop rows are 56px');
      await all();
      for(const width of [360,390,768,1024,1440,1920]) {
        await page.setViewportSize({width,height:900});
        const dimensions = await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,font:getComputedStyle(document.querySelector('[data-field="kind"]')).fontSize,height:document.querySelector('[data-field="kind"]').getBoundingClientRect().height}));
        check(dimensions.scroll<=dimensions.width,`No document overflow at ${width}`);
        check(dimensions.font==='16px' && dimensions.height>=48,`Readable Type target at ${width}`);
        if(width===390) await page.screenshot({path:new URL(`concept-${concept}-phone.png`,output).pathname.slice(1),fullPage:true});
      }
      check(!errors.length,`No script errors: ${errors.join('; ')}`); check(!requests.length,'No external requests');
      results.push({concept,status:'passed',reachable:ids.size,rowHeight,widths:[360,390,768,1024,1440,1920],scriptErrors:errors,externalRequests:requests});
    } catch(error) { failures.push({concept,error:error.stack}); }
    await context.close();
  }
} finally { await browser.close(); }
await writeFile(new URL('./verification-results.json',import.meta.url),JSON.stringify({results,failures},null,2));
console.log(JSON.stringify({results,failures},null,2));
if(failures.length) process.exitCode=1;
