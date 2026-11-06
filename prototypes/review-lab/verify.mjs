// Run with Node from any directory. Uses isolated browser contexts and fictional data only.
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const labRoot = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(labRoot, '../..');
const require = createRequire(resolve(projectRoot, 'hearth/package.json'));
const { chromium, webkit } = require('playwright');
const browserName = process.argv.includes('--webkit') ? 'webkit' : 'chrome';
const familyArg = process.argv.find(value => value.startsWith('--family='))?.split('=')[1];
const browser = await (browserName === 'webkit' ? webkit.launch({ headless: true }) : chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
}));
const results = [];
const assertNoOverflow = async page => {
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert.ok(widths.document <= widths.viewport + 1 && widths.body <= widths.viewport + 1, `Document overflow: ${JSON.stringify(widths)}`);
};
const openAll = async (page, family, concept) => {
  await page.locator('[data-filter="all"]').first().click();
  if (concept === 3) await page.locator(`[data-merchant="${family === 'impeccable' ? '*' : ''}"]`).click();
};
const verifyReachability = async (page, family, concept) => {
  await openAll(page, family, concept);
  const seen = new Set();
  const collect = async region => {
    for (const id of await region.locator('[data-row-id]').evaluateAll(nodes => nodes.map(node => node.dataset.rowId))) seen.add(id);
    const saved = region.locator('[data-row-id="sample-30"] [data-field="include"]');
    if (await saved.count()) {
      assert.ok(await saved.isDisabled(), 'Known saved occurrence cannot be selected');
      assert.ok(!await saved.isChecked(), 'Known saved occurrence stays excluded');
    }
  };
  if (family === 'impeccable') {
    for (const region of await page.locator('[data-section]').all()) {
      const jump = region.locator('[data-page="jump"]');
      const pages = await jump.locator('option').evaluateAll(options => options.map(option => option.value));
      for (const value of pages) { await jump.selectOption(value); await collect(region); }
    }
  } else if (concept === 4) {
    await collect(page);
    await page.locator('[data-month="2026-10"]').click();
    await page.waitForTimeout(50);
    const bounds = await page.locator('[data-row-id="sample-61"]').boundingBox();
    const viewport = await page.locator('#table-viewport').boundingBox();
    assert.ok(bounds.y >= viewport.y && bounds.y < viewport.y + viewport.height, 'October jump exposes its first transaction');
  } else {
    const jump = page.locator('#page-select');
    const pages = await jump.locator('option').evaluateAll(options => options.map(option => option.value));
    for (const value of pages) { await jump.selectOption(value); await collect(page); }
  }
  assert.equal(seen.size, 64, 'All 64 sample records can be reached');
};
const verifySourceAndBlockers = async (page, family, concept) => {
  await page.reload();
  await page.locator('[data-field="kind"]').first().waitFor();
  await openAll(page, family, concept);
  const row = page.locator('[data-row-id="sample-03"]');
  await row.locator('button').first().click();
  const source = page.locator('[aria-label="Original from file"]');
  assert.ok(await source.isVisible(), 'Source is visible on open');
  assert.equal(await source.locator('xpath=ancestor::details').count(), 0, 'Source is not in a disclosure');
  const original = await source.innerText();
  await page.locator('[data-decision="keep"]').click();
  const note = page.locator(family === 'impeccable' ? '[name="note"]' : '[data-edit="note"]');
  await note.fill('Fictional review check');
  await note.press('Tab');
  const description = page.locator(family === 'impeccable' ? '[name="description"]' : '[data-edit="description"]');
  await description.fill('Corrected fictional purchase');
  if (family === 'impeccable') await page.getByRole('button', { name: 'Apply row changes', exact: true }).click();
  else await description.press('Tab');
  assert.equal(await source.innerText(), original, 'Edits preserve original source');
  assert.equal(await note.inputValue(), 'Fictional review check', 'Note survives a row edit');
  if (concept !== 5) await page.locator(family === 'impeccable' ? '[data-action="close-editor"]' : '#close-editor').click();
  assert.match(await row.innerText(), /Match/, 'Identity edit reopens the duplicate issue');
  await row.locator('[data-field="kind"]').selectOption('transfer');
  assert.match(await row.innerText(), /Match/, 'Type edit cannot resolve a duplicate');
  await page.locator('#preview').click();
  assert.ok(await page.locator('#simulate-save').isDisabled(), 'Unresolved selected issues block simulated save');
  const dialogText = await page.locator('dialog[open]').innerText();
  assert.match(dialogText, /unread|not read/i);
  assert.match(dialogText, /September 2026/);
  assert.match(dialogText, /October 2026/);
  assert.match(dialogText, /No real budget/i);
  await page.locator('#close-preview').click();
};
await mkdir(resolve(labRoot, 'previews'), { recursive: true });
await mkdir(resolve(projectRoot, 'output/review-lab'), { recursive: true });
try {
  for (const family of familyArg ? [familyArg] : ['impeccable', 'hallmark']) {
    for (let concept = 1; concept <= 5; concept++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const errors = [], external = [];
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.port === '4176') return route.continue();
        external.push(url.origin);
        return route.abort();
      });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      const result = { family, concept, browser: browserName, checks: [], ok: false };
      try {
        await page.goto(`http://127.0.0.1:4176/${family}/?concept=${concept}`);
        await page.locator('[data-row-id] [data-field="kind"]').first().waitFor();
        await assertNoOverflow(page);
        assert.match(await page.locator('body').innerText(), /fictional|sample/i);
        assert.match(await page.locator('body').innerText(), /64/);
        const nav = page.locator('[aria-label="Transaction navigation"]').first();
        assert.ok(await nav.isVisible(), 'Top transaction navigation is visible');
        assert.ok((await nav.boundingBox()).y < (await page.locator('[data-row-id]').first().boundingBox()).y, 'Navigation precedes rows');
        const rows = await page.locator('[data-row-id]').count();
        assert.ok(rows > 0);
        assert.equal(await page.locator('[data-row-id] [data-field="kind"]').count(), rows, 'Every visible row has Type');
        const dimensions = await page.locator('[data-row-id] [data-field="kind"]').first().evaluate(el => ({
          font: parseFloat(getComputedStyle(el).fontSize), height: el.getBoundingClientRect().height,
          rowHeight: el.closest('[data-row-id]').getBoundingClientRect().height,
        }));
        assert.ok(dimensions.font >= 16, `Type font: ${dimensions.font}`);
        assert.ok(dimensions.height >= 47.5, `Type target: ${dimensions.height}`);
        assert.ok(dimensions.rowHeight <= 72, `Compact row: ${dimensions.rowHeight}`);
        const choices = await page.locator('[data-row-id] [data-field="category"] option').evaluateAll(options => options.map(o => ({ value: o.value, text: o.textContent })));
        assert.ok(!choices.some(o => ['housing', 'food', 'transport', 'income'].includes(o.value)), 'No selectable parents');
        assert.ok(!choices.some(o => o.text.includes(' / ')), 'No repeated parent paths');
        assert.ok(await page.locator('[data-row-id] [data-field="category"] optgroup').count() > 0, 'Categories have groups');
        assert.equal(await page.getByLabel('I reviewed this transaction', { exact: true }).count(), 0);
        result.checks.push('desktop density, inline Type, grouped leaves, top navigation, sample label, no document overflow');
        if (browserName === 'chrome') await page.screenshot({ path: resolve(labRoot, `previews/${family}-${concept}.png`) });
        // Each workflow contains at least one ordinary expense. Do the same edit in every concept.
        const candidateId = await page.locator('[data-row-id]').evaluateAll(nodes => nodes.find(node => {
          const kind = node.querySelector('[data-field="kind"]');
          return kind?.value === 'expense' && !kind.disabled && !/Not read/.test(node.textContent);
        })?.dataset.rowId);
        assert.ok(candidateId, 'An editable expense is present');
        const row = page.locator(`[data-row-id="${candidateId}"]`);
        const type = row.locator('[data-field="kind"]');
        const category = row.locator('[data-field="category"]');
        await category.selectOption('groceries');
        // Some issue-focused views remove a corrected row. Return through All before more edits.
        if (await row.count() === 0) {
          const all = page.locator('[data-filter="all"]');
          if (await all.count()) await all.first().click();
          else await page.getByRole('button', { name: /^All rows/ }).first().click();
        }
        await type.selectOption('refund');
        assert.equal(await category.inputValue(), 'groceries', 'Refund preserves an expense leaf');
        await type.selectOption('transfer');
        assert.equal(await category.inputValue(), '', 'Transfer clears category');
        assert.ok(await category.isDisabled(), 'Transfer cannot receive a category');
        await type.selectOption('income');
        assert.equal(await category.inputValue(), '', 'Income has no incompatible category');
        const incomeOptions = await category.locator('option').evaluateAll(options => options.map(o => o.value).filter(Boolean));
        assert.deepEqual(incomeOptions.sort(), ['other-income', 'salary']);
        result.checks.push('Type changes preserve compatible leaves, clear incompatible leaves, and constrain income choices');
        for (const width of [1024, 390]) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
          await assertNoOverflow(page);
          assert.ok(await page.locator('[data-row-id] [data-field="kind"]').first().isVisible(), 'Inline Type remains displayed');
          const control = page.locator('[data-row-id] [data-field="kind"]').first();
          assert.ok(await control.evaluate(el => parseFloat(getComputedStyle(el).fontSize)) >= 16, 'Narrow-screen Type is readable');
          if (browserName === 'chrome' && width === 390) await page.screenshot({ path: resolve(projectRoot, `output/review-lab/${family}-${concept}-phone.png`) });
        }
        result.checks.push('tablet and phone layout; Type stays inline');
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.reload();
        await page.locator('[data-field="kind"]').first().waitFor();
        await verifyReachability(page, family, concept);
        result.checks.push('all 64 rows reachable; already-saved occurrence excluded');
        await verifySourceAndBlockers(page, family, concept);
        result.checks.push('immutable visible source, separate note, reopened duplicate decision, blocked cross-month save preview');
        if (concept === 2) {
          await page.reload();
          await page.locator('[data-row-id="sample-03"] button').first().click();
          await page.locator('[data-decision="keep"]').click();
          await page.keyboard.press('Escape');
          assert.ok(await page.evaluate(() => document.activeElement?.isConnected && !['BODY', 'HTML'].includes(document.activeElement.tagName)), 'Focus returns to a usable control when the issue row leaves its filter');
          result.checks.push('dialog focus returns after a resolved row leaves Needs attention');
        }
        assert.deepEqual(errors, [], 'No uncaught JavaScript errors');
        assert.deepEqual(external, [], 'No external runtime requests');
        assert.equal(await page.evaluate(() => localStorage.length), 0, 'No localStorage writes');
        assert.deepEqual(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name)), [], 'No IndexedDB writes');
        result.checks.push('no external runtime requests, no uncaught errors, no browser storage writes');
        result.ok = true;
      } catch (error) {
        result.error = error.message;
      } finally {
        results.push(result);
        console.log(`${result.ok ? 'PASS' : 'FAIL'} ${family} ${concept} (${browserName})${result.error ? ': '+result.error : ''}`);
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
  await writeFile(resolve(projectRoot, `output/review-lab/checks-${browserName}${familyArg ? '-'+familyArg : ''}.json`), JSON.stringify(results, null, 2));
}
if (results.some(result => !result.ok)) process.exitCode = 1;
