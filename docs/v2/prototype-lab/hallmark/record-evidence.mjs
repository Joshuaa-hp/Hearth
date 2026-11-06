import { chromium } from '../../../../hearth/node_modules/playwright/index.mjs';
import { writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const directory=fileURLToPath(new URL('.',import.meta.url));
const contrast=(foreground,background)=>{
 const luminance=hex=>{const channels=hex.match(/\w\w/g).map(value=>parseInt(value,16)/255).map(value=>value<=0.04045?value/12.92:((value+0.055)/1.055)**2.4);return channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;};
 const a=luminance(foreground),b=luminance(background);return Number(((Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)).toFixed(2));
};
const pairs=[['Ink on cream','203C32','F7F5EF'],['Muted on cream','52675D','F7F5EF'],['Muted on soft green','52675D','E8EFE3'],['White on green','FFFFFF','285D4F'],['Warning on amber','705120','FAF1DF'],['Error on pale red','963D31','FFF0EB'],['Field edge on white','738678','FFFFFF'],['Focus on cream','A66128','F7F5EF'],['Focus on white','A66128','FFFFFF']].map(([label,foreground,background])=>({label,foreground,background,ratio:contrast(foreground,background)}));
await writeFile(new URL('./contrast-results.json',import.meta.url),JSON.stringify(pairs,null,2));
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const clipping=[];
for(let concept=1;concept<=5;concept++) {
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.goto(`http://127.0.0.1:4176/hallmark/?concept=${concept}`);
 const records=await page.evaluate(async()=>{
  const records=[];
  for(let scroll=0;scroll<document.documentElement.scrollHeight;scroll+=800) {
   window.scrollTo(0,scroll);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
   for(let text=walker.nextNode();text;text=walker.nextNode()) {
    const host=text.parentElement;
    const region=host?.closest('.table-viewport,.merchant-list');
    if(!region||!text.textContent.trim()||host.closest('[hidden],select,script'))continue;
    const range=document.createRange();range.selectNodeContents(text);
    for(const rect of range.getClientRects()) {
     const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
     if(y<0||y>=innerHeight||x<0||x>=innerWidth)continue;
     const top=document.elementFromPoint(x,y),clip=region.getBoundingClientRect();
     if(top?.matches('p.brand-phrase,p.feedback')&&(y<clip.top||y>clip.bottom||x<clip.left||x>clip.right)) {
      records.push({text:text.textContent.trim(),row:host.closest('[data-row-id]')?.dataset.rowId||'merchant index',top:`${top.tagName.toLowerCase()}.${top.classList[0]}`,point:{x,y},clip:{top:clip.top,bottom:clip.bottom,left:clip.left,right:clip.right},overflow:getComputedStyle(region).overflow,contain:getComputedStyle(region).contain});
     }
    }
   }
  }
  return records.slice(0,6);
 });
 await page.screenshot({path:fileURLToPath(new URL(`./screenshots/concept-${concept}-end.png`,import.meta.url))});
 clipping.push({concept,records});await page.close();
}
await browser.close();
await writeFile(new URL('./clipping-evidence.json',import.meta.url),JSON.stringify(clipping,null,2));
const names=['Whole Ledger','Decision Desk','Merchant Workbench','Month Register','Source Companion'];
const signatures=['Top range and page menu','Specific issue queues','Counted merchant batches','Counted month register','Ledger beside immutable source'];
for(let index=0;index<names.length;index++) {
 const entry={date:'2026-11-05',mode:'build',scope:'app',shape:'app screen',theme:'brand (locked Hearth)',axes:'cream/Georgia/green',hero:'not applicable, app scope',nav:'compact Hearth bar',footer:'session save preview',imagery:'local Hearth mark only',photos:[],entry:`concept=${index+1}`,fingerprint:['ledger','issue desk','merchant index','month sections','split source pane'][index],sections:['session totals','row controls','transaction ledger','save preview'],signature:signatures[index],waived:[],prompt:`${names[index]}. Five local Hearth review prototypes from the shared brief and fictional fixture. Prototype mode. Preserve the existing Hearth design.`};
 const result=spawnSync(process.execPath,['C:/Users/Joshua/.codex/skills/hallmark/scripts/theme.mjs','log','--entry',JSON.stringify(entry),'--log',fileURLToPath(new URL('./log.json',import.meta.url))],{cwd:directory,encoding:'utf8'});
 if(result.status!==0)throw new Error(result.stderr||result.stdout);console.log(result.stdout.trim());
}
console.log(JSON.stringify({contrast:pairs,clipping:clipping.map(item=>({concept:item.concept,confirmedClippedText:item.records.length}))},null,2));
