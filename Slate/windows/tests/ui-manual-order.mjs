import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE='release-v0.6.23';
const h=await nativeHarness('manual-order');
try{
 let page=await h.boot();
 const now='2026-09-29T00:00:00.000Z',key=n=>String(n).padStart(30,'0');
 const base={createdAt:now,updatedAt:now,deletedAt:null};
 const category={...base,id:'order-category',name:'Order Test',sortKey:key(100)};
 const section={...base,id:'order-section',categoryId:category.id,name:'KOM',sortKey:key(100)};
 const task=(id,sortKey,completedAt=null)=>({...base,id,categoryId:category.id,sectionId:section.id,title:id,notes:'',sortKey:key(sortKey),scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:'2026-09-29',ddayEnabled:false,completedAt});
 await h.call('mutation',{changes:[{entity:'categories',value:category},{entity:'sections',value:section},...[
   task('done-a',50,now),task('done-b',20,now),task('open-a',10),task('open-b',40)
 ].map(value=>({entity:'tasks',value}))]});
 await page.reload();
 await page.getByRole('heading',{name:'오늘',exact:true}).waitFor();
 await page.evaluate(()=>{window.testBridge=(method,args={})=>new Promise((resolve,reject)=>{const id=`ui-${crypto.randomUUID()}`;const handler=event=>{if(event.data.id!==id)return;window.chrome.webview.removeEventListener('message',handler);event.data.error?reject(new Error(event.data.error)):resolve(event.data.result);};window.chrome.webview.addEventListener('message',handler);window.chrome.webview.postMessage({id,method,args});});});
 await page.getByRole('button',{name:'테마 설정',exact:true}).click();
 await page.getByLabel('완료하면 취소선으로 남기기',{exact:true}).check();
 await page.getByRole('button',{name:'설정 닫기',exact:true}).click();
 await page.getByRole('navigation',{name:'카테고리'}).getByRole('button',{name:/Order Test/}).click();
 const rows=page.locator('.section-group').filter({has:page.locator('.group-heading h2',{hasText:'KOM'})}).locator('.task-text>span');
 assert.deepEqual(await rows.allTextContents(),['done-a','done-b','open-a','open-b']);
 await page.locator('.task-row').filter({hasText:'open-b'}).click();
 await page.keyboard.press('Control+ArrowUp');
 await page.waitForFunction(()=>[...document.querySelectorAll('.section-group .task-text>span')].map(x=>x.textContent).join(',')==='done-a,done-b,open-b,open-a');
 assert.deepEqual(await rows.allTextContents(),['done-a','done-b','open-b','open-a']);h.check('First Ctrl Up moves one row in visible order');
 await page.keyboard.press('Control+ArrowUp');
 await page.waitForFunction(()=>[...document.querySelectorAll('.section-group .task-text>span')].map(x=>x.textContent).join(',')==='done-a,open-b,done-b,open-a');
 h.check('Next Ctrl Up moves one more row');
 await page.keyboard.press('Control+ArrowDown');
 await page.waitForFunction(()=>[...document.querySelectorAll('.section-group .task-text>span')].map(x=>x.textContent).join(',')==='done-a,done-b,open-b,open-a');
 h.check('Ctrl Down reverses one row');
 await h.close();page=await h.boot();
 await page.getByRole('navigation',{name:'카테고리'}).getByRole('button',{name:/Order Test/}).click();
 assert.deepEqual(await page.locator('.section-group .task-text>span').allTextContents(),['done-a','done-b','open-b','open-a']);
 h.check('Manual order survives app restart');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(error){await h.screenshot('failure').catch(()=>{});await h.report(error);try{await h.close();}catch{}throw error;}
