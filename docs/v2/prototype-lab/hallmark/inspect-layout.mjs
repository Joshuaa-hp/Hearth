import { chromium } from '../../../../hearth/node_modules/playwright/index.mjs';
import { writeFile } from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const metrics=[];
for(let concept=1;concept<=5;concept++) {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.goto(`http://127.0.0.1:4176/hallmark/?concept=${concept}`);
 metrics.push({concept,...await page.evaluate(()=>({height:document.documentElement.scrollHeight,firstRow:document.querySelector('[data-row-id]').getBoundingClientRect().top,viewport:document.querySelector('#table-viewport').getBoundingClientRect().toJSON(),section:document.querySelector('.workspace').getBoundingClientRect().toJSON()}))});
 await page.screenshot({path:new URL(`./screenshots/concept-${concept}-desktop.png`,import.meta.url).pathname.slice(1)});
 await page.setViewportSize({width:390,height:900});
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:new URL(`./screenshots/concept-${concept}-phone.png`,import.meta.url).pathname.slice(1)});
 await page.close();
}
await browser.close();
await writeFile(new URL('./layout-results.json',import.meta.url),JSON.stringify(metrics,null,2));
console.log(JSON.stringify(metrics,null,2));
